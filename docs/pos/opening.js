// 🌅 classcode.net/pos: what to look at before the shop opens, on the staff side. What the page can see for itself is
// ticked by itself; the rest staff tick. It starts again every day, and each line has a picture.
import { ICONS, holdSvg } from './art.js';
import { isOver, shopDay, soldOut } from './menu.js';
import { isLow } from './paper.js';
import { signSvg } from './signs.js';

/** Each line: `ok` true or false when the page knows, `ask` when staff have to look, `n` a count for the words, `go` the tab. */
export function checks({ menu, set, pay, pos, kitchen, now = Date.now() }) {
  const dishes = menu.items.filter((i) => !isOver(i, now));
  const out = dishes.filter(soldOut).length;
  const blank = dishes.filter((i) => !i.set && !i.has.length).length;
  return [
    { k: 'printer', ok: !!set.ok && shopDay(set.ok) === shopDay(now), ask: true, test: true },
    isLow(set.roll) ? { k: 'paperLow', ok: false, ask: true, go: 'printer' } : { k: 'paper', ok: false, ask: true },
    { k: pay.live ? 'live' : 'test', ok: pay.live, go: 'payment' },
    ...(pos ? [{ k: 'pos', ok: pos === 'yes' }] : []), // a branch isn't linked
    ...(set.room ? [{ k: 'kitchen', ok: kitchen, go: 'screens' }] : []),
    { k: out ? 'sold' : 'soldNone', ok: !out, ask: true, n: out, go: 'dishes' },
    ...(dishes.some((i) => i.left !== null) ? [{ k: 'portions', ok: false, ask: true, go: 'dishes' }] : []),
    { k: blank ? 'holds' : 'holdsAll', ok: !blank, ask: true, n: blank, go: 'dishes' },
    ...(pay.ways.includes('cash') ? [{ k: 'cash', ok: false, ask: true }] : []),
  ];
}
/** The ticks of today. Those of another day don't count. */
export const ticksOf = (kept, now = Date.now()) => (kept?.day === shopDay(now) && Array.isArray(kept.ticks) ? kept.ticks.filter((x) => typeof x === 'string') : []);
export const isDone = (c, ticks) => c.ok || (!!c.ask && ticks.includes(c.k));

const SIGNS = { printer: ICONS.window, paper: signSvg({ k: 'roll' }), paperLow: signSvg({ k: 'roll' }), live: signSvg({ k: 'paid' }), test: signSvg({ k: 'unpaid' }), pos: ICONS.lan, kitchen: ICONS.bell, sold: ICONS.plate, soldNone: ICONS.plate, portions: signSvg({ k: 'eat' }), holds: signSvg({ k: 'warn' }), holdsAll: holdSvg('wheat'), cash: ICONS.cash };
export function openingHtml({ list, ticks, open, w }) {
  const done = list.filter((c) => isDone(c, ticks)).length;
  const all = done === list.length;
  const row = (c) => { const on = isDone(c, ticks); return `<li class="${on ? 'yes' : ''}"><i class="sg">${SIGNS[c.k]}</i><div><b>${w(`op_${c.k}`, c.n)}</b></div>${!on && c.test ? `<button class="plain" data-do="testPrint">${w('test')}</button>` : ''}${!on && c.go ? `<button class="plain" data-do="tab" data-v="${c.go}">${w('opGo')}</button>` : ''}${c.ok || !c.ask ? `<i class="mark ${on ? 'yes' : 'no'}" role="img" aria-label="${w(on ? 'opYes' : 'opNo')}">${on ? '✓' : '!'}</i>` : `<button class="mark ${on ? 'yes' : ''}" data-do="opTick" data-v="${c.k}" aria-pressed="${on}" aria-label="${w(`op_${c.k}`, c.n)}">${on ? '✓' : ''}</button>`}</li>`; };
  return `<section class="opening${all ? ' ready' : ''}"><button class="ophead" data-do="opOpen" aria-expanded="${open}"><b>${w(all ? 'opReady' : 'opHead')}</b><span class="num">${done} / ${list.length}</span><i aria-hidden="true">${open ? '▴' : '▾'}</i></button>${open ? `<ul class="rows checks">${list.map(row).join('')}</ul>` : ''}</section>`;
}
