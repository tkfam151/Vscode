// 🪜 Step checkpoints: the teacher breaks a task into steps, each with a check
// (typed input and what it should print). Students' workspaces check the steps
// after each run, and the teacher sees a live grid of who has reached which step.

const norm = (s) => String(s ?? '').replace(/\r/g, '').split('\n').map((l) => l.replace(/\s+$/, '')).join('\n').replace(/^\n+|\n+$/g, '');

/** Does this step pass, given what the program printed? */
export const stepPasses = (step, output, status) => {
  if (status !== 0) return false;
  const want = norm(step.expected);
  return step.match === 'contains' ? norm(output).includes(want) : norm(output) === want;
};

/** Steps as saved: at most 8, each with a name and a check. */
export function cleanSteps(list) {
  return (Array.isArray(list) ? list : [])
    .map((s, i) => ({ id: String(s.id || `s${i + 1}`).slice(0, 20), name: String(s.name || '').trim().slice(0, 80), input: String(s.input || '').slice(0, 1000), expected: String(s.expected || '').slice(0, 2000), match: s.match === 'contains' ? 'contains' : 'exact' }))
    .filter((s) => s.name && s.expected.trim())
    .slice(0, 8);
}

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e[k] = v;
    else if (k === 'class') e.className = v;
    else if (k === 'value' || k === 'checked' || k === 'disabled') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) e.append(c.nodeType ? c : String(c));
  return e;
}

/** The teacher's card (Live lesson tab): write the steps, show them, and watch who has done each one. */
export function stepsCard({ backend, classId, channel }) {
  let steps = [];
  let draft = [];
  let people = [];
  const msg = el('p', { class: 'small', role: 'status' });
  const grid = el('div', { class: 'steps-grid' });
  const editBox = el('div', { class: 'steps-edit' });
  const edit = el('details', { class: 'steps-details' }, el('summary', {}, '✏️ Write the steps'), editBox);
  const drawEdit = () =>
    editBox.replaceChildren(
      el('p', { class: 'muted small' }, 'Each step has a check: what the program prints (with any typed input). Students’ workspaces tick a step when their code passes it.'),
      ...draft.map((s, i) =>
        el(
          'div',
          { class: 'step-row' },
          el('strong', {}, `${i + 1}.`),
          el('input', { value: s.name, placeholder: 'e.g. Ask for the name', 'aria-label': `Step ${i + 1} name`, maxlength: 80, oninput: (e) => (s.name = e.target.value) }),
          el('textarea', { rows: 1, class: 'code-input', value: s.input, placeholder: 'Typed input (optional)', 'aria-label': `Step ${i + 1} input`, oninput: (e) => (s.input = e.target.value) }),
          el('textarea', { rows: 1, class: 'code-input', value: s.expected, placeholder: 'It prints…', 'aria-label': `Step ${i + 1} output`, oninput: (e) => (s.expected = e.target.value) }),
          el('select', { 'aria-label': `Step ${i + 1} match`, onchange: (e) => (s.match = e.target.value) }, el('option', { value: 'contains', selected: s.match !== 'exact' }, 'contains'), el('option', { value: 'exact', selected: s.match === 'exact' }, 'exactly')),
          el('button', { type: 'button', class: 'icon', title: 'Remove step', onclick: () => (draft.splice(i, 1), drawEdit()) }, '✕'),
        ),
      ),
      el(
        'div',
        { class: 'row' },
        draft.length < 8 && el('button', { type: 'button', class: 'btn small', onclick: () => (draft.push({ id: `s${Date.now().toString(36)}`, name: '', input: '', expected: '', match: 'contains' }), drawEdit()) }, '＋ Step'),
        el('button', { type: 'button', class: 'btn small primary', onclick: () => save(cleanSteps(draft)) }, '📣 Show to students'),
        steps.length > 0 && el('button', { type: 'button', class: 'btn small', onclick: () => confirm('Take the steps off students’ screens?') && save([]) }, 'Clear'),
      ),
    );
  const save = async (list) => {
    msg.className = 'small';
    try {
      const st = await backend.setClassState(classId, { steps: list });
      channel?.send('state', st);
      steps = st?.steps || list;
      draft = steps.map((s) => ({ ...s }));
      msg.textContent = list.length ? `✓ ${list.length} step${list.length === 1 ? '' : 's'} on students’ screens.` : '✓ Steps cleared.';
      edit.open = !list.length;
      drawEdit();
      drawGrid();
    } catch (e) {
      msg.className = 'error small';
      msg.textContent = e.message;
    }
  };
  const drawGrid = () => {
    if (!steps.length) return grid.replaceChildren(el('p', { class: 'muted small' }, 'No steps on students’ screens.'));
    const rows = people.filter((p) => p.who).sort((a, b) => (b.steps?.length || 0) - (a.steps?.length || 0) || a.who.localeCompare(b.who));
    const count = (id) => rows.filter((p) => p.steps?.includes(id)).length;
    grid.replaceChildren(
      el(
        'table',
        { class: 'steps-table' },
        el('thead', {}, el('tr', {}, el('th', {}, `${rows.length} online`), ...steps.map((s, i) => el('th', { title: s.name }, `${i + 1}. ${s.name}`, el('div', { class: 'muted small' }, `${count(s.id)} ✓`))))),
        el('tbody', {}, rows.length ? rows.map((p) => el('tr', {}, el('td', {}, p.who), ...steps.map((s) => el('td', { class: p.steps?.includes(s.id) ? 'step-done' : 'step-todo' }, p.steps?.includes(s.id) ? '✅' : '⬜')))) : el('tr', {}, el('td', { colspan: steps.length + 1, class: 'muted small' }, 'Students show up here when their workspace is open.'))),
      ),
    );
  };
  const live = backend.channel(`class:${classId}`);
  live.ready.then(() => live.onPresence((states) => ((people = states.filter((s) => s.workspaceId)), drawGrid()))).catch(() => {});
  backend
    .classState(classId)
    .then((st) => {
      steps = st?.steps || [];
      draft = steps.length ? steps.map((s) => ({ ...s })) : [{ id: 's1', name: '', input: '', expected: '', match: 'contains' }];
      edit.open = !steps.length;
      drawEdit();
      drawGrid();
    })
    .catch(() => {});
  const box = el('div', { class: 'card steps-card', 'data-feature': 'steps' }, el('h3', {}, '🪜 Step checkpoints'), edit, msg, grid);
  let seen = false;
  const t = setInterval(() => {
    if (box.isConnected) seen = true;
    else if (seen) {
      clearInterval(t);
      live.close();
    }
  }, 3000);
  return box;
}

