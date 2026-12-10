// Tools for running ClassCode across a whole school: the school dashboard
// (every class at a glance, end-of-term archive, a message to everyone),
// setting up classes from a CSV file, the activity log, the school's colour
// and calendar, and a getting-started guide for new teachers.

import { h } from './assignments.js';
import { exportButton } from './live.js';

const when = (t) => new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const today = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

// ------------------------------------------------------------- colours --

/** Use the school's colour for buttons and links (or the ClassCode blue). */
export function applySchoolColor(color) {
  const root = document.documentElement.style;
  if (color && /^#[0-9a-f]{6}$/i.test(color)) root.setProperty('--primary', color);
  else root.removeProperty('--primary');
}

/** Today's holiday from the school's calendar, if there is one. */
export const holidayToday = (holidays) => (Array.isArray(holidays) ? holidays.find((x) => x.date === today()) : null);

/** The term today is in (or the next one), from the school's calendar. */
export function termNow(calendar) {
  const t = today();
  const terms = [...(calendar?.terms || [])].sort((a, b) => a.start.localeCompare(b.start));
  const now = terms.find((x) => x.start <= t && t <= x.end);
  if (now) return { term: now, now: true, daysLeft: Math.round((new Date(now.end) - new Date(t)) / 86400000) };
  const next = terms.find((x) => x.start > t);
  return next ? { term: next, now: false, daysLeft: Math.round((new Date(next.start) - new Date(t)) / 86400000) } : null;
}

// --------------------------------------------------------- org picker --

/** Owners on the main site pick which school to look at; everyone else sees their own. */
function orgPicker({ backend, orgId, pickOrg, onChange }) {
  const sel = h('select', { 'aria-label': 'School or CCA', hidden: !pickOrg }, h('option', { value: '' }, 'Classes without a school'));
  if (!pickOrg) {
    queueMicrotask(() => onChange(orgId));
    return sel;
  }
  backend
    .listOrgs()
    .then((orgs) => {
      sel.append(...orgs.map((o) => h('option', { value: o.id }, o.name)));
      sel.value = orgId || orgs[0]?.id || '';
      onChange(sel.value || null);
    })
    .catch(() => onChange(orgId));
  sel.onchange = () => onChange(sel.value || null);
  return sel;
}

// -------------------------------------------------------- dashboard --

export function schoolDashboardView({ backend, page, orgId = null, pickOrg = false, orgName = '' }) {
  const err = h('p', { class: 'error', role: 'alert', hidden: true });
  const fail = (e) => {
    err.textContent = e.message;
    err.hidden = false;
  };
  const tiles = h('div', { class: 'grid stat-grid' });
  const backlog = h('div', { 'data-feature': 'backlog' });
  const table = h('div', { class: 'table-wrap' }, h('p', { class: 'muted' }, 'Loading…'));
  const picked = new Set();
  const archiveBtn = h('button', { class: 'btn', type: 'button', disabled: true }, '📦 Archive selected (end of term)');
  const restoreBtn = h('button', { class: 'btn', type: 'button', disabled: true }, '↩ Restore selected');
  const exportWrap = h('span', {});
  const showArchived = h('input', { type: 'checkbox' });
  let rows = [];

  const msg = h('textarea', { rows: 3, maxlength: 2000, placeholder: 'For example: ClassCode will be closed on Friday for the school trip.', 'aria-label': 'Message to the whole school' });
  const msgStatus = h('span', { class: 'muted small' });
  const sendMsg = async () => {
    if (!msg.value.trim()) return;
    if (!confirm('Send this message to every class in the school? Students see it on their class page.')) return;
    try {
      const n = await backend.schoolAnnounce(orgId, msg.value);
      msg.value = '';
      msgStatus.textContent = `Sent to ${n} class${n === 1 ? '' : 'es'} ✓`;
    } catch (e) {
      fail(e);
    }
  };

  const syncButtons = () => {
    const sel = rows.filter((r) => picked.has(r.id));
    archiveBtn.disabled = !sel.some((r) => !r.archivedAt);
    restoreBtn.disabled = !sel.some((r) => r.archivedAt);
  };
  const draw = () => {
    const live = rows.filter((r) => !r.archivedAt);
    const sum = (k) => live.reduce((n, r) => n + (Number(r[k]) || 0), 0);
    const tile = (n, label, alert) => h('div', { class: 'card stat' + (alert ? ' alert' : '') }, h('div', { class: 'stat-n' }, String(n)), h('div', { class: 'muted small' }, label));
    tiles.replaceChildren(
      tile(live.length, 'classes this term'),
      tile(sum('students'), 'students'),
      tile(sum('active7'), 'coded in the last 7 days'),
      tile(sum('handIns7'), 'hand-ins this week'),
      tile(sum('toMark'), 'waiting to be marked'),
      tile(sum('openHelp'), 'open help requests', sum('openHelp') > 0),
      tile(sum('openReports'), 'safety reports waiting', sum('openReports') > 0),
    );
    backlog.replaceChildren(...backlogCard(live));
    const shown = rows.filter((r) => showArchived.checked || !r.archivedAt);
    if (!shown.length) return table.replaceChildren(h('p', { class: 'muted' }, 'No classes yet.'));
    const all = h('input', { type: 'checkbox', 'aria-label': 'Select every class' });
    all.onchange = () => {
      for (const r of shown) all.checked ? picked.add(r.id) : picked.delete(r.id);
      draw();
    };
    table.replaceChildren(
      h(
        'table',
        { class: 'grid-table school-table' },
        h('thead', {}, h('tr', {}, h('th', {}, all), ...['Class', 'Teacher', 'Students', 'Active 7 days', 'Minutes 7 days', 'Hand-ins 7 days', 'To mark', 'Help', 'Reports'].map((x) => h('th', {}, x)))),
        h(
          'tbody',
          {},
          shown.map((r) => {
            const box = h('input', { type: 'checkbox', checked: picked.has(r.id), 'aria-label': `Select ${r.name}` });
            box.onchange = () => {
              box.checked ? picked.add(r.id) : picked.delete(r.id);
              syncButtons();
            };
            const pct = r.students ? Math.round((r.active7 / r.students) * 100) : 0;
            return h(
              'tr',
              { class: r.archivedAt ? 'archived' : '' },
              h('td', {}, box),
              h('td', {}, h('a', { href: `#/class/${r.id}` }, r.name), r.archivedAt ? h('span', { class: 'pill' }, 'Archived') : ''),
              h('td', {}, r.teacherName),
              h('td', {}, String(r.students)),
              h('td', {}, h('span', { class: 'bar-cell' }, h('span', { class: 'bar', style: `width:${pct}%` }), `${r.active7}`)),
              h('td', {}, String(r.minutes7)),
              h('td', {}, String(r.handIns7)),
              h('td', {}, String(r.toMark)),
              h('td', { class: r.openHelp ? 'warn' : '' }, String(r.openHelp)),
              h('td', { class: r.openReports ? 'warn' : '' }, r.openReports ? h('a', { href: `#/safety/${r.id}` }, String(r.openReports)) : '0'),
            );
          }),
        ),
      ),
    );
    syncButtons();
  };
  const load = async () => {
    err.hidden = true;
    try {
      rows = await backend.schoolDashboard(orgId);
      draw();
    } catch (e) {
      fail(e);
    }
  };
  const setArchived = async (archived) => {
    const ids = rows.filter((r) => picked.has(r.id) && !!r.archivedAt !== archived).map((r) => r.id);
    if (!ids.length) return;
    if (archived && !confirm(`Archive ${ids.length} class${ids.length === 1 ? '' : 'es'}?\n\nStudents can still open and download their work, but can't change it, and nobody can join. Nothing is deleted, and you can restore a class at any time.\n\nTip: download all the school's work first.`)) return;
    try {
      await backend.setClassesArchived(ids, archived);
      picked.clear();
      load();
    } catch (e) {
      fail(e);
    }
  };
  archiveBtn.onclick = () => setArchived(true);
  restoreBtn.onclick = () => setArchived(false);
  showArchived.onchange = draw;

  const notices = h('div', { 'data-feature': 'staffnotices' });
  const picker = orgPicker({
    backend,
    orgId,
    pickOrg,
    onChange: (id) => {
      orgId = id;
      exportWrap.replaceChildren(exportButton({ backend, orgId, name: orgName || 'school' }));
      // 📣 staff notices: post to every teacher in this school
      if (orgId) import('./schooltools.js').then((m) => notices.replaceChildren(m.staffNoticesCard({ backend, orgId, isAdmin: true }))).catch(() => {});
      else notices.replaceChildren();
      load();
    },
  });

  return page(
    h('p', {}, h('a', { href: '#' }, '← All classes')),
    h('div', { class: 'row spread' }, h('h2', {}, `🏫 ${orgName ? `${orgName} · ` : ''}School dashboard`), picker),
    h('p', { class: 'muted' }, 'Every class at a glance, this week. Numbers are real activity from the classes.'),
    err,
    tiles,
    h(
      'div',
      { class: 'row' },
      h('a', { class: 'btn', href: '#/bulk' }, '📥 Set up classes from a CSV'),
      h('a', { class: 'btn', href: '#/activity' }, '📜 Activity log'),
      h('a', { class: 'btn', href: '#/stats' }, '📈 Usage'),
      h('a', { class: 'btn', href: '#/safety' }, '🚩 Safety'),
      h('a', { class: 'btn', href: '#/new-year', 'data-feature': 'newyear', title: "Make next year's classes, bring the students across and archive this year's" }, '🔄 New school year'),
      h('a', { class: 'btn', href: '#/departments', 'data-feature': 'departments' }, '🧑‍🤝‍🧑 Departments'),
      h('a', { class: 'btn', href: '#/sign-in-activity', 'data-feature': 'signinactivity' }, '🔐 Sign-in activity'),
      h('a', { class: 'btn', href: '#/storage', 'data-feature': 'storage' }, '📦 Storage use'),
      h('a', { class: 'btn', href: 'check.html', target: '_blank', rel: 'noopener', 'data-feature': 'computercheck', title: 'Open this on a lab computer to see if ClassCode will work well on it' }, '💻 Computer check'),
    ),
    h('div', { class: 'card' }, h('h3', {}, '📢 Message the whole school'), h('p', { class: 'muted small' }, 'It shows on every current class page, like a teacher\'s class message.'), msg, h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'button', onclick: sendMsg }, 'Send to every class'), msgStatus)),
    notices,
    backlog,
    h('div', { class: 'row spread' }, h('h3', {}, 'Classes'), h('label', { class: 'inline small' }, showArchived, 'Show archived classes')),
    table,
    h('div', { class: 'card' }, h('h3', {}, '📦 End of term'), h('p', { class: 'muted small' }, "Tick the classes that have finished, then archive them. Archived classes are read-only for students and can't be joined; nothing is deleted. Download a copy of everything first if you like."), h('div', { class: 'row' }, archiveBtn, restoreBtn, exportWrap)),
  );
}

