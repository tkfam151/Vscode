// VEX robotics: the practice field (a robot that runs students' VEX Python
// next to the code), VEX blocks for the block editor, the VEXcode download,
// and the teacher's Robotics card with starters and challenges.

import { h } from './assignments.js';
import { openBuilder, buildStats, drawRobot, cleanBuild } from './robot-builder.js';
import { openMapMaker, mapToField, cleanMap, isMapFile, mapName } from './robot-maps.js';
import { BOARDS, cleanCar, boardFiles, vexForBoard } from './robot-boards.js';

// ----------------------------------------------------------- practice field --

export const FIELDS = [
  ['empty', 'Empty field'],
  ['obstacles', 'Obstacles'],
  ['zones', 'Colour zones'],
  ['maze', 'Maze'],
  ['line', 'Line to follow'],
];
export const KITS = [
  ['V5', 'VEX V5'],
  ['IQ', 'VEX IQ (2nd gen)'],
];
const ZONE_COLOURS = { RED: '#ef4444', BLUE: '#3b82f6', GREEN: '#22c55e', YELLOW: '#eab308', LINE: '#111827', GOAL: '#f59e0b' };
const pref = (k, d) => {
  try {
    return localStorage.getItem(`classcode_robot_${k}`) || d;
  } catch {
    return d;
  }
};
const setPref = (k, v) => {
  try {
    localStorage.setItem(`classcode_robot_${k}`, v);
  } catch {}
};

const loadCar = () => {
  try {
    return cleanCar(JSON.parse(pref('car', '{}')));
  } catch {
    return cleanCar({});
  }
};
/** The micro:bit or Pico car a program is sent to (🔌), or null for a VEX robot. */
export function carTarget() {
  const board = pref('board', 'vex');
  return board === 'vex' ? null : { board, car: loadCar() };
}
/** vex.py for the chosen car, to put on the board next to the program. */
export const carExtra = () => {
  const t = carTarget();
  return t ? [{ name: 'vex.py', content: vexForBoard(t.board, t.car) }] : [];
};

const saveFile = (name, text, type = 'text/plain') => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
};

/**
 * The practice field panel. `handle(event)` takes what the `vex` module reports;
 * `config()` is what the next run should use; `onKeys(keys)` gets the keys held down.
 */
// a short id for a map, the same for everyone who has the same map (the race board's key)
export function mapKey(m) {
  const text = JSON.stringify([m.grid, m.start, m.rules]);
  let a = 5381;
  let b = 52711;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = (a * 33) ^ c;
    b = (b * 31) ^ c;
  }
  return ((a >>> 0).toString(36) + (b >>> 0).toString(36)).slice(0, 12);
}

