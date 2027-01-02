// The shop from above (docs/pos/map.js): what is kept of it, and what customers can pick.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_TABLES, ROOM, cleanMap, cleanName, clashing, freeSpot, fromCount, mapHtml, nextName, tablesOf } from '../docs/pos/map.js';
import { asksPlace, cleanSpot, placeHtml, placeMark, placeOf } from '../docs/pos/place.js';

const table = (name, x = 0, y = 0, more = {}) => ({ kind: 'box', w: 3, h: 3, x, y, name, ...more });
const t = (k) => (k === 'tableIs' ? (n) => `Table ${n}` : k);

test('a map keeps only what belongs on it, inside the room, with no name twice', () => {
  assert.equal(cleanMap(null), null);
  assert.equal(cleanMap({ tables: 'x' }), null);
  assert.equal(cleanMap({ tables: [], marks: [] }), null);
  const map = cleanMap({ tables: [table('7'), table('a2', 99, -4), table('A2'), table(''), table('0'), table('8', 1, 1, { kind: 'constructor' }), table('<b>9</b>', 'x', null, { w: 1e9 })], marks: [{ kind: 'door', x: 3, y: 0, w: 3, h: 1 }, { kind: 'bomb' }] });
  assert.deepEqual(map.tables.map((x) => x.name), ['7', 'a2', 'b9b']);
  for (const o of [...map.tables, ...map.marks]) assert.ok(o.x >= 0 && o.y >= 0 && o.x + o.w <= ROOM.w && o.y + o.h <= ROOM.h, o.name);
  assert.deepEqual(map.marks.map((m) => m.kind), ['door']);
  assert.deepEqual(cleanMap(JSON.parse(JSON.stringify(map))), map, 'the same after it is kept and read');
  assert.equal(cleanName('  โต๊ะ  1 '), 'โต๊ะ 1');
});

test('new tables never stand on each other, up to a full shop', () => {
  const map = fromCount(MAX_TABLES);
  assert.ok(map.tables.length >= 40);
  for (const x of map.tables) assert.equal(clashing(map, x), false);
  assert.equal(nextName(map), String(map.tables.length + 1));
  const wall = { tables: [table('1', 0, 0, { w: ROOM.w, h: ROOM.h })], marks: [] };
  assert.equal(freeSpot(wall, 3, 3), null);
});

test('with a map customers pick a table on it; without one the plain numbers stay', () => {
  assert.deepEqual(tablesOf({ tables: 3, map: null }), [1, 2, 3]);
  const set = { tables: 3, map: cleanMap({ tables: [table('7'), table('A2', 5, 5)], marks: [{ kind: 'here', x: 9, y: 9 }] }) };
  assert.deepEqual(tablesOf(set), ['7', 'A2']);
  assert.deepEqual(tablesOf({ tables: 3, map: cleanMap({ tables: [], marks: [{ kind: 'door' }] }) }), [1, 2, 3], 'only a door is no map to pick from');
  const S = { mode: 'dine_in', set, spot: cleanSpot({ table: 'A2' }, set) };
  assert.deepEqual(placeOf(S), { table: 'A2' });
  assert.equal(asksPlace(S), false);
  assert.equal(asksPlace({ ...S, spot: { table: 2 } }), true, 'a table that is gone is asked again');
  assert.equal(asksPlace({ ...S, spot: { table: 0 } }), false);
  const html = placeHtml({ S, t, both: t, wait: 8 });
  assert.equal(html.match(/class="desk /g).length, 2);
  assert.match(html, /data-v="A2"[^>]*aria-pressed="true"/);
  assert.match(mapHtml({ map: set.map, on: '', t }), /mk_here/);
  assert.match(placeMark({ table: 'A2' }), />A2</);
  assert.doesNotMatch(placeMark({ table: '<img src=x>' }), /<img/);
});

test('the customer sees only the part of the room that is used', async () => {
  const { viewOf } = await import('../docs/pos/map.js');
  for (const map of [fromCount(1), fromCount(8), fromCount(40), { tables: [table('1', 0, 0), table('2', 29, 17)], marks: [] }]) {
    const v = viewOf(map);
    for (const o of map.tables) assert.ok(o.x >= v.x && o.y >= v.y && o.x + o.w <= v.x + v.w && o.y + o.h <= v.y + v.h);
    assert.ok(v.w / v.h > 1.29 && v.w / v.h < 2.61, `${v.w / v.h}`);
  }
  assert.ok(viewOf(fromCount(1)).w < ROOM.w / 2);
});
