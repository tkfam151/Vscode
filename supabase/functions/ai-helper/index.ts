// ClassCode ai-helper Edge Function: the ✨ AI helper in the workspace's Help tab.
//
// Answers coding questions with NVIDIA's Nemotron model (build.nvidia.com). Each
// person has a daily token allowance by role (students 30,000, teachers and
// admins 60,000, owners no limit), which resets at midnight Bangkok time. Change
// the numbers in limits.js. Usage is kept in public.ai_usage (one row a person a day).
//
// The NVIDIA key is a Supabase secret (NVIDIA_API_KEY) and never goes to the website.
//
// Request (POST, JSON, from the signed-in person's browser):
//   { action: 'ping' }       for setup checks: deployed, and is the key set?
//   { action: 'status' }     -> { role, limit, used, left }   (limit/left null = no limit)
//   { action: 'ask', question, history?: [{ role: 'user'|'model', text }], file?, code?, pdf?: { name, text } }
//                            pdf: teachers, admins and owners only (students' is ignored)
//                            workspace?: { name, files: [{ path, code }] }: teachers, admins and owners in their own
//                            or model workspace; the reply may then hold ````lang file=PATH blocks the page saves
//                            -> { reply, tokens, used, left, limit }
//
// Deploy: see the ✨ AI helper bullet in README.md (supabase functions deploy ai-helper).

import { createClient } from 'npm:@supabase/supabase-js@2';
import { MODEL, TIME_ZONE, MAX_REPLY, MAX_REPLY_EDIT, isStaff, limitFor, dayIn, tokensLeft, replyTokens, usedTokens, buildMessages } from './limits.js';

const VERSION = 4;
const NVIDIA_URL = 'https://integrate.api.nvidia.com/v1/chat/completions';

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
    const body = await req.json().catch(() => ({}));
    const nvidiaKey = Deno.env.get('NVIDIA_API_KEY') ?? '';
    if (body.action === 'ping') return json(200, { ok: true, version: VERSION, keySet: Boolean(nvidiaKey) });

    const url = Deno.env.get('SUPABASE_URL');
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || newSecretKey();
    if (!url || !serviceKey) fail(500, 'The function is missing SUPABASE_URL or a secret (service-role) key');
    const admin = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });

    // Who is asking?
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data: caller } = await admin.auth.getUser(token);
    if (!caller?.user) fail(401, 'Please sign in again');
    const userId = caller.user.id;
    const { data: me } = await admin.from('profiles').select('role, org_id').eq('id', userId).maybeSingle();
    if (!me) fail(403, 'Your ClassCode account is not set up yet');

    // a school or CCA can switch the AI helper off (School settings)
    if (me.org_id) {
      const { data: org } = await admin.from('organizations').select('features').eq('id', me.org_id).maybeSingle();
      if (org?.features?.aihelper === false) fail(403, 'Your school has switched the AI helper off');
    }

    const day = dayIn(TIME_ZONE);
    const limit = limitFor(me.role);
    const { data: row } = await admin.from('ai_usage').select('tokens').eq('user_id', userId).eq('day', day).maybeSingle();
    const used = row?.tokens ?? 0;
    const left = tokensLeft(limit, used);

    if (body.action === 'status') return json(200, { role: me.role, limit, used, left });

    if (body.action !== 'ask') fail(400, 'Unknown action');
    const question = String(body.question ?? '').trim();
    if (!question) fail(400, 'Type a question first');
    if (left === 0) fail(429, `You've used today's ${limit.toLocaleString('en')} AI tokens. They come back at midnight.`);
    if (!nvidiaKey) fail(500, 'The AI helper is not set up yet (the NVIDIA key is missing). Ask your ClassCode admin.');

    const edit = isStaff(me.role) && Array.isArray(body.workspace?.files);
    const messages = buildMessages({ role: me.role, history: body.history, question, file: body.file, code: body.code, pdf: body.pdf, workspace: edit ? body.workspace : null });
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), edit ? 140000 : 90000);
    let res: Response;
    try {
      res = await fetch(NVIDIA_URL, {
        method: 'POST',
        signal: ctrl.signal,
        headers: { Authorization: `Bearer ${nvidiaKey}`, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ model: MODEL, messages, max_tokens: replyTokens(left, edit ? MAX_REPLY_EDIT : MAX_REPLY), temperature: 0.4, top_p: 0.95, reasoning_effort: 'none', stream: false }),
      });
    } catch {
      fail(504, 'The AI helper took too long to answer. Try again, or ask a shorter question.');
    } finally {
      clearTimeout(timer);
    }
    if (res.status === 429) fail(429, 'The AI helper is busy right now. Wait a minute and try again.');
    if (res.status === 401 || res.status === 403) fail(502, 'The AI helper could not sign in to NVIDIA (check the NVIDIA_API_KEY secret). Ask your ClassCode admin.');
    if (!res.ok) {
      console.error('NVIDIA error', res.status, (await res.text().catch(() => '')).slice(0, 500));
      fail(502, 'The AI helper had a problem answering. Try again in a moment.');
    }
    const out = await res.json();
    const reply = String(out?.choices?.[0]?.message?.content ?? '').trim();
    const sentChars = messages.reduce((n: number, m: { content: string }) => n + m.content.length, 0);
    const tokens = usedTokens(out?.usage, sentChars, reply.length);
    const { data: total, error } = await admin.rpc('ai_add_usage', { p_user: userId, p_day: day, p_tokens: tokens });
    if (error) console.error('ai_add_usage', error.message);
    const nowUsed = typeof total === 'number' ? total : used + tokens;
    return json(200, {
      reply: reply || "Sorry, I couldn't think of an answer. Try asking in a different way.",
      tokens,
      used: nowUsed,
      limit,
      left: tokensLeft(limit, nowUsed),
    });
  } catch (e) {
    const status = (e as { status?: number }).status ?? 500;
    return json(status, { error: (e as Error).message || 'Something went wrong' });
  }
});
