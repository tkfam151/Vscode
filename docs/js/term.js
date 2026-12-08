// Running a term:
// - 🚪 tab-leaving log: while test mode is on, when students left the page
// - 🎒 equipment loans (#/loans/<class>): what is lent to whom, and when it came back
// - 🗓 new school year: archive this year's classes and copy them for the next
// - 📝 end-of-term survey: students answer once; teachers see totals, no names
// - ⌘K search: jump to any class, assignment or page

import { h } from './assignments.js';

const errorBox = () => h('p', { class: 'error', role: 'alert', hidden: true });
const showError = (box, e) => {
  box.textContent = e?.message || String(e);
  box.hidden = false;
};
const time = (t) => new Date(t).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' });
const dur = (s) => (s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60 ? `${s % 60} s` : ''}`.trim());

// ------------------------------------------------------- tab-leaving log --

/** Teachers: when students left the page during test mode (last 12 hours). */
export function focusLogCard({ backend, classId }) {
  const body = h('div', {}, h('p', { class: 'muted small' }, 'Loading…'));
  const card = h('details', { class: 'card', 'data-feature': 'focuslog' }, h('summary', {}, h('strong', {}, '🚪 Left the page during a test')), body);
  let timer = null;
  const load = () =>
    backend
      .focusLog(classId, 12)
      .then((list) => {
        const per = new Map();
        for (const f of list) {
          const x = per.get(f.studentId) || { name: f.name, n: 0, secs: 0, last: f.leftAt };
          x.n++;
          x.secs += f.seconds;
          per.set(f.studentId, x);
        }
        body.replaceChildren(
          h('p', { class: 'muted small' }, 'While test mode is on, ClassCode notes each time a student switches to another tab or app, and for how long. It cannot see what they looked at. Last 12 hours.'),
          list.length
            ? h(
                'table',
                { class: 'issued' },
                h('thead', {}, h('tr', {}, h('th', {}, 'Student'), h('th', {}, 'Times'), h('th', {}, 'Away in total'), h('th', {}, 'Last'))),
                h('tbody', {}, [...per.values()].sort((a, b) => b.secs - a.secs).map((x) => h('tr', {}, h('td', {}, x.name), h('td', {}, String(x.n)), h('td', {}, dur(x.secs)), h('td', {}, time(x.last))))),
              )
            : h('p', { class: 'muted small' }, 'Nobody has left the page.'),
          h('button', { class: 'btn small', onclick: load }, '↻ Refresh'),
        );
      })
      .catch(() => body.replaceChildren(h('p', { class: 'muted small' }, 'This needs the latest database update (run supabase/schema.sql again).')));
  card.addEventListener('toggle', () => {
    clearInterval(timer);
    if (card.open) {
      load();
      timer = setInterval(() => (card.isConnected ? load() : clearInterval(timer)), 20000);
    }
  });
  return card;
}

/** Students: while test mode is on, note when the page is hidden and for how long. */
export function watchFocus({ backend, classId, isOn }) {
  let leftAt = null;
  document.addEventListener('visibilitychange', () => {
    if (!isOn()) return (leftAt = null);
    if (document.hidden) leftAt = new Date();
    else if (leftAt) {
      const secs = Math.round((Date.now() - leftAt) / 1000);
      if (secs >= 2) backend.logFocus(classId, leftAt.toISOString(), secs).catch(() => {});
      leftAt = null;
    }
  });
}

// ------------------------------------------------------------- loans --

export function loansView({ backend, page, classId }) {
  const err = errorBox();
  const title = h('h2', {}, '🎒 Equipment loans');
  const body = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  Promise.all([backend.getRoster(classId), backend.listLoans(classId)])
    .then(([roster, loans]) => {
      title.textContent = `🎒 ${roster.class.name} · Equipment loans`;
      const nameOf = (id) => roster.students.find((s) => s.studentId === id)?.displayName || '–';
      const item = h('input', { maxlength: 120, placeholder: 'e.g. VEX IQ kit 3, micro:bit 12', 'aria-label': 'Item', required: true });
      const who = h('select', { 'aria-label': 'Student' }, h('option', { value: '' }, '(not a student)'), roster.students.map((s) => h('option', { value: s.studentId }, s.displayName)));
      const due = h('input', { type: 'date', 'aria-label': 'Due back' });
      const note = h('input', { maxlength: 300, placeholder: 'Note (optional)', 'aria-label': 'Note' });
      const list = h('div', {});
      const draw = () => {
        const out = loans.filter((l) => !l.backAt);
        const back = loans.filter((l) => l.backAt);
        const row = (l) =>
          h(
            'tr',
            { class: !l.backAt && l.dueAt && new Date(l.dueAt) < Date.now() ? 'overdue' : '' },
            h('td', {}, h('strong', {}, l.item), l.note && h('div', { class: 'muted small' }, l.note)),
            h('td', {}, nameOf(l.studentId)),
            h('td', {}, time(l.outAt)),
            h('td', {}, l.backAt ? `back ${time(l.backAt)}` : l.dueAt ? `due ${new Date(l.dueAt).toLocaleDateString([], { day: 'numeric', month: 'short' })}` : '–'),
            h(
              'td',
              { class: 'row' },
              h('button', { class: 'btn small', onclick: () => backend.returnLoan(l.id, !l.backAt).then(reload).catch((e) => showError(err, e)) }, l.backAt ? 'Lent again' : '✓ Returned'),
              h('button', { class: 'icon', title: 'Delete', onclick: () => confirm(`Delete the record for ${l.item}?`) && backend.deleteLoan(l.id).then(reload).catch((e) => showError(err, e)) }, '🗑'),
            ),
          );
        const table = (rows) => h('table', { class: 'issued loans' }, h('thead', {}, h('tr', {}, h('th', {}, 'Item'), h('th', {}, 'Who'), h('th', {}, 'Lent'), h('th', {}, 'Back'), h('th', {}, ''))), h('tbody', {}, rows.map(row)));
        list.replaceChildren(h('h3', {}, `Out now (${out.length})`), out.length ? table(out) : h('p', { class: 'muted small' }, 'Nothing is out.'), back.length > 0 && h('details', {}, h('summary', {}, `Returned (${back.length})`), table(back)));
      };
      const reload = () => backend.listLoans(classId).then((x) => ((loans = x), draw()));
      draw();
      body.replaceChildren(
        h(
          'form',
          {
            class: 'card row loan-form',
            onsubmit: async (e) => {
              e.preventDefault();
              err.hidden = true;
              try {
                await backend.addLoan(classId, { studentId: who.value || null, item: item.value, note: note.value, dueAt: due.value ? new Date(due.value + 'T16:00').toISOString() : null });
                item.value = note.value = '';
                reload();
              } catch (x) {
                showError(err, x);
              }
            },
          },
          item,
          who,
          h('label', { class: 'inline small' }, 'Due back ', due),
          note,
          h('button', { class: 'btn primary' }, 'Lend'),
        ),
        list,
      );
    })
    .catch((e) => showError(err, e));
  return page(h('p', {}, h('a', { href: `#/class/${classId}` }, '← Back to the class')), title, err, body);
}

