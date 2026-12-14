// 🎱 classcode.net/bingo: a number bingo game. The owner signs in, makes cards and calls the
// numbers; players need no account. GitHub Pages serves bingo.html at /bingo.
//
// Players join by scanning a QR code: the one on the caller's screen (play online: they get a
// card on their own device) or the one printed on a card (play onsite: it links that card to
// their name). Both open bingo#j=<room>&k=<key>[&c=<card>].
//
// How it stays safe with no database: the game, names and wins are kept in the caller's
// browser (localStorage). Caller and players talk over a Supabase Realtime broadcast channel
// (nothing is stored on the server) named from a random room code. Only the caller can call
// numbers: it signs every game update with a private key that never leaves its browser, and
// players' devices check the signature with the public key from the QR code, so a message from
// anyone else is ignored. Players can only send their name, which card they hold, and "BINGO".
// Pure parts are in bingo-kit.js (tested).

import { backend } from './backend.js';
import * as config from '../config.js';
import { applyBrand } from './brand.js';
import { LETTERS, MAX, letterFor, callName, drawNext, checkCard, makeCards, cardWins, leaderboard, cardProgress, standings, standingText } from './bingo-kit.js';
import { press } from './keys.js';

const root = document.getElementById('bingo');
const who = document.getElementById('who');
const KEY = 'classcode_bingo';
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
// Like replaceChildren, but skips false and null, so `cond && h(...)` never shows the word "false".
const put = (el, ...kids) => el.replaceChildren(...kids.flat().filter((c) => c != null && c !== false));
const newCode = () => 1000 + Math.floor(Math.random() * 99000);
const randId = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const ECDSA = { name: 'ECDSA', namedCurve: 'P-256' };
const SIGN = { name: 'ECDSA', hash: 'SHA-256' };
const MAX_CARDS = 500;
// game updates list players by a tag made from their id, so no one can copy another player's id
const tags = new Map();
const tagOf = async (pid) => {
  if (!tags.has(pid)) tags.set(pid, b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`classcode-bingo:${pid}`))).slice(0, 16));
  return tags.get(pid);
};

// a player's QR code: #j=<room>&k=<public key>[&c=<printed card>]
const link = new URLSearchParams(location.hash.slice(1));
// a game code players can also type: classcode.net/bingo?code=XXXX (QR codes add the caller's key and a printed card)
const CODE_RE = /^[a-z0-9]{4,20}$/i;
const typed = new URLSearchParams(location.search).get('code') || link.get('j') || '';
const joining = CODE_RE.test(typed) ? { room: typed.toLowerCase(), key: /^[\w-]{80,100}$/.test(link.get('k') || '') ? link.get('k') : '', card: Math.round(Number(link.get('c'))) || 0 } : null;
// the room's big screen, opened on the TV with no sign-in: classcode.net/bingo?code=XXXX&screen
const screenMode = !!joining && new URLSearchParams(location.search).has('screen');
// who may run a game (make cards, call numbers): owners for now. Add roles here to widen it.
const HOST_ROLES = ['owner'];
const canHost = (u) => HOST_ROLES.includes(u?.role);

applyBrand();

// ---- live channel (Realtime broadcast; nothing stored) ----
let rt = null;
let room = null;
function joinRoom(code, on) {
  if (!config.SUPABASE_URL || !window.supabase || !crypto.subtle) return null;
  rt ||= supabase.createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false, storageKey: 'cc-bingo-live' }, realtime: { vsn: '1.0.0' } });
  if (room) rt.removeChannel(room.ch);
  const ch = rt.channel(`bingo:${code}`, { config: { broadcast: { self: false, ack: false } } });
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
let sayOn = true;
const ding = () => {
  if (!soundOn) return;
  try {
    audio ||= new AudioContext();
    [660, 990].forEach((f, i) => {
      const o = audio.createOscillator();
      const g = audio.createGain();
      const t = audio.currentTime + i * 0.12;
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      o.connect(g).connect(audio.destination);
      o.start(t);
      o.stop(t + 0.55);
    });
  } catch {}
};
const say = (text) => {
  if (!sayOn || !window.speechSynthesis) return;
  speechSynthesis.cancel();
  setTimeout(() => speechSynthesis.speak(new SpeechSynthesisUtterance(text)), soundOn ? 450 : 0);
};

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

// a card as a table; called numbers are shaded, tapped ones (player's own dabs) ringed
function cardTable(card, called = [], dabs = null, onDab = null) {
  return h('table', {},
    h('tr', {}, [...LETTERS].map((L) => h('th', {}, L))),
    [0, 1, 2, 3, 4].map((r) => h('tr', {}, card.map((col) => {
      const n = col[r];
      if (n === 0) return h('td', { class: 'free' }, 'FREE');
      return h('td', { class: `${called.includes(n) ? 'hit' : ''}${dabs?.has(n) ? ' dab' : ''}`.trim() || null, onclick: onDab ? () => onDab(n) : null, ...(onDab ? press(`n${n}`, `${letterFor(n)} ${n}`) : {}) }, String(n));
    }))));
}

if (screenMode) screenView();
else if (joining) playerView();
else gate();

// =============================================================== owner side ==

async function gate() {
  const me = await backend.init().catch(() => null);
  who.replaceChildren();
  if (!me) return signInView();
  who.append(`${me.displayName || me.email} · `, h('a', { href: '#', onclick: async (e) => (e.preventDefault(), await backend.signOut().catch(() => {}), gate()) }, 'Sign out'));
  if (!canHost(me)) {
    playPage();
    root.replaceChildren(h('div', { class: 'b-playwrap' }, codeBox(), h('div', { class: 'card auth b-hostcard' }, h('h2', {}, 'Hosting a game?'), h('p', { class: 'muted small' }, `Running a bingo game is for ClassCode owners. You're signed in as ${me.email || me.displayName}.`), h('a', { class: 'btn wide', href: './' }, 'Go to ClassCode'))));
    return;
  }
  await ensureRoom();
  app();
  host();
  addEventListener('storage', syncTabs);
}

// 🗂 the game open in two tabs on one computer: each tab follows the other's newest change instead of
// overwriting it, so a second tab can never wipe the numbers called
function syncTabs(e) {
  if (e.key !== KEY || !e.newValue) return;
  let v;
  try { v = JSON.parse(e.newValue); } catch { return; }
  if (!v || typeof v !== 'object') return;
  const room0 = S.room, calls = S.called.length;
  for (const k of Object.keys(S)) if (!(k in v)) delete S[k];
  Object.assign(S, v);
  if (S.called.length !== calls || S.ended) stopAuto(); // the other tab is calling now
  if (S.room !== room0) host();
  if (tab !== 'cards') app();
}

