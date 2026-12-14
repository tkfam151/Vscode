import test from 'node:test';
import assert from 'node:assert/strict';
import { WORDS, QUESTIONS, rng, pickWords, pickQuestions, plain, isRight, isClose, distance, hintFor, nextHint, guessPoints, drawerPoints, quizPoints, ranked, placeName, applyInk } from '../docs/js/party-kit.js';

test('party: every quiz question has four different answers', () => {
  for (const [kind, qs] of Object.entries(QUESTIONS)) {
    assert.ok(qs.length >= 10, kind);
    for (const [q, ...a] of qs) {
      assert.ok(q.length > 5, q);
      assert.equal(a.length, 4, q);
      assert.equal(new Set(a).size, 4, q);
    }
  }
  for (const [kind, ws] of Object.entries(WORDS)) assert.equal(new Set(ws).size, ws.length, kind);
});

test('party: picking words and questions', () => {
  const r = rng(7);
  const three = pickWords(3, ['christmas'], [], r);
  assert.equal(three.length, 3);
  assert.equal(new Set(three).size, 3);
  assert.ok(three.every((w) => WORDS.christmas.includes(w)));
  const used = WORDS.birthday.slice(0, -2);
  assert.deepEqual(pickWords(2, ['birthday'], used, r).sort(), WORDS.birthday.slice(-2).sort());
  assert.equal(pickWords(3, ['birthday'], WORDS.birthday, r).length, 3); // all used: start again
  const qs = pickQuestions(8, ['maths', 'history'], rng(3));
  assert.equal(qs.length, 8);
  for (const q of qs) {
    assert.ok(['maths', 'history'].includes(q.k));
    const src = QUESTIONS[q.k].find((x) => x[0] === q.q);
    assert.equal(q.opts[q.right], src[1]);
  }
});

test('party: guesses', () => {
  assert.equal(plain('  The Candy-Cane! '), 'candy cane');
  assert.ok(isRight('candy cane', 'candy cane'));
  assert.ok(isRight('Candycane', 'candy cane'));
  assert.ok(isRight('a snowman', 'snowman'));
  assert.ok(isRight('snowmen', 'snowman') === false);
  assert.ok(isRight('balloons', 'balloon'));
  assert.ok(isRight('Piñata', 'pinata'));
  assert.ok(!isRight('', 'cat'));
  assert.ok(!isRight('dog', 'cat'));
  assert.ok(isRight('birthday cakes', 'birthday cake'));
  assert.ok(isRight('boxes', 'box'));
  assert.ok(isRight('gift', 'gifts'));
  assert.equal(distance('kitten', 'sitting'), 3);
  assert.ok(isClose('snowmen', 'snowman'));
  assert.ok(isClose('reindear', 'reindeer'));
  assert.ok(isClose('gingerbredman', 'gingerbread man'));
  assert.ok(!isClose('snowman', 'snowman'));
  assert.ok(!isClose('ca', 'cat'));
  assert.ok(!isClose('tree', 'star'));
});

test('party: hints give letters away', () => {
  assert.equal(hintFor('candy cane'), '_ _ _ _ _   _ _ _ _');
  assert.equal(hintFor('cat', [0]), 'C _ _');
  assert.equal(hintFor('tuk tuk', [4]), '_ _ _   T _ _');
  assert.equal(nextHint('elf', []), -1);
  const i = nextHint('snowman', [0], rng(2));
  assert.ok(i > 0 && i < 7);
});

test('party: points and places', () => {
  assert.equal(guessPoints(60000, 60000), 300);
  assert.equal(guessPoints(0, 60000), 100);
  assert.equal(guessPoints(30000, 60000), 200);
  assert.equal(drawerPoints(3), 150);
  assert.equal(drawerPoints(20), 300);
  assert.equal(quizPoints(true, 0, 20000), 1000);
  assert.equal(quizPoints(true, 20000, 20000), 500);
  assert.equal(quizPoints(false, 100, 20000), 0);
  const r = ranked([{ n: 'A', s: 5 }, { n: 'B', s: 9 }, { n: 'C', s: 5 }, { n: 'D', s: 1 }]);
  assert.deepEqual(r.map((p) => [p.n, p.place]), [['B', 1], ['A', 2], ['C', 2], ['D', 4]]);
  assert.equal(placeName(2), '2nd');
  assert.equal(placeName(11), '11th');
});

test('party: drawing strokes', () => {
  const s = applyInk([], [['s', 1, 2, 10, 20], ['p', 30, 40, 5000, -5], ['s', 99, 0, 1, 1], ['s', 0, 0, 1, 1]]);
  assert.deepEqual(s, [{ c: 1, w: 2, p: [10, 20, 30, 40, 1000, 0] }, { c: 0, w: 0, p: [1, 1] }]);
  applyInk(s, [['u']]);
  assert.equal(s.length, 1);
  applyInk(s, [['c'], ['p', 1, 1]]);
  assert.deepEqual(s, []);
  applyInk(s, 'nonsense');
  assert.deepEqual(s, []);
});
