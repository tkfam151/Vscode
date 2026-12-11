// 📅 Booking: the teacher offers times. Students book 🙋 help times (a short note says what they
// need); parents book 👪 parents' meetings from the family page, with no sign-in. The teacher
// sees who booked what, can free a time or delete times, and can save them to a calendar.
import { h } from './assignments.js';

const KINDS = { help: '🙋 Help time', parents: '👪 Parents’ meeting' };
const day = (t) => new Date(t).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
const time = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const span = (s) => `${time(s.startsAt)}–${time(new Date(s.startsAt).getTime() + s.minutes * 60000)}`;
const link = (place) => (/^https:\/\/\S+$/.test(place) ? h('a', { href: place, target: '_blank', rel: 'noopener' }, '🔗 Join online') : place);

/** Start times from `from` to `to` (HH:MM) on a date, every `every` minutes. */
export function startTimes(date, from, to, every) {
  const out = [];
  const [fh, fm] = from.split(':').map(Number);
  const [th, tm] = to.split(':').map(Number);
  const [y, mo, d] = date.split('-').map(Number);
  if (!y || !(every >= 5)) return out;
  for (let m = fh * 60 + fm; m + every <= th * 60 + tm && out.length < 60; m += every) out.push(new Date(y, mo - 1, d, Math.floor(m / 60), m % 60).toISOString());
  return out;
}

const byDay = (list) => {
  const days = new Map();
  for (const s of list) {
    const k = new Date(s.startsAt).toDateString();
    if (!days.has(k)) days.set(k, []);
    days.get(k).push(s);
  }
  return [...days.values()];
};

const ics = (name, list) =>
  import('./live.js').then((m) => m.downloadIcs(name, list.map((s) => ({ id: s.id, startsAt: s.startsAt, endsAt: new Date(new Date(s.startsAt).getTime() + s.minutes * 60000).toISOString(), title: `${KINDS[s.kind] || '👪 Meeting'}${s.studentName ? ` · ${s.studentName}` : ''}${s.bookedName ? ` (${s.bookedName})` : ''}`, location: s.place }))));

