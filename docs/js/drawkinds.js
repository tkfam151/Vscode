// Three more kinds of work: 🎨 drawing, 📄 PDF worksheet students write on, and
// 🎙 a voice or video answer. Each follows the WORK_KINDS contract in subjects.js.

import { h, when } from './assignments.js';
import { drawPad, paintPattern, cleanOps } from './drawpad.js';
import { loadPdf } from './viewer.js';
import { drafter, handIn, fileOf, handedIn } from './subjects.js';

const errorBox = () => h('p', { class: 'error', role: 'alert', hidden: true });
const showError = (box, e) => {
  box.textContent = e.message || String(e);
  box.hidden = false;
};
const readJson = (text, fallback) => {
  try {
    return JSON.parse(text) ?? fallback;
  } catch {
    return fallback;
  }
};
const readUrl = (file) =>
  new Promise((ok, bad) => {
    const r = new FileReader();
    r.onload = () => ok(r.result);
    r.onerror = () => bad(new Error('Could not read that file'));
    r.readAsDataURL(file);
  });
const loadImage = (src) =>
  new Promise((ok, bad) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => bad(new Error('Could not open that picture'));
    img.src = src;
  });
const mb = (n) => `${(n / 1048576).toFixed(1)} MB`;
const dataBytes = (url) => Math.floor(((url.length - url.indexOf(',') - 1) * 3) / 4);
const starterFile = (a, path) => (a.starter || []).find((f) => f.path === path)?.content || '';
const local = (key, value) => {
  try {
    if (value === undefined) return localStorage.getItem(key);
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {}
  return null;
};

// ---------------------------------------------------------------- 🎨 drawing --

const BACKGROUNDS = [
  ['blank', 'Blank'],
  ['grid', 'Squared'],
  ['lines', 'Lined'],
  ['dots', 'Dotted'],
  ['picture', 'A picture I choose'],
];

function drawingEditor(a) {
  const set = a.settings?.drawing || {};
  let picture = a.kind === 'drawing' ? starterFile(a, 'background.jpg') : '';
  let ratio = set.ratio || 0.65;
  const bg = h('select', {}, ...BACKGROUNDS.map(([v, t]) => h('option', { value: v, selected: (set.bg || 'blank') === v }, t)));
  const preview = h('img', { class: 'draw-pic', alt: 'The background picture' });
  const pick = h('input', { type: 'file', accept: 'image/*', 'aria-label': 'Background picture' });
  const picRow = h('div', { class: 'row' }, pick, preview);
  const show = () => {
    picRow.hidden = bg.value !== 'picture';
    preview.hidden = !picture;
    if (picture) preview.src = picture;
  };
  bg.onchange = show;
  pick.onchange = async () => {
    const f = pick.files[0];
    if (!f) return;
    // shrink it to at most 1200 px wide as a JPEG, so it stays small
    const img = await loadImage(await readUrl(f));
    const scale = Math.min(1, 1200 / img.width);
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    picture = c.toDataURL('image/jpeg', 0.8);
    ratio = Math.round((c.height / c.width) * 1000) / 1000;
    show();
  };
  show();
  return {
    el: h(
      'fieldset',
      { class: 'card' },
      h('legend', {}, '🎨 Drawing'),
      h('p', { class: 'muted small' }, 'Students draw with a pen, highlighter, shapes and text, on a finger, stylus or mouse. Their drawing saves as they go; you see it when marking.'),
      h('label', {}, 'Background ', bg),
      picRow,
    ),
    settings: () => {
      if (bg.value === 'picture' && !picture) throw new Error('Choose a background picture, or pick another background');
      return { drawing: { bg: bg.value, ...(bg.value === 'picture' && { ratio: Math.min(3, Math.max(0.2, ratio)) }) } };
    },
    starter: () => (bg.value === 'picture' && picture ? [{ path: 'background.jpg', content: picture }] : []),
  };
}

/** How to paint the drawing's background for this assignment. */
function drawingBackground(a) {
  const set = a.settings?.drawing || {};
  const pic = set.bg === 'picture' ? starterFile(a, 'background.jpg') : '';
  let img = null;
  return {
    ratio: pic ? set.ratio || 0.65 : 0.65,
    paint: async (ctx, w, hh) => {
      paintPattern(ctx, w, hh, pic ? 'blank' : set.bg || 'blank');
      if (pic) {
        img = img || (await loadImage(pic).catch(() => null));
        if (img) ctx.drawImage(img, 0, 0, w, hh);
      }
    },
  };
}

function drawingStudent({ a, s, backend, reload, unsubmit, err }) {
  const done = handedIn(s);
  const KEY = `classcode_drawing_${a.id}`;
  let saved = fileOf(s, 'drawing.json');
  if (!saved && !done) saved = local(KEY) || '';
  const note = h('span', { class: 'muted small' });
  const back = drawingBackground(a);
  let d = null;
  const pad = drawPad({
    ratio: back.ratio,
    ops: readJson(saved, []),
    readOnly: done,
    paintBackground: back.paint,
    label: 'Your drawing',
    onChange: (ops) => {
      local(KEY, JSON.stringify(ops));
      d?.changed();
    },
  });
  const get = () => ({ files: [{ path: 'drawing.json', content: JSON.stringify(pad.ops()) }], answers: {} });
  d = drafter(backend, a, get, note);
  const handBtn = h('button', { type: 'button', class: 'btn primary' }, 'Hand in');
  handBtn.onclick = async () => {
    if (!pad.ops().length) return showError(err, new Error('Draw something first.'));
    const files = [...get().files, { path: 'drawing.jpg', content: pad.png('image/jpeg') }];
    await handIn({ a, backend, files, reload, err });
  };
  return h(
    'div',
    { class: 'card draw-work' },
    h('h3', {}, '🎨 Your drawing'),
    done && h('p', { class: 'muted small' }, `You handed this in ${when(s.turnedInAt)}.`),
    pad.el,
    h('div', { class: 'row spread' }, h('span'), note),
    h('div', { class: 'row' }, !done && handBtn, s?.status === 'turned_in' && unsubmit()),
  );
}

function drawingTeacher({ a, s }) {
  const ops = readJson(fileOf(s, 'drawing.json'), []);
  if (!ops.length) return h('p', { class: 'muted' }, 'Nothing drawn yet.');
  const back = drawingBackground(a);
  const pad = drawPad({ ratio: back.ratio, ops, readOnly: true, paintBackground: back.paint, label: 'The student’s drawing' });
  return h('div', { class: 'card draw-work' }, pad.el);
}

// -------------------------------------------------------------- 📄 worksheet --

const MAX_PDF = 2.5 * 1048576;
const MAX_PAGES = 20;

function worksheetEditor(a) {
  let pdf = a.kind === 'worksheet' ? starterFile(a, 'worksheet.pdf') : '';
  const name = h('span', { class: 'muted small' });
  const pick = h('input', { type: 'file', accept: 'application/pdf,.pdf', 'aria-label': 'Worksheet PDF' });
  const show = () => (name.textContent = pdf ? `PDF added (${mb(dataBytes(pdf))}). Choose another to replace it.` : 'No PDF yet.');
  const problem = h('p', { class: 'error small', hidden: true });
  pick.onchange = async () => {
    problem.hidden = true;
    const f = pick.files[0];
    if (!f) return;
    if (f.size > MAX_PDF) {
      problem.textContent = `That PDF is ${mb(f.size)}; the most is 2.5 MB. Try saving it smaller (e.g. “reduced size” or fewer pictures).`;
      problem.hidden = false;
      return;
    }
    pdf = await readUrl(f);
    if (!pdf.startsWith('data:application/pdf')) pdf = `data:application/pdf;base64,${pdf.slice(pdf.indexOf(',') + 1)}`;
    show();
  };
  show();
  return {
    el: h(
      'fieldset',
      { class: 'card' },
      h('legend', {}, '📄 PDF worksheet'),
      h('p', { class: 'muted small' }, `Upload a worksheet (PDF, up to 2.5 MB and ${MAX_PAGES} pages). Students write, draw and type on top of it, then hand in. You see their writing on the worksheet when marking.`),
      pick,
      name,
      problem,
    ),
    settings: () => {
      if (!pdf) throw new Error('Upload the worksheet PDF');
      return {};
    },
    starter: () => (pdf ? [{ path: 'worksheet.pdf', content: pdf }] : []),
  };
}

/** The worksheet's pages, each a drawing pad with the page under the ink. */
function worksheetPages({ a, pages, readOnly, onChange }) {
  const box = h('div', { class: 'sheet-pages' }, h('p', { class: 'muted' }, 'Opening the worksheet…'));
  const pads = [];
  (async () => {
    const pdf = starterFile(a, 'worksheet.pdf');
    if (!pdf) return box.replaceChildren(h('p', { class: 'muted' }, 'The worksheet is missing. Ask your teacher.'));
    try {
      const doc = await loadPdf(pdf);
      const n = Math.min(doc.numPages, MAX_PAGES);
      const parts = [];
      for (let i = 1; i <= n; i++) {
        const page = await doc.getPage(i);
        const vp1 = page.getViewport({ scale: 1 });
        const paint = async (ctx, w, hh) => {
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, w, hh);
          const vp = page.getViewport({ scale: w / vp1.width });
          await page.render({ canvasContext: ctx, viewport: vp }).promise;
        };
        const pad = drawPad({ ratio: vp1.height / vp1.width, ops: pages[i] || [], readOnly, paintBackground: paint, label: `Worksheet page ${i}`, onChange: () => onChange?.() });
        pads[i] = pad;
        parts.push(h('section', { class: 'sheet-page' }, h('p', { class: 'muted small' }, `Page ${i} of ${n}`), pad.el));
      }
      if (doc.numPages > MAX_PAGES) parts.push(h('p', { class: 'muted small' }, `Only the first ${MAX_PAGES} pages are shown.`));
      box.replaceChildren(...parts);
    } catch (e) {
      box.replaceChildren(h('p', { class: 'error' }, `Could not open the worksheet: ${e.message}`));
    }
  })();
  return {
    el: box,
    pages: () => Object.fromEntries(pads.map((p, i) => [i, p?.ops()]).filter(([, ops]) => ops?.length)),
  };
}

