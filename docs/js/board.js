// 🗂 Team project boards: the teacher splits the class into teams (or mixes them at random);
// each team gets a board of cards in three columns (to do, doing, done), with who is doing
// each card. Cards move by dragging or with the arrow buttons. The teacher sees every team's
// progress and who has done what; students see only their own team.
import { h } from './assignments.js';

const COLS = [
  ['todo', '📝 To do'],
  ['doing', '🔨 Doing'],
  ['done', '✅ Done'],
];
const ago = (t) => {
  if (!t) return 'no changes yet';
  const m = Math.round((Date.now() - new Date(t)) / 60000);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
};
const shuffle = (a) => {
  const x = [...a];
  for (let i = x.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [x[i], x[j]] = [x[j], x[i]];
  }
  return x;
};
/** Splits students into n teams as evenly as possible, in a random order. */
export const mixTeams = (ids, n) => {
  const out = Array.from({ length: n }, () => []);
  shuffle(ids).forEach((id, i) => out[i % n].push(id));
  return out;
};

export function boardsView({ backend, page, classId, teamId, me }) {
  const teacher = me?.role !== 'student';
  const err = h('p', { class: 'error', role: 'alert', hidden: true });
  const fail = (e) => ((err.textContent = e.message), (err.hidden = false));
  const body = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  const title = h('h2', {}, '🗂 Team boards');
  const back = h('p', {}, teamId && teacher ? h('a', { href: `#/boards/${classId}` }, '← All boards') : h('a', { href: teacher ? `#/class/${classId}` : `#/work/${classId}` }, '← Back to the class'));

  // ---------- the list of boards ----------
  const list = async () => {
    const boards = await backend.boardList(classId);
    const editor = h('div', {});
    const rows = boards.map((b) =>
      h(
        'div',
        { class: 'card board-card' },
        h('div', { class: 'row spread' }, h('h3', {}, b.title), teacher && h('div', { class: 'row' }, h('button', { class: 'btn small', type: 'button', onclick: () => edit(b) }, '✎ Teams'), h('button', { class: 'btn small danger', type: 'button', onclick: () => confirm(`Delete “${b.title}” and all its cards?`) && backend.deleteBoard(b.id).then(draw, fail) }, 'Delete'))),
        h(
          'div',
          { class: 'board-teams' },
          b.teams.map((t) => {
            const total = t.counts.todo + t.counts.doing + t.counts.done;
            return h(
              'a',
              { class: 'board-team', href: `#/boards/${classId}/${t.id}` },
              h('b', {}, t.name, t.mine ? ' (my team)' : ''),
              h('div', { class: 'small muted' }, t.members.map((m) => m.name).join(', ') || 'Nobody yet'),
              h('div', { class: 'board-bar', title: `${t.counts.done} of ${total} done` }, h('span', { style: `width:${total ? Math.round((100 * t.counts.done) / total) : 0}%` })),
              h('div', { class: 'small' }, `📝 ${t.counts.todo} · 🔨 ${t.counts.doing} · ✅ ${t.counts.done}`, h('span', { class: 'muted' }, ` · ${ago(t.counts.lastAt)}`)),
            );
          }),
        ),
      ),
    );
    const edit = async (b) => {
      const roster = await backend.getRoster(classId);
      const students = roster.students;
      const name = h('input', { value: b?.title || '', maxlength: 120, placeholder: 'For example: Game project', 'aria-label': 'Board title' });
      let teams = b ? b.teams.map((t) => ({ id: t.id, name: t.name, members: t.members.map((m) => m.id) })) : [1, 2, 3, 4].map((i) => ({ name: `Team ${i}`, members: [] }));
      const box = h('div', {});
      const redraw = () => {
        const teamOf = (sid) => teams.findIndex((t) => t.members.includes(sid));
        box.replaceChildren(
          h('div', { class: 'board-edit-teams' }, teams.map((t, i) => h('div', { class: 'row' }, h('input', { value: t.name, maxlength: 60, 'aria-label': `Team ${i + 1} name`, oninput: (e) => (t.name = e.target.value) }), h('span', { class: 'small muted' }, `${t.members.length} ${t.members.length === 1 ? 'person' : 'people'}`), teams.length > 1 && h('button', { class: 'icon', type: 'button', title: 'Remove this team', onclick: () => (teams.splice(i, 1), redraw()) }, '✕')))),
          h('div', { class: 'row' }, teams.length < 30 && h('button', { class: 'btn small', type: 'button', onclick: () => (teams.push({ name: `Team ${teams.length + 1}`, members: [] }), redraw()) }, '+ Add a team'), h('button', { class: 'btn small', type: 'button', onclick: () => (mixTeams(students.map((s) => s.studentId), teams.length).forEach((m, i) => (teams[i].members = m)), redraw()) }, '🔀 Mix everyone into teams')),
          students.length
            ? h('table', { class: 'grid-table small' }, h('tr', {}, h('th', {}, 'Student'), h('th', {}, 'Team')), students.map((s) =>
                h('tr', {}, h('td', {}, s.displayName), h('td', {}, h('select', { 'aria-label': `Team for ${s.displayName}`, onchange: (e) => {
                  teams.forEach((t) => (t.members = t.members.filter((x) => x !== s.studentId)));
                  if (e.target.value !== '') teams[Number(e.target.value)].members.push(s.studentId);
                  redraw();
                } }, h('option', { value: '' }, '—'), teams.map((t, i) => h('option', { value: i, selected: teamOf(s.studentId) === i }, t.name))))),
              ))
            : h('p', { class: 'muted' }, 'No students have joined yet. You can add them to teams later.'),
        );
      };
      redraw();
      editor.replaceChildren(
        h(
          'div',
          { class: 'card' },
          h('div', { class: 'row spread' }, h('h3', {}, b ? `✎ ${b.title}` : '+ New team board'), h('button', { class: 'icon', type: 'button', title: 'Close', onclick: () => editor.replaceChildren() }, '✕')),
          h('label', {}, 'Title ', name),
          box,
          h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'button', onclick: () => backend.saveBoard(classId, { id: b?.id, title: name.value, teams }).then(draw, fail) }, b ? 'Save teams' : 'Create the board'), h('span', { class: 'muted small' }, 'Moving someone to a new team keeps the cards; a card loses its owner if they leave the team.')),
        ),
      );
      editor.scrollIntoView?.({ block: 'nearest' });
    };
    body.replaceChildren(
      teacher ? h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'button', onclick: () => edit(null) }, '+ New team board')) : '',
      editor,
      rows.length ? h('div', {}, rows) : h('p', { class: 'muted' }, teacher ? 'No boards yet. Make one for a group project: each team plans its work as cards and moves them along as they go.' : 'You are not in a team board yet.'),
    );
    if (!teacher && boards.length === 1 && boards[0].teams.length === 1) location.hash = `#/boards/${classId}/${boards[0].teams[0].id}`;
  };

  // ---------- one team's board ----------
  let timer = null;
  const board = async () => {
    const boards = await backend.boardList(classId);
    const b = boards.find((x) => x.teams.some((t) => t.id === teamId));
    const team = b?.teams.find((t) => t.id === teamId);
    if (!team) return body.replaceChildren(h('p', { class: 'muted' }, 'This team board is not available.'));
    title.textContent = `🗂 ${b.title} · ${team.name}`;
    let cards = await backend.boardCards(teamId);
    const cols = h('div', { class: 'kanban' });
    const people = h('div', { class: 'small muted' });
    const save = (c, change) => backend.saveBoardCard(teamId, { id: c.id, title: c.title, notes: c.notes, status: c.status, assignee: c.assignee, pos: c.pos, ...change }).then(() => refresh(true), fail);
    const cardEl = (c) => {
      const i = COLS.findIndex(([k]) => k === c.status);
      return h(
        'div',
        { class: 'kb-card', draggable: 'true', ondragstart: (e) => (e.dataTransfer.setData('text/plain', c.id), e.currentTarget.classList.add('dragging')), ondragend: (e) => e.currentTarget.classList.remove('dragging') },
        h('div', { class: 'kb-title' }, c.title),
        c.notes ? h('div', { class: 'small muted kb-notes' }, c.notes) : '',
        h('div', { class: 'row kb-foot' },
          h('select', { class: 'kb-who', 'aria-label': `Who is doing “${c.title}”`, onchange: (e) => save(c, { assignee: e.target.value || null }) }, h('option', { value: '' }, '🙋 Anyone'), team.members.map((m) => h('option', { value: m.id, selected: m.id === c.assignee }, `👤 ${m.name}`))),
          h('span', { class: 'kb-move' },
            i > 0 && h('button', { class: 'icon', type: 'button', title: `Move to ${COLS[i - 1][1]}`, 'aria-label': `Move “${c.title}” back`, onclick: () => save(c, { status: COLS[i - 1][0] }) }, '←'),
            i < 2 && h('button', { class: 'icon', type: 'button', title: `Move to ${COLS[i + 1][1]}`, 'aria-label': `Move “${c.title}” on`, onclick: () => save(c, { status: COLS[i + 1][0] }) }, '→'),
            h('button', { class: 'icon', type: 'button', title: 'Change', 'aria-label': `Change “${c.title}”`, onclick: () => form(c) }, '✎'),
          ),
        ),
        c.updatedBy ? h('div', { class: 'tiny muted' }, `${c.updatedBy} · ${ago(c.updatedAt)}`) : '',
      );
    };
    const form = (c) => {
      const t = h('input', { value: c?.title || '', maxlength: 200, placeholder: 'What needs doing?', 'aria-label': 'Card title' });
      const n = h('textarea', { rows: 2, maxlength: 2000, placeholder: 'Notes (optional)', 'aria-label': 'Notes' }, c?.notes || '');
      const dlg = h(
        'div',
        { class: 'card kb-form' },
        t,
        n,
        h('div', { class: 'row' },
          h('button', { class: 'btn primary small', type: 'button', onclick: () => (c ? save(c, { title: t.value, notes: n.value }) : backend.saveBoardCard(teamId, { title: t.value, notes: n.value, status: 'todo' }).then(() => refresh(true), fail)) }, c ? 'Save' : 'Add card'),
          h('button', { class: 'btn small', type: 'button', onclick: () => draw() }, 'Cancel'),
          c && h('button', { class: 'btn small danger', type: 'button', onclick: () => confirm('Delete this card?') && backend.deleteBoardCard(c.id).then(() => refresh(true), fail) }, 'Delete'),
        ),
      );
      if (c) cols.querySelector(`[data-card="${c.id}"]`)?.replaceChildren(dlg);
      else cols.querySelector('.kb-col[data-col="todo"] .kb-list').prepend(dlg);
      t.focus();
      t.onkeydown = (e) => e.key === 'Enter' && dlg.querySelector('.btn.primary').click();
    };
    const draw = () => {
      err.hidden = true;
      cols.replaceChildren(
        ...COLS.map(([k, label]) => {
          const mine = cards.filter((c) => c.status === k);
          const list = h('div', { class: 'kb-list' }, mine.map((c) => h('div', { 'data-card': c.id }, cardEl(c))));
          return h(
            'section',
            { class: `kb-col kb-${k}`, 'data-col': k, ondragover: (e) => (e.preventDefault(), e.currentTarget.classList.add('over')), ondragleave: (e) => e.currentTarget.classList.remove('over'), ondrop: (e) => {
              e.preventDefault();
              e.currentTarget.classList.remove('over');
              const c = cards.find((x) => x.id === e.dataTransfer.getData('text/plain'));
              if (c && c.status !== k) save(c, { status: k });
            } },
            h('div', { class: 'row spread' }, h('h3', {}, `${label} `, h('span', { class: 'muted small' }, String(mine.length))), k === 'todo' && h('button', { class: 'btn small', type: 'button', onclick: () => form(null) }, '+ Card')),
            list,
          );
        }),
      );
      const by = (id) => cards.filter((c) => c.assignee === id);
      people.replaceChildren(
        h('b', {}, '👥 '),
        ...team.members.flatMap((m, i) => [i ? ' · ' : '', `${m.name}: ${by(m.id).filter((c) => c.status === 'done').length} done, ${by(m.id).filter((c) => c.status === 'doing').length} doing`]),
        team.members.length ? '' : 'Nobody is in this team yet.',
      );
    };
    const refresh = async (force) => {
      try {
        cards = await backend.boardCards(teamId);
        if (force || !cols.querySelector('.kb-form')) draw();
      } catch (e) {
        fail(e);
      }
    };
    draw();
    body.replaceChildren(people, cols, h('p', { class: 'muted small' }, 'Drag cards between columns, or use the ← → buttons. The board updates by itself every 20 seconds.'));
    clearInterval(timer);
    const here = location.hash;
    timer = setInterval(() => (location.hash === here && !document.hidden ? refresh(false) : location.hash !== here && clearInterval(timer)), 20000);
  };

  const draw = () => (teamId ? board() : list()).catch(fail);
  draw();
  return page(back, title, err, body);
}
