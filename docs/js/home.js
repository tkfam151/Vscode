// The look of the home page (the class cards students and teachers land on):
// - a menu at the side with your classes and every tool; on a phone it opens from ☰
// - each class gets a banner with a picture behind its name (backdrops.js); the teacher can change it
// - what's due sits on the class it belongs to, with a row of icon buttons under it
// The styles are in dashboard.css, which only index.html loads.

import { h, dueFor } from './assignments.js';
import { featureOn } from './features.js';

export const monogram = (name = '') => {
  const words = String(name).trim().split(/\s+/).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] || '?').slice(0, 2)).toUpperCase();
};

export const greeting = (hour) => (hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening');

// what to call someone: "Mali Srisuk" is Mali, but "Ms Rivera" stays Ms Rivera
const TITLES = /^(mr|mrs|ms|miss|mx|dr|sir|madam|prof|professor|teacher|khun|kru|ajarn|coach)\.?$/i;
export const callName = (name = '') => {
  const words = String(name).trim().split(/\s+/);
  return TITLES.test(words[0]) ? words.join(' ') : words[0];
};

/** Five short "lines of code" for a class's banner: the same name always gives the same picture. */
export function codeLines(name = '') {
  let n = 2166136261;
  for (const ch of String(name)) n = Math.imul(n ^ ch.codePointAt(0), 16777619) >>> 0;
  const next = (max) => {
    n = Math.imul(n ^ (n >>> 15), 2246822519) >>> 0;
    return n % max;
  };
  let indent = 0;
  return Array.from({ length: 5 }, (_, row) => {
    const bars = Array.from({ length: 1 + next(3) }, () => 14 + next(30));
    const line = { indent, bars };
    indent = row === 3 ? 0 : Math.max(0, Math.min(2, indent + (next(3) ? 1 : -1)));
    return line;
  });
}

const NS = 'http://www.w3.org/2000/svg';
export function codeArt(name) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 150 78');
  svg.setAttribute('class', 'cl-art');
  svg.setAttribute('aria-hidden', 'true');
  const bar = (x, y, w, cls) => {
    const r = document.createElementNS(NS, 'rect');
    for (const [k, v] of Object.entries({ x, y, width: w, height: 6, rx: 3, class: cls })) r.setAttribute(k, v);
    svg.append(r);
  };
  let end = 0;
  codeLines(name).forEach((line, row) => {
    let x = line.indent * 16;
    line.bars.forEach((w, i) => {
      bar(x, 6 + row * 15, w, i % 2 ? 'dim' : '');
      x += w + 7;
    });
    end = x;
  });
  bar(end, 66, 4, 'caret');
  svg.lastChild.setAttribute('y', 62);
  svg.lastChild.setAttribute('height', 14);
  svg.lastChild.setAttribute('rx', 1.5);
  return svg;
}

