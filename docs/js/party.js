// 🎉 classcode.net/party: party games for a room. An owner signs in and opens a room; everyone
// joins on their phone with the game code (no account), and the host picks a game:
//   🎨 Draw and guess: players take turns drawing a word on their phone while the rest race to guess it.
//   🧠 Quiz race: multiple-choice questions on the big screen, answered on phones, faster scores more.
// The host can play too, on their own phone: the host's page and the big screen never show the
// word being drawn or a quiz answer before everyone has answered.
//
// Like bingo (bingo.js), there is no database. The game lives in the host's browser and talks to
// phones over a Supabase Realtime broadcast channel named from the game code. The host signs every
// update (ECDSA P-256) and phones only believe signed updates. The drawer's secret word is sent
// sealed for their phone alone (ECDH + AES-GCM), so other phones can't read it. Players can only
// send their name, guesses, answers and (when it's their turn) their drawing.
// Pure parts (words, questions, guess checks, points, strokes) are in party-kit.js (tested).

import { backend } from './backend.js';
import * as config from '../config.js';
import { applyBrand } from './brand.js';
import * as K from './party-kit.js';

const root = document.getElementById('party');
const who = document.getElementById('who');
const KEY = 'classcode_party';
const MAX_PLAYERS = 60;
const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === false || v == null) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c);
  return el;
};
const randId = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const ECDSA = { name: 'ECDSA', namedCurve: 'P-256' };
const SIGN = { name: 'ECDSA', hash: 'SHA-256' };
const ECDH = { name: 'ECDH', namedCurve: 'P-256' };
const KEY_RE = /^[\w-]{80,100}$/;
const enc = (s) => new TextEncoder().encode(s);
// updates list players by a tag made from their id, so no one can copy another player's id
const tags = new Map();
const tagOf = async (pid) => {
  if (!tags.has(pid)) tags.set(pid, b64(await crypto.subtle.digest('SHA-256', enc(`classcode-party:${pid}`))).slice(0, 16));
  return tags.get(pid);
};
const initial = (name) => (String(name).match(/\p{L}|\p{N}/u)?.[0] || '🙂').toUpperCase();

// classcode.net/party?code=XXXX (#k=<host's key> from a QR code); &screen is the room's big screen
const link = new URLSearchParams(location.hash.slice(1));
const CODE_RE = /^[a-z0-9]{4,20}$/i;
const typed = new URLSearchParams(location.search).get('code') || '';
const joining = CODE_RE.test(typed) ? { room: typed.toLowerCase(), key: KEY_RE.test(link.get('k') || '') ? link.get('k') : '' } : null;
const screenMode = !!joining && new URLSearchParams(location.search).has('screen');
// who may host: owners for now. Add roles here to widen it.
const HOST_ROLES = ['owner'];
const canHost = (u) => HOST_ROLES.includes(u?.role);

applyBrand();

// ---- live channel (Realtime broadcast; nothing stored) ----
let rt = null;
let room = null;
function joinRoom(code, on) {
  if (!config.SUPABASE_URL || !window.supabase || !crypto.subtle) return null;
  rt ||= supabase.createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false, storageKey: 'cc-party-live' }, realtime: { vsn: '1.0.0' } });
  if (room) rt.removeChannel(room.ch);
  const ch = rt.channel(`party:${code}`, { config: { broadcast: { self: false, ack: false } } });
  for (const [event, fn] of Object.entries(on)) if (event !== 'status') ch.on('broadcast', { event }, ({ payload }) => fn(payload || {}));
  const r = { ch, ok: false, send: (event, payload) => r.ok && ch.send({ type: 'broadcast', event, payload }) };
  room = r;
  ch.subscribe((status) => {
    r.ok = status === 'SUBSCRIBED';
    on.status?.(r.ok);
  });
  return r;
}

// ---- sound ----
let audio;
let soundOn = true;
const tone = (notes, gap = 0.1) => {
  if (!soundOn) return;
  try {
    audio ||= new AudioContext();
    notes.forEach((f, i) => {
      const o = audio.createOscillator();
      const g = audio.createGain();
      const t = audio.currentTime + i * gap;
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.2, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
      o.connect(g).connect(audio.destination);
      o.start(t);
      o.stop(t + 0.45);
    });
  } catch {}
};
const SOUND = { join: [523, 784], right: [660, 880, 1320], go: [440, 660], end: [523, 659, 784, 1047] };

// QR codes (docs/vendor/qrcode)
const qr = (text) => {
  if (!globalThis.qrcode) return h('span', {});
  const q = qrcode(0, 'M');
  q.addData(text);
  q.make();
  const n = q.getModuleCount();
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `-2 -2 ${n + 4} ${n + 4}`);
  svg.setAttribute('class', 'qr');
  svg.innerHTML = `<rect x="-2" y="-2" width="${n + 4}" height="${n + 4}" fill="#fff"/><path d="${d}" fill="#000"/>`;
  return svg;
};

// ---- countdowns: every [data-end] element counts down by itself ----
const clockText = (el) => {
  const left = Math.max(0, Number(el.dataset.end) - Date.now());
  if (el.classList.contains('p-bar')) el.firstChild.style.width = `${(100 * left) / Math.max(1, Number(el.dataset.total))}%`;
  else el.textContent = String(Math.ceil(left / 1000));
  el.classList.toggle('low', left < 5000);
};
setInterval(() => document.querySelectorAll('[data-end]').forEach(clockText), 200);
const clock = (end, total) => {
  const el = h('span', { class: 'p-clock', 'data-end': end, 'data-total': total });
  clockText(el);
  return el;
};
const bar = (end, total) => {
  const el = h('div', { class: 'p-bar', 'data-end': end, 'data-total': total }, h('i'));
  clockText(el);
  return el;
};
const confetti = () => h('div', { class: 'p-confetti', 'aria-hidden': 'true' }, Array.from({ length: 24 }, (_, i) => h('i', { style: `--x:${(i * 41) % 100}%;--d:${(i % 6) * 0.15}s;--c:${['#2563eb', '#f59e0b', '#1e3a8a', '#5eead4', '#fda4af', '#a78bfa'][i % 6]}` })));
const fmt = (n) => Number(n || 0).toLocaleString('en');
const SHAPES = ['▲', '◆', '●', '■'];
const kindName = (list, k) => list.find(([id]) => id === k)?.[1] || '';

// ---- the drawing board: a canvas that draws strokes; the drawer's one also takes a finger or a mouse ----
function makeBoard(onOps) {
  const cv = h('canvas', { class: 'p-canvas', 'aria-label': 'Drawing' });
  const wrap = h('div', { class: 'p-boardwrap' }, cv);
  let strokes = [];
  let raf = 0;
  const draw = () => {
    raf = 0;
    const dpr = window.devicePixelRatio || 1;
    const W = Math.max(1, Math.round(cv.clientWidth * dpr));
    const H = Math.round((W * K.BOARD_H) / K.BOARD_W);
    if (cv.width !== W || cv.height !== H) ((cv.width = W), (cv.height = H));
    const ctx = cv.getContext('2d');
    const k = W / K.BOARD_W;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, W, H);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const s of strokes) {
      const p = s.p;
      const w = K.PEN[s.w] * k;
      if (p.length <= 2) {
        ctx.fillStyle = K.INK[s.c];
        ctx.beginPath();
        ctx.arc(p[0] * k, p[1] * k, w / 2, 0, 2 * Math.PI);
        ctx.fill();
        continue;
      }
      ctx.strokeStyle = K.INK[s.c];
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(p[0] * k, p[1] * k);
      for (let i = 2; i < p.length - 2; i += 2) ctx.quadraticCurveTo(p[i] * k, p[i + 1] * k, ((p[i] + p[i + 2]) / 2) * k, ((p[i + 1] + p[i + 3]) / 2) * k);
      ctx.lineTo(p.at(-2) * k, p.at(-1) * k);
      ctx.stroke();
    }
  };
  const set = (list) => {
    strokes = list;
    if (!raf) raf = requestAnimationFrame(draw);
  };
  new ResizeObserver(() => set(strokes)).observe(cv);
  const board = { el: wrap, set, tool: { c: 0, w: 1 } };
  if (onOps) {
    wrap.classList.add('mine');
    let down = false;
    let last = null;
    const at = (e) => {
      const r = cv.getBoundingClientRect();
      return [Math.round(((e.clientX - r.left) / r.width) * K.BOARD_W), Math.round(((e.clientY - r.top) / r.height) * K.BOARD_H)];
    };
    cv.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      cv.setPointerCapture?.(e.pointerId);
      down = true;
      last = at(e);
      onOps([['s', board.tool.c, board.tool.w, ...last]]);
    });
    cv.addEventListener('pointermove', (e) => {
      if (!down) return;
      const pts = [];
      for (const ev of e.getCoalescedEvents?.() || [e]) {
        const p = at(ev);
        if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 4) continue;
        pts.push(...p);
        last = p;
      }
      if (pts.length) onOps([['p', ...pts]]);
    });
    const up = () => (down = false);
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
  }
  return board;
}
// strokes as steps, to send a whole drawing again (applyInk checks them on the way in)
const strokesToOps = (strokes) => [['c'], ...strokes.flatMap((s) => [['s', s.c, s.w, s.p[0], s.p[1]], ['p', ...s.p.slice(2)]])];

