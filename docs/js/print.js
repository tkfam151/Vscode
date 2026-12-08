// Official printouts. Every printed document uses this: the school's letterhead
// (its logo, name, address and phone) with the ClassCode logo, a reference
// number and date, signature lines signed by hand, and a footer on each page.
//
// The school sets its letterhead in School settings (backend.setOrgPrint).

export const esc = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "Tuesday 8 December 2026" (or 2569 with the school's Buddhist-era setting). A 'YYYY-MM-DD' string is read as that day. */
export function longDate(when = new Date(), be = false, { weekday = true } = {}) {
  const d = typeof when === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(when) ? new Date(when + 'T12:00') : new Date(when);
  if (Number.isNaN(d.getTime())) return '';
  const year = d.getFullYear() + (be ? 543 : 0);
  return `${weekday ? DAYS[d.getDay()] + ' ' : ''}${d.getDate()} ${MONTHS[d.getMonth()]} ${year}${be ? ' B.E.' : ''}`;
}

/** A reference number like CC-2026-4F7K2Q. Unique enough to quote on the phone; not a secret. */
export function refNo(prefix = 'CC') {
  const abc = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // no 0/O, 1/I
  const r = crypto.getRandomValues(new Uint8Array(6));
  return `${prefix}-${new Date().getFullYear()}-${[...r].map((b) => abc[b % abc.length]).join('')}`;
}

/**
 * The school from a class roster (class_roster's class) or getOrg():
 * { name, logo, color, print: { address, phone, email, principalTitle, beDates } }
 */
export function orgFrom(cls = {}) {
  return { name: cls.orgName || cls.name || '', logo: cls.orgLogo || cls.logo || null, color: cls.orgColor || cls.color || null, print: cls.orgPrint || cls.print || {} };
}

const ccLogo = () => new URL('logo.png', location.href).href;

/** The top of every document. */
export function letterhead(org = {}) {
  const p = org.print || {};
  const contact = [p.address, p.phone && `Tel. ${p.phone}`, p.email].filter(Boolean).map(esc).join(' · ');
  return `<header class="lh">
    <div class="lh-school">${org.logo ? `<img src="${esc(org.logo)}" alt="">` : ''}<div><div class="lh-name">${esc(org.name || 'ClassCode')}</div>${contact ? `<div class="lh-contact">${contact}</div>` : ''}</div></div>
    <div class="lh-cc"><img src="${ccLogo()}" alt=""><span>ClassCode</span></div>
  </header>`;
}

/** The title block: title, then reference number and date. */
export function titleBlock({ title, subtitle = '', ref = '', date = new Date(), be = false }) {
  return `<div class="doc-title"><h1>${esc(title)}</h1>${subtitle ? `<p class="doc-sub">${esc(subtitle)}</p>` : ''}</div>
  <div class="doc-meta">${ref ? `<span>Ref. <b>${esc(ref)}</b></span>` : '<span></span>'}<span>${esc(longDate(date, be))}</span></div>`;
}

/** Signature lines, signed by hand: [{ role: 'Class teacher', name: 'Ms Lee' }]. stamp adds a box for the school stamp. */
export function signatures(list = [], { stamp = false } = {}) {
  return `<div class="sigs">${list
    .map((s) => `<div class="sig"><div class="sig-line"></div><div class="sig-name">${s.name ? esc(s.name) : '&nbsp;'}</div><div class="sig-role">${esc(s.role)}</div><div class="sig-date">Date ____________________</div></div>`)
    .join('')}${stamp ? '<div class="stamp">School stamp</div>' : ''}</div>`;
}

export const PRINT_CSS = `
  :root{--accent:#1d4ed8;--ink:#111827;--soft:#4b5563;--line:#d1d5db}
  *{box-sizing:border-box}
  html,body{margin:0;background:#eef0f4}
  body{font:10.5pt/1.5 Inter,"Segoe UI",system-ui,-apple-system,sans-serif;color:var(--ink)}
  .sheet{background:#fff;width:210mm;min-height:297mm;margin:12px auto;padding:14mm 16mm 16mm;box-shadow:0 1px 4px rgba(0,0,0,.12);position:relative;display:flex;flex-direction:column}
  .landscape .sheet{width:297mm;min-height:210mm}
  .lh{display:flex;justify-content:space-between;align-items:center;gap:16px;padding-bottom:8px;border-bottom:2px solid var(--accent)}
  .lh-school{display:flex;align-items:center;gap:10px}
  .lh-school img{height:15mm;max-width:30mm;object-fit:contain}
  .lh-name{font-size:14pt;font-weight:700;letter-spacing:.01em}
  .lh-contact{font-size:8.5pt;color:var(--soft)}
  .lh-cc{display:flex;align-items:center;gap:5px;font-size:8.5pt;font-weight:600;color:var(--soft)}
  .lh-cc img{height:6mm}
  .doc-title{text-align:center;margin:9mm 0 1mm}
  .doc-title h1{margin:0;font-size:15pt;letter-spacing:.08em;text-transform:uppercase}
  .doc-sub{margin:2px 0 0;color:var(--soft)}
  .doc-meta{display:flex;justify-content:space-between;font-size:9pt;color:var(--soft);margin:4mm 0 5mm;padding-bottom:2mm;border-bottom:1px solid var(--line)}
  .doc-body{flex:1}
  h2{font-size:11.5pt;margin:6mm 0 2mm;color:var(--accent)}
  table{width:100%;border-collapse:collapse;margin:2mm 0;font-size:9.5pt}
  th,td{border:1px solid var(--line);padding:4px 7px;text-align:left;vertical-align:top}
  th{background:#f3f4f6;font-weight:600}
  tr{break-inside:avoid}
  thead{display:table-header-group}
  .num{text-align:right;font-variant-numeric:tabular-nums}
  .kv{display:grid;grid-template-columns:38mm 1fr;gap:1mm 4mm;margin:2mm 0}
  .kv dt{color:var(--soft)}.kv dd{margin:0;font-weight:600}
  .box{border:1px solid var(--line);border-radius:3px;padding:3mm 4mm;margin:3mm 0;white-space:pre-wrap}
  .sigs{display:flex;gap:10mm;align-items:flex-end;margin-top:12mm;break-inside:avoid}
  .sig{flex:1;max-width:62mm}
  .sig-line{border-bottom:1px solid var(--ink);height:14mm}
  .sig-name{font-weight:600;margin-top:1.5mm}
  .sig-role,.sig-date{font-size:8.5pt;color:var(--soft)}
  .stamp{width:30mm;height:30mm;border:1px dashed #9ca3af;border-radius:50%;display:grid;place-items:center;font-size:8pt;color:#9ca3af;margin-left:auto}
  .foot{display:flex;justify-content:space-between;gap:8px;margin-top:8mm;padding-top:2mm;border-top:1px solid var(--line);font-size:7.5pt;color:#6b7280}
  .bar{position:sticky;top:0;z-index:5;display:flex;justify-content:center;align-items:center;gap:12px;background:#111827;color:#fff;padding:8px 12px;font:600 13px system-ui,sans-serif}
  .bar button{font:inherit;background:#fff;color:#111827;border:0;border-radius:6px;padding:5px 14px;cursor:pointer}
  @page{size:A4;margin:0}
  .landscape{--o:landscape}
  @media print{
    html,body{background:#fff}
    .bar{display:none}
    .sheet{margin:0;box-shadow:none;break-after:page;min-height:0;height:297mm;overflow:hidden}
    .landscape .sheet{height:210mm}
    .sheet:last-child{break-after:auto}
    .sheet.flow{height:auto;min-height:297mm;overflow:visible}
  }
`;

/**
 * Open documents in a new window, ready to print or save as PDF.
 * pages: [{ html, ref? }]: each page's body (the letterhead, title and footer are added).
 * flow: true lets a long page run onto more sheets (tables), instead of one sheet each.
 */
export function printDocs({ title, org = {}, pages, landscape = false, flow = false, css = '', note = '' }) {
  const be = !!org.print?.beDates;
  const accent = /^#[0-9a-f]{6}$/i.test(org.color || '') ? org.color : '#1d4ed8';
  const printed = longDate(new Date(), be, { weekday: false });
  const sheets = pages
    .map(
      (p) => `<section class="sheet${flow ? ' flow' : ''}">${letterhead(org)}<div class="doc-body">${p.html}</div>
      <div class="foot"><span>${esc(org.name || 'ClassCode')}${p.ref ? ` · Ref. ${esc(p.ref)}` : ''}</span><span>Printed ${esc(printed)} from ClassCode</span></div></section>`,
    )
    .join('');
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><title>${esc(title)}</title>
<style>${PRINT_CSS}:root{--accent:${accent}}${landscape ? '@page{size:A4 landscape;margin:0}' : ''}${css}</style>
<body class="${landscape ? 'landscape' : ''}"><div class="bar"><span>${esc(note || `${pages.length} page${pages.length === 1 ? '' : 's'} · A4${landscape ? ' landscape' : ''}`)}</span><button onclick="print()">🖨 Print / Save as PDF</button></div>${sheets}</body></html>`;
  const w = window.open(URL.createObjectURL(new Blob([html], { type: 'text/html' })), '_blank');
  if (!w) throw new Error('Allow pop-ups for this site to print.');
  return w;
}
