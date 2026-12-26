// 💾 classcode.net/pos: what stays on this device. The menu staff edited, today's tickets, the
// settings and the staff code are kept in this browser only; nothing is sent anywhere.
import { cleanMenu, sampleMenu } from './menu.js';
import { brandById, cleanHost } from './printers.js';

const get = (store, key) => { try { return JSON.parse(store().getItem(`mendowa-pos-${key}`)); } catch { return null; } };
const put = (store, key, v) => {
  try {
    if (v === null) store().removeItem(`mendowa-pos-${key}`);
    else store().setItem(`mendowa-pos-${key}`, JSON.stringify(v));
    return true;
  } catch { return false; } // full, or private browsing
};
const session = () => sessionStorage;
const local = () => localStorage;

export const loadMenu = () => cleanMenu(get(local, 'menu')) || sampleMenu();
export const saveMenu = (menu) => put(local, 'menu', menu);

// brand '' is no printer picked yet: tickets then go to the device's print window. `ok` is when this printer
// last printed, 0 when it never did or the last try failed; `wrong` says why.
export const cleanSettings = (x) => {
  const s = x || {};
  const brand = brandById(s.brand) || (s.way === 'usb' ? brandById('other') : null);
  let way = brand?.ways.includes(s.way) ? s.way : 'window';
  const host = way === 'lan' ? cleanHost(s.host) : '';
  if (way === 'lan' && !host) way = 'window';
  const paper = ['80', '58', 'a4'].includes(s.paper) ? s.paper : '80';
  return { auto: s.auto !== false, sound: s.sound !== false, brand: brand?.id || '', way, host, paper: paper === 'a4' && way !== 'window' ? '80' : paper, ok: Number(s.ok) || 0, wrong: /^e[A-Z][A-Za-z]{2,12}$/.test(s.wrong) ? s.wrong : '' };
};
export const loadSettings = () => cleanSettings(get(local, 'settings'));
export const saveSettings = (s) => put(local, 'settings', s);

/** Today's tickets, newest first. Older days are dropped when a new one is saved. */
export const loadOrders = () => (get(local, 'orders') || []).filter((o) => o && Array.isArray(o.lines));
export const saveOrders = (orders) => put(local, 'orders', orders.slice(0, 300));

/** What was handed to Star's app, so its answer finds the right ticket when the page opens again. */
export const saveSent = (x) => put(local, 'sent', x);
export const takeSent = () => { const x = get(local, 'sent'); put(local, 'sent', null); return x && Date.now() - x.at < 600000 ? x : null; };
export const saveAnswer = (wrong) => put(local, 'answer', { wrong, at: Date.now() });

export const loadVisit = () => get(session, 'visit') || {};
export const saveVisit = (v) => put(session, 'visit', v);

// ---- the staff code: keeps customers out of the staff side. Words or numbers; capitals and extra spaces
// don't count. Staff choose it on this device, and only a scrambled form is kept here. It is a lock on this
// screen, not an account: the page itself is still only for a signed-in owner. ----
export const CODE_MIN = 4;
export const CODE_MAX = 40;
export const cleanCode = (typed) => String(typed ?? '').normalize('NFKC').toLowerCase().trim().replace(/\s+/g, ' ').slice(0, CODE_MAX);
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
async function hashCode(code, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(cleanCode(code)), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 150000 }, key, 256));
}
const TRIES = 5;
const WAIT = 60000;
export const hasCode = () => !!get(local, 'pin')?.hash;
export async function setCode(code) {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  return put(local, 'pin', { salt, hash: await hashCode(code, salt), wrong: 0, until: 0 });
}
export const clearCode = () => put(local, 'pin', null);
export const codeWait = () => Math.min(WAIT, Math.max(0, (get(local, 'pin')?.until || 0) - Date.now()));
export async function checkCode(code) {
  const p = get(local, 'pin');
  if (!p?.hash || codeWait() > 0) return false;
  const ok = (await hashCode(code, p.salt)) === p.hash;
  const wrong = ok ? 0 : (p.wrong || 0) + 1;
  put(local, 'pin', { ...p, wrong: wrong >= TRIES ? 0 : wrong, until: wrong >= TRIES ? Date.now() + WAIT : 0 });
  return ok;
}
