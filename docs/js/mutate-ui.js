// 🐞 Fix the bug (teachers plant bugs in starter code) and 🧪 Test my tests
// (students see whether their tests notice small bugs in their own code).
// Both run in the browser; nothing is sent anywhere.

import { mutationSites, plant, pickSites, sampleSites } from './mutate.js';

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e[k] = v;
    else if (k === 'class') e.className = v;
    else if (k === 'value' || k === 'checked' || k === 'disabled') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) e.append(c.nodeType ? c : String(c));
  return e;
}

// ------------------------------------------------------------- fix the bug --

/** The teacher picks a Python starter file and which bugs to plant (or lets it pick some at random). */
export function plantBugsDialog({ files, onDone }) {
  if (!files.length) return alert('Add a working .py starter file first (＋ New file or Copy from model workspace), then plant bugs in it.');
  const dlg = el('dialog', { class: 'push-dialog bug-dialog' });
  const close = () => (dlg.close(), dlg.remove());
  const pick = el('select', { 'aria-label': 'File' }, files.map((f) => el('option', { value: f.path }, f.path)));
  const count = el('select', { 'aria-label': 'How many bugs' }, [1, 2, 3, 4].map((n) => el('option', { value: n }, `${n} bug${n === 1 ? '' : 's'}`)));
  count.value = '2';
  const list = el('div', { class: 'bug-list' });
  const preview = el('pre', { class: 'quiz-code bug-preview' });
  const msg = el('p', { class: 'small', role: 'status' });
  let sites = [];
  let chosen = new Set();
  const file = () => files.find((f) => f.path === pick.value);
  const drawPreview = () => {
    const code = file().content;
    const planted = plant(code, sites.filter((_, i) => chosen.has(i)));
    const marked = new Set(sites.filter((_, i) => chosen.has(i)).map((s) => s.line));
    preview.replaceChildren(...planted.split('\n').map((l, i) => el('span', { class: marked.has(i + 1) ? 'bug-line' : '' }, `${String(i + 1).padStart(3)}  ${l}`)));
  };
  const draw = () => {
    sites = mutationSites(file().content);
    chosen = new Set([...chosen].filter((i) => i < sites.length));
    list.replaceChildren(
      ...(sites.length
        ? sites.map((s, i) =>
            el('label', { class: 'bug-opt small' }, el('input', { type: 'checkbox', checked: chosen.has(i), onchange: (e) => (e.target.checked ? chosen.add(i) : chosen.delete(i), drawPreview()) }), ` Line ${s.line}: ${s.label}`),
          )
        : [el('p', { class: 'muted small' }, 'No place to plant a bug in this file: it needs comparisons, sums, and or or, or numbers.')]),
    );
    drawPreview();
  };
  const random = () => {
    const picked = pickSites(sites, Number(count.value));
    chosen = new Set(picked.map((p) => sites.indexOf(p)));
    draw();
  };
  pick.onchange = () => ((chosen = new Set()), draw());
  dlg.append(
    el('h3', {}, '🐞 Plant bugs'),
    el('p', { class: 'muted small' }, 'Start from code that works and passes your checks. Choose the bugs, or let ClassCode pick some on different lines. Students get the buggy file and fix it until every check passes.'),
    el('div', { class: 'row' }, el('label', { class: 'inline' }, 'File ', pick), count, el('button', { type: 'button', class: 'btn small', onclick: random }, '🎲 Pick for me')),
    el('div', { class: 'two bug-two' }, list, preview),
    msg,
    el(
      'div',
      { class: 'row' },
      el(
        'button',
        {
          type: 'button',
          class: 'btn primary',
          onclick: () => {
            const use = sites.filter((_, i) => chosen.has(i));
            if (!use.length) return (msg.className = 'error small'), (msg.textContent = 'Tick at least one bug, or press 🎲 Pick for me.');
            onDone(pick.value, plant(file().content, use), new Set(use.map((s) => s.line)).size);
            close();
          },
        },
        '🐞 Put these bugs in the starter file',
      ),
      el('button', { type: 'button', class: 'btn', onclick: close }, 'Cancel'),
    ),
  );
  document.body.append(dlg);
  draw();
  random();
  dlg.showModal();
}

// ---------------------------------------------------------- test my tests --

/** Test files for a Python file: test_main.py or main_test.py next to it. */
export function testFileFor(path, has) {
  const dir = path.includes('/') ? path.slice(0, path.lastIndexOf('/') + 1) : '';
  const base = path.slice(dir.length).replace(/\.py$/i, '');
  if (/^test_|_test$/.test(base)) return null;
  return [`${dir}test_${base}.py`, `${dir}${base}_test.py`].find(has) || null;
}