/** The student's bar of steps in the workspace. check() runs them; onDone(ids) after each check. */
export function stepsBar({ run, onDone, storageKey }) {
  let steps = [];
  let done = new Set();
  try {
    done = new Set(JSON.parse(localStorage.getItem(storageKey) || '[]'));
  } catch {}
  let busy = false;
  const bar = el('div', { class: 'steps-bar', role: 'status', hidden: true });
  const draw = (note = '') => {
    bar.hidden = !steps.length;
    const first = steps.findIndex((s) => !done.has(s.id));
    bar.replaceChildren(
      el('b', {}, '🪜 Steps:'),
      ...steps.map((s, i) => el('span', { class: `step-chip${done.has(s.id) ? ' done' : i === first ? ' next' : ''}`, title: `${s.name}\nShould print${s.match === 'contains' ? ' (somewhere)' : ''}: ${s.expected}${s.input ? `\nTyped input: ${s.input}` : ''}` }, `${done.has(s.id) ? '✅' : '⬜'} ${i + 1}. ${s.name}`)),
      el('button', { type: 'button', class: 'btn small', disabled: busy, onclick: () => check() }, busy ? 'Checking…' : '▶ Check'),
      note && el('span', { class: 'muted small' }, note),
    );
  };
  const check = async () => {
    if (busy || !steps.length) return;
    busy = true;
    draw();
    let note = '';
    try {
      for (const s of steps) {
        if (done.has(s.id)) continue;
        const r = await run(s.input);
        if (!r) {
          note = 'Open your .py file first.';
          break;
        }
        if (!stepPasses(s, r.output, r.status)) break;
        done.add(s.id);
      }
      try {
        localStorage.setItem(storageKey, JSON.stringify([...done]));
      } catch {}
      onDone([...done].filter((id) => steps.some((s) => s.id === id)));
      if (!note) note = steps.every((s) => done.has(s.id)) ? '🎉 All steps done!' : '';
    } finally {
      busy = false;
      draw(note);
    }
  };
  return {
    el: bar,
    check,
    set(list) {
      const before = JSON.stringify(steps);
      steps = Array.isArray(list) ? list : [];
      if (JSON.stringify(steps) !== before) {
        // a step whose check changed has to pass again
        const ids = new Set(steps.map((s) => s.id));
        done = new Set([...done].filter((id) => ids.has(id)));
        draw();
        onDone([...done]);
      }
    },
    has: () => steps.length > 0,
  };
}
