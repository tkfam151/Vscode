// Learning materials: notes (Markdown), links and files a teacher adds to a class.
// Used by the dashboard (teacher editor, student Materials page) and the
// workspace's Learn tab.

/* global marked */

import { isImage, mimeFor, sizeLabel } from './media.js';
import { viewFile, present, canView, noteSlides } from './viewer.js';
import { featureOn } from './features.js';

export const MAX_FILE = 3_000_000; // bytes, before base64 (the database allows ~4.2M characters)
export const ICON = { note: '📝', link: '🔗', file: '📄' };
const TEXT_EXT = /\.(txt|md|markdown|py|js|mjs|cjs|ts|jsx|tsx|html?|css|json|csv|tsv|xml|svg|java|c|h|cpp|hpp|cc|cs|go|rs|rb|php|lua|sql|sh|bash|zsh|r|kt|swift|dart|scala|pl|yaml|yml|toml|ini|cfg|env|gitignore|ipynb)$/i;

function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v == null) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) el.append(c);
  return el;
}

const NOTE_CSS =
  'body{font:15px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif;margin:0;padding:4px 2px 12px;color:#1c2333;overflow-wrap:anywhere}' +
  'h1,h2,h3{line-height:1.25;margin:16px 0 6px}h1{font-size:22px}h2{font-size:19px}h3{font-size:16px}p{margin:0 0 10px}' +
  'pre{background:#f4f6fb;padding:10px 12px;border-radius:6px;overflow:auto}code{font:13px ui-monospace,Menlo,Consolas,monospace;background:#f4f6fb;padding:1px 4px;border-radius:4px}' +
  'pre code{padding:0}table{border-collapse:collapse}td,th{border:1px solid #dde2ee;padding:4px 10px}img{max-width:100%}' +
  'blockquote{border-left:4px solid #dde2ee;margin:0 0 10px;padding-left:14px;color:#667089}a{color:#2563eb}';

/** A full HTML page for a Markdown note. Nothing in it can run: scripts and event handlers are removed. */
export function noteHtml(md) {
  const doc = new DOMParser().parseFromString(`<!doctype html><meta charset="utf-8"><base target="_blank"><style>${NOTE_CSS}</style><body>${marked.parse(md || '')}`, 'text/html');
  for (const el of doc.querySelectorAll('script, iframe, object, embed, form, meta[http-equiv]')) el.remove();
  for (const el of doc.querySelectorAll('*'))
    for (const a of [...el.attributes]) if (/^on/i.test(a.name) || (/^(href|src|action|formaction)$/i.test(a.name) && /^\s*javascript:/i.test(a.value))) el.removeAttribute(a.name);
  return '<!doctype html>' + doc.documentElement.outerHTML;
}

/** ▶ Puts a Run button on each Python code block of a note (in a frame that runs no scripts): the code
 * runs in the same Python as the workspace, here in the page, and its output appears under the block. */
function addRunButtons(doc, fit) {
  const blocks = [...doc.querySelectorAll('pre > code')].filter((c) => /language-(python|py)\b/.test(c.className));
  for (const code of blocks) {
    const pre = code.parentElement;
    const out = doc.createElement('pre');
    out.className = 'run-out';
    out.hidden = true;
    const btn = doc.createElement('button');
    btn.type = 'button';
    btn.className = 'run-btn';
    btn.textContent = '▶ Run';
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      btn.textContent = '⏳ Running…';
      out.hidden = false;
      out.textContent = '';
      fit();
      try {
        const { runPython } = await import('./contest.js');
        const input = code.textContent.includes('input(') ? (window.prompt('This program asks for input. Type each answer on its own line, separated by ; ') || '').split(';').join('\n') : '';
        const r = await runPython(code.textContent, input, 20000);
        out.textContent = r.output.trimEnd() || '(no output)';
      } catch (e) {
        out.textContent = `Couldn't run it: ${e.message}`;
      }
      btn.disabled = false;
      btn.textContent = '▶ Run again';
      fit();
    });
    pre.after(btn, out);
  }
  if (blocks.length) {
    const st = doc.createElement('style');
    st.textContent = '.run-btn{font:600 13px system-ui,sans-serif;margin:-4px 0 10px;padding:4px 10px;border:1px solid #c7cede;border-radius:6px;background:#fff;color:#1c2333;cursor:pointer}.run-btn:disabled{opacity:.6}.run-out{background:#0f172a;color:#e2e8f0;margin-top:-4px;white-space:pre-wrap}';
    doc.head.append(st);
  }
}

