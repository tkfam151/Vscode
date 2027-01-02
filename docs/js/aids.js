// Everyday help around the app:
// - 📅 Due this week (student home): work due in the next 7 days, and overdue work
// - 🔔 the notification bell (header): new marks, messages and hand-ins since you last looked
// - Aa reading support: an easy-read font, bigger text, high contrast, more
//   spacing, a reading ruler, page tints and read aloud (kept on this device)
// - ⌨ typing practice (#/typing): type real lines of code, with speed and accuracy

import { h, kindIcon } from './assignments.js';
import { daysUntil } from './home.js';
import { featureOn } from './features.js';

const DONE = new Set(['turned_in', 'returned', 'late']);
const get = (k, d) => {
  try {
    return JSON.parse(localStorage.getItem(k)) ?? d;
  } catch {
    return d;
  }
};
const put = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {}
};
const ago = (t) => {
  const m = Math.round((Date.now() - new Date(t)) / 60000);
  return m < 60 ? `${Math.max(1, m)} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
};
const dueText = (d) => {
  const days = daysUntil(d);
  const day = new Date(d).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'short' });
  return days < 0 ? `overdue since ${day}` : days === 0 ? 'due today' : days === 1 ? 'due tomorrow' : `due ${day}`;
};

// Every class's work, loaded once and shared for a short while by the bell and Due this week.
let workCache = null;
export function classWork(backend, who, fresh = false) {
  if (!fresh && workCache && workCache.who === who && workCache.list === backend.listClasses && Date.now() - workCache.at < 60000) return workCache.p;
  const p = backend.listClasses().then((all) =>
    Promise.all(
      all
        .filter((c) => !c.archivedAt)
        .slice(0, 20)
        .map(async (c) => ({
          c,
          work: featureOn(c.features, 'assignments') ? await backend.listAssignments(c.id).catch(() => []) : [],
          news: await backend.listAnnouncements(c.id, 5).catch(() => []),
        })),
    ),
  );
  workCache = { at: Date.now(), p, who, list: backend.listClasses }; // 🎒 Learner view lists other classes
  p.catch(() => (workCache = null));
  return p;
}

/** 📅 Due this week: a student's work due in the next 7 days, and anything overdue. */
export function dueThisWeekCard({ backend, me }) {
  const card = h('div', { class: 'card due-week', hidden: true });
  classWork(backend, me.id)
    .then((list) => {
      const soon = Date.now() + 7 * 86400000;
      const items = list
        .filter((x) => featureOn(x.c.features, 'duesoon'))
        .flatMap(({ c, work }) => work.filter((a) => a.published !== false && a.dueAt && new Date(a.dueAt) < soon && !DONE.has(a.mine?.status)).map((a) => ({ a, c })))
        .sort((x, y) => new Date(x.a.dueAt) - new Date(y.a.dueAt));
      if (!items.length) return;
      card.hidden = false;
      card.replaceChildren(
        h('h3', {}, '📅 Due this week'),
        h(
          'ul',
          { class: 'due-list' },
          items.slice(0, 12).map(({ a, c }) => {
            const d = new Date(a.dueAt);
            return h(
              'li',
              { class: d < Date.now() ? 'late' : '' },
              h('span', { class: 'due-day', 'aria-hidden': 'true' }, h('b', {}, String(d.getDate())), h('i', {}, d.toLocaleDateString('en-GB', { month: 'short' }))),
              h('span', { class: 'due-what' }, h('a', { href: `#/assignment/${a.id}` }, `${kindIcon(a)} ${a.title}`), h('span', { class: 'muted small' }, `${c.name} · ${dueText(a.dueAt)}`)),
            );
          }),
        ),
      );
    })
    .catch(() => {});
  return card;
}

