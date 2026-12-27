// 🍜 classcode.net/pos: the TEST ticket machine for Mendowa. The menu, the prices and the sums,
// kept apart from the screens so they can be tested (test/pos-test-page.test.js).
//
// These dishes and prices are SAMPLES, not Mendowa's real menu. Staff change them on the page
// (Staff button); their changes are kept on that device. Each dish has the same parts as a dish in
// Lumen POS: item ID, name, category, price in baht, and options (pick one, or "any").

/** The dish types a new menu starts with. Staff add, rename, move, hide and remove them (the tabs customers see). */
export const CATEGORIES = [
  { id: 'ramen', en: 'Ramen', th: 'ราเมน', ja: 'ラーメン' },
  { id: 'sides', en: 'Sides', th: 'ของทานเล่น', ja: 'サイド' },
  { id: 'drinks', en: 'Drinks', th: 'เครื่องดื่ม', ja: 'ドリンク' },
];

export const NOODLES = [
  { id: 'firm', en: 'Firm', th: 'เส้นแข็ง', ja: 'かため' },
  { id: 'normal', en: 'Normal', th: 'เส้นปกติ', ja: 'ふつう' },
  { id: 'soft', en: 'Soft', th: 'เส้นนุ่ม', ja: 'やわらかめ' },
];

const ramen = { cat: 'ramen', noodles: true, extras: true };
export const SAMPLE = {
  items: [
    { id: 'S01', ...ramen, star: true, price: 189, en: 'Tonkotsu Ramen', th: 'ราเมนทงคตสึ', ja: '豚骨ラーメン' },
    { id: 'S02', ...ramen, price: 179, en: 'Shoyu Ramen', th: 'ราเมนโชยุ', ja: '醤油ラーメン' },
    { id: 'S03', ...ramen, price: 189, en: 'Miso Ramen', th: 'ราเมนมิโซะ', ja: '味噌ラーメン' },
    { id: 'S04', ...ramen, star: true, price: 199, en: 'Spicy Miso Ramen', th: 'ราเมนมิโซะเผ็ด', ja: '辛味噌ラーメン' },
    { id: 'S05', ...ramen, price: 169, en: 'Shio Ramen', th: 'ราเมนชิโอะ', ja: '塩ラーメン' },
    { id: 'S06', ...ramen, price: 209, en: 'Tsukemen', th: 'สึเคเมง', ja: 'つけ麺' },
    { id: 'S11', cat: 'sides', price: 89, en: 'Gyoza (5 pcs)', th: 'เกี๊ยวซ่า 5 ชิ้น', ja: '餃子 5個' },
    { id: 'S12', cat: 'sides', price: 99, en: 'Chicken Karaage', th: 'ไก่คาราอาเกะ', ja: '鶏の唐揚げ' },
    { id: 'S13', cat: 'sides', price: 99, en: 'Chashu Rice', th: 'ข้าวหน้าชาชู', ja: 'チャーシュー丼' },
    { id: 'S14', cat: 'sides', price: 59, en: 'Edamame', th: 'ถั่วแระญี่ปุ่น', ja: '枝豆' },
    { id: 'S21', cat: 'drinks', price: 39, en: 'Iced Green Tea', th: 'ชาเขียวเย็น', ja: '冷たい緑茶' },
    { id: 'S22', cat: 'drinks', price: 35, en: 'Cola', th: 'โคล่า', ja: 'コーラ' },
    { id: 'S23', cat: 'drinks', price: 20, en: 'Water', th: 'น้ำเปล่า', ja: '水' },
  ],
  extras: [
    { id: 'egg', price: 20, en: 'Egg', th: 'ไข่', ja: '味玉' },
    { id: 'chashu', price: 40, en: 'Chashu', th: 'หมูชาชู', ja: 'チャーシュー' },
    { id: 'nori', price: 15, en: 'Nori', th: 'สาหร่าย', ja: 'のり' },
    { id: 'refill', price: 25, en: 'Extra noodles', th: 'เพิ่มเส้น', ja: '替え玉' },
  ],
};

