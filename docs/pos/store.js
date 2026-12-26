// 💾 classcode.net/pos: what stays on this device. The menu staff edited, today's tickets, the
// settings and the staff PIN are kept in this browser only; nothing is sent anywhere.
import { cleanMenu, sampleMenu } from './menu.js';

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

const SETTINGS = { auto: true, way: 'window', paper: '80', sound: true };
export const loadSettings = () => {
  const s = { ...SETTINGS, ...get(local, 'settings') };
  return { auto: s.auto !== false, way: s.way === 'usb' ? 'usb' : 'window', paper: ['80', '58', 'a4'].includes(s.paper) ? s.paper : '80', sound: s.sound !== false };
};
export const saveSettings = (s) => put(local, 'settings', s);

/** Today's tickets, newest first. Older days are dropped when a new one is saved. */
export const loadOrders = () => (get(local, 'orders') || []).filter((o) => o && Array.isArray(o.lines));
export const saveOrders = (orders) => put(local, 'orders', orders.slice(0, 300));

export const loadVisit = () => get(session, 'visit') || {};
export const saveVisit = (v) => put(session, 'visit', v);

// ---- the staff PIN: keeps customers out of the staff side. It is a lock on this screen, not an
// account: the page itself is still only for a signed-in owner. ----
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
async function hashPin(pin, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 150000 }, key, 256));
}
export const PIN_LENGTH = 4;
const TRIES = 5;
const WAIT = 60000;
export const hasPin = () => !!get(local, 'pin')?.hash;
export async function setPin(pin) {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  return put(local, 'pin', { salt, hash: await hashPin(pin, salt), wrong: 0, until: 0 });
}
export const clearPin = () => put(local, 'pin', null);
export const pinWait = () => Math.min(WAIT, Math.max(0, (get(local, 'pin')?.until || 0) - Date.now()));
export async function checkPin(pin) {
  const p = get(local, 'pin');
  if (!p?.hash || pinWait() > 0) return false;
  const ok = (await hashPin(pin, p.salt)) === p.hash;
  const wrong = ok ? 0 : (p.wrong || 0) + 1;
  put(local, 'pin', { ...p, wrong: wrong >= TRIES ? 0 : wrong, until: wrong >= TRIES ? Date.now() + WAIT : 0 });
  return ok;
}
