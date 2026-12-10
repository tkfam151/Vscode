// Workspace tools: 🐞 step through Python one line at a time, and 🧷 code
// snippets to insert at the cursor.

const el = (tag, attrs = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) n[k] = v;
    else if (k === 'class') n.className = v;
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) n.append(k instanceof Node ? k : String(k));
  return n;
};

// ------------------------------------------------------------- debugger --

const MAX_STEPS = 600;
// Runs the student's code under sys.settrace and prints the steps as JSON at the end.
const TRACER = (src) => `
import sys, json, io
_cc_src = ${JSON.stringify(src)}
_cc_steps = []
_cc_out = io.StringIO()
class _CcOut:
    def write(self, s):
        _cc_out.write(s)
        return len(s)
    def flush(self):
        pass
def _cc_show(v):
    try:
        r = repr(v)
    except Exception:
        r = '?'
    return r if len(r) <= 80 else r[:77] + '...'
def _cc_shape(v):
    t = type(v).__name__
    try:
        if isinstance(v, (list, tuple)):
            return [_cc_show(v), t, [_cc_show(x) for x in v[:30]], len(v)]
        if isinstance(v, (set, frozenset)):
            return [_cc_show(v), t, [_cc_show(x) for x in list(v)[:30]], len(v)]
        if isinstance(v, dict):
            return [_cc_show(v), t, [[_cc_show(k), _cc_show(x)] for k, x in list(v.items())[:30]], len(v)]
    except Exception:
        pass
    return [_cc_show(v), t]
def _cc_vars(f, d=None):
    out = {}
    for k, v in list((d if d is not None else f.f_locals).items()):
        if k.startswith('__') or type(v).__name__ in ('module', 'function', 'type', 'builtin_function_or_method'):
            continue
        out[k] = _cc_shape(v)
    return out
def _cc_stack(f):
    s = []
    while f is not None and f.f_code.co_filename == '<your code>':
        s.append([f.f_code.co_name, f.f_lineno])
        f = f.f_back
    return s[::-1]
class _CcStop(Exception):
    pass
def _cc_trace(frame, event, arg):
    if frame.f_code.co_filename != '<your code>':
        return None
    if event in ('line', 'return', 'exception'):
        if len(_cc_steps) >= ${MAX_STEPS}:
            raise _CcStop()
        _cc_steps.append([frame.f_lineno, frame.f_code.co_name, _cc_vars(frame), len(_cc_out.getvalue()), event, _cc_show(arg) if event == 'return' else '', _cc_stack(frame), None if frame.f_code.co_name == '<module>' else _cc_vars(frame, _cc_g)])
    return _cc_trace
_cc_g = {'__name__': '__main__'}
_cc_err = ''
_cc_real = sys.stdout
sys.stdout = _CcOut()
try:
    _cc_code = compile(_cc_src, '<your code>', 'exec')
    sys.settrace(_cc_trace)
    exec(_cc_code, _cc_g)
except _CcStop:
    _cc_err = 'Stopped after ${MAX_STEPS} steps.'
except SyntaxError as e:
    _cc_err = f'SyntaxError on line {e.lineno}: {e.msg}'
except BaseException as e:
    _cc_err = f'{type(e).__name__}: {e}'
finally:
    sys.settrace(None)
    sys.stdout = _cc_real
print('\\x00CCTRACE' + json.dumps({'steps': _cc_steps, 'out': _cc_out.getvalue(), 'err': _cc_err}))
`;

let worker = null;
function trace(code, input) {
  return new Promise((resolve) => {
    worker ||= new Worker(new URL('./py-worker.js', import.meta.url), { type: 'module' });
    const w = worker;
    let output = '';
    const timer = setTimeout(() => {
      w.terminate();
      worker = null;
      resolve({ steps: [], out: '', err: 'It ran for too long. Is there a loop that never ends?' });
    }, 20000);
    w.onmessage = ({ data }) => {
      if (data.type === 'out') output += data.data;
      else if (data.type === 'done') {
        clearTimeout(timer);
        const i = output.lastIndexOf('\x00CCTRACE');
        if (i < 0) return resolve({ steps: [], out: output, err: 'Could not trace this program.' });
        try {
          resolve(JSON.parse(output.slice(i + 8)));
        } catch {
          resolve({ steps: [], out: '', err: 'Could not read the trace.' });
        }
      }
    };
    w.postMessage({ type: 'run', files: [['main.py', TRACER(code)]], dirs: [], entry: 'main.py', argv: [] });
    for (const line of String(input || '').split('\n')) w.postMessage({ type: 'stdin', line });
    w.postMessage({ type: 'eof' });
  });
}

