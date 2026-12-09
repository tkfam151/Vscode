// ClassCode admin-users Edge Function.
//
// Lets an owner or admin create teacher (or admin) accounts. Owners run the
// whole site and can add staff to any school or CCA; an admin only manages
// their own school or CCA. The new teacher gets an
// email with a link to set their own password. Sending that email and setting
// roles needs Supabase's service-role key, which must never be put in the
// website, so this part runs on Supabase instead of GitHub Pages.
//
// Request (POST, JSON, sent by the signed-in admin's browser):
//   { action: 'invite', email, displayName, role: 'teacher' | 'admin', orgId?, redirectTo }   orgId: owners only
//   { action: 'ping' }                     for the setup checklist: is this function deployed and current?
//   { action: 'resend', id, redirectTo }   new invite, or a password-reset email if they already set one
//   { action: 'remove', id }               delete the account and everything it owns
//   { action: 'erase_student', id }        delete a student's account and all their data (a PDPA erasure request)
//   { action: 'guest', name, password, displayName, role: 'teacher' | 'student', orgId? }   a 48-hour trial account
//   { action: 'guest_extend', id }         another 48 hours from now
//   { action: 'guest_remove', id }         delete a guest account now
//
// Deploy: see "Deploy the admin-users function" in README.md.

import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

function fail(status: number, message: string): never {
  throw Object.assign(new Error(message), { status });
}

function friendly(message: string) {
  if (/already (been )?registered|already exists/i.test(message)) return 'That email already has an account';
  if (/rate limit/i.test(message)) return 'Too many emails sent recently. Wait a while, or set up your own email (SMTP) provider in Supabase.';
  if (/error sending/i.test(message)) return 'Supabase could not send the email. Check the SMTP settings in Supabase.';
  return message;
}