/** 🔔 in the header: what changed since you last opened it. */
export function bell({ backend, me }) {
  const KEY = `classcode_bell_${me.id}`;
  const SEEN_KEY = `classcode_bell_handins_${me.id}`;
  const badge = h('span', { class: 'bell-n', hidden: true });
  const panel = h('div', { class: 'bell-panel' }, h('p', { class: 'muted small' }, 'Loading…'));
  const box = h('details', { class: 'bell' }, h('summary', { class: 'btn small', title: 'Notifications', 'aria-label': 'Notifications' }, '🔔', badge), panel);
  let items = [];
  const draw = () => {
    const last = get(KEY, 0);
    const fresh = items.filter((x) => x.at > last);
    badge.textContent = fresh.length > 9 ? '9+' : String(fresh.length);
    badge.hidden = !fresh.length;
    panel.replaceChildren(
      h('div', { class: 'row spread' }, h('strong', {}, 'Notifications'), items.length > 0 && h('button', { class: 'btn small', onclick: () => (put(KEY, Date.now()), draw()) }, 'Mark all read')),
      ...(items.length ? items.slice(0, 15).map((x) => h('a', { class: `bell-item${x.at > last ? ' new' : ''}`, href: x.href }, h('span', {}, x.text), h('span', { class: 'muted small' }, x.when === false ? '' : ago(x.at)))) : [h('p', { class: 'muted small' }, 'Nothing new.')]),
    );
  };
  box.addEventListener('toggle', () => {
    if (!box.open) put(KEY, Date.now()), draw();
  });
  classWork(backend, me.id)
    .then((list) => {
      const out = [];
      const seen = get(SEEN_KEY, {});
      const nowSeen = {};
      for (const { c, work, news } of list) {
        for (const n of news) if (n.authorName !== me.displayName && n.createdAt) out.push({ at: +new Date(n.createdAt), text: `💬 ${c.name}: ${String(n.body || '').slice(0, 80)}`, href: me.role === 'student' ? '#' : `#/class/${c.id}` });
        for (const a of work) {
          if (me.role === 'student') {
            if (a.mine?.status === 'returned' && a.mine.returnedAt) out.push({ at: +new Date(a.mine.returnedAt), text: `✅ ${a.title} was marked`, href: `#/assignment/${a.id}` });
            if (a.dueAt && !DONE.has(a.mine?.status) && new Date(a.dueAt) > Date.now() && new Date(a.dueAt) - Date.now() < 48 * 3600000) out.push({ at: Date.now() - 1, when: false, text: `⏰ ${a.title} is ${dueText(a.dueAt)}`, href: `#/assignment/${a.id}` });
          } else if (a.turnedIn != null) {
            nowSeen[a.id] = a.turnedIn;
            const more = a.turnedIn - (seen[a.id] ?? a.turnedIn);
            if (more > 0) out.push({ at: Date.now() - 2, when: false, text: `📥 ${more} new hand-in${more === 1 ? '' : 's'}: ${a.title} (${c.name})`, href: `#/gradebook/${c.id}` });
          }
        }
      }
      if (me.role !== 'student') box.addEventListener('toggle', () => !box.open && put(SEEN_KEY, { ...seen, ...nowSeen }), { once: true });
      items = out.sort((a, b) => b.at - a.at);
      draw();
    })
    .catch(() => box.remove());
  return box;
}

// ------------------------------------------------------- reading support --

const READ_KEY = 'classcode_reading';
let fontLoaded = false;
/** Applies the saved reading settings to this page. Call once on every page. */
export function applyReading() {
  const r = get(READ_KEY, {});
  const el = document.documentElement;
  el.classList.toggle('read-font', !!r.font);
  el.classList.toggle('read-contrast', !!r.contrast);
  el.classList.toggle('read-spacing', !!r.spacing);
  el.dataset.textSize = r.size || '';
  el.dataset.tint = r.tint || '';
  ruler(!!r.ruler);
  if (r.font && !fontLoaded) {
    fontLoaded = true;
    const l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible:wght@400;700&display=swap';
    document.head.append(l);
  }
}

