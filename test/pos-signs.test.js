// Staff who can't read a word still have to cook and serve the right thing: every choice has a picture of its own.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ASKS, HOLDS, OUTS, PICS, SAMPLE, SAYS, THINGS, addLine, clean, cleanMenu, isUsual, itemById, lineKey, sampleMenu, saysFor, signWords, signsFor, startLine, ticketLines, usable, wishes } from '../docs/pos/menu.js';
import { DISHES, dishSvg, plain, signSvg } from '../docs/pos/signs.js';
import { holdSvg } from '../docs/pos/art.js';
import { itemHtml, itemsOf } from '../docs/pos/print.js';
import { noteOf } from '../docs/pos/asks.js';
import { guideHtml } from '../docs/pos/guide.js';
import { menuDiff, menuPatch } from '../docs/pos/desk.js';

const noWords = (html) => html.replace(/<(small|span|strong|em|p)\b[^>]*>[^<]*(<br\/?>[^<]*)*<\/\1>/g, '');
const all = [...OUTS.map((x) => ({ k: 'out', i: x.icon || x.id })), ...['egg', 'chashu', 'nori', 'noodles'].map((i) => ({ k: 'plus', i })), ...SAYS.map((x) => ({ k: 'wish', i: x.icon })), ...Object.entries(ASKS).flatMap(([k, list]) => list.map((x) => ({ k, i: x.id }))), ...['warn', 'ask', 'kid', 'who', 'eat', 'bag', 'paid', 'unpaid', 'has'].map((k) => ({ k }))];

