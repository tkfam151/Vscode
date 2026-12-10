// Sharing between teachers, and help for the teacher's own class:
// - the school library: assignments, lessons, quiz questions and feedback
//   comments a teacher shares with the rest of their school (#/library/<class>)
// - the question bank (in the quiz editor) and the comment bank (when marking)
// - "needs attention": students who are falling behind, on the class page
// - the skills map: each student against the skills the assignments practise
// - cover links: a page for a cover teacher, for a few hours, without an account

import { SUBJECTS } from './subjects.js';
import { h } from './assignments.js';

const errorBox = () => h('p', { class: 'error', role: 'alert', hidden: true });
const showError = (box, e) => {
  box.textContent = e?.message || String(e);
  box.hidden = false;
};
const KINDS = [
  ['assignment', '📝 Assignments'],
  ['lesson', '🪜 Lessons'],
  ['question', '❓ Quiz questions'],
  ['comment', '💬 Feedback comments'],
];
const stripIds = (x) => JSON.parse(JSON.stringify(x, (k, v) => (k === 'id' || k === 'classId' || k === 'createdAt' || k === 'mine' ? undefined : v)));

/** A small "share with my school" button. data() returns { title, data } (or throws). */
export function shareButton({ backend, kind, get, label = '🏫 Share with school library' }) {
  const btn = h('button', { type: 'button', class: 'btn small', 'data-feature': 'library' }, label);
  btn.onclick = async () => {
    btn.disabled = true;
    try {
      const { title, data, tags = [] } = await get();
      await backend.libraryAdd(kind, title, data, tags);
      btn.textContent = 'Shared ✓';
    } catch (e) {
      alert(e.message);
      btn.disabled = false;
    }
  };
  return btn;
}

/** The school library page for a class: browse what colleagues shared, and add it to this class. */
export function libraryView({ backend, page, classId }) {
  const err = errorBox();
  const tabs = h('div', { class: 'seg', role: 'group', 'aria-label': 'What to show' });
  const search = h('input', { type: 'search', placeholder: 'Search the library', 'aria-label': 'Search the library' });
  const list = h('div', { class: 'lib-list' });
  let kind = 'assignment';
  let items = [];
  const draw = () => {
    const q = search.value.trim().toLowerCase();
    const shown = items.filter((x) => x.kind === kind && (!q || `${x.title} ${x.tags.join(' ')} ${x.author}`.toLowerCase().includes(q)));
    tabs.replaceChildren(...KINDS.map(([k, label]) => h('button', { type: 'button', class: `btn small${k === kind ? ' primary' : ''}`, onclick: () => ((kind = k), draw()) }, `${label} (${items.filter((x) => x.kind === k).length})`)));
    list.replaceChildren(
      ...(shown.length
        ? shown.map((x) => {
            const add = h('button', { class: 'btn small primary' }, kind === 'question' || kind === 'comment' ? 'Copy' : 'Add to this class');
            add.onclick = async () => {
              add.disabled = true;
              try {
                if (kind === 'assignment') await backend.saveAssignment(classId, { ...stripIds(x.data), published: false, title: x.data.title || x.title });
                else if (kind === 'lesson') await backend.saveLesson(classId, { ...stripIds(x.data), published: false, title: x.data.title || x.title });
                else await navigator.clipboard?.writeText(kind === 'comment' ? x.data.text : x.data.question?.text || x.title);
                add.textContent = kind === 'question' || kind === 'comment' ? 'Copied ✓' : 'Added as a draft ✓';
              } catch (e) {
                showError(err, e);
                add.disabled = false;
              }
            };
            const del = x.mine && h('button', { class: 'btn small', title: 'Remove from the library' }, 'Remove');
            if (del)
              del.onclick = async () => {
                if (!confirm(`Remove "${x.title}" from the school library?`)) return;
                try {
                  await backend.libraryDelete(x.id);
                  items = items.filter((y) => y.id !== x.id);
                  draw();
                } catch (e) {
                  showError(err, e);
                }
              };
            const detail =
              kind === 'assignment'
                ? `${x.data.kind === 'quiz' ? `Quiz · ${x.data.quiz?.length || 0} questions` : 'Coding work'} · ${x.data.points ?? 0} points`
                : kind === 'lesson'
                  ? `${x.data.steps?.length || 0} steps`
                  : kind === 'comment'
                    ? x.data.text
                    : x.data.question?.type === 'short'
                      ? 'Short answer'
                      : `${x.data.question?.options?.length || 0} options`;
            return h('div', { class: 'lib-item' }, h('div', {}, h('strong', {}, x.title), h('div', { class: 'muted small' }, detail), h('div', { class: 'muted small' }, `Shared by ${x.author || 'a teacher'}${x.tags.length ? ` · ${x.tags.join(', ')}` : ''}`)), h('div', { class: 'row' }, add, del));
          })
        : [h('p', { class: 'muted' }, q ? 'Nothing matches.' : 'Nothing shared yet. Use 🏫 Share with school library on an assignment, lesson, quiz question or comment.')]),
    );
  };
  search.oninput = draw;
  backend
    .libraryList()
    .then((x) => {
      items = x;
      draw();
    })
    .catch((e) => showError(err, /library_list|schema cache|does not exist/i.test(e.message) ? new Error('The school library needs the latest database update (run supabase/schema.sql again).') : e));
  draw();
  return page(
    h('p', {}, h('a', { href: `#/class/${classId}` }, '← Back to the class')),
    h('h2', {}, '🏫 School library'),
    h('p', { class: 'muted' }, 'Assignments, lessons, quiz questions and comments shared by teachers in your school. Added items arrive as drafts, so you can check them before students see them.'),
    err,
    h('div', { class: 'row' }, tabs, search),
    list,
  );
}

