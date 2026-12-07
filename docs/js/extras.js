// The class gallery of published web pages, the usage dashboard (owners and
// school admins), and printable certificates.

import { h } from './assignments.js';
import { BADGES, badgesOf } from './progress.js';

const errorBox = () => h('p', { class: 'error', role: 'alert', hidden: true });
const showError = (box, e) => {
  box.textContent = e.message;
  box.hidden = false;
};
export const siteLink = (slug) => (/(^|\.)classcode\.net$/i.test(location.hostname) ? `${location.origin}/show/${slug}` : new URL(`show.html?site=${slug}`, location.href).href);

// -------------------------------------------------------------- gallery --

export function galleryView({ backend, page, classId, me }) {
  const err = errorBox();
  const title = h('h2', {}, '🌐 Class gallery');
  const grid = h('div', { class: 'grid gallery-grid' }, h('p', { class: 'muted' }, 'Loading…'));
  const staff = me.role !== 'student';
  const load = async () => {
    const [items, classes] = await Promise.all([backend.classGallery(classId), backend.listClasses()]);
    const c = classes.find((x) => x.id === classId);
    if (c) title.textContent = `🌐 ${c.name} · Gallery`;
    grid.replaceChildren(
      ...(items.length
        ? items.map((x) =>
            h(
              'div',
              { class: 'card' },
              h('h3', {}, x.title),
              h('p', { class: 'muted small' }, `by ${x.author}${x.mine ? ' (you)' : ''} · ${new Date(x.updatedAt).toLocaleDateString([], { day: 'numeric', month: 'short' })}${x.inGallery ? '' : ' · not in the gallery'}`),
              h(
                'div',
                { class: 'row' },
                h('a', { class: 'btn small primary', href: siteLink(x.slug), target: '_blank', rel: 'noopener' }, 'Open ↗'),
                (x.mine || staff) &&
                  h(
                    'button',
                    {
                      class: 'btn small danger',
                      onclick: async () => {
                        if (!confirm(`Take down "${x.title}"? The link will stop working.`)) return;
                        try {
                          await backend.unpublishSite(x.slug);
                          await load();
                        } catch (e) {
                          showError(err, e);
                        }
                      },
                    },
                    'Take down',
                  ),
              ),
            ),
          )
        : [h('p', { class: 'muted' }, staff ? 'No published pages yet. Students publish their web pages with 🌐 Publish in their workspace.' : 'No published pages yet. Make a web page in your workspace and press 🌐 Publish.')]),
    );
  };
  load().catch((e) => showError(err, e));
  return page(h('p', {}, h('a', { href: staff ? `#/class/${classId}` : '#' }, staff ? '← Back to the class' : '← My classes')), title, h('p', { class: 'muted' }, 'Web pages people in this class have published. Each one has its own link to share.'), err, grid);
}

// ---------------------------------------------------------------- usage --

export function statsView({ backend, page }) {
  const err = errorBox();
  const body = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  backend
    .usageStats()
    .then((s) => {
      const tile = (n, label) => h('div', { class: 'card stat' }, h('div', { class: 'stat-n' }, n == null ? '–' : String(n)), h('div', { class: 'muted small' }, label));
      const max = Math.max(1, ...s.byDay.map((d) => d.students));
      const days = [];
      for (let i = 29; i >= 0; i--) {
        const d = new Date(Date.now() - i * 86400000);
        const key = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
        days.push({ key, n: s.byDay.find((x) => x.day === key)?.students || 0, label: d.toLocaleDateString([], { day: 'numeric', month: 'short' }) });
      }
      const summary = `ClassCode usage (${new Date().toLocaleDateString()}): ${s.schools != null ? `${s.schools} schools/CCAs, ` : ''}${s.classes} classes, ${s.teachers} teachers, ${s.students} students; ${s.active30} students active in the last 30 days, ${s.active7} in the last 7; ${s.handIns30} pieces of work handed in in the last 30 days; ${s.sites} published web pages.`;
      body.replaceChildren(
        h(
          'div',
          { class: 'stat-grid' },
          s.schools != null && tile(s.schools, 'schools & CCAs'),
          tile(s.classes, 'classes'),
          tile(s.teachers, 'teachers & admins'),
          tile(s.students, 'students'),
          tile(s.activeToday, 'active today'),
          tile(s.active7, 'active this week'),
          tile(s.active30, 'active in 30 days'),
          tile(s.handIns30, 'hand-ins in 30 days'),
          tile(s.sites, 'published pages'),
        ),
        h(
          'div',
          { class: 'card' },
          h('h3', {}, 'Students active each day (last 30 days)'),
          h(
            'div',
            { class: 'bars', role: 'img', 'aria-label': 'Students active each day' },
            days.map((d) => h('div', { class: 'bar-col', title: `${d.label}: ${d.n} student${d.n === 1 ? '' : 's'}` }, h('div', { class: 'bar', style: `height:${Math.round((d.n / max) * 100)}%` }), h('span', { class: 'bar-n' }, d.n ? String(d.n) : ''))),
          ),
          h('div', { class: 'bar-axis muted small' }, h('span', {}, days[0].label), h('span', {}, 'today')),
        ),
        s.bySchool &&
          h(
            'div',
            { class: 'card' },
            h('h3', {}, 'By school or CCA'),
            h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'School or CCA'), h('th', {}, 'Classes'), h('th', {}, 'Students'))), h('tbody', {}, s.bySchool.map((r) => h('tr', {}, h('td', {}, r.name), h('td', {}, String(r.classes)), h('td', {}, String(r.students)))))),
          ),
        h(
          'div',
          { class: 'card' },
          h('h3', {}, 'Summary to share'),
          h('p', { class: 'small' }, summary),
          h('button', { class: 'btn small', onclick: () => navigator.clipboard?.writeText(summary) }, 'Copy'),
          h('p', { class: 'muted small' }, 'Real numbers from your ClassCode, for reports or applications. "Active" means the student opened their workspace.'),
        ),
      );
    })
    .catch((e) => showError(err, e));
  return page(h('h2', {}, '📊 Usage'), err, body);
}

