import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { asksPlace, cleanSpot, cleanTables, clock, pickUp, placeHtml, placeKey, placeOf, startsAt } from '../docs/pos/place.js';
import { isLate } from '../docs/pos/wait.js';
import { noteOf } from '../docs/pos/asks.js';

const at = new Date(2027, 0, 2, 19, 23).getTime();
const S = (mode, spot = {}, tables = 12) => ({ mode, set: { tables }, spot: { table: null, soon: null, ...spot } });
const t = (k) => ({ pickIn: (n) => `in ${n}`, about: (n) => `about ${n}`, tableIs: (n) => `Table ${n}`, pickAt: (x) => `at ${x}` })[k] || k;

test('a table is asked for only when staff said how many there are, and a pick-up time only for takeaway', () => {
  for (const bad of [undefined, null, '', -1, 2.5, 61, 'x']) assert.equal(cleanTables(bad), 0);
  assert.equal(cleanTables(12), 12);
  assert.equal(asksPlace(S('dine_in', {}, 0)), false);
  assert.equal(asksPlace(S('dine_in')), true);
  assert.equal(asksPlace(S('dine_in', { table: 0 })), false, 'no table yet is an answer');
  assert.equal(asksPlace(S('takeout', { table: 3 })), true);
  assert.equal(asksPlace(S('takeout', { soon: 0 })), false);
  assert.deepEqual(cleanSpot({ table: 13, soon: 25 }, { tables: 12 }), { table: null, soon: null });
  assert.deepEqual(cleanSpot({ table: 12, soon: 40 }, { tables: 12 }), { table: 12, soon: 40 });
});
test('what goes with the order: the table, or the time in whole five minutes', () => {
  assert.deepEqual(placeOf(S('dine_in', { table: 5 }), at), { table: 5 });
  assert.deepEqual(placeOf(S('dine_in', { table: 0 }), at), {});
  assert.deepEqual(placeOf(S('takeout', { table: 5, soon: 0 }), at), {});
  assert.equal(clock(placeOf(S('takeout', { soon: 20 }), at).get), '19:45');
  assert.equal(clock(pickUp(60, at)), '20:25');
});
test('the question shows every table, and no time that comes before the food', () => {
  const html = placeHtml({ S: S('dine_in', { table: 2 }), t, both: t, wait: 8, now: at });
  assert.equal(html.match(/data-do="place"/g).length, 13);
  assert.match(html, /data-v="2" aria-pressed="true"/);
  const times = (wait) => [...placeHtml({ S: S('takeout'), t, both: t, wait, now: at }).matchAll(/data-v="(\d+)"/g)].map((x) => Number(x[1]));
  assert.deepEqual(times(8), [0, 20, 40, 60]);
  assert.deepEqual(times(25), [0, 40, 60]);
  assert.equal(placeKey({ S: S('dine_in'), t }), '');
  assert.match(placeKey({ S: S('dine_in', { table: 5 }), t }), /Table 5/);
});
test('the kitchen and Lumen POS get it, and an order for later is not late before its time', async () => {
  const src = readFileSync(new URL('../docs/pos/screens.js', import.meta.url), 'utf8');
  const { forScreens } = await import(`data:text/javascript,${encodeURIComponent(src.slice(src.indexOf('const HOURS'), src.indexOf('export function machineRoom')))}`);
  const lines = [{ id: 'S01', en: 'Ramen', qty: 1, signs: [] }, { id: 'S02', en: 'Tea', qty: 1, signs: [] }];
  const o = { n: 1, key: 'k', at: new Date(at).toISOString(), mode: 'takeout', state: 'paid', get: at + 40 * 60000, lines };
  const [x] = forScreens([o, { ...o, key: 'j', get: undefined, table: 5 }], at).reverse();
  assert.equal(x.get, o.get);
  assert.ok(noteOf(o, lines[0], 0).includes(`Pick up ${clock(o.get)}`) && !noteOf(o, lines[1], 1).includes('Pick up'));
  assert.ok(noteOf({ ...o, table: 5 }, lines[0], 0).includes('Table 5'));
  assert.equal(isLate(o, 12, at + 20 * 60000), false);
  assert.equal(isLate(o, 12, at + 41 * 60000), true);
  assert.equal(isLate({ ...o, get: undefined }, 12, at + 20 * 60000), true);
  assert.equal(startsAt(o, 12), o.get - 12 * 60000);
});
