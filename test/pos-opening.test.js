import test from 'node:test';
import assert from 'node:assert/strict';
import { ROLLS, cleanRoll, isLow, leftOf, newRoll, printed } from '../docs/pos/paper.js';
import { checks, isDone, openingHtml, ticksOf } from '../docs/pos/opening.js';
import { epsonNear } from '../docs/pos/printers.js';
import { cleanMenu, sampleMenu, shopDay } from '../docs/pos/menu.js';
import { staffWords } from '../docs/pos/words.js';

test('the roll is only counted once staff said how long it is, and warns before it is out', () => {
  assert.equal(cleanRoll(null), null);
  assert.equal(cleanRoll({ len: 12 }), null);
  assert.equal(printed(null, { mm: 500 }), null, 'nothing is guessed before');
  let roll = newRoll(ROLLS[0]);
  assert.deepEqual([isLow(roll), leftOf(roll)], [false, 100]);
  for (let i = 0; i < 100; i += 1) roll = printed(roll, { mm: 260 });
  assert.deepEqual([isLow(roll), leftOf(roll)], [false, 13]);
  roll = printed(roll, { mm: 500 });
  assert.equal(isLow(roll), true);
  assert.equal(leftOf(printed(roll, { mm: 90000 })), 0);
  assert.equal(isLow(newRoll(roll.len)), false);
});
test('an Epson says itself when its paper is nearly out, and when it is not any more', () => {
  const xml = (status) => `<response success="true" code="" status="${status}" battery="0"/>`;
  assert.deepEqual([epsonNear(xml(0x20002)), epsonNear(xml(0xf000016)), epsonNear('<html>')], [true, false, null]);
  const low = printed(null, { mm: 200, near: true });
  assert.ok(isLow(low) && leftOf(low) === null);
  assert.equal(isLow(printed(low, { mm: 200, near: null })), true);
  assert.equal(printed(low, { mm: 200, near: false }), null);
});
const now = new Date(2027, 0, 2, 10, 30).getTime();
const all = (more = {}) => checks({ menu: sampleMenu(), set: { ok: 0, room: '', roll: null }, pay: { live: false, ways: ['qr'] }, pos: 'no', kitchen: false, now, ...more });
test('the checklist ticks what it can see, and leaves the rest to staff', () => {
  const by = (list) => Object.fromEntries(list.map((c) => [c.k, c]));
  const a = by(all());
  assert.ok(a.test && !a.test.ok && !a.test.ask, 'test mode can’t be ticked away');
  assert.ok(!a.pos.ok && !a.pos.ask && !a.kitchen && !a.cash && !a.portions);
  assert.equal(a.holds.n, sampleMenu().items.filter((i) => !i.set).length, 'nothing says what it contains yet');
  const s = sampleMenu();
  const menu = cleanMenu({ ...s, items: s.items.map((i, n) => ({ ...i, has: ['wheat'], off: n === 0, left: n === 1 ? 5 : null })) });
  const b = by(all({ menu, set: { ok: now - 3600000, room: 'abc', roll: { len: 30, used: 29000 } }, pay: { live: true, ways: ['cash'] }, pos: 'yes', kitchen: true }));
  assert.ok(b.printer.ok && b.live.ok && b.pos.ok && b.kitchen.ok && b.holdsAll.ok && b.sold.n === 1 && b.portions && b.cash && b.paperLow);
  assert.equal(by(all({ set: { ok: now - 24 * 3600000 } })).printer.ok, false, 'yesterday’s test doesn’t count');
});
test('ticks are for one day, and every line has words in both languages', () => {
  assert.deepEqual(ticksOf({ day: shopDay(now), ticks: ['paper', 3] }, now), ['paper']);
  assert.deepEqual(ticksOf({ day: shopDay(now), ticks: ['paper'] }, now + 24 * 3600000), []);
  const list = all({ set: { ok: 0, room: 'x', roll: null }, pay: { live: true, ways: ['cash'] } });
  assert.ok(isDone(list.find((c) => c.k === 'paper'), ['paper']) && !isDone(list.find((c) => c.k === 'pos'), ['pos']));
  for (const lang of ['en', 'th']) {
    const w = (k, n) => { const x = staffWords(lang)[k]; assert.ok(x, `${lang} ${k}`); return typeof x === 'function' ? x(n) : x; };
    for (const k of ['printer', 'paper', 'paperLow', 'live', 'test', 'pos', 'kitchen', 'sold', 'soldNone', 'portions', 'holds', 'holdsAll', 'cash']) w(`op_${k}`, 2);
    assert.match(openingHtml({ list, ticks: ['paper'], open: true, w }), /1 \/ 8|2 \/ 8|3 \/ 8/);
  }
});