export function bookingView({ backend, page, classId, me }) {
  const teacher = me?.role !== 'student';
  const err = h('p', { class: 'error', role: 'alert', hidden: true });
  const msg = h('p', { class: 'ok-line', role: 'status', hidden: true });
  const fail = (e) => ((err.textContent = e.message), (err.hidden = false), (msg.hidden = true));
  const done = (t) => ((msg.textContent = t), (msg.hidden = false), (err.hidden = true));
  const body = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  const back = h('p', {}, h('a', { href: teacher ? `#/class/${classId}` : `#/work/${classId}` }, '← Back to the class'));
  let className = 'Class';

  const addForm = () => {
    const kind = h('select', { 'aria-label': 'Kind of time' }, Object.entries(KINDS).map(([k, t]) => h('option', { value: k }, t)));
    const tomorrow = new Date(Date.now() + 86400000);
    const date = h('input', { type: 'date', 'aria-label': 'Day', value: `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}` });
    const from = h('input', { type: 'time', value: '15:30', 'aria-label': 'From' });
    const to = h('input', { type: 'time', value: '16:30', 'aria-label': 'Until' });
    const mins = h('select', { 'aria-label': 'Minutes each' }, [5, 10, 15, 20, 30, 60].map((n) => h('option', { value: n, selected: n === 10 }, `${n} min`)));
    const place = h('input', { maxlength: 300, placeholder: 'Room 12, or an https:// video link', 'aria-label': 'Where' });
    const note = h('input', { maxlength: 300, placeholder: 'A note for everyone (optional)', 'aria-label': 'Note' });
    const preview = h('p', { class: 'small muted' });
    const times = () => startTimes(date.value, from.value, to.value, Number(mins.value));
    const show = () => {
      const t = times();
      preview.textContent = t.length ? `${t.length} time${t.length === 1 ? '' : 's'}: ${t.slice(0, 6).map(time).join(', ')}${t.length > 6 ? ' …' : ''}` : 'No times fit between those times.';
    };
    [date, from, to, mins].forEach((x) => x.addEventListener('input', show));
    show();
    return h(
      'details',
      { class: 'card' },
      h('summary', {}, h('b', {}, '+ Add times')),
      h('div', { class: 'book-form' }, h('label', {}, 'Kind ', kind), h('label', {}, 'Day ', date), h('label', {}, 'From ', from), h('label', {}, 'Until ', to), h('label', {}, 'Each ', mins)),
      h('div', { class: 'book-form' }, h('label', { class: 'grow' }, 'Where ', place), h('label', { class: 'grow' }, 'Note ', note)),
      preview,
      h('p', { class: 'small muted' }, 'Help times are booked by students in the class. Parents’ meetings are booked by families from the 👪 family page their child shares with them.'),
      h('button', { class: 'btn primary', type: 'button', onclick: () => backend.addBookingSlots(classId, { kind: kind.value, starts: times(), minutes: Number(mins.value), place: place.value, note: note.value }).then((n) => (done(`Added ${n} time${n === 1 ? '' : 's'}.`), draw()), fail) }, 'Add these times'),
    );
  };

  const teacherList = (list) => {
    const upcoming = list.filter((s) => new Date(s.startsAt) > Date.now() - s.minutes * 60000);
    const booked = upcoming.filter((s) => s.taken);
    return h(
      'div',
      {},
      h('div', { class: 'row' }, h('span', { class: 'muted small' }, `${booked.length} of ${upcoming.length} upcoming times booked.`), booked.length > 0 && h('button', { class: 'btn small', type: 'button', onclick: () => ics(className, booked) }, '📆 Save booked times to my calendar')),
      upcoming.length
        ? byDay(upcoming).map((d) =>
            h(
              'div',
              { class: 'card book-day' },
              h('div', { class: 'row spread' }, h('h3', {}, day(d[0].startsAt)), d.some((s) => !s.taken) && h('button', { class: 'btn small', type: 'button', onclick: () => confirm('Delete the free times on this day?') && backend.deleteBookingSlots(d.filter((s) => !s.taken).map((s) => s.id)).then(draw, fail) }, 'Delete the free times')),
              h('table', { class: 'grid-table small' }, d.map((s) =>
                h('tr', { class: s.taken ? 'book-taken' : '' },
                  h('td', { class: 'nowrap' }, span(s)),
                  h('td', {}, KINDS[s.kind]),
                  h('td', {}, s.taken ? [h('b', {}, s.studentName || '(left the class)'), s.bookedName ? ` · ${s.bookedName}` : '', s.bookedNote ? h('div', { class: 'muted' }, `“${s.bookedNote}”`) : ''] : h('span', { class: 'muted' }, 'Free')),
                  h('td', { class: 'small' }, link(s.place || ''), s.note ? h('div', { class: 'muted' }, s.note) : ''),
                  h('td', { class: 'nowrap' }, s.taken && h('button', { class: 'btn small', type: 'button', onclick: () => confirm('Free this time? The booking will be removed.') && backend.cancelBooking(s.id).then(draw, fail) }, 'Free it'), h('button', { class: 'icon', type: 'button', title: 'Delete this time', 'aria-label': `Delete ${span(s)}`, onclick: () => (!s.taken || confirm('This time is booked. Delete it anyway?')) && backend.deleteBookingSlots([s.id]).then(draw, fail) }, '🗑')),
                ),
              )),
            ),
          )
        : h('p', { class: 'muted' }, 'No upcoming times. Add some above.'),
    );
  };

  const studentList = (list) => {
    const mine = list.filter((s) => s.mine && new Date(s.startsAt) > Date.now() - s.minutes * 60000);
    const free = list.filter((s) => s.kind === 'help' && !s.taken && new Date(s.startsAt) > Date.now());
    return h(
      'div',
      {},
      mine.length > 0 &&
        h('div', { class: 'card' }, h('h3', {}, '✅ My bookings'), mine.map((s) =>
          h('div', { class: 'row spread book-mine' },
            h('div', {}, h('b', {}, `${day(s.startsAt)}, ${span(s)}`), ` · ${KINDS[s.kind]}`, s.place ? [' · ', link(s.place)] : '', s.bookedNote ? h('div', { class: 'small muted' }, `“${s.bookedNote}”`) : ''),
            h('div', { class: 'row' }, h('button', { class: 'btn small', type: 'button', onclick: () => ics(className, [s]) }, '📆 Calendar'), s.kind === 'help' && new Date(s.startsAt) > Date.now() && h('button', { class: 'btn small', type: 'button', onclick: () => backend.cancelBooking(s.id).then(() => (done('Cancelled.'), draw()), fail) }, 'Cancel')),
          ),
        )),
      h('h3', {}, '🙋 Free help times'),
      free.length
        ? byDay(free).map((d) =>
            h('div', { class: 'card book-day' }, h('h3', {}, day(d[0].startsAt)), h('div', { class: 'book-slots' }, d.map((s) => {
              const pick = () => {
                const note = h('input', { maxlength: 500, placeholder: 'What do you need help with? (optional)', 'aria-label': 'What do you need help with?' });
                const box = h('div', { class: 'book-pick' }, h('b', {}, span(s)), note, h('div', { class: 'row' }, h('button', { class: 'btn primary small', type: 'button', onclick: () => backend.bookSlot(s.id, note.value).then(() => (done(`Booked: ${day(s.startsAt)}, ${span(s)}.`), draw()), (e) => (fail(e), draw())) }, 'Book it'), h('button', { class: 'btn small', type: 'button', onclick: () => box.replaceWith(btn) }, 'Cancel')));
                btn.replaceWith(box);
                note.focus();
              };
              const btn = h('button', { class: 'btn small book-slot', type: 'button', onclick: pick, title: s.place || '' }, span(s));
              return btn;
            }))),
          )
        : h('p', { class: 'muted' }, 'No free help times right now. Your teacher adds them here.'),
    );
  };

  let form = null;
  const draw = async () => {
    try {
      const [list, classes] = await Promise.all([backend.bookingList(classId), backend.listClasses().catch(() => [])]);
      className = classes.find((c) => c.id === classId)?.name || 'Class';
      if (teacher) form ||= addForm();
      body.replaceChildren(teacher ? form : '', teacher ? teacherList(list) : studentList(list));
    } catch (e) {
      fail(e);
    }
  };
  draw();
  return page(back, h('h2', {}, teacher ? '📅 Help times and meetings' : '📅 Book help'), msg, err, body);
}

