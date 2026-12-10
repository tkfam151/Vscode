// More classroom tools: the checklist before handing in, the student's calendar,
// code snippets, and "common errors right now" for the live lesson.

import { h } from './assignments.js';
import { classWork } from './aids.js';
import { featureOn } from './features.js';

/** Before handing in: the student ticks every item first. Resolves true to go ahead. */
export function askChecklist(items = [], title = 'Before you hand in') {
  if (!items.length) return Promise.resolve(true);
  return new Promise((resolve) => {
    const boxes = items.map((t) => h('input', { type: 'checkbox' }));
    const go = h('button', { type: 'button', class: 'btn primary', disabled: true }, 'Hand in');
    const close = (ok) => {
      dlg.close();
      dlg.remove();
      resolve(ok);
    };
    const update = () => (go.disabled = !boxes.every((b) => b.checked));
    boxes.forEach((b) => b.addEventListener('change', update));
    go.onclick = () => close(true);
    const dlg = h(
      'dialog',
      { class: 'checklist-dialog card', 'aria-label': title },
      h('h3', {}, `✅ ${title}`),
      h('p', { class: 'muted small' }, 'Tick each one when it is true.'),
      ...items.map((t, i) => h('label', { class: 'inline check-line' }, boxes[i], ' ', t)),
      h('div', { class: 'row' }, go, h('button', { type: 'button', class: 'btn', onclick: () => close(false) }, 'Not yet')),
    );
    dlg.addEventListener('cancel', () => close(false));
    document.body.append(dlg);
    dlg.showModal();
  });
}

// ------------------------------------------------------------ 🗓 My calendar --

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** A month of everything due across a student's classes, with school holidays. */
/** A calendar (.ics) file: one event at each due time, with a reminder the day before. */
export function icsFile(events) {
  const esc = (t) => String(t).replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, '\\n');
  const stamp = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const fold = (line) => line.match(/.{1,70}/g).join('\r\n ');
  const now = stamp(new Date());
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ClassCode//Due dates//EN', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:ClassCode due dates',
    ...events.flatMap((e) => [
      'BEGIN:VEVENT', `UID:${e.id}@classcode`, `DTSTAMP:${now}`, `DTSTART:${stamp(e.at)}`, `DTEND:${stamp(new Date(e.at.getTime() + 15 * 60000))}`,
      fold(`SUMMARY:${esc(`Due: ${e.title}`)}`), fold(`URL:${e.url}`),
      'BEGIN:VALARM', 'ACTION:DISPLAY', fold(`DESCRIPTION:${esc(`Due tomorrow: ${e.title}`)}`), 'TRIGGER:-P1D', 'END:VALARM',
      'END:VEVENT',
    ]),
    'END:VCALENDAR',
  ].join('\r\n');
}

