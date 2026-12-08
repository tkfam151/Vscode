// The cover teacher's page: cover.html?t=<link>. Made by the class's teacher
// for a few hours: the plan, the students' names (a register to tick on paper)
// and the current work. Needs no account; the link stops working by itself.

import { applyReading } from './aids.js';
import { backend } from './backend.js';
import { applyBrand } from './brand.js';
import { h } from './assignments.js';

const root = document.getElementById('cover');
const token = new URLSearchParams(location.search).get('t') || '';
applyBrand();
const c = token ? await backend.coverView(token).catch(() => null) : null;
if (!c) {
  root.replaceChildren(h('div', { class: 'card' }, h('h1', {}, 'Link not found'), h('p', { class: 'muted' }, 'This cover link has run out or was turned off. Ask the class teacher or the school office for a new one.')));
} else {
  document.title = `Cover: ${c.className} · ClassCode`;
  const fmt = (d) => new Date(d).toLocaleString([], { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  root.replaceChildren(
    h('div', { class: 'row spread' }, h('div', {}, h('h1', {}, `Cover lesson: ${c.className}`), h('p', { class: 'muted' }, [c.teacher && `Class teacher: ${c.teacher}`, c.school].filter(Boolean).join(' · '))), c.logo && h('img', { class: 'school-tag-logo', src: c.logo, alt: '' })),
    h('div', { class: 'card' }, h('h2', {}, '📋 The plan'), h('p', { class: 'pre-wrap' }, c.note || 'No plan was written. Students can carry on with their current work below.')),
    h(
      'div',
      { class: 'card' },
      h('h2', {}, '📝 Current work'),
      c.work.length ? h('ul', {}, c.work.map((w) => h('li', {}, `${w.kind === 'quiz' ? '❓' : '💻'} ${w.title}`, w.dueAt ? h('span', { class: 'muted small' }, ` · due ${fmt(w.dueAt)}`) : null))) : h('p', { class: 'muted' }, 'No work set right now.'),
      h('p', { class: 'muted small' }, 'Students open ClassCode, sign in, and find the work in their class.'),
    ),
    h(
      'div',
      { class: 'card' },
      h('div', { class: 'row spread' }, h('h2', {}, `👥 Register (${c.students.length})`), h('button', { class: 'btn small', onclick: () => print() }, '🖨 Print')),
      h('table', { class: 'cover-register' }, h('thead', {}, h('tr', {}, h('th', {}, '#'), h('th', {}, 'Student'), h('th', {}, 'Here'), h('th', {}, 'Notes'))), h('tbody', {}, c.students.map((n, i) => h('tr', {}, h('td', {}, String(i + 1)), h('td', {}, n), h('td', {}, '☐'), h('td', {}, ''))))),
    ),
    h('p', { class: 'muted small' }, `This link works until ${fmt(c.expiresAt)}. Please don't share it.`),
  );
}

applyReading();
