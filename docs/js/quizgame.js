// 🎮 Live quiz game. The teacher writes a short multiple-choice game, shows
// it on the board and moves it on; students answer on their own screens
// against the clock. The server keeps the time and the points (500 for a
// right answer plus up to 500 for speed), and a leaderboard follows each
// question. Screens check for changes every 1.5 seconds.
import { h } from './assignments.js';

const SHAPES = ['▲', '◆', '●', '■'];
const POLL = 1500;

/** Turn the teacher's text into questions. Blank lines split questions; "* " marks the right
 * answer and "- " a wrong one; lines inside ``` are code. "[20s]" in a question sets its time. */
export function parseGame(text, seconds = 20) {
  const out = [];
  const errors = [];
  const blocks = [];
  let cur = [];
  let inCode = false;
  for (const line of String(text).replace(/\r/g, '').split('\n')) {
    if (/^\s*```/.test(line)) inCode = !inCode;
    if (!inCode && !line.trim()) {
      if (cur.length) blocks.push(cur);
      cur = [];
    } else cur.push(line);
  }
  if (cur.length) blocks.push(cur);
  blocks.forEach((b, n) => {
    const q = [];
    const code = [];
    const options = [];
    let answer = -1;
    let fence = false;
    for (const line of b) {
      if (/^\s*```/.test(line)) {
        fence = !fence;
        continue;
      }
      if (fence) code.push(line);
      else if (/^\s*[*-]\s+/.test(line)) {
        if (/^\s*\*/.test(line)) answer = options.length;
        options.push(line.replace(/^\s*[*-]\s+/, '').trim());
      } else q.push(line.trim());
    }
    let qt = q.join(' ').trim();
    let secs = seconds;
    const m = /\[(\d{1,3})\s*s\]/i.exec(qt);
    if (m) (secs = Math.min(120, Math.max(5, Number(m[1])))), (qt = qt.replace(m[0], '').trim());
    if (!qt) return errors.push(`Question ${n + 1} has no question text.`);
    if (options.length < 2 || options.length > 4) return errors.push(`Question ${n + 1} needs 2 to 4 answers (lines starting with * or -).`);
    if (answer < 0) return errors.push(`Question ${n + 1}: mark the right answer with * at the start.`);
    out.push({ q: qt.slice(0, 300), code: code.join('\n').slice(0, 600) || null, options: options.map((o) => o.slice(0, 120)), answer, seconds: secs });
  });
  return { questions: out, errors };
}

/** And back into text, to change a saved game. */
export const gameText = (questions) =>
  questions.map((q) => [`${q.q}${q.seconds !== 20 ? ` [${q.seconds}s]` : ''}`, q.code ? ['```', q.code, '```'] : [], q.options.map((o, i) => `${i === q.answer ? '*' : '-'} ${o}`)].flat(2).join('\n')).join('\n\n');

const SAMPLE = `What does this print? [15s]
\`\`\`
print(3 + 4 * 2)
\`\`\`
- 14
* 11
- 10
- 342

Which of these makes a list?
- (1, 2, 3)
* [1, 2, 3]
- {1, 2, 3}
- "1, 2, 3"

What does this print?
\`\`\`
for i in range(3):
    print(i, end=" ")
\`\`\`
- 1 2 3
* 0 1 2
- 0 1 2 3
- 3

True or false: = checks if two things are equal in Python.
- True
* False`;

function countdown(state) {
  // the moment this question ends on this device, from the time the server says has passed
  return state.question && state.elapsedMs != null ? Date.now() - state.elapsedMs + state.question.seconds * 1000 : null;
}

const optionBtn = (i, text, extra = {}) => h('button', { type: 'button', class: `qg-opt qg-c${i}`, ...extra }, h('span', { class: 'qg-shape', 'aria-hidden': 'true' }, SHAPES[i]), h('span', { class: 'qg-otext' }, text));

function board(list, limit) {
  return h('ol', { class: 'qg-board' }, (list || []).slice(0, limit).map((r, i) => h('li', { class: r.me ? 'me' : '' }, h('span', { class: 'qg-rank' }, i < 3 ? ['🥇', '🥈', '🥉'][i] : String(i + 1)), h('span', { class: 'qg-name' }, r.name), h('b', {}, String(r.points)))));
}

export function quizGameView({ backend, page, me, classId }) {
  return me.role === 'student' ? playerView({ backend, page, classId }) : teacherView({ backend, page, classId });
}