export function calendarView({ backend, page, me }) {
  let month = new Date();
  month.setDate(1);
  const title = h('h3', {});
  const grid = h('div', { class: 'cal-grid' });
  const list = h('div', { class: 'cal-list' });
  let data = [];
  const draw = () => {
    title.textContent = `${MONTHS[month.getMonth()]} ${month.getFullYear()}`;
    const byDay = {};
    const holidays = {};
    for (const { c, work } of data) {
      for (const x of c.holidays || []) holidays[x.date] = x.name || 'Holiday';
      for (const a of work) if (a.dueAt && a.published !== false) (byDay[ymd(new Date(a.dueAt))] ||= []).push({ a, c });
    }
    const start = new Date(month);
    start.setDate(1 - ((start.getDay() + 6) % 7)); // weeks start on Monday
    const today = ymd(new Date());
    const cells = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      const k = ymd(d);
      const items = byDay[k] || [];
      cells.push(
        h(
          'div',
          { class: `cal-day${d.getMonth() !== month.getMonth() ? ' other' : ''}${k === today ? ' today' : ''}${holidays[k] ? ' holiday' : ''}` },
          h('span', { class: 'cal-num' }, String(d.getDate())),
          holidays[k] && h('span', { class: 'cal-hol' }, `🏖 ${holidays[k]}`),
          ...items.map(({ a, c }) => {
            const done = ['turned_in', 'graded', 'returned'].includes(a.mine?.status);
            return h('a', { class: `cal-item${done ? ' done' : new Date(a.dueAt) < new Date() ? ' late' : ''}`, href: `#/assignment/${a.id}`, title: `${c.name}: ${a.title}`, style: c.orgColor ? `border-left-color:${c.orgColor}` : '' }, `${done ? '✓ ' : ''}${a.title}`);
          }),
        ),
      );
    }
    grid.replaceChildren(...['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((x) => h('div', { class: 'cal-head' }, x)), ...cells);
    const inMonth = Object.entries(byDay)
      .filter(([k]) => k.startsWith(ymd(month).slice(0, 7)))
      .sort();
    list.replaceChildren(
      ...(inMonth.length ? inMonth.flatMap(([k, items]) => items.map(({ a, c }) => h('p', { class: 'small' }, h('strong', {}, `${Number(k.slice(8))} ${MONTHS[month.getMonth()].slice(0, 3)}`), ` · ${c.name}: `, h('a', { href: `#/assignment/${a.id}` }, a.title)))) : [h('p', { class: 'muted' }, 'Nothing due this month.')]),
    );
  };
  const move = (n) => {
    month = new Date(month.getFullYear(), month.getMonth() + n, 1);
    draw();
  };
  classWork(backend, me.id)
    .then((x) => {
      data = x.filter((y) => featureOn(y.c.features, 'duecalendar'));
      draw();
    })
    .catch(() => {});
  draw();
  // 📅 every due date as a calendar file, for Google Calendar, Outlook or a phone
  const icsBtn = h('button', {
    class: 'btn small', type: 'button', 'data-feature': 'icsfeed', title: 'Download every due date as a file to add to Google Calendar, Outlook or your phone',
    onclick: () => {
      const text = icsFile(data.flatMap(({ c, work }) => work.filter((a) => a.dueAt && a.published !== false).map((a) => ({ id: a.id, title: `${a.title} (${c.name})`, at: new Date(a.dueAt), url: `${location.origin}${location.pathname}#/assignment/${a.id}` }))));
      const link = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'text/calendar' })), download: 'classcode-due-dates.ics' });
      link.click();
    },
  }, '📅 Add to my calendar app');
  return page(
    h('p', {}, h('a', { href: '#' }, '← My classes')),
    h('div', { class: 'row spread' }, h('h2', {}, '🗓 My calendar'), icsBtn),
    h('p', { class: 'muted small', 'data-feature': 'icsfeed' }, '📅 Add to my calendar app downloads a file; open it (or import it in Google Calendar or Outlook) to see due dates there. Download it again when new work is set.'),
    h('div', { class: 'row cal-bar' }, h('button', { class: 'btn small', onclick: () => move(-1), 'aria-label': 'Previous month' }, '←'), title, h('button', { class: 'btn small', onclick: () => move(1), 'aria-label': 'Next month' }, '→'), h('button', { class: 'btn small', onclick: () => ((month = new Date()), month.setDate(1), draw()) }, 'Today')),
    grid,
    list,
  );
}

// ------------------------------------------- 🔥 common errors right now --