// A step is [line, function, vars, outputLength, event, returned, stack, globals].
// vars: { name: [repr, type, items?, length?] }.
const SPEEDS = { slow: 1200, normal: 600, fast: 200 };
const kindOf = (v) => (v?.[2] ? (v[1] === 'dict' ? 'dict' : 'seq') : 'plain');
const fnName = (f) => (f === '<module>' ? 'the main program' : `${f}()`);
const short = (t, n = 40) => (t.length > n ? t.slice(0, n - 1) + '…' : t);

/** What happened in plain words, comparing a step with the one before it. */
export function explainStep(steps, at, out, err) {
  const s = steps[at];
  if (!s) return '';
  const p = steps[at - 1];
  const depth = (x) => x[6]?.length || 1;
  const parts = [];
  if (s[4] === 'exception') return `💥 Something went wrong on line ${s[0]}. Read the red message below.`;
  if (s[4] === 'return' && s[1] === '<module>' && at === steps.length - 1 && err) return `💥 The program stopped because of an error on line ${s[0]}. Read the red message below.`;
  // the step before in the same function: just before, or before a call that has now come back
  let base = null;
  for (let i = at - 1; i >= 0; i--) {
    const x = steps[i];
    if (depth(x) < depth(s)) break;
    if (depth(x) === depth(s) && x[1] === s[1]) {
      if (x[4] !== 'return') base = x;
      break;
    }
  }
  if (base) {
    const before = base[2] || {};
    for (const [k, v] of Object.entries(s[2] || {})) {
      if (!(k in before)) parts.push(`made a new variable ${k} = ${short(v[0])}`);
      else if (before[k][0] !== v[0]) parts.push(kindOf(v) === 'plain' ? `changed ${k} from ${short(before[k][0], 20)} to ${short(v[0], 20)}` : `changed the ${v[1]} ${k}`);
    }
  }
  if (p) {
    const printed = (out || '').slice(p[3], s[3]);
    if (printed.trim()) parts.push(`printed ${short(JSON.stringify(printed.replace(/\n$/, '')), 50)}`);
  }
  let msg = '';
  if (p && p[4] === 'return' && p[1] !== '<module>') msg += `↩️ ${p[1]}() gave back ${short(p[5], 30)}. `;
  if (parts.length) msg += `Line ${(base || p)[0]} ${parts.join(', ')}. `;
  if (p && depth(s) > depth(p)) {
    const args = Object.entries(s[2] || {}).map(([k, v]) => `${k} = ${short(v[0], 20)}`).join(', ');
    msg += `📞 Calling ${s[1]}()${args ? ' with ' + args : ''}. `;
  }
  if (s[4] === 'return') return msg + (s[1] === '<module>' ? '🏁 The program finished.' : `↩️ ${s[1]}() is done and gives back ${short(s[5], 30)}.`);
  const times = steps.slice(0, at + 1).filter((x) => x[0] === s[0] && x[1] === s[1] && x[4] === 'line').length;
  msg += `👉 Next: line ${s[0]}${s[1] === '<module>' ? '' : ` in ${s[1]}()`}`;
  if (times > 1) msg += ` (time ${times}: we are going round a loop 🔁)`;
  return msg + '.';
}

/** A variable drawn as a box; lists as a row of numbered cells, dicts as key → value. */
function varBox(name, v, was) {
  const changed = !!was && was[0] !== v[0];
  const fresh = was === undefined;
  const head = el('div', { class: 'viz-name' }, name, el('span', { class: 'viz-type' }, v[1]));
  let body;
  if (kindOf(v) === 'seq') {
    const old = was?.[2] || [];
    body = el(
      'div',
      { class: 'viz-cells' },
      v[2].length ? v[2].map((x, i) => el('div', { class: `viz-cell${was && old[i] !== x ? ' hot' : ''}` }, el('span', { class: 'viz-val' }, x), v[1] === 'set' ? '' : el('span', { class: 'viz-i' }, String(i)))) : el('span', { class: 'muted small' }, 'empty'),
      v[3] > v[2].length ? el('span', { class: 'muted small' }, ` …${v[3]} in all`) : '',
    );
  } else if (kindOf(v) === 'dict') {
    const old = Object.fromEntries(was?.[2] || []);
    body = el('div', { class: 'viz-dict' }, v[2].length ? v[2].map(([k, x]) => el('div', { class: `viz-pair${was && old[k] !== x ? ' hot' : ''}` }, el('span', { class: 'viz-key' }, k), '→', el('span', { class: 'viz-val' }, x))) : el('span', { class: 'muted small' }, 'empty'));
  } else body = el('div', { class: 'viz-plain' }, el('span', { class: 'viz-val' }, v[0]), changed && kindOf(was) === 'plain' ? el('span', { class: 'viz-was' }, `was ${short(was[0], 24)}`) : '');
  return el('div', { class: `viz-var${kindOf(v) === 'plain' ? '' : ' wide'}${changed ? ' changed' : ''}${fresh ? ' fresh' : ''}` }, head, body);
}

