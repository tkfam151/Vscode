// Draws the pictures behind class names (docs/backdrops/*.svg). All of them are ClassCode's own.
//
// Run after changing a drawing here:   node tools/draw-backdrops.mjs
//
// Each one is 1000 by 280. The class name sits on the left, so the left stays calm and dark and the
// drawing lives on the right. The same seed always draws the same picture.

import fs from 'node:fs';
import path from 'node:path';

const W = 1000;
const H = 280;
const out = path.resolve(new URL('../docs/backdrops', import.meta.url).pathname);

const n = (v) => String(Math.round(v * 10) / 10);
const random = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const stops = (list) => list.map(([at, colour, op]) => `<stop offset="${at}" stop-color="${colour}"${op == null ? '' : ` stop-opacity="${op}"`}/>`).join('');
const line = (id, list, [x1, y1, x2, y2] = [0, 0, 1, 1]) => `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops(list)}</linearGradient>`;
const spread = (id, list, [x1, y1, x2, y2]) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops(list)}</linearGradient>`;
const glow = (id, colour, op = 1) => `<radialGradient id="${id}">${stops([[0, colour, op], [0.45, colour, op * 0.35], [1, colour, 0]])}</radialGradient>`;
const rect = (fill) => `<rect width="${W}" height="${H}" fill="${fill}"/>`;
const dot = (x, y, r, fill, op) => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${fill}"${op == null ? '' : ` opacity="${n(op * 10) / 10}"`}/>`;
/** a smooth line through points */
const smooth = (pts) => {
  let d = `M${n(pts[0][0])} ${n(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i - 1] || pts[i];
    const b = pts[i];
    const c = pts[i + 1];
    const e = pts[i + 2] || c;
    d += `C${n(b[0] + (c[0] - a[0]) / 6)} ${n(b[1] + (c[1] - a[1]) / 6)} ${n(c[0] - (e[0] - b[0]) / 6)} ${n(c[1] - (e[1] - b[1]) / 6)} ${n(c[0])} ${n(c[1])}`;
  }
  return d;
};
const across = (f, step = 50, from = 0, to = W) => {
  const pts = [];
  for (let x = from; x <= to; x += step) pts.push([x, f(x)]);
  return pts;
};
const filled = (f, step) => `${smooth(across(f, step))}V${H}H0Z`;
const GOLD = [[0, '#9c6b23'], [0.35, '#f6dc9a'], [0.6, '#d9a441'], [1, '#fff1c4']];
const sky = (rnd, count, { x0 = 0, yMax = H, colour = '#fff' } = {}) =>
  Array.from({ length: count }, () => dot(x0 + rnd() * (W - x0), rnd() * yMax, 0.6 + rnd() * rnd() * 1.9, colour, 0.25 + rnd() * 0.7)).join('');

const art = {
  // fine gold lines that roll like a tide over midnight blue
  tide() {
    const group = (count, y, open, p) =>
      Array.from({ length: count }, (_, i) => {
        const t = i / (count - 1) - 0.5;
        const f = (x) => {
          const k = x / W;
          return y - 20 * k + t * open * (0.12 + Math.abs(Math.sin(k * 3.3 + p))) * (0.3 + k) + 46 * Math.sin(k * 5.4 + p + t * 0.9) * (0.25 + 0.75 * k);
        };
        return `<path d="${smooth(across(f, 62.5))}" stroke-opacity="${n((1 - 1.3 * Math.abs(t)) * 10) / 10}" stroke-width="${i % 5 === 2 ? 2 : 1}"/>`;
      }).join('');
    return {
      defs: line('a', [[0, '#070d24'], [0.55, '#111f52'], [1, '#22408f']]) + spread('g', [[0, '#9c6b23', 0], [0.3, '#c8923a', 0.5], [0.6, '#f6dc9a'], [0.8, '#d9a441'], [1, '#fff1c4']], [0, 0, W, 0]) + spread('i', [[0, '#6f93ff', 0], [0.5, '#7fa2ff', 0.4], [1, '#c3d3ff', 0.7]], [0, 0, W, 0]) + glow('h', '#6f93ff', 0.55),
      body: `${rect('url(#a)')}<ellipse cx="780" cy="90" rx="380" ry="190" fill="url(#h)"/><g fill="none" stroke="url(#i)">${group(16, 120, 190, 2.5)}</g><g fill="none" stroke="url(#g)">${group(22, 150, 250, 0.7)}</g>`,
    };
  },

  // folds of emerald silk with a gold edge
  silk() {
    const folds = [[20, 40, 0.3], [66, 52, 1.1], [112, 50, 2.0], [162, 46, 2.8], [214, 36, 3.9]];
    const f = ([y, a, p]) => (x) => y + 50 - 50 * (x / W) + a * Math.sin((x / W) * 6 + p) * (0.5 + 0.5 * (x / W)) + 9 * Math.sin((x / W) * 12 + p * 2);
    // the light runs along the top of every fold: the same curve again and again, each a little lower and darker
    const sheen = ['#7ff0c4', '#46d6a0', '#1fb583', '#109a6d', '#0b805a', '#08694b', '#06553d', '#044532', '#033728', '#022c20'];
    const body = folds.map((k, i) => {
      const at = f(k);
      return sheen.map((c, j) => `<path d="${filled((x) => at(x) + j * j * 0.95 + j * 2.4 * (1 + 0.8 * Math.sin((x / W) * 7 + i * 1.9)), 62.5)}" fill="${c}"/>`).join('') + `<path d="${smooth(across(at, 62.5))}" fill="none" stroke="url(#g)" stroke-width="${i === 2 ? 3 : 1.4}"/>`;
    }).join('');
    return {
      defs: line('a', [[0, '#02231c'], [0.6, '#065f46'], [1, '#0a8f69']]) + spread('g', [[0, '#d9a441', 0], [0.35, '#e9c46a', 0.8], [1, '#fff1c4']], [0, 0, W, 0]) + spread('v', [[0, '#021a14', 0.9], [0.35, '#021a14', 0.6], [0.7, '#021a14', 0]], [0, 0, W, 0]),
      body: rect('url(#a)') + body + rect('url(#v)'),
    };
  },

  // burgundy marble with gold running through the cracks
  marble() {
    const rnd = random(41);
    const clouds = Array.from({ length: 16 }, (_, i) => `<ellipse cx="${n(120 + rnd() * 900)}" cy="${n(rnd() * H)}" rx="${n(110 + rnd() * 190)}" ry="${n(18 + rnd() * 46)}" transform="rotate(${n(-34 + rnd() * 16)} ${n(300 + rnd() * 600)} 140)" fill="url(#${i % 3 ? 'p' : 'q'})"/>`).join('');
    const crack = (x, y, dx, dy, steps, w, depth = 0) => {
      const pts = [[x, y]];
      let more = '';
      for (let i = 0; i < steps; i++) {
        x += dx * (0.6 + rnd() * 0.8);
        y += dy * (0.2 + rnd() * 1.6) + (rnd() - 0.5) * 20;
        pts.push([x, y]);
        if (depth < 2 && rnd() > 0.52) more += crack(x, y, dx * (0.5 + rnd() * 0.3), dy * (rnd() > 0.5 ? 1.7 : -0.9), 3 + Math.floor(rnd() * 4), w * 0.5, depth + 1);
      }
      return `<path d="${smooth(pts)}" stroke-width="${n(w)}"/>${more}`;
    };
    return {
      defs: line('a', [[0, '#2a0714'], [0.55, '#6d1232'], [1, '#a32650']]) + glow('p', '#ffb3c8', 0.3) + glow('q', '#1c0109', 0.75) + line('g', GOLD),
      body: `${rect('url(#a)')}${clouds}<g fill="none" stroke="url(#g)" stroke-linecap="round" stroke-linejoin="round">${crack(430, 300, 44, -25, 15, 4.2)}${crack(640, 300, 40, -19, 11, 2.6)}${crack(560, -10, 46, 16, 11, 2.2)}</g>`,
    };
  },

  // curtains of northern light over a dark lake
  aurora() {
    const rnd = random(7);
    const curtain = (id, base, amp, phase, tall, from) =>
      Array.from({ length: 62 }, (_, i) => {
        const x = from + i * 12;
        const y = base + amp * Math.sin(i / 8 + phase) + 6 * Math.sin(i / 2.3);
        const h = tall * (0.55 + 0.45 * Math.sin(i / 5 + phase * 2)) + rnd() * 22;
        return `<rect x="${n(x)}" y="${n(y - h)}" width="12.6" height="${n(h)}" fill="url(#${id})" opacity="${n((0.35 + 0.6 * Math.abs(Math.sin(i / 6.5 + phase))) * Math.min(1, i / 16) * 100) / 100}"/>`;
      }).join('');
    const hills = (y, a, seed, fill, flip) => {
      const r = random(seed);
      const pts = [];
      for (let x = -20; x <= W + 40; x += 52) pts.push(`${n(x)} ${n(y + flip * (r() * a) * (pts.length % 2 ? 1 : 0.25))}`);
      return `<path d="M-20 200L${pts.join('L')}L${W + 40} 200Z" fill="${fill}"/>`;
    };
    return {
      defs:
        line('a', [[0, '#040a1f'], [0.6, '#0b2547'], [1, '#124a63']], [0, 0, 0, 1]) +
        line('u', [[0, '#8b5cf6', 0], [0.35, '#7c5cf0', 0.35], [0.8, '#34d399', 0.75], [1, '#a7f3d0', 0.1]], [0, 0, 0, 1]) +
        line('v', [[0, '#ec4899', 0], [0.4, '#a855f7', 0.3], [0.85, '#22d3ee', 0.65], [1, '#cffafe', 0.05]], [0, 0, 0, 1]) +
        line('w', [[0, '#1f7f86'], [1, '#051026']], [0, 0, 0, 1]),
      body: `${rect('url(#a)')}${sky(rnd, 90, { yMax: 170 })}${curtain('v', 128, 22, 2.2, 104, 330)}${curtain('u', 166, 20, 0.5, 140, 270)}${hills(198, 62, 12, '#0a2138', -1)}${hills(202, 36, 5, '#050f20', -1)}<rect y="200" width="${W}" height="80" fill="url(#w)"/><g fill="#a7f3d0">${Array.from({ length: 34 }, () => `<rect x="${n(380 + rnd() * 600)}" y="${n(206 + rnd() * 66)}" width="${n(20 + rnd() * 90)}" height="1.3" opacity="${n((0.15 + rnd() * 0.4) * 10) / 10}"/>`).join('')}</g>`,
    };
  },

  // a city across the river, late in the evening
  city() {
    const rnd = random(23);
    const row = (fill, low, high, lit, op) => {
      let s = '';
      for (let x = -10; x < W; ) {
        const w = 26 + Math.floor(rnd() * 34);
        const near = Math.exp(-Math.pow((x - 720) / 260, 2));
        const h = low + rnd() * (high - low) * (0.35 + 0.9 * near);
        const y = 212 - h;
        s += `<rect x="${n(x)}" y="${n(y)}" width="${w}" height="${n(h)}" fill="${fill}"/>`;
        if (rnd() > 0.62) s += `<path d="M${n(x + w / 2)} ${n(y)}v-${n(10 + rnd() * 18)}" stroke="${fill}" stroke-width="2.4"/>`;
        if (lit) {
          let d = '';
          for (let wy = y + 8; wy < 204; wy += 9) for (let wx = x + 6; wx < x + w - 6; wx += 8) if (rnd() > 0.56) d += `M${n(wx)} ${n(wy)}h3.6v4.4h-3.6z`;
          s += `<path d="${d}" fill="${['#ffd88a', '#ffe9b8', '#ffc46b'][Math.floor(rnd() * 3)]}" opacity="${op}"/>`;
        }
        x += w + (lit ? 3 : 0);
      }
      return s;
    };
    const back = row('#3b2a78', 34, 112, true, 0.35);
    const front = row('#150f38', 26, 128, true, 0.95);
    return {
      defs: line('a', [[0, '#0c0a2b'], [0.5, '#3a2378'], [0.8, '#a8417f'], [1, '#f08a5d']], [0, 0, 0, 1]) + glow('m', '#ffe6c2', 0.75) + line('w', [[0, '#5b2c74'], [1, '#0b0826']], [0, 0, 0, 1]) + line('s', [[0, '#ffd88a', 0.8], [1, '#ffd88a', 0]], [0, 0, 0, 1]),
      body: `<rect width="${W}" height="214" fill="url(#a)"/>${sky(rnd, 50, { yMax: 90 })}<circle cx="800" cy="44" r="92" fill="url(#m)"/><circle cx="800" cy="44" r="21" fill="#fff3dc"/>${back}${front}<rect y="212" width="${W}" height="68" fill="url(#w)"/>${Array.from({ length: 46 }, () => `<rect x="${n(360 + rnd() * 630)}" y="212" width="${n(2 + rnd() * 5)}" height="${n(14 + rnd() * 50)}" fill="url(#s)" opacity="${n((0.2 + rnd() * 0.55) * 10) / 10}"/>`).join('')}`,
    };
  },

  // jellyfish drifting through light
  deep() {
    const rnd = random(88);
    const jelly = (x, y, s, tilt) =>
      `<g transform="translate(${x} ${y}) rotate(${tilt}) scale(${s})"><circle r="78" fill="url(#j)"/><g fill="none" stroke="url(#t)" stroke-linecap="round">${[-26, -17, -8, 1, 10, 19, 27].map((a, i) => `<path d="M${a} 6C${a - 10} 34 ${a + 14} 52 ${a + (i % 2 ? 8 : -6)} ${84 + (i % 3) * 18}S${a - 10} ${120 + (i % 3) * 14} ${a + 4} ${140 + (i % 3) * 16}" stroke-width="${i % 2 ? 1.4 : 2.6}"/>`).join('')}</g><path d="M-38 8C-40 -42 40 -42 38 8C30 2 24 12 16 6C8 1 4 12 -4 7C-12 2 -16 13 -24 7C-30 3 -34 10 -38 8Z" fill="url(#b)"/><path d="M-22 -14C-14 -28 10 -28 20 -16" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="2.4" stroke-linecap="round"/></g>`;
    return {
      defs:
        line('a', [[0, '#0e7490'], [0.45, '#0b4a6f'], [1, '#04152e']], [0.85, 0, 0.3, 1]) +
        line('r', [[0, '#a5f3fc', 0.42], [1, '#a5f3fc', 0]], [0, 0, 0, 1]) +
        glow('j', '#f0abfc', 0.6) +
        line('b', [[0, '#fdf2ff'], [0.5, '#f0a6f5'], [1, '#a855f7', 0.75]], [0, 0, 0, 1]) +
        spread('t', [[0, '#fbcfe8', 0.95], [1, '#a78bfa', 0]], [0, 0, 0, 160]),
      body: `${rect('url(#a)')}${[[470, 60, 250], [600, 46, 330], [720, 70, 470], [850, 50, 620], [940, 60, 790]].map(([x, w, to]) => `<path d="M${x} 0h${w}L${to + w * 1.9} 280h-${n(w * 1.9)}Z" fill="url(#r)"/>`).join('')}${jelly(806, 84, 1.12, 14)}${jelly(940, 70, 0.6, -12)}${jelly(664, 168, 0.42, 22)}<g fill="none" stroke="#cffafe">${Array.from({ length: 30 }, () => `<circle cx="${n(340 + rnd() * 650)}" cy="${n(rnd() * H)}" r="${n(1.5 + rnd() * 5)}" stroke-width="1" opacity="${n((0.2 + rnd() * 0.5) * 10) / 10}"/>`).join('')}</g>`,
    };
  },

  // the sun going down behind the dunes
  dunes() {
    const ridge = [
      [150, 20, 0.4, '#b4472f', '#7c2434'],
      [176, 26, 2.4, '#93312f', '#571a33'],
      [206, 28, 4.4, '#6f2235', '#34102b'],
      [240, 20, 0.9, '#4a162f', '#1f0a1f'],
    ];
    const f = ([y, a, p]) => (x) => y + a * Math.sin((x / W) * 4.6 + p) + a * 0.45 * Math.sin((x / W) * 9.5 + p * 1.7);
    return {
      defs:
        line('a', [[0, '#3b1145'], [0.45, '#a3324d'], [0.75, '#e8714a'], [1, '#ffc27a']], [0, 0, 0, 0.72]) +
        glow('s', '#ffe2a8', 0.9) +
        ridge.map(([y, , , top, low], i) => spread(`d${i}`, [[0, top], [1, low]], [0, y - 20, 90, y + 80])).join('') +
        spread('g', [[0, '#ffd9a0', 0.1], [0.5, '#ffd9a0', 0.5], [0.72, '#fff3cf', 1], [1, '#ffd9a0', 0.4]], [0, 0, W, 0]),
      body: `${rect('url(#a)')}<circle cx="812" cy="104" r="170" fill="url(#s)"/><circle cx="812" cy="104" r="46" fill="#fff0c9"/>${ridge.map((k, i) => `<path d="${filled(f(k), 50)}" fill="url(#d${i})"/><path d="${smooth(across(f(k), 50))}" fill="none" stroke="url(#g)" stroke-width="${i === 1 ? 2 : 1.2}"/>`).join('')}<g fill="none" stroke="#3b1145" stroke-width="2.2" stroke-linecap="round"><path d="M688 62q7-7 13 0q7-7 13 0"/><path d="M728 44q5-5 10 0q5-5 10 0"/><path d="M654 42q5-5 9 0q5-5 9 0"/></g>`,
    };
  },

  // orchids in rose gold on plum
  orchid() {
    const petal = (w, l) => `M0 0C${-w} ${n(-l * 0.25)} ${n(-w * 1.05)} ${n(-l * 0.8)} 0 ${-l}C${n(w * 1.05)} ${n(-l * 0.8)} ${w} ${n(-l * 0.25)} 0 0Z`;
    const veins = (w, l) => [-0.5, -0.2, 0.2, 0.5].map((k) => `M0 -6Q${n(w * k * 1.3)} ${n(-l * 0.45)} ${n(w * k * 0.55)} ${n(-l * 0.86)}`).join('');
    const flower = (x, y, s, turn) => {
      const part = (w, l, a, fill) => `<g transform="rotate(${a})"><path d="${petal(w, l)}" fill="url(#${fill})" stroke="url(#g)" stroke-width="1.3"/><path d="${veins(w, l)}" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width=".9"/></g>`;
      return `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${s})">${[0, 128, 232].map((a) => part(21, 70, a, 'p')).join('')}${[72, -72].map((a) => part(41, 74, a, 'q')).join('')}<path d="M0 -4C-20 4 -15 26 0 36C15 26 20 4 0 -4Z" fill="url(#l)" stroke="url(#g)" stroke-width="1.2"/><circle r="6.5" cy="-2" fill="#fff3cf"/></g>`;
    };
    return {
      defs:
        line('a', [[0, '#1d0a2e'], [0.55, '#4a1d63'], [1, '#7d3482']]) +
        line('p', [[0, '#fbd5ec', 0.95], [1, '#c36bb4', 0.85]], [0, 0, 0, 1]) +
        line('q', [[0, '#fff0fa', 0.97], [1, '#d989c6', 0.9]], [0, 0, 0, 1]) +
        line('l', [[0, '#ffcf70'], [1, '#c2255c']], [0, 0, 0, 1]) +
        line('g', [[0, '#f7cfa8'], [1, '#c98a55']]) +
        glow('h', '#f9a8d4', 0.45),
      body: `${rect('url(#a)')}<ellipse cx="760" cy="110" rx="330" ry="200" fill="url(#h)"/><g fill="none" stroke="url(#g)" stroke-width="2.4" stroke-linecap="round"><path d="M1010 214C920 256 830 236 744 150S620 44 500 30"/><path d="M1010 20C940 60 900 64 850 60" stroke-width="1.6"/></g>${[[502, 31, 8], [540, 36, 10], [582, 46, 12]].map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${n(r * 0.72)}" transform="rotate(24 ${x} ${y})" fill="url(#p)" stroke="url(#g)"/>`).join('')}${flower(660, 74, 0.52, -18)}${flower(764, 142, 0.86, 10)}${flower(878, 88, 1.08, -8)}${flower(976, 196, 0.8, 16)}`,
    };
  },

  // a gold circuit, lit from the chip in the middle
  circuit() {
    const rnd = random(64);
    const cx = 806;
    const cy = 112;
    let tracks = '';
    let pads = '';
    const run = (x, y, dx, dy, i) => {
      const a = 26 + (i % 4) * 16;
      const diag = 18 + ((i * 7) % 5) * 12;
      const last = 60 + rnd() * 190;
      const side = i % 2 ? 1 : -1;
      const p1 = [x + dx * a, y + dy * a];
      const p2 = [p1[0] + (dx || side) * diag, p1[1] + (dy || side) * diag];
      const p3 = [p2[0] + dx * last, p2[1] + dy * last];
      tracks += `<path d="M${n(x)} ${n(y)}L${n(p1[0])} ${n(p1[1])}L${n(p2[0])} ${n(p2[1])}L${n(p3[0])} ${n(p3[1])}" stroke-width="${i % 3 ? 1.5 : 2.6}"/>`;
      pads += `<circle cx="${n(p3[0])}" cy="${n(p3[1])}" r="${i % 3 ? 4 : 5.5}"/>`;
    };
    for (let i = 0; i < 9; i++) {
      const o = -40 + i * 10;
      run(cx + 48, cy + o, 1, 0, i);
      run(cx - 48, cy + o, -1, 0, i + 2);
      if (i % 2 === 0) run(cx + o, cy + 48, 0, 1, i + 1);
      if (i % 2 === 0) run(cx + o, cy - 48, 0, -1, i + 3);
    }
    const grid = Array.from({ length: 200 }, (_, i) => `M${(i % 25) * 42 + 10} ${Math.floor(i / 25) * 38 + 8}h.01`).join('');
    return {
      defs: line('a', [[0, '#04110f'], [0.55, '#0a2b2b'], [1, '#0f4a47']]) + spread('g', [[0, '#8a6424', 0.2], [0.35, '#c8923a', 0.8], [0.72, '#ffe9ae'], [1, '#d9a441']], [300, 0, W, 0]) + glow('h', '#ffd479', 0.6) + line('k', [[0, '#1d2f2e'], [1, '#07100f']]) + line('e', GOLD),
      body: `${rect('url(#a)')}<path d="${grid}" stroke="#7fd6c8" stroke-opacity=".22" stroke-width="2.4" stroke-linecap="round"/><circle cx="${cx}" cy="${cy}" r="210" fill="url(#h)"/><g fill="none" stroke="url(#g)" stroke-linejoin="round">${tracks}</g><g fill="#0a2423" stroke="#f0c871" stroke-width="2">${pads}</g><rect x="${cx - 48}" y="${cy - 48}" width="96" height="96" rx="12" fill="url(#k)" stroke="url(#e)" stroke-width="2.6"/><rect x="${cx - 36}" y="${cy - 36}" width="72" height="72" rx="7" fill="none" stroke="#f0c871" stroke-opacity=".4"/><path d="M${cx - 9} ${cy - 15}l-15 15l15 15M${cx + 9} ${cy - 15}l15 15l-15 15" fill="none" stroke="url(#e)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`,
    };
  },

  // a ringed planet and its moons
  planet() {
    const rnd = random(301);
    const ring = (half) => [[150, 34, 9, 0.9], [172, 40, 4, 0.55], [192, 45, 7, 0.75], [208, 49, 2, 0.5]].map(([rx, ry, w, op]) => `<path d="M${-rx} 0A${rx} ${ry} 0 0 ${half} ${rx} 0" stroke-width="${w}" stroke-opacity="${op}"/>`).join('');
    return {
      defs:
        line('a', [[0, '#05060f'], [0.5, '#15153a'], [1, '#2c2466']]) +
        glow('n', '#7c5cf0', 0.5) + glow('o', '#f472b6', 0.3) +
        `<radialGradient id="p" cx=".32" cy=".28" r=".85">${stops([[0, '#fff0cf'], [0.35, '#eab676'], [0.7, '#a85f4a'], [1, '#2a1233']])}</radialGradient>` +
        spread('g', [[0, '#fff1c4'], [0.5, '#d9a441'], [1, '#7a5a8f']], [-200, 0, 210, 0]) +
        '<clipPath id="c"><circle r="88"/></clipPath>',
      body: `${rect('url(#a)')}<ellipse cx="860" cy="70" rx="330" ry="180" fill="url(#n)"/><ellipse cx="560" cy="230" rx="280" ry="110" fill="url(#o)"/>${sky(rnd, 150)}<g transform="translate(812 108) rotate(-17) scale(.86)"><g fill="none" stroke="url(#g)">${ring(1)}</g><circle r="88" fill="url(#p)"/><g clip-path="url(#c)" fill="none" stroke-linecap="round"><path d="M-95 -38Q0 -18 95 -42" stroke="#fff3da" stroke-opacity=".3" stroke-width="9"/><path d="M-95 -8Q0 14 95 -12" stroke="#7a3b3b" stroke-opacity=".35" stroke-width="13"/><path d="M-95 34Q0 54 95 30" stroke="#ffe2b0" stroke-opacity=".22" stroke-width="8"/></g><g fill="none" stroke="url(#g)">${ring(0)}</g></g><circle cx="560" cy="44" r="11" fill="url(#p)"/><circle cx="962" cy="30" r="7" fill="#d8d2ff"/>`,
    };
  },

  // art deco fans in gold on black and petrol blue
  deco() {
    const r = 62;
    let fans = '';
    for (let row = 6; row >= 0; row--)
      for (let col = 0; col < 10; col++) {
        const x = 330 + col * r * 2 + (row % 2 ? r : 0) - 60;
        const y = 40 + row * (r * 0.72);
        fans += `<use href="#f" x="${n(x)}" y="${n(y)}"/>`;
      }
    const rays = Array.from({ length: 9 }, (_, i) => {
      const a = Math.PI * (1 + (i + 1) / 10);
      return `M${n(Math.cos(a) * 20)} ${n(Math.sin(a) * 20)}L${n(Math.cos(a) * 45)} ${n(Math.sin(a) * 45)}`;
    }).join('');
    return {
      defs:
        line('a', [[0, '#050b12'], [0.6, '#0b2a3a'], [1, '#14506a']]) +
        `<g id="f"><circle r="${r}" fill="#0a2331"/><circle r="${r}" fill="url(#s)"/><g fill="none" stroke="#e3b95f"><circle r="${r - 1}" stroke-width="2.4"/><circle r="${r - 9}" stroke-width="1"/><circle r="46" stroke-width="1"/><circle r="18" stroke-width="1.6"/><path d="${rays}" stroke-width="1.5"/></g><circle r="6" fill="#f6dc9a"/></g>` +
        `<radialGradient id="s">${stops([[0, '#1f6d87', 0.9], [1, '#071722', 0.9]])}</radialGradient>` +
        spread('v', [[0, '#050b12'], [0.28, '#050b12', 0.97], [0.62, '#07131d', 0.5], [1, '#07131d', 0]], [0, 0, W, 0]),
      body: `${rect('url(#a)')}${fans}${rect('url(#v)')}`,
    };
  },

  // mist between blue mountains at first light
  peaks() {
    const range = (y, a, seed, fill, step) => {
      const r = random(seed);
      const pts = [];
      let up = true;
      for (let x = -30; x <= W + 40; x += step * (0.6 + r() * 0.7)) {
        const lift = Math.exp(-Math.pow((x - 700) / 330, 2));
        pts.push(`${n(x)} ${n(up ? y - a * (0.35 + 0.65 * r()) * (0.5 + 0.7 * lift) : y - a * 0.18 * r())}`);
        up = !up;
      }
      return `<path d="M-30 280L${pts.join('L')}L${W + 60} 280Z" fill="url(#${fill})"/>`;
    };
    const tree = (x, y, s) => `<path d="M${x} ${n(y - 34 * s)}l${n(9 * s)} ${n(15 * s)}h${n(-4 * s)}l${n(8 * s)} ${n(13 * s)}h${n(-4 * s)}l${n(7 * s)} ${n(12 * s)}H${n(x - 16 * s)}l${n(7 * s)} ${n(-12 * s)}h${n(-4 * s)}l${n(8 * s)} ${n(-13 * s)}h${n(-4 * s)}Z"/>`;
    const rnd = random(19);
    return {
      defs:
        line('a', [[0, '#14265c'], [0.45, '#4a5fa8'], [0.75, '#d98fa6'], [1, '#ffd3a8']], [0, 0, 0, 0.8]) +
        glow('s', '#fff1d0', 0.95) +
        [['#6f7fc0', '#a9a5d0'], ['#3f539c', '#7f8cc4'], ['#213a7e', '#4a60a8'], ['#10204f', '#1d3470']].map(([c, d], i) => line(`r${i}`, [[0, c], [1, d]], [0, 0, 0, 1])).join(''),
      body: `${rect('url(#a)')}<circle cx="800" cy="84" r="150" fill="url(#s)"/><circle cx="800" cy="84" r="26" fill="#fff8e8"/>${range(176, 92, 3, 'r0', 74)}${range(206, 96, 15, 'r1', 66)}${range(238, 84, 28, 'r2', 58)}${range(268, 44, 9, 'r3', 62)}<g fill="#0a1738">${Array.from({ length: 30 }, (_, i) => tree(Math.round(i * 35 + rnd() * 18), 286, 0.7 + rnd() * 0.7)).join('')}</g>`,
    };
  },
};

fs.mkdirSync(out, { recursive: true });
for (const [id, draw] of Object.entries(art)) {
  const { defs, body } = draw();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMaxYMid slice"><defs>${defs}</defs>${body}</svg>\n`;
  fs.writeFileSync(path.join(out, `${id}.svg`), svg);
  console.log(id.padEnd(8), `${Math.round(svg.length / 102.4) / 10} KB`);
}
