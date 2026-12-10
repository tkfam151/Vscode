// Badges & points (with an optional class leaderboard) and printable progress
// reports. Points come from what students already do: 10 per hand-in, +5 if on
// time, up to +10 per returned mark, +2 per day present.

import { h, letter, percent, statusOf } from './assignments.js';
import { printDocs, titleBlock, signatures, orgFrom, refNo, verifyBlock, qrReady, issue } from './print.js';

export const BADGES = [
  { icon: '🚀', name: 'First hand-in', how: 'Hand in your first assignment', got: (s) => s.handIns >= 1 },
  { icon: '⏰', name: 'Always on time', how: 'Hand in 5 assignments on time', got: (s) => s.onTime >= 5 },
  { icon: '💯', name: 'Perfect score', how: 'Get full marks on an assignment', got: (s) => s.perfect >= 1 },
  { icon: '🧠', name: 'Quiz whiz', how: 'Hand in 3 quizzes', got: (s) => s.quizzes >= 3 },
  { icon: '📅', name: 'Regular', how: 'Come to class on 10 different days', got: (s) => s.days >= 10 },
  { icon: '🏗', name: 'Busy builder', how: 'Hand in 10 assignments', got: (s) => s.handIns >= 10 },
  { icon: '🏆', name: '100 points', how: 'Reach 100 points', got: (s) => s.points >= 100 },
  { icon: '🧩', name: 'Puzzle solver', how: 'Solve 5 daily challenges', got: (s) => s.daily >= 5 },
  { icon: '🤝', name: 'Helper', how: 'Get 3 "Helped me" kudos from classmates', got: (s) => s.helped >= 3 },
  { icon: '💛', name: 'Class favourite', how: 'Get 10 kudos from classmates', got: (s) => s.kudos >= 10 },
  { icon: '🔥', name: 'On fire', how: 'Solve the daily challenge 5 school days in a row', got: (s) => s.streak >= 5 },
];
export const badgesOf = (s) => BADGES.filter((b) => b.got(s));

const errorBox = () => h('p', { class: 'error', role: 'alert', hidden: true });
const showError = (box, e) => {
  box.textContent = e.message;
  box.hidden = false;
};

// --------------------------------------------------------------- students --

export function studentProgress({ backend, page, classId }) {
  const err = errorBox();
  const title = h('h2', {}, '🏅 Badges & points');
  const body = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  Promise.all([backend.listClasses(), backend.classProgress(classId)])
    .then(([classes, p]) => {
      const c = classes.find((x) => x.id === classId);
      if (c) title.textContent = `🏅 ${c.name} · Badges & points`;
      const mine = p.students.find((s) => s.me) || { points: 0, handIns: 0, onTime: 0, perfect: 0, quizzes: 0, days: 0 };
      body.replaceChildren(
        h(
          'div',
          { class: 'card points-card' },
          h('div', { class: 'big-points' }, String(mine.points)),
          h('div', {}, h('strong', {}, 'points'), h('div', { class: 'muted small' }, `${mine.handIns} handed in · ${mine.onTime} on time · ${mine.days} day${mine.days === 1 ? '' : 's'} in class`)),
        ),
        h('h3', {}, 'Badges'),
        h(
          'div',
          { class: 'award-grid' },
          BADGES.map((b) => {
            const got = b.got(mine);
            return h('div', { class: `award ${got ? 'got' : 'locked'}`, title: got ? `You earned ${b.name}!` : b.how }, h('div', { class: 'b-icon' }, got ? b.icon : '🔒'), h('strong', {}, b.name), h('span', { class: 'small muted' }, got ? 'Earned!' : b.how));
          }),
        ),
        p.showLeaderboard &&
          h(
            'div',
            { class: 'card leaderboard' },
            h('h3', {}, '🏆 Class leaderboard'),
            h(
              'ol',
              {},
              p.students.slice(0, 10).map((s) => h('li', { class: s.me ? 'me' : '' }, h('span', {}, s.displayName + (s.me ? ' (you)' : '')), h('strong', {}, `${s.points} pts`))),
            ),
          ),
        h('p', { class: 'muted small' }, 'How to earn points: 10 for each hand-in, 5 more if it is on time, up to 10 for each returned mark, and 2 for each day you come to class.'),
      );
    })
    .catch((e) => showError(err, e));
  return page(h('p', {}, h('a', { href: '#' }, '← My classes')), title, err, body);
}

