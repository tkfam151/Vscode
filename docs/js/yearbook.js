// 📔 Class yearbook: a page to look back on the year. The class in numbers, a
// card for every student (days they coded and puzzles they solved, never
// marks) with a short message they write themselves, and a print button.
import { h } from './assignments.js';

const COLORS = ['#2563eb', '#db2777', '#059669', '#d97706', '#7c3aed', '#0891b2', '#dc2626', '#4f46e5'];
const initials = (n) => (n || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() || '').join('');
const hue = (n) => COLORS[[...(n || '')].reduce((a, ch) => a + ch.charCodeAt(0), 0) % COLORS.length];

/** Fun titles for the year: most days coding and the puzzle champion (only when someone earned one). */
export function awards(students) {
  const out = [];
  const top = (key) => {
    const max = Math.max(0, ...students.map((s) => s[key]));
    return max > 0 ? students.filter((s) => s[key] === max) : [];
  };
  const coders = top('days');
  if (coders.length && coders.length <= 3) out.push(['💻', 'Most days coding', coders.map((s) => s.name).join(', '), `${coders[0].days} day${coders[0].days === 1 ? '' : 's'}`]);
  const solvers = top('puzzles');
  if (solvers.length && solvers.length <= 3) out.push(['🧩', 'Puzzle champion', solvers.map((s) => s.name).join(', '), `${solvers[0].puzzles} puzzle${solvers[0].puzzles === 1 ? '' : 's'}`]);
  return out;
}

export function yearbookView({ backend, page, classId }) {
  const body = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  const year = new Date().getMonth() >= 6 ? `${new Date().getFullYear()}–${new Date().getFullYear() + 1}` : `${new Date().getFullYear() - 1}–${new Date().getFullYear()}`;

  const card = (s, y, draw) =>
    h(
      'div',
      { class: 'yb-card' + (s.mine ? ' mine' : '') },
      h('div', { class: 'yb-face', style: `background: ${hue(s.name)}` }, initials(s.name)),
      h('div', { class: 'yb-name' }, s.name),
      h('div', { class: 'yb-stats' }, h('span', { title: 'Days they coded this year' }, `💻 ${s.days}`), h('span', { title: 'Puzzle calendar days solved this year' }, `🧩 ${s.puzzles}`)),
      s.quote ? h('p', { class: 'yb-quote' }, `“${s.quote}”`) : h('p', { class: 'yb-quote muted' }, s.mine ? 'Write your message below.' : '…'),
      y.teacherView && s.quote ? h('button', { class: 'icon yb-clear no-print', type: 'button', title: 'Take this message off the yearbook', 'aria-label': `Clear ${s.name}'s message`, onclick: () => confirm(`Take ${s.name}'s message off the yearbook?`) && backend.yearbookClear(classId, s.id).then(draw) }, '✕') : '',
    );

  const draw = async () => {
    const y = await backend.yearbook(classId).catch((e) => ({ error: e.message }));
    if (!y || y.error) return body.replaceChildren(h('p', { class: 'error' }, y?.error || 'The yearbook is not available for this class.'));
    const me = y.students.find((s) => s.mine);
    const quote = h('input', { maxlength: 140, value: me?.quote || '', placeholder: 'e.g. My best moment was making Snake work!', 'aria-label': 'Your yearbook message' });
    const saved = h('span', { class: 'small muted' });
    const hours = Math.round(y.totals.minutes / 60);
    const aw = awards(y.students);
    body.replaceChildren(
      h('div', { class: 'yb-book' },
        h('div', { class: 'yb-cover' }, h('div', { class: 'yb-year' }, year), h('h1', {}, y.className), h('p', {}, ['Yearbook', y.teacher ? ` · ${y.teacher}` : '', y.school ? ` · ${y.school}` : ''].join(''))),
        h('div', { class: 'yb-numbers' },
          h('div', {}, h('b', {}, String(y.students.length)), h('span', {}, 'coders')),
          h('div', {}, h('b', {}, String(y.totals.days)), h('span', {}, 'days with coding')),
          h('div', {}, h('b', {}, hours >= 1 ? String(hours) : String(y.totals.minutes)), h('span', {}, hours >= 1 ? 'hours of coding' : 'minutes of coding')),
          h('div', {}, h('b', {}, String(y.totals.handIns)), h('span', {}, 'pieces of work handed in')),
          h('div', {}, h('b', {}, String(y.totals.puzzles)), h('span', {}, 'puzzles solved'))),
        aw.length ? h('div', { class: 'yb-awards' }, aw.map(([icon, title, who, what]) => h('div', { class: 'yb-award' }, h('span', { class: 'yb-aicon' }, icon), h('div', {}, h('div', { class: 'small muted' }, title), h('b', {}, who), h('div', { class: 'small' }, what))))) : '',
        h('div', { class: 'yb-grid' }, y.students.map((s) => card(s, y, draw))),
      ),
      me
        ? h('div', { class: 'card yb-mine no-print' },
            h('h3', {}, '✍ Your message for the yearbook'),
            h('p', { class: 'muted small' }, 'Something you are proud of, your favourite moment, or advice for next year’s class. Everyone in the class can read it.'),
            h('div', { class: 'row' }, quote, h('button', { class: 'btn primary', type: 'button', onclick: () => backend.yearbookQuote(classId, quote.value).then(() => ((saved.textContent = 'Saved ✓'), draw()), (e) => (saved.textContent = e.message)) }, 'Save'), saved))
        : '',
    );
  };

  const print = () =>
    import('./print.js').then(({ printDocs }) => {
      const book = body.querySelector('.yb-book');
      if (!book) return;
      const clone = book.cloneNode(true);
      clone.querySelectorAll('.no-print').forEach((x) => x.remove());
      const css = [...document.styleSheets].flatMap((sh) => {
        try {
          return [...sh.cssRules].map((r) => r.cssText).filter((t) => /\.yb-/.test(t));
        } catch {
          return [];
        }
      }).join('\n');
      printDocs({ title: 'Yearbook', flow: true, pages: [{ html: clone.outerHTML }], css: `${css}\n.yb-card{break-inside:avoid}` });
    });

  draw();
  return page(
    h('div', { class: 'row spread no-print' }, h('a', { href: '#' }, '← Back'), h('button', { class: 'btn small', type: 'button', onclick: print }, '🖨 Print or save as PDF')),
    body,
  );
}
