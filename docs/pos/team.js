// 👥 classcode.net/pos: the Admin tab, behind a code of its own that is neither the Payment tab's nor anyone's in the
// staff. Here the admin names the staff and gives each a code (store.js keeps them scrambled), sees who came when a
// customer called, and deletes orders that were only made while testing.
import { ICONS } from './art.js';
import { signSvg } from './signs.js';
import { baht, esc, sell } from './menu.js';
import { dayKey } from './sales.js';
import { mapSide } from './map.js';
import { branchSide } from './branches.js';
import { dropDays, dropOrders, dropPerson, hasCode, loadCalls, loadDays, loadTeam, orderId, putPerson, saveMenu } from './store.js';

export const MAX_TEAM = 40;
const today = () => new Date().toDateString();

/** What deleting would take away: how many orders, which are real, and which Lumen POS has too. */
export function toll(orders, days, ids, keys) {
  const some = orders.filter((o) => ids.includes(orderId(o)));
  const real = some.filter((o) => o.state !== 'test');
  const old = keys.map((k) => days[k]).filter(Boolean);
  return {
    n: some.length, real: real.length, sum: real.filter((o) => o.state === 'paid').reduce((n, o) => n + o.total, 0),
    sent: real.filter((o) => o.sent).length, tests: some.filter((o) => o.state === 'test' && o.sent).length, unsent: real.filter((o) => o.state === 'paid' && !o.sent && !o.refused).length,
    days: old.length, daysReal: old.reduce((n, d) => n + (d.real?.n || 0), 0), daysSum: old.reduce((n, d) => n + (d.real?.total || 0), 0),
  };
}