// "Have a game code?": players type it to join
function codeBox() {
  const code = h('input', { class: 'b-bigin', placeholder: 'Game code', 'aria-label': 'Game code', maxlength: 20, autocapitalize: 'characters', autocomplete: 'off', spellcheck: 'false' });
  const err = h('p', { class: 'b-joinerr', hidden: true }, 'A game code is 4-20 letters and numbers. Check it on the big screen.');
  return h('form', { class: 'b-joincard', onsubmit: (e) => {
    e.preventDefault();
    const c = code.value.trim();
    if (!CODE_RE.test(c)) return (err.hidden = false);
    location.href = `bingo?code=${encodeURIComponent(c.toUpperCase())}`;
  } },
    h('div', { class: 'b-brand' }, '🎱 ClassCode Bingo'),
    h('h1', {}, 'Join a game'),
    code, err,
    h('button', { class: 'btn b-go', type: 'submit' }, 'Join'),
    h('p', { class: 'b-joinnote' }, 'No account needed. The code is on the big screen.'));
}
const playPage = () => document.body.classList.add('b-play-page');

function signInView() {
  const email = h('input', { type: 'email', placeholder: 'Email', autocomplete: 'username', required: true });
  const pass = h('input', { type: 'password', placeholder: 'Password', autocomplete: 'current-password', required: true });
  const err = h('p', { class: 'error', role: 'alert', hidden: true });
  playPage();
  root.replaceChildren(
    h('div', { class: 'b-playwrap' },
      codeBox(),
      h('form', { class: 'card auth b-hostcard', onsubmit: async (e) => {
        e.preventDefault();
        err.hidden = true;
        try { await backend.signIn({ email: email.value, password: pass.value }); gate(); } catch (x) { err.textContent = x.message || String(x); err.hidden = false; }
      } },
        h('h2', {}, 'Hosting a game?'),
        h('p', { class: 'muted small' }, 'ClassCode owners sign in here to open a game, make cards and call numbers.'),
        email, pass, err,
        h('button', { class: 'btn primary wide', type: 'submit' }, 'Sign in'),
        h('a', { class: 'btn wide', href: './', onclick: () => { try { sessionStorage.setItem('cc-next', 'bingo'); } catch {} } }, config.GOOGLE_SIGN_IN ? 'Sign in with Google or another way' : 'Sign in on ClassCode'),
        )));
}

// ---- the game, kept in the caller's browser ----
const load = () => {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
};
// names: card -> name; players: player id -> card; wins: [{ card, name, game, at }]
const S = { called: [], code: newCode(), guests: 20, title: 'ClassCode Bingo', sound: true, say: true, every: 8, game: 1, round: 1, ended: false, lobby: true, names: {}, players: {}, wins: [], seq: 0, ...load() };
const save = () => localStorage.setItem(KEY, JSON.stringify(S));
const nameOf = (k) => S.names[k] || '';
// 🎉 the lobby: before a game starts, players join and their names pop up; the host presses Start
const inLobby = () => !!S.lobby && !S.called.length && !S.ended;
const joinedNames = (players, names) => [...new Set(Object.values(players || {}).map(Number))].sort((a, b) => a - b).map((k) => String(names?.[k] || '').slice(0, 30)).filter(Boolean);
const TILE_TINTS = ['t1', 't2', 't3', 't4', 't5', 't6'];
const nameTiles = (list, seen) =>
  h('div', { class: 'b-tiles' }, list.map((n, i) => {
    const tile = h('span', { class: `b-tile ${TILE_TINTS[i % TILE_TINTS.length]}${seen && !seen.has(n) ? ' new' : ''}` }, n);
    seen?.add(n);
    return tile;
  }));
const lobbyStage = ({ code, qrSvg, title, game, list, seen, waiting, actions }) =>
  h('div', { class: 'b-lobby' },
    h('div', { class: 'b-lobby-join' },
      h('div', { class: 'b-lobby-how' }, h('span', {}, 'Join at'), h('strong', {}, 'classcode.net/bingo')),
      h('div', { class: 'b-lobby-code' }, h('span', {}, 'Game code'), h('strong', {}, code)),
      h('div', { class: 'b-lobby-qr' }, qrSvg)),
    h('div', { class: 'b-lobby-main' },
      h('div', { class: 'b-lobby-title' }, h('h1', {}, title), h('span', { class: 'b-lobby-game' }, `Game ${game}`)),
      h('div', { class: 'b-lobby-count' }, h('strong', {}, String(list.length)), ` player${list.length === 1 ? '' : 's'}`),
      list.length ? nameTiles(list, seen) : h('p', { class: 'b-lobby-empty' }, waiting),
      actions || ''));
const label = (k) => (nameOf(k) ? `Card ${k} · ${nameOf(k)}` : `Card ${k}`);
soundOn = S.sound;
sayOn = S.say;

// a new room and signing key for each set of cards (printed QR codes carry them)
let signKey = null;
async function ensureRoom(fresh = false) {
  const changed = fresh || !S.priv || !S.pub || !S.room;
  if (!S.priv || !S.pub) {
    const kp = await crypto.subtle.generateKey(ECDSA, true, ['sign', 'verify']);
    S.priv = await crypto.subtle.exportKey('jwk', kp.privateKey);
    S.pub = b64(await crypto.subtle.exportKey('raw', kp.publicKey));
  }
  if (!S.room) S.room = randId(6);
  if (fresh) S.players = {};
  if (changed) save();
  signKey = await crypto.subtle.importKey('jwk', S.priv, ECDSA, false, ['sign']);
}
const gameCode = () => String(S.room || '').toUpperCase();
const joinUrl = (k) => `${location.origin}/bingo?code=${gameCode()}#k=${S.pub}${k ? `&c=${k}` : ''}`;
const screenUrl = () => `${location.origin}/bingo?code=${gameCode()}&screen#k=${S.pub}`;
// the host picks the game code; players type it or scan it
async function setGameCode() {
  const c = (prompt('Game code for players to type (4-20 letters and numbers). Printed cards made before carry the old code, so print them again after a change.', gameCode()) || '').trim();
  if (!c || c.toLowerCase() === S.room) return;
  if (!CODE_RE.test(c)) return alert('A game code is 4-20 letters and numbers, e.g. TONKLA16.');
  S.room = c.toLowerCase();
  S.players = {};
  save();
  host();
  app();
}

// 🎲 like Blooket: a fresh random code for a new game; everyone joins again with it
function newGameCode() {
  if (!confirm('Make a new game code? Players join again with the new code, and printed cards made before carry the old one.')) return;
  S.room = randId(6);
  S.players = {};
  // names on online-only cards belonged to the old code; printed cards keep theirs
  for (const k of Object.keys(S.names)) if (Number(k) > S.guests) delete S.names[k];
  save();
  host();
  app();
}

let tab = 'call';
// the big screen opens in its own window (a new one if this tab is itself that window)
const openScreen = () => window.open(screenUrl(), window.name === 'cc-bingo-screen' ? '_blank' : 'cc-bingo-screen');
let timer = null;
const stopAuto = () => (clearInterval(timer), (timer = null));
let repaint = () => {};
const liveDot = h('span', { class: 'muted small' });

