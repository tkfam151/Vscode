// More kinds of quiz question, for every subject: fill in the blank, matching, put in
// order, label a picture and a number answer (maths). For each: the teacher's editor,
// what the student answers with, and the review the teacher marks from.

import { h } from './assignments.js';
import { scoreQuestion, toNumber, variantValues, variantText, calcAnswer } from './quizscore.js';

export const NEW_TYPES = [
  ['blanks', 'Fill in the blanks'],
  ['match', 'Matching'],
  ['order', 'Put in order'],
  ['label', 'Label a picture'],
  ['number', 'Number answer (maths)'],
  ['calc', '🎲 Number with variants (each student gets their own numbers)', 'variants'],
  ['parsons', '🧩 Code puzzle (put the lines in order)', 'parsons'],
  ['predict', '🔮 Predict the output', 'predict'],
  ['trace', '🧮 Trace table (fill in the values as the code runs)', 'tracetable'],
  ['faded', '🪜 Faded examples (a worked example, then more and more blanks)', 'fadedexamples'],
];
export const isNewType = (t) => NEW_TYPES.some(([k]) => k === t);

// the same shuffle for one student and question
function seeded(list, seed) {
  let x = 0;
  for (const c of String(seed)) x = (x * 31 + c.charCodeAt(0)) >>> 0;
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    x = (x * 1103515245 + 12345) >>> 0;
    const j = x % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
const splitAlts = (s) => String(s || '').split('|').map((x) => x.trim()).filter(Boolean);
const BLANK = '___';

/** A new question of this type starts like this. */
export function initQuestion(q, key) {
  delete key[q.id];
  q.options = [];
  delete q.right;
  delete q.passage;
  delete q.image;
  delete q.pins;
  if (q.type === 'match') {
    q.pairs = [['', ''], ['', '']];
  } else if (q.type === 'order') q.items = ['', '', ''];
  else if (q.type === 'blanks') q.source = '';
  else if (q.type === 'parsons') {
    q.code = '';
    q.extra = '';
  } else if (q.type === 'predict') {
    q.code = '';
    q.input = '';
  } else if (q.type === 'trace') {
    q.code = 'total = 0\nfor i in range(1, 4):\n    total = total + i';
    q.cols = ['i', 'total'];
    q.rows = 7;
    key[q.id] = ['', '0', '1', '', '', '1', '2', '', '', '3', '3', '', '', '6'];
  } else if (q.type === 'faded') {
    if (!String(q.text || '').trim()) q.text = 'Study the first example, then fill in the gaps in the others.';
    q.src = FADED_SAMPLE;
  } else if (q.type === 'calc') {
    if (!String(q.text || '').trim()) q.text = 'Work it out.';
    q.template = 'A shop sells pens for {a} baht each. How much do {b} pens cost?';
    q.varText = 'a=5..20, b=2..9';
    key[q.id] = { formula: '{a}*{b}', tol: 0 };
  }
}

// 🎲 "a=1..9, b=2..20" -> { a: [1, 9], b: [2, 20] }
export function parseVars(text) {
  const out = {};
  for (const part of String(text || '').split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean)) {
    const m = /^([a-z])\s*=\s*(-?\d+)\s*(?:\.\.|to|-)\s*(-?\d+)$/i.exec(part);
    if (!m) throw new Error(`"${part}": write each like a=1..9 (one letter, the smallest and biggest number)`);
    const lo = Number(m[2]);
    const hi = Number(m[3]);
    if (hi < lo || hi - lo > 100000) throw new Error(`"${part}": the second number must be bigger than the first`);
    out[m[1].toLowerCase()] = [lo, hi];
  }
  return out;
}
const varsText = (vars) => Object.entries(vars || {}).map(([k, [lo, hi]]) => `${k}=${lo}..${hi}`).join(', ');

// ------------------------------------------------- code puzzles and predict --

/** Lines of code with their indents made even: each level is 4 spaces. Blank lines are dropped. */
export function puzzleLines(code) {
  const lines = String(code || '').replace(/\t/g, '    ').split('\n').filter((l) => l.trim());
  const widths = [...new Set(lines.map((l) => l.length - l.trimStart().length))].sort((a, b) => a - b);
  return lines.map((l) => '    '.repeat(widths.indexOf(l.length - l.trimStart().length)) + l.trim());
}
/** Output as compared: no carriage returns, no spaces at line ends, no blank lines around it (as cc_out_norm). */
export const outNorm = (x) => String(x ?? '').replace(/\r/g, '').replace(/[ \t]+(\n|$)/g, '$1').replace(/^[ \n\t]+|[ \n\t]+$/g, '');
const codeBlock = (text, cls = '') => h('pre', { class: `quiz-code ${cls}` }, text);