// ---------------------------------------------------- teacher: class card --

export function badgesCard({ backend, classId }) {
  const err = errorBox();
  const table = h('div', {}, h('p', { class: 'muted small' }, 'Loading…'));
  const toggle = h('input', { type: 'checkbox' });
  const load = async () => {
    const p = await backend.classProgress(classId);
    toggle.checked = !!p.showLeaderboard;
    table.replaceChildren(
      p.students.length
        ? h(
            'table',
            { class: 'points-table' },
            h('thead', {}, h('tr', {}, h('th', {}, 'Student'), h('th', {}, 'Points'), h('th', {}, 'Badges'))),
            h(
              'tbody',
              {},
              p.students.map((s) => h('tr', {}, h('td', {}, s.displayName), h('td', {}, h('strong', {}, String(s.points))), h('td', { class: 'badge-icons', title: badgesOf(s).map((b) => b.name).join(', ') }, badgesOf(s).map((b) => b.icon).join(' ') || '·'))),
            ),
          )
        : h('p', { class: 'muted small' }, 'No students yet.'),
    );
  };
  toggle.onchange = async () => {
    err.hidden = true;
    try {
      await backend.setClassState(classId, { showLeaderboard: toggle.checked });
    } catch (e) {
      showError(err, e);
      toggle.checked = !toggle.checked;
    }
  };
  load().catch((e) => showError(err, e));
  return h(
    'details',
    { class: 'card badges-card', 'data-feature': 'badges' },
    h('summary', {}, h('strong', {}, '🏅 Badges & points'), h('span', { class: 'muted small' }, ' (from hand-ins, marks and attendance)')),
    h('label', { class: 'inline' }, toggle, ' Show the class leaderboard (names and points) to students'),
    err,
    table,
  );
}

// ------------------------------------------------------ progress reports --