export function robotPanel({ onKeys, getCode, onClose, maps, onBoard, onRun, raceBoard, graph: showGraph = true }) {
  const field = h('select', { 'aria-label': 'Field', title: 'The field the robot runs on' });
  // the built-in fields, the student's own maps (maps/*.map.json), and "make a map"
  const fillFields = (want) => {
    const mine = maps ? maps.list() : [];
    field.replaceChildren(
      ...FIELDS.map(([v, l]) => h('option', { value: v }, l)),
      mine.length ? h('optgroup', { label: 'My maps' }, mine.map((p) => h('option', { value: 'map:' + p }, '🗺 ' + mapName(p)))) : '',
      maps ? h('option', { value: 'new-map' }, '✏️ Make a map…') : '',
    );
    field.value = [...field.options].some((o) => o.value === want) ? want : 'empty';
    showMapButtons();
  };
  const readMap = (v) => {
    try {
      return cleanMap(JSON.parse(maps.read(v.slice(4)) || '{}'));
    } catch {
      return null;
    }
  };
  const makeMap = (path) =>
    openMapMaker({
      map: path ? readMap('map:' + path) : null,
      onSave: (m) => {
        const file = path || `maps/${m.name.replace(/[^\w-]+/g, '_').replace(/^_+|_+$/g, '') || 'map'}.map.json`;
        maps.write(file, JSON.stringify(m, null, 1));
        setPref('field', 'map:' + file);
        fillFields('map:' + file);
        reset('Map saved. Run your program to try it.');
      },
      onDelete: path ? () => (maps.remove(path), setPref('field', 'empty'), fillFields('empty'), reset('Map deleted.')) : null,
    });
  const showMapButtons = () => {
    editMap.hidden = !field.value.startsWith('map:');
    boardBtn.hidden = !(raceBoard && field.value.startsWith('map:') && mapToField(readMap(field.value) || {}).goals.length);
    replay = null;
  };
  const editMap = h('button', { class: 'btn small', type: 'button', hidden: true, title: 'Change this map', onclick: () => makeMap(field.value.slice(4)) }, '✏️ Edit map');
  const kit = h('select', { 'aria-label': 'Robot', title: 'Which VEX robot to practise with' }, KITS.map(([v, l]) => h('option', { value: v }, l)));
  kit.value = pref('kit', 'V5');
  // each kit has its own robot build, made in the builder
  const builds = {};
  for (const k of ['V5', 'IQ']) {
    try {
      builds[k] = cleanBuild(JSON.parse(pref(`build-${k}`, '{}')));
    } catch {
      builds[k] = cleanBuild({});
    }
  }
  const buildName = h('span', { class: 'muted small robot-name' });
  const showName = () => (buildName.textContent = builds[kit.value].name);
  const canvas = h('canvas', { class: 'robot-field', tabindex: 0, 'aria-label': 'Practice field. Click here, then use the arrow keys to drive with the controller.' });
  const screen = h('pre', { class: 'robot-brain', 'aria-live': 'polite' });
  const motors = h('div', { class: 'robot-motors muted small' });
  const status = h('div', { class: 'robot-status small' }, 'Run a program that starts with from vex import * to see the robot.');
  const keysHelp = h(
    'details',
    { class: 'robot-keys small' },
    h('summary', {}, '🎮 Controller keys'),
    h('p', {}, 'Click the field first. Arrow keys = joysticks. A B X Y = buttons A B X Y (IQ: E▲ E▼ F▲ F▼). Q E = L1 L2 (IQ: L▲ L▼), O P = R1 R2 (IQ: R▲ R▼).'),
  );
  let state = null; // { fieldSize, walls, zones, size, x, y, h, bump, trail: [] }
  let runMap = null; // the map a run started on (goals and rules), from config()
  let challenge = null; // { goals, rules, hits, done, t }
  let samples = []; // 📈 [seconds, speed mm/s, heading, distance mm]
  let replay = null; // 🏆 a run from the race board being shown
  const goalBox = h('div', { class: 'robot-goal small', role: 'status', hidden: true });
  let queue = [];
  let base = 0;
  const lines = [];
  const motorPos = new Map();

  const draw = () => {
    const w = Math.max(200, canvas.clientWidth || 360);
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(w * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(w * dpr);
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const F = state?.fieldSize || 2440;
    const k = w / F;
    ctx.fillStyle = '#e9edf3';
    ctx.fillRect(0, 0, w, w);
    ctx.strokeStyle = '#d3d9e3';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo((i * F) / 4 * k, 0);
      ctx.lineTo((i * F) / 4 * k, w);
      ctx.moveTo(0, (i * F) / 4 * k);
      ctx.lineTo(w, (i * F) / 4 * k);
      ctx.stroke();
    }
    const preview = !state && field.value.startsWith('map:') ? mapToField(readMap(field.value) || {}) : null;
    const walls = state?.walls ?? preview?.walls ?? [];
    const zones = state?.zones ?? preview?.zones ?? [];
    for (const [x, y, zw, zh, c] of zones) {
      ctx.fillStyle = ZONE_COLOURS[c] || '#999';
      ctx.globalAlpha = c === 'LINE' ? 1 : 0.35;
      ctx.fillRect(x * k, y * k, zw * k, zh * k);
      ctx.globalAlpha = 1;
    }
    const goals = (state ? runMap?.goals : preview?.goals) || [];
    for (const [x, y, gw, gh] of goals) {
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(x * k, y * k, gw * k, gh * k);
      ctx.font = `${Math.max(10, gh * k * 0.55)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🏁', (x + gw / 2) * k, (y + gh / 2) * k);
    }
    ctx.fillStyle = '#334155';
    for (const [x, y, ww, wh] of walls) ctx.fillRect(x * k, y * k, ww * k, wh * k);
    if (replay) {
      ctx.strokeStyle = 'rgba(234, 88, 12, .8)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      replay.trail.slice(0, replay.i).forEach(([x, y], i) => (i ? ctx.lineTo(x * k, y * k) : ctx.moveTo(x * k, y * k)));
      ctx.stroke();
      const p = replay.trail[Math.max(0, replay.i - 1)];
      if (p) {
        ctx.fillStyle = '#ea580c';
        ctx.beginPath();
        ctx.arc(p[0] * k, p[1] * k, 8, 0, 7);
        ctx.fill();
      }
    }
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, w - 4);
    if (!state) return;
    if (state.trail.length > 1) {
      ctx.strokeStyle = 'rgba(37, 99, 235, .55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      state.trail.forEach(([x, y], i) => (i ? ctx.lineTo(x * k, y * k) : ctx.moveTo(x * k, y * k)));
      ctx.stroke();
    }
    const s = state.size * k;
    ctx.save();
    ctx.translate(state.x * k, state.y * k);
    ctx.rotate((state.h * Math.PI) / 180);
    drawRobot(ctx, s, builds[state.kit] || state.build || {}, { bump: state.bump });
    ctx.restore();
  };

  const apply = (ev) => {
    if (ev.t === 'start') {
      state = { ...ev, trail: [[ev.x, ev.y]], bump: false };
      replay = null;
      samples = [];
      challenge = runMap?.goals?.length ? { goals: runMap.goals, rules: runMap.rules || {}, hits: 0, done: false, t: 0 } : null;
      goalBox.hidden = !challenge;
      if (challenge) goalBox.replaceChildren(`🏁 Reach the goal${challenge.rules.time ? ` within ${challenge.rules.time} s` : ''}${challenge.rules.hits ? `, with at most ${challenge.rules.hits} wall hit${challenge.rules.hits === 1 ? '' : 's'}` : ''}.`);
      goalBox.className = 'robot-goal small';
      lines.length = 0;
      screen.textContent = '';
      motorPos.clear();
      motors.textContent = '';
      status.textContent = `${ev.kit === 'IQ' ? 'VEX IQ' : 'VEX V5'} practice robot · ${FIELDS.find(([v]) => v === ev.field)?.[1] || (String(ev.field).startsWith('map:') ? '🗺 ' + mapName(ev.field.slice(4)) : '')}`;
    } else if (ev.t === 'pose' && state) {
      const prev = samples[samples.length - 1];
      const t = (ev.ts || 0) / 1000;
      const speed = prev && t > prev[0] ? Math.hypot(ev.x - state.x, ev.y - state.y) / (t - prev[0]) : 0;
      if (!prev || t - prev[0] >= 0.05) samples.push([t, Math.min(3000, speed), ev.h, ev.d ?? null]);
      if (samples.length > 3000) samples.splice(0, 500);
      if (challenge && !challenge.done) {
        if (ev.bump && !state.bump) challenge.hits++;
        challenge.t = t;
        if (challenge.goals.some(([gx, gy, gw, gh]) => ev.x >= gx && ev.x <= gx + gw && ev.y >= gy && ev.y <= gy + gh)) finish();
      }
      Object.assign(state, { x: ev.x, y: ev.y, h: ev.h, bump: ev.bump });
      const last = state.trail[state.trail.length - 1];
      if (!last || Math.hypot(last[0] - ev.x, last[1] - ev.y) > 8) state.trail.push([ev.x, ev.y]);
      if (state.trail.length > 4000) state.trail.splice(0, 1000);
      status.textContent = `x ${Math.round(ev.x)} mm · y ${Math.round(ev.y)} mm · heading ${Math.round(ev.h)}°${ev.d != null ? ` · 📏 ${ev.d} mm` : ''}${ev.bump ? ' · 💥 touching a wall' : ''}${challenge && !challenge.done ? ` · ⏱ ${challenge.t.toFixed(1)} s · 💥 ${challenge.hits}` : ''}`;
      if (graphBox.open) drawGraph();
    } else if (ev.t === 'screen') {
      screen.textContent = ev.lines.join('\n');
    } else if (ev.t === 'motor') {
      motorPos.set(ev.name, ev.pos);
      motors.textContent = [...motorPos].map(([n, p]) => `${n}: ${Math.round(p)}°`).join(' · ');
    } else if (ev.t === 'sound') {
      beep();
    } else if (ev.t === 'controller') {
      status.textContent = `🎮 ${ev.text}`;
    }
  };
  // Events carry the robot's own clock; play them back in time (they arrive in real time anyway on modern browsers).
  const pump = () => {
    const now = performance.now();
    let changed = false;
    while (queue.length && base + queue[0].ts <= now + 5) {
      apply(queue.shift());
      changed = true;
    }
    if (changed) draw();
    if (queue.length) requestAnimationFrame(pump);
  };
  const handle = (ev) => {
    if (ev.t === 'start') {
      queue = [];
      base = performance.now() - (ev.ts || 0);
    }
    queue.push(ev);
    if (queue.length === 1) requestAnimationFrame(pump);
  };

  let audio;
  const beep = () => {
    try {
      audio ||= new AudioContext();
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.frequency.value = 660;
      g.gain.value = 0.08;
      o.connect(g).connect(audio.destination);
      o.start();
      o.stop(audio.currentTime + 0.15);
    } catch {}
  };

  // 🏁 the robot reached a goal square
  const finish = () => {
    challenge.done = true;
    const { time, hits } = challenge.rules;
    const slow = time && challenge.t > time;
    const crashed = hits && challenge.hits > hits;
    const passed = !slow && !crashed;
    goalBox.className = 'robot-goal small ' + (passed ? 'pass' : 'fail');
    goalBox.replaceChildren(
      `🏁 Goal reached in ${challenge.t.toFixed(1)} s with ${challenge.hits} wall hit${challenge.hits === 1 ? '' : 's'}. `,
      passed ? '✓ Challenge passed!' : `✗ ${slow ? `Too slow (the limit is ${time} s)` : `Too many wall hits (the limit is ${hits})`}. Try again.`,
    );
    onRun?.({
      mapKey: runMap.key,
      mapName: runMap.name,
      seconds: Math.round(challenge.t * 100) / 100,
      hits: challenge.hits,
      passed,
      code: getCode().code,
      trail: state.trail.filter((_, i, a) => a.length < 400 || i % Math.ceil(a.length / 400) === 0).map(([x, y]) => [Math.round(x), Math.round(y)]),
    })?.then?.((best) => best && goalBox.append(' 🏆 Your best on the race board.'), () => {});
  };

  // 📈 sensor graph: speed, heading and distance over the run
  const graph = h('canvas', { class: 'robot-graph', 'aria-label': 'Graph of speed, heading and distance during the run' });
  const graphBox = h('details', { class: 'robot-graph-box small', hidden: !showGraph }, h('summary', {}, '📈 Sensor graph'), graph, h('div', { class: 'graph-key' }, h('span', { style: 'color:#2563eb' }, '━ speed (mm/s)'), h('span', { style: 'color:#16a34a' }, '━ heading (°)'), h('span', { style: 'color:#ea580c' }, '━ distance (mm)')));
  graphBox.addEventListener('toggle', () => graphBox.open && drawGraph());
  const drawGraph = () => {
    const w = Math.max(200, graph.clientWidth || 320);
    const hh = 140;
    const dpr = window.devicePixelRatio || 1;
    graph.width = w * dpr;
    graph.height = hh * dpr;
    const ctx = graph.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, hh);
    if (samples.length < 2) {
      ctx.fillStyle = '#64748b';
      ctx.font = '12px sans-serif';
      ctx.fillText('Run a program to see the graph.', 10, 20);
      return;
    }
    const t0 = samples[0][0];
    const t1 = Math.max(t0 + 1, samples[samples.length - 1][0]);
    const x = (t) => 4 + ((t - t0) / (t1 - t0)) * (w - 8);
    const line = (i, max, colour) => {
      ctx.strokeStyle = colour;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      let started = false;
      for (const s of samples) {
        if (s[i] == null) continue;
        const y = hh - 6 - (Math.min(max, s[i]) / max) * (hh - 12);
        started ? ctx.lineTo(x(s[0]), y) : ctx.moveTo(x(s[0]), y);
        started = true;
      }
      ctx.stroke();
    };
    line(1, Math.max(200, ...samples.map((s) => s[1])), '#2563eb');
    line(2, 360, '#16a34a');
    line(3, 2000, '#ea580c');
    ctx.fillStyle = '#64748b';
    ctx.font = '11px sans-serif';
    ctx.fillText(`${(t1 - t0).toFixed(1)} s`, w - 40, hh - 4);
  };
  const exportGraph = () => saveFile('sensor-graph.csv', 'seconds,speed_mm_s,heading_deg,distance_mm\n' + samples.map((s) => s.map((v) => (v == null ? '' : Math.round(v * 100) / 100)).join(',')).join('\n'), 'text/csv');
  graphBox.append(h('button', { class: 'btn small', type: 'button', onclick: exportGraph }, '⬇ CSV'));

  // 🏆 race board: the class's best runs on this map
  const boardBtn = h('button', { class: 'btn small', type: 'button', hidden: true, title: "The class's best runs on this map", onclick: () => openBoard() }, '🏆 Race board');
  const openBoard = async () => {
    const m = readMap(field.value);
    if (!m || !raceBoard) return;
    const key = mapKey(m);
    const box = h('div', { class: 'builder-back', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Race board' });
    const close = () => box.remove();
    const body = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
    box.append(h('div', { class: 'builder card race-board' }, h('div', { class: 'row spread' }, h('h3', {}, `🏆 Race board · ${m.name}`), h('button', { class: 'icon', type: 'button', 'aria-label': 'Close', onclick: close }, '✕')), body));
    box.addEventListener('click', (e) => e.target === box && close());
    document.body.append(box);
    try {
      const rows = await raceBoard(key);
      if (!rows.length) return body.replaceChildren(h('p', { class: 'muted' }, 'No runs yet. Reach the 🏁 goal to get on the board. Everyone in the class needs the same map: the teacher can send it with 📤 Send a file to everyone.'));
      const csv = () => saveFile(`race-${m.name}.csv`, 'name,passed,seconds,wall hits\n' + rows.map((r) => [JSON.stringify(r.name), r.passed ? 'yes' : 'no', r.seconds, r.hits].join(',')).join('\n'), 'text/csv');
      body.replaceChildren(
        h('table', { class: 'race-table' },
          h('tr', {}, h('th', {}, '#'), h('th', {}, 'Name'), h('th', {}, 'Time'), h('th', {}, 'Hits'), h('th', {}, ''), h('th', {}, '')),
          rows.map((r, i) =>
            h('tr', { class: r.passed ? '' : 'muted' },
              h('td', {}, r.passed ? String(i + 1) : '–'),
              h('td', {}, r.name),
              h('td', {}, `${r.seconds.toFixed(2)} s`),
              h('td', {}, String(r.hits)),
              h('td', {}, r.passed ? '✓' : '✗'),
              h('td', {},
                h('button', { class: 'btn small', type: 'button', title: 'Watch the path this run took', onclick: () => (close(), playReplay(r)) }, '▶ Replay'),
                r.code ? h('button', { class: 'btn small ghost', type: 'button', title: 'The program that made this run', onclick: () => alert(r.code) }, '📄 Code') : '',
              ),
            ),
          ),
        ),
        h('div', { class: 'row' }, h('button', { class: 'btn small', type: 'button', onclick: csv }, '⬇ CSV for marks')),
      );
    } catch (e) {
      body.replaceChildren(h('p', { class: 'error' }, e.message));
    }
  };
  const playReplay = (r) => {
    state = null;
    replay = { trail: r.trail || [], i: 0 };
    status.textContent = `▶ ${r.name}: ${r.seconds.toFixed(2)} s, ${r.hits} wall hit${r.hits === 1 ? '' : 's'}`;
    const step = () => {
      if (!replay) return;
      replay.i += Math.max(1, Math.ceil(replay.trail.length / 180));
      draw();
      if (replay.i < replay.trail.length) requestAnimationFrame(step);
    };
    step();
  };

  const held = new Set();
  const KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'a', 'b', 'x', 'y', 'q', 'e', 'o', 'p', 'i', 'j', 'k', 'l', 'z', 'm']);
  const keyName = (e) => (e.key.length === 1 ? e.key.toLowerCase() : e.key);
  canvas.addEventListener('keydown', (e) => {
    const n = keyName(e);
    if (!KEYS.has(n)) return;
    e.preventDefault();
    if (!held.has(n)) {
      held.add(n);
      onKeys([...held]);
    }
  });
  canvas.addEventListener('keyup', (e) => {
    const n = keyName(e);
    if (held.delete(n)) onKeys([...held]);
  });
  canvas.addEventListener('blur', () => {
    if (held.size) {
      held.clear();
      onKeys([]);
    }
  });
  const reset = (text) => {
    state = null;
    status.textContent = text;
    draw();
  };
  let lastField = pref('field', 'empty');
  field.onchange = () => {
    if (field.value === 'new-map') {
      field.value = lastField;
      return makeMap(null);
    }
    lastField = field.value;
    setPref('field', field.value);
    showMapButtons();
    reset('Field changed. Run your program again.');
  };
  kit.onchange = () => (setPref('kit', kit.value), showName());
  const buildBtn = h('button', { class: 'btn small', type: 'button', title: 'Choose wheels, gears, sensors and more', onclick: () =>
    openBuilder({ kit: kit.value, build: builds[kit.value], onSave: (b) => {
      builds[kit.value] = b;
      setPref(`build-${kit.value}`, JSON.stringify(b));
      showName();
      state = null;
      status.textContent = `${b.name} is ready. Run your program to drive it.`;
      draw();
    } }) }, '🔧 Build');
  showName();
  new ResizeObserver(() => draw()).observe(canvas);

  // 🔌 Send it to a real robot: VEXcode for a VEX robot, or USB / download for a micro:bit or Pico car
  const copied = h('span', { class: 'muted small' });
  const board = h('select', { 'aria-label': 'Real robot' }, BOARDS.map(([v, l]) => h('option', { value: v }, l)));
  board.value = pref('board', 'vex');
  const send = h('div', { class: 'robot-send' });
  const copyBtn = () => h('button', { class: 'btn small', type: 'button', onclick: () => navigator.clipboard?.writeText(getCode().code).then(() => (copied.textContent = 'Copied ✓')) }, '📋 Copy code');
  const carSettings = () => {
    const car = loadCar();
    const save = () => setPref('car', JSON.stringify(cleanCar(car)));
    const num = (label, key, unit, tip) =>
      h('label', { class: 'inline small', title: tip }, label + ' ', h('input', { type: 'number', value: car[key], min: 10, max: 3000, style: 'width:76px', oninput: (e) => ((car[key] = e.target.value), save()) }), ' ' + unit);
    const kind = board.value === 'pico' ? 'pico' : 'microbit';
    return h(
      'details',
      { class: 'small car-settings' },
      h('summary', {}, '⚙ Car settings'),
      board.value === 'maqueen'
        ? h('p', { class: 'muted' }, 'The Maqueen drives its motors itself (I2C), so there are no pins to set.')
        : h('label', { class: 'inline' }, `Motor pins (${kind === 'pico' ? 'GP' : 'P'}): left forward, left back, right forward, right back `, h('input', { value: car.pins[kind], style: 'width:110px', oninput: (e) => ((car.pins[kind] = e.target.value), save()) })),
      h('div', { class: 'row' }, num('Drives', 'speed', 'mm in 1 second', 'Run the car at full speed for 1 second and measure how far it went'), num('Turns', 'turn', '° in 1 second', 'Spin at full speed for 1 second and estimate how far it turned')),
      h('p', { class: 'muted' }, 'Moves are timed, so measure your car once: drive_for and turn_for use these numbers. Arm, claw and sensors do nothing on a car.'),
    );
  };
  const fillSend = () => {
    const vex = board.value === 'vex';
    send.replaceChildren(
      h('div', { class: 'row' }, h('strong', { class: 'small' }, 'Send it to a real robot'), board),
      vex
        ? h('p', { class: 'muted small' }, "Download the program for VEXcode and open it there, then download it to the robot. If VEXcode can't open the file, make a new Python project in VEXcode and paste the code.")
        : h('p', { class: 'muted small' }, 'Plug the board in with a USB cable (Chrome or Edge on a computer). Your program goes on as main.py, with a small vex.py that drives the two wheel motors, so the same code works. The board needs MicroPython on it.'),
      vex ? '' : carSettings(),
      h(
        'div',
        { class: 'row' },
        vex
          ? h('button', { class: 'btn small primary', type: 'button', onclick: () => download(getCode(), kit.value) }, `⬇ Download for VEXcode`)
          : [
              onBoard ? h('button', { class: 'btn small primary', type: 'button', title: 'Open the USB panel: connect, then ▶ Run or 💾 Save as main.py', onclick: () => onBoard() }, '🔌 Connect and send') : '',
              h('button', { class: 'btn small', type: 'button', title: 'main.py and vex.py: copy both onto the board (for example with Thonny)', onclick: () => boardFiles(board.value, loadCar(), getCode().code).forEach((f, i) => setTimeout(() => saveFile(f.name === 'main.py' ? 'main.py' : 'vex.py', f.content, 'text/x-python'), i * 400)) }, '⬇ Download main.py + vex.py'),
            ],
        copyBtn(),
        copied,
      ),
    );
  };
  board.onchange = () => (setPref('board', board.value), fillSend());
  fillSend();
  fillFields(pref('field', 'empty'));
  const el = h(
    'div',
    { class: 'robot-view' },
    h(
      'div',
      { class: 'robot-bar' },
      h('strong', {}, '🤖 Practice field'),
      field,
      kit,
      editMap,
      boardBtn,
      buildBtn,
      buildName,
      h('button', { class: 'icon', type: 'button', title: 'Clear the path and put the robot back', onclick: () => ((state = null), (screen.textContent = ''), (motors.textContent = ''), draw()) }, '↺'),
      onClose ? h('button', { class: 'icon', type: 'button', title: 'Close', onclick: onClose }, '✕') : '',
    ),
    canvas,
    goalBox,
    status,
    motors,
    graphBox,
    h('div', { class: 'robot-brain-head small muted' }, '🧠 Brain screen'),
    screen,
    keysHelp,
    send,
  );
  draw();
  return { el, handle, config: () => {
      const m = field.value.startsWith('map:') ? readMap(field.value) : null;
      runMap = m ? { ...mapToField(m), key: mapKey(m), name: m.name } : null;
      return { field: field.value, kit: kit.value, build: buildStats(builds[kit.value], kit.value), map: runMap || undefined };
    },
    refreshMaps: () => fillFields(field.value), setKit: (k) => ((kit.value = k), setPref('kit', k), showName()), focus: () => canvas.focus(), draw };
}

/** A VEXcode project file: .v5python or .iqpython (VEXcode keeps the code as text in JSON). */
export function vexcodeProject(code, kit) {
  const iq = kit === 'IQ';
  return JSON.stringify({
    mode: 'Text',
    hardwareTarget: 'brain',
    textContent: code,
    textLanguage: 'python',
    robotConfig: [],
    slot: 0,
    platform: iq ? 'IQ' : 'V5',
    sdkVersion: '',
    appVersion: '',
    minVersion: '',
    fileFormat: '2.0.0',
    icon: '',
    targetBrainGen: iq ? 'Second' : 'First',
    target: 'Physical',
  });
}

function download({ code, name }, kit) {
  const base = (name || 'robot').replace(/\.(py|blocks)$/i, '').split('/').pop().replace(/[^\w-]+/g, '_') || 'robot';
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([vexcodeProject(code, kit)], { type: 'application/json' }));
  a.download = `${base}.${kit === 'IQ' ? 'iqpython' : 'v5python'}`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

// -------------------------------------------------------------- robot code --

/** The device setup at the top of every program, matching the ports printed on the robot's build guide. */
export function vexHeader(kit) {
  return kit === 'IQ'
    ? `# VEX IQ (2nd gen) robot. Ports: left wheel 1, right wheel 6, arm 10, claw 11,
# distance 7, optical 3, bumper 8. Change them to match your robot.
from vex import *

brain = Brain()
brain_inertial = Inertial()
controller = Controller()
left_motor = Motor(Ports.PORT1, False)
right_motor = Motor(Ports.PORT6, True)
drivetrain = SmartDrive(left_motor, right_motor, brain_inertial, 200, 173, 76, MM, 1)
arm_motor = Motor(Ports.PORT10, False)
claw_motor = Motor(Ports.PORT11, False)
distance = Distance(Ports.PORT7)
optical = Optical(Ports.PORT3)
bumper = Bumper(Ports.PORT8)
wait(30, MSEC)

`
    : `# VEX V5 robot. Ports: left wheel 1, right wheel 10, arm 3, claw 4, inertial 5,
# optical 6, distance 7, bumper on 3-wire port A. Change them to match your robot.
from vex import *

brain = Brain()
controller = Controller()
left_motor = Motor(Ports.PORT1, GearSetting.RATIO_18_1, False)
right_motor = Motor(Ports.PORT10, GearSetting.RATIO_18_1, True)
inertial = Inertial(Ports.PORT5)
drivetrain = SmartDrive(left_motor, right_motor, inertial, 319.19, 320, 40, MM, 1)
arm_motor = Motor(Ports.PORT3, GearSetting.RATIO_18_1, False)
claw_motor = Motor(Ports.PORT4, GearSetting.RATIO_18_1, False)
distance = Distance(Ports.PORT7)
optical = Optical(Ports.PORT6)
bumper = Bumper(brain.three_wire_port.a)
wait(30, MSEC)

`;
}

/** Does this file drive a VEX robot? */
export const isVexCode = (text) => /^\s*(from\s+vex\s+import|import\s+vex\b)/m.test(text || '');

// --------------------------------------------------------------- VEX blocks --

let blockKit = 'V5';
const IQ_AXES = { 1: 'axisC', 2: 'axisD', 3: 'axisA', 4: 'axisB' };
const IQ_BUTTONS = { A: 'buttonEUp', B: 'buttonEDown', X: 'buttonFUp', Y: 'buttonFDown', L1: 'buttonLUp', L2: 'buttonLDown', R1: 'buttonRUp', R2: 'buttonRDown' };
const C = { drive: '#4C97FF', motor: '#3d7fe0', looks: '#9966FF', sense: '#5CB1D6', control: '#FFAB19' };
const num = (name, check = 'Number') => ({ type: 'input_value', name, check });
const dd = (name, options) => ({ type: 'field_dropdown', name, options });
const stmt = (type, message0, args0, colour, tooltip) => ({ type, message0, args0, colour, previousStatement: null, nextStatement: null, tooltip, inputsInline: true });
const rep = (type, message0, args0, colour, output, tooltip) => ({ type, message0, args0, colour, output, tooltip, inputsInline: true });
const MOTORS = [['arm', 'arm_motor'], ['claw', 'claw_motor']];
const DIRS = [['forward', 'FORWARD'], ['reverse', 'REVERSE']];
const TURNS = [['right', 'RIGHT'], ['left', 'LEFT']];

const BLOCKS = [
  stmt('vex_drive_for', 'drive %1 for %2 %3', [dd('DIR', DIRS), num('DIST'), dd('UNITS', [['mm', 'MM'], ['inches', 'INCHES']])], C.drive, 'Drive straight for a distance, then stop.'),
  stmt('vex_turn_for', 'turn %1 for %2 degrees', [dd('DIR', TURNS), num('ANGLE')], C.drive, 'Turn on the spot.'),
  stmt('vex_turn_to_heading', 'turn to heading %1 degrees', [num('ANGLE')], C.drive, 'Turn to face a direction (0 = the way the robot started).'),
  stmt('vex_drive', 'drive %1', [dd('DIR', DIRS)], C.drive, 'Start driving and keep going.'),
  stmt('vex_turn', 'turn %1', [dd('DIR', TURNS)], C.drive, 'Start turning and keep going.'),
  stmt('vex_stop', 'stop driving', [], C.drive, 'Stop the wheels.'),
  stmt('vex_drive_velocity', 'set drive velocity to %1 %', [num('V')], C.drive, 'How fast to drive (0 to 100%).'),
  stmt('vex_turn_velocity', 'set turn velocity to %1 %', [num('V')], C.drive, 'How fast to turn (0 to 100%).'),
  rep('vex_heading', 'drive heading in degrees', [], C.drive, 'Number', 'Which way the robot faces, 0 to 359.'),
  stmt('vex_spin_for', 'spin %1 %2 for %3 degrees', [dd('M', MOTORS), dd('DIR', DIRS), num('DEG')], C.motor, 'Turn a motor by an amount.'),
  stmt('vex_spin', 'spin %1 %2', [dd('M', MOTORS), dd('DIR', DIRS)], C.motor, 'Start a motor and keep it going.'),
  stmt('vex_motor_stop', 'stop %1', [dd('M', MOTORS)], C.motor, 'Stop a motor.'),
  stmt('vex_motor_velocity', 'set %1 velocity to %2 %', [dd('M', MOTORS), num('V')], C.motor, 'How fast a motor spins.'),
  rep('vex_motor_position', '%1 position in degrees', [dd('M', MOTORS)], C.motor, 'Number', 'How far a motor has turned.'),
  stmt('vex_print', 'print %1 on Brain', [{ type: 'input_value', name: 'TEXT' }], C.looks, 'Show text or a number on the robot\'s screen.'),
  stmt('vex_next_row', 'set cursor to next row on Brain', [], C.looks, 'Move to a new line on the Brain screen.'),
  stmt('vex_clear', 'clear Brain screen', [], C.looks, 'Clear the Brain screen.'),
  stmt('vex_sound', 'play sound %1', [dd('S', [['tada', 'TADA'], ['siren', 'SIREN'], ['alarm', 'ALARM'], ['car', 'CAR'], ['power up', 'POWER_UP']])], C.looks, 'Play a sound on the Brain.'),
  rep('vex_distance', 'distance in mm', [], C.sense, 'Number', 'How far the nearest object in front is.'),
  rep('vex_found', 'distance found an object?', [], C.sense, 'Boolean', 'True when something is less than 1 m in front.'),
  rep('vex_bumper', 'bumper pressed?', [], C.sense, 'Boolean', 'True while the bumper touches something.'),
  rep('vex_color', 'optical sensor sees %1?', [dd('COL', [['red', 'RED'], ['green', 'GREEN'], ['blue', 'BLUE'], ['yellow', 'YELLOW']])], C.sense, 'Boolean', 'True when the robot is over that colour.'),
  rep('vex_timer', 'timer in seconds', [], C.sense, 'Number', 'Seconds since the program started (or the timer was reset).'),
  stmt('vex_reset_timer', 'reset timer', [], C.sense, 'Start the timer from 0 again.'),
  rep('vex_axis', 'controller axis %1 position', [dd('AX', [['3 (left stick ↕)', '3'], ['4 (left stick ↔)', '4'], ['2 (right stick ↕)', '2'], ['1 (right stick ↔)', '1']])], C.sense, 'Number', 'A joystick, from -100 to 100. On the practice field: arrow keys.'),
  rep('vex_button', 'controller button %1 pressed?', [dd('B', [['A (IQ: E▲)', 'A'], ['B (IQ: E▼)', 'B'], ['X (IQ: F▲)', 'X'], ['Y (IQ: F▼)', 'Y'], ['L1 (IQ: L▲)', 'L1'], ['L2 (IQ: L▼)', 'L2'], ['R1 (IQ: R▲)', 'R1'], ['R2 (IQ: R▼)', 'R2']])], C.sense, 'Boolean', 'A controller button. On the practice field: the A, B, X, Y, Q, E, O, P keys.'),
  stmt('vex_wait', 'wait %1 seconds', [num('S')], C.control, 'Pause the program.'),
  { ...stmt('vex_forever', 'forever %1 %2', [{ type: 'input_dummy' }, { type: 'input_statement', name: 'DO' }], C.control, 'Repeat these blocks for ever.'), nextStatement: undefined, inputsInline: false },
  stmt('vex_wait_until', 'wait until %1', [{ type: 'input_value', name: 'COND', check: 'Boolean' }], C.control, 'Pause until something is true.'),
];

let defined = false;
/** Add the VEX blocks and the Python they make (once). */
export function defineVexBlocks(Blockly, python) {
  if (defined) return;
  defined = true;
  Blockly.common.defineBlocksWithJsonArray(BLOCKS);
  const g = python.pythonGenerator;
  const O = python.Order || { ATOMIC: 0, FUNCTION_CALL: 2, RELATIONAL: 11, NONE: 99 };
  const v = (b, name, d = '0') => g.valueToCode(b, name, O.NONE) || d;
  const f = (b, name) => b.getFieldValue(name);
  const set = (type, fn) => (g.forBlock[type] = fn);
  set('vex_drive_for', (b) => `drivetrain.drive_for(${f(b, 'DIR')}, ${v(b, 'DIST', '200')}, ${f(b, 'UNITS')})\n`);
  set('vex_turn_for', (b) => `drivetrain.turn_for(${f(b, 'DIR')}, ${v(b, 'ANGLE', '90')}, DEGREES)\n`);
  set('vex_turn_to_heading', (b) => `drivetrain.turn_to_heading(${v(b, 'ANGLE', '90')}, DEGREES)\n`);
  set('vex_drive', (b) => `drivetrain.drive(${f(b, 'DIR')})\n`);
  set('vex_turn', (b) => `drivetrain.turn(${f(b, 'DIR')})\n`);
  set('vex_stop', () => 'drivetrain.stop()\n');
  set('vex_drive_velocity', (b) => `drivetrain.set_drive_velocity(${v(b, 'V', '50')}, PERCENT)\n`);
  set('vex_turn_velocity', (b) => `drivetrain.set_turn_velocity(${v(b, 'V', '50')}, PERCENT)\n`);
  set('vex_heading', () => ['drivetrain.heading(DEGREES)', O.FUNCTION_CALL]);
  set('vex_spin_for', (b) => `${f(b, 'M')}.spin_for(${f(b, 'DIR')}, ${v(b, 'DEG', '90')}, DEGREES)\n`);
  set('vex_spin', (b) => `${f(b, 'M')}.spin(${f(b, 'DIR')})\n`);
  set('vex_motor_stop', (b) => `${f(b, 'M')}.stop()\n`);
  set('vex_motor_velocity', (b) => `${f(b, 'M')}.set_velocity(${v(b, 'V', '50')}, PERCENT)\n`);
  set('vex_motor_position', (b) => [`${f(b, 'M')}.position(DEGREES)`, O.FUNCTION_CALL]);
  set('vex_print', (b) => `brain.screen.print(${v(b, 'TEXT', '""')})\n`);
  set('vex_next_row', () => 'brain.screen.next_row()\n');
  set('vex_clear', () => 'brain.screen.clear_screen()\nbrain.screen.set_cursor(1, 1)\n');
  set('vex_sound', (b) => `brain.play_sound(SoundType.${f(b, 'S')})\n`);
  set('vex_distance', () => ['distance.object_distance(MM)', O.FUNCTION_CALL]);
  set('vex_found', () => [blockKit === 'IQ' ? 'distance.found_object()' : 'distance.is_object_detected()', O.FUNCTION_CALL]);
  set('vex_bumper', () => ['bumper.pressing()', O.FUNCTION_CALL]);
  set('vex_color', (b) => [`optical.color() == Color.${f(b, 'COL')}`, O.RELATIONAL]);
  set('vex_timer', () => ['brain.timer.time(SECONDS)', O.FUNCTION_CALL]);
  set('vex_reset_timer', () => 'brain.timer.clear()\n');
  set('vex_axis', (b) => [`controller.${blockKit === 'IQ' ? IQ_AXES[f(b, 'AX')] : `axis${f(b, 'AX')}`}.position()`, O.FUNCTION_CALL]);
  set('vex_button', (b) => [`controller.${blockKit === 'IQ' ? IQ_BUTTONS[f(b, 'B')] : `button${f(b, 'B')}`}.pressing()`, O.FUNCTION_CALL]);
  set('vex_wait', (b) => `wait(${v(b, 'S', '1')}, SECONDS)\n`);
  set('vex_forever', (b) => `while True:\n${g.statementToCode(b, 'DO') || g.INDENT + 'pass\n'}${g.INDENT}wait(5, MSEC)\n`);
  set('vex_wait_until', (b) => `while not (${v(b, 'COND', 'False')}):\n${g.INDENT}wait(5, MSEC)\n`);
}

/** Python for a robot block program: the device setup, then the blocks. */
export function vexBlocksToCode(python, workspace, kit) {
  blockKit = kit === 'IQ' ? 'IQ' : 'V5';
  return vexHeader(blockKit) + python.pythonGenerator.workspaceToCode(workspace);
}

const shadow = (type, field, value) => ({ shadow: { type, fields: { [field]: value } } });
const n = (v) => shadow('math_number', 'NUM', v);
/** Robot categories for the block editor's toolbox, in front of the usual ones. */
export const VEX_CATEGORIES = [
  { kind: 'category', name: '🚗 Drivetrain', colour: C.drive, contents: [
    { kind: 'block', type: 'vex_drive_for', inputs: { DIST: n(200) } },
    { kind: 'block', type: 'vex_turn_for', inputs: { ANGLE: n(90) } },
    { kind: 'block', type: 'vex_turn_to_heading', inputs: { ANGLE: n(90) } },
    { kind: 'block', type: 'vex_drive' },
    { kind: 'block', type: 'vex_turn' },
    { kind: 'block', type: 'vex_stop' },
    { kind: 'block', type: 'vex_drive_velocity', inputs: { V: n(50) } },
    { kind: 'block', type: 'vex_turn_velocity', inputs: { V: n(50) } },
    { kind: 'block', type: 'vex_heading' },
  ] },
  { kind: 'category', name: '⚙️ Motors', colour: C.motor, contents: [
    { kind: 'block', type: 'vex_spin_for', inputs: { DEG: n(90) } },
    { kind: 'block', type: 'vex_spin' },
    { kind: 'block', type: 'vex_motor_stop' },
    { kind: 'block', type: 'vex_motor_velocity', inputs: { V: n(50) } },
    { kind: 'block', type: 'vex_motor_position' },
  ] },
  { kind: 'category', name: '🧠 Brain', colour: C.looks, contents: [
    { kind: 'block', type: 'vex_print', inputs: { TEXT: shadow('text', 'TEXT', 'Hello!') } },
    { kind: 'block', type: 'vex_next_row' },
    { kind: 'block', type: 'vex_clear' },
    { kind: 'block', type: 'vex_sound' },
  ] },
  { kind: 'category', name: '📡 Sensing', colour: C.sense, contents: [
    { kind: 'block', type: 'vex_distance' },
    { kind: 'block', type: 'vex_found' },
    { kind: 'block', type: 'vex_bumper' },
    { kind: 'block', type: 'vex_color' },
    { kind: 'block', type: 'vex_timer' },
    { kind: 'block', type: 'vex_reset_timer' },
    { kind: 'block', type: 'vex_axis' },
    { kind: 'block', type: 'vex_button' },
  ] },
  { kind: 'category', name: '⏱ Control', colour: C.control, contents: [
    { kind: 'block', type: 'vex_wait', inputs: { S: n(1) } },
    { kind: 'block', type: 'vex_forever' },
    { kind: 'block', type: 'vex_wait_until' },
    { kind: 'block', type: 'controls_repeat_ext', inputs: { TIMES: n(4) } },
    { kind: 'block', type: 'controls_if' },
  ] },
  { kind: 'sep' },
];

/** A new robot block program: a short starter the student can run straight away. */
export const robotBlocksStarter = (kit = 'V5') =>
  JSON.stringify({
    vex: { kit },
    blocks: {
      languageVersion: 0,
      blocks: [
        {
          type: 'vex_drive_for',
          x: 40,
          y: 40,
          fields: { DIR: 'FORWARD', UNITS: 'MM' },
          inputs: { DIST: { shadow: { type: 'math_number', fields: { NUM: 400 } } } },
          next: { block: { type: 'vex_turn_for', fields: { DIR: 'RIGHT' }, inputs: { ANGLE: { shadow: { type: 'math_number', fields: { NUM: 90 } } } } } },
        },
      ],
    },
  });

// ---------------------------------------------------------------- starters --

export const robotPyStarter = (kit = 'V5') =>
  vexHeader(kit) +
  `# Drive a square: forward, turn right, four times.
brain.screen.print("Driving a square")
for side in range(4):
    drivetrain.drive_for(FORWARD, 500, MM)
    drivetrain.turn_for(RIGHT, 90, DEGREES)
brain.screen.next_row()
brain.screen.print("Done!")
`;

export const PICO_STARTER = `# Raspberry Pi Pico: blink the LED on the board.
# Plug the Pico in with USB, press 🔌 Pico, then ▶ Run on Pico.
from machine import Pin
import time

led = Pin("LED", Pin.OUT)   # on a Pico (not W), "LED" also works; older firmware: Pin(25, Pin.OUT)

for i in range(10):
    led.toggle()
    print("LED is", "on" if led.value() else "off")
    time.sleep(0.5)
`;

/** Robot challenges for the exercise library: open projects marked with a rubric. */
export const ROBOT_CHALLENGES = (kit = 'V5') => {
  const py = (title, body) => [{ path: 'drive.py', content: vexHeader(kit) + body }];
  const blocks = () => [{ path: 'robot.blocks', content: robotBlocksStarter(kit) }];
  return [
    { id: 'vex-square', title: 'Robot: drive a square', level: 'Beginner', field: 'empty', files: blocks(), instructions: 'Use the 🤖 blocks to drive a square: forward, turn right 90°, four times. Use a **repeat** block so you only need two blocks inside it.\n\n**Extra:** draw a triangle (what angle do you turn?), then a star.' },
    { id: 'vex-wall', title: 'Robot: stop before the wall', level: 'Beginner', field: 'empty', files: py('Stop before the wall', '# Drive forward until the distance sensor sees the wall 200 mm away, then stop.\ndrivetrain.drive(FORWARD)\n# TODO: wait until distance.object_distance(MM) < 200\ndrivetrain.stop()\n'), instructions: 'Drive towards the wall and stop **200 mm** before it, using the distance sensor. Show the distance on the Brain screen when you stop.\n\n**Extra:** back up, turn around and do it again on the other wall.' },
    { id: 'vex-bump', title: 'Robot: bump and turn', level: 'Beginner', field: 'obstacles', files: blocks(), instructions: 'Choose the **Obstacles** field. Drive forward; when the bumper is pressed, back up 150 mm and turn right. Keep going for 30 seconds (use the timer).\n\n**Extra:** turn left or right at random.' },
    { id: 'vex-colour', title: 'Robot: colour hunt', level: 'Intermediate', field: 'zones', files: py('Colour hunt', '# Visit the four corners. Print each colour the optical sensor finds.\n'), instructions: 'Choose the **Colour zones** field. Drive to all four coloured corners. Each time the optical sensor sees a colour, print it on the Brain screen and play a sound.' },
    { id: 'vex-maze', title: 'Robot: escape the maze', level: 'Intermediate', field: 'maze', files: py('Maze', '# The robot starts bottom left. Reach the green square at the top right.\n'), instructions: 'Choose the **Maze** field. Get the robot from the bottom left to the **green** square at the top right without touching a wall (💥).\n\n**Extra:** solve it with the distance sensor instead of measured distances, so it would work in a different maze.' },
    { id: 'vex-driver', title: 'Robot: driver control', level: 'Intermediate', field: 'obstacles', files: py('Driver control', `# Arcade drive: left stick forward/back, right stick turns.\nwhile True:\n    forward = controller.${kit === 'IQ' ? 'axisA' : 'axis3'}.position()\n    turn = controller.${kit === 'IQ' ? 'axisC' : 'axis1'}.position()\n    left_motor.spin(FORWARD, forward + turn, PERCENT)\n    right_motor.spin(FORWARD, forward - turn, PERCENT)\n    wait(20, MSEC)\n`), instructions: 'Drive the robot with the controller (on the practice field: click the field and use the arrow keys). Add: button A spins the arm up, button B spins it down, and the Brain shows how long you have been driving.' },
  ];
};

// ---------------------------------------------------------- teacher's card --

/** "🤖 Robotics" on the class page: starter files for VEX and the Pico, and the robot challenges. */
export function robotCard({ backend, classId }) {
  const kit = h('select', { 'aria-label': 'Robot kit' }, KITS.map(([v, l]) => h('option', { value: v }, l)));
  kit.value = pref('kit', 'V5');
  kit.onchange = () => setPref('kit', kit.value);
  const msg = h('span', { class: 'muted small', role: 'status' });
  const add = async (files, label) => {
    msg.textContent = 'Adding…';
    try {
      const have = new Set((await backend.listStarterFiles(classId)).map((f) => f.path));
      const fresh = files.filter((f) => !have.has(f.path));
      for (const f of fresh) await backend.saveStarterFile(classId, f.path, f.content);
      msg.textContent = fresh.length ? `${label} added to the model workspace ✓ (new students get it; use "Copy to all students" for the rest)` : 'Those files are already in the model workspace.';
    } catch (e) {
      msg.textContent = e.message;
    }
  };
  return h(
    'div',
    { class: 'card robot-card' },
    h('h3', {}, '🤖 Robotics & hardware'),
    h('p', { class: 'muted' }, "Students program VEX robots with blocks or Python and test on a practice field right next to their code, then send it to the real robot with VEXcode. With a Raspberry Pi Pico or micro:bit plugged in by USB, they run MicroPython on the board straight from the browser (Chrome or Edge)."),
    h(
      'div',
      { class: 'row', 'data-feature': 'vex' },
      h('label', { class: 'inline small' }, 'Kit ', kit),
      h('button', { class: 'btn small', type: 'button', onclick: () => add([{ path: 'robot.blocks', content: robotBlocksStarter(kit.value) }], 'Robot blocks') }, '🧩 Add robot blocks starter'),
      h('button', { class: 'btn small', type: 'button', onclick: () => add([{ path: 'drive.py', content: robotPyStarter(kit.value) }], 'Robot Python') }, '🐍 Add robot Python starter'),
      h('a', { class: 'btn small', href: `#/exercises/${classId}?kind=robot` }, '🏁 Robot challenges'),
    ),
    h('div', { class: 'row', 'data-feature': 'pico' }, h('button', { class: 'btn small', type: 'button', onclick: () => add([{ path: 'pico/main.py', content: PICO_STARTER }], 'Pico starter') }, '🍓 Add Raspberry Pi Pico starter')),
    msg,
  );
}
