import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { handle } from '../supabase/functions/mendowa-link/link.js';

const URL_ = 'https://script.google.com/macros/s/AbC-123_x/exec';
/** A stand-in for Lumen POS: answers with `says`, and keeps what it was sent. */
const pos = (says, more = {}) => {
  const sent = [];
  return { url: URL_, key: 'k', sent, fetch: async (to, o) => { sent.push({ to, body: JSON.parse(o.body) }); if (says === 'down') throw new Error('down'); return { json: async () => { if (says === 'html') throw new Error('html'); return says; } }; }, ...more };
};
const order = { id: 'KAB2C-20261227-007', test: false, orderType: 'takeout', way: 'qr', total: 89, createdAt: 'x', phone: '0812345678', items: [{ id: 'S11', name: 'Gyoza', qty: 1, price: 89, note: '' }], secret: 'x' };

test('linked or not, in words the page knows, and never with the address or the key', async () => {
  const status = async (p) => (await handle({ action: 'status' }, p)).body;
  assert.deepEqual(await status(pos({}, { key: '' })), { pos: 'no', crm: 'no' });
  assert.deepEqual(await status(pos({ success: true, crm: 'yes' }, { url: 'https://example.com/exec' })), { pos: 'no', crm: 'no' });
  assert.deepEqual(await status(pos({ success: true, crm: 'yes' })), { pos: 'yes', crm: 'yes', can: [] });
  assert.deepEqual(await status(pos({ success: true })), { pos: 'yes', crm: 'no', can: [] });
  assert.deepEqual((await status(pos({ success: true, crm: 'yes', can: ['coupon', 'join', 'x'] }))).can, ['coupon', 'join']);
  assert.deepEqual(await status(pos({ success: false, message: 'Invalid' })), { pos: 'no', crm: 'no' });
  for (const x of ['down', 'html']) assert.deepEqual(await status(pos(x)), { pos: 'away', crm: 'away' });
});

test('a member question gives yes or no and the first name, and an order how the points went', async () => {
  const member = async (more) => (await handle({ action: 'member', phone: '0812345678' }, pos({ success: true, found: true, points: 80, ...more }))).body;
  assert.deepEqual(await member({ name: 'Som Chai' }), { found: true, name: 'Som' });
  assert.deepEqual(await member({ name: 'สมชาย' }), { found: true, name: 'สมชาย' });
  assert.deepEqual(await member({ name: '<img>' }), { found: true, name: 'img' });
  assert.equal((await member({ name: 'A'.repeat(99) })).name.length, 20);
  assert.deepEqual(await member({ found: false, name: 'Som' }), { found: false });
  const went = async (points) => (await handle({ action: 'order', order }, pos({ success: true, points }))).body;
  assert.deepEqual(await went({ status: 'earned', n: 12, line: true, name: 'Som' }), { ok: true, points: { status: 'earned', n: 12, line: true } });
  assert.deepEqual(await went({ status: 'error', why: 'phone' }), { ok: true, points: { status: 'error', n: 0, line: false, why: 'phone' } });
  for (const odd of [undefined, null, 'x', { status: 'gold' }]) assert.deepEqual(await went(odd), { ok: true });

  assert.deepEqual(await handle({ action: 'member', phone: '0812345678' }, pos({ success: true, found: true, member: { name: 'Ann' } })), { status: 200, body: { found: true } });
  assert.equal((await handle({ action: 'member', phone: '1' }, pos({ success: true }))).status, 400);
  assert.equal((await handle({ action: 'member', phone: '0812345678' }, pos('down'))).status, 502);
});

test('coupons, points and the usual order: only the known parts go each way, and a no is not a broken link', async () => {
  const p = pos({ success: true, coupon: { code: 'VAB123', kind: 'AMOUNT', value: 50, label: '฿50 OFF', title: 'Welcome', lineId: 'secret' } });
  assert.deepEqual(await handle({ action: 'coupon', code: 'VAB123', x: 1 }, p), { status: 200, body: { ok: true, coupon: { code: 'VAB123', kind: 'AMOUNT', value: 50, label: '฿50 OFF', title: 'Welcome' } } });
  assert.deepEqual(p.sent[0].body, { action: 'kioskCoupon', code: 'VAB123', kioskKey: 'k' });
  assert.deepEqual((await handle({ action: 'coupon', code: 'V' }, pos({ success: false, reason: 'used', message: 'private' }))).body, { ok: false, reason: 'used' });
  assert.equal((await handle({ action: 'hold', id: 'x', code: 'VAB123' }, pos({ success: false, message: 'x' }))).status, 502);
  assert.equal((await handle({ action: 'free', id: 'x' }, pos('down'))).status, 502);
  assert.equal((await handle({ action: 'ask', phone: '1' }, pos({ success: true }))).status, 400);
  const open = await handle({ action: 'open', phone: '0812345678', code: '1234' }, pos({ success: true, token: 't', points: 80, pointBaht: 1, name: 'Ann', coupons: [{ code: 'V1', kind: 'FREE', value: null, label: 'a', title: 'b', lineId: 'secret' }], usual: [{ id: 'S01', qty: 1, pick: '|||||' }] }));
  assert.doesNotMatch(JSON.stringify(open), /Ann|secret/);
  assert.deepEqual([open.body.points, open.body.coupons.length, open.body.usual[0].id], [80, 1, 'S01']);
  assert.equal((await handle({ action: 'constructor' }, pos({ success: true }))).status, 400);
});

test('where to join comes along only when it is a LINE address', async () => {
  const join = async (x) => (await handle({ action: 'member', phone: '0812345678' }, pos({ success: true, found: false, join: x }))).body;
  assert.deepEqual(await join('https://liff.line.me/1234-AbC'), { found: false, join: 'https://liff.line.me/1234-AbC' });
  assert.deepEqual(await join('https://liff.line.me.example.com/'), { found: false });
});

test('an order: only its known parts go on, and a test order never carries a phone number', async () => {
  const p = pos({ success: true });
  assert.deepEqual(await handle({ action: 'order', order }, p), { status: 200, body: { ok: true } });
  assert.equal(p.sent[0].body.order.phone, '0812345678');
  assert.ok(!('secret' in p.sent[0].body.order));
  await handle({ action: 'order', order: { ...order, test: true } }, p);
  assert.equal(p.sent[1].body.order.phone, '');
  assert.deepEqual((await handle({ action: 'order', order }, pos({ success: false, refused: true }))).body, { ok: false, refused: true });
  assert.equal((await handle({ action: 'order', order }, pos('down'))).status, 502);
  assert.equal((await handle({ action: 'order' }, pos({ success: true }, { key: '' }))).status, 503);
  assert.equal((await handle({ action: 'delete' }, pos({ success: true }))).status, 400);
});

test('the function lets only owners in, and holds no address or key of its own', () => {
  const src = fs.readFileSync(new URL('../supabase/functions/mendowa-link/index.ts', import.meta.url), 'utf8');
  assert.ok(src.indexOf("me?.role !== 'owner'") > 0 && src.indexOf("me?.role !== 'owner'") < src.indexOf('handle(body'));
  assert.doesNotMatch(src, /macros\/s\//);
});
