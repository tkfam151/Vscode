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
export const BROTHS = [
  { id: 'light', en: 'Light', th: 'ซุปอ่อน', ja: 'あっさり' },
  { id: 'normal', en: 'Normal', th: 'ซุปปกติ', ja: 'ふつう' },
  { id: 'rich', en: 'Rich', th: 'ซุปเข้มข้น', ja: 'こってり' },
];
export const SPICES = [
  { id: 'none', en: 'Not spicy', th: 'ไม่เผ็ด', ja: '辛さなし' },
  { id: 'mild', en: 'Mild', th: 'เผ็ดน้อย', ja: 'ピリ辛' },
  { id: 'medium', en: 'Spicy', th: 'เผ็ดกลาง', ja: '中辛' },
  { id: 'hot', en: 'Extra hot', th: 'เผ็ดมาก', ja: '激辛' },
];
/** More noodles for someone who has finished theirs (kaedama): a dish of its own, asked for on the first screen and never on the
 *  menu. It is not there until staff give it a price. */
export const KAEDAMA = 'KAEDAMA';
export const newKaedama = (cats) => ({ id: KAEDAMA, cat: (cats.find((c) => c.id === 'ramen') || cats[0]).id, price: '', en: 'Extra noodles (kaedama)', th: 'เพิ่มเส้น (คาเอดามะ)', ja: '替え玉', pic: 'refill', noodles: true, broth: false, spice: '', extras: false, outs: [], says: [], has: [], star: false, off: false, left: null, kids: null, set: null });
/** The dish of the day: typed once, first on the menu until the shop closes, and gone by itself the next day. A day starts at 4 in
 *  the morning, so a late night still belongs to the evening before. */