function app() {
  repaint = () => {};
  const tabs = h('div', { class: 'b-tabs' },
    h('button', { class: `btn${tab === 'call' ? ' on' : ''}`, onclick: () => ((tab = 'call'), app()) }, '🎱 Call numbers'),
    h('button', { class: `btn${tab === 'cards' ? ' on' : ''}`, onclick: () => (stopAuto(), (tab = 'cards'), app()) }, '🎟 Make cards'),
    h('button', { class: `btn${tab === 'players' ? ' on' : ''}`, onclick: () => (stopAuto(), (tab = 'players'), app()) }, '🏆 Players & leaderboard'),
    h('button', { class: 'btn', onclick: () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()) }, '⛶ Full screen'),
    h('button', { class: 'btn', title: 'Opens the room’s display (no controls) in a new window. On a TV or another computer, open the link from 🔗 Copy the big-screen link.', onclick: () => openScreen() }, '📺 Big screen'),
    liveDot);
  root.replaceChildren(tabs, tab === 'call' ? (inLobby() ? lobbyView() : callerView()) : tab === 'cards' ? cardsView() : playersView());
}

// the signed game update every player's device shows
let sending = Promise.resolve();
const sendState = () =>
  (sending = sending.then(async () => {
    if (!room?.ok || !signKey) return;
    S.seq += 1;
    save();
    const players = {};
    for (const [pid, k] of Object.entries(S.players)) players[await tagOf(pid)] = k;
    const live = liveBoard().slice(0, 10).map(({ name, card, hits, need, lines, full }) => ({ name, card, hits, need, lines, full }));
    const body = JSON.stringify({ room: S.room, seq: S.seq, code: S.code, title: S.title, guests: S.guests, game: S.game, round: S.round, ended: !!S.ended, lobby: inLobby(), called: S.called, names: S.names, players, board: leaderboard(S.wins).slice(0, 10), live, count: Object.keys(S.players).length, shout: S.shout ? label(S.shout) : '' });
    const sig = b64(await crypto.subtle.sign(SIGN, signKey, new TextEncoder().encode(body)));
    room.send('state', { body, sig, pub: S.pub });
  }).catch(() => {}));

const playerCount = () => Object.keys(S.players).length;
function host() {
  liveDot.textContent = '';
  joinRoom(S.room, {
    status: (ok) => ((liveDot.textContent = ok ? `🟢 Live · ${playerCount()} player${playerCount() === 1 ? '' : 's'}` : config.SUPABASE_URL ? '🔴 Not live' : ''), ok && sendState()),
    hello: () => sendState(),
    join: ({ pid, name, card }) => {
      if (!/^[a-z2-9]{16}$/.test(String(pid))) return;
      let n = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 30);
      if (!n) return;
      let k = Math.round(Number(card)) || 0;
      if (k && !(k >= 1 && k <= S.guests)) return; // a printed card from this set
      if (!k) k = S.players[pid] && S.players[pid] > S.guests ? S.players[pid] : 0; // already playing online
      if (!k) {
        const used = new Set(Object.values(S.players));
        for (let x = S.guests + 1; x <= MAX_CARDS && !k; x++) if (!used.has(x) && !S.names[x]) k = x;
        if (!k) return;
      }
      if (!S.players[pid] && playerCount() >= MAX_CARDS) return;
      // like Blooket, a refresh is a new player: two players with one name get a number (Tonkla 2)
      const taken = (x) => Object.entries(S.names).some(([c, v]) => Number(c) !== k && String(v).toLowerCase() === x.toLowerCase());
      for (let i = 2; taken(n) && i < 100; i++) n = `${String(name).replace(/\s+/g, ' ').trim().slice(0, 26)} ${i}`;
      for (const [p, c] of Object.entries(S.players)) if (c === k && p !== pid) delete S.players[p]; // the card moved to this device
      S.players[pid] = k;
      S.names[k] = n;
      save();
      liveDot.textContent = `🟢 Live · ${playerCount()} player${playerCount() === 1 ? '' : 's'}`;
      sendState();
      repaint();
    },
    bingo: ({ pid }) => {
      const k = S.players[String(pid)];
      if (!k || S.ended) return;
      S.shout = k;
      save();
      sendState();
      ding();
      say(`Bingo from ${nameOf(k) || `card ${k}`}!`);
      if (tab !== 'call') ((tab = 'call'), app());
      else repaint();
    },
  });
}

// a win is recorded once per card per game
const recordWin = (k, auto = false) => {
  if (S.wins.some((w) => w.card === k && w.game === S.game)) return false;
  S.wins.push({ card: k, name: nameOf(k) || `Card ${k}`, game: S.game, at: Date.now(), ...(auto && { auto: true }) });
  save();
  sendState();
  return true;
};

// 🏆 the automatic leaderboard: every card with a name (typed by the host or linked by a player),
// ranked live from the numbers called. No one has to type anything.
let cardCache = { key: '', cards: [] };
const cardsUpTo = (n) => {
  const key = `${S.code}:${n}`;
  if (cardCache.key !== key) cardCache = { key, cards: n ? makeCards(S.code, n) : [] };
  return cardCache.cards;
};
function liveBoard() {
  const ks = Object.keys(S.names).map(Number).filter((k) => Number.isInteger(k) && k >= 1 && k <= MAX_CARDS && nameOf(k));
  const cards = cardsUpTo(Math.max(0, ...ks));
  return standings(ks.map((k) => ({ name: nameOf(k), card: k, ...cardProgress(cards[k - 1], S.called) })));
}
// after each call (or undo): record a win for every named card that just got a line, and take back
// automatic wins that an undo made untrue. Returns the cards that just won.
function autoWins() {
  const live = liveBoard();
  const winning = new Set(live.filter((p) => p.lines || p.full).map((p) => p.card));
  const before = S.wins.length;
  S.wins = S.wins.filter((w) => !(w.auto && w.game === S.game && !winning.has(w.card)));
  if (S.wins.length !== before) save();
  return live.filter((p) => (p.lines || p.full) && recordWin(p.card, true));
}
const liveList = (rows, max = 10) =>
  rows.length
    ? h('ol', { class: 'b-lead b-live' }, rows.slice(0, max).map((p) => h('li', { class: p.lines || p.full ? 'won' : '' }, h('strong', {}, String(p.name).slice(0, 30)), ` · ${standingText(p)}`)))
    : h('p', { class: 'muted small' }, 'Players show here as soon as they join or a name is typed for a card.');

