// 🖼 Image filters lab: greyscale, invert, threshold, brightness, sepia, blur, sharpen and edge
// detection on a picture, with the maths for one clicked pixel. Your own picture never leaves
// the browser.
import { h } from './assignments.js';
import { panel } from './labs.js';
import { applyFilter, filterPixel, KERNELS } from './lab-kit.js';

const W = 160;
const H = 120;
const FILTERS = [['greyscale', 'Greyscale'], ['invert', 'Invert'], ['threshold', 'Black and white'], ['brightness', 'Brightness'], ['sepia', 'Sepia'], ['blur', 'Blur'], ['sharpen', 'Sharpen'], ['edges', 'Edges']];

function sample(ctx) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#7dd3fc');
  g.addColorStop(1, '#fef9c3');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.arc(126, 28, 16, 0, 7);
  ctx.fill();
  ctx.fillStyle = '#16a34a';
  ctx.fillRect(0, 88, W, 32);
  ctx.fillStyle = '#b91c1c';
  ctx.fillRect(30, 56, 50, 40);
  ctx.fillStyle = '#7c2d12';
  ctx.beginPath();
  ctx.moveTo(24, 58);
  ctx.lineTo(55, 34);
  ctx.lineTo(86, 58);
  ctx.fill();
  ctx.fillStyle = '#1e3a8a';
  ctx.fillRect(48, 72, 14, 24);
}

export function lab() {
  const before = h('canvas', { width: W, height: H, class: 'fl-canvas', 'aria-label': 'Picture before' });
  const after = h('canvas', { width: W, height: H, class: 'fl-canvas', 'aria-label': 'Picture after the filter' });
  const bx = before.getContext('2d', { willReadFrequently: true });
  const ax = after.getContext('2d');
  const pick = h('select', { 'aria-label': 'Filter' }, FILTERS.map(([v, t]) => h('option', { value: v }, t)));
  const amount = h('input', { type: 'range', min: 0, max: 255, value: 128, 'aria-label': 'Amount' });
  const amountBox = h('label', { class: 'small' }, 'Amount ', amount);
  const maths = h('div', { class: 'small', 'aria-live': 'polite' }, h('p', { class: 'muted' }, 'Click a spot on the picture to see the maths for that pixel.'));
  let at = [60, 80];
  sample(bx);
  const explain = () => {
    const [x, y] = at;
    const d = bx.getImageData(Math.max(0, x - 1), Math.max(0, y - 1), 3, 3).data;
    const px = bx.getImageData(x, y, 1, 1).data;
    const rgb = [px[0], px[1], px[2]];
    const f = pick.value;
    const res = after.getContext('2d').getImageData(x, y, 1, 1).data;
    const k = KERNELS[f];
    maths.replaceChildren(
      h('p', {}, `Pixel (${x}, ${y}): before `, h('code', {}, `rgb(${rgb.join(', ')})`), ' → after ', h('code', {}, `rgb(${res[0]}, ${res[1]}, ${res[2]})`)),
      k
        ? h('div', {}, h('p', {}, 'Each colour is the sum of the 3 × 3 neighbours (red shown) times these numbers (the kernel):'),
            h('div', { class: 'fl-kernel mono' }, k.map((v, i) => h('span', {}, `${Math.round(d[i * 4])}×${Math.round(v * 100) / 100}`))))
        : h('p', {}, f === 'greyscale' ? `grey = 0.299 × ${rgb[0]} + 0.587 × ${rgb[1]} + 0.114 × ${rgb[2]} = ${filterPixel(rgb, f)[0]}` : f === 'invert' ? `each value becomes 255 − value: ${rgb.map((v) => 255 - v).join(', ')}` : f === 'threshold' ? `grey ${filterPixel(rgb, 'greyscale')[0]} is ${filterPixel(rgb, 'greyscale')[0] >= amount.value ? 'at least' : 'under'} ${amount.value}, so ${filterPixel(rgb, f, Number(amount.value))[0] ? 'white' : 'black'}` : f === 'brightness' ? `add ${amount.value - 128} to each value, kept between 0 and 255` : 'red, green and blue are mixed with fixed amounts to make a warm brown tint'));
  };
  const draw = () => {
    const img = bx.getImageData(0, 0, W, H);
    amountBox.hidden = !['threshold', 'brightness'].includes(pick.value);
    ax.putImageData(new ImageData(applyFilter(img.data, W, H, pick.value, Number(amount.value)), W, H), 0, 0);
    explain();
  };
  before.onclick = after.onclick = (e) => {
    const r = e.target.getBoundingClientRect();
    at = [Math.floor(((e.clientX - r.left) / r.width) * W), Math.floor(((e.clientY - r.top) / r.height) * H)];
    explain();
  };
  const file = h('input', { type: 'file', accept: 'image/*', 'aria-label': 'Use my own picture', onchange: () => {
    const f = file.files[0];
    if (!f) return;
    const img = new Image();
    img.onload = () => {
      const s = Math.max(W / img.width, H / img.height);
      bx.drawImage(img, (W - img.width * s) / 2, (H - img.height * s) / 2, img.width * s, img.height * s);
      URL.revokeObjectURL(img.src);
      draw();
    };
    img.src = URL.createObjectURL(f);
  } });
  pick.onchange = amount.oninput = draw;
  draw();
  return h('div', {},
    panel('🖼 Image filters',
      h('div', { class: 'row cl-row' }, pick, amountBox, h('label', { class: 'small' }, '📷 Your own picture ', file)),
      h('div', { class: 'fl-two' }, h('figure', {}, before, h('figcaption', { class: 'small muted' }, 'Before')), h('figure', {}, after, h('figcaption', { class: 'small muted' }, 'After'))),
      maths),
    panel('📖 How it works', h('p', { class: 'small' }, 'A picture is a grid of pixels, each three numbers for red, green and blue (0 to 255). Simple filters change each pixel on its own. Blur, sharpen and edges look at the 8 pixels around it too, multiplied by a small grid of numbers called a kernel. Your picture stays on this device.')),
  );
}
