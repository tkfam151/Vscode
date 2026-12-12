// The Git lab's pretend Git (docs/js/git-sim.js) behaves like real Git for the commands it teaches.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newRepo, run, runAll, status, headId, ancestors, words, diffLines, conflictExample, CHALLENGES } from '../docs/js/git-sim.js';

const go = (lines, s = newRepo()) => runAll(s, lines);
const passed = (s) => CHALLENGES.map(([, , ok]) => ok(s));

test('git lab: init, add, commit, status and log', () => {
  let { state: s, out } = go(['git status']);
  assert.match(out[0], /not a git repository/);
  ({ state: s, out } = go(['git init', 'git status'], s));
  assert.ok(out.some((l) => l.includes('No commits yet')));
  assert.deepEqual(status(s).untracked, ['main.py']);
  ({ state: s, out } = go(['git commit -m "nothing yet"'], s));
  assert.equal(s.order.length, 0);
  ({ state: s, out } = go(['git add main.py', 'git commit -m "First version"'], s));
  assert.match(out.at(-2), /^\[main \(root-commit\) [0-9a-f]{7}\] First version$/);
  assert.equal(s.order.length, 1);
  ({ out } = go(['git status'], s));
  assert.ok(out.includes('nothing to commit, working tree clean'));
  ({ state: s, out } = go(['echo "print(2)" >> main.py', 'git status'], s));
  assert.ok(out.some((l) => /modified:\s+main\.py/.test(l)));
  ({ state: s, out } = go(['git diff'], s));
  assert.ok(out.includes('+print(2)'));
  ({ state: s } = go(['git commit -am "Print two"'], s));
  ({ out } = go(['git log --oneline'], s));
  assert.equal(out.length, 2);
  assert.match(out[0], /\(HEAD -> main\) Print two$/);
  assert.deepEqual(passed(s).slice(0, 2), [true, true]);
});

test('git lab: the original state is never changed (so the page can undo)', () => {
  const s = go(['git init', 'git add .']).state;
  const before = JSON.stringify(s);
  run(s, 'git commit -m "x"');
  run(s, 'echo hi > a.txt');
  assert.equal(JSON.stringify(s), before);
});

test('git lab: branches, switching and a fast-forward merge', () => {
  let { state: s, out } = go(['git init', 'git add .', 'git commit -m "one"', 'git switch -c feature', 'touch notes.txt', 'git add notes.txt', 'git commit -m "notes"']);
  assert.equal(s.head, 'feature');
  assert.ok(passed(s)[2], 'commit on a branch');
  ({ state: s, out } = go(['git switch main'], s));
  assert.ok(!('notes.txt' in s.work), 'switching takes the branch files away');
  ({ state: s, out } = go(['git merge feature'], s));
  assert.ok(out.includes('Fast-forward'));
  assert.equal(s.branches.main, s.branches.feature);
  assert.ok('notes.txt' in s.work);
  assert.ok(passed(s)[3]);
  ({ out } = go(['git merge feature'], s));
  assert.deepEqual(out, ['Already up to date.']);
  ({ out } = go(['git branch'], s));
  assert.deepEqual(out, ['  feature', '* main']);
});

test('git lab: switching with uncommitted changes is refused, restore puts a file back', () => {
  let { state: s, out } = go(['git init', 'git add .', 'git commit -m "one"', 'git branch other', 'echo "oops" > main.py', 'git switch other']);
  assert.equal(s.head, 'main');
  assert.match(out.at(-2), /would be overwritten/);
  ({ state: s } = go(['git restore main.py'], s));
  assert.equal(s.work['main.py'], 'print("Hello")\n');
  assert.ok(passed(s)[6]);
  ({ state: s } = go(['echo x > main.py', 'git add main.py', 'git restore --staged main.py'], s));
  assert.deepEqual(status(s).staged, []);
  assert.deepEqual(status(s).unstaged, [['main.py', 'modified']]);
});

