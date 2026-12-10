// 🏅 Class reward chart: goals the whole class works towards together. The teacher adds points
// (with a reason, e.g. "everyone handed in") and the bar fills; at the goal the class sees a
// celebration and the reward. A big view fits the projector.
import { h } from './assignments.js';

const confetti = (box) => {
  const colours = ['#f59e0b', '#ef4444', '#10b981', '#3b82f6', '#a855f7', '#ec4899'];
  const layer = h('div', { class: 'rw-confetti', 'aria-hidden': 'true' });
  for (let i = 0; i < 60; i++) layer.append(h('i', { style: `left:${Math.random() * 100}%;background:${colours[i % colours.length]};animation-delay:${Math.random() * 0.6}s;animation-duration:${1.6 + Math.random()}s` }));
  box.append(layer);
  setTimeout(() => layer.remove(), 3200);
};

export function rewardsView({ backend, page, classId, me }) {
  const teacher = me.role !== 'student';
  const err = h('p', { class: 'error small', role: 'alert', hidden: true });
  const fail = (e) => ((err.textContent = e?.message || String(e)), (err.hidden = false));
  const list = h('div', { class: 'rw-list' });
  let big = false;
  let seen = new Set();

  const form = (r = null) => {
    const title = h('input', { value: r?.title || '', maxlength: 80, placeholder: 'e.g. Class movie afternoon', 'aria-label': 'Goal' });
    const goal = h('input', { type: 'number', min: 1, max: 1000, value: r?.goal || 50, 'aria-label': 'Points needed' });
    const reward = h('input', { value: r?.reward || '', maxlength: 120, placeholder: 'The reward (optional)', 'aria-label': 'Reward' });
    const box = h('div', { class: 'row rw-form' }, title, h('label', { class: 'small inline' }, goal, ' points'), reward, h('button', { type: 'button', class: 'btn primary small', onclick: async () => {
      err.hidden = true;
      try {
        await backend.saveReward(classId, { id: r?.id || null, title: title.value, goal: Number(goal.value), reward: reward.value });
        load();
      } catch (e) {
        fail(e);
      }
    } }, r ? 'Save' : '＋ Add goal'), r ? h('button', { type: 'button', class: 'btn small', onclick: load }, 'Cancel') : '');
    return box;
  };

  const card = (r) => {
    const pct = Math.min(100, Math.round((r.points / r.goal) * 100));
    const why = h('input', { placeholder: 'Why? (optional)', maxlength: 120, 'aria-label': 'Reason', class: 'rw-why' });
    const add = (d) => async () => {
      err.hidden = true;
      try {
        await backend.addRewardPoints(r.id, d, why.value);
        load();
      } catch (e) {
        fail(e);
      }
    };
    const el = h(
      'div',
      { class: `rw-card${r.reachedAt ? ' done' : ''}` },
      h('div', { class: 'row spread' }, h('b', { class: 'rw-title' }, r.reachedAt ? '🎉 ' : '🏅 ', r.title), h('span', { class: 'rw-count' }, `${r.points} / ${r.goal}`)),
      h('div', { class: 'rw-bar', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': r.goal, 'aria-valuenow': r.points }, h('div', { class: 'rw-fill', style: `width:${pct}%` }), [25, 50, 75].map((m) => h('span', { class: 'rw-tick', style: `left:${m}%` }))),
      r.reward ? h('div', { class: 'small' }, r.reachedAt ? '🎁 Reward unlocked: ' : '🎁 Reward: ', h('b', {}, r.reward)) : '',
      teacher && !big
        ? h('div', { class: 'row rw-btns' }, [1, 2, 5].map((d) => h('button', { type: 'button', class: 'btn small primary', onclick: add(d) }, `+${d}`)), h('button', { type: 'button', class: 'btn small', onclick: add(-1), title: 'Take a point away' }, '−1'), why, h('span', { class: 'spacer' }), h('button', { type: 'button', class: 'icon', title: 'Change', onclick: () => el.replaceWith(form(r)) }, '✎'), h('button', { type: 'button', class: 'icon', title: 'Delete', onclick: async () => confirm(`Delete "${r.title}"?`) && (await backend.deleteReward(r.id).catch(fail), load()) }, '✕'))
        : '',
      !big && r.log?.length ? h('details', { class: 'small' }, h('summary', {}, 'Recent points'), h('ul', { class: 'rw-log' }, r.log.slice(0, 8).map((x) => h('li', {}, h('b', {}, x.d > 0 ? `+${x.d}` : String(x.d)), ' ', x.why || '', h('span', { class: 'muted' }, ` · ${new Date(x.at).toLocaleDateString()}`))))) : '',
    );
    return el;
  };

  async function load() {
    err.hidden = true;
    try {
      const rows = await backend.rewards(classId);
      list.replaceChildren(...(teacher && !big ? [form()] : []), ...(rows.length ? rows.map(card) : [h('p', { class: 'muted' }, teacher ? 'Add a goal the class can earn points towards together.' : 'No class goals yet.')]));
      // celebrate goals that were reached since this page last looked
      const key = `classcode_rewards_seen_${me.id}_${classId}`;
      try {
        seen = new Set(JSON.parse(localStorage.getItem(key) || '[]'));
      } catch {}
      const fresh = rows.filter((r) => r.reachedAt && !seen.has(r.id));
      if (fresh.length) {
        confetti(list);
        fresh.forEach((r) => seen.add(r.id));
        try {
          localStorage.setItem(key, JSON.stringify([...seen]));
        } catch {}
      }
    } catch (e) {
      fail(e);
    }
  }
  load();

  const view = page(
    h('p', { class: 'rw-back' }, h('a', { href: teacher ? `#/class/${classId}` : '#/' }, teacher ? '← Back to the class' : '← My classes')),
    h('div', { class: 'row spread' }, h('h2', {}, '🏅 Class rewards'), h('button', { type: 'button', class: 'btn small', onclick: (e) => {
      big = !big;
      view.classList?.toggle('rw-big', big);
      document.body.classList.toggle('rw-big', big);
      if (big) addEventListener('hashchange', () => document.body.classList.remove('rw-big'), { once: true });
      e.target.textContent = big ? '✕ Small view' : '📺 Big view';
      load();
    } }, '📺 Big view')),
    err,
    list,
  );
  return view;
}