export function reportsView({ backend, page, classId, me }) {
  const err = errorBox();
  const title = h('h2', {}, '📄 Progress reports');
  const body = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  Promise.all([backend.getRoster(classId), backend.gradebook(classId), backend.attendance(classId, 366).catch(() => []), backend.classProgress(classId).catch(() => ({ students: [] }))])
    .then(([roster, gb, att, prog]) => {
      title.textContent = `📄 ${roster.class.name} · Progress reports`;
      const general = h('textarea', { rows: 3, placeholder: 'A note for every report (optional), e.g. "This term we learned loops, functions and web pages."' });
      const rows = gb.students.map((st) => {
        const pick = h('input', { type: 'checkbox', checked: true });
        const note = h('textarea', { rows: 2, placeholder: `Comment for ${st.displayName} (optional)` });
        return { st, pick, note, el: h('div', { class: 'report-row' }, h('label', { class: 'inline' }, pick, h('strong', {}, st.displayName)), note) };
      });
      const print = async () => {
        const chosen = rows.filter((r) => r.pick.checked);
        if (!chosen.length) return showError(err, new Error('Pick at least one student.'));
        await qrReady();
        const issued = [];
        const esc = (x) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
        const meeting = kind.value === 'meeting';
        const pages = chosen.map(({ st, note }) => {
          if (meeting) {
            const ref = refNo('MTG');
            issued.push({ ref, studentId: st.studentId, title: `Parent meeting – ${roster.class.name}`.slice(0, 120) });
            return { ref, html: meetingSheet({ st, note: note.value, general: general.value, gb, att, prog, roster, me, ref, esc }) };
          }
          const subOf = (a) => gb.submissions.find((s) => s.assignmentId === a.id && s.studentId === st.studentId);
          let got = 0;
          let max = 0;
          const mineOnly = (a) => a.published !== false && (!a.assignees?.length || a.assignees.includes(st.studentId));
          const lines = gb.assignments
            .filter(mineOnly)
            .map((a) => {
              const s = subOf(a);
              const status = statusOf(a, s, st.studentId);
              if (s?.score != null && s.status === 'returned') {
                got += Number(s.score);
                max += Number(a.points);
              }
              return `<tr><td>${esc(a.title)}</td><td>${esc(status.label)}</td><td>${s?.status === 'returned' && s.score != null ? `${esc(s.score)} / ${esc(a.points)}` : '–'}</td></tr>`;
            });
          const pct = max ? Math.round((got / max) * 1000) / 10 : null;
          const days = att.filter((x) => x.workspaceId === st.workspaceId).length;
          const p = prog.students.find((x) => x.studentId === st.studentId);
          const badges = p ? badgesOf(p) : [];
          const ref = refNo('RPT');
          issued.push({ ref, studentId: st.studentId, title: `Progress report – ${roster.class.name}`.slice(0, 120) });
          const org = orgFrom(roster.class);
          return { ref, html: `${titleBlock({ title: 'Progress report', subtitle: roster.class.name, ref, be: !!org.print.beDates })}
            <dl class="kv"><dt>Student</dt><dd>${esc(st.displayName)}</dd><dt>Class</dt><dd>${esc(roster.class.name)}</dd><dt>Teacher</dt><dd>${esc(roster.class.teacherName || me.displayName)}</dd></dl>
            
            <div class="stats"><div><b>${pct == null ? '–' : `${pct}%`}</b><span>overall mark${pct == null ? '' : ` (${letter(pct)})`}</span></div><div><b>${lines.length ? gb.assignments.filter((a) => mineOnly(a) && ['turned_in', 'late', 'returned', 'graded'].includes(statusOf(a, subOf(a)).key)).length : 0} / ${lines.length}</b><span>assignments handed in</span></div><div><b>${days}</b><span>days in class</span></div>${p ? `<div><b>${p.points}</b><span>points</span></div>` : ''}</div>
            <table><thead><tr><th>Assignment</th><th>Status</th><th>Mark</th></tr></thead><tbody>${lines.join('') || '<tr><td colspan="3">No assignments yet.</td></tr>'}</tbody></table>
            ${badges.length ? `<p class="badges">Badges: ${badges.map((b) => `${b.icon} ${esc(b.name)}`).join(' · ')}</p>` : ''}
            ${general.value.trim() ? `<div class="note"><b>About the class</b><p>${esc(general.value)}</p></div>` : ''}
            ${note.value.trim() ? `<div class="note"><b>Teacher's comment</b><p>${esc(note.value)}</p></div>` : ''}
            ${signatures([{ role: 'Class teacher', name: roster.class.teacherName || me.displayName }, { role: org.print.principalTitle || 'Principal' }], { stamp: true })}${verifyBlock(ref)}` };
        });
        try {
          printDocs({
            title: `${roster.class.name} – ${meeting ? 'parent meeting sheets' : 'progress reports'}`,
            org: orgFrom(roster.class),
            pages,
            note: `${pages.length} ${meeting ? 'sheet' : 'report'}${pages.length === 1 ? '' : 's'} · one student per page`,
            css: MEETING_CSS + '.verify{margin-top:4mm}.stats{display:flex;gap:3mm;margin:3mm 0 4mm}.stats div{flex:1;border:1px solid var(--line);border-radius:3px;padding:2mm;text-align:center}.stats b{display:block;font-size:14pt}.stats span{color:var(--soft);font-size:8pt}.note{margin-top:3mm;border-left:2px solid var(--accent);padding:1mm 3mm}.note p{margin:1mm 0 0;white-space:pre-wrap}.badges{margin-top:3mm}',
          });
          issue(backend, classId, meeting ? 'other' : 'report', issued);
        } catch (e) {
          showError(err, e);
        }
      };
      const kind = h('select', { 'aria-label': 'What to print' }, h('option', { value: 'report' }, '📄 Progress report'), h('option', { value: 'meeting' }, '🧾 Parent meeting sheet'));
      body.replaceChildren(
        h('p', { class: 'muted' }, "One page per student, with their marks, what they've handed in, attendance, points and badges, plus your comments. Comments aren't saved: they only go on the printed reports."),
        h('label', { 'data-feature': 'meetingsheet', title: 'A meeting sheet adds skills, recent work, things to talk about and space to write notes in the meeting.' }, 'Print ', kind),
        h('label', {}, 'Note for every report', general),
        h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: () => rows.forEach((r) => (r.pick.checked = true)) }, 'Select all'), h('button', { class: 'btn small', onclick: () => rows.forEach((r) => (r.pick.checked = false)) }, 'Select none')),
        h('div', { class: 'report-list' }, rows.length ? rows.map((r) => r.el) : h('p', { class: 'muted' }, 'No students yet.')),
        h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: print, disabled: !rows.length }, '🖨 Print / save as PDF')),
      );
    })
    .catch((e) => showError(err, e));
  return page(h('p', {}, h('a', { href: `#/class/${classId}` }, '← Back to the class')), title, err, body);
}

// 🧾 Parent meeting sheet: one page to have on the table in a parents' meeting.
const MEETING_CSS = '.mt-cols{display:flex;gap:4mm}.mt-cols>div{flex:1}.mt h4{margin:3mm 0 1mm;font-size:10pt}.mt ul{margin:0;padding-left:5mm}.lines div{border-bottom:1px solid var(--line);height:7mm}.skill-bar{display:inline-block;height:2.2mm;background:var(--accent);vertical-align:middle;margin-right:2mm}';
function meetingSheet({ st, note, general, gb, att, prog, roster, me, ref, esc }) {
  const mine = gb.assignments.filter((a) => a.published !== false && (!a.assignees?.length || a.assignees.includes(st.studentId)));
  const subOf = (a) => gb.submissions.find((s) => s.assignmentId === a.id && s.studentId === st.studentId);
  const marked = mine.map((a) => ({ a, s: subOf(a) })).filter(({ s }) => s?.status === 'returned' && s.score != null);
  const pctOf = ({ a, s }) => (Number(a.points) ? (Number(s.score) / Number(a.points)) * 100 : null);
  let got = 0;
  let max = 0;
  for (const { a, s } of marked) {
    got += Number(s.score);
    max += Number(a.points);
  }
  const pct = max ? Math.round((got / max) * 100) : null;
  const status = mine.map((a) => ({ a, st: statusOf(a, subOf(a), st.studentId) }));
  const missing = status.filter((x) => x.st.key === 'missing');
  const late = mine.filter((a) => a.dueAt && subOf(a)?.turnedInAt > a.dueAt).length;
  const handed = status.filter((x) => ['turned_in', 'late', 'returned', 'graded'].includes(x.st.key)).length;
  const mineAtt = att.filter((x) => x.workspaceId === st.workspaceId);
  const since = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const days30 = mineAtt.filter((x) => String(x.day) >= since).length;
  // skills: the average mark on returned work tagged with each skill
  const skills = new Map();
  for (const m of marked) {
    const p = pctOf(m);
    if (p == null) continue;
    for (const k of m.a.settings?.skills || []) skills.set(k, [...(skills.get(k) || []), p]);
  }
  const skillRows = [...skills].map(([k, ps]) => ({ k, n: ps.length, avg: Math.round(ps.reduce((x, y) => x + y, 0) / ps.length) })).sort((a, b) => b.avg - a.avg);
  const recent = status
    .filter((x) => x.a.dueAt || subOf(x.a))
    .sort((x, y) => String(subOf(y.a)?.turnedInAt || y.a.dueAt || '').localeCompare(String(subOf(x.a)?.turnedInAt || x.a.dueAt || '')))
    .slice(0, 6);
  const talk = [];
  if (skillRows.length) talk.push(`Strongest skill: <b>${esc(skillRows[0].k)}</b> (${skillRows[0].avg}%)`);
  if (skillRows.length > 1) talk.push(`Skill to work on: <b>${esc(skillRows.at(-1).k)}</b> (${skillRows.at(-1).avg}%)`);
  if (missing.length) talk.push(`Work not handed in: ${missing.slice(0, 5).map((x) => esc(x.a.title)).join(', ')}${missing.length > 5 ? ` and ${missing.length - 5} more` : ''}`);
  if (late) talk.push(`${late} piece${late === 1 ? ' was' : 's were'} handed in late`);
  if (!missing.length && mine.length) talk.push('Every piece of work so far has been handed in');
  const p = prog.students.find((x) => x.studentId === st.studentId);
  const badges = p ? badgesOf(p) : [];
  if (badges.length) talk.push(`Badges: ${badges.map((b) => `${b.icon} ${esc(b.name)}`).join(' · ')}`);
  const teacher = roster.class.teacherName || me.displayName;
  const org = orgFrom(roster.class);
  return `${titleBlock({ title: 'Parent meeting', subtitle: roster.class.name, ref, be: !!org.print.beDates })}
    <div class="mt">
    <dl class="kv"><dt>Student</dt><dd>${esc(st.displayName)}</dd><dt>Class</dt><dd>${esc(roster.class.name)}</dd><dt>Teacher</dt><dd>${esc(teacher)}</dd><dt>Meeting date</dt><dd>____________________</dd></dl>
    <div class="stats"><div><b>${pct == null ? '–' : `${pct}%`}</b><span>average mark${pct == null ? '' : ` (${letter(pct)})`}</span></div><div><b>${handed} / ${mine.length}</b><span>handed in</span></div><div><b>${missing.length}</b><span>not handed in</span></div><div><b>${days30}</b><span>days in class (last 30)</span></div><div><b>${mineAtt.length}</b><span>days in class (this year)</span></div></div>
    <div class="mt-cols"><div>
      <h4>Skills</h4>
      ${skillRows.length ? `<table><thead><tr><th>Skill</th><th>Average</th><th>Pieces</th></tr></thead><tbody>${skillRows.map((r) => `<tr><td>${esc(r.k)}</td><td><span class="skill-bar" style="width:${Math.max(1, Math.round(r.avg / 5))}mm"></span>${r.avg}%</td><td>${r.n}</td></tr>`).join('')}</tbody></table>` : '<p class="soft">No marked work is tagged with skills yet.</p>'}
      <h4>Recent work</h4>
      <table><thead><tr><th>Work</th><th>Status</th><th>Mark</th></tr></thead><tbody>${recent.map(({ a, st: x }) => { const s = subOf(a); return `<tr><td>${esc(a.title)}</td><td>${esc(x.label)}</td><td>${s?.status === 'returned' && s.score != null ? `${esc(s.score)} / ${esc(a.points)}` : '–'}</td></tr>`; }).join('') || '<tr><td colspan="3">No work yet.</td></tr>'}</tbody></table>
    </div><div>
      <h4>To talk about</h4>
      <ul>${talk.map((t) => `<li>${t}</li>`).join('') || '<li>Nothing to flag yet.</li>'}</ul>
      ${general.trim() ? `<div class="note"><b>About the class</b><p>${esc(general)}</p></div>` : ''}
      ${note.trim() ? `<div class="note"><b>Teacher's notes</b><p>${esc(note)}</p></div>` : ''}
      <h4>Notes from the meeting</h4><div class="lines">${'<div></div>'.repeat(6)}</div>
      <h4>Agreed next steps</h4><div class="lines">${'<div></div>'.repeat(3)}</div>
    </div></div>
    </div>
    ${signatures([{ role: 'Class teacher', name: teacher }, { role: 'Parent or guardian' }])}${verifyBlock(ref)}`;
}
