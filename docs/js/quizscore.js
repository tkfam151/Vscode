// Marking one quiz question: the same rules as public.quiz_score() in schema.sql.
// Fill in the blank, label a picture and matching give part marks (per blank / label / pair).

const norm = (x) => String(x ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
const alts = (r) => (Array.isArray(r) ? r : [r]);
const round2 = (x) => Math.round(x * 100) / 100;

/** A number from what a student typed: 12, -3.5, 1,000 or a fraction like 3/4. */
export function toNumber(text) {
  const t = String(text ?? '').trim().replace(/,/g, '');
  if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t);
  const m = /^(-?\d+)\s*\/\s*(\d+)$/.exec(t);
  if (m && Number(m[2]) !== 0) return Number(m[1]) / Number(m[2]);
  return null;
}

// ---------------------------------------------------------------- 🎲 variants --
// A "number with variants" question has {letters} that become numbers, different
// for each student but always the same for that student (the same as cc_calc() in schema.sql).
let quizUser = '';
/** Who is answering: their numbers come from their account id. */
export const setQuizUser = (id) => (quizUser = String(id || ''));
const fnv = (text) => {
  let x = 2166136261;
  for (const c of text) x = Math.imul(x ^ c.charCodeAt(0), 16777619) >>> 0;
  return x;
};
/** The numbers one student gets: { a: 7, b: 3 }. */
export function variantValues(q, who = quizUser) {
  const out = {};
  for (const [name, [lo, hi]] of Object.entries(q.vars || {})) out[name] = lo + (fnv(`${who}:${q.id}:${name}`) % (hi - lo + 1));
  return out;
}
/** The question with the student's numbers in it. */
export const variantText = (text, values) => String(text || '').replace(/\{([a-z])\}/g, (m, n) => (n in values ? String(values[n]) : m));
/** Works out a formula like "{a} + {b} * 2" with these numbers; null if it can't. */
export function calcAnswer(formula, values) {
  const expr = variantText(formula, values).replace(/\s+/g, ' ').trim();
  if (!expr || !/^[0-9+\-*/(). %]+$/.test(expr) || expr.includes('//') || /(^|[^0-9.])0\d/.test(expr)) return null;
  try {
    const v = Function(`"use strict"; return (${expr});`)();
    return Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

/** Points a student gets for one question. */
export function scoreQuestion(q, ans, right, who = quizUser) {
  const pts = Number(q.points ?? 1);
  if (ans == null || right == null) return 0;
  switch (q.type) {
    case 'short':
      return alts(right).some((r) => String(r).trim().toLowerCase() === String(ans).trim().toLowerCase()) ? pts : 0;
    case 'multi':
      return Array.isArray(ans) && Array.isArray(right) && [...ans].sort().join('\u0000') === [...right].sort().join('\u0000') ? pts : 0;
    case 'blanks':
    case 'label':
    case 'match': {
      if (!Array.isArray(ans) || !Array.isArray(right) || !right.length) return 0;
      const n = right.filter((r, i) => alts(r).some((x) => norm(x) === norm(ans[i]))).length;
      return round2((pts * n) / right.length);
    }
    case 'order':
      return Array.isArray(ans) && Array.isArray(right) && ans.length === right.length && ans.every((x, i) => norm(x) === norm(right[i])) ? pts : 0;
    case 'number': {
      const v = toNumber(ans);
      return v != null && Math.abs(v - Number(right.value)) <= (Number(right.tol) || 0) + 1e-9 ? pts : 0;
    }
    case 'calc': {
      const v = toNumber(ans);
      const r = calcAnswer(right.formula, variantValues(q, who));
      return v != null && r != null && Math.abs(v - r) <= Math.max(Number(right.tol) || 0, 0.005) + 1e-9 ? pts : 0;
    }
    case 'trace': {
      // a share of the points for each filled-in cell of the answer; empty cells don't count
      if (!Array.isArray(ans) || !Array.isArray(right)) return 0;
      const filled = right.map((r, i) => [r, i]).filter(([r]) => norm(r));
      if (!filled.length) return 0;
      return round2((pts * filled.filter(([r, i]) => norm(r) === norm(ans[i])).length) / filled.length);
    }
    case 'faded': {
      // a share of the points for each gap; spaces don't matter, || separates other right answers
      if (!Array.isArray(ans) || !Array.isArray(right) || !right.length) return 0;
      const same = (a, b) => String(b ?? '').split('||').some((alt) => alt.trim() !== '' && alt.replace(/\s+/g, '') === String(a ?? '').replace(/\s+/g, ''));
      return round2((pts * right.filter((r, i) => same(ans[i], r)).length) / right.length);
    }
    case 'predict': {
      const o = (x) => String(x ?? '').replace(/\r/g, '').replace(/[ \t]+(\n|$)/g, '$1').replace(/^[ \n\t]+|[ \n\t]+$/g, '');
      return o(ans) === o(right) ? pts : 0;
    }
    default:
      return JSON.stringify(ans) === JSON.stringify(right) ? pts : 0;
  }
}
