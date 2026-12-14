// 🌐 Network simulator: a message split into packets crosses a network of routers. Break links and
// watch packets take other routes, arrive out of order, or get lost. Plus the protocol layers and IP addresses.
import { h } from './assignments.js';
import { panel, labTabs, svg } from './labs.js';
import { press } from './keys.js';

const NODES = {
  A: [50, 150, '💻', '192.168.1.10'],
  R1: [170, 70],
  R2: [170, 230],
  R3: [320, 40],
  R4: [320, 150],
  R5: [320, 260],
  R6: [470, 90],
  R7: [470, 220],
  B: [590, 150, '🖥', '203.0.113.5'],
};
const LINKS = [['A', 'R1'], ['A', 'R2'], ['R1', 'R3'], ['R1', 'R4'], ['R2', 'R4'], ['R2', 'R5'], ['R3', 'R6'], ['R4', 'R6'], ['R4', 'R7'], ['R5', 'R7'], ['R6', 'B'], ['R7', 'B'], ['R3', 'R4'], ['R4', 'R5']];

/** A shortest route over working links; ties are broken at random, like busy routers. */
function route(broken, from = 'A', to = 'B') {
  const prev = { [from]: null };
  const queue = [from];
  while (queue.length) {
    const n = queue.shift();
    if (n === to) break;
    const next = LINKS.filter(([x, y], i) => !broken.has(i) && (x === n || y === n)).map(([x, y]) => (x === n ? y : x)).sort(() => Math.random() - 0.5);
    for (const m of next) if (!(m in prev)) (prev[m] = n), queue.push(m);
  }
  if (!(to in prev)) return null;
  const path = [];
  for (let n = to; n; n = prev[n]) path.unshift(n);
  return path;
}

function simulator() {
  const broken = new Set();
  const map = svg('svg', { viewBox: '0 0 640 300', class: 'net-map', role: 'img', 'aria-label': 'Network map' });
  const msg = h('input', { value: 'Hello from computer A!', maxlength: 80, 'aria-label': 'Message' });
  const size = h('select', { 'aria-label': 'Packet size' }, [4, 6, 8].map((n) => h('option', { value: n, selected: n === 6 }, `${n} characters a packet`)));
  const log = h('div', { class: 'net-log' });
  const got = h('p', { class: 'net-got' });
  const layer = svg('g', {});
  const draw = () => {
    map.replaceChildren(
      ...LINKS.map(([x, y], i) => {
        const [x1, y1] = NODES[x];
        const [x2, y2] = NODES[y];
        return svg('line', { x1, y1, x2, y2, class: `net-link${broken.has(i) ? ' broken' : ''}`, ...press(i, `Link ${x} to ${y}: ${broken.has(i) ? 'broken, press to fix' : 'press to break'}`), onclick: () => (broken.has(i) ? broken.delete(i) : broken.add(i), draw()) }, svg('title', {}, broken.has(i) ? 'Broken: click to fix' : 'Click to break this link'));
      }),
      ...Object.entries(NODES).map(([k, [x, y, icon, ip]]) =>
        icon
          ? svg('g', {}, svg('text', { x, y: y + 10, 'text-anchor': 'middle', class: 'net-pc' }, icon), svg('text', { x, y: y + 36, 'text-anchor': 'middle', class: 'net-label' }, `${k} · ${ip}`))
          : svg('g', {}, svg('circle', { cx: x, cy: y, r: 16, class: 'net-router' }), svg('text', { x, y: y + 4, 'text-anchor': 'middle', class: 'net-rlabel' }, k)),
      ),
      layer,
    );
  };
  const send = () => {
    const text = msg.value || ' ';
    const n = Number(size.value);
    const packets = [];
    for (let i = 0; i < text.length; i += n) packets.push({ seq: packets.length + 1, data: text.slice(i, i + n) });
    log.replaceChildren();
    got.textContent = '';
    layer.replaceChildren();
    const arrived = [];
    let finished = 0;
    packets.forEach((p, idx) => {
      const path = route(broken);
      const line = h('div', { class: 'small' }, h('b', {}, `Packet ${p.seq}/${packets.length}`), ` "${p.data}" · from 192.168.1.10 to 203.0.113.5 · `, path ? `route ${path.join(' → ')}` : h('span', { class: 'error' }, 'no route: lost'));
      log.append(line);
      if (!path) {
        finished++;
        return;
      }
      const dot = svg('circle', { r: 9, class: 'net-packet', cx: NODES.A[0], cy: NODES.A[1] }, svg('title', {}, `Packet ${p.seq}`));
      const lab = svg('text', { class: 'net-plabel', 'text-anchor': 'middle' }, String(p.seq));
      layer.append(dot, lab);
      const hops = path.map((k) => NODES[k]);
      const hopMs = 420 + Math.random() * 380; // some routes are busier
      const start = performance.now() + idx * 250;
      const tick = (t) => {
        if (!map.isConnected) return;
        const s = Math.max(0, (t - start) / hopMs);
        const i = Math.min(hops.length - 2, Math.floor(s));
        const f = Math.min(1, s - i);
        const [x1, y1] = hops[i];
        const [x2, y2] = hops[i + 1];
        const x = x1 + (x2 - x1) * f;
        const y = y1 + (y2 - y1) * f;
        dot.setAttribute('cx', x);
        dot.setAttribute('cy', y);
        lab.setAttribute('x', x);
        lab.setAttribute('y', y + 4);
        if (s < hops.length - 1) return requestAnimationFrame(tick);
        arrived.push(p);
        finished++;
        dot.remove();
        lab.remove();
        got.replaceChildren(h('b', {}, 'B received (in arrival order): '), arrived.map((q) => `[${q.seq}]`).join(' '), h('br'), h('b', {}, 'Put back in order by number: '), [...arrived].sort((x, y) => x.seq - y.seq).map((q) => q.data).join(''));
        if (finished === packets.length && arrived.length < packets.length) got.append(h('br'), h('span', { class: 'error' }, `${packets.length - arrived.length} packet(s) lost. B asks A to send them again (TCP).`));
      };
      requestAnimationFrame(tick);
    });
    if (!route(broken)) got.replaceChildren(h('span', { class: 'error' }, 'No route from A to B. Fix a link and try again.'));
  };
  draw();
  return panel(
    '📦 Packet switching',
    h('p', { class: 'muted small' }, 'Click a link to break it (click again to fix). Each packet finds its own route, so they can arrive in a different order.'),
    map,
    h('div', { class: 'row' }, msg, size, h('button', { class: 'btn primary', type: 'button', onclick: send }, '📤 Send'), h('button', { class: 'btn small', type: 'button', onclick: () => (broken.clear(), draw()) }, 'Fix all links')),
    got,
    log,
  );
}