export const TODAY = 'TODAY';
export const shopDay = (now = Date.now()) => { const d = new Date(now - 4 * 3600000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const isOver = (item, now) => item.id === TODAY && item.day !== shopDay(now);
export const newToday = (cats) => ({ id: TODAY, day: shopDay(), cat: (cats.find((c) => c.id === 'ramen') || cats[0]).id, price: '', en: '', th: '', ja: '', pic: '', noodles: false, broth: false, spice: '', extras: false, outs: [], says: [], has: [], star: true, off: false, left: null, kids: null, set: null });
/** The dishes of one type, as the menu shows them. */
export const dishesAt = (menu, cat) => menu.items.filter((i) => i.cat === cat && i.id !== KAEDAMA && !isOver(i));
/** What customers see under a tab: the dish of the day first, on the first tab too, then what staff recommend. */
export const tabOf = (menu, cat, first) => { const day = menu.items.find((i) => i.id === TODAY && !isOver(i)); const list = dishesAt(menu, cat).filter((i) => i !== day).sort((a, b) => b.star - a.star); return day && (first || day.cat === cat) ? [day, ...list] : list; };
/** What can be asked about a bowl, one choice each. */
export const ASKS = { noodles: NOODLES, broth: BROTHS, spice: SPICES };
/** How big a portion is. Regular is the dish's own price; customers see another size only where staff set its price. */
export const SIZES = [
  { id: 'small', en: 'Small', th: 'เล็ก', ja: '小' },
  { id: 'regular', en: 'Regular', th: 'ธรรมดา', ja: '並' },
  { id: 'big', en: 'Big', th: 'ใหญ่', ja: '大' },
];
const SIZED = { en: (x) => `${x.en} size`, th: (x) => `ขนาด${x.th}`, ja: (x) => `${x.ja}サイズ` };
/** The sizes a dish comes in: nothing when there is only the regular one. */
export const sizesOf = (item) => { const all = SIZES.filter((x) => x.id === 'regular' || Number.isInteger(item[x.id])); return all.length > 1 ? all : []; };
/** A dish with the price of what was picked of it: the kids' portion or one of its sizes. */
export const asPicked = (item, line) => (line.kid ? { ...item, price: item.kids, was: 0 } : line.size ? { ...item, price: item[line.size], was: item.wasSize?.[line.size] || 0 } : item);

/** What a dish can hold that some guests can't or don't eat. Staff fill it in for each dish; nothing is filled in here. */
export const HOLDS = [
  { id: 'wheat', en: 'Wheat', th: 'ข้าวสาลี', ja: '小麦' },
  { id: 'egg', en: 'Egg', th: 'ไข่', ja: '卵' },
  { id: 'milk', en: 'Milk', th: 'นม', ja: '乳' },
  { id: 'soy', en: 'Soy', th: 'ถั่วเหลือง', ja: '大豆' },
  { id: 'peanut', en: 'Peanut', th: 'ถั่วลิสง', ja: '落花生' },
  { id: 'nut', en: 'Nuts', th: 'ถั่วเปลือกแข็ง', ja: 'ナッツ' },
  { id: 'sesame', en: 'Sesame', th: 'งา', ja: 'ごま' },
  { id: 'fish', en: 'Fish', th: 'ปลา', ja: '魚' },
  { id: 'shellfish', en: 'Shellfish', th: 'กุ้ง ปู หอย', ja: 'えび・かに・貝' },
  { id: 'pork', en: 'Pork', th: 'หมู', ja: '豚肉' },
  { id: 'beef', en: 'Beef', th: 'เนื้อวัว', ja: '牛肉' },
];

/** The drawings (signs.js) that staff can give a topping, something to leave out or a wish. */
export const THINGS = ['scallion', 'garlic', 'egg', 'chashu', 'nori', 'bamboo', 'sprouts', 'sesame', 'corn', 'mushroom', 'onion', 'chili', 'leaf', 'butter', 'fishcake', 'noodles', 'shrimp', 'lemon', 'sauce', 'ice', 'soup', 'lesssalt', 'sauceside', 'cuthalf', 'cutlery', 'bowl'];
/** What customers can ask to leave out. A SAMPLE list: staff add, rename and hide (Extras tab), and tick for each dish which ones it offers. */
export const OUTS = [
  { id: 'scallion', en: 'Spring onion', th: 'ต้นหอม', ja: 'ねぎ' },
  { id: 'garlic', en: 'Garlic', th: 'กระเทียม', ja: 'にんにく' },
  { id: 'egg', en: 'Egg', th: 'ไข่', ja: '玉子' },
  { id: 'chashu', en: 'Chashu', th: 'หมูชาชู', ja: 'チャーシュー' },
  { id: 'nori', en: 'Nori', th: 'สาหร่าย', ja: 'のり' },
  { id: 'bamboo', en: 'Bamboo shoots', th: 'หน่อไม้', ja: 'メンマ' },
  { id: 'sprouts', en: 'Bean sprouts', th: 'ถั่วงอก', ja: 'もやし' },
  { id: 'sesame', en: 'Sesame', th: 'งา', ja: 'ごま' },
];

/** What customers often ask for, as a tap instead of a typed comment, because a tap has a picture that staff can read. A SAMPLE list, like the one above. */
export const SAYS = [
  { id: 'lesssalt', icon: 'lesssalt', en: 'Less salty', th: 'เค็มน้อย', ja: '味うすめ' },
  { id: 'sauceside', icon: 'sauceside', en: 'Sauce on the side', th: 'แยกน้ำจิ้ม', ja: 'タレは別に' },
  { id: 'cuthalf', icon: 'cuthalf', en: 'Cut in half', th: 'หั่นครึ่ง', ja: '半分に切る' },
  { id: 'noice', icon: 'ice', en: 'No ice', th: 'ไม่ใส่น้ำแข็ง', ja: '氷なし' },
  { id: 'cutlery', icon: 'cutlery', en: 'Fork and spoon', th: 'ขอส้อมและช้อน', ja: 'フォークとスプーン' },
  { id: 'bowl', icon: 'bowl', en: 'Extra bowl', th: 'ขอถ้วยเพิ่ม', ja: '取り皿' },
];
const NOODLE_SAYS = ['lesssalt', 'cutlery', 'bowl'];
const SIDE_SAYS = ['sauceside', 'cuthalf', 'cutlery'];

const ramen = { cat: 'ramen', noodles: true, broth: true, spice: 'none', extras: true, outs: OUTS.map((x) => x.id), says: NOODLE_SAYS };
export const SAMPLE = {
  cats: [CATEGORIES[0], { id: 'sets', en: 'Sets', th: 'เซต', ja: 'セット' }, ...CATEGORIES.slice(1)],
  items: [
    { id: 'S01', ...ramen, kids: 99, star: true, price: 189, en: 'Tonkotsu Ramen', th: 'ราเมนทงคตสึ', ja: '豚骨ラーメン' },
    { id: 'S02', ...ramen, kids: 95, price: 179, en: 'Shoyu Ramen', th: 'ราเมนโชยุ', ja: '醤油ラーメン' },
    { id: 'S03', ...ramen, price: 189, en: 'Miso Ramen', th: 'ราเมนมิโซะ', ja: '味噌ラーメン' },
    { id: 'S04', ...ramen, spice: 'medium', star: true, price: 199, en: 'Spicy Miso Ramen', th: 'ราเมนมิโซะเผ็ด', ja: '辛味噌ラーメン' },
    { id: 'S05', ...ramen, kids: 89, price: 169, en: 'Shio Ramen', th: 'ราเมนชิโอะ', ja: '塩ラーメン' },
    { id: 'S06', ...ramen, price: 209, en: 'Tsukemen', th: 'สึเคเมง', ja: 'つけ麺' },
    { id: 'S31', cat: 'sets', star: true, price: 259, en: 'Ramen Set', th: 'เซตราเมน', ja: 'ラーメンセット', set: [['S01', 'S02', 'S03', 'S05'], ['S11', 'S12', 'S14'], ['S21', 'S22', 'S23']] },
    { id: 'S11', cat: 'sides', says: SIDE_SAYS, price: 89, en: 'Gyoza (5 pcs)', th: 'เกี๊ยวซ่า 5 ชิ้น', ja: '餃子 5個' },
    { id: 'S12', cat: 'sides', says: SIDE_SAYS, price: 99, en: 'Chicken Karaage', th: 'ไก่คาราอาเกะ', ja: '鶏の唐揚げ' },
    { id: 'S13', cat: 'sides', says: NOODLE_SAYS, outs: ['scallion', 'egg', 'nori'], kids: 59, price: 99, en: 'Chashu Rice', th: 'ข้าวหน้าชาชู', ja: 'チャーシュー丼' },
    { id: 'S14', cat: 'sides', kids: 35, price: 59, en: 'Edamame', th: 'ถั่วแระญี่ปุ่น', ja: '枝豆' },
    { id: 'S21', cat: 'drinks', says: ['noice'], kids: 25, price: 39, en: 'Iced Green Tea', th: 'ชาเขียวเย็น', ja: '冷たい緑茶' },
    { id: 'S22', cat: 'drinks', says: ['noice'], price: 35, en: 'Cola', th: 'โคล่า', ja: 'コーラ' },
    { id: 'S23', cat: 'drinks', says: ['noice'], price: 20, en: 'Water', th: 'น้ำเปล่า', ja: '水' },
  ],
  extras: [
    { id: 'egg', price: 20, en: 'Egg', th: 'ไข่', ja: '味玉' },
    { id: 'chashu', price: 40, en: 'Chashu', th: 'หมูชาชู', ja: 'チャーシュー' },
    { id: 'nori', price: 15, en: 'Nori', th: 'สาหร่าย', ja: 'のり' },
    { id: 'refill', price: 25, en: 'Extra noodles', th: 'เพิ่มเส้น', ja: '替え玉' },
  ],
  outs: OUTS,
  says: SAYS,
};

export const MAX_TYPES = 8;
export const MAX_QTY = 20; // on one ticket
export const MAX_PRICE = 99999;
/** The ready-made pictures staff can pick, by file name in food/. Each sample dish starts with its own. */
export const PICS = [...SAMPLE.items, ...SAMPLE.extras].map((x) => x.id);
// a menu kept from before the pictures has none written down: a sample dish that still has its name gets its own
const itsPic = (raw, en) => (typeof raw.pic === 'string' ? (PICS.includes(raw.pic) ? raw.pic : '') : [...SAMPLE.items, ...SAMPLE.extras].some((x) => x.id === raw.id && x.en === en) ? raw.id : '');
const listed = (x) => (Array.isArray(x) ? x : []);
const PHOTO = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const text = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, 60) : '');

