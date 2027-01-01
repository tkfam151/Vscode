// What a customer can't eat, leaves out or writes: it has to reach every ticket, screen and the till, and only its own order.
import test from 'node:test';
import assert from 'node:assert/strict';
import { OUTS, addLine, cleanMenu, clean, leaves, lineKey, outsFor, sampleMenu, startLine, ticketLines, usable, itemById, MAX_OUTS } from '../docs/pos/menu.js';
import { MAX, allergyOf, allergyWords, cleanAllergy, cleanAnswers, clashes, forOrder, hasAllergy, hits, holdNames, noteOf, tidy } from '../docs/pos/asks.js';
import { itemHtml, itemsOf, receiptHtml } from '../docs/pos/print.js';
import { readFileSync } from 'node:fs';
import { forDesk, menuDiff, menuPatch } from '../docs/pos/desk.js';
import { T, staffWords } from '../docs/pos/words.js';

const shop = () => { const m = sampleMenu(); itemById(m, 'S01').has = ['egg', 'wheat']; itemById(m, 'S11').has = ['wheat']; m.extras.find((e) => e.id === 'egg').has = ['egg']; return m; };
const order = (menu, cart, answers, more) => { const group = cart.some((l) => l.who); const allergies = forOrder(cart, answers, group); return { n: 7, key: 'KAB2C-20270101-007', day: 'x', at: '2027-01-01T05:00:00.000Z', lang: 'en', mode: 'dine_in', way: 'cash', state: 'paid', total: 1, lines: ticketLines(menu, cart, (l) => answers[l.who || 1]?.ids || []), ...(allergies.length && { allergies }), ...more }; };

test('a typed answer is one short line with nothing hidden in it', () => {
  assert.equal(tidy('  kiwi\n\tand \u202e plum\u0000 ', 60), 'kiwi and plum');
  assert.equal(tidy('ก'.repeat(99), 60).length, 60);
  assert.equal([...tidy('🍜'.repeat(99), 60)].length, 60);
  assert.equal(tidy(null, 9), '');
  assert.deepEqual(cleanAllergy({ ids: ['peanut', 'egg', 'egg', 'x'], other: ' a ' }), { ids: ['egg', 'peanut'], other: 'a' });
  assert.equal(hasAllergy(cleanAllergy()), false);
  assert.deepEqual(cleanAnswers({ 1: { ids: ['egg'] }, 9: { ids: [] }, x: 1 }), { 1: { ids: ['egg'], other: '' } });
  assert.deepEqual(cleanAnswers('x'), {});
});

test('a dish is warned about when staff marked it, also for a topping and in a set, and never called safe', () => {
  const m = shop();
  const egg = cleanAllergy({ ids: ['egg'] });
  const line = (id, more) => ({ ...startLine(m, itemById(m, id)), ...more });
  assert.deepEqual(hits(m, line('S01'), egg), ['egg']);
  assert.deepEqual(hits(m, line('S02'), egg), []);
  assert.deepEqual(hits(m, line('S02', { extras: ['egg'] }), egg), ['egg']);
  assert.deepEqual(hits(m, line('S31'), egg), ['egg']);
  assert.deepEqual(hits(m, line('S01'), undefined), []);
  assert.equal(clashes(m, [line('S01', { who: 1 }), line('S01', { who: 2 })], { 1: egg, 2: cleanAllergy() }).length, 1);
  for (const lang of ['en', 'th', 'ja']) assert.ok(T[lang].allergyBar && T[lang].allergyTell);
  for (const w of [T.en.allergyBar, T.en.allergyTell, T.en.allergyNone]) assert.doesNotMatch(w, /\bsafe\b/i);
});

test('dishes with other wishes stay apart, and a wish survives what staff change', () => {
  const m = sampleMenu();
  const plain = startLine(m, itemById(m, 'S01'));
  const no = { ...plain, outs: ['garlic', 'scallion'] };
  const note = { ...plain, note: 'hot' };
  assert.equal(new Set([plain, no, note].map(lineKey)).size, 3);
  assert.equal(lineKey(no), lineKey({ ...plain, outs: ['scallion', 'garlic'] }));
  assert.equal(lineKey(plain), lineKey({ ...plain, outs: [] }));
  assert.equal([plain, no, note, no].reduce(addLine, []).length, 3);
  assert.equal(leaves(m, no, 'en'), 'No spring onion, No garlic');
  assert.equal(leaves(m, no, 'th'), 'ไม่ใส่ต้นหอม, ไม่ใส่กระเทียม');
  assert.equal(leaves(m, no, 'ja'), 'ねぎ抜き, にんにく抜き');
  const gone = { ...m, outs: m.outs.filter((x) => x.id !== 'garlic') };
  assert.equal(usable(m, [no]).length, 1);
  assert.equal(usable(gone, [no]).length, 0); // nobody would read it on the ticket
  assert.equal(usable({ ...m, outs: m.outs.map((x) => ({ ...x, off: true })) }, [no]).length, 1);
});