/** The quiz editor's question bank: pick questions shared in the school. onPick([{ question, key }]). */
export async function openQuestionBank({ backend, onPick }) {
  const overlay = h('div', { class: 'overlay light' });
  const card = h('div', { class: 'card bank-dialog' }, h('p', { class: 'muted' }, 'Loading…'));
  overlay.append(card);
  document.body.append(overlay);
  const close = () => overlay.remove();
  overlay.addEventListener('click', (e) => e.target === overlay && close());
  let list = [];
  try {
    list = await backend.libraryList('question');
  } catch (e) {
    card.replaceChildren(h('p', { class: 'error' }, e.message), h('button', { class: 'btn', onclick: close }, 'Close'));
    return;
  }
  const search = h('input', { type: 'search', placeholder: 'Search questions', 'aria-label': 'Search questions' });
  // filter by subject (the first tag a question was shared with)
  const subjects = [...new Set(list.flatMap((x) => x.tags).filter((t) => SUBJECTS.includes(t)))].sort();
  const subject = h('select', { 'aria-label': 'Subject' }, h('option', { value: '' }, 'All subjects'), ...subjects.map((x) => h('option', { value: x }, x)));
  subject.onchange = () => draw();
  const picked = new Set();
  const box = h('div', { class: 'bank-list' });
  const draw = () => {
    const q = search.value.trim().toLowerCase();
    box.replaceChildren(
      ...(list.length
        ? list
            .filter((x) => (!q || `${x.title} ${x.tags.join(' ')}`.toLowerCase().includes(q)) && (!subject.value || x.tags.includes(subject.value)))
            .map((x) => h('label', { class: 'inline bank-q' }, h('input', { type: 'checkbox', checked: picked.has(x.id), onchange: (e) => (e.target.checked ? picked.add(x.id) : picked.delete(x.id)) }), h('span', {}, x.title, h('span', { class: 'muted small' }, ` · ${[x.tags.find((t) => SUBJECTS.includes(t)), x.author || 'a teacher'].filter(Boolean).join(' · ')}`))))
        : [h('p', { class: 'muted' }, 'No questions in the bank yet. Use ⤴ on a question to add it.')]),
    );
  };
  search.oninput = draw;
  draw();
  card.replaceChildren(
    h('div', { class: 'row spread' }, h('h3', {}, '📚 Question bank'), h('button', { class: 'icon', title: 'Close', onclick: close }, '✕')),
    h('div', { class: 'row' }, search, subjects.length ? subject : ''),
    box,
    h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: () => (onPick(list.filter((x) => picked.has(x.id)).map((x) => x.data)), close()) }, 'Add the ticked questions'), h('button', { class: 'btn', onclick: close }, 'Cancel')),
  );
}

// ------------------------------------------------------------ comment bank --