// "🔁 ×N" at the end of a line that has run N times: one small CSS rule per N.
const counted = new Set();
function countClass(n) {
  const c = `dbg-count dbg-count-${n}`;
  if (!counted.has(n)) {
    counted.add(n);
    let tag = document.getElementById('dbg-count-css');
    if (!tag) document.head.append((tag = Object.assign(document.createElement('style'), { id: 'dbg-count-css' })));
    tag.append(`.dbg-count-${n}::after { content: "  🔁 ×${n}"; }\n`);
  }
  return c;
}

/** The 🐞 panel. getCode() → { code, name }; editor and monaco highlight the current line. */
export function debugPanel({ getCode, editor, monaco, onClose }) {
  let steps = [];
  let at = 0;
  let result = null;
  let deco = [];
  let playing = null;
  const input = el('textarea', { rows: 2, class: 'dbg-input', placeholder: 'Input for the program, one line each (if it uses input())' });
  const status = el('div', { class: 'dbg-status small' });
  const slider = el('input', { type: 'range', min: 0, max: 0, value: 0, 'aria-label': 'Step' });
  const story = el('div', { class: 'viz-story', 'aria-live': 'polite' });
  const stack = el('div', { class: 'viz-stack' });
  const frames = el('div', { class: 'viz-frames' });
  const out = el('pre', { class: 'dbg-out' });
  const where = el('div', { class: 'dbg-where' });
  const speed = el('select', { class: 'small', 'aria-label': 'Speed', onchange: () => playing && (stop(), play()) }, el('option', { value: 'slow' }, '🐢 Slow'), el('option', { value: 'normal', selected: true }, 'Normal'), el('option', { value: 'fast' }, '🐇 Fast'));
  const mark = () => {
    const s = steps[at];
    if (!s || !editor) return;
    // how many times each line has run so far, shown at the end of the line
    const runs = new Map();
    for (const x of steps.slice(0, at + 1)) if (x[4] === 'line') runs.set(x[0], (runs.get(x[0]) || 0) + 1);
    const counts = [...runs].filter(([, n]) => n > 1).map(([line, n]) => ({ range: new monaco.Range(line, 1, line, 1), options: { isWholeLine: true, afterContentClassName: countClass(n) } }));
    deco = editor.deltaDecorations(deco, [{ range: new monaco.Range(s[0], 1, s[0], 1), options: { isWholeLine: true, className: s[4] === 'exception' ? 'dbg-line err' : 'dbg-line', glyphMarginClassName: 'dbg-glyph' } }, ...counts]);
    editor.revealLineInCenterIfOutsideViewport(s[0]);
  };
  const frameCard = (title, vars, prev) => {
    const names = Object.keys(vars || {});
    return el('div', { class: 'viz-frame' }, el('div', { class: 'viz-frame-head' }, title), names.length ? el('div', { class: 'viz-vars' }, names.map((k) => varBox(k, vars[k], prev ? prev[k] : null))) : el('p', { class: 'muted small' }, 'No variables yet'));
  };
  const show = () => {
    const s = steps[at];
    slider.value = at;
    if (!s) {
      where.textContent = result?.err || 'No steps.';
      story.textContent = '';
      frames.replaceChildren();
      stack.replaceChildren();
      out.textContent = result?.out || '';
      return;
    }
    const p = steps[at - 1];
    const sameFrame = p && p[1] === s[1] && (p[6]?.length || 1) === (s[6]?.length || 1);
    where.textContent = `Step ${at + 1} of ${steps.length} · line ${s[0]}`;
    story.textContent = explainStep(steps, at, result.out, result.err);
    const st = s[6] || [[s[1], s[0]]];
    stack.replaceChildren(...(st.length > 1 ? [el('span', { class: 'muted small' }, 'Calls: '), ...st.map((f, i) => el('span', { class: `viz-call${i === st.length - 1 ? ' now' : ''}` }, f[0] === '<module>' ? 'main' : `${f[0]}()`))] : []));
    frames.replaceChildren(
      frameCard(s[1] === '<module>' ? '🌍 Variables' : `📦 Inside ${fnName(s[1])}`, s[2], sameFrame ? p[2] : p ? {} : null),
      s[7] && Object.keys(s[7]).length ? frameCard('🌍 Main program', s[7], p && (p[7] || (p[1] === '<module>' ? p[2] : null))) : '',
    );
    const all = result.out || '';
    const before = p ? all.slice(0, p[3]) : '';
    const fresh = all.slice(before.length, s[3]);
    out.replaceChildren(before, fresh ? el('span', { class: 'dbg-new' }, fresh) : '');
    if (!all.slice(0, s[3])) out.textContent = ' ';
    if (at === steps.length - 1 && result.err) out.append(el('span', { class: 'dbg-err' }, `\n${result.err}`));
    mark();
  };
  const go = (n) => {
    at = Math.max(0, Math.min(steps.length - 1, n));
    show();
  };
  const stop = () => {
    clearInterval(playing);
    playing = null;
    playBtn.textContent = '▶ Play';
  };
  const play = () => {
    if (at >= steps.length - 1) go(0);
    playBtn.textContent = '⏸ Pause';
    playing = setInterval(() => (at >= steps.length - 1 ? stop() : go(at + 1)), SPEEDS[speed.value] || 600);
  };
  slider.oninput = () => (stop(), go(Number(slider.value)));
  const playBtn = el('button', { class: 'btn small', type: 'button', onclick: () => (playing ? stop() : steps.length && play()) }, '▶ Play');
  const startBtn = el(
    'button',
    {
      class: 'btn small primary',
      type: 'button',
      onclick: async () => {
        stop();
        const { code, name } = getCode() || {};
        if (!code) return (status.textContent = 'Open a Python (.py) file first.');
        status.textContent = `Running ${name} step by step…`;
        startBtn.disabled = true;
        result = await trace(code, input.value);
        startBtn.disabled = false;
        steps = result.steps || [];
        slider.max = Math.max(0, steps.length - 1);
        status.textContent = `${steps.length} step${steps.length === 1 ? '' : 's'}${steps.length >= MAX_STEPS ? ' (the first ' + MAX_STEPS + ')' : ''}. Press Play, or use the arrows.`;
        go(0);
      },
    },
    '🐞 Run step by step',
  );
  const box = el(
    'div',
    { class: 'dbg-panel' },
    el('div', { class: 'dbg-head' }, el('strong', {}, '🐞 Visual run'), el('button', { class: 'icon', type: 'button', title: 'Close', onclick: () => (stop(), editor && (deco = editor.deltaDecorations(deco, [])), onClose?.()) }, '✕')),
    el('p', { class: 'muted small' }, 'Watch your program run one line at a time: see each variable, list and loop change.'),
    input,
    el('div', { class: 'row' }, startBtn),
    status,
    el(
      'div',
      { class: 'dbg-controls' },
      el('button', { class: 'btn small', type: 'button', title: 'First step', onclick: () => (stop(), go(0)) }, '⏮'),
      el('button', { class: 'btn small', type: 'button', title: 'Back one step', onclick: () => (stop(), go(at - 1)) }, '◀'),
      el('button', { class: 'btn small', type: 'button', title: 'Next step', onclick: () => (stop(), go(at + 1)) }, '▶'),
      el('button', { class: 'btn small', type: 'button', title: 'Last step', onclick: () => (stop(), go(steps.length - 1)) }, '⏭'),
      playBtn,
      speed,
    ),
    slider,
    where,
    story,
    stack,
    frames,
    el('div', { class: 'small muted' }, 'Output so far'),
    out,
  );
  box.addEventListener('keydown', (e) => {
    if (e.target === input || e.target === speed) return;
    if (e.key === 'ArrowRight') (stop(), go(at + 1));
    if (e.key === 'ArrowLeft') (stop(), go(at - 1));
  });
  return { el: box, clear: () => editor && (deco = editor.deltaDecorations(deco, [])) };
}