/**
 * The 🧪 panel. getFiles() -> { code: [path, content], test: [path, content] | null, files: [[path, content]] }.
 * runFiles(files, entry, ms) -> { output, status }.
 */
export function testMyTestsPanel({ getFiles, runFiles, goTo, onClose }) {
  const head = el('div', { class: 'wc-sum small', 'aria-live': 'polite' });
  const bar = el('div', { class: 'mut-bar', hidden: true }, el('span'));
  const list = el('div', { class: 'wc-list' });
  let busy = false;
  const run = async () => {
    if (busy) return;
    const f = getFiles();
    list.replaceChildren();
    bar.hidden = true;
    if (!f?.code) return void (head.textContent = 'Open a .py file to test.');
    const [path, code] = f.code;
    if (!f.test) {
      const name = path.replace(/([^/]+)\.py$/i, 'test_$1.py');
      head.replaceChildren(
        el('p', {}, `Make a file called ${name} with tests for ${path}, then press Check again. For example:`),
        el('pre', { class: 'quiz-code' }, `from ${path.split('/').pop().replace(/\.py$/i, '')} import add\n\nassert add(2, 3) == 5\nassert add(-1, 1) == 0\nprint("All tests passed")`),
        el('p', { class: 'muted small' }, 'Put your code in functions so the tests can import it without it asking for input.'),
      );
      return;
    }
    busy = true;
    const [testPath] = f.test;
    const others = f.files.filter(([p]) => p !== path);
    try {
      head.textContent = `Running ${testPath} on your code…`;
      const first = await runFiles([...others, [path, code]], testPath, 15000);
      if (first.status !== 0) {
        head.replaceChildren(el('p', {}, `❌ Your tests don’t pass on your own code yet. Fix the code or the tests first:`), el('pre', { class: 'quiz-code' }, first.output.trim().split('\n').slice(-6).join('\n')));
        return;
      }
      const sites = sampleSites(mutationSites(code), 15);
      if (!sites.length) return void (head.textContent = `✅ Your tests pass. ${path} has nothing to change for a bug test (no comparisons, sums or numbers).`);
      bar.hidden = false;
      const missed = [];
      for (let i = 0; i < sites.length; i++) {
        head.textContent = `Planting bug ${i + 1} of ${sites.length} in a copy of ${path}…`;
        bar.firstChild.style.width = `${Math.round(((i + 1) / sites.length) * 100)}%`;
        const r = await runFiles([...others, [path, plant(code, [sites[i]])]], testPath, 5000);
        if (r.status === 0) missed.push(sites[i]);
      }
      const caught = sites.length - missed.length;
      const pct = Math.round((caught / sites.length) * 100);
      head.replaceChildren(
        el('p', {}, el('strong', {}, `${pct >= 80 ? '🏆' : pct >= 50 ? '👍' : '🔍'} Your tests caught ${caught} of ${sites.length} bugs (${pct}%).`)),
        el('p', { class: 'muted small' }, missed.length ? 'Each one below is a small change to your code that your tests did not notice. Add a test that would fail if it happened.' : 'Every bug ClassCode planted made a test fail. Great testing!'),
      );
      list.replaceChildren(
        ...missed.map((s) =>
          el(
            'button',
            { type: 'button', class: 'wc-item warn', title: `Go to line ${s.line}`, onclick: () => goTo(s.line) },
            el('span', { class: 'wc-icon', 'aria-hidden': 'true' }, '🐞'),
            el('span', {}, el('b', {}, `Line ${s.line}: `), `if ${s.label}, your tests still pass.`),
          ),
        ),
      );
    } finally {
      busy = false;
    }
  };
  const box = el(
    'div',
    { class: 'dbg-panel wc-panel' },
    el('div', { class: 'dbg-head' }, el('strong', {}, '🧪 Test my tests'), el('button', { class: 'icon', type: 'button', title: 'Close', onclick: () => onClose?.() }, '✕')),
    el('p', { class: 'muted small' }, 'Good tests notice mistakes. ClassCode plants small bugs in a copy of your code, one at a time, and runs your tests on each. Your own file is not changed.'),
    el('div', { class: 'row' }, el('button', { class: 'btn small primary', type: 'button', onclick: run }, '🧪 Check again')),
    bar,
    head,
    list,
  );
  return { el: box, run };
}
