// Assignments, quizzes and the gradebook (dashboard pages).
//
// Teachers set work (code handed in from the workspace, or a quiz), mark it
// themselves (score, rubric, written feedback, comments on lines of code) and
// return it. Quizzes are marked from the answer key as they are handed in;
// the teacher can still change the mark.

import { askChecklist } from './teach.js';
import { privateComments } from './stream.js';
import { groupByTopic, editorExtras, attachmentsView } from './classwork.js';
import { WORK_KINDS, SUBJECTS } from './subjects.js';
import { boardTable } from './challenge.js';
import { plantBugsDialog } from './mutate-ui.js';
import { selfOf, selfMarkSummary } from './selfmark.js';
import { NEW_TYPES, isNewType, initQuestion, finishQuestion, editQuestion, answerInput, reviewAnswer, scoreQuestion } from './quiztypes.js';
import { overallGrade, gradeText, periodSelect, gradingDialog, returnMany, inPeriod } from './grading.js';
import { noteFrame } from './materials.js';
import { isImage, imageUrl } from './media.js';
import { fillTags, tagValues } from './email.js';
import { featureOn, applyFeatures } from './features.js';
import { shareButton, openQuestionBank, commentBank } from './library.js';
import { pressable } from './keys.js';
import { icon as drawing } from './home.js';

/** "Title | 2026-01-15" lines into milestone stages (at most 8). */
export function parseStages(text) {
  return String(text || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 8)
    .map((l) => {
      const [title, due = ''] = l.split('|').map((x) => x.trim());
      if (due && !/^\d{4}-\d{2}-\d{2}$/.test(due)) throw new Error(`Milestone "${title}": write the date like 2026-01-15`);
      return { title: title.slice(0, 80), ...(due ? { due } : {}) };
    })
    .filter((m) => m.title);
}

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v == null) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'value' && (tag === 'textarea' || tag === 'select')) el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) el.append(c);
  if (tag === 'select' && attrs?.value != null) el.value = attrs.value;
  return el;
}

const errorBox = () => h('p', { class: 'error', role: 'alert', hidden: true });
const showError = (box, e) => {
  box.textContent = e.message || String(e);
  box.hidden = false;
};
const uid = () => crypto.randomUUID().slice(0, 8);
const fmtNum = (n) => (n == null || n === '' ? '' : String(Math.round(Number(n) * 100) / 100));

export const when = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};
const toLocalInput = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const slug = (title) =>
  String(title || '')
    .replace(/[^A-Za-z0-9 ._-]+/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/^[^A-Za-z0-9]+/, '')
    .slice(0, 60) || 'assignment';

/** The icon for a kind of work. */
export const kindIcon = (a) => (a?.kind === 'quiz' ? '❓' : '💻');

/** A letter grade from a percentage (used by the gradebook and the {{grade}} email tag). */
export const letter = (pct) => (pct == null ? '' : pct >= 80 ? 'A' : pct >= 70 ? 'B' : pct >= 60 ? 'C' : pct >= 50 ? 'D' : 'F');
export const percent = (score, points) => (score == null || !Number(points) ? null : Math.round((Number(score) / Number(points)) * 1000) / 10);

/** Where a student is with a piece of work. */
/** The due date for one student: their own if they were given more time. */
export const dueFor = (a, s) => s?.extendedTo || a?.dueAt || null;

export function statusOf(a, s, studentId) {
  if (studentId && a.assignees?.length && !a.assignees.includes(studentId) && !s) return { key: 'notassigned', label: 'Not given to this student', cls: '' };
  const due = dueFor(a, s); // ⏳ a student given more time has their own due date
  const past = due && new Date(due) < new Date();
  if (s?.status === 'returned') return { key: 'returned', label: 'Returned', cls: 'on' };
  if (s?.status === 'turned_in') {
    const late = due && s.turnedInAt > due;
    return { key: late ? 'late' : 'turned_in', label: late ? 'Handed in late' : 'Handed in', cls: late ? 'wait' : 'blue' };
  }
  if (s?.gradedAt && s?.score != null) return { key: 'graded', label: 'Marked', cls: 'blue' };
  if (past) return { key: 'missing', label: 'Missing', cls: 'bad' };
  return { key: 'assigned', label: s?.status === 'working' ? 'Not handed in' : 'Assigned', cls: '' };
}
const pill = (st) => h('span', { class: `pill ${st.cls}` }, st.label);

