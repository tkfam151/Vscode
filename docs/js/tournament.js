// 🏆 Robot tournament: the teacher picks a map; students race it on the robot practice field
// (their best run goes on the race board). When entries close, the best runs become a knockout
// bracket: each match races the two robots' real paths side by side, and the faster robot that
// reached the goal goes through. Good on a projector: ▶ Play the whole tournament.
import { h } from './assignments.js';

const FIELD = 2440;
const fmt = (e) => (e ? `${Number(e.seconds).toFixed(2)} s${e.hits ? `, ${e.hits} hit${e.hits === 1 ? '' : 's'}` : ''}${e.passed ? '' : ' (no goal)'}` : '');

/** Is run a better than run b? Reached the goal, then faster, then fewer wall hits; ties go to the higher seed. */
export const beats = (a, b) => (a.passed !== b.passed ? a.passed : a.seconds !== b.seconds ? a.seconds < b.seconds : a.hits !== b.hits ? a.hits < b.hits : a.seed < b.seed);

/** Seed positions for a bracket of `size` (1 v size, then the halves kept apart). */
export function seedOrder(size) {
  let order = [1];
  while (order.length < size) order = order.flatMap((s) => [s, order.length * 2 + 1 - s]);
  return order;
}

/** The whole bracket: rounds of matches { a, b, winner }; a missing opponent is a bye. */
export function bracket(entries) {
  const seeded = entries.map((e, i) => ({ ...e, seed: i + 1 }));
  if (seeded.length < 2) return [];
  const size = 2 ** Math.ceil(Math.log2(seeded.length));
  const order = seedOrder(size);
  let players = order.map((s) => seeded[s - 1] || null);
  const rounds = [];
  while (players.length > 1) {
    const matches = [];
    for (let i = 0; i < players.length; i += 2) {
      const [a, b] = [players[i], players[i + 1]];
      matches.push({ a, b, winner: !a ? b : !b ? a : beats(a, b) ? a : b });
    }
    rounds.push(matches);
    players = matches.map((m) => m.winner);
  }
  return rounds;
}
const roundName = (i, n) => (i === n - 1 ? '🏆 Final' : i === n - 2 ? 'Semi-finals' : i === n - 3 ? 'Quarter-finals' : `Round ${i + 1}`);

