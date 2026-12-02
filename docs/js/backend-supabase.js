// Supabase data layer. Tables, access rules and the functions called here are
// defined in supabase/schema.sql.

/* global supabase */

const fromSubmission = (s) => ({
  id: s.id, assignmentId: s.assignment_id, studentId: s.student_id, status: s.status, turnedInAt: s.turned_in_at,
  returnedAt: s.returned_at, gradedAt: s.graded_at, files: s.files, answers: s.answers, checkResults: s.check_results,
  score: s.score == null ? null : Number(s.score), autoScore: s.auto_score == null ? null : Number(s.auto_score),
  feedback: s.feedback, rubricScores: s.rubric_scores, comments: s.comments,
});

export function create(url, anonKey) {
  const sb = supabase.createClient(url, anonKey);

  const ok = ({ data, error }) => {
    if (error) throw new Error(friendly(error.message));
    return data;
  };

  const host = (() => {
    try {
      return new URL(url).host;
    } catch {
      return url;
    }
  })();
  const friendly = (msg) => {
    // the browser couldn't reach Supabase at all (no internet, wrong address in config.js, blocked or paused project)
    if (/failed to fetch|networkerror|load failed|network request failed|fetch failed/i.test(msg)) {
      return `Can't reach the ClassCode server (${host}). Check the internet connection. If it keeps happening, the Supabase project may be paused, or SUPABASE_URL in config.js may be wrong.`;
    }
    if (/materials.*check constraint/i.test(msg)) return 'Check the title (1 to 120 characters), the link (starts with https://) and the size (about 3 MB at most).';
    if (/invalid login credentials/i.test(msg)) return 'Wrong email or password';
    if (/already registered/i.test(msg)) return 'That email already has an account';
    if (/email not confirmed/i.test(msg)) return 'Check your email and confirm your account first';
    return msg;
  };

  const setPasswordUrl = () => new URL('set-password.html', location.href).href.split(/[?#]/)[0];

  const aiCall = async (body) => {
    const { data, error } = await sb.functions.invoke('ai-help', { body });
    if (!error) return data;
    let message = error.message;
    try {
      message = (await error.context.json()).error || message;
    } catch {
      if (error.name === 'FunctionsFetchError' || error.context?.status === 404) {
        message = "The AI helper isn't set up yet (the ai-help function hasn't been deployed to Supabase).";
      } else if (error.context?.status === 401) {
        message = 'The AI helper needs "Verify JWT" turned off for the ai-help function in Supabase.';
      }
    }
    throw new Error(message);
  };

  const adminCall = async (body) => {
    const { data, error } = await sb.functions.invoke('admin-users', { body });
    if (!error) return data;
    let message = error.message;
    try {
      message = (await error.context.json()).error || message;
    } catch {
      if (error.name === 'FunctionsFetchError' || error.context?.status === 404) {
        message = 'Could not reach the admin-users function. Has it been deployed to Supabase? (see README)';
      }
    }
    throw new Error(message);
  };

  const profile = async (authUser) => {
    if (!authUser) return null;
    const row = ok(await sb.from('profiles').select('id, display_name, role').eq('id', authUser.id).maybeSingle());
    return row ? { id: row.id, displayName: row.display_name, role: row.role, email: authUser.email } : null;
  };

  return {
    async init() {
      const { data } = await sb.auth.getSession();
      return profile(data.session?.user);
    },

    // Website sign-ups are always student accounts (enforced in schema.sql).
    async signUp({ email, password, displayName }) {
      const data = ok(await sb.auth.signUp({ email: email.trim(), password, options: { data: { display_name: displayName.trim() } } }));
      if (!data.session) throw new Error('Account created. Check your email to confirm it, then sign in.');
      return profile(data.user);
    },

    // "Continue with Google / Apple": provider is 'google' or 'apple'.
    async signInWith(provider) {
      const label = provider === 'apple' ? 'Apple' : 'Google';
      // Check first that it is turned on in Supabase: otherwise the browser lands on a bare error page.
      let enabled = true;
      try {
        const r = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: anonKey } });
        if (r.ok) enabled = !!(await r.json()).external?.[provider];
      } catch {
        throw new Error(friendly('Failed to fetch'));
      }
      if (!enabled) throw new Error(`${label} sign-in isn't switched on for this school yet. Sign in with your email and password for now, and ask your ClassCode admin to turn on ${label} in Supabase (Authentication → Providers → ${label}).`);
      const options = { redirectTo: location.href.split(/[?#]/)[0] };
      if (provider === 'google') options.queryParams = { prompt: 'select_account' };
      if (provider === 'apple') options.scopes = 'name email';
      ok(await sb.auth.signInWithOAuth({ provider, options }));
    },

    async signIn({ email, password }) {
      const data = ok(await sb.auth.signInWithPassword({ email: email.trim(), password }));
      return profile(data.user);
    },

    async signOut() {
      await sb.auth.signOut();
    },

    // ---- admin: teacher accounts (supabase/functions/admin-users) ----
    async listStaff() {
      return ok(await sb.rpc('admin_list_staff')) || [];
    },

    async inviteStaff({ email, displayName, role }) {
      return adminCall({ action: 'invite', email, displayName, role, redirectTo: setPasswordUrl() });
    },

    async resendInvite(id) {
      return adminCall({ action: 'resend', id, redirectTo: setPasswordUrl() });
    },

    async removeStaff(id) {
      return adminCall({ action: 'remove', id });
    },

    // ---- set-password page, opened from an invite or reset email ----
    async invitedUser() {
      const { data } = await sb.auth.getSession();
      const user = data.session?.user;
      if (!user) return null;
      const p = await profile(user);
      return { email: user.email, displayName: p?.displayName || user.email };
    },

    // "Forgot password?": Supabase emails a link to set-password.html
    async requestPasswordReset(email) {
      ok(await sb.auth.resetPasswordForEmail(String(email).trim(), { redirectTo: setPasswordUrl() }));
      return {};
    },

    async setPassword(password) {
      ok(await sb.auth.updateUser({ password }));
    },

    async listClasses() {
      return ok(await sb.rpc('my_classes')) || [];
    },

    async createClass(name, teacherId) {
      return ok(await sb.rpc('create_class', teacherId ? { p_name: name, p_teacher: teacherId } : { p_name: name }));
    },

    async deleteClass(id) {
      ok(await sb.from('classes').delete().eq('id', id));
    },

    async getRoster(classId) {
      const data = ok(await sb.rpc('class_roster', { p_class: classId }));
      if (!data) throw new Error('Class not found');
      return data;
    },

    // ---- announcements (teacher -> whole class) ----
    async listAnnouncements(classId, limit = 50) {
      return ok(await sb.rpc('class_announcements', { p_class: classId, p_limit: limit })) || [];
    },

    async postAnnouncement(classId, body) {
      const row = ok(await sb.from('announcements').insert({ class_id: classId, body }).select('id, class_id, body, created_at').single());
      return { id: row.id, classId: row.class_id, body: row.body, createdAt: row.created_at };
    },

    async deleteAnnouncement(id) {
      ok(await sb.from('announcements').delete().eq('id', id));
    },

    // ---- learning materials ----
    async listMaterials(classId) {
      return ok(await sb.rpc('class_materials', { p_class: classId })) || [];
    },

    async materialFile(id) {
      const row = ok(await sb.from('materials').select('body').eq('id', id).maybeSingle());
      if (!row) throw new Error('Material not found');
      return row.body;
    },

    async addMaterial(classId, { kind, title, body, fileName }) {
      const row = ok(
        await sb
          .from('materials')
          .insert({ class_id: classId, kind, title: String(title).trim(), body: String(body ?? ''), file_name: fileName || null })
          .select('id, class_id, kind, title, file_name, position, created_at')
          .single(),
      );
      return {
        id: row.id, classId: row.class_id, kind: row.kind, title: row.title, fileName: row.file_name,
        body: kind === 'file' ? null : String(body ?? ''), size: kind === 'file' ? String(body).length : null,
        position: row.position, createdAt: row.created_at,
      };
    },

    async updateMaterial(id, { title, body, position }) {
      const row = {};
      if (title !== undefined) row.title = String(title).trim();
      if (body !== undefined) row.body = String(body);
      if (position !== undefined) row.position = position;
      ok(await sb.from('materials').update(row).eq('id', id));
    },

    async deleteMaterial(id) {
      ok(await sb.from('materials').delete().eq('id', id));
    },

    // ---- assignments and grades ----
    async listAssignments(classId) {
      return ok(await sb.rpc('class_assignments', { p_class: classId })) || [];
    },

    async getAssignment(id) {
      const a = ok(await sb.rpc('get_assignment', { p_id: id }));
      if (!a) throw new Error('Assignment not found');
      return a;
    },

    async saveAssignment(classId, a) {
      const row = {
        class_id: classId, title: String(a.title || '').trim(), instructions: a.instructions || '', kind: a.kind === 'quiz' ? 'quiz' : 'code',
        due_at: a.dueAt || null, points: Number(a.points ?? 100), folder: a.folder || null, starter: a.starter || [], tests: a.tests || [],
        test_file: a.testFile || null, quiz: a.quiz || [], rubric: a.rubric || [], published: a.published !== false,
      };
      if (a.id) row.id = a.id;
      const saved = ok(await sb.from('assignments').upsert(row).select('id').single());
      if (a.key) ok(await sb.from('assignment_keys').upsert({ assignment_id: saved.id, answers: a.key }));
      return { id: saved.id };
    },

    async deleteAssignment(id) {
      ok(await sb.from('assignments').delete().eq('id', id));
    },

    async turnIn(id, { files = [], answers = {}, checks = null } = {}) {
      return ok(await sb.rpc('turn_in', { p_assignment: id, p_files: files, p_answers: answers, p_checks: checks }));
    },

    async unsubmit(id) {
      ok(await sb.rpc('unsubmit', { p_assignment: id }));
    },

    async gradebook(classId) {
      const data = ok(await sb.rpc('class_gradebook', { p_class: classId }));
      if (!data) throw new Error('Class not found');
      return data;
    },

    async getSubmission(assignmentId, studentId) {
      const s = ok(await sb.from('submissions').select('*').eq('assignment_id', assignmentId).eq('student_id', studentId).maybeSingle());
      return s && fromSubmission(s);
    },

    async gradeSubmission(assignmentId, studentId, changes) {
      const row = { assignment_id: assignmentId, student_id: studentId };
      const map = { score: 'score', feedback: 'feedback', rubricScores: 'rubric_scores', comments: 'comments', status: 'status' };
      for (const [k, col] of Object.entries(map)) if (changes[k] !== undefined) row[col] = changes[k];
      const now = new Date().toISOString();
      if (changes.score !== undefined || changes.feedback !== undefined) row.graded_at = now;
      if (changes.status === 'returned') row.returned_at = now;
      const { data: a } = await sb.from('assignments').select('class_id').eq('id', assignmentId).single();
      if (a) row.class_id = a.class_id;
      const s = ok(await sb.from('submissions').upsert(row, { onConflict: 'assignment_id,student_id' }).select('*').single());
      return fromSubmission(s);
    },

    // ---- class controls, attendance, students added by email, code history ----
    async classState(classId) {
      return ok(await sb.rpc('class_state', { p_class: classId }));
    },

    async setClassState(classId, changes) {
      return ok(await sb.rpc('set_class_state', { p_class: classId, p_state: changes }));
    },

    async markPresent(workspaceId) {
      const d = new Date();
      const day = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
      ok(await sb.rpc('mark_present', { p_ws: workspaceId, p_day: day }));
    },

    async attendance(classId, days = 14) {
      return ok(await sb.rpc('class_attendance', { p_class: classId, p_days: days })) || [];
    },

    async listInvites(classId) {
      const rows = ok(await sb.from('class_invites').select('email, name, created_at').eq('class_id', classId).order('created_at'));
      return rows.map((r) => ({ email: r.email, name: r.name, createdAt: r.created_at }));
    },

    async addInvites(classId, people) {
      const rows = people.map((p) => ({ class_id: classId, email: String(p.email || '').trim().toLowerCase(), name: String(p.name || '').slice(0, 60) }));
      const bad = rows.find((r) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(r.email));
      if (bad) throw new Error(`Not an email address: ${bad.email}`);
      const data = ok(await sb.from('class_invites').upsert(rows, { onConflict: 'class_id,email', ignoreDuplicates: true }).select('email'));
      return { added: data?.length ?? rows.length };
    },

    async removeInvite(classId, email) {
      ok(await sb.from('class_invites').delete().eq('class_id', classId).eq('email', email));
    },

    async claimInvites() {
      return ok(await sb.rpc('claim_invites')) || 0;
    },

    async fileHistory(workspaceId, path) {
      return ok(await sb.rpc('file_history', { p_ws: workspaceId, p_path: path })) || [];
    },

    // ---- AI helper ----
    async aiGuide(messages) {
      return (await aiCall({ action: 'guide', messages })).reply;
    },

    async aiStatus(classId) {
      return ok(await sb.rpc('class_ai_status', { p_class: classId }));
    },

    async askAi(question) {
      return aiCall({ action: 'ask', ...question });
    },

    async aiSettings(classId) {
      const row = ok(await sb.from('class_ai_settings').select('*').eq('class_id', classId).maybeSingle());
      return { enabled: !!row?.enabled, helpLevel: row?.help_level || 'hints', dailyLimit: row?.daily_limit ?? 30, instructions: row?.instructions || '' };
    },

    async saveAiSettings(classId, s) {
      ok(
        await sb.from('class_ai_settings').upsert({
          class_id: classId, enabled: !!s.enabled, help_level: s.helpLevel, daily_limit: Number(s.dailyLimit),
          instructions: String(s.instructions || '').slice(0, 4000), updated_at: new Date().toISOString(),
        }),
      );
    },

    async aiCheck() {
      return aiCall({ action: 'check' });
    },

    async aiLog(classId) {
      return ok(await sb.rpc('class_ai_log', { p_class: classId, p_limit: 500 })) || [];
    },

    // ---- starter files (the teacher's model workspace for a class) ----
    async listStarterFiles(classId) {
      return ok(await sb.from('class_files').select('path, content').eq('class_id', classId));
    },

    async saveStarterFile(classId, path, content) {
      ok(await sb.from('class_files').upsert({ class_id: classId, path, content, updated_at: new Date().toISOString() }));
    },

    async deleteStarterFile(classId, path) {
      ok(await sb.from('class_files').delete().eq('class_id', classId).eq('path', path));
    },

    async copyStarterToStudents(classId) {
      return ok(await sb.rpc('copy_starter_files', { p_class: classId }));
    },

    async setJoinCode(classId, code) {
      return ok(await sb.rpc('admin_set_join_code', { p_class: classId, p_code: code }));
    },

    async setClassTeacher(classId, teacherId) {
      return ok(await sb.rpc('admin_set_class_teacher', { p_class: classId, p_teacher: teacherId }));
    },

    async teacherWorkspace(classId) {
      return ok(await sb.rpc('teacher_workspace', { p_class: classId }));
    },

    async joinClass(code) {
      ok(await sb.rpc('join_class', { p_code: code }));
    },

    async removeStudent(workspaceId) {
      ok(await sb.from('enrollments').delete().eq('id', workspaceId));
    },

    async getWorkspace(id) {
      const data = ok(await sb.rpc('workspace_info', { p_ws: id }));
      if (!data) throw new Error('Workspace not found');
      return data;
    },

    async listFiles(workspaceId) {
      return ok(await sb.from('files').select('path, content').eq('workspace_id', workspaceId));
    },

    async saveFile(workspaceId, path, content) {
      ok(await sb.from('files').upsert({ workspace_id: workspaceId, path, content, updated_at: new Date().toISOString() }));
    },

    async deleteFile(workspaceId, path) {
      ok(await sb.from('files').delete().eq('workspace_id', workspaceId).eq('path', path));
    },

    channel(name) {
      // private: true -> Supabase checks the realtime rules in schema.sql before
      // letting anyone listen or send on this channel.
      const ch = sb.channel(name, { config: { private: true, broadcast: { self: false } } });
      const handlers = new Map();
      let presenceCb = null;
      ch.on('broadcast', { event: '*' }, ({ event, payload }) => handlers.get(event)?.(payload));
      ch.on('presence', { event: 'sync' }, () => presenceCb?.(Object.values(ch.presenceState()).flat()));
      const ready = (async () => {
        await sb.realtime.setAuth();
        await new Promise((resolve, reject) => {
          ch.subscribe((status, err) => {
            if (status === 'SUBSCRIBED') resolve();
            else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') reject(err || new Error('Could not connect to the live channel'));
          });
        });
      })();
      ready.catch(() => {});
      return {
        ready,
        on: (event, cb) => handlers.set(event, cb),
        send: (event, payload) => ch.send({ type: 'broadcast', event, payload }),
        track: (state) => ch.track(state),
        untrack: () => ch.untrack(),
        onPresence(cb) {
          presenceCb = cb;
          cb(Object.values(ch.presenceState()).flat());
        },
        close: () => sb.removeChannel(ch),
      };
    },
  };
}
