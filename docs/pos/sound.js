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
  tap: () => tone(0, 1180, 0.05, 'square', 0.025),
  add: () => { tone(0, 1319, 0.08, 'square', 0.03); tone(0.07, 1760, 0.12, 'square', 0.03); },
  open: () => { tone(0, 784, 0.12); tone(0.1, 1175, 0.2); },
  coin: () => { tone(0, 2093, 0.05, 'square', 0.035); tone(0.07, 1568, 0.05, 'square', 0.03); tone(0.15, 2637, 0.2, 'triangle', 0.08); },
  note: () => { tone(0, 110, 0.3, 'sawtooth', 0.035, 170); tone(0.3, 1319, 0.12, 'square', 0.03); },
  print: () => { for (let i = 0; i < 11; i++) tone(i * 0.11, i % 2 ? 150 : 185, 0.07, 'sawtooth', 0.045); },
  ready: () => { tone(0, 784, 0.22); tone(0.16, 1047, 0.22); tone(0.32, 1319, 0.5); },
  order: () => { tone(0, 880, 0.18); tone(0.16, 1175, 0.18); tone(0.32, 880, 0.18); tone(0.48, 1175, 0.35); },
  late: () => { for (let i = 0; i < 4; i++) tone(i * 0.28, 988, 0.16, 'square', 0.12); },
  call: () => { for (let i = 0; i < 2; i++) { tone(i * 0.5, 1568, 0.22, 'triangle', 0.3); tone(i * 0.5 + 0.2, 1175, 0.3, 'triangle', 0.3); } },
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
