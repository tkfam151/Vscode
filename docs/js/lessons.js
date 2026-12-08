// Step-by-step lessons: the teacher writes steps (instructions, starter code,
// and the output the program should print); students work through them in
// their workspace, one step at a time.

import { h } from './assignments.js';
import { shareButton } from './library.js';
import { noteFrame } from './materials.js';

const errorBox = () => h('p', { class: 'error', role: 'alert', hidden: true });
const showError = (box, e) => {
  box.textContent = e.message;
  box.hidden = false;
};
const blankStep = () => ({ title: '', body: '', file: 'main.py', code: '', expected: '' });

/** Does the program's output match what the step asks for? Each expected line must appear, in order. */
export function outputMatches(got, want) {
  const norm = (t) => String(t || '').replace(/\r/g, '').split('\n').map((l) => l.replace(/\s+$/, '')).join('\n').trim();
  const g = norm(got);
  const lines = norm(want).split('\n').filter((l) => l.trim());
  let at = 0;
  for (const l of lines) {
    const i = g.indexOf(l.trim(), at);
    if (i < 0) return false;
    at = i + l.trim().length;
  }
  return true;
}

// ------------------------------------------------------------ class page --

/** The class page card: every lesson, how far the class has got, and buttons. */
export function lessonsCard({ backend, classId }) {
  const err = errorBox();
  const list = h('div', { class: 'lesson-list' }, h('p', { class: 'muted small' }, 'Loading…'));
  const load = async () => {
    const items = await backend.listLessons(classId);
    list.replaceChildren(
      ...(items.length
        ? items.map((l) => {
            const prog = h('div', { class: 'lesson-prog', hidden: true });
            const showProg = async () => {
              if (!prog.hidden) return (prog.hidden = true);
              prog.hidden = false;
              prog.replaceChildren(h('p', { class: 'muted small' }, 'Loading…'));
              const rows = await backend.lessonProgress(l.id).catch((e) => (showError(err, e), []));
              const n = l.steps.length || 1;
              prog.replaceChildren(
                ...(rows.length
                  ? rows.map((r) => h('div', { class: 'poll-row' }, h('span', { class: 'poll-label' }, r.name), h('span', { class: 'poll-track' }, h('span', { class: 'poll-fill' + (r.done >= l.steps.length ? ' done' : ''), style: `width:${Math.round((r.done / n) * 100)}%` })), h('span', { class: 'poll-n' }, r.done >= l.steps.length ? '✓ finished' : `step ${Math.min(r.done + 1, l.steps.length)} of ${l.steps.length}`)))
                  : [h('p', { class: 'muted small' }, 'No students yet.')]),
              );
            };
            return h(
              'div',
              { class: 'lesson-item' },
              h(
                'div',
                { class: 'row spread' },
                h('div', {}, h('strong', {}, `🪜 ${l.title}`), ' ', h('span', { class: 'muted small' }, `${l.steps.length} step${l.steps.length === 1 ? '' : 's'} · `), h('span', { class: l.published ? 'pill ok' : 'pill' }, l.published ? 'Students can see it' : 'Draft')),
                h(
                  'div',
                  { class: 'row' },
                  h('button', { class: 'btn small', type: 'button', onclick: showProg }, '📊 Progress'),
                  h('a', { class: 'btn small', href: `#/lesson-edit/${classId}/${l.id}` }, '✎ Edit'),
                  h(
                    'button',
                    {
                      class: 'btn small',
                      type: 'button',
                      onclick: async () => {
                        try {
                          await backend.saveLesson(classId, { ...l, published: !l.published });
                          await load();
                        } catch (e) {
                          showError(err, e);
                        }
                      },
                    },
                    l.published ? 'Hide' : 'Show to students',
                  ),
                  h(
                    'button',
                    {
                      class: 'btn small danger',
                      type: 'button',
                      onclick: async () => {
                        if (!confirm(`Delete the lesson "${l.title}" and everyone's progress in it?`)) return;
                        try {
                          await backend.deleteLesson(l.id);
                          await load();
                        } catch (e) {
                          showError(err, e);
                        }
                      },
                    },
                    'Delete',
                  ),
                ),
              ),
              prog,
            );
          })
        : [h('p', { class: 'muted small' }, 'No lessons yet. A lesson walks students through a task one step at a time, checking their code as they go.')]),
    );
  };
  load().catch((e) => showError(err, e));
  return h(
    'div',
    { class: 'card', 'data-feature': 'lessons' },
    h('div', { class: 'row spread' }, h('h3', {}, '🪜 Step-by-step lessons'), h('a', { class: 'btn primary', href: `#/lesson-edit/${classId}/new` }, '+ New lesson')),
    h('p', { class: 'muted' }, 'Students follow the steps in the Learn tab of their workspace. A step can give them starter code and check what their program prints before they move on.'),
    err,
    list,
  );
}

