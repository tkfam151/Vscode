// 📌 classcode.net/pos: the picture guide for the kitchen's wall: what every sign on the tickets and screens stands for.
// It is made from the shop's own menu, so it has the dishes, the numbers and the lists that staff set.
import { isOver, ASKS, HOLDS, SIZES, esc, nameOf, signWords, sizesOf } from './menu.js';
import { holdSvg } from './art.js';
import { dishSvg, own, signSvg } from './signs.js';

export const GUIDE_CSS = `
.guide{box-sizing:border-box;width:186mm;color:#000;background:#fff;font-family:"Helvetica Neue",Helvetica,Arial,"Noto Sans Thai",Thonburi,"Hiragino Sans","Noto Sans JP",sans-serif;font-size:2.55mm;line-height:1.15;text-align:center}
.guide *{box-sizing:border-box;margin:0;padding:0}
.guide svg,.guide img{display:block;width:100%;height:100%}
.guide .head{display:flex;align-items:center;gap:3.5mm;padding-bottom:2mm;text-align:left}
.guide .head img{width:11mm;height:11mm}
.guide h1{flex:1;font-size:5.4mm;line-height:1.15;font-weight:800}
.guide h1 span{display:block;font-size:3.5mm;font-weight:500;padding-top:.6mm}
.guide .head b{font-size:3.1mm;letter-spacing:.5mm}
.guide section{border:.4mm solid #a5845a;border-radius:3mm;padding:1.6mm 2mm;margin-bottom:1.9mm;break-inside:avoid}
.guide h2{color:#5d431f;display:flex;align-items:center;gap:2mm;font-size:3.5mm;font-weight:800;text-align:left;padding-bottom:1mm}
.guide .all{display:flex;flex-wrap:wrap;gap:1.2mm 1.6mm}
.guide figure{width:19.6mm}
.guide figure i{display:block;width:13.5mm;height:13.5mm;margin:0 auto .7mm}
.guide .food figure{width:24.4mm;position:relative}
.guide .food figure i{width:22.4mm;height:16.8mm}
.guide .food b{position:absolute;left:0;top:0;display:grid;place-items:center;min-width:7mm;height:7mm;padding:0 1mm;border-radius:3.5mm;border:.5mm solid #000;background:#fff;font-size:4.6mm;font-weight:800}
.guide small{display:block;font-size:2.3mm;overflow-wrap:anywhere}
.guide .stop{border:1.4mm solid #000}
.guide .stop h2{color:#000}
.guide .row{display:flex;gap:1.9mm}
.guide .row section{flex:1 1 0}
.guide .close section{flex:0 1 auto;padding-left:1.4mm;padding-right:1mm}
.guide .close h2{font-size:3.1mm}
.guide .close .all{gap:1mm;flex-wrap:nowrap}
.guide .close figure{width:15.6mm}
.guide .close .row{gap:1.4mm}
.guide .last section{flex:1 1 auto;padding-left:1.4mm;padding-right:1.2mm}
#paper .guide section{padding-bottom:1.6mm}`;

const two = (x) => [...new Set([x.en, x.th])].filter(Boolean).map((y) => `<small>${esc(y)}</small>`).join('');
const fig = (svg, words, more = '') => `<figure>${more}<i>${svg}</i>${two(words)}</figure>`;
/** White on black, as on a ticket: drawn, because browsers leave out dark backgrounds when they print. */
const dark = (svg) => `<svg viewBox="0 0 80 80" style="color:#fff;--paper:#000"><rect width="80" height="80" rx="9" fill="#000"/>${svg.replace('<svg ', '<svg x="9" y="9" width="62" height="62" ')}</svg>`;
const sign = (s, words = signWords(s)) => fig(signSvg(s), words);
const part = (en, th, body, more = '') => `<section${more}><h2>${en} / ${th}</h2><div class="all">${body}</div></section>`;
const named = (k, x) => ({ k, i: x.icon, en: x.en, th: x.th });
const pic = (i) => (i.photo ? (own.get(i.id) ? `<img src="${own.get(i.id).url}" alt="">` : '') : dishSvg(i.pic || { ramen: 'bowl', drinks: 'glass' }[i.cat] || 'plate'));

