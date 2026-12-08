// Student features: a private journal with goals, kudos for classmates, the
// teacher's spotlight on a published project, and a printable portfolio.

import { h } from './assignments.js';
import { longDate } from './print.js';
import { siteLink } from './extras.js';
import { badgesOf } from './progress.js';
import { featureOn } from './features.js';

const errorBox = () => h('p', { class: 'error', role: 'alert', hidden: true });
const showError = (box, e) => {
  box.textContent = e.message;
  box.hidden = false;
};
const day = (iso) => new Date(iso).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
const MOODS = { 1: '😟', 2: '😕', 3: '😐', 4: '🙂', 5: '😄' };
export const KUDOS = {
  helped: ['🤝', 'Helped me'],
  idea: ['💡', 'Great idea'],
  kind: ['💛', 'Kind feedback'],
  teamwork: ['🧩', 'Great teamwork'],
  effort: ['💪', 'Worked so hard'],
};
const PROMPTS = ['What did I make or learn today?', 'What was tricky, and how did I get past it?', 'What would I do differently next time?', 'What am I proud of?', 'What do I want to try next?'];

/** Goals with a progress bar. `editable`: the student's own. */
function goalsBlock(goals, { editable, onToggle, onDelete }) {
  const done = goals.filter((g) => g.done).length;
  const pct = goals.length ? Math.round((done / goals.length) * 100) : 0;
  return h(
    'div',
    { class: 'goals' },
    goals.length
      ? h('div', { class: 'goal-bar', role: 'progressbar', 'aria-valuenow': String(pct), 'aria-valuemin': '0', 'aria-valuemax': '100', title: `${done} of ${goals.length} goals done` }, h('span', { style: `width:${pct}%` }), h('em', {}, `${done} of ${goals.length} done · ${pct}%`))
      : h('p', { class: 'muted small' }, editable ? 'No goals yet. Set one you can reach in a few weeks, like "Make a quiz game with a score".' : 'No goals yet.'),
    h(
      'ul',
      { class: 'goal-list' },
      goals.map((g) =>
        h(
          'li',
          { class: g.done ? 'done' : '' },
          h('label', { class: 'inline' }, h('input', { type: 'checkbox', checked: g.done, disabled: !editable, onchange: (e) => onToggle?.(g, e.target.checked) }), ' ', g.body),
          g.due && h('span', { class: 'muted small' }, ` · by ${day(g.due)}`),
          g.teacherNote && h('div', { class: 'teacher-note small' }, '💬 ', g.teacherNote),
          editable && h('button', { class: 'icon', type: 'button', title: 'Delete goal', onclick: () => onDelete?.(g) }, '✕'),
        ),
      ),
    ),
  );
}

function entryCard(j, extra) {
  return h(
    'div',
    { class: 'card journal-entry' },
    h('div', { class: 'row spread' }, h('strong', {}, `${j.mood ? MOODS[j.mood] + ' ' : ''}${day(j.createdAt)}`), extra || ''),
    h('p', { class: 'journal-body' }, j.body),
    j.teacherNote && h('div', { class: 'teacher-note small' }, '💬 Your teacher: ', j.teacherNote),
  );
}

// ------------------------------------------------------------- journal --

