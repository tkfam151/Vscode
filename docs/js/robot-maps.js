// 🗺 Students' own maps for the robot practice field: paint walls, colour zones
// and the start square on a 12 x 12 grid. Saved as maps/<name>.map.json in the
// workspace, so a map travels with the student's work.

import { h } from './assignments.js';

export const GRID = 12;
const FIELD = 2440; // mm, the practice field
const CELL = FIELD / GRID;
const TOOLS = [
  ['#', '🧱 Wall', '#334155'],
  ['R', 'Red', '#ef4444'],
  ['B', 'Blue', '#3b82f6'],
  ['G', 'Green', '#22c55e'],
  ['Y', 'Yellow', '#eab308'],
  ['L', '〰 Line', '#111827'],
  ['X', '🏁 Goal', '#f59e0b'],
  ['S', '🤖 Start', null],
  ['.', '🧽 Rubber', null],
];
const COLOUR = Object.fromEntries(TOOLS.filter((t) => t[2]).map(([k, , c]) => [k, c]));
const ZONE = { R: 'RED', B: 'BLUE', G: 'GREEN', Y: 'YELLOW' };
const LINE = 50; // mm, the width of a line to follow

export const isMapFile = (path) => /\.map\.json$/i.test(path);
export const mapName = (path) => path.split('/').pop().replace(/\.map\.json$/i, '');

/** A map as saved: name, 12 rows of 12 characters, and where the robot starts. */
export function cleanMap(m = {}) {
  const rows = Array.from({ length: GRID }, (_, r) => {
    const row = String(m.grid?.[r] || '').slice(0, GRID);
    return [...row.padEnd(GRID, '.')].map((c) => ('#RBGYLX.'.includes(c) ? c : '.')).join('');
  });
  const s = m.start || {};
  const clamp = (v, d) => (Number.isInteger(v) && v >= 0 && v < GRID ? v : d);
  const lim = (v, hi) => (Number.isFinite(+v) && +v > 0 ? Math.min(hi, Math.round(+v)) : 0);
  return {
    name: String(m.name || 'My map').slice(0, 40),
    grid: rows,
    start: { c: clamp(s.c, 1), r: clamp(s.r, GRID - 2), h: [0, 90, 180, 270].includes(s.h) ? s.h : 0 },
    // 🏁 a challenge: reach a goal square, within a time (seconds) and a number of wall hits (0 = no limit)
    rules: { time: lim(m.rules?.time, 600), hits: lim(m.rules?.hits, 99) },
  };
}

/** What the simulator needs: walls and zones in mm (runs of the same square joined up), and the start pose. */
export function mapToField(m) {
  m = cleanMap(m);
  const walls = [];
  const zones = [];
  const goals = [];
  m.grid.forEach((row, r) => {
    for (let c = 0; c < GRID; ) {
      const k = row[c];
      let e = c + 1;
      while (e < GRID && row[e] === k) e++;
      const rect = [Math.round(c * CELL), Math.round(r * CELL), Math.round((e - c) * CELL), Math.round(CELL)];
      if (k === '#') walls.push(rect);
      else if (ZONE[k]) zones.push([...rect, ZONE[k]]);
      else if (k === 'X') goals.push(rect);
      c = e;
    }
    // 〰 a line square is a 5 cm strip through its middle, joined to the line squares next to it
    for (let c = 0; c < GRID; c++) {
      if (row[c] !== 'L') continue;
      const cx = (c + 0.5) * CELL;
      const cy = (r + 0.5) * CELL;
      const isL = (cc, rr) => m.grid[rr]?.[cc] === 'L';
      const x0 = isL(c - 1, r) ? c * CELL : cx - LINE / 2;
      const x1 = isL(c + 1, r) ? (c + 1) * CELL : cx + LINE / 2;
      const y0 = isL(c, r - 1) ? r * CELL : cy - LINE / 2;
      const y1 = isL(c, r + 1) ? (r + 1) * CELL : cy + LINE / 2;
      zones.push([Math.round(x0), Math.round(cy - LINE / 2), Math.round(x1 - x0), LINE, 'LINE']);
      zones.push([Math.round(cx - LINE / 2), Math.round(y0), LINE, Math.round(y1 - y0), 'LINE']);
    }
  });
  return { walls, zones, goals, rules: m.rules, start: [(m.start.c + 0.5) * CELL, (m.start.r + 0.5) * CELL, m.start.h] };
}