function lobbyView() {
  const seen = new Set();
  const wrap = h('div', {});
  const start = () => {
    S.lobby = false;
    save();
    app();
    sendState();
    ding();
    say("Let's play bingo!");
  };
  const copy = (text, done) => (e) => { e.preventDefault(); navigator.clipboard?.writeText(text).then(() => (e.target.textContent = done), () => {}); };
  const paint = () => {
    const list = joinedNames(S.players, S.names);
    wrap.replaceChildren(lobbyStage({
      code: gameCode(), qrSvg: config.SUPABASE_URL ? qr(joinUrl(0)) : '', title: S.title, game: S.game, list, seen,
      waiting: config.SUPABASE_URL ? 'Waiting for players… Names pop up here as people join on their phones.' : 'Playing on phones needs the ClassCode server.',
      actions: h('div', { class: 'b-lobby-actions' },
        h('button', { class: 'btn primary b-start', onclick: start }, '▶ Start game'),
        h('div', { class: 'b-lobby-links' },
          h('button', { class: 'btn small', onclick: () => openScreen() }, '📺 Open big screen'),
          h('a', { class: 'btn small', href: screenUrl(), onclick: copy(screenUrl(), '✅ Copied: open it on the TV') }, '🔗 Copy big-screen link'),
          h('a', { class: 'btn small', href: joinUrl(0), onclick: copy(joinUrl(0), '✅ Join link copied') }, '🔗 Copy join link'),
          h('button', { class: 'btn small', onclick: setGameCode }, '✏️ Set code'),
          h('button', { class: 'btn small', onclick: newGameCode }, '🎲 New code'))),
    }));
  };
  repaint = paint;
  paint();
  return wrap;
}

function callerView() {
  const ball = h('div', { class: 'b-ball' });
  const count = h('p', { class: 'muted' });
  const recent = h('div', { class: 'b-last' });
  const alertBox = h('div', {});
  const board = h('div', { class: 'b-board', 'aria-label': 'Numbers called' });
  const livePanel = h('div', {});
  const nextBtn = h('button', { class: 'btn primary b-next', onclick: () => next(), title: 'Space or Enter' }, 'Next number');
  // start a game numbered n: the called numbers (and players' marks) are cleared; names, cards and earlier wins stay
  const startGame = (n) => {
    stopAuto();
    S.wins = S.wins.filter((w) => w.game < n); // wins from this game number on belong to the old run
    S.game = n;
    S.round = (Number(S.round) || 1) + 1;
    S.called = [];
    S.shout = null;
    S.ended = false;
    S.lobby = true;
    save(); app(); sendState();
  };
  const endBtn = h('button', { class: 'btn small', title: 'Stop this game: no more numbers are called and everyone sees the final leaderboard', onclick: () => {
    if (!confirm(`End game ${S.game}? No more numbers are called, and everyone sees the final leaderboard.`)) return;
    stopAuto();
    S.ended = true;
    S.shout = null;
    save(); paint(); sendState();
    say(`Game ${S.game} is over`);
  } }, '🏁 End game');
  const setGameNo = () => {
    const v = prompt('Start which game number? Type 1 to start again from game 1. The numbers called are cleared, and wins recorded for that game number and later are removed. Players, names and cards stay.', String(S.game));
    if (v == null) return;
    const n = Math.round(Number(v));
    if (!Number.isInteger(n) || n < 1 || n > 999) return alert('Type a game number from 1 to 999.');
    startGame(n);
  };
  const cells = {};
  [...LETTERS].forEach((L, r) => {
    board.append(h('div', { class: 'h' }, L));
    for (let n = r * 15 + 1; n <= r * 15 + 15; n++) board.append((cells[n] = h('div', { class: 'c' }, String(n))));
  });
  const autoBtn = h('button', { class: 'btn' });
  const result = h('div', {});
  const cardNo = h('input', { type: 'number', min: 1, placeholder: 'Card no.', style: 'width:110px' });
  const nums = h('input', { placeholder: 'or type its numbers, e.g. B5 I20 N42', style: 'flex:1;min-width:200px' });
  const showCard = (k) => {
    const card = makeCards(S.code, k)[k - 1];
    const { lines, full } = cardWins(card, S.called);
    const won = full || lines.length > 0;
    const done = S.wins.some((w) => w.card === k && w.game === S.game);
    put(result,
      h('p', { class: won ? 'b-ok' : 'b-no' }, full ? `✅ ${label(k)}: full house!` : won ? `✅ ${label(k)} has bingo: ${lines.join(', ')}.` : `❌ ${label(k)} has no full line yet.`),
      won && h('button', { class: 'btn small primary', disabled: done, onclick: () => (recordWin(k), showCard(k)) }, done ? '🏆 Win recorded' : '🏆 Record the win'),
      h('div', { class: 'bcard', style: 'margin-top:8px' }, cardTable(card, S.called), h('div', { class: 'f' }, h('span', {}, label(k)), h('span', {}, `Set ${S.code}`))));
  };
  const paint = (pop) => {
    const n = S.called.at(-1);
    ball.replaceChildren(...(n ? [h('div', { class: 'l' }, letterFor(n)), h('div', { class: 'n' }, String(n))] : [h('div', { class: 'w' }, 'Press Next number to start')]));
    if (pop) (ball.classList.remove('pop'), void ball.offsetWidth, ball.classList.add('pop'));
    count.textContent = S.ended ? `🏁 Game ${S.game} has ended · ${S.called.length} called. Press New game to play again.` : S.called.length >= MAX ? `All ${MAX} numbers are out.` : `Game ${S.game} · ${S.called.length} of ${MAX} called`;
    nextBtn.disabled = !!S.ended;
    autoBtn.disabled = !!S.ended;
    endBtn.disabled = !!S.ended;
    recent.replaceChildren(...S.called.slice(-6, -1).reverse().map((x) => h('span', {}, callName(x))));
    for (let x = 1; x <= MAX; x++) cells[x].className = `c${S.called.includes(x) ? ' on' : ''}${x === n ? ' last' : ''}`;
    autoBtn.textContent = timer ? '⏸ Stop auto-call' : '▶ Auto-call';
    livePanel.replaceChildren(liveList(liveBoard()));
    alertBox.replaceChildren(...(S.shout
      ? [h('div', { class: 'card b-shout' }, h('strong', {}, `📣 BINGO! ${label(S.shout)}`), ' ',
          h('button', { class: 'btn small primary', onclick: () => { stopAuto(); cardNo.value = S.shout; showCard(S.shout); S.shout = null; save(); paint(); sendState(); } }, 'Check it'), ' ',
          h('button', { class: 'btn small', onclick: () => ((S.shout = null), save(), paint(), sendState()) }, 'Dismiss'))]
      : []));
  };
  const next = () => {
    if (S.ended) return stopAuto(), paint();
    const n = drawNext(S.called);
    if (n == null) return stopAuto(), paint();
    S.called.push(n);
    save();
    const won = autoWins();
    paint(true);
    ding();
    say(`${letterFor(n)}, ${n}`);
    if (won.length) {
      stopAuto();
      say(`Bingo! ${won.map((p) => p.name).join(', ')}`);
      paint();
    }
    sendState();
  };
  autoBtn.onclick = () => {
    if (timer) stopAuto();
    else if (S.called.length < MAX) (next(), (timer = setInterval(next, S.every * 1000)));
    paint();
  };
  const every = h('select', { 'aria-label': 'Seconds between calls', onchange: (e) => ((S.every = Number(e.target.value)), save(), timer && (stopAuto(), autoBtn.click())) },
    [5, 8, 12, 20, 30].map((s) => h('option', { value: s, selected: s === S.every }, `every ${s} s`)));
  const tick = (text, key) => h('label', { class: 'small b-tick' }, h('input', { type: 'checkbox', checked: S[key], onchange: (e) => ((S[key] = e.target.checked), (soundOn = S.sound), (sayOn = S.say), save()) }), ` ${text}`);

  // check a winner: by card number or by the numbers on it
  const checkByCard = () => {
    const k = Number(cardNo.value);
    if (!Number.isInteger(k) || k < 1 || k > MAX_CARDS) return result.replaceChildren(h('p', { class: 'b-no' }, 'Type the number of the card.'));
    showCard(k);
  };
  const checkByNumbers = () => {
    const r = checkCard(nums.value, S.called);
    result.replaceChildren(h('p', { class: r.ok ? 'b-ok' : 'b-no' },
      r.ok ? `✅ All ${r.numbers.length} numbers have been called.` : !r.numbers.length ? 'Type the numbers on the card.' : [r.missing.length && `❌ Not called yet: ${r.missing.map(callName).join(', ')}.`, r.invalid.length && ` Not bingo numbers: ${r.invalid.join(', ')}.`].filter(Boolean).join('')));
  };

  const view = h('div', {},
    alertBox,
    h('div', { class: 'b-top' }, ball,
      h('div', { class: 'b-side' },
        h('h2', {}, S.title),
        count,
        h('div', { class: 'b-row' },
          nextBtn,
          autoBtn, every),
        h('div', { class: 'b-row' },
          h('button', { class: 'btn small', onclick: () => (S.called.pop(), save(), autoWins(), paint(), sendState()) }, '↶ Undo last'),
          h('button', { class: 'btn small danger', onclick: () => {
            if (S.called.length && !confirm('Start a new game? The numbers called so far are cleared (players, names and wins stay).')) return;
            stopAuto();
            if (S.called.length || S.ended) S.game += 1;
            S.round = (Number(S.round) || 1) + 1;
            S.called = [];
            S.shout = null;
            S.ended = false;
            S.lobby = true;
            save(); app(); sendState();
          } }, 'New game'),
          endBtn,
          h('button', { class: 'btn small', title: 'Start again from game 1, or from any game number', onclick: setGameNo }, '🔢 Game number'),
          tick('🔔 Sound', 'sound'), tick('🗣 Say numbers', 'say')),
        h('p', { class: 'muted small', style: 'margin:10px 0 4px' }, 'Last calls'), recent),
      config.SUPABASE_URL && h('div', { class: 'b-join' }, qr(joinUrl(0)), h('strong', {}, '📱 Scan to play'), h('span', { class: 'b-code' }, gameCode()), h('span', { class: 'muted small' }, 'or type the code at classcode.net/bingo. Printed card? Scan the code on your card.'), h('span', { class: 'b-row' }, h('button', { class: 'btn small', onclick: setGameCode }, '✏️ Set the game code'), h('button', { class: 'btn small', onclick: newGameCode }, '🎲 New code')), h('a', { class: 'small', href: joinUrl(0), target: '_blank', rel: 'noopener', onclick: (e) => { e.preventDefault(); navigator.clipboard?.writeText(joinUrl(0)).then(() => (e.target.textContent = '✅ Link copied: send it to players far away'), () => {}); } }, '🔗 Copy the join link'), h('a', { class: 'small', href: screenUrl(), target: '_blank', rel: 'noopener', onclick: (e) => { e.preventDefault(); navigator.clipboard?.writeText(screenUrl()).then(() => (e.target.textContent = '✅ Copied: open it on the TV'), () => {}); } }, '📺 Copy the big-screen link'))),
    board,
    h('div', { class: 'card', style: 'margin-top:12px' }, h('strong', {}, '🏆 Live leaderboard'), h('span', { class: 'muted small' }, ' · updates by itself as numbers are called; a line is a win'), livePanel),
    h('div', { class: 'card b-check' },
      h('strong', {}, '🏆 Check a winner'),
      h('div', { class: 'b-row' }, cardNo, h('button', { class: 'btn', onclick: checkByCard }, 'Check card'), nums, h('button', { class: 'btn', onclick: checkByNumbers }, 'Check numbers')),
      h('p', { class: 'muted small', style: 'margin:0' }, `Card numbers are from card set ${S.code}: printed cards are 1-${S.guests}, online players get the numbers after that.`),
      result));
  repaint = () => paint();
  paint();
  return view;
}

