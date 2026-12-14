import test from 'node:test';
import assert from 'node:assert/strict';
import { letterFor, callName, remaining, drawNext, checkCard } from '../docs/js/bingo-kit.js';

test('bingo letters and calls', () => {
  assert.equal(letterFor(1), 'B');
  assert.equal(letterFor(15), 'B');
  assert.equal(letterFor(16), 'I');
  assert.equal(letterFor(45), 'N');
  assert.equal(letterFor(75), 'O');
  assert.equal(callName(42), 'N 42');
});

test('bingo draws every number once', () => {
  const called = [];
  for (let i = 0; i < 75; i++) called.push(drawNext(called));
  assert.equal(new Set(called).size, 75);
  assert.equal(drawNext(called), null);
  assert.deepEqual(remaining([1, 3]).slice(0, 3), [2, 4, 5]);
  assert.equal(drawNext([], () => 0.9999), 75);
});

test('bingo checks a card', () => {
  assert.deepEqual(checkCard('B5, I20 free 42', [5, 20, 42]), { ok: true, numbers: [5, 20, 42], missing: [], invalid: [] });
  const r = checkCard('5 20 99 cat', [5]);
  assert.equal(r.ok, false);
  assert.deepEqual(r.missing, [20]);
  assert.deepEqual(r.invalid, ['99', 'cat']);
  assert.equal(checkCard('', [1]).ok, false);
});

test('bingo cards come out the same for a set code', async () => {
  const { makeCards, cardWins } = await import('../docs/js/bingo-kit.js');
  const a = makeCards(4821, 40);
  assert.deepEqual(makeCards(4821, 3), a.slice(0, 3));
  assert.equal(new Set(a.map((c) => c.flat().join())).size, 40);
  for (const card of a) {
    card.forEach((col, c) => col.forEach((n, r) => (c === 2 && r === 2 ? assert.equal(n, 0) : assert.ok(n >= c * 15 + 1 && n <= c * 15 + 15))));
    assert.equal(new Set(card.flat()).size, 25);
  }
  const card = a[0];
  assert.deepEqual(cardWins(card, []).lines, []);
  assert.deepEqual(cardWins(card, card[0]).lines, ['Column B']);
  assert.deepEqual(cardWins(card, card.map((col) => col[2])).lines, ['Row 3']);
  assert.equal(cardWins(card, card.flat()).full, true);
});

test('bingo leaderboard', async () => {
  const { leaderboard } = await import('../docs/js/bingo-kit.js');
  assert.deepEqual(leaderboard([{ name: 'Mai' }, { name: 'Ben' }, { name: 'Mai' }, { name: ' ' }, { name: 'Ann' }]), [
    { name: 'Mai', wins: 2 },
    { name: 'Ann', wins: 1 },
    { name: 'Ben', wins: 1 },
  ]);
});
