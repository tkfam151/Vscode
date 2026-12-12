// 🌿 A small pretend Git for the Git lab: a working folder, a staging area and a repository of
// commits, with branches, merges (fast-forward, merge commits and conflicts), restore, diff and
// log. Everything is kept in one plain object, so the page can draw it and tests can check it.
// It copies the commands and messages of real Git closely enough to learn from, not every option.

/** A new, empty project folder (not yet a repository). */
export function newRepo(files = { 'main.py': 'print("Hello")\n' }) {
  return { inited: false, work: { ...files }, index: {}, commits: {}, order: [], branches: {}, lanes: [], head: 'main', merging: null, done: {}, n: 0 };
}

const clone = (o) => JSON.parse(JSON.stringify(o));
const same = (a, b) => (a ?? null) === (b ?? null);
const names = (...objs) => [...new Set(objs.flatMap((o) => Object.keys(o || {})))].sort();

/** The files saved in a commit (empty for none). */
export const treeOf = (s, id) => (id ? s.commits[id].tree : {});
/** The commit the current branch points at, or null before the first commit. */
export const headId = (s) => s.branches[s.head] ?? null;

/** A commit id that looks like Git's: 7 hex digits made from the commit's contents. */
function makeId(s, msg, parents, tree) {
  let x = 2166136261 ^ s.n;
  for (const ch of JSON.stringify([msg, parents, tree, s.n])) x = Math.imul(x ^ ch.charCodeAt(0), 16777619) >>> 0;
  let id = (x >>> 0).toString(16).padStart(8, '0').slice(0, 7);
  while (s.commits[id]) id = ((parseInt(id, 16) + 1) & 0xfffffff).toString(16).padStart(7, '0');
  return id;
}

/** Every commit reachable from id (itself included). */
export function ancestors(s, id) {
  const seen = new Set();
  const walk = (c) => {
    if (!c || seen.has(c)) return;
    seen.add(c);
    s.commits[c].parents.forEach(walk);
  };
  walk(id);
  return seen;
}

/** The newest commit both a and b come from (the merge base). */
export function mergeBase(s, a, b) {
  const A = ancestors(s, a);
  let best = null;
  for (const c of ancestors(s, b)) if (A.has(c) && (!best || s.commits[c].n > s.commits[best].n)) best = c;
  return best;
}

/** What `git status` sees: staged (index vs last commit), not staged (folder vs index) and untracked. */
export function status(s) {
  const head = treeOf(s, headId(s));
  const staged = names(head, s.index).filter((f) => !same(head[f], s.index[f])).map((f) => [f, !(f in head) ? 'new file' : !(f in s.index) ? 'deleted' : 'modified']);
  const conflicts = s.merging ? s.merging.open.slice() : [];
  const unstaged = names(s.index, s.work).filter((f) => f in s.index && !conflicts.includes(f) && !same(s.index[f], s.work[f])).map((f) => [f, f in s.work ? 'modified' : 'deleted']);
  const untracked = Object.keys(s.work).filter((f) => !(f in s.index) && !conflicts.includes(f)).sort();
  return { staged, unstaged, untracked, conflicts };
}

/** Line-by-line differences, as [[' ' | '-' | '+', line], …]. */
export function diffLines(a = '', b = '') {
  const x = a.split('\n');
  const y = b.split('\n');
  if (x.at(-1) === '') x.pop();
  if (y.at(-1) === '') y.pop();
  const L = Array.from({ length: x.length + 1 }, () => new Array(y.length + 1).fill(0));
  for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) L[i][j] = x[i] === y[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = [];
  let i = 0;
  let j = 0;
  while (i < x.length || j < y.length) {
    if (i < x.length && j < y.length && x[i] === y[j]) out.push([' ', x[i++]]), j++;
    else if (i < x.length && (j >= y.length || L[i + 1][j] >= L[i][j + 1])) out.push(['-', x[i++]]);
    else out.push(['+', y[j++]]);
  }
  return out;
}