// ✍ Marking backlog: work waiting for a mark, per teacher, and how long the oldest
// piece has waited. In name order on purpose: it helps admins offer help, it isn't a ranking.
const daysAgo = (t) => (t ? Math.max(0, Math.floor((Date.now() - new Date(t)) / 86400000)) : null);
function backlogCard(live) {
  const by = new Map();
  for (const r of live) {
    if (!r.toMark) continue;
    const k = r.teacherName || '—';
    const t = by.get(k) || { name: k, toMark: 0, oldest: null, classes: [] };
    t.toMark += Number(r.toMark) || 0;
    if (r.oldestToMark && (!t.oldest || r.oldestToMark < t.oldest)) t.oldest = r.oldestToMark;
    t.classes.push(r);
    by.set(k, t);
  }
  const list = [...by.values()].sort((a, b) => a.name.localeCompare(b.name));
  const age = (t) => {
    const d = daysAgo(t);
    return d == null ? '' : d === 0 ? 'today' : d === 1 ? '1 day' : `${d} days`;
  };
  return [
    h(
      'details',
      { class: 'card backlog-card' },
      h('summary', {}, h('strong', {}, '✍ Marking backlog'), h('span', { class: 'muted small' }, list.length ? ` · ${list.reduce((n, t) => n + t.toMark, 0)} waiting across ${list.length} teacher${list.length === 1 ? '' : 's'}` : ' · nothing waiting')),
      h('p', { class: 'muted small' }, "Work handed in and not marked yet, by teacher, with how long the oldest piece has waited. It's in name order and only for offering help: it isn't a ranking."),
      list.length
        ? h(
            'table',
            { class: 'grid-table' },
            h('thead', {}, h('tr', {}, ['Teacher', 'Waiting', 'Oldest has waited', 'Classes'].map((x) => h('th', {}, x)))),
            h(
              'tbody',
              {},
              list.map((t) =>
                h(
                  'tr',
                  {},
                  h('td', {}, t.name),
                  h('td', {}, String(t.toMark)),
                  h('td', { class: daysAgo(t.oldest) >= 14 ? 'warn' : '' }, age(t.oldest)),
                  h('td', {}, t.classes.flatMap((c, i) => [i ? ', ' : '', h('a', { href: `#/class/${c.id}` }, c.name), ` (${c.toMark})`])),
                ),
              ),
            ),
          )
        : h('p', { class: 'muted' }, 'Nothing is waiting to be marked. 🎉'),
    ),
  ];
}

