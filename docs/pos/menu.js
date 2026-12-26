// 🍜 classcode.net/pos: the TEST ticket machine for Mendowa. The menu, the prices and the sums,
// kept apart from the screens so they can be tested (test/pos-test-page.test.js).
//
// These dishes and prices are SAMPLES, not Mendowa's real menu. Each dish has the same parts as
// a dish in Lumen POS (item ID, name, category, price in baht, and options: pick one, or "any"),
// so the real menu can take their place here.

const RAMEN = ['noodles', 'extras'];

export const CATEGORIES = [
  { id: 'ramen', en: 'Ramen', th: 'ราเมน', ja: 'ラーメン' },
  { id: 'sides', en: 'Sides', th: 'ของทานเล่น', ja: 'サイド' },
  { id: 'drinks', en: 'Drinks', th: 'เครื่องดื่ม', ja: 'ドリンク' },
];

export const ITEMS = [
  { id: 'S01', cat: 'ramen', price: 189, options: RAMEN, en: 'Tonkotsu Ramen', th: 'ราเมนทงคตสึ', ja: '豚骨ラーメン' },
  { id: 'S02', cat: 'ramen', price: 179, options: RAMEN, en: 'Shoyu Ramen', th: 'ราเมนโชยุ', ja: '醤油ラーメン' },
  { id: 'S03', cat: 'ramen', price: 189, options: RAMEN, en: 'Miso Ramen', th: 'ราเมนมิโซะ', ja: '味噌ラーメン' },
  { id: 'S04', cat: 'ramen', price: 199, options: RAMEN, en: 'Spicy Miso Ramen', th: 'ราเมนมิโซะเผ็ด', ja: '辛味噌ラーメン' },
  { id: 'S05', cat: 'ramen', price: 169, options: RAMEN, en: 'Shio Ramen', th: 'ราเมนชิโอะ', ja: '塩ラーメン' },
  { id: 'S06', cat: 'ramen', price: 209, options: RAMEN, en: 'Tsukemen', th: 'สึเคเมง', ja: 'つけ麺' },
  { id: 'S11', cat: 'sides', price: 89, en: 'Gyoza (5 pcs)', th: 'เกี๊ยวซ่า 5 ชิ้น', ja: '餃子 5個' },
  { id: 'S12', cat: 'sides', price: 99, en: 'Chicken Karaage', th: 'ไก่คาราอาเกะ', ja: '鶏の唐揚げ' },
  { id: 'S13', cat: 'sides', price: 99, en: 'Chashu Rice', th: 'ข้าวหน้าชาชู', ja: 'チャーシュー丼' },
  { id: 'S14', cat: 'sides', price: 59, en: 'Edamame', th: 'ถั่วแระญี่ปุ่น', ja: '枝豆' },
  { id: 'S21', cat: 'drinks', price: 39, en: 'Iced Green Tea', th: 'ชาเขียวเย็น', ja: '冷たい緑茶' },
  { id: 'S22', cat: 'drinks', price: 35, en: 'Cola', th: 'โคล่า', ja: 'コーラ' },
  { id: 'S23', cat: 'drinks', price: 20, en: 'Water', th: 'น้ำเปล่า', ja: '水' },
];

export const OPTIONS = {
  noodles: {
    many: false, en: 'Noodles', th: 'ความนุ่มของเส้น', ja: '麺のかたさ',
    choices: [
      { id: 'firm', add: 0, en: 'Firm', th: 'เส้นแข็ง', ja: 'かため' },
      { id: 'normal', add: 0, en: 'Normal', th: 'เส้นปกติ', ja: 'ふつう' },
      { id: 'soft', add: 0, en: 'Soft', th: 'เส้นนุ่ม', ja: 'やわらかめ' },
    ],
  },
  extras: {
    many: true, en: 'Extras', th: 'เพิ่มท็อปปิ้ง', ja: 'トッピング',
    choices: [
      { id: 'egg', add: 20, en: 'Egg', th: 'ไข่', ja: '味玉' },
      { id: 'chashu', add: 40, en: 'Chashu', th: 'หมูชาชู', ja: 'チャーシュー' },
      { id: 'nori', add: 15, en: 'Nori', th: 'สาหร่าย', ja: 'のり' },
      { id: 'refill', add: 25, en: 'Extra noodles', th: 'เพิ่มเส้น', ja: '替え玉' },
    ],
  },
};

export const itemById = (id) => ITEMS.find((i) => i.id === id);

/** What is picked when a dish is first opened: the middle choice of each "pick one" group. */
export const firstPicks = (item) =>
  (item.options || []).filter((g) => !OPTIONS[g].many).map((g) => `${g}.${OPTIONS[g].choices[Math.floor(OPTIONS[g].choices.length / 2)].id}`);

