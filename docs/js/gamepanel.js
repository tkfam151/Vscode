// The page side of `import game` (see game-sim.js): the board on a canvas, the
// text line above it, and keys (keyboard or on-screen arrows) sent back to Python.

const KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', ' ': 'space', Enter: 'enter', w: 'w', a: 'a', s: 's', d: 'd' };
const keyName = (k) => KEYS[k] || (/^[a-z0-9]$/i.test(k) ? k.toLowerCase() : null);

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('on')) e[k] = v;
    else if (k === 'class') e.className = v;
    else e.setAttribute(k, v);
  }
  e.append(...kids);
  return e;
}

/** The game window. onEvent({ kind: 'key' | 'keyup', key } | { kind: 'close' }) goes back to Python. */
export function gamePanel({ onEvent, onClose }) {
  let w = 10;
  let hgt = 10;
  let bg = '#0f172a';
  let running = false;
  const cells = new Map();
  const canvas = el('canvas', { class: 'game-canvas', tabindex: '0', 'aria-label': 'The game board. Click it, then use the arrow keys.' });
  const line = el('div', { class: 'game-text', 'aria-live': 'polite' });
  const overBox = el('div', { class: 'game-over', hidden: '' });
  const status = el('span', { class: 'muted small' });
  const send = (ev) => running && onEvent(ev);
  const draw = () => {
    const box = canvas.parentElement?.getBoundingClientRect();
    const size = Math.max(8, Math.floor(Math.min(((box?.width || 360) - 4) / w, 520 / hgt)));
    const dpr = window.devicePixelRatio || 1;
    canvas.width = w * size * dpr;
    canvas.height = hgt * size * dpr;
    canvas.style.width = `${w * size}px`;
    canvas.style.height = `${hgt * size}px`;
    const g = canvas.getContext('2d');
    g.scale(dpr, dpr);
    g.fillStyle = bg;
    g.fillRect(0, 0, w * size, hgt * size);
    g.strokeStyle = 'rgba(255,255,255,.06)';
    for (let x = 0; x <= w; x++) g.strokeRect(x * size, 0, 0, hgt * size);
    for (let y = 0; y <= hgt; y++) g.strokeRect(0, y * size, w * size, 0);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `${Math.floor(size * 0.8)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    for (const [k, v] of cells) {
      const [x, y] = k.split(',').map(Number);
      // a colour name or #hex fills the square; anything else is drawn as an emoji or letter
      if (/^#[0-9a-f]{3,8}$/i.test(v) || /^[a-z]+$/i.test(v)) {
        g.fillStyle = v;
        g.fillRect(x * size + 1, y * size + 1, size - 2, size - 2);
      } else g.fillText(v, x * size + size / 2, y * size + size / 2 + 1);
    }
  };
  canvas.addEventListener('keydown', (e) => {
    const k = keyName(e.key);
    if (!k) return;
    e.preventDefault();
    if (!e.repeat) send({ kind: 'key', key: k });
  });
  canvas.addEventListener('keyup', (e) => {
    const k = keyName(e.key);
    if (k) send({ kind: 'keyup', key: k });
  });
  const pad = el(
    'div',
    { class: 'game-pad' },
    ...[
      ['up', '▲'],
      ['left', '◀'],
      ['space', '●'],
      ['right', '▶'],
      ['down', '▼'],
    ].map(([k, t]) =>
      el('button', {
        type: 'button',
        class: `btn small pad-${k}`,
        'aria-label': k,
        onpointerdown: (e) => {
          e.preventDefault();
          send({ kind: 'key', key: k });
        },
        onpointerup: () => send({ kind: 'keyup', key: k }),
      }, t),
    ),
  );
  const stage = el('div', { class: 'game-stage' }, canvas, overBox);
  const panel = el(
    'div',
    { class: 'dbg-panel game-panel' },
    el('div', { class: 'dbg-head' }, el('strong', {}, '🎮 My game'), status, el('button', { class: 'icon', type: 'button', title: 'Close', onclick: () => (send({ kind: 'close' }), onClose?.()) }, '✕')),
    line,
    stage,
    pad,
    el('p', { class: 'muted small' }, 'Click the board, then use the arrow keys, space and letters. On a tablet, use the buttons.'),
  );
  new ResizeObserver(() => draw()).observe(panel);
  return {
    el: panel,
    draw,
    handle(ev) {
      if (ev.op === 'board') {
        w = ev.w;
        hgt = ev.h;
        bg = ev.bg || bg;
        cells.clear();
        overBox.hidden = true;
        line.textContent = '';
      } else if (ev.op === 'frame') {
        for (const [k, v] of Object.entries(ev.cells || {})) v == null ? cells.delete(k) : cells.set(k, v);
        line.textContent = ev.text || '';
        overBox.hidden = !ev.over;
        overBox.textContent = ev.over || '';
      } else if (ev.op === 'running') {
        running = !!ev.on;
        status.textContent = running ? '▶ playing' : '';
        if (running) canvas.focus();
      }
      draw();
    },
  };
}