/** A note shown in a frame that runs no scripts; it grows to fit its text. With { runCode: true },
 * Python code blocks get a Run button. */
export function noteFrame(md, { runCode = false } = {}) {
  const frame = h('iframe', { class: 'note-frame', sandbox: 'allow-same-origin allow-popups allow-popups-to-escape-sandbox', title: 'Note' });
  frame.srcdoc = noteHtml(md);
  const fit = () => {
    try {
      frame.style.height = Math.min(Math.max(frame.contentDocument.body.scrollHeight + 4, 30), 4000) + 'px'; // the body, not the page: the page is never shorter than the frame
    } catch {}
  };
  frame.addEventListener('load', () => {
    if (runCode && frame.contentDocument) addRunButtons(frame.contentDocument, fit);
    fit();
    for (const img of frame.contentDocument?.images || []) img.addEventListener('load', fit);
  });
  return frame;
}

const dataUrlBytes = (url) => Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0));

/** Save a file material on this computer. */
export function downloadDataUrl(url, name) {
  const blob = new Blob([dataUrlBytes(url)], { type: mimeFor(name) });
  const a = h('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

/** Open a file material (PDF, picture...) in a new tab. */
export function openDataUrl(url, name) {
  const blob = new Blob([dataUrlBytes(url)], { type: mimeFor(name) });
  const href = URL.createObjectURL(blob);
  if (!window.open(href, '_blank', 'noopener')) downloadDataUrl(url, name);
  setTimeout(() => URL.revokeObjectURL(href), 60_000);
}

/** What a file material becomes in a workspace: text for code files, a data URL for pictures, otherwise null. */
export function asWorkspaceFile(url, name) {
  if (isImage(name) && !/\.svg$/i.test(name)) return url;
  if (!TEXT_EXT.test(name)) return null;
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(dataUrlBytes(url));
  } catch {
    return null;
  }
}

const readFile = (file) =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });

