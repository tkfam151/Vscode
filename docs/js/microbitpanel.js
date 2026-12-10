// The page side of the on-screen micro:bit (microbit-sim.js): the board with
// its 5 × 5 red lights, buttons A and B, the touch logo, shake and tilt. Presses
// go back to Python as { mb: 'a' | 'b' | 'logo', down } , { mb: 'shake' } or { mb: 'tilt', x, y }.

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

// A 5-row pixel font (each glyph: 5 rows of its columns, # = lit). Lower case shows as upper case.
const FONT = {
  A: ['.##.', '#..#', '####', '#..#', '#..#'], B: ['###.', '#..#', '###.', '#..#', '###.'], C: ['.###', '#...', '#...', '#...', '.###'],
  D: ['###.', '#..#', '#..#', '#..#', '###.'], E: ['####', '#...', '###.', '#...', '####'], F: ['####', '#...', '###.', '#...', '#...'],
  G: ['.###', '#...', '#.##', '#..#', '.###'], H: ['#..#', '#..#', '####', '#..#', '#..#'], I: ['###', '.#.', '.#.', '.#.', '###'],
  J: ['..##', '...#', '...#', '#..#', '.##.'], K: ['#..#', '#.#.', '##..', '#.#.', '#..#'], L: ['#...', '#...', '#...', '#...', '####'],
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#'], N: ['#...#', '##..#', '#.#.#', '#..##', '#...#'], O: ['.##.', '#..#', '#..#', '#..#', '.##.'],
  P: ['###.', '#..#', '###.', '#...', '#...'], Q: ['.##.', '#..#', '#..#', '#.#.', '.#.#'], R: ['###.', '#..#', '###.', '#.#.', '#..#'],
  S: ['.###', '#...', '.##.', '...#', '###.'], T: ['#####', '..#..', '..#..', '..#..', '..#..'], U: ['#..#', '#..#', '#..#', '#..#', '.##.'],
  V: ['#...#', '#...#', '#...#', '.#.#.', '..#..'], W: ['#...#', '#...#', '#.#.#', '##.##', '#...#'], X: ['#..#', '#..#', '.##.', '#..#', '#..#'],
  Y: ['#...#', '.#.#.', '..#..', '..#..', '..#..'], Z: ['####', '...#', '.##.', '#...', '####'],
  0: ['.##.', '#..#', '#..#', '#..#', '.##.'], 1: ['.#.', '##.', '.#.', '.#.', '###'], 2: ['###.', '...#', '.##.', '#...', '####'],
  3: ['###.', '...#', '.##.', '...#', '###.'], 4: ['#..#', '#..#', '####', '...#', '...#'], 5: ['####', '#...', '###.', '...#', '###.'],
  6: ['.##.', '#...', '###.', '#..#', '.##.'], 7: ['####', '...#', '..#.', '.#..', '.#..'], 8: ['.##.', '#..#', '.##.', '#..#', '.##.'],
  9: ['.##.', '#..#', '.###', '...#', '.##.'], ' ': ['..', '..', '..', '..', '..'], '!': ['#', '#', '#', '.', '#'], '?': ['###.', '...#', '.##.', '....', '.#..'],
  '.': ['.', '.', '.', '.', '#'], ',': ['..', '..', '..', '.#', '#.'], ':': ['.', '#', '.', '#', '.'], '-': ['...', '...', '###', '...', '...'],
  '+': ['...', '.#.', '###', '.#.', '...'], '=': ['...', '###', '...', '###', '...'], "'": ['#', '#', '.', '.', '.'], '/': ['...#', '..#.', '.#..', '#...', '#...'],
  '(': ['.#', '#.', '#.', '#.', '.#'], ')': ['#.', '.#', '.#', '.#', '#.'], '<': ['..#', '.#.', '#..', '.#.', '..#'], '>': ['#..', '.#.', '..#', '.#.', '#..'],
  '%': ['#..#', '..#.', '.#..', '#..#', '....'], '*': ['#.#', '.#.', '#.#', '...', '...'], '#': ['.#.#.', '#####', '.#.#.', '#####', '.#.#.'],
};
const glyph = (ch) => FONT[ch] || FONT[ch.toUpperCase()] || FONT['?'];
/** The columns of a piece of text, one gap column after each letter: each column is 5 on/off values. */
const columns = (text) => {
  const cols = [];
  for (const ch of text) {
    const g = glyph(ch);
    for (let c = 0; c < g[0].length; c++) cols.push(g.map((row) => row[c] === '#'));
    cols.push([false, false, false, false, false]);
  }
  return cols;
};