// ---- icons: ClassCode's own simple line drawings, on a 24 by 24 grid ----
export const ICONS = {
  menu: 'M4 7h16M4 12h16M4 17h16',
  close: 'M6 6l12 12M18 6L6 18',
  home: 'M4 11.5L12 5l8 6.5M6.5 10v9h11v-9M10 19v-5h4v5',
  todo: 'M4 7l1.5 1.5L8 6M4 13l1.5 1.5L8 12M4 19l1.5 1.5L8 18M12 7.5h8M12 13.5h8M12 19.5h8',
  calendar: 'M5 6.5h14v13H5zM5 10.5h14M9 4v4M15 4v4',
  plan: 'M5 6.5h14v13H5zM5 10.5h14M9 4v4M15 4v4M9 15l2 2 4-4',
  plus: 'M12 5v14M5 12h14',
  search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.3 15.3L20 20',
  bell: 'M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5L19 18H5zM10 20.5h4M12 3.5v2',
  down: 'M7 10l5 5 5-5',
  inbox: 'M5 5h14v14H5zM5 14h4l1.5 2h3L15 14h4M12 7.5v4M10 9.8l2 2 2-2',
  compare: 'M6 19v-7M12 19V5M18 19v-10M4 19h16',
  labs: 'M9.5 4h5M10.5 4v5.5L5.5 18a1.5 1.5 0 0 0 1.3 2h10.4a1.5 1.5 0 0 0 1.3-2l-5-8.5V4M8 15h8',
  review: 'M5 12a7 7 0 0 1 12-5l2 2M19 5v4h-4M19 12a7 7 0 0 1-12 5l-2-2M5 19v-4h4',
  puzzle: 'M5 8h4a2 2 0 1 1 4 0h4v4a2 2 0 1 1 0 4v4H5z',
  typing: 'M3.5 7h17v10h-17zM7 10.5h.01M10.3 10.5h.01M13.7 10.5h.01M17 10.5h.01M8 14h8',
  errors: 'M6 4.5h11a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1H6zM9 4.5V20M12 9h3M12 12.5h3',
  portfolio: 'M4 7a1 1 0 0 1 1-1h4.5l2 2.5H19a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z',
  people: 'M9 11.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3.5 19c.4-3 2.6-4.5 5.5-4.5s5.1 1.5 5.5 4.5M15.5 5.9a3 3 0 0 1 0 5.2M17 14.9c2 .5 3.2 1.9 3.5 4.1',
  school: 'M4 20V10l8-5 8 5v10M4 20h16M10 20v-5h4v5M9 11.5h.01M15 11.5h.01',
  bingo: 'M5 5h14v14H5zM5 9.7h14M5 14.3h14M9.7 5v14M14.3 5v14',
  party: 'M12 14.5a4.7 4.7 0 1 0 0-9.4 4.7 4.7 0 0 0 0 9.4zM12 14.5l-1 1.8h2zM12 16.3c-1.5 1.5 1.5 2.2 0 4',
  setup: 'M5 7h8M17 7h2M5 12h2M11 12h8M5 17h8M17 17h2M15 5v4M9 10v4M15 15v4',
  safety: 'M12 4l7 2.5v5c0 4.2-2.8 7-7 8.5-4.2-1.5-7-4.3-7-8.5v-5zM9 12l2.2 2.2L15.2 10',
  lock: 'M6.5 11h11v8.5h-11zM9 11V8a3 3 0 0 1 6 0v3M12 14.5v2',
  remote: 'M8 3.5h8v17H8zM11 17.5h2',
  learner: 'M3.5 9.5L12 6l8.5 3.5L12 13zM7 11.3V16c2.5 2 7.5 2 10 0v-4.7M20.5 9.5V15',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 4v2.5M12 17.5V20M4 12h2.5M17.5 12H20M6.3 6.3l1.8 1.8M15.9 15.9l1.8 1.8M17.7 6.3l-1.8 1.8M8.1 15.9l-1.8 1.8',
  signout: 'M13 5H6v14h7M10 12h10M17 9l3 3-3 3',
  code: 'M9 8l-4 4 4 4M15 8l4 4-4 4',
  work: 'M7 5.5h10V20H7zM10 4h4v3h-4zM10 11h4M10 14.5h4',
  stream: 'M5 6h14v10h-7l-4 3.5V16H5z',
  ask: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM9.8 9.8a2.3 2.3 0 1 1 3.2 2.1c-.6.3-1 .8-1 1.6M12 16.3h.01',
  book: 'M5 5.5c2.5-.7 5-.4 7 1 2-1.4 4.5-1.7 7-1V18c-2.5-.7-5-.4-7 1-2-1.4-4.5-1.7-7-1zM12 6.5V19',
  target: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 12h.01',
  play: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM10.3 9l4.7 3-4.7 3z',
  board: 'M4 5.5h16v10H4zM12 15.5v2M8.5 20l3.5-2.5 3.5 2.5M8 9h5M8 12h3',
  star: 'M12 4.5l2.3 4.8 5.2.7-3.8 3.6.9 5.2L12 16.3l-4.6 2.5.9-5.2L4.5 10l5.2-.7z',
  cards: 'M8 4.5h11.5v9H8zM16 13.5V19H4.5v-9H8',
  columns: 'M4.5 5h15v14h-15zM9.5 5v14M14.5 5v14',
  trophy: 'M8 4.5h8V11a4 4 0 0 1-8 0zM8 6H5v1.5a3 3 0 0 0 3 3M16 6h3v1.5a3 3 0 0 1-3 3M12 15v2.5M8.5 19.5h7',
  map: 'M6 7.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 20.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 5.5h7a3.2 3.2 0 0 1 0 6.5H9a3.2 3.2 0 0 0 0 6.5h7',
  more: 'M12 6h.01M12 12h.01M12 18h.01',
  picture: 'M4.5 5.5h15v13h-15zM4.5 15.5l4.5-4.5 4 4 2.5-2.5 4 4M15 9.3h.01',
  eye: 'M3 12s3.3-5.5 9-5.5S21 12 21 12s-3.3 5.5-9 5.5S3 12 3 12zM12 14.3a2.3 2.3 0 1 0 0-4.6 2.3 2.3 0 0 0 0 4.6z',
  marks: 'M4.5 19.5h15M7 15.5l1-3.5 7.5-7.5 2.5 2.5-7.5 7.5z',
};
export function icon(name) {
  const svg = document.createElementNS(NS, 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', class: `ic ic-${name}`, 'aria-hidden': 'true' })) svg.setAttribute(k, v);
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', ICONS[name]);
  svg.append(path);
  return svg;
}

/** The coloured top of a class card. href makes the name (and the banner around it) open the class. */
export const classBanner = ({ name, sub, href, title, initials, look }) =>
  h(
    'div',
    { class: 'cl-banner' + (look?.picture ? ' has-bd' : '') },
    !look?.picture && codeArt(name),
    h('div', { class: 'cl-name' }, h('h3', {}, href ? h('a', { href, title }, name) : name), h('p', { class: 'small' }, sub)),
    h('span', { class: 'cl-who', 'aria-hidden': 'true' }, monogram(initials || name)),
  );

/** A round button that shows only a picture; its name is there for screen readers and on hover. */
export const iconButton = (name, label, attrs = {}) => h('a', { class: 'icon-btn', title: label, ...attrs }, icon(name), h('span', { class: 'sr-only' }, label));

// ---- the menu at the side ----
export const sideLink = (name, label, { tag = 'a', ...attrs } = {}) => h(tag, { class: 'side-link', ...(tag === 'button' && { type: 'button' }), ...attrs }, icon(name), h('span', { class: 'side-t' }, label));

const sideClass = ({ name, sub, href, colour, here }) =>
  h(
    'a',
    { class: 'side-link side-class', href, title: name, 'aria-current': here && 'page', style: `--cls:${colour}` },
    h('span', { class: 'side-mono', 'aria-hidden': 'true' }, monogram(name)),
    h('span', { class: 'side-t' }, h('b', {}, name), sub && h('small', {}, sub)),
  );

const SMALL = 'classcode_side_small'; // remembers that someone made the menu narrow on this device
const WIDE = '(min-width: 1001px)';
/**
 * The menu beside the classes, and its ☰ button for the header.
 * On a laptop ☰ makes it narrow (pictures only); on a tablet or phone it slides over the page.
 * groups: [{ title, links }]; classes go in with setClasses once they are loaded, under their own
 * heading that folds away. mine: { pic, title, links } is that heading and the links above the classes.
 */
export function sideMenu(groups, mine) {
  const mq = matchMedia(WIDE);
  let small = false;
  try {
    small = localStorage.getItem(SMALL) === '1';
  } catch {}
  let open = false;
  const group = (title, links) => h('div', { class: 'side-group', role: 'group', 'aria-label': title || 'Main' }, title && h('p', { class: 'side-title', 'aria-hidden': 'true' }, title), links);
  const fold = h('div', { class: 'side-fold', id: 'sideClasses' }, mine.links);
  const foldBtn = h('button', { type: 'button', class: 'side-link side-fold-h', 'aria-expanded': 'true', 'aria-controls': 'sideClasses', onclick: () => foldBtn.setAttribute('aria-expanded', String(foldBtn.getAttribute('aria-expanded') !== 'true')) }, icon(mine.pic), h('span', { class: 'side-t' }, mine.title), icon('down'));
  const classes = h('div', { class: 'side-group', role: 'group', 'aria-label': mine.title, hidden: true }, foldBtn, fold);
  const shut = h('button', { type: 'button', class: 'side-x', 'aria-label': 'Close the menu', title: 'Close', onclick: () => close() }, icon('close'));
  const nav = h('nav', { class: 'side', id: 'sideMenu', 'aria-label': 'Main' }, shut, group('', groups[0].links), classes, groups.slice(1).map((g) => group(g.title, g.links)));
  const shade = h('div', { class: 'side-shade', onclick: () => close() });
  const button = h('button', { type: 'button', class: 'btn side-btn', 'aria-controls': 'sideMenu', 'aria-label': 'Menu', title: 'Menu', onclick: () => toggle() }, icon('menu'));
  const draw = () => {
    nav.classList.toggle('small', small);
    nav.classList.toggle('open', open);
    button.setAttribute('aria-expanded', String(mq.matches ? !small : open));
    // while it covers the page, the page behind can't be reached with Tab
    for (const el of document.querySelectorAll('#app header.top, #app main, #app .site-foot')) el.inert = open;
  };
  const close = () => {
    if (!open) return;
    open = false;
    draw();
    button.focus();
  };
  const toggle = () => {
    if (mq.matches) {
      small = !small;
      try {
        localStorage.setItem(SMALL, small ? '1' : '');
      } catch {}
      return draw();
    }
    open = true;
    draw();
    shut.focus();
  };
  nav.addEventListener('click', (e) => e.target.closest('a') && close());
  nav.addEventListener('keydown', (e) => e.key === 'Escape' && close());
  const resized = () => {
    if (!nav.isConnected) return mq.removeEventListener('change', resized);
    open = false;
    draw();
  };
  mq.addEventListener('change', resized);
  draw();
  const setClasses = (list) => {
    classes.hidden = !list.length && !mine.links.some((l) => !l.hidden);
    fold.replaceChildren(...mine.links, ...list.map(sideClass));
  };
  return { nav, shade, button, setClasses };
}

// ---- ＋ in the header: create a class or join one ----
/**
 * The ＋ button and its small menu. items: [{ pic, label, hint, onclick }].
 * It closes on a choice, on a click outside it and with Escape, and focus goes back to ＋.
 */
export function plusMenu(label, items) {
  const top = h('summary', { class: 'btn plus-btn', title: label, 'aria-label': label }, icon('plus'));
  const menu = h(
    'details',
    { class: 'plus' },
    top,
    h('div', { class: 'bell-panel plus-panel' }, items.filter(Boolean).map((x) => h('button', { type: 'button', class: 'plus-item', onclick: () => (shut(), x.onclick()) }, icon(x.pic), h('span', { class: 'side-t' }, h('b', {}, x.label), h('small', {}, x.hint))))),
  );
  const shut = () => {
    menu.open = false;
    top.focus();
  };
  menu.addEventListener('keydown', (e) => e.key === 'Escape' && menu.open && shut());
  const outside = (e) => {
    if (!menu.isConnected) return document.removeEventListener('click', outside);
    if (menu.open && !menu.contains(e.target)) menu.open = false;
  };
  menu.addEventListener('toggle', () => menu.open && document.addEventListener('click', outside));
  return menu;
}

/**
 * A small box over the page with one form in it. send() does the work; if it fails, the box stays
 * open and says why. Returns { el, open }: el goes on the page, open() shows it.
 */
export function askBox({ title, text, fields, button, send }) {
  const err = h('p', { class: 'error', role: 'alert', hidden: true });
  const go = h('button', { class: 'btn primary', type: 'submit' }, button);
  const form = h(
    'form',
    {
      class: 'ask-form',
      onsubmit: async (ev) => {
        ev.preventDefault();
        if (go.disabled) return;
        err.hidden = true;
        go.disabled = true;
        try {
          await send();
          el.close();
          form.reset();
        } catch (e) {
          err.textContent = e.message || String(e);
          err.hidden = false;
        }
        go.disabled = false;
      },
    },
    h('h3', { id: `ask-${button.replace(/\W/g, '')}` }, title),
    text && h('p', { class: 'muted small' }, text),
    fields,
    err,
    h('div', { class: 'row ask-end' }, h('button', { class: 'btn', type: 'button', onclick: () => el.close() }, 'Cancel'), go),
  );
  const el = h('dialog', { class: 'card ask', 'aria-labelledby': `ask-${button.replace(/\W/g, '')}` }, form);
  const open = () => {
    if (!el.isConnected || el.open) return;
    err.hidden = true;
    el.showModal();
    form.querySelector('input').focus();
  };
  return { el, open };
}

const midnight = (t) => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d;
};
/** How many calendar days from now until a date (negative once its time has passed). */
export const daysUntil = (due, now = Date.now()) => (new Date(due) < now ? Math.min(-1, Math.round((midnight(due) - midnight(now)) / 86400000)) : Math.round((midnight(due) - midnight(now)) / 86400000));

