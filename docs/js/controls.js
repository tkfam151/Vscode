// Class controls (lock screens, test mode, timer), adding students by email,
// and attendance. Dashboard pages for teachers.

import { h } from './assignments.js';

const errorBox = () => h('p', { class: 'error', role: 'alert', hidden: true });
const showError = (box, e) => {
  box.textContent = e.message;
  box.hidden = false;
};

export const countdown = (end) => {
  const left = Math.max(0, Math.round((new Date(end) - Date.now()) / 1000));
  const m = Math.floor(left / 60);
  const s = left % 60;
  return { left, text: m >= 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}` };
};

/** Lock screens, test mode and a countdown on every student's screen. */
export function classControlsCard({ backend, classId, channel }) {
  const err = errorBox();
  let state = { locked: false, lockMessage: '', testMode: false, timerEnd: null, timerLabel: '' };
  const lockBtn = h('button', { class: 'btn' });
  const lockMsg = h('input', { placeholder: 'Message on the locked screens, e.g. "Eyes on me 👀"', maxlength: 300 });
  const testBtn = h('button', { class: 'btn' });
  const mins = h('input', { type: 'number', min: 0.5, max: 600, step: 'any', value: 10, class: 'pts', 'aria-label': 'Minutes' });
  const label = h('input', { placeholder: 'What for, e.g. "Quiz"', maxlength: 80 });
  const timerBtn = h('button', { class: 'btn' });
  const timerShow = h('span', { class: 'timer-pill', hidden: true });
  const objective = h('input', { placeholder: 'Today we will… e.g. "use a for loop to repeat code"', maxlength: 300, 'aria-label': "Today's learning objective" });
  const objBtn = h('button', { class: 'btn', type: 'button', onclick: () => set({ objective: objective.value.trim() }) }, '🎯 Show');
  let tick = null;

  const set = async (changes) => {
    err.hidden = true;
    try {
      state = (await backend.setClassState(classId, changes)) || { ...state, ...changes };
      channel.send('state', state); // students' screens change at once
      draw();
    } catch (e) {
      showError(err, e);
    }
  };
  lockBtn.onclick = () => set({ locked: !state.locked, lockMessage: lockMsg.value.trim() });
  testBtn.onclick = () => {
    if (!state.testMode || confirm('Turn test mode off? Students will see learning materials again.')) set({ testMode: !state.testMode });
  };
  timerBtn.onclick = () => {
    if (state.timerEnd && new Date(state.timerEnd) > Date.now()) return set({ timerEnd: null, timerLabel: '' });
    const m = Number(mins.value);
    if (!(m > 0)) return showError(err, new Error('Enter how many minutes'));
    set({ timerEnd: new Date(Date.now() + m * 60000).toISOString(), timerLabel: label.value.trim() });
  };

  function draw() {
    lockBtn.textContent = state.locked ? '🔓 Unlock screens' : '🔒 Lock screens';
    lockBtn.className = state.locked ? 'btn danger' : 'btn';
    if (document.activeElement !== lockMsg) lockMsg.value = state.lockMessage || '';
    if (document.activeElement !== objective) objective.value = state.objective || '';
    objBtn.textContent = state.objective ? '🎯 Update' : '🎯 Show';
    testBtn.textContent = state.testMode ? '📝 Test mode is ON (turn off)' : '📝 Start test mode';
    testBtn.className = state.testMode ? 'btn danger' : 'btn';
    const running = state.timerEnd && new Date(state.timerEnd) > Date.now();
    timerBtn.textContent = running ? '⏹ Stop timer' : '⏱ Start timer';
    clearInterval(tick);
    timerShow.hidden = !state.timerEnd;
    if (state.timerEnd) {
      const paint = () => {
        const c = countdown(state.timerEnd);
        timerShow.textContent = c.left ? `⏱ ${state.timerLabel ? state.timerLabel + ' · ' : ''}${c.text} left` : `⏱ ${state.timerLabel || 'Timer'}: time's up`;
        if (!c.left) {
          clearInterval(tick);
          timerBtn.textContent = '⏱ Start timer';
        }
      };
      paint();
      tick = setInterval(paint, 1000);
    }
  }
  backend
    .classState(classId)
    .then((s) => {
      if (s) state = s;
      draw();
    })
    .catch((e) => showError(err, e));
  draw();

  const el = h(
    'div',
    { class: 'card controls-card' },
    h('div', { class: 'row spread' }, h('h3', {}, '🎛 Class controls'), timerShow),
    h('div', { class: 'control-row' }, lockBtn, lockMsg),
    h('div', { class: 'control-row', 'data-feature': 'objective' }, objBtn, objective, h('button', { class: 'btn small', type: 'button', title: 'Hide the objective', onclick: () => ((objective.value = ''), set({ objective: '' })) }, '✕')),
    h('div', { class: 'control-row' }, (testBtn.title = 'Hides learning materials during a test, and shows "Test mode" on every screen.', testBtn), h('span', { class: 'control-gap' }), timerBtn, mins, h('span', { class: 'muted small' }, 'min'), label),
    err,
  );
  return { el, stop: () => clearInterval(tick) };
}

