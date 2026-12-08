// Build your own practice robot. Kids choose wheels, gears, motors, the body
// size, sensors, an arm and a claw, and a colour. The practice field uses the
// build: top speed, turning, size (will it fit through the gap?), and which
// sensors the program may use. A sensor the robot doesn't have gives a
// friendly error, like a real robot that's missing a part.

import { h } from './assignments.js';

export const PARTS = [
  ['distance', '📏 Distance sensor', 'Measures how far away the wall in front is.'],
  ['bumper', '🟧 Bumper switch', 'Knows when the front of the robot touches something.'],
  ['optical', '🎨 Optical sensor', 'Sees the colour of the floor under the robot.'],
  ['inertial', '🧭 Inertial sensor', 'Knows which way the robot is facing.'],
  ['arm', '🦾 Arm', 'A motor that lifts things up and down.'],
  ['claw', '🦀 Claw', 'A motor that opens and closes to grab things.'],
];

const CHOICES = {
  wheels: [['small', 'Small', 0.8], ['medium', 'Medium', 1], ['large', 'Large', 1.25]],
  gears: [['power', 'Power', 0.7], ['balanced', 'Balanced', 1], ['speed', 'Speed', 1.35]],
  motors: [['1', '1 per side', 1], ['2', '2 per side', 1.1]],
  body: [['compact', 'Compact', 0.85], ['standard', 'Standard', 1], ['wide', 'Wide', 1.2]],
};
const COLOURS = ['#2563eb', '#dc2626', '#16a34a', '#9333ea', '#ea580c', '#0f172a'];

export const DEFAULT_BUILD = { name: 'My robot', wheels: 'medium', gears: 'balanced', motors: '1', body: 'standard', color: COLOURS[0], parts: PARTS.map(([k]) => k) };

const pick = (group, value) => CHOICES[group].find(([v]) => v === value) || CHOICES[group].find(([v]) => v === DEFAULT_BUILD[group]);

export function cleanBuild(b = {}) {
  const out = { ...DEFAULT_BUILD };
  for (const g of Object.keys(CHOICES)) out[g] = pick(g, b[g])[0];
  out.name = String(b.name ?? DEFAULT_BUILD.name).trim().slice(0, 30) || DEFAULT_BUILD.name;
  out.color = COLOURS.includes(b.color) ? b.color : COLOURS[0];
  out.parts = Array.isArray(b.parts) ? PARTS.map(([k]) => k).filter((k) => b.parts.includes(k)) : [...DEFAULT_BUILD.parts];
  return out;
}

/** What the practice field uses: { speed (mm/s at 100%), size (mm), track (mm), parts, color, name }. */
export function buildStats(b, kit = 'V5') {
  b = cleanBuild(b);
  const iq = kit === 'IQ';
  const speed = Math.round((iq ? 420 : 800) * pick('wheels', b.wheels)[2] * pick('gears', b.gears)[2] * pick('motors', b.motors)[2]);
  const k = pick('body', b.body)[2];
  const size = Math.round((iq ? 260 : 330) * k);
  const track = Math.round((iq ? 173 : 295) * k);
  return { speed, size, track, parts: b.parts, color: b.color, name: b.name };
}

/** A light version of a colour, for the robot's body. */
const tint = (hex, f = 0.8) => {
  const n = parseInt(hex.slice(1), 16);
  const c = (s) => Math.round(((n >> s) & 255) + (255 - ((n >> s) & 255)) * f);
  return `rgb(${c(16)},${c(8)},${c(0)})`;
};

