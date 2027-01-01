// 🖼 classcode.net/pos: pictures for staff who read no words: every dish, what to leave out, extras, how firm, how
// spicy, and allergies. Drawn in pure black and white with thick lines, because a ticket printer has no grey.
// An allergy is always white on black with the warning triangle. Something to leave out is in a ring with a bar behind it. An extra has a
// black plus. Words that a customer typed can't be drawn, so they get the sign that means: ask someone who can read this.
import { THINGS } from './menu.js';

const K = 'currentColor';
const W = 'var(--paper,#fff)';
const S = `stroke="${K}" stroke-linecap="round" stroke-linejoin="round"`;
const p = (d, w = 4, fill = 'none') => `<path d="${d}" ${S} stroke-width="${w}" fill="${fill}"/>`;
const o = (x, y, rx, ry = rx, w = 4, fill = 'none', more = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" ${S} stroke-width="${w}" fill="${fill}" ${more}/>`;
const at = (x, y, k, inside, turn = 0) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${k}) translate(-32 -32)">${inside}</g>`;
const t = (x, y, size, s, fill = K) => `<text x="${x}" y="${y}" font-family="Arial,Helvetica,sans-serif" font-size="${size}" font-weight="900" text-anchor="middle" fill="${fill}">${s}</text>`;

