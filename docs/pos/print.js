// 🖨 classcode.net/pos: tickets on paper. Two ways, picked under Staff → Printing:
//   window   the browser's own print window: any printer this device can print to. iPad and iPhone can
//            only use this one, with an AirPrint printer. Chrome started with --kiosk-printing skips the window.
//   usb      straight to an ESC/POS receipt printer on a USB cable, with no window (WebUSB: Chrome or Edge
//            on Android, Mac, Linux and ChromeOS; Windows' own printer driver usually blocks it).
import { baht, esc } from './menu.js';

export const PAPERS = { 80: { page: '80mm', wide: 72, dots: 576 }, 58: { page: '58mm', wide: 48, dots: 384 }, a4: { page: 'A4', wide: 76, dots: 576 } };
export const canUsb = () => !!navigator.usb;

// sizes in em, so one layout fits the screen, a roll and the printer's dots
export const TICKET_CSS = `
.tk{box-sizing:border-box;background:#fff;color:#000;text-align:center;line-height:1.32;font-family:"Helvetica Neue",Helvetica,Arial,"Noto Sans Thai",Thonburi,"Leelawadee UI","Hiragino Sans","Noto Sans JP","Noto Sans CJK JP",sans-serif}
.tk *{box-sizing:border-box;margin:0;padding:0}
.tk img{display:block;width:6.4em;height:auto;margin:0 auto}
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
.tk .stub{border-top:.13em dashed #000;margin-top:1.1em;padding:.8em 0 .3em}
.tk .stub p{font-weight:700}
.tk .stub .no{font-size:3.4em}
@media print{.tk .mode{background:none;color:#000;border:.12em solid #000}}`;

const no = (o) => String(o.n).padStart(3, '0');
const LABEL = {
  dine_in: 'Eat here / ทานที่ร้าน', takeout: 'Takeaway / กลับบ้าน', cash: 'Pretend cash', qr: 'Pretend QR code', card: 'Pretend card',
};
const KEEP = { en: 'Keep this. Your number is', th: 'เก็บส่วนนี้ไว้ หมายเลขของคุณคือ', ja: 'この控えをお持ちください。番号は' };

/** The ticket, for staff: always English and Thai. On paper it also has a small part the customer keeps. */
export function ticketHtml(o, { stub = false, again = false, logo = 'logo.png' } = {}) {
  const when = new Date(o.at).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  return `<div class="tk" lang="en"><img src="${logo}" alt="Mendowa" width="414" height="420"/>
    <p class="tst">TEST TICKET: NOT PAID<br/>ตั๋วทดสอบ ไม่มีการจ่ายเงินจริง</p>${again ? '<p class="again">PRINTED AGAIN / พิมพ์ซ้ำ</p>' : ''}
    <p class="no">${no(o)}</p><p class="mode">${LABEL[o.mode]}</p>
    <ul>${o.lines.map((l) => `<li><b>${l.qty}×</b><div><strong>${esc(l.en)}</strong>${l.th && l.th !== l.en ? `<span>${esc(l.th)}</span>` : ''}${l.noteEn ? `<span>${esc(l.noteEn)}</span>` : ''}${l.noteTh && l.noteTh !== l.noteEn ? `<span>${esc(l.noteTh)}</span>` : ''}</div><div>${baht(l.qty * l.each)}</div></li>`).join('')}</ul>
    <p class="sum"><span>Total / รวม</span><b>${baht(o.total)}</b></p>
    <p class="row"><span>${LABEL[o.way]}</span><span>${baht(o.paid)}</span></p>${o.paid > o.total ? `<p class="row"><span>Change / เงินทอน</span><span>${baht(o.paid - o.total)}</span></p>` : ''}
    <p class="row"><span>${when}</span><span>classcode.net/pos</span></p>
    ${stub ? `<div class="stub"><p>${KEEP[o.lang] || KEEP.en}</p><p class="no">${no(o)}</p><p class="row" style="justify-content:center">TEST / ทดสอบ</p></div>` : ''}</div>`;
}

// ---- the browser's print window ----
function printWindow(o, paper, again) {
  const box = document.getElementById('paper');
  const p = PAPERS[paper];
  box.style.width = `${p.wide}mm`;
  box.style.fontSize = `${p.wide / 24}mm`;
  box.innerHTML = ticketHtml(o, { stub: true, again });
  const tall = Math.ceil((box.offsetHeight * 25.4) / 96) + 8; // as long as the ticket, so a roll doesn't feed a whole empty page
  document.getElementById('page-size').textContent = paper === 'a4' ? '@page{size:A4;margin:12mm}' : `@page{size:${p.page} ${Math.max(tall, 90)}mm;margin:3mm 0 0}`;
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
  if (!canUsb()) return null;
  if (usb?.device.opened) return usb;
  for (const d of await navigator.usb.getDevices()) { try { return await openUsb(d); } catch { /* another device */ } }
  return null;
}
if (canUsb()) navigator.usb.addEventListener('disconnect', (e) => { if (usb?.device === e.device) usb = null; });

let logoData = '';
const loadLogo = async () => {
  if (logoData) return logoData;
  const img = new Image();
  img.src = 'logo.png';
  await img.decode();
  const c = Object.assign(document.createElement('canvas'), { width: img.naturalWidth, height: img.naturalHeight });
  c.getContext('2d').drawImage(img, 0, 0);
  return (logoData = c.toDataURL('image/png'));
};

/** The ticket as black and white dots: Thai prints on any printer this way, whatever letters it has inside. */
export async function ticketDots(o, dots, again) {
  const pad = Math.round(dots / 72);
  const box = document.createElement('div');
  box.style.cssText = `position:absolute;left:-9999px;top:0;width:${dots}px;padding:0 ${pad}px;font-size:${dots / 24}px;background:#fff;box-sizing:border-box`;
  box.innerHTML = ticketHtml(o, { stub: true, again, logo: await loadLogo() });
  document.body.append(box);
  await Promise.all([...box.querySelectorAll('img')].map((i) => i.decode()));
  const high = Math.ceil(box.offsetHeight) + 8;
  box.style.position = 'static';
  const xml = new XMLSerializer().serializeToString(box);
  box.remove();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${dots}" height="${high}"><foreignObject width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml"><style>${TICKET_CSS}</style>${xml}</div></foreignObject></svg>`;
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  const c = Object.assign(document.createElement('canvas'), { width: dots, height: high });
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff';
  g.fillRect(0, 0, dots, high);
  g.drawImage(img, 0, 0);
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
  if (!to) throw new Error('no printer');
  const data = escpos(await ticketDots(o, PAPERS[paper].dots, again));
  let timer;
  const late = new Promise((_, no) => { timer = setTimeout(no, 12000, new Error('no answer')); }); // out of paper, lid open, off
  try {
    for (let i = 0; i < data.length; i += 4096) {
      const r = await Promise.race([to.device.transferOut(to.out, data.slice(i, i + 4096)), late]);
      if (r.status !== 'ok') throw new Error(r.status);
    }
  } catch (e) {
    to.device.close().catch(() => {});
    usb = null;
    throw e;
  } finally { clearTimeout(timer); }
}

/** Prints one ticket. Throws when a USB printer doesn't take it; the print window can't tell us. */
export async function printTicket(o, { way, paper }, again = false) {
  if (way === 'usb') return printUsb(o, paper, again);
  return printWindow(o, paper, again);
}
