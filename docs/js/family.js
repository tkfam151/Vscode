// The family view: family.html?t=<link>. A read-only page a student shares
// with their parents or carers: classes, work, marks and how often they code.

import { backend } from './backend.js';
import { applyBrand } from './brand.js';
import { h, when } from './assignments.js';

const root = document.getElementById('family');
const token = new URLSearchParams(location.search).get('t') || '';
const STATUS = { 'not started': ['Not started', 'pill'], working: ['Working on it', 'pill wait'], turned_in: ['Handed in', 'pill blue'], returned: ['Marked', 'pill on'] };
const num = (n) => (n == null ? '' : String(Math.round(Number(n) * 100) / 100));

applyBrand();
const r = token ? await backend.familyReport(token).catch(() => null) : null;
if (!r) {
  root.replaceChildren(h('div', { class: 'card' }, h('h2', {}, 'Link not found'), h('p', { class: 'muted' }, 'This family link was turned off, or it is not complete. Ask your child to make a new one from their ClassCode dashboard (👪 Family view).')));
} else {
  document.title = `${r.name} · Family view · ClassCode`;
  root.replaceChildren(
    h('h1', {}, `${r.name}'s coding`),
    h('p', { class: 'muted' }, 'What they are working on in ClassCode. This page is private to your family and cannot change anything.'),
    ...(r.classes.length
      ? r.classes.map((c) => {
          const due = c.work.filter((w) => w.status !== 'turned_in' && w.status !== 'returned' && w.dueAt && new Date(w.dueAt) > Date.now());
          const marked = c.work.filter((w) => w.status === 'returned' && w.score != null);
          return h(
            'div',
            { class: 'card family-class' },
            h('div', { class: 'row spread' }, h('div', {}, h('h2', {}, c.name), h('p', { class: 'muted small' }, `${c.teacher ? `Teacher: ${c.teacher}` : ''}${c.school ? ` · ${c.school}` : ''}`)), c.logo && h('img', { class: 'school-tag-logo', src: c.logo, alt: '' })),
            h(
              'div',
              { class: 'stat-grid' },
              h('div', { class: 'card stat' }, h('div', { class: 'stat-n' }, String(c.daysActive30)), h('div', { class: 'muted small' }, 'days coding in the last 30')),
              h('div', { class: 'card stat' }, h('div', { class: 'stat-n' }, `${c.work.filter((w) => w.status === 'turned_in' || w.status === 'returned').length}/${c.work.length}`), h('div', { class: 'muted small' }, 'pieces of work handed in')),
              h('div', { class: 'card stat' }, h('div', { class: 'stat-n' }, String(due.length)), h('div', { class: 'muted small' }, 'still to do (not yet due)')),
            ),
            c.lastActive && h('p', { class: 'muted small' }, `Last coded on ${new Date(c.lastActive + 'T12:00').toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })}.`),
            c.work.length
              ? h(
                  'table',
                  {},
                  h('thead', {}, h('tr', {}, h('th', {}, 'Work'), h('th', {}, 'Due'), h('th', {}, 'Status'), h('th', {}, 'Mark'))),
                  h(
                    'tbody',
                    {},
                    c.work.map((w) => {
                      const [label, cls] = STATUS[w.status] || [w.status, 'pill'];
                      return h(
                        'tr',
                        {},
                        h('td', {}, w.title, w.feedback && h('div', { class: 'muted small' }, `Teacher: ${w.feedback}`)),
                        h('td', { class: 'small' }, w.dueAt ? when(w.dueAt) : '–'),
                        h('td', {}, h('span', { class: cls }, label)),
                        h('td', {}, w.score != null ? `${num(w.score)} / ${num(w.points)}` : '–'),
                      );
                    }),
                  ),
                )
              : h('p', { class: 'muted' }, 'No work set yet.'),
            marked.length > 0 && h('p', { class: 'muted small' }, `Average mark: ${Math.round((marked.reduce((t, w) => t + Number(w.score) / (Number(w.points) || 1), 0) / marked.length) * 100)}% across ${marked.length} marked piece${marked.length === 1 ? '' : 's'}.`),
          );
        })
      : [h('p', { class: 'muted' }, 'No classes to show.')]),
  );
}
applyBrand(root);