/** Draws the field (with walls and goals when the map is known) and animates two paths at once. */
function raceArena({ map, a, b, onDone, speed = 2 }) {
  const size = Math.min(480, innerWidth - 60);
  const k = size / FIELD;
  const canvas = h('canvas', { class: 'tour-arena', width: size, height: size, 'aria-label': `${a.name} against ${b?.name || 'nobody'}` });
  const g = canvas.getContext('2d');
  const label = h('div', { class: 'row tour-labels' }, h('span', { class: 'tour-a' }, `🔵 ${a.name}`), h('span', { class: 'tour-t' }, '0.00 s'), b ? h('span', { class: 'tour-b' }, `🔴 ${b.name}`) : '');
  let field = null;
  const ready = map ? import('./robot-maps.js').then((m) => (field = m.mapToField(map))).catch(() => null) : Promise.resolve();
  const at = (e, t) => {
    const tr = e.trail || [];
    if (!tr.length) return null;
    const f = Math.min(1, t / Math.max(0.01, Number(e.seconds)));
    return tr[Math.min(tr.length - 1, Math.floor(f * (tr.length - 1)))];
  };
  const path = (e, t, colour) => {
    const tr = e.trail || [];
    const upto = Math.min(tr.length, Math.floor(Math.min(1, t / Math.max(0.01, Number(e.seconds))) * (tr.length - 1)) + 1);
    g.strokeStyle = colour;
    g.lineWidth = 3;
    g.beginPath();
    tr.slice(0, upto).forEach(([x, y], i) => (i ? g.lineTo(x * k, y * k) : g.moveTo(x * k, y * k)));
    g.stroke();
    const p = at(e, t);
    if (p) (g.fillStyle = colour), g.beginPath(), g.arc(p[0] * k, p[1] * k, 9, 0, 7), g.fill();
  };
  const frame = (t) => {
    g.fillStyle = '#f8fafc';
    g.fillRect(0, 0, size, size);
    g.strokeStyle = '#e2e8f0';
    for (let i = 1; i < 12; i++) g.beginPath(), g.moveTo((i * size) / 12, 0), g.lineTo((i * size) / 12, size), g.moveTo(0, (i * size) / 12), g.lineTo(size, (i * size) / 12), g.stroke();
    if (field) {
      const ZC = { RED: '#fecaca', BLUE: '#bfdbfe', GREEN: '#bbf7d0', YELLOW: '#fef08a' };
      field.zones.forEach(([x, y, w, hh, z]) => ((g.fillStyle = ZC[z] || '#eee'), g.fillRect(x * k, y * k, w * k, hh * k)));
      field.goals.forEach(([x, y, w, hh]) => ((g.fillStyle = '#fcd34d'), g.fillRect(x * k, y * k, w * k, hh * k)));
      field.walls.forEach(([x, y, w, hh]) => ((g.fillStyle = '#334155'), g.fillRect(x * k, y * k, w * k, hh * k)));
    }
    path(a, t, '#2563eb');
    if (b) path(b, t, '#dc2626');
    label.children[1].textContent = `${t.toFixed(2)} s`;
  };
  let raf = 0;
  const start = () =>
    ready.then(() => {
      const end = Math.max(Number(a.seconds), Number(b?.seconds || 0));
      const t0 = performance.now();
      const step = (now) => {
        if (!canvas.isConnected) return;
        const t = Math.min(end, ((now - t0) / 1000) * speed);
        frame(t);
        if (t < end) raf = requestAnimationFrame(step);
        else onDone?.();
      };
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(step);
    });
  ready.then(() => frame(0));
  return { el: h('div', { class: 'tour-race' }, label, canvas), start };
}

