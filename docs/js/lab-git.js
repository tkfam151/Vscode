// 🌿 Git lab: a pretend terminal where students type real Git commands and watch what each one
// does: files move from the folder to the staging area to a commit, and branches and merges grow
// as a drawing. Challenges cover commits, branches, fast-forward and merge commits, conflicts and
// restore. Nothing leaves the browser; the repository is kept on this device so a refresh keeps it.
import { h } from './assignments.js';
import { panel, best, svg } from './labs.js';
import { newRepo, run, status, headId, treeOf, CHALLENGES, conflictExample } from './git-sim.js';

const KEY = 'classcode_lab_git_repo';
const load = () => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    return s && s.work && s.commits ? s : null;
  } catch {
    return null;
  }
};
const save = (s) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {}
};

/** The commit graph: one row per branch, oldest commit on the left, labels on the branch tips. */
function graph(s) {
  const ids = s.order;
  if (!ids.length) return h('p', { class: 'muted small git-empty' }, 'No commits yet. Your commits will appear here as dots, joined to the commit they came from.');
  const lanes = s.lanes.length ? s.lanes : ['main'];
  const X = (id) => 30 + ids.indexOf(id) * 64;
  const Y = (id) => 26 + lanes.indexOf(s.commits[id].lane) * 54;
  const W = 60 + ids.length * 64;
  const H = 40 + lanes.length * 54;
  const g = svg('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, class: 'git-graph', role: 'img', 'aria-label': `Commit graph with ${ids.length} commits` });
  lanes.forEach((b, i) => g.append(svg('text', { x: 4, y: 30 + i * 54 - 16, class: 'git-lane' }, b)));
  for (const id of ids)
    for (const p of s.commits[id].parents) {
      const [x1, y1, x2, y2] = [X(p), Y(p), X(id), Y(id)];
      const d = y1 === y2 ? `M${x1} ${y1}L${x2} ${y2}` : `M${x1} ${y1}C${x1 + 36} ${y1} ${x2 - 36} ${y2} ${x2} ${y2}`;
      g.append(svg('path', { d, class: 'git-edge' }));
    }
  const here = headId(s);
  for (const id of ids) {
    const c = s.commits[id];
    g.append(svg('circle', { cx: X(id), cy: Y(id), r: c.parents.length > 1 ? 9 : 7, class: `git-dot${id === here ? ' on' : ''}${c.parents.length > 1 ? ' merge' : ''}` }, svg('title', {}, `${id} ${c.msg}`)));
    g.append(svg('text', { x: X(id), y: Y(id) + 22, class: 'git-id', 'text-anchor': 'middle' }, id));
    const tips = Object.entries(s.branches).filter(([, v]) => v === id).map(([b]) => b);
    tips.forEach((b, k) => g.append(svg('text', { x: X(id), y: Y(id) - 13 - k * 13, class: `git-tip${b === s.head ? ' head' : ''}`, 'text-anchor': 'middle' }, b === s.head ? `HEAD → ${b}` : b)));
  }
  return h('div', { class: 'git-graph-box' }, g);
}

export function lab() {
  let s = load() || newRepo();
  let undo = [];
  let open = null; // the file being edited
  const doneC = new Set(JSON.parse(localStorage.getItem(`${KEY}_done`) || '[]'));
  const history = [];
  let hi = 0;

  const term = h('pre', { class: 'git-term mono', 'aria-live': 'polite' });
  const say = (lines, cls) => {
    for (const l of lines) term.append(h('div', { class: cls || (/^(fatal|error|CONFLICT)/.test(l) ? 'git-bad' : /^\+/.test(l) ? 'git-add' : /^-/.test(l) ? 'git-del' : '') }, l || ' '));
    term.scrollTop = term.scrollHeight;
  };
  const input = h('input', { class: 'mono git-in', placeholder: 'Type a command, like git status', 'aria-label': 'Command', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off' });
  const areas = h('div', { class: 'git-areas' });
  const pic = h('div', {});
  const editor = h('div', {});
  const clist = h('ol', { class: 'git-challenges' });

  const exec = (line) => {
    say([`$ ${line}`], 'git-cmd');
    const r = run(s, line);
    if (r.clear) term.replaceChildren();
    if (r.state !== s) undo = [...undo.slice(-30), s];
    s = r.state;
    say(r.out);
    draw();
  };
  input.onkeydown = (e) => {
    if (e.key === 'Enter' && input.value.trim()) {
      history.push(input.value);
      hi = history.length;
      exec(input.value);
      input.value = '';
    } else if (e.key === 'ArrowUp' && hi > 0) input.value = history[--hi];
    else if (e.key === 'ArrowDown') input.value = history[++hi] ?? ((hi = history.length), '');
    else return;
    e.preventDefault();
  };
  const chip = (cmd, label = cmd) =>
    h('button', {
      type: 'button',
      class: 'chip mono',
      onclick: () => {
        if (cmd.endsWith('"')) {
          input.value = cmd;
          input.focus();
          input.setSelectionRange(cmd.length - 1, cmd.length - 1);
        } else exec(cmd);
      },
    }, label);

  const fileList = (title, help, rows) =>
    h('div', { class: 'git-area' }, h('h4', {}, title), h('p', { class: 'muted small' }, help), rows.length ? h('ul', {}, rows) : h('p', { class: 'muted small' }, '(empty)'));

  const draw = () => {
    save(s);
    const st = status(s);
    const head = treeOf(s, headId(s));
    const tag = (f) => (st.conflicts.includes(f) ? ['conflict', 'bad'] : st.untracked.includes(f) ? ['new', 'new'] : st.unstaged.some(([x]) => x === f) ? ['changed', 'chg'] : null);
    const stagedTag = Object.fromEntries(st.staged);
    areas.replaceChildren(
      fileList('📁 Your folder', 'The files you edit. Click one to change it.', Object.keys(s.work).sort().map((f) => {
        const t = tag(f);
        return h('li', {}, h('button', { type: 'button', class: `linkish mono${open === f ? ' on' : ''}`, onclick: () => ((open = open === f ? null : f), draw()) }, f), t ? h('span', { class: `git-badge ${t[1]}` }, t[0]) : '');
      })),
      fileList('📦 Staging area', s.inited ? 'What the next commit will save (git add puts files here).' : 'Type git init to start.', st.staged.map(([f, k]) => h('li', {}, h('span', { class: 'mono' }, f), h('span', { class: 'git-badge stg' }, k)))),
      fileList(`🗄 Last commit on ${s.head}`, headId(s) ? `${headId(s)}: ${s.commits[headId(s)].msg}` : 'Nothing committed yet.', Object.keys(head).sort().map((f) => h('li', { class: 'mono' }, f))),
    );
    pic.replaceChildren(graph(s));
    if (open && !(open in s.work)) open = null;
    if (open) {
      const ta = h('textarea', { class: 'mono', rows: Math.min(12, Math.max(4, s.work[open].split('\n').length + 1)), spellcheck: 'false', 'aria-label': `Edit ${open}` }, s.work[open]);
      editor.replaceChildren(
        h('div', { class: 'git-edit' }, h('b', { class: 'mono' }, open), ta,
          h('div', { class: 'row' },
            h('button', { type: 'button', class: 'btn primary small', onclick: () => ((undo = [...undo.slice(-30), s]), (s = { ...s, work: { ...s.work, [open]: ta.value } }), (open = null), say(['(saved to your folder: now try git status)'], 'muted'), draw()) }, 'Save to folder'),
            h('button', { type: 'button', class: 'btn small', onclick: () => ((open = null), draw()) }, 'Close'),
          ),
          st.conflicts.includes(open) ? h('p', { class: 'small' }, 'Keep the lines you want and delete the <<<<<<<, ======= and >>>>>>> lines, save, then git add and git commit.') : ''),
      );
    } else editor.replaceChildren();
    CHALLENGES.forEach(([, , ok], i) => ok(s) && doneC.add(i));
    try {
      localStorage.setItem(`${KEY}_done`, JSON.stringify([...doneC]));
    } catch {}
    best('git', doneC.size);
    clist.replaceChildren(...CHALLENGES.map(([title, hint], i) => h('li', { class: doneC.has(i) ? 'done' : '' }, doneC.has(i) ? '✅ ' : '⬜ ', title, h('details', { class: 'small' }, h('summary', {}, 'Hint'), h('code', {}, hint)))), h('p', { class: 'small muted' }, `${doneC.size} of ${CHALLENGES.length} done`));
  };

  const reset = (next, note) => {
    undo = [...undo.slice(-30), s];
    s = next;
    open = null;
    term.replaceChildren();
    say([note], 'muted');
    draw();
  };
  say(['Welcome! This is a pretend terminal: type real Git commands. Start with git init. Type help for the list.'], 'muted');
  draw();

  return h(
    'div',
    {},
    panel(
      '🌿 Git playground',
      h('div', { class: 'row git-tools' },
        h('button', { type: 'button', class: 'btn small', onclick: () => undo.length && ((s = undo.pop()), (open = null), say(['(undone)'], 'muted'), draw()) }, '↩ Undo'),
        h('button', { type: 'button', class: 'btn small', onclick: () => reset(newRepo(), 'A fresh folder with main.py. Type git init to start.') }, '🔄 Start again'),
        h('button', { type: 'button', class: 'btn small', onclick: () => reset(conflictExample(), 'Example: main and feature both changed the same lines of main.py. Try git merge feature.') }, '🎬 Conflict example'),
      ),
      pic,
      areas,
      editor,
      term,
      input,
      h('div', { class: 'row git-chips' }, chip('git status'), chip('git add .'), chip('git commit -m ""', 'git commit -m "…"'), chip('git log --oneline'), chip('git diff'), chip('git branch')),
    ),
    panel('🎯 Challenges', clist),
    panel(
      '📖 How Git saves your work',
      h('p', { class: 'small' }, h('b', {}, 'Folder → staging area → commit. '), 'You change files in your folder. ', h('code', {}, 'git add'), ' picks which changes go in the next save. ', h('code', {}, 'git commit'), ' saves them for good, with a message and an id.'),
      h('p', { class: 'small' }, h('b', {}, 'Branches '), 'are names that point at a commit. New commits move the branch you are on (', h('code', {}, 'HEAD'), '). ', h('code', {}, 'git merge'), ' joins another branch into yours: a fast-forward just moves the name; otherwise a merge commit with two parents is made.'),
      h('p', { class: 'small' }, h('b', {}, 'A conflict '), 'happens when both branches changed the same lines. Git puts both versions in the file between ', h('code', {}, '<<<<<<<'), ' and ', h('code', {}, '>>>>>>>'), '. You choose, then add and commit.'),
    ),
  );
}
