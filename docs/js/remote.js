// ClassCode Remote (classcode.net/remote): tap a smartboard from a phone.
// The board runs the ClassCode Android app, which shows an 8-character code. Both join the
// Supabase Realtime broadcast channel "remote:<code>": this page sends "t" (a touch) and
// "ping"; the board answers "ping" with "board" (its name and screen size).
// Nothing is saved on the server. The code and big-button spot stay on this phone.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config.js';

/* global supabase */

const $ = (id) => document.getElementById(id);
const load = (k, d) => {
  try {
    const v = localStorage.getItem(k);
    return v === null ? d : JSON.parse(v);
  } catch {
    return d;
  }
};
const save = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* private mode */
  }
};
const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^0-9A-Z]/g, '');

let code = cleanCode(load('cc-remote-code', ''));
let spot = load('cc-remote-spot', { x: 0.5, y: 0.5 });
let board = null; // { name, w, h } once the board answers
let lastSeen = 0;
let client = null;
let channel = null;
let subscribed = false;
let lookTimer = null;

const dot = (state) => ($('rm-dot').className = 'rm-dot' + (state ? ' ' + state : ''));
const buzz = () => {
  try {
    navigator.vibrate?.(12);
  } catch {
    /* no vibration */
  }
};

// ---------------------------------------------------------------- linking --
function link() {
  unlink();
  if (!SUPABASE_URL || !window.supabase) {
    showLogin('The remote needs the ClassCode server, which this copy of the site does not have.');
    return;
  }
  client ||= supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    realtime: { vsn: '1.0.0' },
  });
  board = null;
  dot('');
  channel = client.channel(`remote:${code}`, { config: { broadcast: { self: false, ack: false } } });
  channel.on('broadcast', { event: 'board' }, ({ payload }) => {
    const first = !board;
    board = { name: String(payload?.name || 'Smartboard'), w: Number(payload?.w) || 16, h: Number(payload?.h) || 9 };
    lastSeen = Date.now();
    const sent = Number(payload?.t);
    if (sent > 0) $('rm-rtt').textContent = `⏱ ${Math.max(0, Date.now() - sent)} ms`;
    // The board's own address on the home Wi-Fi: much quicker, no internet in between.
    const lan = (Array.isArray(payload?.lan) ? payload.lan : []).map(String).find((a) => /^\d{1,3}(\.\d{1,3}){3}:\d{1,5}$/.test(a));
    $('rm-fastbox').hidden = !lan;
    if (lan) $('rm-fast').href = `http://${lan}/#${code}`;
    dot('ok');
    $('rm-name').textContent = `📺 ${board.name}`;
    document.title = `${board.name} · ClassCode Remote`;
    if (first) {
      save('cc-remote-code', code);
      showControls();
    }
    fit();
  });
  channel.subscribe((status) => {
    subscribed = status === 'SUBSCRIBED';
    if (subscribed) ping();
    else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') dot('bad');
  });
  clearTimeout(lookTimer);
  lookTimer = setTimeout(() => {
    if (!board) {
      showLogin("Can't find that board. Check the code, and that the ClassCode app on the board says 🟢 Ready.");
      unlink();
    }
  }, 8000);
}

function unlink() {
  clearTimeout(lookTimer);
  if (channel) client.removeChannel(channel);
  channel = null;
  subscribed = false;
}

function ping() {
  if (subscribed) channel.send({ type: 'broadcast', event: 'ping', payload: { t: Date.now() } });
}

function send(a, x, y) {
  if (!subscribed || !board) return;
  const payload = x == null ? { a } : { a, x: Math.round(x * 10000) / 10000, y: Math.round(y * 10000) / 10000 };
  channel.send({ type: 'broadcast', event: 't', payload });
}

// Check the board is still there.
setInterval(() => {
  if (document.hidden || !channel) return;
  ping();
  if (board) dot(Date.now() - lastSeen < 10000 ? 'ok' : 'bad');
}, 3000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) ping();
});

// ---------------------------------------------------------------- screens --
function showLogin(msg) {
  $('rm-ctl').hidden = true;
  $('rm-login').hidden = false;
  $('rm-forget').hidden = true;
  $('rm-msg').textContent = msg || '';
  $('rm-name').textContent = 'ClassCode Remote';
  $('rm-rtt').textContent = '';
  $('rm-fastbox').hidden = true;
  dot('');
}

function showControls() {
  $('rm-login').hidden = true;
  $('rm-ctl').hidden = false;
  $('rm-forget').hidden = false;
  fit();
}

function tryCode() {
  const c = cleanCode($('rm-code').value);
  if (c.length !== 8) {
    $('rm-msg').textContent = 'The code has 8 letters and numbers.';
    return;
  }
  code = c;
  $('rm-msg').textContent = 'Looking for the board…';
  link();
}

$('rm-go').onclick = tryCode;
$('rm-code').onkeydown = (e) => {
  if (e.key === 'Enter') tryCode();
};
$('rm-forget').onclick = () => {
  unlink();
  code = '';
  save('cc-remote-code', '');
  board = null;
  $('rm-code').value = '';
  showLogin();
};