export const MAX_TYPES = 8;
export const MAX_QTY = 20; // on one ticket
export const MAX_PRICE = 99999;
/** The ready-made pictures staff can pick, by file name in food/. Each sample dish starts with its own. */
export const PICS = [...SAMPLE.items, ...SAMPLE.extras].map((x) => x.id);
// a menu kept from before the pictures has none written down: a sample dish that still has its name gets its own
const itsPic = (raw, en) => (typeof raw.pic === 'string' ? (PICS.includes(raw.pic) ? raw.pic : '') : [...SAMPLE.items, ...SAMPLE.extras].some((x) => x.id === raw.id && x.en === en) ? raw.id : '');
const PHOTO = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const text = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, 60) : '');

/** How many portions are left: null is no limit, which is how every dish starts. */
export const portions = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Math.min(999, Math.max(0, Math.floor(Number(v)))));

/** One dish or extra as staff typed it, or as it comes from a saved copy: only known parts, safe values. null = unusable. */
export function clean(raw, kind, cats = CATEGORIES) {
  const id = typeof raw?.id === 'string' && /^[\w-]{1,24}$/.test(raw.id) ? raw.id : '';
  const en = text(raw?.en) || text(raw?.th) || text(raw?.ja);
  const price = Math.round(Number(raw?.price));
  if (!id || !en || !(price >= 0 && price <= MAX_PRICE) || raw.price === '' || raw.price === null) return null;
  const out = { id, price, en, th: text(raw.th), ja: text(raw.ja), off: raw.off === true, pic: itsPic(raw, en),
    photo: typeof raw.photo === 'string' && raw.photo.length < 400000 && PHOTO.test(raw.photo) ? raw.photo : '' };
  if (kind === 'extra') return out;
  if (!cats.some((c) => c.id === raw.cat)) return null;
  return { ...out, cat: raw.cat, noodles: raw.noodles === true, extras: raw.extras === true, star: raw.star === true, left: portions(raw.left) };
}

/** One dish type: its names, and whether customers see it. */
export function cleanType(raw) {
  const id = typeof raw?.id === 'string' && /^[\w-]{1,24}$/.test(raw.id) ? raw.id : '';
  const en = text(raw?.en) || text(raw?.th) || text(raw?.ja);
  return id && en ? { id, en, th: text(raw.th), ja: text(raw.ja), off: raw.off === true } : null;
}
const once = (list) => list.filter((x, i, all) => x && all.findIndex((y) => y?.id === x.id) === i);
const listed = (x) => (Array.isArray(x) ? x : []);

/** A whole menu. Unusable or repeated entries are left out; null when no dish is left. Menus kept by an earlier version have no types of their own. */
export function cleanMenu(raw) {
  const own = once(listed(raw?.cats).slice(0, MAX_TYPES).map(cleanType));
  const cats = own.length ? own : CATEGORIES.map(cleanType);
  const items = once(listed(raw?.items).slice(0, 200).map((x) => clean(x, 'dish', cats)));
  return items.length ? { cats, items, extras: once(listed(raw?.extras).slice(0, 200).map((x) => clean(x, 'extra'))) } : null;
}
/** Moves one type a place up or down. */
export function moveType(cats, id, by) {
  const at = cats.findIndex((c) => c.id === id);
  const to = at + by;
  if (at < 0 || to < 0 || to >= cats.length) return cats;
  const out = [...cats];
  [out[at], out[to]] = [out[to], out[at]];
  return out;
}
/** Takes a type away; its dishes go to another one. */
export const dropType = (menu, id, to) => ({ ...menu, cats: menu.cats.filter((c) => c.id !== id), items: menu.items.map((i) => (i.cat === id ? { ...i, cat: to } : i)) });
export const sampleMenu = () => cleanMenu(SAMPLE);

export const itemById = (menu, id) => menu.items.find((i) => i.id === id);
/** A name in the customer's language, or in English when staff left it empty. */
export const nameOf = (x, lang) => x[lang] || x.en;