const WHAT = {
  SyntaxError: 'Python could not read a line: often a missing bracket, quote or colon.',
  IndentationError: 'The spaces at the start of a line are wrong: lines inside if, for, while and def need 4 more spaces.',
  TabError: 'Tabs and spaces are mixed at the start of lines. Use spaces only.',
  NameError: 'A name is used before it is made, or it is spelled differently (Python cares about capital letters).',
  TypeError: 'Two kinds of value that do not go together, e.g. adding a number to text. Use int() or str().',
  ValueError: 'The right kind of value but a wrong one, e.g. int("hello").',
  IndexError: 'Asking for an item past the end of a list. Lists start at 0.',
  KeyError: 'Asking a dictionary for a key it does not have.',
  ZeroDivisionError: 'Dividing by zero.',
  AttributeError: 'Using a method or property that this kind of value does not have.',
  ModuleNotFoundError: 'Importing a module that does not exist, or is spelled wrong.',
  FileNotFoundError: 'Opening a file that is not there: check the name and the folder.',
  RecursionError: 'A function kept calling itself without stopping.',
  UnboundLocalError: 'A variable is used inside a function before it gets a value there.',
  ReferenceError: 'JavaScript: a name is used before it is made, or is spelled differently.',
};

/** Live lesson: which errors the class is hitting in the last 20 minutes, with who and what it means. */
export function commonErrorsCard({ backend, classId }) {
  const body = h('div', {}, h('p', { class: 'muted small' }, 'Loading…'));
  const card = h('details', { class: 'card common-errors', 'data-feature': 'commonerrors', open: true }, h('summary', {}, h('strong', {}, '🔥 Common errors right now')), body);
  const load = async () => {
    const list = await backend.classErrors(classId, 20);
    body.replaceChildren(
      ...(list.length
        ? list.slice(0, 6).map((x) =>
            h(
              'div',
              { class: 'err-row' },
              h('div', { class: 'row spread' }, h('code', {}, x.kind), h('span', { class: 'pill' }, `${x.students.length} student${x.students.length === 1 ? '' : 's'}`)),
              WHAT[x.kind] && h('p', { class: 'small' }, `💡 ${WHAT[x.kind]}`),
              h('p', { class: 'muted small' }, x.students.join(', ')),
            ),
          )
        : [h('p', { class: 'muted small' }, 'No errors in the last 20 minutes. 🎉')]),
      h('p', { class: 'muted small' }, 'From students\' programs that stopped with an error in the last 20 minutes. Updates every 30 seconds.'),
    );
  };
  load().catch(() => body.replaceChildren(h('p', { class: 'muted small' }, 'Could not load the errors.')));
  const t = setInterval(() => (card.isConnected ? load().catch(() => {}) : clearInterval(t)), 30000);
  return card;
}

// ------------------------------------------------------- 🙋 peer helpers --

/** In the workspace's Help tab: offer to help classmates, and see who can help. */
export function peerHelpers({ backend, classId, me }) {
  const list = h('div', { class: 'helpers-list' });
  const topic = h('input', { maxlength: 60, placeholder: 'What you can help with, e.g. loops (optional)' });
  const btn = h('button', { class: 'btn small', type: 'button' });
  let mine = false;
  const load = async () => {
    const all = await backend.listHelpers(classId);
    mine = all.some((x) => x.studentId === me.id);
    btn.textContent = mine ? '✋ Stop offering help' : '🙋 I finished: I can help others';
    topic.hidden = mine;
    const others = all.filter((x) => x.studentId !== me.id);
    list.replaceChildren(
      ...(others.length
        ? others.map((x) => h('p', { class: 'small helper' }, '🙋 ', h('strong', {}, x.name), x.topic ? ` · ${x.topic}` : ''))
        : [h('p', { class: 'muted small' }, 'Nobody is offering help right now.')]),
    );
  };
  btn.onclick = async () => {
    btn.disabled = true;
    try {
      await backend.setHelper(classId, mine ? null : topic.value);
      await load();
    } catch (e) {
      alert(e.message);
    }
    btn.disabled = false;
  };
  load().catch(() => {});
  const t = setInterval(() => (box.isConnected ? load().catch(() => {}) : clearInterval(t)), 60000);
  const box = h(
    'details',
    { class: 'peer-helpers', 'data-feature': 'helpers' },
    h('summary', {}, '🙋 Classmates who can help'),
    list,
    h('p', { class: 'muted small' }, 'Ask a classmate first, then your teacher. Offers last 3 hours.'),
    topic,
    btn,
  );
  return box;
}