/** How many portions are left: null is no limit, which is how every dish starts. */
export const portions = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Math.min(999, Math.max(0, Math.floor(Number(v)))));

/** Whether a dish asks for a spice level, and where it starts: '' is not asked. A menu from before gets it on its ramen. */
const itsSpice = (raw, en) => {
  if (raw.spice !== undefined) return SPICES.some((x) => x.id === raw.spice) ? raw.spice : '';
  return raw.noodles !== true ? '' : SAMPLE.items.find((x) => x.id === raw.id && x.en === en)?.spice || 'none';
};
/** What a dish lets customers leave out (`outs`) or ask for (`says`). A menu from before gets the sample lists on its ramen. */
const itsList = (raw, en, k, usual) => (Array.isArray(raw[k]) ? [...new Set(raw[k].filter((x) => typeof x === 'string' && /^[\w-]{1,24}$/.test(x)))].slice(0, MAX_OUTS)
  : SAMPLE.items.find((x) => x.id === raw.id && x.en === en)?.[k] || (raw.noodles === true ? usual : []));
/** Which drawing stands for a topping, something to leave out or a wish: the one staff picked, or its own. '' is none. */
const itsIcon = (raw) => { const own = raw.id === 'refill' ? 'noodles' : raw.id; return raw.icon === undefined ? (THINGS.includes(own) ? own : '') : THINGS.includes(raw.icon) ? raw.icon : ''; };
/** A dish's number, the same on the menu, the tickets and the screens: for who can't read its name. 0 until it gets one. */
const itsNum = (v) => (Number.isInteger(Number(v)) && Number(v) > 0 && Number(v) < 1000 ? Number(v) : 0);
export const MAX_OUTS = 24;
export const MAX_PARTS = 5;
/** A set menu's choices: for each one, the dishes a customer picks one of. null when it isn't a set. */
const itsSet = (raw) => {
  const parts = (Array.isArray(raw.set) ? raw.set : []).slice(0, MAX_PARTS).map((ids) => [...new Set((Array.isArray(ids) ? ids : []).filter((x) => typeof x === 'string' && /^[\w-]{1,24}$/.test(x)))].slice(0, 60)).filter((ids) => ids.length);
  return parts.length ? parts : null;
};