// ------------------------------------------------------- CSV bulk setup --

/** A small CSV reader (quotes, commas and new lines inside quotes). */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') (cell += '"'), i++;
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',' || ch === '\t' || ch === ';') (row.push(cell), (cell = ''));
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      if (row.some((c) => c.trim())) rows.push(row.map((c) => c.trim()));
      row = [];
      cell = '';
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim())) rows.push(row.map((c) => c.trim()));
  return rows;
}

const SAMPLE = 'class,teacher_email,student_email,student_name\nY7 Python,teacher@school.ac.th,student1@school.ac.th,Somchai P.\nY7 Python,teacher@school.ac.th,student2@school.ac.th,Malee K.';

export function bulkSetupView({ backend, page }) {
  const text = h('textarea', { rows: 10, class: 'mono', placeholder: SAMPLE, 'aria-label': 'CSV' });
  const file = h('input', { type: 'file', accept: '.csv,text/csv,.txt' });
  const preview = h('div', {});
  const log = h('div', { class: 'bulk-log' });
  const goBtn = h('button', { class: 'btn primary', type: 'button', disabled: true }, 'Create classes and invite students');
  let plan = [];
  let staff = null;

  file.onchange = async () => {
    const f = file.files[0];
    if (f) text.value = await f.text();
    check();
  };
  const check = async () => {
    staff ||= await backend.listStaff().catch(() => []);
    const rows = parseCsv(text.value);
    if (rows[0] && /class/i.test(rows[0][0]) && /mail/i.test(rows[0].join(' '))) rows.shift();
    const byClass = new Map();
    const problems = [];
    rows.forEach((r, i) => {
      const [cls, teacherEmail, email, name] = r;
      if (!cls) return problems.push(`Row ${i + 1}: no class name`);
      const key = `${cls}\u0000${(teacherEmail || '').toLowerCase()}`;
      if (!byClass.has(key)) byClass.set(key, { name: cls.slice(0, 80), teacherEmail: (teacherEmail || '').toLowerCase(), teacher: null, students: [] });
      const g = byClass.get(key);
      if (email) {
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) problems.push(`Row ${i + 1}: "${email}" is not an email address`);
        else g.students.push({ email: email.toLowerCase(), name: name || '' });
      }
    });
    plan = [...byClass.values()];
    for (const g of plan) {
      g.teacher = g.teacherEmail ? staff.find((s) => (s.email || '').toLowerCase() === g.teacherEmail) : null;
      if (g.teacherEmail && !g.teacher) problems.push(`${g.name}: no teacher with the email ${g.teacherEmail}. Invite them on the Staff page first, or leave it empty to make the class yours.`);
    }
    const ok = plan.filter((g) => !g.teacherEmail || g.teacher);
    goBtn.disabled = !ok.length;
    preview.replaceChildren(
      plan.length
        ? h(
            'table',
            { class: 'grid-table' },
            h('thead', {}, h('tr', {}, h('th', {}, 'Class'), h('th', {}, 'Teacher'), h('th', {}, 'Students'))),
            h('tbody', {}, plan.map((g) => h('tr', {}, h('td', {}, g.name), h('td', { class: g.teacherEmail && !g.teacher ? 'warn' : '' }, g.teacher?.displayName || (g.teacherEmail ? `${g.teacherEmail} (not found)` : 'Me')), h('td', {}, String(g.students.length))))),
          )
        : '',
      problems.length ? h('ul', { class: 'small warn' }, problems.slice(0, 30).map((p) => h('li', {}, p))) : '',
    );
  };
  text.addEventListener('input', () => {
    clearTimeout(text.t);
    text.t = setTimeout(check, 300);
  });
  goBtn.onclick = async () => {
    goBtn.disabled = true;
    const existing = await backend.listClasses();
    const lines = [];
    for (const g of plan.filter((x) => !x.teacherEmail || x.teacher)) {
      try {
        let c = existing.find((x) => x.name === g.name && !x.archivedAt && (!g.teacher || x.teacherId === g.teacher.id));
        let made = false;
        if (!c) {
          c = await backend.createClass(g.name, g.teacher?.id);
          made = true;
        }
        const r = g.students.length ? await backend.addInvites(c.id, g.students) : { added: 0 };
        lines.push(h('li', {}, `✓ ${g.name}: ${made ? 'class created' : 'class already there'}, ${r.added ?? g.students.length} student${g.students.length === 1 ? '' : 's'} invited`));
      } catch (e) {
        lines.push(h('li', { class: 'error' }, `✗ ${g.name}: ${e.message}`));
      }
      log.replaceChildren(h('ul', {}, lines));
    }
    log.append(h('p', { class: 'muted small' }, 'Invited students join their classes automatically the first time they sign in with that email (Google sign-in works too).'));
  };
  return page(
    h('p', {}, h('a', { href: '#/school' }, '← School dashboard')),
    h('h2', {}, '📥 Set up classes from a CSV'),
    h('p', { class: 'muted' }, 'Export a list from your school system (or a spreadsheet) with one row per student: class, teacher_email, student_email, student_name. Each class is made for its teacher, and the students are invited by email. Run it again with new names any time: classes that already exist are reused.'),
    h('div', { class: 'row' }, file, h('button', { class: 'btn small', type: 'button', onclick: () => ((text.value = SAMPLE), check()) }, 'Show an example')),
    text,
    preview,
    goBtn,
    log,
  );
}

