// 🔊 Read along: a bar above assignment instructions that reads them aloud and highlights each
// word as it is spoken (click a word to start from there), with pause, stop and speed. Words
// from the class's Coding words list get a dotted underline; tap one to see what it means.
// The reading settings (easy-read font, spacing, tint) are carried into the instructions too.
import { h } from './assignments.js';
import { featureOn } from './features.js';

const READ_KEY = 'classcode_reading';
const settings = () => {
  try {
    return JSON.parse(localStorage.getItem(READ_KEY)) || {};
  } catch {
    return {};
  }
};
const saveRate = (rate) => {
  try {
    localStorage.setItem(READ_KEY, JSON.stringify({ ...settings(), rate }));
  } catch {}
};

export const TINTS = { cream: '#fdf6e3', blue: '#e8f1fb', green: '#eaf6ec', rose: '#fbecef', grey: '#eeeeee' };

const FRAME_CSS = `
.rw { border-radius: 3px; cursor: pointer; }
.rw.now { background: #fde68a; box-shadow: 0 0 0 2px #fde68a; }
.cw { text-decoration: underline dotted #2563eb 2px; text-underline-offset: 3px; }
html.read-font body { font-family: "Atkinson Hyperlegible", Verdana, Tahoma, sans-serif; letter-spacing: .02em; }
html.read-spacing body { line-height: 1.8; word-spacing: .12em; }
`;

/** Splits text nodes in the frame into word spans (code blocks are left alone). Returns the spans. */
export function wrapWords(doc) {
  if (doc.body.dataset.wrapped) return [...doc.querySelectorAll('.rw')];
  doc.body.dataset.wrapped = '1';
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement.closest('pre, script, style') || !n.nodeValue.trim() ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const n of nodes) {
    const frag = doc.createDocumentFragment();
    for (const part of n.nodeValue.split(/(\s+)/)) {
      if (!part) continue;
      if (/^\s+$/.test(part)) frag.append(part);
      else {
        const s = doc.createElement('span');
        s.className = 'rw';
        s.textContent = part;
        frag.append(s);
      }
    }
    n.replaceWith(frag);
  }
  return [...doc.querySelectorAll('.rw')];
}

const bare = (w) => w.toLowerCase().replace(/^[^\p{L}\p{N}_]+|[^\p{L}\p{N}_]+$/gu, '');

/** Marks class words (one or more words long) in the spans; returns how many were found. */
export function markWords(spans, words) {
  const terms = words.map((w) => ({ parts: String(w.word).toLowerCase().split(/\s+/).filter(Boolean), w })).filter((t) => t.parts.length).sort((a, b) => b.parts.length - a.parts.length);
  let found = 0;
  for (let i = 0; i < spans.length; i++) {
    if (spans[i].classList.contains('cw')) continue;
    const t = terms.find(({ parts }) => parts.every((p, j) => spans[i + j] && bare(spans[i + j].textContent) === p.replace(/[^\p{L}\p{N}_]/gu, '')));
    if (!t) continue;
    found++;
    for (let j = 0; j < t.parts.length; j++) {
      spans[i + j].classList.add('cw');
      spans[i + j].title = `${t.w.word}: ${t.w.meaning}`;
      spans[i + j].dataset.word = t.w.word;
    }
    i += t.parts.length - 1;
  }
  return found;
}

/** Carries this page's reading settings into a note frame. */
function styleFrame(doc) {
  if (!doc.getElementById('ra-style')) {
    const st = doc.createElement('style');
    st.id = 'ra-style';
    st.textContent = FRAME_CSS;
    doc.head.append(st);
  }
  const r = settings();
  doc.documentElement.classList.toggle('read-font', !!r.font);
  doc.documentElement.classList.toggle('read-spacing', !!r.spacing);
  doc.body.style.background = TINTS[r.tint] || '';
}

const whenLoaded = (frame, fn) => {
  const go = () => {
    try {
      if (frame.contentDocument?.body?.childNodes.length) fn(frame.contentDocument);
    } catch {}
  };
  frame.addEventListener('load', go);
  go();
};

/**
 * The read-along bar. `box` holds the instructions' note frame (it can be swapped, as with
 * levels); `words` is a promise of the class's coding words (or null).
 */
