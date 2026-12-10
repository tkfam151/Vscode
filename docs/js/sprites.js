// 👾 Sprite maker: draw pixel-art sprites for games, with animation frames, an onion skin, a
// mirror pen, fill, undo, and a live animated preview. Save as a PNG or a sprite sheet (for web
// projects: add the file to the workspace), or copy code that draws it with the Python game kit.
// Sprites are kept on this device.
import { h } from './assignments.js';
import { panel } from './labs.js';

export const PALETTE = ['#000000', '#ffffff', '#9ca3af', '#4b5563', '#ef4444', '#f97316', '#facc15', '#22c55e', '#15803d', '#06b6d4', '#3b82f6', '#1e3a8a', '#a855f7', '#ec4899', '#a16207', '#fcd5b4'];
const KEY = 'classcode_sprites';
const MAX_SAVED = 30;

const blank = (n) => Array(n * n).fill(null);
const loadAll = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || [];
  } catch {
    return [];
  }
};
const saveAll = (list) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX_SAVED)));
    return true;
  } catch {
    return false;
  }
};

/** Flood fill from cell i with colour c (4 directions). Returns a new frame. */
export function fill(px, n, i, c) {
  const out = [...px];
  const from = px[i];
  if (from === c) return out;
  const stack = [i];
  while (stack.length) {
    const j = stack.pop();
    if (out[j] !== from) continue;
    out[j] = c;
    const x = j % n;
    if (x > 0) stack.push(j - 1);
    if (x < n - 1) stack.push(j + 1);
    if (j >= n) stack.push(j - n);
    if (j < n * n - n) stack.push(j + n);
  }
  return out;
}
export const flipH = (px, n) => px.map((_, i) => px[Math.floor(i / n) * n + (n - 1 - (i % n))]);
export const flipV = (px, n) => px.map((_, i) => px[(n - 1 - Math.floor(i / n)) * n + (i % n)]);
export const rotate = (px, n) => px.map((_, i) => px[(n - 1 - (i % n)) * n + Math.floor(i / n)]);
export const shift = (px, n, dx, dy) => px.map((_, i) => {
  const x = (i % n) - dx;
  const y = Math.floor(i / n) - dy;
  return x >= 0 && x < n && y >= 0 && y < n ? px[y * n + x] : null;
});

/** Python game-kit code that draws the frame with its top-left corner at (x, y). */
export function gameCode(px, n, name = 'sprite') {
  const used = [...new Set(px.filter(Boolean))];
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  const key = Object.fromEntries(used.map((c, i) => [c, letters[i]]));
  let top = n;
  let bottom = -1;
  for (let y = 0; y < n; y++) if (px.slice(y * n, y * n + n).some(Boolean)) (top = Math.min(top, y)), (bottom = y);
  const rows = top > bottom ? [] : Array.from({ length: bottom - top + 1 }, (_, k) => px.slice((top + k) * n, (top + k) * n + n).map((c) => (c ? key[c] : '.')).join('').replace(/\.+$/, ''));
  const v = name.replace(/\W+/g, '_').replace(/^(\d)/, '_$1').toUpperCase() || 'SPRITE';
  return `import game

${v} = [
${rows.map((r) => `    "${r}",`).join('\n')}
]
${v}_COLOURS = {${used.map((c) => `"${key[c]}": "${c}"`).join(', ')}}

def draw_${v.toLowerCase()}(x, y):
    for row, line in enumerate(${v}):
        for col, ch in enumerate(line):
            if ch != ".":
                game.put(x + col, y + row, ${v}_COLOURS[ch])

game.board(${Math.max(10, n)}, ${Math.max(10, rows.length)})
draw_${v.toLowerCase()}(0, 0)
`;
}

const toCanvas = (frames, n, scale, sheet) => {
  const c = document.createElement('canvas');
  c.width = n * scale * (sheet ? frames.length : 1);
  c.height = n * scale;
  const g = c.getContext('2d');
  (sheet ? frames : frames.slice(0, 1)).forEach((px, f) => px.forEach((col, i) => col && ((g.fillStyle = col), g.fillRect(f * n * scale + (i % n) * scale, Math.floor(i / n) * scale, scale, scale))));
  return c;
};
const download = (canvas, name) => {
  const a = h('a', { href: canvas.toDataURL('image/png'), download: name });
  document.body.append(a);
  a.click();
  a.remove();
};

