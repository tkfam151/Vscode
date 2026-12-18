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
import { newSid, startMessage, frameMessage, stopMessage, frameSize, liveKeys, newKeyPair, sessionKey, seal, open as openSealed } from './screen-share.js';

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
const boardKeys = new Map(); // the board's sharing key -> when it was last heard
let share = null; // 🖥 my screen on the board, while sharing

const dot = (state) => ($('rm-dot').className = 'rm-dot' + (state ? ' ' + state : ''));
const buzz = () => {
  try {
    navigator.vibrate?.(12);
  } catch {
    /* no vibration */
  }
};

// A test code the owner made in the owner dashboard (Schools & CCAs → 🧪 Remote test codes).
async function ownerTestCode(c) {
  if (!SUPABASE_URL || !window.supabase) return false;
  try {
    const { data } = await getClient().rpc('is_remote_test_code', { p_code: c });
    return data === true;
  } catch {
    return false;
  }
}

function getClient() {
  // The same sign-in as the rest of classcode.net (shared in this browser).
  client ||= supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { realtime: { vsn: '1.0.0' } });
  return client;
}

// ---------------------------------------------------------------- linking --
async function link() {
  unlink();
  if ((await isTestCode(code)) || (await ownerTestCode(code))) {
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
    if (typeof payload?.key === 'string' && payload.key.length < 400) boardKeys.set(payload.key, Date.now());
    board.v = Number(payload?.v) || 1;
    board.screen = payload?.screen === true;
    showFast();
    showView();
    showShare();
    if (first) {
      save('cc-remote-code', code);
      showControls();
    }
  });
  channel.on('broadcast', { event: 'viewok' }, ({ payload }) => viewAnswer(payload));
  channel.on('broadcast', { event: 'vf' }, ({ payload }) => viewFrame(payload));
  channel.on('broadcast', { event: 'shared' }, ({ payload }) => {
    if (!share || payload?.s !== share.sid) return;
    if (!payload.ok) {
      stopShare(payload.why === 'closed' ? 'Someone pressed Stop showing on the board.' : 'The board only shows the screens of teachers, admins and owners.');
    } else if (!share.ok) {
      share.ok = true;
      clearTimeout(share.waiting);
      shareNote(`🖥 Your screen is on ${board?.name || 'the board'}. Keep this tab open while you share.`);
      startFrames();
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
  stopShare();
  boardKeys.clear();
  if (testBoard) {
    testBoard.stop();
    testBoard = null;
    $('rm-testhost').hidden = true;
    $('rm-ctl').classList.remove('rm-testing');
  }
  clearTimeout(lookTimer);
  stopView();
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
// Signed out (or a student): only TAP and the Sign in button. Staff also get ⚡ Faster.
async function checkSignIn() {
  if (!SUPABASE_URL || !window.supabase) {
    $('rm-signbtn').hidden = true;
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
  $('rm-signbtn').hidden = !!user;
  $('rm-signout').hidden = !user;
  $('rm-dash').hidden = !isStaff; // back to the ClassCode dashboard
  $('rm-who').hidden = !user;
  $('rm-who').textContent = !user ? '' : isStaff ? `👩‍🏫 ${user.email || 'Staff'}` : 'Student account: TAP only.';
  showFast();
  showShare();
  showView();
}
function showFast() {
  $('rm-fastbox').hidden = !(isStaff && lan && !testBoard);
}

// Sign in on the normal ClassCode sign-in page; the homepage sends this tab back here after.
$('rm-signbtn').onclick = () => {
  try {
    sessionStorage.setItem('cc-next', 'remote');
  } catch {
    /* private mode: they come back by hand */
  }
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

// ---------------------------------------------------- 🖥 share my screen --
// Teachers, admins and owners on a computer can show their screen on the board. The browser
// asks which screen, window or tab; pictures go to the board about 3 times a second, sealed so
// only the board can open them, and the board checks the sign-in first (screen-share.js,
// ShareView.java). With the test code the screen shows on the pretend board instead.
const canShare = () => !!navigator.mediaDevices?.getDisplayMedia;
const shareNote = (msg) => ($('rm-sharenote').textContent = msg);
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

// How the shared picture is sent: turned, cropped to fill a 16:9 board, sharper or faster, or paused
const shareOpts = { turn: 0, fill: false, quality: 'auto', paused: false };
const SIZES = {
  auto: [[1280, 0.5], [960, 0.5], [960, 0.35], [640, 0.35]],
  sharp: [[1600, 0.6], [1280, 0.55], [1280, 0.45], [960, 0.4]],
  game: [[854, 0.4], [640, 0.35], [480, 0.3]],
};
function showShareOpts() {
  $('rm-shareopts').hidden = !share;
  $('rm-turn').textContent = shareOpts.turn ? `⟳ Turned ${shareOpts.turn}°` : '⟳ Turn 90°';
  $('rm-fill').classList.toggle('on', shareOpts.fill);
  $('rm-fill').textContent = shareOpts.fill ? '⛶ Filling the board' : '⛶ Fill the board';
  $('rm-quality').value = shareOpts.quality;
  $('rm-pause').classList.toggle('on', shareOpts.paused);
  $('rm-pause').textContent = shareOpts.paused ? '▶ Carry on' : '⏸ Pause';
}
function shareOpt(change) {
  change();
  if (share) share.last = null; // send a fresh picture straight away
  showShareOpts();
}
$('rm-turn').onclick = () => shareOpt(() => (shareOpts.turn = (shareOpts.turn + 90) % 360));
$('rm-fill').onclick = () => shareOpt(() => (shareOpts.fill = !shareOpts.fill));
$('rm-quality').onchange = () => shareOpt(() => (shareOpts.quality = $('rm-quality').value));
$('rm-pause').onclick = () => shareOpt(() => (shareOpts.paused = !shareOpts.paused));

function showShare() {
  showShareOpts();
  $('rm-sharebox').hidden = !(isStaff && (board || testBoard));
  const b = $('rm-share');
  b.classList.toggle('on', !!share);
  b.textContent = share ? '⏹ Stop sharing' : '🖥 Share my screen to the board';
  b.disabled = !share && !canShare();
  if (!canShare()) shareNote("This browser can't share its screen (phones and tablets can't). Open classcode.net/remote on a computer, sign in and type the board's code.");
}

async function startShare() {
  if (share || !isStaff || !canShare()) return;
  const keys = testBoard ? [] : liveKeys(boardKeys);
  if (!testBoard && !keys.length) return shareNote('The ClassCode app on this board is too old to show your screen. Update it on the board from classcode.net/apk, then try again.');
  if (keys.length > 1) return shareNote('More than one board answered this code, so sharing is off to keep your screen private. Press New code on the board, then link again.');
  let stream;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 15, max: 30 } }, audio: false });
  } catch {
    return shareNote('Sharing was cancelled.');
  }
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.srcObject = stream;
  video.play().catch(() => {});
  const me = (share = { sid: newSid(), stream, video, key: null, ok: false, n: 0, last: null, lastAt: 0, busy: false });
  stream.getVideoTracks()[0]?.addEventListener('ended', () => share === me && stopShare('You stopped sharing.'));
  showShare();
  if (testBoard) {
    video.className = 'rm-testshare';
    $('rm-testhost').querySelector('.rm-testboard')?.append(video);
    return shareNote('Test board: your screen shows on the pretend board. On a real board it fills the screen.');
  }
  const { data } = await getClient().auth.getSession();
  const token = data?.session?.access_token;
  if (share !== me) return;
  if (!token) return stopShare('Sign in again, then share.');
  const { key, msg } = await startMessage(keys[0], me.sid, token);
  if (share !== me) return;
  me.key = key;
  channel.send({ type: 'broadcast', event: 'share', payload: msg });
  shareNote(`Asking ${board?.name || 'the board'}…`);
  me.waiting = setTimeout(() => {
    if (share === me && !me.ok) stopShare("The board didn't answer. Check the ClassCode app on the board is up to date (classcode.net/apk).");
  }, 12000);
}

