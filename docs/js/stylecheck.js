// 🧹 Style checker: friendly tips about how code reads, from simple rules (no AI).
// Python: long lines, unclear or camelCase names, missing comment at the top,
// repeated lines, "== True", bare except, unused imports, long functions, x=5 without spaces.
// JavaScript: var, == instead of ===, long lines, repeated lines.

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e[k] = v;
    else if (k === 'class') e.className = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) e.append(c.nodeType ? c : String(c));
  return e;
}

const OK_SHORT = new Set(['i', 'j', 'k', 'n', 'x', 'y', 'z', '_', 'a', 'b', 'c', 'e', 'f', 'm', 'r', 'g', 'w', 'h', 's', 't']);
// strings and comments out of the way, so rules only look at code
const codeOnly = (line, py) => line.replace(/"(\\.|[^"\\])*"|'(\\.|[^'\\])*'|`(\\.|[^`\\])*`/g, '""').replace(py ? /#.*$/ : /\/\/.*$/, '');

/** Tips for one file: [{ line, rule, text, fix }] (line is 1-based). */
export function styleTips(path, text) {
  const py = /\.py$/i.test(path);
  const js = /\.(m?js|ts)$/i.test(path);
  if (!py && !js) return [];
  const lines = String(text || '').replace(/\r/g, '').split('\n');
  const tips = [];
  const add = (line, rule, text, fix) => tips.length < 60 && tips.push({ line, rule, text, fix });
  const MAX = py ? 79 : 100;

  // a comment or docstring at the top saying what the program does
  const first = lines.find((l) => l.trim());
  if (first && !(py ? /^\s*(#|"""|''')/.test(first) : /^\s*(\/\/|\/\*)/.test(first)))
    add(1, 'top-comment', 'Start with a comment that says what the program does.', py ? '# Asks for two numbers and prints their total.' : '// Draws a bouncing ball.');

  lines.forEach((raw, i) => {
    const n = i + 1;
    const line = codeOnly(raw, py);
    if (raw.length > MAX) add(n, 'long-line', `This line is ${raw.length} characters long. Lines up to ${MAX} are easier to read.`, 'Split it over two lines, or put part of it in a variable.');
    if (/[ \t]+$/.test(raw) && raw.trim()) add(n, 'trailing', 'Spaces at the end of the line.', 'Delete them (Format does it for you).');
    if (py) {
      const asg = /^\s*([A-Za-z_]\w*)\s*=[^=]/.exec(line);
      if (asg) {
        const name = asg[1];
        if (name.length === 1 && !OK_SHORT.has(name.toLowerCase())) add(n, 'short-name', `"${name}" doesn't say what it holds.`, 'Use a name like total, score or player_name.');
        if (/^[a-z]+[A-Z]/.test(name)) add(n, 'snake-case', `In Python, names are written in snake_case: "${name}" → "${name.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase())}".`);
        const sp = /^\s*[A-Za-z_]\w*(\s*)=(\s*)\S/.exec(line);
        if (sp && (!sp[1] || !sp[2])) add(n, 'spaces', 'Put one space each side of = to make it easier to read.', `${name} = …`);
      }
      const fn = /^\s*def\s+([A-Za-z_]\w*)/.exec(line);
      if (fn && /[A-Z]/.test(fn[1])) add(n, 'snake-case', `Function names are snake_case too: "${fn[1]}" → "${fn[1].replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase()}".`);
      if (/[=!]=\s*(True|False)\b/.test(line)) add(n, 'eq-true', 'No need to compare with True or False.', 'if done:   /   if not done:');
      if (/[=!]=\s*None\b/.test(line)) add(n, 'eq-none', 'Compare with None using "is".', 'if x is None:');
      if (/^\s*except\s*:/.test(line)) add(n, 'bare-except', '"except:" hides every error, even typing mistakes.', 'except ValueError:');
      if (/^\s*from\s+\S+\s+import\s+\*/.test(line) && !/from\s+(vex|microbit|turtle|game)\s/.test(line)) add(n, 'star-import', '"import *" makes it hard to tell where names come from.', 'import math   then   math.sqrt(9)');
    } else {
      if (/(^|[^\w$.])var\s/.test(line)) add(n, 'var', 'Use let or const instead of var.', 'const total = 0;   (or let if it changes)');
      if (/[^=!<>]==[^=]|!=[^=]/.test(line)) add(n, 'eqeq', 'Use === and !== so 1 and "1" are not counted as equal.', 'if (a === b)');
    }
  });

  if (py) {
    // imports never used
    lines.forEach((raw, i) => {
      const m = /^\s*import\s+([\w.]+)(\s+as\s+(\w+))?\s*$/.exec(raw) || /^\s*from\s+[\w.]+\s+import\s+(\w+)(\s+as\s+(\w+))?\s*$/.exec(raw);
      if (!m) return;
      const name = m[3] || m[1].split('.')[0];
      const used = lines.some((l, j) => j !== i && new RegExp(`\\b${name}\\b`).test(codeOnly(l, true)));
      if (!used) add(i + 1, 'unused-import', `"${name}" is imported but never used.`, 'Delete this line.');
    });
    // long functions
    lines.forEach((raw, i) => {
      const m = /^(\s*)def\s+(\w+)/.exec(raw);
      if (!m) return;
      let end = i + 1;
      while (end < lines.length && (!lines[end].trim() || lines[end].search(/\S/) > m[1].length)) end++;
      if (end - i > 40) add(i + 1, 'long-function', `${m[2]}() is ${end - i} lines long.`, 'Split it into smaller functions that each do one job.');
    });
  }

  // the same line again and again: a loop or a function would do it
  const seen = new Map();
  lines.forEach((raw, i) => {
    const t = raw.trim();
    if (t.length < 12 || /^(#|\/\/|else|return|break|pass|\}|\)|print\(\)|end)/.test(t)) return;
    (seen.get(t) || seen.set(t, []).get(t)).push(i + 1);
  });
  for (const [t, at] of seen) if (at.length >= 3) add(at[0], 'repeat', `This line appears ${at.length} times (lines ${at.slice(0, 5).join(', ')}${at.length > 5 ? '…' : ''}).`, t.length > 40 ? 'Use a loop, or put it in a function.' : `Use a loop, or a function, instead of writing "${t}" again.`);

  return tips.sort((a, b) => a.line - b.line);
}

/** The panel: tips for the open file, each one jumps to its line. */
export function styleCheckPanel({ getFile, goTo, onClose }) {
  const list = el('div', { class: 'style-list' });
  const head = el('div', { class: 'robot-bar' }, el('strong', {}, '🧹 Style tips'), el('span', { class: 'spacer' }), el('button', { class: 'btn small', type: 'button', onclick: () => run() }, '↻ Check again'), onClose ? el('button', { class: 'icon', type: 'button', title: 'Close', onclick: onClose }, '✕') : '');
  const run = () => {
    const f = getFile();
    if (!f) return list.replaceChildren(el('p', { class: 'muted small' }, 'Open a Python or JavaScript file.'));
    const tips = styleTips(f.path, f.content);
    if (!tips.length) return list.replaceChildren(el('p', { class: 'style-ok' }, '✨ Nice and tidy. No tips for ', el('code', {}, f.path.split('/').pop()), '.'));
    list.replaceChildren(
      el('p', { class: 'muted small' }, `${tips.length} tip${tips.length === 1 ? '' : 's'} for ${f.path.split('/').pop()}. They are suggestions: your program works either way.`),
      ...tips.map((t) => el('button', { type: 'button', class: 'style-tip', onclick: () => goTo(t.line) }, el('span', { class: 'style-line' }, `line ${t.line}`), el('span', {}, t.text, t.fix ? el('code', { class: 'style-fix' }, t.fix) : ''))),
    );
  };
  return { el: el('div', { class: 'robot-view style-view' }, head, list), run };
}
