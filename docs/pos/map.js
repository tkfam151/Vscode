// 🗺 classcode.net/pos: the shop from above. The admin lays it out in the Admin tab by dragging the tables to where
// they stand; a customer who eats here then taps their own table on it. Everything is kept in the settings of this
// device. Without a map, customers pick from a plain list of numbers, as before (place.js).
import { ICONS } from './art.js';
import { esc } from './menu.js';
import { signSvg } from './signs.js';

export const ROOM = { w: 32, h: 20 }; // the room's size in squares
export const MAX_TABLES = 60;
/** What a table can look like, and its size in squares when it is new. */
export const SHAPES = { box: [3, 3], wide: [5, 3], round: [4, 4], bar: [9, 2], seat: [2, 2] };
/** What else helps people find their way: the ticket machine they stand at, doors, the kitchen, the counter. */
export const MARKS = { here: [2, 2], door: [3, 1], kitchen: [6, 2], counter: [4, 2] };

const half = (v) => Math.round(Number(v) * 2) / 2;
const within = (v, low, high, usual) => (Number.isFinite(v) ? Math.min(high, Math.max(low, v)) : usual);
/** A table's name: a number or a few letters, like 7, A2 or BAR 1. */
export const cleanName = (v) => String(v ?? '').replace(/[^\p{L}\p{M}\p{N} .-]/gu, '').trim().replace(/\s+/g, ' ').slice(0, 6);
const thing = (x, id, kinds) => {
  const kind = Object.hasOwn(kinds, x?.kind) ? x.kind : '';
  if (!kind) return null;
  const w = within(half(x.w), 1, 28, kinds[kind][0]);
  const h = within(half(x.h), 1, 18, kinds[kind][1]);
  return { id, kind, w, h, x: within(half(x.x), 0, ROOM.w - w, 0), y: within(half(x.y), 0, ROOM.h - h, 0), turn: [0, 1, 2, 3].includes(x.turn) ? x.turn : 0 };
};
/** The map as it is kept. null when there is none. Names are never empty and never the same twice. */
export function cleanMap(raw) {
  if (!raw || !Array.isArray(raw.tables)) return null;
  const names = new Set();
  const tables = raw.tables.slice(0, MAX_TABLES).map((t) => {
    const y = thing(t, '', SHAPES);
    const name = cleanName(t?.name);
    if (!y || !name || name === '0' || names.has(name.toLowerCase())) return null;
    names.add(name.toLowerCase());
    return { ...y, name };
  }).filter(Boolean).map((t, i) => ({ ...t, id: `t${i}` }));
  const marks = (Array.isArray(raw.marks) ? raw.marks : []).slice(0, 12).map((m, i) => thing(m, '', MARKS)).filter(Boolean).map((m, i) => ({ ...m, id: `m${i}` }));
  return tables.length || marks.length ? { tables, marks } : null;
}
/** The tables customers can pick: the map's names, or the plain numbers 1 to how many there are. */
export const tablesOf = (set) => (set.map?.tables.length ? set.map.tables.map((t) => t.name) : Array.from({ length: set.tables || 0 }, (_, i) => i + 1));
export const hasMap = (set) => !!set.map?.tables.length;

const touch = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
/** Does it stand on another table? Marks may stand anywhere. */
export const clashing = (map, t) => map.tables.some((o) => o.id !== t.id && touch(o, t));
/** The first free place for something new, with a little room around it, or null when the shop is full. */
export function freeSpot(map, w, h) {
  const all = [...map.tables, ...map.marks];
  for (const gap of [1, 0]) for (let y = 1; y + h <= ROOM.h; y += 1) for (let x = 1; x + w <= ROOM.w; x += 1) {
    if (!all.some((o) => touch(o, { x: x - gap, y: y - gap, w: w + gap * 2, h: h + gap * 2 }))) return { x, y };
  }
  return null;
}
/** The plain numbers as tables in rows, to start a map from. */
export function fromCount(n) {
  const map = { tables: [], marks: [] };
  for (let i = 1; i <= n; i += 1) {
    const at = freeSpot(map, ...SHAPES.box);
    if (!at) break;
    map.tables.push({ id: `t${i}`, kind: 'box', w: 3, h: 3, ...at, turn: 0, name: String(i) });
  }
  return map;
}
export const nextName = (map) => { const has = new Set(map.tables.map((t) => t.name.toLowerCase())); let n = 1; while (has.has(String(n))) n += 1; return String(n); };

