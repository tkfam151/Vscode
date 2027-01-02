// ⌚ classcode.net/watch: the small sums (docs/js/watch-kit.js) and the page's own promises.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CONSENT, clock, dueText, lessonText, liveNow, myWork, nextLesson, on, pickName, toMark, whoIsHere } from '../docs/js/watch-kit.js';

const now = new Date(2027, 0, 4, 10, 0); // a Monday
const at = (d, h = 9, m = 0) => new Date(2027, 0, d, h, m).toISOString();

test('the timer counts down, shows hours when long, and stops at 0', () => {
  assert.deepEqual(clock(new Date(+now + 245000), +now), { left: 245, text: '4:05' });
  assert.equal(clock(new Date(+now + 3729000), +now).text, '1:02:09');
  assert.equal(clock(new Date(+now - 5000), +now).left, 0);
  assert.equal(clock(null).left, 0);
});

test('due dates are short', () => {
  assert.equal(dueText(at(4, 15, 30), now), 'Today 15:30');
  assert.equal(dueText(at(4, 9), now), 'Late');
  assert.equal(dueText(at(5), now), 'Tomorrow');
  assert.equal(dueText(at(8), now), 'Fri');
  assert.equal(dueText(at(20), now), '20 Jan');
  assert.equal(dueText(null, now), 'No due date');
});

test('a student sees unfinished work soonest first, no drafts, and returned work apart', () => {
  const { todo, back } = myWork([
    { title: 'Later', dueAt: at(20) },
    { title: 'No date' },
    { title: 'Soon', dueAt: at(5), mine: { status: 'working' } },
    { title: 'Draft', published: false },
    { title: 'In', mine: { status: 'turned_in' } },
    { title: 'Back', mine: { status: 'returned', score: 8 } },
  ]);
  assert.deepEqual(todo.map((a) => a.title), ['Soon', 'Later', 'No date']);
  assert.deepEqual(back.map((a) => a.title), ['Back']);
});

test('who is here counts only today', () => {
  const s = [{ workspaceId: 'a' }, { workspaceId: 'b' }];
  const r = whoIsHere(s, [{ workspaceId: 'a', day: '2027-01-04' }, { workspaceId: 'b', day: '2027-01-03' }], '2027-01-04');
  assert.deepEqual([r.here.length, r.away.length], [1, 1]);
});

test('work to mark, most first', () => assert.deepEqual(toMark([{ title: 'A', toMark: 1 }, { title: 'B', toMark: 4 }, { title: 'C', toMark: null }]), { items: [{ title: 'B', n: 4 }, { title: 'A', n: 1 }], total: 5 }));

test('the next lesson, and one that is on now', () => {
  const list = [{ startsAt: at(5), endsAt: at(5, 10) }, { startsAt: at(4, 9, 30), endsAt: at(4, 10, 30) }, { startsAt: at(1), endsAt: at(1, 10) }];
  assert.equal(lessonText(nextLesson(list, +now), now), 'On now, until 10:30');
  assert.equal(lessonText(list[0], now), 'Tomorrow 09:00');
  assert.equal(nextLesson([], +now), null);
});

test('nobody is picked twice until everyone has had a turn', () => {
  let used = [];
  const seen = [];
  for (let i = 0; i < 3; i++) {
    const r = pickName(['A', 'B', 'C'], used);
    used = r.used;
    seen.push(r.name);
  }
  assert.deepEqual(seen.sort(), ['A', 'B', 'C']);
  assert.equal(pickName(['A', 'B', 'C'], used).used.length, 1);
  assert.equal(pickName([], []).name, null);
});

test('hands up come with the name and note, and a student online twice counts once', () => {
  const r = liveNow([{ workspaceId: 'a', hand: true, note: 'stuck' }, { workspaceId: 'a' }, { workspaceId: 'b' }, {}], [{ workspaceId: 'a', displayName: 'Ann' }, { workspaceId: 'b', displayName: 'Ben' }]);
  assert.deepEqual(r, { online: 2, hands: [{ name: 'Ann', note: 'stuck' }] });
});

test('a switched-off feature stays off', () => assert.deepEqual([on(null, 'help'), on({}, 'help'), on({ help: false }, 'help')], [true, true, false]));

const read = (f) => fs.readFileSync(new URL(`../docs/${f}`, import.meta.url), 'utf8');
test('the consent version matches the full site', () => assert.match(read('js/privacy.js'), new RegExp(`CONSENT_VERSION = ${CONSENT};`)));
test('the watch page asks for the real watch width and uses nothing a watch leaves out', () => {
  const page = read('watch.html');
  assert.match(page, /<meta name="disabled-adaptations" content="watch">/);
  assert.doesNotMatch(page, /@font-face|<video|serviceWorker/);
});
