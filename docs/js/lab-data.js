// 🖼 Pictures, sound and text as data: pixels and colour depth, sound sampling, and character codes.
import { h } from './assignments.js';
import { panel, labTabs } from './labs.js';
import { press } from './keys.js';

const size = (bits) => {
  const B = bits / 8;
  return `${bits.toLocaleString()} bits = ${B.toLocaleString(undefined, { maximumFractionDigits: 2 })} bytes${B >= 1000 ? ` = ${(B / 1000).toLocaleString(undefined, { maximumFractionDigits: 2 })} kB` : ''}${B >= 1e6 ? ` = ${(B / 1e6).toLocaleString(undefined, { maximumFractionDigits: 2 })} MB` : ''}`;
};
// palettes for 1, 2 and 4 bits per pixel
const PALETTES = {
  1: ['#ffffff', '#000000'],
  2: ['#ffffff', '#000000', '#e03131', '#1971c2'],
  4: ['#ffffff', '#000000', '#868e96', '#e03131', '#f08c00', '#fab005', '#2f9e44', '#94d82d', '#1971c2', '#4dabf7', '#7048e8', '#e64980', '#8d5524', '#c68642', '#ffd8a8', '#212529'],
};

function pixels() {
  let w = 8;
  let hgt = 8;
  let depth = 1;
  let colour = 1;
  let grid = Array(w * hgt).fill(0);
  let painting = false;
  const canvas = h('div', { class: 'px-grid' });
  const codes = h('pre', { class: 'px-codes mono' });
  const info = h('p', {});
  const pal = h('div', { class: 'px-pal' });
  const depthSel = h('select', { 'aria-label': 'Colour depth', onchange: () => ((depth = Number(depthSel.value)), (grid = grid.map((v) => Math.min(v, PALETTES[depth].length - 1))), (colour = 1), draw()) }, [1, 2, 4].map((d) => h('option', { value: d }, `${d} bit${d > 1 ? 's' : ''} a pixel (${2 ** d} colours)`)));
  const sizeSel = h('select', { 'aria-label': 'Picture size', onchange: () => { [w, hgt] = sizeSel.value.split('x').map(Number); grid = Array(w * hgt).fill(0); draw(); } }, ['8x8', '12x8', '16x16'].map((s) => h('option', { value: s }, s.replace('x', ' × '))));
  const paint = (i) => {
    grid[i] = colour;
    draw();
  };
  const draw = () => {
    const P = PALETTES[depth];
    pal.replaceChildren(...P.map((c, i) => h('button', { type: 'button', class: `px-swatch${i === colour ? ' on' : ''}`, style: `background:${c}`, title: `Colour ${i} = ${i.toString(2).padStart(depth, '0')}`, onclick: () => ((colour = i), draw()) }, h('span', {}, i.toString(2).padStart(depth, '0')))));
    canvas.style.gridTemplateColumns = `repeat(${w}, 1fr)`;
    canvas.style.aspectRatio = `${w} / ${hgt}`;
    canvas.replaceChildren(...grid.map((v, i) => h('div', { class: 'px', style: `background:${P[v]}`, ...press(i, `Pixel ${i + 1}`, true), onpointerdown: (e) => (e.preventDefault(), (painting = true), paint(i)), onpointerenter: () => painting && paint(i) })));
    codes.textContent = Array.from({ length: hgt }, (_, r) => grid.slice(r * w, r * w + w).map((v) => v.toString(2).padStart(depth, '0')).join(depth > 1 ? ' ' : '')).join('\n');
    const bits = w * hgt * depth;
    info.replaceChildren(h('b', {}, 'File size: '), `${w} × ${hgt} pixels × ${depth} bit${depth > 1 ? 's' : ''} = `, size(bits), h('span', { class: 'muted small' }, ' (plus a little metadata: width, height and colour depth)'));
  };
  document.addEventListener('pointerup', () => (painting = false));
  draw();
  return panel(
    '🎨 Pixels',
    h('div', { class: 'row' }, sizeSel, depthSel, h('button', { class: 'btn small', type: 'button', onclick: () => ((grid = grid.fill(0)), draw()) }, 'Clear')),
    pal,
    h('div', { class: 'px-wrap' }, canvas, codes),
    info,
    h('p', { class: 'muted small' }, 'More bits a pixel means more colours but a bigger file. A photo uses 24 bits a pixel (16.7 million colours).'),
  );
}