// ------------------------------------------------------------------- tabs --
function tab(pad) {
  $('rm-t-big').setAttribute('aria-pressed', String(!pad));
  $('rm-t-pad').setAttribute('aria-pressed', String(pad));
  $('rm-big').hidden = pad;
  $('rm-bignote').hidden = pad;
  $('rm-padwrap').hidden = !pad;
  $('rm-padtools').hidden = !pad;
  save('cc-remote-tab', pad ? 'pad' : 'big');
  fit();
}
$('rm-t-big').onclick = () => tab(false);
$('rm-t-pad').onclick = () => tab(true);

function showSpot() {
  $('rm-spot').style.left = `${spot.x * 100}%`;
  $('rm-spot').style.top = `${spot.y * 100}%`;
  const middle = Math.abs(spot.x - 0.5) < 0.02 && Math.abs(spot.y - 0.5) < 0.02;
  $('rm-bignote').textContent =
    (middle ? 'Taps the middle of the board. ' : `Taps the spot you picked (${Math.round(spot.x * 100)}% across, ${Math.round(spot.y * 100)}% down). `) +
    'Hold it down to hold. Change the spot in Touchpad.';
}

// ------------------------------------------------------------- big button --
let bigId = null;
$('rm-big').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (bigId !== null) return;
  bigId = e.pointerId;
  try {
    $('rm-big').setPointerCapture(e.pointerId);
  } catch {
    /* already gone */
  }
  $('rm-big').classList.add('down');
  buzz();
  send('down', spot.x, spot.y);
});
const bigUp = (e) => {
  if (e.pointerId !== bigId) return;
  bigId = null;
  $('rm-big').classList.remove('down');
  send('up');
};
$('rm-big').addEventListener('pointerup', bigUp);
$('rm-big').addEventListener('pointercancel', bigUp);

// Space or Enter on a keyboard works like the big button.
let keyDown = false;
const isKey = (e) => e.key === ' ' || e.key === 'Enter';
document.addEventListener('keydown', (e) => {
  if ($('rm-ctl').hidden || !isKey(e) || e.target.tagName === 'INPUT' || e.target.tagName === 'BUTTON') return;
  e.preventDefault();
  if (keyDown) return;
  keyDown = true;
  $('rm-big').classList.add('down');
  send('down', spot.x, spot.y);
});
document.addEventListener('keyup', (e) => {
  if (!keyDown || !isKey(e)) return;
  keyDown = false;
  $('rm-big').classList.remove('down');
  send('up');
});

// --------------------------------------------------------------- touchpad --
function fit() {
  const wrap = $('rm-padwrap');
  if (wrap.hidden) return;
  const ratio = board ? board.w / board.h : 16 / 9;
  let w = wrap.clientWidth;
  let h = w / ratio;
  if (h > wrap.clientHeight) {
    h = wrap.clientHeight;
    w = h * ratio;
  }
  $('rm-pad').style.width = `${Math.floor(w)}px`;
  $('rm-pad').style.height = `${Math.floor(h)}px`;
}
window.addEventListener('resize', fit);

let padId = null;
let lastMove = 0;
const where = (e) => {
  const r = $('rm-pad').getBoundingClientRect();
  return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))];
};
const finger = (p) => {
  const f = $('rm-finger');
  f.style.display = p ? 'block' : 'none';
  if (p) {
    f.style.left = `${p[0] * 100}%`;
    f.style.top = `${p[1] * 100}%`;
  }
};
$('rm-pad').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  const p = where(e);
  if ($('rm-pick').checked) {
    spot = { x: p[0], y: p[1] };
    save('cc-remote-spot', spot);
    showSpot();
    $('rm-pick').checked = false;
    $('rm-pad').classList.remove('picking');
    buzz();
    return;
  }
  if (padId !== null) return;
  padId = e.pointerId;
  try {
    $('rm-pad').setPointerCapture(e.pointerId);
  } catch {
    /* already gone */
  }
  finger(p);
  buzz();
  send('down', p[0], p[1]);
});
$('rm-pad').addEventListener('pointermove', (e) => {
  if (e.pointerId !== padId) return;
  const p = where(e);
  finger(p);
  const now = Date.now();
  if (now - lastMove < 40) return;
  lastMove = now;
  send('move', p[0], p[1]);
});
const padUp = (e) => {
  if (e.pointerId !== padId) return;
  padId = null;
  const p = where(e);
  finger(null);
  send('move', p[0], p[1]);
  send('up');
};
$('rm-pad').addEventListener('pointerup', padUp);
$('rm-pad').addEventListener('pointercancel', padUp);
$('rm-pick').onchange = () => $('rm-pad').classList.toggle('picking', $('rm-pick').checked);

// ------------------------------------------------------------ system keys --
document.querySelectorAll('[data-key]').forEach((b) => {
  b.onclick = () => {
    buzz();
    send(b.dataset.key);
  };
});
document.addEventListener('contextmenu', (e) => {
  if (!$('rm-ctl').hidden) e.preventDefault();
});

// ------------------------------------------------------------------ start --
showSpot();
if (load('cc-remote-tab', 'big') === 'pad') tab(true);
const fromLink = cleanCode(decodeURIComponent(location.hash.slice(1)));
if (fromLink.length === 8) {
  history.replaceState(null, '', location.pathname);
  code = fromLink;
}
if (code.length === 8) {
  showLogin('Looking for the board…');
  $('rm-code').value = `${code.slice(0, 4)} ${code.slice(4)}`;
  link();
} else showLogin();
