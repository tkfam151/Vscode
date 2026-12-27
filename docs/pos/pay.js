// 💴 classcode.net/pos: the screen where customers pay. payment.js says what each way can and can't do.
import { ICONS } from './art.js';
import { baht, esc } from './menu.js';
import { wayById, promptPay } from './payment.js';
import { CARD, CHANGE, MONEY } from './machine.js';

/** A QR code as a drawing (docs/vendor/qrcode). */
export function qr(text) {
  const q = qrcode(0, 'M');
  q.addData(text);
  q.make();
  const n = q.getModuleCount();
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
  return `<svg viewBox="-3 -3 ${n + 6} ${n + 6}" shape-rendering="crispEdges" aria-hidden="true"><path d="${d}"/></svg>`;
}

export function payHtml({ S, t, both, total }) {
  const { live, name } = S.pay;
  const way = wayById(S.way);
  if (S.card) return machineHtml({ S, t, both, total });
  const amount = `<strong class="num">${baht(total)}</strong>`;
  let how = '';
  if (way.id === 'qr' || way.picture) {
    // in test mode the code only holds these words: no bank or wallet app can pay it
    const code = !live ? qr('MENDOWA TEST. NOT A PAYMENT.') : way.picture ? `<img src="${S.pay[way.id]}" alt="">` : qr(promptPay(S.pay.promptpay, total));
    how = `<div class="code-qr${live ? '' : ' pretend'}">${code}${live ? '' : '<em>TEST</em>'}</div><div class="told"><h2>${both(way.id)}</h2>${live && name ? `<p>${esc(name)}</p>` : ''}${amount}<p>${live ? t(way.picture ? 'payWallet' : 'payQr') : t('payTest')}</p></div>`;
  } else if (way.id === 'cash' && S.pay.cashAt === 'machine') {
    how = `<div class="notes"><h2>${both('putIn')}</h2><div class="cash">${MONEY.map((n) => `<button class="n${n}" data-do="money" data-v="${n}" aria-label="TEST ${baht(n)}"><b class="num">${n}</b><small>TEST</small></button>`).join('')}</div>${S.cash ? `<button class="quiet" data-do="refund">${t('giveBack')}</button>` : `<p class="hint">${t('payTest2')}</p>`}</div>`;
  } else how = `<div class="code-icon">${ICONS[way.icon]}</div><div class="told"><h2>${both(way.id)}</h2>${amount}<p>${t(way.id === 'card' ? 'payCard' : 'payCash')}</p>${live ? '' : `<p>${t('payTest2')}</p>`}</div>`;
  return `<div class="paybox"><h1>${both('payTitle')}</h1>
    <div class="ways w${S.pay.ways.length}" role="radiogroup">${S.pay.ways.map((id) => `<button role="radio" data-do="way" data-v="${id}" aria-checked="${id === S.way}">${ICONS[wayById(id).icon]}<span>${both(id)}</span></button>`).join('')}</div>
    <div class="how">${how}</div></div>`;
}

/** While the card machine is asked for the money, and when it said no. */
function machineHtml({ S, t, both, total }) {
  const change = S.card === 'change';
  const wait = change || S.card === 'wait';
  return `<div class="paybox machinebox"><div class="code-icon${wait ? ' waiting' : ''}">${ICONS[change ? 'cash' : 'card']}</div><h1>${both(change ? 'changeWait' : wait ? 'cardWait' : `card_${S.card}`)}</h1><strong class="num">${baht(change ? S.cash - total : total)}</strong>
    <p class="hint">${t(change ? 'changeWait2' : wait ? 'cardWait2' : 'cardAgain')}</p>${wait ? `<fieldset class="pretend-machine"><legend>${t(change ? 'changePretend' : 'machinePretend')}</legend>${(change ? CHANGE : CARD).map((x) => `<button class="${['approved', 'done'].includes(x) ? 'go small' : 'plain'}" data-do="answer" data-v="${x}">${t(`say_${x}`)}</button>`).join('')}</fieldset>` : ''}</div>`;
}