const describe = (m) => (m.kind === 'link' ? m.body.replace(/^https?:\/\//i, '').replace(/\/$/, '') : m.kind === 'file' ? `${m.fileName || 'file'} · ${sizeLabel(m.size || 0)}` : 'Note');

/**
 * The list of a class's materials.
 *   backend, classId
 *   canEdit      teachers/admins: add, edit, reorder and delete
 *   compact      narrow layout (the workspace sidebar)
 *   onOpenNote(m)         show a note somewhere else instead of expanding it (workspace preview)
 *   addToFiles(name, content)  offers "Add to my files" for files that fit in a workspace
 *   onAdded(m)            after a teacher adds one (e.g. tell the class)
 * Returns { el, reload }.
 */
export function materialsPanel({ backend, classId, canEdit = false, staff = canEdit, compact = false, onOpenNote, addToFiles, onAdded, features = null }) {
  // students view files in the browser only (switch: viewonly); staff can also download and present
  let feats = features;
  const mayDownload = () => staff || !featureOn(feats, 'viewonly');
  const mayPresent = () => staff && featureOn(feats, 'present');
  const list = h('ul', { class: 'materials' + (compact ? ' compact' : '') });
  const err = h('p', { class: 'error', role: 'alert', hidden: true });
  const fail = (e) => {
    err.textContent = e.message;
    err.hidden = false;
  };
  let items = [];
  const open = new Set();

  const reload = async () => {
    items = await backend.listMaterials(classId);
    draw();
  };

  const fileBody = async (m) => (m._data ||= await backend.materialFile(m.id));

  function itemBody(m) {
    if (m.kind === 'note')
      return h(
        'div',
        { class: 'mat-body' },
        noteFrame(m.body, { runCode: featureOn(features, 'noterun') }),
        mayPresent() && h('div', { class: 'row' }, h('button', { class: 'btn small', title: 'Full screen. A line with just --- starts a new slide.', onclick: () => present({ slides: noteSlides(m.body), title: m.title }) }, '📽 Present as slides')),
      );
    if (m.kind === 'link') return null;
    const box = h('div', { class: 'mat-body' }, h('span', { class: 'muted small' }, 'Loading…'));
    fileBody(m)
      .then((data) => {
        const name = m.fileName || m.title;
        const dl = () => downloadDataUrl(data, name);
        const viewable = canView(name);
        const actions = h(
          'div',
          { class: 'row' },
          viewable
            ? h('button', { class: 'btn small primary', onclick: () => viewFile({ data, name, title: m.title, canDownload: mayDownload(), canPresent: mayPresent(), onDownload: dl }) }, 'Open')
            : mayDownload() && h('button', { class: 'btn small primary', onclick: () => openDataUrl(data, name) }, 'Open'),
          mayPresent() && viewable && h('button', { class: 'btn small', onclick: () => present({ data, name, title: m.title }) }, '📽 Present'),
          mayDownload() && h('button', { class: 'btn small', onclick: dl }, '⬇ Download'),
          !viewable && !mayDownload() && h('span', { class: 'muted small' }, "This file can't be shown in the browser. Ask your teacher for a PDF."),
          !viewable && staff && featureOn(feats, 'viewonly') && h('span', { class: 'muted small' }, 'Students can\'t open this kind of file in the browser: upload it as a PDF.'),
        );
        const content = addToFiles && asWorkspaceFile(data, name);
        if (content != null)
          actions.append(
            h('button', { class: 'btn small', title: 'Put a copy in your workspace', onclick: () => addToFiles(name, content) }, '＋ Add to my files'),
          );
        box.replaceChildren(isImage(name) ? h('img', { class: 'mat-img', src: data, alt: m.title }) : '', actions);
      })
      .catch((e) => box.replaceChildren(h('span', { class: 'error small' }, e.message)));
    return box;
  }

  function editForm(m) {
    const title = h('input', { value: m.title, maxlength: 120, required: true, 'aria-label': 'Title' });
    const body =
      m.kind === 'note'
        ? h('textarea', { rows: 8, maxlength: 200000, 'aria-label': 'Note' })
        : m.kind === 'link'
          ? h('input', { type: 'text', inputmode: 'url', value: m.body, required: true, 'aria-label': 'Link' })
          : null;
    if (m.kind === 'note') body.value = m.body;
    const form = h(
      'form',
      {
        class: 'mat-edit',
        onsubmit: async (ev) => {
          ev.preventDefault();
          err.hidden = true;
          try {
            const changes = { title: title.value.trim() };
            if (body) changes.body = m.kind === 'link' && !/^https?:\/\//i.test(body.value.trim()) ? 'https://' + body.value.trim() : body.value;
            await backend.updateMaterial(m.id, changes);
            Object.assign(m, changes);
            m._editing = false;
            draw();
          } catch (e) {
            fail(e);
          }
        },
      },
      title,
      body,
      h('div', { class: 'row' }, h('button', { class: 'btn small primary', type: 'submit' }, 'Save'), h('button', { class: 'btn small', type: 'button', onclick: () => ((m._editing = false), draw()) }, 'Cancel')),
    );
    return form;
  }

  async function move(i, dir) {
    const j = i + dir;
    if (j < 0 || j >= items.length) return;
    const a = items[i];
    const b = items[j];
    // positions must differ for the swap to stick
    let pa = b.position;
    let pb = a.position;
    if (pa === pb) pa += dir * 0.001;
    try {
      await backend.updateMaterial(a.id, { position: pa });
      await backend.updateMaterial(b.id, { position: pb });
      a.position = pa;
      b.position = pb;
      items[i] = b;
      items[j] = a;
      draw();
    } catch (e) {
      fail(e);
    }
  }

  // 🙈 hidden materials: only teachers see them until they are shown (then the class is told)
  async function setHidden(m, hidden) {
    err.hidden = true;
    try {
      await backend.updateMaterial(m.id, { hidden });
      m.hidden = hidden;
      draw();
      if (!hidden) await onAdded?.(m);
    } catch (e) {
      fail(e);
    }
  }
  const nextBar = h('div', { class: 'row mat-next', hidden: true });
  function drawNext() {
    const next = canEdit && items.find((m) => m.hidden);
    const left = items.filter((m) => m.hidden).length;
    nextBar.hidden = !next;
    if (next)
      nextBar.replaceChildren(
        h('button', { class: 'btn small primary', type: 'button', title: 'Show the first hidden material to students and tell the class', onclick: () => setHidden(next, false) }, `👁 Show next: ${next.title}`),
        h('span', { class: 'muted small' }, `${left} hidden`),
      );
  }

  function draw() {
    drawNext();
    if (!items.length) {
      list.replaceChildren(h('li', { class: 'muted small mat-empty' }, canEdit ? 'No learning materials yet. Add a note, a link or a file below.' : 'Your teacher has not added any learning materials yet.'));
      return;
    }
    list.replaceChildren(
      ...items.map((m, i) => {
        if (m._editing) return h('li', { class: 'mat' }, editForm(m));
        const isOpen = open.has(m.id);
        const head = h(
          m.kind === 'link' ? 'a' : 'button',
          m.kind === 'link'
            ? { class: 'mat-head', href: m.body, target: '_blank', rel: 'noopener noreferrer', title: m.body }
            : {
                class: 'mat-head',
                type: 'button',
                'aria-expanded': String(isOpen),
                onclick: () => {
                  if (m.kind === 'note' && onOpenNote) return onOpenNote(m);
                  isOpen ? open.delete(m.id) : open.add(m.id);
                  draw();
                },
              },
          h('span', { class: 'mat-icon', 'aria-hidden': 'true' }, ICON[m.kind]),
          h('span', { class: 'mat-text' }, h('strong', {}, m.title), h('span', { class: 'muted small' }, describe(m) + (m.kind === 'link' ? ' ↗' : '')), m.hidden && h('span', { class: 'pill wait mat-hiddenpill' }, '🙈 Hidden from students')),
        );
        const tools =
          canEdit &&
          h(
            'span',
            { class: 'mat-tools' },
            h('button', { class: 'icon', title: 'Move up', disabled: i === 0, onclick: () => move(i, -1) }, '↑'),
            h('button', { class: 'icon', title: 'Move down', disabled: i === items.length - 1, onclick: () => move(i, 1) }, '↓'),
            h('button', { class: 'icon', title: m.hidden ? 'Show to students' : 'Hide from students', 'aria-label': m.hidden ? 'Show to students' : 'Hide from students', onclick: () => setHidden(m, !m.hidden) }, m.hidden ? '👁' : '🙈'),
            h('button', { class: 'icon', title: 'Edit', onclick: () => ((m._editing = true), draw()) }, '✎'),
            h(
              'button',
              {
                class: 'icon',
                title: 'Delete',
                onclick: async () => {
                  if (!confirm(`Delete "${m.title}"? Students won't see it any more.`)) return;
                  try {
                    await backend.deleteMaterial(m.id);
                    items = items.filter((x) => x !== m);
                    draw();
                  } catch (e) {
                    fail(e);
                  }
                },
              },
              '🗑',
            ),
          );
        return h('li', { class: 'mat' + (isOpen ? ' open' : '') + (m.hidden ? ' is-hidden' : '') }, h('div', { class: 'mat-row' }, head, tools), isOpen && itemBody(m));
      }),
    );
  }

  const el = h('div', { class: 'materials-panel' }, err, nextBar, list);
  if (canEdit) el.append(addForm());

  function addForm() {
    let kind = 'note';
    const title = h('input', { placeholder: 'Title, e.g. "Lesson 3: loops"', maxlength: 120, required: true, 'aria-label': 'Title' });
    const note = h('textarea', { rows: 6, placeholder: 'Write the note here. Markdown works: # Heading, **bold**, - lists, `code`, [links](https://...), and ``` for code blocks.', 'aria-label': 'Note' });
    const url = h('input', { type: 'text', inputmode: 'url', placeholder: 'https://...', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Link' });
    const file = h('input', { type: 'file', 'aria-label': 'File' });
    const preview = h('div', { class: 'mat-preview', hidden: true });
    const previewBtn = h(
      'button',
      {
        class: 'btn small',
        type: 'button',
        onclick: () => {
          preview.hidden = !preview.hidden;
          previewBtn.textContent = preview.hidden ? 'Preview' : 'Hide preview';
          if (!preview.hidden) preview.replaceChildren(noteFrame(note.value));
        },
      },
      'Preview',
    );
    const tell = h('input', { type: 'checkbox', checked: true });
    const hide = h('input', { type: 'checkbox' });
    const many = h('input', { type: 'file', multiple: true, 'aria-label': 'Files' });
    const manyMsg = h('p', { class: 'small', role: 'status' });
    const addBtn = h('button', { class: 'btn primary', type: 'submit' }, 'Add');
    const tabs = ['note', 'link', 'file', 'many'].map((k) =>
      h('button', { type: 'button', class: 'seg' + (k === kind ? ' active' : ''), 'data-kind': k, onclick: () => setKind(k) }, { note: '📝 Note', link: '🔗 Link', file: '📄 File', many: '📚 Many files' }[k]),
    );
    const noteBox = h('div', { class: 'mat-field' }, note, h('div', { class: 'row' }, previewBtn), preview);
    const linkBox = h('div', { class: 'mat-field', hidden: true }, url);
    const fileBox = h('div', { class: 'mat-field', hidden: true }, file, h('span', { class: 'muted small' }, 'PowerPoint (.pptx), PDFs, pictures, videos or code files, up to 3 MB each. Students view slides and PDFs in the browser.'));
    const manyBox = h(
      'div',
      { class: 'mat-field', hidden: true },
      many,
      h('span', { class: 'muted small' }, "Pick all of a term's lesson slides at once (PowerPoint .pptx, PDF and more, up to 3 MB each). Each file becomes one material, named after the file and kept in file-name order (Week 1, Week 2 … Week 10). Tick “Hide” to keep them from students and show one each week with 👁 Show next."),
      manyMsg,
    );
    function setKind(k) {
      kind = k;
      for (const t of tabs) t.classList.toggle('active', t.dataset.kind === k);
      noteBox.hidden = k !== 'note';
      linkBox.hidden = k !== 'link';
      fileBox.hidden = k !== 'file';
      manyBox.hidden = k !== 'many';
      title.hidden = k === 'many';
      title.required = k !== 'many';
      url.required = k === 'link';
      file.required = k === 'file';
      many.required = k === 'many';
      if (k === 'many') hide.checked = true;
    }
    file.onchange = () => {
      const f = file.files[0];
      if (f && !title.value.trim()) title.value = f.name.replace(/\.[^.]+$/, '').slice(0, 120);
    };
    return h(
      'form',
      {
        class: 'mat-add',
        onsubmit: async (ev) => {
          ev.preventDefault();
          err.hidden = true;
          addBtn.disabled = true;
          try {
            if (kind === 'many') {
              await addMany();
              addBtn.disabled = false;
              return;
            }
            const m = { kind, title: title.value.trim(), hidden: hide.checked };
            if (kind === 'note') {
              if (!note.value.trim()) throw new Error('Write something in the note first');
              m.body = note.value;
            } else if (kind === 'link') {
              let u = url.value.trim();
              if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
              m.body = u;
            } else {
              const f = file.files[0];
              if (!f) throw new Error('Pick a file first');
              if (f.size > MAX_FILE) throw new Error(`${f.name} is too big (${sizeLabel(f.size / 0.75)}). Files can be up to 3 MB.`);
              m.fileName = f.name.replace(/[\\/]/g, '_');
              m.body = (await readFile(f)).replace(/^data:[^;,]*/, 'data:' + mimeFor(f.name));
            }
            const added = await backend.addMaterial(classId, m);
            items.push(added);
            draw();
            title.value = note.value = url.value = '';
            file.value = '';
            preview.hidden = true;
            previewBtn.textContent = 'Preview';
            if (tell.checked && !added.hidden) await onAdded?.(added);
          } catch (e) {
            fail(e);
          }
          addBtn.disabled = false;
        },
      },
      h('div', { class: 'segs', role: 'group', 'aria-label': 'Kind of material' }, tabs),
      title,
      noteBox,
      linkBox,
      fileBox,
      manyBox,
      h('div', { class: 'row' }, addBtn, h('label', { class: 'inline small' }, hide, ' 🙈 Hide from students until I show it'), onAdded && h('label', { class: 'inline small' }, tell, ' Tell the class with a message')),
    );

    // 📚 many files at once, in file-name order
    async function addMany() {
      const files = [...many.files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
      if (!files.length) throw new Error('Pick the files first');
      const room = 150 - items.length;
      if (files.length > room) throw new Error(`A class can have at most 150 materials; there is room for ${room} more.`);
      const skipped = [];
      let done = 0;
      for (const f of files) {
        manyMsg.textContent = `Adding ${done + 1} of ${files.length}: ${f.name}…`;
        if (f.size > MAX_FILE) {
          skipped.push(`${f.name} (${sizeLabel(f.size)}, over 3 MB)`);
          continue;
        }
        const body = (await readFile(f)).replace(/^data:[^;,]*/, 'data:' + mimeFor(f.name));
        const added = await backend.addMaterial(classId, { kind: 'file', title: f.name.replace(/\.[^.]+$/, '').slice(0, 120) || f.name.slice(0, 120), body, fileName: f.name.replace(/[\\/]/g, '_'), hidden: hide.checked });
        items.push(added);
        done++;
        draw();
      }
      many.value = '';
      manyMsg.textContent = `✓ Added ${done} file${done === 1 ? '' : 's'}${hide.checked ? ', hidden from students' : ''}.` + (skipped.length ? ` Not added: ${skipped.join(', ')}.` : '');
      if (done && !hide.checked && tell.checked) await onAdded?.({ title: `${done} new file${done === 1 ? '' : 's'}` });
    }
  }

  /** The class's feature switches (viewonly, present), when they arrive after the panel is made. */
  const setFeatures = (f) => ((feats = f), draw());
  return { el, reload, setFeatures };
}
