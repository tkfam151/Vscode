// 🖍 classcode.net/pos: the colouring ticket that comes with a kids' order. Our own drawing, as lines only, so it prints
// on any receipt printer: a smiling ramen bowl with its friends, and a line for a name.
const steam = (x) => `<path d="M${x} 60c-10-12 10-18 0-32"/>`;
const eye = (x, y) => `<circle cx="${x}" cy="${y}" r="8" fill="#000" stroke="none"/><circle cx="${x + 3}" cy="${y - 3}" r="2.6" fill="#fff" stroke="none"/>`;
export const COLOUR = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="470" viewBox="0 0 480 470" fill="#fff" stroke="#000" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">
<g fill="none">${steam(150)}${steam(200)}${steam(118)}</g>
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
<path d="M30 396l6 12 13 2-10 9 3 13-12-7-12 7 3-13-10-9 13-2zM446 392l6 12 13 2-10 9 3 13-12-7-12 7 3-13-10-9 13-2z"/>
<path d="M130 436h222" stroke-width="3" stroke-dasharray="1 9"/></svg>`;
export const COLOUR_WORDS = ['Colour me in! / ระบายสีกันเถอะ!', 'My name / ชื่อของฉัน'];
