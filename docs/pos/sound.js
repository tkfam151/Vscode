// 🔔 classcode.net/pos: small sounds, made here with no files.
let ctx = null;
const tone = (at, hz, long, type = 'triangle', loud = 0.16, to = hz) => {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  const t = ctx.currentTime + at;
  o.type = type;
  o.frequency.setValueAtTime(hz, t);
  o.frequency.exponentialRampToValueAtTime(to, t + long);
  g.gain.setValueAtTime(loud, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + long);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + long);
};
const SOUNDS = {
  tap: () => tone(0, 520, 0.05, 'triangle', 0.08),
  top: () => tone(0, 300, 0.14, 'sine', 0.2, 120),
  add: () => { tone(0, 660, 0.09); tone(0.07, 990, 0.16); },
  coin: () => { tone(0, 1568, 0.07, 'square', 0.04); tone(0.06, 2093, 0.22, 'square', 0.04); },
  open: () => { tone(0, 220, 0.35, 'sine', 0.12, 440); tone(0.18, 659, 0.3); },
  print: () => { for (let i = 0; i < 11; i++) tone(i * 0.11, i % 2 ? 150 : 185, 0.07, 'sawtooth', 0.045); },
  ready: () => { tone(0, 784, 0.22); tone(0.16, 1047, 0.22); tone(0.32, 1319, 0.5); },
  no: () => tone(0, 170, 0.25, 'square', 0.05),
};
export function play(name, on) {
  if (!on) return;
  try {
    ctx ||= new AudioContext();
    if (ctx.state === 'suspended') ctx.resume();
    SOUNDS[name]();
  } catch { /* no sound on this device */ }
}