// ---- what the room sees (the host's page and the big screen draw the same) ----
// G: the game update; at: when it arrived here (countdowns run from it)
const turnKey = (g) => (g ? `${g.id}:${g.turn}` : '');
const ends = (G, at) => at + Math.max(0, Number(G.g?.left) || 0);
const playersOf = (G) => (Array.isArray(G.players) ? G.players : []).map((p) => ({ t: String(p?.t || ''), n: String(p?.n || '').slice(0, 30), s: Number(p?.s) || 0 })).filter((p) => p.n);

function lobbyStage(G, { qrSvg, joinText, host }) {
  const list = playersOf(G);
  const seen = (lobbyStage.seen ||= new Set());
  return h('div', { class: 'p-lobby' },
    h('div', { class: 'p-lobby-join' },
      h('div', { class: 'p-lobby-how' }, h('span', {}, 'Join at'), h('strong', {}, joinText)),
      h('div', { class: 'p-code' }, h('span', {}, 'Game code'), h('strong', {}, String(G.room || '').toUpperCase())),
      h('div', { class: 'p-lobby-qr' }, qrSvg)),
    h('div', { class: 'p-lobby-main' },
      h('div', { class: 'p-lobby-title' }, h('h1', {}, String(G.title || 'ClassCode Party').slice(0, 40)), h('span', { class: 'p-badge' }, '🎉 Party games')),
      h('div', { class: 'p-lobby-count' }, h('strong', {}, String(list.length)), ` player${list.length === 1 ? '' : 's'}`),
      list.length
        ? h('div', { class: 'p-tiles' }, list.map((p, i) => {
            const tile = h('span', { class: `p-tile t${(i % 6) + 1}${seen.has(p.t) ? '' : ' new'}` }, p.n, host?.remove && h('button', { class: 'p-x', title: `Remove ${p.n}`, onclick: () => host.remove(p.t, p.n) }, '×'));
            seen.add(p.t);
            return tile;
          }))
        : h('p', { class: 'p-lobby-empty' }, 'Waiting for players… Names pop up here as people join on their phones.'),
      host ? host.games : h('p', { class: 'p-lobby-wait' }, h('span', { class: 'p-dots' }, h('i'), h('i'), h('i')), ' Waiting for the host to pick a game')));
}

const scoreList = (G, { max = 8, mark = {}, gains = {} } = {}) => {
  const list = K.ranked(playersOf(G)).slice(0, max);
  return list.length
    ? h('ol', { class: 'p-scores' }, list.map((p) => h('li', { class: mark[p.t] || '' },
        h('span', { class: 'p-place' }, String(p.place)), h('span', { class: 'p-av' }, initial(p.n)), h('span', { class: 'p-name' }, p.n),
        gains[p.t] ? h('span', { class: 'p-gain' }, `+${fmt(gains[p.t])}`) : '', h('span', { class: 'p-pts' }, fmt(p.s)))))
    : h('p', { class: 'muted' }, 'No players yet.');
};

function podium(G, title) {
  const list = K.ranked(playersOf(G));
  const top = [list[1], list[0], list[2]];
  return h('div', { class: 'p-end' }, confetti(),
    h('h1', {}, title),
    h('div', { class: 'p-podium' }, top.map((p, i) => p ? h('div', { class: `p-step s${[2, 1, 3][i]}` },
      h('span', { class: 'p-av big' }, initial(p.n)), h('strong', {}, p.n), h('span', {}, `${fmt(p.s)} points`),
      h('div', { class: 'p-block' }, ['🥈', '🥇', '🥉'][i])) : h('div', { class: 'p-step empty' }))),
    list.length > 3 && h('ol', { class: 'p-scores rest', start: 4 }, list.slice(3, 10).map((p) => h('li', {}, h('span', { class: 'p-place' }, String(p.place)), h('span', { class: 'p-name' }, p.n), h('span', { class: 'p-pts' }, fmt(p.s))))));
}

function drawStage(G, at, board) {
  const g = G.g;
  const end = ends(G, at);
  const players = playersOf(G);
  const drawer = String(g.dn || '').slice(0, 30);
  if (g.phase === 'end') return podium(G, '🎨 Draw and guess: final scores');
  const top = h('div', { class: 'p-gtop' },
    h('span', { class: 'p-badge' }, '🎨 Draw and guess'),
    h('span', { class: 'p-turn' }, `Round ${Number(g.round) || 1} of ${Number(g.rounds) || 1} · turn ${(Number(g.turn) || 0) + 1} of ${Number(g.turns) || 1}`),
    g.phase === 'draw' && clock(end, g.total));
  if (g.phase === 'choose')
    return h('div', { class: 'p-game' }, top, h('div', { class: 'p-choosing' },
      h('span', { class: 'p-av huge' }, initial(drawer)), h('h1', {}, `${drawer} is choosing a word…`), h('p', {}, 'Get ready to guess on your phone!'), bar(end, g.total)));
  const got = new Set(Array.isArray(g.got) ? g.got : []);
  const mark = Object.fromEntries(players.map((p) => [p.t, p.t === g.drawer ? 'drawing' : got.has(p.t) ? 'got' : '']));
  const feed = (Array.isArray(g.feed) ? g.feed : []).slice(-8);
  const word = String(g.word || '');
  return h('div', { class: 'p-game' }, top,
    h('div', { class: 'p-drawgrid' },
      h('div', { class: 'p-drawmain' },
        h('div', { class: 'p-hintrow' }, h('span', { class: 'p-drawer' }, `✏️ ${drawer} is drawing`), h('span', { class: 'p-hint' }, g.phase === 'reveal' ? word.toUpperCase() : String(g.hint || '')), g.phase === 'draw' && h('span', { class: 'p-len' }, `${String(g.hint || '').replace(/\s/g, '').length} letters`)),
        h('div', { class: 'p-boardbox' }, board.el,
          g.phase === 'reveal' && h('div', { class: 'p-reveal' }, h('span', {}, 'The word was'), h('strong', {}, word), h('span', {}, got.size ? `${got.size} player${got.size === 1 ? '' : 's'} got it` : 'Nobody got it this time')))),
      h('div', { class: 'p-side' },
        h('div', { class: 'p-panel' }, h('strong', {}, '🏆 Scores'), scoreList(G, { max: 10, mark, gains: g.phase === 'reveal' ? g.gains || {} : {} })),
        h('div', { class: 'p-panel p-feed' }, h('strong', {}, '💬 Guesses'),
          feed.length ? feed.map((f) => h('div', { class: `p-msg${f.ok ? ' ok' : f.near ? ' near' : ''}` }, h('b', {}, String(f.n || '').slice(0, 30)), f.ok ? ' guessed the word! 🎉' : f.near ? ' is so close!' : `: ${String(f.g || '').slice(0, 40)}`))
            : h('p', { class: 'muted' }, 'Guesses show up here.')))));
}