// ------------------------------------------------------------- snippets --

export const SNIPPETS = {
  python: [
    ['for loop', 'for i in range(10):\n    print(i)\n'],
    ['while loop', 'count = 0\nwhile count < 5:\n    count = count + 1\n'],
    ['if / elif / else', 'if x > 10:\n    print("big")\nelif x > 5:\n    print("medium")\nelse:\n    print("small")\n'],
    ['function', 'def greet(name):\n    return "Hello, " + name\n'],
    ['ask for a number', 'n = int(input("Enter a number: "))\n'],
    ['list and loop', 'fruits = ["apple", "banana", "mango"]\nfor fruit in fruits:\n    print(fruit)\n'],
    ['dictionary', 'ages = {"Ana": 12, "Ben": 13}\nfor name, age in ages.items():\n    print(name, age)\n'],
    ['read a file', 'with open("data.txt") as f:\n    for line in f:\n        print(line.strip())\n'],
    ['read a CSV', 'import csv\nwith open("planets.csv") as f:\n    for row in csv.DictReader(f):\n        print(row)\n'],
    ['write a file', 'with open("out.txt", "w") as f:\n    f.write("Hello\\n")\n'],
    ['random number', 'import random\nn = random.randint(1, 6)\n'],
    ['try / except', 'try:\n    n = int(input())\nexcept ValueError:\n    print("That is not a number")\n'],
    ['class', 'class Pet:\n    def __init__(self, name):\n        self.name = name\n\n    def speak(self):\n        print(self.name, "says hi")\n'],
  ],
  javascript: [
    ['for loop', 'for (let i = 0; i < 10; i++) {\n  console.log(i);\n}\n'],
    ['if / else', 'if (x > 10) {\n  console.log("big");\n} else {\n  console.log("small");\n}\n'],
    ['function', 'function greet(name) {\n  return `Hello, ${name}`;\n}\n'],
    ['array loop', 'const fruits = ["apple", "banana", "mango"];\nfor (const fruit of fruits) {\n  console.log(fruit);\n}\n'],
    ['click a button', 'document.querySelector("button").addEventListener("click", () => {\n  alert("Clicked!");\n});\n'],
    ['object', 'const pet = { name: "Milo", age: 3 };\nconsole.log(pet.name);\n'],
  ],
  html: [
    ['page', '<!doctype html>\n<html>\n<head>\n  <meta charset="utf-8">\n  <title>My page</title>\n  <link rel="stylesheet" href="style.css">\n</head>\n<body>\n  <h1>Hello!</h1>\n  <script src="script.js"></script>\n</body>\n</html>\n'],
    ['link', '<a href="https://example.com">A link</a>\n'],
    ['picture', '<img src="picture.png" alt="Describe the picture">\n'],
    ['list', '<ul>\n  <li>One</li>\n  <li>Two</li>\n</ul>\n'],
    ['button', '<button id="go">Click me</button>\n'],
    ['table', '<table>\n  <tr><th>Name</th><th>Score</th></tr>\n  <tr><td>Ana</td><td>9</td></tr>\n</table>\n'],
  ],
  css: [
    ['centre things', 'body {\n  display: flex;\n  justify-content: center;\n  align-items: center;\n}\n'],
    ['colours and font', 'h1 {\n  color: #0f766e;\n  font-family: sans-serif;\n}\n'],
    ['rounded box', '.box {\n  padding: 16px;\n  border-radius: 12px;\n  background: #f1f5f9;\n}\n'],
  ],
};
const langOf = (path = '') => (/\.py$/i.test(path) ? 'python' : /\.m?js$/i.test(path) ? 'javascript' : /\.html?$/i.test(path) ? 'html' : /\.css$/i.test(path) ? 'css' : null);

