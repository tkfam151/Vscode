// The family view: family.html?t=<link>. A read-only page a student shares
// with their parents or carers: classes, work, marks and how often they code.

import { applyReading } from './aids.js';
import { backend } from './backend.js';
import { applyBrand } from './brand.js';
import { h, when } from './assignments.js';
import { printDocs, titleBlock, esc } from './print.js';

const root = document.getElementById('family');
const token = new URLSearchParams(location.search).get('t') || '';
const STATUS = { 'not started': ['Not started', 'pill'], working: ['Working on it', 'pill wait'], turned_in: ['Handed in', 'pill blue'], returned: ['Marked', 'pill on'] };
const num = (n) => (n == null ? '' : String(Math.round(Number(n) * 100) / 100));

applyBrand();
// 🔗 a class's parents' meeting link: family.html?book=…
const bookToken = new URLSearchParams(location.search).get('book');
if (bookToken) {
  document.querySelector('header.top .muted')?.replaceChildren('Parents’ meetings');
  const { ptmBookPage } = await import('./booking.js');
  await ptmBookPage({ backend, token: bookToken, root });
}
const r = bookToken ? null : token ? await backend.familyReport(token).catch(() => null) : null;
if (bookToken) {
  // the booking page is shown
} else if (!r) {
  root.replaceChildren(h('div', { class: 'card' }, h('h2', {}, 'Link not found'), h('p', { class: 'muted' }, 'This family link was turned off, or it is not complete. Ask your child to make a new one from their ClassCode dashboard (👪 Family view).')));
} else {
  document.title = `${r.name} · Family view · ClassCode`;
  // 👪 book a parents' meeting, when a teacher has offered times
  const bookingSlot = h('div', {});
  import('./booking.js').then((m) => bookingSlot.replaceChildren(m.familyBookingCard({ backend, token }))).catch(() => {});
  root.replaceChildren(
    h('h1', {}, `${r.name}'s coding`),
    h('p', { class: 'muted' }, 'What they are working on in ClassCode. This page is private to your family and cannot change their work.'),
    r.classes.length > 0 && h('p', {}, h('button', { class: 'btn small', onclick: () => printReport(r) }, '🖨 Print or save as PDF')),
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
    bookingSlot,
  );
}
applyBrand(root);

/** A printable copy of this page, one class per page, on the school's letterhead. */
function printReport(r) {
  const status = (w) => (STATUS[w.status] || [w.status])[0];
  try {
    const byOrg = r.classes.map((c) => ({
      html: `${titleBlock({ title: 'Report for families', subtitle: `${r.name} · ${c.name}` })}
        <dl class="kv"><dt>Student</dt><dd>${esc(r.name)}</dd><dt>Class</dt><dd>${esc(c.name)}</dd>${c.teacher ? `<dt>Teacher</dt><dd>${esc(c.teacher)}</dd>` : ''}<dt>Days coding</dt><dd>${c.daysActive30} in the last 30 days</dd></dl>
        <table><thead><tr><th>Work</th><th>Due</th><th>Status</th><th class="num">Mark</th></tr></thead><tbody>${c.work.map((w) => `<tr><td>${esc(w.title)}${w.feedback ? `<br><small>Teacher: ${esc(w.feedback)}</small>` : ''}</td><td>${w.dueAt ? esc(when(w.dueAt)) : '–'}</td><td>${esc(status(w))}</td><td class="num">${w.score != null ? `${esc(num(w.score))} / ${esc(num(w.points))}` : '–'}</td></tr>`).join('') || '<tr><td colspan="4">No work set yet.</td></tr>'}</tbody></table>
        <p style="color:var(--soft);font-size:8.5pt">Printed from the family view. It shows the same information as the family page.</p>`,
    }));
    const c0 = r.classes[0];
    printDocs({ title: `${r.name} – report`, org: { name: c0.school || '', logo: c0.logo || null }, pages: byOrg, flow: true });
  } catch (e) {
    alert(e.message);
  }
}

applyReading();