const cardBox = (card, k) =>
  h('div', { class: 'bcard' },
    h('div', { class: 't' }, S.title),
    cardTable(card),
    h('div', { class: 'f' }, h('span', {}, h('strong', {}, `Card ${k}`), ` · Set ${S.code}`, h('br'), 'Name: ______________', config.SUPABASE_URL && [h('br'), 'Scan to link your card']), config.SUPABASE_URL && qr(joinUrl(k))));

function cardsView() {
  const guests = h('input', { type: 'number', min: 1, max: 400, value: S.guests, style: 'width:100px' });
  const title = h('input', { value: S.title, maxlength: 40, style: 'width:220px' });
  const code = h('input', { type: 'number', min: 1, value: S.code, style: 'width:110px' });
  const preview = h('div', { class: 'b-cards' });
  const printArea = document.getElementById('print');
  const make = async () => {
    const oldCode = S.code;
    S.guests = Math.max(1, Math.min(400, Math.round(Number(guests.value) || 1)));
    S.title = title.value.trim() || 'ClassCode Bingo';
    S.code = Math.max(1, Math.round(Number(code.value) || newCode()));
    guests.value = S.guests;
    code.value = S.code;
    if (S.code !== oldCode) {
      // a new set: new cards, so a new room and QR codes; names and players belong to the old set
      S.names = {};
      await ensureRoom(true);
      host();
    }
    save();
    sendState();
    const cards = makeCards(S.code, S.guests);
    preview.replaceChildren(...cards.map((c, i) => cardBox(c, i + 1)));
    const sheets = [];
    for (let i = 0; i < cards.length; i += 2) sheets.push(h('div', { class: 'sheet' }, cardBox(cards[i], i + 1), cards[i + 1] && cardBox(cards[i + 1], i + 2)));
    printArea.replaceChildren(...sheets);
  };
  const view = h('div', {},
    h('div', { class: 'card' },
      h('h2', { style: 'margin-top:0' }, '🎟 Make bingo cards'),
      h('p', { class: 'muted' }, 'A different card for each guest playing onsite: B 1-15, I 16-30, N 31-45, G 46-60, O 61-75, free centre. They print 2 to an A4 page (landscape). Each card has its number, set code and a QR code: the player scans it and types their name to link the card to the game. Players online scan the QR code on the Call numbers screen and get their own card.'),
      h('div', { class: 'b-row' },
        h('label', {}, 'Printed cards ', guests),
        h('label', {}, 'Title ', title),
        h('label', {}, 'Set code ', code),
        h('button', { class: 'btn small', onclick: () => {
          if ((Object.keys(S.names).length || playerCount()) && !confirm('A new set makes new cards and new QR codes. Players and names from this set are cleared.')) return;
          code.value = newCode();
          make();
        } }, 'New set'),
        h('button', { class: 'btn', onclick: make }, 'Make cards'),
        h('button', { class: 'btn primary', onclick: () => make().then(() => window.print()) }, '🖨 Print'))),
    preview);
  make();
  return view;
}