/** When something is due, in a word or two, and how soon that is. */
export function dueChip(due, now = Date.now()) {
  const days = daysUntil(due, now);
  const d = new Date(due);
  if (days < 0) return { text: 'Overdue', tone: 'late' };
  if (days === 0) return { text: 'Today', tone: 'soon' };
  if (days === 1) return { text: 'Tomorrow', tone: 'soon' };
  if (days < 7) return { text: d.toLocaleDateString('en-GB', { weekday: 'short' }), tone: '' };
  return { text: d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), tone: '' };
}

const DONE = new Set(['turned_in', 'returned', 'late']);
/** What a student still has to hand in for one class: overdue first, then the soonest. */
export const studentDue = (work) =>
  work
    .filter((a) => a.published !== false && !DONE.has(a.mine?.status) && dueFor(a, a.mine))
    .map((a) => ({ a, due: dueFor(a, a.mine) }))
    .sort((x, y) => new Date(x.due) - new Date(y.due));

/** What is due next for a teacher's class, and how much is waiting for a mark. */
export const teacherDue = (work, now = Date.now()) => ({
  next: work
    .filter((a) => a.published !== false && a.dueAt && new Date(a.dueAt) >= now)
    .map((a) => ({ a, due: a.dueAt }))
    .sort((x, y) => new Date(x.due) - new Date(y.due)),
  toMark: work.reduce((n, a) => n + (Number(a.toMark) || 0), 0),
});