function sizeCalc() {
  const W = h('input', { type: 'number', value: 1920, min: 1, 'aria-label': 'Width' });
  const Hh = h('input', { type: 'number', value: 1080, min: 1, 'aria-label': 'Height' });
  const D = h('select', { 'aria-label': 'Colour depth' }, [1, 8, 16, 24, 32].map((d) => h('option', { value: d, selected: d === 24 }, `${d} bits`)));
  const out = h('p', {});
  const go = () => (out.textContent = `${Number(W.value).toLocaleString()} × ${Number(Hh.value).toLocaleString()} × ${D.value} = ${size(Number(W.value) * Number(Hh.value) * Number(D.value))}`);
  W.oninput = Hh.oninput = D.onchange = go;
  go();
  return panel('🧮 Picture file size', h('div', { class: 'three' }, h('label', {}, 'Width (pixels)', W), h('label', {}, 'Height (pixels)', Hh), h('label', {}, 'Colour depth', D)), out, h('p', { class: 'muted small' }, 'Bits ÷ 8 = bytes. 1 kB = 1000 bytes, 1 MB = 1000 kB (1 KiB = 1024 bytes).'));
}

function sound() {
  const rate = h('input', { type: 'range', min: 2, max: 40, value: 12, 'aria-label': 'Sample rate' });
  const depth = h('input', { type: 'range', min: 1, max: 6, value: 3, 'aria-label': 'Bit depth' });
  const cv = h('canvas', { width: 640, height: 220, class: 'snd-canvas' });
  const out = h('p', {});
  const secs = h('input', { type: 'number', value: 60, min: 1, 'aria-label': 'Seconds' });
  const hz = h('select', { 'aria-label': 'Real sample rate' }, [8000, 22050, 44100, 48000].map((r) => h('option', { value: r, selected: r === 44100 }, `${r.toLocaleString()} Hz`)));
  const bitsSel = h('select', { 'aria-label': 'Real bit depth' }, [8, 16, 24].map((b) => h('option', { value: b, selected: b === 16 }, `${b} bits`)));
  const ch = h('select', { 'aria-label': 'Channels' }, h('option', { value: 1 }, 'Mono'), h('option', { value: 2, selected: true }, 'Stereo'));
  const fsize = h('p', {});
  const draw = () => {
    const c = cv.getContext('2d');
    const W = cv.width;
    const H = cv.height;
    const n = Number(rate.value);
    const levels = 2 ** Number(depth.value);
    const wave = (x) => Math.sin(x * Math.PI * 4) * 0.7 + Math.sin(x * Math.PI * 9) * 0.2;
    c.clearRect(0, 0, W, H);
    c.strokeStyle = '#e9ecef';
    for (let l = 0; l < levels; l++) {
      const y = H - 10 - ((H - 20) * l) / (levels - 1);
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(W, y);
      c.stroke();
    }
    c.strokeStyle = '#adb5bd';
    c.lineWidth = 2;
    c.beginPath();
    for (let x = 0; x <= W; x++) {
      const y = H / 2 - wave(x / W) * (H / 2 - 10);
      x ? c.lineTo(x, y) : c.moveTo(x, y);
    }
    c.stroke();
    // samples, rounded to the nearest level, joined as the computer would play them back
    c.strokeStyle = '#1971c2';
    c.fillStyle = '#1971c2';
    c.beginPath();
    let prev = null;
    for (let i = 0; i <= n; i++) {
      const x = (i / n) * W;
      const v = (wave(i / n) + 1) / 2;
      const q = Math.round(v * (levels - 1));
      const y = H - 10 - ((H - 20) * q) / (levels - 1);
      if (prev) c.lineTo(x, prev);
      i ? c.lineTo(x, y) : c.moveTo(x, y);
      prev = y;
    }
    c.stroke();
    for (let i = 0; i <= n; i++) {
      const v = (wave(i / n) + 1) / 2;
      const q = Math.round(v * (levels - 1));
      c.beginPath();
      c.arc((i / n) * W, H - 10 - ((H - 20) * q) / (levels - 1), 4, 0, Math.PI * 2);
      c.fill();
    }
    out.textContent = `${n} samples, each one of ${levels} levels (${depth.value} bit${depth.value > 1 ? 's' : ''}). More samples a second and more bits a sample → closer to the real sound, but a bigger file.`;
    fsize.textContent = `${hz.value} × ${bitsSel.value} × ${ch.value} × ${secs.value} s = ${size(Number(hz.value) * Number(bitsSel.value) * Number(ch.value) * Number(secs.value))}`;
  };
  rate.oninput = depth.oninput = secs.oninput = hz.onchange = bitsSel.onchange = ch.onchange = draw;
  queueMicrotask(draw);
  return h(
    'div',
    {},
    panel('🎵 Sampling a sound', h('div', { class: 'two' }, h('label', {}, 'Sample rate (samples across the screen)', rate), h('label', {}, 'Bit depth', depth)), cv, h('p', { class: 'muted small' }, 'Grey: the real sound wave. Blue: the samples and what is played back.'), out),
    panel('🧮 Sound file size', h('div', { class: 'row' }, hz, bitsSel, ch, h('label', { class: 'inline' }, secs, ' seconds')), fsize, h('p', { class: 'muted small' }, 'Sample rate × bit depth × channels × seconds = bits.')),
  );
}