/** Turns the editor's working fields into what is saved (and the key). Throws on a problem. */
export function finishQuestion(q, key, n) {
  const where = `Question ${n}`;
  if (q.type === 'blanks') {
    const src = q.source ?? rebuildSource(q, key);
    const found = [...src.matchAll(/\[([^\]]+)\]/g)].map((m) => splitAlts(m[1]));
    if (!found.length || found.some((a) => !a.length)) throw new Error(`${where}: put each answer in [square brackets], e.g. "The capital of Thailand is [Bangkok]."`);
    q.passage = src.replace(/\[([^\]]+)\]/g, BLANK);
    key[q.id] = found;
  } else if (q.type === 'match') {
    const pairs = (q.pairs ?? (q.options || []).map((l, i) => [l, key[q.id]?.[i] || ''])).filter(([l, r]) => l.trim() || r.trim());
    if (pairs.length < 2 || pairs.some(([l, r]) => !l.trim() || !r.trim())) throw new Error(`${where}: fill in at least two complete pairs`);
    q.options = pairs.map(([l]) => l.trim());
    key[q.id] = pairs.map(([, r]) => r.trim());
    q.right = [...new Set(key[q.id])].sort((x, y) => x.localeCompare(y));
  } else if (q.type === 'order') {
    const items = (q.items ?? key[q.id] ?? []).map((x) => x.trim()).filter(Boolean);
    if (items.length < 2) throw new Error(`${where}: add at least two items, in the right order`);
    key[q.id] = items;
    q.options = [...items].sort((x, y) => x.localeCompare(y));
  } else if (q.type === 'label') {
    if (!q.image) throw new Error(`${where}: add a picture`);
    const k = key[q.id] || [];
    if (!q.pins?.length || q.pins.some((p, i) => !splitAlts(k[i]?.join?.('|') ?? k[i]).length)) throw new Error(`${where}: click the picture to add labels, and type the answer for each`);
  } else if (q.type === 'number') {
    const k = key[q.id] || {};
    if (!Number.isFinite(Number(k.value)) || k.value === '' || k.value == null) throw new Error(`${where}: type the right answer as a number`);
    key[q.id] = { value: Number(k.value), tol: Math.abs(Number(k.tol) || 0) };
  }
  if (q.type === 'parsons') {
    const lines = puzzleLines(q.code ?? (key[q.id] || []).join('\n'));
    if (lines.length < 2) throw new Error(`${where}: type the working code, at least two lines, with its indents`);
    if (lines.length > 30) throw new Error(`${where}: a code puzzle can have at most 30 lines`);
    const extra = String(q.extra || '').split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 10);
    key[q.id] = lines;
    // students get every line without its indent, in a fixed jumbled order
    q.options = [...lines.map((l) => l.trim()), ...extra].sort((x, y) => x.localeCompare(y));
    q.extra = extra.join('\n');
    delete q.code;
  } else if (q.type === 'calc') {
    const vars = parseVars(q.varText ?? varsText(q.vars));
    const k = key[q.id] || {};
    const template = String(q.template || '').trim();
    if (!template) throw new Error(`${where}: type the question, with {letters} for the numbers`);
    const used = [...new Set([...`${template} ${k.formula || ''}`.matchAll(/\{([a-z])\}/g)].map((m) => m[1]))];
    const missing = used.filter((n) => !(n in vars));
    if (missing.length) throw new Error(`${where}: say which numbers {${missing.join('}, {')}} can be, e.g. ${missing[0]}=1..9`);
    if (!Object.keys(vars).length) throw new Error(`${where}: add at least one letter, e.g. a=1..9`);
    const lows = Object.fromEntries(Object.entries(vars).map(([n, [lo]]) => [n, lo]));
    if (calcAnswer(k.formula, lows) == null) throw new Error(`${where}: the answer formula can use {letters}, numbers, + - * / % and brackets, e.g. {a} * {b}`);
    q.template = template;
    q.vars = vars;
    delete q.varText;
    key[q.id] = { formula: String(k.formula).trim(), tol: Math.abs(Number(k.tol) || 0) };
  } else if (q.type === 'trace') {
    if (!String(q.code || '').trim()) throw new Error(`${where}: type the code students trace`);
    const cols = (q.cols || []).map((c) => String(c).trim()).filter(Boolean);
    if (!cols.length || cols.length > 8) throw new Error(`${where}: name 1 to 8 columns (variables), e.g. i, total`);
    const rows = Math.max(1, Math.min(30, Number(q.rows) || 1));
    const cells = Array.from({ length: rows * cols.length }, (_, i) => String(key[q.id]?.[i] ?? '').trim().slice(0, 60));
    if (!cells.some(Boolean)) throw new Error(`${where}: fill in the table, or press "Run it to fill in"`);
    q.cols = cols;
    q.rows = rows;
    key[q.id] = cells;
  } else if (q.type === 'faded') {
    const src = q.src ?? fadedSource(q, key);
    const parts = src.split(/\n-{3,}[ \t]*\n/).map((x) => x.replace(/^\n+|\s+$/g, '')).filter(Boolean);
    if (parts.length < 2 || parts.length > 6) throw new Error(`${where}: write 2 to 6 examples, with a line of --- between them`);
    const answers = [];
    q.steps = parts.map((t) => t.split(/\[\[([\s\S]*?)\]\]/).map((seg, i) => (i % 2 ? (answers.push(seg.trim()), answers.length - 1) : seg)));
    if (!answers.length || answers.some((a) => !a)) throw new Error(`${where}: put each gap's answer in [[double brackets]], e.g. for i in [[range(5)]]:`);
    if (answers.length > 40) throw new Error(`${where}: at most 40 gaps`);
    key[q.id] = answers;
    delete q.src;
  } else if (q.type === 'predict') {
    if (!String(q.code || '').trim()) throw new Error(`${where}: type the code students read`);
    if (!outNorm(key[q.id])) throw new Error(`${where}: type what it prints, or press "Run it to fill in"`);
    key[q.id] = String(key[q.id]);
  }
  delete q.source;
  delete q.pairs;
  delete q.items;
}
const rebuildSource = (q, key) => {
  let i = 0;
  return String(q.passage || '').replace(/___/g, () => `[${(key[q.id]?.[i++] || []).join('|')}]`);
};

/** Shrinks a picture so the quiz stays small. */
async function smallPicture(file, max = 900) {
  const url = await new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(file);
  });
  const img = await new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => rej(new Error('That picture could not be opened'));
    i.src = url;
  });
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.8);
}

