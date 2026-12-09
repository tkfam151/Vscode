// 🐞 Small, realistic bugs for Python code: < becomes <=, + becomes -, and so
// becomes or, a number goes up by one... Used by "Fix the bug" (the teacher
// plants bugs in starter code) and "Test my tests" (a student's tests should
// notice each one). Strings and comments are never changed.

// [pattern, replacement, what it does] — matched on whole tokens only
const SWAPS = [
  ['<=', '<', '<= becomes <'],
  ['<', '<=', '< becomes <='],
  ['>=', '>', '>= becomes >'],
  ['>', '>=', '> becomes >='],
  ['==', '!=', '== becomes !='],
  ['!=', '==', '!= becomes =='],
  ['+', '-', '+ becomes -'],
  ['-', '+', '- becomes +'],
  ['*', '+', '* becomes +'],
  ['//', '/', '// becomes /'],
  ['%', '//', '% becomes //'],
  ['and', 'or', 'and becomes or'],
  ['or', 'and', 'or becomes and'],
  ['True', 'False', 'True becomes False'],
  ['False', 'True', 'False becomes True'],
  ['+=', '-=', '+= becomes -='],
  ['-=', '+=', '-= becomes +='],
];
const SWAP = new Map(SWAPS.map(([a, b, t]) => [a, [b, t]]));

/** The code's tokens, with where each starts. Strings and comments are kept whole so they are skipped. */
function tokens(code) {
  const out = [];
  const re = /("""[\s\S]*?"""|'''[\s\S]*?'''|[rbfuRBFU]{0,2}"(?:\\.|[^"\\\n])*"|[rbfuRBFU]{0,2}'(?:\\.|[^'\\\n])*'|#[^\n]*)|(\d+(?:\.\d+)?)|([A-Za-z_]\w*)|(\*\*=?|\/\/=?|[<>!=]=|[+\-*/%]=|->|[<>+\-*/%])|(\s+|.)/g;
  let m;
  while ((m = re.exec(code))) {
    if (m[1]) out.push({ kind: 'skip', text: m[1], at: m.index });
    else if (m[2]) out.push({ kind: 'num', text: m[2], at: m.index });
    else if (m[3]) out.push({ kind: 'word', text: m[3], at: m.index });
    else if (m[4]) out.push({ kind: 'op', text: m[4], at: m.index });
    else if (m[5].trim()) out.push({ kind: 'punct', text: m[5], at: m.index });
  }
  return out;
}

const lineAt = (code, at) => code.slice(0, at).split('\n').length;

/**
 * Every bug that could be planted: [{ at, from, to, line, label }].
 * Unary minus (x = -1), default values and `import`/`def` lines are left alone.
 */
export function mutationSites(code) {
  const sites = [];
  const toks = tokens(code);
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    const line = lineAt(code, t.at);
    const lineText = code.split('\n')[line - 1] || '';
    if (/^\s*(import|from|def|class|@)\b/.test(lineText)) continue;
    const prev = toks[i - 1];
    if ((t.kind === 'op' || t.kind === 'word') && SWAP.has(t.text)) {
      if (t.text === '-' && (!prev || prev.kind === 'op' || ['(', '[', '{', ',', '=', ':', 'return', 'in', 'print'].includes(prev.text))) continue; // a minus sign, not take-away
      if (t.text === '*' && (!prev || prev.kind === 'op' || ['(', ','].includes(prev.text))) continue; // *args
      const [to, label] = SWAP.get(t.text);
      sites.push({ at: t.at, from: t.text, to, line, label });
    } else if (t.kind === 'num' && !t.text.includes('.')) {
      const n = Number(t.text);
      if (n > 1e6) continue;
      sites.push({ at: t.at, from: t.text, to: String(n + 1), line, label: `${n} becomes ${n + 1}` });
      if (n > 0) sites.push({ at: t.at, from: t.text, to: String(n - 1), line, label: `${n} becomes ${n - 1}` });
    }
  }
  return sites;
}

/** The code with one or more bugs planted. */
export function plant(code, sites) {
  let out = code;
  for (const s of [...sites].sort((a, b) => b.at - a.at)) {
    if (out.slice(s.at, s.at + s.from.length) !== s.from) continue;
    out = out.slice(0, s.at) + s.to + out.slice(s.at + s.from.length);
  }
  return out;
}

/** Up to n sites, spread over different lines, picked at random. */
export function pickSites(sites, n, rand = Math.random) {
  const byLine = new Map();
  for (const s of sites) (byLine.get(s.line) || byLine.set(s.line, []).get(s.line)).push(s);
  const lines = [...byLine.keys()].sort(() => rand() - 0.5);
  return lines.slice(0, n).map((l) => {
    const options = byLine.get(l);
    return options[Math.floor(rand() * options.length)];
  });
}

/** For "Test my tests": at most `max` bugs, one per line where possible, the same each time for the same code. */
export function sampleSites(sites, max = 15) {
  if (sites.length <= max) return sites;
  const byLine = new Map();
  for (const s of sites) if (!byLine.has(s.line)) byLine.set(s.line, s);
  const firsts = [...byLine.values()];
  if (firsts.length >= max) {
    const step = firsts.length / max;
    return Array.from({ length: max }, (_, i) => firsts[Math.floor(i * step)]);
  }
  const rest = sites.filter((s) => !firsts.includes(s));
  return [...firsts, ...rest.slice(0, max - firsts.length)];
}