const CB_KEY = 'classcode_comment_bank';
const DEFAULT_COMMENTS = [
  'Great work, {{first_name}}! Your code is clear and well organised.',
  'Good start. Next time, add comments to explain the tricky parts.',
  'Check your program with different inputs: what happens with 0 or a negative number?',
  'Try to give your variables names that say what they hold.',
  'Your loop runs one time too many. Look at where it stops.',
  'Please hand in the rest of the work so I can mark it fully.',
];
const myComments = () => {
  try {
    return JSON.parse(localStorage.getItem(CB_KEY)) || DEFAULT_COMMENTS;
  } catch {
    return DEFAULT_COMMENTS;
  }
};
const saveMine = (list) => {
  try {
    localStorage.setItem(CB_KEY, JSON.stringify(list.slice(0, 200)));
  } catch {}
};

/** A row under the feedback box: insert a saved comment, save this one, or share it with the school. */
export function commentBank({ backend, textarea }) {
  const pick = h('select', { 'aria-label': 'Comment bank', class: 'cb-pick' });
  let school = [];
  const fill = () =>
    pick.replaceChildren(
      h('option', { value: '' }, '💬 Insert a saved comment…'),
      h('optgroup', { label: 'Mine' }, myComments().map((t, i) => h('option', { value: `m${i}` }, t.length > 90 ? `${t.slice(0, 88)}…` : t))),
      school.length > 0 && h('optgroup', { label: 'Shared in my school' }, school.map((x, i) => h('option', { value: `s${i}` }, x.title))),
    );
  fill();
  backend
    .libraryList('comment')
    .then((x) => {
      school = x;
      fill();
    })
    .catch(() => {});
  pick.onchange = () => {
    const v = pick.value;
    if (!v) return;
    const text = v[0] === 'm' ? myComments()[Number(v.slice(1))] : school[Number(v.slice(1))]?.data.text || '';
    const at = textarea.selectionStart ?? textarea.value.length;
    textarea.setRangeText((textarea.value && at > 0 && !/\s$/.test(textarea.value.slice(0, at)) ? ' ' : '') + text, at, textarea.selectionEnd ?? at, 'end');
    textarea.dispatchEvent(new Event('input'));
    textarea.focus();
    pick.value = '';
  };
  const save = h('button', { type: 'button', class: 'btn small', title: 'Keep what is selected in the feedback box (or all of it) in your comment bank, on this computer' }, '＋ Save');
  save.onclick = () => {
    const text = (textarea.value.slice(textarea.selectionStart, textarea.selectionEnd) || textarea.value).trim();
    if (!text) return;
    saveMine([text, ...myComments().filter((t) => t !== text)]);
    fill();
    save.textContent = 'Saved ✓';
    setTimeout(() => (save.textContent = '＋ Save'), 1500);
  };
  const share = shareButton({
    backend,
    kind: 'comment',
    label: '🏫 Share',
    get: () => {
      const text = (textarea.value.slice(textarea.selectionStart, textarea.selectionEnd) || textarea.value).trim();
      if (!text) throw new Error('Write or select a comment first.');
      return { title: text.slice(0, 160), data: { text } };
    },
  });
  return h('div', { class: 'row comment-bank', 'data-feature': 'commentbank' }, pick, save, share);
}

// ------------------------------------------------------- needs attention --

