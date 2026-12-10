// 📝 Pseudocode runner page: write exam-style pseudocode, run it, or step through it line by line
// watching the variables (a trace table builds itself).
import { h } from './assignments.js';
import { panel } from './labs.js';
import { run } from './pseudo.js';

const EXAMPLES = {
  'Average of numbers': `// Read 5 numbers and output their average
Total ← 0
FOR Count ← 1 TO 5
    INPUT Number
    Total ← Total + Number
NEXT Count
OUTPUT "Average: ", Total / 5`,
  'Grades with CASE': `INPUT Mark
CASE OF Mark
    80 TO 100 : Grade ← "A"
    60 TO 79  : Grade ← "B"
    40 TO 59  : Grade ← "C"
    OTHERWISE Grade ← "U"
ENDCASE
OUTPUT "Grade ", Grade`,
  'Linear search in an array': `DECLARE Names : ARRAY[1:5] OF STRING
Names[1] ← "Ana"
Names[2] ← "Ben"
Names[3] ← "Chai"
Names[4] ← "Dao"
Names[5] ← "Eve"
INPUT Wanted
Found ← FALSE
Index ← 1
WHILE Found = FALSE AND Index <= 5 DO
    IF Names[Index] = Wanted THEN
        Found ← TRUE
    ELSE
        Index ← Index + 1
    ENDIF
ENDWHILE
IF Found THEN
    OUTPUT Wanted, " is at position ", Index
ELSE
    OUTPUT Wanted, " is not in the list"
ENDIF`,
  'Bubble sort': `DECLARE List : ARRAY[1:6] OF INTEGER
List[1] ← 7
List[2] ← 3
List[3] ← 9
List[4] ← 1
List[5] ← 5
List[6] ← 2
REPEAT
    Swapped ← FALSE
    FOR i ← 1 TO 5
        IF List[i] > List[i + 1] THEN
            Temp ← List[i]
            List[i] ← List[i + 1]
            List[i + 1] ← Temp
            Swapped ← TRUE
        ENDIF
    NEXT i
UNTIL Swapped = FALSE
FOR i ← 1 TO 6
    OUTPUT List[i]
NEXT i`,
  'Validation (REPEAT)': `REPEAT
    OUTPUT "Enter a score from 0 to 100"
    INPUT Score
UNTIL Score >= 0 AND Score <= 100
OUTPUT "Thank you"`,
  'Function and procedure': `FUNCTION Area(Width : REAL, Height : REAL) RETURNS REAL
    RETURN Width * Height
ENDFUNCTION

PROCEDURE ShowLine(Size : INTEGER)
    Line ← ""
    FOR i ← 1 TO Size
        Line ← Line & "*"
    NEXT i
    OUTPUT Line
ENDPROCEDURE

OUTPUT "Area: ", Area(3, 4.5)
CALL ShowLine(10)`,
  'Recursion: factorial': `FUNCTION Factorial(n : INTEGER) RETURNS INTEGER
    IF n <= 1 THEN
        RETURN 1
    ELSE
        RETURN n * Factorial(n - 1)
    ENDIF
ENDFUNCTION
OUTPUT Factorial(6)`,
};
const KEY = 'classcode_pseudo_code';
const store = (k, v) => {
  try {
    v === undefined ? localStorage.getItem(k) : localStorage.setItem(k, v);
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};

export function lab() {
  const code = h('textarea', { class: 'code-input pseudo-code', rows: 16, spellcheck: 'false', autocapitalize: 'off', 'aria-label': 'Pseudocode' }, store(KEY) || EXAMPLES['Average of numbers']);
  const inputs = h('textarea', { class: 'code-input', rows: 3, spellcheck: 'false', placeholder: 'Inputs, one per line (otherwise it asks)', 'aria-label': 'Inputs' }, '4\n8\n15\n16\n23');
  const out = h('pre', { class: 'pseudo-out', 'aria-live': 'polite' });
  const view = h('div', { class: 'pseudo-view', hidden: true });
  const varsBox = h('div', { class: 'table-wrap' });
  const traceBox = h('div', { class: 'table-wrap' });
  const ex = h('select', { 'aria-label': 'Examples', onchange: () => ex.value && ((code.value = EXAMPLES[ex.value]), store(KEY, code.value), (ex.value = ''), stop()) }, h('option', { value: '' }, '📚 Examples…'), Object.keys(EXAMPLES).map((k) => h('option', { value: k }, k)));
  let it = null;
  let pending = null; // the step we are on
  let inQueue = [];
  let trace = [];
  const write = (s, cls = '') => out.append(cls ? h('span', { class: cls }, s + '\n') : s + '\n');
  code.oninput = () => (store(KEY, code.value), stop());
  code.onkeydown = (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      code.setRangeText('    ', code.selectionStart, code.selectionEnd, 'end');
    }
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) (e.preventDefault(), runAll());
  };
  const insert = (t) => {
    code.setRangeText(t, code.selectionStart, code.selectionEnd, 'end');
    code.focus();
    store(KEY, code.value);
  };
  const ask = (name) => {
    if (inQueue.length) return inQueue.shift();
    const v = prompt(`INPUT ${name}`);
    if (v === null) throw new Error('Stopped (no input given).');
    return v;
  };
  const start = () => {
    out.replaceChildren();
    inQueue = inputs.value.split('\n').filter((x, i, a) => x !== '' || i < a.length - 1);
    trace = [];
    it = run(code.value, { output: (s) => write(s) });
  };
  const advance = (r) => {
    // answer INPUT requests until the next real step
    while (!r.done && r.value?.wantsInput) {
      const v = ask(r.value.wantsInput);
      write(`? ${v}`, 'muted');
      r = it.next(v);
    }
    return r;
  };
  const runAll = () => {
    stop();
    try {
      start();
      let r = advance(it.next());
      while (!r.done) r = advance(it.next());
      write('✓ Finished', 'ok-line');
    } catch (e) {
      write(`✗ ${e.message}`, 'error');
      markError(e.line);
    }
    it = null;
  };
  const markError = (line) => {
    if (!line) return;
    const lines = code.value.split('\n');
    const at = lines.slice(0, line - 1).reduce((s, l) => s + l.length + 1, 0);
    code.focus();
    code.setSelectionRange(at, at + (lines[line - 1] || '').length);
  };
  const showStep = () => {
    const lines = code.value.split('\n');
    view.hidden = false;
    code.hidden = true;
    view.replaceChildren(...lines.map((l, i) => h('div', { class: `pl${pending && pending.line === i + 1 ? ' now' : ''}` }, h('span', { class: 'pn' }, String(i + 1)), l || ' ')));
    view.querySelector('.now')?.scrollIntoView({ block: 'nearest' });
    const vs = pending?.vars || [];
    varsBox.replaceChildren(vs.length ? h('table', { class: 'grid-table small' }, h('tr', {}, h('th', {}, 'Variable'), h('th', {}, 'Value')), vs.map(([k, v, sc]) => h('tr', {}, h('td', {}, k, sc ? h('span', { class: 'muted' }, ` (${sc})`) : ''), h('td', { class: 'mono' }, v)))) : h('p', { class: 'muted small' }, 'No variables yet.'));
    // trace table: a row each time something changes
    const names = [...new Set(trace.flatMap((r) => Object.keys(r.v)))].slice(0, 8);
    traceBox.replaceChildren(trace.length ? h('table', { class: 'grid-table small trace-table' }, h('tr', {}, h('th', {}, 'Line'), names.map((n) => h('th', {}, n))), trace.slice(-30).map((r) => h('tr', {}, h('td', {}, String(r.line)), names.map((n) => h('td', { class: 'mono' }, r.v[n] ?? ''))))) : '');
  };
  const step = () => {
    try {
      if (!it) {
        start();
        write('▶ Stepping (press Step for each line)', 'muted');
      }
      const before = Object.fromEntries((pending?.vars || []).map(([k, v]) => [k, v]));
      const r = advance(it.next());
      if (r.done) {
        const after = Object.fromEntries((r.value?.vars || []).map(([k, v]) => [k, v]));
        const changed = Object.fromEntries(Object.entries(after).filter(([k, v]) => before[k] !== v));
        if (Object.keys(changed).length) trace.push({ line: pending?.line, v: changed });
        write('✓ Finished', 'ok-line');
        pending = null;
        showStep();
        it = null;
        return;
      }
      const now = Object.fromEntries(r.value.vars.map(([k, v]) => [k, v]));
      const changed = Object.fromEntries(Object.entries(now).filter(([k, v]) => before[k] !== v));
      if (pending && Object.keys(changed).length) trace.push({ line: pending.line, v: changed });
      pending = r.value;
      showStep();
    } catch (e) {
      write(`✗ ${e.message}`, 'error');
      it = null;
      pending = null;
      stop();
      markError(e.line);
    }
  };
  const stop = () => {
    it = null;
    pending = null;
    view.hidden = true;
    code.hidden = false;
    varsBox.replaceChildren();
  };
  const KEYS = ['←', 'OUTPUT ', 'INPUT ', 'IF  THEN\n\nELSE\n\nENDIF', 'FOR i ← 1 TO 10\n\nNEXT i', 'WHILE  DO\n\nENDWHILE', 'REPEAT\n\nUNTIL ', '<>', '&', 'DIV', 'MOD'];
  return h(
    'div',
    {},
    panel(
      '📝 Pseudocode',
      h('div', { class: 'row' }, ex, h('button', { class: 'btn primary', type: 'button', onclick: runAll, title: 'Ctrl+Enter' }, '▶ Run'), h('button', { class: 'btn', type: 'button', onclick: step }, '⏭ Step'), h('button', { class: 'btn', type: 'button', onclick: () => (stop(), out.replaceChildren()) }, '■ Stop')),
      h('div', { class: 'chip-row pseudo-keys' }, KEYS.map((k) => h('button', { class: 'btn small', type: 'button', onclick: () => insert(k) }, k.split('\n')[0].trim() || k))),
      h('div', { class: 'pseudo-grid' }, h('div', {}, code, view), h('div', {}, h('label', {}, 'Inputs', inputs), h('p', { class: 'small' }, h('b', {}, 'Output')), out, h('div', {}, varsBox), traceBox)),
    ),
    h(
      'details',
      { class: 'card' },
      h('summary', {}, '📖 Pseudocode and Python side by side'),
      h(
        'table',
        { class: 'grid-table small mono' },
        h('tr', {}, h('th', {}, 'Pseudocode'), h('th', {}, 'Python')),
        [
          ['x ← 5', 'x = 5'],
          ['OUTPUT "Hi ", name', 'print("Hi", name)'],
          ['INPUT age', 'age = int(input())'],
          ['IF x > 5 THEN … ELSE … ENDIF', 'if x > 5: … else: …'],
          ['FOR i ← 1 TO 10 … NEXT i', 'for i in range(1, 11):'],
          ['WHILE x < 10 DO … ENDWHILE', 'while x < 10:'],
          ['REPEAT … UNTIL x = 0', 'while True: … if x == 0: break'],
          ['x <> y, x = y', 'x != y, x == y'],
          ['17 DIV 5, 17 MOD 5', '17 // 5, 17 % 5'],
          ['"a" & "b"', '"a" + "b"'],
          ['LENGTH(s), SUBSTRING(s, 1, 3)', 'len(s), s[0:3]'],
          ['DECLARE a : ARRAY[1:10] OF INTEGER', 'a = [0] * 10   (starts at 0!)'],
          ['FUNCTION F(n) RETURNS INTEGER … RETURN … ENDFUNCTION', 'def f(n): … return …'],
        ].map(([a, b]) => h('tr', {}, h('td', {}, a), h('td', {}, b))),
      ),
    ),
  );
}
