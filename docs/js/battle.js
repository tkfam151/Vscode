// ⚔️ Code battles: a student challenges a classmate to race on the same short
// Python problem. Both see each other's progress live. Each player's code runs
// in their own browser, but only what it printed goes to the server, which
// compares it with the expected output (never sent to the page), keeps the
// score and decides the winner.

import { h } from './assignments.js';
import { PROBLEMS, runPython } from './contest.js';
import { guideHint } from './challenge.js';
import { classProblems } from './classproblems.js';

const errorBox = () => h('p', { class: 'error', role: 'alert', hidden: true });
const showError = (box, e) => {
  box.textContent = e.message;
  box.hidden = false;
};
const first = (name) => String(name || '').split(' ')[0] || 'Classmate';
const BATTLE_MS = 10 * 60000;
const clock = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
const store = {
  get: (k) => {
    try {
      return sessionStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k, v) => {
    try {
      sessionStorage.setItem(k, v);
    } catch {}
  },
};

/** A progress bar for one player. */
function playerBar(p, total, label) {
  const pct = total ? Math.round((p.passed / total) * 100) : 0;
  return h(
    'div',
    { class: 'battle-player' },
    h('div', { class: 'row spread small' }, h('strong', {}, label), h('span', {}, `${p.passed} / ${total} checks${p.tries ? ` · ${p.tries} tr${p.tries === 1 ? 'y' : 'ies'}` : ''}`)),
    h('div', { class: 'battle-bar', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': total, 'aria-valuenow': p.passed, 'aria-label': `${label}: ${p.passed} of ${total} checks` }, h('span', { style: `width:${pct}%` })),
  );
}

const statusWord = (b) => ({ invited: 'Waiting', running: 'Racing', done: 'Finished', declined: 'Said no', cancelled: 'Cancelled' })[b.status] || b.status;

/** One line in a list of battles. */
function battleRow(b, meId) {
  const win = b.winner === b.a.id ? b.a : b.winner === b.b.id ? b.b : null;
  const result = b.status === 'done' ? (win ? `🏆 ${meId && win.id === meId ? 'You' : first(win.name)}` : '🤝 Draw') : statusWord(b);
  return h('tr', { class: meId && b.winner === meId ? 'me' : '' }, h('td', {}, `${first(b.a.name)} ⚔️ ${first(b.b.name)}`), h('td', {}, b.problem?.title || ''), h('td', {}, `${b.a.passed}–${b.b.passed} of ${b.total}`), h('td', {}, result));
}

const battleTable = (list, meId) =>
  list.length
    ? h('table', { class: 'contest-board' }, h('thead', {}, h('tr', {}, h('th', {}, 'Who'), h('th', {}, 'Problem'), h('th', {}, 'Score'), h('th', {}, 'Result'))), h('tbody', {}, list.map((b) => battleRow(b, meId))))
    : h('p', { class: 'muted small' }, 'No battles yet.');

const winsTable = (wins) =>
  wins.length
    ? h('ol', { class: 'battle-wins' }, wins.map((w, i) => h('li', {}, `${['🥇', '🥈', '🥉'][i] || '⚔️'} ${w.name} · ${w.wins} win${w.wins === 1 ? '' : 's'}`)))
    : h('p', { class: 'muted small' }, 'Nobody has won a battle yet.');

export function battleView({ backend, page, classId }) {
  const err = errorBox();
  const main = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  const side = h('aside', { class: 'card battle-side' });
  let data = null;
  let shownKey = '';
  let arena = null; // live parts of the race screen, updated without redrawing
  let ALL = PROBLEMS; // the built-in problems plus the class's own 📚
  const mineReady = classProblems(backend, classId).then((mine) => (ALL = [...PROBLEMS, ...mine])).catch(() => {});

  const active = () => data?.battles.find((b) => b.me && [b.a.id, b.b.id].includes(b.me) && ['invited', 'running'].includes(b.status));
  const justDone = () => {
    const id = store.get('cc-battle-last');
    return id && data?.battles.find((b) => b.id === id && ['done', 'declined', 'cancelled'].includes(b.status));
  };

  // ---- the student's challenge form ----
  const challengeForm = () => {
    const who = h('select', { 'aria-label': 'Classmate' }, h('option', { value: '' }, 'Pick a classmate…'), data.mates.map((m) => h('option', { value: m.id }, m.name)));
    const what = h('select', { 'aria-label': 'Problem' }, h('option', { value: '' }, '🎲 Surprise me'), ALL.map((p) => h('option', { value: p.id }, `${p.id.startsWith('c-') ? '📚 ' : ''}${'⭐'.repeat(p.level || 1)} ${p.title}`)));
    const go = h(
      'button',
      {
        class: 'btn primary big-go',
        type: 'button',
        onclick: async () => {
          err.hidden = true;
          if (!who.value) return showError(err, new Error('Pick a classmate to battle'));
          const p = ALL.find((x) => x.id === what.value) || PROBLEMS.filter((x) => x.level <= 2)[Math.floor(Math.random() * PROBLEMS.filter((x) => x.level <= 2).length)];
          go.disabled = true;
          try {
            const b = await backend.battleChallenge(classId, who.value, { id: p.id, title: p.title, text: p.text, starter: p.starter, level: p.level }, p.tests);
            store.set('cc-battle-last', b.id);
            await load();
          } catch (e) {
            showError(err, e);
          }
          go.disabled = false;
        },
      },
      '⚔️ Challenge!',
    );
    return h(
      'div',
      { class: 'card battle-new' },
      h('h3', {}, 'Start a battle'),
      h('p', { class: 'muted small' }, 'You and a classmate get the same problem. Whoever passes every check first wins. You have 10 minutes.'),
      data.mates.length ? h('div', { class: 'battle-form' }, h('label', {}, 'Who', who), h('label', {}, 'Problem', what), go) : h('p', { class: 'muted' }, 'There is nobody else in this class yet.'),
    );
  };

  // ---- an invite: waiting, or asked to battle ----
  const inviteCard = (b) => {
    const mine = b.a.id === b.me;
    const act = (action) => async () => {
      try {
        await backend.battleRespond(b.id, action);
        if (action === 'accept') store.set('cc-battle-last', b.id);
        await load();
      } catch (e) {
        showError(err, e);
      }
    };
    return h(
      'div',
      { class: 'card battle-invite' },
      h('div', { class: 'battle-vs' }, h('span', {}, first(b.a.name)), h('b', {}, '⚔️'), h('span', {}, first(b.b.name))),
      h('p', { class: 'battle-mid' }, mine ? `Waiting for ${first(b.b.name)} to say yes…` : `${first(b.a.name)} challenged you!`, h('br'), h('strong', {}, `${'⭐'.repeat(b.problem.level || 1)} ${b.problem.title}`)),
      h('div', { class: 'row center-row' }, mine ? h('button', { class: 'btn', type: 'button', onclick: act('cancel') }, 'Cancel') : [h('button', { class: 'btn primary big-go', type: 'button', onclick: act('accept') }, '⚔️ Let’s go!'), h('button', { class: 'btn', type: 'button', onclick: act('decline') }, 'Not now')]),
    );
  };

  // ---- the race ----
  const raceCard = (b) => {
    const meA = b.a.id === b.me;
    const key = `cc-battle-code-${b.id}`;
    const box = h('textarea', { class: 'contest-code', spellcheck: false, rows: 10, 'aria-label': 'Your code', oninput: () => store.set(key, box.value) });
    box.value = store.get(key) ?? b.problem.starter ?? '';
    box.addEventListener('keydown', (e) => {
      if (e.key === 'Tab' && !e.shiftKey) {
        e.preventDefault();
        box.setRangeText('    ', box.selectionStart, box.selectionEnd, 'end');
      }
    });
    const countdown = h('div', { class: 'battle-count', 'aria-live': 'assertive' });
    const timer = h('span', { class: 'battle-timer' });
    const bars = h('div', { class: 'battle-bars' });
    const result = h('div', { class: 'contest-result', 'aria-live': 'polite' });
    const run = h(
      'button',
      {
        class: 'btn primary',
        type: 'button',
        onclick: async () => {
          run.disabled = true;
          run.textContent = 'Checking…';
          result.replaceChildren(h('p', { class: 'muted small' }, 'Running your code (the first run starts Python, which takes a few seconds)…'));
          try {
            const outputs = {};
            for (const t of b.inputs) outputs[t.id] = (await runPython(box.value, t.input, 8000)).output;
            const r = await backend.battleSubmit(b.id, outputs);
            const bad = r.results.find((x) => !x.pass);
            result.replaceChildren(
              h('p', { class: r.passed === r.total ? 'ok-line' : 'error' }, r.passed === r.total ? `✅ All ${r.total} checks passed!` : `${r.passed} of ${r.total} checks passed.`),
              bad ? h('p', { class: 'battle-hint' }, '💡 ', guideHint(bad)) : '',
            );
            data.battles = data.battles.map((x) => (x.id === b.id ? r.battle : x));
            draw();
          } catch (e) {
            showError(err, e);
          }
          run.disabled = false;
          run.textContent = '▶ Run checks';
        },
      },
      '▶ Run checks',
    );
    const giveUp = h(
      'button',
      {
        class: 'btn small',
        type: 'button',
        onclick: async () => {
          if (!confirm('Give up? Your classmate wins this one.')) return;
          try {
            await backend.battleRespond(b.id, 'give_up');
            await load();
          } catch (e) {
            showError(err, e);
          }
        },
      },
      '🏳 Give up',
    );
    const known = ALL.find((p) => p.id === b.problem.id);
    const example = known?.tests[0] || null;
    const work = h(
      'div',
      { class: 'battle-work' },
      h('p', {}, String(b.problem.text || '').replace(/`/g, '')),
      example ? h('div', { class: 'contest-diff small' }, h('div', {}, h('strong', {}, 'Example input'), h('pre', {}, example.input)), h('div', {}, h('strong', {}, 'Should print'), h('pre', {}, example.expected))) : '',
      box,
      h('div', { class: 'row' }, run, giveUp),
      result,
    );
    arena = {
      id: b.id,
      tick: () => {
        const cur = data.battles.find((x) => x.id === b.id) || b;
        const wait = Date.parse(cur.startsAt) - Date.now();
        countdown.hidden = wait <= 0;
        countdown.textContent = wait > 0 ? String(Math.ceil(wait / 1000)) : '';
        work.hidden = wait > 0;
        timer.textContent = wait > 0 ? 'Get ready…' : `⏱ ${clock(Date.parse(cur.startsAt) + BATTLE_MS - Date.now())} left`;
      },
      bars: () => {
        const cur = data.battles.find((x) => x.id === b.id) || b;
        const you = meA ? cur.a : cur.b;
        const them = meA ? cur.b : cur.a;
        bars.replaceChildren(playerBar(you, cur.total, 'You'), playerBar(them, cur.total, first(them.name)));
      },
    };
    arena.tick();
    arena.bars();
    return h('div', { class: 'card battle-race' }, h('div', { class: 'row spread' }, h('h3', {}, `⚔️ ${b.problem.title}`), timer), bars, countdown, work);
  };

  // ---- after a battle ----
  const endCard = (b) => {
    const won = b.winner && b.winner === b.me;
    const lost = b.winner && b.winner !== b.me;
    const other = b.a.id === b.me ? b.b : b.a;
    const head =
      b.status === 'declined' ? `${first(b.b.name)} said not now.` : b.status === 'cancelled' ? 'The battle was cancelled.' : won ? '🏆 You won!' : lost ? `${first(other.name)} won this time.` : '🤝 It’s a draw!';
    return h(
      'div',
      { class: `card battle-end${won ? ' won' : ''}` },
      h('p', { class: 'battle-big' }, head),
      b.status === 'done' && h('p', { class: 'battle-mid muted' }, lost ? 'Good try! Every battle makes you faster.' : `${b.problem.title}: ${b.a.passed}–${b.b.passed} of ${b.total}`),
      b.status === 'done' && h('div', { class: 'battle-bars' }, playerBar(b.a, b.total, first(b.a.name)), playerBar(b.b, b.total, first(b.b.name))),
      h(
        'div',
        { class: 'row center-row' },
        h(
          'button',
          {
            class: 'btn primary',
            type: 'button',
            onclick: () => {
              store.set('cc-battle-last', '');
              shownKey = '';
              draw();
            },
          },
          'OK',
        ),
      ),
    );
  };

  const draw = () => {
    const a = active();
    const d = !a && justDone();
    const key = a ? `${a.id}:${a.status}` : d ? `done:${d.id}` : `home:${data.battles.length}:${data.battles.map((x) => x.status).join()}`;
    if (key !== shownKey) {
      shownKey = key;
      arena = null;
      if (data.mates === null) {
        // teacher
        const live = data.battles.filter((b) => b.status === 'running');
        main.replaceChildren(
          h('div', { class: 'card' }, h('h3', {}, `Live now (${live.length})`), live.length ? live.map((b) => h('div', { class: 'battle-bars' }, h('strong', {}, b.problem.title), playerBar(b.a, b.total, b.a.name), playerBar(b.b, b.total, b.b.name))) : h('p', { class: 'muted small' }, 'No battles are running. Students start them from their class card (More → ⚔️ Battle).')),
          h('div', { class: 'card' }, h('h3', {}, 'This week'), battleTable(data.battles, null)),
        );
      } else if (a) main.replaceChildren(a.status === 'invited' ? inviteCard(a) : raceCard(a));
      else if (d) main.replaceChildren(endCard(d));
      else main.replaceChildren(challengeForm(), h('div', { class: 'card' }, h('h3', {}, 'My battles'), battleTable(data.battles, data.battles[0]?.me)));
    } else if (arena) arena.bars();
    side.replaceChildren(h('h3', {}, '🏅 Top battlers'), h('p', { class: 'muted small' }, 'Most wins in the last 30 days'), winsTable(data.wins || []));
  };

  const load = async () => {
    [data] = await Promise.all([backend.classBattles(classId), mineReady]);
    // a race that just ended shows its result screen
    const a = data.battles.find((b) => b.me && [b.a.id, b.b.id].includes(b.me) && b.status === 'running');
    if (a) store.set('cc-battle-last', a.id);
    draw();
  };
  load().catch((e) => showError(err, e));
  const poll = setInterval(() => (!main.isConnected ? clearInterval(poll) : !document.hidden && load().catch(() => {})), 2500);
  const tick = setInterval(() => (!main.isConnected ? clearInterval(tick) : arena?.tick()), 250);
  return page(
    h('p', {}, h('a', { href: '#' }, '← My classes')),
    h('h2', {}, '⚔️ Code battles'),
    err,
    h('div', { class: 'contest-layout' }, main, side),
  );
}