/** The chairs, as small marks around each table: how many shows how big it is. */
function chairs({ kind, x, y, w, h, turn }) {
  const at = (cx, cy, flat) => `<rect x="${(cx - (flat ? 0.55 : 0.2)).toFixed(2)}" y="${(cy - (flat ? 0.2 : 0.55)).toFixed(2)}" width="${flat ? 1.1 : 0.4}" height="${flat ? 0.4 : 1.1}" rx=".2"/>`;
  const row = (n, far, flat) => Array.from({ length: n }, (_, i) => (flat ? at(x + (w * (i + 0.5)) / n, far, true) : at(far, y + (h * (i + 0.5)) / n, false))).join('');
  const many = (side) => Math.max(1, Math.floor(side / 2));
  const top = (n) => row(n, y - 0.3, true);
  const bottom = (n) => row(n, y + h + 0.3, true);
  const left = (n) => row(n, x - 0.3, false);
  const right = (n) => row(n, x + w + 0.3, false);
  if (kind === 'seat') return ''; // a single stool at the counter
  if (kind === 'round') return top(1) + bottom(1) + left(1) + right(1);
  if (kind === 'bar') return [bottom(many(w)), left(many(h)), top(many(w)), right(many(h))][turn];
  return w >= h ? top(many(w)) + bottom(many(w)) : left(many(h)) + right(many(h));
}
const WHOLE = { x: 0, y: 0, ...ROOM };
/** The part of the room that has anything in it, with a little around it, so the tables are as large as they can be. */
export function viewOf(map) {
  const all = [...map.tables, ...map.marks];
  if (!all.length) return WHOLE;
  const side = (from, size, least) => {
    const a = Math.min(...all.map((o) => o[from])) - 1;
    const b = Math.max(...all.map((o) => o[from] + o[size] + (size === 'h' && o.kind === 'here' ? 1.2 : 0))) + 1;
    const more = Math.max(0, least - (b - a)) / 2;
    return [a - more, b - a + more * 2];
  };
  let [x, w] = side('x', 'w', 12);
  let [y, h] = side('y', 'h', 6);
  // never a thin strip or a tower: it has to fit a screen
  if (w / h > 2.6) { const to = w / 2.6; y -= (to - h) / 2; h = to; }
  if (w / h < 1.3) { const to = h * 1.3; x -= (to - w) / 2; w = to; }
  return { x, y, w, h };
}
const room = (view) => `style="--w:${+view.w.toFixed(2)};--h:${+view.h.toFixed(2)}"`;
const place = (o, v = WHOLE) => `left:${(((o.x - v.x) / v.w) * 100).toFixed(2)}%;top:${(((o.y - v.y) / v.h) * 100).toFixed(2)}%;width:${((o.w / v.w) * 100).toFixed(2)}%;height:${((o.h / v.h) * 100).toFixed(2)}%`;
const MARK_ICON = { here: 'pin', door: 'door', kitchen: 'pot', counter: 'cash' };
const markHtml = (m, t, more = '', v = WHOLE) => `<div class="spotmark k-${m.kind} ${m.w > m.h * 1.4 ? 'lying' : ''}" style="${place(m, v)}" ${more}>${ICONS[MARK_ICON[m.kind]]}<small>${esc(t(`mk_${m.kind}`))}</small></div>`;
const floor = (map, v = WHOLE) => `<svg viewBox="${v.x} ${v.y} ${v.w} ${v.h}" aria-hidden="true"><g class="chairs">${map.tables.map(chairs).join('')}</g></svg>`;

