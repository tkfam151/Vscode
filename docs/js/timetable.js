// ⏰ Timetable: a class opens by itself at its lesson times and locks again
// afterwards. Stored with the class state as
//   { on, tz, early, lessons: [{ day: 1-7 (Mon-Sun), from: 'HH:MM', to: 'HH:MM' }] }
// The teacher's own 🔒 Lock screens still works on top of it.

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const TZ = 'Asia/Bangkok';
const mins = (t) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t || '');
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

/** The weekday (1 = Monday) and minute of the day in the timetable's time zone. */
export function localNow(tz = TZ, now = new Date()) {
  let parts;
  try {
    parts = new Intl.DateTimeFormat('en-GB', { timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  } catch {
    parts = new Intl.DateTimeFormat('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  }
  const get = (t) => parts.find((p) => p.type === t)?.value;
  return { day: DAYS.indexOf(get('weekday')) + 1, minute: Number(get('hour')) * 60 + Number(get('minute')) };
}

export const cleanLessons = (lessons) =>
  (Array.isArray(lessons) ? lessons : [])
    .map((l) => ({ day: Number(l.day), from: String(l.from || ''), to: String(l.to || '') }))
    .filter((l) => l.day >= 1 && l.day <= 7 && mins(l.from) != null && mins(l.to) != null && mins(l.to) > mins(l.from))
    .sort((a, b) => a.day - b.day || mins(a.from) - mins(b.from))
    .slice(0, 40);

/** { on, open, lesson, next } — open is true when the timetable is off. */
export function ttStatus(tt, now = new Date()) {
  const lessons = cleanLessons(tt?.lessons);
  if (!tt?.on || !lessons.length) return { on: false, open: true };
  const early = Math.max(0, Math.min(30, Number(tt.early) || 0));
  const { day, minute } = localNow(tt.tz || TZ, now);
  const lesson = lessons.find((l) => l.day === day && minute >= mins(l.from) - early && minute < mins(l.to));
  if (lesson) return { on: true, open: true, lesson };
  // the next lesson, looking up to a week ahead
  const at = (l) => (((l.day - day + 7) % 7) * 1440 + mins(l.from) - early - minute + 7 * 1440) % (7 * 1440);
  const next = lessons.slice().sort((a, b) => at(a) - at(b))[0];
  return { on: true, open: false, next };
}

export const lessonLabel = (l) => (l ? `${DAYS[l.day - 1]} ${l.from}–${l.to}` : '');

/** The message on a locked screen when the timetable has closed the class. */
export const closedMessage = (s) => (s.next ? `⏰ This class is closed until the next lesson: ${DAYS[s.next.day - 1]} ${s.next.from}.` : '⏰ This class is closed outside lesson times.');

function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k === 'value') e.value = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c);
  return e;
}

/** The teacher's card: lesson times, and whether the class opens and locks by itself. */
export function timetableCard({ backend, classId, channel }) {
  const msg = h('p', { class: 'small', role: 'status' });
  const status = h('p', { class: 'small tt-status' });
  const onBox = h('input', { type: 'checkbox' });
  const early = h('input', { type: 'number', min: 0, max: 30, value: 5, class: 'pts', 'aria-label': 'Minutes early' });
  const rows = h('div', { class: 'tt-rows' });
  let state = null;
  let timer = null;

  const row = (l = { day: 1, from: '09:00', to: '09:50' }) => {
    const day = h('select', { 'aria-label': 'Day' }, DAYS.map((d, i) => h('option', { value: i + 1 }, d)));
    day.value = String(l.day);
    const r = h(
      'div',
      { class: 'tt-row' },
      day,
      h('input', { type: 'time', value: l.from, 'aria-label': 'From' }),
      h('span', { class: 'muted' }, 'to'),
      h('input', { type: 'time', value: l.to, 'aria-label': 'To' }),
      h('button', { class: 'icon', type: 'button', title: 'Remove this lesson', onclick: () => r.remove() }, '✕'),
    );
    rows.append(r);
  };
  const read = () =>
    [...rows.children].map((r) => {
      const [d, f, , t] = r.children;
      return { day: Number(d.value), from: f.value, to: t.value };
    });
  const paint = () => {
    const s = ttStatus({ on: onBox.checked, early: early.value, lessons: read() });
    status.textContent = !s.on ? 'Off: the class is open unless you lock the screens.' : s.open ? `🟢 Open now (${lessonLabel(s.lesson)}).` : `🔒 Closed now. Opens ${DAYS[s.next.day - 1]} ${s.next.from}.`;
  };
  rows.addEventListener('input', paint);
  onBox.addEventListener('change', paint);

  const el = h(
    'div',
    { class: 'card timetable-card' },
    h('h3', {}, '⏰ Timetable'),
    h('p', { class: 'muted small' }, "Students' workspaces open by themselves at lesson times and lock again afterwards (Thailand time). Your own 🔒 Lock screens still works during lessons."),
    h('label', { class: 'inline' }, onBox, ' Open and lock this class by itself'),
    rows,
    h('div', { class: 'row' }, h('button', { class: 'btn small', type: 'button', onclick: () => (row(read().at(-1) || undefined), paint()) }, '＋ Add a lesson'), h('label', { class: 'small' }, 'Open ', early, ' min early')),
    status,
    h(
      'button',
      {
        class: 'btn primary',
        type: 'button',
        onclick: async () => {
          const lessons = cleanLessons(read());
          if (onBox.checked && !lessons.length) return (msg.textContent = '⚠ Add at least one lesson (the end must be after the start).');
          try {
            state = await backend.setClassState(classId, { timetable: { on: onBox.checked, tz: TZ, early: Number(early.value) || 0, lessons } });
            channel?.send('state', state);
            msg.textContent = '✓ Saved';
          } catch (e) {
            msg.textContent = '⚠ ' + e.message;
          }
        },
      },
      'Save timetable',
    ),
    msg,
  );
  backend
    .classState(classId)
    .then((s) => {
      state = s;
      const tt = s?.timetable || {};
      onBox.checked = !!tt.on;
      early.value = tt.early ?? 5;
      for (const l of cleanLessons(tt.lessons)) row(l);
      if (!rows.children.length) row();
      paint();
    })
    .catch((e) => (msg.textContent = '⚠ ' + e.message));
  timer = setInterval(paint, 30000);
  return { el, stop: () => clearInterval(timer) };
}