// ----------------------------------------------------------- 🪜 faded --
const FADED_SAMPLE = `# Example 1: add up 1 to 5
total = 0
for i in range(1, 6):
    total = total + i
print(total)
---
# Example 2: add up 1 to 10
total = 0
for i in range(1, [[11]]):
    total = [[total + i]]
print(total)
---
# Example 3: add up the even numbers 2 to 20
total = [[0]]
for i in [[range(2, 21, 2)]]:
    [[total = total + i]]
[[print(total)]]`;
/** Steps (text and gap numbers) and the key back into the teacher's text. */
function fadedSource(q, key) {
  const k = key[q.id] || [];
  return (q.steps || []).map((st) => st.map((x) => (typeof x === 'number' ? `[[${k[x] ?? ''}]]` : x)).join('')).join('\n---\n');
}
function fadedEditor(q, key) {
  q.src ??= fadedSource(q, key);
  return h(
    'div',
    {},
    h('p', { class: 'muted small' }, 'Write 2 to 6 similar examples with a line of --- between them. Leave the first one complete (the worked example). In the others, put the parts students fill in inside [[double brackets]], more of them each time. Write other right answers with ||, e.g. [[i + 1 || 1 + i]]. Spaces do not matter when marking.'),
    h('textarea', { class: 'code-input', rows: 14, value: q.src, spellcheck: 'false', 'aria-label': 'Examples', oninput: (e) => (q.src = e.target.value) }),
  );
}
function fadedInput(q, value, onChange, locked) {
  const n = (q.steps || []).flat().filter((x) => typeof x === 'number').length;
  const vals = Array.from({ length: n }, (_, i) => (Array.isArray(value) ? value[i] ?? '' : ''));
  if (!locked && !Array.isArray(value)) queueMicrotask(() => onChange([...vals]));
  return h(
    'div',
    { class: 'faded-q' },
    (q.steps || []).map((st, si) => {
      const gaps = st.filter((x) => typeof x === 'number').length;
      return h(
        'div',
        { class: 'faded-step' },
        h('div', { class: 'faded-head' }, si === 0 && !gaps ? '📘 Worked example' : `✏️ Example ${si + 1}`, gaps ? h('span', { class: 'muted small' }, ` · ${gaps} gap${gaps === 1 ? '' : 's'}`) : ''),
        h(
          'pre',
          { class: 'quiz-code faded-code' },
          st.map((x) =>
            typeof x === 'number'
              ? h('input', { class: 'faded-gap', value: vals[x], disabled: locked, spellcheck: 'false', autocapitalize: 'off', 'aria-label': `Gap ${x + 1}`, style: `width:${Math.max(4, String(vals[x]).length + 2)}ch`, oninput: (e) => ((vals[x] = e.target.value), (e.target.style.width = `${Math.max(4, e.target.value.length + 2)}ch`), onChange([...vals])) })
              : x,
          ),
        ),
      );
    }),
  );
}
const codeSame = (a, b) => String(b ?? '').split('||').some((alt) => alt.replace(/\s+/g, '') === String(a ?? '').replace(/\s+/g, '') && alt.trim() !== '');

// -------------------------------------------------------------- 🧮 trace --

/** Runs Python and writes down each variable's new value whenever it changes: [{ i: '1', total: '1' }, …]. */
export async function traceRun(code, cols, input = '') {
  const wrap = `import sys as _sys, json as _json
_cols = _json.loads(${JSON.stringify(JSON.stringify(cols))})
_rows, _last = [], {}
def _snap(f):
    loc = f.f_globals if f.f_code.co_name == '<module>' else f.f_locals
    row = {}
    for c in _cols:
        if c in loc:
            try:
                v = str(loc[c])
            except Exception:
                v = '?'
            if _last.get(c) != v:
                row[c] = v[:60]
                _last[c] = v
    if row and len(_rows) < 30:
        _rows.append(row)
def _t(f, e, a):
    if f.f_code.co_filename != '<trace>':
        return None
    if e in ('line', 'return'):
        _snap(f)
    return _t
_code = compile(${JSON.stringify(code)}, '<trace>', 'exec')
_sys.settrace(_t)
try:
    exec(_code, {'__name__': '__main__'})
finally:
    _sys.settrace(None)
    print('\\n@@TRACE@@' + _json.dumps(_rows))
`;
  const { runPython } = await import('./contest.js');
  const r = await runPython(wrap, input, 10000);
  const at = r.output.lastIndexOf('@@TRACE@@');
  if (at < 0) throw new Error(r.status === 124 ? 'It ran for too long: is there a loop that never ends?' : 'It could not be run');
  return { rows: JSON.parse(r.output.slice(at + 9).trim().split('\n')[0]), error: /Traceback|Error/.test(r.output.slice(0, at)) };
}