const OPT_CLASS = ['o1', 'o2', 'o3', 'o4'];
function quizStage(G, at) {
  const g = G.g;
  const end = ends(G, at);
  if (g.phase === 'end') return podium(G, '🧠 Quiz race: final scores');
  const top = h('div', { class: 'p-gtop' },
    h('span', { class: 'p-badge' }, '🧠 Quiz race'),
    h('span', { class: 'p-turn' }, `Question ${(Number(g.i) || 0) + 1} of ${Number(g.n) || 1}${g.k ? ` · ${kindName(K.QUIZ_KINDS, g.k)}` : ''}`),
    g.phase === 'q' && h('span', { class: 'p-answered' }, h('strong', {}, String(Number(g.answered) || 0)), ` of ${playersOf(G).length} answered`),
    g.phase === 'q' && clock(end, g.total));
  if (g.phase === 'board')
    return h('div', { class: 'p-game' }, top, h('div', { class: 'p-board-big' }, h('h1', {}, '🏆 Leaderboard'), scoreList(G, { max: 6, gains: g.gains || {} })));
  const opts = Array.isArray(g.opts) ? g.opts.slice(0, 4).map((o) => String(o).slice(0, 80)) : [];
  const counts = Array.isArray(g.counts) ? g.counts : [];
  const total = counts.reduce((a, b) => a + (Number(b) || 0), 0) || 1;
  return h('div', { class: 'p-game' }, top,
    h('h1', { class: `p-question${g.phase === 'ready' ? ' ready' : ''}` }, String(g.q || '').slice(0, 200)),
    g.phase === 'ready'
      ? h('div', { class: 'p-ready' }, h('p', {}, 'Get ready to answer on your phone…'), bar(end, g.total))
      : h('div', { class: 'p-opts' }, opts.map((o, i) => h('div', { class: `p-opt ${OPT_CLASS[i]}${g.phase === 'reveal' ? (i === g.right ? ' right' : ' wrong') : ''}` },
          h('span', { class: 'p-shape' }, SHAPES[i]), h('span', { class: 'p-otext' }, o),
          g.phase === 'reveal' && h('span', { class: 'p-count' }, i === g.right ? '✓ ' : '', String(Number(counts[i]) || 0)),
          g.phase === 'reveal' && h('i', { class: 'p-fill', style: `width:${(100 * (Number(counts[i]) || 0)) / total}%` })))),
    g.phase === 'reveal' && h('p', { class: 'p-note' }, Number(g.correct) ? `${g.correct} player${g.correct === 1 ? '' : 's'} got it right` : 'Nobody got that one!'));
}

// ====================================================================== host ==

async function gate() {
  const me = await backend.init().catch(() => null);
  who.replaceChildren();
  if (!me) return signInView();
  who.append(`${me.displayName || me.email} · `, h('a', { href: '#', onclick: async (e) => (e.preventDefault(), await backend.signOut().catch(() => {}), gate()) }, 'Sign out'));
  if (!canHost(me)) {
    playPage();
    root.replaceChildren(h('div', { class: 'p-playwrap' }, codeBox(), h('div', { class: 'card auth p-hostcard' }, h('h2', {}, 'Hosting a party?'), h('p', { class: 'muted small' }, `Hosting party games is for ClassCode owners. You're signed in as ${me.email || me.displayName}.`), h('a', { class: 'btn wide', href: './' }, 'Go to ClassCode'))));
    return;
  }
  await host();
}

function codeBox() {
  const code = h('input', { class: 'p-bigin', placeholder: 'Game code', 'aria-label': 'Game code', maxlength: 20, autocapitalize: 'characters', autocomplete: 'off', spellcheck: 'false' });
  const err = h('p', { class: 'p-err', hidden: true }, 'A game code is 4-20 letters and numbers. Check it on the big screen.');
  return h('form', { class: 'p-joincard', onsubmit: (e) => {
    e.preventDefault();
    const c = code.value.trim();
    if (!CODE_RE.test(c)) return (err.hidden = false);
    location.href = `party?code=${encodeURIComponent(c.toUpperCase())}`;
  } },
    h('div', { class: 'p-brand' }, '🎉 ClassCode Party'),
    h('h1', {}, 'Join a game'),
    code, err,
    h('button', { class: 'btn p-go', type: 'submit' }, 'Join'),
    h('p', { class: 'p-note' }, 'No account needed. The code is on the big screen.'));
}
const playPage = () => document.body.classList.add('p-play-page');

function signInView() {
  const email = h('input', { type: 'email', placeholder: 'Email', autocomplete: 'username', required: true });
  const pass = h('input', { type: 'password', placeholder: 'Password', autocomplete: 'current-password', required: true });
  const err = h('p', { class: 'error', role: 'alert', hidden: true });
  playPage();
  root.replaceChildren(h('div', { class: 'p-playwrap' },
    codeBox(),
    h('form', { class: 'card auth p-hostcard', onsubmit: async (e) => {
      e.preventDefault();
      err.hidden = true;
      try { await backend.signIn({ email: email.value, password: pass.value }); gate(); } catch (x) { err.textContent = x.message || String(x); err.hidden = false; }
    } },
      h('h2', {}, 'Hosting a party?'),
      h('p', { class: 'muted small' }, 'ClassCode owners sign in here to open a room for draw and guess and the quiz race.'),
      email, pass, err,
      h('button', { class: 'btn primary wide', type: 'submit' }, 'Sign in'),
      h('a', { class: 'btn wide', href: './', onclick: () => { try { sessionStorage.setItem('cc-next', 'party'); } catch {} } }, config.GOOGLE_SIGN_IN ? 'Sign in with Google or another way' : 'Sign in on ClassCode'))));
}

