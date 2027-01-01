import test from 'node:test';
import assert from 'node:assert/strict';
import { KAEDAMA, cartTotal, cleanMenu, dishesAt, itemById, newKaedama, sampleMenu, startLine, ticketLines } from '../docs/pos/menu.js';
import { dishSvg, signSvg } from '../docs/pos/signs.js';
import { slides } from '../docs/pos/show.js';
import { forKids } from '../docs/pos/friends.js';

test('the extra noodles button has no price of its own, so it isn’t there until staff type one', () => {
  const m = sampleMenu();
  assert.equal(itemById(m, KAEDAMA), undefined);
  assert.equal(itemById(cleanMenu({ ...m, items: [...m.items, newKaedama(m.cats)] }), KAEDAMA), undefined, 'no price, no button');
});
test('with a price it can be ordered with its own firmness, and stays off the menu', () => {
  const s = sampleMenu();
  const m = cleanMenu({ ...s, items: [...s.items, { ...newKaedama(s.cats), price: '30', kids: 5 }] });
  const i = itemById(m, KAEDAMA);
  assert.ok(s.cats.every((c) => !dishesAt(m, c.id).some((x) => x.id === KAEDAMA)));
  assert.ok(!slides({ ...m, items: m.items.map((x) => ({ ...x, star: x.id === KAEDAMA })) }).some((x) => x.id === KAEDAMA) && !forKids(m).some((x) => x.id === KAEDAMA));
  const line = { ...startLine(m, i), noodles: 'firm' };
  assert.equal(cartTotal(m, [line]), 30);
  const [l] = ticketLines(m, [line]);
  assert.ok(l.num > 0 && l.signs.some((x) => x.k === 'noodles' && x.i === 'firm'));
  assert.ok(dishSvg(l.pic) && dishSvg(l.pic) !== dishSvg('bowl'), 'the kitchen sees noodles alone, not another bowl');
  assert.ok(signSvg({ k: 'plus', i: 'noodles' }).includes('<svg'));
});
test('it never counts as a bowl for the stamp card', () => {
  const { en, th, ja } = newKaedama(sampleMenu().cats);
  for (const x of [en, th, ja]) assert.doesNotMatch(x, /ramen|ราเมน|ราเม็ง|ramyeon/i);
});
