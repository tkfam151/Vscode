import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, statSync } from 'node:fs';
import { HELLO, MOODS, helloShow, mascotHtml, mood } from '../docs/pos/mascot.js';

test('the face changes every hour by Bangkok time: 1 sleepy, 2 excited, 3 proud, and so on', () => {
  const at = (h, m = 0) => mood(new Date(Date.UTC(2027, 0, 1, h - 7, m)));
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((h) => at(h)), ['sleepy', 'excited', 'proud', 'sleepy', 'excited', 'proud']);
  assert.deepEqual([0, 12, 13, 23, 24].map((h) => at(h, 59)), ['proud', 'proud', 'sleepy', 'excited', 'proud']);
  for (const m of MOODS) { assert.ok(existsSync(new URL(`../docs/pos/mascot/${m}.webp`, import.meta.url))); assert.ok(mascotHtml().includes(`${m}.webp`)); }
});

test('the hello plays once, waits for its film, stops when the customer moves on, and stays small', async () => {
  const had = { Image: globalThis.Image, make: URL.createObjectURL, drop: URL.revokeObjectURL };
  let made = 0;
  let gone = 0;
  const el = { on: false, kids: [], append(i) { this.kids.push(i); i.at = this; }, classList: { add: () => { el.on = true; }, remove: () => { el.on = false; } } };
  globalThis.Image = class { decode() { return Promise.resolve(); } closest() { return this.at; } remove() { el.kids = el.kids.filter((k) => k !== this); } };
  URL.createObjectURL = () => `blob:${made += 1}`;
  URL.revokeObjectURL = () => { gone += 1; };
  try {
    let start = true;
    const show = helloShow({ box: () => el, still: () => !start, load: async () => ({ film: 1 }) });
    show.play();
    assert.equal(made, 0, 'nothing to show before the film is here');
    await show.ready();
    await new Promise((r) => { setTimeout(r, 5); });
    assert.deepEqual([made, el.on, el.kids.length], [1, true, 1]);
    show.stop();
    assert.deepEqual([gone, el.on, el.kids.length], [1, false, 0]);
    const t0 = Date.now();
    assert.deepEqual([show.due(t0 + 59000), show.due(t0 + 61000)], [false, true], 'again after a minute');
    assert.deepEqual([show.busy(t0 + 5000), show.busy(t0 + 12000)], [true, false], 'the picture show waits for it');
    start = false;
    assert.equal(show.due(t0 + 61000), false, 'not while someone orders');
    show.play();
    assert.equal(made, 1, 'never on another screen');
    await helloShow({ box: () => el, still: () => false, load: async () => { throw new Error('offline'); } }).ready();
    assert.ok(HELLO > 5000 && statSync(new URL('../docs/pos/mascot/hello.webp', import.meta.url)).size < 1_000_000);
  } finally { globalThis.Image = had.Image; URL.createObjectURL = had.make; URL.revokeObjectURL = had.drop; }
});

test('the three pictures that the LINE messages load keep their place and name', () => {
  for (const m of MOODS) assert.ok(statSync(new URL(`../docs/pos/mascot/line-${m}.png`, import.meta.url)).size > 1000);
});
