// 🔐 classcode.net/pos: the secret code that the ticket machine and its other screens share, and the lock made from it.
// Whatever carries their messages (room.js) sees only the room's name and locked text.
const LETTERS = 'abcdefghijkmnpqrstuvwxyz23456789';
export const newCode = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => LETTERS[b % 32]).join('');
export const isRoom = (code) => typeof code === 'string' && /^[a-km-z2-9]{16}$/.test(code);

export const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const digest = (s) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
const b64 = (u) => { let s = ''; for (const x of u) s += String.fromCharCode(x); return btoa(s); };
const un64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** The name of the room and its lock, both from the code. The name alone gives nothing away. */
export async function roomKeys(code) {
  return { topic: `mendowa-${hex(await digest(`room ${code}`)).slice(0, 32)}`, lock: await crypto.subtle.importKey('raw', await digest(`lock ${code}`), 'AES-GCM', false, ['encrypt', 'decrypt']) };
}
export async function seal(lock, body) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return `${b64(iv)}.${b64(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, lock, new TextEncoder().encode(JSON.stringify(body)))))}`;
}
/** null when it isn't ours. */
export async function unseal(lock, text) {
  try {
    const [iv, box] = String(text).split('.');
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(iv) }, lock, un64(box))));
  } catch { return null; }
}