// Projects on Supabase's newer API keys may provide secret keys as JSON instead.
function newSecretKey() {
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}');
    return keys.default ?? Object.values(keys)[0];
  } catch {
    return undefined;
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json(405, { error: 'Use POST' });

  try {
    const body0 = await req.json().catch(() => ({}));
    const url = Deno.env.get('SUPABASE_URL');
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || newSecretKey();
    if (!url || !serviceKey) fail(500, 'The function is missing SUPABASE_URL or a secret (service-role) key');
    const admin = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });

    // Who is asking? Only admins may continue.
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data: caller } = await admin.auth.getUser(token);
    if (!caller?.user) fail(401, 'Please sign in again');
    const { data: me } = await admin.from('profiles').select('role, org_id').eq('id', caller.user.id).maybeSingle();

    // 🔑 A teacher sets a new password for a student in one of their classes
    // (for young students who forget it and have no email). The student must
    // choose their own after signing in.
    if (body0.action === 'student_password') {
      const id = body0.id;
      const classId = body0.classId;
      const password = String(body0.password ?? '');
      if (typeof id !== 'string' || !id || typeof classId !== 'string' || !classId) fail(400, 'Missing student or class');
      if (password.length < 6 || password.length > 72) fail(400, 'The password needs 6 to 72 characters');
      const { data: cls } = await admin.from('classes').select('id, teacher_id, org_id').eq('id', classId).maybeSingle();
      if (!cls) fail(404, 'Class not found');
      const { data: co } = await admin.from('class_teachers').select('teacher_id').eq('class_id', classId).eq('teacher_id', caller.user.id).maybeSingle();
      const schoolAdmin = (me?.role === 'admin' && cls.org_id && cls.org_id === me.org_id) || me?.role === 'owner';
      if (cls.teacher_id !== caller.user.id && !co && !schoolAdmin) fail(403, 'Only this class\'s teachers can do that');
      const { data: enr } = await admin.from('enrollments').select('student_id').eq('class_id', classId).eq('student_id', id).eq('kind', 'student').maybeSingle();
      const { data: student } = await admin.from('profiles').select('id, role').eq('id', id).maybeSingle();
      if (!enr || student?.role !== 'student') fail(404, 'Student not found in this class');
      const { error } = await admin.auth.admin.updateUserById(id, { password });
      if (error) fail(400, friendly(error.message));
      await admin.from('profiles').update({ must_change_password: true }).eq('id', id);
      return json(200, {});
    }

    if (me?.role !== 'admin' && me?.role !== 'owner') fail(403, 'Only admins can manage teacher accounts');
    const isOwner = me.role === 'owner';
    if (body0.action === 'ping') return json(200, { ok: true, version: 5 });

    const body = body0;
    const redirectTo = typeof body.redirectTo === 'string' && /^https?:\/\//.test(body.redirectTo) ? body.redirectTo : undefined;

    // A teacher/admin account other than the caller's own.
    const staffAccount = async (id: unknown) => {
      if (typeof id !== 'string' || !id) fail(400, 'Missing account id');
      const { data: profile } = await admin.from('profiles').select('id, display_name, role, org_id').eq('id', id).maybeSingle();
      if (!profile || !['teacher', 'admin'].includes(profile.role)) fail(404, 'Teacher account not found');
      // admins only manage their own school/CCA (owners: everyone except other owners)
      if (!isOwner && (profile.org_id ?? null) !== (me.org_id ?? null)) fail(404, 'Teacher account not found');
      const { data, error } = await admin.auth.admin.getUserById(id);
      if (error || !data?.user) fail(404, 'Teacher account not found');
      return { profile, user: data.user };
    };

    if (body.action === 'invite') {
      const email = String(body.email ?? '').trim().toLowerCase();
      const displayName = String(body.displayName ?? '').trim().slice(0, 60);
      const role = body.role === 'admin' ? 'admin' : 'teacher';
      // owners choose the school/CCA; admins always add to their own
      let orgId: string | null = isOwner ? (typeof body.orgId === 'string' && body.orgId ? body.orgId : null) : (me.org_id ?? null);
      if (orgId) {
        const { data: org } = await admin.from('organizations').select('id').eq('id', orgId).maybeSingle();
        if (!org) fail(400, 'School or CCA not found');
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, 'Enter a valid email address');
      if (!displayName) fail(400, "Enter the teacher's name");

      const { data, error } = await admin.auth.admin.inviteUserByEmail(email, { data: { display_name: displayName }, redirectTo });
      if (error) fail(400, friendly(error.message));
      // The database made this a student account; raise it to teacher/admin.
      const { error: roleError } = await admin.from('profiles').update({ role, display_name: displayName, org_id: orgId }).eq('id', data.user.id);
      if (roleError) {
        await admin.auth.admin.deleteUser(data.user.id);
        fail(500, roleError.message);
      }
      return json(200, { id: data.user.id });
    }

    if (body.action === 'resend') {
      const { profile, user } = await staffAccount(body.id);
      // Not yet confirmed: send the invite again. Already confirmed (they used
      // the link, or set a password): send a password-reset email instead,
      // which opens the same "set your password" page.
      const { error } = user.email_confirmed_at
        ? await admin.auth.resetPasswordForEmail(user.email!, { redirectTo })
        : await admin.auth.admin.inviteUserByEmail(user.email!, { data: { display_name: profile.display_name }, redirectTo });
      if (error) fail(400, friendly(error.message));
      return json(200, { sent: user.email_confirmed_at ? 'reset' : 'invite' });
    }

    if (body.action === 'remove') {
      if (body.id === caller.user.id) fail(400, "You can't remove your own account");
      const { user } = await staffAccount(body.id);
      const { error } = await admin.auth.admin.deleteUser(user.id);
      if (error) fail(400, error.message);
      return json(200, {});
    }

    // ---- guest trial accounts: sign in with a word instead of an email ----
    const GUEST_HOURS = 48;
    const until = () => new Date(Date.now() + GUEST_HOURS * 3600_000).toISOString();
    const guestAccount = async (id: unknown) => {
      if (typeof id !== 'string' || !id) fail(400, 'Missing account id');
      const { data: p } = await admin.from('profiles').select('id, org_id, guest_until').eq('id', id).maybeSingle();
      if (!p?.guest_until || (!isOwner && (p.org_id ?? null) !== (me.org_id ?? null))) fail(404, 'Guest account not found');
      return p;
    };
    if (body.action === 'guest') {
      const name = String(body.name ?? '').trim().toLowerCase();
      const password = String(body.password ?? '');
      const displayName = String(body.displayName ?? '').trim().slice(0, 60) || name;
      const role = body.role === 'student' ? 'student' : 'teacher';
      const orgId: string | null = isOwner ? (typeof body.orgId === 'string' && body.orgId ? body.orgId : (me.org_id ?? null)) : (me.org_id ?? null);
      if (!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(name)) fail(400, 'A guest name is 3 to 30 letters or numbers (dots, dashes and underscores are fine), with no spaces');
      if (password.length < 8) fail(400, 'The password must be at least 8 characters');
      const { data, error } = await admin.auth.admin.createUser({ email: `${name}@guest.classcode.net`, password, email_confirm: true, user_metadata: { display_name: displayName } });
      if (error) fail(400, /already/i.test(error.message) ? 'That guest name is taken. Choose another.' : friendly(error.message));
      const { error: e2 } = await admin.from('profiles').update({ role, display_name: displayName, org_id: orgId, guest_until: until() }).eq('id', data.user.id);
      if (e2) {
        await admin.auth.admin.deleteUser(data.user.id);
        fail(500, e2.message);
      }
      return json(200, { id: data.user.id, guestUntil: until() });
    }
    if (body.action === 'guest_extend') {
      const p = await guestAccount(body.id);
      const { error } = await admin.from('profiles').update({ guest_until: until() }).eq('id', p.id);
      if (error) fail(400, error.message);
      return json(200, { guestUntil: until() });
    }
    if (body.action === 'guest_remove') {
      const p = await guestAccount(body.id);
      const { error } = await admin.auth.admin.deleteUser(p.id);
      if (error) fail(400, error.message);
      return json(200, {});
    }

    if (body.action === 'erase_student') {
      const id = body.id;
      if (typeof id !== 'string' || !id) fail(400, 'Missing account id');
      const { data: profile } = await admin.from('profiles').select('id, role').eq('id', id).maybeSingle();
      if (!profile || profile.role !== 'student') fail(404, 'Student account not found');
      if (!isOwner) {
        // admins: only students in their own school's or CCA's classes
        const { data: rows } = await admin.from('enrollments').select('class_id, classes!inner(org_id)').eq('student_id', id);
        const mine = (rows ?? []).some((r: { classes: { org_id: string | null } | { org_id: string | null }[] }) =>
          [r.classes].flat().some((c) => (c?.org_id ?? null) === (me.org_id ?? null)));
        if (!mine) fail(404, 'Student account not found');
      }
      const { error } = await admin.auth.admin.deleteUser(id);
      if (error) fail(400, error.message);
      return json(200, {});
    }

    fail(400, 'Unknown action');
  } catch (e) {
    const status = (e as { status?: number }).status ?? 500;
    if (status === 500) console.error(e);
    return json(status, { error: (e as Error).message || 'Something went wrong' });
  }
});