/** 📏 A reading ruler: a clear band that follows the pointer (or the focused line) and dims the rest. */
let rulerEl = null;
const moveRuler = (e) => rulerEl && (rulerEl.style.top = `${e.clientY}px`);
const focusRuler = (e) => {
  if (!rulerEl || !e.target?.getBoundingClientRect) return;
  const b = e.target.getBoundingClientRect();
  rulerEl.style.top = `${b.top + b.height / 2}px`;
};
function ruler(on) {
  if (on && !rulerEl) {
    rulerEl = document.createElement('div');
    rulerEl.className = 'read-ruler';
    rulerEl.setAttribute('aria-hidden', 'true');
    rulerEl.style.top = '40vh';
    document.body.append(rulerEl);
    addEventListener('pointermove', moveRuler, { passive: true });
    addEventListener('focusin', focusRuler);
  } else if (!on && rulerEl) {
    rulerEl.remove();
    rulerEl = null;
    removeEventListener('pointermove', moveRuler);
    removeEventListener('focusin', focusRuler);
  }
}

/** Reads text aloud with the browser's own voice (English or Thai, from the text). */
export function speak(text) {
  if (!('speechSynthesis' in window)) return alert('This browser cannot read aloud.');
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(String(text).slice(0, 4000));
  u.lang = /[฀-๿]/.test(text) ? 'th-TH' : 'en-GB';
  u.rate = Number(get(READ_KEY, {}).rate) || 0.95;
  speechSynthesis.speak(u);
}

/** Aa in the header: reading settings. */
export function readingMenu() {
  const r = get(READ_KEY, {});
  const save = () => (put(READ_KEY, r), applyReading());
  const check = (key, label) => h('label', { class: 'inline' }, h('input', { type: 'checkbox', checked: !!r[key], onchange: (e) => ((r[key] = e.target.checked), save()) }), ` ${label}`);
  const size = h('select', { 'aria-label': 'Text size', onchange: (e) => ((r.size = e.target.value), save()) }, [['', 'Normal'], ['l', 'Large'], ['xl', 'Extra large']].map(([v, t]) => h('option', { value: v, selected: (r.size || '') === v }, t)));
  return h(
    'details',
    { class: 'reading', 'data-feature': 'reading' },
    h('summary', { class: 'btn small', title: 'Reading support: easier font, bigger text, read aloud', 'aria-label': 'Reading support' }, 'Aa'),
    h(
      'div',
      { class: 'bell-panel reading-panel' },
      h('strong', {}, 'Reading support'),
      h('label', { class: 'inline' }, 'Text size ', size),
      check('font', 'Easy-read font'),
      check('spacing', 'More space between lines'),
      check('contrast', 'High contrast'),
      check('ruler', 'Reading ruler (follows the pointer)'),
      h('label', { class: 'inline' }, 'Page tint ', h('select', { 'aria-label': 'Page tint', onchange: (e) => ((r.tint = e.target.value), save()) }, [['', 'None'], ['cream', 'Cream'], ['blue', 'Blue'], ['green', 'Green'], ['rose', 'Rose'], ['grey', 'Grey']].map(([v, t]) => h('option', { value: v, selected: (r.tint || '') === v }, t)))),
      h('label', { class: 'inline' }, 'Reading speed ', h('select', { 'aria-label': 'Reading speed', onchange: (e) => ((r.rate = Number(e.target.value)), save()) }, [[0.7, 'Slow'], [0.95, 'Normal'], [1.2, 'Fast']].map(([v, t]) => h('option', { value: v, selected: Number(r.rate || 0.95) === v }, t)))),
      h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: () => speak(String(getSelection()) || document.querySelector('main')?.innerText || '') }, '🔊 Read aloud'), h('button', { class: 'btn small', onclick: () => speechSynthesis?.cancel() }, '■ Stop')),
      h('p', { class: 'muted small' }, 'Select some text first to read just that. Settings stay on this device.'),
    ),
  );
}