// ------------------------------------------------------------- teacher --
function teacherView({ backend, page, classId }) {
  const body = h('div', { class: 'qg-body' }, h('p', { class: 'muted' }, 'Loading…'));
  const err = h('p', { class: 'error', role: 'alert', hidden: true });
  const fail = (e) => ((err.textContent = e.message), (err.hidden = false));
  let timer = null;
  let clockTimer = null;
  const stop = () => (clearInterval(timer), clearInterval(clockTimer), (timer = clockTimer = null));

  const list = async () => {
    stop();
    err.hidden = true;
    const games = await backend.quizGameList(classId).catch((e) => (fail(e), []));
    body.replaceChildren(
      h('div', { class: 'row spread' }, h('h3', {}, 'Your games'), h('button', { class: 'btn primary', type: 'button', onclick: () => edit(null) }, '＋ New game')),
      games.length
        ? h('div', { class: 'qg-list' }, games.map((g) => h('div', { class: 'card qg-item' },
            h('div', {}, h('b', {}, g.title), h('div', { class: 'muted small' }, `${g.questions.length} question${g.questions.length === 1 ? '' : 's'}`)),
            h('div', { class: 'row' },
              h('button', { class: 'btn primary small', type: 'button', onclick: () => backend.quizGameStep(g.id, 'open').then(() => host(g.id), fail) }, '▶ Play'),
              h('button', { class: 'btn small', type: 'button', onclick: () => edit(g) }, 'Edit'),
              h('button', { class: 'icon', type: 'button', title: 'Delete', 'aria-label': `Delete ${g.title}`, onclick: () => confirm(`Delete "${g.title}"?`) && backend.quizGameDelete(g.id).then(list, fail) }, '🗑')))))
        : h('p', { class: 'muted' }, 'No games yet. Make one: it takes a minute.'),
    );
  };

  const edit = (g) => {
    stop();
    const title = h('input', { maxlength: 80, value: g?.title || 'Python warm-up', 'aria-label': 'Name of the game' });
    const secs = h('select', { 'aria-label': 'Seconds for each question' }, [10, 15, 20, 30, 45, 60].map((n) => h('option', { value: n, selected: n === 20 }, `${n} seconds`)));
    const text = h('textarea', { class: 'qg-text', rows: 18, spellcheck: false, 'aria-label': 'Questions' });
    text.value = g ? gameText(g.questions) : SAMPLE;
    const note = h('p', { class: 'small muted' });
    const check = () => {
      const r = parseGame(text.value, Number(secs.value));
      note.textContent = r.errors.length ? `⚠ ${r.errors[0]}` : `${r.questions.length} question${r.questions.length === 1 ? '' : 's'} ✓`;
      note.className = r.errors.length ? 'small error' : 'small muted';
      return r;
    };
    text.oninput = check;
    secs.onchange = check;
    check();
    body.replaceChildren(
      h('p', {}, h('button', { class: 'btn small', type: 'button', onclick: list }, '← Your games')),
      h('div', { class: 'qg-edit' },
        h('div', { class: 'row' }, h('label', { class: 'grow' }, 'Name ', title), h('label', {}, 'Each question ', secs)),
        h('p', { class: 'muted small' }, 'One question per paragraph. Start the right answer with * and wrong answers with -. Put code between ``` lines. Add [30s] to a question to give it more time.'),
        text,
        note,
        h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'button', onclick: async () => {
          const r = check();
          if (r.errors.length) return;
          try {
            await backend.quizGameSave(classId, { id: g?.id || null, title: title.value.trim() || 'Quiz', questions: r.questions });
            list();
          } catch (e) {
            fail(e);
          }
        } }, 'Save'), h('button', { class: 'btn', type: 'button', onclick: list }, 'Cancel'))),
    );
  };

  const host = (id) => {
    stop();
    let ends = null;
    let last = null;
    let revealing = false;
    const screen = h('div', { class: 'qg-host' });
    const clock = h('div', { class: 'qg-clock', 'aria-live': 'off' });
    const step = (a) => backend.quizGameStep(id, a).then(tick, fail);
    const full = () => (document.fullscreenElement ? document.exitFullscreen() : screen.requestFullscreen?.())?.catch?.(() => {});
    body.replaceChildren(
      h('div', { class: 'row spread' }, h('button', { class: 'btn small', type: 'button', onclick: () => backend.quizGameStep(id, 'close').then(list, fail) }, '← Stop and go back'), h('button', { class: 'btn small', type: 'button', onclick: full }, '⛶ Full screen')),
      screen,
    );
    const draw = (s) => {
      if (!s) return screen.replaceChildren(h('p', {}, 'This game was stopped.'));
      const key = `${s.state}:${s.qIndex}`;
      if (s.state === 'question') {
        const e = countdown(s);
        if (ends == null || Math.abs(e - ends) > 800 || key !== last) ends = e;
        // everyone answered or time is up: show the answer
        if (!revealing && (s.answered >= s.classSize && s.classSize > 0 || Date.now() > ends + 300)) {
          revealing = true;
          step('reveal').finally(() => (revealing = false));
        }
      }
      if (key === last && s.state !== 'question') return;
      if (key === last && s.state === 'question') {
        screen.querySelector('.qg-answered') && (screen.querySelector('.qg-answered').textContent = `${s.answered} / ${s.classSize} answered`);
        return;
      }
      last = key;
      const head = h('div', { class: 'qg-top' }, h('span', {}, s.title), s.state === 'question' || s.state === 'reveal' ? h('span', {}, `Question ${s.qIndex + 1} of ${s.total}`) : '');
      if (s.state === 'lobby')
        return screen.replaceChildren(head, h('div', { class: 'qg-lobby' }, h('div', { class: 'qg-big' }, '🎮'), h('h2', {}, s.title), h('p', {}, 'Students: open ClassCode, go to this class and press ', h('b', {}, '🎮 Live quiz'), '.'), h('p', { class: 'muted' }, `${s.total} questions · ${s.classSize} students in the class`), h('button', { class: 'btn primary qg-go', type: 'button', onclick: () => step('next') }, 'Start the first question')));
      if (s.state === 'question')
        return screen.replaceChildren(head, h('h2', { class: 'qg-q' }, s.question.q), s.question.code ? h('pre', { class: 'qg-code' }, s.question.code) : '', h('div', { class: 'qg-opts' }, s.question.options.map((o, i) => optionBtn(i, o, { disabled: true }))), h('div', { class: 'qg-foot' }, clock, h('span', { class: 'qg-answered' }, `${s.answered} / ${s.classSize} answered`), h('button', { class: 'btn', type: 'button', onclick: () => step('reveal') }, 'Show the answer')));
      if (s.state === 'reveal') {
        const max = Math.max(1, ...s.counts);
        return screen.replaceChildren(
          head,
          h('h2', { class: 'qg-q' }, s.question.q),
          h('div', { class: 'qg-opts reveal' }, s.question.options.map((o, i) => h('div', { class: `qg-opt qg-c${i}${i === s.question.answer ? ' right' : ' wrong'}` }, h('span', { class: 'qg-shape' }, i === s.question.answer ? '✓' : SHAPES[i]), h('span', { class: 'qg-otext' }, o), h('span', { class: 'qg-count' }, String(s.counts[i])), h('span', { class: 'qg-cbar', style: `width: ${Math.round((s.counts[i] * 100) / max)}%` })))),
          h('div', { class: 'qg-split' }, h('div', {}, h('h3', {}, 'Top 5'), board(s.board, 5)), h('button', { class: 'btn primary qg-go', type: 'button', onclick: () => step('next') }, s.qIndex + 1 < s.total ? 'Next question →' : 'Final results 🏆')),
        );
      }
      if (s.state === 'done') {
        const top = s.board || [];
        return screen.replaceChildren(
          head,
          h('h2', { class: 'qg-center' }, '🏆 Final results'),
          h('div', { class: 'qg-podium' }, [1, 0, 2].map((i) => (top[i] ? h('div', { class: `qg-step p${i + 1}` }, h('div', { class: 'qg-pname' }, top[i].name), h('div', { class: 'qg-ppts' }, `${top[i].points}`), h('div', { class: 'qg-block' }, ['🥇', '🥈', '🥉'][i])) : h('div', {})))),
          top.length > 3 ? h('details', {}, h('summary', {}, 'Everyone'), board(top, 50)) : '',
          h('div', { class: 'row' }, h('button', { class: 'btn', type: 'button', onclick: () => backend.quizGameStep(id, 'open').then(tick, fail) }, '↻ Play again'), h('button', { class: 'btn', type: 'button', onclick: () => backend.quizGameStep(id, 'close').then(list, fail) }, 'Done')),
        );
      }
    };
    const tick = async () => {
      if (!document.body.contains(screen)) return stop();
      const s = await backend.quizGameState(classId, id).catch(() => undefined);
      if (s !== undefined) draw(s);
    };
    const tickClock = () => {
      if (ends != null && document.body.contains(clock)) clock.textContent = String(Math.max(0, Math.ceil((ends - Date.now()) / 1000)));
    };
    timer = setInterval(() => (tick(), tickClock()), POLL);
    clockTimer = setInterval(tickClock, 250);
    tick();
  };

  list();
  return page(h('p', {}, h('a', { href: `#/class/${classId}` }, '← Back to the class')), h('h2', {}, '🎮 Live quiz'), err, body);
}

