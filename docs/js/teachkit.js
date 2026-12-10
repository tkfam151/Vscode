// Teaching tools (Batch BB):
//  🗂 rubric bank     — save a rubric, use a saved one, share them with the school
//  ⏳ more time        — students ask for an extension; teachers approve or decline
//  📊 question analysis — % right per quiz question and the most common wrong answers
//  🧾 second marking   — another teacher marks a sample without seeing the first marks
//  📝 lesson log       — a dated record of a lesson, saved with one click

import { h } from './assignments.js';
import { scoreQuestion } from './quizscore.js';

const errorBox = () => h('p', { class: 'error', role: 'alert', hidden: true });
const showError = (box, e) => {
  box.textContent = e.message;
  box.hidden = false;
};
const fmt = (n) => (n == null || n === '' ? '–' : String(Math.round(Number(n) * 100) / 100));
const when = (t) => (t ? new Date(t).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
const day = (t) => (t ? new Date(t).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : '');
const esc = (x) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// ------------------------------------------------------------ rubric bank --

/** Buttons under the rubric editor: use a saved rubric, or save this one. */
export function rubricBankRow({ backend, getRubric, setRubric }) {
  const msg = h('span', { class: 'muted small', role: 'status' });
  const pick = h('select', { 'aria-label': 'Saved rubrics' }, h('option', { value: '' }, '📂 Use a saved rubric…'));
  let list = [];
  const loadList = async () => {
    list = await backend.rubricBank().catch(() => []);
    pick.replaceChildren(
      h('option', { value: '' }, list.length ? '📂 Use a saved rubric…' : '📂 No saved rubrics yet'),
      ...list.map((r) => h('option', { value: r.id }, `${r.name} (${r.rubric.length} criteria${r.mine ? '' : ` · ${r.ownerName}`})`)),
    );
  };
  pick.addEventListener('focus', loadList, { once: true });
  pick.onchange = () => {
    const r = list.find((x) => x.id === pick.value);
    pick.value = '';
    if (!r) return;
    if (getRubric().some((x) => x.text?.trim()) && !confirm(`Replace this rubric with "${r.name}"?`)) return;
    setRubric(r.rubric.map((x) => ({ ...x, id: Math.random().toString(36).slice(2, 10) })));
    msg.textContent = `✓ Using "${r.name}"`;
  };
  const saveBtn = h(
    'button',
    {
      type: 'button',
      class: 'btn small',
      onclick: async () => {
        const rubric = getRubric().filter((r) => r.text?.trim());
        if (!rubric.length) return (msg.textContent = 'Write at least one criterion first.');
        const name = prompt('A name for this rubric, e.g. "Python project (10 marks)":');
        if (!name?.trim()) return;
        const shared = confirm('Share it with the other teachers in your school?\n\nOK = share · Cancel = only me');
        try {
          await backend.saveRubric(name.trim(), rubric, shared);
          msg.textContent = `✓ Saved "${name.trim()}"${shared ? ' and shared' : ''}`;
          await loadList();
        } catch (e) {
          msg.textContent = '⚠ ' + e.message;
        }
      },
    },
    '💾 Save to my rubrics',
  );
  const manage = h('a', { href: '#/rubrics', class: 'small' }, 'Manage');
  return h('div', { class: 'row rubric-bank', 'data-feature': 'rubricbank' }, pick, saveBtn, manage, msg);
}

/** #/rubrics: the teacher's saved rubrics (rename, share, delete) and the school's shared ones. */
export function rubricBankView({ backend, page }) {
  const err = errorBox();
  const body = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  const load = async () => {
    const list = await backend.rubricBank();
    if (!list.length) return body.replaceChildren(h('p', { class: 'muted' }, 'No saved rubrics yet. In an assignment, write a rubric and press 💾 Save to my rubrics.'));
    body.replaceChildren(
      ...list.map((r) =>
        h(
          'div',
          { class: 'card rubric-saved' },
          h(
            'div',
            { class: 'row spread' },
            h('strong', {}, r.name),
            r.mine
              ? h(
                  'div',
                  { class: 'row' },
                  h('label', { class: 'inline small' }, h('input', { type: 'checkbox', checked: r.shared || null, onchange: (e) => backend.saveRubric(r.name, r.rubric, e.target.checked, r.id).catch((x) => showError(err, x)) }), ' Shared with my school'),
                  h('button', { class: 'btn small', type: 'button', onclick: async () => { const n = prompt('New name:', r.name); if (n?.trim()) { await backend.saveRubric(n.trim(), r.rubric, r.shared, r.id).catch((x) => showError(err, x)); load(); } } }, 'Rename'),
                  h('button', { class: 'btn small danger', type: 'button', onclick: async () => { if (confirm(`Delete "${r.name}"? Assignments that already use it keep their copy.`)) { await backend.deleteRubric(r.id).catch((x) => showError(err, x)); load(); } } }, 'Delete'),
                )
              : h('span', { class: 'muted small' }, `Shared by ${r.ownerName}`),
          ),
          h('ul', { class: 'small' }, r.rubric.map((c) => h('li', {}, `${c.text} · ${fmt(c.points)} pts`))),
        ),
      ),
    );
  };
  load().catch((e) => showError(err, e));
  return page(h('p', {}, h('a', { href: '#' }, '← Home')), h('h2', {}, '🗂 My rubrics'), h('p', { class: 'muted' }, 'Rubrics you saved, and ones other teachers in your school shared. Use them from the rubric part of any assignment.'), err, body);
}

// --------------------------------------------------------- ask for more time --

/** On a student's assignment page: ask for more time, and see the answer. */
export function extensionBox({ backend, a, onChange }) {
  const box = h('div', { class: 'card extension-box', 'data-feature': 'extensions' });
  const draw = (r) => {
    const days = h('input', { type: 'number', min: 1, max: 30, value: r?.days || 2, class: 'pts', 'aria-label': 'Days' });
    const reason = h('textarea', { rows: 2, maxlength: 300, placeholder: 'Why do you need more time? e.g. "I was ill on Monday and Tuesday."' });
    const msg = h('p', { class: 'small', role: 'status' });
    const form = h(
      'details',
      {},
      h('summary', {}, r ? '⏳ Ask again for more time' : '⏳ Ask for more time'),
      h('div', { class: 'row' }, h('label', {}, 'Days ', days), reason),
      h(
        'button',
        {
          class: 'btn small primary',
          type: 'button',
          onclick: async () => {
            try {
              const res = await backend.requestExtension(a.id, Number(days.value), reason.value);
              draw(res);
            } catch (e) {
              msg.textContent = '⚠ ' + e.message;
            }
          },
        },
        'Send to my teacher',
      ),
      msg,
    );
    const status =
      r &&
      h(
        'p',
        { class: `ext-status ${r.status}` },
        r.status === 'pending'
          ? `⏳ You asked for ${r.days} more day${r.days === 1 ? '' : 's'} on ${day(r.createdAt)}. Waiting for your teacher.`
          : r.status === 'approved'
            ? `✅ Your teacher gave you more time: it's now due ${when(r.extendedTo)}.`
            : `✗ Your teacher said no to more time.`,
        r.reply ? h('span', { class: 'muted' }, ` “${r.reply}”`) : '',
      );
    box.replaceChildren(...[status, r?.status === 'pending' ? null : form].filter(Boolean));
    if (r?.status === 'approved') onChange?.(r.extendedTo);
  };
  backend
    .myExtension(a.id)
    .then(draw)
    .catch(() => draw(null));
  return box;
}

/** The teacher's list of requests for more time (class → 📝 Work). */
export function extensionsCard({ backend, classId }) {
  const err = errorBox();
  const list = h('div', {});
  const head = h('h3', {}, '⏳ Requests for more time');
  const load = async () => {
    const rows = await backend.classExtensions(classId);
    const waiting = rows.filter((r) => r.status === 'pending').length;
    head.textContent = `⏳ Requests for more time${waiting ? ` (${waiting} waiting)` : ''}`;
    if (!rows.length) return list.replaceChildren(h('p', { class: 'muted small' }, 'None yet. Students can ask from the page of any work with a due date.'));
    list.replaceChildren(
      ...rows.map((r) => {
        const days = h('input', { type: 'number', min: 1, max: 60, value: r.days, class: 'pts', 'aria-label': 'Days to give' });
        const reply = h('input', { placeholder: 'A note back (optional)', maxlength: 300 });
        const decide = async (approve) => {
          try {
            await backend.decideExtension(r.id, approve, Number(days.value), reply.value);
            load();
          } catch (e) {
            showError(err, e);
          }
        };
        return h(
          'div',
          { class: `ext-row ${r.status}` },
          h('div', {}, h('strong', {}, r.studentName), ' · ', r.title, h('span', { class: 'muted small' }, ` · due ${when(r.dueAt)}`)),
          h('div', { class: 'small' }, `Asked for ${r.days} day${r.days === 1 ? '' : 's'}: “${r.reason}”`),
          r.status === 'pending'
            ? h('div', { class: 'row' }, h('label', { class: 'small' }, 'Give ', days, ' days'), reply, h('button', { class: 'btn small primary', type: 'button', onclick: () => decide(true) }, '✓ Give more time'), h('button', { class: 'btn small', type: 'button', onclick: () => decide(false) }, 'Say no'))
            : h('div', { class: 'muted small' }, r.status === 'approved' ? `✅ Given: now due ${when(r.extendedTo)}` : '✗ Declined', r.reply ? ` · “${r.reply}”` : ''),
        );
      }),
    );
  };
  load().catch((e) => showError(err, e));
  return h('div', { class: 'card extensions-card', 'data-feature': 'extensions' }, head, err, list);
}

// ------------------------------------------------------- question analysis --

const answerText = (x) => {
  if (x == null || x === '') return '(blank)';
  if (Array.isArray(x)) return x.map((v) => (typeof v === 'object' ? JSON.stringify(v) : String(v))).join(', ');
  if (typeof x === 'object') return JSON.stringify(x);
  return String(x);
};

/** Per question: how many got it right, and the most common wrong answers. */
export function questionAnalysis({ backend, a }) {
  const box = h('div', { class: 'card qa-card' }, h('p', { class: 'muted' }, 'Working it out…'));
  Promise.all([backend.getAssignment(a.id), backend.quizAnswers(a.id)])
    .then(([full, subs]) => {
      const qs = (full.quiz || []).filter((q) => q.type !== 'text' && q.type !== 'section');
      if (!subs.length) return box.replaceChildren(h('p', { class: 'muted' }, 'Nobody has handed this quiz in yet.'));
      const key = full.key || {};
      const rows = qs.map((q, i) => {
        const pts = Number(q.points ?? 1) || 1;
        let right = 0;
        let answered = 0;
        const wrong = new Map();
        for (const s of subs) {
          const ans = s.answers?.[q.id];
          if (ans != null && ans !== '') answered++;
          const got = scoreQuestion(q, ans, key[q.id], s.studentId);
          if (got >= pts) right++;
          else {
            const t = answerText(ans).trim().toLowerCase().slice(0, 120);
            wrong.set(t, (wrong.get(t) || 0) + 1);
          }
        }
        const pct = Math.round((right / subs.length) * 100);
        const top = [...wrong].sort((x, y) => y[1] - x[1]).slice(0, 3);
        return { q, i, pct, right, answered, top };
      });
      const hardest = [...rows].sort((x, y) => x.pct - y.pct)[0];
      box.replaceChildren(
        h('h4', {}, `📊 Question analysis · ${subs.length} handed in`),
        hardest && hardest.pct < 60 ? h('p', { class: 'small' }, `Hardest: question ${hardest.i + 1} (${hardest.pct}% right). Worth going over again.`) : h('p', { class: 'muted small' }, 'No question was got wrong by most of the class.'),
        h(
          'table',
          { class: 'grid-table qa-table' },
          h('thead', {}, h('tr', {}, ['#', 'Question', 'Right', 'Most common wrong answers'].map((x) => h('th', {}, x)))),
          h(
            'tbody',
            {},
            rows.map((r) =>
              h(
                'tr',
                { class: r.pct < 50 ? 'low' : '' },
                h('td', {}, String(r.i + 1)),
                h('td', {}, String(r.q.template || r.q.text || '').slice(0, 120)),
                h('td', {}, h('span', { class: 'bar-cell' }, h('span', { class: 'bar', style: `width:${r.pct}%` }), `${r.pct}%`)),
                h('td', { class: 'small' }, r.top.length ? r.top.map(([t, n]) => h('span', { class: 'qa-wrong' }, h('code', {}, t), ` × ${n}`)) : h('span', { class: 'muted' }, '–')),
              ),
            ),
          ),
        ),
        rows.some((r) => r.q.type === 'calc') ? h('p', { class: 'muted small' }, '🎲 Questions with variants: each student had their own numbers, so wrong answers differ.') : '',
      );
    })
    .catch((e) => box.replaceChildren(h('p', { class: 'error' }, e.message)));
  return box;
}

// ----------------------------------------------------------- second marking --

/** #/second-mark/<classId>/<assignmentId>: pick a sample, mark it blind, then compare. */
export function secondMarkView({ backend, page, classId, assignmentId, me }) {
  const err = errorBox();
  const title = h('h2', {}, '🧾 Second marking');
  const body = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  let reveal = false;
  const load = async () => {
    const [a, gb, marks] = await Promise.all([backend.getAssignment(assignmentId), backend.gradebook(classId), backend.secondMarks(assignmentId)]);
    title.textContent = `🧾 Second marking · ${a.title}`;
    const sample = a.settings?.secondMark?.sample || [];
    const subOf = (sid) => gb.submissions.find((s) => s.assignmentId === assignmentId && s.studentId === sid);
    const nameOf = (sid) => gb.students.find((s) => s.studentId === sid)?.displayName || '';
    const handed = gb.students.filter((st) => ['turned_in', 'returned'].includes(subOf(st.studentId)?.status));
    // 1. the sample
    const picks = new Set(sample);
    const pickBox = h(
      'details',
      { class: 'card', open: !sample.length || null },
      h('summary', {}, h('strong', {}, `1. The sample (${sample.length})`)),
      h('p', { class: 'muted small' }, 'Pick the work to be marked again. A good sample has high, middle and low marks.'),
      h(
        'div',
        { class: 'chip-row' },
        handed.map((st) => h('label', { class: 'inline chip' }, h('input', { type: 'checkbox', checked: picks.has(st.studentId) || null, onchange: (e) => (e.target.checked ? picks.add(st.studentId) : picks.delete(st.studentId)) }), ` ${st.displayName}`)),
      ),
      h(
        'div',
        { class: 'row' },
        h('button', { class: 'btn small', type: 'button', onclick: (e) => { const all = handed.map((s) => s.studentId).sort(() => Math.random() - 0.5).slice(0, 5); picks.clear(); all.forEach((x) => picks.add(x)); e.target.closest('details').querySelectorAll('input[type=checkbox]').forEach((b, i) => (b.checked = picks.has(handed[i].studentId))); } }, '🎲 Pick 5 at random'),
        h('button', { class: 'btn small primary', type: 'button', onclick: async () => { try { await backend.setSecondMarkSample(assignmentId, [...picks]); load(); } catch (e) { showError(err, e); } } }, 'Save the sample'),
      ),
      !handed.length && h('p', { class: 'muted' }, 'Nothing has been handed in yet.'),
    );
    // 2. my marks (blind)
    const mine = new Map(marks.filter((m) => m.markerId === me.id).map((m) => [m.studentId, m]));
    const markRows = sample.map((sid) => {
      const m = mine.get(sid);
      const score = h('input', { type: 'number', min: 0, max: a.points, step: 'any', value: m?.score ?? '', class: 'pts', 'aria-label': `Mark for ${nameOf(sid)}` });
      const note = h('input', { value: m?.note || '', maxlength: 1000, placeholder: 'Note (optional)' });
      const saved = h('span', { class: 'muted small' }, m ? '✓' : '');
      return h(
        'div',
        { class: 'sm-row' },
        h('strong', {}, nameOf(sid)),
        h('a', { href: `#/grade/${classId}/${assignmentId}/${sid}`, target: '_blank', rel: 'noopener', class: 'small', title: 'Opens the marking page in a new tab (it shows the first mark, so look only at the work)' }, '📄 Look at the work'),
        h('label', { class: 'small' }, score, ` / ${fmt(a.points)}`),
        note,
        h('button', { class: 'btn small', type: 'button', onclick: async () => { try { await backend.saveSecondMark(assignmentId, sid, score.value === '' ? null : Number(score.value), {}, note.value); saved.textContent = '✓ saved'; } catch (e) { showError(err, e); } } }, 'Save'),
        saved,
      );
    });
    const done = sample.length && sample.every((sid) => mine.has(sid));
    // 3. compare
    const compare = h(
      'div',
      { class: 'card' },
      h('h3', {}, '3. Compare'),
      !done && !reveal
        ? h('div', {}, h('p', { class: 'muted small' }, 'The first marks stay hidden here until you have marked the whole sample, so they don\'t sway you.'), h('button', { class: 'btn small', type: 'button', onclick: () => ((reveal = true), load()) }, 'Show them anyway'))
        : h(
            'table',
            { class: 'grid-table' },
            h('thead', {}, h('tr', {}, ['Student', 'First mark', ...new Set(marks.map((m) => m.markerName)), 'Biggest difference'].map((x) => h('th', {}, x)))),
            h(
              'tbody',
              {},
              sample.map((sid) => {
                const first = subOf(sid)?.score;
                const markers = [...new Set(marks.map((m) => m.markerName))];
                const vals = markers.map((n) => marks.find((m) => m.studentId === sid && m.markerName === n)?.score);
                const all = [first, ...vals].filter((v) => v != null).map(Number);
                const diff = all.length > 1 ? Math.max(...all) - Math.min(...all) : null;
                const big = diff != null && a.points && diff / a.points > 0.1;
                return h('tr', { class: big ? 'low' : '' }, h('td', {}, nameOf(sid)), h('td', {}, fmt(first)), ...vals.map((v) => h('td', {}, fmt(v))), h('td', {}, diff == null ? '–' : `${fmt(diff)}${big ? ' ⚠ more than 10%' : ''}`));
              }),
            ),
          ),
    );
    body.replaceChildren(
      pickBox,
      h('div', { class: 'card' }, h('h3', {}, '2. Your marks'), sample.length ? h('p', { class: 'muted small' }, 'Mark each piece on its own. Any teacher of this class can be the second marker.') : h('p', { class: 'muted' }, 'Save a sample first.'), ...markRows),
      compare,
    );
  };
  load().catch((e) => showError(err, e));
  return page(h('p', {}, h('a', { href: `#/grades/${classId}?a=${assignmentId}` }, "← Gradebook")), title, h('p', { class: 'muted' }, 'A second teacher marks a sample of the work without seeing the first marks, then you compare. Differences of more than 10% are flagged.'), err, body);
}

// --------------------------------------------------------------- lesson log --

/** Gathers what happened today: objective, steps, who was there, the latest poll or exit ticket, help asked for. */
async function gatherLesson(backend, classId) {
  const today = new Date().toLocaleDateString('en-CA');
  const isToday = (t) => t && new Date(t).toLocaleDateString('en-CA') === today;
  const [roster, state, att, poll, help] = await Promise.all([
    backend.getRoster(classId),
    backend.classState(classId).catch(() => null),
    backend.attendance(classId, 1).catch(() => []),
    backend.currentPoll ? backend.currentPoll(classId).catch(() => null) : null,
    backend.helpRequests ? backend.helpRequests(classId, true).catch(() => []) : [],
  ]);
  const byWs = new Map(roster.students.map((s) => [s.workspaceId, s.displayName]));
  const here = att.filter((x) => String(x.day) === today && byWs.has(x.workspaceId));
  const pollToday = poll && isToday(poll.createdAt) ? poll : null;
  const answers = pollToday && backend.pollAnswers ? await backend.pollAnswers(pollToday.id).catch(() => []) : [];
  return {
    date: new Date().toISOString(),
    objective: state?.objective || '',
    steps: (state?.steps || []).map((s) => s.name).filter(Boolean),
    present: here.map((x) => ({ name: byWs.get(x.workspaceId), minutes: x.minutes || 0 })).sort((a, b) => a.name.localeCompare(b.name)),
    absent: roster.students.filter((s) => !here.some((x) => x.workspaceId === s.workspaceId)).map((s) => s.displayName),
    poll: pollToday ? { question: pollToday.question, kind: pollToday.kind, counts: pollToday.counts || {}, total: pollToday.total, answers: answers.slice(0, 60).map((x) => ({ name: x.name, answer: String(x.answer).slice(0, 500) })) } : null,
    help: help.filter((r) => isToday(r.createdAt)).slice(0, 40).map((r) => ({ name: r.studentName, message: String(r.message || '').slice(0, 300), status: r.status })),
  };
}

/** The 📝 Save lesson log button for the class's Live lesson tab. */
export function lessonLogButton({ backend, classId }) {
  const msg = h('span', { class: 'muted small', role: 'status' });
  const btn = h(
    'button',
    {
      class: 'btn',
      type: 'button',
      title: "Save today's objective, attendance, exit tickets and help requests as a dated record",
      onclick: async () => {
        const title = prompt('A title for this lesson:', `Lesson ${new Date().toLocaleDateString([], { day: 'numeric', month: 'short' })}`);
        if (!title?.trim()) return;
        const note = prompt('A note for yourself (optional): what went well, what to do next time') || '';
        btn.disabled = true;
        try {
          await backend.saveLessonLog(classId, title.trim(), note, await gatherLesson(backend, classId));
          msg.replaceChildren('✓ Saved · ', h('a', { href: `#/lesson-logs/${classId}` }, 'see all'));
        } catch (e) {
          msg.textContent = '⚠ ' + e.message;
        } finally {
          btn.disabled = false;
        }
      },
    },
    '📝 Save lesson log',
  );
  return h('div', { class: 'row lesson-log-row', 'data-feature': 'lessonlog' }, btn, h('a', { class: 'small', href: `#/lesson-logs/${classId}` }, 'Past lessons'), msg);
}

const FEEL = { 1: '😟 1', 2: '🙁 2', 3: '😐 3', 4: '🙂 4', 5: '😄 5' };
function logBody(l) {
  const d = l.data || {};
  const exit = d.poll?.kind === 'exit';
  const parse = (a) => {
    try {
      return JSON.parse(a);
    } catch {
      return {};
    }
  };
  return h(
    'div',
    { class: 'log-body' },
    l.note ? h('p', { class: 'log-note' }, l.note) : '',
    d.objective && h('p', {}, h('strong', {}, '🎯 Objective: '), d.objective),
    d.steps?.length ? h('p', {}, h('strong', {}, '🪜 Steps: '), d.steps.join(' → ')) : '',
    h('p', {}, h('strong', {}, `👥 There (${d.present?.length || 0}): `), (d.present || []).map((p) => `${p.name}${p.minutes ? ` (${p.minutes} min)` : ''}`).join(', ') || '–'),
    d.absent?.length ? h('p', { class: 'muted small' }, `Not seen: ${d.absent.join(', ')}`) : '',
    d.poll && h('div', {}, h('strong', {}, exit ? '🎟 Exit ticket' : `📊 Poll: ${d.poll.question}`), h('p', { class: 'small' }, Object.entries(d.poll.counts || {}).map(([k, n]) => `${exit ? FEEL[k] || k : k}: ${n}`).join(' · ') || 'No answers'), exit && h('ul', { class: 'small' }, d.poll.answers.map((x) => { const j = parse(x.answer); return h('li', {}, `${x.name}: ${FEEL[j.c] || ''}`, j.learned ? ` · learned: ${j.learned}` : '', j.question ? ` · asked: ${j.question}` : ''); }))),
    d.help?.length ? h('div', {}, h('strong', {}, `🙋 Help asked for (${d.help.length})`), h('ul', { class: 'small' }, d.help.map((x) => h('li', {}, `${x.name}: ${x.message}`, x.status === 'solved' ? ' ✓' : '')))) : '',
  );
}

/** #/lesson-logs/<classId>: every saved lesson, newest first, to read, print or delete. */
export function lessonLogsView({ backend, page, classId }) {
  const err = errorBox();
  const body = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  const load = async () => {
    const logs = await backend.lessonLogs(classId);
    if (!logs.length) return body.replaceChildren(h('p', { class: 'muted' }, 'No lesson logs yet. At the end of a lesson press 📝 Save lesson log on the 🎛 Live lesson tab.'));
    body.replaceChildren(
      ...logs.map((l) =>
        h(
          'details',
          { class: 'card lesson-log' },
          h('summary', {}, h('strong', {}, l.title), h('span', { class: 'muted small' }, ` · ${day(l.createdAt)}${l.by ? ` · ${l.by}` : ''} · ${l.data?.present?.length || 0} there`)),
          logBody(l),
          h('div', { class: 'row' }, h('button', { class: 'btn small danger', type: 'button', onclick: async () => { if (confirm(`Delete "${l.title}"?`)) { await backend.deleteLessonLog(l.id).catch((e) => showError(err, e)); load(); } } }, 'Delete')),
        ),
      ),
    );
    body.prepend(
      h(
        'div',
        { class: 'row' },
        h('button', {
          class: 'btn small',
          type: 'button',
          onclick: () => {
            const w = window.open('', '_blank');
            if (!w) return;
            w.document.write(`<!doctype html><meta charset="utf-8"><title>Lesson logs</title><style>body{font:12pt system-ui;margin:2cm}h2{margin:1.2em 0 .2em}p,li{margin:.2em 0}</style>${logs.map((l) => `<h2>${esc(l.title)}</h2><p><i>${esc(day(l.createdAt))}</i></p>${logBody(l).outerHTML}`).join('')}`);
            w.document.close();
            w.print();
          },
        }, '🖨 Print all'),
      ),
    );
  };
  load().catch((e) => showError(err, e));
  return page(h('p', {}, h('a', { href: `#/class/${classId}` }, '← Back to the class')), h('h2', {}, '📝 Lesson logs'), err, body);
}
