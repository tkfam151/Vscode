// 🔐 Escape rooms and 🐛 bug bounties for a class.
//   Escape room: a chain of clues; each right answer unlocks the next (checked on the server).
//   Bug bounty: the teacher shares code with planted bugs; students click a line and say
//   what is wrong. Each real bug found scores a point; 10 wrong guesses at most.
// Teachers write them and see who got how far (and every bug explanation).

import { h } from './assignments.js';
import { press } from './keys.js';

const errorBox = () => h('p', { class: 'error', role: 'alert', hidden: true });
const showError = (box, e) => {
  box.textContent = e.message;
  box.hidden = false;
};

const KIND = {
  escape: { icon: '🔐', name: 'Escape rooms', one: 'escape room' },
  bugs: { icon: '🐛', name: 'Bug bounties', one: 'bug bounty' },
};
const lines = (code) => String(code || '').replace(/\r/g, '').split('\n');

export function puzzlesView({ backend, page, classId, kind, me }) {
  const K = KIND[kind];
  const err = errorBox();
  const body = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  const teacher = me.role !== 'student';
  const load = async () => {
    try {
      const all = (await backend.classPuzzles(classId)).filter((x) => x.kind === kind);
      body.replaceChildren(
        teacher ? h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'button', onclick: () => body.replaceChildren(editor(null)) }, `＋ New ${K.one}`)) : '',
        ...(all.length ? all.map((x) => (teacher ? teacherCard(x) : kind === 'escape' ? escapeCard(x) : bugsCard(x))) : [h('p', { class: 'muted' }, teacher ? `No ${K.name.toLowerCase()} yet.` : `Nothing here yet. Your teacher will add ${K.name.toLowerCase()}.`)]),
      );
    } catch (e) {
      showError(err, e);
    }
  };

  // ------------------------------------------------------------- teacher --
  const teacherCard = (x) => {
    const board = h('div', {});
    return h(
      'div',
      { class: 'card puzzle-card' },
      h('div', { class: 'row spread' }, h('h3', {}, `${K.icon} ${x.title}`), h('span', { class: `pill ${x.published ? 'on' : ''}` }, x.published ? 'Students can see it' : 'Draft')),
      h('p', { class: 'muted small' }, kind === 'escape' ? `${x.total} lock${x.total === 1 ? '' : 's'}` : `${x.total} planted bug${x.total === 1 ? '' : 's'} in ${lines(x.body.code).length} lines`),
      h(
        'div',
        { class: 'row' },
        h('button', { class: 'btn small', type: 'button', onclick: () => body.replaceChildren(editor(x)) }, '✏️ Edit'),
        h('button', { class: 'btn small', type: 'button', onclick: () => showBoard(x, board) }, '📊 Who got how far'),
        h('button', { class: 'btn small ghost', type: 'button', onclick: async () => confirm(`Delete "${x.title}" and everyone's progress?`) && (await backend.deletePuzzle(x.id), load()) }, '🗑 Delete'),
      ),
      board,
    );
  };
  const showBoard = async (x, box) => {
    box.replaceChildren(h('p', { class: 'muted small' }, 'Loading…'));
    try {
      const rows = await backend.puzzleBoard(x.id);
      if (!rows.length) return box.replaceChildren(h('p', { class: 'muted small' }, 'Nobody has started yet.'));
      box.replaceChildren(
        h('table', { class: 'race-table' },
          h('tr', {}, h('th', {}, 'Name'), h('th', {}, kind === 'escape' ? 'Locks open' : 'Bugs found'), h('th', {}, kind === 'escape' ? 'Guesses' : 'Their reports'), h('th', {}, 'Finished')),
          rows.map((r) =>
            h('tr', {},
              h('td', {}, r.name),
              h('td', {}, `${r.solved} / ${x.total}`),
              h('td', { class: 'small' }, kind === 'escape' ? String(r.tries) : (r.finds || []).map((f) => h('div', { class: f.ok ? '' : 'muted' }, `${f.ok ? '✓' : '✗'} line ${f.line}: ${f.why}`))),
              h('td', { class: 'small' }, r.finishedAt ? new Date(r.finishedAt).toLocaleString() : '–'),
            ),
          ),
        ),
      );
    } catch (e) {
      box.replaceChildren(h('p', { class: 'error' }, e.message));
    }
  };

  const editor = (x) => {
    const title = h('input', { value: x?.title || '', maxlength: 120, placeholder: kind === 'escape' ? 'e.g. Escape the Python lab' : 'e.g. Fix the shopping list program', required: true });
    const published = h('input', { type: 'checkbox', checked: x ? x.published : true });
    const msg = h('p', { class: 'small', role: 'status' });
    let getData;
    let fields;
    if (kind === 'escape') {
      const clues = x ? x.body.clues.map((c, i) => ({ text: c.text, hint: c.hint || '', answer: [].concat(x.key[i]).join(' | ') })) : [{ text: '', hint: '', answer: '' }];
      const list = h('div', {});
      const draw = () =>
        list.replaceChildren(
          ...clues.map((c, i) =>
            h('fieldset', { class: 'card puzzle-step' },
              h('legend', {}, `🔒 Lock ${i + 1}`),
              h('label', {}, 'Clue or question', h('textarea', { rows: 3, value: c.text, oninput: (e) => (c.text = e.target.value) })),
              h('div', { class: 'row' },
                h('label', { class: 'inline' }, 'Answer ', h('input', { value: c.answer, placeholder: 'e.g. 42 | forty-two', oninput: (e) => (c.answer = e.target.value) })),
                h('label', { class: 'inline' }, 'Hint ', h('input', { value: c.hint, placeholder: 'optional', oninput: (e) => (c.hint = e.target.value) })),
                clues.length > 1 ? h('button', { class: 'icon', type: 'button', title: 'Remove', onclick: () => (clues.splice(i, 1), draw()) }, '✕') : '',
              ),
            ),
          ),
        );
      draw();
      fields = [list, h('button', { class: 'btn small', type: 'button', onclick: () => (clues.push({ text: '', hint: '', answer: '' }), draw()) }, '＋ Add a lock'), h('p', { class: 'muted small' }, 'Separate answers that all count with |. Capitals and extra spaces don’t matter. The answer can be a code from a program they run, a word hidden in a page, a number…')];
      getData = () => {
        const ok = clues.filter((c) => c.text.trim() || c.answer.trim());
        if (!ok.length || ok.some((c) => !c.text.trim() || !c.answer.trim())) throw new Error('Every lock needs a clue and an answer');
        return { body: { clues: ok.map((c) => ({ text: c.text.trim(), ...(c.hint.trim() ? { hint: c.hint.trim() } : {}) })) }, key: ok.map((c) => c.answer.split('|').map((a) => a.trim()).filter(Boolean)) };
      };
    } else {
      const lang = h('select', {}, h('option', { value: 'python' }, 'Python'), h('option', { value: 'javascript' }, 'JavaScript'), h('option', { value: 'text' }, 'Other'));
      lang.value = x?.body.lang || 'python';
      const code = h('textarea', { class: 'code-input', rows: 12, spellcheck: 'false', value: x?.body.code || '', placeholder: 'Paste the code with the bugs already in it' });
      const bugs = x ? x.key.map((b) => ({ ...b })) : [];
      const list = h('div', {});
      const view = h('pre', { class: 'bug-code teacher' });
      const draw = () => {
        list.replaceChildren(
          ...bugs.map((b, i) =>
            h('div', { class: 'row' },
              h('label', { class: 'inline' }, '🐛 Line ', h('input', { type: 'number', min: 1, value: b.line, class: 'pts', oninput: (e) => ((b.line = Number(e.target.value)), drawCode()) })),
              h('input', { value: b.note || '', placeholder: 'What is wrong (only you see this)', style: 'flex:1', oninput: (e) => (b.note = e.target.value) }),
              h('button', { class: 'icon', type: 'button', title: 'Remove', onclick: () => (bugs.splice(i, 1), draw()) }, '✕'),
            ),
          ),
        );
        drawCode();
      };
      const drawCode = () =>
        view.replaceChildren(
          ...lines(code.value).map((l, i) =>
            h('div', { class: 'bug-line' + (bugs.some((b) => b.line === i + 1) ? ' planted' : ''), title: 'Click to mark this line as a bug', ...press(`p${i}`), onclick: () => (bugs.some((b) => b.line === i + 1) || bugs.push({ line: i + 1, note: '' }), draw()) }, h('span', { class: 'ln' }, String(i + 1)), l || ' '),
          ),
        );
      code.oninput = drawCode;
      draw();
      fields = [h('label', { class: 'inline' }, 'Language ', lang), code, h('p', { class: 'muted small' }, 'Click a line below to mark it as a planted bug, and write what is wrong with it.'), view, list];
      getData = () => {
        const n = lines(code.value).length;
        if (!code.value.trim()) throw new Error('Paste the code');
        const ok = bugs.filter((b) => b.line >= 1 && b.line <= n);
        if (!ok.length) throw new Error('Mark at least one line as a bug');
        return { body: { code: code.value.replace(/\r/g, ''), lang: lang.value }, key: ok.map((b) => ({ line: b.line, note: String(b.note || '').trim() })) };
      };
    }
    return h(
      'form',
      {
        class: 'card puzzle-edit',
        onsubmit: async (e) => {
          e.preventDefault();
          try {
            const d = getData();
            await backend.savePuzzle(classId, { id: x?.id, kind, title: title.value.trim(), published: published.checked, ...d });
            load();
          } catch (ex) {
            msg.textContent = '⚠ ' + ex.message;
          }
        },
      },
      h('h3', {}, x ? `Edit ${K.one}` : `New ${K.one}`),
      h('label', {}, 'Title', title),
      ...fields,
      h('label', { class: 'check' }, published, ' Students can see it'),
      msg,
      h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'submit' }, 'Save'), h('button', { class: 'btn ghost', type: 'button', onclick: load }, 'Cancel')),
    );
  };

  // ------------------------------------------------------------- student --
  const escapeCard = (x) => {
    const mine = x.mine || { solved: 0 };
    const done = mine.solved >= x.total;
    const answer = h('input', { placeholder: 'Your answer', 'aria-label': 'Answer' });
    const msg = h('p', { class: 'small', role: 'status' });
    const clue = x.body.clues[mine.solved];
    const hint = clue?.hint ? h('details', { class: 'small' }, h('summary', {}, '💡 Hint'), clue.hint) : '';
    return h(
      'div',
      { class: 'card puzzle-card escape' },
      h('div', { class: 'row spread' }, h('h3', {}, `🔐 ${x.title}`), h('span', { class: 'locks', 'aria-label': `${mine.solved} of ${x.total} locks open` }, Array.from({ length: x.total }, (_, i) => (i < mine.solved ? '🔓' : '🔒')).join(''))),
      ...x.body.clues.slice(0, mine.solved).map((c, i) => h('p', { class: 'muted small solved' }, `✓ ${i + 1}. ${c.text}`)),
      done
        ? h('p', { class: 'escaped' }, '🎉 You escaped!')
        : h(
            'form',
            {
              onsubmit: async (e) => {
                e.preventDefault();
                if (!answer.value.trim()) return;
                try {
                  const r = await backend.puzzleTry(x.id, answer.value);
                  if (r.ok) load();
                  else {
                    msg.textContent = '✗ Not quite. Try again.';
                    answer.select();
                  }
                } catch (ex) {
                  msg.textContent = '⚠ ' + ex.message;
                }
              },
            },
            h('p', { class: 'clue' }, h('strong', {}, `🔒 Lock ${mine.solved + 1} of ${x.total}: `), clue?.text || ''),
            hint,
            h('div', { class: 'row' }, answer, h('button', { class: 'btn primary', type: 'submit' }, 'Unlock')),
            msg,
          ),
      boardButton(x),
    );
  };

  const bugsCard = (x) => {
    const mine = x.mine || { solved: 0, finds: [] };
    const wrong = (mine.finds || []).filter((f) => !f.ok).length;
    const msg = h('p', { class: 'small', role: 'status' });
    const form = h('div', {});
    const pick = (n) => {
      const why = h('input', { placeholder: 'What is wrong with it?', style: 'flex:1', maxlength: 300 });
      form.replaceChildren(
        h(
          'form',
          {
            class: 'row bug-report',
            onsubmit: async (e) => {
              e.preventDefault();
              try {
                const r = await backend.reportBug(x.id, n, why.value);
                await load();
                document.querySelector(`[data-bugmsg="${x.id}"]`)?.replaceChildren(r.ok ? `✓ Yes! Line ${n} has a bug. ${r.found} of ${r.total} found.` : `✗ Line ${n} isn’t one of the planted bugs.`);
              } catch (ex) {
                msg.textContent = '⚠ ' + ex.message;
              }
            },
          },
          h('strong', {}, `Line ${n}: `),
          why,
          h('button', { class: 'btn primary small', type: 'submit' }, 'Report'),
          h('button', { class: 'btn ghost small', type: 'button', onclick: () => form.replaceChildren() }, 'Cancel'),
        ),
      );
      why.focus();
    };
    const found = new Map((mine.finds || []).map((f) => [f.line, f.ok]));
    const done = mine.solved >= x.total;
    return h(
      'div',
      { class: 'card puzzle-card bugs' },
      h('div', { class: 'row spread' }, h('h3', {}, `🐛 ${x.title}`), h('span', { class: 'pill' }, `${mine.solved} / ${x.total} bugs found`)),
      h('p', { class: 'muted small' }, done ? '🎉 You found every bug!' : `Click a line you think has a bug, then say what is wrong. ${10 - wrong} wrong guess${10 - wrong === 1 ? '' : 'es'} left.`),
      h('p', { class: 'small', 'data-bugmsg': x.id }),
      h(
        'pre',
        { class: 'bug-code' },
        ...lines(x.body.code).map((l, i) =>
          h('div', { class: 'bug-line' + (found.get(i + 1) === true ? ' found' : found.get(i + 1) === false ? ' miss' : ''), ...(found.has(i + 1) || done ? {} : press(`b${i}`)), onclick: () => !done && !found.has(i + 1) && pick(i + 1), title: found.has(i + 1) ? (found.get(i + 1) ? 'Bug found' : 'Not a bug') : 'Report a bug on this line' }, h('span', { class: 'ln' }, String(i + 1)), l || ' '),
        ),
      ),
      form,
      msg,
      boardButton(x),
    );
  };

  const boardButton = (x) => {
    const box = h('div', {});
    return h(
      'div',
      {},
      h(
        'button',
        {
          class: 'btn small',
          type: 'button',
          onclick: async () => {
            try {
              const rows = await backend.puzzleBoard(x.id);
              box.replaceChildren(h('ol', { class: 'puzzle-board small' }, rows.map((r) => h('li', {}, `${r.name}: ${r.solved} / ${x.total}${r.finishedAt ? ' 🎉' : ''}`))));
            } catch (e) {
              box.replaceChildren(h('p', { class: 'error' }, e.message));
            }
          },
        },
        '🏆 Leaderboard',
      ),
      box,
    );
  };

  load();
  return page(h('p', {}, h('a', { href: teacher ? `#/class/${classId}` : '#/' }, '← Back')), h('h2', {}, `${K.icon} ${K.name}`), err, body);
}
