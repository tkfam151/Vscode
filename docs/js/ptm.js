// 👪 Parent-teacher meetings (School settings, for school admins): one evening for many classes.
// Pick the date, the hours, how long each meeting is and the classes; every class gets that many
// parents' meeting times. Families book on their family page (one per class, never two at once,
// and never a time when that teacher is already meeting someone). Print a timetable per teacher.
import { h } from './assignments.js';
import { printDocs, titleBlock, orgFrom, esc } from './print.js';

/** Start times from a date, "HH:MM" from and to, and minutes each (local time). */
export function slotTimes(day, from, to, minutes, gap = 0) {
  const out = [];
  if (!day || !from || !to || !(minutes > 0)) return out;
  const start = new Date(`${day}T${from}:00`);
  const end = new Date(`${day}T${to}:00`);
  for (let t = start; t.getTime() + minutes * 60000 <= end.getTime() && out.length < 60; t = new Date(t.getTime() + (minutes + gap) * 60000)) out.push(t.toISOString());
  return out;
}
const hm = (iso) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

export function ptmCard({ backend, org }) {
  const err = h('p', { class: 'error small', role: 'alert', hidden: true });
  const fail = (e) => ((err.textContent = e?.message || String(e)), (err.hidden = false));
  const list = h('div', { class: 'ptm-list' });
  const tomorrow = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  const title = h('input', { value: 'Parent-teacher meetings', maxlength: 80, 'aria-label': 'Name' });
  const day = h('input', { type: 'date', value: tomorrow, 'aria-label': 'Date' });
  const from = h('input', { type: 'time', value: '16:00', 'aria-label': 'From' });
  const to = h('input', { type: 'time', value: '18:00', 'aria-label': 'To' });
  const mins = h('select', { 'aria-label': 'Minutes each' }, [5, 10, 15, 20, 30].map((m) => h('option', { value: m, selected: m === 10 }, `${m} min`)));
  const gap = h('select', { 'aria-label': 'Gap between meetings' }, [0, 2, 5].map((m) => h('option', { value: m }, m ? `${m} min gap` : 'no gap')));
  const place = h('input', { maxlength: 300, placeholder: 'Place or video link (optional)', 'aria-label': 'Place' });
  const count = h('span', { class: 'small muted' });
  const classBox = h('div', { class: 'ptm-classes' });
  let classes = [];
  const picks = new Map();
  const upd = () => {
    const n = slotTimes(day.value, from.value, to.value, Number(mins.value), Number(gap.value)).length;
    const k = [...picks.values()].filter((b) => b.checked).length;
    count.textContent = `${n} times × ${k} classes`;
  };
  [day, from, to, mins, gap].forEach((x) => (x.oninput = upd));

  const schedule = async (e) => {
    err.hidden = true;
    try {
      const rows = await backend.ptmSchedule(e.id);
      const o = orgFrom(org);
      const byTeacher = new Map();
      for (const r of rows) byTeacher.set(r.teacher, [...(byTeacher.get(r.teacher) || []), r]);
      const be = !!org.print?.beDates;
      const pages = [...byTeacher].map(([t, rs]) => ({
        html: `${titleBlock({ title: e.title, subtitle: `${esc(t)} · ${new Date(e.startsAt).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })}${e.place ? ` · ${esc(e.place)}` : ''}`, be })}
          <table><thead><tr><th>Time</th><th>Class</th><th>Student</th><th>Parent / carer</th><th>Note</th><th class="c">✓</th></tr></thead><tbody>${rs
            .map((r) => `<tr class="${r.student ? '' : 'free'}"><td class="num">${hm(r.startsAt)}</td><td>${esc(r.className)}</td><td><b>${esc(r.student || '')}</b></td><td>${esc(r.bookedName || (r.student ? '' : 'free'))}</td><td>${esc(r.bookedNote || '')}</td><td class="c">${r.student ? '☐' : ''}</td></tr>`)
            .join('')}</tbody></table>
          <p class="sum">${rs.filter((r) => r.student).length} of ${rs.length} times booked</p>`,
      }));
      if (!pages.length) throw new Error('No meeting times yet.');
      printDocs({ title: `${e.title} – teacher timetables`, org: o, pages, note: `${pages.length} teacher${pages.length === 1 ? '' : 's'}, one page each`, css: 'tbody td{height:6.5mm;font-size:9pt}tr.free td{color:#9ca3af}td.c,th.c{text-align:center;width:9mm}.sum{font-size:8.5pt;color:var(--soft)}' });
    } catch (x) {
      fail(x);
    }
  };

  const load = async () => {
    try {
      const evs = await backend.ptmList(org.id);
      list.replaceChildren(
        ...evs.map((e) =>
          h('div', { class: 'ptm-ev' }, h('div', { class: 'grow' }, h('b', {}, e.title), h('span', { class: 'small muted' }, ` ${new Date(e.startsAt).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })} ${hm(e.startsAt)}–${hm(e.endsAt)} · ${e.classes} classes · ${e.booked}/${e.slots} booked`)), h('button', { type: 'button', class: 'btn small', onclick: () => schedule(e) }, '🖨 Timetables'), h('button', { type: 'button', class: 'icon', title: 'Delete these meetings and their bookings', onclick: async () => {
            if (!confirm(`Delete "${e.title}"? ${e.booked} booking${e.booked === 1 ? '' : 's'} will be cancelled.`)) return;
            await backend.ptmDelete(e.id).catch(fail);
            load();
          } }, '✕')),
        ),
      );
    } catch (x) {
      list.replaceChildren(h('p', { class: 'muted small' }, 'Parent-teacher meetings need the latest database update (run supabase/schema.sql again).'));
    }
  };
  const loadClasses = async () => {
    classes = (await backend.listClasses().catch(() => [])).filter((c) => c.orgId === org.id && !c.archivedAt).sort((a, b) => (a.teacherName || '').localeCompare(b.teacherName || '') || a.name.localeCompare(b.name));
    picks.clear();
    classBox.replaceChildren(
      ...(classes.length
        ? classes.map((c) => {
            const b = h('input', { type: 'checkbox', checked: true, onchange: upd });
            picks.set(c.id, b);
            return h('label', { class: 'inline small' }, b, ` ${c.name}`, c.teacherName ? h('span', { class: 'muted' }, ` · ${c.teacherName}`) : '');
          })
        : [h('p', { class: 'muted small' }, 'No classes in this school yet.')]),
    );
    upd();
  };
  const create = async () => {
    err.hidden = true;
    try {
      const starts = slotTimes(day.value, from.value, to.value, Number(mins.value), Number(gap.value));
      if (!starts.length) throw new Error('Pick a date and a time range long enough for one meeting.');
      const classIds = [...picks].filter(([, b]) => b.checked).map(([id]) => id);
      if (!classIds.length) throw new Error('Pick at least one class.');
      await backend.ptmCreate(org.id, { title: title.value, starts, minutes: Number(mins.value), place: place.value, classIds });
      load();
    } catch (x) {
      fail(x);
    }
  };
  let started = false;
  const card = h(
    'details',
    { class: 'card', 'data-feature': 'ptm', ontoggle: () => card.open && !started && ((started = true), load(), loadClasses()) },
    h('summary', {}, h('strong', {}, '👪 Parent-teacher meetings')),
    h('p', { class: 'muted small' }, 'One evening for many classes: each class gets parents’ meeting times, and families book on their family page (Family view and Bookings must be on). A family can’t book two meetings at once, and a teacher with several classes is never double-booked.'),
    h('div', { class: 'ptm-form' }, title, day, h('span', { class: 'row' }, from, '–', to), mins, gap, place),
    h('details', { class: 'small' }, h('summary', {}, 'Classes ', count), h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn small', onclick: () => (picks.forEach((b) => (b.checked = true)), upd()) }, 'All'), h('button', { type: 'button', class: 'btn small', onclick: () => (picks.forEach((b) => (b.checked = false)), upd()) }, 'None')), classBox),
    err,
    h('button', { type: 'button', class: 'btn primary small', onclick: create }, '＋ Make the meeting times'),
    list,
  );
  return card;
}
