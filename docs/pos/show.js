// 🎞 classcode.net/pos: the picture show on the first screen when nobody is ordering. The recommended dishes take
// turns; one tap brings the first screen back. Staff switch it off under Settings.
import { KAEDAMA, TODAY, gone, nameOf, baht, esc } from './menu.js';
import { pictureSrc, names } from './art.js';

const AFTER = 30; // seconds with no touch on the first screen
const EACH = 6000;
/** What the show holds: the recommended dishes that can be ordered now, or a few others when none is marked. */
export function slides(menu) {
  const open = menu.items.filter((i) => i.id !== KAEDAMA && !gone(menu, i) && !menu.cats.find((c) => c.id === i.cat)?.off && (i.photo || i.pic));
  const best = open.filter((i) => i.star);
  return (best.length > 1 ? best : open).sort((a, b) => (b.id === TODAY) - (a.id === TODAY)).slice(0, 8);
}
export function pictureShow({ box, S, both }) {
  let at = 0;
  let timer = 0;
  const one = (i) => `<div class="slide"><img src="${pictureSrc(i)}" alt=""><div>${i.id === TODAY ? `<em>${both('todays')}</em>` : ''}${i.deal ? `<em>${esc(nameOf(i.deal, S.lang))} −${i.deal.percent}%</em>` : ''}<h2>${names(i, S.lang)}</h2><p class="num">${i.was ? `<s>${baht(i.was)}</s> ` : ''}${baht(i.price)}</p><span class="tapto">${both('showStart')}</span></div></div>`;
  function next() {
    const list = slides(S.shop);
    if (!list.length) return stop();
    const old = box.lastElementChild;
    box.insertAdjacentHTML('beforeend', one(list[at % list.length]));
    at += 1;
    setTimeout(() => old?.remove(), 900);
  }
  function stop() { clearInterval(timer); timer = 0; box.hidden = true; box.innerHTML = ''; }
  return {
    stop,
    /** Asked every second: starts after a while with no touch on the first screen, and never over anything else. */
    tick(quiet, busy) {
      if (timer) { if (S.screen !== 'start' || busy) stop(); return; }
      if (S.screen !== 'start' || busy || !S.set.slides || quiet < AFTER || slides(S.shop).length < 2) return;
      box.hidden = false;
      next();
      timer = setInterval(next, EACH);
    },
  };
}
