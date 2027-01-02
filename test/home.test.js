import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { classColour, CLASS_COLOURS, monogram, greeting, callName, codeLines, daysUntil, dueChip, studentDue, teacherDue, ICONS } from '../docs/js/home.js';
import { contrast, hexToRgb } from '../docs/js/lab-kit.js';

const now = new Date(2027, 0, 2, 15, 0).getTime(); // a Saturday afternoon
const at = (day, h = 23, m = 59) => new Date(2027, 0, day, h, m).toISOString();

test('class colours repeat in order and are dark enough for white text', () => {
  assert.equal(classColour(0), CLASS_COLOURS[0]);
  assert.equal(classColour(CLASS_COLOURS.length), CLASS_COLOURS[0]);
  for (const c of CLASS_COLOURS) assert.ok(contrast(hexToRgb(c), [255, 255, 255]) >= 4.5, c);
});

test('names and greetings', () => {
  assert.equal(monogram('7A Computing'), '7C');
  assert.equal(monogram('Python'), 'PY');
  assert.equal(monogram(''), '?');
  assert.equal(callName('Mali Sample'), 'Mali');
  assert.equal(callName('Ms Rivera'), 'Ms Rivera');
  assert.equal(callName('Mr. Okafor'), 'Mr. Okafor');
  assert.equal(callName(''), '');
  assert.deepEqual([9, 12, 17, 18].map(greeting), ['Good morning', 'Good afternoon', 'Good afternoon', 'Good evening']);
});

test('a class always gets the same lines of code', () => {
  assert.deepEqual(codeLines('7A Computing'), codeLines('7A Computing'));
  assert.notDeepEqual(codeLines('7A Computing'), codeLines('8B Web Design'));
  for (const name of ['', 'ก', '7A Computing', 'Robotics CCA']) {
    const lines = codeLines(name);
    assert.equal(lines.length, 5);
    for (const l of lines) assert.ok(l.indent >= 0 && l.indent <= 2 && l.bars.length >= 1 && l.bars.length <= 3 && l.bars.every((w) => w >= 14 && w < 44));
  }
});

test('due dates go by the calendar, not by 24-hour blocks', () => {
  assert.equal(daysUntil(at(2), now), 0);
  assert.equal(daysUntil(at(3, 8), now), 1);
  assert.equal(daysUntil(at(2, 9), now), -1); // this morning: already late
  assert.equal(daysUntil(at(1), now), -1);
  assert.deepEqual(dueChip(at(2), now), { text: 'Today', tone: 'soon' });
  assert.deepEqual(dueChip(at(3), now), { text: 'Tomorrow', tone: 'soon' });
  assert.deepEqual(dueChip(at(1), now), { text: 'Overdue', tone: 'late' });
  assert.equal(dueChip(at(6), now).text, 'Wed');
  assert.equal(dueChip(at(14), now).text, '14 Jan');
});

test('what a student and a teacher see on a class card', () => {
  const work = [
    { id: 'later', dueAt: at(9), toMark: 2 },
    { id: 'done', dueAt: at(3), mine: { status: 'turned_in' }, toMark: 1 },
    { id: 'late', dueAt: at(1) },
    { id: 'more-time', dueAt: at(1), mine: { status: 'working', extendedTo: at(5) } },
    { id: 'no-date' },
    { id: 'draft', dueAt: at(4), published: false },
  ];
  assert.deepEqual(studentDue(work).map((x) => x.a.id), ['late', 'more-time', 'later']);
  const t = teacherDue(work, now);
  assert.deepEqual(t.next.map((x) => x.a.id), ['done', 'later']);
  assert.equal(t.toMark, 3);
});

test('the new look is loaded by the main page only', () => {
  const docs = new URL('../docs/', import.meta.url);
  const using = fs.readdirSync(docs).filter((f) => f.endsWith('.html') && /href="dashboard\.css/.test(fs.readFileSync(new URL(f, docs), 'utf8')));
  assert.deepEqual(using, ['index.html']);
  assert.match(fs.readFileSync(new URL('index.html', docs), 'utf8'), /href="dashboard\.css\?v=[0-9a-f]{10}"/);
});

test('every picture used in the menu and on the cards exists', () => {
  const src = fs.readFileSync(new URL('../docs/js/dashboard.js', import.meta.url), 'utf8') + fs.readFileSync(new URL('../docs/js/home.js', import.meta.url), 'utf8');
  const used = new Set([...src.matchAll(/\b(?:icon|iconButton|sideLink|tool)\('(\w+)'/g)].map((m) => m[1]));
  // the header's links and a teacher's tools are lists of [picture, name, …]
  for (const m of src.matchAll(/\['(\w+)', (?:'[^']+'|owner \? '[^']+' : '[^']+'), \{ href/g)) used.add(m[1]);
  for (const m of src.matchAll(/\bpic: '(\w+)'/g)) used.add(m[1]);
  assert.ok(used.size > 25, `only ${used.size} found`);
  for (const name of used) assert.ok(ICONS[name], name);
  for (const [name, d] of Object.entries(ICONS)) assert.match(d, /^M[\d\sa-zA-Z.-]+$/, name);
});

test('＋ offers each person what they can do, and the first-time tour points at it', () => {
  const src = fs.readFileSync(new URL('../docs/js/dashboard.js', import.meta.url), 'utf8');
  const student = src.slice(src.indexOf('function studentHome('), src.indexOf('function studentMaterials('));
  const teacher = src.slice(src.indexOf('function teacherHome('), src.indexOf('function teacherClass('));
  assert.match(student, /label: 'Join class'/);
  assert.doesNotMatch(student, /Create class/);
  assert.match(teacher, /label: 'Create class'/);
  assert.match(teacher, /join && \{ pic: 'people', label: 'Join class'/); // only teachers who can also learn
  // the box and a button for someone with no classes yet are on both pages
  for (const [page, name] of [[student, 'join'], [teacher, 'create']]) assert.ok(page.includes(`${name}.el,`) && page.includes(`onclick: ${name}.open }, '`), name);
  const tour = fs.readFileSync(new URL('../docs/js/tour.js', import.meta.url), 'utf8');
  assert.equal(tour.match(/sel: '\.plus > summary'/g)?.length, 2);
});
