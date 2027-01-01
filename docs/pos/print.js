// 🖨 classcode.net/pos: tickets on paper, by the way staff picked under Printer (printers.js says which exist).
// A direct way answers whether the ticket printed, so its message can say what's wrong. The print window can't.
import { baht, esc } from './menu.js';
import { allergyOf, allergyWords, holdNames } from './asks.js';
import { canAskNetwork, epsonUrl, epsonXml, epsonAnswer, epsonNear, starLink } from './printers.js';
import { saveSent } from './store.js';
import { qr, qrBits } from './qr.js';
import { drawing, COLOUR_WORDS } from './colour.js';
import { dishSvg, load, own, plain, ready, signSvg } from './signs.js';
import { holdSvg } from './art.js';
import { HOLDS, isUsual, signWords } from './menu.js';
import { clock } from './place.js';

export const PAPERS = { 80: { page: '80mm', wide: 72, dots: 576 }, 58: { page: '58mm', wide: 48, dots: 384 }, a4: { page: 'A4', wide: 76, dots: 576 } };
/** Something staff can fix. `word` is what words.js calls it. */
export class PrintError extends Error { constructor(word) { super(word); this.word = word; } }

// sizes in em, so one layout fits the screen, a roll and the printer's dots
export const TICKET_CSS = `
.tk{box-sizing:border-box;background:#fff;color:#000;text-align:center;line-height:1.32;font-family:"Helvetica Neue",Helvetica,Arial,"Noto Sans Thai",Thonburi,"Leelawadee UI","Hiragino Sans","Noto Sans JP","Noto Sans CJK JP",sans-serif}
.tk *{box-sizing:border-box;margin:0;padding:0}
.tk img{display:block;width:6.4em;height:auto;margin:0 auto}
.tk .name{font-weight:800;font-size:2em}
.tk .tst{border:.13em solid #000;font-weight:700;font-size:.84em;padding:.25em .3em;margin:.7em 0 .5em}
.tk .again{font-weight:700;font-size:.95em}
.tk .mode{background:#000;color:#fff;font-weight:700;font-size:1.32em;padding:.24em .4em;margin-top:.1em}
.tk .no{font-weight:800;font-size:5.6em;line-height:1.08;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.tk ul{list-style:none;border:dashed #000;border-width:.1em 0;padding:.35em 0;margin-top:.6em;text-align:left}
.tk li{display:grid;grid-template-columns:2em 1fr auto;column-gap:.35em;padding:.38em 0;break-inside:avoid}
.tk li>b{font-size:1.32em;line-height:1.12}
.tk li strong{display:block;font-size:1.12em;line-height:1.22}
.tk li span{display:block;font-size:.9em}
.tk .sum{display:flex;justify-content:space-between;align-items:baseline;font-weight:800;font-size:1.16em;padding-top:.5em}
.tk .sum b{font-size:1.45em}
.tk .row{display:flex;justify-content:space-between;gap:1em;font-size:.86em}
.tk .title{font-weight:800;font-size:1.5em;margin-top:.45em}
.tk .top{display:flex;justify-content:space-between;align-items:center;text-align:right;font-weight:700}
.tk .top .no{font-size:3.6em}
.tk .top span{display:block;font-size:1.12em}
.tk .dish{border:solid #000;border-width:.14em 0;margin-top:.35em;padding:.55em 0 .6em}
.tk .dish strong{display:block;font-weight:800;font-size:1.5em;line-height:1.16;padding-top:.15em}
.tk .dish .also{display:block;font-size:1.05em;font-weight:600}
.tk .dish em{display:block;font-style:normal;font-size:1.12em;padding-top:.25em}
.tk svg{display:block;width:100%;height:100%}
.tk .al{--paper:#000;display:flex;gap:.5em;align-items:center;background:#000;color:#fff;padding:.5em;margin:.45em 0 .1em;text-align:left}
.tk .al>i{flex:none;width:4.6em;height:4.6em}
.tk .al>div{flex:1;min-width:0}
.tk .al b{display:block;font-size:1.05em;line-height:1.2}
.tk .foods{display:flex;flex-wrap:wrap;gap:.3em .5em}
.tk .foods u{width:5.1em;text-align:center;text-decoration:none;line-height:1.1;font-weight:800}
.tk .foods u.typ{display:flex;align-items:center;gap:.4em;width:100%;text-align:left}
.tk .foods i{display:block;flex:none;width:4em;height:4em;margin:0 auto}
.tk .foods u.typ i{margin:0}
.tk .foods small{display:block;font-size:.86em;overflow-wrap:anywhere}
.tk .foods u.typ small{font-size:1.25em;min-width:0}
.tk .md{display:flex;align-items:center;gap:.5em}
.tk .md i{width:4.1em;height:4.1em}
.tk .md b{font-size:1.5em}
.tk .tbl{display:flex;align-items:center;justify-content:center;gap:.6em;border:.14em solid #000;margin:.35em 0;padding:.3em;font-weight:700;text-align:left;line-height:1.15}
.tk .tbl i{flex:none;width:3.4em;height:3.4em}
.tk .tbl b{font-size:3em;line-height:1;font-weight:800;font-variant-numeric:tabular-nums}
.tk .pic{display:flex;align-items:center;justify-content:center;gap:.5em}
.tk .pic i{flex:none;width:15em;height:11.25em}
.tk .pic i img{width:100%}
.tk .nb{flex:none;display:grid;place-items:center;min-width:2em;height:2em;padding:0 .3em;border-radius:1em;background:#000;color:#fff;font-size:2.9em;line-height:1;font-weight:800;font-variant-numeric:tabular-nums}
.tk li .nb{display:inline-grid;font-size:1em;min-width:1.5em;height:1.5em;margin-right:.3em;vertical-align:middle}
.tk .cs{display:flex;flex-wrap:wrap;justify-content:center;gap:.4em;padding-top:.5em}
.tk .cs u{width:5.4em;padding:.3em .2em .25em;border:.12em solid #000;border-radius:.5em;text-decoration:none;line-height:1.12;font-weight:700}
.tk .cs u.us{border-color:transparent;font-weight:400}
.tk .cs i{display:block;width:4.5em;height:4.5em;margin:0 auto .15em}
.tk .cs small{display:block;font-size:.77em;overflow-wrap:anywhere}
.tk .askit{display:flex;align-items:center;gap:.5em;border:.12em solid #000;text-align:left;font-weight:800;font-size:1em;padding:.3em .4em;margin-top:.5em}
.tk .askit i{flex:none;width:4em;height:4em}
.tk .askit span{flex:1;min-width:0;font-size:1.3em;line-height:1.25;overflow-wrap:anywhere}
.tk .hit{display:flex;align-items:center;justify-content:center;gap:.4em;border:.25em solid #000;font-weight:800;padding:.3em .4em;margin-top:.45em}
.tk .hit i{flex:none;width:3.6em;height:3.6em}
.tk .hit span{flex:1;min-width:0;font-size:.95em;line-height:1.2}
.tk .whose{display:flex;align-items:center;justify-content:center;gap:.4em;padding-top:.4em}
.tk .whose i{width:2.4em;height:2.4em}
.tk .whose b{font-size:2em;line-height:1}
.tk .money{display:flex;align-items:center;justify-content:center;gap:.6em}
.tk .money i{flex:none;width:3.4em;height:3.4em}
.tk .dish .wo{font-weight:800;font-size:1.4em;line-height:1.25}
.tk em{overflow-wrap:anywhere}
.tk .end{font-size:.95em;font-weight:700;padding-top:.7em}
.cutline{border:0;border-top:.14em dashed #000;margin:1em 0}
@media print{.tk .al{--paper:#fff;background:none;color:#000;border:.25em solid #000}.tk .nb{background:none;color:#000;border:.1em solid #000}.tk .mode{background:none;color:#000;border:.12em solid #000}}`;

