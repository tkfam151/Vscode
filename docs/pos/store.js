// 💾 classcode.net/pos: what stays on this device. The menu staff edited, today's tickets, the
// settings and the staff code are kept in this browser only; nothing is sent anywhere.
import { cleanMenu, sampleMenu } from './menu.js';
import { brandById, cleanHost } from './printers.js';
import { cleanPay, open } from './payment.js';
import { dayKey, tally } from './sales.js';
import { isRoom } from './lock.js';
import { cleanTables } from './place.js';
import { cleanRoll } from './paper.js';
import { cleanMap } from './map.js';
import { BRANCH, isBranch } from './page.js';

/** Where a shop keeps its things: the first one as always, a branch under its own name. */
const homeOf = (branch) => `mendowa-pos-${branch ? `${branch}/` : ''}`;
export const HERE = homeOf(BRANCH);

const get = (store, key) => { try { return JSON.parse(store().getItem(HERE + key)); } catch { return null; } };
const put = (store, key, v) => {
  try {
    if (v === null) store().removeItem(HERE + key);
    else store().setItem(HERE + key, JSON.stringify(v));
    return true;
  } catch { return false; } // full, or private browsing
};
const session = () => sessionStorage;
const local = () => localStorage;

export const loadMenu = () => cleanMenu(get(local, 'menu')) || sampleMenu();
export const saveMenu = (menu) => put(local, 'menu', menu);

// brand '' is no printer picked yet: tickets then go to the device's print window. `ok` is when this printer
// last printed, 0 when it never did or the last try failed; `wrong` says why.
const one = (v, usual) => (Number.isInteger(v) && v >= 1 && v <= 90 ? v : usual);
export const cleanSettings = (x) => {
  const s = x || {};
  const brand = brandById(s.brand) || (s.way === 'usb' ? brandById('other') : null);
  let way = brand?.ways.includes(s.way) ? s.way : 'window';
  const host = way === 'lan' ? cleanHost(s.host) : '';
  if (way === 'lan' && !host) way = 'window';
  const paper = ['80', '58', 'a4'].includes(s.paper) ? s.paper : '80';
  return { auto: s.auto !== false, sound: s.sound !== false, slides: s.slides !== false, room: isRoom(s.room) ? s.room : '', late: one(s.late, 12), prep: one(s.prep, 8), atOnce: one(s.atOnce, 4), wait: s.wait !== false, colour: s.colour !== false, tables: cleanTables(s.tables), map: cleanMap(s.map), roll: cleanRoll(s.roll), cam: s.cam === 'environment' ? 'environment' : 'user', full: s.full === true, shut: s.shut === true, lang: ['en', 'th'].includes(s.lang) ? s.lang : '', brand: brand?.id || '', way, host, paper: paper === 'a4' && way !== 'window' ? '80' : paper, ok: Number(s.ok) || 0, wrong: /^e[A-Z][A-Za-z]{2,12}$/.test(s.wrong) ? s.wrong : '' };
};
export const loadSettings = () => cleanSettings(get(local, 'settings'));
export const saveSettings = (s) => put(local, 'settings', s);

// how the shop takes money, set by the admin (payment.js). Test mode is on until the admin turns it off.
export const loadPay = () => cleanPay(get(local, 'pay'));
export const savePay = (p) => put(local, 'pay', p);

/** Today's tickets, newest first. Older days are dropped when a new one is saved, but for those still to be sent. */
export const loadOrders = () => (get(local, 'orders') || []).filter((o) => o && Array.isArray(o.lines));
export function saveOrders(orders) {
  const ok = put(local, 'orders', orders.filter((o, i) => i < 600 || open(o)));
  const now = new Date();
  const today = orders.filter((o) => o.day === now.toDateString());
  if (today.length) {
    const days = { ...loadDays(), [dayKey(now)]: { real: tally(today), test: tally(today, true) } };
    for (const k of Object.keys(days).sort().slice(0, -90)) delete days[k];
    put(local, 'days', days);
  }
  dispatchEvent(new Event('pos-orders')); // the other screens are told (screens.js)
  return ok;
}
/** The sums of each day, for the Sales tab. */
export const loadDays = () => { const x = get(local, 'days'); return x && typeof x === 'object' ? x : {}; };

