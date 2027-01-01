// 📷 classcode.net/pos: reading a coupon's QR code with the device's camera. The camera opens only after a tap, the
// screen says that it's on, and it stops as soon as a code is read, when the customer leaves, or after a short while.
// Each picture is looked at on this device and forgotten: none is kept or sent.
export const SCAN = 30; // seconds
export const canScan = () => !!navigator.mediaDevices?.getUserMedia;

/** What a QR code says: { code } for a coupon, 'card' for a member's card, '' for anything else. As the till reads them. */
export function couponIn(text) {
  const raw = String(text ?? '').trim();
  if (/^MENDOWA-MEMBER:/i.test(raw)) return 'card';
  const code = (/[?&]coupon=([A-Za-z0-9]+)/.exec(raw)?.[1] ?? raw.replace(/^MENDOWA-VOUCHER:/i, '')).toUpperCase();
  return /^V[A-Z0-9]{5}$/.test(code) ? { code } : '';
}

let reader = null;
/** jsQR (docs/vendor/jsqr), loaded the first time it's needed. */
const loadReader = () => (reader ||= new Promise((done, fail) => {
  if (globalThis.jsQR) return done(globalThis.jsQR);
  const s = Object.assign(document.createElement('script'), { src: new URL('../vendor/jsqr/jsQR.js', import.meta.url).href, onload: () => done(globalThis.jsQR), onerror: () => { s.remove(); reader = null; fail(new Error('no reader')); } });
  document.head.append(s);
}));

/**
 * One go with the camera. `side` is 'user' for the one that faces the customer, or 'environment'.
 * onText(text) when a code was read, onEnd('none' | 'no') when time is up or the camera can't be used, changed() when
 * it goes on. It calls one of onText and onEnd once, and neither after stop().
 */
export function camera({ side, onText, onEnd, changed }) {
  const video = Object.assign(document.createElement('video'), { muted: true, playsInline: true, autoplay: true });
  video.setAttribute('playsinline', '');
  const me = { video, on: false, many: false, mirror: side === 'user', left: SCAN, stop: () => end() };
  let stream = null;
  let over = false;
  let timer = 0;
  let clock = 0;
  const end = (tell, ...x) => {
    if (over) return;
    over = true;
    clearTimeout(timer);
    clearInterval(clock);
    document.removeEventListener('visibilitychange', hidden);
    me.on = false;
    off(stream);
    video.srcObject = null;
    tell?.(...x);
  };
  const off = (s) => s?.getTracks().forEach((track) => track.stop());
  const hidden = () => { if (document.hidden) end(onEnd, 'none'); };
  document.addEventListener('visibilitychange', hidden);

  (async () => {
    try {
      const got = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: side }, width: { ideal: 1280 }, height: { ideal: 720 } } });
      if (over) return off(got); // the customer left while the device was asking
      stream = got;
      stream.getVideoTracks()[0].addEventListener('ended', () => end(onEnd, 'no')); // unplugged, or taken by another app
      video.srcObject = stream;
      const [read, list] = await Promise.all([loadReader(), navigator.mediaDevices.enumerateDevices().catch(() => []), video.play().catch(() => {})]);
      if (over) return;
      Object.assign(me, { on: true, many: list.filter((d) => d.kind === 'videoinput').length > 1 });
      clock = setInterval(() => { me.left -= 1; if (me.left <= 0) end(onEnd, 'none'); }, 1000);
      changed();
      look(read);
    } catch { end(onEnd, 'no'); }
  })();

  // the whole picture and its middle take turns: the middle finds a small code, or one that is held far away
  const box = document.createElement('canvas');
  const g = box.getContext('2d', { willReadFrequently: true });
  let close = false;
  function look(read) {
    if (over) return;
    const { videoWidth: w, videoHeight: h } = video;
    if (w && h && video.readyState >= 2) {
      close = !close;
      const [cw, ch] = close ? [Math.min(w, h) * 0.7, Math.min(w, h) * 0.7] : [w, h];
      const k = Math.min(1, 720 / Math.max(cw, ch));
      box.width = Math.round(cw * k);
      box.height = Math.round(ch * k);
      g.drawImage(video, (w - cw) / 2, (h - ch) / 2, cw, ch, 0, 0, box.width, box.height);
      const found = read(g.getImageData(0, 0, box.width, box.height).data, box.width, box.height, { inversionAttempts: 'dontInvert' });
      if (found?.data) { g.clearRect(0, 0, box.width, box.height); return end(onText, found.data); }
    }
    timer = setTimeout(look, 90, read);
  }
  return me;
}