function playersView() {
  const list = h('div', {});
  const paint = () => {
    const lead = leaderboard(S.wins);
    const online = [...new Set(Object.values(S.players))].filter((k) => k > S.guests).sort((a, b) => a - b);
    const linkedCards = new Set(Object.values(S.players));
    const nameInput = (k) => h('label', {}, `Card ${k}${linkedCards.has(k) ? ' 📱' : ''} `, h('input', { value: nameOf(k), maxlength: 30, placeholder: 'Name', onchange: (e) => {
      const n = e.target.value.trim();
      if (n) S.names[k] = n;
      else delete S.names[k];
      save();
      sendState();
    } }));
    put(list,
      h('div', { class: 'card', style: 'margin-bottom:12px' },
        h('h2', { style: 'margin-top:0' }, `🏆 Live leaderboard · game ${S.game}`),
        h('p', { class: 'muted small' }, 'Ranked by itself from the numbers called: full house, then lines, then fewest numbers to go. A line is recorded as a win automatically.'),
        liveList(liveBoard(), 50)),
      h('div', { class: 'card' },
        h('h2', { style: 'margin-top:0' }, '🏆 Leaderboard'),
        lead.length
          ? h('ol', { class: 'b-lead' }, lead.map((p) => h('li', {}, h('strong', {}, p.name), ` · ${p.wins} win${p.wins === 1 ? '' : 's'}`)))
          : h('p', { class: 'muted' }, 'No wins yet. A card with a name gets its win recorded by itself when it makes a line; you can also check a card and press 🏆 Record the win. Players see the leaderboard on their phones.'),
        S.wins.length > 0 && h('p', { class: 'muted small' }, S.wins.slice(-8).reverse().map((w) => `Game ${w.game}: ${w.name} (card ${w.card})`).join(' · ')),
        S.wins.length > 0 && h('button', { class: 'btn small danger', onclick: () => confirm('Clear the leaderboard?') && ((S.wins = []), save(), sendState(), paint()) }, 'Clear leaderboard')),
      h('div', { class: 'card', style: 'margin-top:12px' },
        h('h2', { style: 'margin-top:0' }, `🙋 Players (${playerCount()} linked)`),
        h('p', { class: 'muted small' }, `Set ${S.code}. 📱 means a player linked the card on their phone. You can type or fix a name here too.`),
        h('h3', {}, 'Printed cards'),
        h('div', { class: 'b-names' }, Array.from({ length: S.guests }, (_, i) => nameInput(i + 1))),
        online.length > 0 && [h('h3', {}, 'Playing online'), h('p', { class: 'muted small' }, 'A player who refreshes their page joins again as a new player. 🗑 removes one who left.'),
          h('div', { class: 'b-names' }, online.map((k) => h('span', {}, nameInput(k), ' ', h('button', { class: 'btn small', title: `Remove card ${k} (a player who left)`, onclick: () => {
            if (!confirm(`Remove ${nameOf(k) || `card ${k}`} from this game?`)) return;
            delete S.names[k];
            for (const [p, c] of Object.entries(S.players)) if (c === k) delete S.players[p];
            save(); sendState(); paint();
          } }, '🗑'))))]));
  };
  repaint = () => document.activeElement?.closest?.('.b-names') || paint();
  paint();
  return list;
}

// ---- 📺 the room's big screen: classcode.net/bingo?code=XXXX&screen (#k=<caller's key>) ----
// No sign-in and no controls: it follows the game over the live channel and shows what the room
// sees. Like a player's device, it only believes updates signed by the caller.
async function screenView() {
  document.body.classList.add('b-screen-page');
  document.title = `Bingo ${joining.room.toUpperCase()} · big screen`;
  const SKEY = `classcode_bingo_screen_${joining.room}`;
  let pinned = joining.key || localStorage.getItem(SKEY) || '';
  let verifyKey = null;
  const useKey = async (k) => {
    try {
      verifyKey = await crypto.subtle.importKey('raw', unb64(k), ECDSA, false, ['verify']);
      pinned = k;
      localStorage.setItem(SKEY, k);
    } catch {
      verifyKey = null;
    }
  };
  if (pinned) await useKey(pinned);
  let G = null;
  let lastSeq = 0;
  const view = h('div', { class: 'b-screen' });
  const code = joining.room.toUpperCase();
  const paint = () => {
    if (!G) {
      view.replaceChildren(h('div', { class: 'b-screen-wait' }, h('div', { class: 'b-joincard' },
        h('div', { class: 'b-brand' }, '🎱 ClassCode Bingo'),
        h('div', { class: 'b-lobby-code' }, h('span', {}, 'Game code'), h('strong', {}, code)),
        config.SUPABASE_URL ? [h('div', { class: 'b-dots' }, h('span', {}), h('span', {}), h('span', {})), h('p', { class: 'b-joinnote' }, 'Waiting for the host… This screen fills in by itself when the game opens on classcode.net/bingo.')]
          : h('p', { class: 'b-joinerr' }, 'The big screen needs the ClassCode server.'))));
      return;
    }
    if (G.lobby) {
      view.replaceChildren(lobbyStage({ code, qrSvg: qr(`${location.origin}/bingo?code=${code}#k=${pinned}`), title: String(G.title || 'ClassCode Bingo').slice(0, 40), game: Number(G.game) || 1,
        list: joinedNames(G.players, G.names), seen: (paint.seen ||= new Set()), waiting: 'Waiting for players… Scan the code or go to classcode.net/bingo and type the game code.' }));
      return;
    }
    const n = G.called.at(-1);
    const cells = [];
    [...LETTERS].forEach((L, r) => {
      cells.push(h('div', { class: 'h' }, L));
      for (let x = r * 15 + 1; x <= r * 15 + 15; x++) cells.push(h('div', { class: `c${G.called.includes(x) ? ' on' : ''}${x === n ? ' last' : ''}` }, String(x)));
    });
    const board = Array.isArray(G.board) ? G.board.slice(0, 5) : [];
    const live = (Array.isArray(G.live) ? G.live : []).slice(0, 6).map((p) => ({ name: String(p?.name || ''), need: Number(p?.need) || 0, lines: Number(p?.lines) || 0, full: !!p?.full })).filter((p) => p.name);
    const ball = h('div', { class: 'b-ball' }, ...(n ? [h('div', { class: 'l' }, letterFor(n)), h('div', { class: 'n' }, String(n))] : [h('div', { class: 'w' }, 'Get ready!')]));
    if (n && n !== paint.last) ball.classList.add('pop');
    paint.last = n;
    put(view,
      G.ended ? h('div', { class: 'b-screen-banner over' }, `🏁 Game ${Number(G.game) || 1} is over!${live[0] && (live[0].lines || live[0].full) ? ` 🏆 ${live[0].name} wins` : ''}`)
        : live[0] && (live[0].lines || live[0].full) ? h('div', { class: 'b-screen-banner win' }, `🎉 BINGO! ${live.filter((p) => p.lines || p.full).map((p) => p.name).slice(0, 3).join(', ')}`)
        : G.shout ? h('div', { class: 'b-screen-banner' }, `📣 ${String(G.shout).slice(0, 60)} shouted BINGO!`) : '',
      h('div', { class: 'b-screen-top' },
        ball,
        h('div', { class: 'b-screen-mid' },
          h('h1', {}, String(G.title || 'ClassCode Bingo').slice(0, 40)),
          h('p', { class: 'b-screen-count' }, G.ended ? `Game ${Number(G.game) || 1} · ended after ${G.called.length} numbers` : G.called.length >= MAX ? `All ${MAX} numbers are out` : `Game ${Number(G.game) || 1} · ${G.called.length} of ${MAX} called`),
          h('div', { class: 'b-last' }, G.called.slice(-6, -1).reverse().map((x) => h('span', {}, callName(x)))),
          live.length > 0 && h('div', { class: 'b-screen-lead' }, h('strong', {}, '🏆 Live leaderboard'), liveList(live, 6)),
          board.length > 0 && h('div', { class: 'b-screen-lead' }, h('strong', {}, '🏆 Wins'), h('ol', {}, board.map((p) => h('li', {}, `${String(p.name).slice(0, 30)} · ${Number(p.wins) || 0}`))))),
        h('div', { class: 'b-join' }, qr(`${location.origin}/bingo?code=${code}#k=${pinned}`), h('strong', {}, 'Scan to play'), h('span', {}, 'or go to classcode.net/bingo'), h('span', { class: 'b-code' }, code), h('span', { class: 'muted small' }, `${Number(G.count) || 0} playing`))),
      h('div', { class: 'b-board' }, cells));
  };
  root.replaceChildren(view, h('button', { class: 'btn small b-screen-fs', onclick: () => document.documentElement.requestFullscreen?.() }, '⛶ Full screen'));
  paint();
  joinRoom(joining.room, {
    status: (ok) => ok && room.send('hello', {}),
    state: async ({ body: text, sig, pub }) => {
      try {
        if (typeof text !== 'string' || typeof sig !== 'string' || text.length > 200000) return;
        if (!verifyKey && typeof pub === 'string' && /^[\w-]{80,100}$/.test(pub)) await useKey(pub); // typed code: trust the first caller
        if (!verifyKey || !(await crypto.subtle.verify(SIGN, verifyKey, unb64(sig), new TextEncoder().encode(text)))) return;
        const g = JSON.parse(text);
        if (g.room !== joining.room || !(g.seq > lastSeq)) return;
        lastSeq = g.seq;
        G = { ...g, called: (Array.isArray(g.called) ? g.called : []).map(Number).filter((x) => x >= 1 && x <= MAX) };
        paint();
      } catch {}
    },
  });
}

