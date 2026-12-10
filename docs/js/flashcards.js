// 🃏 Revision flashcards: teachers make sets (typed, or made from the class coding words and
// quiz questions); students study with spaced review (boxes 1-5: a card you know comes back
// later and later) and race a match game.

import { h } from './assignments.js';

const errorBox = () => h('p', { class: 'error', role: 'alert', hidden: true });
const showError = (box, e) => {
  box.textContent = e?.message || String(e);
  box.hidden = false;
};
const rid = () => Math.random().toString(36).slice(2, 10);
const today = () => new Date().toISOString().slice(0, 10);
const addDays = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const DAYS = [0, 0, 1, 3, 7, 21]; // days until a card in box 1-5 comes back
const shuffle = (list) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/** Read a card aloud (Thai or English voice, by the text). */
export function speak(text) {
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(String(text));
  u.lang = /[฀-๿]/.test(text) ? 'th-TH' : 'en-US';
  u.rate = 0.9;
  speechSynthesis.speak(u);
}
const sayBtn = (text) => h('button', { type: 'button', class: 'icon say', title: 'Listen', 'aria-label': `Listen: ${text}`, onclick: (ev) => (ev.stopPropagation(), speak(text)) }, '🔊');

/** "term - meaning" lines (also tab, " – ", ":" or " = ") into cards. */
export function parseCards(text) {
  return String(text || '')
    .split('\n')
    .map((line) => {
      const m = /^(.+?)(?:\t|\s+[-–—=]\s+|\s*:\s+)(.+)$/.exec(line.trim());
      return m ? { front: m[1].trim().slice(0, 500), back: m[2].trim().slice(0, 1000) } : null;
    })
    .filter(Boolean);
}
const cardsText = (cards) => cards.map((c) => `${c.front} - ${c.back}`).join('\n');
const dueCards = (set, p = {}) => set.cards.filter((c) => !p[c.id] || p[c.id].due <= today());
const learnt = (set, p = {}) => set.cards.filter((c) => p[c.id]?.box >= 4).length;