/** A price that may be left empty: null then. */
const maybe = (v) => (v === undefined || v === null || String(v).trim() === '' || !(Number(v) >= 0 && Number(v) <= MAX_PRICE) ? null : Math.round(Number(v)));

/** One dish or extra as staff typed it, or as it comes from a saved copy: only known parts, safe values. null = unusable. */
export function clean(raw, kind, cats = CATEGORIES) {
  const id = typeof raw?.id === 'string' && /^[\w-]{1,24}$/.test(raw.id) ? raw.id : '';
  const en = text(raw?.en) || text(raw?.th) || text(raw?.ja);
  const price = Math.round(Number(raw?.price));
  if (!id || !en || !(price >= 0 && price <= MAX_PRICE) || raw.price === '' || raw.price === null) return null;
  const out = { id, price, en, th: text(raw.th), ja: text(raw.ja), off: raw.off === true, pic: itsPic(raw, en), has: HOLDS.map((x) => x.id).filter((x) => listed(raw.has).includes(x)),
    photo: typeof raw.photo === 'string' && raw.photo.length < 400000 && PHOTO.test(raw.photo) ? raw.photo : '' };
  if (kind === 'extra') return { ...out, icon: itsIcon(raw) };
  if (!cats.some((c) => c.id === raw.cat)) return null;
  const set = itsSet(raw);
  return { ...out, ...(id === TODAY && { day: /^\d{4}-\d\d-\d\d$/.test(raw.day) ? raw.day : '' }), cat: raw.cat, noodles: !set && raw.noodles === true, broth: !set && (raw.broth === undefined ? raw.noodles : raw.broth) === true, spice: set ? '' : itsSpice(raw, en), extras: !set && raw.extras === true, num: itsNum(raw.num), outs: set ? [] : itsList(raw, en, 'outs', OUTS.map((x) => x.id)), says: set ? [] : itsList(raw, en, 'says', NOODLE_SAYS), star: raw.star === true, left: portions(raw.left), set, kids: set ? null : maybe(raw.kids), small: set ? null : maybe(raw.small), big: set ? null : maybe(raw.big) };
}

// ---- happy hour: prices that go down by themselves at set times ----
export const MAX_DEALS = 10;
const clock = (v) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : '');
/** One happy hour: so many percent off some dishes, from one time to another on some days (0 is Sunday). null = unusable. */
export function cleanDeal(raw) {
  const x = cleanType(raw);
  const percent = Math.round(Number(raw?.percent));
  const [from, to] = [clock(raw?.from), clock(raw?.to)];
  const days = [0, 1, 2, 3, 4, 5, 6].filter((d) => listed(raw?.days).includes(d));
  const ids = [...new Set(listed(raw?.ids).filter((id) => typeof id === 'string' && /^[\w-]{1,24}$/.test(id)))].slice(0, 200);
  return x && percent >= 1 && percent <= 90 && from && to && from !== to && days.length && ids.length ? { ...x, percent, from, to, days, ids } : null;
}
const minutes = (hm) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3));
/** Is it on at this moment? One that ends after midnight belongs to the day it started. */
export function dealOn(deal, when) {
  if (deal.off) return false;
  const [now, from, to] = [when.getHours() * 60 + when.getMinutes(), minutes(deal.from), minutes(deal.to)];
  const day = when.getDay();
  if (from < to) return deal.days.includes(day) && now >= from && now < to;
  return (now >= from && deal.days.includes(day)) || (now < to && deal.days.includes((day + 6) % 7));
}
/** The menu with the prices of this moment. A dish with a lower price keeps its usual one in `was`, and the happy hour in `deal`. */
export function priced(menu, when) {
  const on = menu.deals.filter((d) => dealOn(d, when));
  if (!on.length) return menu;
  return { ...menu, items: menu.items.map((i) => {
    const deal = on.filter((d) => d.ids.includes(i.id)).sort((a, b) => b.percent - a.percent)[0];
    const less = (n) => (n === null ? null : Math.round(n * (1 - deal.percent / 100)));
    return deal && less(i.price) < i.price ? { ...i, price: less(i.price), was: i.price, deal, small: less(i.small), big: less(i.big), wasSize: { small: i.small, big: i.big } } : i;
  }) };
}

