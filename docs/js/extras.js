// The class gallery of published web pages, the usage dashboard (owners and
// school admins), and printable certificates.

import { h } from './assignments.js';
import { longDate, refNo, qrSvg, qrReady, verifyUrl, issue } from './print.js';
import { reportButton } from './safety.js';
import { BADGES, badgesOf } from './progress.js';
import { spotlightButton } from './student.js';
import { featureOn } from './features.js';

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
    const [items, classes, spot] = await Promise.all([backend.classGallery(classId), backend.listClasses(), backend.classSpotlight(classId).catch(() => null)]);
    const c = classes.find((x) => x.id === classId);
    const spotOn = staff && featureOn(c?.features, 'spotlight');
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
                spotOn && x.inGallery && spotlightButton({ backend, classId, item: x, current: spot, onDone: () => load().catch((e) => showError(err, e)) }),
                !x.mine && !staff && reportButton({ backend, classId, kind: 'site', target: x.slug, excerpt: x.title, features: c?.features }),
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
  Promise.all([backend.getRoster(classId), backend.classProgress(classId).catch(() => ({ students: [] })), backend.attendance(classId, 366).catch(() => [])])
    .then(([roster, prog, att]) => {
      title.textContent = `🎓 ${roster.class.name} · Certificates`;
      const heading = h('input', { value: 'Certificate of Completion', maxlength: 60 });
      const text = h('textarea', { rows: 2 });
      text.value = `has successfully completed ${roster.class.name}${roster.class.orgName ? ` at ${roster.class.orgName}` : ''}.`;
      // kinds of certificate: {hours} and {sessions} come from each student's attendance
      const at = roster.class.orgName ? ` at ${roster.class.orgName}` : '';
      const KINDS = {
        completion: ['Certificate of Completion', `has successfully completed ${roster.class.name}${at}.`],
        participation: ['Certificate of Participation', `has taken part in ${roster.class.name}${at} for {hours} hours over {sessions} sessions.`],
        contest: ['Coding Contest Award', `is awarded 1st place in the ${roster.class.name} coding contest${at}.`],
        hackathon: ['Hackathon Award', `is recognised for an outstanding project in the ${roster.class.name} hackathon${at}.`],
        merit: ['Certificate of Merit', `is recognised for excellent effort and progress in ${roster.class.name}${at}.`],
      };
      const kind = h('select', { 'aria-label': 'Kind of certificate' }, Object.entries(KINDS).map(([k, [t]]) => h('option', { value: k }, t)));
      kind.onchange = () => {
        [heading.value, text.value] = KINDS[kind.value];
      };
      const hoursOf = (st) => {
        const days = att.filter((a) => a.workspaceId === st.workspaceId);
        return { hours: String(Math.max(0, Math.round(days.reduce((t, a) => t + (Number(a.minutes) || 0), 0) / 6) / 10)), sessions: String(days.length) };
      };
      const date = h('input', { type: 'date', value: new Date().toISOString().slice(0, 10) });
      const signer = h('input', { value: roster.class.teacherName || me.displayName, maxlength: 60 });
      const showBadges = h('input', { type: 'checkbox', checked: true });
      const picks = roster.students.map((st) => ({ st, box: h('input', { type: 'checkbox', checked: true }) }));
      const esc = (x) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
      const print = async () => {
        const chosen = picks.filter((p) => p.box.checked);
        if (!chosen.length) return showError(err, new Error('Pick at least one student.'));
        await qrReady();
        const issued = [];
        const be = !!roster.class.orgPrint?.beDates;
        const when = date.value ? longDate(date.value, be) : '';
        const principal = roster.class.orgPrint?.principalTitle || 'Principal';
        const logo = new URL('logo.png', location.href).href;
        const org = roster.class.orgName || '';
        const schoolLogo = roster.class.orgLogo || '';
        const year = String(Number(date.value ? date.value.slice(0, 4) : new Date().getFullYear()) + (be ? 543 : 0));
        const brandRow = `<div class="brands"><span class="cc"><img src="${logo}" alt="">ClassCode</span>${
          org ? `<span class="x">×</span><span class="school">${schoolLogo ? `<img src="${schoolLogo}" alt="">` : ''}${esc(org)}</span>` : ''
        }</div>`;
        const pages = chosen.map(({ st }) => {
          const p = prog.students.find((x) => x.studentId === st.studentId);
          const b = showBadges.checked && p ? badgesOf(p) : [];
          const ref = refNo('CERT');
          issued.push({ ref, studentId: st.studentId, title: heading.value || 'Certificate' });
          return `<section><div class="card"><div class="accent"></div><svg class="glyph" viewBox="0 0 240 160" aria-hidden="true"><path d="M72 32 24 80l48 48M136 22l-32 116M168 32l48 48-48 48"/></svg>
            <div class="code" aria-hidden="true">for step in learning:<br>&nbsp;&nbsp;&nbsp;&nbsp;practice(step)<br>&nbsp;&nbsp;&nbsp;&nbsp;build(something_new)<br>print("Well done!")</div>
            <header>${brandRow}<div class="right"><div class="class">${esc(roster.class.name)}</div><div class="ref">Ref. ${esc(ref)}</div></div></header>
            <main>
              <div class="eyebrow">${esc(heading.value)}</div>
              <p class="pre">This certifies that</p>
              <div class="name">${esc(st.displayName)}</div>
              <div class="bar"></div>
              <p class="text">${esc(text.value.replaceAll('{hours}', hoursOf(st).hours).replaceAll('{sessions}', hoursOf(st).sessions))}</p>
              ${when ? `<p class="on">Awarded on ${esc(when)}</p>` : ''}
              ${b.length ? `<div class="awards">${b.map((x) => `<span>${x.icon} ${esc(x.name)}</span>`).join('')}</div>` : ''}
            </main>
            <footer>
              <div class="sig"><div class="blank"></div><div class="line"></div><div class="who">${esc(signer.value)}</div><span>Teacher's signature</span></div>
              <div class="sig"><div class="blank"></div><div class="line"></div><div class="who">&nbsp;</div><span>${esc(principal)}</span></div>
              <div class="check">${qrSvg(verifyUrl(ref), 19)}<span>Scan to check</span></div>
              <div class="seal"><img src="${logo}" alt=""><b>ClassCode</b><small>${esc(year)}</small></div>
            </footer>
          </div></section>`;
        });
        const html = `<!doctype html><meta charset="utf-8"><title>${esc(roster.class.name)} – certificates</title>
        <link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@500&display=swap" rel="stylesheet">
        <style>
          @page{size:A4 landscape;margin:0}
          *{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
          html,body{margin:0;background:#f4f6fb;color:#1c2333;font-family:Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
          section{width:297mm;height:210mm;padding:9mm;overflow:hidden;page-break-after:always;break-after:page;background:#f4f6fb;margin:0 auto}
          section:last-child{page-break-after:auto;break-after:auto}
          .card{position:relative;height:100%;background:#fff;border:.35mm solid #dde2ee;border-radius:6mm;overflow:hidden;display:flex;flex-direction:column;padding:15mm 20mm 12mm 22mm}
          .accent{position:absolute;left:0;top:0;bottom:0;width:5mm;background:linear-gradient(180deg,#2563eb,#60a5fa)}
          .glyph{position:absolute;right:10mm;bottom:26mm;width:125mm;height:84mm;z-index:0;fill:none;stroke:#eef4ff;stroke-width:16;stroke-linecap:round;stroke-linejoin:round}
          .code{position:absolute;right:16mm;top:42mm;font:500 11px/1.7 "JetBrains Mono",monospace;color:#c7d6f5;text-align:left;z-index:0}
          header,main,footer{position:relative;z-index:1}
          header{display:flex;justify-content:space-between;align-items:center;gap:8mm}
          .brands{display:flex;align-items:center;gap:4mm;font-weight:700;font-size:17px;color:#1c2333}
          .brands span{display:inline-flex;align-items:center;gap:2.5mm}
          .brands img{height:10mm;width:auto;max-width:40mm;object-fit:contain}
          .brands .x{color:#9aa3b8;font-weight:400;font-size:20px}
          .class{font-size:13px;font-weight:600;color:#2563eb;background:#eef4ff;border-radius:99px;padding:1.5mm 4mm;white-space:nowrap}
          main{flex:1;display:flex;flex-direction:column;justify-content:center;max-width:185mm}
          .eyebrow{font-size:14px;font-weight:700;letter-spacing:.22em;text-transform:uppercase;color:#2563eb}
          .pre{margin:5mm 0 0;font-size:17px;color:#667089}
          .name{font-size:58px;line-height:1.1;font-weight:800;letter-spacing:-.02em;margin-top:2mm;color:#1c2333}
          .bar{width:38mm;height:2mm;border-radius:2mm;background:linear-gradient(90deg,#2563eb,#60a5fa);margin:6mm 0 5mm}
          .text{margin:0;font-size:19px;line-height:1.45;color:#3a4459}
          .on{margin:3mm 0 0;font-size:14px;color:#667089}
          .right{text-align:right}.ref{margin-top:1.5mm;font:500 10px "JetBrains Mono",monospace;color:#667089}
          .awards{display:flex;flex-wrap:wrap;gap:2mm;margin-top:5mm}
          .awards span{font-size:12px;font-weight:600;color:#1e40af;background:#eef4ff;border:.3mm solid #c7d6f5;border-radius:99px;padding:1.2mm 3.5mm}
          footer{display:flex;align-items:flex-end;gap:14mm}
          .sig{width:62mm}
          .sig .blank{height:14mm}
          .sig .who{font-size:14px;font-weight:600;color:#1c2333;margin-bottom:.8mm}
          .sig .date{font-size:16px;font-weight:600;min-height:14mm;display:flex;align-items:flex-end;padding-bottom:.5mm}
          .sig .line{height:.35mm;background:#1c2333;margin:1.5mm 0}
          .sig span{font-size:10px;font-weight:600;letter-spacing:.18em;text-transform:uppercase;color:#667089}
          .check{margin-left:auto;text-align:center;font-size:8px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;color:#667089}.check svg{display:block;margin:0 auto 1mm}
          .seal{width:30mm;height:30mm;border-radius:50%;background:linear-gradient(145deg,#3b82f6,#1d4ed8);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;box-shadow:0 0 0 1.4mm #fff,0 0 0 1.8mm #bfd3fb}
          .seal img{height:8mm;filter:brightness(0) invert(1)}
          .seal b{font-size:10px;letter-spacing:.06em;margin-top:.8mm}
          .seal small{font-size:9px;opacity:.85}
          .tip{position:fixed;top:0;left:0;right:0;background:#2563eb;color:#fff;padding:9px 12px;text-align:center;font:600 14px Inter,system-ui,sans-serif;z-index:2}
          .tip button{margin-left:10px;font:inherit;background:#fff;color:#2563eb;border:0;border-radius:6px;padding:4px 12px;cursor:pointer}
          @media screen{body{padding:54px 0 20px}section{box-shadow:0 6px 30px rgba(28,35,51,.16);margin-bottom:22px;border-radius:2mm}}
          @media print{.tip{display:none}html,body,section{background:#fff}body{padding:0}}
        </style>
        <div class="tip">${chosen.length} certificate${chosen.length === 1 ? '' : 's'} · A4 landscape. In the print window, choose "Save as PDF" or your printer and turn on "Background graphics". <button onclick="print()">Print</button></div>
        ${pages.join('')}
        <script>(document.fonts ? document.fonts.ready : Promise.resolve()).then(() => Promise.all([...document.images].map((i) => i.complete || new Promise((r) => (i.onload = i.onerror = r))))).then(() => setTimeout(() => print(), 400));<\/script>`;
        const w = window.open(URL.createObjectURL(new Blob([html], { type: 'text/html' })), '_blank');
        if (!w) return showError(err, new Error('Allow pop-ups for this site to print the certificates.'));
        issue(backend, classId, 'certificate', issued);
      };
      body.replaceChildren(
        h('div', { class: 'card cert-form' }, h('label', {}, 'Kind', kind), h('label', {}, 'Title', heading), h('label', {}, 'Text (after the student\'s name). {hours} and {sessions} become each student\'s time in class.', text), h('div', { class: 'two' }, h('label', {}, 'Date', date), h('label', {}, 'Teacher\'s name (printed under the line you sign)', signer)), h('label', { class: 'inline' }, showBadges, ' Show the badges each student earned')),
        h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: () => picks.forEach((p) => (p.box.checked = true)) }, 'Select all'), h('button', { class: 'btn small', onclick: () => picks.forEach((p) => (p.box.checked = false)) }, 'Select none')),
        h('div', { class: 'cert-list' }, picks.length ? picks.map((p) => h('label', { class: 'inline' }, p.box, p.st.displayName)) : h('p', { class: 'muted' }, 'No students yet.')),
        h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: print, disabled: !picks.length }, '🖨 Print / save as PDF')),
      );
    })
    .catch((e) => showError(err, e));
  return page(h('p', {}, h('a', { href: `#/class/${classId}` }, '← Back to the class')), title, err, body);
}
