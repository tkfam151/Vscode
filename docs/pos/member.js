// 📱 classcode.net/pos: "are you a member?", asked before ordering. The number is only used to give points.
// Many people touch this screen, so it never shows a member's points, and hides the number once it's in.
// A number that is found gets a short welcome with the member's first name, and only that: anyone could key in someone
// else's number. The name is on screen for about three seconds and is never kept.
import { ICONS } from './art.js';
import { esc } from './menu.js';
import { T } from './words.js';
import { mascotHtml } from './mascot.js';
export const TEST_MEMBER = '0800000000'; // made up: a member in test mode while the CRM isn't linked

/** A Thai mobile number: 10 digits that start with 06, 08 or 09. */
export const isMobile = (d) => /^0[689]\d{8}$/.test(d);
const group = (s) => `${s.slice(0, 3)}-${s.slice(3, 6)}-${s.slice(6)}`;
export const hidden = (d) => `•••-•••-${d.slice(6)}`;

/** A number pad with big keys, for the phone number and for the admin's code (admin.js). */
export const pad = (erase, clear, star) => `<div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button type="button" data-do="digit" data-v="${n}">${n}</button>`).join('')}${clear ? `<button type="button" class="sm" data-do="erase" data-v="all">${clear}</button>` : star ? '<button type="button" class="star" data-do="star" aria-label="*">★</button>' : '<span></span>'}<button type="button" data-do="digit" data-v="0">0</button><button type="button" class="sm" data-do="erase">${erase}</button></div>`;

const ja = (k) => T.ja[k];
export const TEST_NAME = 'Nok'; // the made-up member's name
export const WELCOME = 2800; // how long the welcome stays before the menu opens by itself

export function memberFront({ S, t, both, tryOne }) {
  if (S.look === 'hi') return `<div class="welcome">${mascotHtml()}<h1>${S.name ? t('welcomeName')(`<b>${esc(S.name)}</b>`) : t('welcome')}</h1>${ja('welcome') === t('welcome') ? '' : `<p class="ja" lang="ja">${ja('welcome')}</p>`}<p>${t('memberYes')}</p></div>`;
  const d = S.typed;
  const typed = !d && S.member ? hidden(S.member) : `${group(d.padEnd(10, '_')).replace(/_+/g, (blank) => `<i>${blank}</i>`).replace(/(<i>_+<\/i>)-(<i>_+<\/i>)/g, '$1-$2')}`;
  const wrong = S.look === 'no' ? t(S.joinable ? 'memberNoJoin' : 'memberNo') : d.length === 10 && !isMobile(d) ? t('memberOdd') : '';
  return `<h1>${both('member')}</h1><div class="phone num" role="status" aria-label="${t('memberNumber')}">${typed}</div>
    <p class="${wrong ? 'bad' : 'hint'}" role="alert">${wrong || (tryOne ? t('memberTry')(group(tryOne)) : '')}</p>${pad(t('erase'), t('clear'))}`;
}
export const memberSide = ({ S, t, both }) => (S.look === 'hi' ? `<p class="say"><b class="num">${hidden(S.member)}</b></p><button class="issue" data-do="toMenu">${both('toMenu')}</button>` : `<p class="say"><b>${t('points')}</b>${t('points2')}</p>
  ${S.look === 'no' && S.joinable ? `<button class="grey no" data-do="joinLater">${both('joinLater')}</button>` : ''}<button class="grey no" data-do="notMember">${both('memberSkip')}</button><button class="issue" data-do="lookup" ${isMobile(S.typed) && S.look !== 'busy' ? '' : 'disabled'}>${both(S.look === 'busy' ? 'memberBusy' : 'isMember')}</button>`);
