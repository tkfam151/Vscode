// 🎱 classcode.net/bingo: a number bingo caller and card maker for ClassCode owners.
// GitHub Pages serves bingo.html at /bingo. The game, names and leaderboard are kept in the
// caller's browser (localStorage): no database. Each printed card has a QR code that opens
// that card on an owner's phone (bingo#s=<set>&c=<card>): it shows the numbers called live,
// takes the player's name and can call BINGO. Phone and caller talk over a Supabase Realtime
// broadcast channel (nothing is stored) whose name is made from the owner's account and the
// set code, so only that owner's signed-in devices find it. Pure parts: bingo-kit.js (tested).

import { backend } from './backend.js';
import * as config from '../config.js';
import { applyBrand } from './brand.js';
import { LETTERS, MAX, letterFor, callName, drawNext, checkCard, makeCards, cardWins, leaderboard } from './bingo-kit.js';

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
const newCode = () => 1000 + Math.floor(Math.random() * 99000);
const link = new URLSearchParams(location.hash.slice(1)); // a card's QR code: #s=<set>&c=<card>
const linked = { set: Math.round(Number(link.get('s'))) || 0, card: Math.round(Number(link.get('c'))) || 0 };

applyBrand();

// ---- who may use it: owners only ----
let me = null;
async function gate() {
  me = await backend.init().catch(() => null);
  who.replaceChildren();
  if (!me) return signInView();
  who.append(`${me.displayName || me.email} · `, h('a', { href: '#', onclick: async (e) => (e.preventDefault(), await backend.signOut().catch(() => {}), gate()) }, 'Sign out'));
  if (me.role !== 'owner') {
    root.replaceChildren(h('div', { class: 'center' }, h('div', { class: 'card auth' }, h('h1', {}, '🎱 Bingo'), h('p', {}, 'Bingo is for ClassCode owners only.'), h('p', { class: 'muted small' }, `You're signed in as ${me.email || me.displayName}. Sign out and sign in with an owner account to use it.`), h('a', { class: 'btn', href: './' }, 'Go to ClassCode'))));
    return;
  }
  if (linked.set > 0 && linked.card > 0 && linked.card <= 500) phoneCard();
  else (app(), host());
}

