import test from 'node:test';
import assert from 'node:assert/strict';
import { addLine, asPicked, cartTotal, choices, cleanMenu, isUsual, itemById, lineKey, pickCode, priced, sampleMenu, signsFor, signWords, sizesOf, startLine, ticketLines, usable } from '../docs/pos/menu.js';
import { bill, fromPicks } from '../docs/pos/off.js';
import { forKids } from '../docs/pos/friends.js';
import { plainDish, sheetHtml } from '../docs/pos/dish.js';
import { signSvg } from '../docs/pos/signs.js';
import { guideHtml } from '../docs/pos/guide.js';
import { noteOf } from '../docs/pos/asks.js';

const withSizes = (id = 'S01', sizes = { small: 149, big: '239' }, more = {}) => { const m = sampleMenu(); return cleanMenu({ ...m, ...more, items: m.items.map((i) => (i.id === id ? { ...i, ...sizes } : i)) }); };
const of = (m, id, size) => ({ ...startLine(m, itemById(m, id)), ...(size && { size }) });

test('no dish has sizes until staff type a price, and then only the sizes with a price', () => {
  assert.ok(sampleMenu().items.every((i) => i.small === null && i.big === null && !sizesOf(i).length));
  const ids = (sizes) => sizesOf(itemById(withSizes('S01', sizes), 'S01')).map((x) => x.id);
  assert.deepEqual(ids({ small: 149, big: 239 }), ['small', 'regular', 'big']);
  assert.deepEqual(ids({ small: '', big: '239' }), ['regular', 'big']);
  for (const big of ['', null, undefined, 'x', -1, 1e9]) assert.deepEqual(ids({ big }), []);
  const set = withSizes('S31', { small: 100, big: 400 });
  assert.equal(sizesOf(itemById(set, 'S31')).length, 0, 'a set has one size');
  assert.equal(plainDish(withSizes('S14', { big: 99 }), itemById(withSizes('S14', { big: 99 }), 'S14')), false, 'its sheet opens, to choose');
});
test('each size costs its own price, with toppings on top, and stands on a line of its own', () => {
  const m = withSizes();
  const cart = [of(m, 'S01'), of(m, 'S01', 'small'), { ...of(m, 'S01', 'big'), extras: ['egg'] }].reduce(addLine, []);
  assert.equal(cart.length, 3);
  assert.equal(new Set(cart.map(lineKey)).size, 3);
  assert.equal(cartTotal(m, cart), 189 + 149 + 239 + 20);
  const lines = ticketLines(m, cart);
  assert.deepEqual(lines.map((l) => l.each), [189, 149, 259]);
  assert.deepEqual(lines.map((l) => l.signs[0]), [{ k: 'size', i: 'regular' }, { k: 'size', i: 'small' }, { k: 'size', i: 'big' }]);
  assert.deepEqual(lines.map((l) => isUsual(l.signs[0])), [true, false, false]);
  assert.equal(choices(m, cart[2], 'en').split(',')[0], 'Big size');
  assert.equal(signWords({ k: 'size', i: 'small' }).th, 'ขนาดเล็ก');
  assert.match(noteOf({ lines }, lines[2], 2), /Big size/, 'Lumen POS reads it in the note');
  assert.ok(!signsFor(sampleMenu(), of(sampleMenu(), 'S01')).some((x) => x.k === 'size'), 'nothing about sizes on other dishes');
  assert.ok(!ticketLines(m, [{ ...of(m, 'S01'), kid: true }])[0].signs.some((x) => x.k === 'size'));
  assert.ok(forKids(m).length);
});
test('a size that staff took away leaves the order, and no made-up size gets in', () => {
  const m = withSizes();
  const cart = [of(m, 'S01', 'big'), of(m, 'S01')];
  assert.equal(usable(m, cart).length, 2);
  assert.deepEqual(usable(withSizes('S01', { small: 149, big: '' }), cart).map((l) => l.size), [undefined]);
  for (const bad of ['kids', 'price', 'regular', 'huge']) assert.equal(usable(m, [of(m, 'S01', bad)]).length, 0);
  assert.equal(usable(m, [{ ...of(m, 'S01', 'big'), kid: true }]).length, 0);
});
test('a usual order comes back in the same size', () => {
  const m = withSizes();
  for (const size of ['small', 'big', undefined]) {
    const pick = pickCode(of(m, 'S01', size));
    assert.match(pick, /^[\w|,;:-]{1,240}$/);
    assert.equal(fromPicks(m, [{ id: 'S01', qty: 1, pick }])[0].size, size);
  }
});
test('happy hour takes the same percent off each size', () => {
  const all = [0, 1, 2, 3, 4, 5, 6];
  const m = priced(withSizes('S01', { small: 149, big: 239 }, { deals: [{ id: 'd', en: 'Happy', percent: 10, from: '00:00', to: '23:59', days: all, ids: ['S01'] }] }), new Date(2027, 0, 2, 12));
  const i = itemById(m, 'S01');
  assert.deepEqual([i.price, i.small, i.big], [170, 134, 215]);
  assert.equal(asPicked(i, { size: 'big' }).was, 239);
  const [l] = ticketLines(m, [of(m, 'S01', 'big')]);
  assert.deepEqual([l.each, l.was], [215, 239]);
});
test('a coupon for a free dish pays for the regular size of a big one, and for all of a small one', () => {
  const m = withSizes('S11', { small: 59, big: 129 });
  const w = { coupon: { kind: 'FREE', title: 'Free Gyoza' } };
  const due = (size) => bill(m, [of(m, 'S11', size)], w).due;
  assert.deepEqual([due(), due('big'), due('small')], [0, 40, 0]);
});
test('the sheet, the signs and the wall guide show the sizes', () => {
  const m = withSizes();
  const t = (k) => (['contains'].includes(k) ? () => '' : k);
  const sheet = (menu, line) => sheetHtml({ menu, cart: [], item: itemById(menu, 'S01'), line, lang: 'en', t, both: (k) => k, a: undefined });
  const html = sheet(m, of(m, 'S01', 'big'));
  assert.match(html, /data-do="size" data-v="big" aria-pressed="true"/);
  for (const x of ['฿149', '฿189', '฿239']) assert.ok(html.includes(x));
  assert.ok(!sheet(sampleMenu(), of(sampleMenu(), 'S01')).includes('data-do="size"'));
  assert.ok(!sheet(m, { ...of(m, 'S01'), kid: true }).includes('data-do="size"'));
  const drawn = ['small', 'regular', 'big'].flatMap((i) => [signSvg({ k: 'size', i }), signSvg({ k: 'size', i, c: 1 })]);
  assert.equal(new Set(drawn).size, 6);
  assert.ok(guideHtml(m).includes('Big size') && !guideHtml(sampleMenu()).includes('Big size'));
});