/** The student's own journal and goals for one class. */
export function journalView({ backend, page, classId }) {
  const err = errorBox();
  const title = h('h2', {}, '📓 My journal & goals');
  const goalsWrap = h('div', {});
  const list = h('div', {});
  let mood = 0;
  const body = h('textarea', { rows: 4, maxlength: 2000, placeholder: PROMPTS[new Date().getDate() % PROMPTS.length] });
  const moodRow = h(
    'div',
    { class: 'row mood-row' },
    h('span', { class: 'muted small' }, 'How did coding feel today?'),
    [1, 2, 3, 4, 5].map((n) => h('button', { type: 'button', class: 'icon mood', 'aria-pressed': 'false', title: `${n} of 5`, onclick: (e) => ((mood = mood === n ? 0 : n), moodRow.querySelectorAll('.mood').forEach((b, i) => b.setAttribute('aria-pressed', String(i + 1 === mood)))) }, MOODS[n])),
  );
  const goalText = h('input', { maxlength: 300, placeholder: 'A new goal, e.g. "Use a function in my project"' });
  const goalDue = h('input', { type: 'date', title: 'By when (optional)' });
  const run = (fn) => async (...a) => {
    err.hidden = true;
    try {
      await fn(...a);
      await load();
    } catch (e) {
      showError(err, e);
    }
  };
  const load = async () => {
    const [classes, items] = await Promise.all([backend.listClasses(), backend.listJournal(classId)]);
    const c = classes.find((x) => x.id === classId);
    if (c) title.textContent = `📓 ${c.name} · My journal & goals`;
    const goals = items.filter((j) => j.kind === 'goal').reverse();
    goalsWrap.replaceChildren(
      goalsBlock(goals, {
        editable: true,
        onToggle: run((g, done) => backend.saveJournal(classId, { ...g, done })),
        onDelete: run(async (g) => confirm(`Delete the goal "${g.body}"?`) && backend.deleteJournal(g.id)),
      }),
    );
    const entries = items.filter((j) => j.kind === 'entry');
    list.replaceChildren(
      ...(entries.length
        ? entries.map((j) => entryCard(j, h('button', { class: 'icon', type: 'button', title: 'Delete entry', onclick: run(async () => confirm('Delete this entry?') && backend.deleteJournal(j.id)) }, '✕')))
        : [h('p', { class: 'muted' }, 'No entries yet. A few lines after each lesson is plenty.')]),
    );
  };
  load().catch((e) => showError(err, e));
  return page(
    h('p', {}, h('a', { href: '#' }, '← My classes')),
    title,
    h('p', { class: 'muted' }, 'Only you and your teachers can read this.'),
    err,
    h(
      'div',
      { class: 'card' },
      h('h3', {}, '🎯 My goals'),
      goalsWrap,
      h(
        'form',
        { class: 'row', onsubmit: (ev) => (ev.preventDefault(), goalText.value.trim() && run(async () => (await backend.saveJournal(classId, { kind: 'goal', body: goalText.value, due: goalDue.value || null }), (goalText.value = ''), (goalDue.value = '')))()) },
        goalText,
        goalDue,
        h('button', { class: 'btn' }, 'Add goal'),
      ),
    ),
    h(
      'form',
      { class: 'card journal-form', onsubmit: (ev) => (ev.preventDefault(), body.value.trim() && run(async () => (await backend.saveJournal(classId, { kind: 'entry', body: body.value, mood: mood || null }), (body.value = ''), (mood = 0), moodRow.querySelectorAll('.mood').forEach((b) => b.setAttribute('aria-pressed', 'false'))))()) },
      h('h3', {}, '✍️ New entry'),
      h('p', { class: 'muted small' }, 'Ideas: ', PROMPTS.join(' · ')),
      body,
      moodRow,
      h('button', { class: 'btn primary' }, 'Save entry'),
    ),
    list,
  );
}

