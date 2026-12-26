// 🍜 classcode.net/pos, the temporary Mendowa test ticket machine: its menu and sums.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CATEGORIES, ITEMS, OPTIONS, itemById, firstPicks, togglePick, unitPrice, cartCount, cartTotal, addLine, changeQty, lineKey, nextNumber, picture, MAX_QTY } from '../docs/pos/menu.js';

test('every sample dish has a picture, a price, a category and all three languages', () => {
  assert.equal(new Set(ITEMS.map((i) => i.id)).size, ITEMS.length);
  for (const i of [...ITEMS, ...CATEGORIES, ...Object.values(OPTIONS), ...Object.values(OPTIONS).flatMap((o) => o.choices)]) for (const l of ['en', 'th', 'ja']) assert.ok(i[l], `${i.id} ${l}`);
  for (const i of ITEMS) {
    assert.ok(Number.isInteger(i.price) && i.price > 0);
    assert.ok(CATEGORIES.some((c) => c.id === i.cat));
    assert.ok(picture(i.id).length > 200 && !/NaN|undefined/.test(picture(i.id)), i.id);
  }
});

test('choices: one noodle firmness, any extras, and the price adds up', () => {
  const ramen = itemById('S01');
  let p = firstPicks(ramen);
  assert.deepEqual(p, ['noodles.normal']);
  p = togglePick(p, 'noodles', 'firm');
  p = togglePick(togglePick(p, 'extras', 'egg'), 'extras', 'chashu');
  assert.deepEqual(p, ['noodles.firm', 'extras.egg', 'extras.chashu']);
  assert.equal(unitPrice(ramen, p), 189 + 20 + 40);
  assert.equal(unitPrice(ramen, togglePick(p, 'extras', 'egg')), 189 + 40);
  assert.equal(unitPrice(itemById('S23'), ['extras.egg']), 20); // water has no extras
});

test('the order: same dish and choices share a line, and lines leave at zero', () => {
  let cart = addLine([], 'S01', ['noodles.firm', 'extras.egg']);
  cart = addLine(cart, 'S01', ['extras.egg', 'noodles.firm'], 2);
  cart = addLine(cart, 'S01', ['noodles.soft']);
  cart = addLine(cart, 'S11');
  assert.equal(cart.length, 3);
  assert.equal(cartCount(cart), 5);
  assert.equal(cartTotal(cart), 3 * 209 + 189 + 89);
  cart = changeQty(cart, lineKey({ id: 'S11', picks: [] }), -1);
  assert.equal(cart.length, 2);
  assert.equal(changeQty(cart, lineKey(cart[0]), 99)[0].qty, MAX_QTY);
});

test('ticket numbers count up and start again each day', () => {
  assert.equal(nextNumber(null, 'a'), 1);
  assert.equal(nextNumber({ n: 7, day: 'a' }, 'a'), 8);
  assert.equal(nextNumber({ n: 7, day: 'a' }, 'b'), 1);
  assert.equal(nextNumber({ n: 999, day: 'a' }, 'a'), 1);
});

test('the page stays a test: it says so, and it loads and sends nothing outside its own folder', () => {
  const src = ['pos.css', 'pos.js', 'menu.js'].map((f) => fs.readFileSync(new URL(`../docs/pos/${f}`, import.meta.url), 'utf8')).join('\n');
  assert.match(src, /TEST ONLY/);
  assert.doesNotMatch(src, /https?:\/\/|fetch\(|XMLHttpRequest|WebSocket|sendBeacon|<input|<form|supabase/i);
});

test('owners only: the check comes first, and the bare page shows nothing of the ticket machine', () => {
  const read = (f) => fs.readFileSync(new URL(`../docs/pos/${f}`, import.meta.url), 'utf8');
  const html = read('index.html');
  assert.doesNotMatch(html, /mendowa|pos\.js|menu\.js|pos\.css/i);
  assert.match(html, /<script type="module" src="gate\.js">/);
  const gate = read('gate.js');
  assert.match(gate, /demoMode \? null/);
  assert.match(gate, /role === 'owner'\) await import\('\.\/pos\.js'\);\nelse leave\(\);/);
});