export function teamSide({ S, $, w, lang, sound, toast, draw, askCode, onMenu, onVoid, linked, saveSet }) {
  let inside = false;
  let sure = '';
  let picked = []; // orders to delete
  let days = []; // past days to delete
  let person = null; // whose name is being typed: { id, name, isNew, note }

  const star = (x) => (x.shares ? `<span class="starred">★${x.star}</span>` : '');
  const people = () => {
    const all = loadTeam();
    return `<div class="panel"><h3>${w('teamHead')}</h3><p class="hint">${w('teamHint')}</p>${all.length ? `<ul class="rows team">${all.map((x) => `<li><i class="round">${esc([...x.name][0].toUpperCase())}</i><div><b>${esc(x.name)}</b><small>${x.shares ? w('teamStar')(x.star) : w('teamOwn')}</small></div>${star(x)}<button class="plain" data-do="personEdit" data-v="${x.id}">${w('edit')}</button></li>`).join('')}</ul>` : `<p class="empty small">${w('teamNone')}</p>`}
      ${all.length < MAX_TEAM ? `<div class="inline"><button class="go small" data-do="personNew">${ICONS.people}${w('teamAdd')}</button></div>` : ''}<p class="hint">${w('teamShared')}</p></div>`;
  };
  const time = (ms) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const calls = () => {
    const all = loadCalls().filter((x) => new Date(x.at).toDateString() === today()).slice(0, 8);
    return all.length ? `<div class="panel"><h3>${w('callsHead')}</h3><ul class="rows calls">${all.map((x) => `<li>${ICONS[x.why === 'left' ? 'shut' : 'bell']}<div><b>${x.who ? esc(x.who) : w('callsAny')}</b><small>${time(x.at)} · ${w('callsIn')(Math.max(1, Math.round((x.done - x.at) / 60000)))}</small></div></li>`).join('')}</ul></div>` : '';
  };
  /** Who took how much today, for counting the drawer. Only what someone confirmed with their own code. */
  const takings = () => {
    const by = new Map();
    for (const o of S.orders) if (o.state === 'paid' && o.by && o.day === today()) { const x = by.get(o.by) || { n: 0, sum: 0, cash: 0 }; x.n += 1; x.sum += o.total; if (o.way === 'cash') x.cash += o.total; by.set(o.by, x); }
    return by.size ? `<div class="panel"><h3>${w('takeHead')}</h3><ul class="rows calls">${[...by].sort((a, b) => b[1].sum - a[1].sum).map(([name, x]) => `<li>${ICONS.cash}<div><b>${esc(name)}</b><small>${w('takeIs')(x.n, baht(x.cash))}</small></div><b class="num">${baht(x.sum)}</b></li>`).join('')}</ul></div>` : '';
  };
  const tick = (on, what, v, label) => `<button class="box" data-do="${what}" data-v="${esc(v)}" role="checkbox" aria-checked="${on}" aria-label="${esc(label)}"></button>`;
  const no = (n) => String(n).padStart(3, '0');
  const kind = (o) => (o.state === 'test' || !o.state ? `<b class="tag">${w('isTest')}</b>` : `<b class="tag real">${w({ paid: 'isReal', wait: 'isWait', void: 'voided' }[o.state])}</b>`);
  const wipe = () => {
    const past = Object.entries(loadDays()).filter(([k, d]) => k !== dayKey(new Date()) && ((d.real?.n || 0) + (d.test?.n || 0))).reverse();
    const tests = S.orders.filter((o) => o.state === 'test');
    const count = picked.length + days.length;
    return `<div class="panel"><h3>${w('wipeHead')}</h3><p class="hint">${w('wipeHint')}</p>${S.orders.length || past.length ? '' : `<p class="empty small">${w('wipeNone')}</p>`}
      ${S.orders.length ? `<div class="inline">${tests.length ? `<button class="plain" data-do="pickTests">${w('pickTests')(tests.length)}</button>` : ''}<button class="plain" data-do="pickAll">${w(picked.length === S.orders.length ? 'pickNone' : 'pickAll')}</button></div>
      <ul class="rows wipe">${S.orders.map((o) => { const id = orderId(o); return `<li>${tick(picked.includes(id), 'pickOrder', id, `${w('pickOne')} ${no(o.n)}`)}<b class="num">${no(o.n)}</b><div><small>${o.day === today() ? '' : `${new Date(o.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} · `}${time(Date.parse(o.at))} · ${baht(o.total)}</small>${kind(o)}${o.sent ? `<b class="tag pos">${w(o.state === 'test' ? 'inPosTest' : 'inPos')}</b>` : ''}</div></li>`; }).join('')}</ul>` : ''}
      ${past.length ? `<h3>${w('wipeDays')}</h3><p class="hint">${w('wipeDays2')}</p><ul class="rows wipe">${past.map(([k, d]) => `<li>${tick(days.includes(k), 'pickDay', k, k)}<div><b>${new Date(`${k}T12:00`).toLocaleDateString(lang() === 'th' ? 'th' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</b><small>${[d.real?.n && w('dayReal')(d.real.n, baht(d.real.total)), d.test?.n && w('dayTest')(d.test.n)].filter(Boolean).join(' · ')}</small></div></li>`).join('')}</ul>` : ''}
      ${S.orders.length || past.length ? `<button class="danger wide" data-do="wipeAsk" ${count ? '' : 'disabled'}>${ICONS.bin}${w('wipeGo')(count)}</button>` : ''}</div>`;
  };
  const map = mapSide({ S, $, w, sound, toast, draw, save: (x) => saveSet({ map: x }) });
  const branches = branchSide({ $, w, sound, toast, draw, askCode, sheet: (...a) => sheet(...a) });
  const html = () => (map.isOpen() ? map.html() : `${hasCode('boss') === 'none' ? `<div class="panel starter2">${ICONS.alert}<p><b>${w('startCode')}</b><small>${w('startCode2')}</small></p><button class="go small" data-do="newBoss">${w('startGo')}</button></div>` : ''}
    <div class="setup"><div>${people()}${map.panel()}${calls()}${takings()}</div><div>${branches.panel()}${wipe()}${hasCode('boss') === 'none' ? '' : `<button class="plain wide" data-do="newBoss">${w('newBoss')}</button>`}</div></div>`);

  const sheet = (name, body) => { $('sheet').className = `sheet code ${name}`; $('sheet').innerHTML = `<button class="x" data-do="close" aria-label="${w('cancel')}">×</button>${body}`; if (!$('sheet').open) $('sheet').showModal(); };
  function drawPerson() {
    const { name, isNew, note, id } = person;
    sheet('person', `<h2>${w(isNew ? 'teamAdd' : 'teamEdit')}</h2><form id="personform" novalidate><label class="field"><span>${w('teamName')}</span><input name="name" value="${esc(name)}" maxlength="20" autocomplete="off" autocorrect="off" spellcheck="false"></label><p class="bad" role="alert">${note || ''}</p><button class="go">${w(isNew ? 'teamNext' : 'save')}</button></form>${isNew ? '' : `<button class="plain wide" data-do="personCode">${w('teamCode')}</button><button class="quiet bad" data-do="personDrop">${w(sure === id ? 'teamDrop2' : 'teamDrop')}</button>`}`);
    $('sheet').querySelector('input').focus();
  }
  /** Said once, when two people have the same digits: what each keys in from now on. */
  function tellStars(all) {
    sheet('person', `<h2>${w('sameCode')}</h2><p>${w('sameCode2')}</p><ul class="rows team">${all.map((x) => `<li><i class="round">${esc([...x.name][0].toUpperCase())}</i><div><b>${esc(x.name)}</b></div><span class="howto">${w('teamDigits')} <b>★</b> <b class="num">${x.star}</b></span></li>`).join('')}</ul><button class="go" data-do="close">${w('gotIt')}</button>`);
  }

  function wipeAsk() {
    const x = toll(S.orders, loadDays(), picked, days);
    const line = (on, text) => (on ? `<li>${text}</li>` : '');
    sheet('person wipeask', `${ICONS.bin}<h2>${w('wipeSure')(x.n, x.days)}</h2><ul class="facts">${line(x.real + x.daysReal, w('wipeReal')(x.real + x.daysReal, baht(x.sum + x.daysSum)))}${line(x.sent, `<b>${w('wipeSent')(x.sent)}</b>`)}${line(x.tests, w('wipeTests')(x.tests))}${line(x.unsent && linked(), `<b>${w('wipeUnsent')(x.unsent)}</b>`)}<li>${w('wipeGone')}</li></ul>
      <button class="danger" data-do="wipeYes">${w(x.real || x.daysReal ? 'wipeCode' : 'wipeYes')}</button><button class="quiet" data-do="close">${w('cancel')}</button>`);
  }
  function wipeNow() {
    const out = S.orders.filter((o) => picked.includes(orderId(o)));
    S.orders = dropOrders(S.orders, picked);
    if (days.length) dropDays(days);
    // the portions of today's orders go back on sale, as with an order that is cancelled
    for (const o of out) if (o.day === today() && o.state !== 'void') S.menu = sell(S.menu, o.lines, true);
    if (out.length) { saveMenu(S.menu); onMenu(); onVoid(); }
    picked = [];
    days = [];
    draw();
    toast(w('wiped'));
  }

  const DO = {
    personNew: () => { person = { id: `P${Date.now().toString(36)}`, name: '', isNew: true }; drawPerson(); },
    personEdit: (v) => { const x = loadTeam().find((y) => y.id === v); if (!x) return; sure = ''; person = { id: x.id, name: x.name }; drawPerson(); },
    personCode: () => askCode('new', 'person', { person }),
    personDrop: () => { if (sure !== person.id) { sure = person.id; return drawPerson(); } sure = ''; dropPerson(person.id); $('sheet').close(); draw(); toast(w('teamGone')); },
    ...map.DO,
    ...branches.DO,
    newBoss: () => askCode('new', 'boss'),
    pickOrder: (v) => { picked = picked.includes(v) ? picked.filter((x) => x !== v) : [...picked, v]; draw(); },
    pickDay: (v) => { days = days.includes(v) ? days.filter((x) => x !== v) : [...days, v]; draw(); },
    pickTests: () => { picked = S.orders.filter((o) => o.state === 'test').map(orderId); draw(); },
    pickAll: () => { picked = picked.length === S.orders.length ? [] : S.orders.map(orderId); draw(); },
    wipeAsk,
    wipeYes: () => {
      const x = toll(S.orders, loadDays(), picked, days);
      if (x.real || x.daysReal) return askCode('ask', 'boss', { then: wipeNow }); // real sales: the code once more
      $('sheet').close();
      wipeNow();
    },
  };
  for (const [k, run] of Object.entries(DO)) DO[k] = (...a) => (inside ? run(...a) : undefined);
  return {
    DO, html,
    inside: () => inside,
    enter: () => { inside = true; },
    typed: (el) => map.typed(el),
    input: (el) => inside && branches.input(el),
    closed: () => branches.closed(),
    leave: () => { inside = false; map.close(); branches.close(); picked = []; days = []; sure = ''; person = null; },
    /** The name was typed. True when the form was this one. */
    submit: async (e) => {
      if (inside && branches.submit(e)) return;
      if (e.target.id !== 'personform' || !inside || !person) return;
      const name = new FormData(e.target).get('name').trim().replace(/\s+/g, ' ');
      const other = loadTeam().some((x) => x.id !== person.id && x.name.toLowerCase() === name.toLowerCase());
      person = { ...person, name, note: !name ? w('needName') : other ? w('sameName') : '' };
      if (person.note) { sound('no'); return drawPerson(); }
      if (person.isNew) return askCode('new', 'person', { person });
      await putPerson(person);
      $('sheet').close();
      draw();
      toast(w('saved'));
    },
    /** Their new code was keyed in twice. */
    saved: async (who, code) => {
      const all = await putPerson({ ...who, code });
      if (!all) { $('sheet').close(); return toast(w('full')); }
      if (all.length) tellStars(all); else { $('sheet').close(); toast(w('teamSaved')(who.name)); }
      draw();
    },
  };
}
