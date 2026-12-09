// A drawing pad for drawings and for writing on worksheets: pen, highlighter, eraser,
// line, box, circle and text, with undo and redo. Strokes are kept as data (in 0-1
// coordinates), so they redraw at any size and can be saved and opened again.

import { h } from './assignments.js';

const COLORS = ['#111827', '#dc2626', '#2563eb', '#16a34a', '#f59e0b', '#9333ea', '#ffffff'];
const SIZES = [2, 5, 10];
const TOOLS = [
  ['pen', '✏️', 'Pen'],
  ['hl', '🖍', 'Highlighter'],
  ['erase', '🧽', 'Eraser'],
  ['line', '╱', 'Line'],
  ['rect', '▭', 'Box'],
  ['ellipse', '◯', 'Circle'],
  ['text', 'T', 'Text'],
];

/** Paints a background pattern: blank, grid, lines or dots. */
export function paintPattern(ctx, w, hgt, kind) {
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, hgt);
  const step = Math.round(w / 32);
  ctx.strokeStyle = ctx.fillStyle = '#cbd5e1';
  ctx.lineWidth = 1;
  if (kind === 'grid' || kind === 'lines') {
    ctx.beginPath();
    for (let y = step; y < hgt; y += step) (ctx.moveTo(0, y + 0.5), ctx.lineTo(w, y + 0.5));
    if (kind === 'grid') for (let x = step; x < w; x += step) (ctx.moveTo(x + 0.5, 0), ctx.lineTo(x + 0.5, hgt));
    ctx.stroke();
  } else if (kind === 'dots') {
    for (let y = step; y < hgt; y += step) for (let x = step; x < w; x += step) ctx.fillRect(x - 1, y - 1, 2, 2);
  }
}