export function readAlongBar({ box, words }) {
  const tip = h('p', { class: 'ra-tip small', hidden: true, 'aria-live': 'polite' });
  const rate = h('select', { class: 'ra-rate', 'aria-label': 'Reading speed', onchange: () => saveRate(Number(rate.value)) }, [[0.7, '🐢 Slow'], [0.95, 'Normal'], [1.2, '🐇 Fast']].map(([v, t]) => h('option', { value: v, selected: Number(settings().rate || 0.95) === v }, t)));
  const playBtn = h('button', { type: 'button', class: 'btn small primary', onclick: () => (speechSynthesis.speaking && speechSynthesis.paused ? (speechSynthesis.resume(), sync()) : start(0)) }, '🔊 Read along');
  const pauseBtn = h('button', { type: 'button', class: 'btn small', hidden: true, onclick: () => (speechSynthesis.pause(), sync()) }, '⏸ Pause');
  const stopBtn = h('button', { type: 'button', class: 'btn small', hidden: true, onclick: () => stop() }, '■ Stop');
  let spans = [];
  let now = null;
  let run = 0;
  const frame = () => box.querySelector('iframe.note-frame');
  const sync = () => {
    const on = speechSynthesis.speaking;
    pauseBtn.hidden = !on || speechSynthesis.paused;
    stopBtn.hidden = !on;
    playBtn.textContent = on && speechSynthesis.paused ? '▶ Carry on' : '🔊 Read along';
  };
  const light = (s) => {
    now?.classList.remove('now');
    now = s;
    if (s) {
      s.classList.add('now');
      s.scrollIntoView?.({ block: 'nearest' });
    }
  };
  const stop = () => {
    run++;
    speechSynthesis.cancel();
    light(null);
    sync();
  };
  const start = (from) => {
    if (!('speechSynthesis' in window)) return alert('This browser cannot read aloud.');
    const f = frame();
    if (!f?.contentDocument) return;
    spans = wrapWords(f.contentDocument);
    if (!spans.length) return;
    speechSynthesis.cancel();
    const id = ++run;
    const list = spans.slice(from);
    const starts = [];
    let text = '';
    for (const s of list) {
      starts.push(text.length);
      text += `${s.textContent} `;
    }
    const u = new SpeechSynthesisUtterance(text.slice(0, 30000));
    u.lang = /[฀-๿]/.test(text) ? 'th-TH' : 'en-GB';
    u.rate = Number(settings().rate) || 0.95;
    rate.value = String(u.rate);
    u.onboundary = (e) => {
      if (id !== run || e.name === 'sentence') return;
      let lo = 0;
      let hi = starts.length - 1;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (starts[mid] <= e.charIndex) lo = mid;
        else hi = mid - 1;
      }
      light(list[lo]);
    };
    u.onend = u.onerror = () => id === run && (light(null), sync());
    light(list[0]);
    speechSynthesis.speak(u);
    sync();
    setTimeout(sync, 300);
  };
  const enhance = (doc) => {
    styleFrame(doc);
    const got = wrapWords(doc);
    doc.body.addEventListener('click', (e) => {
      const s = e.target.closest?.('.rw');
      if (!s) return;
      if (s.classList.contains('cw')) {
        tip.hidden = false;
        tip.textContent = `📖 ${s.title}`;
      }
      if (speechSynthesis.speaking) start(got.indexOf(s));
    });
    words?.then((list) => list?.length && markWords(got, list)).catch(() => {});
  };
  const watch = () => {
    const f = frame();
    if (f && !f.dataset.ra) {
      f.dataset.ra = '1';
      whenLoaded(f, enhance);
    }
  };
  new MutationObserver((ms) => {
    if (!ms.some((m) => [...m.addedNodes].some((n) => n.nodeName === 'IFRAME' || n.querySelector?.('iframe')))) return;
    stop();
    watch();
  }).observe(box, { childList: true, subtree: true });
  watch();
  addEventListener('hashchange', () => speechSynthesis?.cancel(), { once: true });
  return h('div', { class: 'ra-bar' }, h('div', { class: 'row' }, playBtn, pauseBtn, stopBtn, rate, h('span', { class: 'muted small' }, 'Click a word to read from there.')), tip);
}

/** The instructions card with the bar on top, when the switch is on. */
export function withReadAlong({ card, backend, classId, feats }) {
  if (!featureOn(feats, 'readalong') || !('speechSynthesis' in window)) return card;
  const words = featureOn(feats, 'codingwords') && backend.classWords ? backend.classWords(classId).catch(() => []) : null;
  card.prepend(readAlongBar({ box: card, words }));
  return card;
}