const cleanPages = (x) => Object.fromEntries(Object.entries(x?.pages || {}).filter(([k]) => /^\d{1,2}$/.test(k)).map(([k, v]) => [k, cleanOps(v)]));

function worksheetStudent({ a, s, backend, reload, unsubmit, err }) {
  const done = handedIn(s);
  const KEY = `classcode_worksheet_${a.id}`;
  let saved = fileOf(s, 'annotations.json');
  if (!saved && !done) saved = local(KEY) || '';
  const note = h('span', { class: 'muted small' });
  let d = null;
  const sheet = worksheetPages({
    a,
    pages: cleanPages(readJson(saved, {})),
    readOnly: done,
    onChange: () => {
      local(KEY, get().files[0].content);
      d?.changed();
    },
  });
  const get = () => ({ files: [{ path: 'annotations.json', content: JSON.stringify({ pages: sheet.pages() }) }], answers: {} });
  d = drafter(backend, a, get, note);
  const handBtn = h('button', { type: 'button', class: 'btn primary' }, 'Hand in');
  handBtn.onclick = async () => {
    if (!Object.keys(sheet.pages()).length && !confirm('You have not written anything on the worksheet. Hand in anyway?')) return;
    await handIn({ a, backend, ...get(), reload, err });
  };
  return h(
    'div',
    { class: 'card sheet-work' },
    h('h3', {}, '📄 Your worksheet'),
    done ? h('p', { class: 'muted small' }, `You handed this in ${when(s.turnedInAt)}.`) : h('p', { class: 'muted small' }, 'Use the tools above each page to write, draw, highlight or type on it. It saves as you go.'),
    sheet.el,
    h('div', { class: 'row spread' }, h('span'), note),
    h('div', { class: 'row' }, !done && handBtn, s?.status === 'turned_in' && unsubmit()),
  );
}