// Space or Enter calls the next number on the caller (not while typing)
document.addEventListener('keydown', (e) => {
  if (joining || tab !== 'call' || !(e.key === ' ' || e.key === 'Enter') || e.target.closest?.('input, select, textarea, button, a')) return;
  e.preventDefault();
  root.querySelector('.b-next')?.click();
});

// ============================================================== player side ==
// No account, like Blooket: each time the page opens (a refresh too) the player is new: a fresh
// random player id, the name they type, and the card the caller gives them (online) or the
// printed card they scanned. Only the caller's key is kept on the device.

async function playerView() {
  who.replaceChildren();
  const PKEY = `classcode_bingo_player_${joining.room}`;
  document.title = `Bingo ${joining.room.toUpperCase()} · ClassCode`;
  const KKEY = `classcode_bingo_key_${joining.room}`;
  const mine = { pid: randId(16), key: (() => {
    try { return localStorage.getItem(KKEY) || JSON.parse(localStorage.getItem(PKEY))?.key || ''; } catch { return ''; }
  })() };
  localStorage.removeItem(PKEY); // players used to be kept on the device; now a refresh starts a new player
  if (joining.card) mine.card = joining.card;
  const keep = () => mine.key && localStorage.setItem(KKEY, mine.key);
  keep();
  // the caller's key: from the QR code, or else the first one this game code showed (kept here)
  if (joining.key) mine.key = joining.key;
  keep();
  let verifyKey = null;
  const useKey = async (k) => {
    try {
      verifyKey = await crypto.subtle.importKey('raw', unb64(k), ECDSA, false, ['verify']);
      mine.key = k;
      keep();
    } catch {
      verifyKey = null;
    }
  };
  if (mine.key) await useKey(mine.key);
  if (!config.SUPABASE_URL) {
    root.replaceChildren(h('div', { class: 'center' }, h('div', { class: 'card auth' }, h('h1', {}, '🎱 Bingo'), h('p', {}, 'Playing needs the ClassCode server.'))));
    return;
  }
  let game = null; // the last checked update from the caller
  let lastSeq = 0;
  const dabs = new Set(mine.dabs || []);
  const status = h('p', { class: 'muted small' }, 'Connecting…');
  const body = h('div', {});
  const myTag = await tagOf(mine.pid);
  const myCard = () => (game?.players?.[myTag] ? Number(game.players[myTag]) : 0);
  const join = () => mine.name && room?.send('join', { pid: mine.pid, name: mine.name, card: mine.card || 0 });

  const nameForm = () => {
    const name = h('input', { maxlength: 30, placeholder: 'Your name', value: mine.name || '', required: true, autocomplete: 'nickname' });
    name.className = 'b-bigin b-namein';
    return h('form', { class: 'b-joincard', onsubmit: (e) => {
      e.preventDefault();
      mine.name = name.value.replace(/\s+/g, ' ').trim().slice(0, 30);
      if (!mine.name) return;
      mine.editing = false;
      keep();
      join();
      paint();
    } },
      h('div', { class: 'b-brand' }, '🎱 ClassCode Bingo'),
      h('div', { class: 'b-chip' }, `Game ${joining.room.toUpperCase()}`),
      h('h1', {}, 'What’s your name?'),
      h('p', { class: 'b-joinnote' }, mine.card ? `You have printed card ${mine.card}. Your name links it to the game.` : 'You get your own bingo card on this device.'),
      name,
      h('button', { class: 'btn b-go', type: 'submit' }, mine.card ? 'Link my card' : 'Join game'));
  };

  const paint = () => {
    body.className = '';
    if (!mine.name || mine.editing) return body.replaceChildren(nameForm());
    const k = myCard();
    const n = game?.called?.at(-1);
    if (!game || !k) {
      body.replaceChildren(h('div', { class: 'b-joincard' }, h('div', { class: 'b-brand' }, '🎱 ClassCode Bingo'), h('div', { class: 'b-chip' }, `Game ${joining.room.toUpperCase()}`), h('h1', {}, `Hi ${mine.name}!`),
        lost ? [h('p', { class: 'b-joinerr' }, `We can’t find game ${joining.room.toUpperCase()} right now.`), h('p', { class: 'b-joinnote' }, 'Check the code on the big screen. If it’s right, keep this page open: you join as soon as the host opens the game.'), h('a', { class: 'btn wide', href: 'bingo' }, 'Type another code')]
          : [h('div', { class: 'b-dots' }, h('span', {}), h('span', {}), h('span', {})), h('p', { class: 'b-joinnote' }, 'Joining the game…')]));
      return;
    }
    const myName = String(game.names?.[k] || mine.name).slice(0, 30);
    const changeName = h('a', { class: 'b-link', href: '#', onclick: (e) => (e.preventDefault(), (mine.editing = true), paint()) }, 'Change name');
    if (game.lobby && !game.ended) {
      // 🎉 joined, waiting for the host to press Start
      const count = joinedNames(game.players, game.names).length;
      body.className = '';
      body.replaceChildren(h('div', { class: 'b-joincard b-wait' },
        h('div', { class: 'b-brand' }, '🎱 ClassCode Bingo'),
        h('div', { class: 'b-chip' }, `Game ${joining.room.toUpperCase()}`),
        h('div', { class: 'b-avatar' }, (myName.match(/\p{L}|\p{N}/u)?.[0] || '🙂').toUpperCase()),
        h('h1', {}, `You’re in, ${myName}!`),
        h('div', { class: 'b-dots' }, h('span', {}), h('span', {}), h('span', {})),
        h('p', { class: 'b-joinnote' }, 'Waiting for the host to start the game. Keep this page open.'),
        h('div', { class: 'b-waitcount' }, h('strong', {}, String(count)), ` player${count === 1 ? '' : 's'} joined`),
        k <= Number(game.guests || 0) || mine.card ? h('p', { class: 'b-joinnote' }, `Your printed card is card ${k}.`) : '',
        changeName));
      return;
    }
    body.className = 'b-playcard';
    const card = makeCards(Number(game.code), k)[k - 1];
    const called = game.called;
    const { lines, full } = cardWins(card, called);
    const won = full || lines.length > 0;
    const live = (Array.isArray(game.live) ? game.live : []).slice(0, 10).map((p) => ({ name: String(p?.name || ''), need: Number(p?.need) || 0, lines: Number(p?.lines) || 0, full: !!p?.full })).filter((p) => p.name);
    const confetti = () => h('div', { class: 'b-confetti', 'aria-hidden': 'true' }, Array.from({ length: 14 }, (_, i) => h('i', { style: `--x:${(i * 37) % 100}%;--d:${(i % 5) * 0.12}s;--c:${['#2563eb', '#f59e0b', '#1e3a8a', '#5eead4', '#fda4af'][i % 5]}` })));
    const call = h('div', { class: `b-pcall${n && n !== paint.lastCall ? ' pop' : ''}` },
      n ? [h('span', { class: 'l' }, letterFor(n)), h('span', { class: 'n' }, String(n))] : h('span', { class: 'w' }, 'Get ready…'));
    paint.lastCall = n;
    put(body,
      h('div', { class: 'b-ptop' }, h('span', { class: 'b-me' }, h('span', { class: 'b-avatar sm' }, (myName.match(/\p{L}|\p{N}/u)?.[0] || '🙂').toUpperCase()), myName), h('span', { class: 'b-chip' }, `Card ${k} · Game ${game.game}`)),
      game.ended
        ? h('div', { class: 'b-over' }, h('strong', {}, `🏁 Game ${game.game} is over`), live[0] && (live[0].lines || live[0].full) ? h('span', {}, `🏆 ${live[0].name} won!`) : h('span', {}, 'Thanks for playing!'))
        : won ? h('div', { class: 'b-win' }, confetti(), h('strong', {}, full ? '🎉 Full house!' : '🎉 BINGO!'), h('span', {}, lines.length ? lines.join(' · ') : 'Every number is called'))
        : call,
      h('div', { class: 'b-plast' }, called.length ? [h('span', { class: 'muted small' }, `${called.length} of ${MAX} called`), ...called.slice(-5, -1).reverse().map((x) => h('span', { class: 'b-pill' }, callName(x)))] : h('span', { class: 'muted small' }, 'Numbers you have are shaded for you.')),
      h('div', { class: 'bcard b-mycard' }, cardTable(card, called, dabs, (x) => {
        dabs.has(x) ? dabs.delete(x) : dabs.add(x);
        mine.dabs = [...dabs];
        keep();
        paint();
      })),
      !game.ended && h('button', { class: 'btn b-go b-bingo', disabled: !won, onclick: (e) => {
        room?.send('bingo', { pid: mine.pid });
        e.target.textContent = '📣 Sent! The host is checking';
      } }, won ? '📣 Shout BINGO!' : 'Finish a line to shout BINGO'),
      live.length > 0 && h('div', { class: 'b-pboard' }, h('strong', {}, '🏆 Live leaderboard'), liveList(live)),
      game.board?.length > 0 && h('div', { class: 'b-pboard' }, h('strong', {}, '🏅 Wins so far'), h('ol', { class: 'b-lead' }, game.board.map((p) => h('li', {}, `${String(p.name).slice(0, 30)} · ${Number(p.wins) || 0}`)))),
      h('p', { class: 'muted small', style: 'margin:10px 0 0' }, 'Tap a number to mark it yourself. ', changeName));
  };

  playPage();
  root.replaceChildren(h('div', { class: 'b-playcol' }, status, body));
  let lost = false; // no game has answered for a while: the code may be wrong
  setTimeout(() => { if (!game) ((lost = true), paint()); }, 9000);
  paint();
  let retry = null;
  joinRoom(joining.room, {
    status: (ok) => {
      status.textContent = ok ? (game ? '🟢 Live' : 'Looking for the game screen…') : 'Not connected: check the internet.';
      if (ok) (room.send('hello', {}), join());
    },
    state: async ({ body: text, sig, pub }) => {
      try {
        if (typeof text !== 'string' || typeof sig !== 'string' || text.length > 200000) return;
        if (!verifyKey && typeof pub === 'string' && /^[\w-]{80,100}$/.test(pub)) await useKey(pub); // typed code: trust the first caller
        if (!(await crypto.subtle.verify(SIGN, verifyKey, unb64(sig), new TextEncoder().encode(text)))) return; // not from the caller
        const g = JSON.parse(text);
        if (g.room !== joining.room || !(g.seq > lastSeq)) return;
        lastSeq = g.seq;
        lost = false;
        game = { ...g, called: (Array.isArray(g.called) ? g.called : []).map(Number).filter((x) => x >= 1 && x <= MAX) };
        const round = `${game.game}:${Number(game.round) || 1}`; // a new or reset game clears my marks
        if (mine.lastGame !== round) ((mine.lastGame = round), dabs.clear(), (mine.dabs = []), keep());
        status.textContent = '🟢 Live';
        // the caller hasn't linked us yet (it may have missed our message): ask again soon
        clearTimeout(retry);
        if (mine.name && !mine.editing && (!myCard() || (mine.card && myCard() !== mine.card))) retry = setTimeout(join, 3000);
        if (document.activeElement?.tagName !== 'INPUT') paint();
      } catch {}
    },
  });
}
