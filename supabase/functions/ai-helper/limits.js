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

/** Longest reply, in tokens. */
export const MAX_REPLY = 1500;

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
export function replyTokens(left) {
  return left == null ? MAX_REPLY : Math.max(1, Math.min(MAX_REPLY, left));
}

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
export function buildMessages({ role, history = [], question, file, code, pdf }) {
  const cut = (s, n) => String(s ?? '').slice(0, n);
  const msgs = [{ role: 'system', content: role === 'student' ? SYSTEM.student : SYSTEM.staff }];
  for (const m of (Array.isArray(history) ? history : []).slice(-8)) {
    if (!m || typeof m.text !== 'string' || !m.text.trim()) continue;
    msgs.push({ role: m.role === 'model' ? 'assistant' : 'user', content: cut(m.text, 4000) });
  }
  let q = cut(question, 4000).trim();
  if (code && String(code).trim()) q += `\n\nMy open file${file ? ` (${cut(file, 120)})` : ''}:\n\`\`\`\n${cut(code, 8000)}\n\`\`\``;
  // a PDF's text: teachers, admins and owners only
  if (['teacher', 'admin', 'owner'].includes(role) && pdf && typeof pdf.text === 'string' && pdf.text.trim()) {
    q += `\n\nAttached PDF${pdf.name ? ` (${cut(pdf.name, 120)})` : ''}:\n"""\n${cut(pdf.text, MAX_PDF_CHARS)}\n"""`;
  }
  msgs.push({ role: 'user', content: q });
  return msgs;
}