/** An order's own number, so sending it twice counts once: this device, the day, the ticket. */
export function orderKey(at, n, test) {
  let me = get(local, 'device');
  if (!/^[A-Z0-9]{4}$/.test(me)) { me = [...crypto.getRandomValues(new Uint8Array(4))].map((b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join(''); put(local, 'device', me); }
  const day = [at.getFullYear(), at.getMonth() + 1, at.getDate()].map((x) => String(x).padStart(2, '0')).join('');
  return `${test ? 'TEST-' : ''}K${me}-${day}-${String(n).padStart(3, '0')}`;
}
// whether Lumen POS was ever linked from here: tells "not set up" from "can't be reached just now"
export const wasLinked = () => get(local, 'linked') === true;
export const saveLinked = () => put(local, 'linked', true);

// coupons and points taken for an order that isn't in Lumen POS yet (wallet.js)
export const loadHeld = () => (get(local, 'held') || []).filter((x) => x && typeof x.id === 'string');
export const saveHeld = (x) => put(local, 'held', x.length ? x : null);
/** An order number that was taken for a payment is never given out again, also when nobody paid. */
export const lastTaken = (day) => { const x = get(local, 'taken'); return x?.day === day ? x.n : 0; };
export const saveTaken = (day, n) => put(local, 'taken', { day, n });

/** The colouring picture that came out last, so the next kids' order gets another one. */
export const lastDrawing = () => get(local, 'drawing') || '';
export const saveDrawing = (name) => put(local, 'drawing', name);

/** On the staff page: the ticket machine on another device that it looks after, and the language there. */
export const loadDesk = () => { const c = get(local, 'desk'); return isRoom(c) ? c : ''; };
export const saveDesk = (code) => put(local, 'desk', code || null);

/** What was handed to Star's app, so its answer finds the right ticket when the page opens again. */
export const saveSent = (x) => put(local, 'sent', x);
export const takeSent = () => { const x = get(local, 'sent'); put(local, 'sent', null); return x && Date.now() - x.at < 600000 ? x : null; };
export const saveAnswer = (wrong) => put(local, 'answer', { wrong, at: Date.now() });

/** What staff ticked before opening, and on which day (opening.js). */
export const loadOpening = () => get(local, 'opening');
export const saveOpening = (x) => put(local, 'opening', x);

export const loadVisit = () => get(session, 'visit') || {};
export const saveVisit = (v) => put(session, 'visit', v);

// ---- the codes: four digits each, chosen on this device, and only a scrambled form is kept. They are locks on this
// screen, not accounts: four digits keep a customer's or a colleague's fingers out, not someone who can take the device
// away and open its storage. `which` is '' for the staff code that everyone shares, 'admin' for the Payment tab and
// 'boss' for the Admin tab. Each member of staff can have a code of their own as well (further down). ----
export const isCode = (typed) => /^\d{4}$/.test(typed);
// staff codes used to be words; one kept from then still opens the staff side once, to choose four digits
export const cleanCode = (typed) => String(typed ?? '').normalize('NFKC').toLowerCase().trim().replace(/\s+/g, ' ').slice(0, 40);
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
async function hashCode(code, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(cleanCode(code)), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 150000 }, key, 256));
}
const TRIES = 5;
const WAIT = 60000;
const place = (which) => (which ? `pin-${which}` : 'pin');
/** 'none' · 'word' from an earlier version · 'four' */
export const hasCode = (which = '') => { const p = get(local, place(which)); return !p?.hash ? 'none' : p.four ? 'four' : 'word'; };
export async function setCode(code, which = '') {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  return put(local, place(which), { salt, hash: await hashCode(code, salt), four: isCode(code), wrong: 0, until: 0 });
}
export const clearCode = (which = '') => put(local, place(which), null);
export const codeWait = (which = '') => Math.min(WAIT, Math.max(0, (get(local, place(which))?.until || 0) - Date.now(), which ? 0 : crew().until - Date.now()));
export async function checkCode(code, which = '') {
  const p = get(local, place(which));
  if (!p?.hash || codeWait(which) > 0) return false;
  const ok = (await hashCode(code, p.salt)) === p.hash;
  const wrong = ok ? 0 : (p.wrong || 0) + 1;
  put(local, place(which), { ...p, wrong: wrong >= TRIES ? 0 : wrong, until: wrong >= TRIES ? Date.now() + WAIT : 0 });
  return ok;
}

/** The Admin tab opens with this until the admin picks a code of their own there. It opens nothing else. */
export const STARTER = '9999';