/** Splits a command line into words, keeping "quoted text" together. */
export function words(line) {
  const out = [];
  const re = /"((?:[^"\\]|\\.)*)"|'([^']*)'|(\S+)/g;
  for (const m of line.matchAll(re)) out.push(m[1] != null ? m[1].replace(/\\(.)/g, '$1') : m[2] != null ? m[2] : m[3]);
  return out;
}

const okName = (b) => /^[A-Za-z0-9][A-Za-z0-9._/-]{0,30}$/.test(b) && !b.includes('..') && !b.endsWith('/') && !b.endsWith('.lock');
const okFile = (f) => /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,40}$/.test(f);

function commitNow(s, msg, parents) {
  s.n++;
  const tree = { ...s.index };
  const id = makeId(s, msg, parents, tree);
  if (!s.lanes.includes(s.head)) s.lanes.push(s.head);
  s.commits[id] = { id, parents, msg, tree, n: s.n, lane: s.head };
  s.order.push(id);
  s.branches[s.head] = id;
  return id;
}

/** True when the folder or staging area has changes to tracked files that aren't committed. */
const dirty = (s) => {
  const st = status(s);
  return st.staged.length > 0 || st.unstaged.length > 0;
};

function checkout(s, id) {
  const tree = treeOf(s, id);
  const old = treeOf(s, headId(s));
  // tracked files go; untracked files stay, as in Git
  for (const f of Object.keys(old)) delete s.work[f];
  Object.assign(s.work, tree);
  s.index = { ...tree };
}

function merge(s, other, out) {
  const ours = headId(s);
  const theirs = s.branches[other];
  if (theirs === undefined) return out.push(`merge: ${other} - not something we can merge`), false;
  if (other === s.head) return out.push('Already up to date.'), true;
  if (!theirs) return out.push(`merge: ${other} has no commits yet`), false;
  if (dirty(s)) return out.push('error: Your local changes would be overwritten by merge.', 'Please commit your changes or restore them before you merge.'), false;
  if (ours && ancestors(s, ours).has(theirs)) return out.push('Already up to date.'), true;
  if (!ours || ancestors(s, theirs).has(ours)) {
    out.push(`Updating ${ours ? ours : '(nothing)'}..${theirs}`, 'Fast-forward');
    checkout(s, theirs);
    s.branches[s.head] = theirs;
    s.done.ff = true;
    return true;
  }
  const base = treeOf(s, mergeBase(s, ours, theirs));
  const a = treeOf(s, ours);
  const b = treeOf(s, theirs);
  const conflicts = [];
  for (const f of names(base, a, b)) {
    if (same(a[f], b[f])) continue;
    if (same(a[f], base[f])) {
      if (f in b) s.work[f] = s.index[f] = b[f];
      else delete s.work[f], delete s.index[f];
      continue;
    }
    if (same(b[f], base[f])) continue;
    // both sides changed the same file differently
    conflicts.push(f);
    s.work[f] = `<<<<<<< HEAD\n${a[f] ?? ''}${(a[f] ?? '').endsWith('\n') || a[f] == null ? '' : '\n'}=======\n${b[f] ?? ''}${(b[f] ?? '').endsWith('\n') || b[f] == null ? '' : '\n'}>>>>>>> ${other}\n`;
  }
  if (conflicts.length) {
    s.merging = { other, theirs, files: conflicts, open: [...conflicts] };
    for (const f of conflicts) out.push(`CONFLICT (content): Merge conflict in ${f}`);
    out.push('Automatic merge failed; fix conflicts and then commit the result.');
    return true;
  }
  const id = commitNow(s, `Merge branch '${other}'`, [ours, theirs]);
  out.push(`Merge made by the 'ort' strategy. [${id}]`);
  return true;
}