test('git lab: a merge commit when both branches moved on different files', () => {
  const { state: s, out } = go(['git init', 'git add .', 'git commit -m "one"', 'git switch -c feature', 'touch a.txt', 'git add a.txt', 'git commit -m "a"', 'git switch main', 'touch b.txt', 'git add b.txt', 'git commit -m "b"', 'git merge feature']);
  assert.match(out.at(-1), /Merge made/);
  const m = s.commits[headId(s)];
  assert.equal(m.parents.length, 2);
  assert.ok('a.txt' in m.tree && 'b.txt' in m.tree);
  assert.ok(ancestors(s, headId(s)).has(s.branches.feature));
  assert.ok(passed(s)[4]);
});

test('git lab: a merge conflict is shown with markers and fixed by add and commit', () => {
  let s = conflictExample();
  let out;
  ({ state: s, out } = go(['git merge feature'], s));
  assert.ok(out.includes('CONFLICT (content): Merge conflict in main.py'));
  assert.match(s.work['main.py'], /^<<<<<<< HEAD\nname = "Chai"\n[\s\S]*=======\nname = "Bo"\n[\s\S]*>>>>>>> feature\n$/);
  assert.deepEqual(status(s).conflicts, ['main.py']);
  ({ out } = go(['git commit -m "done"'], s));
  assert.match(out[0], /unmerged files/);
  ({ out } = go(['git switch feature'], s));
  assert.match(out[0], /middle of a merge/);
  const aborted = go(['git merge --abort'], s).state;
  assert.equal(aborted.merging, null);
  assert.equal(aborted.work['main.py'], 'name = "Chai"\nprint("Hello", name)\n');
  ({ state: s } = go(['echo "name = \\"Bo\\"" > main.py', 'echo "print(\\"Hello\\", name)" >> main.py', 'git add main.py', 'git commit'], s));
  assert.equal(s.merging, null);
  assert.equal(s.commits[headId(s)].parents.length, 2);
  assert.equal(s.commits[headId(s)].msg, "Merge branch 'feature'");
  assert.ok(passed(s)[5]);
});

test('git lab: words, diffs and helpful errors', () => {
  assert.deepEqual(words('git commit -m "Fix the \\"big\\" bug"'), ['git', 'commit', '-m', 'Fix the "big" bug']);
  assert.deepEqual(diffLines('a\nb\nc\n', 'a\nB\nc\nd\n'), [[' ', 'a'], ['-', 'b'], ['+', 'B'], [' ', 'c'], ['+', 'd']]);
  const s = go(['git init']).state;
  assert.match(run(s, 'git push').out[0], /not a git command in this lab/);
  assert.match(run(s, 'git branch x').out[0], /Make a commit first/);
  assert.match(run(s, 'python main.py').out[0], /command not found/);
  assert.match(run(s, 'git switch nowhere').out[0], /invalid reference/);
});

test('more challenges: unstage, delete a merged branch, two merges', () => {
  let s = runAll(newRepo({ 'main.py': 'print(1)\n' }), ['git init', 'git add .', 'git commit -m "one"', 'echo "print(2)" >> main.py', 'git add main.py', 'git restore --staged main.py']).state;
  assert.ok(passed(s)[7]);
  assert.match(s.work['main.py'], /print\(2\)/);
  s = runAll(s, ['git restore main.py', 'git switch -c a', 'echo "x" > a.txt', 'git add .', 'git commit -m "a"', 'git switch main', 'echo "y" > m.txt', 'git add .', 'git commit -m "m"', 'git merge a', 'git branch -d a']).state;
  assert.ok(passed(s)[8]);
  assert.ok(!passed(s)[9]);
  s = runAll(s, ['git switch -c b', 'echo "z" > b.txt', 'git add .', 'git commit -m "b"', 'git switch main', 'echo "w" > w.txt', 'git add .', 'git commit -m "w"', 'git merge b']).state;
  assert.ok(passed(s)[9]);
});