/** Teachers: every student's journal and goals, with a reply on each. */
export function classJournalsView({ backend, page, classId }) {
  const err = errorBox();
  const title = h('h2', {}, '📓 Journals & goals');
  const body = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  const open = new Set();
  const reply = (j) =>
    h(
      'button',
      {
        class: 'btn small ghost',
        type: 'button',
        onclick: async () => {
          const note = prompt('Your reply (the student sees it under their entry):', j.teacherNote || '');
          if (note == null) return;
          try {
            await backend.journalNote(j.id, note);
            await load();
          } catch (e) {
            showError(err, e);
          }
        },
      },
      j.teacherNote ? '💬 Edit reply' : '💬 Reply',
    );
  const load = async () => {
    const [roster, items] = await Promise.all([backend.getRoster(classId), backend.listJournal(classId)]);
    title.textContent = `📓 ${roster.class.name} · Journals & goals`;
    const by = new Map();
    for (const j of items) (by.get(j.studentId) || by.set(j.studentId, []).get(j.studentId)).push(j);
    const students = roster.students.map((s) => ({ id: s.studentId || s.id, name: s.displayName }));
    body.replaceChildren(
      ...(students.length
        ? students.map((s) => {
            const mine = by.get(s.id) || [];
            const goals = mine.filter((j) => j.kind === 'goal').reverse();
            const entries = mine.filter((j) => j.kind === 'entry');
            const moods = entries.filter((j) => j.mood).slice(0, 5).map((j) => MOODS[j.mood]).join(' ');
            return h(
              'details',
              { class: 'card journal-student', open: open.has(s.id), ontoggle: (e) => (e.target.open ? open.add(s.id) : open.delete(s.id)) },
              h('summary', {}, h('strong', {}, s.name), h('span', { class: 'muted small' }, ` · ${entries.length} entr${entries.length === 1 ? 'y' : 'ies'} · ${goals.filter((g) => g.done).length}/${goals.length} goals${entries[0] ? ` · last ${day(entries[0].createdAt)}` : ''}${moods ? ` · ${moods}` : ''}`)),
              h('h4', {}, '🎯 Goals'),
              goalsBlock(goals, { editable: false }),
              goals.length ? h('div', { class: 'row' }, goals.map((g) => h('span', { class: 'small' }, `"${g.body.slice(0, 30)}" `, reply(g)))) : '',
              h('h4', {}, '✍️ Entries'),
              entries.length ? entries.map((j) => entryCard(j, reply(j))) : h('p', { class: 'muted small' }, 'No entries yet.'),
            );
          })
        : [h('p', { class: 'muted' }, 'No students yet.')]),
    );
  };
  load().catch((e) => showError(err, e));
  return page(h('p', {}, h('a', { href: `#/class/${classId}` }, '← Back to the class')), title, h('p', { class: 'muted' }, 'Reflections and goals students write for this class. Only they and the class\'s teachers can read them.'), err, body);
}

// --------------------------------------------------------------- kudos --

/** Students: thank a classmate, and see the kudos you got. */
export function kudosView({ backend, page, classId }) {
  const err = errorBox();
  const ok = h('p', { class: 'ok-line', hidden: true });
  const title = h('h2', {}, '🙌 Kudos');
  const body = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  const load = async () => {
    const [classes, k] = await Promise.all([backend.listClasses(), backend.classKudos(classId)]);
    const c = classes.find((x) => x.id === classId);
    if (c) title.textContent = `🙌 ${c.name} · Kudos`;
    if (!k?.mates) return body.replaceChildren(h('p', { class: 'muted' }, 'Kudos are for students in this class.'));
    const who = h('select', { required: true, 'aria-label': 'Classmate to thank' }, h('option', { value: '' }, 'Pick a classmate…'), k.mates.map((m) => h('option', { value: m.id }, m.name)));
    let reason = '';
    const reasons = h(
      'div',
      { class: 'kudos-reasons' },
      Object.entries(KUDOS).map(([key, [icon, label]]) => h('button', { type: 'button', class: 'btn', 'aria-pressed': 'false', onclick: (e) => ((reason = key), reasons.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)))) }, `${icon} ${label}`)),
    );
    const counts = {};
    for (const r of k.received) counts[r.reason] = (counts[r.reason] || 0) + 1;
    body.replaceChildren(
      h(
        'form',
        {
          class: 'card kudos-form',
          onsubmit: async (ev) => {
            ev.preventDefault();
            err.hidden = ok.hidden = true;
            if (!reason) return showError(err, new Error('Pick why you are thanking them'));
            try {
              await backend.giveKudos(classId, who.value, reason);
              ok.textContent = `Sent! ${who.selectedOptions[0].textContent} will see "${KUDOS[reason][1]}" (not who sent it).`;
              ok.hidden = false;
              await load();
            } catch (e) {
              showError(err, e);
            }
          },
        },
        h('h3', {}, 'Thank a classmate'),
        who,
        reasons,
        h('div', { class: 'row' }, h('button', { class: 'btn primary', disabled: k.givenToday >= 3 }, 'Send kudos'), h('span', { class: 'muted small' }, `${Math.max(0, 3 - k.givenToday)} of 3 left today`)),
      ),
      h(
        'div',
        { class: 'card' },
        h('h3', {}, `Kudos you got (${k.received.length})`),
        k.received.length
          ? h('div', { class: 'kudos-counts' }, Object.entries(KUDOS).filter(([key]) => counts[key]).map(([key, [icon, label]]) => h('span', { class: 'pill' }, `${icon} ${label} × ${counts[key]}`)))
          : h('p', { class: 'muted' }, 'None yet. Helping a classmate is a great way to get one!'),
        h('p', { class: 'muted small' }, 'Each kudos is worth 2 points. Get 3 "Helped me" kudos for the 🤝 Helper badge.'),
      ),
    );
  };
  load().catch((e) => showError(err, e));
  return page(h('p', {}, h('a', { href: '#' }, '← My classes')), title, h('p', { class: 'muted' }, 'Say thanks when a classmate helps you, shares a great idea or gives kind feedback. You can give 3 a day.'), err, ok, body);
}