/** The picked choices of a dish, in menu order. Anything the dish doesn't offer is dropped. */
export const pickedChoices = (item, picks = []) =>
  (item.options || []).flatMap((g) => OPTIONS[g].choices.filter((c) => picks.includes(`${g}.${c.id}`)).map((c) => ({ ...c, group: g })));

/** Taps a choice: "pick one" groups swap, "any" groups switch on and off. */
export function togglePick(picks, group, id) {
  const key = `${group}.${id}`;
  if (OPTIONS[group].many) return picks.includes(key) ? picks.filter((p) => p !== key) : [...picks, key];
  return [...picks.filter((p) => !p.startsWith(`${group}.`)), key];
}

/** The price of one dish with its extras, in baht. */
export const unitPrice = (item, picks) => item.price + pickedChoices(item, picks).reduce((sum, c) => sum + c.add, 0);

export const cartCount = (cart) => cart.reduce((n, l) => n + l.qty, 0);
export const cartTotal = (cart) => cart.reduce((n, l) => n + l.qty * unitPrice(itemById(l.id), l.picks), 0);

/** Adds dishes to the order. The same dish with the same choices goes on the same line. */
export function addLine(cart, id, picks = [], qty = 1) {
  const key = lineKey({ id, picks });
  if (cart.some((l) => lineKey(l) === key)) return changeQty(cart, key, qty);
  return [...cart, { id, picks, qty: Math.min(qty, MAX_QTY) }];
}
export const MAX_QTY = 20;
export const lineKey = (l) => `${l.id}|${[...l.picks].sort().join(',')}`;
export const changeQty = (cart, key, by) =>
  cart.map((l) => (lineKey(l) === key ? { ...l, qty: Math.min(l.qty + by, MAX_QTY) } : l)).filter((l) => l.qty > 0);

/** The next ticket number on this device: starts again at 1 each day. */
export const nextNumber = (last, day) => (last && last.day === day ? (last.n % 999) + 1 : 1);

export const baht = (n) => `฿${n.toLocaleString('en-US')}`;

// ---- pictures: drawn here, seen from above ----

const spots = (list, draw) => list.map(([x, y, r = 0]) => `<g transform="translate(${x} ${y}) rotate(${r})">${draw}</g>`).join('');
const NOODLES = `<g fill="none" stroke-width="2.6" stroke-linecap="round" opacity=".95">${[0, 1, 2, 3, 4, 5, 6].map((i) =>
  `<path stroke="${i % 2 ? '#f0cf86' : '#e2b765'}" d="M${19 + i} ${50 + i * 5}c14 ${-13 + i} 22 ${11 - i} 38 ${1 - i}s26 ${-9 + i} 44 ${i - 1}"/>`).join('')}</g>`;
const CHASHU = '<ellipse rx="15" ry="12.5" fill="#a65f44"/><ellipse rx="12.6" ry="10.2" fill="#d99a7d"/><path d="M-9 1c2-8 15-9 16-2S-4 7-4 1s7-4 6 0" fill="none" stroke="#f6dccb" stroke-width="2.4" stroke-linecap="round"/>';
const EGG = '<ellipse rx="10.5" ry="8.6" fill="#fffdf6" stroke="#e2cfae" stroke-width=".9"/><circle cx="-1" r="5.4" fill="#f0921f"/><circle cx="-2.4" cy="-1.4" r="1.9" fill="#fac469"/>';
const NORI = '<rect x="-10" y="-13" width="20" height="26" rx="1.5" fill="#1d2b22"/><path d="M-6-13v26M0-13v26M6-13v26" stroke="#31463a" stroke-width=".8"/>';
const SPRING = '<circle r="2.7" fill="none" stroke="#5c9a3c" stroke-width="1.7"/>';
const NARUTO = '<circle r="8" fill="#fff" stroke="#e5dccf" stroke-width="1.4" stroke-dasharray="3.4 1.6"/><path d="M-3.4 1.6c-1-5.4 6-6.4 6.6-1.7S-1 4 -.6.6" fill="none" stroke="#e76f8f" stroke-width="2" stroke-linecap="round"/>';
const CORN = '<circle r="2.5" fill="#f8c933" stroke="#d9a31a" stroke-width=".6"/>';
const DROP = '<circle r="3.6" fill="#c2260f" opacity=".75"/>';
const SPRINGS = spots([[52, 34], [61, 30], [57, 39], [66, 37], [48, 41]], SPRING);

