// 🔑 classcode.net/pos: the staff side, behind a PIN because customers use the same screen.
// Staff edit dishes, prices, photos and extras, mark things sold out, see today's tickets, print one
// again and set up the printer. Everything is kept on this device (store.js).
import { backend } from '../js/backend.js';
import { CATEGORIES, MAX_PRICE, clean, cleanMenu, sampleMenu, itemById, nameOf, baht, esc } from './menu.js';
import { DRAWINGS, picture, tint } from './art.js';
import { canUsb, connectUsb, findUsb } from './print.js';
import { saveMenu, saveSettings, saveOrders, hasPin, setPin, checkPin, clearPin, pinWait, PIN_LENGTH } from './store.js';
import { staffWords } from './words.js';

export function staffSide({ S, $, sound, toast, paper, go, onMenu }) {
  const w = (k) => staffWords(S.lang)[k];
  let tab = 'dishes';
  let pin = null; // { step: 'ask' | 'new' | 'again', typed, first, note }
  let edit = null; // { kind: 'dish' | 'extra', x, isNew }
  let sure = ''; // a button that needs a second tap
  let usbOn = false;
  const today = () => S.orders.filter((o) => o.day === new Date().toDateString());

  // ---- PIN ----
  function drawPin() {
    const wait = Math.ceil(pinWait() / 1000);
    const head = { ask: [w('pinAsk'), w('pinAsk2')], new: [w('pinNew'), w('pinNew2')], again: [w('pinNew'), w('pinAgain')], forgot: [w('forgot'), w('forgot2')] }[pin.step];
    $('sheet').className = 'sheet pin';
    $('sheet').setAttribute('aria-label', head[0]);
    $('sheet').innerHTML = `<button class="x" data-do="close" aria-label="${w('cancel')}">×</button><h2>${head[0]}</h2><p>${head[1]}</p>${pin.step === 'forgot'
      ? `<p class="bad">${pin.note || ''}</p><button class="go" data-do="pinReset">${w('forgotGo')}</button><button class="quiet" data-do="pinBack">${w('cancel')}</button>`
      : `<div class="dots" aria-hidden="true">${Array.from({ length: PIN_LENGTH }, (_, i) => `<i class="${i < pin.typed.length ? 'on' : ''}"></i>`).join('')}</div><p class="bad" role="alert">${wait && pin.step === 'ask' ? w('pinWait')(wait) : pin.note || ''}</p>
        <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button data-do="digit" data-v="${n}">${n}</button>`).join('')}<span></span><button data-do="digit" data-v="0">0</button><button data-do="digit" data-v="back" aria-label="⌫">⌫</button></div>
        ${pin.step === 'ask' ? `<button class="quiet" data-do="forgot">${w('forgot')}</button>` : ''}`}`;
  }
  async function digit(v) {
    if (!pin || pin.busy || (pin.step === 'ask' && pinWait())) return drawPin();
    pin.note = '';
    pin.typed = v === 'back' ? pin.typed.slice(0, -1) : (pin.typed + v).slice(0, PIN_LENGTH);
    sound('tap');
    drawPin();
    if (pin.typed.length < PIN_LENGTH) return;
    pin.busy = true;
    const typed = pin.typed;
    if (pin.step === 'ask') {
      if (await checkPin(typed)) return enter();
      Object.assign(pin, { typed: '', note: w('pinBad') });
      sound('no');
    } else if (pin.step === 'new') Object.assign(pin, { step: 'again', first: typed, typed: '' });
    else if (typed === pin.first) {
      await setPin(typed);
      document.body.classList.remove('nopin');
      if (!S.staff) return enter();
      pin = null;
      $('sheet').close();
      return toast(w('saved'));
    } else Object.assign(pin, { step: 'new', typed: '', note: w('pinDiff') });
    pin.busy = false;
    drawPin();
  }
  function enter() {
    pin = null;
    $('sheet').close();
    S.staff = true;
    tab = 'dishes';
    go('staff');
    findUsb().then((p) => { usbOn = !!p; if (tab === 'settings') draw(); }).catch(() => {});
  }
  const askPin = (step) => { pin = { step, typed: '', note: '' }; drawPin(); if (!$('sheet').open) $('sheet').showModal(); };
  addEventListener('keydown', (e) => {
    if (!pin || !$('sheet').open || pin.step === 'forgot') return;
    if (/^\d$/.test(e.key)) digit(e.key);
    else if (e.key === 'Backspace') digit('back');
  });
  setInterval(() => { if (pin?.step === 'ask' && $('sheet').open && (pinWait() || pin.waited)) { pin.waited = pinWait() > 0; drawPin(); } }, 1000);
  $('sheet').addEventListener('close', () => { pin = null; edit = null; sure = ''; });

  // ---- the four tabs ----
  function draw() {
    if (!S.staff) return;
    const tabs = ['dishes', 'extras', 'orders', 'settings'];
    $('staff').innerHTML = `<div class="stafftop"><nav class="tabs">${tabs.map((k) => `<button data-do="tab" data-v="${k}" aria-current="${k === tab}">${w(k)}</button>`).join('')}</nav><button class="go" data-do="lock">${w('lock')}</button></div>
      <div class="stafftab">${{ dishes, extras, orders, settings }[tab]()}</div>`;
  }
  const toggle = (what, x) => `<button class="switch" role="switch" data-do="${what}" data-v="${x.id}" aria-checked="${!x.off}" aria-label="${esc(x.en)}"><i></i><span>${x.off ? w('off') : w('on')}</span></button>`;
  const also = (x) => esc([x.en, x.th].filter((n) => n && n !== nameOf(x, S.lang)).join(' · '));
  const dishes = () => `<button class="plain wide" data-do="newDish">+ ${w('addDish')}</button>${CATEGORIES.map((c) => {
    const items = S.menu.items.filter((i) => i.cat === c.id);
    return items.length ? `<h2>${c[S.lang]}</h2><ul class="rows">${items.map((i) => `<li class="${i.off ? 'off' : ''}"><i class="pic" style="--tint:${tint(i)}">${picture(i)}</i><div><b>${esc(nameOf(i, S.lang))}</b><small>${also(i)}</small></div><b class="num">${baht(i.price)}</b>${toggle('dishOff', i)}<button class="plain" data-do="editDish" data-v="${i.id}">${w('edit')}</button></li>`).join('')}</ul>` : '';
  }).join('')}`;
  const extras = () => `<button class="plain wide" data-do="newExtra">+ ${w('addExtra')}</button><ul class="rows">${S.menu.extras.map((e) => `<li class="${e.off ? 'off' : ''}"><div><b>${esc(nameOf(e, S.lang))}</b><small>${also(e)}</small></div><b class="num">+${baht(e.price)}</b>${toggle('extraOff', e)}<button class="plain" data-do="editExtra" data-v="${e.id}">${w('edit')}</button></li>`).join('')}</ul>`;
  const orders = () => {
    const list = today();
    if (!list.length) return `<p class="empty">${w('noOrders')}</p>`;
    return `<p class="hint">${w('sum')(list.length, baht(list.reduce((n, o) => n + o.total, 0)))}</p><ul class="rows tickets">${list.map((o) => `<li class="${o.served ? 'off' : ''}"><b class="big num">${String(o.n).padStart(3, '0')}</b><div><b>${esc(o.lines.map((l) => `${l.qty}× ${S.lang === 'th' && l.th ? l.th : l.en}`).join(', '))}</b><small>${new Date(o.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} · ${baht(o.total)}${o.served ? ` · ${w('collected')}` : ''}</small></div>
      <button class="plain" data-do="reprint" data-v="${o.n}">${w('again')}</button><button class="plain" data-do="served" data-v="${o.n}">${w(o.served ? 'undo' : 'collect')}</button></li>`).join('')}</ul>`;
  };
  const pickOne = (name, value, list) => `<div class="cards" role="radiogroup">${list.map(([v, title, note, off]) => `<button role="radio" data-do="${name}" data-v="${v}" aria-checked="${v === value}" ${off ? 'disabled' : ''}><b>${title}</b>${note ? `<small>${note}</small>` : ''}</button>`).join('')}</div>`;
  const onOff = (name, on, label) => `<button class="switch long" role="switch" data-do="${name}" aria-checked="${on}"><span>${label}</span><i></i></button>`;
  const settings = () => `<div class="panel">${onOff('auto', S.set.auto, w('auto'))}
      <h3>${w('way')}</h3>${pickOne('printer', S.set.way, [['window', w('wayWindow'), w('wayWindow2')], ['usb', w('wayUsb'), canUsb() ? w('wayUsb2') : w('noUsb'), !canUsb()]])}
      ${S.set.way === 'usb' && canUsb() ? `<div class="inline"><span class="${usbOn ? 'good' : 'bad'}">${w(usbOn ? 'connected' : 'notConnected')}</span><button class="plain" data-do="usb">${w('connect')}</button></div>` : ''}
      <h3>${w('paper')}</h3>${pickOne('paperSize', S.set.paper, [['80', w('p80')], ['58', w('p58')], ['a4', w('pa4')]])}
      <button class="go" data-do="testPrint">${w('test')}</button></div>
    <div class="panel">${onOff('sound', S.set.sound, w('sound'))}<div class="inline">${document.fullscreenEnabled ? `<button class="plain" data-do="full">${w('full2')}</button>` : ''}<button class="plain" data-do="newPin">${w('newPin')}</button></div></div>
    <div class="panel"><h3>${w('copy')}</h3><p class="hint">${w('copy2')}</p><div class="inline"><button class="plain" data-do="saveCopy">${w('saveCopy')}</button><label class="plain file">${w('loadCopy')}<input type="file" accept=".json,application/json" id="copyfile"></label></div>
      <button class="quiet bad" data-do="reset">${w(sure === 'reset' ? 'reset2' : 'reset')}</button></div>`;

  // ---- editing one dish or extra ----
  const field = (name, label, value, more = '') => `<label class="field"><span>${label}</span><input name="${name}" value="${esc(value)}" maxlength="60" autocomplete="off" ${more}></label>`;
  function drawEdit() {
    const { x, kind, isNew } = edit;
    const dish = kind === 'dish';
    const tick = (name, on, label) => `<label class="tick"><input type="checkbox" name="${name}" ${on ? 'checked' : ''}><span>${label}</span></label>`;
    const title = isNew ? w(dish ? 'addDish' : 'addExtra') : esc(nameOf(x, S.lang));
    $('sheet').className = 'sheet editor';
    $('sheet').setAttribute('aria-label', title);
    $('sheet').innerHTML = `<form id="editor" novalidate><div class="edithead">${dish ? `<i class="pic" style="--tint:${tint(x)}">${picture(x)}</i>` : ''}<h2>${title}</h2><button type="button" class="x" data-do="close" aria-label="${w('cancel')}">×</button></div>
      <div class="fields">${field('en', w('name'), x.en)}${field('th', `${w('nameTh')} ${w('optional')}`, x.th, 'lang="th"')}${field('ja', `${w('nameJa')} ${w('optional')}`, x.ja, 'lang="ja"')}${field('price', w('price'), x.price, `inputmode="numeric" type="number" min="0" max="${MAX_PRICE}" step="1"`)}
      ${dish ? `<label class="field"><span>${w('cat')}</span><select name="cat">${CATEGORIES.map((c) => `<option value="${c.id}" ${c.id === x.cat ? 'selected' : ''}>${c[S.lang]}</option>`).join('')}</select></label>
        <div class="field"><span>${w('pic')}</span><div class="arts">${x.photo ? '' : DRAWINGS.map((a) => `<button type="button" data-do="art" data-v="${a}" aria-pressed="${a === x.art}" aria-label="${a}" style="--tint:${tint({ art: a })}">${picture({ art: a })}</button>`).join('')}</div>
          <div class="inline"><label class="plain file">${w('photo')}<input type="file" accept="image/*" id="photofile"></label>${x.photo ? `<button type="button" class="plain" data-do="unphoto">${w('unphoto')}</button>` : ''}</div></div>
        ${tick('noodles', x.noodles, w('askNoodles'))}${tick('extras', x.extras, w('askExtras'))}${tick('star', x.star, w('askStar'))}` : ''}</div>
      <div class="foot"><button class="go">${w('save')}</button>${isNew ? '' : `<button type="button" class="quiet bad" data-do="del">${w(sure === 'del' ? 'del2' : 'del')}</button>`}<p class="bad" role="alert">${edit.note || ''}</p></div></form>`;
  }
  // what's typed so far, so redrawing the form (a new picture) keeps it
  function typed() {
    const f = new FormData($('editor'));
    for (const k of ['en', 'th', 'ja', 'price']) edit.x[k] = f.get(k);
    if (edit.kind === 'dish') Object.assign(edit.x, { cat: f.get('cat'), noodles: f.has('noodles'), extras: f.has('extras'), star: f.has('star') });
  }
  const openEdit = (kind, x, isNew) => { edit = { kind, x: { ...x }, isNew, note: '' }; sure = ''; drawEdit(); $('sheet').showModal(); };
  const newId = () => `N${Date.now().toString(36)}`;
  const listOf = (kind) => (kind === 'dish' ? 'items' : 'extras');
  function change(menu, note = w('saved')) {
    if (!saveMenu(menu)) return false;
    S.menu = menu;
    onMenu();
    draw();
    toast(note);
    return true;
  }
  const flip = (kind, id) => change({ ...S.menu, [listOf(kind)]: S.menu[listOf(kind)].map((x) => (x.id === id ? { ...x, off: !x.off } : x)) }) || toast(w('full'));
  document.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!edit) return;
    typed();
    const price = Number(edit.x.price);
    const x = clean(edit.x, edit.kind);
    edit.note = !String(edit.x.en || edit.x.th || edit.x.ja || '').trim() ? w('needName') : edit.x.price === '' || !(price >= 0 && price <= MAX_PRICE) || !x ? w('needPrice') : '';
    if (edit.note) return drawEdit();
    const list = S.menu[listOf(edit.kind)];
    const next = { ...S.menu, [listOf(edit.kind)]: edit.isNew ? [...list, x] : list.map((y) => (y.id === x.id ? x : y)) };
    if (change(next)) return $('sheet').close();
    edit.note = w('full');
    drawEdit();
  });

  /** A photo from the camera or the library: cut square and made small, so many fit on the device. */
  async function photo(file) {
    const bmp = await createImageBitmap(file);
    const side = Math.min(bmp.width, bmp.height);
    const c = Object.assign(document.createElement('canvas'), { width: 420, height: 420 });
    const g = c.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, 420, 420);
    g.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, 420, 420);
    return c.toDataURL('image/jpeg', 0.8);
  }
  document.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file || !S.staff) return;
    if (e.target.id === 'photofile' && edit) {
      typed();
      const mine = edit;
      try { mine.x.photo = await photo(file); mine.note = ''; } catch { mine.note = w('badPhoto'); }
      if (edit === mine) drawEdit();
    }
    if (e.target.id === 'copyfile') {
      let menu = null;
      try { const c = JSON.parse(await file.text()); if (c.kind === 'mendowa-menu') menu = cleanMenu(c); } catch { /* not a copy */ }
      if (!menu) toast(w('badCopy'));
      else if (!change(menu, w('loaded'))) toast(w('full'));
      e.target.value = '';
    }
  });

  const set = (more) => { S.set = { ...S.set, ...more }; saveSettings(S.set); draw(); };
  const orderByNumber = (n) => today().find((o) => o.n === Number(n));
  const DO = {
    digit, forgot: () => askPin('forgot'), pinBack: () => askPin('ask'), newPin: () => askPin('new'),
    pinReset: async () => {
      // only an owner can get back in after this, so a customer can't choose a new PIN
      await backend.signOut({ keepOnDevice: true }).catch(() => {});
      if (await backend.init().catch(() => 'unsure')) { pin.note = w('forgotFail'); return drawPin(); }
      clearPin();
      location.replace('/');
    },
    tab: (v) => { tab = v; sure = ''; draw(); scrollTo(0, 0); }, lock: () => go('start'),
    dishOff: (v) => flip('dish', v), extraOff: (v) => flip('extra', v),
    editDish: (v) => openEdit('dish', itemById(S.menu, v)), editExtra: (v) => openEdit('extra', S.menu.extras.find((e) => e.id === v)),
    newDish: () => openEdit('dish', { id: newId(), en: '', th: '', ja: '', price: '', cat: 'ramen', art: 'bowl', noodles: true, extras: true, star: false, off: false, photo: '' }, true),
    newExtra: () => openEdit('extra', { id: newId(), en: '', th: '', ja: '', price: '', off: false }, true),
    art: (v) => { typed(); edit.x.art = v; drawEdit(); }, unphoto: () => { typed(); edit.x.photo = ''; drawEdit(); },
    del: () => {
      typed();
      const key = listOf(edit.kind);
      if (key === 'items' && S.menu.items.length === 1) { edit.note = w('last'); return drawEdit(); }
      if (sure !== 'del') { sure = 'del'; return drawEdit(); }
      change({ ...S.menu, [key]: S.menu[key].filter((x) => x.id !== edit.x.id) });
      $('sheet').close();
    },
    reprint: async (v) => { const o = orderByNumber(v); if (!(await paper(o, o.prints > 0))) toast(w('testFail')); },
    served: (v) => { const o = orderByNumber(v); o.served = !o.served; saveOrders(S.orders); draw(); },
    auto: () => set({ auto: !S.set.auto }), sound: () => set({ sound: !S.set.sound }), printer: (v) => set({ way: v }), paperSize: (v) => set({ paper: v }),
    usb: async () => { try { usbOn = !!(await connectUsb()); } catch { usbOn = false; toast(w('connectFail')); } draw(); },
    testPrint: async () => {
      const item = S.menu.items[0];
      const o = { n: 0, at: new Date().toISOString(), lang: S.lang, mode: 'dine_in', way: 'cash', total: item.price, paid: item.price, lines: [{ qty: 1, each: item.price, en: item.en, th: item.th, noteEn: '', noteTh: '' }], prints: 0 };
      if (!(await paper(o))) { usbOn = false; draw(); toast(w('testFail')); }
    },
    full: () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}),
    saveCopy: () => {
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([JSON.stringify({ kind: 'mendowa-menu', ...S.menu })], { type: 'application/json' })), download: 'mendowa-menu.json' });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    },
    reset: () => { if (sure !== 'reset') { sure = 'reset'; return draw(); } sure = ''; change(sampleMenu()); },
  };
  // the staff buttons only work while the staff side is open; the PIN ones before that
  for (const [k, run] of Object.entries(DO)) if (!['digit', 'forgot', 'pinBack', 'pinReset'].includes(k)) DO[k] = (...a) => (S.staff ? run(...a) : undefined);
  return { DO, draw, open: () => (S.staff ? go('staff') : askPin(hasPin() ? 'ask' : 'new')), close: () => { tab = 'dishes'; sure = ''; if ($('sheet').open) $('sheet').close(); } };
}
