// 🎛 classcode.net/pos: the parts that are drawn: a dish's tile, as on the touch-screen ticket machines in Japan's
// ramen shops (a big picture, the name, the price), and the icons.
import { HOLDS, esc, nameOf, baht, sizesOf } from './menu.js';

/** A dish's picture: the shop's own photo, a ready-made one that staff picked (food/), or an empty bowl or plate. */
const blank = { ramen: 'bowl', drinks: 'glass' };
export const pictureSrc = (x) => x.photo || `food/${x.pic || blank[x.cat] || 'plate'}.jpg`;
export const picture = (x) => `<img src="${pictureSrc(x)}" alt="" width="800" height="600" decoding="async">`;

/** Japanese first, the customer's language under it. --n is about how many full-width letters a name has, so long ones get smaller, not cut. */
const wide = (s) => [...s].reduce((sum, c) => sum + (c > '\u2fff' ? 1 : /[\u0e31\u0e34-\u0e3a\u0e47-\u0e4e]/.test(c) ? 0 : 0.58), 0).toFixed(1);
export function names(x, lang) {
  const main = x.ja || nameOf(x, lang);
  const second = nameOf(x, lang);
  return `<b style="--n:${wide(main)}"${x.ja ? ' lang="ja"' : ''}>${esc(main)}</b>${second !== main ? `<small>${esc(second)}</small>` : ''}`;
}

/** 小 並 大 beside the price, for a dish that comes in sizes. */
const sizeMarks = (x) => { const all = sizesOf(x); return all.length ? `<small class="szs" lang="ja">${all.map((y) => `<i>${y.ja}</i>`).join('')}</small>` : ''; };
/** What a tile shows: the picture, then the name and the price. */
export const tile = (x, lang, free, plain) => `<span class="shot">${picture(x)}${x.num ? `<i class="nr num">${x.num}</i>` : ''}</span><span class="label"><span class="words">${names(x, lang)}</span>${free ? '' : `<span class="yen num">${x.was ? `<s>${baht(x.was)}</s>` : ''}${baht(Number(x.price) || 0)}${plain ? '' : sizeMarks(x)}</span>`}</span>`;