// ---------------------------------------------------------------- editor --

export function lessonEditor({ backend, page, classId, id }) {
  const err = errorBox();
  const saved = h('span', { class: 'muted small' });
  const title = h('input', { placeholder: 'Lesson title, e.g. "Make a number guessing game"', maxlength: 120 });
  const published = h('input', { type: 'checkbox' });
  const stepsBox = h('div', { class: 'step-list' });
  let lesson = { id: id === 'new' ? null : id, steps: [blankStep()] };

  const drawSteps = () => {
    stepsBox.replaceChildren(
      ...lesson.steps.map((st, i) => {
        const field = (key, el) => {
          el.value = st[key] || '';
          el.oninput = () => (st[key] = el.value);
          return el;
        };
        const preview = h('div', { class: 'step-preview', hidden: true });
        const body = field('body', h('textarea', { rows: 5, placeholder: 'What to do in this step. Markdown works: **bold**, `code`, lists, links.' }));
        const move = (d) => {
          const j = i + d;
          if (j < 0 || j >= lesson.steps.length) return;
          [lesson.steps[i], lesson.steps[j]] = [lesson.steps[j], lesson.steps[i]];
          drawSteps();
        };
        return h(
          'div',
          { class: 'card step-edit' },
          h(
            'div',
            { class: 'row spread' },
            h('strong', {}, `Step ${i + 1}`),
            h(
              'div',
              { class: 'row' },
              h('button', { class: 'btn small', type: 'button', disabled: i === 0, onclick: () => move(-1), title: 'Move up' }, '↑'),
              h('button', { class: 'btn small', type: 'button', disabled: i === lesson.steps.length - 1, onclick: () => move(1), title: 'Move down' }, '↓'),
              h(
                'button',
                {
                  class: 'btn small',
                  type: 'button',
                  onclick: () => {
                    preview.hidden = !preview.hidden;
                    if (!preview.hidden) preview.replaceChildren(noteFrame(st.body || '_Nothing written yet._'));
                  },
                },
                'Preview',
              ),
              h(
                'button',
                {
                  class: 'btn small danger',
                  type: 'button',
                  disabled: lesson.steps.length === 1,
                  onclick: () => {
                    lesson.steps.splice(i, 1);
                    drawSteps();
                  },
                },
                'Remove',
              ),
            ),
          ),
          h('label', {}, 'Step title', field('title', h('input', { placeholder: 'e.g. "Ask for the player\'s name"', maxlength: 120 }))),
          h('label', {}, 'Instructions', body),
          preview,
          h(
            'div',
            { class: 'two' },
            h('label', {}, 'File', field('file', h('input', { placeholder: 'main.py', maxlength: 120 }))),
            h('div', { class: 'muted small', style: 'align-self:end' }, 'The file the starter code goes in and the check runs.'),
          ),
          h('label', {}, 'Starter code (optional)', field('code', h('textarea', { rows: 5, class: 'mono', placeholder: 'Code students can put in the file with one click.' }))),
          h('label', {}, 'The program should print (optional)', field('expected', h('textarea', { rows: 3, class: 'mono', placeholder: 'Leave empty for no check. Every line here must appear in the output, in order.' }))),
        );
      }),
      h('button', { class: 'btn', type: 'button', onclick: () => (lesson.steps.push(blankStep()), drawSteps()) }, '+ Add a step'),
    );
  };

  const save = async (ev) => {
    ev?.preventDefault();
    err.hidden = true;
    const steps = lesson.steps.map((s) => ({ title: s.title.trim(), body: s.body, file: (s.file || 'main.py').trim() || 'main.py', code: s.code, expected: s.expected }));
    if (!title.value.trim()) return showError(err, new Error('Give the lesson a title'));
    if (steps.some((s) => !s.title && !s.body.trim())) return showError(err, new Error('Every step needs a title or instructions'));
    try {
      const r = await backend.saveLesson(classId, { id: lesson.id, title: title.value.trim(), steps, published: published.checked });
      lesson.id = r.id;
      saved.textContent = `Saved ✓ ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
      history.replaceState(null, '', `#/lesson-edit/${classId}/${r.id}`);
    } catch (e) {
      showError(err, e);
    }
  };

  const ready = lesson.id
    ? backend.listLessons(classId).then((all) => {
        const l = all.find((x) => x.id === lesson.id);
        if (!l) throw new Error('Lesson not found');
        lesson = { id: l.id, steps: l.steps.length ? l.steps.map((s) => ({ ...blankStep(), ...s })) : [blankStep()] };
        title.value = l.title;
        published.checked = l.published;
      })
    : Promise.resolve();
  ready.then(drawSteps).catch((e) => showError(err, e));
  return page(
    h('p', {}, h('a', { href: `#/class/${classId}` }, '← Back to the class')),
    h('h2', {}, lesson.id ? 'Edit lesson' : 'New lesson'),
    h(
      'form',
      { class: 'lesson-form', onsubmit: save },
      h('label', {}, 'Title', title),
      stepsBox,
      h('label', { class: 'inline' }, published, ' Show this lesson to students'),
      err,
      h(
        'div',
        { class: 'row' },
        h('button', { class: 'btn primary' }, 'Save lesson'),
        saved,
        shareButton({ backend, kind: 'lesson', get: () => {
          if (!title.value.trim()) throw new Error('Give the lesson a title first.');
          return { title: title.value.trim(), data: { title: title.value.trim(), steps: lesson.steps.map(({ title: t, body, file, code, expected }) => ({ title: t, body, file, code, expected })) } };
        } }),
      ),
    ),
  );
}