/** Students who may need help: missing work, not coding lately, low marks. On the class page. */
export function needsAttentionCard({ backend, classId }) {
  const body = h('div', {}, h('p', { class: 'muted small' }, 'Checking…'));
  const head = h('summary', {}, h('strong', {}, '🔔 Needs attention'));
  const card = h('details', { class: 'card attention', 'data-feature': 'attention' }, head, body);
  Promise.all([backend.gradebook(classId), backend.attendance(classId, 30).catch(() => [])])
    .then(([gb, att]) => {
      const now = Date.now();
      const rows = gb.students
        .map((st) => {
          const why = [];
          let got = 0;
          let max = 0;
          let missing = 0;
          for (const a of gb.assignments.filter((x) => x.published !== false && (!x.assignees?.length || x.assignees.includes(st.studentId)))) {
            const s = gb.submissions.find((x) => x.assignmentId === a.id && x.studentId === st.studentId);
            if (s?.score != null && s.status === 'returned') {
              got += Number(s.score);
              max += Number(a.points);
            }
            if (a.dueAt && new Date(a.dueAt) < now && (!s || s.status === 'working')) missing++;
          }
          if (missing >= 2) why.push(`${missing} pieces of work missing`);
          else if (missing === 1) why.push('1 piece of work missing');
          const days = att.filter((x) => x.workspaceId === st.workspaceId).map((x) => x.day).sort();
          const last = days[days.length - 1];
          const gap = last ? Math.floor((now - new Date(last + 'T12:00').getTime()) / 86400000) : null;
          if (gap == null) why.push('not seen in the last 30 days');
          else if (gap >= 10) why.push(`last coded ${gap} days ago`);
          const pct = max ? Math.round((got / max) * 100) : null;
          if (pct != null && pct < 50) why.push(`overall mark ${pct}%`);
          return { st, why, score: missing * 2 + (gap == null ? 3 : gap >= 10 ? 2 : 0) + (pct != null && pct < 50 ? 2 : 0) };
        })
        .filter((x) => x.why.length)
        .sort((a, b) => b.score - a.score);
      head.replaceChildren(h('strong', {}, '🔔 Needs attention'), h('span', { class: `pill${rows.length ? ' wait' : ' on'}` }, rows.length ? `${rows.length} student${rows.length === 1 ? '' : 's'}` : 'everyone on track'));
      if (rows.length > 0 && rows.length <= 5) card.open = true;
      body.replaceChildren(
        rows.length
          ? h('ul', { class: 'attention-list' }, rows.slice(0, 30).map((x) => h('li', {}, h('strong', {}, x.st.displayName), h('span', { class: 'muted small' }, ` · ${x.why.join(' · ')}`))))
          : h('p', { class: 'muted small' }, 'Nobody has missing work, low marks or a long gap. 🎉'),
        h('p', { class: 'muted small' }, 'Missing: past the due date and not handed in. Gaps count days a student opened ClassCode. Marks count returned work.'),
      );
    })
    .catch(() => card.remove());
  return card;
}

// ------------------------------------------------------------ skills map --

/** Each student against each skill (from the skills set on assignments): the average mark on that skill's work. */
export function skillsView({ backend, page, classId }) {
  const err = errorBox();
  const body = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  const title = h('h2', {}, '🧭 Skills map');
  backend
    .gradebook(classId)
    .then((gb) => {
      const work = gb.assignments.filter((a) => a.published !== false && a.settings?.skills?.length);
      const skills = [...new Set(work.flatMap((a) => a.settings.skills))].sort((a, b) => a.localeCompare(b));
      if (!skills.length) return body.replaceChildren(h('p', { class: 'muted' }, 'No skills yet. When you edit an assignment, fill in "Skills it practises" (e.g. loops, functions, lists). The map then shows how each student does on each skill.'));
      // 🎯 skills-based marking: a level for each skill, from all marked work or only the latest pieces
      const LEVELS = [[85, 'Mastered', 'hi'], [70, 'Secure', 'hi'], [50, 'Developing', 'mid'], [0, 'Beginning', 'lo']];
      const levelOf = (p) => LEVELS.find(([min]) => p >= min);
      const asLevels = h('input', { type: 'checkbox', checked: true });
      const latest = h('select', { 'aria-label': 'Which work counts' }, h('option', { value: '0' }, 'All marked work'), h('option', { value: '3' }, 'Latest 3 pieces of each skill'), h('option', { value: '1' }, 'Latest piece only'));
      const pctOf = (st, skill) => {
        let list = work
          .filter((x) => x.settings.skills.includes(skill))
          .map((a) => ({ a, s: gb.submissions.find((x) => x.assignmentId === a.id && x.studentId === st.studentId) }))
          .filter(({ a, s }) => s?.score != null && s.status === 'returned' && Number(a.points) > 0)
          .sort((x, y) => String(y.s.returnedAt || y.s.turnedInAt || '').localeCompare(String(x.s.returnedAt || x.s.turnedInAt || '')));
        if (Number(latest.value)) list = list.slice(0, Number(latest.value));
        const max = list.reduce((n, x) => n + Number(x.a.points), 0);
        return max ? Math.round((list.reduce((n, x) => n + Number(x.s.score), 0) / max) * 100) : null;
      };
      const cell = (st, skill) => {
        const p = pctOf(st, skill);
        if (p == null) return h('td', { class: 'skill none', title: 'No marked work yet' }, '–');
        const [, name, cls] = levelOf(p);
        return h('td', { class: `skill ${cls}`, title: `${st.displayName}: ${skill} ${p}% (${name})` }, asLevels.checked ? name : `${p}%`);
      };
      const csv = () => {
        const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
        const rows = [['Student', ...skills].map(q).join(','), ...gb.students.map((st) => [st.displayName, ...skills.map((k) => { const p = pctOf(st, k); return p == null ? '' : asLevels.checked ? levelOf(p)[1] : p; })].map(q).join(','))];
        const link = h('a', { href: URL.createObjectURL(new Blob(['\ufeff' + rows.join('\r\n')], { type: 'text/csv' })), download: 'skills.csv' });
        link.click();
      };
      const table = h('div', { class: 'table-wrap' });
      const draw = () => table.replaceChildren(h('table', { class: 'skills-map' }, h('thead', {}, h('tr', {}, h('th', {}, 'Student'), ...skills.map((k) => h('th', {}, k)))), h('tbody', {}, gb.students.map((st) => h('tr', {}, h('th', {}, st.displayName), ...skills.map((k) => cell(st, k)))))));
      asLevels.onchange = latest.onchange = draw;
      draw();
      body.replaceChildren(
        h('div', { class: 'row', 'data-feature': 'skillsmarking' }, h('label', { class: 'inline small' }, asLevels, 'Show levels'), latest, h('button', { class: 'btn small', type: 'button', onclick: csv }, '⬇ CSV')),
        h('p', { class: 'muted small' }, 'From returned work tagged with each skill. Levels: Mastered 85%+, Secure 70–84%, Developing 50–69%, Beginning under 50%. "Latest" counts the most recent work, to show where a student is now.'),
        table,
      );
    })
    .catch((e) => showError(err, e));
  return page(h('p', {}, h('a', { href: `#/class/${classId}` }, '← Back to the class')), title, err, body);
}