function download(name, text, type = 'text/csv') {
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
const csvCell = (v) => {
  const s = v == null ? '' : String(v);
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};

// ------------------------------------------------- teacher: class page card --

/** The "Assignments" card on a teacher's class page. */
// ------------------------------------------------ teacher: assignment editor --

/** Was a timed quiz handed in after its time limit (with a minute to spare)? */
export const overtime = (a, s) => {
  if (s?.overtime != null) return !!s.overtime;
  const lim = a?.settings?.timeLimit;
  return !!(lim && s?.startedAt && s?.turnedInAt && new Date(s.turnedInAt) - new Date(s.startedAt) > (lim + 1) * 60000);
};

// A shuffled order that stays the same for one student and assignment.
function seededOrder(n, seed) {
  let x = 2166136261;
  for (const ch of seed) x = Math.imul(x ^ ch.charCodeAt(0), 16777619);
  const rnd = () => ((x = Math.imul(x ^ (x >>> 15), 2246822507) ^ Math.imul(x ^ (x >>> 13), 3266489909)) >>> 0) / 4294967296;
  const out = [...Array(n).keys()];
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function assignmentEditor({ backend, page, classId, id }) {
  const err = errorBox();
  const body = h('div', { class: 'assign-editor' }, h('p', { class: 'muted' }, 'Loading…'));
  const heading = h('h2', {}, id === 'new' ? 'New assignment' : 'Edit assignment');
  const view = page(h('p', {}, h('a', { href: `#/class/${classId}` }, '← Back to the class')), heading, err, body);

  (async () => {
    const a =
      id === 'new'
        ? { title: '', instructions: '', kind: 'code', dueAt: null, points: 100, folder: '', starter: [], tests: [], testFile: '', quiz: [], rubric: [], published: true, key: {}, hints: [], settings: {} }
        : await backend.getAssignment(id);
    a.key ||= {};
    a.hints ||= [];
    a.settings ||= {};
    draw(a);
    const cls = (await backend.listClasses().catch(() => [])).find((c) => c.id === classId);
    applyFeatures(body, cls?.features);
  })().catch((e) => showError(err, e));

  function draw(a) {
    const title = h('input', { value: a.title, maxlength: 120, required: true, placeholder: 'e.g. "Loops practice" or "Week 3 quiz"' });
    const kind = h(
      'select',
      {},
      h('option', { value: 'code' }, '💻 Coding work (handed in from the workspace)'),
      h('option', { value: 'quiz' }, '❓ Quiz (marked automatically)'),
      ...Object.entries(WORK_KINDS).map(([k, w]) => h('option', { value: k, 'data-feature': w.feature }, w.label)),
    );
    kind.value = a.kind || 'code';
    // each kind of subject work brings its own settings box
    const kindEditors = Object.fromEntries(Object.entries(WORK_KINDS).map(([k, w]) => [k, w.editor ? w.editor(a) : null]));
    const due = h('input', { type: 'datetime-local', value: toLocalInput(a.dueAt) });
    const points = h('input', { type: 'number', min: 0, max: 10000, step: 'any', value: fmtNum(a.points) });
    const published = h('input', { type: 'checkbox', checked: a.published !== false });
    const instr = h('textarea', { rows: 8, value: a.instructions, placeholder: 'What should students do? Markdown works: # headings, **bold**, - lists, `code`, ``` code blocks, links.' });
    const instrPreview = h('div', { class: 'mat-preview', hidden: true });
    const previewBtn = h(
      'button',
      {
        type: 'button',
        class: 'btn small',
        onclick: () => {
          instrPreview.hidden = !instrPreview.hidden;
          if (!instrPreview.hidden) instrPreview.replaceChildren(noteFrame(instr.value));
          previewBtn.textContent = instrPreview.hidden ? 'Preview' : 'Hide preview';
        },
      },
      'Preview',
    );

    // ---- code: folder, starter files and checks ----
    const folder = h('input', { value: a.folder || '', placeholder: slug(a.title || 'Loops practice'), maxlength: 60 });
    title.addEventListener('input', () => (folder.placeholder = slug(title.value)));
    let starter = [...(a.starter || [])];
    const starterList = h('ul', { class: 'file-chips' });
    const drawStarter = () =>
      starterList.replaceChildren(
        ...(starter.length
          ? starter.map((f, i) =>
              h('li', {}, h('code', {}, f.path), h('button', { type: 'button', class: 'icon', title: 'Remove', onclick: () => (starter.splice(i, 1), drawStarter()) }, '✕')),
            )
          : [h('li', { class: 'muted small' }, 'No starter files: the folder starts empty.')]),
      );
    drawStarter();
    const upload = h('input', { type: 'file', multiple: true, hidden: true });
    upload.onchange = async () => {
      for (const f of upload.files) {
        const isPic = isImage(f.name) && !/\.svg$/i.test(f.name);
        const content = await new Promise((res, rej) => {
          const r = new FileReader();
          r.onload = () => res(r.result);
          r.onerror = () => rej(r.error);
          isPic ? r.readAsDataURL(f) : r.readAsText(f);
        });
        starter = starter.filter((x) => x.path !== f.name).concat({ path: f.name.replace(/[\\/]/g, '_'), content });
      }
      upload.value = '';
      drawStarter();
    };
    const fromModel = h(
      'button',
      {
        type: 'button',
        class: 'btn small',
        onclick: async () => {
          const files = (await backend.listStarterFiles(classId)).filter((f) => !f.path.endsWith('/'));
          if (!files.length) return alert('The model workspace has no files yet.');
          for (const f of files) starter = starter.filter((x) => x.path !== f.path).concat({ path: f.path, content: f.content });
          drawStarter();
        },
      },
      'Copy from model workspace',
    );
    const newFile = h(
      'button',
      {
        type: 'button',
        class: 'btn small',
        onclick: () => {
          const name = prompt('File name, e.g. main.py');
          if (!name || !name.trim()) return;
          const path = name.trim().replace(/^\/+/, '');
          const content = prompt(`Starting code for ${path} (you can leave it empty):`, '') ?? '';
          starter = starter.filter((x) => x.path !== path).concat({ path, content });
          drawStarter();
        },
      },
      '＋ New file',
    );

    const testFile = h('input', { value: a.testFile || '', placeholder: 'main.py' });
    let tests = [...(a.tests || []).map((t) => ({ ...t })), ...(a.key?.__hidden || []).map((t) => ({ ...t, hidden: true }))];
    const board = h('input', { type: 'checkbox', checked: !!a.settings?.board });
    const autoMark = h('input', { type: 'checkbox', checked: !!a.settings?.autoMark });
    const testList = h('div', { class: 'tests' });
    const drawTests = () =>
      testList.replaceChildren(
        ...tests.map((t, i) => {
          const row = h(
            'div',
            { class: 'test-row card' },
            h('div', { class: 'row' }, h('input', { value: t.name || '', placeholder: `Check ${i + 1}`, oninput: (e) => (t.name = e.target.value) }), h('select', { value: t.match || 'exact', onchange: (e) => (t.match = e.target.value) }, h('option', { value: 'exact' }, 'Output must match exactly'), h('option', { value: 'contains' }, 'Output must contain')), h('label', { class: 'inline small', 'data-feature': 'hiddenchecks', title: 'Students never see this check\'s expected output: the server marks it' }, h('input', { type: 'checkbox', checked: !!t.hidden, onchange: (e) => (t.hidden = e.target.checked) }), ' 🔒 Hidden'), h('button', { type: 'button', class: 'icon', title: 'Remove', onclick: () => (tests.splice(i, 1), drawTests()) }, '✕')),
            h(
              'div',
              { class: 'two' },
              h('label', {}, 'Typed input (one answer per line)', h('textarea', { rows: 3, value: t.input || '', oninput: (e) => (t.input = e.target.value) })),
              h('label', {}, 'Expected output', h('textarea', { rows: 3, value: t.expected || '', oninput: (e) => (t.expected = e.target.value) })),
            ),
          );
          return row;
        }),
      );
    drawTests();
    const codeBox = h(
      'fieldset',
      { class: 'card' },
      h('legend', {}, 'Coding work'),
      h('label', {}, 'Folder in the student\'s workspace', folder),
      h('p', { class: 'muted small' }, 'Students press Start to get this folder, then Hand in sends what is in it.'),
      h(
        'div',
        { class: 'row spread' },
        h('strong', {}, 'Starter files'),
        h(
          'span',
          { class: 'row' },
          newFile,
          h('button', { type: 'button', class: 'btn small', onclick: () => upload.click() }, 'Upload'),
          fromModel,
          h(
            'button',
            {
              type: 'button',
              class: 'btn small',
              'data-feature': 'fixbug',
              title: 'Fix the bug: plant small bugs in working code; students find and fix them so the checks pass',
              onclick: () =>
                plantBugsDialog({
                  files: starter.filter((f) => /\.py$/i.test(f.path) && !String(f.content).startsWith('data:')),
                  onDone: (path, content, n) => {
                    starter = starter.map((f) => (f.path === path ? { ...f, content } : f));
                    drawStarter();
                    const line = `🐞 **Fix the bug:** ${path} has ${n === 1 ? 'a bug' : `${n} bugs`}. Find ${n === 1 ? 'it' : 'them'} and fix ${n === 1 ? 'it' : 'them'} so every check passes.`;
                    if (!instr.value.includes('Fix the bug:')) instr.value = instr.value.trim() ? `${instr.value.trim()}\n\n${line}` : line;
                  },
                }),
            },
            '🐞 Plant bugs',
          ),
        ),
      ),
      starterList,
      upload,
      h('div', { class: 'row spread' }, h('strong', {}, 'Automatic checks (optional)'), h('button', { type: 'button', class: 'btn small', onclick: () => (tests.push({ name: '', input: '', expected: '', match: 'exact' }), drawTests()) }, '＋ Add a check')),
      h('p', { class: 'muted small' }, 'Each check runs the file below with the typed input and compares what it prints. Students can run the checks before handing in; you see the results when marking, and you still choose the mark.'),
      h('label', {}, 'File to run (inside the folder)', testFile),
      testList,
      h('label', { class: 'check small', 'data-feature': 'hiddenchecks' }, board, ' 🏆 Show students a class leaderboard for the hidden checks'),
      h('label', { class: 'check small', 'data-feature': 'automark' }, autoMark, ' ✅ Mark it from the checks when it is handed in (e.g. 4 of 5 checks = 80% of the points; you can still change the mark)'),
      h('p', { class: 'muted small', 'data-feature': 'hiddenchecks' }, '🔒 Hidden checks: students press “Hidden checks” to run them. The server compares the output, so the answers never reach their browser; they see how many passed and a question that points them at the problem.'),
    );

    // ---- quiz ----
    let quiz = (a.quiz || []).map((q) => ({ ...q, options: [...(q.options || [])] }));
    const key = structuredClone(a.key || {});
    const quizList = h('div', { class: 'quiz-edit' });
    const totalNote = h('span', { class: 'muted small' });
    const quizTotal = () => quiz.reduce((n, q) => n + Number(q.points ?? 1), 0);
    // the subject questions are filed under when shared (⤴) to the question bank
    const bankSubject = h('select', { 'aria-label': 'Subject for the question bank' }, h('option', { value: '' }, 'No subject'), ...SUBJECTS.map((x) => h('option', { value: x }, x)));
    try {
      bankSubject.value = localStorage.getItem('classcode_bank_subject') || '';
    } catch {}
    const drawQuiz = () => {
      totalNote.textContent = `Total: ${fmtNum(quizTotal())} points`;
      quizList.replaceChildren(
        ...quiz.map((q, i) => {
          const opts = h('div', { class: 'opts' });
          const drawOpts = () => {
            if (isNewType(q.type)) {
              opts.replaceChildren(editQuestion(q, key));
              return;
            }
            if (q.type === 'short') {
              opts.replaceChildren(
                h(
                  'label',
                  {},
                  'Accepted answers (one per line; capitals and spaces at the ends are ignored)',
                  h('textarea', { rows: 2, value: (key[q.id] || []).join('\n'), oninput: (e) => (key[q.id] = e.target.value.split('\n').map((s) => s.trim()).filter(Boolean)) }),
                ),
              );
              return;
            }
            opts.replaceChildren(
              ...q.options.map((o, j) => {
                const right = q.type === 'multi' ? (key[q.id] || []).includes(j) : key[q.id] === j;
                return h(
                  'div',
                  { class: 'opt' },
                  h('input', {
                    type: q.type === 'multi' ? 'checkbox' : 'radio',
                    name: 'k' + q.id,
                    checked: right,
                    title: 'Correct answer',
                    onchange: (e) => {
                      if (q.type === 'multi') {
                        const set = new Set(key[q.id] || []);
                        e.target.checked ? set.add(j) : set.delete(j);
                        key[q.id] = [...set].sort((x, y) => x - y);
                      } else key[q.id] = j;
                    },
                  }),
                  h('input', { value: o, placeholder: `Option ${j + 1}`, oninput: (e) => (q.options[j] = e.target.value) }),
                  h(
                    'button',
                    {
                      type: 'button',
                      class: 'icon',
                      title: 'Remove option',
                      onclick: () => {
                        q.options.splice(j, 1);
                        if (q.type === 'multi') key[q.id] = (key[q.id] || []).filter((x) => x !== j).map((x) => (x > j ? x - 1 : x));
                        else if (key[q.id] === j) delete key[q.id];
                        else if (key[q.id] > j) key[q.id]--;
                        drawOpts();
                      },
                    },
                    '✕',
                  ),
                );
              }),
              h('button', { type: 'button', class: 'btn small', onclick: () => (q.options.push(''), drawOpts()) }, '＋ Option'),
              h('span', { class: 'muted small' }, q.type === 'multi' ? ' Tick every correct option.' : ' Pick the correct option.'),
            );
          };
          drawOpts();
          return h(
            'div',
            { class: 'card q-edit' },
            h(
              'div',
              { class: 'row' },
              h('strong', {}, `Q${i + 1}`),
              h(
                'select',
                {
                  value: q.type,
                  onchange: (e) => {
                    q.type = e.target.value;
                    delete key[q.id];
                    if (isNewType(q.type)) initQuestion(q, key);
                    else if (q.type !== 'short' && !q.options?.length) q.options = ['', ''];
                    drawOpts();
                  },
                },
                h('option', { value: 'choice' }, 'One answer'),
                h('option', { value: 'multi' }, 'Several answers'),
                h('option', { value: 'short' }, 'Short answer'),
                ...NEW_TYPES.map(([k, label, feat]) => h('option', { value: k, 'data-feature': feat || 'quiztypes' }, label)),
              ),
              h('label', { class: 'inline small' }, 'Points', h('input', { type: 'number', min: 0, step: 'any', value: fmtNum(q.points ?? 1), class: 'pts', oninput: (e) => ((q.points = Number(e.target.value)), (totalNote.textContent = `Total: ${fmtNum(quizTotal())} points`)) })),
              h('span', { class: 'spacer' }),
              h('button', { type: 'button', class: 'icon', title: 'Move up', disabled: i === 0, onclick: () => ([quiz[i - 1], quiz[i]] = [quiz[i], quiz[i - 1]], drawQuiz()) }, '↑'),
              h('button', { type: 'button', class: 'icon', title: 'Delete question', onclick: () => (quiz.splice(i, 1), delete key[q.id], drawQuiz()) }, '🗑'),
              shareButton({ backend, kind: 'question', label: '⤴', get: () => {
                if (!q.text.trim()) throw new Error('Write the question first.');
                if (isNewType(q.type)) finishQuestion(q, key, i + 1);
                try {
                  localStorage.setItem('classcode_bank_subject', bankSubject.value);
                } catch {}
                return { title: q.text.trim().slice(0, 160), data: { question: { ...q, id: undefined }, key: key[q.id] ?? null }, tags: [bankSubject.value, q.type].filter(Boolean) };
              } }),
            ),
            h('textarea', { rows: 2, value: q.text, placeholder: 'Question (Markdown works, e.g. `code`)', oninput: (e) => (q.text = e.target.value) }),
            opts,
          );
        }),
      );
    };
    drawQuiz();
    // ---- quiz settings: shuffle and a time limit ----
    const shuffle = h('input', { type: 'checkbox', checked: !!a.settings.shuffle });
    const timeLimit = h('input', { type: 'number', min: 0, max: 300, step: 1, value: a.settings.timeLimit || '', placeholder: 'No limit', class: 'pts' });
    const quizSettings = h(
      'div',
      { class: 'quiz-settings', 'data-feature': 'quiztimer' },
      h('label', { class: 'inline' }, shuffle, ' 🔀 Shuffle the questions and options (each student gets their own order)'),
      h('label', { class: 'inline' }, 'Time limit ', timeLimit, ' minutes (the clock starts when the student opens the quiz; it is handed in automatically when time is up)'),
    );
    // ---- hint ladder ----
    const hints = [...a.hints];
    const hintList = h('div', {});
    const drawHints = () =>
      hintList.replaceChildren(
        ...hints.map((x, i) =>
          h(
            'div',
            { class: 'row rubric-row' },
            h('span', { class: 'muted small' }, `Hint ${i + 1}`),
            h('textarea', { rows: 2, class: 'grow', value: x, maxlength: 2000, placeholder: i ? 'A bigger hint' : 'A small nudge, e.g. "Which loop repeats a set number of times?"', oninput: (e) => (hints[i] = e.target.value) }),
            h('button', { type: 'button', class: 'icon', title: 'Remove', onclick: () => (hints.splice(i, 1), drawHints()) }, '✕'),
          ),
        ),
        hints.length < 5 ? h('button', { type: 'button', class: 'btn small', onclick: () => (hints.push(''), drawHints()) }, '＋ Add a hint') : '',
      );
    drawHints();
    const hintBox = h(
      'fieldset',
      { class: 'card', 'data-feature': 'hintladder' },
      h('legend', {}, 'Hints (optional)'),
      h('p', { class: 'muted small' }, 'Up to 5 hints, from a small nudge to a big help. Students reveal them one at a time, and the gradebook shows how many each student used. They stay hidden until revealed.'),
      hintList,
    );
    // ---- skills (for the skills map) and three levels of the task ----
    const skillsIn = h('input', { value: (a.settings.skills || []).join(', '), maxlength: 250, placeholder: 'e.g. loops, functions, lists' });
    const easyIn = h('textarea', { rows: 3, value: a.settings.levels?.easy || '', maxlength: 3000, placeholder: 'An easier version: more steps spelled out, or a smaller task. Leave empty for none.' });
    const hardIn = h('textarea', { rows: 3, value: a.settings.levels?.hard || '', maxlength: 3000, placeholder: 'A challenge version for students who finish early. Leave empty for none.' });
    const extraBox = h(
      'fieldset',
      { class: 'card' },
      h('legend', {}, 'Skills and levels (optional)'),
      h('label', { 'data-feature': 'skills' }, 'Skills it practises (comma-separated, for the 🧭 skills map)', skillsIn),
      h('div', { class: 'two', 'data-feature': 'levels' }, h('label', {}, 'Easier version', easyIn), h('label', {}, 'Challenge version', hardIn)),
      h('p', { class: 'muted small', 'data-feature': 'levels' }, 'Students choose a level when they open the assignment. All levels are marked the same way.'),
    );
    // ---- when students see it, late work, a checklist, and other classes ----
    const publishAt = h('input', { type: 'datetime-local', value: toLocalInput(a.settings.publishAt) });
    const perDay = h('input', { type: 'number', min: 0, max: 100, step: 1, class: 'pts', value: a.settings.late?.perDay || '', placeholder: '0' });
    const closed = h('input', { type: 'checkbox', checked: !!a.settings.late?.closed });
    // 🧗 learning path: this one stays locked until another is handed in
    const after = h('select', { 'aria-label': 'Unlocks after' }, h('option', { value: '' }, 'Open straight away'));
    backend
      .listAssignments(classId)
      .then((list) => {
        after.append(...list.filter((x) => x.id !== a.id).map((x) => h('option', { value: x.id, selected: a.settings.after === x.id }, `🔒 Unlocks after: ${x.title}`)));
        after.value = a.settings.after || '';
      })
      .catch(() => {});
    const checklistIn = h('textarea', { rows: 3, maxlength: 800, value: (a.settings.checklist || []).join('\n'), placeholder: 'One per line, e.g.\nMy code runs without errors\nI added comments\nI tested it with 3 different inputs' });
    const stagesIn = h('textarea', { rows: 3, maxlength: 1200, value: (a.settings.milestones || []).map((m) => `${m.title}${m.due ? ` | ${m.due}` : ''}`).join('\n'), placeholder: 'One stage per line, with a due date if you like, e.g.\nPlan and sketch | 2026-01-15\nWorking first version | 2026-01-29\nFinished and tested' });
    const otherClasses = h('div', { class: 'chip-row' });
    if (id === 'new')
      backend
        .listClasses()
        .then((all) => otherClasses.replaceChildren(...all.filter((c) => c.id !== classId && !c.archivedAt && c.role !== 'student').map((c) => h('label', { class: 'inline chip' }, h('input', { type: 'checkbox', value: c.id }), ' ', c.name))))
        .catch(() => {});
    const whenBox = h(
      'fieldset',
      { class: 'card' },
      h('legend', {}, 'When, late work and checklist'),
      h('div', { class: 'two' }, h('label', { 'data-feature': 'schedule' }, 'Show to students from (optional)', publishAt), h('label', { 'data-feature': 'laterules' }, 'Late work: take off % a day ', perDay)),
      h('label', { class: 'inline', 'data-feature': 'laterules' }, closed, ' 🔒 Close it at the due date (no hand-ins after)'),
      h('label', { 'data-feature': 'path' }, 'Learning path: students can start it', after),
      h('label', { 'data-feature': 'checklist' }, 'Checklist before handing in (students tick each one first)', checklistIn),
      h('label', { 'data-feature': 'milestones' }, 'Project milestones (stages students hand in along the way)', stagesIn),
      id === 'new' && h('div', { 'data-feature': 'multiclass' }, h('p', { class: 'small' }, '📋 Also add it to:'), otherClasses),
    );
    const quizBox = h(
      'fieldset',
      { class: 'card' },
      h('legend', {}, 'Quiz'),
      quizList,
      h(
        'div',
        { class: 'row' },
        h('button', { type: 'button', class: 'btn', onclick: () => (quiz.push({ id: uid(), type: 'choice', text: '', options: ['', ''], points: 1 }), drawQuiz()) }, '＋ Add a question'),
        h(
          'button',
          {
            type: 'button',
            class: 'btn',
            'data-feature': 'library',
            onclick: () =>
              openQuestionBank({
                backend,
                onPick: (picked) => {
                  for (const p of picked) {
                    const q = { ...p.question, id: uid(), options: [...(p.question.options || [])] };
                    quiz.push(q);
                    if (p.key != null) key[q.id] = structuredClone(p.key);
                  }
                  drawQuiz();
                },
              }),
          },
          '📚 From the question bank',
        ),
        totalNote,
      ),
      h('label', { class: 'inline small', 'data-feature': 'library' }, '⤴ shares a question to the bank under ', bankSubject),
      h('p', { class: 'muted small' }, 'Answers are kept secret from students. A quiz is marked as soon as it is handed in; you can change the mark and return it when you are ready.'),
      quizSettings,
    );

    // ---- rubric ----
    let rubric = (a.rubric || []).map((r) => ({ ...r }));
    const rubricList = h('div', {});
    const drawRubric = () =>
      rubricList.replaceChildren(
        ...rubric.map((r, i) =>
          h(
            'div',
            { class: 'row rubric-row' },
            h('input', { value: r.text, placeholder: 'e.g. "Program runs without errors"', oninput: (e) => (r.text = e.target.value), class: 'grow' }),
            h('input', { type: 'number', min: 0, step: 'any', value: fmtNum(r.points), class: 'pts', title: 'Points', oninput: (e) => (r.points = Number(e.target.value)) }),
            h('span', { class: 'muted small' }, 'pts'),
            h('button', { type: 'button', class: 'icon', title: 'Remove', onclick: () => (rubric.splice(i, 1), drawRubric()) }, '✕'),
          ),
        ),
      );
    drawRubric();
    const bankSlot = h('div', {});
    const rubricBox = h(
      'fieldset',
      { class: 'card' },
      h('legend', {}, 'Rubric (optional)'),
      h('p', { class: 'muted small' }, 'Criteria you score while marking. The mark is filled in from them, and students see the breakdown.'),
      rubricList,
      h('button', { type: 'button', class: 'btn small', onclick: () => (rubric.push({ id: uid(), text: '', points: 1 }), drawRubric()) }, '＋ Add a criterion'),
      bankSlot,
    );
    // 🗂 rubric bank: use a saved rubric, or save this one
    import('./teachkit.js').then((m) => bankSlot.replaceChildren(m.rubricBankRow({ backend, getRubric: () => rubric, setRubric: (r) => ((rubric = r), drawRubric()) })));

    const extras = editorExtras({
      backend,
      classId,
      a,
      isCode: () => kind.value === 'code',
      addStarter: (f) => {
        starter = starter.filter((x) => x.path !== f.path).concat(f);
        drawStarter();
      },
    });
    const showKind = () => {
      extras.showCopy();
      codeBox.hidden = kind.value !== 'code';
      quizBox.hidden = kind.value !== 'quiz';
      for (const [k, ed] of Object.entries(kindEditors)) if (ed) ed.el.hidden = kind.value !== k;
      points.disabled = kind.value === 'quiz';
      points.title = kind.value === 'quiz' ? 'A quiz is worth the total of its questions' : '';
    };
    kind.onchange = showKind;
    showKind();

    const saveBtn = h('button', { class: 'btn primary', type: 'submit' }, id === 'new' ? 'Create assignment' : 'Save');
    const form = h(
      'form',
      {
        class: 'assign-form',
        onsubmit: async (ev) => {
          ev.preventDefault();
          err.hidden = true;
          saveBtn.disabled = true;
          try {
            const isQuiz = kind.value === 'quiz';
            const isCode = kind.value === 'code';
            const kindSettings = kindEditors[kind.value]?.settings() || {};
            if (isQuiz) {
              if (!quiz.length) throw new Error('Add at least one question');
              quiz.forEach((q, i) => {
                if (!q.text.trim()) throw new Error(`Question ${i + 1} has no text`);
                if (isNewType(q.type)) return finishQuestion(q, key, i + 1);
                if (q.type !== 'short' && q.options.filter((o) => o.trim()).length < 2) throw new Error(`Question ${i + 1} needs at least two options`);
                const k = key[q.id];
                if (k == null || (Array.isArray(k) && !k.length)) throw new Error(`Question ${i + 1} has no correct answer`);
              });
            }
            const hiddenTests = !isCode ? [] : tests.filter((t) => t.hidden && (t.expected?.trim() || t.input?.trim())).map((t, n) => ({ id: t.id || `h${n + 1}-${Math.random().toString(36).slice(2, 7)}`, name: t.name || '', input: t.input || '', expected: t.expected || '', match: t.match || 'exact' }));
            if (hiddenTests.length && !testFile.value.trim()) throw new Error('Say which file the hidden checks should run, e.g. main.py');
            const { category, ...ex } = extras.values();
            const data = {
              ...ex,
              id: id === 'new' ? undefined : id,
              title: title.value,
              kind: kind.value,
              instructions: instr.value,
              dueAt: due.value ? new Date(due.value).toISOString() : null,
              points: isQuiz ? quizTotal() : Number(points.value || 0),
              published: published.checked,
              folder: !isCode ? null : folder.value.trim() || slug(title.value),
              starter: isCode ? starter : kindEditors[kind.value]?.starter?.() || [],
              tests: !isCode ? [] : tests.filter((t) => !t.hidden && (t.expected?.trim() || t.input?.trim())).map(({ hidden, ...t }) => t),
              testFile: !isCode ? null : testFile.value.trim() || null,
              quiz: isQuiz ? quiz.map((q) => ({ ...q, options: q.type === 'short' ? [] : q.options })) : [],
              rubric: rubric.filter((r) => r.text.trim()),
              key: isQuiz ? key : isCode && (hiddenTests.length || a.key?.__hidden) ? { __hidden: hiddenTests } : undefined,
              hints: hints.map((x) => x.trim()).filter(Boolean),
              settings: {
                ...(isQuiz ? { shuffle: shuffle.checked || undefined, timeLimit: Number(timeLimit.value) > 0 ? Math.min(300, Math.round(Number(timeLimit.value))) : undefined } : {}),
                skills: skillsIn.value.split(',').map((x) => x.trim().toLowerCase().slice(0, 30)).filter(Boolean).slice(0, 8),
                levels: easyIn.value.trim() || hardIn.value.trim() ? { easy: easyIn.value.trim() || undefined, hard: hardIn.value.trim() || undefined } : undefined,
                publishAt: publishAt.value ? new Date(publishAt.value).toISOString() : undefined,
                late: Number(perDay.value) > 0 || closed.checked ? { perDay: Math.min(100, Math.max(0, Math.round(Number(perDay.value) || 0))) || undefined, closed: closed.checked || undefined } : undefined,
                checklist: checklistIn.value.split('\n').map((x) => x.trim().slice(0, 120)).filter(Boolean).slice(0, 6),
                category: category || undefined,
                board: isCode && hiddenTests.length && board.checked ? true : undefined,
                autoMark: isCode && autoMark.checked ? true : undefined,
                after: after.value || undefined,
                milestones: parseStages(stagesIn.value),
                gclassroom: a.settings.gclassroom || undefined,
                ...kindSettings,
              },
            };
            if (!data.settings.checklist.length) delete data.settings.checklist;
            if (!data.settings.milestones.length) delete data.settings.milestones;
            if (isCode && data.tests.length && !data.testFile) throw new Error('Say which file the checks should run, e.g. main.py');
            await backend.saveAssignment(classId, data);
            for (const box of otherClasses.querySelectorAll('input:checked')) await backend.saveAssignment(box.value, { ...structuredClone(data), id: undefined, assignees: null });
            location.hash = `#/class/${classId}`;
          } catch (e) {
            showError(err, e);
            window.scrollTo(0, 0);
          }
          saveBtn.disabled = false;
        },
      },
      h('label', {}, 'Title', title),
      h('label', {}, 'Type', kind),
      h('div', { class: 'two' }, h('label', {}, 'Due (optional)', due), h('label', {}, 'Points', points)),
      h('label', {}, 'Instructions', instr),
      h('div', { class: 'row' }, previewBtn),
      instrPreview,
      extras.el,
      codeBox,
      quizBox,
      ...Object.values(kindEditors).filter(Boolean).map((ed) => ed.el),
      hintBox,
      whenBox,
      extraBox,
      rubricBox,
      h('label', { class: 'inline' }, published, ' Students can see it (untick to keep it as a draft)'),
      h(
        'div',
        { class: 'row' },
        saveBtn,
        id !== 'new' && h('a', { class: 'btn', href: `#/preview/${id}`, 'data-feature': 'preview', title: 'See the saved version the way a student does' }, 'Preview as a student'),
        id !== 'new' &&
          h(
            'button',
            {
              type: 'button',
              class: 'btn danger',
              onclick: async () => {
                if (!confirm('Delete this assignment? Everything students handed in for it, and its marks, will be deleted.')) return;
                try {
                  await backend.deleteAssignment(id);
                  location.hash = `#/class/${classId}`;
                } catch (e) {
                  showError(err, e);
                }
              },
            },
            'Delete assignment',
          ),
        id !== 'new' &&
          shareButton({
            backend,
            kind: 'assignment',
            get: async () => {
              const full = await backend.getAssignment(id);
              const { mine, hintCount, className, ...rest } = full;
              return { title: full.title, data: rest, tags: full.settings?.skills || [] };
            },
          }),
      ),
    );
    body.replaceChildren(form);
  }
  return view;
}

// ------------------------------------------------------ teacher: gradebook --

export function gradebookView({ backend, page, classId, focus, openEmail }) {
  const err = errorBox();
  const title = h('h2', {}, 'Gradebook');
  const wrap = h('div', { class: 'gradebook-wrap' }, h('p', { class: 'muted' }, 'Loading…'));
  const tools = h('div', { class: 'row' });
  const detail = h('div', {});
  const view = page(h('p', {}, h('a', { href: `#/class/${classId}` }, '← Back to the class')), h('div', { class: 'row spread' }, title, tools), err, wrap, detail);
  let data;
  let grading = {};
  let period = null;
  let periodSet = false;
  let feats;

  const load = async () => {
    const [roster, gb, g] = await Promise.all([backend.getRoster(classId), backend.gradebook(classId), backend.classGrading ? backend.classGrading(classId).catch(() => ({})) : {}]);
    data = gb;
    grading = g || {};
    title.textContent = `${roster.class.name} · Gradebook`;
    feats = roster.class.features;
    draw();
    applyFeatures(view, feats);
    if (focus) showAssignment(data.assignments.find((a) => a.id === focus));
  };
  const subOf = (aid, sid) => data.submissions.find((s) => s.assignmentId === aid && s.studentId === sid);
  // the overall grade: total points or weighted categories, for the chosen grading period
  const average = (sid) => overallGrade(data.assignments.filter((a) => !a.assignees?.length || a.assignees.includes(sid)), (a) => subOf(a.id, sid)?.score ?? null, grading, period).pct;
  const catName = (a) => (grading.mode === 'weighted' ? (grading.categories || []).find((c) => c.id === a.settings?.category)?.name : '') || '';
  const marked = () => data.submissions.filter((s) => s.score != null && s.status !== 'returned');

  function draw() {
    const { students } = data;
    const assignments = data.assignments.filter((a) => inPeriod(a, period));
    const waiting = marked();
    tools.replaceChildren(
      periodSelect(
        grading,
        (p) => {
          const first = !periodSet;
          periodSet = true;
          if (p === period && !first) return;
          period = p;
          draw();
        },
        periodSet ? period : undefined,
      ),
      h('button', { class: 'btn', 'data-feature': 'gradecategories', onclick: () => gradingDialog({ backend, classId, grading, onSave: (g) => ((grading = g), draw()) }) }, 'Grading settings'),
      h(
        'button',
        {
          class: 'btn',
          'data-feature': 'returnmany',
          disabled: !waiting.length,
          title: 'Return every marked piece of work in this class',
          onclick: async (ev) => {
            if (!confirm(`Return ${waiting.length} marked piece${waiting.length === 1 ? '' : 's'} of work, from every assignment? Students will see their marks and feedback.`)) return;
            ev.target.disabled = true;
            try {
              await returnMany(backend, waiting.map((s) => ({ assignmentId: s.assignmentId, studentId: s.studentId })), (n, all) => (ev.target.textContent = `Returning ${n} / ${all}…`));
              await load();
            } catch (e) {
              showError(err, e);
            }
          },
        },
        `↩ Return all marked (${waiting.length})`,
      ),
      h('button', { class: 'btn', onclick: exportCsv, disabled: !students.length }, 'Export CSV'),
      openEmail && h('button', { class: 'btn primary', onclick: () => openEmail(data), disabled: !students.length }, 'Email students'),
    );
    if (!assignments.length) {
      wrap.replaceChildren(h('p', { class: 'muted' }, 'No assignments yet. ', h('a', { href: `#/assignment-edit/${classId}/new` }, 'Create one')));
      return;
    }
    if (!students.length) {
      wrap.replaceChildren(h('p', { class: 'muted' }, 'No students have joined this class yet.'));
      return;
    }
    const head = h(
      'tr',
      {},
      h('th', { class: 'sticky' }, 'Student'),
      ...assignments.map((a) =>
        h(
          'th',
          { class: 'gb-col' },
          h('button', { class: 'linkish', title: 'Marking overview', onclick: () => showAssignment(a) }, a.title),
          h('div', { class: 'muted small' }, `${fmtNum(a.points)} pts${a.dueAt ? ' · ' + new Date(a.dueAt).toLocaleDateString([], { day: 'numeric', month: 'short' }) : ''}`),
          catName(a) && h('div', { class: 'muted small gb-cat' }, catName(a)),
        ),
      ),
      h('th', {}, period ? `Overall · ${period.name}` : 'Overall'),
    );
    const rows = students.map((st) => {
      const avg = average(st.studentId);
      return h(
        'tr',
        {},
        h('td', { class: 'sticky' }, h('strong', {}, st.displayName)),
        ...assignments.map((a) => {
          const s = subOf(a.id, st.studentId);
          const status = statusOf(a, s, st.studentId);
          return h(
            'td',
            { class: 'gb-cell' },
            h(
              'a',
              { href: `#/grade/${classId}/${a.id}/${st.studentId}`, class: `gb-link ${status.key}`, title: status.label },
              s?.score != null ? h('strong', {}, `${fmtNum(s.score)}`) : h('span', { class: 'muted' }, '—'),
              h('span', { class: `dot ${status.key}` }, status.key === 'returned' ? '✓' : status.key === 'missing' ? '!' : status.key === 'late' ? 'late' : status.key === 'turned_in' ? '●' : ''),
              overtime(a, s) ? h('span', { class: 'gb-flag', title: 'Over the time limit' }, '⏱') : '',
              s?.hintsUsed > 0 ? h('span', { class: 'gb-flag', title: `${s.hintsUsed} hint${s.hintsUsed === 1 ? '' : 's'} used` }, `🪜${s.hintsUsed}`) : '',
            ),
          );
        }),
        h('td', {}, avg == null ? h('span', { class: 'muted' }, '—') : gradeText(avg)),
      );
    });
    wrap.replaceChildren(
      h('div', { class: 'gb-scroll' }, h('table', { class: 'gradebook' }, h('thead', {}, head), h('tbody', {}, rows))),
      h('p', { class: 'muted small legend' }, '● handed in, waiting to be marked · late = handed in after the due date · ! missing (past due) · ✓ returned to the student · ⏱ over a quiz time limit · 🪜 hints used. Click a cell to mark it.'),
    );
  }

  function exportCsv() {
    const { students } = data;
    const assignments = data.assignments.filter((a) => inPeriod(a, period));
    const lines = [['Student', 'Email', ...assignments.map((a) => `${a.title} (/${fmtNum(a.points)})`), 'Overall %', 'Grade'].map(csvCell).join(',')];
    for (const st of students) {
      const avg = average(st.studentId);
      lines.push([st.displayName, st.email || '', ...assignments.map((a) => fmtNum(subOf(a.id, st.studentId)?.score)), avg ?? '', letter(avg)].map(csvCell).join(','));
    }
    download(`${title.textContent.replace(/[^\w.-]+/g, '_')}.csv`, '﻿' + lines.join('\r\n'));
  }

  // One assignment: everyone's status, return all, and a check for copied work.
  function showAssignment(a) {
    if (!a) return;
    const out = h('div', { class: 'card' });
    const simBox = h('div', {});
    const boardBox = h('div', { 'data-feature': 'hiddenchecks' });
    const mistakeBox = h('div', {});
    const counts = {};
    for (const st of data.students) {
      const k = statusOf(a, subOf(a.id, st.studentId), st.studentId).key;
      counts[k] = (counts[k] || 0) + 1;
    }
    const toReturn = data.students.filter((st) => {
      const s = subOf(a.id, st.studentId);
      return s && s.score != null && s.status !== 'returned';
    });
    // pick who to return to (everyone marked is ticked)
    const picked = new Set(toReturn.map((st) => st.studentId));
    const returnBtn = h('button', { class: 'btn primary', disabled: !toReturn.length, title: 'Send back the ticked work, so students can see their marks' });
    const label = () => (returnBtn.textContent = `↩ Return ${picked.size === toReturn.length ? 'all marked' : 'ticked'} (${picked.size})`, (returnBtn.disabled = !picked.size));
    const pickList = toReturn.length
      ? h(
          'div',
          { class: 'chip-row return-pick', 'data-feature': 'returnmany' },
          ...toReturn.map((st) => {
            const box = h('input', { type: 'checkbox', checked: true });
            box.onchange = () => (box.checked ? picked.add(st.studentId) : picked.delete(st.studentId), label());
            return h('label', { class: 'inline chip' }, box, ` ${st.displayName} · ${fmtNum(subOf(a.id, st.studentId).score)}`);
          }),
        )
      : '';
    label();
    returnBtn.onclick = async () => {
      if (!confirm(`Return ${picked.size} marked piece${picked.size === 1 ? '' : 's'} of work? Students will see their marks and feedback.`)) return;
      returnBtn.disabled = true;
      try {
        await returnMany(backend, [...picked].map((sid) => ({ assignmentId: a.id, studentId: sid })), (n, all) => (returnBtn.textContent = `Returning ${n} / ${all}…`));
        await load();
      } catch (e) {
        showError(err, e);
      }
    };
    out.append(
      h('div', { class: 'row spread' }, h('h3', {}, a.title), h('div', { class: 'row' }, a.settings?.milestones?.length && featureOn(feats, 'milestones') && h('a', { class: 'btn small', href: `#/milestones/${classId}/${a.id}` }, 'Milestones'), h('a', { class: 'btn small', href: `#/assignment-edit/${classId}/${a.id}` }, 'Edit assignment'), h('button', { class: 'icon', title: 'Close', onclick: () => detail.replaceChildren() }, '✕'))),
      h('p', { class: 'muted' }, Object.entries(counts).map(([k, n]) => `${n} ${{ returned: 'returned', turned_in: 'handed in', late: 'late', missing: 'missing', assigned: 'not handed in yet', graded: 'marked, not returned', notassigned: 'not given it' }[k]}`).join(' · ')),
      h(
        'div',
        { class: 'row' },
        returnBtn,
        h('button', { class: 'btn', type: 'button', 'data-feature': 'bulkfeedback', title: 'One comment or rubric mark for several students', onclick: () => import('./bulkfeedback.js').then((m) => m.bulkFeedbackDialog({ backend, a, students: data.students, subOf, onDone: () => load() })) }, 'Feedback to many'),
        a.kind === 'quiz' && h('button', { class: 'btn', type: 'button', 'data-feature': 'quizanalysis', title: 'How many got each question right, and the most common wrong answers', onclick: () => import('./teachkit.js').then((m) => simBox.replaceChildren(m.questionAnalysis({ backend, a }))) }, 'Question analysis'),
        a.kind === 'quiz' && h('button', { class: 'btn', type: 'button', 'data-feature': 'worksheets', title: 'Print this quiz on paper, with an answer sheet', onclick: () => import('./worksheet.js').then((m) => m.printWorksheet(backend, a.id, a.className || '')).catch((e) => alert(e.message)) }, 'Worksheet'),
        h('a', { class: 'btn', href: `#/second-mark/${classId}/${a.id}`, 'data-feature': 'secondmark', title: 'Another teacher marks a sample without seeing the first marks' }, 'Second marking'),
        a.kind === 'code' &&
          h(
            'button',
            {
              class: 'btn',
              onclick: async (ev) => {
                ev.target.disabled = true;
                simBox.replaceChildren(h('p', { class: 'muted' }, 'Comparing…'));
                try {
                  simBox.replaceChildren(await similarity(a));
                } catch (e) {
                  simBox.replaceChildren(h('p', { class: 'error' }, e.message));
                }
                ev.target.disabled = false;
              },
            },
            '🔍 Check for copied work',
          ),
      ),
      pickList,
      mistakeBox,
      simBox,
      boardBox,
    );
    // 🧩 the checks most hand-ins fail, with a comment button each
    if (a.kind === 'code' && featureOn(feats, 'mistakes')) import('./bulkfeedback.js').then((m) => mistakeBox.replaceChildren(m.commonMistakes({ backend, a, students: data.students, subOf, onDone: () => load() }) || ''));
    // 🔒 hidden checks: the class leaderboard (only when the assignment has some)
    if (a.kind === 'code')
      backend
        .challengeBoard?.(a.id)
        .then((rows) => backend.hiddenChecks(a.id).then((hc) => hc.length && boardBox.replaceChildren(h('details', { class: 'board-details', open: true }, h('summary', {}, `Hidden checks leaderboard (${hc.length} checks · ${rows.length} tried)`), boardTable(rows)))))
        .catch(() => {});
    detail.replaceChildren(out);
    applyFeatures(out, feats);
    out.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // Compares hand-ins by the "shape" of their code (names and spacing don't matter much).
  async function similarity(a) {
    const subs = [];
    for (const st of data.students) {
      const s = subOf(a.id, st.studentId);
      if (!s || s.status === 'working') continue;
      const full = await backend.getSubmission(a.id, st.studentId);
      const code = (full?.files || []).filter((f) => !f.content.startsWith('data:') && !f.path.endsWith('/')).map((f) => f.content).join('\n');
      subs.push({ st, grams: shingles(code) });
    }
    if (subs.length < 2) return h('p', { class: 'muted' }, 'At least two students need to hand in before work can be compared.');
    const pairs = [];
    for (let i = 0; i < subs.length; i++)
      for (let j = i + 1; j < subs.length; j++) {
        const x = subs[i].grams;
        const y = subs[j].grams;
        if (!x.size || !y.size) continue;
        let same = 0;
        for (const g of x) if (y.has(g)) same++;
        pairs.push({ a: subs[i].st, b: subs[j].st, score: Math.round((same / (x.size + y.size - same)) * 100) });
      }
    pairs.sort((p, q) => q.score - p.score);
    const top = pairs.filter((p) => p.score >= 50).slice(0, 15);
    return h(
      'div',
      { class: 'similar' },
      h('p', { class: 'muted small' }, 'How alike each pair of hand-ins is (100% = the same code). Starter code that everyone shares makes everyone a little alike, so look at the highest pairs and read the code yourself.'),
      top.length
        ? h('ul', {}, top.map((p) => h('li', {}, h('span', { class: `pill ${p.score >= 80 ? 'bad' : 'wait'}` }, `${p.score}%`), ` ${p.a.displayName} ↔ ${p.b.displayName}`)))
        : h('p', {}, `No pairs are more than 50% alike (the closest pair is ${pairs[0]?.score ?? 0}%).`),
    );
  }

  load().catch((e) => showError(err, e));
  return view;
}

// Code tokens with names and numbers replaced, grouped in fives.
function shingles(code) {
  const tokens = (code.replace(/#[^\n]*|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, '').match(/[A-Za-z_]\w*|\d+(?:\.\d+)?|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|\S/g) || []).map((t) =>
    /^(if|else|elif|for|while|def|return|in|and|or|not|import|from|class|function|const|let|var|print|range|len|input|int|str|True|False|None|true|false|null)$/.test(t) ? t : /^[A-Za-z_]/.test(t) ? 'N' : /^\d/.test(t) ? '0' : /^["']/.test(t) ? 'S' : t,
  );
  const set = new Set();
  for (let i = 0; i + 5 <= tokens.length; i++) set.add(tokens.slice(i, i + 5).join(' '));
  return set;
}

// ------------------------------------------------- teacher: mark one student --

export function gradeView({ backend, page, classId, assignmentId, studentId, workspaceUrl, me }) {
  const err = errorBox();
  const heading = h('h2', {}, 'Marking');
  const body = h('div', { class: 'grade-layout' }, h('p', { class: 'muted' }, 'Loading…'));
  const nav = h('div', { class: 'row' });
  const view = page(h('p', {}, h('a', { href: `#/grades/${classId}` }, '← Gradebook')), h('div', { class: 'row spread' }, heading, nav), err, body);

  (async () => {
    const [a, gb, sub] = await Promise.all([backend.getAssignment(assignmentId), backend.gradebook(classId), backend.getSubmission(assignmentId, studentId)]);
    const st = gb.students.find((x) => x.studentId === studentId);
    if (!st) throw new Error('That student is not in this class');
    heading.textContent = `${a.title} · ${st.displayName}`;
    const idx = gb.students.indexOf(st);
    const prev = gb.students[idx - 1];
    const next = gb.students[idx + 1];
    // the marking queue: hand-ins still waiting for a mark, after this student first
    const waits = (x) => gb.submissions.some((y) => y.assignmentId === assignmentId && y.studentId === x.studentId && y.status === 'turned_in');
    const queue = [...gb.students.slice(idx + 1), ...gb.students.slice(0, idx)].filter(waits);
    const go = (x) => x && (location.hash = `#/grade/${classId}/${assignmentId}/${x.studentId}`);
    nav.replaceChildren(
      prev ? h('a', { class: 'btn', href: `#/grade/${classId}/${assignmentId}/${prev.studentId}`, title: 'Alt+←' }, `← ${prev.displayName}`) : '',
      next ? h('a', { class: 'btn', href: `#/grade/${classId}/${assignmentId}/${next.studentId}`, title: 'Alt+→' }, `${next.displayName} →`) : '',
      h('span', { class: 'muted small queue-note', 'data-feature': 'markqueue' }, queue.length ? `✍ ${queue.length} waiting to be marked · ` : '✓ Nothing else waiting · ', h('kbd', {}, 'Ctrl+Enter'), ' save, return and open the next'),
    );
    const keys = (ev) => {
      if (ev.altKey && ev.key === 'ArrowLeft') go(prev);
      else if (ev.altKey && ev.key === 'ArrowRight') go(next);
      else if ((ev.ctrlKey || ev.metaKey) && ev.key === 'Enter') {
        ev.preventDefault();
        view.querySelector('.save-return')?.click();
      }
    };
    document.addEventListener('keydown', keys);
    window.addEventListener('hashchange', () => document.removeEventListener('keydown', keys), { once: true });
    draw(a, st, sub, queue[0] || null, gb);
  })().catch((e) => showError(err, e));

  function draw(a, st, sub, next, gb) {
    const s = sub || { status: 'working', files: [], answers: {}, comments: [], rubricScores: {}, feedback: '', score: null };
    let comments = [...(s.comments || [])];
    const status = statusOf(a, sub);

    // ---- the work ----
    const work = h('div', { class: 'grade-work' });
    work.append(
      h(
        'div',
        { class: 'row' },
        pill(status),
        s.turnedInAt && h('span', { class: 'muted small' }, `Handed in ${when(s.turnedInAt)}`),
        overtime(a, s) && h('span', { class: 'pill wait', title: 'Handed in after the time limit (the quiz was open longer than allowed)' }, `⏱ Over the ${a.settings.timeLimit} min limit`),
        s.hintsUsed > 0 && h('span', { class: 'pill', title: 'Hints revealed from the hint ladder' }, `🪜 ${s.hintsUsed} hint${s.hintsUsed === 1 ? '' : 's'} used`),
        h('span', { class: 'spacer' }),
        st.workspaceId && h('a', { class: 'btn small', href: workspaceUrl(st.workspaceId), target: '_blank' }, 'Open their workspace ↗'),
      ),
    );
    if (a.kind === 'quiz') work.append(quizReview(a, s));
    else if (WORK_KINDS[a.kind]) work.append(WORK_KINDS[a.kind].teacher({ a, s, backend }));
    else {
      if (s.checkResults?.length) work.append(checksSummary(s.checkResults));
      const files = (s.files || []).filter((f) => !f.path.endsWith('/'));
      if (!files.length)
        work.append(h('p', { class: 'muted' }, sub?.status === 'working' || !sub ? 'Nothing handed in yet. You can still give a mark, e.g. for work done on paper or a missing hand-in.' : 'The hand-in has no files.'));
      for (const f of files) work.append(codeView(f, comments, () => (dirty = true), true));
    }

    // ---- marking panel ----
    const rubric = a.rubric || [];
    const rs = { ...(s.rubricScores || {}) };
    const self = selfOf(s); // 🪞 the marks they gave themselves
    const selfBox = h('div', {}, selfMarkSummary(rubric, self, rs) || '');
    const score = h('input', { type: 'number', min: 0, step: 'any', value: fmtNum(s.score ?? s.autoScore), class: 'score-input' });
    const fromRubric = () => {
      if (!rubric.length) return;
      score.value = fmtNum(rubric.reduce((n, r) => n + Number(rs[r.id] || 0), 0));
    };
    const rubricBox =
      rubric.length > 0 &&
      h(
        'div',
        { class: 'rubric' },
        h('strong', {}, 'Rubric'),
        selfBox,
        ...rubric.map((r) =>
          h(
            'label',
            { class: 'rubric-line' },
            h('span', {}, r.text, self && self.scores?.[r.id] != null ? h('span', { class: 'self-pill', title: 'The mark they gave themselves' }, ` 🪞 ${fmtNum(self.scores[r.id])}`) : ''),
            h('span', { class: 'row' }, h('input', { type: 'number', min: 0, max: r.points, step: 'any', value: fmtNum(rs[r.id]), class: 'pts', oninput: (e) => ((rs[r.id] = e.target.value === '' ? null : Number(e.target.value)), fromRubric(), selfBox.replaceChildren(selfMarkSummary(rubric, self, rs) || '')) }), h('span', { class: 'muted small' }, `/ ${fmtNum(r.points)}`), h('button', { type: 'button', class: 'btn small', title: 'Full marks', onclick: (e) => ((rs[r.id] = r.points), (e.target.closest('label').querySelector('input').value = fmtNum(r.points)), fromRubric()) }, 'Full')),
          ),
        ),
      );
    const feedback = h('textarea', { rows: 6, value: s.feedback || '', placeholder: 'Feedback for the student. Tags like {{first_name}}, {{score}} and {{grade}} are filled in when you save.' });
    const saved = h('span', { class: 'muted small' });
    let dirty = false;
    const save = async (extra = {}) => {
      err.hidden = true;
      const val = score.value.trim();
      // {{name}}, {{score}} and the other email tags work in feedback too
      const tags = tagValues({ student: st, gb: { ...gb, submissions: gb.submissions.filter((x) => !(x.assignmentId === a.id && x.studentId === st.studentId)).concat({ ...s, assignmentId: a.id, studentId: st.studentId, score: val === '' ? null : Number(val) }) }, a, className: a.className, teacherName: me?.displayName });
      if (/\{\{/.test(feedback.value)) feedback.value = fillTags(feedback.value, tags);
      const changes = { score: val === '' ? null : Number(val), feedback: feedback.value, rubricScores: rs, comments, ...extra };
      if (changes.score != null && changes.score > Number(a.points) && !confirm(`${changes.score} is more than the ${fmtNum(a.points)} points the assignment is worth. Save it anyway?`)) return false;
      try {
        const r = await backend.gradeSubmission(a.id, st.studentId, changes);
        s.status = r.status;
        saved.textContent = r.status === 'returned' ? 'Saved and returned ✓' : 'Saved ✓';
        dirty = false;
        return true;
      } catch (e) {
        showError(err, e);
        return false;
      }
    };
    const panel = h(
      'div',
      { class: 'card grade-panel' },
      h('div', { class: 'row' }, h('label', { class: 'grow' }, 'Mark', h('span', { class: 'row' }, score, h('span', { class: 'muted' }, `/ ${fmtNum(a.points)}`))), s.autoScore != null && h('span', { class: 'muted small' }, `${a.kind === 'quiz' ? 'Quiz key' : '✅ From the checks'}: ${fmtNum(s.autoScore)}`)),
      lateHint(a, s, score),
      rubricBox,
      h('label', {}, 'Feedback', feedback),
      commentBank({ backend, textarea: feedback }),
      (() => {
        const slot = h('div', { 'data-feature': 'voicefeedback' });
        import('./voice.js').then((m) => slot.replaceChildren(m.voiceRecorder({ backend, a, studentId: st.studentId })));
        return slot;
      })(),
      a.kind === 'code' && h('p', { class: 'muted small' }, 'Click a line of code to leave a comment on it. Students see comments in their editor once the work is returned.'),
      h(
        'div',
        { class: 'row' },
        h('button', { class: 'btn', onclick: () => save() }, 'Save'),
        h('button', { class: 'btn primary save-return', title: 'Ctrl+Enter', onclick: async () => (await save({ status: 'returned' })) && (next ? (location.hash = `#/grade/${classId}/${a.id}/${next.studentId}`) : (saved.textContent = 'Returned ✓ Nothing else is waiting to be marked.')) }, s.status === 'returned' ? 'Save & return again' : next ? `Save, return & next (${next.displayName})` : 'Save & return'),
      ),
      saved,
    );
    score.addEventListener('input', () => (dirty = true));
    feedback.addEventListener('input', () => (dirty = true));
    const leave = (ev) => {
      if (dirty) {
        ev.preventDefault();
        ev.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', leave);
    window.addEventListener('hashchange', () => window.removeEventListener('beforeunload', leave), { once: true });
    body.replaceChildren(work, h('div', {}, panel, privateComments({ backend, assignmentId: a.id, studentId: st.studentId, teacherView: true })));
  }
  return view;
}

/** Late work: with a "% a day" rule, how much to take off, and a button to apply it. */
export function latePenalty(a, s) {
  const per = Number(a.settings?.late?.perDay) || 0;
  const due = dueFor(a, s);
  if (!per || !due || !s?.turnedInAt || s.turnedInAt <= due) return null;
  const days = Math.ceil((new Date(s.turnedInAt) - new Date(due)) / 86400000);
  return { days, pct: Math.min(100, days * per) };
}
function lateHint(a, s, score) {
  const p = latePenalty(a, s);
  if (!p) return '';
  return h(
    'p',
    { class: 'late-hint small', 'data-feature': 'laterules' },
    `⏳ Handed in ${p.days} day${p.days === 1 ? '' : 's'} late: the late rule takes off ${p.pct}%. `,
    h('button', { type: 'button', class: 'btn small', onclick: () => score.value !== '' && ((score.value = fmtNum(Math.round(Number(score.value) * (100 - p.pct)) / 100)), score.dispatchEvent(new Event('input'))) }, `Take off ${p.pct}%`),
  );
}

function checksSummary(results) {
  const passed = results.filter((r) => r.pass).length;
  return h(
    'details',
    { class: 'checks card' },
    h('summary', {}, h('strong', {}, `Automatic checks: ${passed} of ${results.length} passed`), ' (run in the student\'s browser when they handed in)'),
    h('ul', {}, results.map((r) => h('li', {}, `${r.pass ? '✅' : '❌'} ${r.name}`, !r.pass && r.got != null && h('pre', { class: 'small' }, `Printed:\n${r.got.slice(0, 2000)}`)))),
  );
}

/** A file as numbered lines; with `editable`, clicking a line adds a comment to `comments`. */
export function codeView(f, comments, onChange, editable) {
  const box = h('div', { class: 'code-view card' }, h('div', { class: 'code-name' }, f.path));
  if (isImage(f.path)) {
    box.append(h('img', { src: imageUrl(f.path, f.content), alt: f.path, class: 'mat-img' }));
    return box;
  }
  const table = h('table', { class: 'code-lines' });
  const draw = () => {
    const lines = f.content.split('\n');
    table.replaceChildren(
      ...lines.flatMap((text, i) => {
        const n = i + 1;
        const here = comments.filter((c) => c.path === f.path && c.line === n);
        const row = h('tr', { class: here.length ? 'has-comment' : '' }, h('td', { class: 'ln' }, String(n)), h('td', { class: 'src' }, text || ' '));
        if (editable) pressable(row, { id: `line${n}`, label: `Comment on line ${n}` });
        if (editable)
          row.onclick = () => {
            const t = prompt(`Comment on line ${n} of ${f.path}:`);
            if (!t || !t.trim()) return;
            comments.push({ path: f.path, line: n, text: t.trim() });
            onChange?.();
            draw();
          };
        return [
          row,
          ...here.map((c) =>
            h(
              'tr',
              { class: 'comment-row' },
              h('td', {}),
              h(
                'td',
                {},
                h('div', { class: 'line-comment' }, '💬 ', c.text, editable && h('button', { class: 'icon', title: 'Delete comment', onclick: (e) => (e.stopPropagation(), comments.splice(comments.indexOf(c), 1), onChange?.(), draw()) }, '✕')),
              ),
            ),
          ),
        ];
      }),
    );
  };
  draw();
  box.append(h('div', { class: 'code-scroll' }, table));
  return box;
}

function quizReview(a, s) {
  const key = a.key || {};
  return h(
    'div',
    { class: 'quiz-review' },
    ...(a.quiz || []).map((q, i) => {
      const ans = s.answers?.[q.id];
      const right = key[q.id];
      let ok = false;
      let shown;
      if (isNewType(q.type)) shown = reviewAnswer(q, ans, right, s.studentId);
      else if (q.type === 'short') {
        ok = ans != null && (right || []).some((r) => r.trim().toLowerCase() === String(ans).trim().toLowerCase());
        shown = h('div', {}, h('div', {}, 'Answer: ', h('strong', {}, ans == null || ans === '' ? '(blank)' : String(ans))), h('div', { class: 'muted small' }, `Accepted: ${(right || []).join(' / ')}`));
      } else {
        const picked = q.type === 'multi' ? ans || [] : ans == null ? [] : [ans];
        const correct = q.type === 'multi' ? right || [] : right == null ? [] : [right];
        ok = picked.length > 0 && [...picked].sort().join() === [...correct].sort().join();
        shown = h('ul', { class: 'opts-review' }, q.options.map((o, j) => h('li', { class: correct.includes(j) ? 'right' : picked.includes(j) ? 'wrong' : '' }, `${picked.includes(j) ? '◉' : '○'} ${o}`, correct.includes(j) ? ' ✓' : '')));
      }
      // part marks for blanks, labels and matching
      const got = scoreQuestion(q, ans, right, s.studentId);
      const max = Number(q.points ?? 1);
      ok = got >= max;
      return h('div', { class: 'card q-review' }, h('div', { class: 'row' }, h('strong', {}, `Q${i + 1}`), h('span', { class: `pill ${ok ? 'on' : got > 0 ? 'wait' : 'bad'}` }, ok ? `✓ ${fmtNum(max)}` : `${got > 0 ? '◐' : '✗'} ${fmtNum(got)} / ${fmtNum(max)}`)), noteFrame(q.text), shown);
    }),
  );
}

// --------------------------------------------------------------- students --

/** A student's list of assignments for a class. */
export function studentWork({ backend, page, classId, workspaceUrl }) {
  const err = errorBox();
  const title = h('h2', {}, 'Assignments');
  const list = h('div', {});
  const view = page(title, err, list);
  (async () => {
    const classes = await backend.listClasses();
    const c = classes.find((x) => x.id === classId);
    if (!c) throw new Error("You aren't in this class.");
    const [items, topics, grading] = await Promise.all([backend.listAssignments(classId), backend.classTopics ? backend.classTopics(classId).catch(() => []) : [], backend.classGrading ? backend.classGrading(classId).catch(() => ({})) : {}]);
    if (grading?.showOverall && featureOn(c.features, 'gradecategories')) {
      // the student's overall grade, from returned work
      const out = h('div', {});
      const show = (p) => {
        const r = overallGrade(items, (a) => (a.mine?.status === 'returned' ? a.mine.score ?? null : null), grading, p);
        out.replaceChildren(
          h('p', { class: 'big-score' }, gradeText(r.pct)),
          r.parts.length ? h('p', { class: 'muted small' }, r.parts.filter((x) => x.pct != null).map((x) => `${x.name} (${x.weight}%): ${x.pct}%`).join(' · ')) : '',
          h('p', { class: 'muted small' }, 'From work your teacher has returned.'),
        );
      };
      const box = h('div', { class: 'card overall-card' }, h('div', { class: 'row spread' }, h('strong', {}, 'My overall grade'), periodSelect(grading, show) || ''), out);
      show(null);
      title.after(box);
    }
    const done = (x) => ['turned_in', 'returned'].includes(x?.mine?.status);
    const lockedBy = (a) => {
      const before = a.settings?.after && items.find((x) => x.id === a.settings.after);
      return before && !done(before) ? before : null;
    };
    // 🧗 the first open piece of work in the learning path is "next up"
    const nextUp = items.find((a) => a.settings?.after && !lockedBy(a) && !done(a));
    const tile = (a) => {
            const st = statusOf(a, a.mine);
            const lock = lockedBy(a);
            return h(
              'a',
              { class: `card link assign-tile${lock ? ' locked' : ''}${a === nextUp ? ' next-up' : ''}`, href: `#/assignment/${a.id}` },
              h('span', { class: 'cw-pic', title: lock ? 'Locked' : a.kind === 'quiz' ? 'Quiz' : 'Code' }, drawing(lock ? 'lock' : a.kind === 'quiz' ? 'ask' : 'code')),
              h('div', { class: 'assign-name' }, h('strong', {}, a.title), lock && h('div', { class: 'small muted' }, `Unlocks after ${lock.title}`)),
              a === nextUp ? h('span', { class: 'pill next-pill' }, 'Next up') : pill(st),
              h('div', { class: 'assign-when muted small' }, dueFor(a, a.mine) ? `Due ${when(dueFor(a, a.mine))}${a.mine?.extendedTo ? ' (more time given)' : ''}` : 'No due date'),
              a.mine?.score != null && h('div', { class: 'small' }, `Mark: `, h('strong', {}, `${fmtNum(a.mine.score)} / ${fmtNum(a.points)}`)),
              a.peerReview != null && h('div', { class: 'small peer-note' }, a.peerReview ? '🤝 Peer review is open' : '🤝 Peer review'),
            );
          };
    list.replaceChildren(
      ...(items.length
        ? groupByTopic(items, topics)
            .filter((g) => g.items.length)
            .map((g) => h('section', { class: 'cw-student-topic' }, g.topic ? h('h3', { class: 'big-h' }, g.topic) : '', h('div', { class: 'work-rows' }, ...g.items.map(tile))))
        : [h('p', { class: 'muted' }, 'No assignments yet.')]),
    );
  })().catch((e) => showError(err, e));
  return view;
}

/** One assignment for a student: instructions, the quiz or hand-in status, and the mark once returned. */
export function studentAssignment({ backend, page, id, workspaceUrl, preview = false }) {
  const err = errorBox();
  // 👁 preview: the teacher sees the student page; hand-ins and hints stay on this page
  let fake = null;
  if (preview)
    backend = Object.assign(Object.create(backend), {
      startQuiz: async () => new Date().toISOString(),
      turnIn: async (_id, { answers } = {}) => void (fake = { ...fake, status: 'turned_in', answers: answers || {}, turnedInAt: new Date().toISOString() }),
      unsubmit: async () => void (fake = { ...fake, status: 'working' }),
      revealHint: async (_id, more) => {
        const all = a.hints || [];
        fake = { ...(fake || { status: 'working' }), hintsUsed: Math.min(all.length, (fake?.hintsUsed || 0) + (more ? 1 : 0)) };
        return { total: all.length, used: fake.hintsUsed, hints: all.slice(0, fake.hintsUsed) };
      },
    });
  const heading = h('h2', {}, 'Assignment');
  const body = h('div', {});
  const back = h('a', { href: '#' }, '← My classes');
  const pcHost = h('div', {});
  const view = page(h('p', {}, back), heading, err, body, pcHost);
  if (!preview) pcHost.append(privateComments({ backend, assignmentId: id }));
  let a;
  let ws;
  let feats;
  let hintState = null;
  let tick = null;

  const load = async () => {
    a = await backend.getAssignment(id);
    a.settings ||= {};
    if (preview) a.mine = fake && fake.status !== 'working' ? fake : null;
    const cls = (await backend.listClasses()).find((c) => c.id === a.classId);
    ws = preview ? null : cls?.workspaceId;
    feats = cls?.features;
    hintState = a.hintCount && featureOn(feats, 'hintladder') ? await backend.revealHint(a.id, false).catch(() => null) : null;
    const siblings = await backend.listAssignments(a.classId).catch(() => []);
    a.peerReview = siblings.find((x) => x.id === id)?.peerReview ?? null;
    const before = a.settings.after && siblings.find((x) => x.id === a.settings.after);
    a.lockedBy = before && !['turned_in', 'returned'].includes(before.mine?.status) ? before : null;
    if (!preview) dispatchEvent(new CustomEvent('cc-class', { detail: a.classId })); // so the class's tabs show
    back.href = preview ? `#/assignment-edit/${a.classId}/${a.id}` : `#/work/${a.classId}`;
    back.textContent = preview ? '← Back to editing' : `← ${a.className} assignments`;
    heading.textContent = a.title;
    draw();
  };

  function draw() {
    const s = a.mine;
    const st = statusOf(a, s);
    const parts = [
      h('div', { class: 'row' }, pill(st), h('span', { class: 'muted' }, dueFor(a, s) ? `Due ${when(dueFor(a, s))}${s?.extendedTo ? ' (more time given)' : ''}` : 'No due date'), h('span', { class: 'muted' }, `· ${fmtNum(a.points)} points`)),
    ];
    // ⏳ ask for more time: work with a due date that isn't marked yet
    if (!preview && a.dueAt && s?.status !== 'returned' && featureOn(feats, 'extensions')) {
      const slot = h('div', {});
      import('./teachkit.js').then((m) => slot.replaceChildren(m.extensionBox({ backend, a, onChange: (to) => { if (a.mine?.extendedTo !== to) { a.mine = { ...(a.mine || { status: 'working' }), extendedTo: to }; draw(); } } })));
      parts.push(slot);
    }
    if (s?.status === 'returned') parts.push(resultCard(a, s));
    if (s?.status === 'returned' && !preview && featureOn(feats, 'voicefeedback')) {
      const slot = h('div', {});
      import('./voice.js').then((m) => slot.replaceChildren(m.voicePlayer({ backend, a })));
      parts.push(slot);
    }
    if (s?.status === 'returned' && a.kind === 'quiz' && !preview && featureOn(feats, 'retrywrong')) {
      const slot = h('div', {});
      import('./mylearning.js').then((m) => slot.replaceChildren(m.practiceCard({ backend, a, s })));
      parts.push(slot);
    }
    if (preview) parts.unshift(previewBanner());
    // 🔊 read along with the instructions (and tips for the class's coding words)
    const readAlong = (card) => (featureOn(feats, 'readalong') && import('./readalong.js').then((m) => m.withReadAlong({ card, backend, classId: a.classId, feats })), card);
    if (a.lockedBy) parts.push(h('div', { class: 'card path-lock' }, h('p', {}, `🔒 This unlocks after `, h('a', { href: `#/assignment/${a.lockedBy.id}` }, a.lockedBy.title), '. Hand that in first, then come back.')));
    if (a.peerReview != null) parts.push(h('div', { class: 'card peer-cta' }, h('p', {}, a.peerReview ? "🤝 Peer review is open: read classmates' work and give them kind, useful feedback." : '🤝 Peer review has closed. You can still read what classmates said about your work.'), h('a', { class: 'btn primary', href: `#/peer/${a.id}` }, a.peerReview ? 'Review classmates’ work' : 'See the feedback')));
    const lv = a.settings.levels;
    if (lv && (lv.easy || lv.hard) && featureOn(feats, 'levels')) {
      // three levels of the same task: the student picks one (remembered on this device)
      const LKEY = `classcode_level_${a.id}`;
      const texts = { easy: lv.easy, standard: a.instructions, hard: lv.hard };
      const frame = h('div', {});
      const btns = h('div', { class: 'levels', role: 'group', 'aria-label': 'Level' });
      const choose = (k) => {
        try {
          localStorage.setItem(LKEY, k);
        } catch {}
        btns.replaceChildren(...[['easy', '🌱 Easier'], ['standard', '⭐ Standard'], ['hard', '🌶 Challenge']].filter(([x]) => texts[x]?.trim()).map(([x, label]) => h('button', { type: 'button', class: `btn small${x === k ? ' primary' : ''}`, 'aria-pressed': String(x === k), onclick: () => choose(x) }, label)));
        frame.replaceChildren(noteFrame(texts[k] || ''));
      };
      let start = 'standard';
      try {
        start = localStorage.getItem(LKEY) || 'standard';
      } catch {}
      choose(texts[start]?.trim() ? start : 'standard');
      parts.push(readAlong(h('div', { class: 'card' }, h('p', { class: 'muted small' }, 'Pick the level that suits you. You can change it any time.'), btns, frame)));
    } else if (a.instructions.trim()) parts.push(readAlong(h('div', { class: 'card' }, noteFrame(a.instructions))));
    if (a.attachments?.length) parts.push(attachmentsView(a.attachments));
    if (a.settings?.milestones?.length && !preview && featureOn(feats, 'milestones')) {
      const slot = h('div', {});
      import('./milestones.js').then((m) => slot.replaceChildren(m.stagesCard({ backend, a, locked: s?.status === 'returned' })));
      parts.push(slot);
    }
    if (hintState?.total && s?.status !== 'returned') parts.push(hintCard());
    if (a.kind === 'quiz') parts.push(quizForm());
    else if (WORK_KINDS[a.kind]) parts.push(WORK_KINDS[a.kind].student({ a, s, backend, reload: () => load(), unsubmit: unsubmitBtn, err, feats }));
    else {
      parts.push(
        h(
          'div',
          { class: 'card' },
          h('p', {}, s?.status === 'turned_in' ? `You handed this in ${when(s.turnedInAt)}.` : `Open your workspace, press Start in the Work tab to get the ${a.folder ? `"${a.folder}" folder` : 'files'}, and hand it in from there when you're done.`),
          h(
            'div',
            { class: 'row' },
            ws && h('a', { class: 'btn primary', href: workspaceUrl(ws) + `&assignment=${encodeURIComponent(a.id)}` }, 'Open in my workspace'),
            s?.status === 'turned_in' && unsubmitBtn(),
          ),
        ),
      );
      if (s?.files?.length && s.status !== 'working') parts.push(h('details', { class: 'card' }, h('summary', {}, `What you handed in (${s.files.filter((f) => !f.path.endsWith('/')).length} files)`), ...s.files.filter((f) => !f.path.endsWith('/')).map((f) => codeView(f, s.comments || [], null, false))));
    }
    body.replaceChildren(...parts);
  }

  // 👁 the preview's top card, with the marks a practice quiz would get
  function previewBanner() {
    const s = a.mine;
    let mark = '';
    if (a.kind === 'quiz' && s?.answers) {
      const got = (a.quiz || []).reduce((t, q) => t + scoreQuestion(q, s.answers[q.id], a.key?.[q.id]), 0);
      const max = (a.quiz || []).reduce((t, q) => t + Number(q.points ?? 1), 0);
      mark = h('details', { open: true }, h('summary', {}, `Auto-marked: ${fmtNum(got)} / ${fmtNum(max)}`), quizReview(a, s));
    }
    return h(
      'div',
      { class: 'card preview-banner' },
      h('div', { class: 'row spread' }, h('strong', {}, 'Student preview'), s && h('button', { class: 'btn small', type: 'button', onclick: () => ((fake = null), load()) }, '↺ Start again')),
      h('p', { class: 'muted small' }, 'This is what students see. Nothing you do here is saved or handed in.'),
      mark,
    );
  }

  const unsubmitBtn = () =>
    h(
      'button',
      {
        class: 'btn',
        onclick: async () => {
          if (!confirm('Take back your hand-in so you can change it? Remember to hand it in again.')) return;
          try {
            await backend.unsubmit(a.id);
            await load();
          } catch (e) {
            showError(err, e);
          }
        },
      },
      'Unsubmit',
    );

  function hintCard() {
    const left = hintState.total - hintState.used;
    return h(
      'div',
      { class: 'card hint-ladder' },
      h('h3', {}, 'Hints'),
      hintState.hints.length ? h('ol', {}, hintState.hints.map((x) => h('li', {}, noteFrame(x)))) : h('p', { class: 'muted small' }, 'Stuck? Try first, then reveal a hint. Each one helps a bit more. Your teacher can see how many you used.'),
      left > 0
        ? h(
            'button',
            {
              class: 'btn',
              type: 'button',
              onclick: async () => {
                try {
                  hintState = await backend.revealHint(a.id, true);
                  draw();
                } catch (e) {
                  showError(err, e);
                }
              },
            },
            hintState.used ? `Show the next hint (${left} left)` : `Show a hint (${left} available)`,
          )
        : h('p', { class: 'muted small' }, 'That was the last hint.'),
    );
  }

  function quizForm() {
    const s = a.mine;
    const locked = s?.status === 'turned_in' || s?.status === 'returned';
    const timed = !locked && a.settings.timeLimit > 0 && featureOn(feats, 'quiztimer');
    clearInterval(tick);
    if (timed && !s?.startedAt)
      return h(
        'div',
        { class: 'card quiz-start' },
        h('h3', {}, `This quiz has a ${a.settings.timeLimit}-minute time limit${a.settings.extraTime ? ` (with your ${a.settings.extraTime}% extra time)` : ''}`),
        h('p', {}, `The clock starts when you press Start and keeps going even if you close the page. When time is up, your answers are handed in automatically. ${a.quiz.length} question${a.quiz.length === 1 ? '' : 's'}.`),
        h(
          'button',
          {
            class: 'btn primary',
            type: 'button',
            onclick: async () => {
              try {
                const at = await backend.startQuiz(a.id);
                a.mine = { ...(a.mine || { status: 'working' }), startedAt: at };
                draw();
              } catch (e) {
                showError(err, e);
              }
            },
          },
          'Start the quiz',
        ),
      );
    const draftKey = `classcode_quiz_${a.id}`;
    let answers = {};
    try {
      answers = (locked ? s.answers : JSON.parse(localStorage.getItem(draftKey) || 'null') || s?.answers) || {};
    } catch {}
    const keep = () => {
      try {
        localStorage.setItem(draftKey, JSON.stringify(answers));
      } catch {}
    };
    const handIn = async () => {
      clearInterval(tick);
      try {
        await backend.turnIn(a.id, { answers });
        try {
          localStorage.removeItem(draftKey);
        } catch {}
        await load();
      } catch (e) {
        showError(err, e);
      }
    };
    let clock = '';
    if (timed) {
      const end = new Date(s.startedAt).getTime() + a.settings.timeLimit * 60000;
      clock = h('div', { class: 'quiz-clock', role: 'timer', 'aria-live': 'off' });
      const show = () => {
        const ms = end - Date.now();
        if (ms <= 0) {
          clock.textContent = "⏱ Time's up. Handing in your answers…";
          handIn();
          return false;
        }
        const m = Math.floor(ms / 60000);
        const sec = Math.floor((ms % 60000) / 1000);
        clock.textContent = `⏱ ${m}:${String(sec).padStart(2, '0')} left`;
        clock.classList.toggle('low', ms < 60000);
        return true;
      };
      if (show())
        tick = setInterval(() => {
          if (!clock.isConnected || !show()) clearInterval(tick);
        }, 1000);
    }
    const form = h('form', {
      class: 'quiz',
      onsubmit: async (ev) => {
        ev.preventDefault();
        const blank = a.quiz.filter((q) => answers[q.id] == null || answers[q.id] === '' || (Array.isArray(answers[q.id]) && !answers[q.id].length)).length;
        if (a.settings?.checklist?.length) {
          if (blank && !confirm(`You haven't answered ${blank} question${blank === 1 ? '' : 's'}. Hand in anyway?`)) return;
          if (!(await askChecklist(a.settings.checklist))) return;
        } else if (!confirm(blank ? `You haven't answered ${blank} question${blank === 1 ? '' : 's'}. Hand in anyway?` : 'Hand in your answers?')) return;
        return handIn();
      },
    });
    if (clock) form.append(clock);
    const shuffled = a.settings.shuffle && featureOn(feats, 'quiztimer');
    const order = shuffled ? seededOrder(a.quiz.length, `${ws || ''}:${a.id}`).map((i) => a.quiz[i]) : a.quiz;
    order.forEach((q, i) => {
      const name = 'q' + q.id;
      let input;
      if (isNewType(q.type)) input = answerInput(q, answers[q.id], (v) => ((answers[q.id] = v), keep()), locked, `${ws || ''}:${q.id}`);
      else if (q.type === 'short') {
        input = h('input', { value: answers[q.id] ?? '', disabled: locked, placeholder: 'Your answer', oninput: (e) => ((answers[q.id] = e.target.value), keep()) });
      } else {
        input = h(
          'div',
          { class: 'opts' },
          (shuffled ? seededOrder(q.options.length, `${ws || ''}:${q.id}`) : q.options.map((o, j) => j)).map((j) => [q.options[j], j]).map(([o, j]) =>
            h(
              'label',
              { class: 'inline opt' },
              h('input', {
                type: q.type === 'multi' ? 'checkbox' : 'radio',
                name,
                disabled: locked,
                checked: q.type === 'multi' ? (answers[q.id] || []).includes(j) : answers[q.id] === j,
                onchange: (e) => {
                  if (q.type === 'multi') {
                    const set = new Set(answers[q.id] || []);
                    e.target.checked ? set.add(j) : set.delete(j);
                    answers[q.id] = [...set].sort((x, y) => x - y);
                  } else answers[q.id] = j;
                  keep();
                },
              }),
              o,
            ),
          ),
        );
      }
      form.append(h('fieldset', { class: 'card q' }, h('legend', {}, `Question ${i + 1}`, h('span', { class: 'muted small' }, ` · ${fmtNum(q.points ?? 1)} pt${Number(q.points ?? 1) === 1 ? '' : 's'}${q.type === 'multi' ? ' · choose all that are right' : ''}`)), noteFrame(q.text), input));
    });
    form.append(h('div', { class: 'row' }, !locked && h('button', { class: 'btn primary', type: 'submit' }, 'Hand in'), s?.status === 'turned_in' && unsubmitBtn(), locked && h('span', { class: 'muted' }, s.status === 'returned' ? 'Marked and returned.' : 'Handed in. Your teacher will return your mark.')));
    return form;
  }

  load().catch((e) => showError(err, e));
  return view;
}

function resultCard(a, s) {
  const pct = percent(s.score, a.points);
  return h(
    'div',
    { class: 'card result' },
    h('div', { class: 'row' }, h('span', { class: 'big-score' }, s.score == null ? 'No mark' : `${fmtNum(s.score)} / ${fmtNum(a.points)}`), pct != null && h('span', { class: 'pill on' }, `${pct}% · ${letter(pct)}`)),
    (a.rubric || []).length > 0 &&
      h('ul', { class: 'rubric-result' }, a.rubric.map((r) => h('li', {}, `${r.text}: `, h('strong', {}, `${fmtNum(s.rubricScores?.[r.id] ?? 0)} / ${fmtNum(r.points)}`), selfOf(s)?.scores?.[r.id] != null ? h('span', { class: 'muted small' }, ` (you said ${fmtNum(selfOf(s).scores[r.id])})`) : ''))),
    s.feedback && h('div', { class: 'feedback' }, h('strong', {}, 'Feedback'), h('div', { class: 'msg-body' }, s.feedback)),
    (s.comments || []).length > 0 && h('p', { class: 'muted small' }, `💬 ${s.comments.length} comment${s.comments.length === 1 ? '' : 's'} on your code: see below, or in your workspace editor.`),
  );
}
