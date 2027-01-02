// ⌚ classcode.net/watch: ClassCode at a glance on an Apple Watch. The full site is unchanged.
//
// A watch opens web pages from a link (Messages, Mail) or by asking Siri; it has no Safari app.
// Its web view has no service workers, web fonts or video, and typing is slow, so this page
// is plain text and big buttons. Everything here uses the same backend calls as the class page:
// nothing new is stored, and the database's own rules decide who sees what.
//
// Teachers: timer, lock screens, hands up and help requests, who is here, work to mark, pick a name.
// Students: work to do, marks back, teacher's replies, the class message, the next lesson.

import { backend, demoMode, tryDemo, exitTryDemo } from './backend.js';
import { GOOGLE_SIGN_IN } from '../config.js';
import { CONSENT, clock, dueText, lessonText, liveNow, myWork, nextLesson, on, pickName, toMark, whoIsHere } from './watch-kit.js';

const root = document.getElementById('watch');
let me = null;
let classes = [];
let stop = () => {}; // ends the open screen's timers
let live = null; // the open class's live channel

function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v == null) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c);
  return el;
}
const isStaff = () => ['teacher', 'admin', 'owner'].includes(me?.role);
const firstName = (n = '') => (/^(mr|mrs|ms|miss|dr|kru|khun)\.?\s/i.test(n) ? n : n.split(' ')[0]); // "Ms Lee" stays whole
const quiet = (p, other) => Promise.resolve(p).catch(() => other);
const link = (id, part = '') => `#/class/${id}${part && '/' + part}`;
const show = (...kids) => root.replaceChildren(...kids.flat().filter(Boolean));
const back = (href, title) => h('header', {}, h('a', { class: 'back', href, 'aria-label': 'Back' }, '‹'), h('h1', {}, title));
const row = (href, icon, text, n, cls = '') => h('a', { class: `row ${cls}`, href }, h('span', { class: 'i', 'aria-hidden': 'true' }, icon), h('span', { class: 't' }, text), n != null && n !== '' && h('b', {}, String(n)), h('span', { class: 'go', 'aria-hidden': 'true' }, '›'));
const note = (text, cls = '') => h('p', { class: `note ${cls}` }, text);
const wait = () => h('p', { class: 'note', role: 'status' }, 'Loading…');
const plain = (e) => (/can't reach the classcode server/i.test(e?.message) ? 'No connection to ClassCode. Check the internet and try again.' : e?.message || String(e));
const oops = (e, again) => h('div', {}, h('p', { class: 'note bad', role: 'alert' }, plain(e)), h('button', { onclick: again }, '↻ Try again'));

// ------------------------------------------------------------------ sign in --

function signIn(problem = '') {
  const err = h('p', { class: 'note bad', role: 'alert', hidden: !problem }, problem);
  const fail = (e) => ((err.textContent = plain(e)), (err.hidden = false));
  const go = h('button', { class: 'main', type: 'submit' }, 'Sign in');
  const form = h(
    'form',
    {
      onsubmit: async (ev) => {
        ev.preventDefault();
        err.hidden = true;
        go.disabled = true;
        try {
          me = await backend.signIn(Object.fromEntries(new FormData(form).entries()));
          if (!me) throw new Error('Your account has no profile yet. Ask your teacher.');
          await start();
        } catch (e) {
          fail(e);
          go.disabled = false;
        }
      },
    },
    h('input', { name: 'email', type: 'text', inputmode: 'email', required: true, autocomplete: 'username', autocapitalize: 'none', placeholder: 'Email', 'aria-label': 'Your ClassCode email' }),
    h('input', { name: 'password', type: 'password', required: true, autocomplete: 'current-password', placeholder: 'Password', 'aria-label': 'Your ClassCode password' }),
    go,
  );
  show(
    h('div', { class: 'hello' }, h('img', { src: 'favicon.png', alt: '', width: 40, height: 40 }), h('h1', {}, 'ClassCode')),
    err,
    form,
    GOOGLE_SIGN_IN && !demoMode && h('button', { type: 'button', onclick: () => backend.signInWith('google').catch(fail) }, 'Continue with Google'),
    !tryDemo && h('button', { type: 'button', onclick: () => location.assign('watch.html?demo=1') }, '▶ Try the demo'),
  );
}

/** What has to happen on a bigger screen first, or null. The same checks as the full site. */
async function blocked() {
  if (me.guestUntil && Date.parse(me.guestUntil) < Date.now()) return 'Your guest trial has ended.';
  if (me.mustChangePassword) return 'Choose your own password on a phone or computer first.';
  if (tryDemo) return null;
  const c = await backend.myConsent();
  if (c && c.version >= CONSENT) return null;
  let needed = me.role === 'owner';
  if (me.role === 'student') needed = !classes.length || classes.some((x) => on(x.features, 'consent'));
  else if (!needed) needed = on(me.orgId ? (await quiet(backend.getOrg(me.orgId), null))?.features : null, 'consent');
  return needed ? 'Read and accept the privacy notice on a phone or computer first. You only do it once.' : null;
}

async function start() {
  show(wait());
  classes = (await backend.listClasses()).filter((c) => !c.archivedAt);
  const why = await blocked();
  if (why) return show(h('div', { class: 'hello' }, h('h1', {}, 'Almost there')), note(why), foot());
  route();
}

const foot = () =>
  h(
    'footer',
    {},
    h('a', { href: `index.html?full=1${tryDemo ? '&demo=1' : ''}` }, 'Full site'),
    h('button', { class: 'plain', onclick: async () => (await quiet(backend.signOut()), (me = null), tryDemo ? exitTryDemo() : ((location.hash = ''), signIn())) }, tryDemo ? 'Leave demo' : 'Sign out'),
  );

// --------------------------------------------------------------------- home --

function home() {
  const hi = h('header', {}, h('h1', {}, `Hi ${firstName(me.displayName)}`), h('button', { class: 'again', 'aria-label': 'Refresh', onclick: () => start().catch((e) => show(oops(e, start))) }, '↻'));
  if (!classes.length) return show(hi, note(isStaff() ? 'No classes yet. Make one on the full site.' : 'You are not in a class yet. Join one on a phone or computer.'), foot());
  const mine = isStaff() ? classes.filter((c) => c.mine !== false) : classes;
  const rest = classes.filter((c) => !mine.includes(c));
  const cards = mine.map((c) => {
    const sub = h('span', { class: 'sub' }, isStaff() ? `${c.studentCount} student${c.studentCount === 1 ? '' : 's'}` : c.teacherName || '');
    const card = h('a', { class: 'card', href: link(c.id) }, h('strong', {}, c.name), sub);
    return { c, card, sub };
  });
  show(hi, cards.map((x) => x.card), rest.length > 0 && h('details', {}, h('summary', {}, `All other classes (${rest.length})`), rest.map((c) => h('a', { class: 'card', href: link(c.id) }, h('strong', {}, c.name), h('span', { class: 'sub' }, c.teacherName || '')))), foot());
  // the line under the first few classes: what is waiting there
  for (const { c, card, sub } of cards.slice(0, 6)) {
    if (isStaff())
      Promise.all([on(c.features, 'help') ? quiet(backend.helpRequests(c.id, false), []) : [], on(c.features, 'assignments') ? quiet(backend.listAssignments(c.id), []) : []]).then(([help, work]) => {
        const open = help.filter((r) => r.status === 'open').length;
        const mark = toMark(work).total;
        if (open) card.classList.add('hot');
        if (open || mark) sub.textContent = [open && `🙋 ${open}`, mark && `✍️ ${mark} to mark`].filter(Boolean).join('  ');
      });
    else if (on(c.features, 'assignments'))
      quiet(backend.listAssignments(c.id), []).then((work) => {
        const { todo } = myWork(work);
        if (todo[0]?.dueAt && Date.parse(todo[0].dueAt) < Date.now()) card.classList.add('hot');
        sub.textContent = todo.length ? `📝 ${todo.length} to do · ${dueText(todo[0].dueAt)}` : '✓ All handed in';
      });
  }
}

// ---------------------------------------------------------------- live class --

/** The class's live channel, kept open while moving between that class's screens. */
function openLive(id) {
  if (live?.id === id) return live;
  closeLive();
  const channel = backend.channel(`class:${id}`);
  const l = { id, channel, states: [], known: false, draw: () => {} };
  // the watch may not manage a live connection: then hands up and "online" are simply not shown
  l.up = Promise.race([Promise.resolve(channel.ready).then(() => true, () => false), new Promise((r) => setTimeout(r, 5000, false))]);
  l.up.then((ok) => ok && live === l && channel.onPresence((states) => ((l.states = states), (l.known = true), l.draw())));
  return (live = l);
}
function closeLive() {
  quiet(live?.channel.close());
  live = null;
}
/** Tell open screens at once. Without a live connection Supabase takes the message over https instead. */
async function tell(l, event, payload) {
  await l.up;
  const r = await quiet(l.channel.send(event, payload), 'error');
  return r !== 'error' && r !== 'timed out';
}
const LATER = 'Saved. Screens already open will change when they reload.';

// ------------------------------------------------------------------ teacher --

async function teacherClass(c, part) {
  const l = openLive(c.id);
  const body = h('main', {}, wait());
  const f = c.features;
  const titles = { help: 'Help', here: 'Here today', mark: 'To mark', pick: 'Pick a name', timer: 'Timer' };
  show(back(part ? link(c.id) : '#', titles[part] || c.name), body);

  if (part === 'pick') return picker(c, body);
  if (part === 'timer') return timer(c, l, body);
  if (part === 'mark') {
    const { items } = toMark(await backend.listAssignments(c.id));
    return body.replaceChildren(...(items.length ? items.map((a) => h('div', { class: 'line' }, h('span', { class: 't' }, a.title), h('b', {}, String(a.n)))) : [note('Nothing to mark 🎉')]), items.length ? note('Mark them on the full site.') : '');
  }
  if (part === 'here') {
    const [roster, seen] = await Promise.all([backend.getRoster(c.id), backend.attendance(c.id, 1)]);
    const { here, away } = whoIsHere(roster.students, seen);
    const names = (list) => list.map((s) => h('div', { class: 'line' }, h('span', { class: 't' }, s.displayName)));
    return body.replaceChildren(h('h2', {}, `✓ Here (${here.length})`), ...names(here), h('h2', {}, `Not yet (${away.length})`), ...names(away));
  }
  if (part === 'help') return help(c, l, body);

  const err = h('p', { class: 'note bad', role: 'status', hidden: true });
  const lock = h('button', { class: 'tile' });
  const time = h('a', { class: 'tile', href: link(c.id, 'timer') });
  const rows = h('div', {});
  let state = {};
  let data = null;
  const tick = () => {
    const t = clock(state.timerEnd);
    time.replaceChildren(h('span', { class: 'i' }, '⏱'), t.left ? h('b', {}, t.text) : 'Timer');
    time.classList.toggle('on', t.left > 0);
  };
  const draw = () => {
    lock.replaceChildren(h('span', { class: 'i' }, state.locked ? '🔒' : '🔓'), state.locked ? 'Locked' : 'Lock');
    lock.classList.toggle('red', !!state.locked);
    lock.setAttribute('aria-label', state.locked ? 'Unlock screens' : 'Lock screens');
    lock.setAttribute('aria-pressed', String(!!state.locked));
    tick();
    if (!data) return;
    const now = liveNow(l.states, data.roster.students);
    const open = data.help.filter((r) => r.status === 'open').length;
    const waiting = Math.max(open, l.known ? now.hands.length : 0);
    const { here } = whoIsHere(data.roster.students, data.seen);
    const next = nextLesson(data.lessons);
    rows.replaceChildren(
      ...[
        on(f, 'help') && row(link(c.id, 'help'), '🙋', 'Help', waiting || '', waiting ? 'hot' : ''),
        on(f, 'attendance') && row(link(c.id, 'here'), '👥', 'Here', `${here.length}/${data.roster.students.length}`),
        on(f, 'assignments') && row(link(c.id, 'mark'), '✍️', 'To mark', toMark(data.work).total || ''),
        on(f, 'picker') && row(link(c.id, 'pick'), '🎲', 'Pick a name', ''),
        l.known && note(`🟢 ${now.online} online now`),
        next && on(f, 'calendar') && note(`🗓 ${lessonText(next)}`),
      ].filter(Boolean),
    );
  };
  const load = async () => {
    const [st, roster, requests, seen, work, lessons] = await Promise.all([
      backend.classState(c.id),
      backend.getRoster(c.id),
      on(f, 'help') ? quiet(backend.helpRequests(c.id, false), []) : [],
      on(f, 'attendance') ? quiet(backend.attendance(c.id, 1), []) : [],
      on(f, 'assignments') ? quiet(backend.listAssignments(c.id), []) : [],
      on(f, 'calendar') ? quiet(backend.listSessions(c.id), []) : [],
    ]);
    state = st || {};
    data = { roster, help: requests, seen, work, lessons };
    draw();
  };
  lock.onclick = async () => {
    lock.disabled = true;
    err.hidden = true;
    try {
      state = (await backend.setClassState(c.id, { locked: !state.locked })) || { ...state, locked: !state.locked };
      draw();
      if (!(await tell(l, 'state', state))) Object.assign(err, { hidden: false, textContent: LATER });
    } catch (e) {
      Object.assign(err, { hidden: false, textContent: plain(e) });
    }
    lock.disabled = false;
  };
  await load();
  l.draw = draw;
  body.replaceChildren(...[on(f, 'controls') && h('div', { class: 'tiles' }, lock, time), err, rows].filter(Boolean));
  const t1 = setInterval(tick, 1000);
  const t2 = setInterval(() => !document.hidden && load().catch(() => {}), 15000);
  return () => (clearInterval(t1), clearInterval(t2), (l.draw = () => {}));
}

async function timer(c, l, body) {
  let state = (await backend.classState(c.id)) || {};
  const big = h('p', { class: 'big', role: 'timer' });
  const err = h('p', { class: 'note bad', role: 'status', hidden: true });
  const set = async (mins) => {
    err.hidden = true;
    try {
      const change = mins ? { timerEnd: new Date(Date.now() + mins * 60000).toISOString(), timerLabel: '' } : { timerEnd: null, timerLabel: '' };
      state = (await backend.setClassState(c.id, change)) || { ...state, ...change };
      draw();
      if (!(await tell(l, 'state', state))) Object.assign(err, { hidden: false, textContent: LATER });
    } catch (e) {
      Object.assign(err, { hidden: false, textContent: plain(e) });
    }
  };
  const chips = h('div', { class: 'chips' }, [1, 5, 10, 15, 20, 30].map((m) => h('button', { 'aria-label': `${m} minutes`, onclick: () => set(m) }, String(m))));
  const end = h('button', { class: 'red', onclick: () => set(0) }, '⏹ Stop');
  const draw = () => {
    const t = clock(state.timerEnd);
    big.textContent = t.left ? t.text : state.timerEnd ? 'Time’s up' : 'Minutes';
    big.classList.toggle('run', t.left > 0);
    end.hidden = !state.timerEnd;
    chips.hidden = t.left > 0;
  };
  draw();
  body.replaceChildren(big, chips, end, err, note('Shows on every student’s screen.'));
  const t = setInterval(draw, 1000);
  return () => clearInterval(t);
}

async function picker(c, body) {
  const names = (await backend.getRoster(c.id)).students.map((s) => s.displayName);
  const key = `classcode_picked_${c.id}`; // shared with 🎲 on the class page
  const big = h('p', { class: 'big name', 'aria-live': 'polite' }, names.length ? '?' : 'No students yet');
  let spin = null;
  const go = h('button', { class: 'main', disabled: !names.length }, '🎲 Pick');
  go.onclick = () => {
    let used = [];
    try {
      used = JSON.parse(sessionStorage.getItem(key)) || [];
    } catch {}
    const r = pickName(names, used);
    try {
      sessionStorage.setItem(key, JSON.stringify(r.used));
    } catch {}
    go.disabled = true;
    big.classList.remove('run');
    let i = 0;
    clearInterval(spin);
    spin = setInterval(() => {
      big.textContent = names[i++ % names.length];
      if (i <= 8) return;
      clearInterval(spin);
      big.textContent = r.name;
      big.classList.add('run');
      go.disabled = false;
    }, 90);
  };
  body.replaceChildren(big, go);
  return () => clearInterval(spin);
}

async function help(c, l, body) {
  const roster = await quiet(backend.getRoster(c.id), { students: [] });
  let last = '';
  const load = async () => {
    const list = await backend.helpRequests(c.id, false);
    const hands = l.known ? liveNow(l.states, roster.students).hands.filter((x) => !list.some((r) => r.status === 'open' && r.studentName === x.name)) : [];
    const sig = JSON.stringify([list, hands]);
    if (sig === last || body.contains(document.activeElement) && document.activeElement.value) return; // not while a reply is being written
    last = sig;
    const again = () => ((last = ''), load());
    body.replaceChildren(
      ...hands.map((x) => h('div', { class: 'card hot' }, h('strong', {}, `✋ ${x.name}`), x.note && h('span', { class: 'sub' }, x.note))),
      ...list.map((r) => request(r, l, again)),
      ...(list.length || hands.length ? [] : [note('Nobody is waiting 🎉')]),
    );
  };
  await load();
  l.draw = () => load().catch(() => {});
  const t = setInterval(() => !document.hidden && load().catch(() => {}), 10000);
  return () => (clearInterval(t), (l.draw = () => {}));
}

function request(r, l, again) {
  const err = h('p', { class: 'note bad', role: 'alert', hidden: true });
  const all = [];
  const act = (fn) => async (ev) => {
    ev.preventDefault?.();
    all.forEach((b) => (b.disabled = true));
    try {
      await fn();
      document.activeElement?.blur();
      await again();
    } catch (e) {
      Object.assign(err, { hidden: false, textContent: plain(e) });
      all.forEach((b) => (b.disabled = false));
    }
  };
  const answer = async (text) => {
    await backend.replyHelp(r.id, text);
    tell(l, 'help-reply', { workspaceId: r.workspaceId, requestId: r.id });
  };
  const say = h('input', { name: 'say', maxlength: 300, placeholder: 'Reply…', 'aria-label': `Reply to ${r.studentName}`, autocomplete: 'off' });
  const coming = h('button', { onclick: act(() => answer('On my way 👍')) }, '👍 Coming');
  const solved = h('button', { onclick: act(() => backend.setHelpStatus(r.id, 'solved')) }, '✓ Solved');
  const send = h('button', { type: 'submit' }, 'Send');
  all.push(coming, solved, send);
  return h(
    'div',
    { class: `card ${r.status === 'open' ? 'hot' : ''}` },
    h('strong', {}, r.studentName),
    h('p', {}, r.message),
    r.filePath && h('span', { class: 'sub' }, `📍 ${r.filePath}${r.line ? `, line ${r.line}` : ''}`),
    r.status === 'answered' && h('span', { class: 'sub' }, `↩ ${r.replies.at(-1)?.body || 'Answered'}`),
    h('div', { class: 'two' }, r.status === 'open' && coming, solved),
    h('form', { class: 'say', onsubmit: act(async () => say.value.trim() && answer(say.value)) }, say, send),
    err,
  );
}

// ------------------------------------------------------------------ student --

async function studentClass(c) {
  const f = c.features;
  const body = h('main', {}, wait());
  show(back('#', c.name), body);
  let state = {};
  const flag = h('p', { class: 'flag', hidden: true });
  const tick = () => {
    const t = clock(state.timerEnd);
    flag.hidden = !(t.left || state.locked);
    flag.textContent = [t.left ? `⏱ ${t.text}` : '', state.locked ? '🔒 Eyes on your teacher' : ''].filter(Boolean).join('  ');
  };
  const load = async () => {
    const [st, work, msgs, lessons, helps] = await Promise.all([
      quiet(backend.classState(c.id), null),
      on(f, 'assignments') ? backend.listAssignments(c.id) : [],
      on(f, 'messages') ? quiet(backend.listAnnouncements(c.id, 1), []) : [],
      on(f, 'calendar') ? quiet(backend.listSessions(c.id), []) : [],
      on(f, 'help') ? quiet(backend.helpRequests(c.id, false), []) : [],
    ]);
    state = st || {};
    tick();
    const { todo, back: marked } = myWork(work);
    const next = nextLesson(lessons);
    const reply = helps.find((r) => r.status === 'answered' && r.replies.length);
    const late = (a) => a.dueAt && Date.parse(a.dueAt) < Date.now();
    body.replaceChildren(
      ...[
        flag,
        reply && h('div', { class: 'card hot' }, h('strong', {}, '🧑‍🏫 Your teacher replied'), h('p', {}, reply.replies.at(-1).body)),
        on(f, 'assignments') && h('h2', {}, todo.length ? `📝 To do (${todo.length})` : '✓ All handed in'),
        ...todo.slice(0, 8).map((a) => h('div', { class: `line ${late(a) ? 'late' : ''}` }, h('span', { class: 't' }, a.title), h('b', {}, dueText(a.dueAt)))),
        marked.length > 0 && h('h2', {}, '⭐ Marks back'),
        ...marked.slice(0, 4).map((a) => h('div', { class: 'line' }, h('span', { class: 't' }, a.title), h('b', {}, a.mine.score == null ? '✓' : `${a.mine.score}/${a.points}`))),
        msgs[0] && h('h2', {}, '📢 Class message'),
        msgs[0] && h('div', { class: 'card' }, h('p', {}, msgs[0].body)),
        next && note(`🗓 ${lessonText(next)}${next.location ? ` · ${next.location}` : ''}`),
      ].filter(Boolean),
    );
  };
  await load();
  const t1 = setInterval(tick, 1000);
  const t2 = setInterval(() => !document.hidden && load().catch(() => {}), 20000);
  return () => (clearInterval(t1), clearInterval(t2));
}

// ------------------------------------------------------------------- router --

let turn = 0;
async function route() {
  if (!me) return signIn();
  stop();
  stop = () => {};
  const n = ++turn;
  const m = /^#\/class\/([\w-]+)(?:\/(help|here|mark|pick|timer))?$/.exec(location.hash);
  const c = m && classes.find((x) => x.id === m[1]);
  if (!c) return closeLive(), home();
  try {
    const end = await (isStaff() ? teacherClass(c, m[2]) : studentClass(c));
    if (n !== turn) return end?.(); // moved on while it was loading
    stop = end || stop;
  } catch (e) {
    if (n === turn) show(back('#', c.name), oops(e, route));
  }
  if (n === turn) scrollTo(0, 0);
}
addEventListener('hashchange', route);

try {
  show(wait());
  const demoAs = /^#\/demo-(teacher|student)$/.exec(location.hash)?.[1];
  me = tryDemo ? await backend.demoSignInAs(demoAs || (await backend.init())?.role || 'teacher') : await backend.init();
  if (demoAs) history.replaceState(null, '', location.pathname + location.search);
  const back2 = new URLSearchParams(location.search + '&' + location.hash.slice(1));
  if (me) await start();
  else signIn(back2.get('error_description') || back2.get('error') ? 'Google sign-in didn’t work. Try again, or use your email and password.' : '');
} catch (e) {
  show(oops(e, () => location.reload()));
}