// --------------------------------------------------------- certificates --

export function certificatesView({ backend, page, classId, me }) {
  const err = errorBox();
  const title = h('h2', {}, '🎓 Certificates');
  const body = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  Promise.all([backend.getRoster(classId), backend.classProgress(classId).catch(() => ({ students: [] }))])
    .then(([roster, prog]) => {
      title.textContent = `🎓 ${roster.class.name} · Certificates`;
      const heading = h('input', { value: 'Certificate of Completion', maxlength: 60 });
      const text = h('textarea', { rows: 2 });
      text.value = `has successfully completed ${roster.class.name}${roster.class.orgName ? ` at ${roster.class.orgName}` : ''}.`;
      const date = h('input', { type: 'date', value: new Date().toISOString().slice(0, 10) });
      const signer = h('input', { value: roster.class.teacherName || me.displayName, maxlength: 60 });
      const showBadges = h('input', { type: 'checkbox', checked: true });
      const picks = roster.students.map((st) => ({ st, box: h('input', { type: 'checkbox', checked: true }) }));
      const esc = (x) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
      const print = () => {
        const chosen = picks.filter((p) => p.box.checked);
        if (!chosen.length) return showError(err, new Error('Pick at least one student.'));
        const when = date.value ? new Date(date.value + 'T12:00').toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' }) : '';
        const logo = new URL('logo.png', location.href).href;
        const pages = chosen.map(({ st }) => {
          const p = prog.students.find((x) => x.studentId === st.studentId);
          const b = showBadges.checked && p ? badgesOf(p) : [];
          return `<section><div class="frame">
            <img src="${logo}" alt="" class="logo"><div class="brand">ClassCode</div>
            <h1>${esc(heading.value)}</h1><p class="pre">This is to certify that</p><div class="name">${esc(st.displayName)}</div>
            <p class="text">${esc(text.value)}</p>
            ${b.length ? `<p class="badges">${b.map((x) => `${x.icon} ${esc(x.name)}`).join(' &nbsp; ')}</p>` : ''}
            <div class="foot"><div><div class="line">${esc(signer.value)}</div><span>Teacher</span></div><div><div class="line">${esc(when)}</div><span>Date</span></div></div>
          </div></section>`;
        });
        const html = `<!doctype html><meta charset="utf-8"><title>${esc(roster.class.name)} – certificates</title><style>
          @page{size:A4 landscape;margin:0}body{margin:0;font-family:Georgia,"Times New Roman",serif;color:#1c2333}
          section{width:297mm;height:210mm;box-sizing:border-box;padding:12mm;page-break-after:always;display:flex}
          .frame{flex:1;border:3px solid #2563eb;outline:1px solid #2563eb;outline-offset:-10px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:10mm}
          .logo{height:22mm}.brand{font:700 16px system-ui,sans-serif;color:#2563eb;letter-spacing:.2em;text-transform:uppercase;margin:4px 0 10mm}
          h1{font-size:40px;margin:0 0 6mm;font-weight:normal;letter-spacing:.02em}.pre{margin:0;color:#667089;font-size:18px}
          .name{font-size:46px;font-style:italic;margin:4mm 0;border-bottom:1px solid #cfd6e6;padding:0 14mm 2mm}
          .text{font-size:20px;max-width:200mm;margin:4mm 0}.badges{font:15px system-ui,sans-serif;color:#555}
          .foot{display:flex;gap:40mm;margin-top:12mm;font:14px system-ui,sans-serif}.foot .line{border-top:1px solid #1c2333;padding-top:4px;min-width:55mm;font-size:16px}.foot span{color:#667089;font-size:12px}
          .bar{position:fixed;top:0;left:0;right:0;background:#eef4ff;padding:8px;text-align:center;font:600 14px system-ui}@media print{.bar{display:none}}
        </style><div class="bar">${chosen.length} certificate${chosen.length === 1 ? '' : 's'} · print in landscape, or "Save as PDF"</div>${pages.join('')}`;
        const w = window.open(URL.createObjectURL(new Blob([html], { type: 'text/html' })), '_blank');
        if (!w) showError(err, new Error('Allow pop-ups for this site to print the certificates.'));
        else setTimeout(() => w.print?.(), 900);
      };
      body.replaceChildren(
        h('div', { class: 'card cert-form' }, h('label', {}, 'Title', heading), h('label', {}, 'Text (after the student\'s name)', text), h('div', { class: 'two' }, h('label', {}, 'Date', date), h('label', {}, 'Signed by', signer)), h('label', { class: 'inline' }, showBadges, ' Show the badges each student earned')),
        h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: () => picks.forEach((p) => (p.box.checked = true)) }, 'Select all'), h('button', { class: 'btn small', onclick: () => picks.forEach((p) => (p.box.checked = false)) }, 'Select none')),
        h('div', { class: 'cert-list' }, picks.length ? picks.map((p) => h('label', { class: 'inline' }, p.box, p.st.displayName)) : h('p', { class: 'muted' }, 'No students yet.')),
        h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: print, disabled: !picks.length }, '🖨 Print / save as PDF')),
      );
    })
    .catch((e) => showError(err, e));
  return page(h('p', {}, h('a', { href: `#/class/${classId}` }, '← Back to the class')), title, err, body);
}
