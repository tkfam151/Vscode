// 🔗 Links Mendowa's ticket machine (docs/pos) with Lumen POS, and through it with the CRM.
//
// The website never holds the address or the key. This function checks that the person signed in is a ClassCode
// OWNER, then passes on: is it linked, is this number a member (yes or no), one order, a coupon or points for it.
// It reads one row of `profiles` and writes nothing to the database.
//
// Request (POST, JSON): { action: 'status' } · { action: 'member', phone } · { action: 'order', order } · coupon, hold, free, ask, open   see link.js
// Secrets: MENDOWA_POS_URL (Lumen POS's Apps Script address, ends in /exec) and MENDOWA_POS_KEY (setupKioskLink logs it)
// Deploy: supabase functions deploy mendowa-link

import { createClient } from 'npm:@supabase/supabase-js@2';
import { handle } from './link.js';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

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
    const url = Deno.env.get('SUPABASE_URL');
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || newSecretKey();
    if (!url || !serviceKey) return json(500, { error: 'The function is missing its Supabase settings' });
    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });

    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data: caller } = await admin.auth.getUser(token);
    if (!caller?.user) return json(401, { error: 'Please sign in again' });
    const { data: me } = await admin.from('profiles').select('role').eq('id', caller.user.id).maybeSingle();
    if (me?.role !== 'owner') return json(403, { error: 'Only ClassCode owners can use this' });

    const text = await req.text();
    if (text.length > 20000) return json(413, { error: 'Too big' });
    let body;
    try { body = JSON.parse(text); } catch { return json(400, { error: 'Not JSON' }); }
    const out = await handle(body, { url: Deno.env.get('MENDOWA_POS_URL') ?? '', key: Deno.env.get('MENDOWA_POS_KEY') ?? '', fetch });
    return json(out.status, out.body);
  } catch {
    return json(500, { error: 'Something went wrong' });
  }
});