export function microbitPanel({ onEvent, onClose }) {
  let px = '0'.repeat(25);
  let text = null; // { text, start, delay, scroll }
  let raf = 0;
  const canvas = el('canvas', { class: 'mb-canvas', width: 300, height: 240, 'aria-label': 'The micro:bit lights' });
  const live = el('span', { class: 'sr-only', 'aria-live': 'polite' });

  const draw = () => {
    const dpr = window.devicePixelRatio || 1;
    canvas.width = 300 * dpr;
    canvas.height = 240 * dpr;
    const g = canvas.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    // the board
    g.fillStyle = '#1e293b';
    g.beginPath();
    g.roundRect(4, 4, 292, 232, 22);
    g.fill();
    const L = 30; // spacing between lights
    const ox = 150 - 2 * L;
    const oy = 120 - 2 * L;
    // text being shown or scrolled: drawn in red, then seen through the 25 lights
    let lit = [...px].map(Number);
    if (text) {
      // a letter in the middle, or text sliding in from the right
      const cols = text.cols;
      const first = text.scroll ? Math.floor((performance.now() - text.start) / text.delay) - 5 : -Math.floor((5 - (cols.length - 1)) / 2);
      if (text.scroll && first > cols.length) text = null;
      else lit = Array.from({ length: 25 }, (_, i) => (cols[first + (i % 5)]?.[Math.floor(i / 5)] ? 9 : 0));
    }
    for (let i = 0; i < 25; i++) {
      const v = lit[i];
      const x = ox + (i % 5) * L;
      const y = oy + Math.floor(i / 5) * L;
      g.fillStyle = v ? `rgba(255, ${40 + v * 3}, 40, ${0.25 + v / 12})` : '#334155';
      if (v) {
        g.shadowColor = '#ef4444';
        g.shadowBlur = v * 1.5;
      }
      g.fillRect(x - 5, y - 8, 10, 16);
      g.shadowBlur = 0;
    }
    // the logo at the top
    g.strokeStyle = '#cbd5e1';
    g.lineWidth = 2;
    g.beginPath();
    g.ellipse(150, 24, 16, 9, 0, 0, Math.PI * 2);
    g.stroke();
    if (text?.scroll) raf = requestAnimationFrame(draw);
    else raf = 0;
  };
  const kick = () => !raf && (raf = requestAnimationFrame(draw));

  const handle = (ev) => {
    if (ev.op === 'frame') {
      px = String(ev.px || '').padEnd(25, '0').slice(0, 25);
      text = null;
    } else if (ev.op === 'text') {
      text = { cols: columns(String(ev.text).slice(0, 1)), scroll: false };
      live.textContent = ev.text;
    } else if (ev.op === 'scroll') {
      text = { cols: columns(String(ev.text)), scroll: true, start: performance.now(), delay: Math.max(30, ev.delay || 150) };
      px = '0'.repeat(25);
      live.textContent = ev.text;
    }
    kick();
  };

  const hold = (name, label, aria) => {
    const b = el('button', { type: 'button', class: 'mb-btn', 'aria-label': aria }, label);
    b.onpointerdown = (e) => (e.preventDefault(), onEvent({ mb: name, down: true }));
    b.onpointerup = b.onpointerleave = () => onEvent({ mb: name, down: false });
    return b;
  };
  const shake = el('button', { type: 'button', class: 'btn small', onclick: () => onEvent({ mb: 'shake' }) }, '👋 Shake');
  const tilt = (x, y, label) => el('button', { type: 'button', class: 'btn small', title: 'Tilt the micro:bit', onclick: () => onEvent({ mb: 'tilt', x, y }) }, label);
  const board = el('div', { class: 'mb-board' }, hold('a', 'A', 'Button A (or press A)'), canvas, hold('b', 'B', 'Button B (or press B)'));
  const onKey = (e, down) => {
    if (/INPUT|TEXTAREA/.test(e.target.tagName) || e.target.closest?.('.monaco-editor')) return;
    const k = e.key.toLowerCase();
    if (k === 'a' || k === 'b') onEvent({ mb: k, down });
  };
  board.tabIndex = 0;
  board.onkeydown = (e) => !e.repeat && onKey(e, true);
  board.onkeyup = (e) => onKey(e, false);
  const el_ = el(
    'div',
    { class: 'robot-view mb-view' },
    el('div', { class: 'robot-bar' }, el('strong', {}, '🟥 micro:bit'), el('span', { class: 'spacer' }), onClose ? el('button', { class: 'icon', type: 'button', title: 'Close', onclick: onClose }, '✕') : ''),
    board,
    el('div', { class: 'row mb-extra' }, hold('logo', '👆 Logo', 'Touch the logo'), shake, tilt(-1000, 0, '↶ Tilt left'), tilt(0, 0, '⬤ Flat'), tilt(1000, 0, 'Tilt right ↷')),
    el('p', { class: 'muted small' }, 'Click the board, then press A or B on the keyboard, or click the buttons. To put the program on a real micro:bit, use 🍓 Pico / micro:bit.'),
    live,
  );
  draw();
  return { el: el_, handle };
}