// -------------------------------------------------------- typing practice --

const LINES = {
  python: [
    'print("Hello, world!")',
    'name = input("What is your name? ")',
    'for i in range(10):',
    '    print(i * i)',
    'if score >= 50:',
    '    print("You passed!")',
    'def add(a, b):',
    '    return a + b',
    'numbers = [3, 1, 4, 1, 5, 9, 2, 6]',
    'total = sum(numbers) / len(numbers)',
    'while lives > 0:',
    'fruits = {"apple": 3, "mango": 5}',
    'import random',
    'guess = random.randint(1, 100)',
    'with open("data.txt") as f:',
    'words = text.split()',
    'print(f"{name} has {points} points")',
    'class Player:',
    '    def __init__(self, name):',
    'squares = [x ** 2 for x in range(5)]',
  ],
  javascript: [
    'console.log("Hello, world!");',
    'let score = 0;',
    'const names = ["Ann", "Ben", "Chai"];',
    'for (let i = 0; i < 10; i++) {',
    'function add(a, b) { return a + b; }',
    'if (score > 10) { alert("Well done!"); }',
    'document.querySelector("#title").textContent = "Hi";',
    'button.addEventListener("click", () => count++);',
    'const total = prices.reduce((a, b) => a + b, 0);',
    'const user = { name: "Mali", age: 12 };',
  ],
  html: ['<h1>My first page</h1>', '<p>Hello, I like coding.</p>', '<a href="about.html">About me</a>', '<img src="cat.png" alt="A cat">', '<ul><li>Apples</li><li>Mangoes</li></ul>', '<button id="go">Go!</button>'],
  // ⌨ symbols: short lines full of the keys that are hard to find
  symbols: [
    '( ) [ ] { }',
    '" " \' \' : ;',
    '+ - * / % =',
    '< > <= >= == !=',
    'x[0] = (a + b) * 2',
    'nums = [1, 2, 3]',
    'ages = {"Ana": 12}',
    'print(f"{x}%")',
    'a // b, a % b, a ** 2',
    'total += price * (1 - off / 100)',
    'if a != b and c <= d:',
    'if (a !== b && c <= d) {',
    'return {"ok": True, "items": []}',
    'arr.map((n) => n * 2);',
    'name = input("Name? ")',
    '# score: 10 / 10 ~ great!',
    'path = "C:\\work\\main.py"',
    '<div class="box"></div>',
    'nums[-1] == nums[len(nums) - 1]',
    'email = user + "@" + site',
    'x = y if y > 0 else -y',
    'a | b & c ^ d',
    '`Hi ${name}!`',
    'h1 { color: #0f766e; }',
  ],
};
// the name of each symbol, shown under the line in symbols mode
const SYMBOL_NAMES = {
  '(': 'opening round bracket', ')': 'closing round bracket', '[': 'opening square bracket', ']': 'closing square bracket', '{': 'opening curly bracket', '}': 'closing curly bracket',
  '"': 'double quote (Shift + \')', "'": 'single quote', ':': 'colon (Shift + ;)', ';': 'semicolon', '+': 'plus (Shift + =)', '-': 'minus', '*': 'star (Shift + 8)', '/': 'slash',
  '%': 'percent (Shift + 5)', '=': 'equals', '<': 'less than (Shift + ,)', '>': 'greater than (Shift + .)', '!': 'exclamation mark (Shift + 1)', '#': 'hash (Shift + 3)', '~': 'tilde (Shift + `)',
  '\\': 'backslash', '@': 'at (Shift + 2)', '&': 'ampersand (Shift + 7)', '|': 'bar (Shift + \\)', '^': 'caret (Shift + 6)', '`': 'backtick (left of 1)', '$': 'dollar (Shift + 4)', ',': 'comma', '.': 'full stop', '?': 'question mark (Shift + /)', '_': 'underscore (Shift + -)',
};

