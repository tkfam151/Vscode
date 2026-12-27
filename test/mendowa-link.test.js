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
  assert.deepEqual(await status(pos({ success: true, crm: 'yes' })), { pos: 'yes', crm: 'yes' });
  assert.deepEqual(await status(pos({ success: true })), { pos: 'yes', crm: 'no' });
  assert.deepEqual(await status(pos({ success: false, message: 'Invalid' })), { pos: 'no', crm: 'no' });
  for (const x of ['down', 'html']) assert.deepEqual(await status(pos(x)), { pos: 'away', crm: 'away' });
});

test('a member question gives yes or no only', async () => {
  assert.deepEqual(await handle({ action: 'member', phone: '0812345678' }, pos({ success: true, found: true, member: { name: 'Ann' } })), { status: 200, body: { found: true } });
  assert.equal((await handle({ action: 'member', phone: '1' }, pos({ success: true }))).status, 400);
  assert.equal((await handle({ action: 'member', phone: '0812345678' }, pos('down'))).status, 502);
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