// ------------------------------------------------------- new school year --

/** School settings: archive this year's classes and make fresh copies for next year. */
export function rolloverCard({ backend, org }) {
  const err = errorBox();
  const box = h('div', {}, h('p', { class: 'muted small' }, 'Open to choose classes.'));
  const card = h('details', { class: 'card' }, h('summary', {}, h('strong', {}, '🗓 New school year')), h('p', { class: 'muted small' }, "Archive this year's classes (students keep read-only access to their work) and, if you like, make a fresh copy of each for next year with the same teacher, starter files, assignments, lessons, notes and links, but no students. Copied work arrives as drafts."), box, err);
  card.addEventListener(
    'toggle',
    async () => {
      if (!card.open) return;
      try {
        const classes = (await backend.schoolDashboard(org.id)).filter((c) => !c.archivedAt);
        if (!classes.length) return box.replaceChildren(h('p', { class: 'muted small' }, 'No current classes.'));
        const picks = classes.map((c) => ({ c, box: h('input', { type: 'checkbox', checked: true }) }));
        const year = new Date().getFullYear();
        const from = h('input', { value: String(year), class: 'pts', 'aria-label': 'Replace this text in class names' });
        const to = h('input', { value: String(year + 1), class: 'pts', 'aria-label': 'with' });
        const copy = h('input', { type: 'checkbox', checked: true });
        const log = h('p', { class: 'small', 'aria-live': 'polite' });
        const go = h('button', { class: 'btn primary' }, 'Start the new year');
        go.onclick = async () => {
          const chosen = picks.filter((p) => p.box.checked).map((p) => p.c);
          if (!chosen.length) return;
          if (!confirm(`Archive ${chosen.length} class${chosen.length === 1 ? '' : 'es'}${copy.checked ? ' and make a copy of each for next year' : ''}?`)) return;
          go.disabled = true;
          err.hidden = true;
          const notCopied = [];
          try {
            for (const [i, c] of chosen.entries()) {
              if (copy.checked) {
                log.textContent = `Copying ${c.name} (${i + 1} of ${chosen.length})…`;
                notCopied.push(...(await copyClass(backend, c, from.value, to.value)));
              }
            }
            log.textContent = 'Archiving…';
            await backend.setClassesArchived(chosen.map((c) => c.id), true);
            log.textContent = `Done: ${chosen.length} archived${copy.checked ? `, ${chosen.length} new classes made` : ''}.${notCopied.length ? ` Uploaded files were not copied (${notCopied.length}): add them again in the new classes.` : ''}`;
          } catch (e) {
            showError(err, e);
            go.disabled = false;
          }
        };
        box.replaceChildren(
          h('div', { class: 'cert-list' }, picks.map((p) => h('label', { class: 'inline' }, p.box, `${p.c.name} · ${p.c.teacherName || ''} · ${p.c.students} students`))),
          h('label', { class: 'inline' }, copy, ' Make a copy of each class for the new year'),
          h('div', { class: 'row' }, h('span', { class: 'small' }, 'In the copies’ names, change'), from, h('span', { class: 'small' }, 'to'), to),
          h('div', { class: 'row' }, go),
          log,
        );
      } catch (e) {
        showError(err, e);
      }
    },
    { once: true },
  );
  return card;
}

