// 🥜 classcode.net/pos: what someone can't eat, and what they want to tell the kitchen. Everyone is asked once, before the
// menu. What they say goes on every kitchen ticket of theirs, on the kitchen screen, the staff page and the receipt.
// The machine only knows what staff filled in for each dish, so it never says that a dish is safe: it warns where it
// can, and always sends people to the staff. An allergy stays with its order, on this device for that day, and is
// never kept for the member.
import { HOLDS, friends, holdsOf, itemById, leaves, nameOf, wishes, esc } from './menu.js';
import { holdSigns, ICONS } from './art.js';
import { signSvg } from './signs.js';
import { clock } from './place.js';

export const MAX = { other: 60, dish: 80, order: 120 };
/** What a customer typed: one line, nothing invisible, and not longer than fits on a ticket. */
export const tidy = (v, max) => [...String(v ?? '').replace(/[^\P{C}\u200c\u200d]/gu, ' ').replace(/\s+/g, ' ').trim()].slice(0, max).join('').trim();

/** One person's answer: the signs they tapped and what they typed. */
export const cleanAllergy = (a) => ({ ids: HOLDS.map((x) => x.id).filter((id) => Array.isArray(a?.ids) && a.ids.includes(id)), other: tidy(a?.other, MAX.other) });
export const hasAllergy = (a) => !!a && (a.ids.length > 0 || !!a.other);
/** The answers kept for this visit, by friend: 1 is whoever orders alone. */
export const cleanAnswers = (kept) => Object.fromEntries(Object.entries(kept && typeof kept === 'object' ? kept : {}).filter(([who, a]) => /^[1-6]$/.test(who) && a).map(([who, a]) => [who, cleanAllergy(a)]));
/** "Egg, Peanut, kiwi" in one language. */
export const allergyWords = (a, lang) => [...a.ids.map((id) => nameOf(HOLDS.find((x) => x.id === id), lang)), a.other].filter(Boolean).join(', ');
export const holdNames = (ids, lang) => allergyWords({ ids, other: '' }, lang);

/** What of a line its person can't eat, as far as staff filled in what the dish has. */
export const hits = (menu, line, a) => (a ? holdsOf(menu, line).map((x) => x.id).filter((id) => a.ids.includes(id)) : []);
/** The lines with something in them that their person can't eat. */
export const clashes = (menu, cart, answers) => cart.map((line) => ({ line, ids: hits(menu, line, answers[line.who || 1]) })).filter((x) => x.ids.length);
/** What goes with the order: one entry for each person who has dishes in it and can't eat something. */
export const forOrder = (cart, answers, group) => friends(cart).filter((n) => hasAllergy(answers[n])).map((n) => ({ ...(group && { who: n }), ...answers[n] }));
/** The entry of an order that a line of it belongs to. */
export const allergyOf = (o, l) => o.allergies?.find((a) => (a.who || 1) === (l.who || 1));

// ---- the question ----
export const allergyFront = ({ S, t, both, who }) => `<h1>${S.group ? `<b>${t('allergyFriend')(who)}</b>` : both('allergyAsk')}</h1><p class="hint">${t(S.group ? 'allergyHow' : 'allergyHow2')}</p>
  <div class="cant" role="group" aria-label="${t('allergyAsk')}">${HOLDS.map((x) => `<button data-do="cant" data-v="${x.id}" aria-pressed="${S.pick.ids.includes(x.id)}">${holdSigns([x.id], S.lang)}<span><b lang="ja">${x.ja}</b>${S.lang === 'ja' ? '' : `<small>${x[S.lang]}</small>`}</span></button>`).join('')}<button class="other" data-do="write" data-v="other" aria-pressed="${!!S.pick.other}">${ICONS.pen}<span>${S.pick.other ? `<b>${esc(S.pick.other)}</b>` : both('allergyOther')}</span></button></div>`;
export const allergySide = ({ S, t, both }) => { const some = hasAllergy(S.pick); return `<p class="say"><b>${t(some ? 'allergyNoted' : 'allergyWhy')}</b>${t('allergyTell')}</p>
  ${some ? `<button class="grey no" data-do="cantNone">${both('clear')}</button>` : ''}<button class="issue" data-do="cantDone">${both(some ? 'allergyGo' : 'allergyNone')}</button>`; };
/** At the top of the order: what was answered, and a way back to the question. */
export const allergyKey = ({ a, t, lang, locked }) => `<button class="where cantkey${hasAllergy(a) ? ' has' : ''}" data-do="allergy" ${locked ? 'disabled' : ''}>${ICONS.alert}<small>${hasAllergy(a) ? `<b>${t('allergyIs')}:</b> ${esc(allergyWords(a, lang))}` : t('allergyIs')}</small></button>`;
/** Over the dishes, for someone with an allergy. */
export const allergyBar = ({ a, t, lang }) => (hasAllergy(a) ? `<p class="cantbar">${ICONS.alert}<span><b>${esc(allergyWords(a, lang))}</b> ${t('allergyBar')}</span></p>` : '');