// ------------------------------------------------------- activity log --

export function activityView({ backend, page, orgId = null, pickOrg = false }) {
  const list = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  const search = h('input', { type: 'search', placeholder: 'Search the log', 'aria-label': 'Search the log' });
  let rows = [];
  const draw = () => {
    const q = search.value.trim().toLowerCase();
    const shown = q ? rows.filter((r) => `${r.actor} ${r.action} ${r.detail}`.toLowerCase().includes(q)) : rows;
    list.replaceChildren(
      shown.length
        ? h('table', { class: 'grid-table activity-table' }, h('thead', {}, h('tr', {}, h('th', {}, 'When'), h('th', {}, 'Who'), h('th', {}, 'What'))), h('tbody', {}, shown.map((r) => h('tr', {}, h('td', { class: 'small muted' }, when(r.at)), h('td', {}, r.actor), h('td', {}, h('strong', {}, r.action), r.detail ? h('div', { class: 'small muted' }, r.detail) : '')))))
        : h('p', { class: 'muted' }, 'Nothing logged yet.'),
    );
  };
  const download = () => {
    const csv = [['when', 'who', 'what', 'detail'], ...rows.map((r) => [r.at, r.actor, r.action, r.detail])].map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = h('a', { href: URL.createObjectURL(new Blob([csv], { type: 'text/csv' })), download: `classcode-activity-${today()}.csv` });
    a.click();
  };
  search.oninput = draw;
  const picker = orgPicker({
    backend,
    orgId,
    pickOrg,
    onChange: async (id) => {
      try {
        rows = await backend.activityLog(id);
        draw();
      } catch (e) {
        list.replaceChildren(h('p', { class: 'error' }, e.message));
      }
    },
  });
  return page(
    h('p', {}, h('a', { href: '#/school' }, '← School dashboard')),
    h('div', { class: 'row spread' }, h('h2', {}, '📜 Activity log'), picker),
    h('p', { class: 'muted' }, 'Who changed what: classes made, archived or deleted, staff and roles, settings, safety reports and data requests. Kept so the school can see what happened, and when.'),
    h('div', { class: 'row' }, search, h('button', { class: 'btn small', type: 'button', onclick: download }, '⬇ CSV')),
    list,
  );
}