function worksheetTeacher({ a, s }) {
  const pages = cleanPages(readJson(fileOf(s, 'annotations.json'), {}));
  if (!s || s.status === 'working') return h('p', { class: 'muted' }, 'Not handed in yet.');
  return h('div', { class: 'card sheet-work' }, !Object.keys(pages).length && h('p', { class: 'muted small' }, 'Nothing was written on the worksheet.'), worksheetPages({ a, pages, readOnly: true }).el);
}

// -------------------------------------------------------- 🎙 voice and video --

const MAX_MEDIA = 2.7 * 1048576; // stays under the 4 MB hand-in limit once saved
const LENGTHS = [30, 60, 120, 180];
const fmtSecs = (n) => `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, '0')}`;
const extOf = (type) => (/mp4/.test(type) ? (/^audio/.test(type) ? 'm4a' : 'mp4') : /ogg/.test(type) ? 'ogg' : /mpeg/.test(type) ? 'mp3' : /wav/.test(type) ? 'wav' : 'webm');
const recordingOf = (s) => (s?.files || []).find((f) => /^recording\./.test(f.path));

function mediaEditor(a) {
  const set = a.settings?.media || {};
  const mode = h(
    'select',
    {},
    ...[
      ['audio', '🎙 Voice only'],
      ['video', '🎥 Video'],
      ['either', 'Student chooses'],
    ].map(([v, t]) => h('option', { value: v, selected: (set.mode || 'audio') === v }, t)),
  );
  const len = h('select', {}, ...LENGTHS.map((n) => h('option', { value: n, selected: (set.maxSecs || 120) === n }, n < 60 ? `${n} seconds` : `${n / 60} minute${n > 60 ? 's' : ''}`)));
  return {
    el: h(
      'fieldset',
      { class: 'card' },
      h('legend', {}, '🎙 Voice or video answer'),
      h('p', { class: 'muted small' }, 'Students record an answer on their device (reading aloud, speaking practice, explaining their thinking, a performance), listen back, then hand it in. Recordings are kept small; video is low resolution.'),
      h('div', { class: 'row' }, h('label', { class: 'inline' }, 'Record ', mode), h('label', { class: 'inline' }, ' up to ', len)),
    ),
    settings: () => ({ media: { mode: mode.value, maxSecs: Number(len.value) } }),
  };
}

