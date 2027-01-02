// The look of the home page (the class cards students and teachers land on):
// - each class gets a banner in its own colour, with a few "lines of code" drawn from its name
// - what's due sits on the class it belongs to
// - the page's tools are a row of small tiles
// The styles are in dashboard.css, which only index.html loads.

import { h, kindIcon, dueFor } from './assignments.js';
import { featureOn } from './features.js';

// each class gets its own colour, in the order the classes are listed (all dark enough for white text)
export const CLASS_COLOURS = ['#2563eb', '#0f766e', '#c2410c', '#7c3aed', '#be185d', '#15803d', '#b45309', '#0369a1'];
export const classColour = (i) => CLASS_COLOURS[((i % CLASS_COLOURS.length) + CLASS_COLOURS.length) % CLASS_COLOURS.length];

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
function codeArt(name) {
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

/** The coloured top of a class card. href makes the whole banner open the class. */
export const classBanner = ({ name, sub, href, title }) =>
  h(
    'div',
    { class: 'cl-banner' },
    codeArt(name),
    h('span', { class: 'st-mono', 'aria-hidden': 'true' }, monogram(name)),
    h('div', { class: 'cl-name' }, h('h3', {}, href ? h('a', { href, title }, name) : name), h('p', { class: 'small' }, sub)),
  );

/** One tool in the row at the top: a small picture with its name under it. */
export const toolTile = (icon, label, attrs) => h('a', { class: 'tool-tile', ...attrs }, h('span', { class: 'tool-i', 'aria-hidden': 'true' }, icon), h('span', { class: 'tool-t' }, label));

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
  return h('li', {}, h('a', { href, title: `Due ${full}` }, h('span', { class: 'cl-due-i', 'aria-hidden': 'true' }, kindIcon(a)), h('span', { class: 'cl-due-t' }, a.title), h('span', { class: `due-chip ${chip.tone}` }, chip.text)));
};

const SHOW = 2;
/** Fills a student card's "due" box. work is undefined when the class's work isn't known. */
export function fillStudentDue(box, c, work) {
  if (!work || !featureOn(c.features, 'assignments') || !featureOn(c.features, 'duesoon')) return;
  const due = studentDue(work);
  box.replaceChildren(
    due.length
      ? h('ul', { class: 'cl-due' }, due.slice(0, SHOW).map((x) => dueRow(x, `#/assignment/${x.a.id}`)), due.length > SHOW && h('li', {}, h('a', { class: 'cl-due-more', href: `#/work/${c.id}` }, `${due.length - SHOW} more to hand in`)))
      : h('p', { class: 'cl-clear small' }, 'Nothing due'),
  );
}

/** Fills a teacher card's "due" box: what's due next, and work waiting for a mark. */
export function fillTeacherDue(box, c, work) {
  if (!work || !featureOn(c.features, 'assignments')) return;
  const { next, toMark } = teacherDue(work);
  box.replaceChildren(
    next.length ? h('ul', { class: 'cl-due' }, next.slice(0, SHOW).map((x) => dueRow(x, `#/grades/${c.id}?a=${x.a.id}`))) : h('p', { class: 'cl-clear small' }, 'Nothing due soon'),
    ...(toMark ? [h('a', { class: 'cl-mark', href: `#/grades/${c.id}` }, `${toMark} to mark`)] : []),
  );
}
