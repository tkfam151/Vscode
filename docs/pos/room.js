// 📡 classcode.net/pos: how the ticket machine talks to the other screens (the kitchen's and the order-ready one).
// They share a secret code, made on the ticket machine and carried by the QR code under Staff, Screens. The messages
// are locked with that code before they leave, so whatever carries them can't read them. They hold ticket numbers and
// dishes, never a phone number. Tabs of one browser also reach each other directly, without the internet.
import { backend } from '../js/backend.js';
import { hex, roomKeys, seal, unseal } from './lock.js';

/** Joins the room. `take(kind, body)` gets what others say. */
export async function joinRoom(code, take) {
  const { topic, lock } = await roomKeys(code);
  const seen = [];
  const hear = async (text) => {
    const m = await unseal(lock, text);
    if (!m || seen.includes(m.id)) return; // it can arrive both ways
    seen.push(m.id);
    if (seen.length > 200) seen.shift();
    take(m.kind, m.body);
  };
  const near = 'BroadcastChannel' in globalThis ? new BroadcastChannel(topic) : null;
  if (near) near.onmessage = (e) => hear(e.data);
  let far = null;
  let shut = false;
  async function connect() {
    if (shut) return;
    const old = far;
    far = null;
    try { old?.close(); } catch { /* already gone */ }
    if (!backend.openRoom) return;
    let ch = null;
    try {
      ch = backend.openRoom(topic);
      ch.on('m', (p) => hear(p?.text));
      await ch.ready;
      far = ch;
      take('open');
    } catch { try { ch?.close(); } catch { /* never opened */ } setTimeout(connect, 15000); }
  }
  connect();
  return {
    async send(kind, body) {
      const text = await seal(lock, { id: hex(crypto.getRandomValues(new Uint8Array(8))), kind, body });
      near?.postMessage(text);
      try { await far?.send('m', { text }); } catch { /* the next one tells the same */ }
    },
    again: connect,
    close() { shut = true; near?.close(); try { far?.close(); } catch { /* gone */ } },
  };
}
