// Work for every subject, not only coding: each kind of assignment brings its own
// editor settings, the student's page and what the teacher sees when marking.
//   WORK_KINDS[kind] = { icon, label, feature, editor(a) -> { el, settings(), starter()? }, student(ctx), teacher(ctx) }
// starter() gives files the work needs (a worksheet PDF, a background picture), saved with the assignment.
// Student work is saved as submission files, e.g. answer.html or drawing.png.

import { h, when } from './assignments.js';
import { askChecklist } from './teach.js';
import { DRAW_KINDS } from './drawkinds.js';

const errorBox = () => h('p', { class: 'error', role: 'alert', hidden: true });
const showError = (box, e) => {
  box.textContent = e?.message || String(e);
  box.hidden = false;
};

// ------------------------------------------------------- safe student HTML --

const KEEP = new Set(['P', 'BR', 'B', 'STRONG', 'I', 'EM', 'U', 'H2', 'H3', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'DIV', 'SUB', 'SUP']);
/** Only simple formatting survives: no attributes, links, images, scripts or styles. */
export function cleanHtml(html) {
  const doc = new DOMParser().parseFromString(`<body>${String(html || '')}</body>`, 'text/html');
  const walk = (node) => {
    for (const el of [...node.children]) {
      walk(el);
      if (!KEEP.has(el.tagName)) {
        if (/^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|TEMPLATE|SVG|MATH|NOSCRIPT)$/.test(el.tagName)) el.remove();
        else el.replaceWith(...el.childNodes);
      } else for (const at of [...el.attributes]) el.removeAttribute(at.name);
    }
  };
  walk(doc.body);
  return doc.body.innerHTML.slice(0, 1_000_000);
}
const wordCount = (text) => (String(text || '').trim().match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || []).length;
const fileOf = (s, path) => (s?.files || []).find((f) => f.path === path)?.content || '';
const handedIn = (s) => s && s.status !== 'working';

/** Hand in (after the checklist, if there is one). */
async function handIn({ a, backend, files, answers = {}, reload, err }) {
  if (a.settings?.checklist?.length) {
    if (!(await askChecklist(a.settings.checklist))) return;
  } else if (!confirm('Hand in your work? You can unsubmit it to make changes until your teacher marks it.')) return;
  try {
    await backend.turnIn(a.id, { files, answers });
    reload();
  } catch (e) {
    showError(err, e);
  }
}