function traceEditor(q, key) {
  q.cols ??= ['i'];
  q.rows ??= 3;
  const colsIn = h('input', { value: q.cols.join(', '), placeholder: 'i, total', 'aria-label': 'Columns (variable names)' });
  const grid = h('div', {});
  const note = h('span', { class: 'muted small', role: 'status' });
  const cells = () => (key[q.id] = Array.from({ length: q.rows * q.cols.length }, (_, i) => key[q.id]?.[i] ?? ''));
  const draw = () => {
    cells();
    grid.replaceChildren(
      h(
        'table',
        { class: 'trace-table' },
        h('thead', {}, h('tr', {}, q.cols.map((c) => h('th', {}, h('code', {}, c))))),
        h('tbody', {}, Array.from({ length: q.rows }, (_, r) => h('tr', {}, q.cols.map((c, ci) => h('td', {}, h('input', { value: key[q.id][r * q.cols.length + ci], size: 6, 'aria-label': `Answer row ${r + 1}, ${c}`, oninput: (e) => (key[q.id][r * q.cols.length + ci] = e.target.value) })))))),
      ),
      h(
        'div',
        { class: 'row' },
        h('button', { type: 'button', class: 'btn small', onclick: () => ((q.rows = Math.min(30, q.rows + 1)), draw()) }, '＋ Row'),
        h('button', { type: 'button', class: 'btn small', disabled: q.rows <= 1, onclick: () => ((q.rows = Math.max(1, q.rows - 1)), (key[q.id] = key[q.id].slice(0, q.rows * q.cols.length)), draw()) }, '－ Row'),
      ),
    );
  };
  colsIn.onchange = () => {
    const old = q.cols;
    const next = colsIn.value.split(',').map((c) => c.trim()).filter((c) => /^[A-Za-z_]\w*$/.test(c)).slice(0, 8);
    const prev = cells();
    key[q.id] = Array.from({ length: q.rows * next.length }, (_, i) => {
      const at = old.indexOf(next[i % next.length]);
      return at < 0 ? '' : prev[Math.floor(i / next.length) * old.length + at] ?? '';
    });
    q.cols = next;
    colsIn.value = next.join(', ');
    draw();
  };
  draw();
  return h(
    'div',
    {},
    h('label', {}, 'The code students trace (Python)', h('textarea', { class: 'code-input', rows: 6, value: q.code || '', spellcheck: 'false', oninput: (e) => (q.code = e.target.value) })),
    h('label', {}, 'Typed input, if it asks for any (optional, one answer per line)', h('textarea', { class: 'code-input', rows: 1, value: q.input || '', spellcheck: 'false', oninput: (e) => (q.input = e.target.value) })),
    h('label', {}, 'Columns: the variables to trace, separated by commas', colsIn),
    h('p', { class: 'muted small' }, 'The answer: one row each time a variable changes, with only the new value(s) in that row. Students get one mark share per filled-in cell.'),
    grid,
    h(
      'div',
      { class: 'row' },
      h('button', {
        type: 'button', class: 'btn small',
        onclick: async (e) => {
          colsIn.onchange();
          e.target.disabled = true;
          note.textContent = 'Running…';
          try {
            const t = await traceRun(q.code || '', q.cols, q.input || '');
            q.rows = Math.max(1, t.rows.length);
            key[q.id] = t.rows.flatMap((r) => q.cols.map((c) => r[c] ?? ''));
            draw();
            note.textContent = t.error ? '⚠ It stopped with an error part way: the table shows what ran.' : `✅ Filled in from a real run (${t.rows.length} rows).`;
          } catch (err) {
            note.textContent = err.message;
          }
          e.target.disabled = false;
        },
      }, '▶ Run it to fill in'),
      note,
    ),
  );
}

// ------------------------------------------------------------------ editor --

