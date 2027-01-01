import test from 'node:test';
import assert from 'node:assert/strict';
import { TODAY, cleanMenu, dishesAt, isOver, itemById, newToday, sampleMenu, shopDay, soldOut, startLine, tabOf, usable } from '../docs/pos/menu.js';
import { slides } from '../docs/pos/show.js';

const withDay = (more) => { const s = sampleMenu(); return cleanMenu({ ...s, items: [...s.items, { ...newToday(s.cats), en: 'Duck Ramen', price: 249, pic: 'S05', ...more }] }); };

test('a shop’s day ends at 4 in the morning', () => {
  assert.equal(shopDay(new Date(2027, 0, 2, 23, 30)), '2027-01-02');
  assert.equal(shopDay(new Date(2027, 0, 3, 1, 30)), '2027-01-02');
  assert.equal(shopDay(new Date(2027, 0, 3, 4, 1)), '2027-01-03');
});
test('the dish of the day stands first on the first tab and on its own, and first in the picture show', () => {
  const m = withDay({ cat: 'sides' });
  const ids = (cat, first) => tabOf(m, cat, first).map((i) => i.id);
  assert.equal(ids('ramen', true)[0], TODAY);
  assert.equal(ids('sides', false)[0], TODAY);
  assert.ok(!ids('drinks', false).includes(TODAY));
  assert.equal(ids('sides', true).filter((x) => x === TODAY).length, 1);
  assert.equal(slides(m)[0].id, TODAY);
  assert.equal(ids('ramen', false).length, dishesAt(m, 'ramen').length);
});
test('the next day it is gone by itself, also from an order, and it needs a name and a price', () => {
  const old = withDay({ day: '2026-12-31' });
  const i = itemById(old, TODAY);
  assert.ok(isOver(i) && soldOut(i));
  assert.ok(!tabOf(old, 'ramen', true).includes(i) && !dishesAt(old, 'ramen').includes(i));
  assert.equal(usable(old, [startLine(old, i)]).length, 0);
  assert.ok(isOver(itemById(withDay({ day: 'soon' }), TODAY)));
  for (const more of [{ price: '' }, { en: '' }]) assert.equal(itemById(withDay(more), TODAY), undefined);
  assert.equal(usable(withDay({}), [startLine(withDay({}), itemById(withDay({}), TODAY))]).length, 1);
});
