// 🔑 classcode.net/pos: the staff side, behind a staff code because customers use the same screen.
// Staff edit dishes, prices, photos and extras, mark things sold out, see today's tickets, print one
// again, and pick and connect the printer. Everything is kept on this device (store.js).
import { backend } from '../js/backend.js';
import { CATEGORIES, MAX_PRICE, clean, cleanMenu, sampleMenu, itemById, nameOf, baht, esc } from './menu.js';
import { DRAWINGS, ICONS, picture, tint } from './art.js';
import { printTicket, connectUsb, findUsb } from './print.js';
import { BRANDS, brandById, canWay, canAskNetwork, cleanHost, deviceKind } from './printers.js';
import { saveMenu, saveSettings, saveOrders, hasCode, setCode, checkCode, clearCode, cleanCode, codeWait, CODE_MIN, CODE_MAX } from './store.js';
import { staffWords } from './words.js';

export function staffSide({ S, $, sound, toast, paper, go, onMenu }) {
  const w = (k) => staffWords(S.lang)[k];
  let tab = 'dishes';
  let code = null; // { step: 'ask' | 'new' | 'again' | 'forgot', first, note, shown }
  let pick = null; // choosing a printer: { brand, way, host, busy, note, good }
  let edit = null; // { kind: 'dish' | 'extra', x, isNew }
  let sure = ''; // a button that needs a second tap
  const today = () => S.orders.filter((o) => o.day === new Date().toDateString());

  // ---- the staff code ----
  function drawCode() {
    const wait = Math.ceil(codeWait() / 1000);
    const head = { ask: [w('codeAsk'), w('codeAsk2')], new: [w('codeNew'), w('codeNew2')], again: [w('codeNew'), w('codeAgain')], forgot: [w('forgot'), w('forgot2')] }[code.step];
    $('sheet').className = 'sheet code';
    $('sheet').setAttribute('aria-label', head[0]);
    $('sheet').innerHTML = `<button class="x" data-do="close" aria-label="${w('cancel')}">×</button><h2>${head[0]}</h2><p>${head[1]}</p>${code.step === 'forgot'
      ? `<p class="bad" role="alert">${code.note || ''}</p><button class="go" data-do="codeReset">${w('forgotGo')}</button><button class="quiet" data-do="codeBack">${w('cancel')}</button>`
      : `<form id="codeform" novalidate><div class="codebox${code.shown ? '' : ' hid'}"><input id="code" aria-label="${head[0]}" maxlength="${CODE_MAX}" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false"><button type="button" data-do="codeShow">${w(code.shown ? 'codeHide' : 'codeShow')}</button></div>
        <p class="bad" role="alert">${wait && code.step === 'ask' ? w('codeWait')(wait) : code.note || ''}</p><button class="go">${w(code.step === 'new' ? 'codeNext' : code.step === 'ask' ? 'codeOpen' : 'save')}</button></form>
        ${code.step === 'ask' ? `<button class="quiet" data-do="forgot">${w('forgot')}</button>` : ''}`}`;
    $('code')?.focus();
  }
  async function tryCode() {
    if (!code || code.busy) return;
    const typed = cleanCode($('code').value);
    code.note = '';
    if (code.step === 'ask') {
      if (codeWait()) return drawCode();
      code.busy = true;
      const now = code;
      const ok = await checkCode(typed);
      if (code !== now) return;
      if (ok) return enter();
      code.note = w('codeBad');
      sound('no');
    } else if (code.step === 'new') {
      if (typed.length < CODE_MIN) code.note = w('codeShort');
      else Object.assign(code, { step: 'again', first: typed });
    } else if (typed === code.first) {
      code.busy = true;
      await setCode(typed);
      document.body.classList.remove('nocode');
      if (!S.staff) return enter();
      $('sheet').close();
      return toast(w('saved'));
    } else Object.assign(code, { step: 'new', first: '', note: w('codeDiff') });
    code.busy = false;
    drawCode();
  }
  function enter() {
    $('sheet').close();
    S.staff = true;
    tab = 'dishes';
    go('staff');
  }
  const askCode = (step) => { code = { step, note: '', shown: false }; if (!$('sheet').open) $('sheet').showModal(); drawCode(); };
  // the wait after too many tries counts down, without touching what's typed
  setInterval(() => {
    if (code?.step !== 'ask' || !$('sheet').open) return;
    const wait = Math.ceil(codeWait() / 1000);
    if (wait || code.waited) $('sheet').querySelector('.bad').textContent = wait ? w('codeWait')(wait) : '';
    code.waited = wait > 0;
  }, 1000);
  $('sheet').addEventListener('close', () => { code = null; edit = null; sure = ''; });

  // ---- the tabs ----
  function draw() {
    if (!S.staff) return;
    const tabs = ['dishes', 'extras', 'orders', 'printer', 'settings'];
    $('staff').innerHTML = `<div class="stafftop"><nav class="tabs">${tabs.map((k) => `<button data-do="tab" data-v="${k}" aria-current="${k === tab}">${w(k)}</button>`).join('')}</nav><button class="go small" data-do="lock">${w('lock')}</button></div>
      <div class="stafftab">${{ dishes, extras, orders, printer, settings }[tab]()}</div>`;
  }
  const toggle = (what, x) => `<button class="switch" role="switch" data-do="${what}" data-v="${x.id}" aria-checked="${!x.off}" aria-label="${esc(x.en)}"><i></i><span>${x.off ? w('off') : w('on')}</span></button>`;
  const also = (x) => esc([x.en, x.th].filter((n) => n && n !== nameOf(x, S.lang)).join(' · '));
  const dishes = () => `<button class="plain wide" data-do="newDish">+ ${w('addDish')}</button>${CATEGORIES.map((c) => {
    const items = S.menu.items.filter((i) => i.cat === c.id);
    return items.length ? `<h2>${c[S.lang]}</h2><ul class="rows">${items.map((i) => `<li class="${i.off ? 'off' : ''}"><i class="pic" style="--tint:${tint(i)}">${picture(i)}</i><div><b>${esc(nameOf(i, S.lang))}</b><small>${also(i)}<em>${i.off ? w('off') : ''}</em></small></div><b class="num">${baht(i.price)}</b>${toggle('dishOff', i)}<button class="plain" data-do="editDish" data-v="${i.id}">${w('edit')}</button></li>`).join('')}</ul>` : '';
  }).join('')}`;
  const extras = () => `<button class="plain wide" data-do="newExtra">+ ${w('addExtra')}</button><ul class="rows">${S.menu.extras.map((e) => `<li class="${e.off ? 'off' : ''}"><div><b>${esc(nameOf(e, S.lang))}</b><small>${also(e)}<em>${e.off ? w('off') : ''}</em></small></div><b class="num">+${baht(e.price)}</b>${toggle('extraOff', e)}<button class="plain" data-do="editExtra" data-v="${e.id}">${w('edit')}</button></li>`).join('')}</ul>`;
  const orders = () => {
    const list = today();
    if (!list.length) return `<p class="empty">${w('noOrders')}</p>`;
    return `<p class="hint">${w('sum')(list.length, baht(list.reduce((n, o) => n + o.total, 0)))}</p><ul class="rows tickets">${list.map((o) => `<li class="${o.served ? 'off' : ''}"><b class="big num">${String(o.n).padStart(3, '0')}</b><div><b>${esc(o.lines.map((l) => `${l.qty}× ${S.lang === 'th' && l.th ? l.th : l.en}`).join(', '))}</b><small>${new Date(o.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} · ${baht(o.total)}${o.served ? ` · ${w('collected')}` : ''}</small></div>
      <button class="plain" data-do="reprint" data-v="${o.n}">${w('again')}</button><button class="plain" data-do="served" data-v="${o.n}">${w(o.served ? 'undo' : 'collect')}</button></li>`).join('')}</ul>`;
  };
  const oneOf = (name, value, list) => `<div class="ways" role="radiogroup">${list.map(([v, title]) => `<button role="radio" data-do="${name}" data-v="${v}" aria-checked="${v === value}">${title}</button>`).join('')}</div>`;
  const onOff = (name, on, label) => `<button class="switch long" role="switch" data-do="${name}" aria-checked="${on}"><span>${label}</span><i></i></button>`;

  // ---- the printer: which one, connect it, try it ----
  const brandName = (id) => brandById(id)?.name || w('otherBrand');
  const steps = (list) => `<ol class="steps">${list.map((x) => `<li>${x}</li>`).join('')}</ol>`;
  const at = (ms) => new Date(ms).toLocaleString(S.lang === 'th' ? 'th' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  function printer() {
    const { brand, way, ok, wrong, host, paper: size, auto } = S.set;
    if (pick) return picker();
    const direct = brand && way !== 'window';
    const lamp = direct ? (ok ? 'ok' : 'no') : '';
    const state = !brand ? w('noPrinter2') : !direct ? w('throughWindow') : ok ? `<b class="good">${w('connected')}</b> · ${w('lastOk')(at(ok))}` : wrong ? `<b class="bad">${w('notAnswering')}</b> · ${w(wrong)}` : w('notYet');
    return `<div class="panel now ${lamp}"><i class="round">${ICONS[brand ? way : 'window']}</i><div><h3>${brand ? `${brandName(brand)} <small>${w(way)}${host ? ` · ${esc(host)}` : ''}</small>` : w('noPrinter')}</h3><p>${state}</p></div>
        <div class="inline"><button class="${brand ? 'plain' : 'go small'}" data-do="changePrinter">${w(brand ? 'changePrinter' : 'pickBrand')}</button>${brand ? `<button class="go small" data-do="testPrint">${w('test')}</button>` : ''}</div></div>
      <div class="panel two">${onOff('auto', auto, w('auto'))}<div class="field"><span>${w('paper')}</span>${oneOf('paperSize', size, [['80', w('p80')], ['58', w('p58')], ...(way === 'window' ? [['a4', w('pa4')]] : [])])}</div></div>`;
  }
  function picker() {
    const kind = deviceKind();
    const brand = brandById(pick.brand);
    const way = pick.way;
    const grid = `<div class="brands" role="radiogroup" aria-label="${w('pickBrand')}">${BRANDS.map((b) => `<button role="radio" data-do="brand" data-v="${b.id}" aria-checked="${b.id === pick.brand}"><b>${brandName(b.id)}</b><span>${b.ways.map((x) => `<i class="${canWay(x) ? '' : 'cannot'}">${ICONS[x]}</i>`).join('')}</span></button>`).join('')}</div>`;
    const top = `<div class="pickhead"><h2>${w('pickBrand')}</h2><button class="quiet" data-do="keepPrinter">${w(S.set.brand ? 'keepPrinter' : 'cancel')}</button></div>`;
    if (!brand) return top + grid;
    const need = { lan: w('lanNeeds'), app: canWay('app') ? w('appNeeds') : w('noApp'), usb: canWay('usb') ? w('usbNeeds') : w('noUsb'), window: w('winNeeds')[kind] }[way];
    const todo = { lan: canAskNetwork() ? w('lanSteps') : w('lanSafe'), app: w('appSteps'), usb: w('usbSteps'), window: w('winSteps')[kind] }[way];
    const more = way === 'lan' && !canAskNetwork() ? w('lanEasier') : way === 'usb' && kind === 'windows' ? w('usbWindows') : '';
    return `${top}${grid}<div class="panel"><div class="routes" role="radiogroup">${brand.ways.map((x) => `<button role="radio" data-do="wayTo" data-v="${x}" aria-checked="${x === way}" class="${canWay(x) ? '' : 'cannot'}">${ICONS[x]}<span>${w(x)}</span></button>`).join('')}</div>
      <p class="need">${need}</p>${canWay(way) ? `${steps(todo)}${more ? `<p class="hint">${more}</p>` : ''}
      <form id="printerform" novalidate>${way === 'lan' ? `<label class="field"><span>${w('host')}</span><input id="host" value="${esc(pick.host)}" placeholder="192.168.1.50" inputmode="url" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" maxlength="120"></label>` : ''}
        ${pick.note ? `<p class="bad" role="alert">${pick.note}</p>` : ''}<button class="go" ${pick.busy ? 'disabled' : ''}>${w(pick.busy ? 'connecting' : way === 'window' ? 'useWindow' : 'connect')}</button></form>` : ''}</div>`;
  }
  const bestWay = (brand) => brandById(brand).ways.find((x) => canWay(x));
  function testTicket() {
    const item = S.menu.items[0];
    return { n: 0, at: new Date().toISOString(), lang: S.lang, mode: 'dine_in', way: 'cash', total: item.price, paid: item.price, lines: [{ qty: 1, each: item.price, en: item.en, th: item.th, noteEn: '', noteTh: '' }], prints: 0 };
  }
  // a printer is kept only once it has really printed the test ticket; the print window can't say, so it's kept as that
  async function connect() {
    if (!pick || pick.busy || !canWay(pick.way)) return;
    const now = pick;
    const { brand, way } = now;
    const host = way === 'lan' ? cleanHost(now.host) : '';
    if (way === 'lan' && !host) { now.note = w('hostBad'); return draw(); }
    const next = { brand, way, host, paper: S.set.paper === 'a4' && way !== 'window' ? '80' : S.set.paper };
    Object.assign(now, { note: '', busy: way !== 'window' });
    draw();
    try {
      if (way === 'usb') await connectUsb().catch(() => { throw Object.assign(new Error('usb'), { word: 'eUsb' }); });
      const said = await printTicket(testTicket(), next, false, { ...next, lang: S.lang });
      if (pick !== now) return;
      now.busy = false;
      if (said === 'unsure' && way !== 'window') { now.note = w('unsure'); return draw(); }
      pick = null;
      set({ ...next, ok: way === 'window' ? 0 : Date.now(), wrong: '' });
      toast(w(way === 'window' ? 'sentWindow' : 'connectedNow'));
    } catch (e) {
      if (pick !== now) return;
      Object.assign(now, { busy: false, note: w(e.word || 'eReach') });
      sound('no');
      draw();
    }
  }

  const settings = () => `<div class="panel">${onOff('sound', S.set.sound, w('sound'))}<div class="inline"><button class="plain" data-do="newCode">${w('newCode')}</button>${document.fullscreenEnabled ? `<button class="plain" data-do="full">${w('full2')}</button>` : ''}</div></div>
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
    if (e.target.id === 'codeform') return tryCode();
    if (e.target.id === 'printerform') return connect();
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
  document.addEventListener('input', (e) => { if (e.target.id === 'host' && pick) pick.host = e.target.value; });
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
    forgot: () => askCode('forgot'), codeBack: () => askCode('ask'), newCode: () => askCode('new'),
    codeShow: () => { const v = $('code').value; code.shown = !code.shown; drawCode(); $('code').value = v; },
    codeReset: async () => {
      // only an owner can get back in after this, so a customer can't choose a new code
      await backend.signOut({ keepOnDevice: true }).catch(() => {});
      if (await backend.init().catch(() => 'unsure')) { code.note = w('forgotFail'); return drawCode(); }
      clearCode();
      location.replace('/');
    },
    tab: (v) => { tab = v; sure = ''; pick = null; draw(); scrollTo(0, 0); }, lock: () => go('start'),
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
    reprint: async (v) => { const o = orderByNumber(v); const { said, wrong } = await paper(o, o.prints > 0); draw(); if (!said) toast(w(wrong)); },
    served: (v) => { const o = orderByNumber(v); o.served = !o.served; saveOrders(S.orders); draw(); },
    auto: () => set({ auto: !S.set.auto }), sound: () => set({ sound: !S.set.sound }), paperSize: (v) => set({ paper: v }),
    changePrinter: () => { pick = { brand: S.set.brand, way: S.set.brand ? S.set.way : '', host: S.set.host || '', busy: false, note: '' }; draw(); scrollTo(0, 0); },
    keepPrinter: () => { pick = null; draw(); },
    brand: (v) => { if (pick.busy) return; Object.assign(pick, { brand: v, way: v === S.set.brand ? S.set.way : bestWay(v), note: '' }); draw(); $('staff').querySelector('.routes').scrollIntoView({ block: 'nearest' }); },
    wayTo: (v) => { if (pick.busy) return; Object.assign(pick, { way: v, note: '' }); draw(); },
    testPrint: async (v, el) => {
      el.disabled = true;
      el.textContent = w('testing');
      const { said, wrong } = await paper(testTicket());
      draw();
      toast(w(wrong || (said === 'yes' ? 'connectedNow' : 'sentWindow')));
    },
    full: () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}),
    saveCopy: () => {
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([JSON.stringify({ kind: 'mendowa-menu', ...S.menu })], { type: 'application/json' })), download: 'mendowa-menu.json' });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    },
    reset: () => { if (sure !== 'reset') { sure = 'reset'; return draw(); } sure = ''; change(sampleMenu()); },
  };
  // the staff buttons only work while the staff side is open; the code ones before that
  for (const [k, run] of Object.entries(DO)) if (!['forgot', 'codeBack', 'codeReset', 'codeShow'].includes(k)) DO[k] = (...a) => (S.staff ? run(...a) : undefined);
  return { DO, draw, open: () => (S.staff ? go('staff') : askCode(hasCode() ? 'ask' : 'new')), close: () => { tab = 'dishes'; sure = ''; pick = null; if ($('sheet').open) $('sheet').close(); } };
}