/** One dish type: its names, whether customers see it, and whether it is quick: nothing to cook, like drinks. */
export function cleanType(raw) {
  const id = typeof raw?.id === 'string' && /^[\w-]{1,24}$/.test(raw.id) ? raw.id : '';
  const en = text(raw?.en) || text(raw?.th) || text(raw?.ja);
  return id && en ? { id, en, th: text(raw.th), ja: text(raw.ja), off: raw.off === true, quick: raw.quick === undefined ? id === 'drinks' : raw.quick === true } : null;
}
/** Something to leave out, or to ask for: its names, its drawing, and whether customers see it. */
export const cleanOut = (raw) => { const x = cleanType(raw); return x && { id: x.id, icon: itsIcon(raw), en: x.en, th: x.th, ja: x.ja, off: x.off }; };
const once = (list) => list.filter((x, i, all) => x && all.findIndex((y) => y?.id === x.id) === i);

/** A menu kept from before sets and kids' portions: its sample dishes get the sample ones, once. What staff changed stays. */
function upgrade(raw) {
  if (raw?.v || !Array.isArray(raw?.items) || !Array.isArray(raw.cats)) return raw;
  const same = (x) => SAMPLE.items.find((s) => s.id === x?.id && s.en === x.en);
  const items = raw.items.map((x) => (x && x.kids === undefined && same(x)?.kids ? { ...x, kids: same(x).kids } : x));
  const set = SAMPLE.items.find((x) => x.set);
  const fits = set.set.every((ids) => ids.some((id) => items.some((x) => x?.id === id && same(x)))) && !items.some((x) => x?.set) && raw.cats.length < MAX_TYPES && raw.cats.some((c) => c?.id === 'ramen');
  return !fits ? { ...raw, items } : { ...raw, items: [...items, set], cats: raw.cats.flatMap((c) => (c?.id === 'ramen' ? [c, SAMPLE.cats.find((x) => x.id === 'sets')] : [c])) };
}
/** A whole menu. Unusable or repeated entries are left out; null when no dish is left. Menus kept by an earlier version have no types of their own. */
export function cleanMenu(kept) {
  const raw = upgrade(kept);
  const own = once(listed(raw?.cats).slice(0, MAX_TYPES).map(cleanType));
  const cats = own.length ? own : CATEGORIES.map(cleanType);
  const items = once(listed(raw?.items).slice(0, 200).map((x) => clean(x, 'dish', cats)));
  const outs = once((Array.isArray(raw?.outs) ? raw.outs : OUTS).slice(0, MAX_OUTS).map(cleanOut));
  const says = once((Array.isArray(raw?.says) ? raw.says : SAYS).slice(0, MAX_OUTS).map(cleanOut));
  const taken = new Set();
  for (const i of items) {
    i.outs = i.outs.filter((id) => outs.some((x) => x.id === id));
    i.says = i.says.filter((id) => says.some((x) => x.id === id));
    if (taken.has(i.num)) i.num = 0; // two dishes never share a number
    if (i.num) taken.add(i.num);
  }
  for (const i of items) { if (i.num) continue; i.num = 1; while (taken.has(i.num)) i.num += 1; taken.add(i.num); }
  return items.length ? { v: 2, cats, items, outs, says, extras: once(listed(raw?.extras).slice(0, 200).map((x) => clean(x, 'extra'))), deals: once(listed(raw?.deals).slice(0, MAX_DEALS).map(cleanDeal)) } : null;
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

// ---- a dish's choices as a short code: noodles|broth|spice|extras|kid|the dishes of a set ----
const asCode = (l) => [l.noodles || '', l.broth || '', l.spice || '', (l.extras || []).join(',')];
export const pickCode = (l) => [...asCode(l), l.kid ? 'k' : { small: 's', big: 'b' }[l.size] || '', (l.picks || []).map((p) => [p.id, ...asCode(p)].join(':')).join(';')].join('|');

export const itemById = (menu, id) => menu.items.find((i) => i.id === id);
/** A name in the customer's language, or in English when staff left it empty. */
export const nameOf = (x, lang) => x[lang] || x.en;

/** The extras of a line that this dish offers, in menu order. */
export const extrasOf = (menu, item, line) => (item.extras ? menu.extras.filter((e) => line.extras.includes(e.id)) : []);
/** What this dish lets a customer leave out, in menu order, and what this line leaves out. */
export const outsFor = (menu, item) => menu.outs.filter((x) => !x.off && item.outs.includes(x.id));
export const outsOf = (menu, line) => menu.outs.filter((x) => line.outs?.includes(x.id));
/** What customers can ask for with a tap, for this dish and on this line. */
export const saysFor = (menu, item) => menu.says.filter((x) => !x.off && item.says.includes(x.id));
export const saysOf = (menu, line) => menu.says.filter((x) => line.says?.includes(x.id));
/** "Less salty, Cut in half" in one language. For a set, with the dish each belongs to. */
export const wishes = (menu, line, lang) => (line.picks ? line.picks.map((l) => { const x = wishes(menu, l, lang); return x && `${nameOf(itemById(menu, l.id), lang)}: ${x}`; }).filter(Boolean).join(' · ') : saysOf(menu, line).map((x) => nameOf(x, lang)).join(', '));
const without = { en: (n) => `No ${n.charAt(0).toLowerCase()}${n.slice(1)}`, th: (n) => `ไม่ใส่${n}`, ja: (n) => `${n}抜き` };
/** "No garlic, No egg" in one language. For a set, with the dish each belongs to. */
export const leaves = (menu, line, lang) => (line.picks ? line.picks.map((l) => { const x = leaves(menu, l, lang); return x && `${nameOf(itemById(menu, l.id), lang)}: ${x}`; }).filter(Boolean).join(' · ') : outsOf(menu, line).map((x) => without[lang](nameOf(x, lang))).join(', '));
/** An untouched line of a dish: how it starts before the customer changes anything. A set starts with the first dish that is there, for each choice. */
export function startLine(menu, item, kid) {
  if (kid) return { ...startLine(menu, item), spice: item.spice && 'none', kid: true };
  const line = { id: item.id, noodles: item.noodles ? 'normal' : '', broth: item.broth ? 'normal' : '', spice: item.spice, extras: [], qty: 1 };
  return item.set ? { ...line, picks: item.set.map((ids) => { const { qty, ...pick } = startLine(menu, itemById(menu, choicesIn(menu, ids)[0].id)); return pick; }) } : line;
}
/** The dishes of a set's choice that can be ordered now. */
export const choicesIn = (menu, ids) => ids.map((id) => itemById(menu, id)).filter((i) => i && !i.set && !soldOut(i));
/** An extra costs the same on a dish of its own and in a set; the dishes of a set are in the set's price. */
export const unitPrice = (menu, line) => {
  const item = itemById(menu, line.id);
  return asPicked(item, line).price + [line, ...(line.picks || [])].reduce((n, l) => n + extrasOf(menu, itemById(menu, l.id), l).reduce((m, e) => m + e.price, 0), 0);
};
export const KID = { en: 'Kids’ portion', th: 'ขนาดเด็ก', ja: 'お子さまサイズ' };
/** "Firm noodles, Rich broth, +Egg" in one language. The usual broth and no spice go without saying. */
export function choices(menu, line, lang) {
  const item = itemById(menu, line.id);
  if (line.picks) return line.picks.map((l) => { const more = choices(menu, l, lang); return `${nameOf(itemById(menu, l.id), lang)}${more ? ` (${more})` : ''}`; }).join(' + ');
  const picked = (k) => item[k] && ASKS[k].find((x) => x.id === line[k]);
  const [n, b, s] = [picked('noodles'), picked('broth'), picked('spice')];
  return [line.kid && KID[lang], line.size && SIZED[lang](SIZES.find((x) => x.id === line.size)), n && (lang === 'en' ? `${n.en} noodles` : n[lang]), b && b.id !== 'normal' && (lang === 'en' ? `${b.en} broth` : b[lang]), s && (s.id !== 'none' || item.spice !== 'none') && s[lang],
    ...extrasOf(menu, item, line).map((e) => `+${nameOf(e, lang)}`)].filter(Boolean).join(', ');
}
/** What a line holds that some guests can't eat, as far as staff filled it in. */
export const holdsOf = (menu, line) => {
  const all = [line, ...(line.picks || [])].flatMap((l) => { const i = itemById(menu, l.id); return [...i.has, ...extrasOf(menu, i, l).flatMap((e) => e.has)]; });
  return HOLDS.filter((x) => all.includes(x.id));
};

export const cartCount = (cart) => cart.reduce((n, l) => n + l.qty, 0);
export const cartTotal = (menu, cart) => cart.reduce((n, l) => n + l.qty * unitPrice(menu, l), 0);
export const lineKey = (l) => [l.id, l.who || '', l.kid ? 'kid' : l.size || '', l.noodles, l.broth || '', l.spice || '', [...l.extras].sort().join(','), ...(l.outs?.length || l.says?.length || l.note ? [`-${[...(l.outs || [])].sort().join(',')}`, `+${[...(l.says || [])].sort().join(',')}`, l.note || ''] : []), ...(l.picks || []).map(lineKey)].join('|');
/** Adds dishes to the order, up to what one ticket holds. The same dish with the same choices goes on the same line. */
export const addLine = (cart, line) => {
  const qty = Math.min(line.qty, MAX_QTY - cartCount(cart));
  if (qty <= 0) return cart;
  return cart.some((l) => lineKey(l) === lineKey(line)) ? cart.map((l) => (lineKey(l) === lineKey(line) ? { ...l, qty: l.qty + qty } : l)) : [...cart, { ...line, qty }];
};
export const changeQty = (cart, key, by) => (by > 0 && cartCount(cart) >= MAX_QTY ? cart : cart.map((l) => (lineKey(l) === key ? { ...l, qty: l.qty + by } : l)).filter((l) => l.qty > 0));
export const soldOut = (item) => item.off || item.left === 0 || isOver(item);
/** Sold out, or a set with a choice that nothing is left for. */
export const gone = (menu, item) => soldOut(item) || !!item.set?.some((ids) => !choicesIn(menu, ids).length);
/** Every dish the kitchen makes for a line: a set is itself and each dish picked in it. */
const dishesIn = (l) => [l.id, ...(l.picks || l.parts || []).map((x) => x.id)];
const made = (lines, id) => lines.reduce((n, l) => n + l.qty * dishesIn(l).filter((x) => x === id).length, 0);
/** How many more of a line fit: on the ticket, and of what the kitchen has left. */
export const roomFor = (menu, cart, line) => {
  const one = [{ ...line, qty: 1 }];
  return Math.min(MAX_QTY - cartCount(cart), ...dishesIn(line).map((id) => { const { left } = itemById(menu, id); return left === null ? MAX_QTY : Math.floor((left - made(cart, id)) / made(one, id)); }));
};
/** Takes the dishes of an order off what's left, or with `back` puts them there again after it was cancelled. */
export const sell = (menu, lines, back) => ({ ...menu, items: menu.items.map((i) => {
  const n = made(lines, i.id);
  return i.left === null || !n ? i : { ...i, left: portions(back ? i.left + n : i.left - n) };
}) });
/** Drops what can't be ordered any more, after staff sold a dish out or removed it, and what the kitchen has no portions for. */
export const usable = (menu, cart) => (Array.isArray(cart) ? cart : []).filter((l) => {
  const item = l && itemById(menu, l.id);
  const extrasThere = (x) => Array.isArray(x.extras) && x.extras.every((e) => menu.extras.some((y) => y.id === e && !y.off));
  const picks = item?.set ? Array.isArray(l.picks) && l.picks.length === item.set.length && l.picks.every((x, n) => item.set[n].includes(x?.id) && choicesIn(menu, [x.id]).length && extrasThere(x)) : !l?.picks;
  const outsThere = (x) => !x.outs || (Array.isArray(x.outs) && x.outs.every((id) => menu.outs.some((y) => y.id === id)));
  const saysThere = (x) => !x.says || (Array.isArray(x.says) && x.says.every((id) => menu.says.some((y) => y.id === id)));
  return item && [l, ...(l.picks || [])].every((x) => outsThere(x) && saysThere(x)) && !gone(menu, item) && !menu.cats.find((c) => c.id === item.cat)?.off && l.qty > 0 && extrasThere(l) && picks && (!l.kid || item.kids !== null) && (!l.size || (!l.kid && ['small', 'big'].includes(l.size) && item[l.size] !== null));
}).reduce((out, l) => addLine(out, { ...l, qty: Math.min(l.qty, roomFor(menu, out, l)) }), []);

/** Friends who order together: who has dishes, and one friend's dishes as an order of their own. */
export const friends = (cart) => [...new Set(cart.map((l) => l.who || 1))].sort((a, b) => a - b);
export const dishesOf = (cart, who) => cart.filter((l) => (l.who || 1) === who);
export const MAX_FRIENDS = 6;

/** The next ticket number on this device: starts again at 1 each day. */
export const nextNumber = (orders, day) => (orders.reduce((n, o) => (o.day === day ? Math.max(n, o.n) : n), 0) % 999) + 1;
/** Comes in a glass, so its size is drawn as one. */
const drunk = (i) => i.cat === 'drinks' || ['glass', 'S21', 'S22', 'S23'].includes(i.pic);
export const sizeSign = (item, i) => ({ k: 'size', i, ...(drunk(item) && { c: 1 }) });
/** What staff have to do for a line, as signs (signs.js): `k` is the kind and `i` of what. Names that staff typed go along, the rest is in signWords. */
export function signsFor(menu, line) {
  const item = itemById(menu, line.id);
  const named = (k, list) => list.map((x) => ({ k, i: x.icon, en: x.en, ...(x.th && { th: x.th }) }));
  const size = line.kid || !sizesOf(item).length ? [] : [sizeSign(item, line.size || 'regular')];
  return [...(line.kid ? [{ k: 'kid' }] : []), ...size, ...named('out', outsOf(menu, line)), ...named('plus', extrasOf(menu, item, line)), ...named('wish', saysOf(menu, line)), ...Object.keys(ASKS).filter((k) => item[k] && ASKS[k].some((x) => x.id === line[k])).map((k) => ({ k, i: line[k] }))];
}
/** The small words under a sign. */
export function signWords(s) {
  if (s.k === 'kid') return { en: KID.en, th: KID.th };
  if (s.k === 'size') { const x = SIZES.find((y) => y.id === s.i) || SIZES[1]; return { en: SIZED.en(x), th: SIZED.th(x) }; }
  const level = ASKS[s.k]?.find((x) => x.id === s.i);
  if (level) return { en: s.k === 'spice' ? level.en : `${level.en} ${s.k}`, th: level.th };
  const th = s.th || s.en;
  return s.k === 'out' ? { en: without.en(s.en), th: without.th(th) } : s.k === 'plus' ? { en: `+1 ${s.en}`, th: `+1 ${th}` } : { en: s.en, th };
}
/** How a bowl comes when nobody asks for anything else. */
export const isUsual = (s) => (s.k === 'spice' ? s.i === 'none' : ((s.k === 'noodles' || s.k === 'broth') && s.i === 'normal') || (s.k === 'size' && s.i === 'regular'));
/** Which picture a dish has on a ticket: a ready-made drawing, or `own` for the shop's photo. */
const shownAs = (i) => ({ num: i.num, ...(i.photo ? { own: true } : { pic: i.pic || { ramen: 'bowl', drinks: 'glass' }[i.cat] || 'plate' }) });
/** What goes on a ticket: names and prices as they are now, so a later menu change can't alter it. `allergy(line)` gives what the
 *  person it is for can't eat (asks.js): a dish that staff marked as having it says so in `hit`. */
export const ticketLines = (menu, cart, allergy = () => []) => cart.map((l) => {
  const said = (x) => {
    const { id, en, th, ja } = itemById(menu, x.id);
    const hit = x.picks ? [] : holdsOf(menu, x).map((h) => h.id).filter((h) => allergy(l).includes(h));
    return { id, en, th, ja, ...shownAs(itemById(menu, x.id)), ...(!x.picks && { signs: signsFor(menu, x) }), noteEn: choices(menu, x, 'en'), noteTh: choices(menu, x, 'th'), ...(!x.picks && x.outs?.length && { outEn: leaves(menu, x, 'en'), outTh: leaves(menu, x, 'th') }), ...(!x.picks && x.says?.length && { sayEn: wishes(menu, x, 'en'), sayTh: wishes(menu, x, 'th') }), ...(hit.length && { hit }) };
  };
  const { was, price, deal } = asPicked(itemById(menu, l.id), l);
  return { ...said(l), pick: pickCode(l), qty: l.qty, each: unitPrice(menu, l), ...(l.note && { note: l.note }), ...(l.picks && { parts: l.picks.map(said) }), ...(l.who && { who: l.who }), ...(was && !l.kid && { was: unitPrice(menu, l) - price + was, deal: { en: deal.en, th: deal.th } }) };
});

export const baht = (n) => `฿${n.toLocaleString('en-US')}`;
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
