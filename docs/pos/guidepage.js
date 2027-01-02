// 📌 classcode.net/pos/guide: the picture guide for the wall (guide.js) as a finished A4 sheet on a page of its own.
// Nothing prints by itself: someone looks at it first, then taps Print, where the computer can also save it as a PDF.
// It shows the menu that is kept on this device, so a page on another device shows that one's.
import { esc } from './menu.js';
import { loadMenu, loadSettings } from './store.js';
import { prepare, ready } from './signs.js';
import { GUIDE_CSS, guideHtml } from './guide.js';
import { staffWords } from './words.js';
import { ICONS } from './art.js';
import { STAFF } from './page.js';

const MM = 96 / 25.4;
const ROOM = 279; // mm between the margins of an A4 sheet
const menu = loadMenu();
const lang = loadSettings().lang || 'en';
const w = (k) => esc(staffWords(lang)[k]);

const css = document.createElement('style');
css.textContent = `${GUIDE_CSS}
:root { color-scheme: light; --gold: #b89870; }
body { margin: 0; min-height: 100vh; background: #e9e0d1 url(flow.svg) center / cover fixed; color: #1a1714; font: 16px/1.4 "Helvetica Neue", Helvetica, Arial, "Noto Sans Thai", Thonburi, sans-serif; }
.tools { position: sticky; top: 0; z-index: 2; display: flex; align-items: center; gap: 14px; padding: 12px max(18px, env(safe-area-inset-left)); background: #fff; box-shadow: 0 1px 0 #e8e2d8; }
.tools img { width: 44px; height: 44px; }
.tools h1 { flex: 1; margin: 0; font-size: 18px; line-height: 1.25; }
.tools h1 small { display: block; font-size: 13.5px; font-weight: 400; color: #655c50; }
.tools :is(a, button) { display: inline-flex; align-items: center; gap: 9px; min-height: 46px; padding: 0 20px; border: 0; border-radius: 23px; background: #f1ebe1; color: inherit; font: inherit; font-weight: 600; text-decoration: none; white-space: nowrap; cursor: pointer; }
.tools button { background: linear-gradient(#c6a67b, #b28e61); color: #14110d; font-weight: 700; }
.tools svg { width: 22px; height: 22px; }
.tools :focus-visible { outline: 3px solid #1a1714; outline-offset: 2px; }
.desk { display: grid; justify-content: center; padding: 30px 16px 50px; overflow: hidden; }
.a4 { box-sizing: border-box; width: 210mm; min-height: 297mm; padding: 9mm 12mm; background: #fff; box-shadow: 0 2px 5px #3a2f2026, 0 18px 50px #3a2f2033; }
@media (max-width: 700px) { .tools { flex-wrap: wrap; } .tools h1 { flex: 1 0 calc(100% - 60px); } .tools :is(a, button) { flex: 1; justify-content: center; } }
@media print { body { background: none; } .tools { display: none; } .desk { display: block; padding: 0; } .a4 { zoom: 1 !important; width: auto; min-height: 0; box-shadow: none; } }`;
document.head.append(css);
document.title = 'Mendowa picture guide';
document.documentElement.lang = lang;
document.body.innerHTML = `<div class="tools"><img src="logo-mark.png" alt="" width="300" height="300"><h1>${w('guideHead')}<small>${w('guideSee')}</small></h1><a href="${STAFF}" id="back">${w('guideBack')}</a><button id="print">${ICONS.window}${w('guidePrint')}</button></div><main class="desk"><div class="a4" id="a4"></div></main>`;

const $ = (id) => document.getElementById(id);
prepare(menu); // the shop's own photos become drawings, as on the tickets
await ready();
$('a4').innerHTML = guideHtml(menu);

// a long menu gets a little smaller, so it stays on one sheet; one that is far too long takes a second one
const sheet = $('a4').firstElementChild;
const high = sheet.getBoundingClientRect().height / MM;
const one = high <= ROOM * 1.25;
if (one && high > ROOM) sheet.style.zoom = ROOM / high - 0.004;
// on one sheet the margins belong to the page itself, which leaves a browser no room for its own date and address lines
const page = document.createElement('style');
page.textContent = one ? '@page { size: A4; margin: 0 } @media print { .a4 { padding: 9mm 12mm; } }' : '@page { size: A4; margin: 9mm 12mm } @media print { .a4 { padding: 0; } }';
document.head.append(page);

/** The sheet as wide as the window allows, never bigger than paper. */
const fit = () => { $('a4').style.zoom = Math.min(1, (innerWidth - 32) / (210 * MM)); };
fit();
addEventListener('resize', fit);
$('print').addEventListener('click', () => print());
$('back').addEventListener('click', (e) => { if (history.length < 2 && opener) { e.preventDefault(); close(); } });
