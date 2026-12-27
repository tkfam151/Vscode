// 💳 classcode.net/pos: how the shop takes money. The admin picks the ways and turns test mode on and off, behind a
// code of their own (admin.js). The same ways as Lumen POS.
//
// In TEST MODE no money can move: no real QR code is drawn, and the ticket says TEST.
// With test mode off, nothing here can see that money arrived. A plain PromptPay code, a wallet's code and
// cash can't tell a web page anything, so the ticket says "not paid yet" and staff confirm it
// (Staff, Tickets). Only a payment company the shop has an account with could confirm by itself. Cards need a card
// machine that is connected (machine.js); for now there is only a pretend one, for test mode.

import { machineById } from './machine.js';

export const WAYS = [
  { id: 'qr', icon: 'qr', pos: 'PromptPay' },
  { id: 'truemoney', icon: 'app', pos: 'TrueMoney', picture: true },
  { id: 'card', icon: 'card', pos: 'Card' },
  { id: 'cash', icon: 'cash', pos: 'Cash' },
  { id: 'touchngo', icon: 'app', pos: 'TouchNGo', picture: true },
];
export const wayById = (id) => WAYS.find((w) => w.id === id);

const PICTURE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const picture = (v) => (typeof v === 'string' && v.length < 300000 && PICTURE.test(v) ? v : '');
/** The set-up as kept on the device. Anything odd falls back to test mode. */
export function cleanPay(raw) {
  const x = raw && typeof raw === 'object' ? raw : {};
  const ways = Array.isArray(x.ways) ? WAYS.map((w) => w.id).filter((id) => x.ways.includes(id)) : ['qr', 'truemoney', 'cash'];
  const machine = machineById(x.machine) ? x.machine : '';
  const some = ways.filter((id) => id !== 'card' || machine);
  const pay = { live: false, ways: some.length ? some : ['cash'], machine, cashAt: x.cashAt === 'machine' ? 'machine' : 'counter', promptpay: promptPayId(x.promptpay), name: typeof x.name === 'string' ? x.name.trim().slice(0, 40) : 'Mendowa', truemoney: picture(x.truemoney), touchngo: picture(x.touchngo) };
  return { ...pay, live: x.live === true && !missing(pay) };
}
/** What still has to be filled in before test mode can go off: the first way that isn't ready, or ''. */
export const missing = (pay) => pay.ways.find((id) => (id === 'qr' ? !pay.promptpay : id === 'card' ? !machineById(pay.machine)?.live : id === 'cash' ? pay.cashAt === 'machine' : // no real cash machine yet
  wayById(id)?.picture && !pay[id])) || '';

// ---- PromptPay: the Thai QR standard (EMVCo), as Lumen POS draws it (its src/lib/promptpay.ts) ----
/** A phone number (10 digits), a tax or national ID (13) or an e-wallet ID (15). '' when it's none of these. */
export function promptPayId(typed) {
  const d = String(typed ?? '').replace(/\D/g, '');
  return (d.length === 10 && d.startsWith('0')) || d.length === 13 || d.length === 15 ? d : '';
}
const field = (id, v) => id + String(v.length).padStart(2, '0') + v;
export function crc16(s) {
  let crc = 0xffff;
  for (const b of new TextEncoder().encode(s)) {
    crc ^= b << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}
export function promptPay(id, amount) {
  const d = promptPayId(id);
  if (!d || !(amount > 0)) return '';
  const who = d.length === 10 ? field('01', `0066${d.slice(1)}`) : field(d.length === 13 ? '02' : '03', d);
  const p = `${field('00', '01')}${field('01', '12')}${field('29', field('00', 'A000000677010111') + who)}${field('53', '764')}${field('54', amount.toFixed(2))}${field('58', 'TH')}6304`;
  return p + crc16(p);
}

// ---- where an order stands ----
/** 'test' · 'wait' for staff to confirm the money · 'paid' · 'void' */
export const stateOf = (pay) => (pay.live ? 'wait' : 'test');
/** A real order that isn't finished with: staff haven't confirmed the money, or Lumen POS hasn't got it yet. */
export const open = (o) => o.state === 'wait' || (o.state === 'paid' && !o.sent && !o.refused);
