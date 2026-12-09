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
        const pages = chosen.map(({ st, note }) => {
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
            title: `${roster.class.name} – progress reports`,
            org: orgFrom(roster.class),
            pages,
            note: `${pages.length} report${pages.length === 1 ? '' : 's'} · one student per page`,
            css: '.verify{margin-top:4mm}.stats{display:flex;gap:3mm;margin:3mm 0 4mm}.stats div{flex:1;border:1px solid var(--line);border-radius:3px;padding:2mm;text-align:center}.stats b{display:block;font-size:14pt}.stats span{color:var(--soft);font-size:8pt}.note{margin-top:3mm;border-left:2px solid var(--accent);padding:1mm 3mm}.note p{margin:1mm 0 0;white-space:pre-wrap}.badges{margin-top:3mm}',
          });
          issue(backend, classId, 'report', issued);
        } catch (e) {
          showError(err, e);
        }
      };
      body.replaceChildren(
        h('p', { class: 'muted' }, "One page per student, with their marks, what they've handed in, attendance, points and badges, plus your comments. Comments aren't saved: they only go on the printed reports."),
        h('label', {}, 'Note for every report', general),
        h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: () => rows.forEach((r) => (r.pick.checked = true)) }, 'Select all'), h('button', { class: 'btn small', onclick: () => rows.forEach((r) => (r.pick.checked = false)) }, 'Select none')),
        h('div', { class: 'report-list' }, rows.length ? rows.map((r) => r.el) : h('p', { class: 'muted' }, 'No students yet.')),
        h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: print, disabled: !rows.length }, '🖨 Print / save as PDF')),
      );
    })
    .catch((e) => showError(err, e));
  return page(h('p', {}, h('a', { href: `#/class/${classId}` }, '← Back to the class')), title, err, body);
}
