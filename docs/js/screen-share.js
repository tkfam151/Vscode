// 🖥 Share my screen (ClassCode Remote): the sealed messages between a teacher's computer and
// the board. The board announces a P-256 public key; the teacher's page makes its own key,
// and both get the same AES-GCM key (SHA-256 of the ECDH secret + a label). The teacher's
// sign-in (so the board can check it's staff) and every screen picture are sealed with it, so
// others on the remote channel can't read or fake them. The board app (ShareCrypto.java)
// does the same. Works in browsers and in Node (tests).

const LABEL = 'classcode-share-v1';
const te = new TextEncoder();
const td = new TextDecoder();

export const b64 = (bytes) => {
  const u = new Uint8Array(bytes);
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
};
export const unb64 = (s) => Uint8Array.from(atob(String(s)), (c) => c.charCodeAt(0));

/** A random share id: 16 hex characters. */
export function newSid() {
  return [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function newKeyPair() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
  return { pair, pub: b64(await crypto.subtle.exportKey('spki', pair.publicKey)) };
}

/** The AES key both sides get from my private key and their public key (base64 SPKI). */
export async function sessionKey(privateKey, theirPub) {
  const pub = await crypto.subtle.importKey('spki', unb64(theirPub), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const z = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: pub }, privateKey, 256));
  const label = te.encode(LABEL);
  const both = new Uint8Array(z.length + label.length);
  both.set(z);
  both.set(label, z.length);
  const raw = await crypto.subtle.digest('SHA-256', both);
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function seal(key, bytes, aad) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = typeof bytes === 'string' ? te.encode(bytes) : bytes;
  const c = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: te.encode(aad) }, key, data);
  return { iv: b64(iv), c: b64(c) };
}

export async function open(key, iv, c, aad) {
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv), additionalData: te.encode(aad) }, key, unb64(c)));
}
export const openText = async (...a) => td.decode(await open(...a));

/** The "share" message that starts sharing: my public key and the sealed sign-in token. */
export async function startMessage(boardPub, sid, token) {
  const mine = await newKeyPair();
  const key = await sessionKey(mine.pair.privateKey, boardPub);
  return { key, msg: { s: sid, k: mine.pub, ...(await seal(key, String(token), `start:${sid}`)) } };
}
export const frameMessage = async (key, sid, n, jpeg) => ({ s: sid, n, ...(await seal(key, jpeg, `f:${sid}:${n}`)) });
export const stopMessage = async (key, sid) => ({ s: sid, ...(await seal(key, 'stop', `stop:${sid}`)) });

/** Picture size for a w×h screen: at most max wide and max*9/16 high, keeping its shape. */
export function frameSize(w, h, max = 1280) {
  if (!(w > 0 && h > 0)) return { w: 0, h: 0 };
  const f = Math.min(1, max / w, (max * 9) / 16 / h);
  return { w: Math.max(1, Math.round(w * f)), h: Math.max(1, Math.round(h * f)) };
}

/** The board keys heard in the last 15 s. More than one means two boards (or someone pretending) use the code. */
export function liveKeys(seen, now = Date.now()) {
  return [...seen].filter(([, t]) => now - t < 15000).map(([k]) => k);
}
