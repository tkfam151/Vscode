// Pure helpers for the ai-helper Edge Function (also tested in test/ai-limits.test.js).
// Change the daily allowances here.

/** Tokens each person may use a day, by ClassCode role. null = no limit. */
export const DAILY_TOKENS = { student: 30000, teacher: 60000, admin: 60000, owner: null };

/** The day resets at midnight in this time zone. */
export const TIME_ZONE = 'Asia/Bangkok';

/** NVIDIA model on build.nvidia.com (OpenAI-compatible chat API). */
export const MODEL = 'nvidia/nemotron-3.5-super-vl-120b-a12b';

/** Most PDF text sent with a question (teachers and owners only), in characters. */
export const MAX_PDF_CHARS = 30000;

/** Most workspace text sent with a question (teachers and owners editing their own or model workspace), in characters. */
export const MAX_WORKSPACE_CHARS = 20000;

/** Longest reply, in tokens (a reply that writes files may be longer). */
export const MAX_REPLY = 1500;
export const MAX_REPLY_EDIT = 6000;

/** The daily limit for a role (unknown roles get the student limit). */
export function limitFor(role) {
  return Object.prototype.hasOwnProperty.call(DAILY_TOKENS, role) ? DAILY_TOKENS[role] : DAILY_TOKENS.student;
}

/** Today's date (YYYY-MM-DD) in the given time zone. */
export function dayIn(timeZone = TIME_ZONE, now = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

/** Tokens left today: a number, or null for no limit. */
export function tokensLeft(limit, used) {
  return limit == null ? null : Math.max(0, limit - (Number(used) || 0));
}

/** How long the reply may be, so one question can't go far past what is left. */
export function replyTokens(left, max = MAX_REPLY) {
  return left == null ? max : Math.max(1, Math.min(max, left));
}

const STAFF = ['teacher', 'admin', 'owner'];
/** Teachers, admins and owners (PDFs, and making files in their workspace). */
export const isStaff = (role) => STAFF.includes(role);

const EDIT_PROMPT =
  ' You are working inside the teacher\'s ClassCode workspace, and you can create and change its files. ' +
  'To write a file, put its whole new content in one code block fenced with FOUR backticks: the first line is ````python file=capstone/main.py (the language and file=PATH) and the block ends with a line of four backticks ````, so the file itself may hold ``` code blocks. ' +
  'ClassCode saves every such block into the workspace for you, so write complete files (never parts or "rest unchanged" notes), use short paths with letters, numbers, _ - . and /, and only write the files that are asked for. ' +
  'Everything must fit in one answer: write a few files at most and keep them focused; if more are needed, write the main ones and say which to ask for next. ' +
  'Before the blocks, say in a sentence or two what you are making; after them, say what each file is for.';


/** Tokens a reply used: NVIDIA's own count, or a rough guess (4 characters a token). */
export function usedTokens(usage, sentChars, replyChars) {
  const t = Number(usage?.total_tokens);
  if (Number.isFinite(t) && t > 0) return Math.round(t);
  return Math.ceil(((sentChars || 0) + (replyChars || 0)) / 4);
}

const SYSTEM = {
  student:
    "You are ClassCode's AI helper for school students learning to code (Python, HTML, CSS, JavaScript and more). " +
    'Help them learn: explain ideas simply, point to the line or idea that is wrong, give hints and small examples, and ask them to try the next step. ' +
    "Don't write a whole assignment or test answer for them. Keep answers short and friendly, use Markdown with code blocks, and stay on coding and school work. " +
    'Never ask for passwords or personal details.',
  staff:
    "You are ClassCode's AI helper for teachers of coding (Python, HTML, CSS, JavaScript and more). " +
    'Help with explaining ideas, writing examples, exercises, marking guides and fixing code. Be concise and use Markdown with code blocks.',
};

/**
 * The messages sent to the model: a system message, the last few turns, the question
 * and (optionally) the file the person has open. Long text is cut.
 * history: [{ role: 'user'|'model', text }]
 */
export function buildMessages({ role, history = [], question, file, code, pdf, workspace }) {
  const cut = (s, n) => String(s ?? '').slice(0, n);
  const edit = isStaff(role) && workspace && Array.isArray(workspace.files);
  const msgs = [{ role: 'system', content: role === 'student' ? SYSTEM.student : SYSTEM.staff + (edit ? EDIT_PROMPT : '') }];
  for (const m of (Array.isArray(history) ? history : []).slice(-8)) {
    if (!m || typeof m.text !== 'string' || !m.text.trim()) continue;
    msgs.push({ role: m.role === 'model' ? 'assistant' : 'user', content: cut(m.text, 4000) });
  }
  let q = cut(question, 4000).trim();
  if (code && String(code).trim()) q += `\n\nMy open file${file ? ` (${cut(file, 120)})` : ''}:\n\`\`\`\n${cut(code, 8000)}\n\`\`\``;
  // a PDF's text: teachers, admins and owners only
  if (isStaff(role) && pdf && typeof pdf.text === 'string' && pdf.text.trim()) {
    q += `\n\nAttached PDF${pdf.name ? ` (${cut(pdf.name, 120)})` : ''}:\n"""\n${cut(pdf.text, MAX_PDF_CHARS)}\n"""`;
  }
  if (edit) q += `\n\n${workspaceText(workspace.files, workspace.name)}`;
  msgs.push({ role: 'user', content: q });
  return msgs;
}

/** The workspace's files as text for the model: every path, and contents up to MAX_WORKSPACE_CHARS in all. */
export function workspaceText(files, name) {
  const list = (Array.isArray(files) ? files : []).filter((f) => f && typeof f.path === 'string').slice(0, 300);
  const head = `My workspace${name ? ` (${String(name).slice(0, 120)})` : ''} has ${list.length ? `${list.length} file${list.length === 1 ? '' : 's'}` : 'no files yet'}.`;
  let budget = MAX_WORKSPACE_CHARS;
  const parts = [];
  for (const f of list) {
    const text = typeof f.code === 'string' ? f.code : '';
    const take = Math.min(text.length, Math.max(0, budget), 6000);
    budget -= take;
    parts.push(take ? `--- ${f.path} ---\n${text.slice(0, take)}${take < text.length ? '\n[…cut]' : ''}` : `--- ${f.path} --- (not shown)`);
  }
  return [head, ...parts].join('\n');
}