/** The teacher's editor for one question of a new type. */
export function editQuestion(q, key) {
  if (q.type === 'blanks') {
    q.source ??= rebuildSource(q, key);
    return h(
      'label',
      {},
      'The text, with each answer in [square brackets]. Several right answers: [colour|color]',
      h('textarea', { rows: 3, value: q.source, placeholder: 'Water boils at [100] degrees Celsius and freezes at [0].', oninput: (e) => (q.source = e.target.value) }),
    );
  }
  if (q.type === 'match') {
    q.pairs ??= (q.options || []).map((l, i) => [l, key[q.id]?.[i] || '']);
    const box = h('div', {});
    const draw = () =>
      box.replaceChildren(
        h('p', { class: 'muted small' }, 'Pairs that go together. Students see the right-hand side mixed up and match each one.'),
        ...q.pairs.map((p, i) =>
          h(
            'div',
            { class: 'row' },
            h('input', { value: p[0], placeholder: 'e.g. Dog', 'aria-label': `Left ${i + 1}`, oninput: (e) => (p[0] = e.target.value) }),
            '↔',
            h('input', { value: p[1], placeholder: 'e.g. สุนัข', 'aria-label': `Right ${i + 1}`, oninput: (e) => (p[1] = e.target.value) }),
            h('button', { type: 'button', class: 'icon', title: 'Remove pair', onclick: () => (q.pairs.splice(i, 1), draw()) }, '✕'),
          ),
        ),
        q.pairs.length < 12 ? h('button', { type: 'button', class: 'btn small', onclick: () => (q.pairs.push(['', '']), draw()) }, '＋ Pair') : '',
      );
    draw();
    return box;
  }
  if (q.type === 'order') {
    q.items ??= [...(key[q.id] || [])];
    const box = h('div', {});
    const draw = () =>
      box.replaceChildren(
        h('p', { class: 'muted small' }, 'Type the items in the RIGHT order. Students get them mixed up.'),
        ...q.items.map((t, i) =>
          h(
            'div',
            { class: 'row' },
            h('span', { class: 'muted' }, `${i + 1}.`),
            h('input', { value: t, class: 'grow', 'aria-label': `Item ${i + 1}`, oninput: (e) => (q.items[i] = e.target.value) }),
            h('button', { type: 'button', class: 'icon', title: 'Remove', onclick: () => (q.items.splice(i, 1), draw()) }, '✕'),
          ),
        ),
        q.items.length < 12 ? h('button', { type: 'button', class: 'btn small', onclick: () => (q.items.push(''), draw()) }, '＋ Item') : '',
      );
    draw();
    return box;
  }
  if (q.type === 'label') {
    q.pins ||= [];
    key[q.id] ||= [];
    const box = h('div', {});
    const file = h('input', { type: 'file', accept: 'image/*', hidden: true });
    file.onchange = async () => {
      if (!file.files[0]) return;
      try {
        q.image = await smallPicture(file.files[0]);
        draw();
      } catch (e) {
        alert(e.message);
      }
    };
    const draw = () => {
      const pic = q.image
        ? h(
            'div',
            { class: 'label-pic', title: 'Click to add a label here' },
            h('img', { src: q.image, alt: '', draggable: 'false' }),
            ...q.pins.map((p, i) => h('span', { class: 'pin', style: `left:${p.x}%;top:${p.y}%` }, String(i + 1))),
          )
        : '';
      if (pic)
        pic.onclick = (ev) => {
          if (q.pins.length >= 12) return;
          const r = pic.getBoundingClientRect();
          q.pins.push({ x: Math.round(((ev.clientX - r.left) / r.width) * 1000) / 10, y: Math.round(((ev.clientY - r.top) / r.height) * 1000) / 10 });
          key[q.id].push([]);
          draw();
        };
      box.replaceChildren(
        h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn small', onclick: () => file.click() }, q.image ? '🖼 Change picture' : '🖼 Add a picture'), file, q.image ? h('span', { class: 'muted small' }, 'Click the picture to add a numbered label.') : ''),
        pic,
        ...q.pins.map((p, i) =>
          h(
            'div',
            { class: 'row' },
            h('strong', {}, `${i + 1}.`),
            h('input', { value: (key[q.id][i] || []).join('|'), placeholder: 'The answer (several: heart|Heart muscle)', class: 'grow', 'aria-label': `Label ${i + 1}`, oninput: (e) => (key[q.id][i] = splitAlts(e.target.value)) }),
            h('button', { type: 'button', class: 'icon', title: 'Remove label', onclick: () => (q.pins.splice(i, 1), key[q.id].splice(i, 1), draw()) }, '✕'),
          ),
        ),
      );
    };
    draw();
    return box;
  }
  if (q.type === 'parsons') {
    q.code ??= (key[q.id] || []).join('\n');
    return h(
      'div',
      {},
      h('label', {}, 'The working code, in the right order and with its indents', h('textarea', { class: 'code-input', rows: 6, value: q.code, spellcheck: 'false', placeholder: 'for i in range(3):\n    print(i)\nprint("done")', oninput: (e) => (q.code = e.target.value) })),
      h('label', {}, 'Extra lines that don’t belong (optional, one per line)', h('textarea', { class: 'code-input', rows: 2, value: q.extra || '', spellcheck: 'false', placeholder: 'for i in range(4):', oninput: (e) => (q.extra = e.target.value) })),
      h('p', { class: 'muted small' }, 'Students get the lines jumbled and without indents. They put them in order and indent them. Right only when the whole program matches.'),
    );
  }
  if (q.type === 'trace') return traceEditor(q, key);
  if (q.type === 'faded') return fadedEditor(q, key);
  if (q.type === 'predict') {
    const out = h('textarea', { class: 'code-input', rows: 3, value: key[q.id] ?? '', spellcheck: 'false', 'aria-label': 'What it prints', oninput: (e) => (key[q.id] = e.target.value) });
    const note = h('span', { class: 'muted small' });
    return h(
      'div',
      {},
      h('label', {}, 'The code students read (Python)', h('textarea', { class: 'code-input', rows: 6, value: q.code || '', spellcheck: 'false', placeholder: 'x = 3\nfor i in range(x):\n    print(i * 2)', oninput: (e) => (q.code = e.target.value) })),
      h('label', {}, 'Typed input, if it asks for any (optional, one answer per line)', h('textarea', { class: 'code-input', rows: 1, value: q.input || '', spellcheck: 'false', oninput: (e) => (q.input = e.target.value) })),
      h('label', {}, 'What it prints', out),
      h(
        'div',
        { class: 'row' },
        h(
          'button',
          {
            type: 'button',
            class: 'btn small',
            onclick: async (e) => {
              e.target.disabled = true;
              note.textContent = 'Running…';
              try {
                const { runPython } = await import('./contest.js');
                const r = await runPython(q.code || '', q.input || '', 10000);
                out.value = key[q.id] = outNorm(r.output);
                note.textContent = r.status ? '⚠ It stopped with an error: students will predict the error message too.' : '✅ Filled in from a real run.';
              } catch (err) {
                note.textContent = err.message;
              }
              e.target.disabled = false;
            },
          },
          '▶ Run it to fill in',
        ),
        note,
      ),
      h('p', { class: 'muted small' }, 'Spaces at line ends and blank lines at the start or end don’t count.'),
    );
  }
  if (q.type === 'calc') {
    key[q.id] ||= { formula: '', tol: 0 };
    const k = key[q.id];
    q.varText ??= varsText(q.vars);
    const example = h('p', { class: 'muted small' });
    const tryIt = () => {
      try {
        const vars = parseVars(q.varText);
        const vals = Object.fromEntries(Object.entries(vars).map(([n, [lo, hi]]) => [n, lo + Math.floor(Math.random() * (hi - lo + 1))]));
        const r = calcAnswer(k.formula, vals);
        example.textContent = r == null ? '⚠ The formula doesn\'t work out. Use {letters}, numbers, + - * / % and brackets.' : `Example: "${variantText(q.template, vals)}" → ${Math.round(r * 1000) / 1000}`;
      } catch (e) {
        example.textContent = '⚠ ' + e.message;
      }
    };
    return h(
      'div',
      { class: 'calc-edit' },
      h('label', {}, 'Question (use {a}, {b}… for the numbers)', h('textarea', { rows: 2, value: q.template || '', oninput: (e) => (q.template = e.target.value) })),
      h('div', { class: 'row' },
        h('label', { class: 'inline' }, 'Numbers ', h('input', { value: q.varText, placeholder: 'a=1..9, b=2..20', style: 'width:180px', 'aria-label': 'The numbers each letter can be', oninput: (e) => (q.varText = e.target.value) })),
        h('label', { class: 'inline' }, 'Answer = ', h('input', { value: k.formula || '', placeholder: '{a} * {b}', style: 'width:160px', 'aria-label': 'Answer formula', oninput: (e) => (k.formula = e.target.value) })),
        h('label', { class: 'inline' }, ' ± ', h('input', { type: 'number', step: 'any', min: 0, value: k.tol || '', class: 'pts', placeholder: '0', 'aria-label': 'Allowed difference', oninput: (e) => (k.tol = e.target.value) })),
        h('button', { type: 'button', class: 'btn small', onclick: tryIt }, '🎲 Try an example'),
      ),
      example,
      h('p', { class: 'muted small' }, 'Every student gets their own numbers (always the same for them), so answers can\'t be copied. Answers within 0.005 count, so 2 decimal places is enough.'),
    );
  }
  if (q.type === 'number') {
    key[q.id] ||= { value: '', tol: 0 };
    const k = key[q.id];
    return h(
      'div',
      { class: 'row' },
      h('label', { class: 'inline' }, 'Right answer ', h('input', { type: 'number', step: 'any', value: k.value ?? '', 'aria-label': 'Right answer', oninput: (e) => (k.value = e.target.value) })),
      h('label', { class: 'inline' }, ' ± ', h('input', { type: 'number', step: 'any', min: 0, value: k.tol || '', class: 'pts', placeholder: '0', 'aria-label': 'Allowed difference', oninput: (e) => (k.tol = e.target.value) })),
      h('span', { class: 'muted small' }, 'Students may type a decimal or a fraction like 3/4.'),
    );
  }
  return '';
}

