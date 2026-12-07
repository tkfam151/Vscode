// Live polls (quick checks during a lesson), the class session calendar, and
// the school data export.

import { h } from './assignments.js';
import { makeZip } from './zip.js';

const errorBox = () => h('p', { class: 'error', role: 'alert', hidden: true });
const showError = (box, e) => {
  box.textContent = e.message;
  box.hidden = false;
};
const esc = (s) => String(s ?? '');

// ----------------------------------------------------------------- polls --

const PRESETS = [
  ['Yes / No', ['Yes', 'No']],
  ['👍 👌 👎', ['👍 Got it', '👌 Mostly', '👎 Lost']],
  ['A B C D', ['A', 'B', 'C', 'D']],
  ['1 to 5', ['1', '2', '3', '4', '5']],
];

// Exit tickets: how confident students feel, 1 to 5.
const FEEL = { 1: '😟 1 Lost', 2: '😕 2 Unsure', 3: '😐 3 Okay', 4: '🙂 4 Good', 5: '😄 5 Got it' };
const parseExit = (a) => {
  try {
    return JSON.parse(a) || {};
  } catch {
    return {};
  }
};
const exitText = (a) => {
  const j = parseExit(a);
  return [FEEL[j.c] || '', j.learned && `learned: ${j.learned}`, j.question && `question: ${j.question}`].filter(Boolean).join(' · ');
};

/** Bars for each answer, biggest count first for text answers. */
function resultBars(poll) {
  const counts = poll.counts || {};
  const keys = poll.kind !== 'text' ? poll.options : Object.keys(counts).sort((a, b) => counts[b] - counts[a]).slice(0, 12);
  const total = poll.total || 0;
  if (!keys.length) return h('p', { class: 'muted small' }, 'No answers yet.');
  return h(
    'div',
    { class: 'poll-bars' },
    keys.map((k) => {
      const n = counts[k] || 0;
      const pct = total ? Math.round((n / total) * 100) : 0;
      const mine = poll.kind === 'exit' ? String(parseExit(poll.myAnswer).c) === k : poll.myAnswer === k;
      return h('div', { class: 'poll-row' + (mine ? ' mine' : '') }, h('span', { class: 'poll-label' }, poll.kind === 'exit' ? FEEL[k] : k), h('span', { class: 'poll-track' }, h('span', { class: 'poll-fill', style: `width:${pct}%` })), h('span', { class: 'poll-n' }, `${n} · ${pct}%`));
    }),
  );
}