const when = (o) => new Date(o.at).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const no = (o) => String(o.n).padStart(3, '0');
const LABEL = {
  dine_in: 'Eat here / ทานที่ร้าน', takeout: 'Takeaway / กลับบ้าน', cash: 'Cash / เงินสด', qr: 'PromptPay / พร้อมเพย์', card: 'Card / บัตร', truemoney: 'TrueMoney / ทรูมันนี่', touchngo: 'Touch ’n Go',
};
/** Whether it was paid, on the ticket: nothing here can see money arrive, so staff decide. */
const PAID = {
  test: ['TEST TICKET: NOT PAID', 'ตั๋วทดสอบ ไม่มีการจ่ายเงินจริง'], wait: ['STAFF: CHECK THE PAYMENT', 'พนักงาน: ตรวจการจ่ายเงินก่อน'],
  due: ['NOT PAID YET', 'ยังไม่ได้จ่ายเงิน'], paid: ['PAID', 'จ่ายแล้ว'], void: ['CANCELLED', 'ยกเลิกแล้ว'],
};
const paidWords = (o) => PAID[o.state === 'wait' && o.way === 'cash' ? 'due' : o.state] || PAID.test;
const changeWords = (o) => (o.owed ? 'STAFF: GIVE THE CHANGE / พนักงาน: ให้เงินทอน' : 'Change / เงินทอน');
const MEMBER = 'Member points / แต้มสมาชิก';
const SET = 'Set / เซต';
const FRIEND = 'Friend / เพื่อน';
const WITH = 'Together with / มาพร้อมกับ';
const AGAIN = 'PRINTED AGAIN / พิมพ์ซ้ำ';
const TITLE = 'RECEIPT / ใบเสร็จ';
const TAX = 'Not a tax invoice / ไม่ใช่ใบกำกับภาษี';
const THANKS = { en: 'Thank you! Please keep this.', th: 'ขอบคุณ กรุณาเก็บใบนี้ไว้', ja: 'ありがとうございます。この控えをお持ちください。' };
const thanks = (o) => THANKS[o.lang] || THANKS.en;

const JOIN = { en: 'Join free: scan this and use the same phone number. Your points are waiting.', th: 'สมัครฟรี: สแกนแล้วใช้เบอร์โทรเดิม แต้มรออยู่แล้ว', ja: '入会無料：読み取って同じ電話番号でご登録ください。ポイントが待っています。' };
const join = (o) => JOIN[o.lang] || JOIN.en;
/** What came off: the coupon and the points. */
const offs = (o) => [o.off?.coupon && [`Coupon / คูปอง${o.off.label ? `: ${o.off.label}` : ''}`, o.off.coupon], o.off?.pointsBaht && [`${o.off.points} points / แต้ม`, o.off.pointsBaht]].filter(Boolean).map(([a, b]) => [a, `-${baht(b)}`]);

/** One small ticket for each dish: two bowls are two tickets, the extras are on the ticket of their dish, and a set gives one for each of its dishes. */
export const itemsOf = (o) => o.lines.flatMap((l) => Array.from({ length: l.qty }, () => (l.parts ? l.parts.map((x) => ({ ...x, set: l.en, who: l.who, ...(l.note && { note: l.note }) })) : l)).flat()).map((l, i, all) => ({ l, at: `${i + 1}/${all.length}` }));
const names = (l) => [l.th !== l.en && l.th, l.ja !== l.en && l.ja].filter(Boolean);
const ALLERGY = 'ALLERGY / แพ้อาหาร';
const SAID = 'Comment / ข้อความ';
/** An allergy in English and Thai, once where both read the same. */
const cant = (a) => [...new Set([allergyWords(a, 'en'), allergyWords(a, 'th')])];
/** Its foods, each with its two names, and what was typed. */
const foods = (a) => a.ids.map((id) => { const x = HOLDS.find((y) => y.id === id); return { svg: holdSvg(id), en: x.en, th: x.th }; });
/** What to leave out, in English and Thai. */
const without = (l) => (l.outEn ? [...new Set([l.outEn, l.outTh])] : []);
/** The dish has something this person can't eat, as far as staff filled in. */
const warn = (l) => (l.hit ? `THIS DISH HAS: ${holdNames(l.hit, 'en')} / จานนี้มี: ${holdNames(l.hit, 'th')}` : '');
const notes = (l) => [l.noteEn, l.noteTh !== l.noteEn && l.noteTh].filter(Boolean);
/** What the receipt says under a dish: its Thai name, its choices or the set's dishes, and the usual price in a happy hour. */
const under = (l) => [l.th !== l.en && l.th, ...(l.parts ? l.parts.map((x) => `· ${x.en}${x.noteEn || x.outEn || x.sayEn ? ` (${[x.noteEn, x.outEn, x.sayEn].filter(Boolean).join(', ')})` : ''}`) : [...notes(l), ...without(l), ...(l.sayEn ? [...new Set([l.sayEn, l.sayTh])] : [])]), l.note && `“${l.note}”`, l.was && `${l.deal.en}: ${baht(l.was)} > ${baht(l.each)}`, l.who && `${FRIEND} ${l.who}`].filter(Boolean);