// ----------------------------------------------------------------- student --

/** The student's answer box. onChange(value) whenever it changes. */
export function answerInput(q, value, onChange, locked, seed) {
  if (q.type === 'blanks') {
    const parts = String(q.passage || '').split(BLANK);
    const vals = Array.isArray(value) ? [...value] : [];
    return h(
      'p',
      { class: 'blanks' },
      ...parts.flatMap((t, i) =>
        i < parts.length - 1
          ? [t, h('input', { class: 'blank', value: vals[i] || '', disabled: locked, 'aria-label': `Blank ${i + 1}`, size: 10, oninput: (e) => ((vals[i] = e.target.value), onChange([...vals])) })]
          : [t],
      ),
    );
  }
  if (q.type === 'match') {
    const vals = Array.isArray(value) ? [...value] : [];
    const right = seeded(q.right || [], `${seed}:r`);
    return h(
      'div',
      { class: 'match' },
      ...q.options.map((l, i) =>
        h(
          'div',
          { class: 'row' },
          h('span', { class: 'match-left' }, l),
          '→',
          h('select', { disabled: locked, 'aria-label': `Match for ${l}`, onchange: (e) => ((vals[i] = e.target.value), onChange([...vals])) }, h('option', { value: '' }, 'Choose…'), ...right.map((r) => h('option', { value: r, selected: vals[i] === r }, r))),
        ),
      ),
    );
  }
  if (q.type === 'order') {
    let list = Array.isArray(value) && value.length ? [...value] : seeded(q.options || [], `${seed}:o`);
    const box = h('ol', { class: 'order-list' });
    const draw = () =>
      box.replaceChildren(
        ...list.map((t, i) =>
          h(
            'li',
            {},
            h('span', { class: 'grow' }, t),
            !locked && h('button', { type: 'button', class: 'icon', title: 'Move up', 'aria-label': `Move ${t} up`, disabled: i === 0, onclick: () => (([list[i - 1], list[i]] = [list[i], list[i - 1]]), draw(), onChange([...list])) }, '↑'),
            !locked && h('button', { type: 'button', class: 'icon', title: 'Move down', 'aria-label': `Move ${t} down`, disabled: i === list.length - 1, onclick: () => (([list[i + 1], list[i]] = [list[i], list[i + 1]]), draw(), onChange([...list])) }, '↓'),
          ),
        ),
      );
    draw();
    if (!locked && !(Array.isArray(value) && value.length)) queueMicrotask(() => onChange([...list]));
    return box;
  }
  if (q.type === 'label') {
    const vals = Array.isArray(value) ? [...value] : [];
    return h(
      'div',
      {},
      h('div', { class: 'label-pic' }, h('img', { src: q.image, alt: 'Picture to label' }), ...(q.pins || []).map((p, i) => h('span', { class: 'pin', style: `left:${p.x}%;top:${p.y}%` }, String(i + 1)))),
      ...(q.pins || []).map((p, i) => h('label', { class: 'inline' }, h('strong', {}, `${i + 1}. `), h('input', { value: vals[i] || '', disabled: locked, 'aria-label': `Label ${i + 1}`, oninput: (e) => ((vals[i] = e.target.value), onChange([...vals])) }))),
    );
  }
  if (q.type === 'parsons') return parsonsInput(q, value, onChange, locked, seed);
  if (q.type === 'predict')
    return h(
      'div',
      {},
      codeBlock(q.code),
      q.input ? h('p', { class: 'muted small' }, 'Typed in when it asks: ', h('code', {}, q.input.split('\n').join(' ⏎ '))) : '',
      h('label', {}, 'What will it print?', h('textarea', { class: 'code-input', rows: Math.min(8, Math.max(3, String(value || '').split('\n').length + 1)), value: value ?? '', disabled: locked, spellcheck: 'false', placeholder: 'Type exactly what you think appears, one line per printed line', oninput: (e) => onChange(e.target.value) })),
    );
  if (q.type === 'faded') return fadedInput(q, value, onChange, locked);
  if (q.type === 'trace') {
    const cols = q.cols || [];
    const vals = Array.from({ length: (q.rows || 0) * cols.length }, (_, i) => (Array.isArray(value) ? value[i] ?? '' : ''));
    if (!locked && !Array.isArray(value)) queueMicrotask(() => onChange([...vals]));
    return h(
      'div',
      { class: 'trace-q' },
      codeBlock(q.code),
      q.input ? h('p', { class: 'muted small' }, 'Typed in when it asks: ', h('code', {}, q.input.split('\n').join(' ⏎ '))) : '',
      h('p', { class: 'muted small' }, 'Write the new value of a variable each time it changes, one row per change. Leave a cell empty if that variable did not change.'),
      h(
        'table',
        { class: 'trace-table' },
        h('thead', {}, h('tr', {}, cols.map((c) => h('th', {}, h('code', {}, c))))),
        h('tbody', {}, Array.from({ length: q.rows || 0 }, (_, r) => h('tr', {}, cols.map((c, ci) => h('td', {}, h('input', { value: vals[r * cols.length + ci], disabled: locked, size: 6, 'aria-label': `Row ${r + 1}, ${c}`, oninput: (e) => ((vals[r * cols.length + ci] = e.target.value), onChange([...vals])) })))))),
      ),
    );
  }
  if (q.type === 'number') return h('input', { value: value ?? '', disabled: locked, inputmode: 'decimal', placeholder: 'Your answer, e.g. 12.5 or 3/4', 'aria-label': 'Your answer', oninput: (e) => onChange(e.target.value) });
  if (q.type === 'calc')
    return h(
      'div',
      {},
      h('p', { class: 'calc-q' }, '🎲 ', variantText(q.template, variantValues(q))),
      h('input', { value: value ?? '', disabled: locked, inputmode: 'decimal', placeholder: 'Your answer, e.g. 12.5', 'aria-label': 'Your answer', oninput: (e) => onChange(e.target.value) }),
    );
  return '';
}