/** The teacher's poll card on the class page. */
export function pollCard({ backend, classId, channel }) {
  const err = errorBox();
  const question = h('input', { placeholder: 'Ask the class, e.g. "Did your loop work?"', maxlength: 300 });
  const kind = h('select', { 'aria-label': 'Answer type' }, h('option', { value: 'choice' }, 'Pick an answer'), h('option', { value: 'text' }, 'Type an answer'));
  const options = h('textarea', { rows: 3, placeholder: 'One answer per line' });
  options.value = 'Yes\nNo';
  const presets = h(
    'div',
    { class: 'row' },
    PRESETS.map(([label, list]) => h('button', { type: 'button', class: 'btn small', onclick: () => ((options.value = list.join('\n')), (kind.value = 'choice'), sync()) }, label)),
  );
  const sync = () => {
    options.hidden = presets.hidden = kind.value !== 'choice';
  };
  kind.onchange = sync;
  const live = h('div', { class: 'poll-live' });
  let poll = null;
  let names = false;
  let timer = null;

  const tell = () => channel.send('poll', { at: Date.now() }); // students' screens fetch the poll again

  const draw = async () => {
    if (!poll) return live.replaceChildren();
    const exit = poll.kind === 'exit';
    const who = (names || exit) && (await backend.pollAnswers(poll.id).catch(() => []));
    let summary = '';
    if (exit && who) {
      const js = who.map((a) => ({ name: a.name, ...parseExit(a.answer) }));
      const avg = js.length ? js.reduce((n, j) => n + (j.c || 0), 0) / js.length : 0;
      const list = (title, key) => {
        const rows = js.filter((j) => j[key]);
        return h('div', {}, h('h4', {}, title), rows.length ? h('ul', { class: 'poll-names small' }, rows.map((j) => h('li', {}, names ? [h('strong', {}, j.name), ': '] : '', j[key]))) : h('p', { class: 'muted small' }, 'None yet.'));
      };
      summary = h(
        'div',
        { class: 'exit-summary' },
        h('p', {}, js.length ? h('span', {}, 'Average confidence: ', h('strong', {}, `${avg.toFixed(1)} / 5`), avg < 3 ? ' · worth going over again next lesson' : '') : h('span', { class: 'muted' }, 'No tickets yet.')),
        js.some((j) => j.c <= 2) && names ? h('p', { class: 'small' }, '😟 Needs a check-in: ', js.filter((j) => j.c <= 2).map((j) => j.name).join(', ')) : '',
        h('div', { class: 'two' }, list('💡 What they learned', 'learned'), list('❓ Questions they still have', 'question')),
      );
    }
    live.replaceChildren(
      h('div', { class: 'row spread' }, h('strong', {}, exit ? `🎟 ${poll.question}` : poll.question), h('span', { class: 'muted small' }, `${poll.total} answer${poll.total === 1 ? '' : 's'} · ${poll.open ? '🟢 open' : 'closed'}${poll.resultsShared ? ' · results shown to students' : ''}`)),
      resultBars(poll),
      summary,
      who && names && !exit ? h('ul', { class: 'poll-names small' }, who.length ? who.map((a) => h('li', {}, h('strong', {}, a.name), ': ', a.answer)) : h('li', { class: 'muted' }, 'No answers yet.')) : '',
      h(
        'div',
        { class: 'row' },
        h('button', { class: 'btn small', onclick: () => change({ open: !poll.open }) }, poll.open ? '⏹ Close poll' : '▶ Reopen'),
        h('button', { class: 'btn small', onclick: () => change({ resultsShared: !poll.resultsShared }) }, poll.resultsShared ? '🙈 Hide results' : '📊 Show results to students'),
        h('button', { class: 'btn small', onclick: () => ((names = !names), draw()) }, names ? 'Hide names' : 'Who said what'),
      ),
    );
  };
  const refresh = async () => {
    poll = await backend.currentPoll(classId);
    await draw();
  };
  const change = async (ch) => {
    err.hidden = true;
    try {
      await backend.updatePoll(poll.id, ch);
      tell();
      await refresh();
    } catch (e) {
      showError(err, e);
    }
  };
  const start = async (ev) => {
    ev.preventDefault();
    err.hidden = true;
    const list = options.value.split('\n').map((x) => x.trim()).filter(Boolean);
    if (!question.value.trim()) return showError(err, new Error('Type a question first'));
    if (kind.value === 'choice' && (list.length < 2 || list.length > 8)) return showError(err, new Error('Give 2 to 8 answers to pick from, one per line'));
    if (kind.value === 'choice' && new Set(list).size !== list.length) return showError(err, new Error('Each answer must be different'));
    try {
      await backend.startPoll(classId, { question: question.value.trim(), kind: kind.value, options: list.map((x) => x.slice(0, 300)) });
      question.value = '';
      names = false;
      tell();
      await refresh();
    } catch (e) {
      showError(err, e);
    }
  };
  const startExit = async () => {
    err.hidden = true;
    try {
      await backend.startPoll(classId, { question: 'Exit ticket: how did today go?', kind: 'exit' });
      names = false;
      tell();
      await refresh();
    } catch (e) {
      showError(err, e);
    }
  };
  refresh().catch(() => {});
  timer = setInterval(() => !document.hidden && poll?.open && refresh().catch(() => {}), 3000);
  sync();
  const el = h(
    'div',
    { class: 'card poll-card', 'data-feature': 'polls' },
    h('h3', {}, '📊 Live poll'),
    h('p', { class: 'muted' }, 'A quick question that pops up on every student\'s screen. Answers come in live.'),
    h('form', { class: 'poll-form', onsubmit: start }, question, h('div', { class: 'row' }, kind), presets, options, h('div', { class: 'row' }, h('button', { class: 'btn primary' }, 'Ask the class'), h('button', { class: 'btn', type: 'button', 'data-feature': 'exittickets', title: 'End of lesson: confidence 1 to 5, one thing learned, one question', onclick: startExit }, '🎟 Exit ticket'))),
    err,
    live,
  );
  return { el, stop: () => clearInterval(timer) };
}

