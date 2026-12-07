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
        const org = roster.class.orgName || '';
        const pages = chosen.map(({ st }) => {
          const p = prog.students.find((x) => x.studentId === st.studentId);
          const b = showBadges.checked && p ? badgesOf(p) : [];
          return `<section><div class="paper"><div class="border"><div class="inner">
            <span class="corner tl"></span><span class="corner tr"></span><span class="corner bl"></span><span class="corner br"></span>
            <div class="top"><img src="${logo}" alt="" class="logo"><span class="brand">ClassCode${org ? ` · ${esc(org)}` : ''}</span></div>
            <div class="main"><h1>${esc(heading.value)}</h1>
            <div class="rule"><span></span><i>◆</i><span></span></div>
            <p class="pre">This is proudly presented to</p>
            <div class="name">${esc(st.displayName)}</div>
            <p class="text">${esc(text.value)}</p>
            ${b.length ? `<p class="badges">${b.map((x) => `<span>${x.icon} ${esc(x.name)}</span>`).join('')}</p>` : ''}</div>
            <div class="foot">
              <div class="sig"><div class="script">${esc(signer.value)}</div><div class="line"></div><span>Teacher</span></div>
              <div class="seal"><div class="seal-in"><img src="${logo}" alt=""><b>ClassCode</b><small>${esc(when.split(' ').slice(-1)[0] || '')}</small></div></div>
              <div class="sig"><div class="date">${esc(when)}</div><div class="line"></div><span>Date</span></div>
            </div>
          </div></div></div></section>`;
        });
        const html = `<!doctype html><meta charset="utf-8"><title>${esc(roster.class.name)} – certificates</title>
        <link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
        <link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@500;700&family=Cormorant+Garamond:ital,wght@0,500;1,500&family=Great+Vibes&display=swap" rel="stylesheet">
        <style>
          @page{size:A4 landscape;margin:0}
          *{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
          body{margin:0;background:#e9e6df;color:#1d2b4f;font-family:"Cormorant Garamond",Georgia,serif}
          section{width:297mm;height:210mm;page-break-after:always;break-after:page;display:flex;margin:0 auto}
          .paper{flex:1;padding:8mm;background:#fdfbf5 radial-gradient(ellipse at center,#fffefa 0%,#fbf6e9 70%,#f3ead3 100%)}
          .border{height:100%;padding:2.2mm;border:2.4mm solid #1d2b4f;background:linear-gradient(#fdfbf5,#fdfbf5) padding-box}
          .inner{position:relative;height:100%;border:.6mm solid #b8923a;outline:.3mm solid #b8923a;outline-offset:-2.2mm;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:8mm 22mm}
          .corner{position:absolute;width:16mm;height:16mm;border:.9mm solid #b8923a}
          .corner::after{content:"";position:absolute;width:4mm;height:4mm;background:#b8923a;transform:rotate(45deg)}
          .tl{top:4mm;left:4mm;border-right:0;border-bottom:0}.tl::after{top:-2.4mm;left:-2.4mm}
          .tr{top:4mm;right:4mm;border-left:0;border-bottom:0}.tr::after{top:-2.4mm;right:-2.4mm}
          .bl{bottom:4mm;left:4mm;border-right:0;border-top:0}.bl::after{bottom:-2.4mm;left:-2.4mm}
          .br{bottom:4mm;right:4mm;border-left:0;border-top:0}.br::after{bottom:-2.4mm;right:-2.4mm}
          .top{display:flex;align-items:center;gap:3mm}
          .main{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;width:100%}
          .logo{height:11mm}
          .brand{font:700 13px "Cinzel",serif;letter-spacing:.28em;text-transform:uppercase;color:#1d2b4f}
          h1{font:700 40px/1.1 "Cinzel",serif;letter-spacing:.12em;text-transform:uppercase;margin:0;color:#1d2b4f}
          .rule{display:flex;align-items:center;gap:3mm;width:110mm;margin:4mm 0 5mm;color:#b8923a;font-size:11px}
          .rule span{flex:1;height:.4mm;background:linear-gradient(90deg,transparent,#b8923a,transparent)}
          .rule i{font-style:normal}
          .pre{margin:0;font-size:22px;font-style:italic;color:#5b6478}
          .name{font:72px/1.25 "Great Vibes",cursive;color:#1d2b4f;margin:2mm 0 1mm;padding:0 16mm 1mm;border-bottom:.4mm solid #b8923a;min-width:140mm}
          .text{font-size:24px;max-width:200mm;margin:6mm 0 0;line-height:1.35}
          .badges{display:flex;flex-wrap:wrap;justify-content:center;gap:2mm;margin:4mm 0 0;font:12px system-ui,sans-serif}
          .badges span{border:.3mm solid #d9c48f;background:#fbf3dc;border-radius:99px;padding:1mm 3mm;color:#6b5524}
          .foot{display:flex;align-items:flex-end;justify-content:space-between;width:100%;max-width:230mm;padding-top:2mm}
          .sig{width:66mm;text-align:center}
          .sig .script{font:30px/1 "Great Vibes",cursive;color:#1d2b4f;min-height:9mm}
          .sig .date{font-size:19px;min-height:9mm;display:flex;align-items:flex-end;justify-content:center;padding-bottom:1mm}
          .sig .line{height:.35mm;background:#1d2b4f;margin:1mm 0 1.5mm}
          .sig span{font:600 10px "Cinzel",serif;letter-spacing:.25em;text-transform:uppercase;color:#5b6478}
          .seal{width:30mm;height:30mm;border-radius:50%;background:radial-gradient(circle at 35% 30%,#f2d98b,#c9a14a 55%,#9c7426);display:flex;align-items:center;justify-content:center;box-shadow:0 1mm 2mm rgba(80,60,20,.35);position:relative}
          .seal::before{content:"";position:absolute;inset:1.6mm;border-radius:50%;border:.4mm dashed rgba(255,255,255,.75)}
          .seal-in{display:flex;flex-direction:column;align-items:center;color:#fff;text-shadow:0 .2mm .4mm rgba(0,0,0,.3)}
          .seal-in img{height:7mm;filter:brightness(0) invert(1)}
          .seal-in b{font:700 9px "Cinzel",serif;letter-spacing:.12em;text-transform:uppercase;margin-top:.6mm}
          .seal-in small{font:600 9px "Cinzel",serif;letter-spacing:.1em}
          .bar{position:fixed;top:0;left:0;right:0;background:#1d2b4f;color:#fff;padding:8px;text-align:center;font:600 14px system-ui;z-index:2}
          @media screen{body{padding:44px 0 20px}section{box-shadow:0 4px 24px rgba(0,0,0,.18);margin-bottom:20px}}
          @media print{.bar{display:none}body{background:none}}
        </style><div class="bar">${chosen.length} certificate${chosen.length === 1 ? '' : 's'} · print on A4 landscape, or choose "Save as PDF"</div>${pages.join('')}
        <script>(document.fonts ? document.fonts.ready : Promise.resolve()).then(() => setTimeout(() => print(), 400));<\/script>`;
        const w = window.open(URL.createObjectURL(new Blob([html], { type: 'text/html' })), '_blank');
        if (!w) showError(err, new Error('Allow pop-ups for this site to print the certificates.'));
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
