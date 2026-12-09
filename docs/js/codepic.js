// 📸 Code picture: the chosen lines drawn as an image (with colours and line
// numbers) and a grey ClassCode logo as a watermark, to download or copy.
// Everything is drawn in the browser; nothing is sent anywhere.

const COLORS = {
  keyword: '#7c3aed', string: '#15803d', number: '#c2410c', comment: '#94a3b8', type: '#0e7490', delimiter: '#475569',
  tag: '#be123c', 'attribute.name': '#b45309', 'attribute.value': '#15803d', regexp: '#be123c', default: '#1e293b',
};
const colorOf = (type) => {
  for (const k of Object.keys(COLORS)) if (type.includes(k)) return COLORS[k];
  return COLORS.default;
};

let logoImg = null;
const logo = () =>
  (logoImg ||= new Promise((resolve) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => resolve(null);
    i.src = new URL('logo.png', location.href).href;
  }));

/** Draws the picture; returns a canvas. lines: the code lines, first: the first line's number. */
export async function drawCodePicture({ monaco, lines, first = 1, lang = 'plaintext', title = '', scale = 2 }) {
  const font = '"JetBrains Mono", ui-monospace, Menlo, Consolas, monospace';
  const size = 15;
  const lh = 22;
  const pad = 24;
  const head = 40;
  const tokens = monaco?.editor?.tokenize ? monaco.editor.tokenize(lines.join('\n'), lang) : lines.map(() => [{ offset: 0, type: '' }]);
  const probe = document.createElement('canvas').getContext('2d');
  probe.font = `${size}px ${font}`;
  const cw = probe.measureText('M').width;
  const gutter = Math.ceil(String(first + lines.length - 1).length * cw + 18);
  const tab = (s) => s.replace(/\t/g, '    ');
  const longest = Math.max(20, ...lines.map((l) => tab(l).length)) + 2;
  const w = Math.min(1600, Math.ceil(pad * 2 + gutter + longest * cw));
  const h = head + pad + lines.length * lh + pad;
  const c = document.createElement('canvas');
  c.width = w * scale;
  c.height = h * scale;
  const g = c.getContext('2d');
  g.scale(scale, scale);
  // card
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#f1f5f9';
  g.fillRect(0, 0, w, head);
  g.fillStyle = '#e2e8f0';
  g.fillRect(0, head - 1, w, 1);
  ['#f87171', '#fbbf24', '#34d399'].forEach((col, i) => {
    g.beginPath();
    g.fillStyle = col;
    g.arc(18 + i * 18, head / 2, 5.5, 0, Math.PI * 2);
    g.fill();
  });
  g.fillStyle = '#475569';
  g.font = `600 13px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.fillText(title, w / 2, head / 2 + 4.5);
  g.textAlign = 'left';
  // the grey ClassCode watermark, behind the code
  const img = await logo();
  if (img) {
    const lw = Math.min(w * 0.45, 260);
    const lhh = (lw * img.height) / img.width;
    g.save();
    g.globalAlpha = 0.09;
    g.filter = 'grayscale(1)';
    g.drawImage(img, (w - lw) / 2, head + (h - head - lhh) / 2, lw, lhh);
    g.restore();
  }
  g.fillStyle = 'rgba(100,116,139,.55)';
  g.font = '600 11px system-ui, sans-serif';
  g.textAlign = 'right';
  g.fillText('ClassCode', w - 12, h - 9);
  g.textAlign = 'left';
  // code
  g.font = `${size}px ${font}`;
  g.textBaseline = 'alphabetic';
  lines.forEach((text, i) => {
    const y = head + pad + i * lh + 15;
    g.fillStyle = '#94a3b8';
    g.textAlign = 'right';
    g.fillText(String(first + i), pad + gutter - 14, y);
    g.textAlign = 'left';
    const toks = tokens[i] || [{ offset: 0, type: '' }];
    toks.forEach((t, k) => {
      const part = text.slice(t.offset, toks[k + 1]?.offset ?? text.length);
      if (!part) return;
      g.fillStyle = colorOf(t.type || '');
      g.fillText(tab(part), pad + gutter + tab(text.slice(0, t.offset)).length * cw, y);
    });
  });
  return c;
}

/** The dialog: a preview, and buttons to download or copy the picture. */
export async function codePictureDialog({ monaco, editor, path }) {
  const model = editor.getModel();
  if (!model) return;
  const sel = editor.getSelection();
  let a = sel.startLineNumber;
  let b = sel.endLineNumber;
  if (sel.endColumn === 1 && b > a) b--;
  // nothing chosen: the whole file (up to 60 lines)
  if (sel.isEmpty()) {
    a = 1;
    b = model.getLineCount();
  }
  b = Math.min(b, a + 59);
  const lines = [];
  for (let n = a; n <= b; n++) lines.push(model.getLineContent(n));
  while (lines.length > 1 && !lines[lines.length - 1].trim()) lines.pop();
  // drop the indent the lines all share
  const cut = Math.min(...lines.filter((l) => l.trim()).map((l) => l.match(/^\s*/)[0].length));
  const shown = lines.map((l) => l.slice(Number.isFinite(cut) ? cut : 0));
  const lang = model.getLanguageId?.() || 'plaintext';
  const name = (path || 'code').split('/').pop();
  const canvas = await drawCodePicture({ monaco, lines: shown, first: a, lang, title: `${name}  ·  lines ${a}–${a + shown.length - 1}` });

  const dlg = document.createElement('dialog');
  dlg.className = 'push-dialog codepic-dialog';
  const close = () => (dlg.close(), dlg.remove());
  const msg = document.createElement('p');
  msg.className = 'small';
  msg.setAttribute('role', 'status');
  const img = document.createElement('img');
  img.className = 'codepic-preview';
  img.alt = `Picture of ${name}, lines ${a} to ${a + shown.length - 1}`;
  img.src = canvas.toDataURL('image/png');
  const btn = (label, fn, cls = 'btn') => Object.assign(document.createElement('button'), { className: cls, type: 'button', textContent: label, onclick: fn });
  const download = () => {
    const link = document.createElement('a');
    link.href = img.src;
    link.download = `${name.replace(/\.\w+$/, '')}-lines-${a}-${a + shown.length - 1}.png`;
    link.click();
  };
  const copy = () =>
    canvas.toBlob(async (blob) => {
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        msg.textContent = '✓ Copied. Paste it into a document or slide.';
      } catch {
        msg.textContent = "This browser can't copy pictures: use Download instead.";
      }
    });
  const top = document.createElement('div');
  top.className = 'row spread';
  const h = document.createElement('h3');
  h.textContent = '📸 Code picture';
  top.append(h, btn('✕', close, 'btn small'));
  const tip = document.createElement('p');
  tip.className = 'muted small';
  tip.textContent = sel.isEmpty() ? 'Tip: select some lines first to take a picture of just those.' : `Lines ${a} to ${a + shown.length - 1} of ${name}.`;
  const row = document.createElement('div');
  row.className = 'row';
  row.append(btn('⬇ Download PNG', download, 'btn primary'), btn('📋 Copy', copy));
  dlg.append(top, tip, img, row, msg);
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}
