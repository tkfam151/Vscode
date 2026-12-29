// 🖍 classcode.net/pos: the colouring ticket that comes with a kids' order: one drawing for the order, picked by chance,
// and never the same one twice in a row. Our own drawings, as lines only, so they print on any receipt printer. Each
// has a line for a name.
const steam = (x) => `<path d="M${x} 60c-10-12 10-18 0-32"/>`;
const eye = (x, y) => `<circle cx="${x}" cy="${y}" r="8" fill="#000" stroke="none"/><circle cx="${x + 3}" cy="${y - 3}" r="2.6" fill="#fff" stroke="none"/>`;
const page = (d) => `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="470" viewBox="0 0 480 470" fill="#fff" stroke="#000" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">${d}<path d="M130 446h222" stroke-width="3" stroke-dasharray="1 9"/></svg>`;
const thin = (d) => `<g fill="none" stroke-width="4">${d}</g>`;
const star = (x, y, k = 1) => `<path transform="translate(${x} ${y}) scale(${k})" d="M0-14l4 9 10 1-8 7 3 10-9-6-9 6 3-10-8-7 10-1z"/>`;
const smile = (x, y, w = 14) => `<path d="M${x - w} ${y}c${w * 0.4} ${w} ${w * 1.6} ${w} ${w * 2} 0" fill="none" stroke-width="4"/>`;
const dot = (x, y) => `<circle cx="${x}" cy="${y}" r="4.5" fill="#000" stroke="none"/>`;
const cloud = (x, y, k = 1) => `<path transform="translate(${x} ${y}) scale(${k})" d="M-40 14c-16 0-18-22-2-24 0-20 28-24 34-8 14-10 34 0 30 14 18 0 18 18 2 18z"/>`;
const swirl = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}"/><path d="M${x + r * 0.5} ${y}c0-${r * 0.7}-${r}-${r * 0.6}-${r * 0.9} ${r * 0.1}s${r * 1.1} ${r * 0.5} ${r * 1}-${r * 0.2}" fill="none" stroke-width="3"/>`;

