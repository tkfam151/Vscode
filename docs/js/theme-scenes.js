// 🖼 The banner pictures for the themes: small flat scenes drawn as SVG (hills, water, a moon,
// trees...). Shapes are placed from a fixed seed, so every visit draws the same picture.

const W = 1200;
const H = 64;

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const n = (x) => Math.round(x * 10) / 10;

/** A rolling line across the banner, filled down to the bottom. */
function ground(y, amp, colour, seed, { step = 24, fr = 1 } = {}) {
  const r = seeded(seed);
  const p1 = r() * 6;
  const p2 = r() * 6;
  let d = `M0 ${H}`;
  for (let x = 0; x <= W; x += step) d += ` L${x} ${n(y + amp * (Math.sin((x / W) * 7 * fr + p1) * 0.6 + Math.sin((x / W) * 17 * fr + p2) * 0.4))}`;
  return `<path d="${d} L${W} ${H}Z" fill="${colour}"/>`;
}

/** Points spread across the banner that keep clear of the name label on the left. */
function spots(count, seed, { y0 = 6, y1 = 40, skip = [130, 330] } = {}) {
  const r = seeded(seed);
  const out = [];
  for (let i = 0; out.length < count && i < count * 8; i++) {
    const x = r() * W;
    if (x > skip[0] && x < skip[1]) continue;
    out.push([n(x), n(y0 + r() * (y1 - y0)), r()]);
  }
  return out;
}

const stars = (count, colour, seed, opts) => spots(count, seed, opts).map(([x, y, k]) => `<circle cx="${x}" cy="${y}" r="${n(0.6 + k * 1.1)}" fill="${colour}" opacity="${n(0.5 + k * 0.5)}"/>`).join('');
const moon = (x, y, r, colour, sky) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${colour}"/>` + (sky ? `<circle cx="${x + r * 0.45}" cy="${y - r * 0.25}" r="${r * 0.85}" fill="${sky}"/>` : '');
const sun = (x, y, r, colour) =>
  `<g stroke="${colour}" stroke-width="2.4" stroke-linecap="round">${Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2;
    return `<line x1="${n(x + Math.cos(a) * (r + 4))}" y1="${n(y + Math.sin(a) * (r + 4))}" x2="${n(x + Math.cos(a) * (r + 9))}" y2="${n(y + Math.sin(a) * (r + 9))}"/>`;
  }).join('')}</g><circle cx="${x}" cy="${y}" r="${r}" fill="${colour}"/>`;
const pine = (x, base, s, colour, snow) =>
  `<g transform="translate(${n(x)} ${n(base)}) scale(${n(s)})"><rect x="-1.5" y="-4" width="3" height="5" fill="#5b3a1e"/><path d="M0 -30 L9 -14 L5 -14 L12 -4 L-12 -4 L-5 -14 L-9 -14Z" fill="${colour}"/>${snow ? `<path d="M0 -30 L4 -23 L-4 -23Z" fill="${snow}"/>` : ''}</g>`;
const roundTree = (x, base, s, leaf) => `<g transform="translate(${n(x)} ${n(base)}) scale(${n(s)})"><rect x="-1.5" y="-10" width="3" height="11" fill="#6b4423"/><circle cx="0" cy="-16" r="9" fill="${leaf}"/><circle cx="-5" cy="-12" r="6" fill="${leaf}"/><circle cx="5" cy="-12" r="6" fill="${leaf}"/></g>`;
const bat = (x, y, s, colour) => `<path transform="translate(${n(x)} ${n(y)}) scale(${n(s)})" fill="${colour}" d="M0 2C-3-2-8-3-12-1-10 0-10 2-11 3-8 2-6 3-5 5-3 3-1 3 0 4 1 3 3 3 5 5 6 3 8 2 11 3 10 2 10 0 12-1 8-3 3-2 0 2Z"/>`;
const pumpkin = (x, base, s) => `<g transform="translate(${n(x)} ${n(base)}) scale(${n(s)})"><rect x="-1" y="-15" width="2.4" height="4" rx="1" fill="#3f6212"/><ellipse cx="-4" cy="-6" rx="5" ry="6" fill="#ea580c"/><ellipse cx="4" cy="-6" rx="5" ry="6" fill="#ea580c"/><ellipse cx="0" cy="-6" rx="5" ry="6.4" fill="#f97316"/></g>`;
const lantern = (x, len, s) => `<g transform="translate(${n(x)} 0)"><line x1="0" y1="0" x2="0" y2="${len}" stroke="#fcd34d" stroke-width="1"/><g transform="translate(0 ${len}) scale(${n(s)})"><rect x="-4" y="-1" width="8" height="3" fill="#fbbf24"/><ellipse cx="0" cy="9" rx="9" ry="8" fill="#ef4444"/><path d="M-3 1.5Q-5 9-3 16.5M3 1.5Q5 9 3 16.5" stroke="#b91c1c" stroke-width="1" fill="none"/><rect x="-4" y="16" width="8" height="3" fill="#fbbf24"/><line x1="0" y1="19" x2="0" y2="25" stroke="#fbbf24" stroke-width="1.6"/></g></g>`;
const burst = (x, y, r, colour) =>
  `<g stroke="${colour}" stroke-width="1.6" stroke-linecap="round">${Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    return `<line x1="${n(x + Math.cos(a) * r * 0.35)}" y1="${n(y + Math.sin(a) * r * 0.35)}" x2="${n(x + Math.cos(a) * r)}" y2="${n(y + Math.sin(a) * r)}"/>`;
  }).join('')}</g><circle cx="${x}" cy="${y}" r="1.6" fill="${colour}"/>`;