export function typingView({ page }) {
  const BEST = 'classcode_typing_best';
  let lang = 'python';
  let queue = [];
  let line = '';
  let started = 0;
  let typed = 0;
  let errors = 0;
  let lines = 0;
  const target = h('pre', { class: 'type-target', 'aria-live': 'polite' });
  const input = h('input', { class: 'type-input', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': 'Type the line above' });
  const stats = h('div', { class: 'type-stats' });
  const keyHint = h('p', { class: 'type-key muted small', 'aria-live': 'polite' });
  const best = h('p', { class: 'muted small' });
  const showBest = () => {
    const b = get(BEST, {})[lang];
    best.textContent = b ? `Your best for ${lang}: ${b.wpm} words a minute at ${b.acc}% accuracy.` : 'Type 5 lines to set your first best score.';
  };
  const next = () => {
    if (!queue.length) queue = [...LINES[lang]].sort(() => Math.random() - 0.5);
    line = queue.pop();
    input.value = '';
    draw();
  };
  const reset = () => {
    started = typed = errors = lines = 0;
    queue = [];
    stats.textContent = '';
    showBest();
    next();
  };
  const draw = () => {
    const v = input.value;
    target.replaceChildren(...[...line].map((ch, i) => h('span', { class: i < v.length ? (v[i] === ch ? 'ok' : 'bad') : i === v.length ? 'cur' : '' }, ch)));
    const ch = [...line.slice(v.length)].find((c) => SYMBOL_NAMES[c]);
    keyHint.textContent = lang === 'symbols' && ch ? `Next symbol: ${ch}  ${SYMBOL_NAMES[ch]}` : '';
  };
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      input.setRangeText('    ', input.selectionStart, input.selectionEnd, 'end');
      input.dispatchEvent(new Event('input'));
    }
  });
  input.addEventListener('input', (e) => {
    if (!started) started = Date.now();
    const v = input.value;
    if (e.inputType?.startsWith('insert') && v.length && v[v.length - 1] !== line[v.length - 1]) errors++;
    if (e.inputType?.startsWith('insert')) typed++;
    draw();
    if (v === line) {
      lines++;
      const mins = (Date.now() - started) / 60000;
      const wpm = Math.round(typed / 5 / Math.max(mins, 1 / 60));
      const acc = Math.max(0, Math.round(((typed - errors) / Math.max(typed, 1)) * 100));
      stats.replaceChildren(h('span', {}, h('b', {}, String(wpm)), ' words a minute'), h('span', {}, h('b', {}, `${acc}%`), ' accuracy'), h('span', {}, h('b', {}, String(lines)), ' lines'));
      if (lines >= 5) {
        const all = get(BEST, {});
        if (!all[lang] || wpm * acc > all[lang].wpm * all[lang].acc) put(BEST, { ...all, [lang]: { wpm, acc } });
        showBest();
      }
      next();
    }
  });
  const langs = h('div', { class: 'row' }, Object.keys(LINES).map((k) => h('button', { class: 'btn small', onclick: (e) => ((lang = k), [...langs.children].forEach((b) => b.classList.toggle('primary', b === e.target)), reset(), input.focus()) }, k === 'javascript' ? 'JavaScript' : k === 'html' ? 'HTML' : k === 'symbols' ? '⌨ Symbols' : 'Python')));
  langs.firstChild.classList.add('primary');
  reset();
  setTimeout(() => input.focus(), 50);
  return page(
    h('p', {}, h('a', { href: '#' }, '← Home')),
    h('h2', {}, '⌨ Typing practice'),
    h('p', { class: 'muted' }, 'Type each line of real code exactly, brackets and all. Speed counts 5 letters as a word. Press Tab for 4 spaces.'),
    langs,
    h('div', { class: 'card type-card' }, target, input, keyHint, stats),
    best,
  );
}