const two = (x) => [...new Set([x.en, x.th])];
const SHOW = { dine_in: 'eat', takeout: 'bag' };
/** The table, or when it is picked up: beside its sign, large. */
const PLACE = { table: 'Table / โต๊ะ', clock: 'Pick up / รับเวลา' };
const placed = (o) => (o.table ? { k: 'table', says: String(o.table) } : o.get ? { k: 'clock', says: clock(o.get) } : null);
const placeHtml = (o) => { const x = placed(o); return x ? `<div class="tbl">${pic({ k: x.k })}<b>${x.says}</b><span>${PLACE[x.k].replace(' / ', '<br>')}</span></div>` : ''; };
const MONEY = { paid: 'paid', wait: 'unpaid' };
const ALLERGIC = { k: 'warn' };
const ASKS = { k: 'ask' }; // words that were typed: someone who can read them has to
const pic = (x) => `<i>${signSvg(x)}</i>`;
const words = (x) => two(x).map((y) => `<small>${esc(y)}</small>`).join('');
/** White on black with the warning triangle, and a picture of each food. */
const allergyHtml = (a, item) => `<div class="al">${pic(ALLERGIC)}<div><b>${ALLERGY}${a.who && !item ? ` · ${FRIEND} ${a.who}` : ''}</b><div class="foods">${foods(a).map((x) => `<u><i>${x.svg}</i>${words(x)}</u>`).join('')}${a.other ? `<u class="typ">${pic(ASKS)}<small>${esc(a.other)}</small></u>` : ''}</div></div></div>`;
const askHtml = (x) => `<p class="askit">${pic(ASKS)}<span>${esc(x)}</span></p>`;
const dishHtml = (l) => { const d = l.own ? (own.get(l.id) ? `<img src="${own.get(l.id).url}" alt="">` : '') : dishSvg(l.pic); return l.num ? `<div class="pic"><b class="nb">${l.num}</b>${d ? `<i>${d}</i>` : ''}</div>` : ''; };
/** What to do, as pictures with small words. An order from before the pictures has the words alone. */
const todo = (l) => (l.signs ? (l.signs.length ? `<div class="cs">${l.signs.map((x) => `<u${isUsual(x) ? ' class="us"' : ''}>${pic(x)}${words(signWords(x))}</u>`).join('')}</div>` : '') : [...without(l), ...notes(l)].map((x) => `<em>${esc(x)}</em>`).join(''));

/** The small ticket that goes to staff: the number, and the dish and what to do as pictures, for who can't read the words. The words are always English and Thai. */
export const itemHtml = (o, { l, at }, again = false) => `<div class="tk" lang="en"><div class="top"><p class="no">${no(o)}</p><div class="md"><div><span>${LABEL[o.mode].replace(' / ', '<br>')}</span><b>${at}</b></div>${pic({ k: SHOW[o.mode] })}</div></div>${placeHtml(o)}${allergyOf(o, l) ? allergyHtml(allergyOf(o, l), true) : ''}
    <div class="dish">${dishHtml(l)}<strong>${esc(l.en)}</strong>${names(l).length ? `<span class="also">${names(l).map(esc).join(' · ')}</span>` : ''}${l.hit ? `<div class="hit">${pic(ALLERGIC)}${l.hit.map((id) => `<i>${holdSvg(id)}</i>`).join('')}${pic({ k: 'has' })}<span>${esc(warn(l))}</span></div>` : ''}${todo(l)}${l.note ? askHtml(`“${l.note}”`) : ''}${l.set ? `<em>${SET}: ${esc(l.set)}</em>` : ''}${l.who ? `<div class="whose">${pic({ k: 'who' })}<b>${l.who}</b><small>${FRIEND} ${l.who}</small></div>` : ''}</div>${o.note ? askHtml(`${SAID}: “${o.note}”`) : ''}
    <div class="tst money">${MONEY[o.state] ? pic({ k: MONEY[o.state] }) : ''}<p>${paidWords(o).join('<br/>')}</p></div>${again ? `<p class="again">${AGAIN}</p>` : ''}${o.first ? `<p class="again">${WITH} ${String(o.first).padStart(3, '0')}</p>` : ''}<p class="row"><span>${when(o)}</span><span>MENDOWA</span></p></div>`;