/** The map to pick from. `on` is the table that is picked. */
export const mapHtml = ({ map, on, t, view = viewOf(map), look = false }) => `<div class="room" ${room(view)}>${floor(map, view)}${map.marks.map((m) => markHtml(m, t, '', view)).join('')}${map.tables.map((x) => (look ? `<div class="desk k-${x.kind}" style="${place(x, view)}" ${on === x.name ? 'aria-current="true"' : ''}><b class="num">${esc(x.name)}</b></div>` : `<button class="desk k-${x.kind}" data-do="place" data-v="${esc(x.name)}" style="${place(x, view)}" aria-pressed="${on === x.name}" aria-label="${esc(t('tableIs')(x.name))}"><b class="num">${esc(x.name)}</b></button>`)).join('')}</div>`;
/** Where an order goes, for whoever carries it: the map with that table lit up. `w` are the staff's words. */
export const whereHtml = ({ map, table, w }) => `<h2><i class="sg">${signSvg({ k: 'table' })}</i><b class="num">${esc(table)}</b></h2>${mapHtml({ map, on: table, t: w, look: true })}`;
/** Short, and another one after each change: tells another screen that its map is old. */
export const tagOf = (map) => { let n = 7; for (const c of JSON.stringify(map || '')) n = (n * 31 + c.charCodeAt(0)) >>> 0; return map ? n.toString(36) : ''; };

