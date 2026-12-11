// Viewing learning files inside ClassCode, and presenting them on the board.
//
//   viewFile({ data, name, title, canDownload, canPresent })
//       A full-window viewer for PDFs (drawn page by page with PDF.js, so there
//       is no browser PDF toolbar with its download button), pictures, video,
//       audio and text. Students get this without a download button.
//   present({ data, name, title } | { slides: [html], title })
//       Full screen, one page or slide at a time, arrow keys, and a pen to
//       write on worksheets.
//
// This keeps learning files in the browser for students; it can't stop
// someone photographing or screenshotting a page, and doesn't claim to.

import { noteHtml } from './materials.js';

const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat().filter((x) => x != null && x !== false));
  return e;
};

const ext = (name) => (String(name).toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || '';
export const kindOf = (name) => {
  const e = ext(name);
  if (e === 'pdf') return 'pdf';
  if (e === 'pptx') return 'pptx';
  if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp'].includes(e)) return 'image';
  if (['mp4', 'webm', 'mov', 'm4v'].includes(e)) return 'video';
  if (['mp3', 'wav', 'ogg', 'm4a'].includes(e)) return 'audio';
  if (['txt', 'md', 'py', 'js', 'html', 'css', 'json', 'csv', 'c', 'cpp', 'java', 'lua', 'sql', 'xml', 'yaml', 'yml', 'ts'].includes(e)) return 'text';
  return 'other';
};
/** Can the viewer show this file? (Word and older .ppt files: upload them as PDF or .pptx.) */
export const canView = (name) => kindOf(name) !== 'other';

const bytes = (url) => Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0));
const noSave = (e) => e.preventDefault();

// PowerPoint slides are read in pptx.js, loaded only when one opens
const loadPptx = (data) => import('./pptx.js').then((m) => m.readPptx(data));

let pdfjs = null;
export async function loadPdf(data) {
  if (!pdfjs) {
    pdfjs = await import(new URL('../vendor/pdfjs/pdf.min.mjs', import.meta.url).href);
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
  }
  return pdfjs.getDocument({ data: bytes(data), isEvalSupported: false }).promise;
}

/** Draw one PDF page into a canvas that fits width × height (CSS pixels). */
export async function drawPage(doc, n, canvas, width, height) {
  const page = await doc.getPage(n);
  const base = page.getViewport({ scale: 1 });
  const scale = Math.min(width / base.width, height ? height / base.height : Infinity);
  const ratio = window.devicePixelRatio || 1;
  const vp = page.getViewport({ scale: scale * ratio });
  canvas.width = Math.floor(vp.width);
  canvas.height = Math.floor(vp.height);
  canvas.style.width = `${Math.floor(vp.width / ratio)}px`;
  canvas.style.height = `${Math.floor(vp.height / ratio)}px`;
  await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
}