// ------------------------------------------------------------ cover links --

/** Make a link for a cover teacher: the plan, the student list and current work, for a few hours. */
export function coverCard({ backend, classId }) {
  const err = errorBox();
  const note = h('textarea', { rows: 3, 'aria-label': 'Plan for the cover teacher', placeholder: 'The plan for the lesson, e.g. "Students carry on with the Loops worksheet (Learn tab). Take the register on paper. Early finishers: the daily challenge."' });
  const hours = h('select', { 'aria-label': 'How long the link works' }, [4, 8, 24, 48].map((n) => h('option', { value: n, selected: n === 8 }, `${n} hours`)));
  const list = h('div', {});
  const url = (t) => new URL(`cover.html?t=${t}`, location.href).href;
  const load = () =>
    backend
      .coverList(classId)
      .then((links) =>
        list.replaceChildren(
          ...links.map((l) =>
            h(
              'div',
              { class: 'row cover-link' },
              h('input', { readonly: true, value: url(l.token), 'aria-label': 'Cover link', onclick: (e) => e.target.select() }),
              h('button', { class: 'btn small', onclick: () => navigator.clipboard?.writeText(url(l.token)) }, 'Copy'),
              h('span', { class: 'muted small' }, `until ${new Date(l.expiresAt).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' })}`),
              h('button', { class: 'btn small', onclick: () => backend.coverDelete(l.token).then(load).catch((e) => showError(err, e)) }, 'Turn off'),
            ),
          ),
        ),
      )
      .catch(() => {});
  load();
  return h(
    'details',
    { class: 'card', 'data-feature': 'cover' },
    h('summary', {}, h('strong', {}, '🧑‍🏫 Cover teacher link')),
    h('p', { class: 'muted small' }, "Away? Make a link for the teacher covering your class. It shows your plan, the students' names and the current work, without an account, and stops working after the time you pick."),
    note,
    h('div', { class: 'row' }, hours, h('button', { class: 'btn small primary', onclick: () => backend.coverCreate(classId, note.value, Number(hours.value)).then(load).catch((e) => showError(err, e)) }, 'Make a link')),
    err,
    list,
  );
}