// Pictures at most 60 KB (smaller or lower quality when the screen is busy), about 4 a second; a picture that
// hasn't changed is only sent again every 3 s. A worker keeps time, so it goes on in a background tab.
// Pictures come straight from the shared screen (ImageCapture), which keeps going when this tab is in
// the background, where a <video> can pause. A picture is only sent over the open connection and only
// when the last ones have left: when the phone falls behind, old pictures are dropped, never queued
// (a queue, or the slow web fallback a closed connection uses, is what made sharing lag and stay slow).
function shareSocket() {
  const rt = channel?.socket;
  return rt?.conn || rt?.socketAdapter?.getSocket?.()?.conn || null;
}

function roomToSend() {
  if (!subscribed || !channel?.socket?.isConnected?.()) return false;
  const ws = shareSocket();
  return !ws || !(ws.bufferedAmount > 120000);
}

function startFrames() {
  const me = share;
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d');
  const track = me.stream.getVideoTracks()[0];
  try {
    me.cap = track && 'ImageCapture' in window ? new ImageCapture(track) : null;
  } catch {
    me.cap = null;
  }
  const source = () => (me.bmp ? me.bmp : me.video.videoWidth ? me.video : null);
  const tick = async () => {
    const v = source();
    if (share !== me || me.busy || !v) return;
    if (!roomToSend()) return;
    const game = shareOpts.quality === 'game';
    const t0 = Date.now();
    if (t0 - (me.tickAt || 0) < (game ? 90 : 240)) return;
    me.tickAt = t0;
    if (shareOpts.paused) {
      // paused: the board keeps the last picture (sent again every 3 s so it doesn't close)
      if (me.last && t0 - me.lastAt >= 3000) {
        me.busy = true;
        try {
          me.lastAt = t0;
          const payload = await frameMessage(me.key, me.sid, me.n++, me.last);
          if (share === me && roomToSend()) channel.send({ type: 'broadcast', event: 'sf', payload });
        } finally {
          me.busy = false;
        }
      }
      return;
    }
    me.busy = true;
    try {
      const sw = v.videoWidth || v.width;
      const sh = v.videoHeight || v.height;
      const side = shareOpts.turn % 180 !== 0;
      let cw = side ? sh : sw; // the picture after turning
      let ch = side ? sw : sh;
      if (shareOpts.fill && cw && ch) {
        if (cw / ch > 16 / 9) cw = (ch * 16) / 9;
        else ch = (cw * 9) / 16;
      }
      let jpeg = null;
      for (const [max, q] of SIZES[shareOpts.quality] || SIZES.auto) {
        const { w, h } = frameSize(cw, ch, max);
        if (!w || !h) break;
        canvas.width = w;
        canvas.height = h;
        const s = w / cw;
        g.save();
        g.translate(w / 2, h / 2);
        g.rotate((shareOpts.turn * Math.PI) / 180);
        g.drawImage(v, (-sw * s) / 2, (-sh * s) / 2, sw * s, sh * s);
        g.restore();
        const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', q));
        if (blob && blob.size <= 60000) {
          jpeg = new Uint8Array(await blob.arrayBuffer());
          break;
        }
      }
      const now = Date.now();
      if (!jpeg || share !== me || (me.last && now - me.lastAt < 3000 && same(me.last, jpeg))) return;
      me.last = jpeg;
      me.lastAt = now;
      const payload = await frameMessage(me.key, me.sid, me.n++, jpeg);
      if (share === me && roomToSend()) channel.send({ type: 'broadcast', event: 'sf', payload });
    } finally {
      me.busy = false;
    }
  };
  // each new picture of the screen is drawn as soon as it arrives
  if (me.cap) {
    (async () => {
      while (share === me && me.cap) {
        try {
          const b = await me.cap.grabFrame();
          if (share !== me) {
            b.close?.();
            break;
          }
          const old = me.bmp;
          me.bmp = b;
          if (old && !me.busy) old.close?.();
          tick();
        } catch {
          if (share !== me || track?.readyState === 'ended') break;
          me.cap = null; // this browser can't: the <video> is used instead
          me.bmp?.close?.();
          me.bmp = null;
        }
      }
    })();
  }
  try {
    me.ticker = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 100)'], { type: 'text/javascript' })));
    me.ticker.onmessage = tick;
  } catch {
    const id = setInterval(tick, 100);
    me.ticker = { terminate: () => clearInterval(id) };
  }
}