const vessel = (inside, fill) => `<circle cx="60" cy="60" r="57" fill="#12100e"/><circle cx="60" cy="60" r="53" fill="none" stroke="#b8935a" stroke-width="1.4"/><circle cx="60" cy="60" r="48.5" fill="${fill}"/>${inside}`;
const plate = (inside) => `<circle cx="60" cy="60" r="57" fill="#fbfaf7" stroke="#d6d0c5" stroke-width="1.5"/><circle cx="60" cy="60" r="44" fill="#f1ede5"/>${inside}`;
const glass = (fill, inside = '') => `<circle cx="60" cy="60" r="46" fill="#e9eef0" stroke="#c4ced2" stroke-width="1.5"/><circle cx="60" cy="60" r="40" fill="${fill}"/>${inside}`;
const ICE = spots([[47, 50, 14], [72, 58, -20], [54, 74, 38]], '<rect x="-10" y="-10" width="20" height="20" rx="4" fill="#fff" opacity=".45" stroke="#fff" stroke-width="1.2"/>');
const RICE = '<circle cx="60" cy="60" r="44" fill="#fffdf8"/><g fill="#eee6d6">' + [[34, 50], [44, 34], [84, 44], [88, 66], [70, 90], [40, 84], [30, 68], [60, 26]].map(([x, y], i) => `<ellipse cx="${x}" cy="${y}" rx="3.4" ry="1.6" transform="rotate(${i * 40} ${x} ${y})"/>`).join('') + '</g>';

const DRAWN = {
  S01: () => vessel(NOODLES + spots([[90, 40, 24]], NORI) + spots([[42, 80, -12], [62, 87, 8]], CHASHU) + spots([[85, 72, -30]], EGG) + SPRINGS, '#ecd9b4'),
  S02: () => vessel(NOODLES + spots([[30, 40, -24]], NORI) + spots([[78, 82, 14]], CHASHU) + spots([[44, 84]], NARUTO) + spots([[90, 58, 20]], EGG) + SPRINGS, '#9a5a28'),
  S03: () => vessel(NOODLES + spots([[40, 80, -8]], CHASHU) + spots([[84, 78, -14]], EGG) + spots([[80, 40], [87, 45], [82, 49], [90, 53], [76, 46], [86, 37], [74, 38]], CORN) + SPRINGS, '#d3a04f'),
  S04: () => vessel(NOODLES + spots([[32, 44], [88, 50], [66, 92], [92, 66], [36, 58], [78, 33]], DROP) + spots([[44, 82, -8]], CHASHU) + spots([[82, 78, 24]], EGG) + SPRINGS, '#cf5a26'),
  S05: () => vessel(NOODLES + spots([[90, 44, 20]], NORI) + spots([[40, 82]], NARUTO) + spots([[74, 84, 10]], CHASHU) + SPRINGS, '#f0e2ad'),
  S06: () => plate(`<g transform="translate(-9 -6)">${NOODLES}</g>` + spots([[42, 34, -10]], EGG)) + `<g transform="translate(58 58) scale(.5)">${vessel(spots([[44, 60]], CHASHU) + spots([[76, 54], [70, 72], [84, 68]], SPRING), '#7c421d')}</g>`,
  S11: () => plate(spots([[60, 28], [60, 43], [60, 58], [60, 73], [60, 88]], '<path d="M-27 5c3-15 51-15 54 0-9 5-45 5-54 0z" fill="#f3dcae" stroke="#c98d43" stroke-width="1.3"/><path d="M-22 3c9 4 35 4 44 0" stroke="#b06c26" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M-14-5v4M-5-7v4M5-7v4M14-5v4" stroke="#d9b477" stroke-width="1.3"/>')),
  S12: () => plate(spots([[44, 44, 10], [70, 40, 80], [38, 66, 150], [64, 66, 30], [54, 86, 200]], '<path d="M-13-4c1-9 12-12 19-7s9 13 3 18-15 5-19 1-4-6-3-12z" fill="#b8692a"/><path d="M-7-4c2-4 8-5 11-3M-3 5c4 2 8 0 9-3" stroke="#e09a4c" stroke-width="2.4" fill="none" stroke-linecap="round"/>') + '<path d="M80 84a15 15 0 0 1 16-22z" fill="#f7d94c" stroke="#fff6c4" stroke-width="2"/>'),
  S13: () => vessel(RICE + spots([[48, 52, -14], [70, 56, 12], [56, 74, 4]], CHASHU) + spots([[60, 60], [66, 68], [52, 63], [76, 72], [44, 66]], SPRING), '#fffdf8'),
  S14: () => plate(spots([[46, 40, 24], [72, 48, -34], [44, 64, -12], [70, 72, 30], [52, 86, 4]], '<path d="M-20 0c4-9 10-3 14-7 5 5 9-2 13 2 5-1 10 1 13 5-4 7-9 5-13 7-5 1-9 3-13 0-6 2-11-2-14-7z" fill="#79ab43" stroke="#527f28" stroke-width="1.2"/><g fill="#94c65b"><circle cx="-9" r="3.6"/><circle r="4"/><circle cx="9" r="3.6"/></g>')),
  S21: () => glass('#a9bd4e', ICE),
  S22: () => glass('#3a1a10', ICE),
  S23: () => glass('#cfe6ee', ICE),
};

export const picture = (id) => `<svg viewBox="0 0 120 120" aria-hidden="true" focusable="false">${DRAWN[id] ? DRAWN[id]() : ''}</svg>`;
