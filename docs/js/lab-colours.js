// 🎨 Web colours lab: one colour as hex, RGB and HSL, kept in step, plus a contrast check for text
// on a background with the WCAG pass marks. Everything runs in the browser.
import { h } from './assignments.js';
import { panel } from './labs.js';
import { hexToRgb, rgbToHex, rgbToHsl, hslToRgb, contrast } from './lab-kit.js';

function picker(label, start, onchange) {
  let rgb = hexToRgb(start);
  const swatch = h('input', { type: 'color', 'aria-label': `${label} colour` });
  const hex = h('input', { class: 'mono cl-in', 'aria-label': `${label} hex`, spellcheck: 'false' });
  const nums = ['R', 'G', 'B', 'H', 'S', 'L'].map((k) => h('input', { type: 'number', class: 'mono cl-num', min: 0, max: k === 'H' ? 359 : k === 'R' || k === 'G' || k === 'B' ? 255 : 100, 'aria-label': `${label} ${k}` }));
  const css = h('code', { class: 'small' });
  const show = (from) => {
    const hx = rgbToHex(rgb);
    const hsl = rgbToHsl(rgb);
    if (from !== 'swatch') swatch.value = hx;
    if (from !== 'hex') hex.value = hx;
    rgb.forEach((v, i) => from !== 'rgb' && (nums[i].value = v));
    hsl.forEach((v, i) => from !== 'hsl' && (nums[3 + i].value = v));
    css.textContent = `${hx}   rgb(${rgb.join(', ')})   hsl(${hsl[0]}, ${hsl[1]}%, ${hsl[2]}%)`;
    onchange(rgb);
  };
  swatch.oninput = () => ((rgb = hexToRgb(swatch.value)), show('swatch'));
  hex.oninput = () => {
    const v = hexToRgb(hex.value);
    hex.classList.toggle('bad', !v);
    if (v) (rgb = v), show('hex');
  };
  nums.slice(0, 3).forEach((n) => (n.oninput = () => ((rgb = nums.slice(0, 3).map((x) => Math.max(0, Math.min(255, Number(x.value) || 0)))), show('rgb'))));
  nums.slice(3).forEach((n) => (n.oninput = () => ((rgb = hslToRgb(nums.slice(3).map((x) => Number(x.value) || 0))), show('hsl'))));
  const node = h('div', { class: 'cl-pick' },
    h('div', { class: 'row cl-row' }, h('b', {}, label), swatch, hex),
    h('div', { class: 'row cl-row' }, ['R', 'G', 'B'].map((k, i) => h('label', { class: 'small' }, k, ' ', nums[i]))),
    h('div', { class: 'row cl-row' }, ['H', 'S', 'L'].map((k, i) => h('label', { class: 'small' }, k, ' ', nums[3 + i]))),
    css);
  return { node, show };
}

export function lab() {
  let fg = [17, 24, 39];
  let bg = [254, 243, 199];
  const sample = h('div', { class: 'cl-sample' }, h('b', {}, 'Big heading'), h('p', {}, 'Normal-size text for reading. Can everyone read this easily?'));
  const result = h('div', { class: 'small', 'aria-live': 'polite' });
  const draw = () => {
    sample.style.color = rgbToHex(fg);
    sample.style.background = rgbToHex(bg);
    const r = contrast(fg, bg);
    const mark = (ok, what) => h('li', { class: ok ? 'cl-ok' : 'cl-bad' }, ok ? '✅ ' : '❌ ', what);
    result.replaceChildren(h('p', {}, 'Contrast ratio ', h('b', { class: 'mono' }, `${r} : 1`), ' (from 1, the same colour, to 21, black on white).'),
      h('ul', { class: 'cl-marks' }, mark(r >= 4.5, 'Normal text, AA (needs 4.5)'), mark(r >= 3, 'Large text, AA (needs 3)'), mark(r >= 7, 'Normal text, AAA (needs 7)')),
      h('code', { class: 'small' }, `color: ${rgbToHex(fg)};\nbackground: ${rgbToHex(bg)};`));
  };
  const a = picker('Text', rgbToHex(fg), (v) => ((fg = v), draw()));
  const b = picker('Background', rgbToHex(bg), (v) => ((bg = v), draw()));
  a.show();
  b.show();
  return h('div', {},
    panel('🎨 Colour codes', h('p', { class: 'small muted' }, 'Change any box and the others follow. Hex is RGB written in base 16: #ff8800 is red ff (255), green 88 (136), blue 00.'), h('div', { class: 'cl-two' }, a.node, b.node)),
    panel('👀 Can it be read?', sample, result),
    varsPanel(),
    panel('📖 Three ways to write a colour',
      h('p', { class: 'small' }, h('b', {}, 'RGB: '), 'how much red, green and blue light, each 0 to 255.'),
      h('p', { class: 'small' }, h('b', {}, 'Hex: '), 'the same three numbers in base 16, two digits each.'),
      h('p', { class: 'small' }, h('b', {}, 'HSL: '), 'hue (the colour wheel, 0 to 359), saturation (grey to bold) and lightness (black to white). Easiest for making lighter or darker shades.')),
  );
}

// 🎛 CSS variables: a theme made of custom properties; change one value and every place that uses
// var(--name) follows.
function varsPanel() {
  const vars = { '--main': '#2563eb', '--accent': '#f59f00', '--bg': '#ffffff', '--text': '#222222', '--radius': '12px' };
  const card = h('div', { class: 'cv-card' }, h('span', { class: 'cv-tag' }, 'New'), h('h4', {}, 'Python club'), h('p', { class: 'small' }, 'Every Tuesday in room C12.'), h('button', { type: 'button' }, 'Join'));
  const css = h('pre', { class: 'output small' });
  const draw = () => {
    for (const [k, v] of Object.entries(vars)) card.style.setProperty(k, v);
    css.textContent = `:root {\n${Object.entries(vars).map(([k, v]) => `  ${k}: ${v};`).join('\n')}\n}\n.card   { background: var(--bg); color: var(--text); border-color: var(--main); border-radius: var(--radius); }\nbutton  { background: var(--main); border-radius: var(--radius); }\n.tag    { background: var(--accent); }`;
  };
  const inputs = Object.keys(vars).map((k) => h('label', { class: 'small mono' }, `${k} `, k === '--radius'
    ? h('input', { type: 'range', min: 0, max: 24, value: 12, 'aria-label': k, oninput: (e) => ((vars[k] = `${e.target.value}px`), draw()) })
    : h('input', { type: 'color', value: vars[k], 'aria-label': k, oninput: (e) => ((vars[k] = e.target.value), draw()) })));
  draw();
  return panel('🎛 CSS variables: one change, every place updates', h('p', { class: 'small muted' }, 'A CSS variable (custom property) is a name for a value, set once with --name and used with var(--name). Change a colour and the border, button and tag all follow.'), h('div', { class: 'row' }, inputs), h('div', { class: 'cl-two' }, card, css));
}