/** The pop-up students see in the workspace. `make` builds elements. */
export function studentPoll({ backend, classId, classChannel }) {
  const box = h('div', { class: 'poll-pop', role: 'dialog', 'aria-label': 'Poll from your teacher', hidden: true });
  document.body.append(box);
  let dismissed = null;
  const show = async () => {
    const p = await backend.currentPoll(classId).catch(() => null);
    if (!p || (!p.open && !p.resultsShared) || dismissed === `${p.id}:${p.open}:${p.resultsShared}:${p.myAnswer}`) return (box.hidden = !p || box.hidden);
    const close = h('button', { class: 'btn small', type: 'button', onclick: () => ((dismissed = `${p.id}:${p.open}:${p.resultsShared}:${p.myAnswer}`), (box.hidden = true)) }, p.myAnswer || !p.open ? 'Close' : 'Later');
    const answer = async (a) => {
      try {
        await backend.answerPoll(p.id, a);
        dismissed = null;
        show();
      } catch (e) {
        msg.textContent = e.message;
      }
    };
    const msg = h('p', { class: 'error small' });
    let body;
    if (p.open && p.kind === 'exit') {
      const was = parseExit(p.myAnswer);
      let c = was.c || 0;
      const feel = h(
        'div',
        { class: 'poll-choices feel' },
        [1, 2, 3, 4, 5].map((n) => h('button', { class: 'btn' + (c === n ? ' primary' : ''), type: 'button', 'aria-pressed': String(c === n), onclick: (e) => ((c = n), feel.querySelectorAll('button').forEach((b) => b.classList.toggle('primary', b === e.currentTarget))) }, FEEL[n])),
      );
      const learned = h('input', { maxlength: 400, placeholder: 'One thing I learned today', value: was.learned || '' });
      const q = h('input', { maxlength: 400, placeholder: 'A question I still have (optional)', value: was.question || '' });
      body = h(
        'form',
        { class: 'exit-form', onsubmit: (ev) => (ev.preventDefault(), c ? answer(JSON.stringify({ c, learned: learned.value, question: q.value })) : (msg.textContent = 'Pick how you feel first')) },
        h('p', { class: 'small muted' }, 'How confident do you feel about today?'),
        feel,
        learned,
        q,
        h('button', { class: 'btn primary' }, p.myAnswer ? 'Change my ticket' : 'Hand in my ticket'),
      );
    } else if (p.open && p.kind === 'choice') body = h('div', { class: 'poll-choices' }, p.options.map((o) => h('button', { class: 'btn' + (p.myAnswer === o ? ' primary' : ''), type: 'button', onclick: () => answer(o) }, o)));
    else if (p.open) {
      const input = h('input', { maxlength: 300, placeholder: 'Your answer' });
      input.value = p.myAnswer || '';
      body = h('form', { class: 'row', onsubmit: (ev) => (ev.preventDefault(), answer(input.value)) }, input, h('button', { class: 'btn primary' }, p.myAnswer ? 'Change' : 'Send'));
    }
    box.replaceChildren(
      h('div', { class: 'poll-head' }, h('strong', {}, p.kind === 'exit' ? '🎟 Exit ticket' : '📊 Poll'), close),
      h('p', { class: 'poll-q' }, p.question),
      body || '',
      p.myAnswer ? h('p', { class: 'muted small' }, `You answered: ${p.kind === 'exit' ? exitText(p.myAnswer) : p.myAnswer}${p.open ? ' (you can change it)' : '. This poll has closed.'}`) : !p.open ? h('p', { class: 'muted small' }, 'This poll has closed.') : '',
      p.resultsShared && p.counts ? resultBars(p) : '',
      msg,
    );
    box.hidden = false;
  };
  classChannel.on('poll', () => show());
  show();
  // in case the live channel misses it
  setInterval(() => !document.hidden && show(), 30_000);
}

