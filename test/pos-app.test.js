// 📲 classcode.net/pos as an app: a name and an icon for each page, and a full screen that only stops when someone left it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const at = (f) => new URL(`../docs/pos/${f}`, import.meta.url);
const read = (f) => fs.readFileSync(at(f), 'utf8');

test('each page is an app of its own: its own address, name and icons, which are there', () => {
  const apps = ['all', 'kiosk', 'staff'].map((n) => JSON.parse(read(`app/${n}.webmanifest`)));
  for (const k of ['id', 'name', 'short_name', 'start_url']) assert.equal(new Set(apps.map((a) => a[k])).size, 3, k);
  for (const a of apps) {
    assert.ok(a.start_url.startsWith(a.scope) && a.id === a.start_url && ['standalone', 'fullscreen'].includes(a.display), a.name);
    for (const i of a.icons) {
      const png = fs.readFileSync(at(`app/${i.src}`));
      assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, i.sizes, i.src);
      assert.ok(png.length < 90000, i.src);
    }
    assert.ok(a.icons.some((i) => i.purpose === 'maskable'));
  }
  for (const n of ['all', 'kiosk', 'staff']) assert.ok(fs.existsSync(at(`app/${n}-apple.png`)));
  assert.doesNotMatch(read('board.js'), /webmanifest|asApp/); // a kitchen screen that is pinned keeps its own address
});

test('how to add the app by hand, for each kind of device', async () => {
  globalThis.matchMedia ??= () => ({ matches: false });
  const { byHand } = await import('../docs/pos/app.js');
  const on = (userAgent, maxTouchPoints = 0) => byHand({ userAgent, maxTouchPoints });
  assert.equal(on('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.1 Safari/605.1.15', 5), 'ipad');
  assert.equal(on('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.1 Safari/605.1.15'), 'mac');
  assert.equal(on('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/143.0 Safari/537.36'), 'chrome');
  assert.equal(on('Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/143.0 Safari/537.36 Edg/143.0'), 'chrome');
  assert.equal(on('Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/143.0 Mobile Safari/537.36'), 'android');
  const { staffWords } = await import('../docs/pos/words.js');
  for (const l of ['en', 'th']) for (const k of ['ipad', 'mac', 'chrome', 'android']) assert.ok(Array.isArray(staffWords(l)[`app_${k}`]), `${l} ${k}`);
});

test('the screen only stops when someone left the full screen, keeps the order, and rings staff when nobody brings it back', () => {
  const pos = read('pos.js');
  assert.match(pos, /const shut = left && wanted\(\)/);
  assert.match(pos, /\(leftRang \? AGAIN : SOON\) \* 1000\) \{ leftAt = Date\.now\(\); leftRang = true; ringStaff\('left'\)/);
  assert.match(pos, /refill: \(\) => \{ if \(!locked\) goFull/, 'a call for staff still needs their code');
  assert.match(pos, /if \(!\$\('hold'\)\.hidden\) return; \/\/ the order waits for staff/);
  assert.match(read('full.js'), /'standalone', 'minimal-ui', 'window-controls-overlay', 'fullscreen'/);
  for (const f of ['board.js', 'staff.js']) assert.match(read(f), /k_left/);
});