// ---- each member of staff with a code of their own (team.js). Two people may have the same four digits: then a star
// and a number after them say who it is, like 4 digits, *, 2. ----
const crew = () => { const t = get(local, 'team'); return { salt: '', wrong: 0, until: 0, ...t, people: Array.isArray(t?.people) ? t.people : [] }; };
/** Who there is, without their codes. `shares`: someone else has the same digits, so the star is needed. */
export const loadTeam = () => { const { people } = crew(); return people.map(({ id, name, star, hash }) => ({ id, name, star, shares: people.some((x) => x.id !== id && x.hash === hash) })); };
/** Can a member of staff key in something that opens a stopped screen? */
export const hasKeys = () => crew().people.length > 0 || hasCode() === 'four';
/** Adds someone, or gives them a new name or a new code. Returns everyone who shares their digits, themselves included. null when it couldn't be kept. */
export async function putPerson({ id, name, code }) {
  const t = crew();
  t.salt ||= hex(crypto.getRandomValues(new Uint8Array(16)));
  const was = t.people.find((x) => x.id === id);
  const hash = code ? await hashCode(code, t.salt) : was?.hash;
  if (!hash) return null;
  const same = t.people.filter((x) => x.hash === hash && x.id !== id);
  const free = () => { let n = 1; while (same.some((x) => x.star === n)) n += 1; return n; };
  for (const x of same) if (!x.star) { x.star = -1; x.star = free(); } // the one who had it first gets the first number
  const me = { id, name, hash, star: !same.length ? 0 : was?.hash === hash && was.star && !same.some((x) => x.star === was.star) ? was.star : free() };
  t.people = was ? t.people.map((x) => (x.id === id ? me : x)) : [...t.people, me];
  if (!put(local, 'team', t)) return null;
  return same.length ? [...same, me].map((x) => ({ id: x.id, name: x.name, star: x.star })) : [];
}
export const dropPerson = (id) => { const t = crew(); return put(local, 'team', { ...t, people: t.people.filter((x) => x.id !== id) }); };
/** Staff key in a code: { id, name } for a person, { id: '' } for the shared code, 'who' when two people have it and the star is missing, or null. */
export async function checkStaff(code, star = 0) {
  if (codeWait() > 0) return null;
  const t = crew();
  const hash = t.people.length ? await hashCode(code, t.salt) : '';
  const some = t.people.filter((x) => x.hash === hash);
  if (some.length > 1 && !star) return 'who'; // not a wrong try
  const one = some.find((x) => (star ? x.star === star : true));
  const count = (wrong) => put(local, 'team', { ...crew(), wrong: wrong >= TRIES ? 0 : wrong, until: wrong >= TRIES ? Date.now() + WAIT : 0 });
  if (one) { if (t.wrong) count(0); return { id: one.id, name: one.name }; }
  if (!star && hasCode() === 'four') return (await checkCode(code)) ? { id: '' } : null;
  count((t.wrong || 0) + 1);
  return null;
}
/** Is a new code in use already, for something else here? 'used' · 'wait' after many questions, so nobody finds a code out this way · ''. `which` is as above, or 'person'. */
export async function taken(code, which) {
  if (code === STARTER) return 'used';
  const asked = (get(local, 'asked') || []).filter((at) => Date.now() - at < 600000);
  if (asked.length >= 20) return 'wait';
  put(local, 'asked', [...asked, Date.now()]);
  for (const w of ['', 'admin', 'boss']) {
    const p = w === which ? null : get(local, place(w));
    if (p?.hash && (await hashCode(code, p.salt)) === p.hash) return 'used';
  }
  const t = crew();
  if (which === 'person' || !t.people.length) return ''; // two people may share one
  const hash = await hashCode(code, t.salt);
  return t.people.some((x) => x.hash === hash) ? 'used' : '';
}
/** Who came when a customer asked, or when the full screen was closed: the last 30, for the Admin tab. */
export const loadCalls = () => (get(local, 'calls') || []).filter((x) => x && Number.isFinite(x.at));
export const saveCall = (x) => put(local, 'calls', [x, ...loadCalls()].slice(0, 30));

