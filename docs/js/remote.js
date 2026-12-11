// ClassCode Remote (classcode.net/remote): tap a smartboard from a phone.
// The board runs the ClassCode Android app, which shows an 8-character code. Both join the
// Supabase Realtime broadcast channel "remote:<code>": this page sends "t" (a touch) and
// "ping"; the board answers "ping" with "board" (its name, screen size and Wi-Fi address).
// Here everyone gets the TAP button only (the board enforces that). Teachers, admins and
// owners who sign in can tap "⚡ Faster" to go to the board's own page on the home Wi-Fi with
// their sign-in, where they see the screen and can touch anywhere.
// Nothing is saved on the server. The code stays on this phone.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config.js';
import { startTestBoard, isTestCode } from './remote-test.js';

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
let board = null; // { name } once the board answers
let lan = null; // the board's address on its Wi-Fi
let lastSeen = 0;
let client = null;
let channel = null;
let subscribed = false;
let lookTimer = null;
let isStaff = false;
let testBoard = null; // the pretend board (test code), instead of a real one

const dot = (state) => ($('rm-dot').className = 'rm-dot' + (state ? ' ' + state : ''));
const buzz = () => {
  try {
    navigator.vibrate?.(12);
  } catch {
    /* no vibration */
  }
};

function getClient() {
  // The same sign-in as the rest of classcode.net (shared in this browser).
  client ||= supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { realtime: { vsn: '1.0.0' } });
  return client;
}

