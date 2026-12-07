// Code hints: quick checks for the Python mistakes beginners make most,
// shown as wavy underlines in the editor before the program is run.
// They are hints, not errors: anything unusual but valid is left alone.

const BLOCK = /^(if|elif|else|for|while|def|class|try|except|finally|with|async\s+def|async\s+for|async\s+with)\b/;

/** Blank out strings and comments (keeping columns), so checks only look at code. */
function codeOnly(lines) {
  let triple = null; // inside a ''' or """ string that started on an earlier line
  return lines.map((line) => {
    let out = '';
    let i = 0;
    while (i < line.length) {
      if (triple) {
        const end = line.indexOf(triple, i);
        if (end < 0) {
          out += ' '.repeat(line.length - i);
          i = line.length;
        } else {
          out += ' '.repeat(end + 3 - i);
          i = end + 3;
          triple = null;
        }
        continue;
      }
      const ch = line[i];
      if (ch === '#') {
        out += ' '.repeat(line.length - i);
        break;
      }
      if (ch === '"' || ch === "'") {
        const q3 = line.slice(i, i + 3);
        if (q3 === '"""' || q3 === "'''") {
          triple = q3;
          out += 'S  ';
          i += 3;
          continue;
        }
        let j = i + 1;
        while (j < line.length && line[j] !== ch) j += line[j] === '\\' ? 2 : 1;
        out += 'S' + ' '.repeat(Math.min(j, line.length) - i);
        i = j + 1;
        continue;
      }
      out += ch;
      i++;
    }
    return out;
  });
}

/** Hints for Python source: [{ line, col, endCol, message }] (1-based lines and columns). */
export function pythonHints(text) {
  const raw = String(text || '').split('\n');
  if (raw.length > 3000) return [];
  const lines = codeOnly(raw);
  const hints = [];
  const add = (line, col, endCol, message) => hints.push({ line: line + 1, col: col + 1, endCol: endCol + 1, message });
  let depth = 0; // open brackets carried from earlier lines
  const open = [];
  let indentKind = null;
  lines.forEach((code, n) => {
    const src = raw[n];
    const trimmed = code.trim();
    const lead = src.match(/^[ \t]*/)[0];
    // curly quotes copied from a document
    for (const m of src.matchAll(/[“”‘’]/g)) add(n, m.index, m.index + 1, 'This is a curly quote from a document. Retype it as " or \' so Python sees it as a quote.');
    if (!trimmed) return;
    if (lead) {
      const kind = lead.includes('\t') ? (lead.includes(' ') ? 'mixed' : 'tab') : 'space';
      if (kind === 'mixed' || (indentKind && kind !== indentKind)) add(n, 0, lead.length, 'This line mixes Tabs and spaces for indentation. Use the same one everywhere (the Tab key here adds spaces).');
      indentKind ||= kind === 'mixed' ? null : kind;
    }
    const startDepth = depth;
    for (let i = 0; i < code.length; i++) {
      const ch = code[i];
      if ('([{'.includes(ch)) {
        open.push([n, i, ch]);
        depth++;
      } else if (')]}'.includes(ch)) {
        const want = { ')': '(', ']': '[', '}': '{' }[ch];
        const last = open[open.length - 1];
        if (!last) add(n, i, i + 1, `This ${ch} closes a bracket that was never opened.`);
        else if (last[2] !== want) add(n, i, i + 1, `This ${ch} doesn't match the ${last[2]} opened earlier.`);
        if (last) open.pop();
        depth = Math.max(0, depth - 1);
      }
    }
    if (startDepth > 0) return; // a continued line: leave it alone
    const body = trimmed;
    const col = code.indexOf(body);
    if (/^else\s+if\b/.test(body)) add(n, col, col + 7, 'Python writes "else if" as elif.');
    if (BLOCK.test(body) && depth === 0 && !/:\s*(\S.*)?$/.test(body.replace(/\[[^\]]*\]|\{[^}]*\}|lambda[^:]*:/g, ''))) {
      add(n, col + body.length - 1, col + body.length, `A line starting with "${body.split(/[\s(:]/)[0]}" must end with a colon ( : ).`);
    }
    const cond = /^(if|elif|while)\b(.*)$/.exec(body);
    if (cond) {
      // a lone = outside brackets (keyword arguments like f(a=1) are fine)
      let d = 0;
      const t = cond[2];
      for (let i = 0; i < t.length; i++) {
        if ('([{'.includes(t[i])) d++;
        else if (')]}'.includes(t[i])) d--;
        else if (t[i] === '=' && d === 0 && t[i + 1] !== '=' && !'=!<>:+-*/%&|^'.includes(t[i - 1] || ' ')) {
          const at = col + cond[1].length + i;
          add(n, at, at + 1, 'To compare, use == (two equals signs). A single = stores a value.');
          break;
        }
      }
    }
    const pr = /^print\s+[S\w]/.exec(body);
    if (pr) add(n, col, col + 5, 'print needs brackets in Python 3: print("hello").');
    for (const m of code.matchAll(/&&|\|\||!(?!=)/g)) add(n, m.index, m.index + m[0].length, `Python uses ${m[0] === '&&' ? 'and' : m[0] === '||' ? 'or' : 'not'} instead of ${m[0]}.`);
    for (const m of code.matchAll(/\b(true|false|null|none)\b/g)) add(n, m.index, m.index + m[0].length, `Did you mean ${{ true: 'True', false: 'False', null: 'None', none: 'None' }[m[0]]}? Python writes it with a capital letter.`);
    for (const m of code.matchAll(/^\s*(If|Elif|Else|For|While|Def|Print|Input|Return|Import)\b/g)) add(n, m.index + m[0].length - m[1].length, m.index + m[0].length, `Python keywords and functions are lowercase: ${m[1].toLowerCase()}.`);
  });
  for (const [n, i, ch] of open.slice(0, 3)) add(n, i, i + 1, `This ${ch} is never closed.`);
  return hints.slice(0, 100);
}
