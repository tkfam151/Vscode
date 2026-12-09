// 🗓 Plan the term: put each assignment in a week. It appears to students on
// that week's first day (scheduled publish), and can be due at the end of it.

import { h } from './assignments.js';

const DAY = 86400000;
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const thisMonday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
};
const at = (dateStr, time, addDays = 0) => {
  const d = new Date(`${dateStr}T${time || '08:00'}`);
  d.setDate(d.getDate() + addDays);
  return d;
};
const short = (d) => d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

export function termPlanView({ backend, page, classId }) {
  const err = h('p', { class: 'error', role: 'alert', hidden: true });
  const heading = h('h2', {}, '🗓 Plan the term');
  const start = h('input', { type: 'date', value: iso(thisMonday()), 'aria-label': 'First day of the term' });
  const weeks = h('input', { type: 'number', min: 1, max: 30, value: 10, class: 'pts', 'aria-label': 'Weeks' });
  const showTime = h('input', { type: 'time', value: '08:00', 'aria-label': 'Time it appears' });
  const setDue = h('input', { type: 'checkbox' });
  const dueDay = h('select', { 'aria-label': 'Due day' }, ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((d, i) => h('option', { value: i, selected: i === 4 }, d)));
  const dueTime = h('input', { type: 'time', value: '16:00', 'aria-label': 'Due time' });
  const rows = h('tbody');
  const board = h('div', { class: 'plan-board' });
  const msg = h('p', { class: 'small', role: 'status' });
  let list = [];
  const picks = new Map(); // id -> select

  const weekStart = (w) => at(start.value, '00:00', (w - 1) * 7);
  const weekOf = (publishAt) => {
    if (!publishAt || !start.value) return '';
    const w = Math.floor((Date.parse(publishAt) - weekStart(1)) / (7 * DAY)) + 1;
    return w >= 1 && w <= Number(weeks.value) ? String(w) : '';
  };
  const options = (sel) => [
    h('option', { value: '', selected: !sel }, 'Leave as it is'),
    h('option', { value: 'now', selected: sel === 'now' }, 'Show now (no date)'),
    ...Array.from({ length: Math.max(1, Math.min(30, Number(weeks.value) || 1)) }, (_, i) => h('option', { value: String(i + 1), selected: sel === String(i + 1) }, `Week ${i + 1} · ${short(weekStart(i + 1))}`)),
  ];
  const status = (a) => (!a.published ? 'Draft' : a.settings?.publishAt && Date.parse(a.settings.publishAt) > Date.now() ? `Appears ${new Date(a.settings.publishAt).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : 'Showing now');

  const drawBoard = () => {
    const n = Math.max(1, Math.min(30, Number(weeks.value) || 1));
    board.replaceChildren(
      ...Array.from({ length: n }, (_, i) => {
        const w = String(i + 1);
        const items = list.filter((a) => picks.get(a.id)?.value === w);
        return h('div', { class: `plan-week${items.length ? '' : ' empty'}` }, h('div', { class: 'plan-week-head' }, h('strong', {}, `Week ${w}`), h('span', { class: 'muted small' }, short(weekStart(i + 1)))), items.length ? items.map((a) => h('div', { class: 'plan-item' }, `${a.kind === 'quiz' ? '❓' : '💻'} ${a.title}`)) : h('span', { class: 'muted small' }, '—'));
      }),
    );
  };
  const drawRows = () => {
    rows.replaceChildren(
      ...list.map((a) => {
        const before = picks.get(a.id)?.value ?? weekOf(a.settings?.publishAt);
        const sel = h('select', { 'aria-label': `When ${a.title} appears`, onchange: drawBoard }, options(before));
        picks.set(a.id, sel);
        return h('tr', {}, h('td', {}, `${a.kind === 'quiz' ? '❓' : '💻'} ${a.title}`), h('td', { class: 'muted small' }, status(a)), h('td', {}, sel));
      }),
    );
    drawBoard();
  };
  const load = async () => {
    const [cls, all] = await Promise.all([backend.getRoster(classId).catch(() => null), backend.listAssignments(classId)]);
    if (cls) heading.textContent = `🗓 ${cls.class.name} · Plan the term`;
    list = all;
    // start on the Monday of the earliest planned date, if there is one in the future
    const firstPlanned = all.map((a) => a.settings?.publishAt).filter((x) => x && Date.parse(x) > Date.now() - 60 * DAY).sort()[0];
    if (firstPlanned) {
      const d = new Date(firstPlanned);
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
      if (d < thisMonday()) start.value = iso(d);
    }
    if (!list.length) rows.replaceChildren(h('tr', {}, h('td', { colspan: 3, class: 'muted' }, 'No assignments yet. Make some first (they can stay as drafts), then plan when each one appears.')));
    else drawRows();
  };
  start.onchange = weeks.onchange = () => drawRows();

  const save = h(
    'button',
    {
      class: 'btn primary',
      type: 'button',
      onclick: async () => {
        err.hidden = true;
        const plan = [];
        for (const a of list) {
          const v = picks.get(a.id)?.value;
          if (!v) continue;
          if (v === 'now') plan.push({ id: a.id, publishAt: null });
          else {
            const w = Number(v);
            const item = { id: a.id, publishAt: at(start.value, showTime.value, (w - 1) * 7).toISOString() };
            if (setDue.checked) item.dueAt = at(start.value, dueTime.value, (w - 1) * 7 + Number(dueDay.value)).toISOString();
            plan.push(item);
          }
        }
        if (!plan.length) return (msg.textContent = 'Pick a week for at least one assignment.');
        save.disabled = true;
        try {
          const n = await backend.planAssignments(classId, plan);
          msg.className = 'ok-line small';
          msg.textContent = `✓ Saved the plan for ${n} assignment${n === 1 ? '' : 's'}. Each one appears to students on its week's first day${setDue.checked ? ' and is due that week' : ''}.`;
          list = await backend.listAssignments(classId);
          picks.clear();
          drawRows();
        } catch (e) {
          err.textContent = e.message;
          err.hidden = false;
        }
        save.disabled = false;
      },
    },
    '💾 Save the plan',
  );
  load().catch((e) => ((err.textContent = e.message), (err.hidden = false)));
  return page(
    h('p', {}, h('a', { href: `#/class/${classId}` }, '← Back to the class')),
    heading,
    h('p', { class: 'muted' }, "Put each assignment in a week of the term. It stays hidden from students until that week's first day, then appears by itself. Drafts become published on their day."),
    h(
      'div',
      { class: 'card plan-settings' },
      h('label', {}, 'Term starts', start),
      h('label', {}, 'Weeks', weeks),
      h('label', {}, 'Appears at', showTime),
      h('div', { class: 'plan-due' }, h('label', { class: 'inline' }, setDue, ' Also set the due date:'), dueDay, h('span', {}, 'at'), dueTime, h('span', {}, 'of the same week')),
    ),
    err,
    h('div', { class: 'plan-layout' }, h('div', { class: 'card' }, h('table', { class: 'plan-table' }, h('thead', {}, h('tr', {}, h('th', {}, 'Assignment'), h('th', {}, 'Now'), h('th', {}, 'Appears in'))), rows), h('div', { class: 'row' }, save), msg), h('div', { class: 'card' }, h('h3', {}, 'The term at a glance'), board)),
  );
}
