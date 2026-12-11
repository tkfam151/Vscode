// 🔥 Coding streak: a small heatmap of the days a student coded (from the
// minutes their workspace was open), with the current and best streak.

import { h } from './assignments.js';

const WEEKS = 26;
const pad = (n) => String(n).padStart(2, '0');
export const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

// level 0-4 from minutes coded that day
export const level = (m) => (!m ? 0 : m <= 10 ? 1 : m <= 30 ? 2 : m <= 60 ? 3 : 4);

// current streak (ending today, or yesterday if today isn't done yet) and best streak
export function streaks(days, today = new Date()) {
  const set = new Set(days);
  let cur = 0;
  let d = set.has(dayKey(today)) ? today : addDays(today, -1);
  while (set.has(dayKey(d))) (cur++, (d = addDays(d, -1)));
  let best = 0;
  let run = 0;
  let prev = null;
  for (const k of [...set].sort()) {
    const [y, m, dd] = k.split('-').map(Number);
    const t = new Date(y, m - 1, dd);
    run = prev && dayKey(addDays(prev, 1)) === k ? run + 1 : 1;
    best = Math.max(best, run);
    prev = t;
  }
  return { current: cur, best };
}

export function streakCard({ backend }) {
  const body = h('div', { class: 'sk-body' }, h('p', { class: 'muted small' }, 'Loading…'));
  const card = h('section', { class: 'card sk-card', 'aria-label': 'My coding streak' }, h('h3', { class: 'st-sec' }, '🔥 My coding days'), body);
  const today = new Date();
  // start on the Monday WEEKS-1 weeks ago
  const monday = addDays(today, -((today.getDay() + 6) % 7) - (WEEKS - 1) * 7);
  backend
    .myActivityDays(WEEKS * 7 + 7)
    .then((rows) => {
      const mins = new Map();
      for (const r of rows || []) mins.set(r.day, (mins.get(r.day) || 0) + (r.minutes || 0) + 1);
      const days = [...mins.keys()];
      const { current, best } = streaks(days, today);
      const monthKey = dayKey(today).slice(0, 7);
      const thisMonth = days.filter((d) => d.startsWith(monthKey)).length;
      const cells = [];
      const months = [];
      for (let w = 0; w < WEEKS; w++) {
        const first = addDays(monday, w * 7);
        if ((w === 0 || first.getDate() <= 7) && w < WEEKS - 2) months.push(h('span', { style: `grid-column: ${w + 1}` }, first.toLocaleDateString('en-GB', { month: 'short' })));
        for (let r = 0; r < 7; r++) {
          const d = addDays(monday, w * 7 + r);
          const k = dayKey(d);
          const future = d > today;
          const m = mins.get(k) || 0;
          const label = `${d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}: ${m ? `about ${Math.max(1, m - 1)} min of coding` : 'no coding'}`;
          cells.push(future ? h('span', { class: 'sk-cell future', style: `grid-column: ${w + 1}; grid-row: ${r + 1}` }) : h('span', { class: `sk-cell l${level(m)}${k === dayKey(today) ? ' today' : ''}`, style: `grid-column: ${w + 1}; grid-row: ${r + 1}`, title: label, 'aria-label': label }));
        }
      }
      body.replaceChildren(
        h('div', { class: 'sk-stats' }, h('div', {}, h('b', {}, String(current)), h('span', {}, current === 1 ? 'day in a row' : 'days in a row')), h('div', {}, h('b', {}, String(best)), h('span', {}, 'best streak')), h('div', {}, h('b', {}, String(thisMonth)), h('span', {}, 'days this month'))),
        h('div', { class: 'sk-scroll' }, h('div', { class: 'sk-months', 'aria-hidden': 'true' }, months), h('div', { class: 'sk-grid', role: 'img', 'aria-label': `Coding days for the last ${WEEKS} weeks` }, cells)),
        h('p', { class: 'muted small sk-key' }, 'Less ', [0, 1, 2, 3, 4].map((l) => h('span', { class: `sk-cell l${l}`, 'aria-hidden': 'true' })), ' more · ', current ? (mins.has(dayKey(today)) ? 'Nice, today counts!' : 'Code today to keep your streak.') : 'Open a workspace to start a streak.'),
      );
    })
    .catch(() => card.remove());
  return card;
}