async function host() {
  const ALL_WORDS = K.WORD_KINDS.map(([k]) => k);
  const ALL_QUIZ = K.QUIZ_KINDS.map(([k]) => k);
  const load = () => {
    try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
  };
  // players: pid -> { n: name, dh: their sealing key, t: tag }; score: pid -> points this game
  const S = { title: 'ClassCode Party', players: {}, score: {}, game: null, seq: 0, sound: true, auto: true,
    draw: { rounds: 1, secs: 80, kinds: ALL_WORDS }, quiz: { count: 10, secs: 20, kinds: ALL_QUIZ }, ...load() };
  soundOn = S.sound;
  let saveTimer = 0;
  const save = () => (clearTimeout(saveTimer), localStorage.setItem(KEY, JSON.stringify(S)));
  const saveSoon = () => (clearTimeout(saveTimer), (saveTimer = setTimeout(save, 1500)));
  if (!S.priv || !S.pub) {
    const kp = await crypto.subtle.generateKey(ECDSA, true, ['sign', 'verify']);
    S.priv = await crypto.subtle.exportKey('jwk', kp.privateKey);
    S.pub = b64(await crypto.subtle.exportKey('raw', kp.publicKey));
  }
  if (!S.dhPriv || !S.dhPub) {
    const kp = await crypto.subtle.generateKey(ECDH, true, ['deriveKey']);
    S.dhPriv = await crypto.subtle.exportKey('jwk', kp.privateKey);
    S.dhPub = b64(await crypto.subtle.exportKey('raw', kp.publicKey));
  }
  S.room ||= randId(6);
  save();
  const signKey = await crypto.subtle.importKey('jwk', S.priv, ECDSA, false, ['sign']);
  const dhKey = await crypto.subtle.importKey('jwk', S.dhPriv, ECDH, false, ['deriveKey']);
  for (const [pid, p] of Object.entries(S.players)) p.t = await tagOf(pid);
  // the host's page: controls on top, then what the room sees
  const live = h('span', { class: 'p-live' });
  const stageBox = h('div', { class: 'p-screen' });
  const bar1 = h('div', { class: 'p-controls' });
  root.replaceChildren(bar1, stageBox);
  let hostBoard = null;

  const code = () => String(S.room).toUpperCase();
  const joinUrl = () => `${location.origin}/party?code=${code()}#k=${S.pub}`;
  const screenUrl = () => `${location.origin}/party?code=${code()}&screen#k=${S.pub}`;
  const count = () => Object.keys(S.players).length;
  const nameOf = (pid) => S.players[pid]?.n || '';
  const pidOf = (tag) => Object.keys(S.players).find((p) => S.players[p].t === tag);

  // a secret (the drawer's word) sealed so only that player's phone can open it
  const seals = new Map();
  const seal = async (pid, obj) => {
    const p = S.players[pid];
    if (!p?.dh) return null;
    try {
      if (!seals.has(p.dh)) seals.set(p.dh, await crypto.subtle.deriveKey({ name: 'ECDH', public: await crypto.subtle.importKey('raw', unb64(p.dh), ECDH, false, []) }, dhKey, { name: 'AES-GCM', length: 256 }, false, ['encrypt']));
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, seals.get(p.dh), enc(JSON.stringify(obj)));
      return { t: p.t, iv: b64(iv), ct: b64(ct) };
    } catch {
      return null;
    }
  };

  // ---- the signed updates ----
  let sending = Promise.resolve();
  const signed = (event, obj) =>
    (sending = sending.then(async () => {
      if (!room?.ok) return;
      const body = JSON.stringify(obj);
      const sig = b64(await crypto.subtle.sign(SIGN, signKey, enc(body)));
      room.send(event, { body, sig, pub: S.pub });
    }).catch(() => {}));
  const publicGame = () => {
    const D = S.game;
    if (!D) return null;
    const now = Date.now();
    const left = Math.max(0, (D.until || now) - now);
    const tag = (pid) => S.players[pid]?.t || '';
    const gains = D.gains ? Object.fromEntries(Object.entries(D.gains).map(([pid, v]) => [tag(pid), v])) : {};
    if (D.kind === 'draw') {
      const drawer = D.order[D.turn % D.order.length];
      return { kind: 'draw', id: D.id, phase: D.phase, turn: D.turn, turns: D.order.length * D.rounds, round: Math.floor(D.turn / D.order.length) + 1, rounds: D.rounds,
        drawer: tag(drawer), dn: nameOf(drawer) || D.dn || '', left, total: D.total, hint: D.word ? K.hintFor(D.word, D.shown) : '',
        got: D.got.map(tag), feed: D.feed, word: ['reveal', 'end'].includes(D.phase) ? D.word : undefined, gains, inkN: D.inkN, sec: D.phase === 'choose' || D.phase === 'draw' ? D.sec : undefined };
    }
    const Q = D.qs[D.i] || {};
    const show = D.phase !== 'ready';
    const reveal = D.phase === 'reveal' || D.phase === 'board';
    const counts = [0, 0, 0, 0];
    for (const a of Object.values(D.answers)) counts[a.a] += 1;
    return { kind: 'quiz', id: D.id, phase: D.phase, i: D.i, n: D.qs.length, k: Q.k, q: Q.q, opts: show ? Q.opts : undefined, left, total: D.total,
      answered: Object.keys(D.answers).length, done: Object.keys(D.answers).map(tag), right: reveal ? Q.right : undefined, counts: D.phase === 'reveal' ? counts : undefined,
      correct: reveal ? Object.values(D.answers).filter((a) => a.a === Q.right).length : undefined, gains: reveal ? gains : {} };
  };
  const publicState = () => ({ room: S.room, seq: S.seq, title: S.title, dh: S.dhPub,
    players: Object.entries(S.players).map(([pid, p]) => ({ t: p.t, n: p.n, s: S.score[pid] || 0 })), g: publicGame() });
  let pushTimer = 0;
  const push = () => {
    if (pushTimer) return;
    pushTimer = setTimeout(() => {
      pushTimer = 0;
      S.seq += 1;
      saveSoon();
      const st = publicState();
      signed('state', st);
      paint(st);
    }, 40);
  };
  const sendInk = () => {
    const D = S.game;
    if (D?.kind !== 'draw') return;
    signed('ink', { room: S.room, k: `${D.id}:${D.turn}`, n: D.inkN, ops: strokesToOps(D.ink), full: true });
  };

  // ---- draw and guess ----
  const drawerOf = (D) => D.order[D.turn % D.order.length];
  const startDraw = () => {
    const order = K.shuffle(Object.keys(S.players));
    if (order.length < 2) return alert('Draw and guess needs at least 2 players. Join on your phone too!');
    S.score = {};
    S.game = { kind: 'draw', id: randId(4), order, rounds: S.draw.rounds, turn: -1, used: [], total: S.draw.secs * 1000, feed: [], got: [], ink: [], inkN: 0, shown: [] };
    tone(SOUND.go);
    nextTurn();
  };
  const nextTurn = async () => {
    const D = S.game;
    D.turn += 1;
    while (D.turn < D.order.length * D.rounds && !S.players[drawerOf(D)]) D.turn += 1; // the drawer left
    if (D.turn >= D.order.length * D.rounds) return finish();
    const drawer = drawerOf(D);
    Object.assign(D, { phase: 'choose', sec: null, choices: K.pickWords(3, S.draw.kinds, D.used), word: '', shown: [], got: [], feed: [], ink: [], inkN: 0, gains: null, dn: nameOf(drawer), until: Date.now() + 15000, total: 15000, last: {} });
    D.sec = await seal(drawer, { k: `${D.id}:${D.turn}`, choices: D.choices });
    save();
    push();
  };
  const pickWord = async (i) => {
    const D = S.game;
    if (D?.kind !== 'draw' || D.phase !== 'choose') return;
    D.word = D.choices[i] || D.choices[0];
    D.used.push(D.word);
    Object.assign(D, { phase: 'draw', sec: null, start: Date.now(), total: S.draw.secs * 1000, until: Date.now() + S.draw.secs * 1000 });
    D.sec = await seal(drawerOf(D), { k: `${D.id}:${D.turn}`, word: D.word });
    tone(SOUND.go);
    save();
    push();
  };
  const endTurn = () => {
    const D = S.game;
    if (D?.kind !== 'draw') return;
    if (D.phase === 'choose') return nextTurn(); // skipped before a word was picked
    if (D.phase !== 'draw') return;
    const drawer = drawerOf(D);
    const pts = K.drawerPoints(D.got.length);
    if (pts) (S.score[drawer] = (S.score[drawer] || 0) + pts), ((D.gains ||= {})[drawer] = pts);
    Object.assign(D, { phase: 'reveal', until: Date.now() + 6000, total: 6000 });
    save();
    push();
  };
  const guess = ({ pid, turn, text }) => {
    const D = S.game;
    pid = String(pid);
    if (D?.kind !== 'draw' || D.phase !== 'draw' || turn !== D.turn || !S.players[pid] || pid === drawerOf(D) || D.got.includes(pid)) return;
    const now = Date.now();
    if (now - (D.last[pid] || 0) < 400) return;
    D.last[pid] = now;
    const g = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    if (!g) return;
    if (K.isRight(g, D.word)) {
      const pts = K.guessPoints(D.until - now, D.total);
      D.got.push(pid);
      S.score[pid] = (S.score[pid] || 0) + pts;
      (D.gains ||= {})[pid] = pts;
      D.feed.push({ n: nameOf(pid), ok: 1 });
      tone(SOUND.right);
    } else D.feed.push(K.isClose(g, D.word) ? { n: nameOf(pid), near: 1 } : { n: nameOf(pid), g });
    D.feed = D.feed.slice(-12);
    const guessers = Object.keys(S.players).filter((p) => p !== drawerOf(D)).length;
    if (D.got.length >= guessers) endTurn();
    else push();
  };
  const draw = ({ pid, turn, ops }) => {
    const D = S.game;
    if (D?.kind !== 'draw' || D.phase !== 'draw' || turn !== D.turn || String(pid) !== drawerOf(D)) return;
    K.applyInk(D.ink, ops);
    D.inkN += 1;
    signed('ink', { room: S.room, k: `${D.id}:${D.turn}`, n: D.inkN, ops: Array.isArray(ops) ? ops.slice(0, 200) : [] });
    hostBoard?.set(D.ink);
  };

  // ---- quiz race ----
  const startQuiz = () => {
    if (!count()) return alert('Wait for players to join first. Join on your phone too!');
    S.score = {};
    S.game = { kind: 'quiz', id: randId(4), qs: K.pickQuestions(S.quiz.count, S.quiz.kinds), i: -1, answers: {}, secs: S.quiz.secs };
    tone(SOUND.go);
    nextQuestion();
  };
  const nextQuestion = () => {
    const D = S.game;
    D.i += 1;
    if (D.i >= D.qs.length) return finish();
    Object.assign(D, { phase: 'ready', answers: {}, gains: null, until: Date.now() + 4000, total: 4000 });
    save();
    push();
  };
  const reveal = () => {
    const D = S.game;
    const Q = D.qs[D.i];
    D.gains = {};
    for (const [pid, a] of Object.entries(D.answers)) {
      const pts = K.quizPoints(a.a === Q.right, a.ms, D.total);
      if (pts) (S.score[pid] = (S.score[pid] || 0) + pts), (D.gains[pid] = pts);
    }
    Object.assign(D, { phase: 'reveal', until: Date.now() + 6000, total: 6000 });
    tone(SOUND.right);
    save();
    push();
  };
  const answer = ({ pid, i, a }) => {
    const D = S.game;
    pid = String(pid);
    a = Math.round(Number(a));
    if (D?.kind !== 'quiz' || D.phase !== 'q' || i !== D.i || !S.players[pid] || D.answers[pid] || !(a >= 0 && a < 4)) return;
    D.answers[pid] = { a, ms: Date.now() - D.start };
    if (Object.keys(D.answers).length >= count()) reveal();
    else push();
  };

  const finish = () => {
    S.game.phase = 'end';
    S.game.until = 0;
    tone(SOUND.end);
    save();
    push();
  };
  // Skip (draw) or Next (quiz): move the game on now
  const skip = () => {
    const D = S.game;
    if (!D) return;
    if (D.kind === 'draw') return D.phase === 'reveal' ? nextTurn() : endTurn();
    if (D.phase === 'ready') return Object.assign(D, { phase: 'q', start: Date.now(), total: D.secs * 1000, until: Date.now() + D.secs * 1000 }), push();
    if (D.phase === 'q') return reveal();
    if (D.phase === 'reveal') return Object.assign(D, { phase: 'board', until: Date.now() + 5000, total: 5000 }), push();
    if (D.phase === 'board') return nextQuestion();
  };
  // the clock: timed steps happen here
  setInterval(() => {
    const D = S.game;
    if (!D || D.phase === 'end') return;
    const now = Date.now();
    if (D.kind === 'draw') {
      if (D.phase === 'choose' && now >= D.until) return pickWord(Math.floor(Math.random() * 3));
      if (D.phase === 'draw') {
        const frac = (now - D.start) / D.total;
        if (D.shown.length < (frac >= 0.75 ? 2 : frac >= 0.5 ? 1 : 0)) {
          const i = K.nextHint(D.word, D.shown);
          if (i >= 0) (D.shown.push(i), push());
          else D.shown.push(-1);
        }
        if (now >= D.until) return endTurn();
      }
      if (D.phase === 'reveal' && now >= D.until) return nextTurn();
      return;
    }
    if (D.phase === 'ready' && now >= D.until) return skip();
    if (D.phase === 'q' && now >= D.until) return reveal();
    if (S.auto && (D.phase === 'reveal' || D.phase === 'board') && now >= D.until) return skip();
  }, 250);
  setInterval(() => room?.ok && push(), 5000); // now and then, for anyone who missed an update

  // ---- players ----
  let syncAt = 0;
  joinRoom(S.room, {
    status: (ok) => ((live.textContent = ok ? `🟢 Live · ${count()} player${count() === 1 ? '' : 's'}` : config.SUPABASE_URL ? '🔴 Not live' : ''), ok && push()),
    hello: () => push(),
    sync: () => {
      if (Date.now() - syncAt < 500) return;
      syncAt = Date.now();
      sendInk();
    },
    join: async ({ pid, name, dh }) => {
      pid = String(pid);
      if (!/^[a-z2-9]{16}$/.test(pid) || !KEY_RE.test(String(dh || ''))) return;
      let n = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 24);
      if (!n || (!S.players[pid] && count() >= MAX_PLAYERS)) return;
      // like Blooket, a refresh is a new player: two players with one name get a number (Tonkla 2)
      const taken = (x) => Object.entries(S.players).some(([p, v]) => p !== pid && v.n.toLowerCase() === x.toLowerCase());
      for (let i = 2; taken(n) && i < 100; i++) n = `${String(name).replace(/\s+/g, ' ').trim().slice(0, 21)} ${i}`;
      const fresh = !S.players[pid];
      S.players[pid] = { n, dh, t: await tagOf(pid) };
      save();
      if (fresh) tone(SOUND.join);
      live.textContent = `🟢 Live · ${count()} player${count() === 1 ? '' : 's'}`;
      push();
    },
    pick: ({ pid, turn, i }) => {
      const D = S.game;
      if (D?.kind === 'draw' && D.phase === 'choose' && turn === D.turn && String(pid) === drawerOf(D)) pickWord(Math.round(Number(i)) || 0);
    },
    guess,
    draw,
    ans: answer,
  });

  // ---- the host's controls ----
  const copy = (text, done) => (e) => { e.preventDefault(); navigator.clipboard?.writeText(text).then(() => (e.target.textContent = done), () => {}); };
  const setCode = () => {
    const c = (prompt('Game code for players to type (4-20 letters and numbers).', code()) || '').trim();
    if (!c || c.toLowerCase() === S.room) return;
    if (!CODE_RE.test(c)) return alert('A game code is 4-20 letters and numbers, e.g. TONKLA16.');
    newRoom(c.toLowerCase());
  };
  const newRoom = (id) => {
    S.room = id;
    S.players = {};
    S.score = {};
    S.game = null;
    save();
    location.reload();
  };
  const choice = (label, value, options, set) => h('label', { class: 'p-set' }, label,
    h('select', { onchange: (e) => (set(Number(e.target.value)), save()) }, options.map(([v, t]) => h('option', { value: v, selected: v === value }, t))));
  const kinds = (list, picked, set) => h('div', { class: 'p-kinds' }, list.map(([k, name]) => h('label', { class: `p-kind${picked.includes(k) ? ' on' : ''}` },
    h('input', { type: 'checkbox', checked: picked.includes(k), onchange: (e) => {
      const next = e.target.checked ? [...picked, k] : picked.filter((x) => x !== k);
      if (!next.length) return (e.target.checked = true);
      set(next);
      save();
      gamesEl = null;
      paint(publicState());
    } }), name)));
  let gamesEl = null;
  const games = () => h('div', { class: 'p-games' },
    h('div', { class: 'p-gamecard g-draw' },
      h('div', { class: 'p-gicon' }, '🎨'), h('h2', {}, 'Draw and guess'),
      h('p', {}, 'Take turns drawing a word on your phone while everyone races to guess it. Faster guesses score more.'),
      h('div', { class: 'p-sets' },
        choice('Rounds', S.draw.rounds, [[1, '1 round'], [2, '2 rounds'], [3, '3 rounds']], (v) => (S.draw.rounds = v)),
        choice('Time to draw', S.draw.secs, [[60, '60 s'], [80, '80 s'], [100, '100 s']], (v) => (S.draw.secs = v))),
      kinds(K.WORD_KINDS, S.draw.kinds, (v) => (S.draw.kinds = v)),
      h('button', { class: 'btn p-play', onclick: startDraw }, '▶ Play draw and guess')),
    h('div', { class: 'p-gamecard g-quiz' },
      h('div', { class: 'p-gicon' }, '🧠'), h('h2', {}, 'Quiz race'),
      h('p', {}, 'Questions on the big screen, answers on your phone. A right answer scores 500, plus up to 500 more for speed.'),
      h('div', { class: 'p-sets' },
        choice('Questions', S.quiz.count, [[10, '10'], [15, '15'], [20, '20']], (v) => (S.quiz.count = v)),
        choice('Time each', S.quiz.secs, [[15, '15 s'], [20, '20 s'], [30, '30 s']], (v) => (S.quiz.secs = v))),
      kinds(K.QUIZ_KINDS, S.quiz.kinds, (v) => (S.quiz.kinds = v)),
      h('button', { class: 'btn p-play', onclick: startQuiz }, '▶ Play quiz race')),
    h('p', { class: 'p-tip' }, '📱 Playing too? Join on your phone with the code. This page and the big screen never show the word or the answer.'));
  const remove = (tag, name) => {
    const pid = pidOf(tag);
    if (!pid || !confirm(`Remove ${name} from the room?`)) return;
    delete S.players[pid];
    delete S.score[pid];
    save();
    push();
  };
  const paintControls = () => {
    const D = S.game;
    const links = [
      h('button', { class: 'btn small', onclick: () => window.open(screenUrl(), 'cc-party-screen') }, '📺 Open big screen'),
      h('a', { class: 'btn small', href: screenUrl(), onclick: copy(screenUrl(), '✅ Copied: open it on the TV') }, '🔗 Copy big-screen link'),
    ];
    const sound = h('label', { class: 'p-tick' }, h('input', { type: 'checkbox', checked: S.sound, onchange: (e) => ((S.sound = soundOn = e.target.checked), save()) }), ' 🔔 Sound');
    if (!D) {
      bar1.replaceChildren(h('strong', { class: 'p-ctitle' }, '🎉 Party games'), live, ...links,
        h('a', { class: 'btn small', href: joinUrl(), onclick: copy(joinUrl(), '✅ Join link copied') }, '🔗 Copy join link'),
        h('button', { class: 'btn small', onclick: setCode }, '✏️ Set code'),
        h('button', { class: 'btn small', onclick: () => confirm('Make a new game code? Everyone joins again with the new code.') && newRoom(randId(6)) }, '🎲 New code'),
        h('button', { class: 'btn small', onclick: () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()) }, '⛶ Full screen'), sound);
      return;
    }
    const back = h('button', { class: 'btn small', onclick: () => ((S.game = null), save(), push()) }, '⬅ Back to the lobby');
    if (D.phase === 'end') {
      bar1.replaceChildren(h('strong', { class: 'p-ctitle' }, D.kind === 'draw' ? '🎨 Draw and guess' : '🧠 Quiz race'), live,
        h('button', { class: 'btn primary', onclick: D.kind === 'draw' ? startDraw : startQuiz }, '🔁 Play again'), back, ...links, sound);
      return;
    }
    const quiz = D.kind === 'quiz';
    bar1.replaceChildren(h('strong', { class: 'p-ctitle' }, quiz ? '🧠 Quiz race' : '🎨 Draw and guess'), live,
      h('button', { class: 'btn primary', onclick: skip, title: quiz ? 'Move on now' : 'End this turn now' }, quiz ? (D.phase === 'q' ? '⏩ Show the answer' : '▶ Next') : D.phase === 'reveal' ? '▶ Next turn' : '⏭ Skip this turn'),
      quiz ? h('label', { class: 'p-tick' }, h('input', { type: 'checkbox', checked: S.auto, onchange: (e) => ((S.auto = e.target.checked), save()) }), ' Move on by itself') : '',
      h('button', { class: 'btn small danger', onclick: () => confirm('End this game now and show the final scores?') && finish() }, '🏁 End game'),
      ...links, sound);
  };
  let lastKey = '';
  function paint(st) {
    const key = `${st.g?.kind}:${st.g?.phase}:${st.g?.turn ?? st.g?.i}`;
    if (key !== lastKey) paintControls();
    lastKey = key;
    stageBox.classList.toggle('lobby', !st.g);
    if (!st.g) return stageBox.replaceChildren(lobbyStage(st, { qrSvg: config.SUPABASE_URL ? qr(joinUrl()) : h('p', {}, 'Playing on phones needs the ClassCode server.'), joinText: 'classcode.net/party', host: { games: (gamesEl ||= games()), remove } }));
    if (st.g.kind === 'draw') {
      if (!hostBoard || hostBoard.k !== turnKey(st.g)) ((hostBoard = makeBoard()), (hostBoard.k = turnKey(st.g)));
      hostBoard.set(S.game.ink);
      return stageBox.replaceChildren(drawStage(st, Date.now(), hostBoard));
    }
    stageBox.replaceChildren(quizStage(st, Date.now()));
  }
  paint(publicState());
}