export function tournamentView({ backend, page, classId, tid, me }) {
  const teacher = me?.role !== 'student';
  const err = h('p', { class: 'error', role: 'alert', hidden: true });
  const fail = (e) => ((err.textContent = e.message), (err.hidden = false));
  const body = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  const title = h('h2', {}, '🏆 Robot tournaments');
  const back = h('p', {}, h('a', { href: tid ? `#/tournament/${classId}` : teacher ? `#/class/${classId}` : `#/work/${classId}` }, tid ? '← All tournaments' : '← Back to the class'));

  const form = async () => {
    const maps = await backend.robotMaps(classId).catch(() => []);
    const name = h('input', { maxlength: 80, placeholder: 'For example: Maze cup', 'aria-label': 'Tournament name' });
    const pick = h('select', { 'aria-label': 'Map' }, h('option', { value: '' }, maps.length ? 'Pick a map the class has raced…' : 'No races yet: upload the map file instead'), maps.map((m) => h('option', { value: m.key }, `🗺 ${m.name || m.key} (${m.runs} run${m.runs === 1 ? '' : 's'}, ${m.passed} reached the goal)`)));
    const file = h('input', { type: 'file', accept: '.json,application/json', 'aria-label': 'Map file' });
    const closes = h('input', { type: 'datetime-local', 'aria-label': 'Entries close' });
    const note = h('p', { class: 'small muted' });
    let upload = null;
    file.onchange = async () => {
      try {
        const [{ cleanMap }, { mapKey }] = await Promise.all([import('./robot-maps.js'), import('./robot.js')]);
        const m = cleanMap(JSON.parse(await file.files[0].text()));
        upload = { map: m, key: mapKey(m) };
        note.textContent = `✓ Map “${m.name}”: its walls will be drawn in the races.`;
        if (!name.value) name.value = `${m.name} cup`;
      } catch {
        upload = null;
        note.textContent = 'That is not a map file (it should end in .map.json).';
      }
    };
    return h(
      'details',
      { class: 'card' },
      h('summary', {}, h('b', {}, '+ New tournament')),
      h('div', { class: 'book-form' }, h('label', { class: 'grow' }, 'Name ', name), h('label', { class: 'grow' }, 'Map ', pick), h('label', {}, 'or the map file ', file), h('label', {}, 'Entries close (optional) ', closes)),
      note,
      h('p', { class: 'small muted' }, 'Send the same map to everyone (📤 Send a file to everyone), and switch on 🏁 Map challenges. Each student’s best run on the map is their entry. Uploading the map file lets the races show its walls.'),
      h('button', { class: 'btn primary', type: 'button', onclick: () => {
        const key = upload?.key || pick.value;
        const mapName = upload?.map.name || maps.find((m) => m.key === key)?.name || '';
        backend.saveTournament(classId, { title: name.value, mapKey: key, mapName, map: upload && (!pick.value || pick.value === upload.key) ? upload.map : null, closesAt: closes.value ? new Date(closes.value).toISOString() : null }).then((id) => (location.hash = `#/tournament/${classId}/${id}`), fail);
      } }, 'Make the tournament'),
    );
  };

  const list = async () => {
    const all = await backend.tournaments(classId);
    body.replaceChildren(
      teacher ? await form() : '',
      all.length
        ? h('div', { class: 'tour-list' }, all.map((t) =>
            h('a', { class: 'card link tour-item', href: `#/tournament/${classId}/${t.id}` },
              h('h3', {}, t.closedAt ? '🏆 ' : '🏁 ', t.title),
              h('div', { class: 'small muted' }, `🗺 ${t.mapName || t.mapKey} · ${t.entries} entr${t.entries === 1 ? 'y' : 'ies'} · ${t.closedAt ? 'bracket ready' : t.closesAt ? `entries close ${new Date(t.closesAt).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : 'entries open'}`),
              !teacher && !t.closedAt ? h('div', { class: 'small' }, t.mine ? `Your best run: ${fmt(t.mine)}` : 'No run yet: race this map in the robot field to enter.') : '',
            ),
          ))
        : h('p', { class: 'muted' }, teacher ? 'No tournaments yet.' : 'No robot tournaments yet.'),
    );
  };

  const detail = async () => {
    const t = await backend.tournament(tid);
    title.textContent = `🏆 ${t.title}`;
    const info = h('p', { class: 'muted small' }, `🗺 Map: ${t.mapName || t.mapKey}${t.closesAt && !t.closedAt ? ` · entries close ${new Date(t.closesAt).toLocaleString()}` : ''}`);
    const tools = teacher
      ? h('div', { class: 'row' },
          t.closedAt
            ? h('button', { class: 'btn small', type: 'button', onclick: () => confirm('Open entries again? The bracket is cleared and made again when you close entries.') && backend.closeTournament(tid, false).then(draw, fail) }, '↺ Open entries again')
            : h('button', { class: 'btn primary', type: 'button', onclick: () => confirm('Close entries now? Everyone’s best run so far becomes their entry.') && backend.closeTournament(tid, true).then(draw, fail) }, '🔒 Close entries and make the bracket'),
          h('button', { class: 'btn small danger', type: 'button', onclick: () => confirm(`Delete “${t.title}”?`) && backend.deleteTournament(tid).then(() => (location.hash = `#/tournament/${classId}`), fail) }, 'Delete'))
      : '';
    if (!t.closedAt) {
      const runs = await backend.robotBoard(classId, t.mapKey).catch(() => []);
      return body.replaceChildren(
        info,
        tools,
        h('div', { class: 'card' },
          h('h3', {}, '🏁 Entries so far'),
          h('p', { class: 'small muted' }, 'Race the map in the robot practice field. Your best run counts: reaching the goal first, then the fastest time, then the fewest wall hits.'),
          runs.length ? h('table', { class: 'grid-table small' }, h('tr', {}, h('th', {}, 'Seed'), h('th', {}, 'Name'), h('th', {}, 'Best run')), runs.map((r, i) => h('tr', { class: r.studentId === me?.id ? 'tour-me' : '' }, h('td', {}, String(i + 1)), h('td', {}, r.name), h('td', {}, fmt(r))))) : h('p', { class: 'muted' }, 'No runs yet.'),
        ),
      );
    }
    const rounds = bracket(t.entries);
    if (!rounds.length) return body.replaceChildren(info, tools, h('p', { class: 'muted' }, t.entries.length === 1 ? `Only one entry: ${t.entries[0].name} wins! 🏆` : 'Nobody entered.'));
    const shown = new Set();
    const stage = h('div', { class: 'tour-stage' });
    const podium = h('div', {});
    const final = rounds.at(-1)[0];
    const semis = rounds.length > 1 ? rounds.at(-2) : [];
    const third = semis.length === 2 ? [semis[0], semis[1]].map((m) => (m.winner === m.a ? m.b : m.a)).filter(Boolean).sort((x, y) => (beats(x, y) ? -1 : 1))[0] : null;
    const drawPodium = () =>
      podium.replaceChildren(
        shown.has(final)
          ? h('div', { class: 'card tour-podium' }, h('div', {}, '🥇 ', h('b', {}, final.winner.name), ` · ${fmt(final.winner)}`), h('div', {}, '🥈 ', (final.winner === final.a ? final.b : final.a)?.name || '–'), third ? h('div', {}, '🥉 ', third.name) : '')
          : '',
      );
    const slot = (e, m) => h('div', { class: `tour-slot${shown.has(m) && e && m.winner === e ? ' win' : ''}${e?.studentId === me?.id ? ' tour-me' : ''}` }, e ? [h('span', { class: 'tour-seed' }, String(e.seed)), ` ${e.name}`, shown.has(m) ? h('span', { class: 'tiny muted' }, ` ${fmt(e)}`) : ''] : h('span', { class: 'muted' }, 'bye'));
    const grid = h('div', { class: 'tour-bracket' });
    const drawGrid = () =>
      grid.replaceChildren(
        ...rounds.map((ms, ri) =>
          h('div', { class: 'tour-round' }, h('h4', {}, roundName(ri, rounds.length)), h('div', { class: 'tour-matches' }, ms.map((m) => {
            const known = (ri === 0 || rounds[ri - 1].filter((p) => p.winner === m.a || p.winner === m.b).every((p) => shown.has(p)));
            return h('div', { class: 'tour-match' }, known ? [slot(m.a, m), slot(m.b, m)] : [h('div', { class: 'tour-slot muted' }, '?'), h('div', { class: 'tour-slot muted' }, '?')], known && m.a && m.b ? h('button', { class: 'btn small', type: 'button', onclick: () => race(m) }, shown.has(m) ? '▶ Again' : '▶ Race') : '');
          }))),
        ),
      );
    const reveal = (m) => {
      shown.add(m); // (byes only happen in the first round, and are shown from the start)
      drawGrid();
      drawPodium();
    };
    rounds[0].filter((m) => !(m.a && m.b)).forEach((m) => shown.add(m));
    const race = (m, then) => {
      const r = raceArena({ map: t.map, a: m.a, b: m.b, onDone: () => (stage.querySelector('.tour-result').textContent = `🏁 ${m.winner.name} goes through!`, reveal(m), then?.()) });
      stage.replaceChildren(h('div', { class: 'card' }, h('h3', {}, `${m.a.name} 🆚 ${m.b.name}`), r.el, h('p', { class: 'tour-result' }, ' ')));
      stage.scrollIntoView?.({ block: 'nearest' });
      r.start();
    };
    const playAll = () => {
      const queue = rounds.flat().filter((m) => m.a && m.b && !shown.has(m));
      const next = () => {
        const m = queue.shift();
        if (m) race(m, () => setTimeout(next, 1200));
      };
      next();
    };
    drawGrid();
    drawPodium();
    body.replaceChildren(info, tools, h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'button', onclick: playAll }, '▶ Play the whole tournament'), h('button', { class: 'btn small', type: 'button', onclick: () => (rounds.flat().forEach((m) => shown.add(m)), drawGrid(), drawPodium()) }, 'Show all results')), podium, stage, grid);
  };

  const draw = () => (tid ? detail() : list()).catch(fail);
  draw();
  return page(back, title, err, body);
}