/** The family page's card: book or cancel a parents' meeting. Nothing shows when there are no times. */
export function familyBookingCard({ backend, token }) {
  const card = h('div', {});
  const err = h('p', { class: 'error', role: 'alert', hidden: true });
  const name = h('input', { maxlength: 80, placeholder: 'Your name, for example Mai (mum)', 'aria-label': 'Your name' });
  const note = h('input', { maxlength: 500, placeholder: 'Anything to talk about? (optional)', 'aria-label': 'Anything to talk about?' });
  const fail = (e) => ((err.textContent = e.message), (err.hidden = false));
  const draw = async (keepError) => {
    const list = await backend.familyBookings(token).catch(() => null);
    if (!list?.length) return card.replaceChildren();
    if (!keepError) err.hidden = true;
    // a parents' evening: times that overlap a meeting already booked with another teacher can't be picked
    const booked = list.flatMap((c) => c.slots.filter((s) => s.mine)).map((s) => [new Date(s.startsAt).getTime(), new Date(s.startsAt).getTime() + s.minutes * 60000]);
    const clash = (s) => {
      const a = new Date(s.startsAt).getTime();
      const b = a + s.minutes * 60000;
      return booked.some(([x, y]) => a < y && x < b);
    };
    card.replaceChildren(
      h(
        'div',
        { class: 'card family-book' },
        h('h2', {}, '👪 Book a meeting with the teacher'),
        h('div', { class: 'book-form' }, h('label', { class: 'grow' }, 'Your name ', name), h('label', { class: 'grow' }, 'Note ', note)),
        err,
        list.map((c) => {
          const mine = c.slots.find((s) => s.mine);
          return h(
            'div',
            { class: 'book-class' },
            h('h3', {}, c.className, c.teacher ? h('span', { class: 'muted small' }, ` · ${c.teacher}`) : ''),
            mine
              ? h('div', { class: 'row spread book-mine' }, h('div', {}, '✅ Booked: ', h('b', {}, `${day(mine.startsAt)}, ${span(mine)}`), mine.place ? [' · ', link(mine.place)] : '', mine.bookedName ? h('span', { class: 'muted' }, ` (${mine.bookedName})`) : ''), h('div', { class: 'row' }, h('button', { class: 'btn small', type: 'button', onclick: () => ics(c.className, [{ ...mine, kind: 'parents' }]) }, '📆 Calendar'), h('button', { class: 'btn small', type: 'button', onclick: () => backend.familyCancel(token, mine.id).then(() => draw(), fail) }, 'Cancel')))
              : byDay(c.slots).map((d) =>
                  h('div', {}, h('div', { class: 'small' }, h('b', {}, day(d[0].startsAt)), d[0].place ? h('span', { class: 'muted' }, ` · ${d[0].place}`) : '', d[0].note ? h('span', { class: 'muted' }, ` · ${d[0].note}`) : ''), h('div', { class: 'book-slots' }, d.map((s) => h('button', { class: `btn small book-slot${clash(s) ? ' clash' : ''}`, type: 'button', disabled: clash(s), title: clash(s) ? 'You have another meeting at this time' : false, onclick: () => (name.value.trim() ? backend.familyBook(token, s.id, name.value, note.value).then(() => draw(), (e) => (fail(e), draw(true))) : (fail(new Error('Please write your name first.')), name.focus())) }, span(s))))),
                ),
          );
        }),
      ),
    );
  };
  draw();
  return card;
}