// ---- what is on a dish, 64 by 64 ----
const chili = (x, y, k, full = true) => at(x, y, k, `${p('M20 20c8-4 18 2 21 12 2 9 6 16 15 19-16 5-32-3-37-17-2-6-2-11 1-14z', 4, full ? K : W)}${p('M22 20c0-5-2-8-6-11M14 24c2-4 8-6 14-5', 5)}`);
const drop = (x, y, k, full) => at(x, y, k, p('M32 6c11 16 17 25 17 34a17 17 0 0 1-34 0c0-9 6-18 17-34z', 5, full ? K : W));
const THING = { __proto__: null,
  scallion: `${p('M25 58c-6-1-8-7-5-12l16-24 8 5-13 25c-1 3-3 6-6 6z', 4, W)}${p('M36 22 34 4l9 11 15-10-9 15 10 1-15 6z', 4, K)}${p('M21 58l-5 4M26 60l-1 3', 3)}`,
  garlic: `${p('M30 6c1 8-1 12-7 16C13 28 7 34 7 42c0 10 9 16 25 16s25-6 25-16c0-8-6-14-16-20-6-4-7-8-7-14z', 4.5, W)}${p('M28 24c-7 8-10 15-8 33M36 24c7 8 10 15 8 33', 3.6)}`,
  egg: `${o(32, 32, 28, 22, 4.5, W)}${o(34, 32, 12.5, 12, 4, K)}${p('M28 27c2-3 5-4 8-4', 3).replace(K, W)}`,
  chashu: `${p('M6 30C6 15 18 6 33 7c16 0 26 11 25 26-1 15-12 24-27 24C15 57 6 45 6 30z', 7, W)}${p('M17 31c0-8 7-14 16-13 9 0 15 6 14 14-1 7-7 11-14 11-6 0-10-4-10-9s4-8 9-8c4 0 7 3 6 6', 4)}`,
  nori: `<path d="M8 8h48v48H8z" fill="${K}"/><path d="M16 48 48 16M16 32l16-16M32 48l16-16" stroke="${W}" stroke-width="3" stroke-dasharray="3 7" stroke-linecap="round"/>`,
  bamboo: `${p('M32 4C22 16 12 36 10 58h44C52 36 42 16 32 4z', 4.5, W)}${p('M32 20 14 42c10-1 15 5 18 16 3-11 8-17 18-16zM32 20v10', 4)}`,
  sprouts: `${p('M12 18c0-8 8-13 15-9 2-7 12-7 14 0 2 6-3 11-9 11H21c-5 0-9 0-9-2z', 4, K)}${p('M30 20c8 8 10 16 4 22s-4 12 8 18M44 30c6 6 7 12 3 17s-1 9 7 12', 4.5)}`,
  sesame: [[18, 20, -25], [42, 16, 20], [32, 40, 0], [52, 42, 30], [12, 46, 15]].map(([x, y, r]) => `<path transform="translate(${x} ${y}) rotate(${r})" d="M0-11c6 7 8 11 7 15a7 7 0 0 1-14 0c-1-4 1-8 7-15z" ${S} stroke-width="3.6" fill="${W}"/>`).join(''),
  corn: `${p('M32 4c9 5 13 17 13 30s-5 24-13 24-13-11-13-24S23 9 32 4z', 4, W)}${p('M20 22h24M19 32h26M20 42h24M27 8v48M37 8v48', 3)}${p('M19 34C12 34 8 44 10 54c8 5 17 6 22 5M45 34c7 0 11 10 9 20-8 5-17 6-22 5', 4, W)}`,
  mushroom: `${p('M6 32C6 18 17 8 32 8s26 10 26 24c-8 5-44 5-52 0z', 4.5, W)}${p('M24 36c1 8 0 14-3 21h22c-3-7-4-13-3-21', 4.5, W)}${o(22, 22, 3, 3, 3, K)}${o(38, 18, 4, 3, 3, K)}${o(46, 27, 2.5, 2.5, 3, K)}`,
  onion: `${o(32, 34, 26, 24, 4.5, W)}${o(32, 34, 17, 15, 4)}${o(32, 34, 8, 7, 4)}`,
  chili: chili(32, 32, 1.1),
  leaf: `${p('M31 60V30', 4.5)}${p('M31 34c-10 4-20-1-22-11 3 0 5-1 6-2-3-6-1-13 6-15 2 3 4 4 6 4 1-4 3-6 6-7 2 2 4 4 5 7 3 0 5-1 6-4 7 3 9 9 6 15 1 2 3 2 5 2-2 10-13 15-24 11z', 4, W)}${p('M31 34V18M31 32 20 22M31 32l12-10M31 46c6 0 10-2 13-6', 3)}`,
  butter: `${p('M6 30l12-12h40v16L46 46H6zM6 30h40v16M46 30l12-12', 4.5, W)}${p('M6 54h46', 4.5)}`,
  fishcake: `<path d="${Array.from({ length: 12 }, (_, i) => { const a = (i * Math.PI) / 6; const b = a + Math.PI / 12; const c = a + Math.PI / 6; const q = (r, x) => `${(32 + r * Math.cos(x)).toFixed(1)} ${(32 + r * Math.sin(x)).toFixed(1)}`; return `${i ? '' : `M${q(24, a)}`}Q${q(33, b)} ${q(24, c)}`; }).join('')}z" ${S} stroke-width="4" fill="${W}"/>${p('M32 34c-4-1-3-7 2-7 7 0 9 9 4 13-7 5-17 0-17-9 0-8 7-13 15-12', 5)}`,
  noodles: `${p('M14 58c-9-5-9-14 0-18s9-12 0-18-4-13 4-14M26 58c-9-5-9-14 0-18s9-12 0-18-4-13 4-14M38 58c-9-5-9-14 0-18s9-12 0-18-4-13 4-14M50 58c-9-5-9-14 0-18s9-12 0-18-4-13 4-14', 4.5)}`,
  shrimp: `${p('M52 12C34 4 12 14 10 34c-1 12 8 20 20 18-3-4-2-8 1-11-5 0-8-3-7-8 2-8 12-11 20-7 6-2 9-7 8-14z', 4.5, W)}${p('M52 12l10-6M52 12l8 4M18 20l9 8M12 32l12 1M30 52l-4 9M30 52l8 7M36 12l2 13', 3.4)}${o(46, 16, 1.5, 1.5, 3, K)}`,
  lemon: `${o(32, 32, 25, 25, 4.5, W)}${o(32, 32, 18, 18, 3)}${p('M32 15v34M17 24l30 16M47 24 17 40', 3)}`,
  sauce: `${p('M6 34h52c0 14-10 22-26 22S6 48 6 34z', 4.5, W)}${o(32, 34, 26, 8, 4.5, K)}${p('M32 6c5 7 7 10 7 13a7 7 0 0 1-14 0c0-3 2-6 7-13z', 3, K)}`,
  ice: `${p('M6 26l14-8 14 8v16l-14 8-14-8zM6 26l14 8 14-8M20 34v16', 4, W)}${p('M32 20l13-8 13 8v15l-13 8-9-5M32 20l13 7 13-7M45 27v16', 4)}`,
  soup: `${p('M4 26h56c0 18-9 30-28 30S4 44 4 26z', 4.5, W)}${p('M9 38c6-4 10 4 16 0s10 4 16 0 9 3 14 1', 4)}${p('M22 18c0-5 5-5 5-11M37 18c0-5 5-5 5-11', 4)}`,
  // ---- asked for with a tap ----
  lesssalt: `${p('M10 24h24l4 34H6zM12 24c0-8 4-14 10-14s10 6 10 14', 4.5, W)}${o(18, 17, 1, 1, 3, K)}${o(26, 17, 1, 1, 3, K)}${[[14, 34], [22, 32], [30, 35], [17, 44], [26, 43], [13, 52], [22, 53], [31, 51]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.2" fill="${K}"/>`).join('')}${p('M52 12v36', 7)}<path d="M40 42h24L52 60z" fill="${K}"/>`,
  sauceside: `${p('M2 30h34c0 14-6 22-17 22S2 44 2 30z', 4.5, W)}${p('M8 22c0-4 4-4 4-9M19 22c0-4 4-4 4-9', 3.6)}${p('M42 38h20c0 9-3 14-10 14s-10-5-10-14z', 4, K)}${p('M44 27c1-8 6-12 12-12M50 9l7 6-7 6', 4)}`,
  cuthalf: `${p('M24 20a20 20 0 0 0 0 40z', 4.5, W)}${p('M40 20a20 20 0 0 1 0 40z', 4.5, W)}<path d="M29 24h6l1 36c-5 0-7-3-7-8z" fill="${K}"/><rect x="28" y="2" width="8" height="19" rx="3" fill="${K}"/>`,
  cutlery: `${p('M12 6v14a7 7 0 0 0 14 0V6M19 6v52', 4.6)}${o(45, 18, 9, 13, 4.6, W)}${p('M45 31v27', 5)}`,
  bowl: `${p('M4 30h40c0 15-7 24-20 24S4 45 4 30z', 4.5, W)}${p('M52 8v20M42 18h20', 7)}`,
};
export { THINGS };
const LEVELS = { noodles: ['soft', 'normal', 'firm'], broth: ['light', 'normal', 'rich'], spice: ['none', 'mild', 'medium', 'hot'] };
const bars = (n) => [0, 1, 2].map((i) => `<rect x="${9 + i * 17}" y="52" width="12" height="9" rx="1.5" ${S} stroke-width="3" fill="${i < n ? K : W}"/>`).join('');
const LEVEL = {
  // firm noodles stand straight, soft ones hang in curls
  noodles: (n) => `${[12, 25, 39, 52].map((x) => p(n === 3 ? `M${x} 4v40` : n === 2 ? `M${x} 4c4 7 4 11 0 20s-4 13 0 20` : `M${x - 3} 4c9 3 9 8 2 10s-7 8 2 10 9 8 2 10-5 7 1 10`, 4.6)).join('')}${bars(n)}`,
  broth: (n) => `${p('M4 30h56c0 17-9 27-28 27S4 47 4 30z', 4.5, n === 3 ? K : W)}${n === 2 ? p('M9 40h46M13 48h38', 4) : ''}${[14, 32, 50].map((x, i) => drop(x, 14, 0.38, i < n)).join('')}`,
  spice: (n) => [[15, 20], [32, 38], [50, 20]].map(([x, y], i) => chili(x, y, 0.52, i < n)).join(''),
};
// small: a small one and an arrow down. Big: a big one and an arrow up. `c` for a glass
const SIZE = { __proto__: null,
  small: (c) => `${c ? p('M14 30h20l-3 30H17z', 4.5, W) + p('M16 42h16', 4) : `${p('M3 40h30c0 12-5 19-15 19S3 52 3 40z', 4.5, W)}${p('M12 30c0-4 4-4 4-9M22 30c0-4 4-4 4-9', 3.6)}`}${p('M52 8v36', 7)}<path d="M41 38h22L52 58z" fill="${K}"/>`,
  regular: (c) => (c ? p('M14 12h36l-5 48H19z', 4.5, W) + p('M16 28h32', 4) : `${p('M8 28h48c0 19-8 30-24 30S8 47 8 28z', 4.5, W)}${p('M24 18c0-5 5-5 5-11M37 18c0-5 5-5 5-11', 4)}`),
  big: (c) => `${c ? `${p('M3 4h34l-5 57H8z', 5, W)}<path d="M6 18h28l-3 41H9z" fill="${K}"/>` : `<path d="M2 24h38c0 24-6 37-19 37S2 48 2 24z" fill="${K}" ${S} stroke-width="4"/>${p('M12 15c0-5 4-5 4-11M27 15c0-5 4-5 4-11', 4)}`}${p('M54 22v34', 7)}<path d="M44 26h20L54 6z" fill="${K}"/>`,
};
const SIGN = { __proto__: null,
  warn: `<path d="M32 4 62 58H2z" ${S} stroke-width="4" fill="${K}"/><path d="M32 22v17" stroke="${W}" stroke-width="7" stroke-linecap="round"/><circle cx="32" cy="49" r="4" fill="${W}"/>`,
  ask: `${o(17, 30, 10, 10, 4.5, K)}<path d="M2 62c0-13 6-19 15-19s15 6 15 19z" fill="${K}"/>${p('M30 4h28a4 4 0 0 1 4 4v24a4 4 0 0 1-4 4H42l-9 9v-9h-3a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4z', 4, W)}${t(44, 31, 30, '?')}`,
  kid: `${o(32, 34, 24, 24, 4.5, W)}${p('M32 10c-1-5 3-8 7-6M20 45c6 7 18 7 24 0', 4.5)}${o(23, 32, 2, 2, 4, K)}${o(41, 32, 2, 2, 4, K)}`,
  who: `${o(32, 18, 12, 12, 4.5, K)}<path d="M8 60c0-17 9-25 24-25s24 8 24 25z" fill="${K}"/>`,
  eat: `${p('M8 30h48c0 15-8 24-24 24S8 45 8 30z', 5, W)}${p('M30 30 50 5M38 30 58 10', 4.5)}${p('M2 60h60', 5)}`,
  table: `${p('M4 30h56M14 30v30M50 30v30', 7)}${p('M19 14h26c0 9-5 15-13 15s-13-6-13-15z', 4.5, W)}`,
  roll: `${o(26, 22, 20, 18, 5, W)}${o(26, 22, 6, 5.5, 5, K)}${p('M46 22v36l-6-5-7 5-7-5-6 5V40', 5)}${p('M58 30v14', 7)}<circle cx="58" cy="55" r="4" fill="${K}"/>`,
  clock: `${o(32, 32, 27, 27, 6, W)}${p('M32 15v17l12 8', 6)}`,
  bag: `<path d="M8 22h48l4 38H4z" fill="${K}"/>${p('M21 32V16a11 11 0 0 1 22 0v16', 5)}<path d="M21 32V22M43 32V22" stroke="${W}" stroke-width="5" stroke-linecap="round"/><path d="M22 46h20" stroke="${W}" stroke-width="5" stroke-linecap="round"/>`,
  paid: `<rect x="3" y="14" width="44" height="30" rx="3" ${S} stroke-width="4.5" fill="${W}"/>${t(25, 38, 24, '฿')}${o(48, 44, 15, 15, 3, K)}<path d="M41 44l5 6 10-12" stroke="${W}" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
  unpaid: `<rect x="3" y="14" width="44" height="30" rx="3" ${S} stroke-width="4.5" fill="${W}"/>${t(25, 38, 24, '฿')}${o(48, 44, 15, 15, 4, W)}${t(48, 54, 27, '?')}`,
  has: `${p('M4 26h56c0 18-9 30-28 30S4 44 4 26z', 5, W)}<path d="M32 2v14" stroke="${K}" stroke-width="7" stroke-linecap="round"/><path d="M20 12h24L32 26z" fill="${K}"/>${t(32, 52, 26, '!')}`,
};

