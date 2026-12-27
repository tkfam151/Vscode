// 🎛 classcode.net/pos: the parts that are drawn. The face of a button, as printed on the cards inside a real
// ticket machine: Japanese first, the customer's language under it, the price. The red numbers. The icons.
import { esc, nameOf } from './menu.js';

/** What a button says. A photo from staff fills the button, the words go on top of it. */
export function face(x, lang) {
  const main = x.ja || nameOf(x, lang);
  const second = nameOf(x, lang);
  // long names get smaller, not cut: --n is about how many full-width letters the longest line has
  const n = (s) => [...s].reduce((sum, c) => sum + (c > '\u2fff' ? 1 : /[\u0e31\u0e34-\u0e3a\u0e47-\u0e4e]/.test(c) ? 0 : 0.61), 0).toFixed(1);
  return `${x.photo ? `<img class="photo" src="${x.photo}" alt="">` : ''}<span class="words${n(second) > 7.8 ? ' long' : ''}${n(main) > 9 ? ' two-line' : ''}"><b style="--n:${n(main)}"${x.ja ? ' lang="ja"' : ''}>${esc(main)}</b>${second !== main ? `<small style="--n:${n(second)}">${esc(second)}</small>` : ''}</span>${x.price === undefined ? '' : `<span class="yen num">${Number(x.price || 0).toLocaleString('en-US')}<i>฿</i></span>`}`;
}

/** A number in lamps, like the money window on the machine. The unlit parts still show a little. */
const LAMPS = ['M3 1h7', 'M11 2v8', 'M11 12v8', 'M3 21h7', 'M2 12v8', 'M2 2v8', 'M3 11h7'];
const LIT = ['012345', '12', '01346', '01236', '1256', '02356', '023456', '012', '0123456', '012356'];
export function lamps(value, wide = 4) {
  const digits = String(Math.abs(value)).padStart(wide, ' ');
  return `<svg class="digits" viewBox="0 0 ${digits.length * 16} 22" aria-hidden="true">${[...digits].map((d, i) => `<g transform="translate(${i * 16 + 2}) skewX(-5)">${LAMPS.map((m, k) => `<path d="${m}"${d !== ' ' && LIT[d].includes(k) ? ' class="lit"' : ''}/>`).join('')}</g>`).join('')}</svg>`;
}

const line = (d) => `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const ICONS = {
  eat: line('<path d="M8 32h48c0 13-8 21-15 23H23C16 53 8 45 8 32zM30 32 52 8M37 32 58 14M16 25c0-4 5-4 5-9M26 24c0-4 4-4 4-8"/>'),
  bag: line('<path d="M13 22h38l4 34H9zM23 28v-8a9 9 0 0 1 18 0v8M24 42h16"/>'),
  lan: line('<path d="M8 27a35 35 0 0 1 48 0M17 37a22 22 0 0 1 30 0M26 46a9 9 0 0 1 12 0"/>'),
  usb: line('<path d="M32 54V12M25 19l7-8 7 8M32 44 18 36v-8M32 38l14-8v-7M14 24h8M42 20h8"/><circle cx="32" cy="54" r="3"/>'),
  app: line('<rect x="19" y="7" width="26" height="50" rx="5"/><path d="M28 49h8"/>'),
  window: line('<path d="M18 24V9h28v15M18 46H9V24h46v22h-9M18 38h28v18H18z"/>'),
  staff: line('<rect x="13" y="28" width="38" height="28" rx="5"/><path d="M21 28v-8a11 11 0 0 1 22 0v8M32 39v7"/>'),
};