// -------------------------------------------------------------- calendar --

const dayFmt = (d) => d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
const timeFmt = (d) => d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
export const sessionText = (s) => {
  const a = new Date(s.startsAt);
  const b = new Date(s.endsAt);
  return `${dayFmt(a)}, ${timeFmt(a)}–${timeFmt(b)}${s.title ? ` · ${s.title}` : ''}${s.location ? ` · ${s.location}` : ''}`;
};
const sameDay = (a, b) => a.toDateString() === b.toDateString();

/** The next session that hasn't finished, or null. */
export const nextSession = (list) => list.find((s) => new Date(s.endsAt) > Date.now()) || null;

/** A short line for a class card: "Today, 15:30–16:30" or "Next: Tue 9 Dec…". */
export function nextSessionLine(list) {
  const s = nextSession(list);
  if (!s) return null;
  const a = new Date(s.startsAt);
  const now = new Date();
  const live = a <= now;
  const today = sameDay(a, now);
  return h('p', { class: 'next-session' + (today ? ' today' : '') }, live ? '🟢 On now: ' : today ? '🗓 Today: ' : '🗓 Next: ', today ? `${timeFmt(a)}–${timeFmt(new Date(s.endsAt))}${s.title ? ` · ${s.title}` : ''}${s.location ? ` · ${s.location}` : ''}` : sessionText(s));
}