/** Insert `text` at the cursor, indented like the current line. */
export function insertSnippet(editor, text) {
  const model = editor.getModel();
  const sel = editor.getSelection();
  const n = sel.startLineNumber;
  const line = model.getLineContent(n);
  const indent = line.match(/^\s*/)[0];
  const body = text.replace(/\n$/, '').split('\n').map((l) => indent + l).join('\n');
  // on a blank line it goes right there; on a line with code, on a new line underneath
  const range = line.trim() ? { startLineNumber: n, startColumn: line.length + 1, endLineNumber: n, endColumn: line.length + 1 } : { startLineNumber: n, startColumn: 1, endLineNumber: n, endColumn: line.length + 1 };
  editor.executeEdits('snippet', [{ range, text: line.trim() ? '\n' + body : body, forceMoveMarkers: true }]);
  const last = (line.trim() ? n + 1 : n) + body.split('\n').length - 1;
  editor.setPosition({ lineNumber: last, column: model.getLineMaxColumn(last) });
  editor.revealLine(last);
  editor.focus();
}

/** A menu of snippets for the open file's language, with 🧷 My snippets (saved to the account) when `mine` is given. */
export function snippetMenu({ editor, getPath, mine = null }) {
  const menu = el('div', { class: 'snip-menu', hidden: true, role: 'menu' });
  let saved = null; // my snippets, loaded the first time the menu opens
  const say = (t) => {
    const p = menu.querySelector('.snip-note');
    if (p) p.textContent = t;
  };
  const builtIn = (lang) => SNIPPETS[lang].map(([name, code]) => el('button', { type: 'button', role: 'menuitem', title: code, onclick: () => ((menu.hidden = true), insertSnippet(editor, code)) }, name));
  const mineSection = (lang) => {
    if (!mine) return [];
    const list = (saved || []).filter((x) => x.lang === lang);
    const saveSel = async () => {
      const sel = editor.getSelection();
      const text = sel && !sel.isEmpty() ? editor.getModel().getValueInRange(sel) : '';
      if (!text.trim()) return say('Select some lines first, then press this again.');
      // keep the indent the lines have relative to each other
      const lines = text.replace(/\s+$/, '').split('\n');
      const cut = Math.min(...lines.filter((l) => l.trim()).map((l) => l.match(/^\s*/)[0].length));
      const code = lines.map((l) => l.slice(Math.min(cut, l.match(/^\s*/)[0].length))).join('\n') + '\n';
      const name = prompt('A name for this snippet:', lines.find((l) => l.trim())?.trim().slice(0, 40) || '');
      if (!name?.trim()) return;
      try {
        await mine.save(name.trim(), lang, code);
        saved = await mine.list();
        draw();
        say(`✓ Saved "${name.trim()}"`);
      } catch (e) {
        say('⚠ ' + e.message);
      }
    };
    return [
      el('p', { class: 'snip-head' }, '🧷 My snippets'),
      ...(saved == null
        ? [el('p', { class: 'muted small' }, 'Loading…')]
        : list.length
          ? list.map((x) =>
              el(
                'div',
                { class: 'snip-mine' },
                el('button', { type: 'button', role: 'menuitem', title: x.code, onclick: () => ((menu.hidden = true), insertSnippet(editor, x.code)) }, x.name),
                el(
                  'button',
                  {
                    type: 'button',
                    class: 'icon',
                    title: `Delete "${x.name}"`,
                    onclick: async () => {
                      if (!confirm(`Delete your snippet "${x.name}"?`)) return;
                      await mine.remove(x.id).catch((e) => say('⚠ ' + e.message));
                      saved = await mine.list().catch(() => saved);
                      draw();
                    },
                  },
                  '✕',
                ),
              ),
            )
          : [el('p', { class: 'muted small' }, 'None yet. Select some lines of your code, then save them here to use again.')]),
      el('button', { type: 'button', class: 'snip-save', onclick: saveSel }, '＋ Save the selected lines'),
      el('p', { class: 'snip-note small muted', role: 'status' }),
      el('p', { class: 'snip-head' }, 'Ready-made'),
    ];
  };
  const draw = () => {
    const lang = langOf(getPath());
    menu.replaceChildren(...(lang ? [...mineSection(lang), ...builtIn(lang)] : [el('p', { class: 'muted small' }, 'Snippets work in Python, JavaScript, HTML and CSS files.')]));
  };
  const open = () => {
    draw();
    if (mine && saved == null)
      mine
        .list()
        .then((x) => ((saved = x), draw()))
        .catch(() => ((saved = []), draw()));
    // on the page body, under the button (the toolbar clips anything that hangs out of it)
    const btn = document.getElementById('snipBtn');
    if (menu.parentNode !== document.body) document.body.append(menu);
    const r = btn?.getBoundingClientRect();
    menu.hidden = false;
    if (r) {
      menu.style.top = `${r.bottom + 4}px`;
      menu.style.left = `${Math.max(8, Math.min(r.left, innerWidth - menu.offsetWidth - 8))}px`;
    }
  };
  // closes on a click anywhere else (the path still holds the menu after it redraws itself)
  document.addEventListener('click', (e) => !e.composedPath().includes(menu) && !e.target.closest?.('#snipBtn') && (menu.hidden = true));
  document.addEventListener('keydown', (e) => e.key === 'Escape' && (menu.hidden = true));
  return { menu, toggle: () => (menu.hidden ? open() : (menu.hidden = true)) };
}