/** The extras of a line that this dish offers, in menu order. */
export const extrasOf = (menu, item, line) => (item.extras ? menu.extras.filter((e) => line.extras.includes(e.id)) : []);
export const unitPrice = (menu, line) => {
  const item = itemById(menu, line.id);
  return item.price + extrasOf(menu, item, line).reduce((n, e) => n + e.price, 0);
};
/** "Firm noodles, +Egg" in one language. */
export function choices(menu, line, lang) {
  const item = itemById(menu, line.id);
  const n = item.noodles && NOODLES.find((x) => x.id === line.noodles);
  return [n && (lang === 'en' ? `${n.en} noodles` : n[lang]), ...extrasOf(menu, item, line).map((e) => `+${nameOf(e, lang)}`)].filter(Boolean).join(', ');
}

export const cartCount = (cart) => cart.reduce((n, l) => n + l.qty, 0);
export const cartTotal = (menu, cart) => cart.reduce((n, l) => n + l.qty * unitPrice(menu, l), 0);
export const lineKey = (l) => `${l.id}|${l.noodles}|${[...l.extras].sort().join(',')}`;
/** Adds dishes to the order, up to what one ticket holds. The same dish with the same choices goes on the same line. */
export const addLine = (cart, line) => {
  const qty = Math.min(line.qty, MAX_QTY - cartCount(cart));
  if (qty <= 0) return cart;
  return cart.some((l) => lineKey(l) === lineKey(line)) ? cart.map((l) => (lineKey(l) === lineKey(line) ? { ...l, qty: l.qty + qty } : l)) : [...cart, { ...line, qty }];
};
export const changeQty = (cart, key, by) => (by > 0 && cartCount(cart) >= MAX_QTY ? cart : cart.map((l) => (lineKey(l) === key ? { ...l, qty: l.qty + by } : l)).filter((l) => l.qty > 0));
export const soldOut = (item) => item.off || item.left === 0;
/** How many more of a dish fit: on the ticket, and of what the kitchen has left. */
export const roomFor = (menu, cart, id) => {
  const { left } = itemById(menu, id);
  const room = MAX_QTY - cartCount(cart);
  return left === null ? room : Math.min(room, left - cartCount(cart.filter((l) => l.id === id)));
};
/** Takes the dishes of an order off what's left, or with `back` puts them there again after it was cancelled. */
export const sell = (menu, lines, back) => ({ ...menu, items: menu.items.map((i) => {
  const n = cartCount(lines.filter((l) => l.id === i.id));
  return i.left === null || !n ? i : { ...i, left: portions(back ? i.left + n : i.left - n) };
}) });
/** Drops what can't be ordered any more, after staff sold a dish out or removed it, and what the kitchen has no portions for. */
export const usable = (menu, cart) => (Array.isArray(cart) ? cart : []).filter((l) => {
  const item = l && itemById(menu, l.id);
  return item && !soldOut(item) && !menu.cats.find((c) => c.id === item.cat)?.off && l.qty > 0 && Array.isArray(l.extras) && l.extras.every((e) => menu.extras.some((x) => x.id === e && !x.off));
}).reduce((out, l) => addLine(out, { ...l, qty: Math.min(l.qty, roomFor(menu, out, l.id)) }), []);

/** The next ticket number on this device: starts again at 1 each day. */
export const nextNumber = (orders, day) => (orders.reduce((n, o) => (o.day === day ? Math.max(n, o.n) : n), 0) % 999) + 1;
/** What goes on a ticket: names and prices as they are now, so a later menu change can't alter it. */
export const ticketLines = (menu, cart) => cart.map((l) => {
  const item = itemById(menu, l.id);
  return { id: item.id, qty: l.qty, each: unitPrice(menu, l), en: item.en, th: item.th, ja: item.ja, noteEn: choices(menu, l, 'en'), noteTh: choices(menu, l, 'th') };
});

export const baht = (n) => `฿${n.toLocaleString('en-US')}`;
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