function overlay(cls, label) {
  const box = el('div', { class: `viewer ${cls}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': label, oncontextmenu: noSave });
  const prevFocus = document.activeElement;
  const close = () => {
    box.remove();
    document.removeEventListener('keydown', onKey, true);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    prevFocus?.focus?.();
  };
  const keys = {};
  const onKey = (e) => {
    if (e.key === 'Escape' && !document.fullscreenElement) return (e.preventDefault(), close());
    if ((e.ctrlKey || e.metaKey) && ['s', 'p'].includes(e.key.toLowerCase()) && !box.dataset.download) e.preventDefault(); // no "save page" / "print" shortcut
    keys[e.key]?.(e);
  };
  document.addEventListener('keydown', onKey, true);
  document.body.append(box);
  return { box, close, keys };
}

/** Open a learning file in the viewer. */
export function viewFile({ data, name, title = name, canDownload = false, canPresent = false, onDownload }) {
  const { box, close } = overlay('viewer-file', title);
  if (canDownload) box.dataset.download = '1';
  const body = el('div', { class: 'viewer-body', ondragstart: noSave });
  const kind = kindOf(name);
  box.append(
    el(
      'div',
      { class: 'viewer-bar' },
      el('strong', { class: 'viewer-title' }, title),
      el('span', { class: 'viewer-spacer' }),
      canPresent && kind !== 'other' && el('button', { class: 'btn small', type: 'button', onclick: () => (close(), present({ data, name, title })) }, '📽 Present'),
      canDownload && el('button', { class: 'btn small', type: 'button', onclick: () => onDownload?.() }, '⬇ Download'),
      el('button', { class: 'btn small', type: 'button', onclick: close, 'aria-label': 'Close' }, '✕ Close'),
    ),
    body,
  );
  box.querySelector('button:last-child').focus();
  if (kind === 'pdf') {
    body.append(el('p', { class: 'viewer-note' }, 'Loading…'));
    loadPdf(data)
      .then(async (doc) => {
        body.replaceChildren();
        const width = Math.min(body.clientWidth - 32, 980);
        for (let n = 1; n <= doc.numPages; n++) {
          const c = el('canvas', { class: 'viewer-page', 'aria-label': `Page ${n} of ${doc.numPages}` });
          body.append(c);
          await drawPage(doc, n, c, width);
          if (!box.isConnected) return;
        }
      })
      .catch((e) => body.replaceChildren(el('p', { class: 'viewer-note' }, `This PDF couldn't be opened (${e.message}).`)));
  } else if (kind === 'pptx') {
    body.append(el('p', { class: 'viewer-note' }, 'Loading slides…'));
    loadPptx(data)
      .then((deck) => {
        body.replaceChildren();
        const width = Math.min(body.clientWidth - 32, 980);
        for (let n = 1; n <= deck.count; n++) body.append(deck.slide(n, width));
        if (!deck.count) body.append(el('p', { class: 'viewer-note' }, 'This presentation has no slides.'));
      })
      .catch((e) => body.replaceChildren(el('p', { class: 'viewer-note' }, `These slides couldn't be opened (${e.message}).`)));
  } else if (kind === 'image') {
    body.append(el('img', { class: 'viewer-img', src: data, alt: title, draggable: 'false' }));
  } else if (kind === 'video') {
    body.append(el('video', { class: 'viewer-media', src: data, controls: true, controlslist: canDownload ? null : 'nodownload noplaybackrate', disablepictureinpicture: true }));
  } else if (kind === 'audio') {
    body.append(el('audio', { src: data, controls: true, controlslist: canDownload ? null : 'nodownload' }));
  } else if (kind === 'text') {
    let text = '';
    try {
      text = new TextDecoder('utf-8').decode(bytes(data));
    } catch {}
    body.append(el('pre', { class: 'viewer-text' }, text));
  } else {
    body.append(
      el(
        'p',
        { class: 'viewer-note' },
        canDownload
          ? 'This kind of file can\'t be shown in the browser. Students won\'t be able to open it: upload slides as PowerPoint (.pptx) or PDF, and worksheets as PDF, so everyone can view them here.'
          : 'This kind of file can\'t be shown here. Ask your teacher to upload it as a PDF.',
      ),
    );
  }
  return { close };
}

/** Split a note into slides at lines with just --- on them. */
export const noteSlides = (md) =>
  String(md)
    .split(/\n-{3,}\s*\n/)
    .map((s) => s.trim())
    .filter(Boolean);

/**
 * Present full screen: a file (PDF pages, a picture) or slides (Markdown).
 * Keys: → / Space / PageDown next, ← / PageUp back, P pen, C clear, F full screen, Esc leave.
 */
export function present({ data, name, title = name, slides }) {
  const { box, close, keys } = overlay('viewer-present', `Presenting ${title}`);
  const stage = el('div', { class: 'present-stage' });
  const ink = el('canvas', { class: 'present-ink' });
  const count = el('span', { class: 'present-count' });
  const penBtn = el('button', { class: 'btn small', type: 'button', title: 'Write on the page (P)', 'aria-pressed': 'false' }, '✏️ Pen');
  const bar = el(
    'div',
    { class: 'present-bar' },
    el('button', { class: 'btn small', type: 'button', 'aria-label': 'Previous', onclick: () => go(-1) }, '‹'),
    count,
    el('button', { class: 'btn small', type: 'button', 'aria-label': 'Next', onclick: () => go(1) }, '›'),
    penBtn,
    el('button', { class: 'btn small', type: 'button', title: 'Clear the writing (C)', onclick: () => clearInk() }, '🧽'),
    el('button', { class: 'btn small', type: 'button', title: 'Full screen (F)', onclick: () => full() }, '⛶'),
    el('button', { class: 'btn small', type: 'button', onclick: close }, '✕'),
  );
  box.append(stage, ink, bar);
  let page = 1;
  let total = 1;
  let doc = null;
  let deck = null;
  const md = slides ? slides : name && kindOf(name) === 'text' && /\.md$/i.test(name) ? noteSlides(new TextDecoder().decode(bytes(data))) : null;

  // ---- the pen: drawing stays on the screen only, one layer per page
  const drawings = new Map();
  let pen = false;
  let drawing = false;
  const ctx = ink.getContext('2d');
  const sizeInk = () => {
    ink.width = box.clientWidth * (window.devicePixelRatio || 1);
    ink.height = box.clientHeight * (window.devicePixelRatio || 1);
    ctx.setTransform(window.devicePixelRatio || 1, 0, 0, window.devicePixelRatio || 1, 0, 0);
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#dc2626';
  };
  const saveInk = () => drawings.set(page, ctx.getImageData(0, 0, ink.width, ink.height));
  const restoreInk = () => {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, ink.width, ink.height);
    const img = drawings.get(page);
    if (img && img.width === ink.width) ctx.putImageData(img, 0, 0);
    ctx.restore();
  };
  const clearInk = () => {
    drawings.delete(page);
    restoreInk();
  };
  const setPen = (on) => {
    pen = on;
    ink.classList.toggle('on', on);
    penBtn.setAttribute('aria-pressed', String(on));
  };
  penBtn.onclick = () => setPen(!pen);
  const pt = (e) => {
    const r = ink.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };
  ink.addEventListener('pointerdown', (e) => {
    if (!pen) return;
    drawing = true;
    ink.setPointerCapture(e.pointerId);
    ctx.beginPath();
    ctx.moveTo(...pt(e));
  });
  ink.addEventListener('pointermove', (e) => {
    if (!drawing) return;
    ctx.lineTo(...pt(e));
    ctx.stroke();
  });
  ink.addEventListener('pointerup', () => {
    if (drawing) saveInk();
    drawing = false;
  });

  async function show() {
    count.textContent = `${page} / ${total}`;
    const w = box.clientWidth - 40;
    const h = box.clientHeight - 80;
    if (md) {
      stage.replaceChildren(el('div', { class: 'present-slide' }));
      stage.firstChild.innerHTML = noteHtml(md[page - 1] || '');
    } else if (deck) {
      stage.replaceChildren(deck.slide(page, w, h));
    } else if (doc) {
      const c = el('canvas', { class: 'present-page' });
      await drawPage(doc, page, c, w, h);
      stage.replaceChildren(c);
    }
    restoreInk();
  }
  function go(d) {
    const next = Math.min(total, Math.max(1, page + d));
    if (next === page) return;
    page = next;
    show();
  }
  const full = () => (document.fullscreenElement ? document.exitFullscreen() : box.requestFullscreen?.())?.catch?.(() => {});
  Object.assign(keys, {
    ArrowRight: () => go(1),
    ArrowDown: () => go(1),
    PageDown: () => go(1),
    ' ': (e) => (e.preventDefault(), go(1)),
    ArrowLeft: () => go(-1),
    ArrowUp: () => go(-1),
    PageUp: () => go(-1),
    p: () => setPen(!pen),
    c: () => clearInk(),
    f: () => full(),
    Escape: () => document.fullscreenElement && document.exitFullscreen(),
  });
  stage.addEventListener('click', (e) => !pen && (e.clientX > box.clientWidth / 2 ? go(1) : go(-1)));
  const onResize = () => (sizeInk(), drawings.clear(), show());
  window.addEventListener('resize', onResize);
  new MutationObserver((_, o) => !box.isConnected && (window.removeEventListener('resize', onResize), o.disconnect())).observe(document.body, { childList: true });
  sizeInk();

  if (md) {
    total = Math.max(1, md.length);
    show();
  } else if (kindOf(name) === 'pdf') {
    stage.append(el('p', { class: 'viewer-note' }, 'Loading…'));
    loadPdf(data)
      .then((d) => {
        doc = d;
        total = d.numPages;
        show();
      })
      .catch((e) => stage.replaceChildren(el('p', { class: 'viewer-note' }, `This PDF couldn't be opened (${e.message}).`)));
  } else if (kindOf(name) === 'pptx') {
    stage.append(el('p', { class: 'viewer-note' }, 'Loading slides…'));
    loadPptx(data)
      .then((d) => {
        deck = d;
        total = Math.max(1, d.count);
        show();
      })
      .catch((e) => stage.replaceChildren(el('p', { class: 'viewer-note' }, `These slides couldn't be opened (${e.message}).`)));
  } else if (kindOf(name) === 'image') {
    stage.append(el('img', { class: 'present-img', src: data, alt: title, draggable: 'false' }));
    count.textContent = '1 / 1';
  } else {
    stage.append(el('p', { class: 'viewer-note' }, 'This file can\'t be presented. PowerPoint (.pptx), PDFs, pictures and notes can.'));
  }
  box.requestFullscreen?.().catch(() => {});
  return { close };
}
