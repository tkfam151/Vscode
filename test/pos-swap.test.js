import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanMenu, itemById, sampleMenu, startLine, usable } from '../docs/pos/menu.js';
import { instead, ranOut } from '../docs/pos/swap.js';

const menu = (change = {}) => { const m = sampleMenu(); return cleanMenu({ ...m, items: m.items.map((i) => ({ ...i, ...change[i.id] })) }); };
const ids = (list) => list.map((i) => i.id);

test('for a sold-out dish: three of the same type that are left, the nearest in price first', () => {
  const m = menu({ S01: { off: true } });
  const list = instead(m, itemById(m, 'S01'));
  assert.equal(list.length, 3);
  assert.ok(list.every((i) => i.cat === 'ramen' && i.id !== 'S01'));
  assert.equal(list[0].price, 189);
  const less = menu({ S01: { off: true }, S03: { left: 0 }, S04: { off: true } });
  assert.deepEqual(ids(instead(less, itemById(less, 'S01'))).sort(), ['S02', 'S05', 'S06']);
});
test('never something this person can’t eat, and for a child only what has a kids’ price', () => {
  const m = menu({ S01: { off: true }, S03: { has: ['egg'] } });
  const a = { ids: ['egg'], other: '' };
  assert.ok(!ids(instead(m, itemById(m, 'S01'), { a })).includes('S03'));
  assert.deepEqual(ids(instead(m, itemById(m, 'S01'), { kid: true })).sort(), ['S02', 'S05']);
  const gone = menu(Object.fromEntries(['S01', 'S02', 'S03', 'S04', 'S05', 'S06'].map((id) => [id, { off: true }])));
  assert.deepEqual(instead(gone, itemById(gone, 'S01')), []);
});
test('it tells which dish left the order, and nothing when all are still there', () => {
  const before = sampleMenu();
  const cart = ['S01', 'S02'].map((id) => startLine(before, itemById(before, id)));
  assert.deepEqual(ranOut(before, cart, cart), []);
  const now = menu({ S02: { off: true } });
  assert.deepEqual(ranOut(now, cart, usable(now, cart)).map((x) => x.item.id), ['S02']);
  const two = [{ ...cart[0], qty: 2 }];
  const one = menu({ S01: { left: 1 } });
  assert.deepEqual(ranOut(one, two, usable(one, two)).map((x) => x.item.id), ['S01'], 'fewer left than ordered');
});