function text() {
  const inp = h('input', { value: 'Hi ClassCode! ✓', 'aria-label': 'Text' });
  const table = h('div', { class: 'table-wrap' });
  const out = h('p', {});
  const draw = () => {
    const chars = [...inp.value].slice(0, 40);
    const utf8 = new TextEncoder().encode(inp.value);
    const ascii = chars.every((c) => c.codePointAt(0) < 128);
    table.replaceChildren(
      h(
        'table',
        { class: 'grid-table small' },
        h('tr', {}, h('th', {}, 'Character'), h('th', {}, 'Code'), h('th', {}, 'Binary'), h('th', {}, 'UTF-8 bytes')),
        chars.map((c) => {
          const n = c.codePointAt(0);
          const b = new TextEncoder().encode(c);
          return h('tr', {}, h('td', {}, c === ' ' ? '(space)' : c), h('td', {}, String(n)), h('td', { class: 'mono' }, n.toString(2).padStart(n < 128 ? 7 : 8, '0')), h('td', { class: 'mono' }, [...b].map((x) => x.toString(2).padStart(8, '0')).join(' ')));
        }),
      ),
    );
    out.replaceChildren(
      `${chars.length} characters. `,
      ascii ? `ASCII (7 bits each): ${chars.length * 7} bits; stored in 8-bit bytes: ${chars.length * 8} bits. ` : h('span', {}, 'Some characters are not in ASCII, so it needs Unicode. '),
      `UTF-8: ${utf8.length} bytes (${utf8.length * 8} bits).`,
    );
  };
  inp.oninput = draw;
  draw();
  return panel('🔤 Text as numbers', inp, out, table, h('p', { class: 'muted small' }, "ASCII has 128 characters (A = 65, a = 97, 0 = 48). Unicode has codes for every language's characters and emoji; UTF-8 stores each in 1 to 4 bytes."));
}

export function lab() {
  return labTabs([
    ['Pixels', pixels],
    ['Picture size', sizeCalc],
    ['Sound', sound],
    ['Text', text],
  ]);
}
