// Teaching tools on the class page: watch every student's code at once,
// spot work that looks copied, a seating plan, and a random name picker /
// group maker.

import { h, when } from './assignments.js';

const errorBox = () => h('p', { class: 'error', role: 'alert', hidden: true });
const showError = (box, e) => {
  box.textContent = e.message;
  box.hidden = false;
};
const ago = (iso) => {
  if (!iso) return 'no changes yet';
  const s = Math.max(0, Math.round((Date.now() - new Date(iso)) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  return when(iso);
};
const firstName = (n) => (n || 'Student').split(' ')[0];

/** Live presence on the class channel: calls back with { online: Set, hands: Set } of workspace ids. */
function watchPresence(backend, classId, el, onChange) {
  const channel = backend.channel(`class:${classId}`);
  channel.ready
    .then(() =>
      channel.onPresence((states) =>
        onChange({ online: new Set(states.map((s) => s.workspaceId).filter(Boolean)), hands: new Set(states.filter((s) => s.hand).map((s) => s.workspaceId)), runs: new Map(states.filter((s) => s.run).map((s) => [s.workspaceId, s.run])) }),
      ),
    )
    .catch(() => {});
  const t = setInterval(() => {
    if (!el.isConnected) {
      clearInterval(t);
      channel.close();
    }
  }, 2000);
}

// --------------------------------------------------------------- tools card --

/** A "More ▾" drop-down for toolbar items that are used less often. It hides itself when every item is switched off. */
export function moreMenu(items, label = 'More') {
  const menu = h('details', { class: 'more-menu' }, h('summary', { class: 'btn' }, label), h('div', { class: 'more-list' }, items));
  menu.addEventListener('click', (e) => {
    if (e.target.closest('.more-list')) menu.open = false;
  });
  document.addEventListener('click', (e) => {
    if (menu.open && !menu.contains(e.target)) menu.open = false;
  });
  return menu;
}

export function classToolsCard({ backend, classId, channel = null }) {
  return h(
    'div',
    { class: 'card tools-card' },
    h(
      'div',
      { class: 'row' },
      h('h3', {}, '🧰 Tools'),
      h('a', { class: 'btn', href: `#/watch/${classId}`, 'data-feature': 'watch', title: "See every student's code at once, live" }, '👀 Watch'),
      h('button', { class: 'btn', type: 'button', 'data-feature': 'picker', title: 'Pick a name or make groups', onclick: () => openPicker({ backend, classId }) }, '🎲 Pick'),
      h('button', { class: 'btn', type: 'button', 'data-feature': 'pushfile', title: "Put a file into every student's workspace now", onclick: () => pushFileDialog({ backend, classId, channel }) }, '📤 Send a file'),
      moreMenu([
        h('a', { href: `#/battle/${classId}`, 'data-feature': 'battle', title: 'See the code battles in this class, live' }, '⚔️ Battles'),
        h('a', { href: `#/escape/${classId}`, 'data-feature': 'escape', title: 'A chain of puzzles: each answer unlocks the next' }, '🔐 Escape rooms'),
        h('a', { href: `#/bugs/${classId}`, 'data-feature': 'bugbounty', title: 'Code with planted bugs: students find them and explain' }, '🐛 Bug bounty'),
        h('a', { href: `#/seating/${classId}`, 'data-feature': 'seating', title: 'Where everyone sits, with who is online and who needs help' }, '🪑 Seating plan'),
        h('a', { href: `#/codesearch/${classId}`, 'data-feature': 'codesearch', title: "Search every student's code for some text" }, '🔎 Search code'),
        h('a', { href: `#/similar/${classId}`, 'data-feature': 'similarity', title: 'Find handed-in work that looks very alike' }, '🔍 Check for copied work'),
        h('a', { href: '#', 'data-feature': 'classproblems', title: 'Write your own problems for contests and battles', onclick: (e) => (e.preventDefault(), import('./classproblems.js').then((m) => m.problemsDialog({ backend, classId }))) }, '📚 Class problems'),
      ]),
    ),
  );
}

// --------------------------------------------------------------- watch grid --

const RUN_LOOK = {
  error: ['st-error', '❌'],
  fail: ['st-error', '❌'],
  some: ['st-some', '🟨'],
  pass: ['st-pass', '✅'],
  ok: ['st-ok', '▶'],
};
const runText = (r) =>
  !r ? 'Not run yet' : r.s === 'error' ? `${r.msg || 'Error'}${r.line ? ` · line ${r.line}` : ''}` : r.checks ? `${r.checks} checks passed` : 'Ran without errors';

/** The code on a tile, with the line the error was on marked. */
function tileCode(content, mark) {
  const pre = h('pre', { class: 'watch-code' });
  if (!mark) {
    pre.textContent = content ?? '';
    return pre;
  }
  const lines = String(content ?? '').split('\n');
  pre.append(...lines.map((l, i) => (i + 1 === mark ? h('span', { class: 'err-line' }, `${l}\n`) : `${l}\n`)));
  return pre;
}

export function watchView({ backend, page, classId, workspaceUrl }) {
  const err = errorBox();
  const title = h('h2', {}, '👀 Watch the class');
  const grid = h('div', { class: 'watch-grid' }, h('p', { class: 'muted' }, 'Loading…'));
  const summary = h('div', { class: 'watch-summary', role: 'status' });
  const onlyOnline = h('input', { type: 'checkbox' });
  const show = h('select', { 'aria-label': 'Show' }, h('option', { value: 'all' }, 'Everyone'), h('option', { value: 'error' }, '❌ Only errors'), h('option', { value: 'help' }, '✋ Hands up and errors'), h('option', { value: 'pass' }, '✅ Only passing'));
  const sort = h('select', { 'aria-label': 'Sort' }, h('option', { value: 'name' }, 'Sort by name'), h('option', { value: 'status' }, 'Errors first'), h('option', { value: 'recent' }, 'Most recent change first'), h('option', { value: 'idle' }, 'Longest without a change first'));
  const size = h('select', { 'aria-label': 'Tile size' }, h('option', { value: 'm' }, 'Medium tiles'), h('option', { value: 's' }, 'Small tiles'), h('option', { value: 'l' }, 'Large tiles'));
  let rows = [];
  let presence = { online: new Set(), hands: new Set(), runs: new Map() };
  const draw = () => {
    grid.className = `watch-grid size-${size.value}`;
    const runOf = (r) => presence.runs?.get(r.workspaceId) || null;
    const bad = (r) => ['error', 'fail'].includes(runOf(r)?.s);
    // the room at a glance
    const count = (fn) => rows.filter(fn).length;
    summary.replaceChildren(
      h('span', { class: 'chip st-error' }, `❌ ${count(bad)} error${count(bad) === 1 ? '' : 's'}`),
      h('span', { class: 'chip st-pass' }, `✅ ${count((r) => runOf(r)?.s === 'pass')} passing`),
      h('span', { class: 'chip st-some' }, `🟨 ${count((r) => runOf(r)?.s === 'some')} some passing`),
      h('span', { class: 'chip st-ok' }, `▶ ${count((r) => runOf(r)?.s === 'ok')} ran OK`),
      h('span', { class: 'chip' }, `⬜ ${count((r) => !runOf(r))} not run`),
      h('span', { class: 'chip' }, `✋ ${count((r) => presence.hands.has(r.workspaceId))}`),
    );
    let list = rows.filter((r) => !onlyOnline.checked || presence.online.has(r.workspaceId));
    if (show.value === 'error') list = list.filter(bad);
    if (show.value === 'help') list = list.filter((r) => bad(r) || presence.hands.has(r.workspaceId));
    if (show.value === 'pass') list = list.filter((r) => runOf(r)?.s === 'pass');
    const t = (r) => (r.updatedAt ? new Date(r.updatedAt).getTime() : 0);
    const rank = (r) => (presence.hands.has(r.workspaceId) ? 0 : bad(r) ? 1 : runOf(r)?.s === 'some' ? 2 : !runOf(r) ? 3 : 4);
    if (sort.value === 'recent') list = [...list].sort((a, b) => t(b) - t(a));
    if (sort.value === 'idle') list = [...list].sort((a, b) => t(a) - t(b));
    if (sort.value === 'status') list = [...list].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
    grid.replaceChildren(
      ...(list.length
        ? list.map((r) => {
            const online = presence.online.has(r.workspaceId);
            const idle = online && r.updatedAt && Date.now() - new Date(r.updatedAt) > 5 * 60_000;
            const run = runOf(r);
            const [cls, icon] = RUN_LOOK[run?.s] || ['st-none', '⬜'];
            const mark = run?.s === 'error' && run.line && (!run.file || run.file === r.path) ? run.line : null;
            return h(
              'div',
              { class: `watch-tile ${cls}` + (online ? ' online' : '') + (presence.hands.has(r.workspaceId) ? ' hand' : '') + (idle ? ' idle' : '') },
              h(
                'div',
                { class: 'watch-head' },
                h('span', { class: 'dot', title: online ? 'Workspace open' : 'Not in their workspace' }),
                h('a', { href: workspaceUrl(r.workspaceId), target: '_blank', rel: 'noopener', title: `Open ${r.name}'s workspace` }, h('strong', {}, r.name)),
                presence.hands.has(r.workspaceId) ? h('span', { title: 'Hand raised' }, '✋') : '',
                h('span', { class: 'muted small' }, ago(r.updatedAt)),
                h('a', { class: 'btn small replay-btn', href: `#/replay/${classId}/${r.workspaceId}`, title: `Replay how ${r.name} wrote their code`, 'data-feature': 'history' }, '🕘'),
              ),
              h('div', { class: 'muted small watch-path' }, r.path || 'No files yet', idle ? ' · no changes for 5+ min' : ''),
              h('a', { class: 'watch-code-link', href: workspaceUrl(r.workspaceId), target: '_blank', rel: 'noopener', tabindex: '-1', 'aria-hidden': 'true' }, tileCode(r.content, mark)),
              h('div', { class: 'watch-status', title: run ? `${runText(run)} (${ago(new Date(run.at).toISOString())})` : 'They have not run their code since you opened this page' }, `${icon} ${runText(run)}`),
            );
          })
        : [h('p', { class: 'muted' }, show.value !== 'all' ? 'Nobody matches right now.' : onlyOnline.checked ? 'Nobody has their workspace open right now.' : 'No students in this class yet.')]),
    );
  };
  const load = async () => {
    rows = await backend.classSnapshot(classId);
    draw();
  };
  backend
    .getRoster(classId)
    .then((r) => (title.textContent = `👀 ${r.class.name} · Watch the class`))
    .catch(() => {});
  load().catch((e) => showError(err, e));
  onlyOnline.onchange = show.onchange = sort.onchange = size.onchange = draw;
  watchPresence(backend, classId, grid, (p) => ((presence = p), draw()));
  const timer = setInterval(() => (grid.isConnected ? !document.hidden && load().catch(() => {}) : clearInterval(timer)), 5000);
  const tick = setInterval(() => (grid.isConnected ? draw() : clearInterval(tick)), 15000);
  return page(
    h('p', {}, h('a', { href: `#/class/${classId}` }, '← Back to the class')),
    h('div', { class: 'row spread' }, title, h('div', { class: 'row' }, h('label', { class: 'inline small' }, onlyOnline, ' Only students online'), show, sort, size)),
    summary,
    h('p', { class: 'muted small' }, 'Each tile shows the file the student changed most recently, live. Red: their last run stopped with an error (the line is marked). Green: their checks pass. Yellow: some checks pass. 🕘 replays how they wrote it.'),
    err,
    grid,
  );
}

// ---------------------------------------------------------- similarity check --

const KEYWORDS = new Set(
  'and as assert async await break class const continue def del elif else except false finally for from function global if import in is lambda let new none nonlocal not null or pass print raise return self this true try var while with yield input int str float len range list dict set'.split(' '),
);

/** Turn code into tokens with comments removed and names replaced, so renaming variables doesn't hide copying. */
export function tokens(code) {
  const out = [];
  const src = code
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/(^|[^:"'])(#|\/\/).*$/gm, '$1');
  const re = /"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|[A-Za-z_]\w*|\d+(?:\.\d+)?|==|!=|<=|>=|[^\s\w]/g;
  for (const m of src.matchAll(re)) {
    const t = m[0];
    if (/^["']/.test(t)) out.push('S');
    else if (/^\d/.test(t)) out.push('N');
    else if (/^[A-Za-z_]/.test(t)) out.push(KEYWORDS.has(t.toLowerCase()) ? t.toLowerCase() : 'V');
    else out.push(t);
  }
  return out;
}

const grams = (toks, n = 5) => {
  const s = new Set();
  for (let i = 0; i + n <= toks.length; i++) s.add(toks.slice(i, i + n).join(' '));
  return s;
};

/** How alike two programs are (0–1), ignoring anything that was in the starter code. */
export function similarity(a, b, starter = new Set()) {
  const allA = grams(tokens(a));
  const allB = grams(tokens(b));
  const A = new Set([...allA].filter((g) => !starter.has(g)));
  const B = new Set([...allB].filter((g) => !starter.has(g)));
  if (allA.size < 8 || allB.size < 8 || A.size < 4 || B.size < 4) return null; // too little (new) code to judge
  let both = 0;
  for (const g of A) if (B.has(g)) both++;
  return both / (A.size + B.size - both);
}

const codeText = (files) =>
  (files || [])
    .filter((f) => !f.path.endsWith('/') && !String(f.content || '').startsWith('data:'))
    .sort((x, y) => x.path.localeCompare(y.path))
    .map((f) => f.content || '')
    .join('\n');

export function similarityView({ backend, page, classId, assignmentId }) {
  const err = errorBox();
  const pick = h('select', { 'aria-label': 'Assignment' }, h('option', { value: '' }, 'Choose an assignment…'));
  const limit = h('input', { type: 'range', min: 40, max: 95, step: 5, value: 60, 'aria-label': 'How alike' });
  const limitLabel = h('span', { class: 'small' }, '60%');
  const body = h('div', {});
  let pairs = [];
  let checked = 0;
  const draw = () => {
    limitLabel.textContent = `${limit.value}%`;
    const shown = pairs.filter((p) => p.score * 100 >= Number(limit.value));
    body.replaceChildren(
      h('p', { class: 'muted' }, `${checked} handed-in pieces of work compared. ${shown.length ? `${shown.length} pair${shown.length === 1 ? '' : 's'} at ${limit.value}% alike or more:` : `No pairs are ${limit.value}% alike or more.`}`),
      ...shown.map((p) => {
        const open = h('div', { class: 'similar-code', hidden: true }, h('div', {}, h('strong', {}, p.a.name), h('pre', {}, p.a.text)), h('div', {}, h('strong', {}, p.b.name), h('pre', {}, p.b.text)));
        return h(
          'div',
          { class: 'card similar-pair' },
          h(
            'div',
            { class: 'row spread' },
            h('div', {}, h('strong', {}, `${p.a.name} & ${p.b.name}`), ' ', h('span', { class: 'pill ' + (p.score >= 0.85 ? 'bad' : 'warn') }, `${Math.round(p.score * 100)}% alike`)),
            h('button', { class: 'btn small', type: 'button', onclick: (ev) => ((open.hidden = !open.hidden), (ev.target.textContent = open.hidden ? 'Compare side by side' : 'Hide code')) }, 'Compare side by side'),
          ),
          open,
        );
      }),
    );
  };
  const run = async (id) => {
    err.hidden = true;
    pairs = [];
    checked = 0;
    if (!id) return body.replaceChildren();
    body.replaceChildren(h('p', { class: 'muted' }, 'Comparing…'));
    const [gb, a] = await Promise.all([backend.gradebook(classId), backend.getAssignment(id)]);
    const starter = grams(tokens(codeText(a.starter)));
    const handed = gb.submissions.filter((s) => s.assignmentId === id && s.status !== 'working');
    const subs = (
      await Promise.all(
        handed.map(async (s) => {
          const full = await backend.getSubmission(id, s.studentId);
          const name = gb.students.find((x) => x.studentId === s.studentId)?.displayName || 'Student';
          return full && { name, text: codeText(full.files) };
        }),
      )
    ).filter(Boolean);
    checked = subs.length;
    for (let i = 0; i < subs.length; i++)
      for (let j = i + 1; j < subs.length; j++) {
        const score = similarity(subs[i].text, subs[j].text, starter);
        if (score != null) pairs.push({ a: subs[i], b: subs[j], score });
      }
    pairs.sort((x, y) => y.score - x.score);
    draw();
  };
  backend
    .listAssignments(classId)
    .then((list) => {
      for (const a of list.filter((x) => x.kind !== 'quiz')) pick.append(h('option', { value: a.id }, `${a.title} (${a.turnedIn ?? 0} handed in)`));
      if (assignmentId) pick.value = assignmentId;
      if (pick.value) run(pick.value).catch((e) => showError(err, e));
    })
    .catch((e) => showError(err, e));
  pick.onchange = () => {
    history.replaceState(null, '', `#/similar/${classId}${pick.value ? `/${pick.value}` : ''}`);
    run(pick.value).catch((e) => showError(err, e));
  };
  limit.oninput = draw;
  return page(
    h('p', {}, h('a', { href: `#/class/${classId}` }, '← Back to the class')),
    h('h2', {}, '🔍 Check for copied work'),
    h(
      'div',
      { class: 'card' },
      h('p', {}, 'Compares the code students handed in for one assignment and lists pairs that look very alike. Renamed variables and changed comments are ignored, and so is any code that was in the starter files.'),
      h('p', { class: 'muted small' }, "A high match is a reason to talk to the students, not proof: short exercises often have only one good answer."),
      h('div', { class: 'row' }, pick, h('label', { class: 'inline small' }, 'Show pairs at least ', limit, limitLabel, ' alike')),
    ),
    err,
    body,
  );
}

// ------------------------------------------------------------- seating plan --

export function seatingView({ backend, page, classId, workspaceUrl }) {
  const err = errorBox();
  const title = h('h2', {}, '🪑 Seating plan');
  const saved = h('span', { class: 'muted small' });
  const cols = h('input', { type: 'number', min: 1, max: 12, class: 'pts', 'aria-label': 'Columns' });
  const rowsIn = h('input', { type: 'number', min: 1, max: 12, class: 'pts', 'aria-label': 'Rows' });
  const room = h('div', { class: 'seat-room' });
  const tray = h('div', { class: 'seat-tray' });
  let students = [];
  let plan = { cols: 6, rows: 5, layout: {} };
  let presence = { online: new Set(), hands: new Set() };
  let picked = null; // tap a name, then tap a seat (works on touch screens too)
  const dirty = () => (saved.textContent = 'Not saved yet');
  const at = (x, y) => Object.keys(plan.layout).find((id) => plan.layout[id].x === x && plan.layout[id].y === y);
  const place = (id, x, y) => {
    const other = at(x, y);
    const from = plan.layout[id];
    if (other && other !== id) {
      if (from) plan.layout[other] = { ...from };
      else delete plan.layout[other];
    }
    plan.layout[id] = { x, y };
    picked = null;
    dirty();
    draw();
  };
  const unseat = (id) => {
    delete plan.layout[id];
    picked = null;
    dirty();
    draw();
  };
  const tile = (s) => {
    const ws = s.workspaceId;
    return h(
      'div',
      {
        class: 'seat-student' + (presence.online.has(ws) ? ' online' : '') + (presence.hands.has(ws) ? ' hand' : '') + (picked === s.id ? ' picked' : ''),
        draggable: 'true',
        tabindex: 0,
        title: `${s.name}: drag to a seat, or click then click a seat. Double-click to open their workspace.`,
        ondragstart: (ev) => ev.dataTransfer.setData('text/plain', s.id),
        onclick: (ev) => {
          ev.stopPropagation();
          picked = picked === s.id ? null : s.id;
          draw();
        },
        ondblclick: () => window.open(workspaceUrl(ws), '_blank', 'noopener'),
      },
      h('span', { class: 'dot' }),
      firstName(s.name),
      presence.hands.has(ws) ? ' ✋' : '',
    );
  };
  const draw = () => {
    plan.cols = Math.min(12, Math.max(1, Number(cols.value) || plan.cols));
    plan.rows = Math.min(12, Math.max(1, Number(rowsIn.value) || plan.rows));
    for (const id of Object.keys(plan.layout)) {
      const p = plan.layout[id];
      if (!students.some((s) => s.id === id) || p.x >= plan.cols || p.y >= plan.rows) delete plan.layout[id];
    }
    room.style.gridTemplateColumns = `repeat(${plan.cols}, minmax(70px, 1fr))`;
    const cells = [];
    for (let y = 0; y < plan.rows; y++)
      for (let x = 0; x < plan.cols; x++) {
        const id = at(x, y);
        const s = id && students.find((st) => st.id === id);
        cells.push(
          h(
            'div',
            {
              class: 'seat' + (s ? ' taken' : ''),
              ondragover: (ev) => ev.preventDefault(),
              ondrop: (ev) => {
                ev.preventDefault();
                const sid = ev.dataTransfer.getData('text/plain');
                if (students.some((st) => st.id === sid)) place(sid, x, y);
              },
              onclick: () => picked && place(picked, x, y),
            },
            s ? tile(s) : '',
          ),
        );
      }
    room.replaceChildren(...cells);
    const free = students.filter((s) => !plan.layout[s.id]);
    tray.replaceChildren(
      h('strong', { class: 'small' }, free.length ? `Not seated (${free.length})` : 'Everyone has a seat ✓'),
      ...free.map(tile),
    );
  };
  tray.ondragover = (ev) => ev.preventDefault();
  tray.ondrop = (ev) => {
    ev.preventDefault();
    unseat(ev.dataTransfer.getData('text/plain'));
  };
  tray.onclick = () => picked && plan.layout[picked] && unseat(picked);
  cols.oninput = rowsIn.oninput = () => (dirty(), draw());
  const save = async () => {
    err.hidden = true;
    try {
      await backend.saveSeating(classId, plan);
      saved.textContent = 'Saved ✓';
    } catch (e) {
      showError(err, e);
    }
  };
  const shuffle = () => {
    const seats = [];
    for (let y = 0; y < plan.rows; y++) for (let x = 0; x < plan.cols; x++) seats.push({ x, y });
    const mixed = [...students].sort(() => Math.random() - 0.5);
    if (mixed.length > seats.length) return showError(err, new Error(`There are ${mixed.length} students but only ${seats.length} seats. Add rows or columns first.`));
    plan.layout = {};
    mixed.forEach((s, i) => (plan.layout[s.id] = seats[i]));
    dirty();
    draw();
  };
  Promise.all([backend.getRoster(classId), backend.getSeating(classId)])
    .then(([r, seating]) => {
      title.textContent = `🪑 ${r.class.name} · Seating plan`;
      students = r.students.map((s) => ({ id: s.studentId, name: s.displayName, workspaceId: s.workspaceId }));
      plan = { cols: seating.cols, rows: seating.rows, layout: { ...seating.layout } };
      cols.value = plan.cols;
      rowsIn.value = plan.rows;
      draw();
    })
    .catch((e) => showError(err, e));
  watchPresence(backend, classId, room, (p) => ((presence = p), draw()));
  return page(
    h('p', { class: 'no-print' }, h('a', { href: `#/class/${classId}` }, '← Back to the class')),
    title,
    h(
      'div',
      { class: 'card no-print' },
      h('p', { class: 'muted small' }, 'Drag names onto seats (or click a name, then a seat). Green = workspace open, ✋ = hand raised. Double-click a name to open their workspace.'),
      h(
        'div',
        { class: 'row' },
        h('label', { class: 'inline small' }, 'Columns ', cols),
        h('label', { class: 'inline small' }, 'Rows ', rowsIn),
        h('button', { class: 'btn small', type: 'button', onclick: shuffle }, '🎲 Seat everyone at random'),
        h('button', { class: 'btn small', type: 'button', onclick: () => ((plan.layout = {}), dirty(), draw()) }, 'Clear'),
        h('button', { class: 'btn small', type: 'button', onclick: () => print() }, '🖨 Print'),
        h('button', { class: 'btn primary small', type: 'button', onclick: save }, 'Save plan'),
        saved,
      ),
    ),
    err,
    h('div', { class: 'seat-front' }, 'Front of the room (board)'),
    room,
    tray,
  );
}

// ----------------------------------------------------- name picker & groups --

export async function openPicker({ backend, classId }) {
  const overlay = h('div', { class: 'overlay light' });
  const card = h('div', { class: 'card picker-dialog', role: 'dialog', 'aria-label': 'Pick a name or make groups' }, h('p', { class: 'muted' }, 'Loading…'));
  overlay.append(card);
  document.body.append(overlay);
  const close = () => overlay.remove();
  overlay.addEventListener('click', (e) => e.target === overlay && close());
  let names;
  let marks = {}; // name -> average % (for groups by ability)
  try {
    names = (await backend.getRoster(classId)).students.map((s) => s.displayName);
    const gb = await backend.gradebook(classId).catch(() => null);
    if (gb)
      for (const st of gb.students) {
        const pcts = gb.assignments
          .map((a) => gb.submissions.find((x) => x.assignmentId === a.id && x.studentId === st.studentId && x.score != null))
          .filter(Boolean)
          .map((x) => (Number(x.score) / Math.max(1, Number(gb.assignments.find((a) => a.id === x.assignmentId).points) || 1)) * 100);
        if (pcts.length) marks[st.displayName] = pcts.reduce((a, b) => a + b, 0) / pcts.length;
      }
  } catch (e) {
    card.replaceChildren(h('p', { class: 'error' }, e.message), h('button', { class: 'btn', onclick: close }, 'Close'));
    return;
  }
  const key = `classcode_picked_${classId}`;
  let used = [];
  try {
    used = JSON.parse(sessionStorage.getItem(key)) || [];
  } catch {}
  const big = h('div', { class: 'picker-name', 'aria-live': 'polite' }, names.length ? '?' : 'No students yet');
  const noRepeat = h('input', { type: 'checkbox', checked: true });
  const left = h('span', { class: 'muted small' });
  const showLeft = () => (left.textContent = noRepeat.checked ? `${names.filter((n) => !used.includes(n)).length} of ${names.length} not picked yet` : '');
  const pickBtn = h('button', { class: 'btn primary', type: 'button', disabled: !names.length }, '🎲 Pick a name');
  pickBtn.onclick = () => {
    let pool = noRepeat.checked ? names.filter((n) => !used.includes(n)) : names;
    if (!pool.length) {
      used = [];
      pool = names;
    }
    const winner = pool[Math.floor(Math.random() * pool.length)];
    pickBtn.disabled = true;
    big.classList.remove('done');
    let i = 0;
    const spin = setInterval(() => {
      big.textContent = names[i++ % names.length];
      if (i > 18) {
        clearInterval(spin);
        big.textContent = winner;
        big.classList.add('done');
        used.push(winner);
        try {
          sessionStorage.setItem(key, JSON.stringify(used));
        } catch {}
        pickBtn.disabled = false;
        showLeft();
      }
    }, 60);
  };
  noRepeat.onchange = showLeft;
  showLeft();

  const size = h('input', { type: 'number', min: 2, max: 10, value: 3, class: 'pts', 'aria-label': 'Students in each group' });
  const groupsOut = h('div', { class: 'picker-groups' });
  const copied = h('span', { class: 'muted small' });
  let groups = [];
  const mode = h('select', { 'aria-label': 'How to make the groups' }, h('option', { value: 'random' }, 'Random'), h('option', { value: 'mixed' }, 'Mixed ability (from marks)'), h('option', { value: 'similar' }, 'Similar ability (from marks)'));
  const apartKey = `classcode_apart_${classId}`;
  const apart = h('textarea', { rows: 2, placeholder: 'Keep apart, one pair a line, e.g. Alex Kim + Ben Lee', class: 'small' });
  try {
    apart.value = localStorage.getItem(apartKey) || '';
  } catch {}
  const makeGroups = () => {
    const n = Math.max(2, Math.min(10, Number(size.value) || 3));
    try {
      localStorage.setItem(apartKey, apart.value);
    } catch {}
    const score = (x) => marks[x] ?? 50;
    const shuffled = [...names].sort(() => Math.random() - 0.5);
    const count = Math.max(1, Math.round(shuffled.length / n));
    groups = Array.from({ length: count }, () => []);
    if (mode.value === 'random') shuffled.forEach((name, i) => groups[i % count].push(name));
    else {
      const ranked = shuffled.sort((a, b) => score(b) - score(a));
      if (mode.value === 'similar') ranked.forEach((name, i) => groups[Math.min(count - 1, Math.floor((i * count) / ranked.length))].push(name));
      else ranked.forEach((name, i) => { const r = Math.floor(i / count); const k = i % count; groups[r % 2 ? count - 1 - k : k].push(name); }); // snake: each group gets high, middle and low
    }
    // keep-apart pairs: swap one of them with someone in another group
    const pairs = apart.value.split('\n').map((l) => l.split('+').map((x) => x.trim())).filter((x) => x.length === 2 && x[0] && x[1]);
    for (let pass = 0; pass < 3; pass++)
      for (const [a, b] of pairs) {
        const g = groups.find((x) => x.includes(a) && x.includes(b));
        if (!g) continue;
        let best = null;
        for (const other of groups) {
          if (other === g) continue;
          for (const c of other) {
            const clash = (who, grp, gone) => pairs.some(([x, y]) => (x === who && y !== gone && grp.includes(y)) || (y === who && x !== gone && grp.includes(x)));
            if (clash(b, other, c) || clash(c, g, b)) continue;
            const d = Math.abs(score(c) - score(b));
            if (!best || d < best.d) best = { other, c, d };
          }
        }
        if (best) {
          g[g.indexOf(b)] = best.c;
          best.other[best.other.indexOf(best.c)] = b;
        }
      }
    copied.textContent = '';
    groupsOut.replaceChildren(...groups.map((g, i) => h('div', { class: 'picker-group' }, h('strong', {}, `Group ${i + 1}`), h('ul', {}, g.map((x) => h('li', {}, x))))));
  };
  card.replaceChildren(
    h('div', { class: 'row spread' }, h('h3', {}, '🎲 Pick a name'), h('button', { class: 'btn small', type: 'button', onclick: close, 'aria-label': 'Close' }, '✕')),
    big,
    h('div', { class: 'row' }, pickBtn, h('label', { class: 'inline small' }, noRepeat, " Don't pick the same student twice"), left),
    h('hr'),
    h('h3', {}, '👥 Make groups'),
    h(
      'div',
      { class: 'row' },
      h('label', { class: 'inline small' }, 'About ', size, ' students in each group'),
      mode,
      h('button', { class: 'btn', type: 'button', disabled: names.length < 2, onclick: makeGroups }, 'Make groups'),
      h(
        'button',
        {
          class: 'btn small',
          type: 'button',
          onclick: () => groups.length && navigator.clipboard?.writeText(groups.map((g, i) => `Group ${i + 1}: ${g.join(', ')}`).join('\n')).then(() => (copied.textContent = 'Copied ✓')),
        },
        'Copy',
      ),
      copied,
    ),
    h('details', { class: 'small' }, h('summary', {}, '🚫 Students to keep apart'), apart, h('p', { class: 'muted small' }, 'Kept on this computer only.')),
    groupsOut,
  );
}

// ------------------------------------------------------------ search code --

/** 🔎 Search every student's files in a class. */
export function codeSearchView({ backend, page, classId, workspaceUrl }) {
  const err = errorBox();
  const q = h('input', { type: 'search', placeholder: 'e.g. input(  or  while True', 'aria-label': 'Text to find', maxlength: 100 });
  const caseBox = h('input', { type: 'checkbox' });
  const out = h('div', { class: 'search-out' });
  const heading = h('h2', {}, '🔎 Search code');
  backend.getRoster(classId).then((r) => (heading.textContent = `🔎 ${r.class.name} · Search code`)).catch(() => {});
  const mark = (text, needle) => {
    const i = caseBox.checked ? text.indexOf(needle) : text.toLowerCase().indexOf(needle.toLowerCase());
    return i < 0 ? text : [text.slice(0, i), h('mark', {}, text.slice(i, i + needle.length)), text.slice(i + needle.length)];
  };
  const run = async (e) => {
    e?.preventDefault();
    err.hidden = true;
    out.replaceChildren(h('p', { class: 'muted' }, 'Searching…'));
    try {
      const needle = q.value;
      const rows = await backend.classCodeSearch(classId, needle, caseBox.checked);
      if (!rows.length) return out.replaceChildren(h('p', { class: 'muted' }, `Nobody's code has "${needle}".`));
      const by = new Map();
      for (const r of rows) (by.get(r.workspaceId) || by.set(r.workspaceId, { name: r.name, rows: [] }).get(r.workspaceId)).rows.push(r);
      out.replaceChildren(
        h('p', { class: 'muted small' }, `${rows.length}${rows.length >= 500 ? '+' : ''} line${rows.length === 1 ? '' : 's'} in ${by.size} student${by.size === 1 ? "'s" : "s'"} code.`),
        ...[...by].map(([ws, g]) =>
          h(
            'div',
            { class: 'card search-hit' },
            h('div', { class: 'row spread' }, h('strong', {}, g.name), h('a', { class: 'btn small', href: workspaceUrl(ws), target: '_blank' }, 'Open workspace ↗')),
            h('table', { class: 'search-lines' }, g.rows.map((r) => h('tr', {}, h('td', { class: 'muted small' }, r.path), h('td', { class: 'muted small num' }, String(r.line)), h('td', {}, h('code', {}, mark(r.text, needle)))))),
          ),
        ),
      );
    } catch (x) {
      out.replaceChildren();
      showError(err, x);
    }
  };
  setTimeout(() => q.focus(), 50);
  return page(
    h('p', {}, h('a', { href: `#/class/${classId}` }, '← Back to the class')),
    heading,
    h('form', { class: 'row search-form', onsubmit: run }, q, h('label', { class: 'inline small' }, caseBox, ' Match capitals'), h('button', { class: 'btn primary', type: 'submit' }, 'Search')),
    h('p', { class: 'muted small' }, "Finds the text in every student's files in this class (not pictures). Handy for: who used a while loop, who still has the starter's TODO, who imported a library."),
    err,
    out,
  );
}

// -------------------------------------------------------------- push file --

/** 📤 Put a file into every student's workspace, now. */
function pushFileDialog({ backend, classId, channel }) {
  const dlg = h('dialog', { class: 'push-dialog' });
  const close = () => (dlg.close(), dlg.remove());
  const path = h('input', { placeholder: 'e.g. data.txt or lesson3/main.py', maxlength: 200, 'aria-label': 'File name' });
  const text = h('textarea', { rows: 8, class: 'mono', placeholder: 'What goes in the file', 'aria-label': 'File contents' });
  const starter = h('select', { 'aria-label': 'Starter file' }, h('option', { value: '' }, 'Or pick one of your starter files…'));
  const upload = h('input', { type: 'file', 'aria-label': 'Upload a file' });
  const replace = h('input', { type: 'checkbox' });
  const msg = h('p', { class: 'small', role: 'status' });
  let starters = [];
  backend
    .listStarterFiles(classId)
    .then((list) => {
      starters = list || [];
      starter.append(...starters.filter((f) => !f.path.endsWith('/')).map((f) => h('option', { value: f.path }, f.path)));
    })
    .catch(() => {});
  starter.onchange = () => {
    const f = starters.find((x) => x.path === starter.value);
    if (f) (path.value = f.path), (text.value = f.content.startsWith('data:') ? '' : f.content), (text.dataset.data = f.content.startsWith('data:') ? f.content : '');
  };
  upload.onchange = () => {
    const f = upload.files[0];
    if (!f) return;
    if (f.size > 3_000_000) return (msg.className = 'error small'), (msg.textContent = 'That file is too big (about 3 MB at most).');
    const r = new FileReader();
    const isText = /^text\/|json|javascript|xml|csv/.test(f.type) || /\.(py|js|mjs|html?|css|txt|csv|json|md|lua|java|c|cpp|h)$/i.test(f.name);
    r.onload = () => {
      path.value ||= f.name;
      if (isText) (text.value = r.result), (text.dataset.data = '');
      else (text.value = ''), (text.dataset.data = r.result), (text.placeholder = `📎 ${f.name} (a picture or other file) is ready to send`);
    };
    isText ? r.readAsText(f) : r.readAsDataURL(f);
  };
  const send = h(
    'button',
    {
      class: 'btn primary',
      type: 'button',
      onclick: async () => {
        msg.className = 'small';
        const p = path.value.trim().replace(/^\/+/, '');
        if (!p) return (msg.className = 'error small'), (msg.textContent = 'Give the file a name.');
        send.disabled = true;
        try {
          const r = await backend.pushFileToClass(classId, p, text.dataset.data || text.value, replace.checked);
          channel?.send('pushed-file', { path: p });
          msg.className = 'ok-line small';
          msg.textContent = `✓ Sent ${p}: added for ${r.added} student${r.added === 1 ? '' : 's'}${r.replaced ? `, replaced for ${r.replaced}` : ''}${r.kept ? `. ${r.kept} already had a file with that name, so theirs was kept` : ''}. Students with ClassCode open get it straight away.`;
        } catch (e) {
          msg.className = 'error small';
          msg.textContent = e.message;
        }
        send.disabled = false;
      },
    },
    '📤 Send to everyone',
  );
  dlg.append(
    h('h3', {}, "📤 Send a file to everyone"),
    h('p', { class: 'muted small' }, "Puts the file into every student's workspace in this class, right now: a data file, a new task, or a fixed version of the starter code."),
    h('label', {}, 'File name', path),
    h('label', {}, 'Contents', text),
    h('div', { class: 'row' }, starter, h('label', { class: 'inline small' }, 'or upload ', upload)),
    h('label', { class: 'check small' }, replace, ' Replace it for students who already have this file (their old version stays in 🕘 Code history)'),
    msg,
    h('div', { class: 'row' }, send, h('button', { class: 'btn', type: 'button', onclick: close }, 'Close')),
  );
  document.body.append(dlg);
  dlg.showModal();
  path.focus();
}