const dueRow = ({ a, due }, href) => {
  const chip = dueChip(due);
  const full = new Date(due).toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  return h('li', {}, h('a', { href, title: `Due ${full}` }, h('span', { class: 'cl-due-i', 'aria-hidden': 'true' }, icon(a.kind === 'quiz' ? 'ask' : 'code')), h('span', { class: 'cl-due-t' }, a.title), h('span', { class: `due-chip ${chip.tone}` }, chip.text)));
};

const SHOW = 2;
/** Fills a student card's "due" box. work is undefined when the class's work isn't known. */
export function fillStudentDue(box, c, work) {
  if (!work || !featureOn(c.features, 'assignments') || !featureOn(c.features, 'duesoon')) return;
  const due = studentDue(work);
  box.replaceChildren(
    ...(due.length
      ? [h('p', { class: 'cl-due-h small' }, 'To hand in'), h('ul', { class: 'cl-due' }, due.slice(0, SHOW).map((x) => dueRow(x, `#/assignment/${x.a.id}`)), due.length > SHOW && h('li', {}, h('a', { class: 'cl-due-more', href: `#/work/${c.id}` }, `${due.length - SHOW} more to hand in`)))]
      : [h('p', { class: 'cl-clear small' }, 'Nothing due')]),
  );
}

/** Fills a teacher card's "due" box: what's due next, and work waiting for a mark. */
export function fillTeacherDue(box, c, work) {
  if (!work || !featureOn(c.features, 'assignments')) return;
  const { next, toMark } = teacherDue(work);
  box.replaceChildren(
    ...(next.length ? [h('p', { class: 'cl-due-h small' }, 'Due next'), h('ul', { class: 'cl-due' }, next.slice(0, SHOW).map((x) => dueRow(x, `#/grades/${c.id}?a=${x.a.id}`)))] : [h('p', { class: 'cl-clear small' }, 'Nothing due soon')]),
    ...(toMark ? [h('a', { class: 'cl-mark', href: `#/grades/${c.id}` }, `${toMark} to mark`)] : []),
  );
}