/** The Admin tab's drawing board. `save(map)` keeps it. */
export function mapSide({ S, $, w, sound, toast, draw, save }) {
  let open = false;
  let map = null;
  let on = ''; // the id of what is picked
  let sure = false;
  let note = '';
  const before = []; // for Undo
  const all = () => [...map.tables, ...map.marks];
  const find = (id) => all().find((o) => o.id === id);
  const newId = () => `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

  function change(run) {
    const was = JSON.stringify(map);
    if (run() === false || JSON.stringify(map) === was) return;
    before.push(was);
    if (before.length > 60) before.shift();
    keep();
  }
  function keep() {
    const clean = cleanMap(map);
    if (!save(clean)) toast(w('full'));
  }
  const item = (o) => (MARKS[o.kind] ? markHtml(o, w, `data-item="${o.id}" tabindex="0" role="button" aria-pressed="${o.id === on}"`) : `<div class="desk k-${o.kind}" data-item="${o.id}" tabindex="0" role="button" aria-pressed="${o.id === on}" aria-label="${esc(o.name)}" style="${place(o)}"><b class="num">${esc(o.name)}</b></div>`);
  const board = () => `<div class="room edit" id="room">${floor(map)}${map.marks.map(item).join('')}${map.tables.map(item).join('')}${all().length ? '' : `<p class="empty">${w('mapEmpty')}</p>`}</div>`;
  const picked = () => {
    const o = find(on);
    if (!o) return `<p class="hint">${w(map.tables.length ? 'mapTap' : 'mapStart')}</p>`;
    const table = !!SHAPES[o.kind];
    return `<div class="onitem">${table ? `<label class="field"><span>${w('mapName')}</span><input id="tablename" value="${esc(o.name)}" maxlength="6" autocomplete="off" autocorrect="off" spellcheck="false"></label>${note ? `<p class="bad" role="alert">${note}</p>` : ''}` : `<h3>${w(`mk_${o.kind}`)}</h3>`}
      <div class="tools2"><button class="plain" data-do="mapSmaller" aria-label="${w('mapSmaller')}">−</button><button class="plain" data-do="mapBigger" aria-label="${w('mapBigger')}">+</button><button class="plain" data-do="mapTurn" aria-label="${w('mapTurn')}">${ICONS.spin}</button><button class="plain bad2" data-do="mapDrop" aria-label="${w('mapDrop')}">${ICONS.bin}</button></div></div>`;
  };
  const addKey = (kind, mark) => `<button class="addkey" data-do="${mark ? 'mapMark' : 'mapAdd'}" data-v="${kind}">${mark ? ICONS[MARK_ICON[kind]] : `<i class="shape k-${kind}"></i>`}<span>${w(mark ? `mk_${kind}` : `sh_${kind}`)}</span></button>`;
  const html = () => `<div class="maphead"><div><h2>${w('mapHead')}</h2><p class="hint">${w('mapHow')}</p></div><button class="plain" data-do="mapUndo" ${before.length ? '' : 'disabled'}>↩ ${w('mapBack')}</button><button class="go small" data-do="mapDone">${w('mapDone')}</button></div>
    <div class="mapedit"><div>${board()}</div><div class="mapside"><div class="panel" id="onitem">${picked()}</div>
      <div class="panel"><h3>${w('mapAddT')}</h3><div class="addkeys">${Object.keys(SHAPES).map((k) => addKey(k)).join('')}</div><h3>${w('mapAddM')}</h3><div class="addkeys">${Object.keys(MARKS).map((k) => addKey(k, true)).join('')}</div></div>
      <button class="quiet bad" data-do="mapClear">${w(sure ? 'mapClear2' : 'mapClear')}</button></div></div>`;
  const redraw = () => { if (!open) return; $('room').outerHTML = board(); $('onitem').innerHTML = picked(); const u = $('staff').querySelector('[data-do=mapUndo]'); if (u) u.disabled = !before.length; };
  /** In the Admin tab: a small picture of it, and the way in. */
  const panel = () => `<div class="panel"><h3>${w('mapHead')}</h3><p class="hint">${w('mapHint')}</p>${S.set.map ? `<div class="mini2" data-do="mapOpen">${mapHtml({ map: S.set.map, on: '', t: w, look: true })}</div>` : ''}<div class="inline"><button class="${S.set.map ? 'plain' : 'go small'}" data-do="mapOpen">${w(S.set.map ? 'mapEdit' : 'mapGo')}</button></div></div>`;

  function add(kind, kinds, more = {}) {
    const [ww, hh] = kinds[kind];
    const at = freeSpot(map, ww, hh);
    if (!at || (kinds === SHAPES && map.tables.length >= MAX_TABLES)) { sound('no'); return toast(w('mapFull')); }
    const o = { id: newId(), kind, w: ww, h: hh, ...at, turn: 0, ...more };
    change(() => { map[kinds === SHAPES ? 'tables' : 'marks'].push(o); });
    on = o.id;
    note = '';
    sound('add');
    redraw();
  }
  /** Puts something where it was asked to go, unless it would stand on another table or outside the room. */
  function set(o, next) {
    const to = { ...o, ...next };
    to.x = Math.min(ROOM.w - to.w, Math.max(0, half(to.x)));
    to.y = Math.min(ROOM.h - to.h, Math.max(0, half(to.y)));
    if (to.w > ROOM.w || to.h > ROOM.h || to.w < 1 || to.h < 1 || (SHAPES[o.kind] && clashing(map, to))) { sound('no'); redraw(); return false; }
    change(() => { Object.assign(o, to); });
    redraw();
    return true;
  }
  const size = (by) => {
    const o = find(on);
    if (!o) return;
    if (o.kind === 'round' || o.kind === 'seat') return o.w + by >= (o.kind === 'seat' ? 1.5 : 2.5) && o.w + by <= 7 ? set(o, { w: o.w + by, h: o.h + by }) : sound('no');
    const long = o.w >= o.h ? 'w' : 'h'; // the long side grows
    const least = o.kind === 'bar' ? 3 : MARKS[o.kind] ? 1.5 : 2.5;
    return o[long] + by >= least && o[long] + by <= 18 ? set(o, { [long]: o[long] + by }) : sound('no');
  };

  // dragging, with a finger, a pen or a mouse
  let held = null;
  document.addEventListener('pointerdown', (e) => {
    const el = open && e.target.closest('#room [data-item]');
    if (!el) { if (open && e.target.closest('#room') && on) { on = ''; note = ''; redraw(); } return; }
    e.preventDefault();
    const o = find(el.dataset.item);
    const box = $('room').getBoundingClientRect();
    if (on !== o.id) { on = o.id; note = ''; redraw(); }
    const now = $('room').querySelector(`[data-item="${o.id}"]`);
    held = { o, el: now, px: box.width / ROOM.w, sx: e.clientX, sy: e.clientY, x: o.x, y: o.y, id: e.pointerId };
    now.focus({ preventScroll: true });
  });
  document.addEventListener('pointermove', (e) => {
    if (!held || e.pointerId !== held.id) return;
    const { o, el, px } = held;
    held.x = Math.min(ROOM.w - o.w, Math.max(0, half(o.x + (e.clientX - held.sx) / px)));
    held.y = Math.min(ROOM.h - o.h, Math.max(0, half(o.y + (e.clientY - held.sy) / px)));
    held.moved ||= Math.hypot(e.clientX - held.sx, e.clientY - held.sy) > 4;
    if (!held.moved) return;
    const to = { ...o, x: held.x, y: held.y };
    el.style.cssText = place(to);
    el.classList.add('drag');
    el.classList.toggle('clash', !!SHAPES[o.kind] && clashing(map, to));
  });
  const drop = (e) => {
    if (!held || e.pointerId !== held.id) return;
    const { o, x, y, moved } = held;
    held = null;
    if (moved && e.type === 'pointerup') { if (set(o, { x, y })) sound('tap'); } else if (moved) redraw();
  };
  for (const ev of ['pointerup', 'pointercancel']) document.addEventListener(ev, drop);
  document.addEventListener('keydown', (e) => {
    const o = open && e.target.closest?.('#room [data-item]') && find(e.target.closest('[data-item]').dataset.item);
    if (!o) return;
    const by = { ArrowLeft: [-0.5, 0], ArrowRight: [0.5, 0], ArrowUp: [0, -0.5], ArrowDown: [0, 0.5] }[e.key];
    on = o.id;
    if (by) set(o, { x: o.x + by[0], y: o.y + by[1] }); else if (['Delete', 'Backspace'].includes(e.key)) DO.mapDrop(); else if (e.key === 'Enter') redraw(); else return;
    e.preventDefault();
    $('room').querySelector(`[data-item="${o.id}"]`)?.focus({ preventScroll: true });
  });

  const DO = {
    mapOpen: () => { map = JSON.parse(JSON.stringify(S.set.map || fromCount(S.set.tables))); before.length = 0; on = ''; note = ''; sure = false; open = true; if (!S.set.map && map.tables.length) keep(); draw(); scrollTo(0, 0); },
    mapDone: () => { open = false; draw(); scrollTo(0, 0); },
    mapUndo: () => { const was = before.pop(); if (!was) return; map = JSON.parse(was); if (!find(on)) on = ''; note = ''; keep(); redraw(); },
    mapAdd: (v) => add(v, SHAPES, { name: nextName(map) }),
    mapMark: (v) => add(v, MARKS),
    mapBigger: () => size(0.5), mapSmaller: () => size(-0.5),
    mapTurn: () => { const o = find(on); if (o) set(o, { w: o.h, h: o.w, turn: (o.turn + 1) % 4, x: o.x + (o.w - o.h) / 2, y: o.y + (o.h - o.w) / 2 }); },
    mapDrop: () => { const o = find(on); if (!o) return; change(() => { map.tables = map.tables.filter((x) => x !== o); map.marks = map.marks.filter((x) => x !== o); }); on = ''; note = ''; redraw(); },
    mapClear: () => { if (!sure) { sure = true; return draw(); } sure = false; change(() => { map = { tables: [], marks: [] }; }); on = ''; draw(); },
  };
  return {
    DO, panel,
    html: () => (open ? html() : ''),
    isOpen: () => open,
    close: () => { open = false; held = null; on = ''; },
    /** A new name was typed. */
    typed: (el) => {
      const o = open && el.id === 'tablename' && find(on);
      if (!o) return;
      const name = cleanName(el.value);
      note = !name || name === '0' ? w('mapNoName') : map.tables.some((x) => x !== o && x.name.toLowerCase() === name.toLowerCase()) ? w('mapSameName') : '';
      if (note) sound('no'); else change(() => { o.name = name; });
      redraw();
    },
  };
}
