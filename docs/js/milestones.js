// 🚩 Project milestones: a long project in stages (settings.milestones). Students hand in each
// stage with a short note; the teacher sees everyone's progress and replies to each stage.
import { h } from './assignments.js';

const fmt = (d) => new Date(d.length === 10 ? d + 'T23:59' : d).toLocaleDateString([], { day: 'numeric', month: 'short' });
const lateFor = (m, at) => !!(m.due && at && new Date(at) > new Date(m.due + 'T23:59:59'));

/** The student's card on the assignment page. */
export function stagesCard({ backend, a, locked = false }) {
  const ms = a.settings?.milestones || [];
  const box = h('div', { class: 'card stages' }, h('h3', {}, '🚩 Milestones'), h('p', { class: 'muted small' }, 'Hand in each stage when it is done. Your teacher can reply to each one.'));
  const list = h('ol', { class: 'stage-list' });
  const err = h('p', { class: 'error small', role: 'alert', hidden: true });
  box.append(list, err);
  const draw = (rows) => {
    const by = new Map(rows.map((r) => [r.idx, r]));
    const firstOpen = ms.findIndex((_, i) => !by.has(i));
    list.replaceChildren(
      ...ms.map((m, i) => {
        const r = by.get(i);
        const note = h('textarea', { rows: 2, maxlength: 500, placeholder: 'What did you do? Anything you are stuck on? (optional)', 'aria-label': `Note for ${m.title}` }, r?.note || '');
        const done = async (e) => {
          e.currentTarget.disabled = true;
          err.hidden = true;
          try {
            await backend.stageDone(a.id, i, note.value);
            load();
          } catch (x) {
            err.textContent = x.message;
            err.hidden = false;
          }
        };
        const state = r ? (r.checked ? 'checked' : 'done') : i === firstOpen ? 'now' : 'todo';
        return h(
          'li',
          { class: `stage ${state}` },
          h(
            'div',
            { class: 'row spread' },
            h('b', {}, `${r ? (r.checked ? '✅' : '📤') : i === firstOpen ? '👉' : '○'} ${m.title}`),
            h('span', { class: `small ${m.due && !r && new Date() > new Date(m.due + 'T23:59:59') ? 'error' : 'muted'}` }, m.due ? `due ${fmt(m.due)}` : ''),
          ),
          r && h('p', { class: 'small muted' }, `Handed in ${new Date(r.doneAt).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}${lateFor(m, r.doneAt) ? ' (late)' : ''}${r.note ? `: ${r.note}` : ''}`),
          r?.feedback && h('p', { class: 'stage-feedback' }, '💬 ', r.feedback),
          !locked && !r?.checked && (r || i === firstOpen) && h('details', {}, h('summary', { class: 'small' }, r ? 'Hand in again' : 'Hand in this stage'), note, h('div', { class: 'row' }, h('button', { class: 'btn small primary', type: 'button', onclick: done }, '📤 Hand in'), r && h('button', { class: 'btn small', type: 'button', onclick: () => backend.stageUndo(a.id, i).then(load) }, 'Take back'))),
        );
      }),
    );
  };
  const load = () => backend.projectStages(a.id).then(draw, (e) => ((err.textContent = e.message), (err.hidden = false)));
  load();
  return box;
}

/** The teacher's page: every student × every stage. */
export function stagesView({ backend, page, classId, assignmentId }) {
  const wrap = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  const title = h('h2', {}, '🚩 Milestones');
  const detail = h('div', {});
  const load = async () => {
    const [a, gb, rows] = await Promise.all([backend.getAssignment(assignmentId), backend.gradebook(classId), backend.projectStages(assignmentId)]);
    const ms = a.settings?.milestones || [];
    title.textContent = `🚩 Milestones · ${a.title}`;
    const students = gb.students.filter((s) => !a.assignees?.length || a.assignees.includes(s.studentId));
    const cell = (s, i) => rows.find((r) => r.studentId === s.studentId && r.idx === i);
    const counts = ms.map((_, i) => students.filter((s) => cell(s, i)).length);
    const open = (s, i, r) => {
      const fb = h('textarea', { rows: 3, maxlength: 1000, placeholder: 'A reply the student sees on this stage' }, r.feedback || '');
      const ok = h('input', { type: 'checkbox', checked: r.checked });
      const msg = h('span', { class: 'small', role: 'status' });
      detail.replaceChildren(
        h(
          'div',
          { class: 'card' },
          h('div', { class: 'row spread' }, h('h3', {}, `${s.displayName} · ${ms[i].title}`), h('button', { class: 'icon', title: 'Close', onclick: () => detail.replaceChildren() }, '✕')),
          h('p', { class: 'small muted' }, `Handed in ${new Date(r.doneAt).toLocaleString()}${lateFor(ms[i], r.doneAt) ? ' (late)' : ''}`),
          r.note ? h('p', {}, '📝 ', r.note) : h('p', { class: 'muted small' }, 'No note.'),
          s.workspaceId && h('p', {}, h('a', { href: `#/watch/${classId}`, 'data-feature': 'watch' }, '👀 See the class’s code')),
          fb,
          h('label', { class: 'inline' }, ok, ' ✅ Checked: this stage is fine (the student can no longer take it back)'),
          h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'button', onclick: () => backend.stageFeedback(assignmentId, s.studentId, i, fb.value, ok.checked).then(() => ((msg.textContent = 'Saved ✓'), load()), (e) => (msg.textContent = e.message)) }, 'Save'), msg),
        ),
      );
    };
    wrap.replaceChildren(
      !ms.length
        ? h('p', { class: 'muted' }, 'This assignment has no milestones. Add them under "📅 When, late work and checklist" when you edit it.')
        : h(
            'div',
            { class: 'table-wrap' },
            h(
              'table',
              { class: 'grid-table stage-grid' },
              h('thead', {}, h('tr', {}, h('th', {}, 'Student'), ms.map((m, i) => h('th', {}, m.title, h('div', { class: 'muted small' }, `${m.due ? `due ${fmt(m.due)} · ` : ''}${counts[i]}/${students.length}`))))),
              h(
                'tbody',
                {},
                students.map((s) =>
                  h(
                    'tr',
                    {},
                    h('td', {}, s.displayName),
                    ms.map((m, i) => {
                      const r = cell(s, i);
                      const overdue = !r && m.due && new Date() > new Date(m.due + 'T23:59:59');
                      return h('td', { class: `stage-cell ${r ? (r.checked ? 'checked' : 'done') : overdue ? 'late' : ''}` }, r ? h('button', { class: 'linkish', type: 'button', onclick: () => open(s, i, r), title: r.note || 'Open' }, `${r.checked ? '✅' : '📤'}${lateFor(m, r.doneAt) ? ' late' : ''}${r.feedback ? ' 💬' : ''}`) : overdue ? '⚠ missing' : '–');
                    }),
                  ),
                ),
              ),
            ),
          ),
    );
  };
  load().catch((e) => wrap.replaceChildren(h('p', { class: 'error' }, e.message)));
  return page(h('p', {}, h('a', { href: `#/class/${classId}` }, '← Back to the class')), title, h('p', { class: 'muted' }, '📤 handed in · ✅ checked · 💬 you replied · ⚠ missing after the due date. Click a stage to read the note and reply.'), wrap, detail);
}