function layers() {
  const data = h('input', { value: 'GET /index.html', 'aria-label': 'Data' });
  const out = h('div', {});
  const draw = () =>
    out.replaceChildren(
      h(
        'div',
        { class: 'layer l4' },
        h('b', {}, '4. Link layer'),
        ' adds the next device’s MAC address: ',
        h('code', {}, 'to 3C:22:FB:9A:10:01'),
        h(
          'div',
          { class: 'layer l3' },
          h('b', {}, '3. Internet layer (IP)'),
          ' adds IP addresses: ',
          h('code', {}, 'from 192.168.1.10 to 203.0.113.5'),
          h('div', { class: 'layer l2' }, h('b', {}, '2. Transport layer (TCP)'), ' splits into packets, numbers them and adds ports: ', h('code', {}, 'port 80 · packet 1 of 1'), h('div', { class: 'layer l1' }, h('b', {}, '1. Application layer (HTTP)'), ' the data: ', h('code', {}, data.value || '(nothing)'))),
        ),
      ),
      h('p', { class: 'muted small' }, 'Sending goes down the layers (each wraps the one before); receiving goes back up, each layer taking off its part. Other application protocols: HTTPS, FTP, SMTP and IMAP for email.'),
    );
  data.oninput = draw;
  draw();
  return panel('🧅 TCP/IP layers', h('label', {}, 'What the app sends', data), out);
}

function addresses() {
  const ip = h('input', { value: '192.168.1.10', 'aria-label': 'IP address' });
  const out = h('div', {});
  const draw = () => {
    const parts = ip.value.trim().split('.');
    const ok = parts.length === 4 && parts.every((p) => /^\d{1,3}$/.test(p) && Number(p) <= 255);
    if (!ok) return out.replaceChildren(h('p', { class: 'error' }, '✗ Not a valid IPv4 address: it needs 4 numbers from 0 to 255 with dots between.'));
    const n = parts.map(Number);
    const priv = n[0] === 10 || (n[0] === 172 && n[1] >= 16 && n[1] <= 31) || (n[0] === 192 && n[1] === 168);
    out.replaceChildren(
      h('p', { class: 'ok-line' }, '✓ Valid IPv4 address', priv ? ' (private: used inside a home or school network)' : n[0] === 127 ? ' (this computer itself)' : ' (public)'),
      h('p', { class: 'mono' }, n.map((x) => x.toString(2).padStart(8, '0')).join('.'), h('span', { class: 'muted' }, ' = 32 bits')),
      h('p', { class: 'muted small' }, 'IPv4 has 2^32 ≈ 4.3 billion addresses, not enough for every device, so IPv6 uses 128 bits written in hex, e.g. 2001:0db8:85a3:0000:0000:8a2e:0370:7334. A MAC address (48 bits, e.g. 3C:22:FB:9A:10:01) is fixed to the network card; an IP address can change.'),
    );
  };
  ip.oninput = draw;
  draw();
  return panel('🏷 IP addresses', ip, out);
}

export function lab() {
  return labTabs([
    ['Packets', simulator],
    ['Layers', layers],
    ['Addresses', addresses],
  ]);
}
