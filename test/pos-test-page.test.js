// 🍜 classcode.net/pos, the temporary Mendowa test ticket machine: its menu, its sums and its printing.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CATEGORIES, NOODLES, BROTHS, SPICES, HOLDS, startLine, choicesIn, gone, holdsOf, cleanDeal, dealOn, priced, SAMPLE, PICS, sampleMenu, clean, cleanMenu, itemById, unitPrice, choices, cartTotal, cartCount, addLine, changeQty, lineKey, MAX_QTY, MAX_TYPES, cleanType, moveType, dropType, usable, soldOut, roomFor, sell, nextNumber, ticketLines, esc } from '../docs/pos/menu.js';
import { tile, pictureSrc } from '../docs/pos/art.js';
import { T, LANGS, staffWords } from '../docs/pos/words.js';
import { BRANDS, brandById, deviceKind, canAskNetwork, canWay, cleanHost, epsonUrl, epsonXml, epsonAnswer, starLink, starAnswer } from '../docs/pos/printers.js';
import { cleanSettings, cleanCode, isCode } from '../docs/pos/store.js';
import { WAYS, cleanPay, missing, promptPay, promptPayId, crc16, stateOf, open } from '../docs/pos/payment.js';
import { charge, payOut, answer } from '../docs/pos/machine.js';
import { DRAWINGS, drawing, pickDrawing } from '../docs/pos/colour.js';
import { TEST_MEMBER, isMobile, hidden, memberFront, memberSide } from '../docs/pos/member.js';

const menu = sampleMenu();
const line = (id, extras = [], noodles = '', qty = 1) => ({ id, noodles, extras, qty });
const read = (f) => fs.readFileSync(new URL(`../docs/pos/${f}`, import.meta.url), 'utf8');

test('every sample dish has a price, a category and all three languages', () => {
  assert.equal(menu.items.length, SAMPLE.items.length);
  for (const x of [...menu.items, ...menu.extras, ...menu.cats, ...NOODLES, ...BROTHS, ...SPICES, ...HOLDS]) for (const l of ['en', 'th', 'ja']) assert.ok(x[l], `${x.id} ${l}`);
  for (const i of menu.items) assert.ok(menu.cats.some((c) => c.id === i.cat) && i.price > 0, i.id);
});