/** Draws one saved stroke onto a canvas context of size w × h. */
function paint(ctx, op, w, hh) {
  const X = (p) => p[0] * w;
  const Y = (p) => p[1] * hh;
  const lw = (op.w || 2) * (w / 1000);
  ctx.save();
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.strokeStyle = ctx.fillStyle = op.c || '#111827';
  ctx.lineWidth = lw;
  if (op.t === 'hl') {
    ctx.globalAlpha = 0.3;
    ctx.lineWidth = lw * 4;
  }
  if (op.t === 'erase') {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineWidth = lw * 4;
  }
  if (op.t === 'pen' || op.t === 'hl' || op.t === 'erase') {
    ctx.beginPath();
    op.pts.forEach((p, i) => (i ? ctx.lineTo(X(p), Y(p)) : ctx.moveTo(X(p), Y(p))));
    if (op.pts.length === 1) ctx.lineTo(X(op.pts[0]) + 0.1, Y(op.pts[0]));
    ctx.stroke();
  } else if (op.t === 'line') {
    ctx.beginPath();
    ctx.moveTo(X(op.a), Y(op.a));
    ctx.lineTo(X(op.b), Y(op.b));
    ctx.stroke();
  } else if (op.t === 'rect') {
    ctx.strokeRect(Math.min(X(op.a), X(op.b)), Math.min(Y(op.a), Y(op.b)), Math.abs(X(op.b) - X(op.a)), Math.abs(Y(op.b) - Y(op.a)));
  } else if (op.t === 'ellipse') {
    ctx.beginPath();
    ctx.ellipse((X(op.a) + X(op.b)) / 2, (Y(op.a) + Y(op.b)) / 2, Math.abs(X(op.b) - X(op.a)) / 2, Math.abs(Y(op.b) - Y(op.a)) / 2, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (op.t === 'text') {
    ctx.font = `${Math.round((op.s || 18) * (w / 1000))}px system-ui, sans-serif`;
    ctx.textBaseline = 'top';
    String(op.text || '').split('\n').forEach((line, i) => ctx.fillText(line, X(op.at), Y(op.at) + i * (op.s || 18) * 1.25 * (w / 1000)));
  }
  ctx.restore();
}

/** Only well-formed strokes, with numbers between 0 and 1 (saved work comes back through here). */
export function cleanOps(list) {
  const n = (x) => Math.min(1, Math.max(0, Number(x) || 0));
  const pt = (p) => [n(p?.[0]), n(p?.[1])];
  const col = (c) => (/^#[0-9a-f]{6}$/i.test(c) ? c : '#111827');
  return (Array.isArray(list) ? list : [])
    .slice(0, 5000)
    .map((op) => {
      if (['pen', 'hl', 'erase'].includes(op?.t)) return { t: op.t, c: col(op.c), w: Math.min(40, Number(op.w) || 2), pts: (op.pts || []).slice(0, 4000).map(pt) };
      if (['line', 'rect', 'ellipse'].includes(op?.t)) return { t: op.t, c: col(op.c), w: Math.min(40, Number(op.w) || 2), a: pt(op.a), b: pt(op.b) };
      if (op?.t === 'text') return { t: 'text', c: col(op.c), s: Math.min(80, Number(op.s) || 18), at: pt(op.at), text: String(op.text || '').slice(0, 500) };
      return null;
    })
    .filter(Boolean);
}

/**
 * A drawing pad. `ratio` is height / width. `paintBackground(ctx, w, h)` draws what is under the ink
 * (a pattern, a picture or a PDF page). Returns { el, ops(), png(), redraw() }.
 */
export function drawPad({ ratio = 0.65, ops = [], readOnly = false, paintBackground = (ctx, w, hh) => paintPattern(ctx, w, hh, 'blank'), onChange = () => {}, label = 'Drawing' }) {
  let list = cleanOps(ops);
  let undone = [];
  let tool = 'pen';
  let color = COLORS[0];
  let size = SIZES[0];
  const bg = h('canvas', { class: 'pad-bg', 'aria-hidden': 'true' });
  const ink = h('canvas', { class: 'pad-ink', role: 'img', 'aria-label': label });
  const wrap = h('div', { class: `pad${readOnly ? ' read' : ''}` }, bg, ink);
  let W = 0;
  let H = 0;
  const size2 = () => {
    const cssW = Math.max(200, wrap.clientWidth || 800);
    const dpr = window.devicePixelRatio || 1;
    W = Math.round(cssW * dpr);
    H = Math.round(cssW * ratio * dpr);
    for (const c of [bg, ink]) {
      c.width = W;
      c.height = H;
      c.style.height = `${Math.round(cssW * ratio)}px`;
    }
    wrap.style.height = `${Math.round(cssW * ratio)}px`;
  };
  const redrawInk = (extra) => {
    const g = ink.getContext('2d');
    g.clearRect(0, 0, W, H);
    for (const op of list) paint(g, op, W, H);
    if (extra) paint(g, extra, W, H);
  };
  const redraw = async () => {
    size2();
    await paintBackground(bg.getContext('2d'), W, H);
    redrawInk();
  };
  const changed = () => {
    redrawInk();
    onChange(list);
    drawBar();
  };

  // ---- drawing with a finger, pen or mouse ----
  let cur = null;
  const at = (ev) => {
    const r = ink.getBoundingClientRect();
    const n = (v) => Math.round(Math.min(1, Math.max(0, v)) * 10000) / 10000;
    return [n((ev.clientX - r.left) / r.width), n((ev.clientY - r.top) / r.height)];
  };
  if (!readOnly) {
    ink.addEventListener('pointerdown', (ev) => {
      ev.preventDefault();
      const p = at(ev);
      if (tool === 'text') {
        const text = prompt('Type the text to place here:');
        if (text && text.trim()) {
          list.push({ t: 'text', c: color, s: [20, 30, 44][SIZES.indexOf(size)], at: p, text: text.slice(0, 500) });
          undone = [];
          changed();
        }
        return;
      }
      ink.setPointerCapture(ev.pointerId);
      cur = ['pen', 'hl', 'erase'].includes(tool) ? { t: tool, c: color, w: size, pts: [p] } : { t: tool, c: color, w: size, a: p, b: p };
      redrawInk(cur);
    });
    ink.addEventListener('pointermove', (ev) => {
      if (!cur) return;
      const p = at(ev);
      if (cur.pts) {
        const last = cur.pts[cur.pts.length - 1];
        if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 0.002) return;
        cur.pts.push(p);
      } else cur.b = p;
      redrawInk(cur);
    });
    const end = () => {
      if (!cur) return;
      list.push(cur);
      cur = null;
      undone = [];
      changed();
    };
    ink.addEventListener('pointerup', end);
    ink.addEventListener('pointercancel', end);
  }

  // ---- toolbar ----
  const bar = h('div', { class: 'pad-bar', role: 'toolbar', 'aria-label': 'Drawing tools' });
  const drawBar = () => {
    if (readOnly) return;
    bar.replaceChildren(
      ...TOOLS.map(([k, icon, title]) => h('button', { type: 'button', class: `btn small${tool === k ? ' primary' : ''}`, title, 'aria-label': title, 'aria-pressed': String(tool === k), onclick: () => ((tool = k), drawBar()) }, icon)),
      h('span', { class: 'pad-sep' }),
      ...COLORS.map((c) => h('button', { type: 'button', class: `pad-color${color === c ? ' on' : ''}`, style: `background:${c}`, title: c === '#ffffff' ? 'White' : 'Colour', 'aria-label': `Colour ${c}`, 'aria-pressed': String(color === c), onclick: () => ((color = c), drawBar()) })),
      h('span', { class: 'pad-sep' }),
      ...SIZES.map((s, i) => h('button', { type: 'button', class: `btn small${size === s ? ' primary' : ''}`, title: ['Thin', 'Medium', 'Thick'][i], 'aria-label': ['Thin', 'Medium', 'Thick'][i], onclick: () => ((size = s), drawBar()) }, ['·', '•', '●'][i])),
      h('span', { class: 'pad-sep' }),
      h('button', { type: 'button', class: 'btn small', title: 'Undo', 'aria-label': 'Undo', disabled: !list.length, onclick: () => (undone.push(list.pop()), changed()) }, '↶'),
      h('button', { type: 'button', class: 'btn small', title: 'Redo', 'aria-label': 'Redo', disabled: !undone.length, onclick: () => (list.push(undone.pop()), changed()) }, '↷'),
      h('button', { type: 'button', class: 'btn small', title: 'Clear everything', onclick: () => list.length && confirm('Clear the whole drawing?') && ((undone = []), (list = []), changed()) }, '🗑'),
    );
  };
  drawBar();
  const el = h('div', { class: 'pad-box' }, readOnly ? '' : bar, wrap);
  // size once it is on the page, and again when the window changes size
  const ro = new ResizeObserver(() => {
    if (!el.isConnected) return ro.disconnect();
    if (Math.abs((wrap.clientWidth || 0) * (window.devicePixelRatio || 1) - W) > 2) redraw();
  });
  ro.observe(wrap);
  return {
    el,
    ops: () => list,
    redraw,
    /** The picture: background and ink together. */
    png: (type = 'image/png') => {
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const g = c.getContext('2d');
      g.drawImage(bg, 0, 0);
      g.drawImage(ink, 0, 0);
      return c.toDataURL(type, 0.85);
    },
  };
}