// -------------------------------------------------------------- workspace --

/**
 * The lessons in a student's Learn tab. `putCode(file, code)` puts starter code
 * in the workspace; `runOutput(file)` runs a file and resolves to what it printed.
 */
export function lessonPlayer({ backend, classId, putCode, runOutput, make: el = h }) {
  const box = el('div', { class: 'lesson-player' });
  let lessons = [];
  let open = null; // { lesson, step }
  const draw = () => {
    if (!lessons.length) return box.replaceChildren();
    if (!open) {
      box.replaceChildren(
        el('div', { class: 'learn-head' }, '🪜 Lessons'),
        ...lessons.map((l) => {
          const n = l.steps.length;
          const finished = l.done >= n && n > 0;
          return el(
            'button',
            { class: 'lesson-tile', type: 'button', onclick: () => ((open = { lesson: l, step: Math.min(l.done, n - 1) }), draw()) },
            el('span', { class: 'lesson-name' }, `${finished ? '✅' : '🪜'} ${l.title}`),
            el('span', { class: 'lesson-bar' }, el('span', { style: `width:${n ? Math.round((Math.min(l.done, n) / n) * 100) : 0}%` })),
            el('span', { class: 'muted small' }, finished ? 'Finished' : l.done ? `Step ${l.done + 1} of ${n}` : `${n} step${n === 1 ? '' : 's'}`),
          );
        }),
      );
      return;
    }
    const { lesson: l } = open;
    const i = open.step;
    const st = l.steps[i];
    const last = i === l.steps.length - 1;
    const result = el('div', { class: 'lesson-result' });
    const next = el('button', { class: 'btn primary small', type: 'button', disabled: !!st.expected?.trim() && l.done <= i }, last ? '🎉 Finish' : 'Next step →');
    const markDone = async () => {
      try {
        l.done = await backend.setLessonDone(l.id, i + 1);
      } catch (e) {
        result.replaceChildren(el('p', { class: 'error small' }, e.message));
        return false;
      }
      return true;
    };
    next.onclick = async () => {
      if (!(await markDone())) return;
      if (last) {
        box.replaceChildren(
          el('div', { class: 'lesson-done' }, el('div', { class: 'big-emoji' }, '🎉'), el('strong', {}, `You finished "${l.title}"!`), el('button', { class: 'btn small', type: 'button', onclick: () => ((open = null), draw()) }, 'Back to lessons')),
        );
      } else {
        open.step = i + 1;
        draw();
      }
    };
    const check = el('button', { class: 'btn small', type: 'button' }, '▶ Check my code');
    check.onclick = async () => {
      check.disabled = true;
      result.replaceChildren(el('p', { class: 'muted small' }, `Running ${st.file || 'main.py'}…`));
      try {
        const got = await runOutput(st.file || 'main.py');
        if (outputMatches(got, st.expected)) {
          result.replaceChildren(el('p', { class: 'ok-text' }, '✓ That works! On to the next step.'));
          await markDone();
          next.disabled = false;
        } else {
          result.replaceChildren(
            el('p', { class: 'error small' }, 'Not quite yet. Your program should print:'),
            el('pre', { class: 'lesson-out' }, st.expected.trim()),
            el('p', { class: 'muted small' }, 'It printed:'),
            el('pre', { class: 'lesson-out' }, got.trim() || '(nothing)'),
          );
        }
      } catch (e) {
        result.replaceChildren(el('p', { class: 'error small' }, e.message));
      } finally {
        check.disabled = false;
      }
    };
    box.replaceChildren(
      el('button', { class: 'linkish small', type: 'button', onclick: () => ((open = null), draw()) }, '← All lessons'),
      el('div', { class: 'lesson-title' }, l.title),
      el('div', { class: 'lesson-steps' }, ...l.steps.map((_, k) => el('button', { type: 'button', class: 'dot' + (k === i ? ' on' : '') + (k < l.done ? ' done' : ''), disabled: k > l.done, title: `Step ${k + 1}`, onclick: () => ((open.step = k), draw()) }))),
      el('div', { class: 'muted small' }, `Step ${i + 1} of ${l.steps.length}`),
      st.title ? el('h4', { class: 'step-title' }, st.title) : '',
      st.body?.trim() ? noteFrame(st.body) : '',
      el(
        'div',
        { class: 'row wrap' },
        st.code?.trim() ? el('button', { class: 'btn small', type: 'button', onclick: () => putCode(st.file || 'main.py', st.code) }, `📋 Put the code in ${st.file || 'main.py'}`) : '',
        st.expected?.trim() ? check : '',
      ),
      result,
      el('div', { class: 'row spread' }, el('button', { class: 'btn small', type: 'button', disabled: i === 0, onclick: () => ((open.step = i - 1), draw()) }, '← Back'), next),
    );
  };
  const reload = async () => {
    lessons = (await backend.listLessons(classId)).filter((l) => l.steps.length);
    if (open) open.lesson = lessons.find((l) => l.id === open.lesson.id) || null;
    if (open && !open.lesson) open = null;
    draw();
  };
  return { el: box, reload, count: () => lessons.length };
}