/** A copy of a class with no students. Returns the names of uploaded files that weren't copied. */
async function copyClass(backend, c, from, to) {
  const name = from && c.name.includes(from) ? c.name.replaceAll(from, to) : `${c.name} (${to || 'new'})`;
  const roster = await backend.getRoster(c.id);
  const { id } = await backend.createClass(name, roster.class.teacherId);
  const skipped = [];
  for (const f of await backend.listStarterFiles(c.id).catch(() => [])) await backend.saveStarterFile(id, f.path, f.content);
  for (const a of await backend.listAssignments(c.id).catch(() => [])) {
    const full = await backend.getAssignment(a.id);
    const { id: _id, classId, mine, hintCount, className, createdAt, position, turnedIn, ...rest } = full;
    await backend.saveAssignment(id, { ...rest, published: false, key: full.key || {}, hints: full.hints || [] });
  }
  for (const l of await backend.listLessons(c.id).catch(() => [])) await backend.saveLesson(id, { title: l.title, steps: l.steps, published: false });
  for (const m of await backend.listMaterials(c.id).catch(() => [])) {
    if (m.kind === 'file') skipped.push(m.title || m.fileName);
    else await backend.addMaterial(id, { kind: m.kind, title: m.title, body: m.body });
  }
  return skipped;
}

// -------------------------------------------------------------- surveys --

const RATING = ['😞', '🙁', '😐', '🙂', '😄'];
export const SURVEY_TEMPLATE = [
  { id: 'enjoy', type: 'rating', text: 'How much did you enjoy this class?' },
  { id: 'learn', type: 'rating', text: 'How much did you learn?' },
  { id: 'pace', type: 'choice', text: 'The pace of the lessons was…', options: ['Too slow', 'About right', 'Too fast'] },
  { id: 'best', type: 'text', text: 'What was the best part?' },
  { id: 'change', type: 'text', text: 'What would make the class better?' },
];

