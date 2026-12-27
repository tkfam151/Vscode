// 🍜 classcode.net/pos, the temporary Mendowa test ticket machine: its menu, its sums and its printing.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CATEGORIES, NOODLES, SAMPLE, sampleMenu, clean, cleanMenu, itemById, unitPrice, choices, cartTotal, settle, usable, nextNumber, ticketLines, esc } from '../docs/pos/menu.js';
import { face, lamps } from '../docs/pos/art.js';
import { T, LANGS, staffWords } from '../docs/pos/words.js';
import { BRANDS, brandById, deviceKind, canAskNetwork, canWay, cleanHost, epsonUrl, epsonXml, epsonAnswer, starLink, starAnswer } from '../docs/pos/printers.js';
import { cleanSettings, cleanCode } from '../docs/pos/store.js';

const menu = sampleMenu();
const line = (id, extras = [], noodles = '', qty = 1) => ({ id, noodles, extras, qty });
const read = (f) => fs.readFileSync(new URL(`../docs/pos/${f}`, import.meta.url), 'utf8');

test('every sample dish has a price, a category and all three languages', () => {
  assert.equal(menu.items.length, SAMPLE.items.length);
  for (const x of [...menu.items, ...menu.extras, ...CATEGORIES, ...NOODLES]) for (const l of ['en', 'th', 'ja']) assert.ok(x[l], `${x.id} ${l}`);
  for (const i of menu.items) assert.ok(CATEGORIES.some((c) => c.id === i.cat) && i.price > 0, i.id);
});

