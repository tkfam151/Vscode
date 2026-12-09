// 🔒 Hidden checks: the expected answers stay on the server. Students run their
// program on the hidden inputs, the server says which passed and what kind of
// difference there was, and the student gets a guiding question, never the answer.
// Also the class leaderboard for an assignment's hidden checks.

const el = (tag, attrs = {}, ...children) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v == null) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) e.append(c);
  return e;
};

const show = (input) => {
  const t = String(input ?? '').replace(/\n$/, '');
  return t ? (t.includes('\n') ? `these inputs (one per line): ${t.split('\n').join(', ')}` : `the input ${t}`) : 'no input';
};

/** A question that points the student at the problem without giving the answer. */
export function guideHint({ why, input }) {
  const t = String(input ?? '').trim();
  const nums = (t.match(/-?\d+(\.\d+)?/g) || []).map(Number);
  const edge =
    t === ''
      ? 'What should your program do when nothing is typed?'
      : nums.includes(0)
        ? 'What happens in your code when the number is 0?'
        : nums.some((n) => n < 0)
          ? 'What happens in your code when a number is negative?'
          : nums.some((n) => Math.abs(n) >= 1000)
            ? 'Does your code still work for a really big number?'
            : nums.length > 1 && new Set(nums).size < nums.length
              ? 'What if two of the numbers are the same?'
              : nums.length === 1 && nums[0] === 1
                ? 'What about the smallest case, 1? Does a loop run the right number of times?'
                : '';
  switch (why) {
    case 'nothing':
      return `Your program printed nothing with ${show(input)}. Does it reach your print line? Is the print inside an if or a loop that never runs?`;
    case 'case':
      return 'So close! The answer is right, but capital letters are different. Check the exact wording in the instructions.';
    case 'space':
      return 'Nearly there! The words are right, but the spaces or blank lines are different. Check commas and spaces in what you print.';
    case 'extra':
      return `The right answer is in there, but your program printed something extra with ${show(input)}. Are you printing a message, a debug line, or text inside input("...")?`;
    case 'missing':
      return `The start is right, but some output is missing with ${show(input)}. Does a loop stop too early, or the program end before printing everything?`;
    case 'lines':
      return `It printed a different number of lines with ${show(input)}. How many times does your loop run? Try it by hand. ${edge}`.trim();
    default:
      return `Run your program yourself with ${show(input)} and work out on paper what it should print. Which line gives a different answer? ${edge}`.trim();
  }
}

const ago = (iso) => {
  const s = Math.max(0, (Date.now() - Date.parse(iso)) / 1000);
  return s < 60 ? 'just now' : s < 3600 ? `${Math.round(s / 60)} min ago` : new Date(iso).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' });
};

/** The leaderboard: most hidden checks passed, then who got there first. */
export function boardTable(rows) {
  if (!rows.length) return el('p', { class: 'muted small' }, 'Nobody has tried the hidden checks yet.');
  const medal = ['🥇', '🥈', '🥉'];
  return el(
    'table',
    { class: 'board-table' },
    el('thead', {}, el('tr', {}, el('th', {}, '#'), el('th', {}, 'Name'), el('th', {}, 'Passed'), el('th', {}, 'Tries'), el('th', {}, 'When'))),
    el(
      'tbody',
      {},
      ...rows.map((r, i) =>
        el(
          'tr',
          { class: r.me ? 'me' : '' },
          el('td', {}, medal[i] || String(i + 1)),
          el('td', {}, r.name),
          el('td', {}, el('span', { class: `pill ${r.passed === r.total ? 'on' : 'wait'}` }, `${r.passed}/${r.total}`)),
          el('td', {}, String(r.tries)),
          el('td', { class: 'muted small' }, ago(r.at)),
        ),
      ),
    ),
  );
}

/**
 * The student's hidden-checks box in the workspace's Work tab.
 * run(list) runs the program on each { id, input } and returns [{ id, printed }].
 */
export function hiddenChecksBox({ backend, a, hidden, run, onResult }) {
  const out = el('div', { class: 'hidden-out', role: 'status' });
  const boardBox = el('div', { class: 'board-box', hidden: true });
  const btn = el('button', { class: 'btn small primary', type: 'button', title: 'Run your program on checks your teacher keeps secret. You see which pass, not the answers.' }, `🔒 Hidden checks (${hidden.length})`);
  btn.onclick = async () => {
    btn.disabled = true;
    out.replaceChildren(el('p', { class: 'small muted' }, 'Running your program on the hidden checks…'));
    try {
      const printed = await run(hidden);
      const outputs = Object.fromEntries(printed.map((p) => [p.id, p.printed]));
      const r = await backend.checkHidden(a.id, outputs);
      onResult?.(r);
      const fails = r.results.filter((x) => !x.pass);
      out.replaceChildren(
        el('p', { class: `hidden-score ${r.passed === r.total ? 'all' : ''}` }, r.passed === r.total ? `🎉 All ${r.total} hidden checks passed!` : `${r.passed} of ${r.total} hidden checks passed.`),
        ...fails.slice(0, 3).map((x) => el('div', { class: 'hidden-hint' }, el('strong', {}, `❌ ${x.name}`), el('p', { class: 'small' }, `🤔 ${guideHint(x)}`))),
        fails.length > 3 ? el('p', { class: 'muted small' }, `…and ${fails.length - 3} more. Fix these first.`) : '',
      );
      if (!boardBox.hidden) loadBoard();
    } catch (e) {
      out.replaceChildren(el('p', { class: 'small error' }, e.message));
    }
    btn.disabled = false;
  };
  const loadBoard = async () => {
    boardBox.replaceChildren(el('p', { class: 'muted small' }, 'Loading…'));
    try {
      boardBox.replaceChildren(el('strong', { class: 'small' }, '🏆 Class leaderboard'), boardTable(await backend.challengeBoard(a.id)));
    } catch (e) {
      boardBox.replaceChildren(el('p', { class: 'small error' }, e.message));
    }
  };
  const boardBtn = a.settings?.board && el('button', { class: 'btn small', type: 'button', onclick: () => ((boardBox.hidden = !boardBox.hidden), !boardBox.hidden && loadBoard()) }, '🏆 Leaderboard');
  return el('div', { class: 'hidden-box' }, el('div', { class: 'row' }, btn, boardBtn || ''), out, boardBox);
}