function mediaPlayer(file) {
  const video = /^data:video/.test(file.content) && !/\.(m4a|ogg|mp3|wav)$/.test(file.path);
  return h(video ? 'video' : 'audio', { class: 'media-play', controls: true, src: file.content, preload: 'metadata' });
}

function mediaStudent({ a, s, backend, reload, unsubmit, err }) {
  const done = handedIn(s);
  const set = a.settings?.media || {};
  const maxSecs = Math.min(300, set.maxSecs || 120);
  const mode = set.mode || 'audio';
  const box = h('div', { class: 'media-box' });
  const status = h('p', { class: 'muted small', role: 'status' });
  let take = done ? null : recordingOf(s) || null; // { path, content }
  let rec = null;

  const pickFile = h('input', { type: 'file', accept: mode === 'audio' ? 'audio/*' : mode === 'video' ? 'video/*' : 'audio/*,video/*', hidden: true, 'aria-label': 'Upload a recording' });
  pickFile.onchange = async () => {
    const f = pickFile.files[0];
    if (!f) return;
    if (f.size > MAX_MEDIA) return showError(err, new Error(`That recording is ${mb(f.size)}; the most is ${mb(MAX_MEDIA)}. Record a shorter one.`));
    take = { path: `recording.${f.name.split('.').pop().toLowerCase().replace(/[^a-z0-9]/g, '') || 'webm'}`, content: await readUrl(f) };
    draw();
  };

  const start = async (kind) => {
    err.hidden = true;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') return showError(err, new Error('This browser cannot record. Upload a recording instead.'));
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia(kind === 'video' ? { audio: true, video: { width: 320, height: 240, facingMode: 'user' } } : { audio: true });
    } catch {
      return showError(err, new Error(`ClassCode could not use your ${kind === 'video' ? 'camera' : 'microphone'}. Allow it in the browser, then try again.`));
    }
    const types = kind === 'video' ? ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'] : ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
    const mimeType = types.find((t) => MediaRecorder.isTypeSupported?.(t)) || '';
    const r = new MediaRecorder(stream, { ...(mimeType && { mimeType }), audioBitsPerSecond: 32000, ...(kind === 'video' && { videoBitsPerSecond: 200000 }) });
    const chunks = [];
    let secs = 0;
    let size = 0;
    const live = kind === 'video' ? h('video', { class: 'media-play', muted: true, autoplay: true, playsinline: true }) : null;
    if (live) {
      live.muted = true;
      live.srcObject = stream;
    }
    const stopBtn = h('button', { type: 'button', class: 'btn primary' }, '⏹ Stop');
    const clock = h('strong', { class: 'media-clock' }, `0:00 / ${fmtSecs(maxSecs)}`);
    const tick = setInterval(() => {
      secs++;
      clock.textContent = `${fmtSecs(secs)} / ${fmtSecs(maxSecs)}`;
      if (secs >= maxSecs || size > MAX_MEDIA * 0.95) r.state === 'recording' && r.stop();
    }, 1000);
    r.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
      size += e.data.size;
    };
    r.onstop = async () => {
      clearInterval(tick);
      stream.getTracks().forEach((t) => t.stop());
      rec = null;
      const type = r.mimeType || mimeType || (kind === 'video' ? 'video/webm' : 'audio/webm');
      const blob = new Blob(chunks, { type });
      if (blob.size > MAX_MEDIA) {
        showError(err, new Error(`That recording is ${mb(blob.size)}, too big to hand in. Record a shorter one.`));
        return draw();
      }
      let ext = extOf(type);
      if (kind === 'audio' && ext === 'mp4') ext = 'm4a';
      take = { path: `recording.${ext}`, content: await readUrl(blob) };
      draw();
    };
    stopBtn.onclick = () => r.state === 'recording' && r.stop();
    r.start(1000);
    rec = r;
    box.replaceChildren(h('p', { class: 'media-rec' }, h('span', { class: 'rec-dot', 'aria-hidden': 'true' }), ` Recording ${kind === 'video' ? 'video' : 'your voice'}… `, clock), live || '', h('div', { class: 'row' }, stopBtn));
  };

  const draw = () => {
    if (done) {
      const f = recordingOf(s);
      return box.replaceChildren(h('p', { class: 'muted small' }, `You handed this in ${when(s.turnedInAt)}.`), f ? mediaPlayer(f) : h('p', { class: 'muted' }, 'No recording.'), h('div', { class: 'row' }, s?.status === 'turned_in' && unsubmit()));
    }
    const recBtns = [
      (mode === 'audio' || mode === 'either') && h('button', { type: 'button', class: `btn${take ? '' : ' primary'}`, onclick: () => start('audio') }, take ? '🎙 Record again' : '🎙 Record my voice'),
      (mode === 'video' || mode === 'either') && h('button', { type: 'button', class: `btn${take ? '' : ' primary'}`, onclick: () => start('video') }, take ? '🎥 Record again' : '🎥 Record a video'),
      h('button', { type: 'button', class: 'btn small', onclick: () => pickFile.click() }, '⬆ Upload a recording'),
    ];
    const handBtn = h('button', { type: 'button', class: 'btn primary' }, 'Hand in');
    handBtn.onclick = () => handIn({ a, backend, files: [take], reload, err });
    status.textContent = `Up to ${fmtSecs(maxSecs)}. Listen back before you hand in.`;
    box.replaceChildren(status, h('div', { class: 'row' }, ...recBtns), pickFile, take ? h('div', {}, h('p', { class: 'muted small' }, `Your recording (${mb(dataBytes(take.content))})`), mediaPlayer(take), h('div', { class: 'row' }, handBtn)) : '');
  };
  draw();
  const card = h('div', { class: 'card media-work' }, h('h3', {}, mode === 'video' ? '🎥 Your video' : '🎙 Your recording'), box);
  // stop the microphone or camera if the student leaves the page while recording
  const leave = () => setTimeout(() => {
    if (card.isConnected) return;
    removeEventListener('hashchange', leave);
    if (rec?.state === 'recording') rec.stop();
  }, 0);
  addEventListener('hashchange', leave);
  return card;
}

function mediaTeacher({ s }) {
  const f = recordingOf(s);
  if (!f) return h('p', { class: 'muted' }, 'No recording yet.');
  return h('div', { class: 'card media-work' }, mediaPlayer(f), h('p', { class: 'muted small' }, `${f.path} · ${mb(dataBytes(f.content))}`));
}

export const DRAW_KINDS = {
  worksheet: { icon: '📄', label: '📄 PDF worksheet (students write on it)', feature: 'worksheet', editor: worksheetEditor, student: worksheetStudent, teacher: worksheetTeacher },
  drawing: { icon: '🎨', label: '🎨 Drawing (diagram, map, sketch)', feature: 'drawing', editor: drawingEditor, student: drawingStudent, teacher: drawingTeacher },
  media: { icon: '🎙', label: '🎙 Voice or video answer', feature: 'media', editor: mediaEditor, student: mediaStudent, teacher: mediaTeacher },
};