/**
 * 👪 The class page's parents' meetings card (Students tab): this class's own meeting times, who
 * booked each one, and who hasn't booked yet. A school-wide evening made in School settings shows
 * here too, so each teacher sees their own bookings without leaving the class.
 */
export function classPtmCard({ backend, classId, className = () => 'Class' }) {
  const card = h('div', { class: 'card ptm-class-card' }, h('h3', {}, '👪 Parents’ meetings'), h('p', { class: 'muted small' }, 'Loading…'));
  const linkBox = ptmLinkBox({ backend, classId });
  const err = h('p', { class: 'error small', role: 'alert', hidden: true });
  const fail = (e) => ((err.textContent = e.message), (err.hidden = false));
  let open = false;

  const tomorrow = new Date(Date.now() + 86400000);
  const date = h('input', { type: 'date', 'aria-label': 'Day', value: `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}` });
  const from = h('input', { type: 'time', value: '15:30', 'aria-label': 'From' });
  const to = h('input', { type: 'time', value: '17:30', 'aria-label': 'Until' });
  const mins = h('select', { 'aria-label': 'Minutes each' }, [5, 10, 15, 20, 30].map((n) => h('option', { value: n, selected: n === 10 }, `${n} min`)));
  const place = h('input', { maxlength: 300, placeholder: 'Room 12, or an https:// video link', 'aria-label': 'Where' });
  const preview = h('span', { class: 'small muted' });
  const times = () => startTimes(date.value, from.value, to.value, Number(mins.value));
  const show = () => {
    const t = times();
    preview.textContent = t.length ? `${t.length} meeting${t.length === 1 ? '' : 's'}, ${time(t[0])} to ${time(new Date(t.at(-1)).getTime() + Number(mins.value) * 60000)}` : 'No meetings fit between those times.';
  };
  [date, from, to, mins].forEach((x) => x.addEventListener('input', show));
  show();
  const form = h(
    'details',
    { class: 'ptm-add' },
    h('summary', {}, '＋ Add meeting times for this class'),
    h('div', { class: 'book-form' }, h('label', {}, 'Day ', date), h('label', {}, 'From ', from), h('label', {}, 'Until ', to), h('label', {}, 'Each ', mins), h('label', { class: 'grow' }, 'Where ', place)),
    h('div', { class: 'row' }, h('button', { class: 'btn primary small', type: 'button', onclick: () => {
      const starts = times().filter((t) => new Date(t) > Date.now());
      if (!starts.length) return fail(new Error('Pick a day and times in the future.'));
      backend.addBookingSlots(classId, { kind: 'parents', starts, minutes: Number(mins.value), place: place.value, note: '' }).then(() => ((open = true), draw()), fail);
    } }, 'Add these times'), preview),
  );
  form.addEventListener('toggle', () => (open = form.open));

  const printList = (list) =>
    import('./print.js').then(({ printDocs, esc }) => {
      const rows = byDay(list).map((d) => `<h3>${esc(day(d[0].startsAt))}${d[0].place ? ` · ${esc(d[0].place)}` : ''}</h3><table class="ptm-print"><tr><th>Time</th><th>Student</th><th>Parent / carer</th><th>To talk about</th><th>Notes</th></tr>${d.map((s) => `<tr><td>${esc(span(s))}</td><td>${esc(s.taken ? s.studentName || '' : '')}</td><td>${esc(s.taken ? s.bookedName || '' : 'Free')}</td><td>${esc(s.bookedNote || '')}</td><td></td></tr>`).join('')}</table>`).join('');
      try {
        printDocs({ title: `Parents' meetings · ${className()}`, pages: [{ html: `<h2>Parents’ meetings · ${esc(className())}</h2>${rows}` }], css: '.ptm-print{width:100%;border-collapse:collapse;margin-bottom:12px}.ptm-print th,.ptm-print td{border:1px solid #cbd5e1;padding:5px 7px;text-align:left;font-size:12px}.ptm-print td:last-child{width:30%}' });
      } catch (e) {
        fail(e);
      }
    });

  const draw = async () => {
    let list;
    let roster = [];
    try {
      [list, roster] = await Promise.all([backend.bookingList(classId), backend.getRoster ? backend.getRoster(classId).then((r) => r.students || r || []).catch(() => []) : []]);
    } catch (e) {
      return card.replaceChildren(h('h3', {}, '👪 Parents’ meetings'), h('p', { class: 'error small' }, e.message));
    }
    const meetings = list.filter((s) => s.kind === 'parents' && new Date(s.startsAt).getTime() + s.minutes * 60000 > Date.now());
    const booked = meetings.filter((s) => s.taken);
    const bookedNames = new Set(booked.map((s) => s.studentName).filter(Boolean));
    const notYet = (Array.isArray(roster) ? roster : []).map((r) => r.displayName).filter((n) => n && !bookedNames.has(n));
    err.hidden = true;
    form.open = open || !meetings.length;
    card.replaceChildren(
      h('div', { class: 'row spread' }, h('h3', {}, '👪 Parents’ meetings'), meetings.length > 0 && h('div', { class: 'row' },
        h('span', { class: 'pill' + (booked.length === meetings.length ? ' ok' : '') }, `${booked.length} / ${meetings.length} booked`),
        booked.length > 0 && h('button', { class: 'btn small', type: 'button', title: 'Save the booked meetings to your calendar', onclick: () => ics(`${className()} parents`, booked.map((s) => ({ ...s, kind: 'parents' }))) }, '📆 Calendar'),
        h('button', { class: 'btn small', type: 'button', title: 'A sheet with every time, who booked it and space for notes', onclick: () => printList(meetings) }, '🖨 Print'))),
      h('p', { class: 'muted small' }, 'Families book these times on the 👪 family page their child shares with them, or with this class’s booking link, so you can see whose parents are coming. Each class can have its own times. A school-wide evening set up by your school shows here too.'),
      linkBox,
      err,
      meetings.length
        ? h('div', {}, byDay(meetings).map((d) =>
            h('div', { class: 'ptm-day' },
              h('div', { class: 'row spread' }, h('b', {}, day(d[0].startsAt), d[0].place ? h('span', { class: 'muted small' }, ` · `, link(d[0].place)) : '', d[0].note ? h('span', { class: 'muted small' }, ` · ${d[0].note}`) : ''),
                d.some((s) => !s.taken) && h('button', { class: 'btn small', type: 'button', onclick: () => confirm('Delete the free times on this day? Booked times stay.') && backend.deleteBookingSlots(d.filter((s) => !s.taken).map((s) => s.id)).then(draw, fail) }, 'Delete free times')),
              h('div', { class: 'ptm-times' }, d.map((s) =>
                h('div', { class: 'ptm-time' + (s.taken ? ' booked' : '') },
                  h('span', { class: 'ptm-clock' }, span(s)),
                  s.taken
                    ? h('span', { class: 'ptm-who' }, h('b', {}, s.studentName || '(left the class)'), s.bookedName ? h('span', { class: 'muted small' }, ` · ${s.bookedName}`) : '', s.bookedNote ? h('span', { class: 'ptm-note' }, `“${s.bookedNote}”`) : '')
                    : h('span', { class: 'ptm-who muted' }, 'Free'),
                  h('span', { class: 'ptm-act' },
                    s.taken && h('button', { class: 'btn small', type: 'button', title: 'Free this time (the family is no longer booked)', onclick: () => confirm(`Free ${span(s)}? ${s.studentName || 'The'} family's booking will be removed.`) && backend.cancelBooking(s.id).then(draw, fail) }, 'Free it'),
                    h('button', { class: 'icon', type: 'button', title: 'Delete this time', 'aria-label': `Delete ${span(s)}`, onclick: () => (!s.taken || confirm('This time is booked. Delete it anyway?')) && backend.deleteBookingSlots([s.id]).then(draw, fail) }, '🗑')),
                ),
              )),
            ),
          ))
        : h('p', { class: 'small' }, 'No meeting times yet. Add some below.'),
      meetings.length > 0 && notYet.length > 0 ?
        h('details', { class: 'ptm-notyet small' }, h('summary', {}, `Not booked yet (${notYet.length})`), h('p', { class: 'muted' }, notYet.join(', '))) : '',
      form,
    );
  };
  draw();
  return card;
}

