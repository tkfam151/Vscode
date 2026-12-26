// 🍜 classcode.net/pos, the temporary Mendowa test ticket machine: its menu, its sums and its printing.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CATEGORIES, NOODLES, SAMPLE, sampleMenu, clean, cleanMenu, itemById, unitPrice, choices, cartCount, cartTotal, addLine, changeQty, lineKey, usable, nextNumber, ticketLines, esc, MAX_QTY } from '../docs/pos/menu.js';
import { DRAWINGS, picture } from '../docs/pos/art.js';
import { T, LANGS, staffWords } from '../docs/pos/words.js';

const menu = sampleMenu();
const line = (id, extras = [], noodles = '', qty = 1) => ({ id, noodles, extras, qty });
const read = (f) => fs.readFileSync(new URL(`../docs/pos/${f}`, import.meta.url), 'utf8');

test('every sample dish has a drawing, a price, a category and all three languages', () => {
  assert.equal(menu.items.length, SAMPLE.items.length);
  for (const x of [...menu.items, ...menu.extras, ...CATEGORIES, ...NOODLES]) for (const l of ['en', 'th', 'ja']) assert.ok(x[l], `${x.id} ${l}`);
  for (const i of menu.items) assert.ok(DRAWINGS.includes(i.art) && CATEGORIES.some((c) => c.id === i.cat) && i.price > 0, i.id);
  for (const art of DRAWINGS) assert.doesNotMatch(picture({ art }, ['egg', 'nori', 'chashu', 'refill']), /NaN|undefined/, art);
});

test('every word is there in every language', () => {
  assert.deepEqual(Object.keys(T), Object.keys(LANGS));
  for (const l of ['th', 'ja']) assert.deepEqual(Object.keys(T[l]).sort(), Object.keys(T.en).sort());
  assert.deepEqual(Object.keys(staffWords('th')).sort(), Object.keys(staffWords('en')).sort());
});

test('the order: extras add up, the same dish and choices share a line, lines leave at zero', () => {
  assert.equal(unitPrice(menu, line('S01', ['egg', 'chashu'], 'firm')), 189 + 20 + 40);
  assert.equal(unitPrice(menu, line('S23', ['egg'])), 20); // water has no extras
  assert.equal(choices(menu, line('S01', ['chashu', 'egg'], 'firm'), 'en'), 'Firm noodles, +Egg, +Chashu');
  let cart = addLine([], line('S01', ['egg'], 'firm'));
  cart = addLine(cart, line('S01', ['egg'], 'firm', 2));
  cart = addLine(cart, line('S01', [], 'soft'));
  cart = addLine(cart, line('S11'));
  assert.equal(cart.length, 3);
  assert.equal(cartCount(cart), 5);
  assert.equal(cartTotal(menu, cart), 3 * 209 + 189 + 89);
  assert.equal(changeQty(cart, lineKey(line('S11')), -1).length, 2);
  assert.equal(changeQty(cart, lineKey(cart[0]), 99)[0].qty, MAX_QTY);
});

test('staff changes: sold out and deleted dishes leave the order, printed tickets stay as they were', () => {
  const cart = [line('S01', ['egg'], 'firm'), line('S11')];
  const ticket = ticketLines(menu, cart);
  const edited = { items: menu.items.map((i) => (i.id === 'S01' ? { ...i, price: 999, en: 'New name' } : i)).filter((i) => i.id !== 'S11'), extras: menu.extras };
  assert.deepEqual(usable(edited, cart).map((l) => l.id), ['S01']);
  assert.deepEqual(usable({ ...menu, extras: menu.extras.map((e) => ({ ...e, off: e.id === 'egg' })) }, cart).map((l) => l.id), ['S11']);
  assert.deepEqual(usable({ ...menu, items: menu.items.map((i) => ({ ...i, off: true })) }, cart), []);
  assert.equal(ticket[0].each, 209);
  assert.equal(ticket[0].en, 'Tonkotsu Ramen');
});