/** Teachers (Extras tab): make a survey, see the results without names. */
export function surveysCard({ backend, classId }) {
  const err = errorBox();
  const body = h('div', {});
  const card = h('details', { class: 'card', 'data-feature': 'survey' }, h('summary', {}, h('strong', {}, '📝 End-of-term survey')), h('p', { class: 'muted small' }, "Ask students what they thought of the class. Each student answers once; you see the totals and comments without names."), err, body);
  const load = () =>
    backend
      .classSurveys(classId)
      .then((list) =>
        body.replaceChildren(
          h('button', { class: 'btn small primary', onclick: () => backend.saveSurvey(classId, { title: 'End of term', questions: SURVEY_TEMPLATE, open: true }).then(load).catch((e) => showError(err, e)) }, '＋ Open the end-of-term survey'),
          ...list.map((sv) =>
            h(
              'div',
              { class: 'survey-result' },
              h('div', { class: 'row spread' }, h('strong', {}, `${sv.title} · ${sv.count} answer${sv.count === 1 ? '' : 's'}`), h('span', { class: 'row' }, h('button', { class: 'btn small', onclick: () => backend.saveSurvey(classId, { ...sv, open: !sv.open }).then(load).catch((e) => showError(err, e)) }, sv.open ? 'Close' : 'Reopen'), h('button', { class: 'icon', title: 'Delete', onclick: () => confirm('Delete this survey and its answers?') && backend.deleteSurvey(sv.id).then(load).catch((e) => showError(err, e)) }, '🗑'))),
              ...sv.questions.map((q) => {
                const vals = sv.answers.map((a) => a[q.id]).filter((v) => v != null && v !== '');
                if (q.type === 'rating') {
                  const avg = vals.length ? vals.reduce((t, v) => t + Number(v), 0) / vals.length : null;
                  return h('div', { class: 'sq' }, h('div', {}, q.text), h('div', { class: 'bars' }, [1, 2, 3, 4, 5].map((n) => h('span', { title: `${vals.filter((v) => Number(v) === n).length}` }, `${RATING[n - 1]} ${vals.filter((v) => Number(v) === n).length}`))), avg != null && h('div', { class: 'muted small' }, `Average ${avg.toFixed(1)} of 5`));
                }
                if (q.type === 'choice') return h('div', { class: 'sq' }, h('div', {}, q.text), h('div', { class: 'bars' }, q.options.map((o) => h('span', {}, `${o}: ${vals.filter((v) => v === o).length}`))));
                return h('div', { class: 'sq' }, h('div', {}, q.text), vals.length ? h('ul', { class: 'comments' }, vals.map((v) => h('li', {}, String(v)))) : h('p', { class: 'muted small' }, 'No comments yet.'));
              }),
            ),
          ),
        ),
      )
      .catch(() => body.replaceChildren(h('p', { class: 'muted small' }, 'Surveys need the latest database update (run supabase/schema.sql again).')));
  card.addEventListener('toggle', () => card.open && load());
  return card;
}

/** Students: answer a survey in a dialog. */
export function answerSurveyDialog({ backend, survey, onDone }) {
  const overlay = h('div', { class: 'overlay light' });
  const answers = {};
  const err = errorBox();
  const qs = survey.questions.map((q) => {
    if (q.type === 'rating')
      return h('fieldset', { class: 'sq' }, h('legend', {}, q.text), h('div', { class: 'rating' }, RATING.map((e, i) => h('label', {}, h('input', { type: 'radio', name: q.id, value: i + 1, onchange: () => (answers[q.id] = i + 1) }), h('span', { title: String(i + 1) }, e)))));
    if (q.type === 'choice') return h('fieldset', { class: 'sq' }, h('legend', {}, q.text), q.options.map((o) => h('label', { class: 'inline' }, h('input', { type: 'radio', name: q.id, value: o, onchange: () => (answers[q.id] = o) }), ` ${o}`)));
    return h('label', { class: 'sq' }, q.text, h('textarea', { rows: 2, maxlength: 1000, oninput: (e) => (answers[q.id] = e.target.value.trim()) }));
  });
  const card = h(
    'div',
    { class: 'card survey-dialog' },
    h('h3', {}, `📝 ${survey.title}`),
    h('p', { class: 'muted small' }, 'Your teacher sees the answers without your name.'),
    ...qs,
    err,
    h(
      'div',
      { class: 'row' },
      h(
        'button',
        {
          class: 'btn primary',
          onclick: async () => {
            try {
              await backend.answerSurvey(survey.id, answers);
              overlay.remove();
              onDone?.();
            } catch (e) {
              showError(err, e);
            }
          },
        },
        'Send',
      ),
      h('button', { class: 'btn', onclick: () => overlay.remove() }, 'Later'),
    ),
  );
  overlay.append(card);
  document.body.append(overlay);
}

// ---------------------------------------------------------------- ⌘K --