/**
 * 🔗 The page a parent opens from a class's parents' meeting link (family.html?book=…): the
 * class's free times; they type their child's full name and their own, and pick one. The booking
 * key is kept on this device so they can cancel it here later.
 */
export async function ptmBookPage({ backend, token, root }) {
  const KEY = `classcode_ptm_${token.slice(0, 12)}`;
  const mine = () => {
    try {
      return JSON.parse(localStorage.getItem(KEY) || 'null');
    } catch {
      return null;
    }
  };
  const keep = (x) => {
    try {
      x ? localStorage.setItem(KEY, JSON.stringify(x)) : localStorage.removeItem(KEY);
    } catch {}
  };
  const err = h('p', { class: 'error', role: 'alert', hidden: true });
  const fail = (e) => ((err.textContent = e.message), (err.hidden = false));
  const child = h('input', { maxlength: 80, autocomplete: 'off', placeholder: 'e.g. Somchai Jaidee', 'aria-label': "Your child's first and last name" });
  const name = h('input', { maxlength: 80, autocomplete: 'name', placeholder: 'e.g. Mrs Malee Jaidee', 'aria-label': 'Your name' });
  const note = h('textarea', { maxlength: 500, rows: 2, placeholder: 'Anything you would like to talk about (optional)', 'aria-label': 'Anything you would like to talk about' });
  let picked = null;

  const draw = async () => {
    const r = await backend.ptmPublic(token).catch(() => null);
    if (!r) return root.replaceChildren(h('div', { class: 'card' }, h('h2', {}, 'Link not found'), h('p', { class: 'muted' }, 'This booking link was turned off or is not complete. Please ask the teacher for the link again.')));
    document.title = `Parents’ meeting · ${r.className} · ClassCode`;
    const done = mine();
    const head = [h('h1', {}, '👪 Book a parents’ meeting'), h('p', { class: 'muted' }, `${r.className}${r.teacher ? ` with ${r.teacher}` : ''}${r.school ? ` · ${r.school}` : ''}`)];
    if (done && new Date(done.startsAt) > Date.now()) {
      return root.replaceChildren(
        ...head,
        h('div', { class: 'card ptmb-done' },
          h('h2', {}, '✅ You are booked'),
          h('p', { class: 'ptmb-when' }, `${day(done.startsAt)}, ${span(done)}`),
          done.place ? h('p', {}, 'Where: ', link(done.place)) : '',
          h('p', { class: 'muted small' }, `For ${done.child}. The teacher can see your booking.`),
          err,
          h('div', { class: 'row' },
            h('button', { class: 'btn', type: 'button', onclick: () => ics(`${r.className} parents`, [{ ...done, kind: 'parents' }]) }, '📆 Add to my calendar'),
            h('button', { class: 'btn', type: 'button', onclick: () => confirm('Cancel this meeting?') && backend.ptmPublicCancel(token, done.id, done.key).then(() => (keep(null), draw()), fail) }, 'Cancel the meeting'))),
      );
    }
    const days = byDay(r.slots);
    const book = h('button', { class: 'btn primary', type: 'button', disabled: true, onclick: async () => {
      err.hidden = true;
      if (!child.value.trim() || !name.value.trim()) return fail(new Error("Please type your child's name and your name."));
      book.disabled = true;
      try {
        const res = await backend.ptmPublicBook(token, picked.id, child.value, name.value, note.value);
        keep({ ...res, child: child.value.trim().replace(/\s+/g, ' ') });
        draw();
      } catch (e) {
        fail(e);
        book.disabled = false;
        if (/booked|passed|meeting another/.test(e.message)) setTimeout(draw, 1500);
      }
    } }, 'Book this time');
    const chosen = h('p', { class: 'small muted' }, 'Pick a time above.');
    const pick = (s, btn) => {
      picked = s;
      root.querySelectorAll('.ptmb-slot').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      chosen.textContent = `Your time: ${day(s.startsAt)}, ${span(s)}${s.place && !/^https:/.test(s.place) ? ` · ${s.place}` : ''}`;
      book.disabled = false;
    };
    root.replaceChildren(
      ...head,
      r.slots.length
        ? h('div', { class: 'card' },
            h('h2', {}, '1. Pick a time'),
            days.map((d) => h('div', { class: 'ptmb-day' }, h('b', {}, day(d[0].startsAt)), d[0].place ? h('span', { class: 'muted small' }, ' · ', link(d[0].place)) : '',
              h('div', { class: 'ptmb-slots' }, d.map((s) => {
                const b = h('button', { type: 'button', class: 'ptmb-slot', 'aria-pressed': 'false', onclick: () => pick(s, b) }, time(s.startsAt));
                return b;
              })))),
            h('h2', {}, '2. Your details'),
            h('label', { class: 'ptmb-field' }, h('span', {}, 'Your child’s first and last name, as on the class list'), child),
            h('label', { class: 'ptmb-field' }, h('span', {}, 'Your name'), name),
            h('label', { class: 'ptmb-field' }, h('span', {}, 'Anything to talk about (optional)'), note),
            chosen, err, book,
            h('p', { class: 'muted small' }, 'Only the teacher sees who booked. Your name, your child’s name and your note are kept for the meeting.'))
        : h('div', { class: 'card' }, h('p', {}, 'There are no free times right now. Please check again later or contact the teacher.')),
    );
  };
  await draw();
}

