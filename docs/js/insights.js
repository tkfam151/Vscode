// 🧭 Where they got stuck: for one coding assignment, which checks fail most,
// which errors students hit, which lines of the starter code they changed most,
// and who hasn't started. Teachers only.

import { h, when } from './assignments.js';

const bar = (n, of, cls = '') => h('span', { class: `ins-bar ${cls}` }, h('span', { style: `width:${of ? Math.round((n / of) * 100) : 0}%` }));
const STATUS = { 'not started': '⬜ Not started', working: '✏️ Working', turned_in: '📥 Handed in', returned: '✅ Returned' };

export function insightsView({ backend, page, classId, assignmentId }) {
  const title = h('h2', {}, '🧭 Where they got stuck');
  const body = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  const load = async () => {
    const [list, d] = await Promise.all([backend.listAssignments(classId).catch(() => []), backend.assignmentInsights(assignmentId)]);
    const a = list.find((x) => x.id === assignmentId);
    if (a) title.textContent = `🧭 ${a.title} · where they got stuck`;
    const total = d.students.length;
    const notStarted = d.students.filter((s) => s.status === 'not started' && !s.saves);
    const maxErr = Math.max(1, ...d.errors.map((e) => e.times));
    // the starter code, each line coloured by how many students changed it
    const heat = new Map(d.lines.map((l) => [`${l.path}:${l.line}`, l]));
    const maxHeat = Math.max(1, ...d.lines.map((l) => l.students));
    const starter = d.starter.map((f) =>
      h(
        'div',
        { class: 'ins-file' },
        h('p', { class: 'small' }, h('strong', {}, f.path)),
        h(
          'pre',
          { class: 'quiz-code ins-heat' },
          ...String(f.content)
            .split('\n')
            .map((line, i) => {
              const l = heat.get(`${f.path}:${i + 1}`);
              const k = l ? Math.ceil((l.students / maxHeat) * 4) : 0;
              return h('span', { class: `heat${k}`, title: l ? `${l.students} student${l.students === 1 ? '' : 's'} changed this line ${l.changes} time${l.changes === 1 ? '' : 's'}` : '' }, `${String(i + 1).padStart(3)}  ${line}`, l ? h('em', {}, `  ← ${l.students}👤 ${l.changes}✎`) : '');
            }),
        ),
      ),
    );
    body.replaceChildren(
      h(
        'div',
        { class: 'stat-grid' },
        h('div', { class: 'card' }, h('strong', {}, `${d.students.filter((s) => ['turned_in', 'returned'].includes(s.status)).length} / ${total}`), h('div', { class: 'muted small' }, 'handed in')),
        h('div', { class: 'card' }, h('strong', {}, String(notStarted.length)), h('div', { class: 'muted small' }, 'not started')),
        d.hidden?.students ? h('div', { class: 'card' }, h('strong', {}, `${d.hidden.allPassed} / ${d.hidden.students}`), h('div', { class: 'muted small' }, `passed every hidden check · ${d.hidden.avgTries ?? 0} tries on average`)) : '',
      ),
      h('div', { class: 'two ins-two' }, h(
        'div',
        { class: 'card' },
        h('h3', {}, '✅ Checks that fail most'),
        d.checks.length
          ? h('table', { class: 'ins-table' }, ...[...d.checks].sort((x, y) => y.failed / y.total - x.failed / x.total).map((c) => h('tr', {}, h('td', {}, c.name || 'Check'), h('td', {}, bar(c.failed, c.total, 'bad')), h('td', { class: 'small' }, `${c.failed} of ${c.total} failed`))))
          : h('p', { class: 'muted small' }, 'No hand-ins with checks yet.'),
      ),
      h(
        'div',
        { class: 'card' },
        h('h3', {}, '🔥 Errors while it was set'),
        d.errors.length
          ? h('table', { class: 'ins-table' }, ...d.errors.map((e) => h('tr', {}, h('td', {}, h('code', {}, e.kind)), h('td', {}, bar(e.times, maxErr)), h('td', { class: 'small' }, `${e.times} time${e.times === 1 ? '' : 's'} · ${e.students} student${e.students === 1 ? '' : 's'}`))))
          : h('p', { class: 'muted small' }, 'No errors logged in this class while it was set.'),
        h('p', { class: 'muted small' }, 'Any program in the class, from setting the work to a day after it was due.'),
      )),
      d.starter.length
        ? h('div', { class: 'card' }, h('h3', {}, '✎ Lines changed most'), h('p', { class: 'muted small' }, 'The starter code. The darker a line, the more students changed it again and again: often where they got stuck.'), ...starter)
        : '',
      h(
        'div',
        { class: 'card' },
        h('h3', {}, '👥 Students'),
        h('table', { class: 'ins-table' }, h('tr', {}, h('th', {}, 'Name'), h('th', {}, 'Status'), h('th', {}, 'Saves'), h('th', {}, 'Last saved')), ...d.students.map((s) => h('tr', { class: s.status === 'not started' && !s.saves ? 'ins-idle' : '' }, h('td', {}, s.name), h('td', { class: 'small' }, STATUS[s.status] || s.status), h('td', {}, String(s.saves)), h('td', { class: 'small muted' }, s.lastSave ? when(s.lastSave) : '–')))),
      ),
    );
  };
  load().catch((e) => body.replaceChildren(h('p', { class: 'error' }, e.message)));
  return page(h('p', {}, h('a', { href: `#/class/${classId}` }, '← Class')), title, body);
}