test('every sign and every ready-made dish has its own drawing, in black and white only', () => {
  const signs = all.map(signSvg);
  assert.equal(new Set(signs).size, all.length);
  const dishes = [...PICS, 'bowl', 'plate', 'glass'].filter((x) => !['bowl'].includes(x)).map((x) => [x, dishSvg(x)]);
  for (const [id, svg] of dishes) assert.ok(svg.length > 200, id);
  assert.equal(new Set(SAMPLE.items.map((x) => dishSvg(x.id))).size, SAMPLE.items.length);
  for (const id of THINGS) assert.notEqual(signSvg({ k: 'plus', i: id }), signSvg({ k: 'ask' }), id);
  for (const svg of [...signs, ...DISHES.map(dishSvg)]) assert.doesNotMatch(plain(svg), /var\(|currentColor|#(?!000"|fff")|NaN|undefined/);
  assert.equal(new Set(HOLDS.map((x) => holdSvg(x.id))).size, HOLDS.length);
});

test('what has no drawing gets the sign to ask someone who can read it', () => {
  for (const s of [{ k: 'out', i: '' }, { k: 'plus', i: '' }, { k: 'wish', i: '' }, { k: 'wish', i: 'constructor' }]) assert.equal(signSvg(s), signSvg({ k: 'ask' }));
  assert.equal(dishSvg(''), '');
});

test('a dish keeps its number, and no two share one', () => {
  const m = sampleMenu();
  assert.deepEqual(m.items.map((i) => i.num), m.items.map((_, n) => n + 1));
  const moved = cleanMenu({ ...m, items: [...m.items].reverse() });
  for (const i of m.items) assert.equal(itemById(moved, i.id).num, i.num);
  const two = cleanMenu({ ...m, items: [...m.items.slice(3), { ...m.items[0], id: 'N1', num: 5 }, { ...m.items[0], id: 'N2', num: '' }] });
  assert.equal(new Set(two.items.map((i) => i.num)).size, two.items.length);
  assert.equal(itemById(two, 'S05').num, 5);
  const before = JSON.parse(JSON.stringify(m), (k, v) => (['num', 'icon', 'says'].includes(k) ? undefined : v));
  assert.deepEqual(cleanMenu(before), m);
});

test('the signs of a line, in the order staff need them, with words that fit', () => {
  const m = sampleMenu();
  const l = { ...startLine(m, itemById(m, 'S01'), true), outs: ['egg'], extras: ['refill'], says: ['lesssalt'], noodles: 'firm' };
  const s = signsFor(m, l);
  assert.deepEqual(s.map((x) => [x.k, x.i]), [['kid', undefined], ['out', 'egg'], ['plus', 'noodles'], ['wish', 'lesssalt'], ['noodles', 'firm'], ['broth', 'normal'], ['spice', 'none']]);
  assert.deepEqual(s.map((x) => signWords(x).en), ['Kids’ portion', 'No egg', '+1 Extra noodles', 'Less salty', 'Firm noodles', 'Normal broth', 'Not spicy']);
  assert.deepEqual(s.map(isUsual), [false, false, false, false, false, true, true]);
  for (const x of all.filter((y) => ASKS[y.k])) assert.ok(signWords(x).th);
});

test('a tap instead of a comment: kept on its line, in every language, and on the till', () => {
  const m = sampleMenu();
  const plainLine = startLine(m, itemById(m, 'S11'));
  const half = { ...plainLine, says: ['cuthalf', 'sauceside'] };
  assert.notEqual(lineKey(half), lineKey(plainLine));
  assert.equal([plainLine, half, half].reduce(addLine, []).length, 2);
  assert.equal(wishes(m, half, 'en'), 'Sauce on the side, Cut in half');
  assert.equal(wishes(m, half, 'ja'), 'タレは別に, 半分に切る');
  assert.equal(usable({ ...m, says: [] }, [half]).length, 0);
  assert.deepEqual(saysFor(m, itemById(m, 'S22')).map((x) => x.id), ['noice']);
  const [line] = ticketLines(m, [half]);
  assert.match(noteOf({}, line, 0), /^Sauce on the side, Cut in half/);
  assert.deepEqual(clean({ id: 'x', en: 'Oil', price: 5, icon: 'nope' }, 'extra').icon, '');
  const next = { ...m, says: [...m.says.slice(1), { id: 'N1', icon: 'sauce', en: 'No MSG', th: '', ja: '', off: false }] };
  assert.deepEqual(menuPatch(m, menuDiff(m, next)).says, next.says);
});

test('with the words covered, a ticket still tells every order apart', () => {
  const m = sampleMenu();
  const base = startLine(m, itemById(m, 'S01'));
  const orders = [base, startLine(m, itemById(m, 'S02')), startLine(m, itemById(m, 'S01'), true), { ...base, outs: ['egg'] }, { ...base, outs: ['garlic'] }, { ...base, extras: ['egg'] }, { ...base, says: ['lesssalt'] }, { ...base, note: 'x' }, ...Object.entries(ASKS).flatMap(([k, list]) => list.filter((x) => x.id !== base[k]).map((x) => ({ ...base, [k]: x.id })))];
  const ticket = (l, more) => { const o = { n: 7, at: '2027-01-01T05:00:00.000Z', lang: 'en', mode: 'dine_in', way: 'cash', state: 'paid', lines: ticketLines(m, [l]), ...more }; return noWords(itemHtml(o, itemsOf(o)[0])); };
  const seen = [...orders.map((l) => ticket(l)), ticket(base, { mode: 'takeout' }), ticket(base, { state: 'wait' }), ticket(base, { allergies: [{ ids: ['egg'], other: '' }] }), ticket(base, { allergies: [{ ids: ['milk'], other: '' }] }), ticket(base, { allergies: [{ ids: [], other: 'kiwi' }] })];
  assert.doesNotMatch(seen.join(''), /Egg|Tonkotsu|Takeaway|Firm|salty/);
  assert.equal(new Set(seen).size, seen.length);
});

test('the guide for the wall has every dish with its number, and every sign', () => {
  const m = sampleMenu();
  const g = guideHtml(m);
  for (const i of m.items) assert.ok(g.includes(`<b>${i.num}</b><i>${dishSvg(i.pic)}</i>`), i.id);
  for (const s of all.filter((x) => x.k !== 'warn')) assert.ok(g.includes(signSvg(s)), `${s.k} ${s.i}`);
  assert.doesNotMatch(g, /undefined|NaN/);
});