/** The flashcards page for a class. */
export function flashcardsView({ backend, page, classId, me }) {
  const teacher = me.role !== 'student';
  const err = errorBox();
  const body = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  const view = page(h('p', {}, h('a', { href: teacher ? `#/class/${classId}` : '#' }, teacher ? '← Back to the class' : '← My classes')), h('h2', {}, '🃏 Flashcards'), err, body);
  let sets = [];
  const load = async () => {
    sets = await backend.flashSets(classId);
    list();
  };

  // ---- the list of sets ----
  function list() {
    body.replaceChildren(
      teacher ? h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn primary', onclick: () => edit(null) }, '＋ New set')) : '',
      ...(sets.length
        ? sets.map((s) => {
            const due = dueCards(s, s.mine || {}).length;
            return h(
              'div',
              { class: 'card flash-set' },
              h('div', { class: 'row spread' }, h('h3', {}, s.title, !s.published ? h('span', { class: 'pill' }, 'Draft') : ''), h('span', { class: 'muted small' }, `${s.cards.length} cards`)),
              teacher
                ? h(
                    'div',
                    { class: 'row' },
                    h('button', { type: 'button', class: 'btn small', onclick: () => edit(s) }, '✎ Edit'),
                    h('button', { type: 'button', class: 'btn small', onclick: () => progress(s) }, '📊 Progress'),
                    h('button', { type: 'button', class: 'btn small', onclick: () => study(s, true) }, '👀 Try it'),
                    h(
                      'button',
                      {
                        type: 'button',
                        class: 'btn small danger',
                        onclick: async () => {
                          if (!confirm(`Delete "${s.title}" and everyone's progress on it?`)) return;
                          await backend.flashDeleteSet(s.id).catch((e) => showError(err, e));
                          load();
                        },
                      },
                      'Delete',
                    ),
                  )
                : h(
                    'div',
                    { class: 'row' },
                    h('span', { class: 'muted small' }, `${learnt(s, s.mine || {})} of ${s.cards.length} learnt · ${due} to review today`),
                    h('span', { class: 'spacer' }),
                    h('button', { type: 'button', class: 'btn primary small', onclick: () => study(s) }, due ? `Study (${due})` : 'Study again'),
                    h('button', { type: 'button', class: 'btn small', onclick: () => match(s) }, `⏱ Match game${s.mine?.best ? ` · best ${s.mine.best}s` : ''}`),
                  ),
            );
          })
        : [h('p', { class: 'muted' }, teacher ? 'No sets yet. Make one: a word and its meaning on each line.' : 'No flashcards yet.')]),
    );
  }

  // ---- teacher: make or change a set ----
  function edit(s) {
    const title = h('input', { value: s?.title || '', maxlength: 120, placeholder: 'e.g. Unit 3: loops' });
    const text = h('textarea', { rows: 12, value: s ? cardsText(s.cards) : '', placeholder: 'One card per line: the front, a dash, then the back\nvariable - a named box that stores a value\nloop - code that repeats\nlen() - how many items are in a list' });
    const count = h('span', { class: 'muted small' });
    const pub = h('input', { type: 'checkbox', checked: s ? s.published : true });
    const upd = () => (count.textContent = `${parseCards(text.value).length} cards`);
    text.oninput = upd;
    upd();
    const save = h('button', { type: 'button', class: 'btn primary' }, 'Save');
    save.onclick = async () => {
      err.hidden = true;
      try {
        // keep card ids (and so students' progress) for cards whose front didn't change
        const old = new Map((s?.cards || []).map((c) => [c.front, c.id]));
        const cards = parseCards(text.value).map((c) => ({ id: old.get(c.front) || rid(), ...c }));
        await backend.flashSaveSet(classId, { id: s?.id || null, title: title.value, cards, published: pub.checked });
        await load();
      } catch (e) {
        showError(err, e);
      }
    };
    body.replaceChildren(
      h(
        'div',
        { class: 'card' },
        h('h3', {}, s ? 'Edit set' : 'New set'),
        h('label', {}, 'Title', title),
        h('label', {}, 'Cards ', count, text),
        h('p', { class: 'muted small' }, 'Separate the front and back with a dash ( - ), a colon, an equals sign or a tab. You can paste two columns from a spreadsheet.'),
        h('div', { class: 'row' }, h('span', { class: 'small muted' }, 'Add cards from:'), h('button', { type: 'button', class: 'btn small', onclick: () => addFrom(text, 'words', upd) }, '📖 Coding words'), h('button', { type: 'button', class: 'btn small', onclick: () => addFrom(text, 'quiz', upd) }, '📝 Quiz questions')),
        h('label', { class: 'inline' }, pub, ' Students can see it'),
        h('div', { class: 'row' }, save, h('button', { type: 'button', class: 'btn', onclick: list }, 'Cancel')),
      ),
    );
  }

  // ---- teacher: add cards from the class coding words or the answers to quiz questions ----
  async function addFrom(text, what, upd) {
    err.hidden = true;
    try {
      const flat = (t) => String(t || '').replace(/\s+/g, ' ').trim();
      let lines = [];
      if (what === 'words') {
        lines = (await backend.classWords(classId)).map((w) => `${flat(w.word)} - ${flat(w.meaning)}`);
      } else {
        const quizzes = (await backend.listAssignments(classId)).filter((a) => a.questions > 0);
        if (!quizzes.length) throw new Error('This class has no quiz questions yet.');
        for (const q of quizzes) {
          const a = await backend.getAssignment(q.id);
          const key = a.key || {};
          for (const qq of a.quiz || []) {
            const k = key[qq.id];
            const ans = qq.type === 'short' ? (Array.isArray(k) ? k[0] : '') : qq.type === 'multi' ? (k || []).map((j) => qq.options?.[j]).filter(Boolean).join('; ') : qq.type === 'choice' && Number.isInteger(k) ? qq.options?.[k] : '';
            if (flat(qq.text) && flat(ans)) lines.push(`${flat(qq.text).replace(/ [-–—=] /g, ' ')} - ${flat(ans)}`);
          }
        }
      }
      const have = new Set(parseCards(text.value).map((c) => c.front));
      const add = lines.filter((l) => !have.has(parseCards(l)[0]?.front));
      if (!add.length) throw new Error(what === 'words' ? 'No new coding words to add.' : 'No new questions with a single written answer to add.');
      text.value = [text.value.trim(), ...add].filter(Boolean).join('\n');
      upd();
    } catch (e) {
      showError(err, e);
    }
  }

  // ---- teacher: how each student is doing ----
  async function progress(s) {
    const rows = await backend.flashClassProgress(s.id).catch((e) => (showError(err, e), []));
    body.replaceChildren(
      h('p', {}, h('button', { type: 'button', class: 'btn small', onclick: list }, '← All sets')),
      h(
        'div',
        { class: 'card' },
        h('h3', {}, `📊 ${s.title}`),
        h('p', { class: 'muted small' }, 'Learnt = the card is in box 4 or 5 (answered right several times, days apart).'),
        h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Student'), h('th', {}, 'Learnt'), h('th', {}, 'Seen'), h('th', {}, 'Best match time'))), h('tbody', {}, rows.map((r) => h('tr', {}, h('td', {}, r.name), h('td', {}, `${r.learnt} / ${s.cards.length}`), h('td', {}, String(r.seen)), h('td', {}, r.best ? `${r.best}s` : '—'))))),
      ),
    );
  }

  // ---- study: spaced review ----
  function study(s, preview = false) {
    const p = structuredClone(s.mine || {});
    let queue = shuffle(dueCards(s, p));
    if (!queue.length) queue = shuffle(s.cards); // nothing due: go through them all again
    queue = queue.slice(0, 30);
    let done = 0;
    let flipped = false;
    const card = h('div', { class: 'flash-card', role: 'button', tabindex: '0', 'aria-live': 'polite', title: 'Click (or press Space) to flip' });
    const status = h('p', { class: 'muted small' });
    const btns = h('div', { class: 'row flash-rate' });
    const saveP = () => (preview ? Promise.resolve() : backend.flashSaveProgress(s.id, p).catch((e) => showError(err, e)));
    const show = () => {
      const c = queue[0];
      if (!c) {
        saveP();
        s.mine = p;
        return body.replaceChildren(h('div', { class: 'card flash-done' }, h('h3', {}, '🎉 Done for now'), h('p', {}, `${learnt(s, p)} of ${s.cards.length} cards learnt. Cards you knew come back in a few days.`), h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn primary', onclick: list }, 'Back to the sets'), !teacher && h('button', { type: 'button', class: 'btn', onclick: () => match(s) }, '⏱ Match game'))));
      }
      card.replaceChildren(h('span', { class: 'flash-side muted small' }, flipped ? 'Back' : 'Front'), h('span', { class: 'flash-text' }, flipped ? c.back : c.front), sayBtn(flipped ? c.back : c.front));
      card.classList.toggle('flipped', flipped);
      status.textContent = `${queue.length} left · ${done} done`;
      btns.replaceChildren(
        ...(flipped
          ? [
              h('button', { type: 'button', class: 'btn', onclick: () => rate(0) }, '😕 Again'),
              h('button', { type: 'button', class: 'btn primary', onclick: () => rate(1) }, '🙂 Good'),
              h('button', { type: 'button', class: 'btn', onclick: () => rate(2) }, '😎 Easy'),
            ]
          : [h('button', { type: 'button', class: 'btn primary', onclick: flip }, 'Show the back')]),
      );
    };
    const flip = () => ((flipped = !flipped), show());
    card.onclick = flip;
    const rate = (how) => {
      const c = queue.shift();
      const box = how === 0 ? 1 : Math.min(5, (p[c.id]?.box || 1) + how);
      p[c.id] = { box, due: addDays(DAYS[box]) };
      if (how === 0) queue.push(c); // again: once more this time
      else done++;
      flipped = false;
      if (done % 5 === 0) saveP();
      show();
    };
    const keys = (ev) => {
      if (!card.isConnected) return document.removeEventListener('keydown', keys);
      if (ev.target.closest?.('input, textarea')) return;
      if (ev.key === ' ') (ev.preventDefault(), flip());
      else if (flipped && ['1', '2', '3'].includes(ev.key)) rate(Number(ev.key) - 1);
    };
    document.addEventListener('keydown', keys);
    body.replaceChildren(
      h('p', {}, h('button', { type: 'button', class: 'btn small', onclick: () => (saveP(), (s.mine = p), list()) }, '← All sets')),
      h('h3', {}, s.title),
      card,
      btns,
      status,
      h('p', { class: 'muted small' }, 'Space flips the card. After flipping: 1 = again, 2 = good, 3 = easy.'),
    );
    show();
  }

  // ---- match game: pair the fronts and backs as fast as you can ----
  function match(s) {
    const picks = shuffle(s.cards).slice(0, 6);
    const tiles = shuffle(picks.flatMap((c) => [{ id: c.id, text: c.front }, { id: c.id, text: c.back }]));
    let first = null;
    let left = picks.length;
    let penalty = 0;
    const start = Date.now();
    const clock = h('strong', {}, '0.0s');
    const tick = setInterval(() => {
      if (!clock.isConnected) return clearInterval(tick);
      clock.textContent = `${((Date.now() - start) / 1000 + penalty).toFixed(1)}s`;
    }, 100);
    const grid = h('div', { class: 'match-grid' });
    for (const t of tiles) {
      const b = h('button', { type: 'button', class: 'match-tile' }, t.text);
      b.onclick = () => {
        if (b.classList.contains('gone') || b === first?.b) return;
        if (!first) {
          first = { t, b };
          b.classList.add('picked');
          return;
        }
        if (first.t.id === t.id) {
          b.classList.add('gone');
          first.b.classList.add('gone');
          first.b.classList.remove('picked');
          first = null;
          if (--left === 0) finish();
        } else {
          penalty += 1;
          b.classList.add('wrong');
          first.b.classList.add('wrong');
          const a = first.b;
          setTimeout(() => (a.classList.remove('wrong', 'picked'), b.classList.remove('wrong')), 450);
          first = null;
        }
      };
      grid.append(b);
    }
    const finish = async () => {
      clearInterval(tick);
      const secs = Math.round(((Date.now() - start) / 1000 + penalty) * 10) / 10;
      const p = structuredClone(s.mine || {});
      const best = !p.best || secs < p.best;
      if (best && !teacher) {
        p.best = secs;
        s.mine = p;
        await backend.flashSaveProgress(s.id, p).catch((e) => showError(err, e));
      }
      body.replaceChildren(h('div', { class: 'card flash-done' }, h('h3', {}, `⏱ ${secs}s`), h('p', {}, best && !teacher ? '🏆 Your best time!' : `Your best: ${p.best}s`), h('p', { class: 'muted small' }, 'Each wrong pair adds 1 second.'), h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn primary', onclick: () => match(s) }, 'Play again'), h('button', { type: 'button', class: 'btn', onclick: list }, 'Back to the sets'))));
    };
    body.replaceChildren(h('p', {}, h('button', { type: 'button', class: 'btn small', onclick: list }, '← All sets')), h('div', { class: 'row spread' }, h('h3', {}, `⏱ Match: ${s.title}`), clock), h('p', { class: 'muted small' }, 'Click a word, then its partner. Wrong pairs add 1 second.'), grid);
  }

  load().catch((e) => showError(err, e));
  return view;
}
