// A coupon's QR code says the same thing in LINE, in an email, on paper and to the till; the ticket machine reads all of them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { canScan, couponIn } from '../docs/pos/scan.js';
import { cleanSettings } from '../docs/pos/store.js';

test('what a QR code says', () => {
  for (const x of ['MENDOWA-VOUCHER:V7KQ2M', 'mendowa-voucher:v7kq2m', ' V7KQ2M ', 'https://liff.line.me/1-a?coupon=V7KQ2M', 'https://x.example/?a=1&coupon=v7kq2m&b=2']) assert.deepEqual(couponIn(x), { code: 'V7KQ2M' }, x);
  assert.equal(couponIn('MENDOWA-MEMBER:MD0001:ABC'), 'card');
  for (const x of ['', null, 'V7KQ2', 'V7KQ2M9', 'X7KQ2M', 'https://example.com/V7KQ2M', '00020101021129', 'MENDOWA-VOUCHER:<b>']) assert.equal(couponIn(x), '', String(x));
});

test('the code reader reads what our own QR codes say', () => {
  const self = {};
  new Function('self', readFileSync(new URL('../docs/vendor/jsqr/jsQR.js', import.meta.url), 'utf8')).call(self, self);
  const jsQR = self.jsQR.default || self.jsQR;
  const qrcode = new Function(`${readFileSync(new URL('../docs/vendor/qrcode/qrcode.js', import.meta.url), 'utf8')}; return qrcode;`)();
  const q = qrcode(0, 'M');
  q.addData('MENDOWA-VOUCHER:V7KQ2M');
  q.make();
  const n = q.getModuleCount();
  const size = (n + 8) * 4;
  const px = new Uint8ClampedArray(size * size * 4).fill(255);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const r = Math.floor(y / 4) - 4, c = Math.floor(x / 4) - 4; if (r >= 0 && c >= 0 && r < n && c < n && q.isDark(r, c)) px.fill(0, (y * size + x) * 4, (y * size + x) * 4 + 3); }
  assert.deepEqual(couponIn(jsQR(px, size, size, { inversionAttempts: 'dontInvert' }).data), { code: 'V7KQ2M' });
});

test('the camera: the front one unless staff pick the other, and no button where there is none', () => {
  assert.equal(cleanSettings({}).cam, 'user');
  assert.equal(cleanSettings({ cam: 'environment' }).cam, 'environment');
  assert.equal(cleanSettings({ cam: 'x' }).cam, 'user');
  assert.equal(canScan(), false);
  const src = readFileSync(new URL('../docs/pos/scan.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /toDataURL|toBlob|fetch\(|MediaRecorder|localStorage/); // no picture leaves the function that looks at it
});
