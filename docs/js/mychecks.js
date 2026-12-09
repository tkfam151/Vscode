// ✅ My checks: a student saves inputs and what their program should print,
// then runs them all with one click. They are kept in a small file next to the
// program (main.py -> main.checks.json), so they are saved and handed in too.

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e[k] = v;
    else if (k === 'class') e.className = v;
    else if (k === 'value') e.value = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) e.append(c.nodeType ? c : String(c));
  return e;
}

export const checksPath = (path) => path.replace(/\.py$/i, '') + '.checks.json';
const norm = (t) => String(t ?? '').replace(/\r/g, '').split('\n').map((l) => l.replace(/\s+$/, '')).join('\n').replace(/\n+$/, '');

export function parseChecks(text) {
  try {
    const x = JSON.parse(text || '[]');
    return Array.isArray(x) ? x.filter((c) => c && typeof c === 'object').map((c) => ({ name: String(c.name || ''), input: String(c.input ?? ''), expected: String(c.expected ?? '') })).slice(0, 20) : [];
  } catch {
    return [];
  }
}

/**
 * getProgram() -> { path, files: [[path, content]] } | null; read(path) / write(path, text) for the checks file;
 * runFiles(files, entry, input, ms) -> { output, status }.
 */
export function myChecksPanel({ getProgram, read, write, runFiles, onClose }) {
  const list = el('div', { class: 'mc-list' });
  const msg = el('p', { class: 'small', role: 'status' });
  const title = el('strong', {}, '✅ My checks');
  let prog = null;
  let checks = [];
  const store = () => write(checksPath(prog.path), JSON.stringify(checks, null, 2) + '\n');

  const runOne = async (c) => {
    const r = await runFiles(prog.files, prog.path, c.input, 15000);
    return { pass: r.status === 0 && norm(r.output) === norm(c.expected), output: r.output, status: r.status };
  };

  const draw = () => {
    list.replaceChildren(
      ...(checks.length
        ? checks.map((c, i) => {
            const name = el('input', { value: c.name, placeholder: `Check ${i + 1}`, 'aria-label': `Check ${i + 1} name`, maxlength: 60 });
            const inp = el('textarea', { rows: 2, class: 'mono', placeholder: 'Input (one line per input())', 'aria-label': `Check ${i + 1} input` }, c.input);
            const exp = el('textarea', { rows: 2, class: 'mono', placeholder: 'Should print', 'aria-label': `Check ${i + 1} should print` }, c.expected);
            const res = el('div', { class: 'mc-res small' });
            const keep = () => ((c.name = name.value), (c.input = inp.value), (c.expected = exp.value), store());
            name.onchange = inp.onchange = exp.onchange = keep;
            const row = el(
              'div',
              { class: 'mc-item' },
              el('div', { class: 'row spread' }, name, el('span', {}, el('button', { class: 'btn small', type: 'button', title: 'Put what my program prints now as the answer', onclick: async () => { msg.textContent = 'Running…'; const r = await runFiles(prog.files, prog.path, inp.value, 15000); exp.value = norm(r.output); keep(); msg.textContent = r.status ? '⚠ The program stopped with an error: check it is right before keeping this.' : '✓ Filled in from your program. Check it is what it should print!'; } }, '⤵'), el('button', { class: 'icon', type: 'button', title: 'Delete this check', onclick: () => (checks.splice(i, 1), store(), draw()) }, '✕'))),
              el('div', { class: 'mc-io' }, inp, exp),
              res,
            );
            row.result = res;
            return row;
          })
        : [el('p', { class: 'muted small' }, 'No checks yet. Add one: what you type in, and what your program should print.')]),
    );
  };

  const runAll = async () => {
    if (!checks.length) return;
    let passed = 0;
    const rows = [...list.querySelectorAll('.mc-item')];
    for (let i = 0; i < checks.length; i++) {
      rows[i].result.textContent = '⏳ Running…';
      const r = await runOne(checks[i]);
      passed += r.pass ? 1 : 0;
      rows[i].classList.toggle('pass', r.pass);
      rows[i].classList.toggle('fail', !r.pass);
      rows[i].result.replaceChildren(r.pass ? '✓ Passed' : el('span', {}, r.status ? '✗ It stopped with an error' : '✗ It printed something else', el('pre', { class: 'mc-got' }, r.output.slice(0, 1500) || '(nothing)')));
    }
    msg.textContent = `${passed} of ${checks.length} passed${passed === checks.length ? ' 🎉' : ''}`;
  };

  const load = () => {
    prog = getProgram();
    msg.textContent = '';
    if (!prog) {
      title.textContent = '✅ My checks';
      list.replaceChildren(el('p', { class: 'muted small' }, 'Open a .py file to keep checks for it.'));
      return;
    }
    title.textContent = `✅ My checks · ${prog.path.split('/').pop()}`;
    checks = parseChecks(read(checksPath(prog.path)));
    draw();
  };

  const box = el(
    'div',
    { class: 'dbg-panel mc-panel' },
    el('div', { class: 'dbg-head' }, title, el('button', { class: 'btn small primary', type: 'button', onclick: runAll }, '▶ Run all'), el('button', { class: 'icon', type: 'button', title: 'Close', onclick: () => onClose?.() }, '✕')),
    el('p', { class: 'muted small' }, 'Save inputs and what your program should print, then run them all after each change. Kept in a .checks.json file next to your program.'),
    list,
    el('button', { class: 'btn small', type: 'button', onclick: () => { if (!prog) return; if (checks.length >= 20) return (msg.textContent = 'Up to 20 checks.'); checks.push({ name: '', input: '', expected: '' }); store(); draw(); list.lastChild?.querySelector('textarea')?.focus(); } }, '＋ Check'),
    msg,
  );
  return { el: box, run: load };
}