// ============================================================ big screen ==
// No sign-in and no controls: it follows the room over the live channel. Like a phone, it only
// believes updates signed by the host.

function follow({ onState, onInk, onStatus }) {
  const PIN = `classcode_party_key_${joining.room}`;
  let pinned = joining.key || localStorage.getItem(PIN) || '';
  let verifyKey = null;
  const useKey = async (k) => {
    try {
      verifyKey = await crypto.subtle.importKey('raw', unb64(k), ECDSA, false, ['verify']);
      pinned = k;
      localStorage.setItem(PIN, k);
    } catch {
      verifyKey = null;
    }
  };
  const ready = pinned ? useKey(pinned) : Promise.resolve();
  const check = async ({ body, sig, pub }) => {
    await ready;
    if (typeof body !== 'string' || typeof sig !== 'string' || body.length > 300000) return null;
    if (!verifyKey && typeof pub === 'string' && KEY_RE.test(pub)) await useKey(pub); // typed code: trust the first host
    if (!verifyKey || !(await crypto.subtle.verify(SIGN, verifyKey, unb64(sig), enc(body)))) return null;
    const m = JSON.parse(body);
    return m?.room === joining.room ? m : null;
  };
  let lastSeq = 0;
  // the drawing so far: the host sends each step numbered; a gap asks for the whole drawing again
  const ink = { k: '', n: 0, strokes: [] };
  let asked = 0;
  const askInk = () => Date.now() - asked > 1500 && ((asked = Date.now()), room?.send('sync', {}));
  const F = { G: null, at: 0, ink, key: () => pinned };
  joinRoom(joining.room, {
    status: (ok) => (onStatus?.(ok), ok && room.send('hello', {})),
    state: async (p) => {
      try {
        const G = await check(p);
        if (!G || !(G.seq > lastSeq)) return;
        lastSeq = G.seq;
        F.G = G;
        F.at = Date.now();
        const g = G.g;
        const k = turnKey(g);
        if (g?.kind === 'draw' && k !== ink.k) Object.assign(ink, { k, n: 0, strokes: [] });
        if (g?.kind === 'draw' && g.phase !== 'choose' && Number(g.inkN) > ink.n) setTimeout(() => turnKey(F.G?.g) === k && Number(F.G.g.inkN) > ink.n && askInk(), 900);
        onState(F);
      } catch {}
    },
    ink: async (p) => {
      try {
        const m = await check(p);
        if (!m || m.k !== ink.k) return;
        if (m.full) {
          ink.strokes = K.applyInk([], m.ops);
          ink.n = Number(m.n) || 0;
        } else if (m.n === ink.n + 1) {
          K.applyInk(ink.strokes, m.ops);
          ink.n = m.n;
        } else if (m.n > ink.n + 1) return askInk();
        else return;
        onInk?.(F);
      } catch {}
    },
  });
  return F;
}

