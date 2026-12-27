// 🍜 classcode.net/pos: the pictures. Every dish is drawn here, seen from above (drinks from the side), and the extras a
// customer picks are drawn into the bowl.

const spots = (list, draw) => list.map(([x, y, r = 0]) => `<g transform="translate(${x} ${y}) rotate(${r})">${draw}</g>`).join('');
// each noodle is as long as the bowl is wide at that height
const strands = (n) => Array.from({ length: n }, (_, i) => {
  const y = 45 + i * 4.6;
  const half = Math.sqrt(46 ** 2 - (y - 60) ** 2) - 2;
  const x = (k) => (half * k).toFixed(1);
  return `<path stroke="${['#dba94f', '#f6dc9a', '#ebc26c'][i % 3]}" d="M${60 - half} ${y}c${x(0.33)} ${-14 + i} ${x(0.52)} ${12 - i} ${x(0.9)} ${1 - i / 2}s${x(0.64)} ${-10 + i} ${x(1.1)} ${i / 2 - 1}"/>`;
}).join('');
const NOODLES = `<g fill="none" stroke-width="3" stroke-linecap="round">${strands(9)}</g>`;
const CHASHU = '<ellipse cy="1.6" rx="15.4" ry="13" fill="#00000030"/><ellipse rx="15" ry="12.5" fill="#9d5238"/><ellipse rx="12.8" ry="10.3" fill="#dd9f82"/><path d="M-9 1c2-8 15-9 16-2S-4 7-4 1s7-4 6 0" fill="none" stroke="#f9e4d6" stroke-width="2.6" stroke-linecap="round"/><path d="M-9-6c3-3 7-4 10-4" stroke="#fff" stroke-opacity=".45" stroke-width="1.6" fill="none" stroke-linecap="round"/>';
const EGG = '<ellipse cy="1.4" rx="11.4" ry="9.4" fill="#00000028"/><ellipse rx="11" ry="9" fill="#fffdf6" stroke="#dcc49c" stroke-width="1"/><circle cx="-1" r="5.8" fill="#ee8a17"/><circle cx="-1" r="4" fill="#f6a632"/><circle cx="-2.8" cy="-1.8" r="1.6" fill="#ffe0a3"/>';
const NORI = '<rect x="-9" y="-12" width="20" height="27" rx="1.5" fill="#00000028"/><rect x="-10" y="-13.5" width="20" height="27" rx="1.5" fill="#18241d"/><path d="M-6-13v26M-1-13v26M5-13v26" stroke="#33493c" stroke-width=".9"/>';
const SPRING = '<circle r="2.8" fill="#d9efb9" stroke="#5c9a3c" stroke-width="1.7"/>';
const NARUTO = '<circle cy="1" r="8.4" fill="#00000024"/><circle r="8" fill="#fff" stroke="#efe6d8" stroke-width="1.6" stroke-dasharray="3.4 1.6"/><path d="M-3.4 1.6c-1-5.4 6-6.4 6.6-1.7S-1 4 -.6.6" fill="none" stroke="#e8638a" stroke-width="2.2" stroke-linecap="round"/>';
const CORN = '<circle r="2.6" fill="#fccf39" stroke="#d99f14" stroke-width=".6"/>';
const DROP = '<circle r="3.7" fill="#b81c08" opacity=".72"/><circle cx="-1" cy="-1" r="1" fill="#ffb08e" opacity=".8"/>';
const SPRINGS = spots([[52, 33], [61, 29], [57, 38], [66, 36], [48, 40], [70, 30]], SPRING);
const SHINE = '<path d="M22 44a43 43 0 0 1 27-26" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="3" stroke-linecap="round"/>';