function signInView() {
  const email = h('input', { type: 'email', placeholder: 'Email', autocomplete: 'username', required: true });
  const pass = h('input', { type: 'password', placeholder: 'Password', autocomplete: 'current-password', required: true });
  const err = h('p', { class: 'error', role: 'alert', hidden: true });
  root.replaceChildren(
    h('div', { class: 'center' },
      h('form', { class: 'card auth', onsubmit: async (e) => {
        e.preventDefault();
        err.hidden = true;
        try { await backend.signIn({ email: email.value, password: pass.value }); gate(); } catch (x) { err.textContent = x.message || String(x); err.hidden = false; }
      } },
        h('h1', {}, '🎱 Bingo'),
        h('p', { class: 'muted' }, linked.card ? `Card ${linked.card}: an owner signs in to link it to the game.` : 'For ClassCode owners. Sign in to call numbers and make cards.'),
        email, pass, err,
        h('button', { class: 'btn primary wide', type: 'submit' }, 'Sign in'),
        h('a', { class: 'btn wide', href: './', onclick: () => { try { sessionStorage.setItem('cc-next', `bingo${linked.card ? `#s=${linked.set}&c=${linked.card}` : ''}`); } catch {} } }, config.GOOGLE_SIGN_IN ? 'Sign in with Google or another way' : 'Sign in on ClassCode'))));
}

// ---- the game, kept in this browser ----
const load = () => {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
};
const S = { called: [], code: newCode(), guests: 20, title: 'ClassCode Bingo', sound: true, say: true, every: 8, game: 1, names: {}, wins: [], ...load() };
const save = () => localStorage.setItem(KEY, JSON.stringify(S));
const nameOf = (k) => S.names[k] || '';
const label = (k) => (nameOf(k) ? `Card ${k} · ${nameOf(k)}` : `Card ${k}`);

// ---- live link between the caller and owners' phones (Realtime broadcast, nothing stored) ----
let rt = null;
let room = null;
const roomName = async (code) => {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`classcode-bingo:${me.id}:${code}`)));
  return `bingo:${[...bytes.slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
};
async function joinRoom(code, on) {
  if (!config.SUPABASE_URL || !window.supabase || !crypto.subtle) return null;
  rt ||= supabase.createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false, storageKey: 'cc-bingo-live' }, realtime: { vsn: '1.0.0' } });
  if (room) rt.removeChannel(room.ch);
  const ch = rt.channel(await roomName(code), { config: { broadcast: { self: false, ack: false } } });
  for (const [event, fn] of Object.entries(on)) ch.on('broadcast', { event }, ({ payload }) => fn(payload || {}));
  const r = { ch, ok: false, send: (event, payload) => r.ok && ch.send({ type: 'broadcast', event, payload }) };
  room = r;
  ch.subscribe((status) => {
    r.ok = status === 'SUBSCRIBED';
    on.status?.(r.ok);
  });
  return r;
}

let audio;
const ding = () => {
  if (!S.sound) return;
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
  if (!S.say || !window.speechSynthesis) return;
  speechSynthesis.cancel();
  setTimeout(() => speechSynthesis.speak(new SpeechSynthesisUtterance(text)), S.sound ? 450 : 0);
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
const cardUrl = (k) => `${location.origin}/bingo#s=${S.code}&c=${k}`;

let tab = 'call';
let timer = null;
const stopAuto = () => (clearInterval(timer), (timer = null));
let repaint = () => {};
let shout = null; // a phone's "BINGO!" waiting on the caller

const liveDot = h('span', { class: 'muted small', title: 'Phones that scan a card’s QR code link here' });
function app() {
  repaint = () => {};
  const tabs = h('div', { class: 'b-tabs' },
    h('button', { class: `btn${tab === 'call' ? ' on' : ''}`, onclick: () => ((tab = 'call'), app()) }, '🎱 Call numbers'),
    h('button', { class: `btn${tab === 'cards' ? ' on' : ''}`, onclick: () => (stopAuto(), (tab = 'cards'), app()) }, '🎟 Make cards'),
    h('button', { class: `btn${tab === 'players' ? ' on' : ''}`, onclick: () => (stopAuto(), (tab = 'players'), app()) }, '🏆 Players & leaderboard'),
    h('button', { class: 'btn', onclick: () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()) }, '⛶ Full screen'),
    liveDot);
  root.replaceChildren(tabs, tab === 'call' ? callerView() : tab === 'cards' ? cardsView() : playersView());
}

// the caller is the host: phones say hello, set names and call BINGO; it answers with the game
const sendState = () => room?.send('state', { called: S.called, title: S.title, game: S.game, names: S.names });
async function host() {
  liveDot.textContent = '';
  await joinRoom(S.code, {
    status: (ok) => ((liveDot.textContent = ok ? '🟢 Phones can link' : ''), ok && sendState()),
    hello: () => sendState(),
    name: ({ card, name }) => {
      const k = Math.round(Number(card));
      if (!(k >= 1 && k <= S.guests)) return;
      const n = String(name || '').trim().slice(0, 40);
      if (n) S.names[k] = n;
      else delete S.names[k];
      save();
      sendState();
      repaint();
    },
    bingo: ({ card }) => {
      const k = Math.round(Number(card));
      if (!(k >= 1 && k <= S.guests)) return;
      shout = k;
      ding();
      say(`Bingo from ${nameOf(k) || `card ${k}`}!`);
      if (tab !== 'call') ((tab = 'call'), app());
      else repaint();
    },
  });
}

// a win is recorded once per card per game
const recordWin = (k) => {
  if (S.wins.some((w) => w.card === k && w.game === S.game)) return;
  S.wins.push({ card: k, name: nameOf(k) || `Card ${k}`, game: S.game, at: Date.now() });
  save();
};

function callerView() {
  const ball = h('div', { class: 'b-ball' });
  const count = h('p', { class: 'muted' });
  const recent = h('div', { class: 'b-last' });
  const alertBox = h('div', {});
  const board = h('div', { class: 'b-board', 'aria-label': 'Numbers called' });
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
    result.replaceChildren(
      h('p', { class: won ? 'b-ok' : 'b-no' }, full ? `✅ ${label(k)}: full house!` : won ? `✅ ${label(k)} has bingo: ${lines.join(', ')}.` : `❌ ${label(k)} has no full line yet.`),
      won && h('button', { class: 'btn small primary', disabled: done, onclick: () => (recordWin(k), showCard(k)) }, done ? '🏆 Win recorded' : '🏆 Record the win'),
      h('div', { class: 'bcard', style: 'margin-top:8px' }, cardTable(card, S.called), h('div', { class: 'f' }, h('span', {}, label(k)), h('span', {}, `Set ${S.code}`))));
  };
  const paint = (pop) => {
    const n = S.called.at(-1);
    ball.replaceChildren(...(n ? [h('div', { class: 'l' }, letterFor(n)), h('div', { class: 'n' }, String(n))] : [h('div', { class: 'w' }, 'Press Next number to start')]));
    if (pop) (ball.classList.remove('pop'), void ball.offsetWidth, ball.classList.add('pop'));
    count.textContent = S.called.length >= MAX ? `All ${MAX} numbers are out.` : `Game ${S.game} · ${S.called.length} of ${MAX} called`;
    recent.replaceChildren(...S.called.slice(-6, -1).reverse().map((x) => h('span', {}, callName(x))));
    for (let x = 1; x <= MAX; x++) cells[x].className = `c${S.called.includes(x) ? ' on' : ''}${x === n ? ' last' : ''}`;
    autoBtn.textContent = timer ? '⏸ Stop auto-call' : '▶ Auto-call';
    alertBox.replaceChildren(...(shout
      ? [h('div', { class: 'card b-shout' }, h('strong', {}, `📣 BINGO! ${label(shout)}`), ' ',
          h('button', { class: 'btn small primary', onclick: () => { stopAuto(); cardNo.value = shout; showCard(shout); shout = null; paint(); } }, 'Check it'), ' ',
          h('button', { class: 'btn small', onclick: () => ((shout = null), paint()) }, 'Dismiss'))]
      : []));
  };
  const next = () => {
    const n = drawNext(S.called);
    if (n == null) return stopAuto(), paint();
    S.called.push(n);
    save();
    paint(true);
    ding();
    say(`${letterFor(n)}, ${n}`);
    sendState();
  };
  autoBtn.onclick = () => {
    if (timer) stopAuto();
    else if (S.called.length < MAX) (next(), (timer = setInterval(next, S.every * 1000)));
    paint();
  };
  const every = h('select', { 'aria-label': 'Seconds between calls', onchange: (e) => ((S.every = Number(e.target.value)), save(), timer && (stopAuto(), autoBtn.click())) },
    [5, 8, 12, 20, 30].map((s) => h('option', { value: s, selected: s === S.every }, `every ${s} s`)));
  const tick = (text, key) => h('label', { class: 'small' }, h('input', { type: 'checkbox', checked: S[key], onchange: (e) => ((S[key] = e.target.checked), save()) }), ` ${text}`);

  // check a winner: by card number (cards from Make cards) or by the numbers on it
  const checkByCard = () => {
    const k = Number(cardNo.value);
    if (!Number.isInteger(k) || k < 1 || k > 500) return result.replaceChildren(h('p', { class: 'b-no' }, 'Type the number printed on the card.'));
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
          h('button', { class: 'btn primary b-next', onclick: next, title: 'Space or Enter' }, 'Next number'),
          autoBtn, every),
        h('div', { class: 'b-row' },
          h('button', { class: 'btn small', onclick: () => (S.called.pop(), save(), paint(), sendState()) }, '↶ Undo last'),
          h('button', { class: 'btn small danger', onclick: () => {
            if (S.called.length && !confirm('Start a new game? The numbers called so far are cleared (names and wins stay).')) return;
            stopAuto();
            if (S.called.length) S.game += 1;
            S.called = [];
            shout = null;
            save(); paint(); sendState();
          } }, 'New game'),
          tick('🔔 Sound', 'sound'), tick('🗣 Say numbers', 'say')),
        h('p', { class: 'muted small', style: 'margin:10px 0 4px' }, 'Last calls'), recent)),
    board,
    h('div', { class: 'card b-check' },
      h('strong', {}, '🏆 Check a winner'),
      h('div', { class: 'b-row' }, cardNo, h('button', { class: 'btn', onclick: checkByCard }, 'Check card'), nums, h('button', { class: 'btn', onclick: checkByNumbers }, 'Check numbers')),
      h('p', { class: 'muted small', style: 'margin:0' }, `Card numbers check against card set ${S.code} (Make cards).`),
      result));
  repaint = () => paint();
  paint();
  return view;
}

// a card as a table; called numbers are shaded
function cardTable(card, called = []) {
  return h('table', {},
    h('tr', {}, [...LETTERS].map((L) => h('th', {}, L))),
    [0, 1, 2, 3, 4].map((r) => h('tr', {}, card.map((col) => (col[r] === 0 ? h('td', { class: 'free' }, 'FREE') : h('td', { class: called.includes(col[r]) ? 'hit' : null }, String(col[r])))))));
}
const cardBox = (card, k) =>
  h('div', { class: 'bcard' },
    h('div', { class: 't' }, S.title),
    cardTable(card),
    h('div', { class: 'f' }, h('span', {}, h('strong', {}, `Card ${k}`), ` · Set ${S.code}`, h('br'), 'Name: ______________', h('br'), 'Scan to link this card'), qr(cardUrl(k))));

function cardsView() {
  const guests = h('input', { type: 'number', min: 1, max: 500, value: S.guests, style: 'width:100px' });
  const title = h('input', { value: S.title, maxlength: 40, style: 'width:220px' });
  const code = h('input', { type: 'number', min: 1, value: S.code, style: 'width:110px' });
  const preview = h('div', { class: 'b-cards' });
  const printArea = document.getElementById('print');
  const make = () => {
    const oldCode = S.code;
    S.guests = Math.max(1, Math.min(500, Math.round(Number(guests.value) || 1)));
    S.title = title.value.trim() || 'ClassCode Bingo';
    S.code = Math.max(1, Math.round(Number(code.value) || newCode()));
    guests.value = S.guests;
    code.value = S.code;
    if (S.code !== oldCode) ((S.names = {}), host()); // names belong to a set of cards
    save();
    const cards = makeCards(S.code, S.guests);
    preview.replaceChildren(...cards.map((c, i) => cardBox(c, i + 1)));
    const sheets = [];
    for (let i = 0; i < cards.length; i += 2) sheets.push(h('div', { class: 'sheet' }, cardBox(cards[i], i + 1), cards[i + 1] && cardBox(cards[i + 1], i + 2)));
    printArea.replaceChildren(...sheets);
  };
  const view = h('div', {},
    h('div', { class: 'card' },
      h('h2', { style: 'margin-top:0' }, '🎟 Make bingo cards'),
      h('p', { class: 'muted' }, 'One different card for each guest: B 1-15, I 16-30, N 31-45, G 46-60, O 61-75, free centre. They print 2 to an A4 page (landscape). Each card has its number, set code and a QR code: an owner scans it on their phone to add the player’s name and follow the game on that card.'),
      h('div', { class: 'b-row' },
        h('label', {}, 'Guests ', guests),
        h('label', {}, 'Title ', title),
        h('label', {}, 'Set code ', code),
        h('button', { class: 'btn small', onclick: () => {
          if (Object.keys(S.names).length && !confirm('A new set makes new cards, and clears the names given to these cards.')) return;
          code.value = newCode();
          make();
        } }, 'New set'),
        h('button', { class: 'btn', onclick: make }, 'Make cards'),
        h('button', { class: 'btn primary', onclick: () => (make(), window.print()) }, '🖨 Print'))),
    preview);
  make();
  return view;
}

function playersView() {
  const list = h('div', {});
  const paint = () => {
    const board = leaderboard(S.wins);
    list.replaceChildren(
      h('div', { class: 'card' },
        h('h2', { style: 'margin-top:0' }, '🏆 Leaderboard'),
        board.length
          ? h('ol', { class: 'b-lead' }, board.map((p) => h('li', {}, h('strong', {}, p.name), ` · ${p.wins} win${p.wins === 1 ? '' : 's'}`)))
          : h('p', { class: 'muted' }, 'No wins yet. When a card is checked and has bingo, press 🏆 Record the win.'),
        S.wins.length > 0 && h('p', { class: 'muted small' }, S.wins.slice(-8).reverse().map((w) => `Game ${w.game}: ${w.name} (card ${w.card})`).join(' · ')),
        S.wins.length > 0 && h('button', { class: 'btn small danger', onclick: () => confirm('Clear the leaderboard?') && ((S.wins = []), save(), paint()) }, 'Clear leaderboard')),
      h('div', { class: 'card', style: 'margin-top:12px' },
        h('h2', { style: 'margin-top:0' }, '🙋 Players'),
        h('p', { class: 'muted small' }, `Names for the cards in set ${S.code}. Scanning a card’s QR code on an owner’s phone fills these in too.`),
        h('div', { class: 'b-names' }, Array.from({ length: S.guests }, (_, i) => i + 1).map((k) =>
          h('label', {}, `Card ${k} `, h('input', { value: nameOf(k), maxlength: 40, placeholder: 'Name', onchange: (e) => {
            const n = e.target.value.trim();
            if (n) S.names[k] = n;
            else delete S.names[k];
            save();
            sendState();
          } }))))));
  };
  repaint = () => document.activeElement?.closest?.('.b-names') || paint();
  paint();
  return list;
}

// ---- a card's QR code opened on an owner's phone: the card, live ----
function phoneCard() {
  const k = linked.card;
  const card = makeCards(linked.set, k)[k - 1];
  let called = [];
  let title = 'ClassCode Bingo';
  let names = {};
  const status = h('p', { class: 'muted small' }, 'Linking to the caller…');
  const head = h('h2', { style: 'margin:4px 0' });
  const now = h('p', { class: 'b-now' });
  const box = h('div', { class: 'bcard', style: 'width:auto;max-width:420px;margin:10px auto' });
  const name = h('input', { maxlength: 40, placeholder: 'Player’s name', style: 'flex:1' });
  const msg = h('p', { class: 'muted small' });
  const bingoBtn = h('button', { class: 'btn primary b-next', style: 'width:100%' });
  const paint = () => {
    const { lines, full } = cardWins(card, called);
    head.textContent = `${title} · Card ${k}${names[k] ? ` · ${names[k]}` : ''}`;
    const n = called.at(-1);
    now.textContent = n ? `Last call: ${callName(n)} · ${called.length} of ${MAX}` : 'Waiting for the first number…';
    box.replaceChildren(cardTable(card, called), h('div', { class: 'f' }, h('span', {}, `Card ${k}`), h('span', {}, `Set ${linked.set}`)));
    bingoBtn.disabled = !(full || lines.length);
    bingoBtn.textContent = full ? '📣 BINGO! Full house' : lines.length ? `📣 BINGO! ${lines.join(', ')}` : '📣 BINGO! (no full line yet)';
  };
  bingoBtn.onclick = () => (room?.send('bingo', { card: k }), (msg.textContent = room?.ok ? 'Sent to the caller.' : 'Not linked to the caller yet.'));
  root.replaceChildren(
    h('div', { style: 'max-width:460px;margin:0 auto;text-align:center' },
      head, status, now, box,
      h('div', { class: 'b-row' }, name, h('button', { class: 'btn', onclick: () => {
        room?.send('name', { card: k, name: name.value });
        names[k] = name.value.trim();
        msg.textContent = room?.ok ? 'Name sent to the caller.' : 'Not linked to the caller yet.';
        paint();
      } }, 'Save name')),
      bingoBtn, msg,
      h('p', { class: 'muted small' }, 'Numbers that have been called are shaded. This page follows the game on the caller’s screen.')));
  paint();
  joinRoom(linked.set, {
    status: (ok) => {
      status.textContent = ok ? 'Looking for the caller… (open classcode.net/bingo on the caller’s screen)' : 'Not linked: check the internet connection.';
      if (ok) room.send('hello', { card: k });
    },
    state: (p) => {
      called = Array.isArray(p.called) ? p.called.map(Number).filter((x) => x >= 1 && x <= MAX) : [];
      title = String(p.title || title).slice(0, 40);
      names = p.names && typeof p.names === 'object' ? p.names : {};
      if (document.activeElement !== name) name.value = names[k] || '';
      status.textContent = `🟢 Linked to the caller · Game ${Number(p.game) || 1}`;
      paint();
    },
  }).then((r) => r || (status.textContent = 'Live linking needs the ClassCode server.'));
}

// Space or Enter calls the next number on the caller (not while typing)
document.addEventListener('keydown', (e) => {
  if (tab !== 'call' || linked.card || !(e.key === ' ' || e.key === 'Enter') || e.target.closest?.('input, select, textarea, button, a')) return;
  e.preventDefault();
  root.querySelector('.b-next')?.click();
});

gate();