test('what staff type, or a menu copy holds, is cleaned before it is used', () => {
  const dish = { id: 'N1', cat: 'ramen', price: '120', en: '  Curry   Ramen ' };
  assert.equal(clean(dish, 'dish').price, 120);
  assert.equal(clean(dish, 'dish').en, 'Curry Ramen');
  assert.equal(clean({ ...dish, en: '', th: 'ราเมนแกงกะหรี่' }, 'dish').en, 'ราเมนแกงกะหรี่');
  for (const bad of [{ price: '' }, { price: -1 }, { price: 'abc' }, { price: 1e9 }, { en: ' ' }, { id: '"><img>' }, { cat: 'x' }]) assert.equal(clean({ ...dish, ...bad }, 'dish'), null, JSON.stringify(bad));
  assert.equal(clean({ ...dish, photo: 'https://example.com/a.jpg' }, 'dish').photo, '');
  assert.equal(clean({ ...dish, photo: 'data:image/png;base64,AAAA" onerror="x' }, 'dish').photo, '');
  assert.equal(clean({ ...dish, photo: 'data:image/jpeg;base64,/9j/4AAQ' }, 'dish').photo, 'data:image/jpeg;base64,/9j/4AAQ');
  assert.equal(cleanMenu({ items: [dish, dish, null, 5], extras: 'x' }).items.length, 1);
  assert.equal(cleanMenu({ items: [] }), null);
  assert.equal(cleanMenu(null), null);
  assert.doesNotMatch(esc('<b a="1" b=\'2\'>&'), /[<>"']/);
});

test('ticket numbers count up and start again each day', () => {
  assert.equal(nextNumber([], 'a'), 1);
  assert.equal(nextNumber([{ n: 7, day: 'a' }, { n: 6, day: 'a' }], 'a'), 8);
  assert.equal(nextNumber([{ n: 7, day: 'a' }], 'b'), 1);
  assert.equal(nextNumber([{ n: 999, day: 'a' }], 'a'), 1);
});

test('a USB receipt printer gets start, picture strips, feed and cut', async () => {
  const { escpos, ticketHtml } = await import('../docs/pos/print.js');
  const row = 72;
  const high = 200;
  const out = escpos({ row, high, bits: new Uint8Array(row * high).fill(0xaa) });
  assert.deepEqual([...out.slice(0, 13)], [0x1b, 0x40, 0x1b, 0x61, 1, 0x1d, 0x76, 0x30, 0, 72, 0, 128, 0]);
  assert.equal(out.length, 5 + 2 * 8 + row * high + 7);
  assert.deepEqual([...out.slice(-4)], [0x1d, 0x56, 66, 0]);
  const html = ticketHtml({ n: 7, at: new Date().toISOString(), lang: 'th', mode: 'dine_in', way: 'cash', total: 209, paid: 500, lines: ticketLines({ ...menu, items: menu.items.map((i) => ({ ...i, en: '<img onerror=1>' })) }, [line('S01', ['egg'], 'firm')]) }, { stub: true });
  assert.match(html, /007/);
  assert.match(html, /TEST TICKET: NOT PAID/);
  assert.match(html, /฿291/); // change from 500
  assert.doesNotMatch(html, /<img onerror/);
});

test('the page stays a test: it says so, and it loads and sends nothing outside the site', () => {
  const src = fs.readdirSync(new URL('../docs/pos/', import.meta.url)).filter((f) => /\.(js|css)$/.test(f)).map(read).join('\n').replaceAll('http://www.w3.org/', '');
  assert.match(src, /TEST ONLY/);
  assert.doesNotMatch(src, /https?:\/\/|fetch\(|XMLHttpRequest|WebSocket|sendBeacon|supabase|\.rpc\(/i);
});

test('owners only: the check comes first, and the bare page shows nothing of the ticket machine', () => {
  const html = read('index.html');
  assert.doesNotMatch(html, /mendowa|pos\.js|menu\.js|pos\.css/i);
  assert.match(html, /<script type="module" src="gate\.js">/);
  const gate = read('gate.js');
  assert.match(gate, /demoMode \? null/);
  assert.match(gate, /role === 'owner'\) await import\('\.\/pos\.js'\);\nelse leave\(\);/);
});
