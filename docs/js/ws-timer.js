// ⏱ Workspace timers: a focus timer (work, then a short break) and a pair
// programming timer that says when the driver and navigator swap.
// Everything stays on this device (localStorage), so it costs nothing to run.

const KEY = 'classcode_ws_timer';
const load = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || 'null');
  } catch {
    return null;
  }
};
const store = (s) => {
  try {
    s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY);
  } catch {}
};
const todayKey = () => new Date().toISOString().slice(0, 10);

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e[k] = v;
    else if (k === 'class') e.className = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false && k !== '') e.append(k);
  return e;
}

export const mmss = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

// which phase a running timer is in now: focus/break, or whose turn to drive
export function phaseAt(t, now = Date.now()) {
  if (t.mode === 'focus') {
    const work = t.work * 60000;
    const rest = t.rest * 60000;
    const gone = now - t.start;
    if (gone < work) return { label: 'Focus', left: work - gone, done: false };
    if (gone < work + rest) return { label: 'Break', left: work + rest - gone, done: false };
    return { label: 'Done', left: 0, done: true };
  }
  const turn = t.every * 60000;
  const gone = now - t.start;
  const n = Math.floor(gone / turn);
  const names = t.names;
  return { label: `${names[n % 2]} drives`, driver: names[n % 2], navigator: names[(n + 1) % 2], left: turn - (gone % turn), turn: n, done: false };
}

function chime() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [660, 880].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.25);
      g.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + i * 0.25 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.25 + 0.22);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + i * 0.25);
      o.stop(ctx.currentTime + i * 0.25 + 0.25);
    });
    setTimeout(() => ctx.close(), 1000);
  } catch {}
}

// focus sessions finished today (for a small "3 today" count)
const sessionsToday = () => {
  const s = load();
  return s?.count?.day === todayKey() ? s.count.n : 0;
};

let pill = null;
let tick = null;
let last = '';

function stop() {
  const s = load();
  store(s?.count ? { count: s.count } : null);
  clearInterval(tick);
  tick = null;
  pill?.remove();
  pill = null;
}

function render() {
  const s = load();
  const t = s?.run;
  if (!t) return stop();
  const p = phaseAt(t);
  if (p.done) {
    const count = s.count?.day === todayKey() ? { day: todayKey(), n: s.count.n + 1 } : { day: todayKey(), n: 1 };
    store({ count });
    chime();
    show(`✅ Focus done · ${count.n} today`);
    clearInterval(tick);
    tick = null;
    setTimeout(() => pill && !load()?.run && (pill.remove(), (pill = null)), 8000);
    return;
  }
  const phaseId = `${p.label}`;
  if (last && last !== phaseId) {
    chime();
    if (t.mode === 'pair') flash(`🔁 Swap! ${p.driver} drives, ${p.navigator} navigates`);
    else flash('☕ Break time: stand up, look away from the screen');
  }
  last = phaseId;
  show(`${t.mode === 'focus' ? (p.label === 'Break' ? '☕' : '🎯') : '🔁'} ${p.label} · ${mmss(p.left)}`);
}

function flash(text) {
  const n = el('div', { class: 'wst-flash', role: 'status' }, text);
  document.body.append(n);
  setTimeout(() => n.remove(), 6000);
}

function show(text) {
  if (!pill) {
    pill = el('div', { class: 'wst-pill', role: 'timer', 'aria-live': 'off' }, el('span', { class: 'wst-text' }), el('button', { type: 'button', class: 'wst-x', title: 'Stop the timer', 'aria-label': 'Stop the timer', onclick: stop }, '✕'));
    document.body.append(pill);
  }
  pill.querySelector('.wst-text').textContent = text;
}

function start(run) {
  const s = load() || {};
  store({ ...s, run: { ...run, start: Date.now() } });
  last = '';
  clearInterval(tick);
  tick = setInterval(render, 1000);
  render();
}

// carry on a timer after the page is reloaded
export function resumeTimer() {
  if (load()?.run && !tick) {
    last = '';
    tick = setInterval(render, 1000);
    render();
  }
}

export function openTimer({ focus = true, pair = true, names = ['', ''] } = {}) {
  document.querySelector('.wst-card')?.remove();
  const close = () => card.remove();
  const prev = load();
  const work = el('select', { 'aria-label': 'Minutes of focus' }, [15, 20, 25, 30, 45].map((m) => el('option', { value: m, selected: m === 25 }, `${m} min`)));
  const rest = el('select', { 'aria-label': 'Minutes of break' }, [3, 5, 10].map((m) => el('option', { value: m, selected: m === 5 }, `${m} min`)));
  const a = el('input', { 'aria-label': 'First driver', placeholder: 'Driver', value: prev?.names?.[0] || names[0] || '', maxlength: 30 });
  const b = el('input', { 'aria-label': 'First navigator', placeholder: 'Navigator', value: prev?.names?.[1] || names[1] || '', maxlength: 30 });
  const every = el('select', { 'aria-label': 'Swap every' }, [3, 5, 7, 10, 15].map((m) => el('option', { value: m, selected: m === 7 }, `${m} min`)));
  const card = el(
    'div',
    { class: 'wst-card', role: 'dialog', 'aria-label': 'Timers' },
    el('div', { class: 'wst-head' }, el('strong', {}, '⏱ Timers'), el('button', { type: 'button', class: 'icon', title: 'Close', 'aria-label': 'Close', onclick: close }, '✕')),
    focus &&
      el(
        'section',
        {},
        el('h4', {}, '🎯 Focus timer'),
        el('p', { class: 'muted small' }, 'Work on one thing until the bell, then take a short break.', sessionsToday() ? ` You have done ${sessionsToday()} today.` : ''),
        el('div', { class: 'wst-row' }, el('label', {}, 'Focus ', work), el('label', {}, 'Break ', rest)),
        el('button', { type: 'button', class: 'btn primary small', onclick: () => (start({ mode: 'focus', work: Number(work.value), rest: Number(rest.value) }), close()) }, 'Start focus'),
      ),
    pair &&
      el(
        'section',
        {},
        el('h4', {}, '🔁 Pair swap'),
        el('p', { class: 'muted small' }, 'The driver types; the navigator reads, thinks ahead and spots mistakes. Swap when the bell rings.'),
        el('div', { class: 'wst-row' }, a, b),
        el('div', { class: 'wst-row' }, el('label', {}, 'Swap every ', every)),
        el(
          'button',
          {
            type: 'button',
            class: 'btn primary small',
            onclick: () => {
              const n = [a.value.trim() || 'Driver', b.value.trim() || 'Navigator'];
              const s = load() || {};
              store({ ...s, names: n });
              start({ mode: 'pair', every: Number(every.value), names: n });
              close();
            },
          },
          'Start pair timer',
        ),
      ),
    prev?.run && el('button', { type: 'button', class: 'btn small', onclick: () => (stop(), close()) }, '■ Stop the running timer'),
  );
  document.body.append(card);
  card.querySelector('select, input')?.focus();
  return card;
}