// ---------------------------------------------------------------- linking --
async function link() {
  unlink();
  if (await isTestCode(code)) {
    startTest();
    return;
  }
  if (!SUPABASE_URL || !window.supabase) {
    showLogin('The remote needs the ClassCode server, which this copy of the site does not have.');
    return;
  }
  board = null;
  dot('');
  channel = getClient().channel(`remote:${code}`, { config: { broadcast: { self: false, ack: false } } });
  channel.on('broadcast', { event: 'board' }, ({ payload }) => {
    const first = !board;
    board = { name: String(payload?.name || 'Smartboard') };
    lastSeen = Date.now();
    dot('ok');
    $('rm-name').textContent = `📺 ${board.name}`;
    document.title = `${board.name} · ClassCode Remote`;
    const sent = Number(payload?.t);
    if (sent > 0) $('rm-rtt').textContent = `⏱ ${Math.max(0, Date.now() - sent)} ms`;
    lan = (Array.isArray(payload?.lan) ? payload.lan : []).map(String).find((a) => /^\d{1,3}(\.\d{1,3}){3}:\d{1,5}$/.test(a)) || null;
    $('rm-fastbox').hidden = !lan;
    if (first) {
      save('cc-remote-code', code);
      showControls();
    }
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

// The test code links to a pretend board in this browser ("Simple OS"), so admins can try
// the remote without a smartboard. Nothing goes over the internet.
function startTest() {
  board = { name: 'Test board' };
  lan = null;
  dot('ok');
  $('rm-name').textContent = '🧪 Test board (Simple OS)';
  document.title = 'Test board · ClassCode Remote';
  $('rm-rtt').textContent = '⏱ 0 ms';
  $('rm-fastbox').hidden = true;
  $('rm-testhost').hidden = false;
  $('rm-ctl').classList.add('rm-testing');
  testBoard = startTestBoard($('rm-testhost'));
  testBoard.setStaff(isStaff);
  save('cc-remote-code', code);
  showControls();
}

function unlink() {
  if (testBoard) {
    testBoard.stop();
    testBoard = null;
    $('rm-testhost').hidden = true;
    $('rm-ctl').classList.remove('rm-testing');
  }
  clearTimeout(lookTimer);
  if (channel) client.removeChannel(channel);
  channel = null;
  subscribed = false;
}

function ping() {
  if (subscribed) channel.send({ type: 'broadcast', event: 'ping', payload: { t: Date.now() } });
}

function send(a) {
  if (testBoard) {
    testBoard.tap(a);
    return;
  }
  if (!subscribed || !board) return;
  channel.send({ type: 'broadcast', event: 't', payload: { a } });
}

setInterval(() => {
  if (document.hidden || !channel) return;
  ping();
  if (board) dot(Date.now() - lastSeen < 10000 ? 'ok' : 'bad');
}, 3000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) ping();
});

// ---------------------------------------------------- teacher sign-in --
async function checkSignIn() {
  if (!SUPABASE_URL || !window.supabase) {
    $('rm-staff').hidden = true;
    return;
  }
  const sb = getClient();
  const { data } = await sb.auth.getSession();
  const user = data?.session?.user;
  isStaff = false;
  if (user) {
    const { data: staff } = await sb.rpc('is_staff');
    isStaff = staff === true;
  }
  testBoard?.setStaff(isStaff);
  $('rm-signin').hidden = !!user;
  $('rm-signout').hidden = !user;
  $('rm-who').textContent = !user
    ? ''
    : isStaff
      ? `👩‍🏫 Signed in as ${user.email || 'a teacher'}. Now link the board below. On the board's Wi-Fi, ⚡ Faster then shows the board's screen so you can touch anywhere.`
      : 'Student accounts can only use the TAP button. Sign out and sign in with a staff account.';
  $('rm-linkedwho').textContent = !user
    ? 'Teachers, admins and owners: tap Code, sign in, then link again to get more than TAP.'
    : isStaff
      ? `👩‍🏫 Signed in as ${user.email || 'staff'}.`
      : 'Signed in as a student: TAP only.';
  $('rm-fast').textContent = isStaff ? '⚡ Faster + 🖥 see the screen (same Wi-Fi)' : '⚡ Faster: connect over this Wi-Fi';
}

$('rm-signbtn').onclick = () => {
  $('rm-signform').hidden = false;
  $('rm-signbtn').hidden = true;
  $('rm-email').focus();
};
$('rm-signform').onsubmit = async (e) => {
  e.preventDefault();
  $('rm-signmsg').textContent = 'Signing in…';
  const { error } = await getClient().auth.signInWithPassword({ email: $('rm-email').value.trim(), password: $('rm-password').value });
  $('rm-password').value = '';
  $('rm-signmsg').textContent = error ? 'That email and password did not work.' : '';
  await checkSignIn();
};
$('rm-signout').onclick = async () => {
  await getClient().auth.signOut();
  await checkSignIn();
};

// Go to the board's own page on the Wi-Fi, taking the code (and a teacher's sign-in) along.
// The part after # never leaves this phone except to the board itself.
$('rm-fast').onclick = async (e) => {
  e.preventDefault();
  if (!lan) return;
  let extra = '';
  if (isStaff) {
    const { data } = await getClient().auth.getSession();
    if (data?.session?.access_token) extra = `&t=${encodeURIComponent(data.session.access_token)}`;
  }
  location.href = `http://${lan}/#${code}${extra}`;
};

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
  checkSignIn().catch(() => {});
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

// ------------------------------------------------------------- TAP button --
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
  send('down');
  buzz();
});
const bigUp = (e) => {
  if (e.pointerId !== bigId) return;
  bigId = null;
  $('rm-big').classList.remove('down');
  send('up');
};
$('rm-big').addEventListener('pointerup', bigUp);
$('rm-big').addEventListener('pointercancel', bigUp);

// Space or Enter on a keyboard works like the TAP button.
let keyDown = false;
const isKey = (e) => e.key === ' ' || e.key === 'Enter';
document.addEventListener('keydown', (e) => {
  if ($('rm-ctl').hidden || !isKey(e) || ['INPUT', 'BUTTON', 'A', 'SUMMARY'].includes(e.target.tagName)) return;
  e.preventDefault();
  if (keyDown) return;
  keyDown = true;
  $('rm-big').classList.add('down');
  send('down');
});
document.addEventListener('keyup', (e) => {
  if (!keyDown || !isKey(e)) return;
  keyDown = false;
  $('rm-big').classList.remove('down');
  send('up');
});
document.addEventListener('contextmenu', (e) => {
  if (e.target === $('rm-big')) e.preventDefault();
});

// ------------------------------------------------------------------ start --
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
checkSignIn().catch(() => {});