// --------------------------------------------------- colour and calendar --

export function lookCard({ backend, org }) {
  const color = h('input', { type: 'color', value: org.color || '#2563eb', 'aria-label': 'School colour' });
  const useColor = h('input', { type: 'checkbox', checked: !!org.color });
  const cal = structuredClone(org.calendar || {});
  cal.terms ||= [];
  cal.holidays ||= [];
  const terms = h('div', { class: 'cal-list' });
  const holidays = h('div', { class: 'cal-list' });
  const status = h('span', { class: 'muted small' });
  const drawTerms = () =>
    terms.replaceChildren(
      ...cal.terms.map((t, i) =>
        h(
          'div',
          { class: 'row' },
          h('input', { value: t.name || '', placeholder: 'Term 1', 'aria-label': 'Term name', oninput: (e) => (t.name = e.target.value) }),
          h('input', { type: 'date', value: t.start || '', 'aria-label': 'Starts', oninput: (e) => (t.start = e.target.value) }),
          h('span', {}, 'to'),
          h('input', { type: 'date', value: t.end || '', 'aria-label': 'Ends', oninput: (e) => (t.end = e.target.value) }),
          h('button', { class: 'icon', type: 'button', title: 'Remove', onclick: () => (cal.terms.splice(i, 1), drawTerms()) }, '✕'),
        ),
      ),
      h('button', { class: 'btn small', type: 'button', onclick: () => (cal.terms.push({ name: `Term ${cal.terms.length + 1}`, start: '', end: '' }), drawTerms()) }, '＋ Add a term'),
    );
  const drawHolidays = () =>
    holidays.replaceChildren(
      ...cal.holidays.map((x, i) =>
        h(
          'div',
          { class: 'row' },
          h('input', { type: 'date', value: x.date || '', 'aria-label': 'Date', oninput: (e) => (x.date = e.target.value) }),
          h('input', { value: x.name || '', placeholder: 'Holiday name', 'aria-label': 'Holiday name', oninput: (e) => (x.name = e.target.value) }),
          h('button', { class: 'icon', type: 'button', title: 'Remove', onclick: () => (cal.holidays.splice(i, 1), drawHolidays()) }, '✕'),
        ),
      ),
      h('button', { class: 'btn small', type: 'button', onclick: () => (cal.holidays.push({ date: '', name: '' }), drawHolidays()) }, '＋ Add a holiday'),
    );
  drawTerms();
  drawHolidays();
  color.oninput = () => useColor.checked && applySchoolColor(color.value);
  useColor.onchange = () => applySchoolColor(useColor.checked ? color.value : null);
  const save = async () => {
    const calendar = { terms: cal.terms.filter((t) => t.start || t.end), holidays: cal.holidays.filter((x) => x.date).sort((a, b) => a.date.localeCompare(b.date)) };
    status.textContent = 'Saving…';
    try {
      await backend.setOrgLook(org.id, { color: useColor.checked ? color.value : null, calendar });
      org.color = useColor.checked ? color.value : null;
      org.calendar = calendar;
      status.textContent = 'Saved ✓';
    } catch (e) {
      status.textContent = '';
      alert(e.message);
    }
  };
  return h(
    'div',
    { class: 'card look-card' },
    h('h3', {}, '🎨 School colour and calendar'),
    h('label', { class: 'inline' }, useColor, "Use the school's colour for buttons and links: ", color),
    h('h4', {}, '🗓 Terms'),
    h('p', { class: 'muted small' }, 'Teachers see which term it is and how many days are left. Archive classes at the end of each term from the School dashboard.'),
    terms,
    h('h4', {}, '🏖 Holidays'),
    h('p', { class: 'muted small' }, 'Students and teachers see a note on holidays.'),
    holidays,
    h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'button', onclick: save }, 'Save colour and calendar'), status),
  );
}