/** A code puzzle: pick lines from the jumble into your program, then order and indent them. */
function parsonsInput(q, value, onChange, locked, seed) {
  let prog = Array.isArray(value) ? [...value] : [];
  const box = h('div', { class: 'parsons' });
  const pool = () => {
    const left = seeded(q.options || [], `${seed}:p`);
    for (const l of prog) {
      const i = left.indexOf(l.trim());
      if (i >= 0) left.splice(i, 1);
    }
    return left;
  };
  const set = (next) => {
    prog = next;
    draw();
    onChange([...prog]);
  };
  const depth = (l) => (l.length - l.trimStart().length) / 4;
  const draw = () => {
    const left = pool();
    box.replaceChildren(
      h(
        'div',
        { class: 'parsons-col' },
        h('p', { class: 'small' }, h('strong', {}, 'Lines'), h('span', { class: 'muted' }, locked ? '' : ' · click one to add it')),
        h('div', { class: 'parsons-pool' }, left.length ? left.map((l) => h('button', { type: 'button', class: 'parsons-line', disabled: locked, title: 'Add to my program', onclick: () => set([...prog, l]) }, l)) : h('p', { class: 'muted small' }, 'All used.')),
      ),
      h(
        'div',
        { class: 'parsons-col' },
        h('p', { class: 'small' }, h('strong', {}, 'My program')),
        h(
          'ol',
          { class: 'parsons-prog' },
          prog.length
            ? prog.map((l, i) =>
                h(
                  'li',
                  {},
                  h('code', { class: 'parsons-line', style: `margin-left:${depth(l) * 1.6}em` }, l.trim()),
                  !locked &&
                    h(
                      'span',
                      { class: 'parsons-tools' },
                      h('button', { type: 'button', class: 'icon', title: 'Indent less', 'aria-label': `Indent ${l.trim()} less`, disabled: depth(l) === 0, onclick: () => set(prog.map((x, j) => (j === i ? x.slice(4) : x))) }, '⇤'),
                      h('button', { type: 'button', class: 'icon', title: 'Indent more', 'aria-label': `Indent ${l.trim()} more`, disabled: depth(l) >= 6, onclick: () => set(prog.map((x, j) => (j === i ? '    ' + x : x))) }, '⇥'),
                      h('button', { type: 'button', class: 'icon', title: 'Move up', 'aria-label': `Move ${l.trim()} up`, disabled: i === 0, onclick: () => set(prog.map((x, j) => (j === i - 1 ? prog[i] : j === i ? prog[i - 1] : x))) }, '↑'),
                      h('button', { type: 'button', class: 'icon', title: 'Move down', 'aria-label': `Move ${l.trim()} down`, disabled: i === prog.length - 1, onclick: () => set(prog.map((x, j) => (j === i + 1 ? prog[i] : j === i ? prog[i + 1] : x))) }, '↓'),
                      h('button', { type: 'button', class: 'icon', title: 'Take it out', 'aria-label': `Take ${l.trim()} out`, onclick: () => set(prog.filter((_, j) => j !== i)) }, '✕'),
                    ),
                ),
              )
            : h('li', { class: 'muted small' }, 'Empty: add lines from the left.'),
        ),
      ),
    );
  };
  draw();
  return box;
}