// -------------------------------------------------------------- student --
function playerView({ backend, page, classId }) {
  const screen = h('div', { class: 'qg-play' }, h('p', { class: 'muted' }, 'Looking for a game…'));
  const clock = h('div', { class: 'qg-clock small' });
  let last = null;
  let ends = null;
  let sending = false;
  let timer = null;
  const err = h('p', { class: 'error', role: 'alert', hidden: true });

  const draw = (s) => {
    const key = s ? `${s.id}:${s.state}:${s.qIndex}:${s.mine ? 1 : 0}` : 'none';
    if (s?.state === 'question') {
      const e = countdown(s);
      if (ends == null || Math.abs(e - ends) > 800 || key !== last) ends = e;
    }
    if (key === last) return;
    last = key;
    err.hidden = true;
    if (!s || s.state === 'ready') return screen.replaceChildren(h('div', { class: 'qg-wait' }, h('div', { class: 'qg-big' }, '🎮'), h('h3', {}, 'No live quiz right now'), h('p', { class: 'muted' }, 'Keep this page open. The game appears here when your teacher starts it.')));
    if (s.state === 'lobby') return screen.replaceChildren(h('div', { class: 'qg-wait' }, h('div', { class: 'qg-big' }, '✅'), h('h3', {}, `You're in: ${s.title}`), h('p', { class: 'muted' }, 'Get ready, the first question is coming. Be quick: faster right answers get more points.')));
    if (s.state === 'question') {
      if (s.mine) return screen.replaceChildren(h('div', { class: 'qg-wait' }, h('div', { class: `qg-big qg-c${s.mine.choice} qg-locked` }, SHAPES[s.mine.choice]), h('h3', {}, 'Answer locked in'), h('p', { class: 'muted' }, 'Wait for everyone…'), clock));
      return screen.replaceChildren(
        h('div', { class: 'qg-top' }, h('span', {}, `Question ${s.qIndex + 1} of ${s.total}`), clock),
        h('h3', { class: 'qg-q' }, s.question.q),
        s.question.code ? h('pre', { class: 'qg-code' }, s.question.code) : '',
        h('div', { class: 'qg-opts play' }, s.question.options.map((o, i) => optionBtn(i, o, { onclick: async () => {
          if (sending) return;
          sending = true;
          try {
            await backend.quizGameAnswer(s.id, s.qIndex, i);
            tick();
          } catch (e) {
            err.textContent = e.message;
            err.hidden = false;
          } finally {
            sending = false;
          }
        } }))),
        err,
      );
    }
    if (s.state === 'reveal') {
      const right = s.mine && s.mine.choice === s.question.answer;
      return screen.replaceChildren(
        h('div', { class: `qg-result ${right ? 'right' : 'wrong'}` }, h('div', { class: 'qg-big' }, right ? '🎉' : s.mine ? '❌' : '⏰'), h('h3', {}, right ? `Right! +${s.mine.points}` : s.mine ? 'Not this time' : 'No answer'), h('p', {}, 'The answer: ', h('b', {}, s.question.options[s.question.answer]))),
        h('p', { class: 'qg-center' }, `Your score: `, h('b', {}, String(s.myTotal)), s.myRank ? ` · place ${s.myRank}` : ''),
        h('h4', {}, 'Top 5'),
        board(s.board, 5),
      );
    }
    if (s.state === 'done')
      return screen.replaceChildren(h('div', { class: 'qg-wait' }, h('div', { class: 'qg-big' }, s.myRank && s.myRank <= 3 ? ['🥇', '🥈', '🥉'][s.myRank - 1] : '🏁'), h('h3', {}, 'Game over'), h('p', {}, 'Your score: ', h('b', {}, String(s.myTotal)), s.myRank ? ` · place ${s.myRank}` : '')), board(s.board, 10));
  };
  let seen = false;
  const tick = async () => {
    // stop once the page has been left (it isn't on the screen yet at the very first check)
    if (screen.isConnected) seen = true;
    else if (seen) return (clearInterval(timer), clearInterval(t2));
    const s = await backend.quizGameState(classId).catch(() => undefined);
    if (s !== undefined) draw(s);
  };
  const tickClock = () => {
    if (ends != null && document.body.contains(clock)) clock.textContent = `⏱ ${Math.max(0, Math.ceil((ends - Date.now()) / 1000))}`;
  };
  timer = setInterval(() => (tick(), tickClock()), POLL);
  const t2 = setInterval(tickClock, 250);
  tick();
  return page(h('p', {}, h('a', { href: '#' }, '← Home')), h('h2', {}, '🎮 Live quiz'), screen);
}

/** For the student home page: a class with a game on now, if any. */
export async function liveGameIn(backend, classes) {
  for (const c of classes) {
    const s = await backend.quizGameState(c.id).catch(() => null);
    if (s && ['lobby', 'question', 'reveal'].includes(s.state)) return { classId: c.id, className: c.name, title: s.title };
  }
  return null;
}
