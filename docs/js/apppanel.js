// The page side of `import ui` (an app window next to the code) and
// `import sound` (notes and speech). See pyextras-sim.js for the Python side.

import { h } from './assignments.js';

// ------------------------------------------------------------------ ui --

/** The app window. onEvent({ id, value } | { kind: 'close' }) goes back to Python. */
export function uiPanel({ onEvent, onClose }) {
  const titleEl = h('strong', {}, '🪟 My app');
  const body = h('div', { class: 'ui-app' });
  const status = h('span', { class: 'muted small' });
  const parts = new Map();
  let running = false;

  const send = (ev) => running && onEvent(ev);

  const make = (id, kind, p) => {
    let el;
    if (kind === 'label') el = h('p', { class: 'ui-label' });
    else if (kind === 'button') el = h('button', { type: 'button', class: 'btn', onclick: () => send({ id }) });
    else if (kind === 'input') el = h('input', { class: 'ui-input', oninput: (e) => send({ id, value: e.target.value }), onkeydown: (e) => e.key === 'Enter' && send({ id, value: e.target.value }) });
    else if (kind === 'slider') {
      const range = h('input', { type: 'range', oninput: (e) => ((num.textContent = e.target.value), send({ id, value: e.target.value })) });
      const num = h('span', { class: 'ui-num' });
      el = h('label', { class: 'ui-slider' }, range, num);
      el.range = range;
      el.num = num;
    } else if (kind === 'checkbox') {
      const box = h('input', { type: 'checkbox', onchange: (e) => send({ id, value: e.target.checked }) });
      const text = h('span', {});
      el = h('label', { class: 'inline ui-check' }, box, ' ', text);
      el.box = box;
      el.text = text;
    } else if (kind === 'dropdown') el = h('select', { class: 'ui-select', onchange: (e) => send({ id, value: e.target.value }) });
    else el = h('div', {});
    el.kind = kind;
    parts.set(id, el);
    body.append(el);
    apply(el, p);
  };

  const apply = (el, p) => {
    if ('hidden' in p) el.hidden = !!p.hidden;
    const k = el.kind;
    if (k === 'label') {
      if ('text' in p) el.textContent = p.text;
      if ('size' in p) el.style.fontSize = `${Math.max(8, Math.min(96, p.size))}px`;
      if ('color' in p) el.style.color = p.color || '';
      if ('bold' in p) el.style.fontWeight = p.bold ? '700' : '';
    } else if (k === 'button') {
      if ('text' in p) el.textContent = p.text;
    } else if (k === 'input') {
      if ('placeholder' in p) el.placeholder = p.placeholder;
      if ('value' in p && el.value !== p.value) el.value = p.value;
    } else if (k === 'slider') {
      if ('min' in p) el.range.min = p.min;
      if ('max' in p) el.range.max = p.max;
      if ('value' in p) el.range.value = el.num.textContent = p.value;
    } else if (k === 'checkbox') {
      if ('text' in p) el.text.textContent = p.text;
      if ('value' in p) el.box.checked = !!p.value;
    } else if (k === 'dropdown') {
      if ('options' in p) el.replaceChildren(...p.options.map((o) => h('option', { value: o }, o)));
      if ('value' in p) el.value = p.value;
    }
  };

  const reset = () => {
    parts.clear();
    body.replaceChildren();
    body.style.background = '';
    titleEl.textContent = '🪟 My app';
  };

  const handle = (ev) => {
    if (ev.t !== 'ui') return;
    for (const op of ev.ops) {
      const [kind, a, b, c] = op;
      if (kind === 'reset') reset();
      else if (kind === 'add') make(a, b, c || {});
      else if (kind === 'set') parts.get(a) && apply(parts.get(a), b || {});
      else if (kind === 'remove') (parts.get(a)?.remove(), parts.delete(a));
      else if (kind === 'clear') (parts.clear(), body.replaceChildren());
      else if (kind === 'title') titleEl.textContent = `🪟 ${a}`;
      else if (kind === 'bg') body.style.background = a;
      else if (kind === 'running') {
        running = !!a;
        status.textContent = running ? '● running' : 'stopped';
        el.classList.toggle('stopped', !running);
      }
    }
  };

  const el = h(
    'div',
    { class: 'ui-view' },
    h('div', { class: 'robot-bar' }, titleEl, status, h('span', { class: 'spacer' }), onClose ? h('button', { class: 'icon', type: 'button', title: 'Close', onclick: () => (send({ kind: 'close' }), onClose()) }, '✕') : ''),
    body,
    h('p', { class: 'muted small' }, 'import ui builds this window. ui.run() waits for clicks and typing.'),
  );
  return { el, handle, reset };
}

// --------------------------------------------------------------- sound --

let audio = null;
let master = null;
const live = new Set();

/** Play what `import sound` asks for. */
export function playSound(ev) {
  if (ev.t !== 'sound') return;
  if (ev.op === 'say') {
    if (!('speechSynthesis' in window)) return;
    const u = new SpeechSynthesisUtterance(ev.text);
    speechSynthesis.speak(u);
    return;
  }
  if (ev.op === 'stop') {
    for (const o of live) o.stop();
    live.clear();
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    return;
  }
  if (ev.op !== 'tone') return;
  audio ||= new (window.AudioContext || window.webkitAudioContext)();
  if (audio.state === 'suspended') audio.resume();
  if (!master) {
    master = audio.createGain();
    master.gain.value = 0.25; // keep classrooms bearable
    master.connect(audio.destination);
  }
  const f = Math.max(20, Math.min(20000, Number(ev.f) || 440));
  const secs = Math.max(0.01, Math.min(10, Number(ev.s) || 0.5));
  const t0 = audio.currentTime;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = ['sine', 'square', 'triangle', 'sawtooth'].includes(ev.w) ? ev.w : 'square';
  osc.frequency.value = f;
  const v = Math.max(0, Math.min(1, Number(ev.v ?? 0.5)));
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(v, t0 + 0.01);
  gain.gain.setValueAtTime(v, t0 + Math.max(0.01, secs - 0.03));
  gain.gain.linearRampToValueAtTime(0, t0 + secs);
  osc.connect(gain).connect(master);
  osc.start(t0);
  osc.stop(t0 + secs + 0.02);
  live.add(osc);
  osc.onended = () => live.delete(osc);
  soundLog.push({ f: Math.round(f), s: secs });
  if (soundLog.length > 200) soundLog.shift();
}

/** The last notes played (for tests and the "what played" hint). */
export const soundLog = [];
