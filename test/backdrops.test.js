import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { BACKDROPS, CLASS_COLOURS, lookFor, lookOf, lookStyle } from '../docs/js/backdrops.js';
import { contrast, hexToRgb } from '../docs/js/lab-kit.js';

const classes = (n) => Array.from({ length: n }, (_, i) => ({ id: `class-${i}` }));

test('every backdrop has its picture, and every colour is dark enough for white text', () => {
  for (const [id, name, colour] of BACKDROPS) {
    assert.match(id, /^[a-z]{2,20}$/); // what the database accepts
    assert.ok(name);
    if (!colour) continue;
    assert.ok(contrast(hexToRgb(colour), [255, 255, 255]) >= 4.5, id);
    const svg = fs.readFileSync(new URL(`../docs/backdrops/${id}.svg`, import.meta.url), 'utf8');
    assert.ok(svg.startsWith('<svg') && !/<script|https?:\/\/(?!www\.w3\.org)/.test(svg), id);
  }
  for (const c of CLASS_COLOURS) assert.ok(contrast(hexToRgb(c), [255, 255, 255]) >= 4.5, c);
});

test('classes without a choice each get a different backdrop, the same one every time', () => {
  const list = classes(12);
  const looks = lookFor(list);
  assert.equal(new Set([...looks.values()].map((l) => l.id)).size, 12);
  const again = lookFor([...list].reverse());
  for (const c of list) assert.equal(again.get(c.id).id, looks.get(c.id).id);
  assert.equal(lookFor(classes(40)).size, 40);
});

test("the teacher's choice wins, and an unknown one falls back", () => {
  const looks = lookFor([{ id: 'a', backdrop: 'orchid' }, { id: 'b', backdrop: 'orchid' }, { id: 'c', backdrop: 'gone' }, { id: 'd' }]);
  assert.equal(looks.get('a').id, 'orchid');
  assert.equal(looks.get('b').id, 'orchid');
  for (const id of ['c', 'd']) assert.ok(looks.get(id).picture && looks.get(id).id !== 'orchid');
});

test('the simple backdrop is a flat colour with no picture', () => {
  const look = lookOf('code', 'x');
  assert.equal(look.picture, null);
  assert.ok(CLASS_COLOURS.includes(look.colour));
  assert.equal(lookStyle(look), `--cls:${look.colour}`);
  assert.match(lookStyle(lookOf('tide')), /--bd:url\("backdrops\/tide\.svg"\)/);
});
