// 📇 classcode.net/pokemondex: the pure parts (no DOM, no network), tested in test/dex-kit.test.js.
// Card data comes from TCGdex (api.tcgdex.net), which has Thai, Japanese and English cards.

export const API = 'https://api.tcgdex.net/v2';
export const LANGS = [
  ['th', 'ไทย'],
  ['ja', '日本語'],
  ['en', 'English'],
];
export const DEX_MAX = 1025;
// National Pokédex number ranges of each generation
export const GENS = [
  [1, 1, 151], [2, 152, 251], [3, 252, 386], [4, 387, 493], [5, 494, 649],
  [6, 650, 721], [7, 722, 809], [8, 810, 905], [9, 906, 1025],
];
export const genOf = (n) => (GENS.find(([, a, b]) => n >= a && n <= b) || [0])[0];

// OCR often reads these letters where digits are printed
const DIGITISH = { O: '0', o: '0', D: '0', Q: '0', I: '1', l: '1', i: '1', '|': '1', '!': '1', Z: '2', z: '2', S: '5', s: '5', B: '8', g: '9', G: '6' };
const fixDigits = (s) => s.replace(/[OoDQIli|!ZzSsBgG]/g, (c) => DIGITISH[c]);

/**
 * What OCR read from the bottom strip of a card -> the card's number, the set size and any set codes.
 * "G SV2a 025/165 C" -> { number: 25, total: 165, codes: ['SV2a'] }
 */
export function parseCardText(text) {
  const raw = String(text || '');
  let number = null, total = null;
  // a number over a set size: 025/165, 25 / 165, O25/l65 (letters OCR mistook for digits)
  for (const m of raw.matchAll(/([0-9OoDQIli|!ZzSsBgG]{1,3})\s*[/⁄∕\\]\s*([0-9OoDQIli|!ZzSsBgG]{2,3})/g)) {
    const a = Number(fixDigits(m[1])), b = Number(fixDigits(m[2]));
    if (Number.isFinite(a) && Number.isFinite(b) && a > 0 && b >= 10 && b <= 400 && a <= 999) { number = a; total = b; break; }
  }
  // set codes printed next to the regulation mark: SV2a, S12a, SM10b, SV-P, CS4a ...
  const codes = [];
  for (const m of raw.matchAll(/\b((?:SV|SM|S|XY|BW|CS|SC|SCD|M)[0-9][0-9A-Za-z.]{0,4}|(?:SV|S|SM)-?P)\b/g)) {
    const c = m[1];
    if (!codes.some((x) => x.toLowerCase() === c.toLowerCase())) codes.push(c);
  }
  return { number, total, codes };
}

/** Typed search: "025/165" or "25 165" or "SV2a 25" -> a parse; a name -> null */
export function parseTyped(q) {
  const s = String(q || '').trim();
  const byNum = parseCardText(s.replace(/^(\d{1,3})\s+(\d{2,3})$/, '$1/$2'));
  if (byNum.number) return byNum;
  const m = /^([A-Za-z]{1,3}[0-9][0-9A-Za-z.]{0,4})[\s-]+(\d{1,3})$/.exec(s);
  if (m) return { number: Number(m[2]), total: null, codes: [m[1]] };
  return null;
}

const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();

/**
 * Which sets a scanned card could be from, most likely first.
 * sets: [{ id, name, cardCount: { official, total } }]. At most `max` sets.
 */
export function rankSets(sets, { number, total, codes = [] }, max = 8) {
  const scored = [];
  for (const s of sets || []) {
    const off = s.cardCount?.official || 0, all = s.cardCount?.total || 0;
    let score = 0;
    if (codes.some((c) => same(c, s.id))) score += 100;
    if (total && off === total) score += 20;
    else if (total && all === total) score += 8;
    if (number && all && number > all) score -= 50; // the set isn't that big
    if (!total && !codes.length) score += 1;
    if (score > 0) scored.push([score, s]);
  }
  return scored.sort((a, b) => b[0] - a[0]).slice(0, max).map(([, s]) => s);
}