// ---- deleting what was made while testing (team.js). Only from this device: Lumen POS keeps what it got. ----
export const orderId = (o) => o.key || `${o.day} ${o.n}`;
/** The orders that stay. Their numbers are never given out again today, and the day's sums follow. */
export function dropOrders(orders, ids) {
  const today = new Date().toDateString();
  const out = orders.filter((o) => ids.includes(orderId(o)));
  const n = Math.max(0, ...out.filter((o) => o.day === today).map((o) => o.n));
  if (n) saveTaken(today, Math.max(n, lastTaken(today)));
  const rest = orders.filter((o) => !out.includes(o));
  saveOrders(rest);
  if (!rest.some((o) => o.day === today)) dropDays([dayKey(new Date())]);
  return rest;
}
export const dropDays = (keys) => put(local, 'days', Object.fromEntries(Object.entries(loadDays()).filter(([k]) => !keys.includes(k))));

// ---- branches (branches.js) ----
// The list of this device's branches is the first shop's. Everything else of a branch is under its own name, so its
// orders, sales, codes and payment never meet another shop's.
const FIRST = homeOf('');
const read = (where, key) => { try { return JSON.parse(localStorage.getItem(where + key)); } catch { return null; } };
const write = (where, key, v) => { try { localStorage.setItem(where + key, JSON.stringify(v)); return true; } catch { return false; } };
const keysOf = (branch) => Object.keys(localStorage).filter((k) => k.startsWith(homeOf(branch)));
export const cleanBranchName = (v) => String(v ?? '').normalize('NFC').replace(/[\u0000-\u001f<>]/g, '').trim().replace(/\s+/g, ' ').slice(0, 16);
export const loadBranches = () => { const x = read(FIRST, 'branches'); return (Array.isArray(x) ? x : []).filter((b) => isBranch(b?.id) && cleanBranchName(b.name)).map(({ id, name }) => ({ id, name: cleanBranchName(name) })); };
export const knowsBranch = (id = BRANCH) => !id || loadBranches().some((x) => x.id === id);
/** This branch's name, for the staff side and the tickets. '' in the first shop. */
export const shopName = () => (BRANCH ? loadBranches().find((x) => x.id === BRANCH)?.name || BRANCH : '');
/** What a new branch or another device starts from: a shop's menu without today's counts, and its tables. */
export function branchCopy(id) {
  const from = homeOf(id);
  const menu = cleanMenu(read(from, 'menu')) || sampleMenu();
  const s = cleanSettings(read(from, 'settings'));
  return { name: loadBranches().find((x) => x.id === id)?.name || id, menu: { ...menu, items: menu.items.map((x) => ({ ...x, left: null })) }, map: s.map, tables: s.tables, lang: s.lang };
}
/** 'ok' · 'bare' without the shop's own photos, as there was no room for them · 'full' not made. The shops that are here keep room to write. */
export function addBranch({ id, name, menu, map = null, tables = 0, lang = '' }) {
  const list = loadBranches();
  if (!isBranch(id) || list.some((x) => x.id === id)) return 'full';
  const to = homeOf(id);
  const fits = (m) => {
    const ok = write(to, 'menu', m) && write(to, 'settings', { map: cleanMap(map), tables: cleanTables(tables), lang }) && write(to, 'spare', 'x'.repeat(400000));
    localStorage.removeItem(`${to}spare`);
    return ok;
  };
  const noPhoto = (x) => ({ ...x, photo: '' });
  const went = fits(menu) ? 'ok' : fits({ ...menu, items: menu.items.map(noPhoto), extras: menu.extras.map(noPhoto) }) ? 'bare' : 'full';
  if (went === 'full' || !write(FIRST, 'branches', [...list, { id, name: cleanBranchName(name) }])) { dropBranch(id); return 'full'; }
  return went;
}
export const nameBranch = (id, name) => write(FIRST, 'branches', loadBranches().map((x) => (x.id === id ? { id, name: cleanBranchName(name) } : x)));
/** Takes a branch and all it kept off this device. */
export function dropBranch(id) {
  if (!isBranch(id)) return;
  for (const k of keysOf(id)) localStorage.removeItem(k);
  write(FIRST, 'branches', loadBranches().filter((x) => x.id !== id));
}
/** What would go with it: its real orders and what they came to, and its test ones. */
export function branchFacts(id) {
  const from = homeOf(id);
  const days = Object.values(read(from, 'days') || {});
  const open2 = (read(from, 'orders') || []).filter((o) => o?.state === 'wait').length; // not in the sums yet
  const sum = (k, f) => days.reduce((n, d) => n + (Number(d?.[k]?.[f]) || 0), 0);
  return { real: sum('real', 'n') + open2, sum: sum('real', 'total'), test: sum('test', 'n') };
}
