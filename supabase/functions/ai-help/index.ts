// ClassCode ai-help Edge Function: the AI helper, powered by Google Gemini.
//
// The Gemini API key is a secret of this function (GEMINI_API_KEY) and never
// reaches the website. Optional secret GEMINI_MODEL picks the model
// (default: gemini-flash-latest, Google's always-current Flash model).
// GEMINI_API_BASE can point at a proxy; normally leave it unset.
//
// Requests (POST, JSON):
//   { action: 'guide', messages: [{ role: 'user'|'model', text }] }
//       The sign-in page helper. No account needed; answers only questions
//       about ClassCode and how to use it.
//   { action: 'ask', workspaceId, message, since?, file?: { path, content }, terminal? }
//       A signed-in student (or teacher, in their own workspace) asks for
//       coding help. Uses the class's AI settings, is refused while the class
//       is in test mode, counts against the daily limit, and is logged for the
//       teacher. `since` (ISO time) is when this chat started: earlier
//       questions from then on are sent along so follow-ups make sense.
//   { action: 'check' }   is a key set? (for the teacher's settings card)
//
// Deploy: see "AI helper" in README.md.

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
function newSecretKey() {
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}');
    return keys.default ?? Object.values(keys)[0];
  } catch {
    return undefined;
  }
}

type Turn = { role: 'user' | 'model'; text: string };

// ------------------------------------------------------------------ Gemini --

