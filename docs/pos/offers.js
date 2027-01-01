// 🏷 classcode.net/pos: the Offers tab. Staff make set menus (one price, one dish picked for each choice) and happy
// hours (prices that go down and back up by themselves). staff.js opens this and keeps what is saved.
import { KAEDAMA, TODAY, isOver, dishesAt, MAX_PARTS, MAX_DEALS, SPICES, HOLDS, dealOn, itemById, nameOf, baht, esc } from './menu.js';
import { holdSigns, picture } from './art.js';

const WEEK = [1, 2, 3, 4, 5, 6, 0]; // Monday first
export function offersSide({ S, w, lang, soldOut, toggle }) {
  const todays = () => { const i = itemById(S.menu, TODAY); const over = i && isOver(i); return `<div class="panel"><h3>${w('dayHead')}</h3><p class="hint">${w('dayHint')}</p>${i ? `<ul class="rows"><li class="${soldOut(i) ? 'off' : ''}"><i class="thumb">${picture(i)}</i><div><b>${esc(nameOf(i, lang()))}</b>${over ? `<small>${w('dayOver')}</small>` : ''}</div><b class="num">${baht(i.price)}</b>${over ? `<button class="plain" data-do="dayAgain">${w('dayAgain')}</button>` : toggle('dishOff', { ...i, off: soldOut(i) })}<button class="plain" data-do="${over ? 'newDay' : 'editDish'}" data-v="${i.id}">${w(over ? 'dayNew' : 'edit')}</button></li></ul>` : `<div class="inline"><button class="plain" data-do="newDay">+ ${w('dayAdd')}</button></div>`}</div>`; };
  const kaedama = () => { const i = itemById(S.menu, KAEDAMA); return `<div class="panel"><h3>${w('kaeHead')}</h3><p class="hint">${w('kaeHint')}</p>${i ? `<ul class="rows"><li class="${soldOut(i) ? 'off' : ''}"><i class="thumb">${picture(i)}</i><div><b>${esc(nameOf(i, lang()))}</b></div><b class="num">${baht(i.price)}</b>${toggle('dishOff', { ...i, off: soldOut(i) })}<button class="plain" data-do="editDish" data-v="${i.id}">${w('edit')}</button></li></ul>` : `<div class="inline"><button class="plain" data-do="newKaedama">+ ${w('kaeAdd')}</button></div>`}</div>`; };
  // 4 January 2026 was a Sunday
  const day = (d) => new Date(2026, 0, 4 + d).toLocaleDateString(lang() === 'th' ? 'th' : 'en-GB', { weekday: 'short' });
  const dishes = (cat) => dishesAt(S.menu, cat).filter((i) => !i.set);
  /** Every dish as a key that is on or off, by type, with one key for the whole type. */
  const chooser = (ids, at) => S.menu.cats.map((c) => { const list = dishes(c.id); if (!list.length) return ''; const all = list.every((i) => ids.includes(i.id));
    return `<div class="chips">${list.length > 1 ? `<button type="button" class="chip all" data-do="chipAll" data-v="${c.id}" data-at="${at}" aria-pressed="${all}">${w('allOf')(esc(nameOf(c, lang())))}</button>` : ''}${list.map((i) => `<button type="button" class="chip" data-do="chip" data-v="${i.id}" data-at="${at}" aria-pressed="${ids.includes(i.id)}">${esc(nameOf(i, lang()))}</button>`).join('')}</div>`; }).join('');
  const sets = () => S.menu.items.filter((i) => i.set);

  return {
    html: () => {
      const now = new Date();
      return `${todays()}<div class="panel"><h3>${w('happyHead')}</h3><p class="hint">${w('happyHint')}</p>${S.menu.deals.length ? `<ul class="rows">${S.menu.deals.map((d) => `<li class="${d.off ? 'off' : ''}"><div><b>${esc(nameOf(d, lang()))} −${d.percent}%${dealOn(d, now) ? ` <span class="good">${w('happyNow')}</span>` : ''}</b><small class="num">${d.from}–${d.to} · ${WEEK.filter((x) => d.days.includes(x)).map(day).join(' ')} · ${w('dealCount')(d.ids.filter((id) => itemById(S.menu, id)).length)}</small></div><button class="switch" role="switch" data-do="dealOff" data-v="${d.id}" aria-checked="${!d.off}" aria-label="${esc(d.en)}"><i></i><span>${w(d.off ? 'dealOff' : 'dealOn')}</span></button><button class="plain" data-do="editDeal" data-v="${d.id}">${w('edit')}</button></li>`).join('')}</ul>` : `<p class="hint none">${w('happyNone')}</p>`}${S.menu.deals.length < MAX_DEALS ? `<div class="inline"><button class="plain" data-do="newDeal">+ ${w('addHappy')}</button></div>` : ''}</div>
      <div class="panel"><h3>${w('setsHead')}</h3><p class="hint">${w('setsHint')}</p>${sets().length ? `<ul class="rows">${sets().map((i) => `<li class="${soldOut(i) ? 'off' : ''}"><i class="thumb">${picture(i)}</i><div><b>${esc(nameOf(i, lang()))}</b><small>${w('setHolds')(i.set.length)}</small></div><b class="num">${baht(i.price)}</b><button class="plain" data-do="editDish" data-v="${i.id}">${w('edit')}</button></li>`).join('')}</ul>` : `<p class="hint none">${w('setsNone')}</p>`}<div class="inline"><button class="plain" data-do="newSet">+ ${w('addSet')}</button></div></div>${kaedama()}`;
    },
    /** A set to start from: a bowl, a side and a drink, where the menu has those types. */
    newSet: () => { const lists = S.menu.cats.map((c) => dishes(c.id).map((i) => i.id)).filter((x) => x.length).slice(0, 3); return { cat: (S.menu.cats.find((c) => c.id === 'sets') || S.menu.cats[0]).id, set: lists.length ? lists : [[]] }; },
    newDeal: () => ({ en: 'Happy hour', th: 'แฮปปี้อาวร์', ja: 'ハッピーアワー', percent: 20, from: '14:00', to: '17:00', days: [1, 2, 3, 4, 5], ids: [], off: false }),
    setFields: (x) => `${x.set.map((ids, at) => `<fieldset class="choice"><legend>${w('setPart')(at + 1)}</legend>${chooser(ids, at)}${x.set.length > 1 ? `<button type="button" class="quiet" data-do="setLess" data-at="${at}">${w('setLess')}</button>` : ''}</fieldset>`).join('')}${x.set.length < MAX_PARTS ? `<div class="inline"><button type="button" class="plain" data-do="setMore">+ ${w('setMore')}</button></div>` : ''}`,
    dealFields: (x) => `<div class="three"><label class="field"><span>${w('percent')}</span><input name="percent" value="${esc(x.percent)}" type="number" inputmode="numeric" min="1" max="90" step="1"></label><label class="field"><span>${w('from')}</span><input name="from" type="time" value="${esc(x.from)}"></label><label class="field"><span>${w('to')}</span><input name="to" type="time" value="${esc(x.to)}"></label></div>
      <div class="field"><span>${w('days')}</span><div class="chips">${WEEK.map((d) => `<button type="button" class="chip" data-do="dealDay" data-v="${d}" aria-pressed="${x.days.includes(d)}">${day(d)}</button>`).join('')}</div></div>
      <div class="field"><span>${w('forDishes')}</span>${chooser(x.ids, 0)}</div>`,
    spiceField: (x) => `<label class="field"><span>${w('askSpice')}</span><select name="spice"><option value="">${w('spiceNo')}</option>${SPICES.map((s) => `<option value="${s.id}" ${x.spice === s.id ? 'selected' : ''}>${w('spiceFrom')(nameOf(s, lang()))}</option>`).join('')}</select></label>`,
    /** What the dish holds. Nothing is ticked until staff tick it. */
    holdField: (x) => `<div class="field"><span>${w('hasHead')} ${w('optional')}</span><div class="chips">${HOLDS.map((h) => `<button type="button" class="chip" data-do="holds" data-v="${h.id}" aria-pressed="${x.has.includes(h.id)}">${holdSigns([h.id], lang())}${esc(nameOf(h, lang()))}</button>`).join('')}</div><small class="hint">${w('hasHint')}</small></div>`,
    /** What customers can leave out of this dish. */
    tapField: (x, k, all = S.menu[`${k}s`], name = k === 'out' ? 'dishOuts' : 'dishSays') => (all.length ? `<div class="field"><span>${w(name)} ${w('optional')}</span><div class="chips">${all.map((o) => `<button type="button" class="chip" data-do="${k}On" data-v="${o.id}" aria-pressed="${!!x[`${k}s`]?.includes(o.id)}">${esc(nameOf(o, lang()))}</button>`).join('')}</div><small class="hint">${w(`${name}Hint`)}</small></div>` : ''),
    /** A key that is on or off, in the list it belongs to. */
    chip: (x, v, at, all) => {
      const list = x.set ? x.set[at] : x.ids;
      const ids = all ? dishes(v).map((i) => i.id) : [v];
      const on = ids.every((id) => list.includes(id));
      const next = on ? list.filter((id) => !ids.includes(id)) : [...new Set([...list, ...ids])];
      if (x.set) x.set = x.set.map((y, n) => (n === at ? next : y)); else x.ids = next;
    },
  };
}