/** The drawings by name. An order keeps the name of its own, so printing it again gives the same one. */
export const DRAWINGS = {
  bowl: page(`<g fill="none">${steam(150)}${steam(200)}${steam(118)}</g>
<path d="M318 14 262 150M344 22 280 154" stroke-width="9"/><path d="M318 14 262 150M344 22 280 154" stroke="#fff" stroke-width="2"/>
<path d="M92 150c0-26 26-44 52-44 22 0 40 12 48 26 10-16 30-26 52-26 30 0 56 20 56 46z"/>
<rect x="312" y="74" width="58" height="92" rx="5" transform="rotate(9 341 120)"/><path d="M326 96l34 5M322 118l34 5" fill="none" stroke-width="3"/>
<circle cx="140" cy="136" r="33"/><circle cx="140" cy="136" r="15"/>
<path d="M210 116c10-8 18 2 28-4s12-14 24-8 6 16 14 24-2 20-10 26 0 18-16 16-14-8-26-4-18-2-18-14-10-10-8-20 4-10 12-16z" /><path d="M250 142c0-12-20-10-18 2s26 10 26-6-24-22-36-12" fill="none" stroke-width="4"/>
<ellipse cx="226" cy="166" rx="172" ry="26"/>
<path d="M76 168c14-10 28 10 42 0s28 10 42 0 28 10 42 0 28 10 42 0 28 10 42 0 28 10 42 0 20 8 40 0" fill="none"/>
<path d="M54 168c0 92 60 156 118 168h108c58-12 118-76 118-168-24 18-96 26-172 26S78 186 54 168z"/>
<path d="M166 336h120l-8 24H174z"/>
<path d="M66 214c50 18 110 24 160 24s110-6 160-24" fill="none" stroke-width="3"/>
<g>${eye(184, 268)}${eye(268, 268)}<path d="M206 282c6 16 34 16 40 0z"/><ellipse cx="160" cy="288" rx="13" ry="8"/><ellipse cx="292" cy="288" rx="13" ry="8"/></g>
<path d="M364 352c-8-44 34-70 62-62 30 8 44 40 34 66-28 14-70 12-96-4z"/><path d="M372 330c10-6 12 6 22-2s12 6 22-2 12 6 22-2 10 4 18-2" fill="none" stroke-width="4"/><path d="M394 346c4 6 14 6 18 0" fill="none" stroke-width="4"/><circle cx="388" cy="340" r="4" fill="#000" stroke="none"/><circle cx="420" cy="340" r="4" fill="#000" stroke="none"/>
<path d="M20 350c0-26 20-46 44-46s44 20 44 46c0 8-88 8-88 0z"/><circle cx="50" cy="334" r="4" fill="#000" stroke="none"/><circle cx="78" cy="334" r="4" fill="#000" stroke="none"/><path d="M58 340c3 4 9 4 12 0" fill="none" stroke-width="4"/><path d="M44 350h40v14H44z" fill="#fff"/>
<path d="M30 396l6 12 13 2-10 9 3 13-12-7-12 7 3-13-10-9 13-2zM446 392l6 12 13 2-10 9 3 13-12-7-12 7 3-13-10-9 13-2z"/>`),
  cat: page(`${star(66, 70)}${star(414, 92, 1.2)}${star(52, 230, 0.8)}
<path d="M352 330c56 10 76-40 52-70-14-18-38-4-28 14 10 20-14 28-34 18z"/>
<path d="M150 250c-34 50-36 140-8 160h196c28-20 26-110-8-160z"/>
<ellipse cx="240" cy="346" rx="62" ry="56"/>
<path d="M130 92 146 24l54 34c26-8 54-8 80 0l54-34 16 68c18 28 20 60 8 88-18 42-64 62-118 62s-100-20-118-62c-12-28-10-60 8-88z"/>
<path d="M150 72l6-24 22 16M330 72l-6-24-22 16" stroke-width="4"/>
${eye(192, 144)}${eye(288, 144)}<path d="M232 170h16l-8 9z" fill="#000"/>${thin('<path d="M240 180c-2 16-26 16-30 4M240 180c2 16 26 16 30 4M150 166l-48-8M150 180l-46 8M330 166l48-8M330 180l46 8"/>')}
<path d="M140 232c60 24 140 24 200 0l6 20c-64 26-148 26-212 0z"/><circle cx="240" cy="268" r="17"/><path d="M224 268h32M240 272v10" stroke-width="4"/>
<path d="M132 300c-46-8-62-60-52-96 6-22 40-20 44 2 4 24 8 36 34 46z"/>${thin('<path d="M90 210v14M106 206v14"/>')}
<path d="M166 330h148c0 44-28 66-52 70h-44c-24-4-52-26-52-70z"/><ellipse cx="240" cy="330" rx="74" ry="13"/>${thin('<path d="M184 330c8-8 14 6 22 0s14 6 22 0 14 6 22 0 14 6 22 0 14 4 20 0M210 304c-6-10 8-14 0-24M240 304c-6-10 8-14 0-24M270 304c-6-10 8-14 0-24"/>')}
<path d="M150 340c-14 4-18 26-4 34 12 6 26-2 30-12M330 340c14 4 18 26 4 34-12 6-26-2-30-12"/>`),
  dino: page(`${cloud(90, 62)}${cloud(424, 58, 0.8)}
<path d="M18 408h444" fill="none"/><path d="M40 408c0-26 14-40 20-60 6 20 20 34 20 60M424 408c0-20 10-30 14-46 6 16 16 26 16 46"/>
<path d="M196 92l-26-14-2 28-28-2 6 28-28 6 14 24-24 14 20 20-22 20 22 16-22 22 26 12-20 26 26 6-16 28 26 2" />
<path d="M206 84c30-34 92-40 130-18 36 20 48 56 28 78-14 14-36 18-62 18 0 30 14 58 16 92 4 60-8 104-22 128H172c-66 8-126-20-150-104 34 36 74 40 104 18 26-20 32-62 32-104 0-50 18-80 48-108z"/>
${eye(270, 104)}<circle cx="352" cy="98" r="3.5" fill="#000" stroke="none"/><path d="M280 136c26 8 58 6 84-8" fill="none"/><ellipse cx="250" cy="128" rx="11" ry="7" stroke-width="4"/>
<path d="M246 200c-26 50-26 130-6 182M318 262c-26 10-56 10-82 4M314 312c-26 8-58 8-84 2M304 356c-24 6-46 6-68 2" fill="none" stroke-width="3"/>
<path d="M150 408c0-26 14-38 34-38s34 12 34 38zM246 408c0-26 14-38 34-38s34 12 34 38z"/>${thin('<path d="M172 408v-10M194 408v-10M268 408v-10M290 408v-10"/>')}
<path d="M340 138c8 34-6 64 4 100s-4 60 2 90M356 134c8 36-6 66 4 104s-4 60 2 90M371 126c8 38-6 70 4 110s-4 62 2 92" fill="none" stroke-width="4"/>
<path d="M286 236c26-6 52 2 70 18l12-4 0 12 10 4-8 10c-28 12-60 6-84-10z"/>
<path d="M304 328h134c0 42-22 68-44 76h-46c-22-8-44-34-44-76z"/><path d="M304 328c0-7 30-12 67-12s67 5 67 12-30 12-67 12-67-5-67-12z" fill="none"/>${thin('<path d="M316 356c34 12 76 12 110 0"/>')}`),
  boat: page(`<circle cx="398" cy="70" r="34"/>${thin('<path d="M398 20V8M398 132v-12M448 70h14M334 70h14M434 34l9-9M353 115l9-9M434 106l9 9M353 25l9 9"/>')}${cloud(96, 60, 0.9)}
<path d="M240 74v154" stroke-width="8"/><path d="M252 82c60 20 88 70 92 128h-92z"/><path d="M228 100c-46 24-66 62-70 110h70z"/>${swirl(286, 168, 22)}
<path d="M240 74l34-14-34-14z"/>
<path d="M66 284c4-66 54-88 90-62 24 18 32 40 30 62z"/><path d="M88 238c10-4 10 8 20 4s10 8 20 4 10 8 20 4 10 6 20 4" fill="none" stroke-width="4"/>${dot(112, 258)}${dot(142, 258)}${smile(127, 264, 8)}
<path d="M176 284c0-70 58-96 96-66 26 20 38 44 36 66z"/><path d="M196 236c12-4 12 8 24 4s12 8 24 4 12 8 24 4 12 6 24 4" fill="none" stroke-width="4"/>${dot(226, 258)}${dot(260, 258)}${smile(243, 264, 10)}
<path d="M300 284c0-54 44-74 76-52 22 16 30 34 28 52z"/><path d="M314 248c10-4 10 6 20 2s10 6 20 2 10 6 20 2 8 4 18 2" fill="none" stroke-width="4"/>${dot(338, 264)}${dot(366, 264)}${smile(352, 269, 7)}
<path d="M42 280h396c-10 52-40 78-72 84H114c-32-6-62-32-72-84z"/><path d="M54 306h372" fill="none" stroke-width="4"/><circle cx="150" cy="334" r="12"/><circle cx="240" cy="334" r="12"/><circle cx="330" cy="334" r="12"/>
<path d="M14 372c20-18 38 14 60 0s38 14 60 0 38 14 60 0 38 14 60 0 38 14 60 0 38 14 60 0 38 14 60 0 20 8 32 0M14 420c20-14 38 10 60 0M400 420c20-14 38 10 60 0" fill="none"/>
<path d="M112 408c18-20 48-20 64-2l20-14v32l-20-12c-18 16-46 16-64-4z"/>${dot(130, 406)}<path d="M296 412c18-20 48-20 64-2l20-14v32l-20-12c-18 16-46 16-64-4z"/>${dot(314, 410)}`),
  cart: page(`${star(60, 48)}${star(420, 48)}
<path d="M70 120 100 50h280l30 70z"/><path d="M156 50l-16 70M212 50l-8 70M268 50l8 70M324 50l16 70" fill="none"/>
<path d="M70 120c0 26 34 26 34 0 0 26 34 26 34 0 0 26 34 26 34 0 0 26 34 26 34 0 0 26 34 26 34 0 0 26 34 26 34 0 0 26 34 26 34 0 0 26 34 26 34 0 0 26 34 26 34 0 0 26 34 26 34 0"/>
<path d="M92 140v136M388 140v136" stroke-width="9"/>
<path d="M126 142v14" /><ellipse cx="126" cy="184" rx="22" ry="28"/><path d="M106 172h40M104 186h44M108 200h36M118 212h16" fill="none" stroke-width="3"/>
<path d="M354 142v14"/><ellipse cx="354" cy="184" rx="22" ry="28"/><path d="M334 172h40M332 186h44M336 200h36M346 212h16" fill="none" stroke-width="3"/>
<path d="M176 276c-4-40 20-62 64-62s68 22 64 62z"/><circle cx="240" cy="184" r="42"/><path d="M196 172c4-40 84-40 88 0-28-10-60-10-88 0z"/><path d="M196 172l-20 8 14 10" stroke-width="4"/>${eye(224, 192)}${eye(256, 192)}${smile(240, 206, 11)}
<path d="M178 252c-20-4-26-24-14-38M302 252c20-4 26-24 14-38" fill="none"/><path d="M164 214l-10-24M316 214l10-24" fill="none" stroke-width="7"/>
<path d="M56 276h368v26H56z"/><path d="M76 302h328v82H76z"/>
<path d="M106 254h52c0 14-8 20-14 22h-24c-6-2-14-8-14-22zM322 254h52c0 14-8 20-14 22h-24c-6-2-14-8-14-22z"/>${thin('<path d="M124 244c-6-8 6-12 0-20M142 244c-6-8 6-12 0-20M340 244c-6-8 6-12 0-20M358 244c-6-8 6-12 0-20"/>')}
<path d="M120 320h240c0 30-26 50-60 50H180c-34 0-60-20-60-50z"/><path d="M140 334c10-8 16 6 26 0s16 6 26 0 16 6 26 0 16 6 26 0 16 6 26 0 16 6 26 0 16 6 26 0 10 4 16 0" fill="none" stroke-width="4"/>
<circle cx="136" cy="396" r="30"/><circle cx="136" cy="396" r="8"/><circle cx="344" cy="396" r="30"/><circle cx="344" cy="396" r="8"/>${thin('<path d="M136 366v22M136 404v22M106 396h22M144 396h22M344 366v22M344 404v22M314 396h22M352 396h22"/>')}<path d="M404 320h52" stroke-width="9"/>`),
  picnic: page(`${cloud(110, 54)}${cloud(370, 66, 1.1)}
<path d="M18 372c60-60 130-70 200-40 70-40 180-40 244 40" fill="none"/>
<path d="M78 336c-14 0-20-16-12-30l54-98c8-14 28-14 36 0l54 98c8 14 2 30-12 30z"/><path d="M106 336v-46h64v46z"/>${eye(118, 262)}${eye(158, 262)}${smile(138, 274, 10)}
<path d="M66 300c-18-4-26-18-28-34M210 300c18-4 26-18 28-34" fill="none"/><path d="M112 336v22h-14M164 336v22h14" fill="none"/>
<path d="M262 250c0-20 16-30 36-30h108c20 0 36 10 36 30v70c0 12-8 18-18 18H280c-10 0-18-6-18-18z"/><path d="M250 252c-6-44 34-70 74-62 24-20 96-14 122 20 14 20 14 46 2 54-14 8-26-6-40 0s-26 8-40 0-26-6-38 0-26 6-38 2-28 0-42-14z"/><path d="M290 208l-14 40M330 194l-14 56M372 190l-10 60M412 198l-6 54" fill="none" stroke-width="4"/>${eye(326, 292)}${eye(376, 292)}${smile(351, 304, 11)}
<path d="M290 338v20h-14M414 338v20h14" fill="none"/>
<path d="M30 380h420l-22 46H52z"/><path d="M100 380l-10 46M170 380l-6 46M240 380v46M310 380l6 46M380 380l10 46M42 402h396" fill="none" stroke-width="3"/>
<path d="M214 392c0-16 10-26 26-26s26 10 26 26z"/>${star(240, 118, 1.5)}<path d="M200 160c-12-18-34-8-28 8 4 12 20 18 28 28 8-10 24-16 28-28 6-16-16-26-28-8z"/>`),
};
const NAMES = Object.keys(DRAWINGS);
/** The drawing of an order. An order from before there were several has the bowl. */
export const drawing = (o) => (Object.hasOwn(DRAWINGS, o.colour) ? DRAWINGS[o.colour] : DRAWINGS.bowl);
/** One by chance, but not the one that came out last. */
export function pickDrawing(last, chance = Math.random) {
  const some = NAMES.filter((n) => n !== last);
  return some[Math.floor(chance() * some.length)];
}
export const COLOUR_WORDS = ['Colour me in! / ระบายสีกันเถอะ!', 'My name / ชื่อของฉัน'];