// the bowls: lacquer with a gold line, or white china with a painted rim. [outside, rim line, painted band]
const SHELL = { black: ['#1d1310', '#d3a967'], red: ['#a91d15', '#efc271'], china: ['#fffdf8', '#c4241a', 1], blue: ['#fffdf8', '#2b5c9e', 1] };
const FAT = spots([[24, 62], [30, 74], [97, 62], [92, 84], [52, 100], [70, 102], [79, 26], [36, 28], [101, 50]], '<circle r="2.6" fill="#fff" fill-opacity=".2" stroke="#fff" stroke-opacity=".4" stroke-width=".7"/>') + spots([[27, 69], [95, 73], [61, 104], [43, 97], [72, 21]], '<circle r="1.4" fill="#fff" fill-opacity=".35"/>');
const vessel = (inside, fill, shell = 'black', fat = FAT) => {
  const [out, rim, band] = SHELL[shell];
  return `<circle cx="60" cy="60" r="58" fill="${out}"/>${band ? `<circle cx="60" cy="60" r="57.4" fill="none" stroke="#d9cbb6" stroke-width="1.2"/><circle cx="60" cy="60" r="54" fill="none" stroke="${rim}" stroke-width="3.4" stroke-dasharray="5 2.069"/>` : `<circle cx="60" cy="60" r="54.4" fill="none" stroke="${rim}" stroke-width="1.8"/>`}<circle cx="60" cy="60" r="50.4" fill="#2a120a"/><circle cx="60" cy="60.8" r="48.6" fill="${fill}"/><circle cx="60" cy="60.8" r="46" fill="none" stroke="#fff" stroke-opacity=".16" stroke-width="4"/>${fat}${inside}${SHINE}`;
};
const plate = (inside) => `<circle cx="60" cy="60" r="58" fill="#fffefb"/><circle cx="60" cy="60" r="57" fill="none" stroke="#ddd5c7" stroke-width="1.4"/><circle cx="60" cy="61" r="45" fill="#efe9de"/><circle cx="60" cy="60" r="44" fill="#f9f5ec"/>${inside}`;
const glass = (fill, inside = '', straw = '#c8201a') => `<ellipse cx="62" cy="109" rx="30" ry="6" fill="#0c3a5a30"/><path d="m66 60 12-54 8 3" fill="none" stroke="${straw}" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M33 18h54l-6 86q-21 9-42 0z" fill="#ffffff8c"/><path d="M34.5 33h51l-4.8 70q-20.7 8-41.4 0z" fill="${fill}"/><ellipse cx="60" cy="33" rx="25.5" ry="4.6" fill="#ffffff59"/>${inside}<path d="M33 18h54l-6 86q-21 9-42 0z" fill="none" stroke="#fff" stroke-width="2.6"/><ellipse cx="60" cy="18" rx="27" ry="4.6" fill="none" stroke="#fff" stroke-width="2.4"/><path d="m42 42 3 50" stroke="#fff" stroke-opacity=".7" stroke-width="4" stroke-linecap="round"/>`;
const ICE = spots([[52, 45, 14], [69, 50, -20], [56, 66, 38]], '<rect x="-8.5" y="-8.5" width="17" height="17" rx="4.5" fill="#fff" fill-opacity=".38" stroke="#fff" stroke-opacity=".8" stroke-width="1.3"/>');
const RICE = '<g fill="#ebe2d0">' + [[34, 50], [44, 34], [84, 44], [88, 66], [70, 90], [40, 84], [30, 68], [60, 26], [52, 44], [76, 32], [92, 54], [82, 80], [56, 92]].map(([x, y], i) => `<ellipse cx="${x}" cy="${y}" rx="3.6" ry="1.7" transform="rotate(${i * 40} ${x} ${y})"/>`).join('') + '</g>';
const PIECE = '<path d="M-13-2c1-9 12-12 19-7s9 13 3 18-15 5-19 1-4-6-3-12z" fill="#00000022"/><path d="M-13-4c1-9 12-12 19-7s9 13 3 18-15 5-19 1-4-6-3-12z" fill="#b5631f"/><path d="M-7-4c2-4 8-5 11-3M-3 5c4 2 8 0 9-3M-8 2l2 2" stroke="#eba95c" stroke-width="2.4" fill="none" stroke-linecap="round"/>';