function screenView() {
  document.body.classList.add('p-screen-page');
  document.title = `Party ${joining.room.toUpperCase()} · big screen`;
  const view = h('div', { class: 'p-screen' });
  root.replaceChildren(view, h('button', { class: 'btn small p-fs', onclick: () => document.documentElement.requestFullscreen?.() }, '⛶ Full screen'));
  const code = joining.room.toUpperCase();
  let board = null;
  const wait = (text) => view.replaceChildren(h('div', { class: 'p-screen-wait' }, h('div', { class: 'p-joincard' },
    h('div', { class: 'p-brand' }, '🎉 ClassCode Party'), h('div', { class: 'p-code' }, h('span', {}, 'Game code'), h('strong', {}, code)),
    h('span', { class: 'p-dots' }, h('i'), h('i'), h('i')), h('p', { class: 'p-note' }, text))));
  wait(config.SUPABASE_URL ? 'Waiting for the host… This screen fills in by itself when the room opens on classcode.net/party.' : 'The big screen needs the ClassCode server.');
  const F = follow({
    onState: ({ G, at }) => {
      view.classList.toggle('lobby', !G.g);
      if (!G.g) return view.replaceChildren(lobbyStage(G, { qrSvg: qr(`${location.origin}/party?code=${code}#k=${F.key()}`), joinText: 'classcode.net/party' }));
      if (G.g.kind === 'draw') {
        if (!board || board.k !== turnKey(G.g)) ((board = makeBoard()), (board.k = turnKey(G.g)));
        board.set(F.ink.strokes);
        return view.replaceChildren(drawStage(G, at, board));
      }
      view.replaceChildren(quizStage(G, at));
    },
    onInk: () => board?.set(F.ink.strokes),
  });
}

// ================================================================ players ==
// No account, like Blooket: each time the page opens (a refresh too) the player is new: a fresh
// random id, the name they type, and a fresh key the host uses to seal their word when they draw.

