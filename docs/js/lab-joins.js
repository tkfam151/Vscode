// 🔗 SQL joins lab: two small tables side by side; pick INNER, LEFT or RIGHT JOIN and see which rows
// match, which are left out and where NULLs appear in the result.
import { h } from './assignments.js';
import { panel } from './labs.js';
import { sqlJoin } from './lab-kit.js';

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
  return panel('🔗 SQL joins: which rows come out?', h('p', { class: 'small muted' }, 'A join puts two tables together on a column they share, here StudentID. Pick a kind of join.'), kinds, out);
}