/** "025" and 25 are the same card number */
export const sameNumber = (localId, n) => {
  const a = String(localId || '').replace(/^0+(?=\d)/, '');
  return a === String(n);
};

/** a card's picture; TCGdex has no pictures for some Thai cards, so the caller passes another */
// JPG works on every phone (WebP is off in some iPhone settings, such as Lockdown Mode)
export const imageUrl = (image, size = 'low', ext = 'jpg') => (image && /^https:\/\/assets\.tcgdex\.net\//.test(image) ? `${image}/${size}.${ext}` : '');

/** the key a saved card is stored under: language + TCGdex card id, e.g. "th:SV2a-025" */
export const cardKey = (lang, id) => `${lang}:${id}`;
export const keyParts = (key) => {
  const i = String(key).indexOf(':');
  return { lang: key.slice(0, i), id: key.slice(i + 1) };
};

/** saved cards -> binder pages of `per` pockets (newest first, or by set and number) */
export function binderPages(cards, { per = 9, order = 'new' } = {}) {
  const list = [...(cards || [])];
  if (order === 'set') list.sort((a, b) => String(a.set).localeCompare(String(b.set)) || (parseInt(a.localId, 10) || 0) - (parseInt(b.localId, 10) || 0));
  else if (order === 'dex') list.sort((a, b) => ((a.dex || [])[0] || 99999) - ((b.dex || [])[0] || 99999));
  else list.sort((a, b) => String(b.addedAt || '').localeCompare(String(a.addedAt || '')));
  const pages = [];
  for (let i = 0; i < list.length; i += per) pages.push(list.slice(i, i + per));
  return pages.length ? pages : [[]];
}

/** Pokédex number -> the saved cards of that Pokémon */
export function dexMap(cards) {
  const m = new Map();
  for (const c of cards || []) for (const d of c.dex || []) {
    if (!Number.isInteger(d) || d < 1 || d > DEX_MAX) continue;
    if (!m.has(d)) m.set(d, []);
    m.get(d).push(c);
  }
  return m;
}

/** how many of each generation (or all) are caught */
export function progress(cards) {
  const m = dexMap(cards);
  const byGen = GENS.map(([g, a, b]) => {
    let have = 0;
    for (let n = a; n <= b; n++) if (m.has(n)) have++;
    return { gen: g, have, of: b - a + 1 };
  });
  return { have: m.size, of: DEX_MAX, byGen, copies: (cards || []).reduce((t, c) => t + (c.qty || 1), 0) };
}

/** a saved card, checked and trimmed (what goes to the database) */
export function cleanCard(c) {
  const dex = (Array.isArray(c?.dex) ? c.dex : []).map(Number).filter((d) => Number.isInteger(d) && d >= 1 && d <= DEX_MAX).slice(0, 4);
  const key = String(c?.key || '').slice(0, 80);
  if (!/^(th|ja|en):[\w.\-]{2,60}$/.test(key)) throw new Error('That card id doesn\'t look right');
  return {
    key,
    name: String(c?.name || '').slice(0, 80),
    set: String(c?.set || '').slice(0, 120),
    localId: String(c?.localId || '').slice(0, 20),
    dex,
    image: /^https:\/\/assets\.tcgdex\.net\/[\w./\-]{1,200}$/.test(c?.image || '') ? c.image : '',
    qty: Math.max(1, Math.min(999, Math.round(Number(c?.qty) || 1))),
    addedAt: c?.addedAt || new Date().toISOString(),
  };
}

/** two lists of saved cards (this phone's and the account's) -> one, keeping the bigger count */
export function mergeCards(a, b) {
  const m = new Map();
  for (const c of [...(a || []), ...(b || [])]) {
    const old = m.get(c.key);
    m.set(c.key, old ? { ...old, ...c, qty: Math.max(old.qty || 1, c.qty || 1), addedAt: old.addedAt < c.addedAt ? old.addedAt : c.addedAt } : c);
  }
  return [...m.values()];
}
