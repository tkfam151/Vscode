// 👥 classcode.net/pos: staff with a code each, the Admin tab's own code, and deleting what was made while testing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';

globalThis.crypto ??= webcrypto;
const box = new Map();
globalThis.localStorage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, String(v)), removeItem: (k) => box.delete(k) };
globalThis.sessionStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.dispatchEvent ??= () => true;
const { STARTER, checkCode, checkStaff, codeWait, dropOrders, dropPerson, hasCode, hasKeys, lastTaken, loadDays, loadOrders, loadTeam, putPerson, saveOrders, setCode, taken } = await import('../docs/pos/store.js');
const { toll } = await import('../docs/pos/team.js');
const { staffWords } = await import('../docs/pos/words.js');
const fresh = () => box.clear();

test('each member of staff has a code; the shared one still works; only a scrambled form is kept', async () => {
  fresh();
  assert.equal(hasKeys(), false);
  await setCode('1357');
  assert.ok(hasKeys());
  assert.deepEqual(await putPerson({ id: 'a', name: 'Nok', code: '2468' }), []);
  assert.deepEqual(await checkStaff('2468'), { id: 'a', name: 'Nok' });
  assert.deepEqual(await checkStaff('1357'), { id: '' });
  assert.equal(await checkStaff('0000'), null);
  assert.doesNotMatch([...box.values()].join().replace(/[0-9a-f]{32,}/g, ''), /2468|1357/);
  assert.deepEqual(loadTeam(), [{ id: 'a', name: 'Nok', star: 0, shares: false }]);
});

test('two people with the same digits: the star and a number tell them apart, and the first one is never locked out quietly', async () => {
  fresh();
  await putPerson({ id: 'a', name: 'Nok', code: '2468' });
  assert.deepEqual(await putPerson({ id: 'b', name: 'Ploy', code: '2468' }), [{ id: 'a', name: 'Nok', star: 1 }, { id: 'b', name: 'Ploy', star: 2 }]);
  for (let i = 0; i < 8; i++) assert.equal(await checkStaff('2468'), 'who'); // a question, not a wrong try
  assert.equal(codeWait(), 0);
  assert.equal((await checkStaff('2468', 1)).name, 'Nok');
  assert.equal((await checkStaff('2468', 2)).name, 'Ploy');
  assert.equal(await checkStaff('2468', 3), null);
  assert.deepEqual((await putPerson({ id: 'c', name: 'Mai', code: '2468' })).map((x) => x.star), [1, 2, 3]);
  dropPerson('b');
  assert.equal(await checkStaff('2468', 2), null);
  dropPerson('a');
  assert.equal((await checkStaff('2468')).name, 'Mai'); // alone again: no star needed
  assert.equal((await checkStaff('2468', 3)).name, 'Mai'); // and the star they learned still works
  assert.deepEqual((await putPerson({ id: 'd', name: 'Fah', code: '2468' })).map((x) => [x.name, x.star]), [['Mai', 3], ['Fah', 1]]);
  await putPerson({ id: 'd', name: 'Fah2' }); // a new name leaves the code alone
  assert.equal((await checkStaff('2468', 1)).name, 'Fah2');
});

test('five wrong tries and the pad waits a minute, with or without a shared code', async () => {
  for (const shared of [true, false]) {
    fresh();
    if (shared) await setCode('1357');
    await putPerson({ id: 'a', name: 'Nok', code: '2468' });
    for (let i = 0; i < 5; i++) assert.equal(await checkStaff('0000'), null);
    assert.ok(codeWait() > 50000, String(shared));
    assert.equal(await checkStaff('2468'), null);
  }
});

test('every code opens one thing only, and nobody can find a code out by setting new ones', async () => {
  fresh();
  await setCode('1357');
  await setCode('1111', 'admin');
  await setCode('2222', 'boss');
  await putPerson({ id: 'a', name: 'Nok', code: '2468' });
  for (const w of ['', 'admin', 'boss', 'person']) assert.equal(await taken(STARTER, w), 'used');
  assert.deepEqual([await taken('1357', 'person'), await taken('1111', 'person'), await taken('2222', 'person'), await taken('2468', 'person')], ['used', 'used', 'used', '']);
  assert.deepEqual([await taken('2468', ''), await taken('2468', 'admin'), await taken('2468', 'boss')], ['used', 'used', 'used']);
  assert.deepEqual([await taken('1357', ''), await taken('1111', 'boss'), await taken('2222', 'admin'), await taken('3333', 'boss')], ['', 'used', 'used', '']);
  assert.deepEqual([await checkStaff('1111'), await checkStaff('2222'), await checkCode('2468', 'admin'), await checkCode('2468', 'boss')], [null, null, false, false]);
  let said = '';
  for (let i = 0; i < 25 && said !== 'wait'; i++) said = await taken(String(5000 + i), 'person');
  assert.equal(said, 'wait');
});

test('the starting code is only for an Admin tab that has none', () => {
  fresh();
  assert.equal(hasCode('boss'), 'none');
  return setCode('2222', 'boss').then(async () => { assert.equal(hasCode('boss'), 'four'); assert.equal(await checkCode(STARTER, 'boss'), false); });
});

const day = new Date().toDateString();
const order = (n, more) => ({ n, day, key: `K${n}`, at: new Date().toISOString(), state: 'paid', total: 100, lines: [{ id: 'S01', qty: 1, en: 'x' }], ...more });
test('deleted orders are gone from the sums, and their numbers are never given out again', () => {
  fresh();
  const all = [order(3, { sent: 1 }), order(2), order(1, { state: 'test' })];
  saveOrders(all);
  const key = Object.keys(loadDays())[0];
  assert.equal(loadDays()[key].real.total, 200);
  const rest = dropOrders(all, ['K3', 'K1']);
  assert.deepEqual(rest.map((o) => o.n), [2]);
  assert.deepEqual([loadDays()[key].real.total, loadDays()[key].test.n, lastTaken(day)], [100, 0, 3]);
  dropOrders(rest, ['K2']);
  assert.deepEqual([loadOrders().length, Object.keys(loadDays()).length, lastTaken(day)], [0, 0, 3]);
});

test('before anything is deleted it says what is real, and what stays in Lumen POS', () => {
  const all = [order(4, { state: 'wait' }), order(3, { sent: 1 }), order(2), order(1, { state: 'test', sent: 1 })];
  assert.deepEqual(toll(all, { d: { real: { n: 2, total: 50 }, test: { n: 1 } } }, ['K4', 'K3', 'K2', 'K1'], ['d']), { n: 4, real: 3, sum: 200, sent: 1, tests: 1, unsent: 1, days: 1, daysReal: 2, daysSum: 50 });
  assert.equal(toll(all, {}, ['K1'], []).real, 0);
  for (const l of ['en', 'th']) { const w = staffWords(l); for (const k of ['wipeSent', 'wipeTests', 'wipeUnsent', 'teamStar', 'perNew']) for (const n of [1, 2]) assert.doesNotMatch(w[k](n), /undefined/); assert.doesNotMatch(w.wipeSure(1, 2) + w.wipeReal(1, 'x'), /undefined/); }
});
