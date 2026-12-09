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

/** Points a student gets for one question. */
export function scoreQuestion(q, ans, right) {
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
    case 'predict': {
      const o = (x) => String(x ?? '').replace(/\r/g, '').replace(/[ \t]+(\n|$)/g, '$1').replace(/^[ \n\t]+|[ \n\t]+$/g, '');
      return o(ans) === o(right) ? pts : 0;
    }
    default:
      return JSON.stringify(ans) === JSON.stringify(right) ? pts : 0;
  }
}
