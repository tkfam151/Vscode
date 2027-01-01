// 🖨 classcode.net/pos: tickets on paper, by the way staff picked under Printer (printers.js says which exist).
// A direct way answers whether the ticket printed, so its message can say what's wrong. The print window can't.
import { baht, esc } from './menu.js';
import { allergyOf, allergyWords, holdNames } from './asks.js';
import { canAskNetwork, epsonUrl, epsonXml, epsonAnswer, starLink } from './printers.js';
import { saveSent } from './store.js';
import { qr, qrBits } from './qr.js';
import { drawing, COLOUR_WORDS } from './colour.js';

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
.tk .dish strong{display:block;font-weight:800;font-size:2em;line-height:1.16}
.tk .dish span{display:block;font-size:1.25em;font-weight:600}
.tk .dish em{display:block;font-style:normal;font-size:1.12em;padding-top:.25em}
.tk .al{background:#000;color:#fff;padding:.4em .5em .45em;margin:.45em 0 .1em}
.tk .al b{display:block;font-size:1.3em;line-height:1.2}
.tk .al span{display:block;font-size:1.35em;font-weight:800;line-height:1.25;overflow-wrap:anywhere}
.tk .dish .wo{font-weight:800;font-size:1.4em;line-height:1.25}
.tk .dish .hit,.tk .saidit{border:.12em solid #000;font-weight:700;padding:.2em .4em;margin-top:.35em}
.tk em,.tk .saidit{overflow-wrap:anywhere}
.tk .end{font-size:.95em;font-weight:700;padding-top:.7em}
.cutline{border:0;border-top:.14em dashed #000;margin:1em 0}
@media print{.tk .al{background:none;color:#000;border:.2em solid #000}.tk .mode{background:none;color:#000;border:.12em solid #000}}`;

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
/** What to leave out, in English and Thai. */
const without = (l) => (l.outEn ? [...new Set([l.outEn, l.outTh])] : []);
/** The dish has something this person can't eat, as far as staff filled in. */
const warn = (l) => (l.hit ? `THIS DISH HAS: ${holdNames(l.hit, 'en')} / จานนี้มี: ${holdNames(l.hit, 'th')}` : '');
const notes = (l) => [l.noteEn, l.noteTh !== l.noteEn && l.noteTh].filter(Boolean);
/** What the receipt says under a dish: its Thai name, its choices or the set's dishes, and the usual price in a happy hour. */
const under = (l) => [l.th !== l.en && l.th, ...(l.parts ? l.parts.map((x) => `· ${x.en}${x.noteEn || x.outEn ? ` (${[x.noteEn, x.outEn].filter(Boolean).join(', ')})` : ''}`) : [...notes(l), ...without(l)]), l.note && `“${l.note}”`, l.was && `${l.deal.en}: ${baht(l.was)} > ${baht(l.each)}`, l.who && `${FRIEND} ${l.who}`].filter(Boolean);

/** The small ticket that goes to staff: the number, the dish and what's in it. Always English and Thai. */
export const itemHtml = (o, { l, at }, again = false) => `<div class="tk" lang="en"><div class="top"><p class="no">${no(o)}</p><div><span>${LABEL[o.mode]}</span><span>${at}</span></div></div>${allergyOf(o, l) ? `<div class="al"><b>${ALLERGY}</b>${cant(allergyOf(o, l)).map((x) => `<span>${esc(x)}</span>`).join('')}</div>` : ''}
    <div class="dish"><strong>${esc(l.en)}</strong>${names(l).map((x) => `<span>${esc(x)}</span>`).join('')}${warn(l) ? `<em class="hit">${esc(warn(l))}</em>` : ''}${without(l).map((x) => `<em class="wo">${esc(x)}</em>`).join('')}${l.note ? `<em class="wo">“${esc(l.note)}”</em>` : ''}${notes(l).map((x) => `<em>${esc(x)}</em>`).join('')}${l.set ? `<em>${SET}: ${esc(l.set)}</em>` : ''}${l.who ? `<em>${FRIEND} ${l.who}</em>` : ''}</div>${o.note ? `<p class="saidit">${SAID}: “${esc(o.note)}”</p>` : ''}
    <p class="tst">${paidWords(o).join('<br/>')}</p>${again ? `<p class="again">${AGAIN}</p>` : ''}${o.first ? `<p class="again">${WITH} ${String(o.first).padStart(3, '0')}</p>` : ''}<p class="row"><span>${when(o)}</span><span>MENDOWA</span></p></div>`;

/** The receipt, which the customer keeps: every dish, the prices and how it was paid. */
export function receiptHtml(o, { again = false, logo = 'logo.png' } = {}) {
  return `<div class="tk" lang="en">${logo ? `<img src="${logo}" alt="Mendowa" width="414" height="420"/>` : '<p class="name">MENDOWA</p>'}
    <p class="title">${TITLE}</p><p class="tst">${paidWords(o).join('<br/>')}</p>${again ? `<p class="again">${AGAIN}</p>` : ''}
    <p class="no">${no(o)}</p><p class="mode">${LABEL[o.mode]}</p>${(o.allergies || []).map((a) => `<div class="al"><b>${ALLERGY}${a.who ? ` · ${FRIEND} ${a.who}` : ''}</b>${cant(a).map((x) => `<span>${esc(x)}</span>`).join('')}</div>`).join('')}
    <ul>${o.lines.map((l) => `<li><b>${l.qty}×</b><div><strong>${esc(l.en)}</strong>${under(l).map((x) => `<span>${esc(x)}</span>`).join('')}</div><div>${baht(l.qty * l.each)}</div></li>`).join('')}</ul>${o.note ? `<p class="saidit">${SAID}: “${esc(o.note)}”</p>` : ''}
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
export async function ticketDots(o, dots, again) {
  const logo = new Image();
  logo.src = 'logo.png';
  await logo.decode().catch(() => {});
  const pieces = [...itemsOf(o).map((x) => draw(o, dots, again, logo, x)), draw(o, dots, again, logo)];
  if (!o.colour) return pieces;
  const art = new Image();
  art.src = `data:image/svg+xml,${encodeURIComponent(drawing(o))}`;
  await art.decode().catch(() => {});
  return [...pieces, draw(o, dots, again, logo, { art })];
}
/** About how many lines some text takes on a ticket: enough, never too few. */
const lines = (list, per) => list.reduce((n, x) => n + Math.ceil([...String(x)].length / per), 0);
/** Room for everything on a piece, in letter heights. Long allergies and comments need more. */
const room = (o, item) => (item ? 60 + lines(item.l ? [...(allergyOf(o, item.l) ? cant(allergyOf(o, item.l)) : []), ...without(item.l), item.l.note || '', o.note || ''] : [], 11) * 2
  : 72 + (o.allergies || []).reduce((n, a) => n + 3 + lines(cant(a), 11) * 2, 0) + lines([o.note || ''], 16) * 2 + o.lines.reduce((n, l) => n + 5 + lines([l.en, ...under(l)], 11) * 1.4, 0));
/** One piece: the small ticket of `item`, the colouring ticket, or the receipt when there is none. */
function draw(o, dots, again, logo, item) {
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

  const status = () => {
    y += em * 0.5;
    const from = y;
    y = text(paidWords(o)[0], { size: 0.9, weight: 700, top: y + em * 0.25 });
    y = text(paidWords(o)[1], { size: 0.9, weight: 700 }) + em * 0.25;
    g.lineWidth = em * 0.13;
    g.strokeRect(edge, from, dots - 2 * edge, y - from);
    y += em * 0.5;
    if (again) y = text(AGAIN, { weight: 700 });
    if (item && o.first) y = text(`${WITH} ${String(o.first).padStart(3, '0')}`, { weight: 700 });
  };
  /** White on black, so nobody misses it. */
  const allergy = (a) => {
    const words = [[ALLERGY + (a.who && !item ? ` · ${FRIEND} ${a.who}` : ''), 1.2], ...cant(a).map((x) => [x, 1.35])];
    const from = y + em * 0.2;
    let to = from + em * 0.3;
    for (const [x, size] of words) { font(size, 800); to += wrap(g, x, dots - 4 * edge).length * size * em * 1.3; }
    g.fillRect(0, from, dots, to + em * 0.3 - from);
    g.fillStyle = '#fff';
    y = from + em * 0.3;
    for (const [x, size] of words) y = text(x, { size, weight: 800, step: 1.3, x: 2 * edge, wide: dots - 4 * edge });
    g.fillStyle = '#000';
    y = to + em * 0.6;
  };
  /** In a frame: something that has to be read. */
  const framed = (x) => {
    const from = y + em * 0.3;
    y = text(x, { size: 1.1, weight: 700, top: from + em * 0.2, x: 2 * edge, wide: dots - 4 * edge }) + em * 0.25;
    g.lineWidth = em * 0.12;
    g.strokeRect(edge, from, dots - 2 * edge, y - from);
    y += em * 0.3;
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
    y = text(no(o), { size: 3.6, weight: 800, step: 1.08, align: 'left' });
    text(at, { size: 1.12, weight: 700, align: 'right', top: text(LABEL[o.mode], { size: 1.12, weight: 700, align: 'right', top: top + em * 0.5, x: dots * 0.4, wide: dots * 0.6 - edge }) });
    y += em * 0.3;
    if (allergyOf(o, l)) allergy(allergyOf(o, l));
    rule();
    y = text(l.en, { size: 2, weight: 800, step: 1.16 });
    for (const x of names(l)) y = text(x, { size: 1.25, weight: 600 });
    if (warn(l)) framed(warn(l));
    for (const x of [...without(l), ...(l.note ? [`“${l.note}”`] : [])]) y = text(x, { size: 1.4, weight: 800, step: 1.25, top: y + em * 0.15 });
    for (const x of [...notes(l), ...(l.set ? [`${SET}: ${l.set}`] : []), ...(l.who ? [`${FRIEND} ${l.who}`] : [])]) y = text(x, { size: 1.12, top: y + em * 0.15 });
    y += em * 0.5;
    rule();
    if (o.note) framed(`${SAID}: “${o.note}”`);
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
      y = text(l.en, { size: 1.15, weight: 700, align: 'left', x, wide, step: 1.25 });
      for (const more of under(l)) y = text(more, { size: 0.92, align: 'left', x, wide });
      y = Math.max(y, top + em * 1.7) + em * 0.55;
    }
    dash();
    y += em * 0.5;
    if (o.note) framed(`${SAID}: “${o.note}”`);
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
  const pieces = (await ticketDots(o, PAPERS[paper].dots, again)).map(escpos); // each is cut off
  const data = new Uint8Array(pieces.reduce((n, x) => n + x.length, 0));
  pieces.reduce((n, x) => { data.set(x, n); return n + x.length; }, 0);
  let timer;
  const late = new Promise((_, no) => { timer = setTimeout(no, 12000, new PrintError('eReach')); }); // out of paper, lid open, off
  try {
    for (let i = 0; i < data.length; i += 4096) {
      const r = await Promise.race([to.device.transferOut(to.out, data.slice(i, i + 4096)), late]);
      if (r.status !== 'ok') throw new PrintError('eReach');
    }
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
  const body = epsonXml(await ticketDots(o, PAPERS[paper].dots, again));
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
  const wrong = r.ok ? epsonAnswer(await r.text().catch(() => '')) : 'eNotEpson';
  if (wrong) throw new PrintError(wrong);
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

/** Prints one ticket. Gives 'yes' when the printer said so and 'unsure' when nothing can tell us; throws a
 *  PrintError when it didn't. The window and the app have to be asked for straight after a tap. */
export async function printTicket(o, { way, paper, host }, again = false, test = null) {
  const roll = paper === 'a4' ? '80' : paper;
  if (way === 'usb') { await printUsb(o, roll, again); return 'yes'; }
  if (way === 'lan') { await printEpson(o, host, roll, again); return 'yes'; }
  if (way === 'app') return printStar(o, roll, again, test);
  printWindow(o, paper, again);
  return 'unsure';
}
