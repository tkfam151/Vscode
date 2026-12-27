// 📊 classcode.net/pos: how the day went. Every order saved here is added up by hour and by dish (store.js keeps the
// sums of the last 90 days on this device, with no phone numbers), and the Sales tab draws them.
import { nameOf, baht, esc } from './menu.js';

export const dayKey = (d) => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((x) => String(x).padStart(2, '0')).join('-');
const empty = () => ({ n: 0, total: 0, hours: Array.from({ length: 24 }, () => 0), dishes: {} });
/** The sums of some orders: real ones that are paid, or with `test` the test ones. Cancelled and unpaid ones don't count. */
export function tally(orders, test) {
  const out = empty();
  for (const o of orders) {
    if (o.state !== (test ? 'test' : 'paid')) continue;
    out.n += 1;
    out.total += o.total;
    out.hours[new Date(o.at).getHours()] += 1;
    for (const l of o.lines) for (const x of l.parts || [l]) { const d = (out.dishes[x.id] ||= { en: x.en, th: x.th, qty: 0 }); d.qty += l.qty; }
  }
  return out;
}
/** Several days as one: sums, and for the hours the average of a day that had orders. */
export function together(days) {
  const out = empty();
  for (const d of days) {
    out.n += d.n;
    out.total += d.total;
    d.hours.forEach((n, h) => { out.hours[h] += n; });
    for (const [id, x] of Object.entries(d.dishes)) { const y = (out.dishes[id] ||= { ...x, qty: 0 }); y.qty += x.qty; }
  }
  const busy = days.filter((d) => d.n).length || 1;
  return { ...out, days: busy, hours: out.hours.map((n) => n / busy) };
}
export const RANGES = [1, 7, 28];
/** The kept days that belong to a range ending today, and for each weekday its average. */
export function inRange(kept, range, now = new Date()) {
  const keys = Array.from({ length: range }, (_, i) => dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)));
  return keys.filter((k) => kept[k]).map((k) => ({ key: k, ...kept[k] }));
}
export const topDishes = (sum, n = 5) => Object.values(sum.dishes).sort((a, b) => b.qty - a.qty).slice(0, n);

const two = (n) => (Number.isInteger(n) ? n : n.toFixed(1));
/** The bars for the hours: from the first hour with an order to the last. One colour, the busiest one named. */
function hoursChart(sum, w, at) {
  const used = sum.hours.map((n, h) => (n ? h : -1)).filter((h) => h >= 0);
  const [from, to] = [Math.min(...used, 10), Math.max(...used, 21)];
  const most = Math.max(...sum.hours);
  const list = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const top = sum.hours.indexOf(most);
  const pick = list.includes(at) ? at : top;
  const time = (h) => `${String(h).padStart(2, '0')}:00`;
  return `<p class="chartsay" role="status"><b>${time(pick)}–${time((pick + 1) % 24)}</b> ${w('inHour')(two(sum.hours[pick]))}${pick === top ? ` · ${w('busiest')}` : ''}</p>
    <div class="hours" style="--n:${list.length}">${list.map((h) => `<button data-do="hour" data-v="${h}" aria-pressed="${h === pick}" aria-label="${time(h)}: ${two(sum.hours[h])}"><span class="num">${h === top ? two(most) : ''}</span><i style="height:${(sum.hours[h] / most) * 100}%"></i><small class="num">${h}</small></button>`).join('')}</div>`;
}
/** The tab. `days` is one kind of day's sums by date: real sales, or test ones while there are no real ones. */
export function salesHtml({ days, test, range, hour, w, lang }) {
  const some = inRange(days, range);
  const sum = together(some);
  const ranges = `<div class="ways" role="radiogroup">${RANGES.map((n) => `<button role="radio" data-do="range" data-v="${n}" aria-checked="${n === range}">${w('range')(n)}</button>`).join('')}</div>`;
  if (!sum.n) return `<div class="panel">${ranges}</div><p class="empty">${w('noSales')}</p>`;
  const dishes = topDishes(sum);
  const week = [1, 2, 3, 4, 5, 6, 0].map((d) => { const mine = some.filter((x) => new Date(`${x.key}T12:00`).getDay() === d); return [d, mine.length ? mine.reduce((n, x) => n + x.n, 0) / mine.length : 0]; });
  const mostWeek = Math.max(...week.map((x) => x[1]));
  const day = (d) => new Date(2026, 0, 4 + d).toLocaleDateString(lang === 'th' ? 'th' : 'en-GB', { weekday: 'short' });
  const row = (name, n, most) => `<li><span>${esc(name)}</span><i style="width:${(n / most) * 100}%"></i><b class="num">${two(n)}</b></li>`;
  return `<div class="panel">${ranges}${test ? `<p class="hint">${w('salesTest')}</p>` : ''}<div class="tilesum"><p><span>${w('sumOrders')}</span><b class="num">${sum.n}</b></p><p><span>${w('sumMoney')}</span><b class="num">${baht(sum.total)}</b></p><p><span>${w('sumEach')}</span><b class="num">${baht(Math.round(sum.total / sum.n))}</b></p></div></div>
    <div class="panel"><h3>${w(range === 1 ? 'hoursToday' : 'hoursDay')}</h3>${hoursChart(sum, w, hour)}</div>
    <div class="setup"><div class="panel"><h3>${w('bestDishes')}</h3><ul class="bars">${dishes.map((x) => row(nameOf(x, lang), x.qty, dishes[0].qty)).join('')}</ul></div>${range > 1 ? `<div class="panel"><h3>${w('weekdays')}</h3><ul class="bars">${week.map(([d, n]) => row(day(d), n, mostWeek)).join('')}</ul></div>` : ''}</div><p class="hint">${w('salesKept')}</p>`;
}