const line = (d) => `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const ICONS = {
  plate: line('<ellipse cx="32" cy="40" rx="25" ry="10"/><ellipse cx="32" cy="38" rx="14" ry="5"/><path d="M22 24c0-4 4-4 4-8M32 24c0-4 4-4 4-8M42 24c0-4 4-4 4-8"/>'),
  glass: line('<path d="M17 14h30l-4 42H21zM19 28h26M38 14l5-9"/>'),
  plus: line('<path d="M32 16v32M16 32h32"/>'),
  eat: line('<path d="M8 32h48c0 13-8 21-15 23H23C16 53 8 45 8 32zM30 32 52 8M37 32 58 14M16 25c0-4 5-4 5-9M26 24c0-4 4-4 4-8"/>'),
  bag: line('<path d="M13 22h38l4 34H9zM23 28v-8a9 9 0 0 1 18 0v8M24 42h16"/>'),
  cash: line('<rect x="6" y="17" width="52" height="30" rx="4"/><circle cx="32" cy="32" r="7"/><path d="M14 25v14M50 25v14"/>'),
  qr: line('<path d="M10 10h17v17H10zM37 10h17v17H37zM10 37h17v17H10zM37 37h6v6h-6zM48 37h6M54 48v6h-6M37 54h5"/>'),
  card: line('<rect x="6" y="14" width="52" height="36" rx="5"/><path d="M6 25h52M14 40h12"/>'),
  lan: line('<path d="M8 27a35 35 0 0 1 48 0M17 37a22 22 0 0 1 30 0M26 46a9 9 0 0 1 12 0"/>'),
  usb: line('<path d="M32 54V12M25 19l7-8 7 8M32 44 18 36v-8M32 38l14-8v-7M14 24h8M42 20h8"/><circle cx="32" cy="54" r="3"/>'),
  app: line('<rect x="19" y="7" width="26" height="50" rx="5"/><path d="M28 49h8"/>'),
  window: line('<path d="M18 24V9h28v15M18 46H9V24h46v22h-9M18 38h28v18H18z"/>'),
  star: line('<path d="m32 8 7.4 15.4 16.8 2.2-12.3 11.7 3.1 16.8L32 46l-15 8.1 3.1-16.8L7.8 25.6l16.8-2.2z"/>'),
  pin: line('<path d="M32 57C20 43 14 35 14 25a18 18 0 0 1 36 0c0 10-6 18-18 32z"/><circle cx="32" cy="25" r="6"/>'),
  door: line('<path d="M14 56V9h30v47M8 56h48M36 32v5"/>'),
  pot: line('<path d="M12 28h40v16a10 10 0 0 1-10 10H22a10 10 0 0 1-10-10zM12 34H5M52 34h7M23 20c0-4 4-4 4-9M36 20c0-4 4-4 4-9"/>'),
  spin: line('<path d="M52 32a20 20 0 1 1-6-14M48 7v12H36"/>'),
  bin: line('<path d="M12 17h40M25 17v-6h14v6M17 17l3 39h24l3-39M27 27v19M37 27v19"/>'),
  shut: line('<rect x="7" y="13" width="50" height="38" rx="6"/><path d="m25 25 14 14M39 25 25 39"/>'),
  turn: line('<rect x="8" y="24" width="48" height="32" rx="5"/><path d="M22 14a18 18 0 0 1 24 1M46 6v9h-9"/>'),
  camera: line('<path d="M8 20V12a4 4 0 0 1 4-4h8M44 8h8a4 4 0 0 1 4 4v8M56 44v8a4 4 0 0 1-4 4h-8M20 56h-8a4 4 0 0 1-4-4v-8" /><path d="M20 20h9v9h-9zM35 20h9v9h-9zM20 35h9v9h-9zM35 35h4v4M44 38v6h-9"/>'),
  coupon: line('<path d="M8 18h48v9a5 5 0 0 0 0 10v9H8v-9a5 5 0 0 0 0-10zM40 18v28" /><path d="M18 28h12M18 36h8"/>'),
  people: line('<circle cx="23" cy="23" r="9"/><path d="M7 52c0-10 7-16 16-16s16 6 16 16M42 15a9 9 0 0 1 0 17M46 37c7 2 11 7 11 15"/>'),
  bell: line('<path d="M14 46h36c-4-4-5-8-5-16a13 13 0 0 0-26 0c0 8-1 12-5 16zM27 53a5 5 0 0 0 10 0M32 17v-5"/>'),
  pen: line('<path d="M12 52l3-12 27-27 9 9-27 27zM37 18l9 9M30 53h22"/>'),
  alert: line('<path d="M32 9 58 54H6zM32 26v13M32 46.5v.2"/>'),
  clock: line('<circle cx="32" cy="32" r="23"/><path d="M32 19v14l9 6"/>'),
  tag: line('<path d="M9 31V11a2 2 0 0 1 2-2h20l24 24-22 22z"/><circle cx="21" cy="21" r="3.5"/><path d="M40 30 30 40"/>'),
  half: line('<path d="M32 8c11 0 19 15 19 27a19 19 0 0 1-38 0C13 23 21 8 32 8z"/><circle cx="32" cy="37" r="8.5"/>'),
  ticket: line('<path d="M15 7h34v50l-5.7-4-5.7 4-5.6-4-5.7 4-5.6-4-5.7 4zM24 19h16M24 29h16M24 39h9"/>'),
  bars: line('<path d="M8 56h48M16 56V36h8v20M29 56V12h8v44M42 56V25h8v31"/>'),
  tv: line('<rect x="6" y="11" width="52" height="34" rx="4"/><path d="M22 55h20M32 45v10"/>'),
  gear: line('<path d="M8 18h26M46 18h10M8 46h10M30 46h26"/><circle cx="40" cy="18" r="6"/><circle cx="24" cy="46" r="6"/>'),
  staff: line('<rect x="13" y="28" width="38" height="28" rx="5"/><path d="M21 28v-8a11 11 0 0 1 22 0v8M32 39v7"/>'),
};

/** Signs for what's in a dish. They always come with their word, on the menu or beside them. */
const small = (d) => `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const HOLD_ICONS = {
  wheat: '<path d="M16 29V9M16 9c-3-2-3-5 0-7 3 2 3 5 0 7zM16 16c-4 0-6-2-6-6 4 0 6 2 6 6zM16 16c4 0 6-2 6-6-4 0-6 2-6 6zM16 23c-4 0-6-2-6-6 4 0 6 2 6 6zM16 23c4 0 6-2 6-6-4 0-6 2-6 6z"/>',
  egg: '<path d="M16 4c5 0 9 8 9 14a9 9 0 0 1-18 0C7 12 11 4 16 4z"/><circle cx="16" cy="19" r="4"/>',
  milk: '<path d="M11 3h10M12 3v5l-4 6v14h16V14l-4-6V3M8 18h16"/>',
  soy: '<path d="M5 24C3 14 12 5 25 6c2 9-8 21-20 18z"/><circle cx="12" cy="19" r="2.4"/><circle cx="19" cy="12.5" r="2.4"/>',
  peanut: '<path d="M10 4c5-1 8 3 7 7-1 3 0 4 3 5 5 1 7 6 4 10s-9 4-12 0c-2-3 0-6-2-9S4 6 10 4z"/><path d="M11 9h.1M13 14h.1M20 20h.1M17 24h.1"/>',
  nut: '<path d="M6 13c0-5 4-8 10-8s10 3 10 8zM8 13c0 8 4 13 8 15 4-2 8-7 8-15M16 5V2"/>',
  sesame: '<path d="M9 5c3 2 4 6 2 9-4-1-5-6-2-9zM22 8c1 4-1 7-5 8-1-4 1-8 5-8zM13 19c4 0 7 3 7 7-4 1-8-2-7-7z"/>',
  fish: '<path d="M3 16c5-8 14-9 20-1l6-5v12l-6-5C17 25 8 24 3 16z"/><path d="M9 14.5h.1"/>',
  shellfish: '<path d="M24 6C12 4 5 10 6 18c1 6 7 9 13 7M24 6c-3 4-3 7-2 10M24 6l5-2M22 16c-5-2-9 0-9 3s3 5 6 4M19 25l6 3M8 11l5 4M6 18l6 0"/>',
  pork: '<circle cx="16" cy="17" r="11"/><path d="M7 11 6 4l7 3M25 11l1-7-7 3M12 15h.1M20 15h.1"/><ellipse cx="16" cy="20.5" rx="4.5" ry="3.2"/><path d="M14.5 20.5h.1M17.5 20.5h.1"/>',
  beef: '<path d="M9 11C5 11 3 8 4 4c2 3 5 4 8 4h8c3 0 6-1 8-4 1 4-1 7-5 7M9 11c-1 9 2 17 7 17s8-8 7-17M12 15h.1M20 15h.1M12 23h8"/>',
};
/** One of those signs alone, as a picture. */
export const holdSvg = (id) => small(HOLD_ICONS[id]);
export const holdSigns = (list, lang) => list.map((id) => `<i class="holds" title="${esc(nameOf(HOLDS.find((x) => x.id === id), lang))}">${small(HOLD_ICONS[id])}</i>`).join('');
export const holdWords = (list, lang) => list.map((id) => `<span class="held">${small(HOLD_ICONS[id])}${esc(nameOf(HOLDS.find((x) => x.id === id), lang))}</span>`).join('');
