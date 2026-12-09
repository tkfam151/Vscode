// 🕘 Code replay for teachers: scrub through how a student built their whole
// workspace, version by version. The server works out what each step added and
// flags likely pastes and long pauses (workspace_timeline in schema.sql).

import { h, when } from './assignments.js';

const errorBox = () => h('p', { class: 'error', role: 'alert', hidden: true });
const mins = (s) => (s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min` : `${Math.max(1, Math.round(s / 60))} min`);
const clock = (iso) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/** Lines in `now` that were not in `before` (a simple count-based diff, good enough to highlight). */
function addedLines(before, now) {
  const seen = new Map();
  for (const l of String(before ?? '').split('\n')) seen.set(l, (seen.get(l) || 0) + 1);
  return String(now ?? '')
    .split('\n')
    .map((l) => {
      const n = seen.get(l) || 0;
      if (n) {
        seen.set(l, n - 1);
        return false;
      }
      return before != null;
    });
}

export function replayView({ backend, page, classId, workspaceId }) {
  const err = errorBox();
  const title = h('h2', {}, '🕘 Code replay');
  const body = h('div', { class: 'replay' }, h('p', { class: 'muted' }, 'Loading the history…'));

  (async () => {
    const [steps, snap] = await Promise.all([backend.workspaceTimeline(workspaceId), backend.classSnapshot(classId).catch(() => [])]);
    const who = snap.find((r) => r.workspaceId === workspaceId)?.name || 'Student';
    title.textContent = `🕘 Code replay · ${who}`;
    if (!steps.length) return body.replaceChildren(h('p', { class: 'muted' }, `${who} has no code history yet. Versions are kept about once a minute while they type.`));

    // ---- summary, worked out on the server ----
    const span = (Date.parse(steps[steps.length - 1].at) - Date.parse(steps[0].at)) / 1000;
    const pastes = steps.filter((s) => s.flag === 'paste');
    const pauses = steps.filter((s) => s.flag === 'pause');
    const longest = Math.max(0, ...steps.map((s) => s.gap || 0));
    const files = [...new Set(steps.map((s) => s.path))];
    const chips = h(
      'div',
      { class: 'watch-summary' },
      h('span', { class: 'chip' }, `${steps.length} saved versions over ${mins(span)}`),
      h('span', { class: 'chip' }, `${files.length} file${files.length === 1 ? '' : 's'}`),
      h('span', { class: `chip${pastes.length ? ' st-error' : ' st-pass'}` }, pastes.length ? `📋 ${pastes.length} likely paste${pastes.length === 1 ? '' : 's'}` : '📋 No big pastes'),
      h('span', { class: 'chip' }, `⏸ ${pauses.length} pause${pauses.length === 1 ? '' : 's'} of 10+ min${longest >= 60 ? ` · longest ${mins(longest)}` : ''}`),
    );

    // ---- the timeline ----
    let i = steps.length - 1;
    let playing = null;
    const maxDelta = Math.max(40, ...steps.map((s) => Math.abs(s.delta || 0)));
    const bars = h(
      'div',
      { class: 'replay-bars', role: 'presentation' },
      ...steps.map((s, k) =>
        h('button', {
          type: 'button',
          class: `replay-bar${s.flag ? ` ${s.flag}` : ''}${(s.delta || 0) < 0 ? ' minus' : ''}`,
          style: `height:${Math.round(8 + (34 * Math.min(Math.abs(s.delta || 0), maxDelta)) / maxDelta)}px`,
          title: `${clock(s.at)} · ${s.path} · ${(s.delta || 0) >= 0 ? '+' : ''}${s.delta || 0} characters${s.flag === 'paste' ? ' · likely pasted' : s.flag === 'pause' ? ` · after a ${mins(s.gap)} pause` : ''}`,
          'aria-label': `Version ${k + 1}`,
          tabindex: '-1',
          onclick: () => go(k),
        }),
      ),
    );
    const slider = h('input', { type: 'range', min: 0, max: steps.length - 1, value: i, class: 'replay-slider', 'aria-label': 'Position in the replay' });
    slider.oninput = () => go(Number(slider.value));
    const playBtn = h('button', { type: 'button', class: 'btn primary small', onclick: () => (playing ? stop() : play()) }, '▶ Play');
    const speed = h('select', { 'aria-label': 'Speed' }, h('option', { value: 900 }, '1×'), h('option', { value: 450, selected: true }, '2×'), h('option', { value: 150 }, '6×'));
    const info = h('div', { class: 'replay-info', role: 'status' });
    const tabs = h('div', { class: 'replay-tabs' });
    const code = h('pre', { class: 'replay-code' });
    let pinned = null; // a file the teacher picked; otherwise follow the step's file

    // the latest version of each file at step k
    const stateAt = (k) => {
      const out = new Map();
      for (let j = 0; j <= k; j++) out.set(steps[j].path, j);
      return out;
    };
    const draw = () => {
      const s = steps[i];
      const files = stateAt(i);
      const path = pinned && files.has(pinned) ? pinned : s.path;
      const j = files.get(path);
      const cur = steps[j];
      let prev = null;
      for (let k = j - 1; k >= 0; k--) if (steps[k].path === path) { prev = steps[k].content; break; }
      const added = addedLines(prev, cur.content);
      code.replaceChildren(
        ...String(cur.content).split('\n').map((l, n) => h('span', { class: `rl${added[n] ? ' add' : ''}` }, h('span', { class: 'ln', 'aria-hidden': 'true' }, String(n + 1)), `${l}\n`)),
      );
      tabs.replaceChildren(
        ...[...files.keys()].sort().map((p) =>
          h('button', { type: 'button', class: `class-tab${p === path ? ' active' : ''}`, onclick: () => ((pinned = p === s.path ? null : p), draw()) }, steps[files.get(p)].deleted ? `${p} (deleted)` : p),
        ),
      );
      info.replaceChildren(
        h('strong', {}, `${i + 1} / ${steps.length}`),
        ` · ${when(s.at)} · ${s.path} · ${(s.delta || 0) >= 0 ? '+' : ''}${s.delta || 0} characters`,
        s.flag === 'paste' ? h('span', { class: 'flag paste' }, ' 📋 likely pasted') : '',
        s.flag === 'pause' ? h('span', { class: 'flag pause' }, ` ⏸ after ${mins(s.gap)}`) : '',
        i === steps.length - 1 ? h('span', { class: 'muted' }, ' · now') : '',
      );
      slider.value = i;
      bars.querySelectorAll('.replay-bar').forEach((b, k) => b.classList.toggle('on', k === i));
    };
    const go = (k) => {
      i = Math.max(0, Math.min(steps.length - 1, k));
      draw();
    };
    const stop = () => {
      clearInterval(playing);
      playing = null;
      playBtn.textContent = '▶ Play';
    };
    const play = () => {
      if (i >= steps.length - 1) i = 0;
      playBtn.textContent = '⏸ Pause';
      playing = setInterval(() => {
        if (!body.isConnected || i >= steps.length - 1) return stop();
        go(i + 1);
      }, Number(speed.value));
      draw();
    };
    speed.onchange = () => playing && (stop(), play());
    const nextFlag = (dir) => {
      for (let k = i + dir; k >= 0 && k < steps.length; k += dir) if (steps[k].flag === 'paste') return go(k);
    };
    body.tabIndex = 0;
    body.onkeydown = (ev) => {
      if (ev.target.closest('select')) return;
      if (ev.key === 'ArrowLeft') (ev.preventDefault(), go(i - 1));
      if (ev.key === 'ArrowRight') (ev.preventDefault(), go(i + 1));
      if (ev.key === ' ' && ev.target === body) (ev.preventDefault(), playing ? stop() : play());
    };
    body.replaceChildren(
      chips,
      h('div', { class: 'card replay-time' }, bars, slider,
        h('div', { class: 'row' },
          h('button', { type: 'button', class: 'btn small', title: 'First version', onclick: () => go(0) }, '⏮'),
          h('button', { type: 'button', class: 'btn small', title: 'Back one (←)', onclick: () => go(i - 1) }, '◀'),
          playBtn,
          h('button', { type: 'button', class: 'btn small', title: 'Forward one (→)', onclick: () => go(i + 1) }, '▶'),
          h('button', { type: 'button', class: 'btn small', title: 'Now', onclick: () => go(steps.length - 1) }, '⏭'),
          speed,
          pastes.length ? h('button', { type: 'button', class: 'btn small', onclick: () => nextFlag(1) === undefined && nextFlag(-1) }, '📋 Next paste') : '',
          h('span', { class: 'muted small' }, 'Green lines are new since the version before. ← → to step.'),
        ),
        info),
      tabs,
      code,
    );
    draw();
  })().catch((e) => {
    err.textContent = e.message;
    err.hidden = false;
    body.replaceChildren();
  });

  return page(
    h('p', {}, h('a', { href: `#/watch/${classId}` }, '← Back to watching the class')),
    title,
    h('p', { class: 'muted small' }, 'A version is kept about once a minute while a student types (the last 60 of each file). “Likely pasted” means a lot of text arrived faster than typing; ask them about it rather than assume.'),
    err,
    body,
  );
}