// ---------------------------------------------------- teacher guide --

const GUIDE_KEY = 'classcode_guide_hidden';

/** A getting-started checklist for new teachers, ticked off from what they have really done. */
export function teacherGuideCard({ backend, classes }) {
  try {
    if (localStorage.getItem(GUIDE_KEY)) return '';
  } catch {}
  const mine = classes.filter((c) => c.mine !== false && !c.archivedAt);
  const first = mine[0];
  const steps = [
    ['create', 'Create your first class', 'Type a name above and press Create class.', mine.length > 0],
    ['students', 'Add students', 'Give them the join code, or add them by email on the Students tab.', mine.some((c) => c.studentCount > 0)],
    ['starter', 'Set up the model workspace', 'Files you put there are copied to every student (Content tab → Edit model workspace).', null],
    ['assign', 'Give an assignment', 'Use the exercise library for a ready-made one (Work tab).', null],
    ['live', 'Run a lesson', 'Show your screen, lock screens, or run a quick poll (Live tab).', null],
  ];
  const list = h('ol', { class: 'guide-steps' });
  const card = h(
    'div',
    { class: 'card guide-card' },
    h('div', { class: 'row spread' }, h('h3', {}, '🎓 Getting started'), h('button', { class: 'icon', type: 'button', title: 'Hide the guide', onclick: () => (card.remove(), (() => { try { localStorage.setItem(GUIDE_KEY, '1'); } catch {} })()) }, '✕')),
    list,
    h('p', { class: 'small' }, 'Want to practise first? ', h('a', { href: './?demo=1#/demo-teacher', target: '_blank', rel: 'noopener' }, 'Open a practice class ↗'), h('span', { class: 'muted' }, ' (a separate demo with made-up students; nothing there is real or saved for others).')),
  );
  const draw = () => {
    const done = steps.filter((s) => s[3]).length;
    list.replaceChildren(...steps.map(([, t, hint, ok]) => h('li', { class: ok ? 'done' : '' }, h('span', { class: 'tick', 'aria-hidden': 'true' }, ok ? '✓' : ''), h('strong', {}, t), h('span', { class: 'muted small' }, ` ${hint}`))));
    if (done === steps.length) card.remove();
  };
  draw();
  if (first) {
    Promise.all([backend.listStarterFiles(first.id).catch(() => []), backend.listAssignments(first.id).catch(() => []), backend.listAnnouncements(first.id, 1).catch(() => [])]).then(([files, asg, msgs]) => {
      steps[2][3] = files.length > 0;
      steps[3][3] = asg.length > 0;
      steps[4][3] = msgs.length > 0 || asg.length > 1;
      draw();
    });
  }
  return card;
}
