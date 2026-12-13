// ✨ AI helper: coding help from NVIDIA's Nemotron model, through the ai-helper
// Edge Function (supabase/functions/ai-helper), with a daily token allowance per
// person (students 30,000, teachers 60,000, owners no limit). Shown in the
// workspace's Help tab, and on the teachers' main page. Teachers, admins and
// owners can also add a PDF and save code from an answer as a file, and in their
// own or model workspace the AI can make and change files (with Undo).

import { h } from './assignments.js';
import { chatBox } from './help.js';

/** "12,345 of 30,000 AI tokens left today" / "Unlimited AI tokens". */
export function tokensLine({ limit, left } = {}) {
  if (limit == null) return 'Unlimited AI tokens ✨';
  const n = (x) => Number(x || 0).toLocaleString('en');
  return left > 0 ? `${n(left)} of ${n(limit)} AI tokens left today` : `No AI tokens left today (${n(limit)} a day). They come back at midnight.`;
}

const EXT = { python: 'py', py: 'py', javascript: 'js', js: 'js', typescript: 'ts', ts: 'ts', html: 'html', css: 'css', json: 'json', sql: 'sql', java: 'java', c: 'c', cpp: 'cpp', 'c++': 'cpp', csharp: 'cs', lua: 'lua', bash: 'sh', sh: 'sh', shell: 'sh', markdown: 'md', md: 'md', xml: 'xml', yaml: 'yml', csv: 'csv' };

/** A file name for code in a given language: ai_code.py, ai_code_2.html… */
export function fileNameFor(lang, n = 1) {
  const ext = EXT[String(lang || '').toLowerCase()] || 'txt';
  return `ai_code${n > 1 ? `_${n}` : ''}.${ext}`;
}

/** The text of a PDF (first 40 pages, at most 30,000 characters), with pdf.js. */
export async function pdfText(file) {
  const pdfjs = await import(new URL('../vendor/pdfjs/pdf.min.mjs', import.meta.url).href);
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
  let text = '';
  const pages = Math.min(doc.numPages, 40);
  for (let i = 1; i <= pages && text.length < 30000; i++) {
    const page = await doc.getPage(i);
    const c = await page.getTextContent();
    text += `\n--- Page ${i} ---\n` + c.items.map((it) => it.str + (it.hasEOL ? '\n' : ' ')).join('');
  }
  return { pages: doc.numPages, text: text.slice(0, 30000).trim() };
}

const download = (name, text) => {
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'text/plain' })), download: name });
  document.body.append(a);
  a.click();
  setTimeout(() => (URL.revokeObjectURL(a.href), a.remove()), 1000);
};

/**
 * Files the AI wrote in its answer: code blocks whose first line is the language and file=PATH,
 * fenced with three or more backticks (````python file=capstone/main.py) and closed by a line of the same fence.
 * In a three-backtick block, a ```lang line inside opens a block of the file's own, closed by the next bare ```.
 * -> [{ path, lang, code }], plus { path, cut: true } for a file whose block never closed (the answer was cut off).
 */
