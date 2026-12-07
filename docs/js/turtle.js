// The turtle drawing panel: draws what `import turtle` programs do
// (see turtle-sim.js) on a canvas next to the code.

import { h } from './assignments.js';

const SHAPES = {
  classic: [[0, 0], [-9, 5], [-7, 0], [-9, -5]],
  arrow: [[0, 0], [-10, 7], [-10, -7]],
  triangle: [[5, 0], [-5, 6], [-5, -6]],
  square: [[6, 6], [-6, 6], [-6, -6], [6, -6]],
  turtle: [[16, 0], [14, 2], [10, 1], [7, 4], [9, 7], [8, 9], [5, 6], [1, 7], [-3, 5], [-6, 8], [-8, 6], [-5, 4], [-7, 0], [-5, -4], [-8, -6], [-6, -8], [-3, -5], [1, -7], [5, -6], [8, -9], [9, -7], [7, -4], [10, -1], [14, -2]],
};

export function turtlePanel({ onClose }) {
  const paper = h('canvas', { class: 'turtle-paper' });
  const top = h('canvas', { class: 'turtle-top', 'aria-hidden': 'true' });
  const stage = h('div', { class: 'turtle-stage' }, paper, top);
  const state = { w: 400, h: 400, bg: 'white', ops: [], turtles: new Map() };
  let scale = 1;
  const dpr = () => window.devicePixelRatio || 1;

  // turtle coordinates (0, 0 in the middle, y up) -> canvas pixels
  const X = (x) => (x + state.w / 2) * scale;
  const Y = (y) => (state.h / 2 - y) * scale;

  const fit = () => {
    const box = stage.getBoundingClientRect();
    const avail = Math.max(120, Math.min(box.width || 400, 900));
    scale = Math.min(avail / state.w, (window.innerHeight * 0.7) / state.h);
    for (const c of [paper, top]) {
      c.width = Math.round(state.w * scale * dpr());
      c.height = Math.round(state.h * scale * dpr());
      c.style.width = `${state.w * scale}px`;
      c.style.height = `${state.h * scale}px`;
      c.getContext('2d').setTransform(dpr(), 0, 0, dpr(), 0, 0);
    }
    redraw();
  };

  const drawShape = (ctx, x, y, heading, shape, stroke, fill, s = 1) => {
    const pts = SHAPES[shape] || (shape === 'circle' ? null : SHAPES.classic);
    ctx.save();
    ctx.translate(X(x), Y(y));
    ctx.rotate((-heading * Math.PI) / 180);
    ctx.scale(s, s);
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.beginPath();
    if (!pts) ctx.arc(0, 0, 7, 0, Math.PI * 2);
    else pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, -py) : ctx.moveTo(px, -py)));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  };

  const paint = (ctx, op) => {
    const [kind] = op;
    if (kind === 'line') {
      const [, , x1, y1, x2, y2, color, width] = op;
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1, width) * scale;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(X(x1), Y(y1));
      ctx.lineTo(X(x2), Y(y2));
      ctx.stroke();
    } else if (kind === 'fill') {
      const [, , pts, fill, stroke, width] = op;
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y))));
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill('evenodd');
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = Math.max(1, width) * scale;
        ctx.lineJoin = 'round';
        ctx.stroke();
      }
    } else if (kind === 'dot') {
      const [, , x, y, size, color] = op;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(X(x), Y(y), (size / 2) * scale, 0, Math.PI * 2);
      ctx.fill();
    } else if (kind === 'text') {
      const [, , x, y, text, color, font, align] = op;
      ctx.fillStyle = color;
      ctx.font = font.replace(/(\d+)px/, (m, n) => `${Math.round(n * scale)}px`);
      ctx.textAlign = align === 'center' ? 'center' : align === 'right' ? 'right' : 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(text, X(x), Y(y));
    } else if (kind === 'stamp') {
      const [, , x, y, heading, shape, color, fill, s] = op;
      drawShape(ctx, x, y, heading, shape, color, fill, s * scale);
    }
  };

  const redraw = () => {
    const ctx = paper.getContext('2d');
    ctx.fillStyle = state.bg;
    ctx.fillRect(0, 0, state.w * scale, state.h * scale);
    for (const op of state.ops) paint(ctx, op);
    drawTurtles();
  };
  const drawTurtles = () => {
    const ctx = top.getContext('2d');
    ctx.clearRect(0, 0, state.w * scale, state.h * scale);
    for (const t of state.turtles.values()) if (t.visible) drawShape(ctx, t.x, t.y, t.heading, t.shape, t.pen, t.fill, t.scale * Math.max(scale, 0.6));
  };

  let turtlesDirty = false;
  const handle = (ev) => {
    if (ev.t !== 'turtle') return;
    const ctx = paper.getContext('2d');
    let full = false;
    for (const op of ev.ops) {
      const [kind] = op;
      if (kind === 'reset') {
        [, state.w, state.h, state.bg] = op;
        state.ops = [];
        state.turtles.clear();
        full = true;
      } else if (kind === 'bg') {
        state.bg = op[1];
        full = true;
      } else if (kind === 'size') {
        [, state.w, state.h] = op;
        full = true;
      } else if (kind === 'clear') {
        state.ops = op[1] == null ? [] : state.ops.filter((o) => o[1] !== op[1]);
        full = true;
      } else if (kind === 'pose') {
        const [, id, x, y, heading, visible, shape, pen, fill, s] = op;
        state.turtles.set(id, { x, y, heading, visible, shape, pen, fill, scale: s });
        turtlesDirty = true;
      } else {
        state.ops.push(op);
        if (state.ops.length > 200000) state.ops.splice(0, 20000);
        if (!full) paint(ctx, op);
      }
    }
    if (full) fit();
    else if (turtlesDirty) {
      turtlesDirty = false;
      drawTurtles();
    }
  };

  const savePng = () => {
    paper.toBlob((blob) => {
      const a = h('a', { href: URL.createObjectURL(blob), download: 'turtle-drawing.png' });
      a.click();
    });
  };

  const el = h(
    'div',
    { class: 'turtle-view' },
    h('div', { class: 'robot-bar' }, h('strong', {}, '🐢 Turtle'), h('span', { class: 'spacer' }), h('button', { class: 'btn small', type: 'button', onclick: savePng }, '⬇ Save picture'), onClose ? h('button', { class: 'icon', type: 'button', title: 'Close', onclick: onClose }, '✕') : ''),
    stage,
    h('p', { class: 'muted small' }, 'import turtle draws here. Tip: turtle.speed(0) or turtle.tracer(0) draws instantly.'),
  );
  new ResizeObserver(() => fit()).observe(stage);
  return { el, handle, draw: fit };
}