// what staff can pick for a dish, and its picture
const DRAWN = {
  tonkotsu: () => vessel(NOODLES + spots([[90, 40, 24]], NORI) + spots([[40, 80, -12], [61, 88, 8]], CHASHU) + spots([[86, 72, -30]], EGG) + SPRINGS, '#f4dca6', 'red'),
  shoyu: () => vessel(NOODLES + spots([[30, 40, -24]], NORI) + spots([[78, 82, 14]], CHASHU) + spots([[45, 85]], NARUTO) + spots([[90, 57, 20]], EGG) + SPRINGS, '#a8602a', 'china'),
  miso: () => vessel(NOODLES + spots([[40, 80, -8]], CHASHU) + spots([[84, 78, -14]], EGG) + spots([[80, 40], [87, 45], [82, 49], [90, 53], [76, 46], [86, 37], [74, 38], [92, 45]], CORN) + SPRINGS, '#e0a244'),
  spicy: () => vessel(NOODLES + spots([[32, 44], [88, 50], [66, 92], [92, 66], [36, 58], [78, 33], [26, 62]], DROP) + spots([[44, 82, -8]], CHASHU) + spots([[82, 78, 24]], EGG) + SPRINGS, '#dc4d1c', 'red'),
  shio: () => vessel(NOODLES + spots([[90, 44, 20]], NORI) + spots([[38, 80]], NARUTO) + spots([[72, 85, 10]], CHASHU) + SPRINGS, '#f7e6a6', 'blue'),
  tsukemen: () => plate(`<g transform="translate(-9 -8)">${NOODLES}</g>` + spots([[42, 33, -10]], EGG)) + `<g transform="translate(56 56) scale(.52)">${vessel(spots([[44, 60]], CHASHU) + spots([[76, 54], [70, 72], [84, 68]], SPRING), '#84471f', 'red', '')}</g>`,
  gyoza: () => plate(spots([[60, 29], [60, 44], [60, 59], [60, 74], [60, 89]], '<path d="M-27 7c3-15 51-15 54 0-9 5-45 5-54 0z" fill="#00000018"/><path d="M-27 5c3-15 51-15 54 0-9 5-45 5-54 0z" fill="#f7e2b8" stroke="#c98d43" stroke-width="1.3"/><path d="M-22 3c9 4 35 4 44 0" stroke="#b5651d" stroke-width="3.4" fill="none" stroke-linecap="round"/><path d="M-14-5v4M-5-7v4M5-7v4M14-5v4" stroke="#d6ad6b" stroke-width="1.4"/>')),
  karaage: () => plate(spots([[44, 44, 10], [71, 40, 80], [38, 67, 150], [64, 66, 30], [54, 87, 200]], PIECE) + '<path d="M80 84a15 15 0 0 1 16-22z" fill="#fbdc45" stroke="#fff8cf" stroke-width="2.2"/>'),
  donburi: () => vessel(RICE + spots([[48, 52, -14], [71, 56, 12], [57, 75, 4]], CHASHU) + spots([[60, 60], [66, 68], [52, 63], [76, 72], [44, 67]], SPRING), '#fffdf8', 'black', ''),
  edamame: () => plate(spots([[46, 40, 24], [73, 48, -34], [43, 64, -12], [71, 73, 30], [52, 87, 4]], '<path d="M-20 0c4-8 9-3 12-6s7-2 9 0 9-1 19 6c-5 7-10 4-13 6s-8 3-11 0-12 1-16-6z" fill="#77ad3e" stroke="#4d7c22" stroke-width="1.2"/><g fill="#9ed163"><circle cx="-9" r="3.7"/><circle r="4.1"/><circle cx="9" r="3.7"/></g>')),
  greentea: () => glass('#a8bd3a', ICE, '#0b7d4b'),
  cola: () => glass('#4a1d0d', ICE),
  water: () => glass('#a9d9f0', ICE, '#14629f'),
  bowl: () => vessel('', '#e2b46c', 'red'),
  dish: () => plate(''),
  glass: () => glass('#f3c56a', ICE),
};
export const DRAWINGS = Object.keys(DRAWN);

// where an extra lands in the bowl; the soup shows it as soon as it's picked
const ADDED = {
  refill: `<g fill="none" stroke-width="3.2" stroke-linecap="round" stroke="#c99a45" transform="translate(60 56)"><circle r="19" fill="#eec878" stroke="none"/>${[17, 13, 9, 5].map((r, i) => `<path d="M${-r} 0a${r} ${r * 0.8} 0 0 1 ${r * 2} 0a${r} ${r * 0.8} 0 0 1 ${-r * 1.7} ${r * 0.5}" stroke="${i % 2 ? '#e0b35d' : '#fae0a0'}" transform="rotate(${i * 50})"/>`).join('')}</g>`,
  chashu: spots([[62, 62, -10], [78, 66, 16]], CHASHU),
  egg: spots([[36, 48, 18], [47, 58, -20]], EGG),
  nori: spots([[20, 60, -14], [30, 72, -26]], NORI),
};

/** A dish's picture: its photo if staff added one, or its drawing with the picked extras in it. */
export function picture(item, extras = [], fresh = '') {
  if (item.photo) return `<img class="photo" src="${item.photo}" alt="">`;
  const drawn = DRAWN[item.art] || DRAWN.dish;
  const top = Object.keys(ADDED).filter((e) => extras.includes(e)).map((e) => `<g class="${e === fresh ? 'drop' : ''}">${ADDED[e]}</g>`).join('');
  return `<svg viewBox="0 0 120 120" aria-hidden="true" focusable="false">${drawn()}${top}</svg>`;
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

export const STEAM = '<svg class="steam" viewBox="0 0 120 60" fill="none" stroke-width="6" stroke-linecap="round" aria-hidden="true"><path d="M34 56c-13-15 11-23 0-42"/><path d="M60 52c-13-16 11-25 0-46"/><path d="M86 56c-13-15 11-23 0-42"/></svg>';
export const CHOPSTICKS = '<svg class="hashi" viewBox="0 0 20 120" aria-hidden="true"><path d="M5 2h4.4l-1.2 114H6.4zM11.6 2H16l-2.2 114H12z" fill="#7c1a12"/><path d="M5 2h4.4l-.1 12H5.2zM11.6 2H16l-.3 12h-4z" fill="#d9ab62"/></svg>';
