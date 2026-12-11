import test from 'node:test';
import assert from 'node:assert/strict';
import { hexToRgb, rgbToHex, rgbToHsl, hslToRgb, contrast, rsaKeys, encrypt, decrypt, lifeStep, place, PATTERNS, addressParts, dnsSteps } from '../docs/js/lab-kit.js';

test('colours', () => {
  assert.deepEqual(hexToRgb('#f80'), [255, 136, 0]);
  assert.equal(hexToRgb('nope'), null);
  assert.equal(rgbToHex([255, 136, 0]), '#ff8800');
  assert.deepEqual(rgbToHsl([255, 0, 0]), [0, 100, 50]);
  assert.deepEqual(hslToRgb([120, 100, 25]), [0, 128, 0]);
  assert.equal(contrast([0, 0, 0], [255, 255, 255]), 21);
  assert.equal(contrast([10, 20, 30], [10, 20, 30]), 1);
});

test('rsa', () => {
  const k = rsaKeys(61, 53);
  assert.equal(k.n, 3233);
  assert.equal((k.e * k.d) % k.phi, 1);
  assert.equal(decrypt(encrypt('Hi 7A!', k.e, k.n), k.d, k.n), 'Hi 7A!');
  assert.match(rsaKeys(4, 7).error, /prime/);
  assert.match(rsaKeys(3, 5).error, /128/);
});

test('life', () => {
  const g = place(Array.from({ length: 5 }, () => Array(5).fill(0)), PATTERNS.Blinker);
  const g1 = lifeStep(g);
  assert.deepEqual(g1.map((r) => r[2]), [0, 1, 1, 1, 0]);
  assert.deepEqual(lifeStep(g1), g);
});

test('addresses and dns', () => {
  const a = addressParts('https://www.classcode.net:8443/labs/?class=7A#top');
  assert.deepEqual(a.parts.map((p) => p[0]), ['scheme', 'subdomain', 'domain', 'port', 'path', 'query', 'fragment']);
  assert.equal(a.host, 'www.classcode.net');
  assert.equal(addressParts(''), null);
  const d = dnsSteps('www.classcode.net');
  assert.equal(d.steps.length, 7);
  assert.equal(dnsSteps('www.classcode.net').ip, d.ip);
});