const HELP = [
  'Git commands:',
  '  git init                    start a repository in this folder',
  '  git status                  what has changed, what is staged',
  '  git add <file> | git add .  stage changes for the next commit',
  '  git commit -m "message"     save the staged changes as a commit',
  '  git log [--oneline]         the commits so far',
  '  git diff [--staged]         the lines that changed',
  '  git branch [name]           list branches, or make a new one',
  '  git switch <name>           move to a branch (git switch -c <name> makes it too)',
  '  git merge <name>            bring another branch into this one',
  '  git restore <file>          throw away changes in the folder',
  '  git restore --staged <file> unstage a file',
  '  git merge --abort           give up a merge with conflicts',
  'Folder commands: ls, cat <file>, touch <file>, echo "text" > <file>, echo "text" >> <file>, rm <file>, clear',
];

/**
 * Runs one line typed in the terminal. Returns { state, out: [lines] } with a new state object
 * (the old one is left as it was, so the page can keep an undo list).
 */
export function run(prev, line) {
  const s = clone(prev);
  const out = [];
  const w = words(line.trim());
  if (!w.length) return { state: prev, out };
  const [cmd, ...args] = w;
  if (cmd === 'help' || (cmd === 'git' && (!args.length || args[0] === 'help' || args[0] === '--help'))) return { state: prev, out: HELP };
  if (cmd === 'clear') return { state: prev, out: [], clear: true };
  if (cmd === 'ls') return { state: prev, out: [Object.keys(s.work).sort().join('  ') || '(no files)'] };
  if (cmd === 'pwd') return { state: prev, out: ['/home/student/project'] };
  if (cmd === 'cat') {
    if (!args[0]) return { state: prev, out: ['cat: which file?'] };
    return { state: prev, out: args[0] in s.work ? s.work[args[0]].replace(/\n$/, '').split('\n') : [`cat: ${args[0]}: No such file`] };
  }
  if (cmd === 'touch') {
    if (!args[0] || !okFile(args[0])) return { state: prev, out: ['touch: give a file name like notes.txt'] };
    if (!(args[0] in s.work)) s.work[args[0]] = '';
    return { state: s, out };
  }
  if (cmd === 'rm') {
    if (!(args[0] in s.work)) return { state: prev, out: [`rm: ${args[0] ?? ''}: No such file`] };
    delete s.work[args[0]];
    return { state: s, out };
  }
  if (cmd === 'echo') {
    const at = args.findIndex((a) => a === '>' || a === '>>');
    if (at < 0) return { state: prev, out: [args.join(' ')] };
    const f = args[at + 1];
    if (!f || !okFile(f)) return { state: prev, out: ['echo: give a file name after > or >>'] };
    const text = args.slice(0, at).join(' ') + '\n';
    s.work[f] = args[at] === '>>' ? (s.work[f] ?? '') + text : text;
    return { state: s, out };
  }
  if (cmd !== 'git') return { state: prev, out: [`${cmd}: command not found. Type help to see what you can use.`] };

  const [sub, ...rest] = args;
  if (sub === 'init') {
    if (s.inited) return { state: prev, out: ['Reinitialized existing Git repository in /home/student/project/.git/'] };
    s.inited = true;
    s.done.init = true;
    return { state: s, out: ['Initialized empty Git repository in /home/student/project/.git/'] };
  }
  if (!s.inited) return { state: prev, out: ['fatal: not a git repository. Type git init first.'] };

  switch (sub) {
    case 'status': {
      const st = status(s);
      out.push(`On branch ${s.head}`);
      if (!headId(s)) out.push('', 'No commits yet');
      if (s.merging) out.push(st.conflicts.length ? 'You have unmerged paths.' : 'All conflicts fixed but you are still merging.', st.conflicts.length ? '  (fix conflicts and run "git add <file>", then "git commit")' : '  (use "git commit" to finish the merge)');
      if (st.conflicts.length) out.push('', 'Unmerged paths:', ...st.conflicts.map((f) => `\tboth modified:   ${f}`));
      if (st.staged.length) out.push('', 'Changes to be committed:', ...st.staged.map(([f, k]) => `\t${(k + ':').padEnd(12)}${f}`));
      if (st.unstaged.length) out.push('', 'Changes not staged for commit:', '  (use "git add <file>" to stage, or "git restore <file>" to throw away the change)', ...st.unstaged.map(([f, k]) => `\t${(k + ':').padEnd(12)}${f}`));
      if (st.untracked.length) out.push('', 'Untracked files:', '  (use "git add <file>" to include in what will be committed)', ...st.untracked.map((f) => `\t${f}`));
      if (!st.staged.length && !st.unstaged.length && !st.untracked.length && !s.merging) out.push(headId(s) ? 'nothing to commit, working tree clean' : 'nothing to commit (create a file and use "git add" to track it)');
      return { state: prev, out };
    }
    case 'add': {
      if (!rest.length) return { state: prev, out: ['Nothing specified, nothing added. Try git add <file> or git add .'] };
      const all = rest.includes('.') || rest.includes('-A') || rest.includes('--all');
      const files = all ? names(s.work, s.index) : rest;
      for (const f of files) {
        if (f in s.work) s.index[f] = s.work[f];
        else if (f in s.index) delete s.index[f];
        else return { state: prev, out: [`fatal: pathspec '${f}' did not match any files`] };
        if (s.merging && s.merging.open.includes(f)) {
          if (/^(<<<<<<<|=======|>>>>>>>)/m.test(s.work[f] ?? '')) out.push(`warning: ${f} still has conflict markers (<<<<<<<, =======, >>>>>>>) in it`);
          s.merging.open = s.merging.open.filter((x) => x !== f);
        }
      }
      return { state: s, out };
    }
    case 'commit': {
      let msg = null;
      let alsoAdd = false;
      for (let i = 0; i < rest.length; i++) {
        if (rest[i] === '-m' || rest[i] === '-am' || rest[i] === '--message') (msg = rest[i + 1] ?? ''), (alsoAdd ||= rest[i] === '-am'), i++;
        else if (rest[i] === '-a' || rest[i] === '--all') alsoAdd = true;
      }
      if (alsoAdd) for (const f of Object.keys(s.index)) f in s.work ? (s.index[f] = s.work[f]) : delete s.index[f];
      if (s.merging?.open.length) return { state: prev, out: ['error: Committing is not possible because you have unmerged files.', `Fix them, then "git add ${s.merging.open[0]}".`] };
      if (msg == null && s.merging) msg = `Merge branch '${s.merging.other}'`;
      if (msg == null) return { state: prev, out: ['Please give a message: git commit -m "what you changed"'] };
      if (!msg.trim()) return { state: prev, out: ['Aborting commit due to empty commit message.'] };
      if (!s.merging && !status(s).staged.length) {
        const st = status(s);
        return { state: prev, out: [`On branch ${s.head}`, st.unstaged.length || st.untracked.length ? 'nothing added to commit (use "git add" to stage your changes first)' : 'nothing to commit, working tree clean'] };
      }
      const parents = headId(s) ? [headId(s)] : [];
      if (s.merging) parents.push(s.merging.theirs), (s.done.resolved = true), (s.merging = null);
      const first = !headId(s);
      const st = status(s);
      const id = commitNow(s, msg.trim(), parents);
      out.push(`[${s.head}${first ? ' (root-commit)' : ''} ${id}] ${msg.trim()}`, ` ${st.staged.length} file${st.staged.length === 1 ? '' : 's'} changed`);
      return { state: s, out };
    }
    case 'log': {
      const id = headId(s);
      if (!id) return { state: prev, out: [`fatal: your current branch '${s.head}' does not have any commits yet`] };
      const list = [...ancestors(s, id)].map((c) => s.commits[c]).sort((a, b) => b.n - a.n);
      const tips = (c) => {
        const at = Object.entries(s.branches).filter(([, v]) => v === c).map(([b]) => (b === s.head ? `HEAD -> ${b}` : b));
        return at.length ? ` (${at.join(', ')})` : '';
      };
      for (const c of list) {
        if (rest.includes('--oneline')) out.push(`${c.id}${tips(c.id)} ${c.msg}`);
        else out.push(`commit ${c.id}${tips(c.id)}`, ...(c.parents.length > 1 ? [`Merge: ${c.parents.join(' ')}`] : []), '', `    ${c.msg}`, '');
      }
      return { state: prev, out };
    }
    case 'diff': {
      const staged = rest.includes('--staged') || rest.includes('--cached');
      const from = staged ? treeOf(s, headId(s)) : s.index;
      const to = staged ? s.index : s.work;
      for (const f of names(from, to)) {
        if (same(from[f], to[f]) || (!staged && !(f in s.index))) continue;
        out.push(`diff --git a/${f} b/${f}`);
        for (const [k, l] of diffLines(from[f] ?? '', to[f] ?? '')) if (k !== ' ') out.push(`${k}${l}`);
      }
      return { state: prev, out };
    }
    case 'branch': {
      const del = rest[0] === '-d' || rest[0] === '-D';
      const name = del ? rest[1] : rest[0];
      if (!name) return { state: prev, out: names(s.branches, { [s.head]: 1 }).map((b) => `${b === s.head ? '*' : ' '} ${b}`) };
      if (del) {
        if (!(name in s.branches)) return { state: prev, out: [`error: branch '${name}' not found.`] };
        if (name === s.head) return { state: prev, out: [`error: Cannot delete branch '${name}': you are on it.`] };
        if (rest[0] === '-d' && s.branches[name] && !ancestors(s, headId(s)).has(s.branches[name])) return { state: prev, out: [`error: The branch '${name}' is not fully merged.`, `If you are sure you want to delete it, run 'git branch -D ${name}'.`] };
        delete s.branches[name];
        if (rest[0] === '-d') s.done.deleted = true;
        return { state: s, out: [`Deleted branch ${name}.`] };
      }
      if (!okName(name)) return { state: prev, out: [`fatal: '${name}' is not a valid branch name.`] };
      if (name in s.branches) return { state: prev, out: [`fatal: a branch named '${name}' already exists`] };
      if (!headId(s)) return { state: prev, out: [`fatal: not a valid object name: '${s.head}'. Make a commit first.`] };
      s.branches[name] = headId(s);
      return { state: s, out };
    }
    case 'switch':
    case 'checkout': {
      const make = rest[0] === '-c' || rest[0] === '-b';
      const name = make ? rest[1] : rest[0];
      if (!name) return { state: prev, out: [`fatal: which branch? Try git ${sub} <branch>`] };
      if (sub === 'checkout' && rest[0] === '--') return run(prev, `git restore ${rest.slice(1).join(' ')}`);
      if (s.merging) return { state: prev, out: ['error: you are in the middle of a merge. Finish it with git commit, or run git merge --abort.'] };
      if (make) {
        if (!okName(name)) return { state: prev, out: [`fatal: '${name}' is not a valid branch name.`] };
        if (name in s.branches) return { state: prev, out: [`fatal: a branch named '${name}' already exists`] };
        if (headId(s)) s.branches[name] = headId(s);
        s.head = name;
        return { state: s, out: [`Switched to a new branch '${name}'`] };
      }
      if (!(name in s.branches)) {
        if (sub === 'checkout' && name in s.work) return run(prev, `git restore ${name}`);
        return { state: prev, out: [`fatal: invalid reference: ${name}`, `(make it with git switch -c ${name})`] };
      }
      if (name === s.head) return { state: prev, out: [`Already on '${name}'`] };
      if (dirty(s)) return { state: prev, out: ['error: Your local changes would be overwritten by switching branches.', 'Please commit your changes or restore them before you switch branches.'] };
      checkout(s, s.branches[name]);
      s.head = name;
      return { state: s, out: [`Switched to branch '${name}'`] };
    }
    case 'merge': {
      if (rest[0] === '--abort') {
        if (!s.merging) return { state: prev, out: ['fatal: There is no merge to abort.'] };
        s.merging = null;
        checkout(s, headId(s));
        return { state: s, out: ['Merge aborted: your files are back as they were.'] };
      }
      if (s.merging) return { state: prev, out: ['error: You have not finished your merge. Fix the conflicts and commit, or run git merge --abort.'] };
      if (!rest[0]) return { state: prev, out: ['Which branch? Try git merge <branch>'] };
      const ok = merge(s, rest[0], out);
      return { state: ok ? s : prev, out };
    }
    case 'restore': {
      const staged = rest.includes('--staged') || rest.includes('-S');
      const files = rest.filter((f) => !f.startsWith('-'));
      if (!files.length) return { state: prev, out: ['fatal: you must say which files to restore, like git restore main.py'] };
      const head = treeOf(s, headId(s));
      const list = files.includes('.') ? names(s.index, s.work, head) : files;
      for (const f of list) {
        if (staged) {
          if (!(f in s.index) && !(f in head)) return { state: prev, out: [`error: pathspec '${f}' did not match any file(s) known to git`] };
          if (!same(s.index[f], head[f])) s.done.unstaged = true;
          if (f in head) s.index[f] = head[f];
          else delete s.index[f];
        } else {
          if (!(f in s.index)) {
            if (files.includes('.')) continue;
            return { state: prev, out: [`error: pathspec '${f}' did not match any file(s) known to git`] };
          }
          if (!same(s.work[f], s.index[f])) s.done.restored = true;
          s.work[f] = s.index[f];
        }
      }
      return { state: s, out };
    }
    default:
      return { state: prev, out: [`git: '${sub}' is not a git command in this lab. Type help to see the ones you can use.`] };
  }
}

