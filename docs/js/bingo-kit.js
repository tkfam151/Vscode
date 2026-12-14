// 🎱 Number bingo (classcode.net/bingo): the pure parts, kept apart so they can be tested.
// Classic 75-ball bingo: B 1-15, I 16-30, N 31-45, G 46-60, O 61-75.

export const LETTERS = 'BINGO';
export const MAX = 75;

/** The column letter for a number: 42 -> 'N'. */
export const letterFor = (n) => LETTERS[Math.floor((n - 1) / 15)] || '';

/** How a call reads: 42 -> 'N 42'. */
export const callName = (n) => `${letterFor(n)} ${n}`;

/** The numbers not called yet, in order. */
export const remaining = (called) => {
  const done = new Set(called);
  const out = [];
  for (let n = 1; n <= MAX; n++) if (!done.has(n)) out.push(n);
  return out;
};

/** Draws the next number; null when all 75 are out. rand() is like Math.random(). */
export const drawNext = (called, rand = Math.random) => {
  const left = remaining(called);
  return left.length ? left[Math.min(left.length - 1, Math.floor(rand() * left.length))] : null;
};

/**
 * Checks a card someone says has won: the numbers typed (any separators; FREE and 0 are skipped).
 * Returns { ok, numbers, missing, invalid }: missing are numbers not called yet.
 */
export const checkCard = (text, called) => {
  const done = new Set(called);
  const numbers = [];
  const invalid = [];
  for (const word of String(text || '').split(/[^0-9a-z]+/i).filter(Boolean)) {
    if (/^free$/i.test(word) || word === '0') continue;
    const n = Number(word.replace(/^[bingo]/i, ''));
    if (Number.isInteger(n) && n >= 1 && n <= MAX && /^[bingo]?\d+$/i.test(word)) {
      if (!numbers.includes(n)) numbers.push(n);
    } else invalid.push(word);
  }
  const missing = numbers.filter((n) => !done.has(n));
  return { ok: numbers.length > 0 && !missing.length && !invalid.length, numbers, missing, invalid };
};

// 🎟 Printed cards. A set code (a number) makes the same cards every time, so a card's
// number and its set code are enough to check it against the numbers called.

/** A small seeded random number maker (mulberry32): the same seed gives the same numbers. */
export const seeded = (seed) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/** One card: 5 columns (B I N G O) of 5 numbers, top to bottom; the centre is 0 (FREE). */
const oneCard = (rand) =>
  [0, 1, 2, 3, 4].map((c) => {
    const pool = Array.from({ length: 15 }, (_, i) => c * 15 + i + 1);
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const col = pool.slice(0, 5).sort((a, b) => a - b);
    if (c === 2) col[2] = 0;
    return col;
  });

/** count different cards for a set code; card k (from 1) is always the same for the same code. */
export const makeCards = (seed, count) => {
  const rand = seeded(seed);
  const cards = [];
  const seen = new Set();
  while (cards.length < count) {
    const card = oneCard(rand);
    const key = card.flat().join(',');
    if (seen.has(key)) continue;
    seen.add(key);
    cards.push(card);
  }
  return cards;
};

/** The finished lines on a card: rows, columns and the two diagonals (FREE counts). */
export const cardWins = (card, called) => {
  const done = new Set(called);
  const hit = (c, r) => card[c][r] === 0 || done.has(card[c][r]);
  const lines = [];
  for (let r = 0; r < 5; r++) if ([0, 1, 2, 3, 4].every((c) => hit(c, r))) lines.push(`Row ${r + 1}`);
  for (let c = 0; c < 5; c++) if ([0, 1, 2, 3, 4].every((r) => hit(c, r))) lines.push(`Column ${LETTERS[c]}`);
  if ([0, 1, 2, 3, 4].every((i) => hit(i, i))) lines.push('Diagonal ↘');
  if ([0, 1, 2, 3, 4].every((i) => hit(i, 4 - i))) lines.push('Diagonal ↗');
  const full = card.every((col, c) => col.every((_, r) => hit(c, r)));
  return { lines, full };
};

/** The leaderboard: [{ name, wins }] from recorded wins [{ name }], most wins first, then A-Z. */
export const leaderboard = (wins) => {
  const by = new Map();
  for (const w of wins || []) {
    const name = String(w?.name || '').trim();
    if (name) by.set(name, (by.get(name) || 0) + 1);
  }
  return [...by].map(([name, n]) => ({ name, wins: n })).sort((a, b) => b.wins - a.wins || a.name.localeCompare(b.name));
};

/** How far a card is: { hits (numbers called on it), need (fewest numbers still needed for a line), lines, full }. */
export const cardProgress = (card, called) => {
  const done = new Set(called);
  const hit = (c, r) => card[c][r] === 0 || done.has(card[c][r]);
  let hits = 0;
  card.forEach((col, c) => col.forEach((n, r) => n && hit(c, r) && hits++));
  const paths = [];
  for (let i = 0; i < 5; i++) paths.push([0, 1, 2, 3, 4].map((c) => [c, i]), [0, 1, 2, 3, 4].map((r) => [i, r]));
  paths.push([0, 1, 2, 3, 4].map((i) => [i, i]), [0, 1, 2, 3, 4].map((i) => [i, 4 - i]));
  const need = Math.min(...paths.map((p) => p.filter(([c, r]) => !hit(c, r)).length));
  const { lines, full } = cardWins(card, called);
  return { hits, need, lines: lines.length, full };
};

/** The automatic leaderboard: rows [{ name, card, hits, need, lines, full }] ranked full house first,
 *  then most lines, then fewest numbers to go, then most numbers marked, then name A-Z. */
export const standings = (rows) =>
  [...rows].sort((a, b) => Number(b.full) - Number(a.full) || b.lines - a.lines || a.need - b.need || b.hits - a.hits || String(a.name).localeCompare(String(b.name)) || a.card - b.card);

/** One short line for a row of the automatic leaderboard. */
export const standingText = (p) => (p.full ? '🏆 Full house' : p.lines ? `🏆 BINGO${p.lines > 1 ? ` ×${p.lines}` : ''}` : `${p.need} to go`);
