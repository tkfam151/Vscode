// #️⃣ Hashing: put keys in a hash table and watch collisions get handled by linear probing or
// chaining, then see why passwords are stored as salted hashes, never as the password itself.
import { h } from './assignments.js';
import { panel, labTabs } from './labs.js';

export const HASHES = {
  sum: ['Add the letter codes, mod size', (k, m) => [...String(k)].reduce((a, c) => a + c.charCodeAt(0), 0) % m],
  first: ['First letter code, mod size', (k, m) => (String(k).charCodeAt(0) || 0) % m],
  poly: ['Letter codes × 31 each step, mod size', (k, m) => [...String(k)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % m, 0)],
};

/** Inserts keys into a table of size m. Returns { slots, log, collisions }. */
export function buildTable(keys, m, hashKey, mode) {
  const fn = HASHES[hashKey][1];
  const slots = Array.from({ length: m }, () => (mode === 'chain' ? [] : null));
  const log = [];
  let collisions = 0;
  for (const k of keys) {
    const home = fn(k, m);
    if (mode === 'chain') {
      if (slots[home].length) collisions++;
      if (!slots[home].includes(k)) slots[home].push(k);
      log.push(`${k} → ${home}${slots[home].length > 1 ? ' (added to the chain)' : ''}`);
      continue;
    }
    let i = home;
    let probes = 0;
    while (slots[i] !== null && slots[i] !== k && probes < m) (i = (i + 1) % m), probes++;
    if (probes >= m) {
      log.push(`${k} → table full!`);
      continue;
    }
    if (probes) collisions++;
    slots[i] = k;
    log.push(probes ? `${k} → ${home} taken, tried ${probes} more, put in ${i}` : `${k} → ${home}`);
  }
  return { slots, log, collisions };
}

function tableTab() {
  const keys = h('input', { value: 'cat, dog, owl, bee, ant, eel, fox', 'aria-label': 'Keys', class: 'grow' });
  const size = h('select', { 'aria-label': 'Table size' }, [5, 7, 10, 11, 13].map((n) => h('option', { value: n, selected: n === 7 }, `${n} slots`)));
  const fn = h('select', { 'aria-label': 'Hash function' }, Object.entries(HASHES).map(([k, [name]]) => h('option', { value: k }, name)));
  const mode = h('select', { 'aria-label': 'Collisions' }, h('option', { value: 'probe' }, 'Linear probing (next free slot)'), h('option', { value: 'chain' }, 'Chaining (a list in each slot)'));
  const find = h('input', { placeholder: 'Find a key', 'aria-label': 'Find a key', style: 'width:140px' });
  const out = h('div', {});
  const draw = () => {
    const list = keys.value.split(/[\s,]+/).filter(Boolean).slice(0, 30);
    const m = Number(size.value);
    const t = buildTable(list, m, fn.value, mode.value);
    const f = find.value.trim();
    let path = [];
    let found = -1;
    if (f) {
      const home = HASHES[fn.value][1](f, m);
      if (mode.value === 'chain') (path = [home]), (found = t.slots[home].includes(f) ? home : -1);
      else for (let i = home, n = 0; n < m; i = (i + 1) % m, n++) {
        path.push(i);
        if (t.slots[i] === f) { found = i; break; }
        if (t.slots[i] === null) break;
      }
    }
    out.replaceChildren(
      h('div', { class: 'hash-table' }, t.slots.map((s, i) => h('div', { class: 'hash-slot' + (path.includes(i) ? ' look' : '') + (i === found ? ' found' : '') }, h('span', { class: 'hash-i' }, String(i)), mode.value === 'chain' ? h('span', {}, s.length ? s.join(' → ') : '—') : h('span', {}, s ?? '—')))),
      h('p', { class: 'small' }, `${list.length} keys, ${t.collisions} collision${t.collisions === 1 ? '' : 's'}, load factor ${(list.length / m).toFixed(2)}${list.length > m && mode.value === 'probe' ? ': more keys than slots, so some don’t fit' : ''}.`),
      f && h('p', { class: found >= 0 ? 'ok-line' : 'error' }, found >= 0 ? `Found "${f}" in slot ${found} after looking at ${path.length} slot${path.length === 1 ? '' : 's'}.` : `"${f}" isn't in the table (looked at ${path.join(', ')}).`),
      h('details', { class: 'small' }, h('summary', {}, 'How each key was placed'), h('ol', {}, t.log.map((l) => h('li', {}, l)))),
    );
  };
  [keys, find].forEach((x) => x.addEventListener('input', draw));
  [size, fn, mode].forEach((x) => x.addEventListener('change', draw));
  draw();
  return panel('Hash table', h('div', { class: 'book-form' }, h('label', { class: 'grow' }, 'Keys ', keys), h('label', {}, 'Size ', size), h('label', {}, 'Hash ', fn), h('label', {}, 'Collisions ', mode), h('label', {}, 'Search ', find)), out, h('p', { class: 'small muted' }, 'A good hash spreads keys evenly, so finding one takes about one look whatever the size of the table: O(1) on average.'));
}

const sha256 = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');

function passwordTab() {
  const pw = h('input', { value: 'password1', 'aria-label': 'Password', maxlength: 60 });
  const salt = h('input', { value: 'x7Qp', 'aria-label': 'Salt', maxlength: 16, style: 'width:90px' });
  const out = h('div', {});
  const draw = async () => {
    const a = await sha256(pw.value);
    const b = await sha256(pw.value.slice(0, -1) + String.fromCharCode((pw.value.at(-1) || 'a').charCodeAt(0) + 1));
    const c = await sha256(salt.value + pw.value);
    const same = [...a].filter((ch, i) => ch === b[i]).length;
    out.replaceChildren(
      h('p', { class: 'small' }, 'SHA-256 of your password:'),
      h('code', { class: 'hash-out' }, a),
      h('p', { class: 'small' }, `Change the last letter and the hash is completely different (only ${same} of 64 characters match, by chance):`),
      h('code', { class: 'hash-out' }, b),
      h('p', { class: 'small' }, `With the salt "${salt.value}" added first:`),
      h('code', { class: 'hash-out' }, c),
      h('table', { class: 'grid-table small' }, h('tr', {}, h('th', {}, 'Stored as'), h('th', {}, 'If the database is stolen…')),
        h('tr', {}, h('td', {}, 'The password'), h('td', {}, '😱 Everyone’s password can be read straight away.')),
        h('tr', {}, h('td', {}, 'A hash'), h('td', {}, 'You can’t turn a hash back into the password, but common passwords can be hashed in advance and looked up (a rainbow table), and two people with the same password have the same hash.')),
        h('tr', {}, h('td', {}, 'A salted hash'), h('td', {}, '✓ Each user has their own random salt, so look-up tables don’t work and the same passwords look different. Real systems also use a slow hash (bcrypt, Argon2) so guessing takes far longer.'))),
    );
  };
  [pw, salt].forEach((x) => x.addEventListener('input', draw));
  draw().catch(() => out.replaceChildren(h('p', { class: 'muted' }, 'This browser can’t make SHA-256 hashes here (it needs https).')));
  return panel('Why passwords are hashed', h('div', { class: 'book-form' }, h('label', { class: 'grow' }, 'Password ', pw), h('label', {}, 'Salt ', salt)), out);
}

export function lab() {
  return labTabs([
    ['Hash table', tableTab],
    ['Passwords', passwordTab],
  ]);
}