/** The receipt, which the customer keeps: every dish, the prices and how it was paid. */
export function receiptHtml(o, { again = false, logo = 'logo.png' } = {}) {
  return `<div class="tk" lang="en">${logo ? `<img src="${logo}" alt="Mendowa" width="414" height="420"/>` : '<p class="name">MENDOWA</p>'}
    <p class="title">${TITLE}</p><p class="tst">${paidWords(o).join('<br/>')}</p>${again ? `<p class="again">${AGAIN}</p>` : ''}
    <p class="no">${no(o)}</p><p class="mode">${LABEL[o.mode]}</p>${placeHtml(o)}${(o.allergies || []).map((a) => allergyHtml(a)).join('')}
    <ul>${o.lines.map((l) => `<li><b>${l.qty}×</b><div><strong>${l.num ? `<b class="nb">${l.num}</b>` : ''}${esc(l.en)}</strong>${under(l).map((x) => `<span>${esc(x)}</span>`).join('')}</div><div>${baht(l.qty * l.each)}</div></li>`).join('')}</ul>${o.note ? askHtml(`${SAID}: “${o.note}”`) : ''}
    ${offs(o).map(([a, b]) => `<p class="row"><span>${esc(a)}</span><span>${b}</span></p>`).join('')}<p class="sum"><span>Total / รวม</span><b>${baht(o.total)}</b></p>
    <p class="row"><span>${LABEL[o.way]}</span>${o.cashIn ? `<span>${baht(o.cashIn)}</span>` : ''}</p>${o.change ? `<p class="row"${o.owed ? ' style="font-weight:800"' : ''}><span>${changeWords(o)}</span><span>${baht(o.change)}</span></p>` : ''}${o.member ? `<p class="row"><span>${MEMBER}</span></p>` : ''}
    <p class="row"><span>${when(o)}</span><span>${esc(o.key || '')}</span></p><p class="row"><span>${TAX}</span></p>
    ${o.join ? `<div class="join">${qr(o.join).replace('<svg ', '<svg style="display:block;width:9em;height:9em;margin:.5em auto 0" ')}<p class="end">${join(o)}</p></div>` : ''}<p class="end">${thanks(o)}</p></div>`;
}
/** The colouring ticket that a kids' order gets. */
const colourHtml = (o) => `<div class="tk" lang="en"><p class="title">${COLOUR_WORDS[0]}</p>${drawing(o).replace('<svg ', '<svg style="display:block;width:22em;height:auto;margin:.6em auto 0" ')}<p class="end">${COLOUR_WORDS[1]}</p><p class="row"><span>${no(o)}</span><span>MENDOWA</span></p></div>`;
/** Everything that comes out for one order, in this order: the small tickets, the receipt, and a colouring ticket for kids. */
export const piecesHtml = (o, more = {}) => [...itemsOf(o).map((x) => itemHtml(o, x, more.again)), receiptHtml(o, more), ...(o.colour ? [colourHtml(o)] : [])];

// ---- the browser's print window ----
function printWindow(o, paper, again) {
  const box = document.getElementById('paper');
  const p = PAPERS[paper];
  box.style.width = `${p.wide}mm`;
  box.style.fontSize = `${p.wide / 24}mm`;
  const pieces = piecesHtml(o, { again });
  // each piece is a page of its own length, so a receipt printer cuts between them. Where the browser can't mix
  // lengths, or on A4, they come out as one strip with lines to tear along.
  const apart = paper !== 'a4' && globalThis.CSS?.supports?.('page', 'p0');
  box.innerHTML = apart ? pieces.map((x, i) => `<section style="page:p${i}${i ? ';break-before:page' : ''}">${x}</section>`).join('') : pieces.join('<hr class="cutline">');
  const long = (el) => Math.ceil((el.offsetHeight * 25.4) / 96) + 8; // as long as the ticket, so a roll doesn't feed a whole empty page
  document.getElementById('page-size').textContent = paper === 'a4' ? '@page{size:A4;margin:12mm}'
    : apart ? [...box.children].map((el, i) => `@page p${i}{size:${p.page} ${Math.max(long(el), 45)}mm;margin:3mm 0 0}`).join('')
      : `@page{size:${p.page} ${Math.max(long(box), 90)}mm;margin:3mm 0 0}`;
  print();
}

/** The picture guide for the wall, on A4 (guide.js). */
export async function printGuide(menu) {
  await ready();
  const { guideHtml, GUIDE_CSS } = await import('./guide.js');
  const box = document.getElementById('paper');
  box.style.width = '186mm';
  box.innerHTML = `<style>${GUIDE_CSS}</style>${guideHtml(menu)}`;
  document.getElementById('page-size').textContent = '@page{size:A4;margin:9mm 12mm}';
  print();
}

// ---- a receipt printer on USB ----
let usb = null; // { device, out }
async function openUsb(device) {
  if (!device.opened) await device.open();
  if (!device.configuration) await device.selectConfiguration(1);
  for (const face of device.configuration.interfaces) {
    const alt = face.alternates.find((a) => a.interfaceClass === 7 && a.endpoints.some((e) => e.direction === 'out' && e.type === 'bulk'));
    if (!alt) continue;
    if (!face.claimed) await device.claimInterface(face.interfaceNumber);
    if (alt.alternateSetting) await device.selectAlternateInterface(face.interfaceNumber, alt.alternateSetting);
    usb = { device, out: alt.endpoints.find((e) => e.direction === 'out' && e.type === 'bulk').endpointNumber };
    return usb;
  }
  throw new Error('not a printer');
}
/** Staff press Connect: the browser asks which USB printer. */
export const connectUsb = async () => openUsb(await navigator.usb.requestDevice({ filters: [{ classCode: 7 }] }));
/** A printer staff connected before, with no question. */
export async function findUsb() {
  if (!navigator.usb) return null;
  if (usb?.device.opened) return usb;
  for (const d of await navigator.usb.getDevices()) { try { return await openUsb(d); } catch { /* another device */ } }
  return null;
}
if (typeof navigator !== 'undefined' && navigator.usb) navigator.usb.addEventListener('disconnect', (e) => { if (usb?.device === e.device) usb = null; });