// Back on this tab: send a fresh picture straight away
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && share) {
    share.last = null;
    share.video.play?.().catch(() => {});
  }
});

async function stopShare(msg) {
  const me = share;
  if (!me) return;
  share = null;
  clearTimeout(me.waiting);
  me.ticker?.terminate();
  me.cap = null;
  me.bmp?.close?.();
  me.bmp = null;
  me.stream.getTracks().forEach((t) => t.stop());
  me.video.remove();
  if (msg) shareNote(msg);
  showShare();
  const ch = channel;
  if (me.key && ch && subscribed) {
    try {
      ch.send({ type: 'broadcast', event: 'ss', payload: await stopMessage(me.key, me.sid) });
    } catch {
      /* the board hides it by itself after 15 s */
    }
  }
}

$('rm-share').onclick = () => (share ? stopShare('You stopped sharing.') : startShare().catch(() => (stopShare(), shareNote('Sharing could not start.'))));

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

// ------------------------------------- 🌍 see and touch from any network --
// A signed-in teacher's phone sees the board's screen and touches it over the internet (not only on
// the board's Wi-Fi). Sealed like Share my screen: the board checks the sign-in, then sends screen
// pictures ("vf") only this phone can open, and only opens touches ("vt") sealed by this phone.
let view = null; // { sid, key, n, url, last, keep }