/** "Contains Egg", in red. */
export const warnHtml = (ids, t, lang) => (ids.length ? `<em class="has">${esc(t('contains')(holdNames(ids, lang)))}</em>` : '');
/** Before paying: the dishes that have something this person can't eat. */
export const clashHtml = ({ list, S, t, both }) => `${ICONS.alert}<h2>${both('clashHead')}</h2><p>${t('clashBody')}</p><ul class="each">${list.map(({ line, ids }) => `<li><span>${esc(nameOf(itemById(S.shop, line.id), S.lang))}</span><b>${esc(holdNames(ids, S.lang))}</b></li>`).join('')}</ul>
  <button class="issue" data-do="call">${both('call')}</button><button class="grey" data-do="here">${both('clashBack')}</button><button class="quiet" data-do="topay" data-v="sure">${t('clashSure')}</button>`;

// ---- typing: the device's own keyboard, in a box of its own ----
export const writeHtml = ({ kind, value, t, both }) => `<button class="x" data-do="close" aria-label="${t('close')}">×</button><h2>${both(kind === 'other' ? 'allergyOther' : 'comment')}</h2><p class="hint">${t(kind === 'other' ? 'allergyOtherHow' : 'commentHow')}</p>
  <textarea id="words" rows="3" maxlength="${MAX[kind]}" enterkeyhint="done" autocomplete="off" aria-label="${t(kind === 'other' ? 'allergyOther' : 'comment')}">${esc(value)}</textarea><button class="issue" data-do="wrote">${both('done2')}</button>`;
/** On a dish's sheet, with a picture each: what to leave out (`do` is 'out'), and what people often ask for ('say'). */
export const tapsHtml = ({ list, line, lang, both, at, what = 'out', picked = line[`${what}s`] }) => (list.length ? `<fieldset><legend>${both(`${what}s`)}</legend><div class="outs ${what}s">${list.map((x) => `<button data-do="${what}" data-v="${esc(x.id)}" data-at="${at}" aria-pressed="${!!picked?.includes(x.id)}">${x.icon ? `<i class="sg">${signSvg({ k: 'wish', i: x.icon })}</i>` : ''}<span><b${x.ja ? ' lang="ja"' : ''}>${esc(x.ja || nameOf(x, lang))}</b>${x.ja && lang !== 'ja' ? `<small>${esc(nameOf(x, lang))}</small>` : ''}</span></button>`).join('')}</div></fieldset>` : '');
export const noteHtml = ({ line, t, both }) => `<fieldset><legend>${both('dishNote')}</legend><input id="dishnote" maxlength="${MAX.dish}" value="${esc(line.note || '')}" placeholder="${t('dishNoteEg')}" enterkeyhint="done" autocomplete="off" aria-label="${t('dishNote')}"></fieldset>`;
/** Under a dish in the order: what is left out, the comment, and a warning. */
export const askedHtml = ({ menu, line, a, t, lang }) => { const out = leaves(menu, line, lang); const say = wishes(menu, line, lang); return `${out ? `<small class="left-out">${esc(out)}</small>` : ''}${say ? `<small class="left-out">${esc(say)}</small>` : ''}${line.note ? `<small class="said">“${esc(line.note)}”</small>` : ''}${warnHtml(hits(menu, line, a), t, lang)}`; };
/** The dishes of a set's choice, or an extra, that have what this person can't eat. */
export const hasIt = (x, a) => (a ? x.has.filter((id) => a.ids.includes(id)) : []);

const NOTE = 200; // as much as Lumen POS keeps of a dish's note
/** A dish's note for the tills: an allergy first, then what to leave out, the comments, and the choices. Cut with a mark when it's too long. */
export function noteOf(o, l, i) {
  const a = allergyOf(o, l);
  const asked = (x) => [x.outEn, x.sayEn].filter(Boolean).join(', ');
  const outs = l.parts ? l.parts.filter(asked).map((x) => `${x.en}: ${asked(x)}`).join(' · ') : asked(l);
  const all = [a && `ALLERGY: ${allergyWords(a, 'en')}`, !i && o.table && `Table ${o.table}`, !i && o.get && `Pick up ${clock(o.get)}`, outs, l.note && `"${l.note}"`, o.note && !i && `Order comment: "${o.note}"`, l.noteEn, l.was && `${l.deal.en}, usual price ${l.was}`].filter(Boolean).join(' · ');
  return all.length > NOTE ? `${all.slice(0, NOTE - 1)}…` : all;
}