/** Draw the robot from above, facing up, centred on (0, 0), s pixels across. */
export function drawRobot(ctx, s, build, { bump = false, arm = 0 } = {}) {
  const b = cleanBuild(build);
  const has = (p) => b.parts.includes(p);
  const body = bump ? '#fecaca' : tint(b.color);
  const edge = bump ? '#dc2626' : b.color;
  const wheel = { small: 0.45, medium: 0.6, large: 0.78 }[b.wheels];
  // arm and claw stick out at the front
  if (has('arm')) {
    const reach = s * (0.18 + 0.12 * Math.min(1, Math.abs(arm) / 180));
    ctx.fillStyle = '#64748b';
    ctx.fillRect(-s * 0.07, -s / 2 - reach, s * 0.14, reach);
    if (has('claw')) {
      ctx.fillStyle = '#334155';
      ctx.fillRect(-s * 0.16, -s / 2 - reach - s * 0.03, s * 0.32, s * 0.05);
      ctx.fillRect(-s * 0.16, -s / 2 - reach - s * 0.13, s * 0.05, s * 0.12);
      ctx.fillRect(s * 0.11, -s / 2 - reach - s * 0.13, s * 0.05, s * 0.12);
    }
  } else if (has('claw')) {
    ctx.fillStyle = '#334155';
    ctx.fillRect(-s * 0.16, -s / 2 - s * 0.05, s * 0.32, s * 0.05);
    ctx.fillRect(-s * 0.16, -s / 2 - s * 0.15, s * 0.05, s * 0.12);
    ctx.fillRect(s * 0.11, -s / 2 - s * 0.15, s * 0.05, s * 0.12);
  }
  // wheels: one long wheel a side, or two
  ctx.fillStyle = '#1c2333';
  const wl = s * wheel;
  if (b.motors === '2') {
    const half = Math.min(wl, s * 0.42);
    for (const y of [-s * 0.47, s * 0.47 - half]) {
      ctx.fillRect(-s / 2 - s * 0.09, y, s * 0.1, half);
      ctx.fillRect(s / 2 - s * 0.01, y, s * 0.1, half);
    }
  } else {
    ctx.fillRect(-s / 2 - s * 0.09, -wl / 2, s * 0.1, wl);
    ctx.fillRect(s / 2 - s * 0.01, -wl / 2, s * 0.1, wl);
  }
  // body
  ctx.fillStyle = body;
  ctx.strokeStyle = edge;
  ctx.lineWidth = Math.max(1.5, s * 0.025);
  ctx.beginPath();
  ctx.roundRect(-s / 2, -s / 2, s, s, s * 0.15);
  ctx.fill();
  ctx.stroke();
  // sensors
  if (has('bumper')) {
    ctx.fillStyle = '#f97316';
    ctx.fillRect(-s * 0.4, -s / 2 - s * 0.06, s * 0.8, s * 0.07);
  }
  if (has('distance')) {
    ctx.fillStyle = '#475569';
    ctx.fillRect(-s * 0.15, -s * 0.46, s * 0.3, s * 0.12);
    ctx.fillStyle = '#e2e8f0';
    for (const x of [-s * 0.07, s * 0.07]) {
      ctx.beginPath();
      ctx.arc(x, -s * 0.4, s * 0.04, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (has('optical')) {
    ctx.fillStyle = '#a855f7';
    ctx.beginPath();
    ctx.arc(0, -s * 0.2, s * 0.06, 0, Math.PI * 2);
    ctx.fill();
  }
  if (has('inertial')) {
    ctx.fillStyle = '#0ea5e9';
    ctx.fillRect(-s * 0.07, s * 0.05, s * 0.14, s * 0.14);
  }
  // which way is the front
  ctx.fillStyle = edge;
  ctx.beginPath();
  ctx.moveTo(0, s * 0.42);
  ctx.lineTo(-s * 0.1, s * 0.3);
  ctx.lineTo(s * 0.1, s * 0.3);
  ctx.closePath();
  ctx.globalAlpha = 0.35;
  ctx.fill();
  ctx.globalAlpha = 1;
}

/** The builder window. onSave(build) gets the new build. */
export function openBuilder({ kit = 'V5', build, onSave }) {
  let b = cleanBuild(build);
  const box = h('div', { class: 'builder-back', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Build your robot' });
  const canvas = h('canvas', { class: 'builder-canvas', width: 260, height: 260, 'aria-label': 'Your robot, seen from above' });
  const stats = h('div', { class: 'builder-stats' });
  const name = h('input', { value: b.name, maxlength: 30, 'aria-label': 'Robot name', oninput: (e) => ((b.name = e.target.value), paint()) });
  const close = () => (box.remove(), document.removeEventListener('keydown', onKey));
  const onKey = (e) => e.key === 'Escape' && close();
  document.addEventListener('keydown', onKey);

  const bar = (label, value, max, text) =>
    h('div', { class: 'stat' }, h('span', {}, label), h('div', { class: 'stat-bar' }, h('i', { style: `width:${Math.round(Math.min(1, value / max) * 100)}%` })), h('b', {}, text));
  const paint = () => {
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    canvas.width = canvas.height = 260 * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, 260, 260);
    const st = buildStats(b, kit);
    ctx.save();
    ctx.translate(130, 145);
    drawRobot(ctx, 120 * (st.size / (kit === 'IQ' ? 260 : 330)), b);
    ctx.restore();
    const turn = Math.round((2 * st.speed) / st.track * (180 / Math.PI) / 2);
    stats.replaceChildren(
      bar('Top speed', st.speed, kit === 'IQ' ? 700 : 1400, `${(st.speed / 1000).toFixed(2)} m/s`),
      bar('Turning', turn, kit === 'IQ' ? 230 : 230, `${turn}°/s`),
      bar('Size', st.size, kit === 'IQ' ? 320 : 400, `${st.size} mm`),
      bar('Sensors', b.parts.filter((p) => !['arm', 'claw'].includes(p)).length, 4, `${b.parts.filter((p) => !['arm', 'claw'].includes(p)).length} of 4`),
    );
  };
  const seg = (group, title) =>
    h(
      'div',
      { class: 'builder-group' },
      h('span', { class: 'builder-label' }, title),
      h(
        'div',
        { class: 'bsegs', role: 'radiogroup', 'aria-label': title },
        CHOICES[group].map(([v, label]) => {
          const btn = h('button', { type: 'button', class: 'bseg' + (b[group] === v ? ' active' : ''), role: 'radio', 'aria-checked': String(b[group] === v), 'data-v': v }, label);
          btn.onclick = () => {
            b[group] = v;
            for (const x of btn.parentNode.children) {
              x.classList.toggle('active', x === btn);
              x.setAttribute('aria-checked', String(x === btn));
            }
            paint();
          };
          return btn;
        }),
      ),
    );
  const parts = h(
    'div',
    { class: 'builder-parts' },
    PARTS.map(([k, label, tip]) =>
      h('label', { class: 'inline', title: tip }, h('input', { type: 'checkbox', checked: b.parts.includes(k), onchange: (e) => ((b.parts = e.target.checked ? [...b.parts, k] : b.parts.filter((p) => p !== k)), paint()) }), ` ${label}`),
    ),
  );
  const colours = h(
    'div',
    { class: 'bsegs', role: 'radiogroup', 'aria-label': 'Colour' },
    COLOURS.map((c) => {
      const btn = h('button', { type: 'button', class: 'swatch' + (b.color === c ? ' active' : ''), style: `background:${c}`, 'aria-label': `Colour ${c}`, role: 'radio', 'aria-checked': String(b.color === c) });
      btn.onclick = () => {
        b.color = c;
        for (const x of btn.parentNode.children) x.classList.toggle('active', x === btn);
        paint();
      };
      return btn;
    }),
  );
  box.append(
    h(
      'div',
      { class: 'builder card' },
      h('div', { class: 'row spread' }, h('h3', {}, `🔧 Build your ${kit === 'IQ' ? 'VEX IQ' : 'VEX V5'} robot`), h('button', { class: 'icon', type: 'button', 'aria-label': 'Close', onclick: close }, '✕')),
      h(
        'div',
        { class: 'builder-cols' },
        h('div', { class: 'builder-preview' }, canvas, stats),
        h(
          'div',
          { class: 'builder-opts' },
          h('label', { class: 'builder-group' }, h('span', { class: 'builder-label' }, 'Name'), name),
          seg('wheels', 'Wheels'),
          seg('gears', 'Gears'),
          seg('motors', 'Drive motors'),
          seg('body', 'Body'),
          h('div', { class: 'builder-group' }, h('span', { class: 'builder-label' }, 'Sensors and parts'), parts),
          h('div', { class: 'builder-group' }, h('span', { class: 'builder-label' }, 'Colour'), colours),
          h('p', { class: 'muted small' }, 'Big wheels and speed gears go fast but are harder to stop exactly. A wide robot turns slower and may not fit through gaps. A program can only use the sensors your robot has.'),
        ),
      ),
      h(
        'div',
        { class: 'row' },
        h('button', { class: 'btn primary', type: 'button', onclick: () => (onSave(cleanBuild(b)), close()) }, 'Use this robot'),
        h('button', { class: 'btn', type: 'button', onclick: () => ((b = cleanBuild({})), close(), openBuilder({ kit, build: b, onSave })) }, 'Start again'),
        h('button', { class: 'btn ghost', type: 'button', onclick: close }, 'Cancel'),
      ),
    ),
  );
  document.body.append(box);
  paint();
  name.focus();
}