/** A calendar file (.ics) phones and Google Calendar can import. */
function icsFor(name, list) {
  const stamp = (d) => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const txt = (s) => esc(s).replace(/[\\;,]/g, (c) => '\\' + c).replace(/\n/g, '\\n');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ClassCode//Sessions//EN', 'CALSCALE:GREGORIAN'];
  for (const s of list)
    lines.push('BEGIN:VEVENT', `UID:${s.id}@classcode`, `DTSTAMP:${stamp(Date.now())}`, `DTSTART:${stamp(s.startsAt)}`, `DTEND:${stamp(s.endsAt)}`, `SUMMARY:${txt(s.title ? `${name}: ${s.title}` : name)}`, s.location ? `LOCATION:${txt(s.location)}` : null, 'END:VEVENT');
  lines.push('END:VCALENDAR');
  return lines.filter(Boolean).join('\r\n');
}
const save = (name, blob) => {
  const a = h('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a);
  a.click();
  a.remove();
};
export const downloadIcs = (name, list) => save(`${name.replace(/[^\w.-]+/g, '_')}-sessions.ics`, new Blob([icsFor(name, list)], { type: 'text/calendar' }));

/** The session list, for teachers (who can add and delete) and students. */
export function calendarPanel({ backend, classId, className = 'Class', canEdit }) {
  const err = errorBox();
  const list = h('div', { class: 'session-list' }, h('p', { class: 'muted small' }, 'Loading…'));
  let sessions = [];
  let showPast = false;
  const icsBtn = h('button', { class: 'btn small', type: 'button', onclick: () => downloadIcs(typeof className === 'function' ? className() : className, sessions) }, '⬇ Add to my calendar (.ics)');
  const draw = () => {
    const now = Date.now();
    const shown = sessions.filter((s) => showPast || new Date(s.endsAt) > now);
    const past = sessions.length - sessions.filter((s) => new Date(s.endsAt) > now).length;
    icsBtn.hidden = !sessions.length;
    list.replaceChildren(
      ...(shown.length
        ? shown.map((s) =>
            h(
              'div',
              { class: 'session' + (new Date(s.endsAt) < now ? ' past' : '') + (sameDay(new Date(s.startsAt), new Date()) ? ' today' : '') },
              h('span', {}, sessionText(s)),
              canEdit &&
                h(
                  'button',
                  {
                    class: 'btn small danger',
                    type: 'button',
                    title: 'Delete this session',
                    onclick: async () => {
                      try {
                        await backend.deleteSession(s.id);
                        await load();
                      } catch (e) {
                        showError(err, e);
                      }
                    },
                  },
                  '✕',
                ),
            ),
          )
        : [h('p', { class: 'muted small' }, canEdit ? 'No sessions yet. Add the dates your class meets.' : 'Your teacher hasn\'t added any sessions yet.')]),
      past > 0 ? h('button', { class: 'linkish small', type: 'button', onclick: () => ((showPast = !showPast), draw()) }, showPast ? 'Hide past sessions' : `Show ${past} past session${past === 1 ? '' : 's'}`) : '',
    );
  };
  const load = async () => {
    sessions = await backend.listSessions(classId);
    draw();
  };
  let form = null;
  if (canEdit) {
    const pad = (n) => String(n).padStart(2, '0');
    const t = new Date(Date.now() + 86400000);
    const date = h('input', { type: 'date', value: `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`, required: true });
    const from = h('input', { type: 'time', value: '15:30', required: true });
    const to = h('input', { type: 'time', value: '16:30', required: true });
    const title = h('input', { placeholder: 'What, e.g. "Week 1: Python basics" (optional)', maxlength: 120 });
    const where = h('input', { placeholder: 'Where, e.g. "Computer lab" (optional)', maxlength: 120 });
    const weeks = h('input', { type: 'number', min: 1, max: 40, value: 1, class: 'pts', 'aria-label': 'How many weeks' });
    form = h(
      'form',
      {
        class: 'session-form',
        onsubmit: async (ev) => {
          ev.preventDefault();
          err.hidden = true;
          const n = Math.min(40, Math.max(1, Number(weeks.value) || 1));
          const add = [];
          for (let i = 0; i < n; i++) {
            const a = new Date(`${date.value}T${from.value}`);
            const b = new Date(`${date.value}T${to.value}`);
            a.setDate(a.getDate() + 7 * i);
            b.setDate(b.getDate() + 7 * i);
            if (!(b > a)) return showError(err, new Error('The session must end after it starts'));
            add.push({ startsAt: a.toISOString(), endsAt: b.toISOString(), title: title.value.trim(), location: where.value.trim() });
          }
          try {
            await backend.saveSessions(classId, add);
            title.value = '';
            weeks.value = 1;
            await load();
          } catch (e) {
            showError(err, e);
          }
        },
      },
      h('div', { class: 'row' }, h('label', {}, 'Date', date), h('label', {}, 'From', from), h('label', {}, 'To', to), h('label', {}, 'Every week for', h('span', { class: 'row' }, weeks, ' weeks'))),
      title,
      where,
      h('button', { class: 'btn primary' }, 'Add session'),
    );
  }
  load().catch((e) => showError(err, e));
  return { el: h('div', {}, form, err, list, h('div', { class: 'row' }, icsBtn)), reload: load };
}

export function calendarCard({ backend, classId, className }) {
  const panel = calendarPanel({ backend, classId, className, canEdit: true });
  return h('div', { class: 'card calendar-card', 'data-feature': 'calendar' }, h('h3', {}, '🗓 Session calendar'), h('p', { class: 'muted' }, 'When your class meets. Students see the next session on their dashboard and can add them all to their phone\'s calendar.'), panel.el);
}

export function studentCalendar({ backend, page, classId }) {
  const title = h('h2', {}, '🗓 Sessions');
  const holder = h('div', {});
  backend
    .listClasses()
    .then((cs) => {
      const c = cs.find((x) => x.id === classId);
      if (c) title.textContent = `🗓 ${c.name} · Sessions`;
      holder.append(calendarPanel({ backend, classId, className: c?.name || 'Class', canEdit: false }).el);
    })
    .catch(() => holder.append(calendarPanel({ backend, classId, canEdit: false }).el));
  return page(h('p', {}, h('a', { href: '#' }, '← My classes')), title, h('div', { class: 'card' }, holder));
}

// ----------------------------------------------------------- data export --

const csvCell = (v) => {
  const s = v == null ? '' : String(v);
  return /[",\r\n]/.test(s) || /^[=+\-@]/.test(s) ? `"${(/^[=+\-@]/.test(s) ? "'" : '') + s.replace(/"/g, '""')}"` : s;
};
const toCsv = (rows, cols) => '﻿' + [cols.map(([, label]) => csvCell(label)).join(','), ...rows.map((r) => cols.map(([k]) => csvCell(r[k])).join(','))].join('\r\n');
const when = (x) => (x ? new Date(x).toLocaleString() : '');

/** The "Download school data" button on School settings. */
export function exportButton({ backend, orgId, name }) {
  const err = errorBox();
  const btn = h(
    'button',
    {
      class: 'btn',
      type: 'button',
      onclick: async () => {
        err.hidden = true;
        btn.disabled = true;
        const label = btn.textContent;
        btn.textContent = 'Collecting…';
        try {
          const d = await backend.schoolExport(orgId);
          const enc = new TextEncoder();
          const files = {
            'classes.csv': toCsv(d.classes, [['class', 'Class'], ['teacher', 'Teacher'], ['joinCode', 'Join code'], ['students', 'Students'], ['createdAt', 'Created']]),
            'students.csv': toCsv(d.students, [['class', 'Class'], ['student', 'Student'], ['email', 'Email']]),
            'marks.csv': toCsv(
              d.marks.map((m) => ({ ...m, dueAt: when(m.dueAt), turnedInAt: when(m.turnedInAt), status: { working: 'working on it', turned_in: 'handed in', returned: 'marked' }[m.status] || m.status })),
              [['class', 'Class'], ['assignment', 'Assignment'], ['student', 'Student'], ['email', 'Email'], ['status', 'Status'], ['score', 'Score'], ['outOf', 'Out of'], ['dueAt', 'Due'], ['turnedInAt', 'Handed in']],
            ),
            'attendance.csv': toCsv(d.attendance, [['class', 'Class'], ['student', 'Student'], ['day', 'Day'], ['minutes', 'Minutes (about)']]),
            'README.txt': `ClassCode data for ${d.school || name}\r\nExported ${when(d.exportedAt)}\r\n\r\nclasses.csv     every class, its teacher and join code\r\nstudents.csv    who is in each class\r\nmarks.csv       every assignment for every student, with the score\r\nattendance.csv  the days each student opened their workspace\r\n\r\nThe files open in Excel, Numbers or Google Sheets. They hold students' names and\r\nemails: keep them safe and delete them when you no longer need them.\r\nStudents' code is not included; teachers can download it from each class page.\r\n`,
          };
          const blob = makeZip(Object.entries(files).map(([n, text]) => ({ name: n, data: enc.encode(text) })));
          save(`${(d.school || name || 'school').replace(/[^\w.-]+/g, '_')}-classcode-${new Date().toISOString().slice(0, 10)}.zip`, blob);
        } catch (e) {
          showError(err, e);
        } finally {
          btn.textContent = label;
          btn.disabled = false;
        }
      },
    },
    '⬇ Download school data (.zip)',
  );
  return h('div', { class: 'card' }, h('h3', {}, '📦 School data'), h('p', { class: 'muted' }, 'Every class, student, mark and attendance day as spreadsheets (CSV) in one .zip, for your records or to move to another system.'), btn, err);
}