function showView() {
  $('rm-viewbox').hidden = !(isStaff && board && board.v >= 2 && !testBoard);
}
const viewMsg = (m) => {
  $('rm-viewmsg').textContent = m || '';
  $('rm-viewmsg').hidden = !m;
};

async function startView() {
  if (view || !isStaff || !subscribed) return;
  const keys = liveKeys(boardKeys);
  if (keys.length !== 1) return ($('rm-viewnote').textContent = keys.length ? 'More than one board answered this code. Press New code on the board, then link again.' : 'The board app is too old. Update it on the board, then try again.');
  const { data } = await getClient().auth.getSession();
  const token = data?.session?.access_token;
  if (!token) return ($('rm-viewnote').textContent = 'Sign in again, then try.');
  const sid = newSid();
  const mine = await newKeyPair();
  const key = await sessionKey(mine.pair.privateKey, keys[0]);
  view = { sid, key, n: 0, last: 0, chain: Promise.resolve() };
  $('rm-viewer').hidden = false;
  $('rm-view').hidden = true;
  viewMsg('Asking the board…');
  channel.send({ type: 'broadcast', event: 'view', payload: { s: sid, k: mine.pub, ...(await seal(key, String(token), `view:${sid}`)) } });
  view.keep = setInterval(() => vsend('keep'), 5000);
  view.wait = setTimeout(() => view && !view.ok && viewMsg("The board didn't answer. Check it says 🟢 Ready, then try again."), 8000);
}

function viewAnswer(p) {
  if (!view || p?.s !== view.sid) return;
  if (!p.ok) {
    stopView();
    $('rm-viewnote').textContent = 'The board only lets teachers, admins and owners see its screen.';
    return;
  }
  view.ok = true;
  clearTimeout(view.wait);
  viewMsg(p.screen ? 'Waiting for the first picture…' : 'Screen view is off on the board. On the board, open ClassCode and tap Turn on screen view. The arrows and OK work already.');
}