// ------------------------------------------------------------------ review --

/** What the student answered next to the right answer, for marking. */
export function reviewAnswer(q, ans, right, who) {
  const show = (x) => (x == null || x === '' ? '(blank)' : String(x));
  const rows = (labels, theirs, rights, good) =>
    h('ul', { class: 'opts-review' }, labels.map((l, i) => h('li', { class: good(i) ? 'right' : 'wrong' }, `${l}${l ? ': ' : ''}${show(theirs?.[i])}`, good(i) ? ' ✓' : ` ✗ (${rights[i]})`)));
  const norm = (x) => String(x ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  const okAlt = (r, a) => (Array.isArray(r) ? r : [r]).some((x) => norm(x) === norm(a));
  if (q.type === 'blanks') return rows((right || []).map((_, i) => `Blank ${i + 1}`), ans, (right || []).map((r) => r.join(' / ')), (i) => okAlt(right[i], ans?.[i]));
  if (q.type === 'label') return h('div', {}, h('div', { class: 'label-pic small' }, h('img', { src: q.image, alt: '' }), ...(q.pins || []).map((p, i) => h('span', { class: 'pin', style: `left:${p.x}%;top:${p.y}%` }, String(i + 1)))), rows((right || []).map((_, i) => `${i + 1}`), ans, (right || []).map((r) => r.join(' / ')), (i) => okAlt(right[i], ans?.[i])));
  if (q.type === 'match') return rows(q.options, ans, right || [], (i) => okAlt(right[i], ans?.[i]));
  if (q.type === 'order') return h('div', {}, h('p', { class: 'small' }, 'Their order: ', h('strong', {}, (ans || []).join(' → ') || '(none)')), h('p', { class: 'muted small' }, `Right order: ${(right || []).join(' → ')}`));
  if (q.type === 'parsons') {
    const good = JSON.stringify(ans) === JSON.stringify(right);
    return h('div', { class: 'two' }, h('div', {}, h('p', { class: 'small' }, good ? 'Their program ✓' : 'Their program ✗'), codeBlock((ans || []).join('\n') || '(nothing)', good ? 'right' : 'wrong')), h('div', {}, h('p', { class: 'muted small' }, 'Right program'), codeBlock((right || []).join('\n'))));
  }
  if (q.type === 'predict') {
    const good = outNorm(ans) === outNorm(right);
    return h('div', {}, codeBlock(q.code), h('div', { class: 'two' }, h('div', {}, h('p', { class: 'small' }, good ? 'They predicted ✓' : 'They predicted ✗'), codeBlock(outNorm(ans) || '(blank)', good ? 'right' : 'wrong')), h('div', {}, h('p', { class: 'muted small' }, 'It really prints'), codeBlock(outNorm(right)))));
  }
  if (q.type === 'faded')
    return h(
      'div',
      { class: 'faded-q' },
      (q.steps || []).map((st) =>
        h(
          'pre',
          { class: 'quiz-code faded-code' },
          st.map((x) => {
            if (typeof x !== 'number') return x;
            const good = codeSame(ans?.[x], right?.[x]);
            return h('span', { class: `faded-ans ${good ? 'right' : 'wrong'}`, title: good ? 'Right' : `Right: ${right?.[x] ?? ''}` }, ans?.[x] || '(blank)', good ? ' ✓' : ` ✗ ${String(right?.[x] ?? '').split('||')[0].trim()}`);
          }),
        ),
      ),
    );
  if (q.type === 'trace') {
    const cols = q.cols || [];
    return h(
      'div',
      {},
      codeBlock(q.code),
      h(
        'table',
        { class: 'trace-table' },
        h('thead', {}, h('tr', {}, cols.map((c) => h('th', {}, h('code', {}, c))))),
        h('tbody', {}, Array.from({ length: q.rows || 0 }, (_, r) => h('tr', {}, cols.map((c, ci) => {
          const i = r * cols.length + ci;
          const want = right?.[i] ?? '';
          const got = ans?.[i] ?? '';
          const good = norm(want) === norm(got);
          return h('td', { class: !want && !got ? '' : good ? 'right' : 'wrong' }, got || (want ? '(blank)' : ''), want && !good ? h('div', { class: 'muted small' }, `✗ ${want}`) : want ? ' ✓' : '');
        })))),
      ),
    );
  }
  if (q.type === 'calc') {
    const vals = variantValues(q, who);
    const r = right ? calcAnswer(right.formula, vals) : null;
    return h('div', {}, h('p', { class: 'calc-q' }, '🎲 ', variantText(q.template, vals)), h('div', {}, 'Answer: ', h('strong', {}, show(ans))), r != null ? h('div', { class: 'muted small' }, `Right: ${Math.round(r * 1000) / 1000}${right.tol ? ` ± ${right.tol}` : ''} (${right.formula})`) : '');
  }
  if (q.type === 'number') return h('div', {}, h('div', {}, 'Answer: ', h('strong', {}, show(ans)), toNumber(ans) == null && ans ? h('span', { class: 'muted small' }, ' (not a number)') : ''), h('div', { class: 'muted small' }, `Right: ${right?.value}${right?.tol ? ` ± ${right.tol}` : ''}`));
  return '';
}

export { scoreQuestion };