export const guideHtml = (menu) => `<div class="guide" lang="en"><div class="head"><img src="logo-mark.png" alt="" width="300" height="300"><h1>What the pictures mean<span lang="th">ความหมายของรูป</span></h1><b>MENDOWA</b></div>
  ${part('Dishes: the number is on the menu and the ticket', 'เมนู: หมายเลขตรงกันทั้งเมนูและตั๋ว', menu.items.filter((i) => !isOver(i)).map((i) => fig(pic(i), { en: i.en, th: nameOf(i, 'th') }, `<b>${i.num}</b>`)).join(''), ' class="food"')}
  ${part('ALLERGY: this person gets sick from it. Ask before you cook.', 'แพ้อาหาร: ลูกค้าทานไม่ได้ ถามก่อนทำ', `${fig(dark(signSvg({ k: 'warn' })), { en: 'Allergy', th: 'แพ้อาหาร' })}${HOLDS.map((x) => fig(dark(holdSvg(x.id)), x)).join('')}${sign({ k: 'has' }, { en: 'This dish has it: stop', th: 'จานนี้มี: หยุดก่อน' })}`, ' class="stop"')}
  ${part('A ring: leave it out', 'วงกลม: ไม่ใส่', menu.outs.filter((x) => !x.off).map((x) => sign(named('out', x))).join(''))}
  ${part('Asked for', 'ลูกค้าขอ', menu.says.filter((x) => !x.off).map((x) => sign(named('wish', x))).join(''))}
  <div class="row">${part('A plus: one more', 'บวก: เพิ่ม', menu.extras.filter((x) => !x.off).map((x) => sign(named('plus', x))).join(''))}${part('Noodles', 'เส้น', ASKS.noodles.map((x) => sign({ k: 'noodles', i: x.id })).join(''))}</div>
  <div class="row${menu.items.some((i) => sizesOf(i).length) ? ' close' : ''}">${menu.items.some((i) => sizesOf(i).length) ? part('Size', 'ขนาด', SIZES.map((x) => sign({ k: 'size', i: x.id })).join('')) : ''}${part('Broth', 'ซุป', ASKS.broth.map((x) => sign({ k: 'broth', i: x.id })).join(''))}${part(...(menu.items.some((i) => sizesOf(i).length) ? ['Spice: black chillies', 'พริกสีดำ'] : ['Spice: count the black chillies', 'ความเผ็ด: นับพริกสีดำ']), ASKS.spice.map((x) => sign({ k: 'spice', i: x.id })).join(''))}</div>
  <div class="row close last">${part('Where', 'ที่ไหน', `${sign({ k: 'eat' }, { en: 'Eat here', th: 'ทานที่ร้าน' })}${sign({ k: 'bag' }, { en: 'Takeaway', th: 'กลับบ้าน' })}${sign({ k: 'table' }, { en: 'Table number', th: 'หมายเลขโต๊ะ' })}${sign({ k: 'clock' }, { en: 'Pick-up time', th: 'เวลารับ' })}`)}${part('Money', 'เงิน', `${sign({ k: 'paid' }, { en: 'Paid', th: 'จ่ายแล้ว' })}${sign({ k: 'unpaid' }, { en: 'Not paid yet', th: 'ยังไม่ได้จ่าย' })}`)}${part('Who', 'ใคร', `${sign({ k: 'kid' })}${sign({ k: 'who' }, { en: 'Friend 1, 2, 3…', th: 'เพื่อน 1, 2, 3…' })}`)}${part('Words', 'ข้อความ', sign({ k: 'ask' }, { en: 'Ask someone who can read', th: 'ถามคนที่อ่านได้' }))}</div>
</div>`;