const flower = (x, y, s, petal, mid = '#facc15') => `<g transform="translate(${n(x)} ${n(y)}) scale(${n(s)})">${[0, 72, 144, 216, 288].map((a) => `<circle cx="${n(Math.cos((a * Math.PI) / 180) * 3.2)}" cy="${n(Math.sin((a * Math.PI) / 180) * 3.2)}" r="2.6" fill="${petal}"/>`).join('')}<circle r="1.8" fill="${mid}"/></g>`;
const drop = (x, y, s, colour) => `<path transform="translate(${n(x)} ${n(y)}) scale(${n(s)}) rotate(${n(-20 + s * 30)})" fill="${colour}" d="M0-7C3-2 4.5 0.5 4.5 2.5A4.5 4.5 0 0 1-4.5 2.5C-4.5 0.5-3-2 0-7Z"/>`;
const fish = (x, y, s, colour, flip) => `<g transform="translate(${n(x)} ${n(y)}) scale(${flip ? -s : s} ${s})"><ellipse rx="8" ry="4.5" fill="${colour}"/><path d="M7 0L13-5 13 5Z" fill="${colour}"/><circle cx="-4.5" cy="-1" r="1" fill="#0f172a"/></g>`;
const planet = (x, y, r, body, ring) => `<g transform="translate(${x} ${y}) rotate(-18)"><ellipse rx="${r * 1.9}" ry="${r * 0.45}" fill="none" stroke="${ring}" stroke-width="2"/><circle r="${r}" fill="${body}"/><path d="M${-r * 1.9} 0A${r * 1.9} ${r * 0.45} 0 0 0 ${r * 1.9} 0" fill="none" stroke="${ring}" stroke-width="2"/></g>`;
const molecule = (x, y, s, a, b) => `<g transform="translate(${n(x)} ${n(y)}) scale(${n(s)})" stroke="${a}" stroke-width="1.5"><line x1="0" y1="0" x2="12" y2="-7"/><line x1="0" y1="0" x2="12" y2="8"/><line x1="0" y1="0" x2="-11" y2="3"/><circle r="5" fill="${a}"/><circle cx="12" cy="-7" r="3.4" fill="${b}"/><circle cx="12" cy="8" r="3.4" fill="${b}"/><circle cx="-11" cy="3" r="3.4" fill="${b}"/></g>`;
const krathong = (x, y, s) => `<g transform="translate(${n(x)} ${n(y)}) scale(${n(s)})"><circle cy="-9" r="7" fill="#fde68a" opacity=".25"/><path d="M-9 0Q0 4 9 0L6-4-6-4Z" fill="#65a30d"/><path d="M-6-4L-3-9 0-4 3-9 6-4Z" fill="#f9a8d4"/><rect x="-0.6" y="-13" width="1.2" height="5" fill="#fef3c7"/><circle cy="-14" r="1.6" fill="#fbbf24"/><line x1="-7" y1="4" x2="7" y2="4" stroke="#fde68a" stroke-width="1" opacity=".6"/></g>`;