const PAGES = [
  ['🏠 Home', '#'],
  ['🔒 My data & privacy', '#/my-data'],
  ['⌨ Typing practice', '#/typing', 'student'],
  ['🗂 My portfolio', '#/portfolio', 'student'],
  ['🏫 Schools & CCAs', '#/orgs', 'owner'],
  ['👩‍🏫 Staff', '#/admin', 'admin'],
  ['📊 Dashboard', '#/school', 'admin'],
  ['⚙ Setup', '#/setup', 'admin'],
  ['🛡 Safety', '#/safety', 'admin'],
  ['🔐 Data protection', '#/data-protection', 'admin'],
];

/** Ctrl+K (or ⌘K) anywhere: type to jump to a class, an assignment, a class page or a setting. */
export function installSearch({ backend, getMe }) {
  let overlay = null;
  const open = async () => {
    const me = getMe();
    if (!me || overlay) return;
    const input = h('input', { type: 'search', placeholder: 'Search classes, assignments and pages…', 'aria-label': 'Search', autocomplete: 'off' });
    const list = h('div', { class: 'k-list', role: 'listbox' });
    overlay = h('div', { class: 'overlay light k-overlay' }, h('div', { class: 'card k-card' }, input, list, h('p', { class: 'muted small' }, '↑ ↓ to move · Enter to open · Esc to close')));
    const close = () => (overlay?.remove(), (overlay = null));
    overlay.addEventListener('click', (e) => e.target === overlay && close());
    document.body.append(overlay);
    input.focus();
    const staff = me.role !== 'student';
    const admin = me.role === 'admin' || me.role === 'owner';
    let items = PAGES.filter(([, , who]) => !who || (who === 'student' && !staff) || (who === 'admin' && admin) || (who === 'owner' && me.role === 'owner')).map(([t, href]) => ({ t, href }));
    let sel = 0;
    const draw = () => {
      const q = input.value.trim().toLowerCase();
      const shown = items.filter((x) => !q || x.t.toLowerCase().includes(q)).slice(0, 12);
      sel = Math.min(sel, Math.max(0, shown.length - 1));
      list.replaceChildren(...(shown.length ? shown.map((x, i) => h('a', { class: `k-item${i === sel ? ' on' : ''}`, href: x.href, role: 'option', 'aria-selected': String(i === sel), onclick: close }, x.t, x.sub && h('span', { class: 'muted small' }, ` · ${x.sub}`))) : [h('p', { class: 'muted small' }, 'Nothing found.')]));
      return shown;
    };
    input.addEventListener('input', () => ((sel = 0), draw()));
    input.addEventListener('keydown', (e) => {
      const shown = draw();
      if (e.key === 'ArrowDown') (sel = Math.min(sel + 1, shown.length - 1)), draw(), e.preventDefault();
      else if (e.key === 'ArrowUp') (sel = Math.max(sel - 1, 0)), draw(), e.preventDefault();
      else if (e.key === 'Enter' && shown[sel]) (location.hash = shown[sel].href), close();
      else if (e.key === 'Escape') close();
    });
    draw();
    try {
      const classes = (await backend.listClasses()).slice(0, 40);
      const more = classes.flatMap((c) => {
        const base = staff ? `#/class/${c.id}` : `#/work/${c.id}`;
        return [
          { t: `📘 ${c.name}`, href: base, sub: c.archivedAt ? 'archived' : c.teacherName || '' },
          ...(staff
            ? [
                ['📊 Gradebook', `#/gradebook/${c.id}`],
                ['🖨 Printing', `#/printing/${c.id}`],
                ['🗓 Attendance', `#/attendance/${c.id}`],
                ['🎒 Loans', `#/loans/${c.id}`],
                ['🏫 School library', `#/library/${c.id}`],
                ['🧭 Skills map', `#/skills/${c.id}`],
                ['📄 Reports', `#/reports/${c.id}`],
                ['🎓 Certificates', `#/certificates/${c.id}`],
              ].map(([t, href]) => ({ t: `${t} · ${c.name}`, href }))
            : []),
        ];
      });
      const work = await Promise.all(classes.filter((c) => !c.archivedAt).slice(0, 12).map((c) => backend.listAssignments(c.id).then((l) => l.map((a) => ({ t: `${a.kind === 'quiz' ? '❓' : '💻'} ${a.title}`, sub: c.name, href: staff ? `#/assignment-edit/${c.id}/${a.id}` : `#/assignment/${a.id}` }))).catch(() => [])));
      items = [...items, ...more, ...work.flat()];
      if (overlay) draw();
    } catch {}
  };
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      open();
    }
  });
  return open;
}