test('a button: Japanese first, the customer\'s language under it, and names from staff stay text', () => {
  const egg = menu.extras[0];
  assert.match(face(egg, 'th'), /<b [^>]*lang="ja">味玉<\/b><small [^>]*>ไข่<\/small>.*20<i>฿/);
  assert.doesNotMatch(face(egg, 'ja'), /<small/);
  assert.match(face({ ...egg, ja: '' }, 'th'), /<b [^>]*>ไข่<\/b><\/span>/);
  assert.doesNotMatch(face({ price: 5, en: '<img src=x>', th: '', ja: '"><i>' }, 'en'), /<img|"><i>/);
  assert.equal(lamps(8).match(/class="lit"/g).length, 7);
  assert.equal(lamps(1071).match(/class="lit"/g).length, 2 + 6 + 3 + 2);
});

test('every word is there in every language', () => {
  assert.deepEqual(Object.keys(T), Object.keys(LANGS));
  for (const l of ['th', 'ja']) assert.deepEqual(Object.keys(T[l]).sort(), Object.keys(T.en).sort());
  assert.deepEqual(Object.keys(staffWords('th')).sort(), Object.keys(staffWords('en')).sort());
});

test('the order: extras add up, and presses of the same dish with the same choices share a line on the ticket', () => {
  assert.equal(unitPrice(menu, line('S01', ['egg', 'chashu'], 'firm')), 189 + 20 + 40);
  assert.equal(unitPrice(menu, line('S23', ['egg'])), 20); // water has no extras
  assert.equal(choices(menu, line('S01', ['chashu', 'egg'], 'firm'), 'en'), 'Firm noodles, +Egg, +Chashu');
  const cart = [line('S01', ['egg', 'nori'], 'firm'), line('S01', ['nori', 'egg'], 'firm'), line('S01', [], 'soft'), line('S11'), line('S11')];
  assert.equal(cartTotal(menu, cart), 2 * 224 + 189 + 2 * 89);
  assert.deepEqual(settle(cart).map((l) => [l.id, l.qty]), [['S01', 2], ['S01', 1], ['S11', 2]]);
  assert.equal(cartTotal(menu, settle(cart)), cartTotal(menu, cart));
  assert.equal(cart[0].qty, 1);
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
  const xml = epsonXml({ row: 72, high: 40, bits });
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
  assert.deepEqual(cleanSettings(null), { auto: true, sound: true, brand: '', way: 'window', host: '', paper: '80', ok: 0, wrong: '' });
  assert.equal(cleanSettings({ way: 'usb', paper: '58' }).brand, 'other');
  assert.equal(cleanSettings({ way: 'usb', paper: '58' }).way, 'usb');
  assert.equal(cleanSettings({ brand: 'star', way: 'usb' }).way, 'window');
  assert.equal(cleanSettings({ brand: 'epson', way: 'lan', host: 'nope' }).way, 'window');
  assert.equal(cleanSettings({ brand: 'epson', way: 'lan', host: '10.0.0.5', paper: 'a4' }).paper, '80');
  assert.equal(brandById('toString'), undefined);
});

test('the staff code can be words: capitals and extra spaces do not count, and no code is in the page', () => {
  assert.equal(cleanCode('  Hot   SOUP 7 '), cleanCode('hot soup 7'));
  assert.equal(cleanCode('２４６８'), '2468'); // full-width numbers from a Japanese keyboard
  assert.notEqual(cleanCode('hot soup'), cleanCode('hotsoup'));
  assert.doesNotMatch(read('store.js') + read('staff.js'), /setCode\(['"`]|checkCode\(['"`]/);
});

test('the page stays a test: it says so, it loads nothing from outside, and only print.js sends anything, to the printer', () => {
  const files = fs.readdirSync(new URL('../docs/pos/', import.meta.url)).filter((f) => /\.(js|css)$/.test(f));
  const names = ['http://www.w3.org/', 'http://schemas.xmlsoap.org/soap/envelope/', 'http://www.epson-pos.com/schemas/2011/03/epos-print']; // names inside XML, never opened
  const src = files.map(read).join('\n');
  assert.match(src, /TEST ONLY/);
  assert.doesNotMatch(names.reduce((x, n) => x.replaceAll(n, ''), src), /https?:\/\/[\w$]|XMLHttpRequest|WebSocket|sendBeacon|supabase|\.rpc\(/i);
  assert.deepEqual(files.filter((f) => read(f).includes('fetch(')), ['print.js']);
  assert.equal(read('print.js').split('fetch(').length, 2);
  assert.match(read('print.js'), /const \{ url, plain \} = epsonUrl\(host, canAskNetwork\(\)\);/);
});

test('owners only: the check comes first, and the bare page shows nothing of the ticket machine', () => {
  const html = read('index.html');
  assert.doesNotMatch(html, /mendowa|pos\.js|menu\.js|pos\.css/i);
  assert.match(html, /<script type="module" src="gate\.js">/);
  const gate = read('gate.js');
  assert.match(gate, /demoMode \? null/);
  assert.match(gate, /role === 'owner'\) await import\('\.\/pos\.js'\);\nelse leave\(\);/);
});

test("the page's own styles leave the ticket alone: it prints the same, in black on white", () => {
  const own = read('print.js').match(/^\.tk [^{]*/gm).flatMap((x) => x.match(/\.\w+/g)).filter((x) => x !== '.tk');
  const heads = [...read('pos.css').replace(/\/\*[^]*?\*\//g, '').matchAll(/([^{}]+)\{/g)].flatMap(([, x]) => x.split(',')).map((x) => x.trim().split(/[ :>]/)[0]);
  for (const x of new Set(own)) assert.ok(!heads.includes(x), x);
});

test('each row of buttons has its own colour, and its words can be read with the lamp on or off', () => {
  const css = read('pos.css');
  const light = (hex) => { const h = hex.length === 4 ? hex.replace(/[^#]/g, '$&$&') : hex; const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  const seen = new Set();
  for (const row of [...CATEGORIES.map((c) => c.id), 'ramen.star', 'noodles', 'extras']) {
    const [, card, word, glow] = new RegExp(`\\n\\.${row.replace('.', '\\.')} \\{ --card: (#\\w+); --word: (#\\w+); --glow: (#\\w+);`).exec(css);
    assert.ok(contrast(card, word) >= 4.5 && contrast(glow, word) >= 4.5, row);
    seen.add(card);
  }
  assert.equal(seen.size, 6);
  const value = (name) => new RegExp(`--${name}: (#\\w+);`).exec(css)[1];
  for (const [a, b] of [['go', '#ffffff'], ['red', '#ffffff'], ['soft', value('wash')], ['soft', value('body')], ['ink', value('sun')], ['lamp', '#16110f']]) assert.ok(contrast(value(a), b) >= 4.5, a);
});