// ---- a whole dish, 240 by 180, seen from above: each ramen has something of its own that is easy to see ----
const bowl = (soup = W) => `<ellipse cx="120" cy="96" rx="112" ry="78" ${S} stroke-width="7" fill="${W}"/><ellipse cx="120" cy="94" rx="96" ry="64" ${S} stroke-width="4" fill="${soup}"/>`;
const plate = `<ellipse cx="120" cy="100" rx="114" ry="70" ${S} stroke-width="7" fill="${W}"/><ellipse cx="120" cy="98" rx="92" ry="52" ${S} stroke-width="3" fill="${W}"/>`;
const heap = (x = 120, y = 122, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M-62-22C-60 14-30 30 0 30s60-16 62-52z" fill="${W}" ${S} stroke-width="4"/>${p('M-54-8c14 9 28-9 42 0s28-9 42 0 20-4 26-4M-46 6c12 9 24-9 36 0s24-9 36 0 16-3 20-4M-30 18c10 7 18-6 28 0s20-6 30 0', 4.5)}</g>`;
const th = (k, x, y, size, turn) => at(x, y, size / 64, THING[k], turn);
const glass = (x = 120, y = 90, k = 1, inside = '') => `<g transform="translate(${x} ${y}) scale(${k}) translate(-120 -90)">${p('M74 14h92l-12 152H86z', 7, W)}${inside}</g>`;
const gyoza = (x, y, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})">${p('M-16 40c-10-26-6-62 10-78 20 12 26 50 16 78-8 5-18 5-26 0z', 5, W)}${p('M-4-34c10 8 14 20 15 32M-2-16l-8 4M4 2l-12 4M6 20l-13 4', 4)}</g>`;
const nugget = (x, y, r, k = 1) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${k})">${p('M-26 4c-8-12 2-26 14-24 8-10 26-6 28 6 12 4 12 20 2 24-4 12-20 12-26 6-10 2-18-4-18-12z', 5, W)}${p('M-12-6l5 4M4-10l4 5M-4 8l6 2M14 4l-4 4', 4.5)}</g>`;
const pod = (x, y, r) => `<g transform="translate(${x} ${y}) rotate(${r})">${p('M-34 0c6-12 16-10 22-8 8-6 16-4 22 0 10-3 18 0 24 10-8 10-18 8-24 6-8 5-16 4-22 0-8 2-16 2-22-8z', 4.5, W)}${o(-14, 0, 4, 4, 4)}${o(2, 2, 4, 4, 4)}${o(17, 2, 4, 4, 4)}</g>`;
const DISH = { __proto__: null,
  S01: `${bowl()}${th('nori', 92, 32, 52, -6)}${th('nori', 140, 30, 52, 5)}${heap()}${th('chashu', 72, 82, 72)}${th('egg', 128, 72, 54, -15)}${th('egg', 172, 92, 54, 15)}`,
  S02: `${bowl(K)}${heap(120, 126, 0.95)}${th('chashu', 74, 78, 70)}${th('chashu', 112, 92, 62)}${th('fishcake', 158, 66, 52)}${th('egg', 172, 110, 50, 20)}`,
  S03: `${bowl()}${heap()}${th('chashu', 62, 90, 62)}${th('sprouts', 104, 62, 66, 10)}${th('sprouts', 128, 58, 60, -25)}<g>${[[160, 64], [176, 60], [168, 76], [184, 74], [152, 78], [176, 90], [160, 92], [192, 88], [146, 92], [168, 104], [184, 102]].map(([x, y]) => `<rect x="${x - 7}" y="${y - 7}" width="14" height="14" rx="5" ${S} stroke-width="4" fill="${W}"/>`).join('')}</g>${th('butter', 130, 100, 46)}`,
  S04: `${bowl()}${heap(120, 128, 0.95)}${chili(74, 74, 1.5)}${chili(136, 66, 1.6)}${[[96, 104], [108, 112], [120, 104], [132, 114], [144, 106], [110, 98]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="6" fill="${K}"/>`).join('')}${th('egg', 184, 98, 50, 15)}`,
  S05: `${bowl()}${heap()}${th('leaf', 130, 62, 80, 8)}${th('chashu', 80, 84, 64)}${th('lemon', 178, 92, 50)}`,
  S06: `<g transform="translate(-4 -2) scale(.72)">${bowl()}${heap(120, 104, 1.25)}</g>${th('nori', 82, 30, 38, -6)}<g transform="translate(118 84) scale(.5)">${bowl(K)}</g>${p('M150 62c14-2 24 4 28 18M168 76l11 5 6-11', 5)}`,
  S11: `${plate}${[56, 84, 112, 140, 168].map((x) => gyoza(x, 84, 0.95)).join('')}<g transform="translate(166 108) scale(.28)">${bowl(K)}</g>`,
  S12: `${plate}${p('M150 44c14-26 50-26 62-8 8 12-4 26-16 26', 5, W)}${nugget(78, 92, -10, 1.15)}${nugget(128, 72, 20, 1.15)}${nugget(116, 118, 5, 1.2)}${nugget(168, 104, -25, 1.1)}`,
  S13: `${bowl()}${[[70, 120], [88, 132], [110, 138], [132, 140], [154, 134], [172, 122], [100, 124], [122, 126], [144, 122], [182, 108], [60, 104]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="6" ry="3" ${S} stroke-width="3" fill="${W}"/>`).join('')}${th('chashu', 76, 74, 62)}${th('chashu', 118, 62, 62)}${th('chashu', 114, 96, 62)}${th('egg', 168, 78, 54, 15)}`,
  S14: `${bowl()}${pod(84, 74, -20)}${pod(144, 66, 15)}${pod(112, 92, 5)}${pod(170, 92, -35)}${pod(80, 112, 20)}${pod(138, 120, -8)}`,
  S21: glass(120, 90, 1, `<path d="M79 60h82l-8 100H87z" fill="${W}" ${S} stroke-width="4"/>${p('M120 148V92M120 116c-20 2-28-10-28-26 18 0 28 8 28 26zM120 108c0-18 10-28 28-28 0 18-10 28-28 28z', 5)}`),
  S22: glass(120, 90, 1, `<path d="M79 52h82l-8 108H87z" fill="${K}"/>${[[104, 84, 6], [132, 72, 5], [124, 104, 7], [104, 122, 5], [138, 130, 6], [118, 142, 4]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${W}"/>`).join('')}${p('M128 50l10-44h22', 6)}`),
  S23: glass(120, 90, 1, `${p('M79 56c14-8 26 8 40 0s28 8 42 0', 5)}${p('M88 92c10-6 20 6 32 0s22 6 32 0M92 124c9-5 18 5 28 0s20 5 28 0', 4)}${drop(206, 60, 0.8)}`),
  S31: '',
};
DISH.S31 = `<g transform="translate(-4 -6) scale(.62)">${DISH.S01}</g><g transform="translate(150 -2) scale(.5)">${glass()}${p('M79 50h82', 6)}</g><g transform="translate(112 86) scale(.54)">${plate}${[68, 104, 140, 172].map((x) => gyoza(x, 88, 0.95)).join('')}</g>`;
Object.assign(DISH, { bowl: `${bowl()}${heap(120, 100, 1.2)}`, plate, glass: glass(120, 90, 1, p('M79 50h82', 5)), egg: `${plate}${th('egg', 84, 94, 76, -12)}${th('egg', 158, 100, 76, 12)}`, chashu: `${plate}${th('chashu', 84, 92, 80)}${th('chashu', 150, 100, 80)}`, nori: `${plate}${th('nori', 120, 94, 92)}`, refill: `${heap(140, 104, 1.5)}<circle cx="44" cy="52" r="36" fill="${K}"/><path d="M44 30v44M22 52h44" stroke="${W}" stroke-width="12" stroke-linecap="round"/>` });
export const DISHES = Object.keys(DISH);

const svg = (inside, w = 64, h = 64) => `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true">${inside}</svg>`;
// "no": the ring and its bar, with the thing in front of the bar, so it can still be told what it is
const halo = (x) => `<g stroke-width="14">${x.replace(/ stroke-width="[^"]*"/g, '').replaceAll(K, W)}</g>`;
const no = (i) => `<circle cx="32" cy="32" r="28.5" stroke="${K}" stroke-width="6" fill="${W}"/><path d="M12 12 52 52" stroke="${K}" stroke-width="8"/><g transform="translate(32 32) scale(.58) translate(-32 -32)">${halo(THING[i])}${THING[i]}</g>`;
const PLUS = `<circle cx="13" cy="13" r="13" fill="${K}"/><path d="M13 6v14M6 13h14" stroke="${W}" stroke-width="5" stroke-linecap="round"/>`;
/** One sign as a picture. `s` is { k, i }: what kind, and of what. */
export function signSvg({ k, i, c }) {
  if (k === 'size') return svg((SIZE[i] || SIZE.regular)(c));
  if (LEVEL[k]) { const n = LEVELS[k].indexOf(i); return svg(LEVEL[k](k === 'spice' ? n : n + 1)); }
  if (k === 'out' || k === 'plus') {
    if (!THING[i]) return svg(SIGN.ask);
    return svg(`${k === 'out' ? no(i) : `<g transform="translate(10 10) scale(.84)">${THING[i]}</g>${PLUS}`}`);
  }
  if (k === 'wish') return i === 'ice' ? signSvg({ k: 'out', i }) : svg(THING[i] || SIGN.ask);
  return svg(SIGN[k] || SIGN.ask);
}
/** A dish as a picture: a ready-made drawing, or '' when there is none. */
export const dishSvg = (pic) => (DISH[pic] ? svg(DISH[pic], 240, 180) : '');
export const plain = (x) => x.replaceAll(W, '#fff').replaceAll(K, '#000').replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');

// ---- the shop's own photo as black dots on white, for dishes that have no drawing ----
export const own = new Map(); // dish id -> { tag, url, at }
let busy = Promise.resolve();
/** Makes them ready, once for each photo. Tickets wait for it (ready()). */
export const prepare = (menu) => { busy = busy.then(async () => {
  for (const i of menu.items) {
    const tag = i.photo ? `${i.photo.length}${i.photo.slice(-24)}` : '';
    if (!tag) own.delete(i.id);
    else if (own.get(i.id)?.tag !== tag) { try { own.set(i.id, { tag, ...await dots(i.photo) }); } catch { own.delete(i.id); } }
  }
}); };
export const ready = () => busy;
export async function load(src) { const img = new Image(); img.src = src; await img.decode(); return img; }
/** Darker and lighter parts pulled apart, then each dot black or white with the rest passed on to its neighbours. `at(w, h)` gives it
 *  in exactly that many dots, because stretching dots afterwards makes stripes. */
async function dots(photo) {
  const img = await load(photo);
  const made = new Map();
  const at = (w, h) => {
    if (made.has(w)) return made.get(w);
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const g = c.getContext('2d', { willReadFrequently: true });
    const k = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    g.drawImage(img, (w - img.naturalWidth * k) / 2, (h - img.naturalHeight * k) / 2, img.naturalWidth * k, img.naturalHeight * k);
    const px = g.getImageData(0, 0, w, h);
    const v = Float32Array.from({ length: w * h }, (_, i) => px.data[i * 4] * 0.3 + px.data[i * 4 + 1] * 0.59 + px.data[i * 4 + 2] * 0.11);
    const sorted = [...v].sort((a, b) => a - b);
    const [low, high] = [sorted[Math.floor(w * h * 0.03)], sorted[Math.floor(w * h * 0.75)]];
    for (let i = 0; i < v.length; i++) v[i] = Math.min(1, Math.max(0, (v[i] - low) / Math.max(20, high - low))) ** 0.7 * 255;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const on = v[i] > 127 ? 255 : 0;
      const e = v[i] - on;
      if (x + 1 < w) v[i + 1] += (e * 7) / 16;
      if (y + 1 < h) { if (x) v[i + w - 1] += (e * 3) / 16; v[i + w] += (e * 5) / 16; if (x + 1 < w) v[i + w + 1] += e / 16; }
      px.data.set([on, on, on, 255], i * 4);
    }
    g.putImageData(px, 0, 0);
    made.set(w, c);
    return c;
  };
  return { at, url: at(480, 360).toDataURL('image/png') };
}