/** The teacher's part: make, copy or turn off the class's parents' meeting link. */
export function ptmLinkBox({ backend, classId }) {
  const box = h('div', { class: 'ptm-linkbox', hidden: true });
  const url = (t) => new URL(`family.html?book=${encodeURIComponent(t)}`, location.href).href;
  const draw = (token) => {
    box.hidden = false;
    const copied = h('span', { class: 'small muted' });
    box.replaceChildren(
      token
        ? h('div', { class: 'row' },
            h('span', {}, '🔗 Parents’ booking link: '),
            h('input', { class: 'ptm-linkurl', readonly: true, value: url(token), 'aria-label': 'Booking link for parents', onfocus: (e) => e.target.select() }),
            h('button', { class: 'btn small', type: 'button', onclick: () => navigator.clipboard?.writeText(url(token)).then(() => (copied.textContent = 'Copied ✓')) }, 'Copy'),
            h('button', { class: 'btn small', type: 'button', title: 'Make a new link; the old one stops working', onclick: () => confirm('Make a new link? The old link will stop working.') && backend.ptmLink(classId, true).then(draw) }, 'New link'),
            h('button', { class: 'btn small', type: 'button', onclick: () => confirm('Turn the link off? Bookings already made stay.') && backend.ptmLink(classId, false).then(draw) }, 'Turn off'),
            copied)
        : h('div', { class: 'row' },
            h('button', { class: 'btn small', type: 'button', onclick: () => backend.ptmLink(classId, true).then(draw) }, '🔗 Make a booking link for parents'),
            h('span', { class: 'small muted' }, 'Share it in a letter or message: parents type their child’s name and pick a time, with no sign-in.')),
    );
  };
  backend.ptmLink?.(classId).then(draw).catch(() => box.remove());
  return box;
}
