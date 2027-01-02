// 🛡 classcode.net/pos: the Payment tab, for the admin only, behind four digits of their own (staff.js asks for them).
// Here the admin turns test mode on and off, picks the ways to pay, fills in the shop's details, and sees whether
// Lumen POS and the CRM are linked. payment.js says what each way to pay can and can't do.
import { ICONS } from './art.js';
import { esc } from './menu.js';
import { WAYS, cleanPay, missing, promptPayId } from './payment.js';
import { savePay } from './store.js';
import { isMobile } from './member.js';
import { link, checkLink, findMember, waiting } from './link.js';
import { BRANCH } from './page.js';

export function adminSide({ S, $, w, sound, toast, draw, redraw, onOff, askCode }) {
  let inside = false;
  let note = '';
  let tried = { phone: '', said: '' }; // trying a member's number: '' · 'busy' · 'yes' · 'no' · 'away' · 'odd'

  const links = () => {
    const row = (name, what, state, crm) => `<div class="linkrow"><div><b>${name}</b><small>${state === 'yes' ? what : state === 'checking' ? w('linkWait2') : crm && link.pos !== 'yes' ? w('crmFirst') : w(`${crm ? 'crm' : 'link'}${state === 'no' ? 'No2' : 'Away2'}`)}</small></div><b class="${{ yes: 'good', away: 'bad' }[state] || 'hint'}">${w({ yes: 'linkYes', no: 'linkNo', away: 'linkAway', checking: 'linkWait' }[state])}</b></div>`;
    if (BRANCH) return `<h3>${w('links')}</h3><p class="hint">${w('brNoLink')}</p>`;
    const left = waiting(S.orders).length;
    return `<h3>${w('links')}</h3>${row('Lumen POS', w('linkPos'), link.pos)}${row('CRM', w('linkCrm'), link.crm, true)}${S.pay.live && link.crm === 'no' ? `<p class="bad">${w('crmNoAsk')}</p>` : ''}${left && link.pos !== 'no' ? `<p class="hint">${w('queue')(left)}</p>` : ''}
      <div class="trynumber"><label class="field"><span>${w('tryNumber')}</span><input id="trynumber" value="${esc(tried.phone)}" placeholder="08" inputmode="numeric" autocomplete="off" maxlength="14"></label><button class="plain" data-do="tryNumber" ${tried.said === 'busy' ? 'disabled' : ''}>${w(tried.said === 'busy' ? 'linkWait' : 'tryGo')}</button><button class="plain" data-do="checkAgain">${w('checkAgain')}</button></div>
      ${{ yes: `<p class="good" role="status">${w('tryYes')}</p>`, no: `<p class="hint" role="status">${w('tryNo')}</p>`, away: `<p class="bad" role="alert">${w(link.crm === 'no' ? 'crmNo2' : 'crmAway2')}</p>`, odd: `<p class="bad" role="alert">${w('tryOdd')}</p>` }[tried.said] || ''}`;
  };
  const show = () => { if (inside && $('links')) $('links').innerHTML = links(); };
  const shopQr = (id, name) => `<div class="shopqr">${S.pay[id] ? `<img src="${S.pay[id]}" alt="">` : `<i>${ICONS.qr}</i>`}<div><b>${name}</b><small>${w(S.pay[id] ? 'qrThere' : 'qrNeeds')}</small></div><label class="plain file">${w(S.pay[id] ? 'qrChange' : 'qrAdd')}<input type="file" accept="image/*" data-shopqr="${id}"></label></div>`;
  function html() {
    const { live, ways, promptpay, name } = S.pay;
    return `<div class="setup"><div>
      <div class="panel testbox ${live ? 'live' : ''}">${onOff('testMode', !live, `<b>${w(live ? 'testOff' : 'testOn')}</b><small>${w(live ? 'testOffIs' : 'testOnIs')}</small>`)}</div>
      <div class="panel"><h3>${w('machineHead')}</h3><div class="linkrow"><div><b>${w(S.pay.machine ? 'machineTest' : 'machineNone')}</b><small>${w(S.pay.machine ? 'machineTest2' : 'machineNone2')}</small></div><button class="${S.pay.machine ? 'plain' : 'go small'}" data-do="machine">${w(S.pay.machine ? 'machineOff' : 'machineOn')}</button></div></div>
      <div class="panel"><h3>${w('waysHead')}</h3><ul class="waylist">${WAYS.map((x) => `<li>${ICONS[x.icon]}<div><b>${w(`pay_${x.id}`)}</b><small>${w(`way_${x.id}`)}</small></div><button class="switch" role="switch" data-do="wayOn" data-v="${x.id}" aria-checked="${ways.includes(x.id)}" aria-label="${w(`pay_${x.id}`)}"><i></i></button></li>`).join('')}</ul>${ways.includes('cash') ? `<div class="field"><span>${w('cashWhere')}</span><div class="ways" role="radiogroup">${['counter', 'machine'].map((x) => `<button role="radio" data-do="cashAt" data-v="${x}" aria-checked="${x === S.pay.cashAt}">${w(`cash_${x}`)}</button>`).join('')}</div>${S.pay.cashAt === 'machine' ? `<p class="hint">${w('cashPretend')}</p>` : ''}</div>` : ''}</div></div>
      <div><div class="panel"><h3>${w('shopHead')}</h3><label class="field"><span>${w('ppNumber')}</span><input id="ppnumber" value="${esc(promptpay)}" placeholder="${w('ppHint')}" inputmode="numeric" autocomplete="off" maxlength="24"></label>${note ? `<p class="bad" role="alert">${note}</p>` : ''}
        <label class="field"><span>${w('shopName')}</span><input id="shopname" value="${esc(name)}" autocomplete="off" maxlength="40"></label>${ways.includes('truemoney') ? shopQr('truemoney', w('qrTrue')) : ''}${ways.includes('touchngo') ? shopQr('touchngo', w('qrTng')) : ''}<p class="hint">${w('shopKept')}</p></div>
      <div class="panel" id="links">${links()}</div><button class="plain wide" data-do="newAdminCode">${w('newAdminCode')}</button></div></div>`;
  }

  function set(more) {
    const was = S.pay;
    const next = cleanPay({ ...was, ...more });
    if (!savePay(next)) return toast(w('full'));
    S.pay = next;
    if (was.live !== next.live) S.member = ''; // a number keyed in as a test never goes with a real order, or the other way
    if (!next.ways.includes(S.way)) S.way = '';
    redraw();
    if (was.live && !next.live && more.live !== false) toast(w('testBack'));
  }
  const DO = {
    testMode: () => {
      if (S.pay.live) return set({ live: false });
      const need = missing(S.pay);
      if (need) { sound('no'); return toast(w('needFirst')(w(`pay_${need}`))); }
      $('ask').innerHTML = `<h2>${w('offAsk')}</h2><p>${w('offAsk2')}</p><button class="issue" data-do="goLive"><b>${w('offYes')}</b></button><button class="quiet" data-do="here">${w('offNo')}</button>`;
      $('ask').showModal();
    },
    goLive: () => { $('ask').close(); set({ live: true }); },
    checkAgain: async () => { Object.assign(link, { pos: 'checking', crm: 'checking' }); show(); await checkLink(true); show(); },
    /** Asks the CRM about one number, as the ticket machine does. Nothing is saved. */
    tryNumber: async () => {
      const phone = tried.phone.replace(/\D/g, '');
      if (tried.said === 'busy') return;
      tried = { phone, said: isMobile(phone) ? 'busy' : 'odd' };
      show();
      if (tried.said === 'odd') return sound('no');
      const mine = tried;
      await checkLink(true);
      const said = await findMember(phone);
      if (tried !== mine) return;
      tried.said = said;
      sound(said === 'yes' ? 'ready' : 'no');
      show();
    },
    cashAt: (v) => set({ cashAt: v }),
    machine: () => (S.pay.machine ? set({ machine: '' }) : set({ machine: 'test', ways: [...S.pay.ways, 'card'] })),
    wayOn: (v) => {
      if (v === 'card' && !S.pay.machine) { sound('no'); return toast(w('machineFirst')); }
      const ways = S.pay.ways.includes(v) ? S.pay.ways.filter((x) => x !== v) : [...S.pay.ways, v];
      return ways.length ? set({ ways }) : toast(w('oneWay'));
    },
    newAdminCode: () => askCode('new', 'admin'),
  };
  for (const [k, run] of Object.entries(DO)) DO[k] = (...a) => (inside ? run(...a) : undefined);

  return {
    DO, html,
    inside: () => inside,
    enter: () => { inside = true; note = ''; checkLink(true).then(() => { if (inside) redraw(); }); },
    leave: () => { inside = false; note = ''; tried = { phone: '', said: '' }; },
    links: () => { if (document.activeElement?.id !== 'trynumber') show(); }, // not while someone types
    typed: (el) => {
      if (!inside) return;
      if (el.id === 'trynumber') tried = { phone: el.value, said: '' };
      if (el.id === 'shopname') set({ name: el.value });
      if (el.id === 'ppnumber') {
        const id = promptPayId(el.value);
        note = el.value.trim() && !id ? w('ppBad') : '';
        if (note) { sound('no'); return draw(); }
        set({ promptpay: id });
      }
    },
    /** The shop's own QR code from a wallet app, as a small picture. */
    file: async (el, file) => {
      const id = el.dataset.shopqr;
      if (!id || !inside) return false;
      try {
        const bmp = await createImageBitmap(file);
        const k = Math.min(1, 700 / Math.max(bmp.width, bmp.height));
        const c = Object.assign(document.createElement('canvas'), { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
        c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
        set({ [id]: c.toDataURL('image/jpeg', 0.85) });
      } catch { toast(w('badPhoto')); }
      return true;
    },
  };
}