const SCENES = {
  jan: () =>
    `<rect width="${W}" height="${H}" fill="#1e1b4b"/>` +
    stars(60, '#e0e7ff', 11) +
    spots(9, 12, { y0: 14, y1: 30 }).map(([x, y, k], i) => burst(x, y, 9 + k * 8, ['#fbbf24', '#f472b6', '#5eead4'][i % 3])).join('') +
    ground(52, 3, '#312e81', 13, { step: 40 }) +
    // a row of buildings
    spots(40, 14, { y0: 40, y1: 52, skip: [0, 0] }).map(([x, y, k]) => `<rect x="${x}" y="${y}" width="${n(14 + k * 18)}" height="${H - y}" fill="#0f0c33"/>`).join(''),
  feb: () =>
    `<rect width="${W}" height="${H}" fill="#b91c1c"/>` +
    stars(50, '#fcd34d', 21, { y0: 4, y1: 60 }) +
    spots(12, 22, { y0: 0, y1: 1 }).map(([x, , k]) => lantern(x, n(4 + k * 14), 0.9 + k * 0.35)).join('') +
    `<path d="M0 ${H - 3}H${W}" stroke="#fbbf24" stroke-width="3"/>`,
  mar: () =>
    `<rect width="${W}" height="${H}" fill="#fce7f3"/>` +
    ground(40, 6, '#bbf7d0', 31) +
    ground(50, 5, '#86efac', 32) +
    spots(46, 33, { y0: 44, y1: 60, skip: [0, 0] }).map(([x, y, k], i) => flower(x, y, 0.7 + k * 0.5, ['#ec4899', '#f9a8d4', '#ffffff', '#c084fc'][i % 4])).join('') +
    spots(5, 34, { y0: 10, y1: 30 }).map(([x, y, k]) => `<g transform="translate(${x} ${y}) rotate(${n(k * 30 - 15)})"><ellipse cx="-4" cy="0" rx="4" ry="3" fill="#a78bfa"/><ellipse cx="4" cy="0" rx="4" ry="3" fill="#a78bfa"/><rect x="-0.6" y="-3" width="1.2" height="6" fill="#4c1d95"/></g>`).join(''),
  apr: () =>
    `<rect width="${W}" height="${H}" fill="#e0f2fe"/>` +
    spots(40, 41, { y0: 6, y1: 36 }).map(([x, y, k]) => drop(x, y, 0.6 + k * 0.8, k > 0.5 ? '#38bdf8' : '#7dd3fc')).join('') +
    ground(42, 4, '#7dd3fc', 42, { fr: 2.4 }) +
    ground(49, 4, '#0ea5e9', 43, { fr: 3 }) +
    ground(56, 3, '#0369a1', 44, { fr: 3.6 }),
  may: () =>
    `<rect width="${W}" height="${H}" fill="#ecfccb"/>` +
    sun(1080, 20, 10, '#facc15') +
    ground(40, 7, '#a3e635', 51) +
    spots(18, 52, { y0: 44, y1: 50, skip: [0, 0] }).map(([x, y, k]) => roundTree(x, y + 4, 0.65 + k * 0.5, k > 0.5 ? '#15803d' : '#16a34a')).join('') +
    ground(54, 4, '#4d7c0f', 53),
  jun: () =>
    `<rect width="${W}" height="${H}" fill="#0e7490"/>` +
    `<rect width="${W}" height="${H / 2}" fill="#0891b2"/>` +
    ground(30, 3, '#0e7490', 61, { fr: 3 }) +
    spots(26, 62, { y0: 6, y1: 50 }).map(([x, y, k]) => `<circle cx="${x}" cy="${y}" r="${n(1.2 + k * 2.6)}" fill="none" stroke="#a5f3fc" stroke-width="1" opacity=".8"/>`).join('') +
    spots(9, 63, { y0: 22, y1: 48 }).map(([x, y, k], i) => fish(x, y, 0.8 + k * 0.6, ['#fb923c', '#fde047', '#f472b6'][i % 3], i % 2)).join('') +
    ground(58, 3, '#fde68a', 64, { step: 40 }) +
    spots(10, 65, { y0: 56, y1: 58, skip: [0, 0] }).map(([x, y, k]) => `<path d="M${x} ${H}q-3 -${n(10 + k * 10)} 2 -${n(14 + k * 12)}" stroke="#16a34a" stroke-width="2.5" fill="none" stroke-linecap="round"/>`).join(''),
  jul: () =>
    `<rect width="${W}" height="${H}" fill="#0f0a2e"/>` +
    stars(120, '#ffffff', 71, { y0: 2, y1: 62 }) +
    planet(980, 30, 11, '#f472b6', '#fbbf24') +
    moon(560, 24, 12, '#fef3c7', '#0f0a2e') +
    `<circle cx="420" cy="44" r="6" fill="#60a5fa"/><circle cx="1140" cy="16" r="4" fill="#a78bfa"/>` +
    `<g transform="translate(760 34) rotate(40)"><path d="M0-12C4-8 4 2 3 6H-3C-4 2-4-8 0-12Z" fill="#e5e7eb"/><circle cy="-3" r="2" fill="#60a5fa"/><path d="M-3 2L-7 8H-3ZM3 2L7 8H3Z" fill="#ef4444"/><path d="M-2 7L0 14 2 7Z" fill="#fbbf24"/></g>`,
  aug: () =>
    `<rect width="${W}" height="${H}" fill="#ede9fe"/>` +
    // a faint hexagon grid
    `<g fill="none" stroke="#c4b5fd" stroke-width="1">${Array.from({ length: 44 }, (_, i) => {
      const x = i * 28;
      const y = i % 2 ? 40 : 24;
      return `<path d="M${x} ${y - 9}l8 4.5v9l-8 4.5-8-4.5v-9z"/>`;
    }).join('')}</g>` +
    spots(10, 81, { y0: 18, y1: 44 }).map(([x, y, k], i) => molecule(x, y, 0.8 + k * 0.5, ['#7c3aed', '#2563eb', '#059669'][i % 3], '#ffffff')).join(''),
  sep: () =>
    `<rect width="${W}" height="${H}" fill="#0f172a"/>` +
    `<g font-family="ui-monospace,Menlo,Consolas,monospace" font-size="11">${spots(14, 91, { y0: 16, y1: 56, skip: [20, 400] })
      .map(([x, y, k], i) => `<text x="${x}" y="${y}" fill="${['#4ade80', '#38bdf8', '#facc15', '#f472b6'][i % 4]}" opacity="${n(0.45 + k * 0.5)}">${['for i in range(3):', 'print("hi")', '{ }', '</>', 'def main():', 'x += 1', 'while True:', 'if ok:', '[1, 2, 3]', 'return x', '# TODO', '01101'][i % 12]}</text>`)
      .join('')}</g>` +
    `<rect x="1150" y="24" width="8" height="14" fill="#4ade80"><animate attributeName="opacity" values="1;0;1" dur="1.2s" repeatCount="indefinite"/></rect>`,
  oct: () =>
    `<rect width="${W}" height="${H}" fill="#3b0764"/>` +
    stars(40, '#e9d5ff', 101, { y0: 2, y1: 34 }) +
    `<circle cx="1010" cy="26" r="18" fill="#fdba74"/><circle cx="1004" cy="22" r="3" fill="#fb923c" opacity=".5"/><circle cx="1016" cy="31" r="2.2" fill="#fb923c" opacity=".5"/>` +
    spots(10, 102, { y0: 10, y1: 34 }).map(([x, y, k]) => bat(x, y, 0.9 + k * 0.7, '#0c0118')).join('') +
    ground(48, 6, '#2e1065', 103) +
    ground(56, 4, '#1e0636', 104) +
    spots(9, 105, { y0: 0, y1: 1, skip: [0, 0] }).map(([x, , k]) => pumpkin(x, 62, 0.75 + k * 0.4)).join(''),
  nov: () =>
    `<rect width="${W}" height="${H}" fill="#172554"/>` +
    stars(70, '#fef9c3', 111, { y0: 2, y1: 30 }) +
    `<circle cx="980" cy="20" r="13" fill="#fef3c7"/><circle cx="980" cy="20" r="20" fill="#fef3c7" opacity=".12"/>` +
    `<rect y="36" width="${W}" height="${H - 36}" fill="#1e3a8a"/>` +
    `<path d="M970 42h22M974 48h14M968 54h26" stroke="#fef3c7" stroke-width="1.4" opacity=".5"/>` +
    ground(38, 1.5, '#1e40af', 112, { fr: 4 }) +
    spots(13, 113, { y0: 46, y1: 58, skip: [0, 0] }).map(([x, y, k]) => krathong(x, y, 0.8 + k * 0.4)).join(''),
  dec: () =>
    `<rect width="${W}" height="${H}" fill="#1e3a5f"/>` +
    spots(90, 121, { y0: 2, y1: 60, skip: [0, 0] }).map(([x, y, k]) => `<circle cx="${x}" cy="${y}" r="${n(0.8 + k * 1.4)}" fill="#ffffff" opacity="${n(0.5 + k * 0.5)}"/>`).join('') +
    ground(48, 5, '#e2e8f0', 122) +
    spots(22, 123, { y0: 46, y1: 52, skip: [0, 0] }).map(([x, y, k]) => pine(x, y + 6, 0.7 + k * 0.6, k > 0.5 ? '#166534' : '#15803d', '#ffffff')).join('') +
    ground(57, 3, '#ffffff', 124) +
    `<g transform="translate(1060 26)"><path d="M0-7L2-2 7-2 3 1 5 6 0 3-5 6-3 1-7-2-2-2Z" fill="#fde047"/></g>`,
};

/** The banner picture for a theme, as an SVG string ('' if there's none). */
export function sceneSvg(id) {
  const draw = SCENES[id];
  return draw ? `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">${draw()}</svg>` : '';
}

export const SCENE_IDS = Object.keys(SCENES);