// ---- the ticket as black and white dots: Thai prints on any printer this way, whatever letters it has inside ----
const FONT = '"Helvetica Neue",Helvetica,Arial,"Noto Sans Thai",Thonburi,"Leelawadee UI","Hiragino Sans","Noto Sans JP","Noto Sans CJK JP",sans-serif';
/** Lines that fit: Thai and Japanese have no spaces, so the words are found first. */
function wrap(g, text, wide) {
  const words = typeof Intl.Segmenter === 'function' ? [...new Intl.Segmenter('th', { granularity: 'word' }).segment(text)].reduce((all, { segment: x }) => { if (all.length && (/^[”’"',.!?…)」。、]+$/.test(x) || /^[“‘(「]+$/.test(all.at(-1)))) all.push(all.pop() + x); else all.push(x); return all; }, []) : text.split(/(?<=\s)/);
  const lines = [''];
  for (const word of words) for (const bit of g.measureText(word).width > wide ? [...word] : [word]) {
    if (lines.at(-1) && g.measureText((lines.at(-1) + bit).trimEnd()).width > wide) lines.push('');
    lines[lines.length - 1] += lines.at(-1) ? bit : bit.trimStart();
  }
  return lines.map((l) => l.trimEnd()).filter(Boolean);
}
const asUrl = (svg) => `data:image/svg+xml,${encodeURIComponent(svg)}`;
/** Every picture that an order's tickets need, black on white, and white on black for the allergy box. */
async function pictures(o) {
  await ready();
  const all = new Map();
  const put = (svg, dark) => {
    if (!svg || all.has(dark ? `!${svg}` : svg)) return;
    const [, w, h] = /viewBox="0 0 (\d+) (\d+)"/.exec(svg);
    const k = 512 / w; // some browsers draw it at its own size first, so that has to be large
    const x = (dark ? svg.replaceAll('var(--paper,#fff)', '#000').replaceAll('currentColor', '#fff').replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ') : plain(svg)).replace('<svg ', `<svg width="${w * k}" height="${h * k}" `);
    all.set(dark ? `!${svg}` : svg, load(asUrl(x)).catch(() => null));
  };
  for (const k of ['warn', 'ask', 'who', 'eat', 'bag', 'paid', 'unpaid', 'has', 'table', 'clock']) put(signSvg({ k }));
  for (const k of ['warn', 'ask']) put(signSvg({ k }), true);
  for (const a of o.allergies || []) for (const x of foods(a)) { put(x.svg, true); put(x.svg); }
  for (const l of o.lines.flatMap((x) => x.parts || [x])) { if (!l.own) put(dishSvg(l.pic)); for (const x of l.signs || []) put(signSvg(x)); }
  for (const [k, img] of all) all.set(k, await img);
  return all;
}
export async function ticketDots(o, dots, again) {
  const logo = new Image();
  logo.src = 'logo.png';
  await logo.decode().catch(() => {});
  const art = await pictures(o);
  const pieces = [...itemsOf(o).map((x) => draw(o, dots, again, logo, x, art)), draw(o, dots, again, logo, undefined, art)];
  if (!o.colour) return pieces;
  const kids = await load(asUrl(drawing(o))).catch(() => new Image());
  return [...pieces, draw(o, dots, again, logo, { art: kids }, art)];
}
/** About how many lines some text takes on a ticket: enough, never too few. */
const lines = (list, per) => list.reduce((n, x) => n + Math.ceil([...String(x)].length / per), 0);
/** Room for everything on a piece, in letter heights. Long allergies and comments need more. */
const foodRoom = (a) => (a ? 9 + Math.ceil(a.ids.length / 3) * 8 + lines([a.other], 9) * 2 : 0);
const room = (o, item) => (o.table || o.get ? 5 : 0) + (item ? 78 + (item.l ? foodRoom(allergyOf(o, item.l)) + Math.ceil((item.l.signs?.length || 0) / 4) * 11 + lines([...without(item.l), ...notes(item.l), item.l.note || '', o.note || '', item.l.en, ...names(item.l)], 9) * 2 : 0)
  : 80 + (o.allergies || []).reduce((n, a) => n + foodRoom(a), 0) + lines([o.note || ''], 16) * 2 + o.lines.reduce((n, l) => n + 5 + lines([l.en, ...under(l)], 11) * 1.4, 0));
/** One piece: the small ticket of `item`, the colouring ticket, or the receipt when there is none. */
function draw(o, dots, again, logo, item, art) {
  const em = dots / 24;
  const edge = em * 0.4;
  const c = Object.assign(document.createElement('canvas'), { width: dots, height: Math.ceil(em * room(o, item)) });
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = g.strokeStyle = '#000';
  g.textBaseline = 'middle';
  let y = em * 0.3;
  const font = (size, weight) => { g.font = `${weight} ${size * em}px ${FONT}`; };
  // one piece of text from x, `wide` across; gives back where it ends
  const text = (str, { size = 1, weight = 400, x = edge, wide = dots - 2 * edge, align = 'center', top = y, step = 1.32 } = {}) => {
    font(size, weight);
    g.textAlign = align;
    for (const l of wrap(g, str, wide)) { g.fillText(l, align === 'center' ? x + wide / 2 : align === 'right' ? x + wide : x, top + (size * em * step) / 2); top += size * em * step; }
    return top;
  };
  const dash = () => { g.lineWidth = em * 0.12; g.setLineDash([em * 0.45, em * 0.3]); g.beginPath(); g.moveTo(edge, y); g.lineTo(dots - edge, y); g.stroke(); g.setLineDash([]); };
  const sides = (left, right, opt) => { const end = text(left, { ...opt, align: 'left', wide: dots * 0.6 }); text(right, { ...opt, align: 'right' }); y = end; };

  /** A picture, `wide` by `high` letters large. */
  const stamp = (key, x, top, wide, high = wide) => { const img = typeof key === 'string' ? art.get(key) : key; if (img) g.drawImage(img, Math.round(x), Math.round(top), Math.round(wide * em), Math.round(high * em)); };
  const sign = (x, ...at) => stamp(signSvg(x), ...at);
  const box = (x, top, wide, high, w = 0.12) => { g.lineWidth = em * w; g.strokeRect(x + (em * w) / 2, top + (em * w) / 2, wide - em * w, high - em * w); };
  const disc = (n, x, mid, size) => { font(size, 800); const wide = Math.max(size * em * 2, g.measureText(n).width + size * em * 0.7); const r = size * em; g.beginPath(); g.arc(x + r, mid, r, Math.PI / 2, (Math.PI * 3) / 2); g.arc(x + wide - r, mid, r, (Math.PI * 3) / 2, Math.PI / 2); g.fill(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(n, x + wide / 2, mid + size * em * 0.04); g.fillStyle = '#000'; return wide; };

  const status = () => {
    y += em * 0.5;
    const from = y;
    const money = item && MONEY[o.state];
    const x = money ? edge + em * 4 : edge;
    y = text(paidWords(o)[0], { size: 0.9, weight: 700, top: y + em * 0.25, x, wide: dots - edge - x });
    y = text(paidWords(o)[1], { size: 0.9, weight: 700, x, wide: dots - edge - x }) + em * 0.25;
    if (money) { y = Math.max(y, from + em * 3.8); sign({ k: money }, edge + em * 0.4, from + em * 0.2, 3.4); }
    box(edge, from, dots - 2 * edge, y - from);
    y += em * 0.5;
    if (again) y = text(AGAIN, { weight: 700 });
    if (item && o.first) y = text(`${WITH} ${String(o.first).padStart(3, '0')}`, { weight: 700 });
  };
  /** White on black with the warning triangle and a picture of each food, so nobody misses it. */
  const allergy = (a) => {
    const from = y + em * 0.2;
    const x0 = edge + em * 5.2;
    const cell = em * 5.9;
    const each = foods(a);
    // measured first, drawn after the black is there
    const paint = (really) => {
      const say = (str, opt) => { if (really) return text(str, opt); font(opt.size, opt.weight); return opt.top + wrap(g, str, opt.wide).length * opt.size * em * (opt.step || 1.32); };
      let end = say(ALLERGY + (a.who && !item ? ` · ${FRIEND} ${a.who}` : ''), { size: 1.05, weight: 800, align: 'left', x: x0, wide: dots - x0 - edge, top: from + em * 0.35 }) + em * 0.15;
      for (let i = 0; i < each.length; i += 3) {
        const top = end;
        each.slice(i, i + 3).forEach((f, n) => { const x = x0 + n * cell; if (really) stamp(`!${f.svg}`, x + (cell - 4.2 * em) / 2, top, 4.2); let at = top + em * 4.3; for (const w of two(f)) at = say(w, { size: 0.9, weight: 800, step: 1.15, x, wide: cell, top: at }); end = Math.max(end, at + em * 0.3); });
      }
      if (a.other) { const top = end; if (really) stamp(`!${signSvg(ASKS)}`, x0, top, 4); end = Math.max(top + em * 4.2, say(a.other, { size: 1.3, weight: 800, align: 'left', x: x0 + em * 4.5, wide: dots - x0 - em * 5, top: top + em * 0.5, step: 1.25 }) + em * 0.3); }
      return Math.max(end, from + em * 5.4);
    };
    const to = paint(false) + em * 0.2;
    g.fillRect(0, from, dots, to - from);
    g.fillStyle = '#fff';
    stamp(`!${signSvg(ALLERGIC)}`, edge, from + em * 0.5, 4.6);
    paint(true);
    g.fillStyle = '#000';
    y = to + em * 0.5;
  };
  /** Words that were typed, with the sign to ask someone who can read them. */
  const typed = (x) => {
    const from = y + em * 0.35;
    const left = edge + em * 4.8;
    sign(ASKS, edge + em * 0.4, from + em * 0.3, 4);
    y = Math.max(from + em * 4.6, text(x, { size: 1.3, weight: 800, align: 'left', step: 1.25, top: from + em * 0.35, x: left, wide: dots - edge - em * 0.4 - left }) + em * 0.3);
    box(edge, from, dots - 2 * edge, y - from);
    y += em * 0.35;
  };
  const place = () => {
    const x = placed(o);
    if (!x) return;
    const from = y;
    font(3, 800);
    const number = g.measureText(x.says).width;
    const [en, thai] = PLACE[x.k].split(' / ');
    font(1, 700);
    const said = Math.max(g.measureText(en).width, g.measureText(thai).width) + em * 0.2;
    const left = (dots - number - said - em * 4.8) / 2;
    sign({ k: x.k }, left, from + em * 0.3, 3.4);
    text(x.says, { size: 3, weight: 800, align: 'left', x: left + em * 4, wide: number * 1.1, top: from + em * 0.5, step: 1 });
    text(thai, { size: 1, weight: 700, align: 'left', x: left + em * 4.7 + number, wide: said, step: 1.15, top: text(en, { size: 1, weight: 700, align: 'left', x: left + em * 4.7 + number, wide: said, step: 1.15, top: from + em * 0.85 }) });
    box(edge, from, dots - 2 * edge, em * 4, 0.14);
    y = from + em * 4.5;
  };
  const rule = () => { g.fillRect(edge, y, dots - 2 * edge, em * 0.14); y += em * 0.6; };
  if (item?.art) {
    y = text(COLOUR_WORDS[0], { size: 1.3, weight: 800 }) + em * 0.4;
    const wide = dots - 2 * edge;
    if (item.art.naturalWidth) { const high = (wide * item.art.naturalHeight) / item.art.naturalWidth; g.drawImage(item.art, edge, y, wide, high); y += high; }
    y = text(COLOUR_WORDS[1], { weight: 700 }) + em * 0.3;
    sides(no(o), 'MENDOWA', { size: 0.9 });
    y += em * 0.3;
  } else if (item) {
    const { l, at } = item;
    const top = y;
    y = text(no(o), { size: 3.6, weight: 800, step: 1.15, align: 'left' });
    sign({ k: SHOW[o.mode] }, dots - edge - em * 4.1, top, 4.1);
    const [en, thai] = LABEL[o.mode].split(' / ');
    const beside = { align: 'right', x: dots * 0.35, wide: dots * 0.65 - edge - em * 4.6 };
    text(at, { ...beside, size: 1.5, weight: 800, step: 1.15, top: text(thai, { ...beside, size: 1.05, weight: 700, step: 1.2, top: text(en, { ...beside, size: 1.05, weight: 700, step: 1.2, top }) }) });
    y += em * 0.3;
    place();
    if (allergyOf(o, l)) allergy(allergyOf(o, l));
    rule();
    const photo = l.own ? own.get(l.id)?.at(Math.round(15 * em), Math.round(11.25 * em)) : dishSvg(l.pic);
    if (l.num) {
      font(2.9, 800);
      const badge = Math.max(5.8 * em, g.measureText(l.num).width + 2 * em);
      const x = (dots - badge - (photo ? 15.5 * em : 0)) / 2;
      disc(String(l.num), x, y + em * 5.6, 2.9);
      if (photo) { stamp(photo, x + badge + em * 0.5, y, 15, 11.25); y += em * 11.4; } else y += em * 11.4;
    }
    y = text(l.en, { size: 1.5, weight: 800, step: 1.16, top: y + em * 0.1 });
    if (names(l).length) y = text(names(l).join(' · '), { size: 1.05, weight: 600 });
    if (l.hit) {
      const from = y + em * 0.3;
      let x = edge + em * 0.5;
      for (const svg of [signSvg(ALLERGIC), ...l.hit.slice(0, 2).map(holdSvg), signSvg({ k: 'has' })]) { stamp(svg, x, from + em * 0.5, 3.6); x += em * 4; }
      y = Math.max(from + em * 4.6, text(warn(l), { size: 0.95, weight: 800, align: 'left', step: 1.2, x, wide: dots - edge - em * 0.4 - x, top: from + em * 0.5 }) + em * 0.4);
      box(edge, from, dots - 2 * edge, y - from, 0.25);
      y += em * 0.3;
    }
    const cells = l.signs || [];
    const wide = em * 5.7;
    for (let i = 0; i < cells.length; i += 4) {
      const some = cells.slice(i, i + 4);
      const from = y + em * 0.4;
      const left = (dots - some.length * wide) / 2;
      const ends = some.map((x, n) => { let end = from + em * 4.9; sign(x, left + n * wide + em * 0.6, from + em * 0.25, 4.5); for (const word of two(signWords(x))) end = text(word, { size: 0.78, weight: isUsual(x) ? 400 : 700, step: 1.15, x: left + n * wide + em * 0.2, wide: wide - em * 0.4, top: end }); return end; });
      y = Math.max(...ends) + em * 0.2;
      some.forEach((x, n) => { if (!isUsual(x)) box(left + n * wide + em * 0.1, from, wide - em * 0.2, y - from, 0.13); });
    }
    if (!l.signs) for (const x of [...without(l), ...notes(l)]) y = text(x, { size: 1.12, top: y + em * 0.15 });
    if (l.note) typed(`“${l.note}”`);
    if (l.set) y = text(`${SET}: ${l.set}`, { size: 1.12, top: y + em * 0.15 });
    if (l.who) { y += em * 0.4; sign({ k: 'who' }, dots / 2 - em * 6, y, 2.4); text(String(l.who), { size: 2, weight: 800, align: 'left', x: dots / 2 - em * 3, top: y, step: 1.2 }); text(`${FRIEND} ${l.who}`, { size: 1, align: 'left', x: dots / 2 - em * 1, top: y + em * 0.6 }); y += em * 2.5; }
    y += em * 0.5;
    rule();
    if (o.note) { y -= em * 0.5; typed(`${SAID}: “${o.note}”`); y += em * 0.3; }
    y -= em * 0.5;
    status();
    sides(when(o), 'MENDOWA', { size: 0.9 });
    y += em * 0.3;
  } else {
  if (logo.naturalWidth) { const w = em * 6.4; const h = (w * logo.naturalHeight) / logo.naturalWidth; g.drawImage(logo, (dots - w) / 2, y, w, h); y += h; } else y = text('MENDOWA', { size: 2, weight: 800 });
    y = text(TITLE, { size: 1.5, weight: 800, top: y + em * 0.4 });
    status();
    y = text(no(o), { size: 5.6, weight: 800, step: 1.08 });
    g.fillRect(0, y, dots, em * 2.2);
    g.fillStyle = '#fff';
    text(LABEL[o.mode], { size: 1.32, weight: 700, top: y + em * 0.25 });
    g.fillStyle = '#000';
    y += em * 2.8;
    place();
    for (const a of o.allergies || []) allergy(a);
    dash();
    y += em * 0.45;
    for (const l of o.lines) {
      const x = edge + em * 2.6;
      const top = y;
      const money = baht(l.qty * l.each);
      font(1.1, 400);
      const wide = dots - x - edge - g.measureText(money).width - em * 0.5;
      text(`${l.qty}×`, { size: 1.35, weight: 700, align: 'left', top, step: 1.2 });
      text(money, { size: 1.1, align: 'right', top });
      const mark = l.num ? disc(String(l.num), x, top + em * 0.72, 0.72) + em * 0.3 : 0;
      y = text(l.en, { size: 1.15, weight: 700, align: 'left', x: x + mark, wide: wide - mark, step: 1.25 });
      for (const more of under(l)) y = text(more, { size: 0.92, align: 'left', x, wide });
      y = Math.max(y, top + em * 1.7) + em * 0.55;
    }
    dash();
    y += em * 0.5;
    if (o.note) { y -= em * 0.5; typed(`${SAID}: “${o.note}”`); y += em * 0.3; }
    for (const [a, b] of offs(o)) sides(a, b, { size: 0.95 });
    const sumTop = y;
    text('Total / รวม', { size: 1.16, weight: 800, align: 'left', top: sumTop + em * 0.35 });
    y = text(baht(o.total), { size: 1.7, weight: 800, align: 'right', top: sumTop }) + em * 0.1;
    sides(LABEL[o.way], o.cashIn ? baht(o.cashIn) : '', { size: 0.9 });
    if (o.change) sides(changeWords(o), baht(o.change), { size: 0.9, weight: o.owed ? 800 : 400 });
    if (o.member) sides(MEMBER, '', { size: 0.9 });
    sides(when(o), o.key || '', { size: 0.9 });
    y = text(TAX, { size: 0.9, align: 'left' });
    if (o.join) {
      const q = qrBits(o.join);
      const cell = Math.max(2, Math.floor((em * 9) / q.length));
      const x = Math.round((dots - cell * q.length) / 2);
      y = Math.ceil(y + em * 0.9);
      q.forEach((r, i) => r.forEach((on, j) => { if (on) g.fillRect(x + j * cell, y + i * cell, cell, cell); }));
      y = text(join(o), { weight: 700, top: y + cell * q.length + em * 0.5 });
    }
    y = text(thanks(o), { weight: 700, top: y + em * 0.7 }) + em * 0.3;
  }

  const high = Math.min(c.height, Math.ceil(y));
  const px = g.getImageData(0, 0, dots, high).data;
  const row = dots / 8;
  const bits = new Uint8Array(row * high);
  for (let i = 0; i < dots * high; i++) if (px[i * 4] * 0.3 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.11 < 205) bits[Math.floor(i / dots) * row + ((i % dots) >> 3)] |= 0x80 >> (i % dots) % 8;
  return { row, high, bits };
}

/** ESC/POS: start, the picture in strips (GS v 0), feed, cut. */
export function escpos({ row, high, bits }) {
  const out = [0x1b, 0x40, 0x1b, 0x61, 0x01];
  for (let y = 0; y < high; y += 128) {
    const h = Math.min(128, high - y);
    out.push(0x1d, 0x76, 0x30, 0, row & 255, row >> 8, h & 255, h >> 8, ...bits.subarray(y * row, (y + h) * row));
  }
  out.push(0x1b, 0x64, 3, 0x1d, 0x56, 66, 0);
  return new Uint8Array(out);
}

async function printUsb(o, paper, again) {
  const to = await findUsb();
  if (!to) throw new PrintError('eUsb');
  const drawn = await ticketDots(o, PAPERS[paper].dots, again);
  const pieces = drawn.map(escpos); // each is cut off
  const data = new Uint8Array(pieces.reduce((n, x) => n + x.length, 0));
  pieces.reduce((n, x) => { data.set(x, n); return n + x.length; }, 0);
  let timer;
  const late = new Promise((_, no) => { timer = setTimeout(no, 12000, new PrintError('eReach')); }); // out of paper, lid open, off
  try {
    for (let i = 0; i < data.length; i += 4096) {
      const r = await Promise.race([to.device.transferOut(to.out, data.slice(i, i + 4096)), late]);
      if (r.status !== 'ok') throw new PrintError('eReach');
    }
    took(drawn);
  } catch {
    to.device.close().catch(() => {});
    usb = null;
    throw new PrintError('eReach');
  } finally { clearTimeout(timer); }
}

// ---- an Epson printer on the shop's network (ePOS-Print). The only request this page ever makes itself:
// the ticket, to the address staff typed. ----
async function printEpson(o, host, paper, again) {
  const { url, plain } = epsonUrl(host, canAskNetwork());
  const drawn = await ticketDots(o, PAPERS[paper].dots, again);
  const body = epsonXml(drawn);
  let r;
  try {
    r = await fetch(url, {
      method: 'POST', body, credentials: 'omit', signal: AbortSignal.timeout(20000), ...(plain ? { targetAddressSpace: 'local' } : {}),
      headers: { 'Content-Type': 'text/xml; charset=utf-8', 'If-Modified-Since': 'Thu, 01 Jan 1970 00:00:00 GMT', SOAPAction: '""' },
    });
  } catch {
    const allowed = plain && (await navigator.permissions?.query({ name: 'local-network-access' }).catch(() => null))?.state;
    throw new PrintError(allowed === 'denied' ? 'eDenied' : plain ? 'eReach' : 'eTrust');
  }
  const answer = r.ok ? await r.text().catch(() => '') : '';
  const wrong = r.ok ? epsonAnswer(answer) : 'eNotEpson';
  if (wrong) throw new PrintError(wrong);
  took(drawn, epsonNear(answer));
}

// ---- Star's PassPRNT app. It comes back by opening this page again, perhaps in a new tab: pos.js reads its
// answer there and passes it on here through this device's storage. ----
function printStar(o, paper, again, test) {
  saveSent({ n: o.n, day: o.day, test: test || null, at: Date.now() });
  const back = new URL('/pos/', location.origin).href;
  location.href = starLink(piecesHtml(o, { again, logo: '' }).join('<hr class="cutline"/>'), TICKET_CSS, PAPERS[paper].dots, back);
  return new Promise((yes, fail) => {
    let left = false;
    const end = (run, x) => { clearTimeout(timer); removeEventListener('storage', heard); document.removeEventListener('visibilitychange', seen); run(x); };
    const heard = (e) => { if (e.key === 'mendowa-pos-answer' && e.newValue) { const { wrong } = JSON.parse(e.newValue); if (wrong) end(fail, new PrintError(wrong)); else end(yes, 'yes'); } };
    const seen = () => { if (document.hidden) { left = true; clearTimeout(timer); } else if (left) timer = setTimeout(end, 3000, yes, 'unsure'); };
    let timer = setTimeout(end, 4000, fail, new PrintError('eNoApp')); // the app never opened
    addEventListener('storage', heard);
    document.addEventListener('visibilitychange', seen);
  });
}

/** What the last print took: millimetres of roll, and whether the printer said its paper is nearly out (paper.js). */
export const used = { mm: 0, near: null };
const DOTS = 8; // in a millimetre
const took = (pieces, near = null) => Object.assign(used, { mm: Math.round(pieces.reduce((n, x) => n + x.high / DOTS + 12, 0)), near });

/** Prints one ticket. Gives 'yes' when the printer said so and 'unsure' when nothing can tell us; throws a
 *  PrintError when it didn't. The window and the app have to be asked for straight after a tap. */
export async function printTicket(o, { way, paper, host }, again = false, test = null) {
  const roll = paper === 'a4' ? '80' : paper;
  Object.assign(used, { mm: 0, near: null });
  if (way === 'usb') { await printUsb(o, roll, again); return 'yes'; }
  if (way === 'lan') { await printEpson(o, host, roll, again); return 'yes'; }
  const about = () => took(itemsOf(o).map(() => ({ high: 90 * DOTS })).concat({ high: (110 + o.lines.length * 14) * DOTS })); // no printer to ask: about as long as they come out
  if (way === 'app') { about(); return printStar(o, roll, again, test); }
  if (paper !== 'a4') about();
  printWindow(o, paper, again);
  return 'unsure';
}
