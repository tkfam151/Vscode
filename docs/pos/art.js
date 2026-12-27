// 🎛 classcode.net/pos: the parts that are drawn: a dish's tile, as on the touch-screen ticket machines in Japan's
// ramen shops (a big picture, the name, the price), and the icons.
import { esc, nameOf, baht } from './menu.js';

/** A dish's picture: the shop's own photo, or a quiet space for it in a soft colour. */
const SOFT = ['#efe2d3', '#f3dccb', '#ead8c3', '#f4e4cc', '#eadfd4', '#f0d9c4'];
const drawn = { ramen: 'eat', sides: 'plate', drinks: 'glass' };
export const picture = (x) => (x.photo ? `<img src="${x.photo}" alt="">` : `<i class="space" style="--soft-bg:${SOFT[[...x.id].reduce((n, c) => n + c.charCodeAt(0), 0) % SOFT.length]}">${ICONS[drawn[x.cat] || (x.cat ? 'plate' : 'plus')]}</i>`);

/** Japanese first, the customer's language under it. --n is about how many full-width letters a name has, so long ones get smaller, not cut. */
const wide = (s) => [...s].reduce((sum, c) => sum + (c > '\u2fff' ? 1 : /[\u0e31\u0e34-\u0e3a\u0e47-\u0e4e]/.test(c) ? 0 : 0.58), 0).toFixed(1);
export function names(x, lang) {
  const main = x.ja || nameOf(x, lang);
  const second = nameOf(x, lang);
  return `<b style="--n:${wide(main)}"${x.ja ? ' lang="ja"' : ''}>${esc(main)}</b>${second !== main ? `<small>${esc(second)}</small>` : ''}`;
}

/** What a tile shows: the picture, then the name and the price. */
export const tile = (x, lang) => `<span class="shot">${picture(x)}</span><span class="label"><span class="words">${names(x, lang)}</span><span class="yen num">${baht(Number(x.price) || 0)}</span></span>`;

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
  turn: line('<rect x="8" y="24" width="48" height="32" rx="5"/><path d="M22 14a18 18 0 0 1 24 1M46 6v9h-9"/>'),
  staff: line('<rect x="13" y="28" width="38" height="28" rx="5"/><path d="M21 28v-8a11 11 0 0 1 22 0v8M32 39v7"/>'),
};