test('what can be left out: a menu from before gets the sample list on its ramen, and staff change it', () => {
  const m = sampleMenu();
  assert.deepEqual(m.outs.map((x) => x.id), OUTS.map((x) => x.id));
  assert.equal(outsFor(m, itemById(m, 'S01')).length, OUTS.length);
  assert.equal(outsFor(m, itemById(m, 'S22')).length, 0);
  const before = JSON.parse(JSON.stringify(m), (k, v) => (k === 'outs' ? undefined : v));
  assert.deepEqual(cleanMenu(before), m);
  assert.deepEqual(cleanMenu({ ...m, outs: [] }).outs, []);
  assert.deepEqual(itemById(cleanMenu({ ...m, outs: [] }), 'S01').outs, []);
  assert.deepEqual(clean({ id: 'N1', en: 'New', price: 1, cat: 'ramen', outs: ['garlic', 'a b', 3] }, 'dish').outs, ['garlic']);
  assert.ok(cleanMenu({ ...m, outs: Array.from({ length: 99 }, (_, i) => ({ id: `o${i}`, en: 'x' })) }).outs.length <= MAX_OUTS);
  const next = { ...m, outs: [...m.outs.slice(1), { id: 'N9', icon: 'leaf', en: 'Coriander', th: '', ja: '', off: false }] };
  assert.deepEqual(menuPatch(m, menuDiff(m, next)).outs, next.outs); // from the staff page of another device
});

test('the allergy is on every ticket of its person, with the wishes, and on the receipt', () => {
  const m = shop();
  const cart = [{ ...startLine(m, itemById(m, 'S01')), outs: ['egg'], note: 'a <b>' }, { ...startLine(m, itemById(m, 'S31')), qty: 2 }];
  const o = order(m, cart, { 1: cleanAllergy({ ids: ['egg'], other: '<i>kiwi' }) }, { note: 'we share' });
  const tickets = itemsOf(o).map((x) => itemHtml(o, x));
  assert.equal(tickets.length, 7);
  for (const t of tickets) { assert.match(t, /ALLERGY[^]*Egg<[^]*ไข่<[^]*&#60;i&#62;kiwi/); assert.match(t, /we share/); assert.doesNotMatch(t, /<i>kiwi|a <b>/); }
  assert.match(tickets[0], /THIS DISH HAS: Egg[^]*No egg[^]*ไม่ใส่ไข่[^]*“a &#60;b&#62;”/);
  assert.doesNotMatch(tickets[2], /THIS DISH HAS/);
  assert.match(receiptHtml(o), /ALLERGY[^]*Egg[^]*No egg[^]*we share/);
  const none = order(m, cart, { 1: cleanAllergy() });
  assert.equal(none.allergies, undefined);
  assert.doesNotMatch(itemsOf(none).map((x) => itemHtml(none, x)).join('') + receiptHtml(none), /ALLERGY|THIS DISH HAS/);
});

test('friends: each one’s tickets carry only their own, and the receipt says whose it is', () => {
  const m = shop();
  const cart = [{ ...startLine(m, itemById(m, 'S01')), who: 1 }, { ...startLine(m, itemById(m, 'S02')), who: 2 }];
  const o = order(m, cart, { 1: cleanAllergy(), 2: cleanAllergy({ ids: ['milk'] }), 3: cleanAllergy({ ids: ['fish'] }) });
  assert.deepEqual(o.allergies, [{ who: 2, ids: ['milk'], other: '' }]);
  const [one, two] = itemsOf(o).map((x) => itemHtml(o, x));
  assert.doesNotMatch(one, /ALLERGY/);
  assert.match(two, /ALLERGY[^]*Milk/);
  assert.match(receiptHtml(o), /ALLERGY[^<]*Friend \/ เพื่อน 2/);
  assert.equal(allergyOf(o, o.lines[0]), undefined);
});

test('the kitchen, the staff page and Lumen POS get it too, the allergy first', async () => {
  const src = readFileSync(new URL('../docs/pos/screens.js', import.meta.url), 'utf8');
  Object.assign(globalThis, { allergyWords, holdNames }); // the part that needs no sign-in
  const { forScreens } = await import(`data:text/javascript,${encodeURIComponent(src.slice(src.indexOf('const HOURS'), src.indexOf('export function machineRoom')))}`);
  const m = shop();
  const cart = [{ ...startLine(m, itemById(m, 'S31')), note: 'hot' }, { ...startLine(m, itemById(m, 'S01')), outs: ['garlic'] }];
  cart[0].picks[0].outs = ['egg'];
  const o = order(m, cart, { 1: cleanAllergy({ ids: ['egg'], other: 'kiwi' }) }, { note: 'we share' });
  const [k] = forScreens([o], Date.parse(o.at));
  assert.deepEqual(k.al, [{ ids: ['egg'], other: 'kiwi' }]);
  assert.equal(k.note, 'we share');
  assert.deepEqual(k.lines.map((l) => [l.signs.find((x) => x.k === 'out')?.i, l.note, l.hit?.[0], l.num]), [['egg', 'hot', 'egg', 1], [undefined, undefined, undefined, 8], [undefined, undefined, undefined, 12], ['garlic', undefined, 'egg', 1]]);
  assert.deepEqual(forDesk([o], 'x')[0].allergies, o.allergies);
  const notes = o.lines.map((l, i) => noteOf(o, l, i));
  assert.match(notes[0], /^ALLERGY: Egg, kiwi · Tonkotsu Ramen: No egg · "hot" · Order comment: "we share" · /);
  assert.match(notes[1], /^ALLERGY: Egg, kiwi · No garlic · /);
  const long = { ...o, allergies: [{ ids: [], other: 'x'.repeat(MAX.other) }], note: 'y'.repeat(MAX.order) };
  assert.equal([...noteOf(long, { ...o.lines[1], note: 'z'.repeat(MAX.dish) }, 0)].length, 200);
  assert.equal(allergyWords({ ids: ['egg', 'milk'], other: 'kiwi' }, 'ja'), '卵, 乳, kiwi');
  for (const lang of ['en', 'th']) for (const w of ['allergyIs', 'outsHead', 'dishOuts', 'comment', 'shownIs', 'hiddenIs']) assert.ok(staffWords(lang)[w], w);
});