/** Students added by email: they're put in the class when they first sign in (with Google or a password). */
export function invitesCard({ backend, classId, onChange }) {
  const err = errorBox();
  const list = h('ul', { class: 'invite-list' });
  const text = h('textarea', {
    rows: 4,
    placeholder: 'One student per line: an email address, or "Name, email" (you can paste columns from a spreadsheet or a class list)',
  });
  const file = h('input', { type: 'file', accept: '.csv,.txt,text/csv', hidden: true });
  const note = h('p', { class: 'small muted' });
  const load = async () => {
    const inv = await backend.listInvites(classId);
    list.replaceChildren(
      ...(inv.length
        ? [
            h('li', { class: 'muted small' }, `Waiting to sign in for the first time (${inv.length}):`),
            ...inv.map((i) =>
              h(
                'li',
                { class: 'invite' },
                h('span', {}, i.name ? `${i.name} · ` : '', h('code', {}, i.email)),
                h(
                  'button',
                  {
                    class: 'icon',
                    title: 'Remove',
                    onclick: async () => {
                      await backend.removeInvite(classId, i.email).catch((e) => showError(err, e));
                      load();
                    },
                  },
                  '✕',
                ),
              ),
            ),
          ]
        : []),
    );
  };
  const parse = (raw) => {
    const people = [];
    for (const line of raw.split(/\r?\n/)) {
      const cells = line.split(/[,;\t]/).map((c) => c.trim().replace(/^"|"$/g, ''));
      const email = cells.find((c) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c));
      if (!email) continue; // header rows and blank lines
      const name = cells.filter((c) => c && c !== email).join(' ').slice(0, 60);
      people.push({ email: email.toLowerCase(), name });
    }
    return people;
  };
  const add = async (raw) => {
    err.hidden = true;
    const people = parse(raw);
    if (!people.length) return showError(err, new Error('No email addresses found.'));
    try {
      const r = await backend.addInvites(classId, people);
      note.textContent = `Added ${r.added} student${r.added === 1 ? '' : 's'}${people.length > r.added ? ` (${people.length - r.added} already on the list)` : ''}. They join this class automatically when they first sign in, with Google or with an account they make using that email.`;
      text.value = '';
      await load();
      onChange?.();
    } catch (e) {
      showError(err, e);
    }
  };
  file.onchange = async () => {
    if (file.files[0]) await add(await file.files[0].text());
    file.value = '';
  };
  load().catch(() => {});
  return h(
    'details',
    { class: 'card invites-card' },
    h('summary', {}, h('strong', {}, '👥 Add students by email'), h('span', { class: 'muted small' }, ' (instead of a join code)')),
    text,
    h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => add(text.value) }, 'Add students'), h('button', { class: 'btn', onclick: () => file.click() }, '⬆ Upload a CSV class list'), file),
    note,
    err,
    list,
  );
}

/** Who opened their workspace on which day, for the last few weeks. */
export function attendanceView({ backend, page, classId }) {
  const err = errorBox();
  const title = h('h2', {}, 'Attendance');
  const days = h('select', {}, h('option', { value: 7 }, 'Last 7 days'), h('option', { value: 14, selected: true }, 'Last 14 days'), h('option', { value: 30 }, 'Last 30 days'), h('option', { value: 90 }, 'Last 90 days'));
  const wrap = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  const exportBtn = h('button', { class: 'btn' }, '⬇ Export CSV');
  const view = page(h('p', {}, h('a', { href: `#/class/${classId}` }, '← Back to the class')), h('div', { class: 'row spread' }, title, h('div', { class: 'row' }, days, exportBtn)), h('p', { class: 'muted' }, 'A tick means the student had their workspace open that day. Hover over it for when, and about how many minutes they were active.'), err, wrap);
  let rows = [];
  let cols = [];
  let students = [];
  const load = async () => {
    const [roster, att] = await Promise.all([backend.getRoster(classId), backend.attendance(classId, Number(days.value))]);
    title.textContent = `${roster.class.name} · Attendance`;
    students = roster.students;
    rows = att;
    // days when anyone in the class was there, newest first, plus today
    const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    cols = [...new Set([today, ...att.map((a) => a.day)])].sort().reverse();
    if (!students.length) return wrap.replaceChildren(h('p', { class: 'muted' }, 'No students yet.'));
    const fmtDay = (d) => new Date(d + 'T12:00').toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
    const time = (iso) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    wrap.replaceChildren(
      h(
        'div',
        { class: 'gb-scroll' },
        h(
          'table',
          { class: 'gradebook attendance' },
          h('thead', {}, h('tr', {}, h('th', { class: 'sticky' }, 'Student'), h('th', {}, 'Days'), ...cols.map((d) => h('th', { class: d === today ? 'today' : '' }, d === today ? 'Today' : fmtDay(d))))),
          h(
            'tbody',
            {},
            students.map((st) => {
              const mine = rows.filter((r) => r.workspaceId === st.workspaceId);
              return h(
                'tr',
                {},
                h('td', { class: 'sticky' }, h('strong', {}, st.displayName)),
                h('td', {}, String(mine.length)),
                ...cols.map((d) => {
                  const r = mine.find((x) => x.day === d);
                  return h('td', { class: 'att ' + (r ? 'here' : 'away'), title: r ? `${time(r.firstSeen)}–${time(r.lastSeen)}, about ${r.minutes} min active` : 'Not seen' }, r ? `✓ ${r.minutes}m` : '·');
                }),
              );
            }),
          ),
        ),
      ),
    );
  };
  exportBtn.onclick = () => {
    const q = (x) => (/[",\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x);
    const lines = [['Student', ...cols].map(q).join(',')];
    for (const st of students) lines.push([st.displayName, ...cols.map((d) => {
      const r = rows.find((x) => x.workspaceId === st.workspaceId && x.day === d);
      return r ? `present (${r.minutes} min)` : '';
    })].map(q).join(','));
    const a = h('a', { href: URL.createObjectURL(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv' })), download: `${title.textContent.replace(/[^\w.-]+/g, '_')}.csv` });
    document.body.append(a);
    a.click();
    a.remove();
  };
  days.onchange = () => load().catch((e) => showError(err, e));
  load().catch((e) => showError(err, e));
  return view;
}
