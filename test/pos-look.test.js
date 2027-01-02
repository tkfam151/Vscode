// 🍜 classcode.net/pos: the look. Its pictures are there, staff tabs have a sign each, and words stay readable on the dark parts.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ICONS } from '../docs/pos/art.js';
import { masterHtml, MOODS } from '../docs/pos/mascot.js';

const at = (f) => new URL(`../docs/pos/${f}`, import.meta.url);
const read = (f) => fs.readFileSync(at(f), 'utf8');
const css = read('pos.css') + read('board.css');

test('every picture the styles and the page name is there, and small', () => {
  const used = new Set([...css.matchAll(/url\(([\w./-]+)\)/g)].map(([, f]) => f).concat('logo-light.png', 'mark-light.png'));
  assert.ok(used.has('flow.svg'));
  for (const f of used) assert.ok(fs.statSync(at(f)).size < 60000, f);
  assert.ok(MOODS.some((m) => masterHtml().includes(`mascot/${m}.webp`)));
});

test('every staff tab has a sign of its own, for who can’t read the words', () => {
  const src = read('staff.js');
  const tabs = new Set([...src.match(/const TABS = .*/)[0].matchAll(/'(\w+)'/g)].map(([, k]) => k).filter((k) => k !== 'staff'));
  const signs = Object.fromEntries([...src.match(/const TAB_ICON = \{(.*?)\}/)[1].matchAll(/(\w+): '(\w+)'/g)].map(([, k, v]) => [k, v]));
  assert.deepEqual([...tabs].filter((k) => !ICONS[signs[k]]), []);
  assert.equal(new Set(Object.values(signs)).size, tabs.size);
});

test('a sheet keeps dark words on white, also over the black staff door', () => {
  assert.match(css, /\.sheet, \.ask \{[^}]*background: #fff; color: var\(--ink\);/);
});