/** Runs several lines one after another (for examples and tests). */
export function runAll(s, lines) {
  const out = [];
  for (const l of lines) {
    const r = run(s, l);
    s = r.state;
    out.push(...r.out);
  }
  return { state: s, out };
}

/** The challenges: [title, hint, check(state)]. */
export const CHALLENGES = [
  ['Start a repository and make your first commit', 'git init, then git add main.py, then git commit -m "First version"', (s) => s.order.length >= 1],
  ['Change main.py and commit again', 'Edit main.py (or echo "print(2)" >> main.py), git add main.py, git commit -m "…"', (s) => Object.values(s.commits).some((c) => c.parents.length === 1 && c.lane === 'main')],
  ['Make a branch called feature and commit on it', 'git switch -c feature, change a file, add and commit', (s) => !!s.branches.feature && !ancestors(s, s.branches.main ?? null).has(s.branches.feature)],
  ['Bring feature into main with a fast-forward merge', 'git switch main, then git merge feature (with no new commits on main)', (s) => !!s.done.ff],
  ['Make a merge commit', 'Commit on main AND on another branch, then merge: the new commit has two parents', (s) => Object.values(s.commits).some((c) => c.parents.length === 2)],
  ['Fix a merge conflict', 'Change the same line on two branches, merge, edit the file to keep the right lines, git add it and git commit', (s) => !!s.done.resolved],
  ['Throw away a change with git restore', 'Change a committed file, then git restore <file> to put it back', (s) => !!s.done.restored],
  ['Take a file back out of the staging area', 'Change a file, git add it, then git restore --staged <file> (the change stays in the folder)', (s) => !!s.done.unstaged],
  ['Tidy up: delete a branch once it is merged', 'Merge a branch into main, then git branch -d <name>', (s) => !!s.done.deleted],
  ['Merge two different branches into main', 'Make two branches, commit on each and on main, then merge both: two merge commits', (s) => Object.values(s.commits).filter((c) => c.parents.length === 2).length >= 2],
];

/** A ready-made repository where merging feature into main gives a conflict. */
export function conflictExample() {
  return runAll(newRepo({ 'main.py': 'name = "Ana"\nprint("Hello", name)\n' }), [
    'git init',
    'git add .',
    'git commit -m "Say hello"',
    'git switch -c feature',
    'echo "name = \\"Bo\\"" > main.py',
    'echo "print(\\"Hi there\\", name)" >> main.py',
    'git commit -am "Friendlier greeting"',
    'git switch main',
    'echo "name = \\"Chai\\"" > main.py',
    'echo "print(\\"Hello\\", name)" >> main.py',
    'git commit -am "Change the name"',
  ]).state;
}
