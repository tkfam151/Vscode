// 🔑 Public-key lab: RSA with small primes. Make the two keys, encrypt a message with the public
// key and decrypt it with the private one, and see why sharing the public key is safe.
import { h } from './assignments.js';
import { panel } from './labs.js';
import { rsaKeys, encrypt, decrypt } from './lab-kit.js';

export function lab() {
  const p = h('input', { type: 'number', class: 'mono cl-num', value: 61, 'aria-label': 'Prime p' });
  const q = h('input', { type: 'number', class: 'mono cl-num', value: 53, 'aria-label': 'Prime q' });
  const keys = h('div', { 'aria-live': 'polite' });
  const msg = h('input', { class: 'mono ht-url', value: 'Hi 7A!', 'aria-label': 'Message' });
  const out = h('div', { class: 'small' });
  const crack = h('div', { class: 'small' });
  let k = null;
  const draw = () => {
    k = rsaKeys(Number(p.value), Number(q.value));
    if (k.error) {
      keys.replaceChildren(h('p', { class: 'ht-status bad small' }, k.error, ' Some primes to try: 61, 53, 89, 97, 101, 103.'));
      out.replaceChildren();
      return;
    }
    keys.replaceChildren(h('ol', { class: 'small rsa-steps' },
      h('li', {}, 'n = p × q = ', h('b', { class: 'mono' }, `${p.value} × ${q.value} = ${k.n}`)),
      h('li', {}, 'φ = (p − 1) × (q − 1) = ', h('b', { class: 'mono' }, k.phi)),
      h('li', {}, 'Pick e with no factor shared with φ: ', h('b', { class: 'mono' }, `e = ${k.e}`)),
      h('li', {}, 'Find d so that e × d leaves 1 when divided by φ: ', h('b', { class: 'mono' }, `d = ${k.d}`), h('span', { class: 'muted' }, ` (${k.e} × ${k.d} = ${k.e * k.d} = ${Math.floor((k.e * k.d) / k.phi)} × ${k.phi} + 1)`))),
      h('div', { class: 'rsa-keys' }, h('div', { class: 'rsa-key pub' }, '🔓 Public key (share it)', h('b', { class: 'mono' }, `(e ${k.e}, n ${k.n})`)), h('div', { class: 'rsa-key priv' }, '🔒 Private key (keep it secret)', h('b', { class: 'mono' }, `(d ${k.d}, n ${k.n})`))));
    run();
  };
  const run = () => {
    if (!k || k.error) return;
    const text = [...msg.value].filter((c) => c.codePointAt(0) < k.n).join('');
    const enc = encrypt(text, k.e, k.n);
    out.replaceChildren(
      h('p', {}, 'Each letter becomes its code, then ', h('code', {}, `code^${k.e} mod ${k.n}`), ':'),
      h('div', { class: 'rsa-grid mono' }, [...text].map((c, i) => h('div', {}, h('span', {}, c === ' ' ? '␣' : c), h('span', { class: 'muted' }, c.codePointAt(0)), h('b', {}, enc[i])))),
      h('p', {}, 'Decrypted with the private key (', h('code', {}, `number^${k.d} mod ${k.n}`), '): ', h('b', { class: 'mono' }, decrypt(enc, k.d, k.n))));
    crack.replaceChildren();
  };
  const tryCrack = () => {
    if (!k || k.error) return;
    let steps = 0;
    let f = 2;
    for (; f * f <= k.n; f++) {
      steps++;
      if (k.n % f === 0) break;
    }
    crack.replaceChildren(h('p', {}, `Trying divisors of ${k.n}: found ${f} × ${k.n / f} after ${steps} tries. With p and q, anyone can work out d, so tiny keys are easy to break.`),
      h('p', {}, 'Real keys use primes with over 300 digits. Trying divisors one by one would take longer than the age of the universe. That is why the public key can be shared.'));
  };
  p.oninput = q.oninput = draw;
  msg.oninput = run;
  draw();
  return h('div', {},
    panel('🔑 Make the keys', h('div', { class: 'row cl-row' }, h('label', { class: 'small' }, 'p ', p), h('label', { class: 'small' }, 'q ', q), h('span', { class: 'small muted' }, 'Two different primes.')), keys),
    panel('✉️ Send a secret', h('p', { class: 'small muted' }, 'Anyone can lock a message with the public key. Only the private key unlocks it.'), msg, out),
    panel('🕵️ Can someone break it?', h('button', { type: 'button', class: 'btn small', onclick: tryCrack }, 'Try to find p and q from n'), crack),
  );
}
