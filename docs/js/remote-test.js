// A pretend smartboard ("Simple OS") for trying ClassCode Remote without a real board.
// It runs only in this browser: nothing is sent anywhere. It follows the same rules as a
// real board: the TAP button taps the middle; signed-in teachers, admins and owners can also
// touch anywhere on the screen and use Back, Home and Apps.

const W = 960;
const H = 540;
const BAR = 44; // navigation bar at the bottom
const APPS = [
  { id: 'paint', name: 'Paint', icon: '🎨', x: 0.3 },
  { id: 'jump', name: 'Jump', icon: '🟦', x: 0.5 }, // in the middle, so TAP opens it
  { id: 'clock', name: 'Clock', icon: '🕒', x: 0.7 },
];

export function startTestBoard(host, { onLog } = {}) {
  host.innerHTML = `
    <div class="rm-testboard">
      <canvas width="${W}" height="${H}" aria-label="Pretend smartboard screen"></canvas>
    </div>
    <p class="muted rm-note rm-testnote"></p>`;
  const canvas = host.querySelector('canvas');
  const note = host.querySelector('.rm-testnote');
  const g = canvas.getContext('2d');
  const log = (m) => onLog?.(m);

  let staff = false;
  let app = 'home';
  let recent = [];
  let ripples = [];
  let raf = 0;
  let stopped = false;

  // ------------------------------------------------------------- the apps --
  const jump = { y: 0, vy: 0, holding: false, spikes: [], speed: 6, score: 0, best: 0, over: false, started: false, next: 60 };
  function resetJump() {
    Object.assign(jump, { y: 0, vy: 0, spikes: [], speed: 6, score: 0, over: false, started: false, next: 60 });
  }
  const paint = { lines: [], cur: null };

  function open(id) {
    app = id;
    if (id !== 'home' && id !== 'recents') recent = [id, ...recent.filter((r) => r !== id)].slice(0, 3);
    if (id === 'jump') resetJump();
    log(`opened ${id}`);
  }

  // ------------------------------------------------------------- touches --
  // x and y are 0..1 across and down the board, like the real app.
  function down(x, y) {
    const px = x * W;
    const py = y * H;
    ripples.push({ x: px, y: py, t: performance.now() });
    if (py > H - BAR) return navBar(px);
    if (app === 'home') {
      const hit = APPS.find((a) => Math.abs(px - a.x * W) < 70 && Math.abs(py - H * 0.48) < 80);
      if (hit) open(hit.id);
    } else if (app === 'recents') {
      const i = Math.floor((px - 120) / 250);
      if (px >= 120 && i >= 0 && i < recent.length && py > 120 && py < 400) open(recent[i]);
      else open('home');
    } else if (app === 'jump') {
      if (jump.over) return resetJump();
      jump.started = true;
      jump.holding = true;
      hop();
    } else if (app === 'paint') {
      if (px > W - 130 && py < 60) {
        paint.lines = [];
        return;
      }
      paint.cur = [[px, py]];
      paint.lines.push(paint.cur);
    }
  }
  function move(x, y) {
    if (app === 'paint' && paint.cur) paint.cur.push([x * W, y * H]);
  }
  function up() {
    jump.holding = false;
    paint.cur = null;
  }
  function key(k) {
    if (k === 'home') open('home');
    else if (k === 'recents') open('recents');
    else if (k === 'back') open('home');
  }
  function navBar(px) {
    if (px < W * 0.4) key('back');
    else if (px < W * 0.6) key('home');
    else key('recents');
  }
  function hop() {
    if (jump.y === 0) jump.vy = 15;
  }

  // ------------------------------------------------------------- drawing --
  const GROUND = H - BAR - 70;
  function tickJump() {
    if (!jump.started || jump.over) return;
    jump.vy -= 1;
    jump.y = Math.max(0, jump.y + jump.vy);
    if (jump.y === 0) {
      jump.vy = 0;
      if (jump.holding) hop(); // hold to keep jumping
    }
    jump.next -= 1;
    if (jump.next <= 0) {
      jump.spikes.push({ x: W + 20, n: Math.random() < 0.25 ? 2 : 1 });
      jump.next = 45 + Math.floor(Math.random() * 50);
    }
    for (const s of jump.spikes) s.x -= jump.speed;
    jump.spikes = jump.spikes.filter((s) => s.x > -80);
    jump.score += 1;
    jump.speed = 6 + Math.min(6, jump.score / 600);
    const left = 150;
    const right = 190;
    for (const s of jump.spikes) {
      const sl = s.x + 6;
      const sr = s.x + 34 * s.n - 6;
      if (right > sl && left < sr && jump.y < 26) {
        jump.over = true;
        jump.best = Math.max(jump.best, Math.floor(jump.score / 10));
      }
    }
  }

  function text(t, x, y, size, color = '#111827', align = 'center', weight = '600') {
    g.font = `${weight} ${size}px system-ui, sans-serif`;
    g.fillStyle = color;
    g.textAlign = align;
    g.textBaseline = 'middle';
    g.fillText(t, x, y);
  }
  function round(x, y, w, h, r, fill) {
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.fillStyle = fill;
    g.fill();
  }

  function drawHome() {
    const grad = g.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, '#dbeafe');
    grad.addColorStop(1, '#ede9fe');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
    text('Simple OS · test board', W / 2, 70, 26, '#1e3a8a');
    for (const a of APPS) {
      const cx = a.x * W;
      const cy = H * 0.48;
      round(cx - 60, cy - 60, 120, 120, 28, '#ffffff');
      text(a.icon, cx, cy - 4, 56, '#111827', 'center', '400');
      text(a.name, cx, cy + 86, 20, '#1f2937');
    }
  }
  function drawJump() {
    g.fillStyle = '#f0f9ff';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#94a3b8';
    g.fillRect(0, GROUND, W, H - GROUND);
    g.fillStyle = '#2563eb';
    g.fillRect(150, GROUND - 40 - jump.y, 40, 40);
    g.fillStyle = '#dc2626';
    for (const s of jump.spikes) {
      for (let i = 0; i < s.n; i++) {
        const x = s.x + i * 34;
        g.beginPath();
        g.moveTo(x, GROUND);
        g.lineTo(x + 17, GROUND - 34);
        g.lineTo(x + 34, GROUND);
        g.fill();
      }
    }
    text(`Score ${Math.floor(jump.score / 10)}`, 24, 34, 22, '#111827', 'left');
    if (jump.best) text(`Best ${jump.best}`, W - 24, 34, 22, '#475569', 'right');
    if (!jump.started) text('Tap to jump. Hold to keep jumping.', W / 2, 150, 28);
    if (jump.over) text('Ouch! Tap to try again', W / 2, 150, 32, '#b91c1c');
  }
  function drawPaint() {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, W, H);
    round(W - 120, 12, 108, 40, 10, '#e5e7eb');
    text('Clear', W - 66, 32, 18);
    g.strokeStyle = '#7c3aed';
    g.lineWidth = 6;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (const l of paint.lines) {
      g.beginPath();
      l.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      if (l.length === 1) g.lineTo(l[0][0] + 0.1, l[0][1]);
      g.stroke();
    }
    if (!paint.lines.length) text('Touch and drag to draw', W / 2, H / 2 - 20, 26, '#9ca3af');
  }
  function drawClock() {
    g.fillStyle = '#111827';
    g.fillRect(0, 0, W, H);
    const d = new Date();
    text(d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }), W / 2, H / 2 - 30, 96, '#f9fafb');
    text(d.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' }), W / 2, H / 2 + 50, 26, '#9ca3af', 'center', '400');
  }
  function drawRecents() {
    g.fillStyle = '#374151';
    g.fillRect(0, 0, W, H);
    if (!recent.length) text('No recent apps', W / 2, H / 2 - 20, 26, '#e5e7eb');
    recent.forEach((id, i) => {
      const a = APPS.find((p) => p.id === id);
      round(120 + i * 250 + 10, 120, 230, 280, 18, '#f9fafb');
      text(a.icon, 120 + i * 250 + 125, 230, 64, '#111827', 'center', '400');
      text(a.name, 120 + i * 250 + 125, 330, 22);
    });
  }
  function drawBar() {
    g.fillStyle = '#0f172a';
    g.fillRect(0, H - BAR, W, BAR);
    text('◀', W * 0.3, H - BAR / 2, 22, '#e2e8f0', 'center', '400');
    text('●', W * 0.5, H - BAR / 2, 22, '#e2e8f0', 'center', '400');
    text('▢', W * 0.7, H - BAR / 2, 24, '#e2e8f0', 'center', '400');
  }
  function drawRipples(now) {
    ripples = ripples.filter((r) => now - r.t < 400);
    for (const r of ripples) {
      const k = (now - r.t) / 400;
      g.beginPath();
      g.arc(r.x, r.y, 12 + k * 30, 0, Math.PI * 2);
      g.strokeStyle = `rgba(37, 99, 235, ${1 - k})`;
      g.lineWidth = 4;
      g.stroke();
    }
  }

  let last = 0;
  let spare = 0;
  function frame(now) {
    if (stopped) return;
    raf = requestAnimationFrame(frame);
    // the game runs at 60 steps a second whatever the screen's refresh rate
    spare = Math.min(100, spare + (last ? now - last : 16.7));
    last = now;
    while (spare >= 16.7) {
      if (app === 'jump') tickJump();
      spare -= 16.7;
    }
    ({ home: drawHome, jump: drawJump, paint: drawPaint, clock: drawClock, recents: drawRecents })[app]();
    drawBar();
    drawRipples(now);
  }
  raf = requestAnimationFrame(frame);

  // ------------------------------------------ touching the screen directly --
  let touchId = null;
  const where = (e) => {
    const r = canvas.getBoundingClientRect();
    return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))];
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (!staff || touchId !== null) return;
    e.preventDefault();
    touchId = e.pointerId;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* already gone */
    }
    down(...where(e));
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId === touchId) move(...where(e));
  });
  const lift = (e) => {
    if (e.pointerId !== touchId) return;
    touchId = null;
    up();
  };
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);

  function setStaff(on) {
    staff = !!on;
    canvas.classList.toggle('rm-touchable', staff);
    note.hidden = !staff; // guests just get the board and TAP
    note.textContent = staff
      ? 'Test board: touch the screen above to touch anywhere, or use TAP. On a real board you see this through ⚡ Faster.'
      : 'Test board: this stands in for the smartboard. TAP taps its middle. Teachers, admins and owners can sign in (top right) to touch anywhere.';
  }
  setStaff(false);

  return {
    // TAP button: always the middle, for everyone
    tap(a) {
      if (a === 'down') down(0.5, 0.5);
      else if (a === 'up') up();
    },
    key: (k) => staff && key(k),
    setStaff,
    get app() {
      return app;
    },
    stop() {
      stopped = true;
      cancelAnimationFrame(raf);
      host.innerHTML = '';
    },
  };
}

// The test code is kept as a SHA-256 hash so it isn't readable in the site's code.
const TEST_HASH = 'e529bb0e904664e9fcc930cb4d2b819eec20ad73d2a60c57390cee1e7354a620';
export async function isTestCode(code) {
  try {
    const bytes = new TextEncoder().encode(String(code));
    const hash = await crypto.subtle.digest('SHA-256', bytes);
    return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('') === TEST_HASH;
  } catch {
    return false;
  }
}
