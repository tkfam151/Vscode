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

const MAX_STEPS = 400;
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
def _cc_vars(f):
    out = {}
    for k, v in list(f.f_locals.items()):
        if k.startswith('__') or type(v).__name__ in ('module', 'function', 'type', 'builtin_function_or_method'):
            continue
        out[k] = _cc_show(v)
    return out
class _CcStop(Exception):
    pass
def _cc_trace(frame, event, arg):
    if frame.f_code.co_filename != '<your code>':
        return None
    if event in ('line', 'return', 'exception'):
        if len(_cc_steps) >= ${MAX_STEPS}:
            raise _CcStop()
        _cc_steps.append([frame.f_lineno, frame.f_code.co_name, _cc_vars(frame), len(_cc_out.getvalue()), event, _cc_show(arg) if event == 'return' else ''])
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
  const vars = el('table', { class: 'dbg-vars' });
  const out = el('pre', { class: 'dbg-out' });
  const where = el('div', { class: 'dbg-where' });
  const mark = () => {
    const s = steps[at];
    if (!s || !editor) return;
    deco = editor.deltaDecorations(deco, [{ range: new monaco.Range(s[0], 1, s[0], 1), options: { isWholeLine: true, className: 'dbg-line', glyphMarginClassName: 'dbg-glyph' } }]);
    editor.revealLineInCenterIfOutsideViewport(s[0]);
  };
  const show = () => {
    const s = steps[at];
    slider.value = at;
    if (!s) {
      where.textContent = result?.err || 'No steps.';
      vars.replaceChildren();
      out.textContent = result?.out || '';
      return;
    }
    const prev = steps[at - 1]?.[2] || {};
    const fn = s[1] === '<module>' ? '' : ` in ${s[1]}()`;
    where.textContent = `Step ${at + 1} of ${steps.length} · line ${s[0]}${fn}${s[4] === 'return' ? (s[1] === '<module>' ? ' · finished' : ` · returns ${s[5]}`) : s[4] === 'exception' ? ' · error here' : ''}`;
    const names = Object.keys(s[2]);
    vars.replaceChildren(
      el('tr', {}, el('th', {}, 'Variable'), el('th', {}, 'Value')),
      ...(names.length ? names.map((k) => el('tr', { class: prev[k] !== s[2][k] ? 'changed' : '' }, el('td', {}, k), el('td', {}, s[2][k]))) : [el('tr', {}, el('td', { colspan: 2, class: 'muted' }, 'No variables yet'))]),
    );
    out.textContent = (result.out || '').slice(0, s[3]) || ' ';
    if (at === steps.length - 1 && result.err) out.textContent += `\n${result.err}`;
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
  slider.oninput = () => (stop(), go(Number(slider.value)));
  const playBtn = el('button', { class: 'btn small', type: 'button', onclick: () => (playing ? stop() : at >= steps.length - 1 ? null : ((playBtn.textContent = '⏸ Pause'), (playing = setInterval(() => (at >= steps.length - 1 ? stop() : go(at + 1)), 600)))) }, '▶ Play');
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
        status.textContent = `${steps.length} step${steps.length === 1 ? '' : 's'}${steps.length >= MAX_STEPS ? ' (the first ' + MAX_STEPS + ')' : ''}. Use the arrows or the slider.`;
        go(0);
      },
    },
    '🐞 Run step by step',
  );
  const box = el(
    'div',
    { class: 'dbg-panel' },
    el('div', { class: 'dbg-head' }, el('strong', {}, '🐞 Step through'), el('button', { class: 'icon', type: 'button', title: 'Close', onclick: () => (stop(), editor && (deco = editor.deltaDecorations(deco, [])), onClose?.()) }, '✕')),
    el('p', { class: 'muted small' }, 'Watch your program run one line at a time, and see how each variable changes.'),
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
    ),
    slider,
    where,
    vars,
    el('div', { class: 'small muted' }, 'Output so far'),
    out,
  );
  box.addEventListener('keydown', (e) => {
    if (e.target === input) return;
    if (e.key === 'ArrowRight') go(at + 1);
    if (e.key === 'ArrowLeft') go(at - 1);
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
  const sel = editor.getSelection();
  const line = editor.getModel().getLineContent(sel.startLineNumber);
  const indent = line.match(/^\s*/)[0];
  const body = text.replace(/\n$/, '').split('\n').map((l, i) => (i ? indent + l : l)).join('\n') + (line.trim() ? '\n' + indent : '');
  editor.executeEdits('snippet', [{ range: sel, text: body, forceMoveMarkers: true }]);
  editor.focus();
}

/** A menu of snippets for the open file's language. */
export function snippetMenu({ editor, getPath }) {
  const menu = el('div', { class: 'snip-menu', hidden: true, role: 'menu' });
  const open = () => {
    const lang = langOf(getPath());
    menu.replaceChildren(
      ...(lang
        ? SNIPPETS[lang].map(([name, code]) => el('button', { type: 'button', role: 'menuitem', title: code, onclick: () => ((menu.hidden = true), insertSnippet(editor, code)) }, name))
        : [el('p', { class: 'muted small' }, 'Snippets work in Python, JavaScript, HTML and CSS files.')]),
    );
    menu.hidden = false;
  };
  document.addEventListener('click', (e) => !menu.contains(e.target) && !e.target.closest?.('#snipBtn') && (menu.hidden = true));
  return { menu, toggle: () => (menu.hidden ? open() : (menu.hidden = true)) };
}