/** Teachers: who thanked whom, on the Students tab. */
export function kudosCard({ backend, classId }) {
  const list = h('div', {}, h('p', { class: 'muted small' }, 'Loading…'));
  const el = h('div', { class: 'card', 'data-feature': 'kudos' }, h('h3', {}, '🙌 Kudos'), h('p', { class: 'muted small' }, 'Students thank each other for help, ideas, kindness, teamwork and effort. Students see the reason, not who sent it.'), list);
  backend
    .classKudos(classId)
    .then((k) => {
      const all = k?.all || [];
      const top = {};
      for (const x of all) top[x.to] = (top[x.to] || 0) + 1;
      list.replaceChildren(
        all.length
          ? h('div', {}, h('p', { class: 'small' }, 'Most thanked: ', Object.entries(top).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([n, c]) => `${n} (${c})`).join(', ')), h('ul', { class: 'kudos-feed small' }, all.slice(0, 20).map((x) => h('li', {}, `${KUDOS[x.reason]?.[0] || ''} ${x.from} → ${x.to}: ${KUDOS[x.reason]?.[1] || x.reason}`, h('span', { class: 'muted' }, ` · ${day(x.at)}`)))))
          : h('p', { class: 'muted small' }, 'No kudos yet. Students give them from 🙌 Kudos on their class card.'),
      );
    })
    .catch(() => list.replaceChildren());
  return el;
}

// ----------------------------------------------------------- spotlight --

/** The spotlight line on a student's class card. */
export function spotlightLine(spot) {
  if (!spot) return '';
  return h('div', { class: 'spotlight small' }, '🌟 Spotlight: ', h('a', { href: siteLink(spot.slug), target: '_blank', rel: 'noopener' }, spot.title), ` by ${spot.author}`, spot.note ? h('span', { class: 'muted' }, ` · "${spot.note}"`) : '');
}

/** Teachers: the 🌟 button on a gallery card. */
export function spotlightButton({ backend, classId, item, current, onDone }) {
  const on = current?.slug === item.slug;
  return h(
    'button',
    {
      class: 'btn small' + (on ? ' primary' : ''),
      'data-feature': 'spotlight',
      title: on ? 'Stop showing this on students\' class cards' : 'Show this on every student\'s class card',
      onclick: async () => {
        let note = '';
        if (!on) {
          note = prompt(`Spotlight "${item.title}" on every student's class card. Add a short note (optional):`, 'Look how this works!');
          if (note == null) return;
        }
        try {
          await backend.setSpotlight(classId, on ? null : item.slug, note);
          onDone?.();
        } catch (e) {
          alert(e.message);
        }
      },
    },
    on ? '🌟 In the spotlight' : '🌟 Spotlight',
  );
}