test('a tile: Japanese first, the customer\'s language under it, and names from staff stay text', () => {
  const egg = menu.extras[0];
  assert.match(tile(egg, 'th'), /<b [^>]*lang="ja">味玉<\/b><small>ไข่<\/small>.*฿20/);
  assert.doesNotMatch(tile(egg, 'ja'), /<small/);
  assert.match(tile({ ...egg, ja: '' }, 'th'), /<b [^>]*>ไข่<\/b><\/span>/);
  assert.doesNotMatch(tile({ id: 'x', price: 5, en: '<img src=x>', th: '', ja: '"><i>' }, 'en'), /<img src=x|"><i>/);
});

test('every word is there in every language', () => {
  assert.deepEqual(Object.keys(T), Object.keys(LANGS));
  for (const l of ['th', 'ja']) assert.deepEqual(Object.keys(T[l]).sort(), Object.keys(T.en).sort());
  assert.deepEqual(Object.keys(staffWords('th')).sort(), Object.keys(staffWords('en')).sort());
});

test('the order: extras add up, the same dish with the same choices shares a line, and a ticket holds so many', () => {
  assert.equal(unitPrice(menu, line('S01', ['egg', 'chashu'], 'firm')), 189 + 20 + 40);
  assert.equal(unitPrice(menu, line('S23', ['egg'])), 20); // water has no extras
  assert.equal(choices(menu, line('S01', ['chashu', 'egg'], 'firm'), 'en'), 'Firm noodles, +Egg, +Chashu');
  let cart = [line('S01', ['egg', 'nori'], 'firm'), line('S01', ['nori', 'egg'], 'firm'), line('S01', [], 'soft'), line('S11')].reduce(addLine, []);
  assert.deepEqual(cart.map((l) => [l.id, l.qty]), [['S01', 2], ['S01', 1], ['S11', 1]]);
  assert.equal(cartTotal(menu, cart), 2 * 224 + 189 + 89);
  cart = addLine(cart, line('S23', [], '', 50));
  assert.equal(cartCount(cart), MAX_QTY);
  assert.equal(cartCount(changeQty(cart, lineKey(cart[0]), 1)), MAX_QTY);
  assert.equal(changeQty(cart, lineKey(cart[1]), -1).length, 3);
});

test('dish types: staff add, move and hide them, and removing one keeps its dishes', () => {
  assert.equal(cleanType({ id: 'x', th: ' พิเศษ ' }).en, 'พิเศษ');
  for (const bad of [null, { id: 'x', en: ' ' }, { id: '"><b>', en: 'A' }]) assert.equal(cleanType(bad), null);
  const special = { ...menu, cats: [...menu.cats, cleanType({ id: 'sp', en: 'Specials' })] };
  assert.deepEqual(moveType(special.cats, 'sp', -1).map((c) => c.id), ['ramen', 'sets', 'sides', 'sp', 'drinks']);
  assert.equal(moveType(special.cats, 'sp', 1), special.cats);
  const without = dropType(special, 'sides', 'sp');
  assert.equal(without.items.length, menu.items.length);
  assert.ok(without.items.filter((i) => ['S11', 'S14'].includes(i.id)).every((i) => i.cat === 'sp') && !without.cats.some((c) => c.id === 'sides'));
  assert.deepEqual(cleanMenu(without).items.length, menu.items.length);
  assert.deepEqual(cleanMenu({ items: SAMPLE.items }).cats.map((c) => c.id), CATEGORIES.map((c) => c.id)); // a menu kept before there were types
  assert.equal(cleanMenu({ items: SAMPLE.items, cats: Array.from({ length: 20 }, (_, i) => ({ id: i ? `c${i}` : 'ramen', en: 'T' })) }).cats.length, MAX_TYPES);
  assert.deepEqual(usable({ ...menu, cats: menu.cats.map((c) => ({ ...c, off: c.id === 'sides' })) }, [line('S01'), line('S11')]).map((l) => l.id), ['S01']);
});

test('staff changes: sold out and deleted dishes leave the order, printed tickets stay as they were', () => {
  const cart = [line('S01', ['egg'], 'firm'), line('S11')];
  const ticket = ticketLines(menu, cart);
  const edited = { ...menu, items: menu.items.map((i) => (i.id === 'S01' ? { ...i, price: 999, en: 'New name' } : i)).filter((i) => i.id !== 'S11'), extras: menu.extras };
  assert.deepEqual(usable(edited, cart).map((l) => l.id), ['S01']);
  assert.deepEqual(usable({ ...menu, extras: menu.extras.map((e) => ({ ...e, off: e.id === 'egg' })) }, cart).map((l) => l.id), ['S11']);
  assert.deepEqual(usable({ ...menu, items: menu.items.map((i) => ({ ...i, off: true })) }, cart), []);
  assert.equal(ticket[0].each, 209);
  assert.equal(ticket[0].en, 'Tonkotsu Ramen');
});

test('portions: each order takes them off, at 0 the dish is sold out by itself, and no number means no limit', () => {
  const some = cleanMenu({ ...menu, items: menu.items.map((i) => (i.id === 'S11' ? { ...i, left: '3' } : i)) });
  assert.deepEqual([itemById(some, 'S11').left, itemById(some, 'S01').left], [3, null]);
  const cart = [line('S11', [], '', 2), line('S01')];
  assert.deepEqual([roomFor(some, cart, { id: 'S11' }), roomFor(some, cart, { id: 'S01' })], [1, MAX_QTY - 3]);
  const after = sell(some, cart);
  assert.deepEqual([itemById(after, 'S11').left, itemById(after, 'S01').left, soldOut(itemById(after, 'S11'))], [1, null, false]);
  const none = sell(after, [line('S11')]);
  assert.ok(soldOut(itemById(none, 'S11')));
  assert.deepEqual(usable(none, cart).map((l) => l.id), ['S01']);
  assert.deepEqual(usable(after, [line('S11', [], '', 2)]).map((l) => l.qty), [1]); // only what is left stays in an order
  assert.equal(itemById(sell(none, ticketLines(menu, [line('S11')]), true), 'S11').left, 1); // a cancelled order gives them back
  for (const [typed, left] of [['', null], [null, null], ['x', null], ['0', 0], ['-4', 0], ['7.9', 7], ['5000', 999]]) assert.equal(clean({ ...menu.items[0], left: typed }, 'dish').left, left, String(typed));
});

const ramen = (more) => ({ ...startLine(menu, itemById(menu, 'S01')), ...more });
test('broth and spice: asked on ramen, said on the ticket only when they are not the usual', () => {
  assert.equal(choices(menu, ramen({ broth: 'rich', spice: 'hot', extras: ['egg'] }), 'en'), 'Normal noodles, Rich broth, Extra hot, +Egg');
  assert.equal(choices(menu, ramen(), 'en'), 'Normal noodles');
  const spicy = startLine(menu, itemById(menu, 'S04'));
  assert.equal(spicy.spice, 'medium');
  assert.match(choices(menu, { ...spicy, spice: 'none' }, 'en'), /Not spicy/); // the kitchen has to know
  assert.notEqual(lineKey(ramen()), lineKey(ramen({ spice: 'hot' })));
  assert.equal(choices(menu, line('S01', [], 'firm'), 'en'), 'Firm noodles'); // an order kept from before the question
  const old = cleanMenu({ items: [{ id: 'S04', cat: 'ramen', price: 1, en: 'Spicy Miso Ramen', noodles: true }, { id: 'N1', cat: 'ramen', price: 1, en: 'New', noodles: true }, { id: 'S11', cat: 'sides', price: 1, en: 'Gyoza' }] });
  assert.deepEqual(old.items.map((i) => [i.broth, i.spice]), [[true, 'medium'], [true, 'none'], [false, '']]);
});

test('a set: one price, a dish for each choice, extras on top, and every dish is counted', () => {
  const set = itemById(menu, 'S31');
  const l = startLine(menu, set);
  assert.equal(l.picks.length, 3);
  assert.equal(unitPrice(menu, l), 259);
  const more = { ...l, picks: [{ ...l.picks[0], extras: ['egg'], noodles: 'firm' }, { id: 'S14', extras: [] }, l.picks[2]] };
  assert.equal(unitPrice(menu, more), 279);
  assert.equal(choices(menu, more, 'en'), 'Tonkotsu Ramen (Firm noodles, +Egg) + Edamame + Iced Green Tea');
  const few = cleanMenu({ ...menu, items: menu.items.map((i) => (['S11', 'S12'].includes(i.id) ? { ...i, left: i.id === 'S11' ? 3 : 0 } : i)) });
  assert.deepEqual(choicesIn(few, set.set[1]).map((i) => i.id), ['S11', 'S14']);
  const cart = [line('S11', [], '', 1), { ...l, qty: 1 }];
  assert.equal(roomFor(few, cart, l), 1);
  assert.equal(itemById(sell(few, cart), 'S11').left, 1);
  assert.equal(itemById(sell(sell(few, cart), ticketLines(few, cart), true), 'S11').left, 3);
  assert.deepEqual(usable(few, [{ ...l, qty: 5 }]).map((x) => x.qty), [3]);
  assert.deepEqual(usable(menu, [{ ...l, picks: [{ id: 'S06', extras: [] }, l.picks[1], l.picks[2]] }, { ...l, picks: undefined }, { ...ramen(), picks: [] }]), []); // not a dish of this set
  const none = { ...menu, items: menu.items.map((i) => (['S21', 'S22', 'S23'].includes(i.id) ? { ...i, off: true } : i)) };
  assert.ok(gone(none, set) && !gone(menu, set) && usable(none, [l]).length === 0);
  assert.equal(clean({ ...set, set: [[], ['"><b>']] }, 'dish', menu.cats).set, null);
});

test('happy hour: the price goes down by itself at its hours and days, and back up', () => {
  const deal = cleanDeal({ id: 'h', en: 'Happy hour', percent: '20', from: '14:00', to: '17:00', days: [1, 2, 9], ids: ['S01', 'S21'] });
  const at = (d, h, m = 0) => new Date(2026, 0, 4 + d, h, m); // 4 January 2026 was a Sunday
  assert.deepEqual([at(1, 13, 59), at(1, 14), at(2, 16, 59), at(1, 17), at(3, 15), at(0, 15)].map((x) => dealOn(deal, x)), [false, true, true, false, false, false]);
  const late = { ...deal, from: '22:00', to: '01:00', days: [6] };
  assert.deepEqual([at(6, 23), at(0, 0, 30), at(0, 23), at(6, 0, 30)].map((x) => dealOn(late, x)), [true, true, false, false]);
  const m = cleanMenu({ ...menu, deals: [deal, { ...deal, id: 'less', percent: 5 }, { id: 'bad', en: 'x', percent: 0 }] });
  assert.equal(m.deals.length, 2);
  assert.equal(priced(m, at(3, 15)), m);
  const now = priced(m, at(1, 15));
  assert.deepEqual([itemById(now, 'S01').price, itemById(now, 'S01').was, itemById(now, 'S02').price], [151, 189, 179]);
  assert.equal(itemById(m, 'S01').price, 189); // the menu staff keep is untouched
  const [t] = ticketLines(now, [ramen({ extras: ['egg'] })]);
  assert.deepEqual([t.each, t.was, t.deal.en], [171, 209, 'Happy hour']);
  for (const bad of [{ percent: 95 }, { from: '25:00' }, { to: '14:00' }, { days: [] }, { ids: [] }, { en: '' }]) assert.equal(cleanDeal({ ...deal, th: '', ja: '', ...bad }), null, JSON.stringify(bad));
});

test('what a dish holds: nothing is said until staff tick it', () => {
  for (const x of [...menu.items, ...menu.extras]) assert.deepEqual(x.has, []);
  const m = cleanMenu({ ...menu, items: menu.items.map((i) => (i.id === 'S01' ? { ...i, has: ['wheat', 'x', 'pork'] } : i)), extras: menu.extras.map((e) => (e.id === 'egg' ? { ...e, has: ['egg'] } : e)) });
  assert.deepEqual(holdsOf(m, ramen({ extras: ['egg'] })).map((x) => x.id), ['wheat', 'egg', 'pork']);
  assert.deepEqual(holdsOf(m, startLine(m, itemById(m, 'S31'))).map((x) => x.id), ['wheat', 'pork']);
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
  const { escpos, receiptHtml } = await import('../docs/pos/print.js');
  const row = 72;
  const high = 200;
  const out = escpos({ row, high, bits: new Uint8Array(row * high).fill(0xaa) });
  assert.deepEqual([...out.slice(0, 13)], [0x1b, 0x40, 0x1b, 0x61, 1, 0x1d, 0x76, 0x30, 0, 72, 0, 128, 0]);
  assert.equal(out.length, 5 + 2 * 8 + row * high + 7);
  assert.deepEqual([...out.slice(-4)], [0x1d, 0x56, 66, 0]);
  const order = { n: 7, state: 'test', at: new Date().toISOString(), lang: 'th', mode: 'dine_in', way: 'cash', total: 209, cashIn: 500, change: 291, owed: 0, lines: ticketLines({ ...menu, items: menu.items.map((i) => ({ ...i, en: '<img onerror=1>' })) }, [line('S01', ['egg'], 'firm')]) };
  const html = receiptHtml(order);
  assert.match(html, /007/);
  assert.match(html, /TEST TICKET: NOT PAID/);
  assert.match(html, /Change .*฿291/);
  assert.doesNotMatch(html, /<img onerror/);
  assert.match(receiptHtml({ ...order, owed: 291 }), /GIVE THE CHANGE/);
  // a real order says whether staff still have to see the money, and never that it's a test
  const real = (more) => receiptHtml({ ...order, state: 'wait', ...more });
  assert.match(real({}), /NOT PAID YET/);
  assert.match(real({ way: 'qr' }), /CHECK THE PAYMENT/);
  assert.match(real({ state: 'paid' }), />PAID</);
  assert.doesNotMatch(real({ way: 'qr' }), /TEST/);
});

test('tickets: one small one for each dish with its own extras, then one receipt', async () => {
  const { itemsOf, itemHtml, piecesHtml } = await import('../docs/pos/print.js');
  const lines = ticketLines(menu, [line('S01', ['egg', 'nori'], 'firm', 2), line('S11')]);
  const o = { n: 12, key: 'KAB2C-20261228-012', state: 'paid', at: new Date().toISOString(), lang: 'th', mode: 'takeout', way: 'qr', total: 0, lines };
  assert.deepEqual(itemsOf(o).map((x) => `${x.at} ${x.l.id}`), ['1/3 S01', '2/3 S01', '3/3 S11']);
  const all = piecesHtml(o);
  assert.equal(all.length, 4);
  assert.match(all[0], /012[^]*Tonkotsu Ramen[^]*\+1 Egg[^]*\+1 Nori[^]*Firm noodles/);
  assert.doesNotMatch(all[0], /Gyoza|RECEIPT|฿\d/);
  assert.doesNotMatch(all[2], /Egg/);
  assert.match(all[3], /RECEIPT[^]*2×[^]*Tonkotsu[^]*Gyoza[^]*Total/);
  assert.match(all[3], /KAB2C-20261228-012[^]*Not a tax invoice/);
  const set = { ...o, lines: ticketLines(menu, [startLine(menu, itemById(menu, 'S31'))]) };
  assert.deepEqual(itemsOf(set).map((x) => `${x.at} ${x.l.id}`), ['1/3 S01', '2/3 S11', '3/3 S21']);
  assert.match(piecesHtml(set)[1], /Gyoza[^]*Set \/ เซต: Ramen Set/);
  assert.match(piecesHtml(set)[3], /1×[^]*Ramen Set[^]*· Tonkotsu Ramen \(Normal noodles\)[^]*· Gyoza/);
  assert.match(itemHtml({ ...o, state: 'wait' }, itemsOf(o)[0], true), /CHECK THE PAYMENT[^]*PRINTED AGAIN/);
});

const IPAD = { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.1 Safari/605.1.15', maxTouchPoints: 5 };
const TABLET = { userAgent: 'Mozilla/5.0 (Linux; Android 15) Chrome/143.0.0.0', usb: {}, userAgentData: { brands: [{ brand: 'Chromium', version: '143' }] } };

test('printers: every brand has the print window, and each way is offered only where it can work', () => {
  for (const b of BRANDS) {
    assert.ok(b.ways.includes('window') && b.ways.every((x) => ['lan', 'app', 'usb', 'window'].includes(x)), b.id);
    for (const l of ['en', 'th']) for (const x of b.ways) assert.ok(staffWords(l)[x], `${l} ${x}`);
  }
  assert.deepEqual([deviceKind(IPAD), deviceKind(TABLET), deviceKind({ userAgent: 'Windows NT 10.0' }), deviceKind({ userAgent: 'Macintosh', maxTouchPoints: 0 })], ['ios', 'android', 'windows', 'mac']);
  assert.deepEqual(['usb', 'app', 'lan', 'window'].map((x) => canWay(x, IPAD)), [false, true, true, true]);
  assert.deepEqual([canWay('usb', TABLET), canWay('app', { userAgent: 'Windows' }), canAskNetwork(TABLET), canAskNetwork(IPAD)], [true, false, true, false]);
});

test('an Epson address: only a printer address, plain http only on the shop network with the browser asking', () => {
  assert.equal(cleanHost(' http://192.168.1.50/ '), '192.168.1.50');
  assert.equal(cleanHost('Printer.Shop.example:8043'), 'printer.shop.example:8043');
  for (const bad of ['', 'printer', '192.168.1', '192.168.1.999', '1.2.3.4.5', 'a b.c', 'user@host.com', 'x.com:99999', '"><img>', 'javascript:alert(1)']) assert.equal(cleanHost(bad), '', bad);
  assert.match(epsonUrl('192.168.1.50', true).url, /^http:\/\/192\.168\.1\.50\/cgi-bin\/epos\/service\.cgi\?devid=local_printer&timeout=\d+$/);
  for (const [host, ask] of [['192.168.1.50', false], ['8.8.8.8', true], ['172.40.0.1', true], ['10.example.com', true]]) assert.match(epsonUrl(host, ask).url, /^https:/, host);
});

test('an Epson printer gets the ticket as one picture, and its answer becomes words staff can use', () => {
  const bits = Uint8Array.from({ length: 72 * 40 }, (_, i) => i % 256);
  const xml = epsonXml([{ row: 72, high: 40, bits }, { row: 72, high: 40, bits }]);
  assert.equal(xml.match(/<cut type="feed"\/>/g).length, 2); // each piece is cut off
  const [, wide, high, data] = /<image width="(\d+)" height="(\d+)" [^>]*>([^<]*)<\/image><cut type="feed"\/>/.exec(xml);
  assert.deepEqual([wide, high], ['576', '40']);
  assert.deepEqual(new Uint8Array(Buffer.from(data, 'base64')), bits);
  const said = (a) => epsonAnswer(`<s:Body><response ${a} battery="0" xmlns="x"/></s:Body>`);
  assert.equal(said('success="true" code="" status="251854870"'), '');
  for (const [a, word] of [['code="EPTR_REC_EMPTY" status="0"', 'ePaper'], ['code="EPTR_COVER_OPEN" status="0"', 'eCover'], ['code="EPTR_CUTTER" status="0"', 'eFault'], ['code="EX_TIMEOUT" status="0"', 'eReach'], ['code="DeviceNotFound" status="0"', 'eRefused'], ['code="" status="524288"', 'ePaper']]) assert.equal(said(`success="false" ${a}`), word);
  assert.equal(epsonAnswer('<html>a router</html>'), 'eNotEpson');
});

test("Star's app: the link carries the ticket and the way back, and its answer is read", () => {
  const link = starLink('<div class="tk">ตั๋ว & "1"</div>', '.tk{color:#000}', 576, 'x:/pos/');
  assert.ok(link.startsWith('starpassprnt://v1/print/nopreview?'));
  const q = new URLSearchParams(link.split('?')[1]);
  assert.deepEqual([q.get('back'), q.get('size')], ['x:/pos/', '576']);
  assert.match(q.get('html'), /ตั๋ว & "1"/);
  assert.deepEqual(['', '?passprnt_code=x', '?passprnt_code=0&passprnt_message=SUCCESS', '?passprnt_code=5', '?passprnt_code=10', '?passprnt_code=77'].map(starAnswer), [null, null, '', 'eReach', 'eCancel', 'eApp']);
});

test('every printer problem has words, in English and Thai', () => {
  const src = read('printers.js') + read('print.js') + read('staff.js') + read('pos.js');
  const used = new Set(src.match(/'e[A-Z][A-Za-z]+'/g).map((x) => x.slice(1, -1)));
  assert.ok(used.size >= 12);
  for (const l of ['en', 'th']) for (const e of used) assert.ok(staffWords(l)[e], `${l} ${e}`);
});

test('printer settings kept on a device are checked, and the ones from the first version still work', () => {
  assert.deepEqual(cleanSettings(null), { auto: true, sound: true, slides: true, room: '', late: 12, prep: 8, atOnce: 4, wait: true, colour: true, cam: 'user', shut: false, tables: 0, map: null, roll: null, full: false, lang: '', brand: '', way: 'window', host: '', paper: '80', ok: 0, wrong: '' });
  assert.equal(cleanSettings({ way: 'usb', paper: '58' }).brand, 'other');
  assert.equal(cleanSettings({ way: 'usb', paper: '58' }).way, 'usb');
  assert.equal(cleanSettings({ brand: 'star', way: 'usb' }).way, 'window');
  assert.equal(cleanSettings({ brand: 'epson', way: 'lan', host: 'nope' }).way, 'window');
  assert.equal(cleanSettings({ brand: 'epson', way: 'lan', host: '10.0.0.5', paper: 'a4' }).paper, '80');
  assert.equal(brandById('toString'), undefined);
});

test('the codes: four digits, chosen on the device; word codes from before still open once, and no code is in the page', () => {
  assert.deepEqual(['1234', '0000', '123', '12345', 'abcd', '１２３４', ''].map(isCode), [true, true, false, false, false, false, false]);
  assert.equal(cleanCode('  Hot   SOUP 7 '), cleanCode('hot soup 7'));
  const src = read('store.js') + read('staff.js') + read('admin.js');
  assert.doesNotMatch(src, /(setCode|checkCode)\(['"`]/);
  assert.match(read('staff.js'), /const no = await taken\(typed, which\);/); // no two of them can be the same (pos-team.test.js)
});

test('payment: test mode unless the admin finished the set-up and turned it off', () => {
  for (const x of [null, 5, {}, { live: 'yes' }, { live: true }, { live: true, ways: ['qr'], promptpay: '12' }]) assert.equal(cleanPay(x).live, false, JSON.stringify(x));
  assert.deepEqual(cleanPay(null).ways, ['qr', 'truemoney', 'cash']);
  const shop = { live: true, ways: ['qr', 'cash'], promptpay: '000-000-0000' };
  assert.equal(cleanPay(shop).live, true);
  assert.equal(missing(cleanPay({ ...shop, ways: ['qr', 'truemoney'] })), 'truemoney');
  // the pretend machines never take part in real payments
  assert.equal(cleanPay({ ...shop, ways: ['card', 'qr'], machine: 'test' }).live, false);
  assert.equal(cleanPay({ ...shop, cashAt: 'machine' }).live, false);
  assert.deepEqual(cleanPay({ ...shop, ways: ['card', 'qr'] }).ways, ['qr']); // no card machine, no cards
  assert.equal(cleanPay({ truemoney: 'https://example.com/a.png' }).truemoney, '');
  assert.deepEqual([stateOf(cleanPay(null)), stateOf(cleanPay(shop))], ['test', 'wait']);
  assert.deepEqual([{ state: 'test' }, { state: 'wait' }, { state: 'paid' }, { state: 'paid', sent: 1 }, { state: 'void' }, {}].map(open), [false, true, true, false, false, false]);
  for (const l of ['en', 'th', 'ja']) for (const x of WAYS) assert.ok(T[l][x.id]);
  for (const l of ['en', 'th']) for (const x of WAYS) assert.ok(staffWords(l)[`pay_${x.id}`] && staffWords(l)[`way_${x.id}`]);
});

test('the other screens: what they are told holds no phone and no money, and is locked with the code', async () => {
  const { newCode, isRoom, roomKeys, seal, unseal } = await import('../docs/pos/lock.js');
  const code = newCode();
  assert.ok(isRoom(code) && !isRoom('abc') && !isRoom(`${code}"`));
  assert.notEqual(code, newCode());
  const [a, b] = [await roomKeys(code), await roomKeys(newCode())];
  assert.doesNotMatch(a.topic, new RegExp(code));
  const text = await seal(a.lock, { kind: 'state', body: 'Tonkotsu' });
  assert.doesNotMatch(atob(text.split('.')[1]), /Tonkotsu/);
  assert.equal((await unseal(a.lock, text)).body, 'Tonkotsu');
  assert.equal(await unseal(b.lock, text), null);
  assert.equal(await unseal(a.lock, 'x'), null);
  // screens.js needs a browser for the rest of it, so its two pure parts are read out here
  const src = read('screens.js');
  const pure = await import(`data:text/javascript,${encodeURIComponent(src.slice(src.indexOf('const HOURS'), src.indexOf('export function machineRoom')))}`);
  const at = new Date().toISOString();
  const orders = [{ key: 'K2', n: 2, at, mode: 'takeout', state: 'wait', phone: '0812345678', total: 9, lines: ticketLines(menu, [line('S11')]) }, { key: 'K1', n: 1, at, mode: 'dine_in', state: 'paid', total: 259, lines: ticketLines(menu, [startLine(menu, itemById(menu, 'S31'))]) }, { key: 'K0', n: 9, at: '2026-01-01T00:00:00Z', state: 'paid', lines: [] }];
  const told = pure.forScreens(orders);
  assert.deepEqual(told.map((o) => [o.k, o.due, o.lines.length]), [['K1', false, 3], ['K2', true, 1]]);
  assert.doesNotMatch(JSON.stringify(told).replace(/\b\d{13}\b/g, 'time').replace(/T[\d:.]+Z/g, 'time'), /0812345678|phone|total|259/);
  assert.ok(pure.mark(orders, 'K1', 'ready', 5) && orders[1].ready === 5);
  assert.ok(pure.mark(orders, 'K1', 'served', 9) && orders[1].ready === 5 && orders[1].served);
  assert.ok(pure.mark(orders, 'K1', 'cook') && !orders[1].ready && !orders[1].served);
  assert.ok(!pure.mark(orders, 'K1', 'void') && !pure.mark(orders, 'nope', 'ready'));
});

test('the waiting time: dishes still to cook, a set counts each, drinks none, and an old order stops counting', async () => {
  const { waitMinutes, toCook } = await import('../docs/pos/wait.js');
  const set = { prep: 8, atOnce: 4 };
  const now = Date.now();
  const bowl = [line('S01')];
  assert.equal(toCook(menu, [line('S01', [], '', 2), line('S21'), startLine(menu, itemById(menu, 'S31'))]), 4);
  assert.equal(waitMinutes({ menu, cart: [line('S21')], orders: [], set, now }), 0);
  assert.equal(waitMinutes({ menu, cart: bowl, orders: [], set, now }), 8);
  const o = (more) => ({ state: 'paid', at: new Date(now - 60000).toISOString(), eta: 8, cook: 4, ...more });
  assert.equal(waitMinutes({ menu, cart: bowl, orders: [o()], set, now }), 16);
  for (const gone of [{ ready: 1 }, { served: true }, { state: 'void' }, { at: new Date(now - 9 * 60000).toISOString() }]) assert.equal(waitMinutes({ menu, cart: bowl, orders: [o(gone)], set, now }), 8);
});

test('sales: only paid orders count, by hour and by dish, and a set counts its dishes', async () => {
  const { dayKey, tally, together, inRange, topDishes, salesHtml } = await import('../docs/pos/sales.js');
  const at = (h) => new Date(2026, 11, 27, h).toISOString();
  const orders = [{ state: 'paid', at: at(12), total: 378, lines: ticketLines(menu, [line('S01', [], '', 2)]) }, { state: 'paid', at: at(12), total: 259, lines: ticketLines(menu, [startLine(menu, itemById(menu, 'S31'))]) }, { state: 'void', at: at(13), total: 50, lines: [] }, { state: 'test', at: at(14), total: 5, lines: [] }];
  const day = tally(orders);
  assert.deepEqual([day.n, day.total, day.hours[12], day.hours[13], day.dishes.S01.qty, day.dishes.S11.qty], [2, 637, 2, 0, 3, 1]);
  assert.equal(tally(orders, true).total, 5);
  const now = new Date(2026, 11, 28, 20);
  const kept = { '2026-12-27': day, '2026-12-28': { ...day }, '2026-11-01': day };
  assert.equal(dayKey(now), '2026-12-28');
  assert.deepEqual([1, 7].map((n) => inRange(kept, n, now).length), [1, 2]);
  const both = together(inRange(kept, 7, now));
  assert.deepEqual([both.n, both.hours[12], topDishes(both)[0].en], [4, 2, 'Tonkotsu Ramen']);
  const w = (k) => staffWords('en')[k];
  assert.match(salesHtml({ days: { [dayKey(new Date())]: day }, range: 1, hour: -1, w, lang: 'en' }), /12:00–13:00<\/b> 2 orders · the busiest hour/);
  assert.match(salesHtml({ days: {}, range: 1, hour: -1, w, lang: 'en' }), /No paid orders/);
});

test("kids' portions and friends who order together", async () => {
  const kid = startLine(menu, itemById(menu, 'S01'), true);
  assert.equal(unitPrice(menu, kid), 99);
  assert.equal(choices(menu, kid, 'en'), 'Kids’ portion, Normal noodles');
  assert.notEqual(lineKey(kid), lineKey(startLine(menu, itemById(menu, 'S01'))));
  assert.deepEqual(usable({ ...menu, items: menu.items.map((i) => ({ ...i, kids: null })) }, [kid]), []);
  for (const [typed, kids] of [['', null], [' ', null], ['x', null], ['0', 0], ['55', 55], [undefined, null]]) assert.equal(clean({ ...itemById(menu, 'S11'), kids: typed }, 'dish').kids, kids, String(typed));
  const { friends, dishesOf } = await import('../docs/pos/menu.js');
  const cart = [{ ...kid, who: 2 }, { ...line('S11'), who: 1 }, { ...line('S11'), who: 2 }].reduce(addLine, []);
  assert.equal(cart.length, 3); // the same dish of two friends stays two lines
  assert.deepEqual(friends(cart), [1, 2]);
  assert.equal(cartTotal(menu, dishesOf(cart, 2)), 99 + 89);
  const { piecesHtml } = await import('../docs/pos/print.js');
  const o = { n: 7, state: 'paid', at: new Date().toISOString(), lang: 'en', mode: 'dine_in', way: 'qr', total: 1, lines: ticketLines(menu, cart), colour: true, first: 6 };
  const all = piecesHtml(o);
  assert.equal(all.length, 5);
  assert.match(all[0], /Kids’ portion[^]*Friend \/ เพื่อน 2[^]*Together with[^]*006/);
  assert.match(all[4], /Colour me in![^]*<svg/);
});

test("a menu kept from before gets the sample set and kids' prices once, and only for sample dishes", () => {
  const was = (x) => { const { kids, set, ...rest } = x; return rest; };
  const old = { cats: CATEGORIES, extras: [], items: SAMPLE.items.filter((x) => !x.set).map(was).map((x) => (x.id === 'S02' ? { ...x, en: 'Mine' } : x)) };
  const m = cleanMenu(old);
  assert.deepEqual([itemById(m, 'S01').kids, itemById(m, 'S02').kids, itemById(m, 'S31').set.length, m.cats[1].id], [99, null, 3, 'sets']);
  const without = cleanMenu({ ...m, items: m.items.filter((i) => i.id !== 'S31').map((i) => ({ ...i, kids: null })) });
  assert.ok(!itemById(without, 'S31') && itemById(without, 'S01').kids === null); // taken away by staff: it stays away
  assert.ok(!itemById(cleanMenu({ ...old, items: old.items.slice(0, 1) }), 'S31'));
});

test('a PromptPay code holds the exact amount, and is drawn only outside test mode', () => {
  assert.equal(crc16('123456789'), '29B1'); // the standard's own check value
  assert.deepEqual(['000 000 0000', '0-0000-00000-00-0', '12345', 'x'].map(promptPayId), ['0000000000', '0000000000000', '', '']);
  const code = promptPay('0000000000', 735);
  assert.match(code, /^000201010212.*0066000000000.*5303764.*5406735\.00.*5802TH.*6304[0-9A-F]{4}$/);
  assert.equal(crc16(code.slice(0, -4)), code.slice(-4));
  assert.deepEqual([promptPay('', 5), promptPay('0000000000', 0)], ['', '']);
  assert.match(read('pay.js'), /!live \? qr\('MENDOWA TEST\. NOT A PAYMENT\.'\)/);
  assert.equal(read('pay.js').split('promptPay(').length, 2);
});

test('the pretend machines: one thing at a time, and only answers they know', async () => {
  const one = charge(100);
  assert.equal(await charge(50), 'cancelled'); // busy
  answer('anything');
  answer('declined');
  assert.equal(await one, 'declined');
  const change = payOut(20);
  answer('empty');
  assert.equal(await change, 'empty');
  assert.equal(await payOut(0), 'cancelled');
});

test('the staff page of another device: no phone number goes to it, and its changes keep what orders changed meanwhile', async () => {
  const { bare, forDesk, menuDiff, menuPatch, deskMachine } = await import('../docs/pos/desk.js');
  const photo = 'data:image/jpeg;base64,AAAA';
  const mine = cleanMenu({ ...menu, items: menu.items.map((i) => (i.id === 'S01' ? { ...i, photo, left: 5 } : i)) });
  const b = bare(mine);
  assert.ok(!JSON.stringify(b.menu).includes('base64') && b.own.S01);
  const day = new Date().toDateString();
  const orders = [{ key: 'K1', n: 1, day, state: 'wait', phone: '0812345678', join: 'x', lines: [], total: 5 }, { key: 'K0', n: 9, day: 'old', state: 'paid', lines: [] }];
  assert.deepEqual(forDesk(orders).map((o) => o.key), ['K1']);
  assert.doesNotMatch(JSON.stringify(forDesk(orders)), /0812345678|join/);
  // staff change a price and remove a dish while an order takes two bowls
  const there = { ...cleanMenu(b.menu), items: cleanMenu(b.menu).items.map((i) => (i.id === 'S01' ? { ...i, price: 999 } : i)).filter((i) => i.id !== 'S11') };
  const diff = menuDiff(cleanMenu(b.menu), there);
  assert.deepEqual([diff.items.put.length, diff.items.del, diff.cats, diff.extras], [1, ['S11'], undefined, undefined]);
  const after = menuPatch({ ...mine, items: mine.items.map((i) => (i.id === 'S01' ? { ...i, left: 3 } : i)) }, JSON.parse(JSON.stringify(diff)));
  assert.deepEqual([itemById(after, 'S01').price, itemById(after, 'S01').left, itemById(after, 'S01').photo, itemById(after, 'S11')], [999, 3, photo, undefined]);
  assert.equal(itemById(menuPatch(mine, menuDiff(mine, { ...mine, items: mine.items.map((i) => (i.id === 'S01' ? { ...i, photo: '', left: 0 } : i)) })), 'S01').photo, '');
  assert.equal(menuPatch(mine, { items: { put: 'x' } }), null);
  assert.deepEqual(menuPatch(mine, {}), cleanMenu(mine));
  // the same tap sent twice is done once, and nothing outside the list is done
  const did = [];
  const said = [];
  const d = deskMachine({ S: { menu: mine, orders, pay: {}, set: {} }, link: {}, days: () => ({}), run: (...a) => { did.push(a); return ''; } });
  for (const act of ['gotMoney', 'gotMoney', 'reset']) await d.take('do', { id: act, act, v: 'K1' }, (k, x) => said.push([k, x.id]));
  assert.deepEqual([did.length, said.length], [1, 2]);
});

test('a member: only a mobile number, and hidden once it is in', () => {
  assert.deepEqual([TEST_MEMBER, '0612345678', '0212345678', '08123', '+66812345678'].map(isMobile), [true, true, false, false, false]);
  assert.equal(hidden('0812345678'), '•••-•••-5678');
});

test('colouring tickets: several drawings of our own, one by chance, never the same twice in a row', () => {
  const all = Object.keys(DRAWINGS);
  assert.ok(all.length >= 6);
  for (const last of [...all, '']) for (let i = 0; i < 20; i++) { const next = pickDrawing(last, () => i / 20); assert.ok(all.includes(next) && next !== last); }
  for (const svg of Object.values(DRAWINGS)) assert.ok(svg.startsWith('<svg xmlns=') && svg.endsWith('</svg>') && !/undefined|NaN/.test(svg));
  assert.equal(drawing({ colour: true }), DRAWINGS.bowl); // an order from before
  assert.equal(drawing({ colour: 'cat' }), DRAWINGS.cat);
});

test('a member who is found gets a welcome in every language, with the first name only and no full number', () => {
  for (const lang of Object.keys(LANGS)) {
    const t = (k) => T[lang][k];
    const both = (k) => `<b>${T.ja[k]}</b><small>${t(k)}</small>`;
    const S = { look: 'hi', typed: '0812345678', member: '0812345678' };
    const html = memberFront({ S, t, both }) + memberSide({ S, t, both });
    assert.ok(t('welcome') && html.includes(t('welcome')) && html.includes(t('memberYes')) && html.includes(t('toMenu')));
    assert.doesNotMatch(html, /0812345678|081-234|data-do="(digit|lookup)"/);
    assert.ok(!memberFront({ S: { ...S, look: '' }, t, both }).includes(t('welcome')));
    const named = memberFront({ S: { ...S, name: '<i>Som' }, t, both });
    assert.ok(named.includes('&#60;i') && named.includes('Som') && !named.includes('<i>Som'));
  }
});

test('the page says when it is a test, loads nothing from outside, and only print.js sends anything itself, to the printer', () => {
  const files = fs.readdirSync(new URL('../docs/pos/', import.meta.url)).filter((f) => /\.(js|css)$/.test(f));
  const names = ['http://www.w3.org/', 'http://schemas.xmlsoap.org/soap/envelope/', 'http://www.epson-pos.com/schemas/2011/03/epos-print']; // names inside XML, never opened
  const src = files.map(read).join('\n');
  assert.match(src, /TEST ONLY/);
  assert.doesNotMatch(src.replace('supabase/functions/mendowa-link', ''), /\/exec\b|api[_-]?key/i); // no address or key of Lumen POS or the CRM
  assert.deepEqual(files.filter((f) => /backend\.mendowaLink\(/.test(read(f))), ['link.js']);
  assert.doesNotMatch([...names, '(supabase/functions/mendowa-link)'].reduce((x, n) => x.replaceAll(n, ''), src), /https?:\/\/[\w$]|XMLHttpRequest|WebSocket|sendBeacon|supabase|\.rpc\(/i);
  assert.deepEqual(files.filter((f) => read(f).includes('fetch(')), ['mascot.js', 'print.js']);
  assert.deepEqual([read('mascot.js').split('fetch(').length, read('mascot.js').split("fetch(src('hello'))").length], [2, 2]); // its own picture beside it, nothing sent
  assert.equal(read('print.js').split('fetch(').length, 2);
  assert.match(read('print.js'), /const \{ url, plain \} = epsonUrl\(host, canAskNetwork\(\)\);/);
});

test('owners only: the check comes first, and the bare page shows nothing of the ticket machine', () => {
  for (const html of ['index.html', 'kiosk/index.html', 'staff/index.html', 'guide/index.html'].map(read)) {
    assert.doesNotMatch(html, /mendowa|pos\.js|menu\.js|pos\.css/i);
    assert.match(html, /<base href="\/pos\/">[^]*<script type="module" src="gate\.js">/);
    assert.match(html, /noindex/);
  }
  const gate = read('gate.js');
  assert.match(gate, /demoMode \? null/);
  assert.match(gate, /const start = \(\) => import\(PAGE === 'guide' \? '\.\/guidepage\.js' : PAGE === 'all' && \/\^#\(kitchen\|ready\)-\/\.test\(location\.hash\) \? '\.\/board\.js' : '\.\/pos\.js'\);/);
  // a branch's door comes after the check too, and nothing starts without it
  assert.match(gate, /async function open\(\) \{\n  if \(BRANCH[^]*branchDoor\(start\);\n  \}\n  return start\(\);\n\}\nif \(me\?\.role === 'owner'\) await open\(\);/);
  assert.equal(gate.match(/start\(\)/g).length, 1);
  // opened as an app with nobody signed in: ClassCode's own sign-in, and still only an owner gets in
  assert.match(gate, /else if \(!me && !demoMode && fromHome\(\) && !\(await signedIn\(\)\)\) .*\(user\) => \(user\?\.role === 'owner' \? open\(\) : leave\(\)\)\);\nelse leave\(\);\n$/);
  assert.equal(gate.match(/open\(\)/g).length, 3);
});

test("the page's own styles leave the ticket alone: it prints the same, in black on white", () => {
  const own = read('print.js').match(/^\.tk [^{]*/gm).flatMap((x) => x.match(/\.\w+/g)).filter((x) => x !== '.tk');
  const heads = [...read('pos.css').replace(/\/\*[^]*?\*\//g, '').matchAll(/([^{}]+)\{/g)].flatMap(([, x]) => x.split(',')).map((x) => x.trim().split(/[ :>]/)[0]);
  for (const x of new Set(own)) assert.ok(!heads.includes(x), x);
});

test('food pictures: every sample dish and extra has its own, a menu from before gets them, and a new dish gets an empty bowl, plate or glass', () => {
  for (const x of [...menu.items, ...menu.extras]) assert.equal(pictureSrc(x), `food/${x.id}.jpg`);
  for (const f of [...PICS, 'bowl', 'plate', 'glass']) assert.ok(fs.statSync(new URL(`../docs/pos/food/${f}.jpg`, import.meta.url)).size < 90000, f);
  const old = cleanMenu({ items: [{ ...SAMPLE.items[0], photo: '' }, { ...SAMPLE.items[1], en: 'Black Ramen' }], extras: [{ id: 'egg', price: 20, en: 'Egg' }] });
  assert.deepEqual([...old.items, ...old.extras].map((x) => x.pic), ['S01', '', 'egg']);
  const dish = (more) => clean({ id: 'N1', en: 'New', price: 10, cat: 'ramen', ...more }, 'dish');
  assert.equal(pictureSrc(dish()), 'food/bowl.jpg');
  assert.equal(pictureSrc(dish({ cat: 'sides' })), 'food/plate.jpg');
  assert.equal(pictureSrc(dish({ cat: 'drinks' })), 'food/glass.jpg');
  assert.equal(pictureSrc(dish({ pic: 'S04' })), 'food/S04.jpg');
  assert.equal(dish({ pic: '../x' }).pic, '');
  const photo = 'data:image/jpeg;base64,AAAA';
  assert.equal(pictureSrc(dish({ pic: 'S04', photo })), photo);
  assert.equal(clean({ id: 'N2', en: 'Kimchi', price: 10, photo }, 'extra').photo, photo);
});

test('the colours are the logo’s gold and black: no blue and no bright orange, but for the banknotes and the pictures', () => {
  for (const f of ['pos.css', 'board.css']) for (const [, hex] of read(f).replace(/^\.cash .*$/gm, '').matchAll(/#([0-9a-fA-F]{6})/g)) {
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
    assert.ok(!(b > r + 8 && b > g), `blue ${f} ${hex}`);
    assert.ok(!(r > g && g > b && r - b > 84), `orange ${f} ${hex}`);
  }
});

test('the colours can be read', () => {
  const css = read('pos.css');
  const light = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  const value = (name) => new RegExp(`--${name}: (#\\w+);`).exec(css)[1];
  const white = '#ffffff';
  for (const [a, b] of [['go', white], ['brass', white], ['brass', value('mid')], ['brass', value('wash')], ['on', value('gold')], ['on', value('deep')], ['bad', value('wash')], ['night', white], ['soft', value('wash')], ['soft', value('mid')], ['ink', value('sun')]]) assert.ok(contrast(value(a), b) >= 4.5, `${a} ${b}`);
});

test('the number pads take a real keyboard: digits on top and at the side, Backspace and Enter, on a Thai layout too', async () => {
  const { meaning, buttonFor } = await import('../docs/pos/keys.js');
  assert.equal(meaning({ key: '5', code: 'Digit5' }), '5');
  assert.equal(meaning({ key: '5', code: 'Numpad5' }), '5');
  assert.equal(meaning({ key: 'ถ', code: 'Digit5' }), '5');
  assert.equal(meaning({ key: 'v', code: 'KeyV' }), 'V');
  assert.equal(meaning({ key: 'อ', code: 'KeyV' }), 'V');
  assert.equal(meaning({ key: 'Backspace', code: 'Backspace' }), 'back');
  assert.equal(meaning({ key: 'Enter', code: 'NumpadEnter' }), 'go');
  for (const key of ['Shift', 'ArrowDown', ' ', 'Escape', 'F5']) assert.equal(meaning({ key, code: key }), '');
  const box = (...there) => ({ querySelector: (q) => (there.some((x) => q === x || q.startsWith(`${x} `)) || (!q.startsWith('.') && there.length) ? q : null) });
  assert.equal(buttonFor('5', box()), null); // no pad: nothing
  assert.equal(buttonFor('5', box('.pad')), '.pad [data-do=digit][data-v="5"]');
  assert.match(buttonFor('back', box('.pad')), /erase/);
  assert.match(buttonFor('go', box('.pad')), /lookup/);
  assert.equal(buttonFor('V', box('.letters')), '.letters [data-do=letter][data-v="V"]');
  assert.match(buttonFor('go', box('.letters')), /tryCoupon/);
});
