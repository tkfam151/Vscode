import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { MOODS, mascotHtml, mood } from '../docs/pos/mascot.js';

test('the face changes every hour by Bangkok time: 1 sleepy, 2 excited, 3 proud, and so on', () => {
  const at = (h, m = 0) => mood(new Date(Date.UTC(2027, 0, 1, h - 7, m)));
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((h) => at(h)), ['sleepy', 'excited', 'proud', 'sleepy', 'excited', 'proud']);
  assert.deepEqual([0, 12, 13, 23, 24].map((h) => at(h, 59)), ['proud', 'proud', 'sleepy', 'excited', 'proud']);
  for (const m of MOODS) { assert.ok(existsSync(new URL(`../docs/pos/mascot/${m}.webp`, import.meta.url))); assert.ok(mascotHtml().includes(`${m}.webp`)); }
});
