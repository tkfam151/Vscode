// 🔗 SQL joins lab: two small tables side by side; pick INNER, LEFT or RIGHT JOIN and see which rows
// match, which are left out and where NULLs appear in the result.
import { h } from './assignments.js';
import { panel } from './labs.js';
import { sqlJoin, sqlGroup } from './lab-kit.js';

const STUDENTS = [[1, 'Ploy', 'Blue'], [2, 'Sam', 'Red'], [3, 'Aiko', 'Blue'], [4, 'Ben', 'Green']];
const CLUBS = [[1, 'Robotics'], [3, 'Chess'], [3, 'Coding'], [5, 'Drama']];
const TEXT = {
  INNER: 'INNER JOIN keeps only rows that match in both tables. Ben (no club) and student 5 (not in Students) are left out.',
  LEFT: 'LEFT JOIN keeps every row of the left table (Students). Students with no club get NULL for the club.',
  RIGHT: 'RIGHT JOIN keeps every row of the right table (Clubs). A club whose student isn’t in Students gets NULL for the name.',
};

export function lab() {
  let kind = 'INNER';
  const out = h('div', { 'aria-live': 'polite' });
  const kinds = h('div', { class: 'row git-chips' });
  const cell = (v) => (v === null ? h('td', { class: 'jn-null' }, 'NULL') : h('td', { class: 'mono' }, String(v)));
  const draw = () => {
    kinds.replaceChildren(...Object.keys(TEXT).map((k) => h('button', { type: 'button', class: `chip mono${k === kind ? ' on' : ''}`, 'aria-pressed': String(k === kind), onclick: () => ((kind = k), draw()) }, `${k} JOIN`)));
    const rows = sqlJoin(STUDENTS, CLUBS, 0, 0, kind);
    const leftHit = new Set(rows.filter((r) => r[0] !== null).map((r) => r[0]));
    const rightHit = new Set(rows.filter((r) => r[3] !== null).map((r) => `${r[3]}|${r[4]}`));
    const usedL = kind !== 'RIGHT';
    const usedR = kind !== 'LEFT';
    out.replaceChildren(
      h('div', { class: 'jn-wrap' },
        h('div', {}, h('b', {}, 'Students'), h('table', { class: 'grid-table small' }, h('tr', {}, h('th', {}, 'StudentID'), h('th', {}, 'Name'), h('th', {}, 'House')), STUDENTS.map((r) => h('tr', { class: leftHit.has(r[0]) ? 'hit' : usedL ? '' : 'miss' }, r.map(cell))))),
        h('div', {}, h('b', {}, 'Clubs'), h('table', { class: 'grid-table small' }, h('tr', {}, h('th', {}, 'StudentID'), h('th', {}, 'Club')), CLUBS.map((r) => h('tr', { class: rightHit.has(`${r[0]}|${r[1]}`) ? 'hit' : usedR ? '' : 'miss' }, r.map(cell)))))),
      h('p', { class: 'mono small' }, `SELECT * FROM Students ${kind} JOIN Clubs ON Students.StudentID = Clubs.StudentID;`),
      h('p', { class: 'small' }, TEXT[kind]),
      h('table', { class: 'grid-table small' }, h('tr', {}, ['Students.StudentID', 'Name', 'House', 'Clubs.StudentID', 'Club'].map((t) => h('th', {}, t))), rows.map((r) => h('tr', {}, r.map(cell)))),
      h('p', { class: 'small muted' }, `${rows.length} rows in the result. Green rows found a match; crossed-out rows are left out.`),
    );
  };
  draw();
  return h('div', {}, panel('🔗 SQL joins: which rows come out?', h('p', { class: 'small muted' }, 'A join puts two tables together on a column they share, here StudentID. Pick a kind of join.'), kinds, out), groupPanel());
}

// 🗃 GROUP BY and HAVING: house points rows gathered into one box per house, with the count, sum
// and average each group gives, and HAVING crossing out the groups that fail its test.
const POINTS = [['Ploy', 'Blue', 12], ['Sam', 'Red', 7], ['Aiko', 'Blue', 9], ['Ben', 'Green', 4], ['Kai', 'Red', 11], ['Mai', 'Blue', 6], ['Tom', 'Green', 8]];
const GROUP_QUERIES = [
  ['COUNT', 'SELECT House, COUNT(*) FROM Points GROUP BY House;', (g) => g.count, null, 'COUNT(*) counts the rows in each group.'],
  ['SUM', 'SELECT House, SUM(Score) FROM Points GROUP BY House;', (g) => g.sum, null, 'SUM adds up a column inside each group.'],
  ['AVG', 'SELECT House, AVG(Score) FROM Points GROUP BY House;', (g) => g.avg, null, 'AVG is the mean of the column in each group.'],
  ['HAVING', 'SELECT House, COUNT(*) FROM Points GROUP BY House HAVING COUNT(*) > 2;', (g) => g.count, (g) => g.count > 2, 'HAVING is a WHERE for groups: it runs after the grouping, so it can test COUNT or SUM.'],
  ['HAVING SUM', 'SELECT House, SUM(Score) FROM Points GROUP BY House HAVING SUM(Score) >= 18;', (g) => g.sum, (g) => g.sum >= 18, 'Only houses whose total is 18 or more are kept.'],
];
function groupPanel() {
  const out = h('div', { 'aria-live': 'polite' });
  const chips = h('div', { class: 'row git-chips' });
  let at = 0;
  const draw = () => {
    const [, sql, val, having, tip] = GROUP_QUERIES[at];
    chips.replaceChildren(...GROUP_QUERIES.map(([name], i) => h('button', { type: 'button', class: `chip${i === at ? ' on' : ''}`, 'aria-pressed': String(i === at), onclick: () => ((at = i), draw()) }, name)));
    const groups = sqlGroup(POINTS, 1, 2, having);
    out.replaceChildren(
      h('p', { class: 'mono small' }, sql),
      h('div', { class: 'gb-groups' }, groups.map((g) => h('div', { class: `gb-group${g.kept ? '' : ' out'}` }, h('h5', {}, `${g.key}: ${val(g)}`), g.rows.map((r) => h('div', { class: 'small mono' }, `${r[0]} ${r[2]}`)), g.kept ? '' : h('div', { class: 'small' }, 'left out by HAVING')))),
      h('p', { class: 'small' }, tip),
      h('table', { class: 'grid-table small' }, h('tr', {}, h('th', {}, 'House'), h('th', {}, GROUP_QUERIES[at][0].replace('HAVING SUM', 'SUM').replace('HAVING', 'COUNT'))), groups.filter((g) => g.kept).map((g) => h('tr', {}, h('td', {}, g.key), h('td', { class: 'mono' }, String(val(g)))))));
  };
  draw();
  return panel('🗃 GROUP BY and HAVING: rows gathered into groups', h('p', { class: 'small muted' }, 'GROUP BY puts rows with the same value into one group and gives back one row per group. Each box is a group from the Points table (Name, House, Score).'), chips, out);
}

