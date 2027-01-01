// 🖨 classcode.net/pos: which printers staff can pick, and how each one is reached from a web page.
// Only routes the makers' own documents describe are offered (read December 2026):
//   lan     Epson's ePOS-Print: the page sends the ticket to the printer on the shop's own network
//   app     Star's PassPRNT app (iPad, iPhone, Android): the page hands it the ticket, it prints and comes back
//   usb     a cable and ESC/POS, the command set most receipt printers know (Chrome or Edge; never an iPad)
//   window  the device's own print window: any printer the device itself can print to
export const BRANDS = [
  { id: 'epson', name: 'Epson', ways: ['lan', 'usb', 'window'] },
  { id: 'star', name: 'Star', ways: ['app', 'window'] }, // many Star printers don't know ESC/POS, so no cable here
  { id: 'bixolon', name: 'Bixolon', ways: ['usb', 'window'] },
  { id: 'citizen', name: 'Citizen', ways: ['usb', 'window'] },
  { id: 'rongta', name: 'Rongta', ways: ['usb', 'window'] },
  { id: 'sunmi', name: 'Sunmi', ways: ['usb', 'window'] },
  { id: 'xprinter', name: 'Xprinter', ways: ['usb', 'window'] },
  { id: 'other', name: '', ways: ['usb', 'window'] },
];
export const brandById = (id) => BRANDS.find((b) => b.id === id);

/** What this device is: it decides which ways can work and which steps staff see. */
export function deviceKind(nav = navigator) {
  const ua = nav.userAgent || '';
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && nav.maxTouchPoints > 1)) return 'ios';
  return /Android/.test(ua) ? 'android' : /Windows/.test(ua) ? 'windows' : /Macintosh/.test(ua) ? 'mac' : 'other';
}
/** Chrome and Edge 142 and newer may ask a printer on the local network straight away, once staff allow it. */
export const canAskNetwork = (nav = navigator) => Number(nav.userAgentData?.brands?.find((b) => b.brand === 'Chromium')?.version || 0) >= 142;
export const canWay = (way, nav = navigator) => (way === 'usb' ? !!nav.usb : way === 'app' ? ['ios', 'android'].includes(deviceKind(nav)) : true);

/** The printer's address as staff type it: an IP address or a name, with or without a port. '' when it isn't one. */
export function cleanHost(typed) {
  const h = String(typed ?? '').trim().toLowerCase().replace(/^https?:\/*/, '').replace(/\/.*$/, '');
  const [, name, port] = /^([a-z0-9.-]{1,253})(?::(\d{1,5}))?$/.exec(h) || [];
  if (!name || (port && (Number(port) < 1 || Number(port) > 65535))) return '';
  if (/^[\d.]+$/.test(name)) { if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(name) || name.split('.').some((n) => Number(n) > 255)) return ''; }
  else if (!/^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(name)) return '';
  return port ? `${name}:${port}` : name;
}
const NEARBY = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)[\d.]+(:\d+)?$|\.local(:\d+)?$/;

/** Where an Epson printer listens. Without Chrome's local network permission a https page can only use https,
 *  and then the device has to trust the printer's own certificate. */
export function epsonUrl(host, ask) {
  const plain = ask && NEARBY.test(host);
  return { plain, url: `${plain ? 'http' : 'https'}://${host}/cgi-bin/epos/service.cgi?devid=local_printer&timeout=10000` };
}
const b64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s); };
/** ePOS-Print XML in its envelope: each piece as one picture, then feed and cut. */
export const epsonXml = (pieces) => `<?xml version="1.0" encoding="utf-8"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body><epos-print xmlns="http://www.epson-pos.com/schemas/2011/03/epos-print">${pieces.map(({ row, high, bits }) => `<image width="${row * 8}" height="${high}" color="color_1" mode="mono" align="center">${b64(bits)}</image><cut type="feed"/>`).join('')}</epos-print></s:Body></s:Envelope>`;

/** The printer's answer: '' when the ticket printed, or the word (words.js) that says what's wrong. */
export function epsonAnswer(xml) {
  const [, tag] = /<response\b([^>]*)>/.exec(String(xml)) || [];
  if (!tag) return 'eNotEpson';
  const get = (k) => new RegExp(`\\b${k}="([^"]*)"`).exec(tag)?.[1] || '';
  if (/^(1|true)$/.test(get('success'))) return '';
  const code = get('code');
  const status = Number(get('status')) || 0;
  if (code === 'EPTR_REC_EMPTY' || status & 0x80000) return 'ePaper';
  if (code === 'EPTR_COVER_OPEN' || status & 0x20) return 'eCover';
  if (/^EPTR_/.test(code)) return 'eFault';
  if (/BUSY|TooManyRequests|SPOOLER|^Printing$/.test(code)) return 'eBusy';
  if (/TIMEOUT|BADPORT/.test(code) || status & 0x8) return 'eReach';
  return 'eRefused';
}

/** Whether the printer says its roll is nearly out. null when it doesn't answer that. */
export const epsonNear = (xml) => { const status = Number(/<response\b[^>]*\bstatus="(\d+)"/.exec(String(xml))?.[1]); return status > 0 ? !!(status & 0x20000) : null; };

/** Star PassPRNT's link. The ticket's sizes follow the width of the app's own page (24 em wide). */
export function starLink(ticket, css, dots, back) {
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="format-detection" content="telephone=no"><style>body{margin:0;background:#fff}${css}.tk{font-size:4.1vw;padding:0 .4em}</style></head><body>${ticket}</body></html>`;
  const q = { back, size: dots, cut: 'partial', popup: 'enable', html };
  return `starpassprnt://v1/print/nopreview?${Object.entries(q).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`;
}
/** What PassPRNT says when it comes back: null when it wasn't PassPRNT, '' when it printed, or what's wrong. */
export function starAnswer(search) {
  const code = new URLSearchParams(search).get('passprnt_code');
  if (code === null || !/^\d{1,3}$/.test(code)) return null;
  return { 0: '', 4: 'eReach', 5: 'eReach', 6: 'eReach', 7: 'eReach', 8: 'eReach', 10: 'eCancel', 15: 'eAppPick' }[Number(code)] ?? 'eApp';
}
