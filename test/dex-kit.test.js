import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCardText, parseTyped, rankSets, sameNumber, imageUrl, cardKey, keyParts, binderPages, dexMap, progress, cleanCard, mergeCards, genOf } from '../docs/js/dex-kit.js';

test('reads the card number and set code from OCR text', () => {
  assert.deepEqual(parseCardText('G SV2a 025/165 C'), { number: 25, total: 165, codes: ['SV2a'] });
  assert.deepEqual(parseCardText('illus. Naoyo Kimura\nG SV2a  O25 / l65  C'), { number: 25, total: 165, codes: ['SV2a'] });
  assert.equal(parseCardText('201/165').number, 201);
  assert.deepEqual(parseCardText('nothing here'), { number: null, total: null, codes: [] });
  assert.deepEqual(parseCardText('F S12a 123/172').codes, ['S12a']);
});

test('typed searches', () => {
  assert.deepEqual(parseTyped('025/165'), { number: 25, total: 165, codes: [] });
  assert.deepEqual(parseTyped('25 165'), { number: 25, total: 165, codes: [] });
  assert.deepEqual(parseTyped('SV2a 25'), { number: 25, total: null, codes: ['SV2a'] });
  assert.equal(parseTyped('Pikachu'), null);
  assert.equal(parseTyped('พิคาชู'), null);
});

test('ranks sets: a printed set code first, then sets of that size', () => {
  const sets = [
    { id: 'SV1S', cardCount: { official: 78, total: 78 } },
    { id: 'SV2a', cardCount: { official: 165, total: 207 } },
    { id: 'OTHER', cardCount: { official: 165, total: 170 } },
    { id: 'BIG', cardCount: { official: 100, total: 165 } },
  ];
  assert.deepEqual(rankSets(sets, { number: 25, total: 165, codes: ['sv2a'] }).map((s) => s.id), ['SV2a', 'OTHER', 'BIG']);
  assert.deepEqual(rankSets(sets, { number: 180, total: 165, codes: [] }).map((s) => s.id), ['SV2a']);
  assert.deepEqual(rankSets(sets, { number: 5, total: null, codes: ['SV1S'] }).map((s) => s.id)[0], 'SV1S');
});

test('card numbers, keys and pictures', () => {
  assert.ok(sameNumber('025', 25));
  assert.ok(!sameNumber('125', 25));
  assert.ok(sameNumber('0', 0));
  assert.equal(imageUrl('https://assets.tcgdex.net/ja/SV/SV2a/025'), 'https://assets.tcgdex.net/ja/SV/SV2a/025/low.webp');
  assert.equal(imageUrl('https://evil.example/x'), '');
  assert.equal(cardKey('th', 'SV2a-025'), 'th:SV2a-025');
  assert.deepEqual(keyParts('th:SV2a-025'), { lang: 'th', id: 'SV2a-025' });
});

test('binder pages and the Pokédex', () => {
  const cards = Array.from({ length: 10 }, (_, i) => ({ key: `ja:X-${i}`, dex: [i + 1], addedAt: `2026-12-${String(10 + i).padStart(2, '0')}`, set: 'X', localId: String(i) }));
  const pages = binderPages(cards);
  assert.equal(pages.length, 2);
  assert.equal(pages[0].length, 9);
  assert.equal(pages[0][0].key, 'ja:X-9'); // newest first
  assert.equal(binderPages(cards, { order: 'dex' })[0][0].dex[0], 1);
  assert.deepEqual(binderPages([]), [[]]);
  const m = dexMap([...cards, { key: 'th:Y-1', dex: [1, 2000] }]);
  assert.equal(m.get(1).length, 2);
  assert.ok(!m.has(2000));
  const p = progress(cards);
  assert.equal(p.have, 10);
  assert.equal(p.byGen[0].have, 10);
  assert.equal(p.byGen[0].of, 151);
  assert.equal(genOf(152), 2);
  assert.equal(genOf(1025), 9);
});

test('cleans saved cards and merges two collections', () => {
  const c = cleanCard({ key: 'th:SV2a-025', name: 'พิคาชู', dex: [25, '26', 9999], image: 'https://assets.tcgdex.net/ja/SV/SV2a/025', qty: 0 });
  assert.deepEqual(c.dex, [25, 26]);
  assert.equal(c.qty, 1);
  assert.equal(cleanCard({ key: 'en:sv1-1', image: 'javascript:alert(1)' }).image, '');
  assert.throws(() => cleanCard({ key: 'xx:<b>' }));
  const merged = mergeCards([{ key: 'a', qty: 2, addedAt: '2026-12-01' }], [{ key: 'a', qty: 1, addedAt: '2026-12-02' }, { key: 'b', qty: 1, addedAt: '2026-12-03' }]);
  assert.equal(merged.length, 2);
  assert.equal(merged.find((x) => x.key === 'a').qty, 2);
  assert.equal(merged.find((x) => x.key === 'a').addedAt, '2026-12-01');
});