export function lab() {
  let n = 16;
  let frames = [blank(n)];
  let cur = 0;
  let colour = PALETTE[4];
  let tool = 'pen';
  let mirror = false;
  let onion = true;
  let name = 'player';
  let undo = [];
  let redo = [];
  const CELL = () => Math.floor(Math.min(480, Math.max(256, innerWidth - 80)) / n);
  const canvas = h('canvas', { class: 'spr-canvas', 'aria-label': 'Drawing grid. Click or drag to draw.' });
  const g = canvas.getContext('2d');
  const prev = h('canvas', { class: 'spr-preview', width: 96, height: 96, 'aria-label': 'Animated preview' });
  const strip = h('div', { class: 'spr-frames' });
  const swatches = h('div', { class: 'spr-palette', role: 'radiogroup', 'aria-label': 'Colour' });
  const savedBox = h('div', { class: 'spr-saved' });
  const msg = h('p', { class: 'small', role: 'status' });
  const fps = h('input', { type: 'range', min: 1, max: 12, value: 4, 'aria-label': 'Frames each second' });

  const snapshot = () => {
    undo.push(JSON.stringify({ n, frames, cur }));
    if (undo.length > 60) undo.shift();
    redo = [];
  };
  const restore = (s) => ({ n, frames, cur } = JSON.parse(s));
  const draw = () => {
    const s = CELL();
    canvas.width = canvas.height = s * n;
    g.clearRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < n * n; i++) {
      const x = (i % n) * s;
      const y = Math.floor(i / n) * s;
      g.fillStyle = ((i % n) + Math.floor(i / n)) % 2 ? '#e5e7eb' : '#f3f4f6';
      g.fillRect(x, y, s, s);
      if (onion && cur > 0 && frames[cur - 1][i] && !frames[cur][i]) {
        g.globalAlpha = 0.25;
        g.fillStyle = frames[cur - 1][i];
        g.fillRect(x, y, s, s);
        g.globalAlpha = 1;
      }
      if (frames[cur][i]) (g.fillStyle = frames[cur][i]), g.fillRect(x, y, s, s);
    }
    g.strokeStyle = 'rgba(0,0,0,0.08)';
    for (let k = 0; k <= n; k++) {
      g.beginPath(), g.moveTo(k * s + 0.5, 0), g.lineTo(k * s + 0.5, n * s), g.stroke();
      g.beginPath(), g.moveTo(0, k * s + 0.5), g.lineTo(n * s, k * s + 0.5), g.stroke();
    }
    if (mirror) (g.strokeStyle = 'rgba(37,99,235,0.6)'), g.beginPath(), g.moveTo((n * s) / 2, 0), g.lineTo((n * s) / 2, n * s), g.stroke();
    strip.replaceChildren(
      ...frames.map((px, f) => {
        const t = toCanvas([px], n, Math.max(1, Math.floor(48 / n)), false);
        t.className = `spr-thumb${f === cur ? ' on' : ''}`;
        return h('button', { type: 'button', class: 'spr-frame', 'aria-label': `Frame ${f + 1}`, 'aria-pressed': String(f === cur), onclick: () => ((cur = f), draw()) }, t, h('span', { class: 'tiny' }, String(f + 1)));
      }),
      frames.length < 12 ? h('button', { type: 'button', class: 'btn small', onclick: () => (snapshot(), frames.splice(cur + 1, 0, [...frames[cur]]), cur++, draw()) }, '+ Copy frame') : '',
      frames.length < 12 ? h('button', { type: 'button', class: 'btn small', onclick: () => (snapshot(), frames.splice(cur + 1, 0, blank(n)), cur++, draw()) }, '+ Empty frame') : '',
      frames.length > 1 ? h('button', { type: 'button', class: 'btn small', onclick: () => (snapshot(), frames.splice(cur, 1), (cur = Math.max(0, cur - 1)), draw()) }, '🗑 Frame') : '',
    );
    swatches.replaceChildren(
      ...PALETTE.map((c) => h('button', { type: 'button', class: `spr-swatch${c === colour && tool !== 'erase' ? ' on' : ''}`, role: 'radio', 'aria-checked': String(c === colour), 'aria-label': c, title: c, style: `background:${c}`, onclick: () => ((colour = c), tool === 'erase' && (tool = 'pen'), draw()) })),
      h('label', { class: 'spr-custom', title: 'Any colour' }, '🎨', h('input', { type: 'color', value: colour, 'aria-label': 'Any colour', oninput: (e) => ((colour = e.target.value), draw()) })),
    );
    tools.querySelectorAll('[data-tool]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tool === tool)));
    mirrorBox.checked = mirror;
  };

  // drawing with the pointer
  let down = false;
  let last = -1;
  const cellAt = (e) => {
    const r = canvas.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * n);
    const y = Math.floor(((e.clientY - r.top) / r.height) * n);
    return x >= 0 && x < n && y >= 0 && y < n ? y * n + x : -1;
  };
  const paint = (i) => {
    if (i < 0 || i === last) return;
    last = i;
    const px = frames[cur];
    if (tool === 'pick') {
      if (px[i]) colour = px[i];
      tool = 'pen';
      return draw();
    }
    if (tool === 'fill') {
      frames[cur] = fill(px, n, i, colour);
      return draw();
    }
    const c = tool === 'erase' ? null : colour;
    px[i] = c;
    if (mirror) px[Math.floor(i / n) * n + (n - 1 - (i % n))] = c;
    draw();
  };
  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    canvas.setPointerCapture?.(e.pointerId);
    snapshot();
    down = true;
    last = -1;
    paint(cellAt(e));
  });
  canvas.addEventListener('pointermove', (e) => down && tool !== 'fill' && tool !== 'pick' && paint(cellAt(e)));
  addEventListener('pointerup', () => (down = false));
  canvas.style.touchAction = 'none';

  const act = (fn) => () => (snapshot(), (frames[cur] = fn(frames[cur], n)), draw());
  const toolBtn = (t, label, title) => h('button', { type: 'button', class: 'btn small', 'data-tool': t, title, onclick: () => ((tool = t), draw()) }, label);
  const mirrorBox = h('input', { type: 'checkbox', onchange: (e) => ((mirror = e.target.checked), draw()) });
  const tools = h(
    'div',
    { class: 'row spr-tools' },
    toolBtn('pen', '✏️ Pen', 'Draw'),
    toolBtn('erase', '🧽 Rubber', 'Rub out'),
    toolBtn('fill', '🪣 Fill', 'Fill an area'),
    toolBtn('pick', '💧 Pick', 'Pick a colour from the sprite'),
    h('label', { class: 'small inline' }, mirrorBox, ' 🪞 Mirror'),
    h('label', { class: 'small inline' }, h('input', { type: 'checkbox', checked: onion, onchange: (e) => ((onion = e.target.checked), draw()) }), ' 👻 Onion skin'),
  );
  const edits = h(
    'div',
    { class: 'row spr-tools' },
    h('button', { type: 'button', class: 'btn small', title: 'Undo (Ctrl+Z)', onclick: () => undo.length && (redo.push(JSON.stringify({ n, frames, cur })), restore(undo.pop()), draw()) }, '↶ Undo'),
    h('button', { type: 'button', class: 'btn small', title: 'Redo (Ctrl+Y)', onclick: () => redo.length && (undo.push(JSON.stringify({ n, frames, cur })), restore(redo.pop()), draw()) }, '↷ Redo'),
    h('button', { type: 'button', class: 'btn small', onclick: act(flipH) }, '⇋ Flip'),
    h('button', { type: 'button', class: 'btn small', onclick: act(flipV) }, '⇵ Flip'),
    h('button', { type: 'button', class: 'btn small', onclick: act(rotate) }, '⟳ Turn'),
    ...[['←', -1, 0], ['→', 1, 0], ['↑', 0, -1], ['↓', 0, 1]].map(([a, dx, dy]) => h('button', { type: 'button', class: 'icon', title: `Move the picture ${a}`, 'aria-label': `Move the picture ${a}`, onclick: act((px, k) => shift(px, k, dx, dy)) }, a)),
    h('button', { type: 'button', class: 'btn small', onclick: () => confirm('Clear this frame?') && act((px) => px.map(() => null))() }, 'Clear'),
  );
  const sizeSel = h('select', { 'aria-label': 'Size', onchange: () => {
    const k = Number(sizeSel.value);
    if (frames.some((px) => px.some(Boolean)) && !confirm('Changing the size starts a new sprite. Go ahead?')) return (sizeSel.value = String(n));
    snapshot();
    n = k;
    frames = [blank(n)];
    cur = 0;
    draw();
  } }, [8, 12, 16, 24, 32].map((k) => h('option', { value: k, selected: k === n }, `${k} × ${k}`)));
  const nameIn = h('input', { value: name, maxlength: 40, 'aria-label': 'Sprite name', oninput: (e) => (name = e.target.value.trim() || 'sprite') });

  document.addEventListener('keydown', (e) => {
    if (!canvas.isConnected || !(e.ctrlKey || e.metaKey) || /INPUT|TEXTAREA/.test(document.activeElement?.tagName)) return;
    if (e.key === 'z') e.preventDefault(), edits.children[0].click();
    if (e.key === 'y') e.preventDefault(), edits.children[1].click();
  });

  // the animated preview
  let tick = 0;
  const animate = () => {
    if (!prev.isConnected) return;
    const px = frames[tick++ % frames.length];
    const pg = prev.getContext('2d');
    pg.clearRect(0, 0, 96, 96);
    const s = 96 / n;
    px.forEach((c, i) => c && ((pg.fillStyle = c), pg.fillRect((i % n) * s, Math.floor(i / n) * s, Math.ceil(s), Math.ceil(s))));
    setTimeout(() => requestAnimationFrame(animate), 1000 / Number(fps.value));
  };

  // saved sprites
  const drawSaved = () => {
    const list = loadAll();
    savedBox.replaceChildren(
      ...(list.length
        ? list.map((s, i) => {
            const t = toCanvas(s.frames, s.n, Math.max(1, Math.floor(40 / s.n)), false);
            return h('div', { class: 'spr-saved-item' }, h('button', { type: 'button', class: 'spr-frame', title: `Open ${s.name}`, onclick: () => (snapshot(), (n = s.n), (frames = s.frames.map((f) => [...f])), (cur = 0), (name = s.name), (nameIn.value = s.name), (sizeSel.value = String(n)), draw()) }, t, h('span', { class: 'tiny' }, s.name)), h('button', { class: 'icon', type: 'button', title: 'Delete', 'aria-label': `Delete ${s.name}`, onclick: () => confirm(`Delete ${s.name}?`) && (saveAll(list.filter((_, j) => j !== i)), drawSaved()) }, '✕'));
          })
        : [h('p', { class: 'muted small' }, 'Nothing saved yet.')]),
    );
  };
  const saveSprite = () => {
    const list = loadAll().filter((s) => s.name !== name);
    list.unshift({ name, n, frames, at: Date.now() });
    msg.className = 'small ok-line';
    msg.textContent = saveAll(list) ? `✓ Saved “${name}” on this device.` : 'Could not save: this device has no room.';
    drawSaved();
  };
  const code = h('textarea', { class: 'code-input', rows: 10, readonly: true, spellcheck: 'false', 'aria-label': 'Python game kit code' });
  const scale = h('select', { 'aria-label': 'PNG size' }, [1, 2, 4, 8].map((k) => h('option', { value: k, selected: k === 4 }, `${k}× bigger`)));

  draw();
  drawSaved();
  requestAnimationFrame(animate);
  return h(
    'div',
    { class: 'spr' },
    panel(
      '👾 Draw',
      h('div', { class: 'row' }, h('label', { class: 'small' }, 'Name ', nameIn), h('label', { class: 'small' }, 'Size ', sizeSel), h('button', { class: 'btn primary small', type: 'button', onclick: saveSprite }, '💾 Save'), msg),
      tools,
      swatches,
      h('div', { class: 'spr-main' }, canvas, h('div', { class: 'spr-side' }, h('div', { class: 'small muted' }, 'Preview'), prev, h('label', { class: 'small' }, 'Speed ', fps))),
      edits,
      h('div', { class: 'small muted' }, 'Frames (for animation)'),
      strip,
    ),
    panel(
      '📤 Use it',
      h('div', { class: 'row' }, scale, h('button', { class: 'btn small', type: 'button', onclick: () => download(toCanvas([frames[cur]], n, Number(scale.value), false), `${name}.png`) }, '⬇ PNG of this frame'), h('button', { class: 'btn small', type: 'button', onclick: () => download(toCanvas(frames, n, Number(scale.value), true), `${name}-sheet.png`) }, '⬇ Sprite sheet (all frames in a row)')),
      h('p', { class: 'small muted' }, 'For a web project: add the PNG to your workspace (Files → Upload), then use it, for example <img src="player.png"> or img.src = "player.png" in a game.'),
      h('button', { class: 'btn small', type: 'button', onclick: () => ((code.value = gameCode(frames[cur], n, name)), code.select()) }, '🐍 Code for the Python game kit'),
      code,
    ),
    panel('💾 Saved on this device', savedBox),
  );
}
