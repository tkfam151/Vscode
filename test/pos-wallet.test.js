import test from 'node:test';
import assert from 'node:assert/strict';
import { SAMPLE, cleanMenu, addLine, cartTotal, itemById, pickCode, startLine } from '../docs/pos/menu.js';
import { bill, couponOff, freeDish, fromPicks, pointsOff } from '../docs/pos/off.js';

const MENU = cleanMenu(SAMPLE);
const cart = [{ ...startLine(MENU, itemById(MENU, 'S01')), qty: 1 }, { ...startLine(MENU, itemById(MENU, 'S11')), qty: 2 }];
const sum = cartTotal(MENU, cart);
const gyoza = itemById(MENU, 'S11').price;

test('a coupon takes off its amount, its percent or its free dish, and never more than the order', () => {
  assert.equal(couponOff({ kind: 'AMOUNT', value: 50 }, MENU, cart), 50);
  assert.equal(couponOff({ kind: 'AMOUNT', value: 99999 }, MENU, cart), sum);
  assert.equal(couponOff({ kind: 'PERCENT', value: 10 }, MENU, cart), Math.round(sum / 10));
  assert.equal(couponOff({ kind: 'PERCENT', value: 500 }, MENU, cart), sum);
  assert.equal(couponOff({ kind: 'FREE', value: null, title: 'Free Gyoza' }, MENU, cart), gyoza); // one, not both
  assert.equal(freeDish('Free Matcha Ice Cream', MENU, cart), 0);
  for (const odd of [null, { kind: 'AMOUNT', value: 'x' }, { kind: 'AMOUNT', value: -5 }]) assert.equal(couponOff(odd, MENU, cart), 0);
  assert.equal(couponOff({ kind: 'AMOUNT', value: 50 }, MENU, []), 0);
});

test('points pay only for what is left, in whole baht, and only when they are worth something', () => {
  assert.deepEqual(pointsOff(80, 80, 1, 50), { n: 50, off: 50 });
  assert.deepEqual(pointsOff(500, 80, 1, 200), { n: 80, off: 80 });
  assert.deepEqual(pointsOff(25, 80, 0.1, 200), { n: 20, off: 2 }); // five points would buy nothing, so they stay
  assert.deepEqual(pointsOff(80, 80, 0, 200), { n: 0, off: 0 });
  const b = bill(MENU, cart, { coupon: { kind: 'AMOUNT', value: 50 }, use: 9999, points: 9999, pointBaht: 1 });
  assert.deepEqual([b.sum, b.coupon, b.pointsBaht, b.due], [sum, 50, sum - 50, 0]);
  assert.equal(bill(MENU, cart, null).due, sum);
});

test('a dish comes back from its short code with the same choices, and an odd one does no harm', () => {
  const line = { ...startLine(MENU, itemById(MENU, 'S01')), extras: ['egg'], qty: 2 };
  assert.match(pickCode(line), /^[\w|,;:-]{1,240}$/); // what Kiosk.gs keeps
  const [back] = fromPicks(MENU, [{ id: 'S01', qty: 2, pick: pickCode(line) }]);
  assert.equal(pickCode(back), pickCode(line));
  assert.equal(addLine([back], line).length, 1); // the same dish, so one line
  const set = startLine(MENU, itemById(MENU, 'S31'));
  assert.equal(pickCode(fromPicks(MENU, [{ id: 'S31', qty: 1, pick: pickCode(set) }])[0]), pickCode(set));
  assert.deepEqual(fromPicks(MENU, [{ id: 'gone', qty: 1, pick: '|||||' }, null]), []);
  assert.deepEqual(fromPicks(MENU, 'x'), []);
});
