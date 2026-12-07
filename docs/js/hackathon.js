// Hackathon mode: a timed class challenge. The teacher sets a theme and
// teams; each team hands in a project (name, what it does, a link); then the
// class votes and the teacher shows the results.

import { h } from './assignments.js';
import { noteFrame } from './materials.js';
import { countdown } from './controls.js';
import { siteLink } from './extras.js';
import { reportButton } from './safety.js';

const errorBox = () => h('p', { class: 'error', role: 'alert', hidden: true });
const showError = (box, e) => {
  box.textContent = e.message;
  box.hidden = false;
};
const STAGE = { building: '🛠 Building', voting: '🗳 Voting', results: '🏆 Results' };
const local = (d) => {
  const x = new Date(d);
  return new Date(x.getTime() - x.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const MEDALS = ['🥇', '🥈', '🥉'];

/** "Ends in 1:02:03" / "Starts in…" / "Time's up". */
function clock(x) {
  const span = h('span', { class: 'hack-clock' });
  const paint = () => {
    const now = Date.now();
    if (x.stage !== 'building') span.textContent = '';
    else if (new Date(x.startsAt) > now) span.textContent = `⏳ Starts in ${countdown(x.startsAt).text}`;
    else if (new Date(x.endsAt) > now) span.textContent = `⏱ ${countdown(x.endsAt).text} left`;
    else span.textContent = "⏱ Time's up";
    span.classList.toggle('urgent', x.stage === 'building' && new Date(x.endsAt) - now < 5 * 60000 && new Date(x.endsAt) > now);
  };
  paint();
  const t = setInterval(() => (span.isConnected ? paint() : clearInterval(t)), 1000);
  return span;
}

/** Teams, ranked by votes once the results are out. */
function ranked(teams) {
  return [...teams].sort((a, b) => (b.votes ?? 0) - (a.votes ?? 0) || a.name.localeCompare(b.name));
}

// ------------------------------------------------------------ class page --

export function hackathonCard({ backend, classId, channel }) {
  const err = errorBox();
  const body = h('div', {}, h('p', { class: 'muted small' }, 'Loading…'));
  const tell = () => channel?.send('hackathon', {});
  const act = async (fn) => {
    err.hidden = true;
    try {
      await fn();
      tell();
      await load();
    } catch (e) {
      showError(err, e);
    }
  };

  const createForm = () => {
    const title = h('input', { placeholder: 'Name, e.g. "Mini Game Jam"', maxlength: 120, required: true });
    const theme = h('textarea', { rows: 3, placeholder: 'The challenge, e.g. "Make a game about saving the ocean." Markdown works.' });
    const start = h('input', { type: 'datetime-local', value: local(Date.now()) });
    const mins = h('input', { type: 'number', min: 5, max: 10080, value: 60, class: 'pts', 'aria-label': 'Minutes' });
    return h(
      'form',
      {
        class: 'hack-form',
        onsubmit: (ev) => {
          ev.preventDefault();
          const s = new Date(start.value || Date.now());
          act(() => backend.createHackathon(classId, { title: title.value, theme: theme.value, startsAt: s.toISOString(), endsAt: new Date(s.getTime() + (Number(mins.value) || 60) * 60000).toISOString() }));
        },
      },
      title,
      theme,
      h('div', { class: 'row wrap' }, h('label', {}, 'Starts', start), h('label', {}, 'How long', h('span', { class: 'row' }, mins, ' minutes'))),
      h('button', { class: 'btn primary' }, '🏁 Set up the hackathon'),
    );
  };

  const teamsEditor = async (x) => {
    const roster = await backend.getRoster(classId);
    const students = roster.students.map((s) => ({ id: s.studentId, name: s.displayName }));
    let teams = x.teams.map((t) => ({ id: t.id, name: t.name, members: [...t.members] }));
    const box = h('div', { class: 'teams-edit' });
    const size = h('input', { type: 'number', min: 1, max: 10, value: 3, class: 'pts', 'aria-label': 'Team size' });
    const draw = () => {
      const inTeam = new Set(teams.flatMap((t) => t.members));
      const free = students.filter((s) => !inTeam.has(s.id));
      box.replaceChildren(
        h(
          'div',
          { class: 'row wrap' },
          h('label', { class: 'inline small' }, 'Random teams of ', size),
          h(
            'button',
            {
              class: 'btn small',
              type: 'button',
              onclick: () => {
                if (teams.some((t) => t.members.length) && !confirm('Make new random teams? This replaces the teams you have.')) return;
                const n = Math.min(10, Math.max(1, Number(size.value) || 3));
                const mixed = [...students].sort(() => Math.random() - 0.5);
                const count = Math.max(1, Math.round(mixed.length / n));
                teams = Array.from({ length: count }, (_, i) => ({ id: teams[i]?.id, name: teams[i]?.name || `Team ${i + 1}`, members: [] }));
                mixed.forEach((s, i) => teams[i % count].members.push(s.id));
                draw();
              },
            },
            '🎲 Make teams',
          ),
          h('button', { class: 'btn small', type: 'button', onclick: () => (teams.push({ name: `Team ${teams.length + 1}`, members: [] }), draw()) }, '+ Empty team'),
        ),
        ...teams.map((t, i) => {
          const name = h('input', { value: t.name, maxlength: 60, 'aria-label': 'Team name' });
          name.oninput = () => (t.name = name.value);
          const add = h('select', { 'aria-label': 'Add a student' }, h('option', { value: '' }, '+ Add…'), free.map((s) => h('option', { value: s.id }, s.name)));
          add.onchange = () => {
            if (add.value && t.members.length < 10) t.members.push(add.value);
            draw();
          };
          return h(
            'div',
            { class: 'team-edit' },
            h('div', { class: 'row' }, name, h('button', { class: 'btn small danger', type: 'button', title: 'Remove team', onclick: () => (teams.splice(i, 1), draw()) }, '✕')),
            h(
              'div',
              { class: 'chips' },
              t.members.map((m) => h('span', { class: 'chip' }, students.find((s) => s.id === m)?.name || 'Student', h('button', { type: 'button', title: 'Take out', onclick: () => ((t.members = t.members.filter((y) => y !== m)), draw()) }, '×'))),
              free.length > 0 && add,
            ),
          );
        }),
        free.length > 0 && h('p', { class: 'muted small' }, `Not in a team yet: ${free.map((s) => s.name).join(', ')}`),
        h(
          'div',
          { class: 'row' },
          h(
            'button',
            {
              class: 'btn primary small',
              type: 'button',
              onclick: () => {
                if (teams.some((t) => !t.name.trim())) return showError(err, new Error('Every team needs a name'));
                act(() => backend.setHackTeams(x.id, teams.map((t) => ({ id: t.id, name: t.name.trim().slice(0, 60), members: t.members }))));
              },
            },
            'Save teams',
          ),
          h('button', { class: 'btn small', type: 'button', onclick: () => load() }, 'Cancel'),
        ),
      );
    };
    draw();
    return box;
  };

  const load = async () => {
    const x = await backend.currentHackathon(classId);
    if (!x) return body.replaceChildren(h('p', { class: 'muted' }, 'A timed challenge for teams: you set the theme, teams build and hand in a project, then the class votes.'), createForm());
    const teamsBox = h('div', {});
    const entries = ranked(x.teams);
    teamsBox.append(
      ...(x.teams.length
        ? entries.map((t, i) =>
            h(
              'div',
              { class: 'hack-team' },
              h('div', { class: 'row spread' }, h('strong', {}, `${x.stage === 'results' && t.votes ? MEDALS[i] || '' : ''} ${t.name}`), h('span', { class: 'muted small' }, `${t.memberNames.join(', ') || 'no members'}${t.votes != null ? ` · ${t.votes} vote${t.votes === 1 ? '' : 's'}` : ''}`)),
              t.entry ? h('div', { class: 'small' }, h('strong', {}, t.entry.title), t.entry.description ? ` · ${t.entry.description.slice(0, 160)}` : '', t.entry.link ? [' · ', h('a', { href: t.entry.link, target: '_blank', rel: 'noopener' }, 'Open ↗')] : '') : h('div', { class: 'muted small' }, 'No project handed in yet.'),
            ),
          )
        : [h('p', { class: 'muted small' }, 'No teams yet. Make teams so students can hand in their projects.')]),
    );
    body.replaceChildren(
      h('div', { class: 'row spread' }, h('div', {}, h('strong', {}, x.title), ' ', h('span', { class: 'pill' }, STAGE[x.stage])), clock(x)),
      x.theme.trim() ? h('div', { class: 'hack-theme' }, noteFrame(x.theme)) : '',
      h(
        'div',
        { class: 'row wrap' },
        h('button', { class: 'btn small', type: 'button', onclick: async () => teamsBox.replaceChildren(await teamsEditor(x)) }, '👥 Teams'),
        x.stage === 'building' && h('button', { class: 'btn small', type: 'button', onclick: () => act(() => backend.updateHackathon(x.id, { endsAt: new Date(Math.max(Date.now(), new Date(x.endsAt).getTime()) + 10 * 60000).toISOString() })) }, '+10 minutes'),
        x.stage === 'building' && h('button', { class: 'btn small primary', type: 'button', onclick: () => confirm('Stop building and open voting?') && act(() => backend.updateHackathon(x.id, { stage: 'voting', endsAt: new Date(Math.min(Date.now(), new Date(x.endsAt).getTime())).toISOString() })) }, '🗳 Start voting'),
        x.stage === 'voting' && h('button', { class: 'btn small primary', type: 'button', onclick: () => act(() => backend.updateHackathon(x.id, { stage: 'results' })) }, `🏆 Show results (${x.votes} vote${x.votes === 1 ? '' : 's'})`),
        x.stage !== 'building' && h('button', { class: 'btn small', type: 'button', onclick: () => act(() => backend.updateHackathon(x.id, { stage: 'building', endsAt: new Date(Math.max(Date.now(), new Date(x.endsAt).getTime()) + 15 * 60000).toISOString() })) }, '↩ Back to building'),
        h('a', { class: 'btn small', href: `#/hackathon/${classId}` }, 'Open the big screen view'),
        h('button', { class: 'btn small danger', type: 'button', onclick: () => confirm(`Delete "${x.title}" with its teams, projects and votes?`) && act(() => backend.deleteHackathon(x.id)) }, 'Delete'),
        x.stage === 'results' && h('button', { class: 'btn small', type: 'button', onclick: () => body.replaceChildren(createForm()) }, '+ New hackathon'),
      ),
      teamsBox,
    );
  };
  load().catch((e) => showError(err, e));
  const timer = setInterval(() => !document.hidden && !body.querySelector('.teams-edit, .hack-form') && load().catch(() => {}), 15000);
  return { el: h('div', { class: 'card', 'data-feature': 'hackathon' }, h('h3', {}, '🏁 Hackathon'), err, body), stop: () => clearInterval(timer) };
}

// -------------------------------------------- the student (and big screen) view --

export function hackathonView({ backend, page, classId, me }) {
  const err = errorBox();
  const title = h('h2', {}, '🏁 Hackathon');
  const body = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  const staff = me.role !== 'student';
  let editing = false;
  const load = async () => {
    if (editing) return;
    const x = await backend.currentHackathon(classId);
    if (!x) return body.replaceChildren(h('p', { class: 'muted' }, 'No hackathon in this class right now.'));
    title.textContent = `🏁 ${x.title}`;
    const mine = x.teams.find((t) => t.id === x.myTeam);
    const parts = [h('div', { class: 'card hack-head' }, h('div', { class: 'row spread' }, h('span', { class: 'pill' }, STAGE[x.stage]), clock(x)), x.theme.trim() ? noteFrame(x.theme) : '')];

    if (!staff && mine && x.stage === 'building') {
      const t = h('input', { maxlength: 120, placeholder: 'Project name', value: mine.entry?.title || '' });
      const d = h('textarea', { rows: 3, maxlength: 3000, placeholder: 'What it does and how to use it' });
      d.value = mine.entry?.description || '';
      const link = h('input', { maxlength: 500, placeholder: 'https://… (a published page or any link)', value: mine.entry?.link || '' });
      const pick = h('select', { 'aria-label': 'Use one of my published pages' }, h('option', { value: '' }, 'Use one of my published pages…'));
      backend
        .classGallery(classId)
        .then((items) => items.filter((s) => s.mine).forEach((s) => pick.append(h('option', { value: siteLink(s.slug) }, s.title))))
        .catch(() => {});
      pick.onchange = () => pick.value && (link.value = pick.value);
      const msg = h('span', { class: 'muted small' }, mine.entry ? `Handed in ✓ (you can still change it)` : '');
      for (const f of [t, d, link]) f.addEventListener('focus', () => (editing = true));
      parts.push(
        h(
          'form',
          {
            class: 'card hack-form',
            onsubmit: async (ev) => {
              ev.preventDefault();
              err.hidden = true;
              try {
                await backend.saveHackEntry(mine.id, { title: t.value, description: d.value, link: link.value });
                editing = false;
                await load();
              } catch (e) {
                showError(err, e);
              }
            },
          },
          h('h3', {}, `Your team: ${mine.name}`),
          h('p', { class: 'muted small' }, mine.memberNames.join(', ')),
          h('label', {}, 'Project name', t),
          h('label', {}, 'Description', d),
          h('label', {}, 'Link', link, pick),
          h('div', { class: 'row' }, h('button', { class: 'btn primary' }, mine.entry ? 'Update project' : 'Hand in project'), msg),
          h('p', { class: 'muted small' }, 'Anyone in your team can hand in or change the project until the teacher starts voting.'),
        ),
      );
    } else if (!staff && !mine) parts.push(h('p', { class: 'muted' }, "You're not in a team yet. Ask your teacher."));

    const list = x.stage === 'results' ? ranked(x.teams) : x.teams;
    parts.push(
      h(
        'div',
        { class: 'grid gallery-grid' },
        list.map((t, i) =>
          h(
            'div',
            { class: 'card hack-entry' + (t.id === x.myTeam ? ' mine' : '') + (x.stage === 'results' && i < 3 && t.votes ? ' winner' : '') },
            h('div', { class: 'row spread' }, h('strong', {}, `${x.stage === 'results' && t.votes ? MEDALS[i] || '' : ''} ${t.name}`), t.votes != null && h('span', { class: 'pill' }, `${t.votes} vote${t.votes === 1 ? '' : 's'}`)),
            h('div', { class: 'muted small' }, t.memberNames.join(', ')),
            t.entry ? [h('h3', {}, t.entry.title), t.entry.description && h('p', { class: 'small' }, t.entry.description), t.entry.link && h('a', { class: 'btn small', href: t.entry.link, target: '_blank', rel: 'noopener' }, 'Open project ↗'), !staff && t.id !== x.myTeam ? reportButton({ backend, classId, kind: 'hack', target: t.id, excerpt: `${t.entry.title}: ${t.entry.description || ''}`.slice(0, 600) }) : ''] : h('p', { class: 'muted small' }, 'No project yet.'),
            !staff &&
              x.stage === 'voting' &&
              t.id !== x.myTeam &&
              h(
                'button',
                {
                  class: 'btn small' + (x.myVote === t.id ? ' primary' : ''),
                  type: 'button',
                  onclick: async () => {
                    try {
                      await backend.voteHack(x.id, t.id);
                      await load();
                    } catch (e) {
                      showError(err, e);
                    }
                  },
                },
                x.myVote === t.id ? '✓ Your vote' : '🗳 Vote for this',
              ),
          ),
        ),
      ),
    );
    if (!staff && x.stage === 'voting') parts.splice(1, 0, h('p', { class: 'muted' }, x.myVote ? 'Thanks for voting! You can change your vote until the teacher shows the results.' : "Vote for your favourite project (not your own team's)."));
    body.replaceChildren(...parts);
  };
  load().catch((e) => showError(err, e));
  const timer = setInterval(() => (body.isConnected ? !document.hidden && load().catch(() => {}) : clearInterval(timer)), 10000);
  return page(h('p', {}, h('a', { href: staff ? `#/class/${classId}` : '#' }, staff ? '← Back to the class' : '← My classes')), title, err, body);
}