/** The map maker. `onSave(map)` gets the cleaned map; `existing` lists names already taken. */
export function openMapMaker({ map, onSave, onDelete }) {
  let m = cleanMap(map || { name: 'My map' });
  const grid = m.grid.map((r) => [...r]);
  let tool = '#';
  const px = 30; // one square on screen
  const size = px * GRID;
  const canvas = h('canvas', { class: 'map-canvas', width: size, height: size, tabindex: 0, 'aria-label': 'Map grid. Click or drag to paint squares.' });
  const name = h('input', { value: m.name, maxlength: 40, 'aria-label': 'Map name' });
  const msg = h('p', { class: 'small', role: 'status' });
  const rule = (key, label, unit, max) => h('label', { class: 'inline small' }, label + ' ', h('input', { type: 'number', min: 0, max, value: m.rules[key] || '', placeholder: 'no limit', style: 'width:84px', oninput: (e) => (m.rules[key] = +e.target.value || 0) }), ' ' + unit);
  const rules = h('details', { class: 'small map-rules', open: m.rules.time || m.rules.hits ? true : null }, h('summary', {}, '🏁 Challenge rules (with a goal square)'), h('div', { class: 'row' }, rule('time', 'Within', 'seconds', 600), rule('hits', 'At most', 'wall hits', 99)));

  const paint = () => {
    const dpr = window.devicePixelRatio || 1;
    canvas.width = canvas.height = size * dpr;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#e9edf3';
    ctx.fillRect(0, 0, size, size);
    grid.forEach((row, r) =>
      row.forEach((k, c) => {
        if (k === '.') return;
        ctx.fillStyle = COLOUR[k];
        if (k === 'L') {
          const t = 5;
          const mid = (v) => v * px + px / 2 - t / 2;
          ctx.fillRect(grid[r][c - 1] === 'L' ? c * px : mid(c), mid(r), (grid[r][c - 1] === 'L' ? px / 2 + t / 2 : t) + (grid[r][c + 1] === 'L' ? px / 2 - t / 2 : 0), t);
          ctx.fillRect(mid(c), grid[r - 1]?.[c] === 'L' ? r * px : mid(r), t, (grid[r - 1]?.[c] === 'L' ? px / 2 + t / 2 : t) + (grid[r + 1]?.[c] === 'L' ? px / 2 - t / 2 : 0));
          return;
        }
        ctx.globalAlpha = k === '#' ? 1 : 0.45;
        ctx.fillRect(c * px, r * px, px, px);
        ctx.globalAlpha = 1;
        if (k === 'X') {
          ctx.font = `${px * 0.6}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('🏁', c * px + px / 2, r * px + px / 2 + 1);
        }
      }),
    );
    ctx.strokeStyle = '#cbd3df';
    ctx.lineWidth = 1;
    for (let i = 1; i < GRID; i++) {
      ctx.beginPath();
      ctx.moveTo(i * px + 0.5, 0);
      ctx.lineTo(i * px + 0.5, size);
      ctx.moveTo(0, i * px + 0.5);
      ctx.lineTo(size, i * px + 0.5);
      ctx.stroke();
    }
    // the start square: the robot and an arrow for the way it faces
    const { c, r, h: hd } = m.start;
    ctx.save();
    ctx.translate((c + 0.5) * px, (r + 0.5) * px);
    ctx.rotate((hd * Math.PI) / 180);
    ctx.fillStyle = '#2563eb';
    ctx.fillRect(-px * 0.38, -px * 0.38, px * 0.76, px * 0.76);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(0, -px * 0.3);
    ctx.lineTo(px * 0.2, 0);
    ctx.lineTo(-px * 0.2, 0);
    ctx.fill();
    ctx.restore();
  };

  const at = (e) => {
    const b = canvas.getBoundingClientRect();
    return [Math.floor(((e.clientX - b.left) / b.width) * GRID), Math.floor(((e.clientY - b.top) / b.height) * GRID)];
  };
  let down = false;
  const use = (c, r, first) => {
    if (c < 0 || r < 0 || c >= GRID || r >= GRID) return;
    if (tool === 'S') {
      if (!first) return;
      // click the start square again to turn the robot
      if (m.start.c === c && m.start.r === r) m.start.h = (m.start.h + 90) % 360;
      else m.start = { c, r, h: m.start.h };
      grid[r][c] = '.';
    } else {
      if (tool === '#' && m.start.c === c && m.start.r === r) return; // keep the start square clear
      grid[r][c] = tool;
    }
    paint();
  };
  canvas.addEventListener('pointerdown', (e) => {
    down = true;
    canvas.setPointerCapture(e.pointerId);
    use(...at(e), true);
  });
  canvas.addEventListener('pointermove', (e) => down && use(...at(e), false));
  canvas.addEventListener('pointerup', () => (down = false));

  const tools = h(
    'div',
    { class: 'bsegs map-tools', role: 'radiogroup', 'aria-label': 'Paint with' },
    TOOLS.map(([k, label, c]) => {
      const btn = h('button', { type: 'button', class: 'bseg' + (k === tool ? ' active' : ''), role: 'radio', 'aria-checked': String(k === tool) }, c && !label.includes(' ') ? h('i', { class: 'map-dot', style: `background:${c}` }) : '', label);
      btn.onclick = () => {
        tool = k;
        for (const x of btn.parentNode.children) {
          x.classList.toggle('active', x === btn);
          x.setAttribute('aria-checked', String(x === btn));
        }
      };
      return btn;
    }),
  );

  const box = h('div', { class: 'builder-back', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Make a map' });
  const close = () => (box.remove(), document.removeEventListener('keydown', onKey));
  const onKey = (e) => e.key === 'Escape' && close();
  document.addEventListener('keydown', onKey);
  box.append(
    h(
      'div',
      { class: 'builder card map-maker' },
      h('div', { class: 'row spread' }, h('h3', {}, '🗺 Make a map'), h('button', { class: 'icon', type: 'button', 'aria-label': 'Close', onclick: close }, '✕')),
      h('p', { class: 'muted small' }, 'Pick something to paint with, then click or drag on the grid. Walls stop the robot and the distance sensor sees them; the optical sensor sees colour squares; line trackers see 〰 lines. Reach a 🏁 goal square to finish a challenge. Click 🤖 Start on a square to put the robot there, and click it again to turn it. One square is about 20 cm.'),
      h('label', { class: 'builder-group' }, h('span', { class: 'builder-label' }, 'Name'), name),
      tools,
      canvas,
      rules,
      msg,
      h(
        'div',
        { class: 'row' },
        h(
          'button',
          {
            class: 'btn primary',
            type: 'button',
            onclick: () => {
              if (!name.value.trim()) return (msg.textContent = 'Give your map a name.');
              m = cleanMap({ ...m, name: name.value.trim(), grid: grid.map((r) => r.join('')) });
              onSave(m);
              close();
            },
          },
          'Save map',
        ),
        h('button', { class: 'btn', type: 'button', onclick: () => (grid.forEach((r) => r.fill('.')), paint()) }, 'Clear'),
        onDelete ? h('button', { class: 'btn ghost', type: 'button', onclick: () => confirm(`Delete the map "${m.name}"?`) && (onDelete(), close()) }, '🗑 Delete') : '',
        h('button', { class: 'btn ghost', type: 'button', onclick: close }, 'Cancel'),
      ),
    ),
  );
  document.body.append(box);
  paint();
  name.select();
}