async function playerView() {
  who.replaceChildren();
  playPage();
  document.title = `Party ${joining.room.toUpperCase()} · ClassCode`;
  if (!config.SUPABASE_URL) return root.replaceChildren(h('div', { class: 'p-playcol' }, h('div', { class: 'p-joincard' }, h('h1', {}, '🎉 Party'), h('p', {}, 'Playing needs the ClassCode server.'))));
  const kp = await crypto.subtle.generateKey(ECDH, false, ['deriveKey']);
  const mine = { pid: randId(16), name: '', dh: b64(await crypto.subtle.exportKey('raw', kp.publicKey)), secret: null };
  const myTag = await tagOf(mine.pid);
  const status = h('p', { class: 'p-status' }, 'Connecting…');
  const body = h('div', {});
  root.replaceChildren(h('div', { class: 'p-playcol' }, status, body));
  let joinedAt = 0;
  const join = () => mine.name && Date.now() - joinedAt > 2500 && ((joinedAt = Date.now()), room?.send('join', { pid: mine.pid, name: mine.name, dh: mine.dh }));
  const code = joining.room.toUpperCase();
  // show a view, without taking it off the page when it's already there (so typing isn't interrupted)
  const show = (view) => (body.firstChild !== view || body.childNodes.length !== 1) && body.replaceChildren(view);

  // the drawer's words, opened with this phone's key
  let openKey = null;
  const opened = new Map();
  const unseal = async (sec, hostDh) => {
    if (!sec || sec.t !== myTag || !KEY_RE.test(String(hostDh || ''))) return null;
    if (opened.has(sec.iv)) return opened.get(sec.iv);
    try {
      openKey ||= await crypto.subtle.deriveKey({ name: 'ECDH', public: await crypto.subtle.importKey('raw', unb64(hostDh), ECDH, false, []) }, kp.privateKey, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
      const out = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(sec.iv) }, openKey, unb64(sec.ct))));
      opened.set(sec.iv, out);
      return out;
    } catch {
      return null;
    }
  };

  // this phone's own drawing when it's their turn: drawn here at once, sent to the host in small batches
  const myInk = { k: '', turn: -1, strokes: [], out: [] };
  let flushTimer = 0;
  const sendOps = (ops) => {
    K.applyInk(myInk.strokes, ops);
    dv?.board.set(myInk.strokes);
    for (const op of ops) {
      const last = myInk.out.at(-1);
      if (op[0] === 'p' && last?.[0] === 'p') last.push(...op.slice(1));
      else myInk.out.push(op);
    }
    flushTimer ||= setTimeout(() => {
      flushTimer = 0;
      if (myInk.out.length) room?.send('draw', { pid: mine.pid, turn: myInk.turn, ops: myInk.out.splice(0) });
    }, 120);
  };
  let dv = null; // the drawer's view this turn
  let gv = null; // the guessers' view this turn
  let lastKey = '';
  const answered = new Map(); // game:question -> my option
  let lost = false;
  setTimeout(() => !F.G && ((lost = true), paint()), 9000);

  const header = (G) => {
    const me = playersOf(G).find((p) => p.t === myTag);
    return h('div', { class: 'p-ptop' }, h('span', { class: 'p-me' }, h('span', { class: 'p-av' }, initial(me?.n || mine.name)), me?.n || mine.name), h('span', { class: 'p-chip' }, `${fmt(me?.s)} points`));
  };
  const myPlace = (G) => K.ranked(playersOf(G)).find((p) => p.t === myTag);
  const card = (...kids) => h('div', { class: 'p-joincard' }, ...kids);
  const msg = (f) => h('div', { class: `p-msg${f.ok ? ' ok' : f.near ? ' near' : ''}` }, h('b', {}, String(f.n || '').slice(0, 30)), f.ok ? ' got it! 🎉' : f.near ? ' is so close!' : `: ${String(f.g || '').slice(0, 40)}`);

  let nameEl = null;
  const nameForm = () => {
    const name = h('input', { class: 'p-bigin p-namein', maxlength: 24, placeholder: 'Your name', required: true, autocomplete: 'nickname', 'aria-label': 'Your name' });
    setTimeout(() => name.focus(), 50);
    return h('form', { class: 'p-joincard', onsubmit: (e) => {
      e.preventDefault();
      mine.name = name.value.replace(/\s+/g, ' ').trim().slice(0, 24);
      if (!mine.name) return;
      join();
      paint();
    } },
      h('div', { class: 'p-brand' }, '🎉 ClassCode Party'), h('div', { class: 'p-chip' }, `Game ${code}`),
      h('h1', {}, 'What’s your name?'), name,
      h('button', { class: 'btn p-go', type: 'submit' }, 'Join game'),
      h('p', { class: 'p-note' }, 'No account needed.'));
  };

  // ✏️ my turn to draw: the word, the board and the tools
  const drawerView = (G, at) => {
    const g = G.g;
    const k = turnKey(g);
    if (myInk.k !== k) Object.assign(myInk, { k, turn: g.turn, strokes: [], out: [] });
    if (!dv || dv.k !== k) {
      dv = { k, board: makeBoard(sendOps), head: h('div'), word: h('div', { class: 'p-word' }), tools: h('div', { class: 'p-tools' }) };
      dv.board.set(myInk.strokes);
      dv.el = h('div', { class: 'p-playcard p-drawcard' }, dv.head, dv.word, dv.board.el, dv.tools, h('p', { class: 'p-note' }, 'Draw with your finger. No letters or numbers!'));
      paintTools();
    }
    dv.head.replaceChildren(header(G));
    dv.word.replaceChildren(h('span', {}, 'Draw'), h('strong', {}, mine.secret?.word || '…'), clock(ends(G, at), g.total));
    return dv.el;
  };
  const paintTools = () => {
    const t = dv.board.tool;
    const pick = (c, w) => () => ((t.c = c), (t.w = w), paintTools());
    dv.tools.replaceChildren(
      ...K.INK.slice(0, 8).map((c, i) => h('button', { class: `p-sw${t.c === i ? ' on' : ''}`, style: `--sw:${c}`, 'aria-label': `Colour ${i + 1}`, onclick: pick(i, t.w === 3 ? 1 : t.w) })),
      h('button', { class: `p-tool${t.c === 8 ? ' on' : ''}`, title: 'Rubber', 'aria-label': 'Rubber', onclick: pick(8, 3) }, '🧽'),
      ...[0, 1, 2].map((w) => h('button', { class: `p-size${t.w === w ? ' on' : ''}`, 'aria-label': `Pen size ${w + 1}`, onclick: pick(t.c === 8 ? 0 : t.c, w) }, h('i', { style: `width:${6 + w * 6}px;height:${6 + w * 6}px` }))),
      h('button', { class: 'p-tool', title: 'Undo', 'aria-label': 'Undo', onclick: () => sendOps([['u']]) }, '↶'),
      h('button', { class: 'p-tool', title: 'Clear', 'aria-label': 'Clear', onclick: () => confirm('Clear your drawing?') && sendOps([['c']]) }, '🗑'));
  };

  // 🤔 guessing (and everyone, once the word is out)
  const guessView = (G, at) => {
    const g = G.g;
    const k = turnKey(g);
    const iDraw = g.drawer === myTag;
    if (!gv || gv.k !== k) {
      const input = h('input', { class: 'p-bigin p-namein', maxlength: 40, placeholder: 'Type your guess', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Your guess' });
      gv = { k, board: makeBoard(), head: h('div'), top: h('div'), mid: h('div'), feed: h('div', { class: 'p-minifeed' }) };
      gv.form = h('form', { class: 'p-guess', onsubmit: (e) => {
        e.preventDefault();
        const text = input.value.trim();
        if (text) room?.send('guess', { pid: mine.pid, turn: g.turn, text });
        input.value = '';
        input.focus();
      } }, input, h('button', { class: 'btn p-go', type: 'submit' }, 'Guess'));
      gv.el = h('div', { class: 'p-playcard' }, gv.head, gv.top, gv.board.el, gv.mid, gv.feed);
    }
    gv.board.set(iDraw ? myInk.strokes : F.ink.strokes);
    const got = (g.got || []).includes(myTag);
    const gain = (g.gains || {})[myTag];
    gv.head.replaceChildren(header(G));
    gv.top.replaceChildren(g.phase === 'reveal'
      ? h('div', { class: `p-result${gain ? ' good' : ''}` }, gain ? confetti() : '', h('span', {}, 'The word was'), h('strong', {}, String(g.word || '')), h('span', {}, gain ? `+${fmt(gain)} points${iDraw ? ' for your drawing' : ''} 🎉` : iDraw ? 'Nobody guessed it this time' : 'No points this turn'))
      : h('div', { class: 'p-word' }, h('span', {}, `${String(g.dn).slice(0, 30)} is drawing`), h('strong', { class: 'p-hint' }, String(g.hint || '')), clock(ends(G, at), g.total)));
    const mid = g.phase !== 'draw' || iDraw ? null : got ? h('div', { class: 'p-result good' }, h('strong', {}, '✅ You got it!'), gain ? h('span', {}, `+${fmt(gain)} points`) : '') : gv.form;
    if (gv.mid.firstChild !== mid) gv.mid.replaceChildren(...(mid ? [mid] : []));
    gv.feed.replaceChildren(...(g.phase === 'draw' ? (Array.isArray(g.feed) ? g.feed : []).slice(-3).map(msg) : []));
    return gv.el;
  };

  const drawPhone = (G, at) => {
    const g = G.g;
    const iDraw = g.drawer === myTag;
    const secret = mine.secret?.k === turnKey(g) ? mine.secret : null;
    if (g.phase === 'choose') {
      const end = ends(G, at);
      if (!iDraw) return card(h('span', { class: 'p-av huge' }, initial(g.dn)), h('h1', {}, `${String(g.dn).slice(0, 30)} is choosing a word…`), h('p', { class: 'p-note' }, 'Get ready to guess!'), bar(end, g.total));
      const choices = secret?.choices || [];
      return card(h('div', { class: 'p-brand' }, '✏️ Your turn to draw!'), h('h1', {}, 'Pick a word to draw'),
        choices.length ? h('div', { class: 'p-choices' }, choices.map((w, i) => h('button', { class: 'btn p-go', onclick: (e) => (room?.send('pick', { pid: mine.pid, turn: g.turn, i }), (e.target.textContent = `✅ ${w}`)) }, w)))
          : h('p', { class: 'p-note' }, 'Getting your words…'), bar(end, g.total), h('p', { class: 'p-note' }, 'Only you can see these.'));
    }
    if (g.phase === 'draw' && iDraw) return drawerView(G, at);
    return guessView(G, at);
  };

  const quizPhone = (G, at) => {
    const g = G.g;
    const end = ends(G, at);
    const place = myPlace(G);
    const qk = `${g.id}:${g.i}`;
    const mineA = answered.get(qk);
    const q = h('p', { class: 'p-pq' }, String(g.q || '').slice(0, 200));
    const head = h('div', { class: 'p-chip' }, `Question ${(Number(g.i) || 0) + 1} of ${Number(g.n) || 1}`);
    if (g.phase === 'ready') return card(head, h('h1', { class: 'p-qbig' }, String(g.q || '').slice(0, 200)), h('p', { class: 'p-note' }, 'Get ready…'), bar(end, g.total));
    const opts = Array.isArray(g.opts) ? g.opts.slice(0, 4).map((o) => String(o).slice(0, 80)) : [];
    const done = mineA != null || (g.done || []).includes(myTag);
    if (g.phase === 'q') {
      if (done) return card(head, q, h('div', { class: `p-locked ${OPT_CLASS[mineA] || ''}` }, h('span', { class: 'p-shape' }, SHAPES[mineA] || '✓'), h('strong', {}, 'Locked in!'), h('span', {}, opts[mineA] || '')), h('p', { class: 'p-note' }, 'Waiting for everyone…'), clock(end, g.total));
      return h('div', { class: 'p-playcard p-quizcard' }, header(G), h('div', { class: 'p-qrow' }, head, clock(end, g.total)), q,
        h('div', { class: 'p-answers' }, opts.map((o, i) => h('button', { class: `p-ans ${OPT_CLASS[i]}`, onclick: () => {
          answered.set(qk, i);
          room?.send('ans', { pid: mine.pid, i: g.i, a: i });
          paint(true);
        } }, h('span', { class: 'p-shape' }, SHAPES[i]), h('span', {}, o)))));
    }
    const gain = (g.gains || {})[myTag];
    const right = Number(g.right);
    const rank = place ? h('p', { class: 'p-rank' }, `You’re ${K.placeName(place.place)} with ${fmt(place.s)} points`) : '';
    if (g.phase === 'reveal')
      return card(head, !done ? h('div', { class: 'p-result' }, h('strong', {}, '⏰ Time’s up'), h('span', {}, `The answer: ${opts[right] || ''}`))
        : gain ? h('div', { class: 'p-result good' }, confetti(), h('strong', {}, '✅ Correct!'), h('span', {}, `+${fmt(gain)} points`))
        : h('div', { class: 'p-result bad' }, h('strong', {}, '❌ Not this time'), h('span', {}, `The answer: ${opts[right] || ''}`)), rank);
    return card(head, h('h1', {}, '🏆 Leaderboard'), rank, scoreList(G, { max: 5 }));
  };

  // the views that don't hold a text box are drawn again only when something they show has changed
  const paint = (force) => {
    const G = F.G;
    if (!mine.name) return show((nameEl ||= nameForm()));
    const me = playersOf(G || {}).find((p) => p.t === myTag);
    if (!G || !me) {
      return show(card(h('div', { class: 'p-brand' }, '🎉 ClassCode Party'), h('div', { class: 'p-chip' }, `Game ${code}`), h('h1', {}, `Hi ${mine.name}!`),
        lost && !G ? [h('p', { class: 'p-err' }, `We can’t find game ${code} right now.`), h('p', { class: 'p-note' }, 'Check the code on the big screen. If it’s right, keep this page open: you join as soon as the host opens the room.'), h('a', { class: 'btn wide', href: 'party' }, 'Type another code')]
          : [h('span', { class: 'p-dots' }, h('i'), h('i'), h('i')), h('p', { class: 'p-note' }, 'Joining the game…')]));
    }
    const g = G.g;
    if (g?.kind === 'draw' && (g.phase === 'draw' || g.phase === 'reveal')) return show(drawPhone(G, F.at));
    const key = JSON.stringify([g?.kind, g?.id, g?.phase, g?.i, g?.turn, g?.done?.includes(myTag), me.s, playersOf(G).length, mine.secret?.k, g?.phase === 'board' || g?.phase === 'end' ? G.players : 0]);
    if (key === lastKey && !force) return;
    lastKey = key;
    if (!g) {
      const n = playersOf(G).length;
      return show(card(h('div', { class: 'p-brand' }, '🎉 ClassCode Party'), h('div', { class: 'p-chip' }, `Game ${code}`),
        h('div', { class: 'p-av huge float' }, initial(me.n)), h('h1', {}, `You’re in, ${me.n}!`),
        h('span', { class: 'p-dots' }, h('i'), h('i'), h('i')), h('p', { class: 'p-note' }, 'Waiting for the host to pick a game. Keep this page open.'),
        h('div', { class: 'p-waitcount' }, h('strong', {}, String(n)), ` player${n === 1 ? '' : 's'} in the room`)));
    }
    if (g.phase === 'end') {
      const place = myPlace(G);
      return show(h('div', { class: 'p-playcard' }, podium(G, g.kind === 'draw' ? '🎨 Final scores' : '🧠 Final scores'), place && h('p', { class: 'p-rank' }, `You came ${K.placeName(place.place)} with ${fmt(place.s)} points!`), h('p', { class: 'p-note' }, 'The host can start another game. Keep this page open.')));
    }
    show(g.kind === 'draw' ? drawPhone(G, F.at) : quizPhone(G, F.at));
  };

  const F = follow({
    onStatus: (ok) => {
      status.textContent = ok ? '🟢 Live' : 'Not connected: check the internet.';
      if (ok) ((joinedAt = 0), join());
    },
    onState: async (F2) => {
      const g = F2.G.g;
      if (g?.kind === 'draw' && g.sec) {
        const s = await unseal(g.sec, F2.G.dh);
        if (s?.k === turnKey(g)) mine.secret = s;
      }
      // the host has no record of this player (a new code, or removed): join again
      if (mine.name && !playersOf(F2.G).some((p) => p.t === myTag)) join();
      paint();
    },
    onInk: () => gv?.board.set(F.ink.strokes),
  });
  paint();
}

if (screenMode) screenView();
else if (joining) playerView();
else gate();