const FILE_OPEN = /^(`{3,})([\w+#.-]*)[ \t]+file=["']?([^\s"'`]+)["']?.*$/;
export function fileBlocks(text) {
  const out = [];
  const lines = String(text || '').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const m = FILE_OPEN.exec(lines[i].trimEnd());
    if (!m) continue;
    const fence = m[1];
    const path = m[3].replace(/^\.?\/+/, '');
    let inner = false;
    let j = i + 1;
    for (; j < lines.length; j++) {
      const t = lines[j].trimEnd();
      if (fence.length > 3) {
        if (t === fence) break;
      } else if (t === '```') {
        if (!inner) break;
        inner = false;
      } else if (/^```[\w+#.-]+$/.test(t)) inner = true;
    }
    if (j >= lines.length) {
      out.push({ lang: m[2], path, code: '', cut: true });
      break;
    }
    out.push({ lang: m[2], path, code: lines.slice(i + 1, j).join('\n') + '\n' });
    i = j;
  }
  return out;
}

/** The same answer with each file block's name shown above it (so Markdown keeps the language). */
export const labelFileBlocks = (text) =>
  String(text || '').replace(/^(`{3,})([\w+#.-]*)[ \t]+file=["']?([^\s"'`]+)["']?[^\n]*$/gm, (_, fence, lang, path) => `**📄 ${path.replace(/^\.?\/+/, '')}**\n\n${fence}${lang}`);

const TEACHER_INTRO =
  "Hi! I'm ClassCode's ✨ **AI helper**. Ask me to explain an idea, write an example or an exercise, make a marking guide, or fix some code. You can add a 📄 PDF, and save code from my answers as a file.";

const WORKSPACE_INTRO =
  "Hi! I'm ClassCode's ✨ **AI helper**. I can see the files in this workspace and **make or change files here** for you, like *\"make a Python capstone project for students in capstone.py\"*. You can undo what I change. You can also add a 📄 PDF.";

/**
 * The AI helper chat.
 * getFile() -> { path, code } for the open file, or null (leave it out where there is no open file).
 * staff: teachers, admins and owners: adds 📄 Add a PDF and 💾 Save as file.
 * saveFile(path, code): where saved code goes (default: download it).
 * workspace (staff in their own or model workspace): { name, list() -> [{ path, code }], write(path, code) -> old code
 *   or undefined if new (throws for a bad name), remove(path) }: the AI sees the files and its file blocks are saved.
 */
export function aiHelperPanel({ backend, getFile, forTeachers = false, staff = forTeachers, saveFile, workspace }) {
  const canEdit = staff && workspace;
  const left = h('span', { class: 'small muted' }, 'Checking your AI tokens…');
  const show = (s) => (left.textContent = tokensLine(s));
  const withFile = h('input', { type: 'checkbox', checked: true });
  const fileText = h('span', {});
  const refreshFile = () => {
    const f = getFile?.();
    fileText.textContent = f?.path ? ` Show the AI my open file (${f.path})` : ' (open a file to show it to the AI)';
    withFile.disabled = !f?.path;
  };

  // 📄 a PDF (staff only): its text goes with each question until it is removed
  let pdf = null;
  const pdfInput = h('input', { type: 'file', accept: 'application/pdf,.pdf', hidden: true });
  const pdfChip = h('span', { class: 'small muted' });
  const pdfBtn = h('button', { class: 'btn small', type: 'button', onclick: () => pdfInput.click() }, '📄 Add a PDF');
  const drawPdf = () => {
    pdfChip.replaceChildren(
      pdf
        ? h('span', {}, `📄 ${pdf.name} (${pdf.pages} page${pdf.pages === 1 ? '' : 's'}, sent with each question) `, h('button', { class: 'icon', type: 'button', title: 'Remove the PDF', onclick: () => ((pdf = null), (pdfInput.value = ''), drawPdf()) }, '✕'))
        : '',
    );
    pdfBtn.hidden = !!pdf;
  };
  pdfInput.onchange = async () => {
    const f = pdfInput.files?.[0];
    if (!f) return;
    pdfChip.textContent = 'Reading the PDF…';
    pdfBtn.hidden = true;
    try {
      if (f.size > 20 * 1024 * 1024) throw new Error('That PDF is too big (20 MB at most).');
      const r = await pdfText(f);
      if (!r.text) throw new Error("That PDF has no text the AI can read (it may be scanned pictures).");
      pdf = { name: f.name, pages: r.pages, text: r.text };
      drawPdf();
    } catch (e) {
      pdf = null;
      pdfBtn.hidden = false;
      pdfChip.textContent = e.message;
    }
  };

  // ✏️ let the AI make and change files in this workspace (staff in their own or model workspace)
  const editOn = h('input', { type: 'checkbox', checked: true });
  let lastChanges = [];
  const undoNote = h('span', { class: 'small muted' });
  const undoBtn = h('button', { class: 'btn small', type: 'button', hidden: true }, "↩ Undo the AI's last changes");
  undoBtn.onclick = () => {
    for (const c of [...lastChanges].reverse()) {
      try {
        c.old === undefined ? workspace.remove(c.path) : workspace.write(c.path, c.old);
      } catch {}
    }
    undoNote.textContent = `Undone: ${lastChanges.map((c) => c.path).join(', ')}`;
    lastChanges = [];
    undoBtn.hidden = true;
  };
  const applyFiles = (reply) => {
    const blocks = fileBlocks(reply);
    if (!blocks.length) return '';
    const done = [];
    const bad = [];
    for (const b of blocks) {
      if (b.cut) {
        bad.push(`${b.path} (the answer was cut off before this file ended, so ask for it on its own)`);
        continue;
      }
      try {
        const old = workspace.write(b.path, b.code);
        done.push({ path: b.path, old, isNew: old === undefined });
      } catch (e) {
        bad.push(`${b.path} (${e.message})`);
      }
    }
    lastChanges = done;
    undoBtn.hidden = !done.length;
    undoNote.textContent = '';
    return (
      (done.length ? `\n\n✅ **Saved in this workspace:** ${done.map((c) => `\`${c.path}\` (${c.isNew ? 'new' : 'changed'})`).join(', ')}` : '') +
      (bad.length ? `\n\n⚠️ **Not saved:** ${bad.join(', ')}` : '')
    );
  };

  const extras = [
    getFile && h('label', { class: 'inline small ai-extras' }, withFile, fileText),
    canEdit && h('label', { class: 'inline small ai-extras' }, editOn, ' Let the AI make and change files in this workspace'),
    canEdit && h('div', { class: 'row ai-pdf' }, undoBtn, undoNote),
    staff && h('div', { class: 'row ai-pdf' }, pdfBtn, pdfChip, pdfInput),
  ].filter(Boolean);
  const chat = chatBox({
    intro: canEdit ? WORKSPACE_INTRO : forTeachers || staff ? TEACHER_INTRO : "Hi! I'm ClassCode's ✨ **AI helper**. Ask me about your code, an error, or an idea you don't understand. I'll give hints and explanations so you can fix it yourself.",
    suggestions: forTeachers
      ? ['Write 5 Python practice questions on loops', 'Explain recursion for Grade 7', 'Make a marking guide for a calculator program']
      : ['Why does my code not work?', 'Explain this error', 'Give me a hint for the next step'],
    placeholder: 'Ask the AI helper… (Enter to send)',
    extras: extras.length ? h('div', { class: 'ai-extras' }, ...extras) : null,
    send: async (text, history) => {
      const f = withFile.checked ? getFile?.() : null;
      const edit = canEdit && editOn.checked;
      const r = await backend.aiHelper({
        action: 'ask',
        question: text,
        history,
        file: f?.path || null,
        code: f?.code || null,
        pdf: staff && pdf ? { name: pdf.name, text: pdf.text } : null,
        workspace: edit ? { name: workspace.name || '', files: workspace.list() } : null,
      });
      show(r);
      return edit ? labelFileBlocks(r.reply) + applyFiles(r.reply) : r.reply;
    },
    footer: h('div', { class: 'ai-foot' }, left, h('span', { class: 'small muted' }, 'AI can be wrong: check what it says.')),
  });

  // 💾 Save as file on each code block in an answer (staff only)
  if (staff) {
    let saved = 0;
    const addSave = () => {
      for (const pre of chat.el.querySelectorAll('.ai-msg.model pre:not([data-save])')) {
        pre.dataset.save = '1';
        const code = pre.querySelector('code');
        const lang = /language-([\w+#-]+)/.exec(code?.className || '')?.[1] || '';
        const btn = h('button', { class: 'save-code', type: 'button', title: saveFile ? 'Save this code as a file in your workspace' : 'Download this code as a file' }, saveFile ? '💾 Save as file' : '💾 Download');
        btn.onclick = async () => {
          const name = prompt('File name for this code:', fileNameFor(lang, saved + 1));
          if (!name) return;
          try {
            const text = (code || pre).textContent;
            if (saveFile) await saveFile(name.trim(), text);
            else download(name.trim(), text);
            saved++;
            btn.textContent = '✓ Saved';
            setTimeout(() => (btn.textContent = saveFile ? '💾 Save as file' : '💾 Download'), 2000);
          } catch (e) {
            alert(e.message);
          }
        };
        pre.append(btn);
      }
    };
    new MutationObserver(addSave).observe(chat.el, { childList: true, subtree: true });
  }

  chat.input.addEventListener('focus', refreshFile);
  refreshFile();
  const status = () =>
    backend
      .aiHelper({ action: 'status' })
      .then(show)
      .catch((e) => (left.textContent = e.message));
  status();
  return { el: chat.el, refresh: () => (refreshFile(), status()) };
}

/**
 * The ✨ AI helper as a button in the bottom corner (like the sign-in page's "Need help?"),
 * for the teachers' main page. The chat opens in a panel above the button.
 */
export function aiCornerWidget({ backend }) {
  let ai = null;
  const panel = h('div', { class: 'guide-panel ai-guide', hidden: true, role: 'dialog', 'aria-label': 'AI helper' });
  const head = h('div', { class: 'guide-head' }, h('strong', {}, '✨ AI helper'), h('button', { class: 'icon', title: 'Close', onclick: () => (panel.hidden = true) }, '✕'));
  panel.append(head);
  const btn = h(
    'button',
    {
      class: 'guide-btn',
      title: 'Ask NVIDIA Nemotron for examples, exercises, marking guides or help with code',
      onclick: () => {
        if (!ai) panel.append((ai = aiHelperPanel({ backend, forTeachers: true })).el);
        panel.hidden = !panel.hidden;
        if (!panel.hidden) panel.querySelector('textarea')?.focus();
      },
    },
    '✨ AI helper',
  );
  return h('div', { class: 'guide' }, panel, btn);
}
