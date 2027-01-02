// 🪑 classcode.net/pos: where an order goes and when. Just before paying, someone who eats here picks their table, and
// someone who takes it away picks now or later. Staff set how many tables there are (Settings), or the admin draws the
// shop (map.js); with neither nobody is asked.
// On tickets and screens both stand beside the sign for a table or a clock, for who can't read.
import { ICONS } from './art.js';
import { esc } from './menu.js';
import { signSvg } from './signs.js';
import { MAX_TABLES, hasMap, mapHtml, tablesOf } from './map.js';

export { MAX_TABLES };
export const LATER = [20, 40, 60]; // minutes
/** How many tables there are. Anything odd is 0: then nobody is asked. */
export const cleanTables = (v) => { const n = Number(v); return Number.isInteger(n) && n > 0 && n <= MAX_TABLES ? n : 0; };
/** The answers kept for this customer: null is not asked yet, 0 is no table yet, or now. */
export const cleanSpot = (x, set = {}) => ({ table: x?.table === 0 || tablesOf(set).includes(x?.table) ? x.table : null, soon: x?.soon === 0 || LATER.includes(x?.soon) ? x.soon : null });
export const asksPlace = (S) => (S.mode === 'dine_in' ? tablesOf(S.set).length > 0 && S.spot.table !== 0 && !tablesOf(S.set).includes(S.spot.table) : S.spot.soon === null);

/** When an order that is picked up later has to be ready, in whole five minutes. */
export const pickUp = (minutes, now = Date.now()) => Math.ceil((now + minutes * 60000) / 300000) * 300000;
/** The same clock everywhere, whatever the language: 19:45. */
export const clock = (ms) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
/** What goes with the order: a table, or the time it is picked up. Nothing for now, or for no table yet. */
export const placeOf = (S, now = Date.now()) => (S.mode === 'dine_in' ? (tablesOf(S.set).includes(S.spot.table) ? { table: S.spot.table } : {}) : S.spot.soon ? { get: pickUp(S.spot.soon, now) } : {});

/** The question, in the small window before paying. Later times that come before the food could be ready are left out. */
export function placeHtml({ S, t, both, wait, now = Date.now() }) {
  const eat = S.mode === 'dine_in';
  const on = eat ? S.spot.table : S.spot.soon;
  const keys = eat ? tablesOf(S.set).map((n) => `<button data-do="place" data-v="${n}" aria-pressed="${on === n}"><b class="num">${n}</b></button>`).join('')
    : `<button data-do="place" data-v="0" aria-pressed="${on === 0}"><b>${esc(t('pickNow'))}</b>${wait ? `<small>${t('about')(wait)}</small>` : ''}</button>${LATER.filter((m) => m > wait).map((m) => `<button data-do="place" data-v="${m}" aria-pressed="${on === m}"><b class="num">${clock(pickUp(m, now))}</b><small>${t('pickIn')(m)}</small></button>`).join('')}`;
  return `<i class="sg">${signSvg({ k: eat ? 'table' : 'clock' })}</i><h2>${both(eat ? 'tableAsk' : 'pickAsk')}</h2>${eat && hasMap(S.set) ? mapHtml({ map: S.set.map, on, t }) : `<div class="places ${eat ? 'tables' : 'times'}">${keys}</div>`}${eat ? `<button class="grey" data-do="place" data-v="0">${both('tableNone')}</button>` : ''}<button class="quiet" data-do="here">${esc(t('back'))}</button>`;
}
/** The answer, over the order, to change it. */
export const placeKey = ({ S, t }) => {
  const eat = S.mode === 'dine_in';
  if (S.bills || (eat ? !tablesOf(S.set).includes(S.spot.table) : !S.spot.soon)) return '';
  return `<button class="usecoupon" data-do="askPlace">${eat ? ICONS.eat : ICONS.clock}<span>${eat ? esc(t('tableIs')(S.spot.table)) : t('pickAt')(clock(pickUp(S.spot.soon)))}</span></button>`;
};

/** On the kitchen screen and the staff page. */
export const placeMark = (o, map, w) => (o.table && map?.tables.some((x) => x.name === String(o.table)) ? `<button class="plc" data-do="whereTable" data-v="${esc(o.table)}" aria-label="${esc(w('whereTable')(o.table))}"><i class="sg">${signSvg({ k: 'table' })}</i><b class="num">${esc(o.table)}</b><i class="pin">${ICONS.pin}</i></button>` : o.table || o.get ? `<span class="plc"><i class="sg">${signSvg({ k: o.table ? 'table' : 'clock' })}</i><b class="num">${o.table ? esc(o.table) : clock(o.get)}</b></span>` : '');
/** When the kitchen's time for an order starts: one for later waits until it is nearly time. */
export const startsAt = (o, late) => (o.get ? Math.max(Date.parse(o.at) || o.at, o.get - late * 60000) : Date.parse(o.at) || o.at);