/** Saves a draft a few seconds after the last change. */
function drafter(backend, a, get, note) {
  let t = null;
  const saveNow = async () => {
    clearTimeout(t);
    t = null;
    try {
      await backend.saveDraft(a.id, get());
      note.textContent = `Saved ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    } catch (e) {
      note.textContent = `Not saved: ${e.message}`;
    }
  };
  return {
    changed: () => {
      note.textContent = 'Editing…';
      clearTimeout(t);
      t = setTimeout(saveNow, 2500);
    },
    saveNow,
    pending: () => t != null,
  };
}

// ---------------------------------------------------------- ✍️ written work --

function writtenEditor(a) {
  const min = h('input', { type: 'number', min: 0, max: 20000, class: 'pts', value: a.settings?.words?.min || '', placeholder: '0' });
  const max = h('input', { type: 'number', min: 0, max: 20000, class: 'pts', value: a.settings?.words?.max || '', placeholder: '–' });
  return {
    el: h('fieldset', { class: 'card' }, h('legend', {}, '✍️ Written answer'), h('p', { class: 'muted small' }, 'Students write in a simple editor (bold, headings, lists) that saves as they type, then hand in. You mark it here with feedback.'), h('div', { class: 'row' }, h('label', { class: 'inline' }, 'Words: at least ', min), h('label', { class: 'inline' }, ' and at most ', max))),
    settings: () => {
      const lo = Math.round(Number(min.value) || 0);
      const hi = Math.round(Number(max.value) || 0);
      if (hi && lo > hi) throw new Error('The most words must be more than the fewest');
      return lo || hi ? { words: { ...(lo && { min: lo }), ...(hi && { max: hi }) } } : {};
    },
  };
}

const TOOLS = [
  ['bold', 'B', 'Bold (Ctrl+B)'],
  ['italic', 'I', 'Italic (Ctrl+I)'],
  ['underline', 'U', 'Underline (Ctrl+U)'],
  ['h2', 'H', 'Heading'],
  ['insertUnorderedList', '•', 'Bullet list'],
  ['insertOrderedList', '1.', 'Numbered list'],
  ['blockquote', '❝', 'Quote'],
  ['undo', '↶', 'Undo'],
  ['redo', '↷', 'Redo'],
];

function writtenStudent({ a, s, backend, reload, unsubmit, err }) {
  const done = handedIn(s);
  const KEY = `classcode_written_${a.id}`;
  let start = fileOf(s, 'answer.html');
  if (!start && !done)
    try {
      start = localStorage.getItem(KEY) || '';
    } catch {}
  const area = h('div', { class: 'write-area', contenteditable: String(!done), role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Your answer', spellcheck: 'true' });
  area.innerHTML = cleanHtml(start);
  const count = h('span', { class: 'muted small' });
  const note = h('span', { class: 'muted small' });
  const w = a.settings?.words || {};
  const showCount = () => {
    const n = wordCount(area.innerText);
    count.textContent = `${n} word${n === 1 ? '' : 's'}${w.min ? ` · at least ${w.min}` : ''}${w.max ? ` · at most ${w.max}` : ''}`;
    count.classList.toggle('error', (w.min && n < w.min) || (w.max && n > w.max));
    return n;
  };
  showCount();
  const get = () => ({ files: [{ path: 'answer.html', content: cleanHtml(area.innerHTML) }], answers: {} });
  const d = drafter(backend, a, get, note);
  area.addEventListener('input', () => {
    showCount();
    try {
      localStorage.setItem(KEY, area.innerHTML);
    } catch {}
    d.changed();
  });
  area.addEventListener('paste', (ev) => {
    // paste as plain text, so no outside formatting or pictures come in
    ev.preventDefault();
    document.execCommand('insertText', false, ev.clipboardData.getData('text/plain'));
  });
  const bar = h(
    'div',
    { class: 'write-bar', role: 'toolbar', 'aria-label': 'Formatting' },
    ...TOOLS.map(([cmd, label, title]) =>
      h('button', { type: 'button', class: 'btn small', title, 'aria-label': title, onmousedown: (ev) => ev.preventDefault(), onclick: () => (area.focus(), cmd === 'h2' || cmd === 'blockquote' ? document.execCommand('formatBlock', false, cmd) : document.execCommand(cmd), area.dispatchEvent(new Event('input'))) }, label),
    ),
  );
  const handBtn = h('button', { type: 'button', class: 'btn primary' }, 'Hand in');
  handBtn.onclick = async () => {
    const n = showCount();
    if (!n) return showError(err, new Error('Write your answer first.'));
    if (w.min && n < w.min && !confirm(`You have written ${n} words; your teacher asked for at least ${w.min}. Hand in anyway?`)) return;
    if (w.max && n > w.max && !confirm(`You have written ${n} words; your teacher asked for at most ${w.max}. Hand in anyway?`)) return;
    await handIn({ a, backend, ...get(), reload, err });
  };
  return h(
    'div',
    { class: 'card written-work' },
    h('h3', {}, '✍️ Your answer'),
    done ? h('p', { class: 'muted small' }, `You handed this in ${when(s.turnedInAt)}.`) : bar,
    area,
    h('div', { class: 'row spread' }, count, note),
    h('div', { class: 'row' }, !done && handBtn, s?.status === 'turned_in' && unsubmit()),
  );
}

function writtenTeacher({ s }) {
  const html = fileOf(s, 'answer.html');
  if (!html) return h('p', { class: 'muted' }, 'Nothing written yet.');
  const box = h('div', { class: 'write-area read' });
  box.innerHTML = cleanHtml(html);
  return h('div', { class: 'card written-work' }, h('p', { class: 'muted small' }, `${wordCount(box.innerText || box.textContent)} words`), box);
}

// ------------------------------------------------------------- subjects --

/** School subjects, for classes, the question bank and filters. */
export const SUBJECTS = ['Mathematics', 'Science', 'English', 'Thai', 'Chinese', 'Other languages', 'Social studies', 'History', 'Geography', 'Computing', 'Design & technology', 'Art', 'Music', 'Drama', 'PE & health', 'Business & economics', 'Other'];

// ------------------------------------------------------------- registry --

export const WORK_KINDS = {
  written: { icon: '✍️', label: '✍️ Written answer (essay, report, short answer)', feature: 'written', editor: writtenEditor, student: writtenStudent, teacher: writtenTeacher },
  ...DRAW_KINDS,
};

export { wordCount, drafter, handIn, fileOf, handedIn };