async function gemini(system: string, turns: Turn[], maxOutputTokens = 2048): Promise<string> {
  const key = Deno.env.get('GEMINI_API_KEY');
  if (!key) fail(503, "The AI helper isn't set up yet: the school's admin needs to add a Gemini API key in Supabase (Edge Functions → Secrets → GEMINI_API_KEY).");
  const model = (Deno.env.get('GEMINI_MODEL') || 'gemini-flash-latest').replace(/^models\//, '');
  const base = (Deno.env.get('GEMINI_API_BASE') || 'https://generativelanguage.googleapis.com').replace(/\/+$/, '');
  const res = await fetch(`${base}/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: turns.map((t) => ({ role: t.role, parts: [{ text: t.text }] })),
      generationConfig: { maxOutputTokens },
    }),
  }).catch(() => fail(502, "Couldn't reach Google's AI service. Try again in a moment."));
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = String(data?.error?.message ?? res.statusText);
    console.error('Gemini error', res.status, msg);
    if (res.status === 429) fail(429, 'The AI is busy right now (too many questions at once, or the daily quota is used up). Try again in a minute.');
    if (/api key/i.test(msg) || res.status === 401 || res.status === 403) fail(503, "The AI helper's Gemini API key isn't working. Ask the school's admin to check GEMINI_API_KEY in Supabase.");
    if (res.status === 404) fail(503, `The AI model "${model}" wasn't found. Ask the admin to check GEMINI_MODEL in Supabase.`);
    fail(502, 'The AI service had a problem. Try again in a moment.');
  }
  if (data?.promptFeedback?.blockReason) return "Sorry, I can't help with that. Try asking about your code in a different way.";
  const cand = data?.candidates?.[0];
  const text = (cand?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? '').join('').trim();
  if (!text) {
    if (cand?.finishReason === 'SAFETY' || cand?.finishReason === 'PROHIBITED_CONTENT') return "Sorry, I can't help with that. Try asking about your code in a different way.";
    return "Sorry, I didn't get an answer that time. Please try again.";
  }
  return cand?.finishReason === 'MAX_TOKENS' ? text + '\n\n*(That answer was cut short. Ask me to continue if you need the rest.)*' : text;
}

// ---------------------------------------------------------- sign-in helper --

const GUIDE = `You are the help assistant on the sign-in page of ClassCode (classcode.net), an online coding classroom used for SISB's coding CCA (co-curricular activity). You only answer questions about ClassCode: what it is and how to use it. If asked about anything else (homework, general coding questions, other topics), politely say you can only help with using ClassCode, and that once they are signed in, their class may have an AI coding helper in the workspace.

Be friendly, short (a few sentences or a short list), and write for school students and teachers. Reply in the language the person writes in. Never ask for or accept passwords. Don't invent features; if you don't know, say to ask their teacher or the school's ClassCode admin.

Facts about ClassCode:
- It is a coding classroom in the web browser: each student gets their own workspace with a VS Code-style editor, a Mac-style terminal, and a web page preview. Nothing to install.
- Languages that run: Python (with pip install), JavaScript and TypeScript (node, npm install), HTML/CSS/JS web pages, Markdown, SQL (SQLite), Lua, and shell scripts. Other languages (Java, C, C++, C#, Go, Rust...) can be written but not run here.
- Students: press "Create an account" (name, email, password of at least 8 characters), or "Continue with Google" (any Google account, including @sisbschool.com). Then type the class code from the teacher and press "Join class". If a teacher added them by email, they join that class automatically the first time they sign in.
- Teachers: accounts are created by the school's ClassCode admin, who emails a link to set a password. Teachers can't sign up on the website as teachers. Someone who signs up themselves gets a student account.
- Forgot password: press "Forgot password?" under the password box and enter your email; a link to choose a new password is emailed (check spam). Google sign-in users can just use "Continue with Google".
- After signing in, students see "My classes" with buttons: Open workspace, Assignments, Materials.
- The workspace closes after 60 minutes without activity; files are saved automatically, just reopen it.
- Students can press "Ask for help" (raise a hand) so the teacher sees they need help. Teachers can watch and help in a student's workspace live.
- Assignments: in the workspace's Work tab, press Start to get the files, Run checks if there are any, then Hand in. Quizzes are done on the assignment page. Marks and feedback appear after the teacher returns the work.
- Learning materials from the teacher are under Materials on the dashboard and the Learn tab in the workspace.
- Teachers can lock screens, run a timer, or turn on test mode (which hides materials and the AI helper).
- Best in Chrome or Edge. Problems signing in: check the email address, try "Forgot password?", or ask the teacher.
- Privacy Policy and Terms of Service are linked at the bottom of the sign-in box.`;

// A rough per-instance limit for the public sign-in helper.
const guideHits = new Map<string, number[]>();
function guideLimit(ip: string) {
  const now = Date.now();
  const hits = (guideHits.get(ip) ?? []).filter((t) => now - t < 10 * 60_000);
  if (hits.length >= 20) fail(429, "You've asked a lot of questions. Please wait a few minutes.");
  hits.push(now);
  guideHits.set(ip, hits);
  if (guideHits.size > 5000) guideHits.clear();
}

// ------------------------------------------------------------- coding help --

const LEVELS: Record<string, string> = {
  hints:
    'HELP LEVEL: HINTS ONLY. Never write the solution or whole programs for the student, and never write more than a couple of lines of code that solve their task. Ask a guiding question, point to the line or idea that matters, explain the error message in plain words, and suggest what to try next. A tiny example of a general concept (not their task) is fine.',
  explain:
    'HELP LEVEL: EXPLAIN. Explain errors, concepts and why code behaves as it does. You may show the corrected version of the specific lines that are wrong, with an explanation, but do not write whole programs or complete their assignment for them.',
  solutions:
    'HELP LEVEL: FULL HELP. You may write complete code when asked, but always explain how it works so the student learns, and encourage them to type and try it themselves.',
};

function tutorPrompt(level: string, className: string, instructions: string) {
  return `You are the AI coding helper in ClassCode, an online coding classroom for school students in SISB's coding CCA. You are helping a student in the class "${className}". They write and run code in the browser (Python, JavaScript/TypeScript, HTML/CSS, SQL, Lua and shell; other languages can't run here).

Be friendly, encouraging and clear. Keep answers short and focused, use simple words, and format code in Markdown code blocks. Reply in the language the student writes in. Stay on coding, computing and the class; for anything else, kindly steer back. Never help with anything harmful, and don't share personal information.

${LEVELS[level] ?? LEVELS.hints}

The student's open file and recent terminal output may be included with their question; use them to find the actual problem.${
    instructions.trim() ? `\n\nINSTRUCTIONS FROM THE TEACHER FOR THIS CLASS (follow these):\n${instructions.trim()}` : ''
  }`;
}

const clip = (s: unknown, n: number) => {
  const t = String(s ?? '');
  return t.length > n ? t.slice(0, n) + `\n...(cut: ${t.length - n} more characters not shown)` : t;
};

// ------------------------------------------------------------------ server --

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json(405, { error: 'Use POST' });
  try {
    const body = await req.json().catch(() => ({}));

    if (body.action === 'guide') {
      guideLimit(req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'unknown');
      const turns: Turn[] = (Array.isArray(body.messages) ? body.messages : [])
        .slice(-10)
        .map((m: { role?: string; text?: string }) => ({ role: m.role === 'model' ? 'model' : 'user', text: String(m.text ?? '').slice(0, 1000) }))
        .filter((t: Turn) => t.text.trim());
      if (!turns.length || turns[turns.length - 1].role !== 'user') fail(400, 'Ask a question first');
      return json(200, { reply: await gemini(GUIDE, turns, 800) });
    }

    // Everything else needs a signed-in user.
    const url = Deno.env.get('SUPABASE_URL');
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || newSecretKey();
    if (!url || !serviceKey) fail(500, 'The function is missing SUPABASE_URL or a secret (service-role) key');
    const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    const { data: caller } = await db.auth.getUser(token);
    if (!caller?.user) fail(401, 'Please sign in again');
    const userId = caller.user.id;

    if (body.action === 'check') {
      return json(200, { configured: !!Deno.env.get('GEMINI_API_KEY'), model: Deno.env.get('GEMINI_MODEL') || 'gemini-flash-latest' });
    }

    if (body.action !== 'ask') fail(400, 'Unknown action');
    const message = String(body.message ?? '').trim();
    if (!message) fail(400, 'Type a question first');
    if (message.length > 4000) fail(400, 'That question is too long (4000 characters at most)');

    // The caller's own workspace (a student's, or a teacher's own one).
    const { data: ws } = await db.from('enrollments').select('id, class_id, student_id, kind').eq('id', String(body.workspaceId ?? '')).maybeSingle();
    if (!ws || ws.student_id !== userId) fail(403, 'You can only use the AI helper in your own workspace');
    const { data: cls } = await db.from('classes').select('id, name, test_mode, teacher_id').eq('id', ws.class_id).single();
    if (!cls) fail(404, 'Class not found');
    const { data: settings } = await db.from('class_ai_settings').select('*').eq('class_id', ws.class_id).maybeSingle();
    const { data: profile } = await db.from('profiles').select('role').eq('id', userId).single();
    const isStaff = ws.kind === 'teacher' || profile?.role === 'admin' || cls.teacher_id === userId;
    if (!settings?.enabled) fail(403, "Your teacher hasn't turned on the AI helper for this class.");
    if (cls.test_mode) fail(403, 'The AI helper is off while your class is in test mode.');

    const dayStart = new Date();
    dayStart.setUTCHours(0, 0, 0, 0);
    const { count } = await db
      .from('ai_messages')
      .select('id', { count: 'exact', head: true })
      .eq('class_id', ws.class_id)
      .eq('user_id', userId)
      .eq('role', 'user')
      .gte('created_at', dayStart.toISOString());
    const used = count ?? 0;
    if (!isStaff && used >= settings.daily_limit) fail(429, `You've used all ${settings.daily_limit} AI questions for today. Try asking your teacher, or come back tomorrow.`);

    // Earlier questions and answers in this chat, so follow-ups make sense.
    const since = typeof body.since === 'string' && !isNaN(Date.parse(body.since)) ? body.since : new Date().toISOString();
    const { data: earlier } = await db
      .from('ai_messages')
      .select('role, content')
      .eq('workspace_id', ws.id)
      .eq('user_id', userId)
      .gte('created_at', since)
      .order('id', { ascending: false }) // insertion order: a question and its answer share a timestamp
      .limit(12);
    const turns: Turn[] = (earlier ?? []).reverse().map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', text: clip(m.content, 6000) }));
    while (turns.length && turns[0].role !== 'user') turns.shift();

    let full = message;
    if (body.file?.path) full += `\n\n[My open file: ${clip(body.file.path, 200)}]\n\`\`\`\n${clip(body.file.content, 40000)}\n\`\`\``;
    if (String(body.terminal ?? '').trim()) full += `\n\n[Recent terminal output]\n\`\`\`\n${clip(String(body.terminal).slice(-6000), 6000)}\n\`\`\``;
    turns.push({ role: 'user', text: full });

    const reply = await gemini(tutorPrompt(settings.help_level, cls.name, settings.instructions || ''), turns);

    await db.from('ai_messages').insert([
      { class_id: ws.class_id, workspace_id: ws.id, user_id: userId, role: 'user', content: clip(full, 60000) },
      { class_id: ws.class_id, workspace_id: ws.id, user_id: userId, role: 'assistant', content: reply },
    ]);
    return json(200, { reply, remaining: isStaff ? null : Math.max(0, settings.daily_limit - used - 1) });
  } catch (e) {
    const status = (e as { status?: number }).status ?? 500;
    if (status === 500) console.error(e);
    return json(status, { error: (e as Error).message || 'Something went wrong' });
  }
});
