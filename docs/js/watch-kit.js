// ⌚ The small sums behind classcode.net/watch (tested in test/watch-kit.test.js). No page code here.

// The privacy notice's version: the same number as CONSENT_VERSION in privacy.js (a test checks it).
export const CONSENT = 1;

/** Is a school's feature on? The same rule as featureOn() in features.js, for features that are on unless switched off. */
export const on = (features, key) => !features || features[key] !== false;

/** Time left as 4:05 or 1:02:09, and the seconds (0 when it is over or not set). */
export function clock(end, now = Date.now()) {
  const left = end ? Math.max(0, Math.round((new Date(end) - now) / 1000)) : 0;
  const two = (n) => String(n).padStart(2, '0');
  const m = Math.floor(left / 60);
  return { left, text: m >= 60 ? `${Math.floor(m / 60)}:${two(m % 60)}:${two(left % 60)}` : `${m}:${two(left % 60)}` };
}

const dayNo = (d) => Math.round(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 86400000);

/** "Late", "Today 15:30", "Tomorrow", "Fri" or "9 Dec": short enough for a watch. */
export function dueText(iso, now = new Date()) {
  if (!iso) return 'No due date';
  const d = new Date(iso);
  if (d < now) return 'Late';
  const days = dayNo(d) - dayNo(now);
  if (days === 0) return `Today ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
  if (days === 1) return 'Tomorrow';
  return days < 7 ? d.toLocaleDateString('en-GB', { weekday: 'short' }) : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

/** A student's work, split into what is still to do (soonest first) and what has come back with a mark. */
export function myWork(list) {
  const shown = list.filter((a) => a.published !== false);
  const done = (a) => a.mine?.status === 'turned_in' || a.mine?.status === 'returned';
  return {
    todo: shown.filter((a) => !done(a)).sort((a, b) => (a.dueAt ? Date.parse(a.dueAt) : Infinity) - (b.dueAt ? Date.parse(b.dueAt) : Infinity)),
    back: shown.filter((a) => a.mine?.status === 'returned').sort((a, b) => Date.parse(b.mine.returnedAt || 0) - Date.parse(a.mine.returnedAt || 0)),
  };
}

/** Today's date here as 2026-12-31, the way attendance days are kept. */
export const today = (d = new Date()) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

/** Who opened their workspace today, and who hasn't yet. */
export function whoIsHere(students, attendance, day = today()) {
  const seen = new Set(attendance.filter((a) => a.day === day).map((a) => a.workspaceId));
  return { here: students.filter((s) => seen.has(s.workspaceId)), away: students.filter((s) => !seen.has(s.workspaceId)) };
}

/** Work waiting for a mark: [{ title, n }], most first, and the total. */
export function toMark(list) {
  const items = list.filter((a) => a.toMark > 0).map((a) => ({ title: a.title, n: a.toMark })).sort((a, b) => b.n - a.n);
  return { items, total: items.reduce((t, a) => t + a.n, 0) };
}

/** The lesson on now, or the next one. */
export const nextLesson = (list, now = Date.now()) => list.filter((s) => Date.parse(s.endsAt) > now).sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))[0] || null;

export function lessonText(s, now = new Date()) {
  const a = new Date(s.startsAt);
  const hm = a.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  if (a <= now) return `On now, until ${new Date(s.endsAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;
  const days = dayNo(a) - dayNo(now);
  return `${days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : a.toLocaleDateString('en-GB', days < 7 ? { weekday: 'short' } : { day: 'numeric', month: 'short' })} ${hm}`;
}

/** A random name that hasn't been picked yet; everyone goes back in once all have been. */
export function pickName(names, used, rnd = Math.random) {
  if (!names.length) return { name: null, used: [] };
  const left = names.filter((n) => !used.includes(n));
  const pool = left.length ? left : names;
  const name = pool[Math.floor(rnd() * pool.length)];
  return { name, used: left.length ? [...used, name] : [name] };
}

/** Who is on ClassCode right now and who has a hand up, from the class's live channel. */
export function liveNow(states, students) {
  const online = new Set(states.map((s) => s.workspaceId).filter(Boolean));
  const up = new Map(states.filter((s) => s.hand && s.workspaceId).map((s) => [s.workspaceId, typeof s.note === 'string' ? s.note.slice(0, 120) : '']));
  return { online: online.size, hands: students.filter((s) => up.has(s.workspaceId)).map((s) => ({ name: s.displayName, note: up.get(s.workspaceId) })) };
}