async function viewFrame(p) {
  const v = view;
  if (!v || p?.s !== v.sid || !(p.n > v.last)) return;
  try {
    const jpeg = await openSealed(v.key, p.iv, p.c, `vf:${v.sid}:${p.n}`);
    if (view !== v || p.n <= v.last) return; // a newer picture got here first: skip this one
    v.last = p.n;
    const url = URL.createObjectURL(new Blob([jpeg], { type: 'image/jpeg' }));
    const img = $('rm-shot');
    img.onload = () => {
      if (v.url && v.url !== url) URL.revokeObjectURL(v.url);
      v.url = url;
    };
    img.src = url;
    viewMsg('');
  } catch {
    /* not for this phone */
  }
}

// Touches and keys go one after another, each sealed with a number that only goes up.
function vsend(a, x, y) {
  const v = view;
  if (!v || !subscribed) return;
  v.chain = v.chain.then(async () => {
    const n = ++v.n;
    const text = x == null ? a : `${a},${x.toFixed(4)},${y.toFixed(4)}`;
    channel.send({ type: 'broadcast', event: 'vt', payload: { s: v.sid, n, ...(await seal(v.key, text, `t:${v.sid}:${n}`)) } });
  }).catch(() => {});
}

async function stopView() {
  const v = view;
  view = null;
  if (!v) return;
  clearInterval(v.keep);
  clearTimeout(v.wait);
  $('rm-viewer').hidden = true;
  $('rm-view').hidden = false;
  $('rm-shot').removeAttribute('src');
  if (v.url) URL.revokeObjectURL(v.url);
  try {
    if (channel && subscribed) channel.send({ type: 'broadcast', event: 'vs', payload: { s: v.sid, ...(await seal(v.key, 'stop', `stop:${v.sid}`)) } });
  } catch {
    /* gone already */
  }
}

// Where on the board a finger on the picture is (0..1 each way), allowing for the black bars.
function spotOn(e) {
  const img = $('rm-shot');
  const r = img.getBoundingClientRect();
  const w = img.naturalWidth, h = img.naturalHeight;
  if (!w || !h) return null;
  const f = Math.min(r.width / w, r.height / h);
  const left = r.left + (r.width - w * f) / 2, top = r.top + (r.height - h * f) / 2;
  const x = (e.clientX - left) / (w * f), y = (e.clientY - top) / (h * f);
  return x < 0 || x > 1 || y < 0 || y > 1 ? null : { x, y };
}
let viewFinger = null, lastMove = 0;
$('rm-screen').addEventListener('pointerdown', (e) => {
  if (e.target.closest('#rm-exitbig')) return;
  const at = spotOn(e);
  if (!at || viewFinger !== null) return;
  e.preventDefault();
  viewFinger = e.pointerId;
  try {
    $('rm-screen').setPointerCapture(e.pointerId);
  } catch {
    /* gone */
  }
  buzz();
  vsend('down', at.x, at.y);
});
$('rm-screen').addEventListener('pointermove', (e) => {
  if (e.pointerId !== viewFinger || Date.now() - lastMove < 40) return;
  const at = spotOn(e);
  if (!at) return;
  lastMove = Date.now();
  vsend('move', at.x, at.y);
});
const viewUp = (e) => {
  if (e.pointerId !== viewFinger) return;
  viewFinger = null;
  vsend('up');
};
$('rm-screen').addEventListener('pointerup', viewUp);
$('rm-screen').addEventListener('pointercancel', viewUp);
document.querySelectorAll('#rm-viewer [data-k]').forEach((b) => {
  b.onclick = () => {
    buzz();
    vsend(b.dataset.k);
  };
});
$('rm-view').onclick = () => startView().catch(() => stopView());
$('rm-viewstop').onclick = () => stopView();
$('rm-exitbig').onclick = () => {
  $('rm-screen').classList.remove('rm-big-screen');
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
};
// ⛶ The picture fills the phone, turned sideways (for games like Geometry Dash). Back or ✕ leaves.
$('rm-land').onclick = async () => {
  const el = $('rm-screen');
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else {
      await el.requestFullscreen();
      await screen.orientation?.lock?.('landscape');
    }
  } catch {
    el.classList.toggle('rm-big-screen'); // iPhones: no full screen for pages, so fill the window instead
  }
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