// ----------------------------------------------------------- portfolio --

/** A printable page of everything a student has made and earned. */
export function portfolioView({ backend, page, me }) {
  const err = errorBox();
  const body = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  (async () => {
    const classes = (await backend.listClasses()).filter((c) => featureOn(c.features, 'portfolio'));
    const parts = await Promise.all(
      classes.map(async (c) => {
        const [sites, prog, work, journal] = await Promise.all([
          featureOn(c.features, 'publish') ? backend.classGallery(c.id).catch(() => []) : [],
          featureOn(c.features, 'badges') ? backend.classProgress(c.id).catch(() => null) : null,
          featureOn(c.features, 'assignments') ? backend.listAssignments(c.id).catch(() => []) : [],
          featureOn(c.features, 'journal') ? backend.listJournal(c.id).catch(() => []) : [],
        ]);
        return { c, sites: sites.filter((s) => s.mine), mine: prog?.students.find((s) => s.me), work: work.filter((a) => a.mine && a.mine.status !== 'working'), goals: journal.filter((j) => j.kind === 'goal' && j.done) };
      }),
    );
    body.replaceChildren(
      ...(parts.length
        ? parts.map(({ c, sites, mine, work, goals }) =>
            h(
              'section',
              { class: 'card portfolio-class' },
              h('h3', {}, c.name, c.archivedAt ? h('span', { class: 'muted small' }, ' · past class') : ''),
              h('p', { class: 'muted small' }, `Teacher: ${c.teacherName}`),
              sites.length ? [h('h4', {}, '🌐 Projects I published'), h('ul', {}, sites.map((s) => h('li', {}, h('a', { href: siteLink(s.slug), target: '_blank', rel: 'noopener' }, s.title), h('span', { class: 'muted small' }, ` · ${siteLink(s.slug)}`))))] : '',
              work.length ? [h('h4', {}, '📝 Work I handed in'), h('ul', {}, work.map((a) => h('li', {}, `${a.kind === 'quiz' ? '❓' : '💻'} ${a.title}`, a.mine.status === 'returned' && a.mine.score != null ? h('span', { class: 'muted small' }, ` · ${a.mine.score} / ${a.points}`) : '')))] : '',
              mine && badgesOf(mine).length ? [h('h4', {}, `🏅 Badges (${mine.points} points)`), h('p', { class: 'portfolio-badges' }, badgesOf(mine).map((b) => h('span', { class: 'pill' }, `${b.icon} ${b.name}`)))] : '',
              goals.length ? [h('h4', {}, '🎯 Goals I reached'), h('ul', {}, goals.map((g) => h('li', {}, g.body)))] : '',
              !sites.length && !work.length && !(mine && badgesOf(mine).length) && !goals.length ? h('p', { class: 'muted' }, 'Nothing here yet. Hand in work, publish a project or earn a badge to fill it up.') : '',
            ),
          )
        : [h('p', { class: 'muted' }, 'Join a class to start your portfolio.')]),
    );
  })().catch((e) => showError(err, e));
  return page(
    h('div', { class: 'print-only print-lh' }, h('span', {}, h('img', { src: 'logo.png', alt: '' }), ' ClassCode'), h('span', {}, `Printed ${longDate(new Date())}`)),
    h('p', { class: 'no-print' }, h('a', { href: '#' }, '← My classes')),
    h('div', { class: 'row spread' }, h('h2', {}, `🗂 ${me.displayName}'s coding portfolio`), h('button', { class: 'btn no-print', type: 'button', onclick: () => print() }, '🖨 Print or save as PDF')),
    h('p', { class: 'muted' }, `Everything I have made and earned on ClassCode · ${day(new Date().toISOString())}`),
    err,
    body,
  );
}
