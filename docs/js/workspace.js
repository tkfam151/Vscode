// The workspace page.
//
// Student: owns the files, runs programs in their own tab, and streams the
//          terminal and edits to the teacher over the live channel.
// Teacher: sees the same terminal and files live, and can type in the terminal.
//
// Live channel "ws:<workspace id>" events:
//   hello            teacher -> student   "send me the current state"
//   snapshot {term, active}  student -> teacher
//   out {d}          student -> teacher   terminal output
//   in {d}           teacher -> student   teacher's keystrokes
//   file {path, content} / unlink {path} / active {path}   student -> teacher
//   bye              student -> teacher   workspace closed
//
// Starter mode (workspace.html?starter=<class id>): the teacher edits the
// class's starter files, which every student gets a copy of when they join.
// No live channel; the terminal runs in the teacher's browser for trying things.

/* global Terminal, FitAddon, monaco, require, marked */

import { applyReading } from './aids.js';
import { installMotion } from './motion.js';
import { DATASETS } from './datasets.js';
import { watchFocus } from './term.js';
import { askChecklist, peerHelpers } from './teach.js';
import { debugPanel, snippetMenu } from './codetools.js';
import { webCheckPanel } from './webcheck.js';
import { testMyTestsPanel, testFileFor } from './mutate-ui.js';
import { stepsBar } from './steps.js';
import { gamePanel } from './gamepanel.js';
import { flowchartPanel } from './flowchart.js';
import { myChecksPanel } from './mychecks.js';
import { quietNow, quietScreen } from './safety.js';
import { backend, demoMode, tryDemo } from './backend.js';
import { IDLE_MINUTES, SCHOOL_NAME } from '../config.js';
import { VFS, entryFor } from './vfs.js';
import { isImage, isDataUrl, imageUrl, readUpload, sizeLabel } from './media.js';
import { makeZip, readZip } from './zip.js';

// Per-person settings for this browser (text size, word wrap, panel sizes).
const PREFS_KEY = 'classcode_prefs';
const prefs = (() => {
  try {
    return JSON.parse(localStorage.getItem(PREFS_KEY)) || {};
  } catch {
    return {};
  }
})();
const savePrefs = () => {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {}
};
import { Session, commandFor } from './shell.js';
import { applyBrand } from './brand.js';
import { materialsPanel, noteHtml } from './materials.js';
import { chatBox, requestView } from './help.js';
import { aiHelperPanel } from './aihelper.js';
import { answer, STUDENT_TOPICS } from './faq.js';
import { studentPoll } from './live.js';
import { lessonPlayer } from './lessons.js';
import { githubZip, GITHUB_STEPS } from './together.js';
import { robotPanel, defineVexBlocks, vexBlocksToCode, VEX_CATEGORIES, robotBlocksStarter, isVexCode, carExtra } from './robot.js';
import { picoPanel } from './pico.js';
import { microbitPanel } from './microbitpanel.js';
import { turtlePanel } from './turtle.js';
import { uiPanel, playSound } from './apppanel.js';
import { offlineStore, isNetworkError, saveSnapshot, loadSnapshot } from './offline.js';
import { pythonHints } from './codehints.js';
import { hiddenChecksBox } from './challenge.js';
import { ttStatus, closedMessage } from './timetable.js';
import { pressable } from './keys.js';

applyBrand();

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const starterClass = params.get('starter');
const wsId = starterClass ? null : params.get('ws');
const IDLE_MS = IDLE_MINUTES * 60_000;
const SCROLLBACK_BYTES = 60_000;
const STARTER = 'print("Hello from ClassCode!")\n';
const BIG_FILE = 200_000; // characters; bigger files are not sent over the live channel

function overlay(title, msg, button, action) {
  $('overlayTitle').textContent = title;
  $('overlayMsg').textContent = msg;
  $('overlayBtn').textContent = button;
  $('overlayBtn').onclick = action;
  $('overlay').hidden = false;
}

// is the workspace offline, and how many changes wait to upload
let netState = { offline: false, waiting: 0 };
let showSaved = () => {};

/** A short banner across the top of the workspace. */
function overlayNote(text) {
  const bar = document.createElement('div');
  bar.className = 'offline-bar';
  bar.setAttribute('role', 'status');
  bar.textContent = text;
  document.body.prepend(bar);
  addEventListener('online', () => (bar.textContent = '✅ Back online. Reload the page to see the latest from your class.'));
}

const fatal = (msg) => overlay('Could not open this workspace', msg, 'Try again', () => location.reload());

/** How a run went, for the teacher's live grid: error (with the message and line) or ran OK. */
function runSummary({ status, tail, lang }, file) {
  const text = String(tail || '').replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').replace(/\r/g, '');
  if (!status) return { s: 'ok', file, at: Date.now() };
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const msg = [...lines].reverse().find((l) => /(Error|Exception)\b/.test(l)) || lines[lines.length - 1] || 'Error';
  const nums = [...text.matchAll(lang === 'python' ? /line (\d+)/g : /:(\d+):\d+\)?$/gm)];
  const line = nums.length ? Number(nums[nums.length - 1][1]) : null;
  return { s: 'error', msg: msg.replace(/^💡.*/, '').slice(0, 140) || 'Error', line, file, at: Date.now() };
}

async function main() {
  // no internet: open the last copy kept on this device (see offline.js)
  let snap = null;
  const fromSnapshot = async (e) => {
    if (!wsId || !isNetworkError(e)) throw e;
    snap ||= await loadSnapshot(wsId);
    if (!snap) throw e;
    return snap;
  };
  let user;
  try {
    user = await backend.init();
  } catch (e) {
    user = (await fromSnapshot(e)).user;
  }
  if (!user || !(wsId || starterClass)) return location.replace('./');
  // 🎄 this month's theme: colours only, the editor stays clear
  backend.myTheme?.().then((id) => id && id !== 'off' && import('./themes.js').then((t) => t.applyTheme(id, { strip: false })), () => {});

  // Where this page's files are stored.
  let info, store;
  if (starterClass) {
    const roster = await backend.getRoster(starterClass);
    info = { role: 'starter', className: roster.class.name, studentName: 'Starter files' };
    store = {
      list: () => backend.listStarterFiles(starterClass),
      save: (path, content) => backend.saveStarterFile(starterClass, path, content),
      remove: (path) => backend.deleteStarterFile(starterClass, path),
    };
  } else {
    try {
      info = snap ? snap.info : await backend.getWorkspace(wsId);
    } catch (e) {
      info = (await fromSnapshot(e)).info;
    }
    const online = {
      list: async () => {
        try {
          return snap ? snap.files : await backend.listFiles(wsId);
        } catch (e) {
          return (await fromSnapshot(e)).files;
        }
      },
      save: (path, content) => backend.saveFile(wsId, path, content),
      remove: (path) => backend.deleteFile(wsId, path),
    };
    // saves that can't reach the server wait on this device and upload later
    let signedIn = !snap;
    store = offlineStore(
      wsId,
      online,
      (st) => {
        netState = st;
        showSaved();
      },
      // opened offline: sign in properly before uploading what waited
      { before: async () => signedIn || ((await backend.init()), (signedIn = true)) },
    );
  }
  // teachers and paired partners both join the owner's live workspace
  const isPartner = info.role === 'partner';
  const isTeacher = info.role === 'teacher' || isPartner;
  // the terminal prompt shows who is typing, like "tonkla@CCAADMIN ~ %" for staff and "alice@CCA ~ %" for students
  const shellIdentity = {
    // teachers: their whole name ("Ms Lee" -> mslee); students: their first name
    user:
      (user.role === 'student' ? (user.displayName || '').split(/\s+/)[0] : user.displayName || '').toLowerCase().replace(/[^a-z0-9._-]/g, '') ||
      (user.role === 'student' ? 'student' : 'teacher'),
    host: (SCHOOL_NAME || 'classcode').replace(/\s+/g, '-') + (user.role === 'teacher' || user.role === 'admin' || user.role === 'owner' ? 'ADMIN' : ''),
    onOpen: (p) => {
      if (isTeacher) $('follow').checked = false;
      openFile(p);
    },
    // the VEX practice robot: a program that imports vex shows the field
    onRobot: (ev, session) => {
      // turtle drawing (import turtle)
      if (ev.t === 'turtle') {
        if (on('turtle')) showTurtle().handle(ev);
        return;
      }
      if (ev.t === 'sound') {
        if (on('sound')) playSound(ev);
        return;
      }
      if (ev.t === 'microbit') {
        if (on('microbitsim')) {
          mbSession = session;
          showMicrobit().handle(ev);
        }
        return;
      }
      if (ev.t === 'game') {
        if (on('games')) {
          gameSession = session;
          showGame().handle(ev);
        }
        return;
      }
      if (ev.t === 'ui') {
        if (on('pyui')) {
          uiSession = session;
          showUi().handle(ev);
        }
        return;
      }
      if (!on('vex')) return;
      robotSession = session;
      const panel = showRobot();
      panel.handle(ev);
    },
    robotConfig: () => (on('vex') ? robot()?.config() : {}),
    explain: () => on('explain'),
    onError: (kind) => info.role === 'student' && info.classId && (on('commonerrors') || on('errorjournal')) && backend.logError?.(info.classId, kind).catch(() => {}),
    onRunEnd: (r) => reportRun(runSummary(r, active)),
  };
  let robotSession = null;
  let robotUi = null;
  let picoUi = null;
  const robot = () =>
    (robotUi ||= robotPanel({
      onKeys: (keys) => robotSession?.robotKeys(keys),
      getCode: () => {
        const path = active && isBlocks(active) ? pyFor(active) : active;
        const code = (path && vfs.get(path)) || '';
        return { code: isVexCode(code) ? code.replace(/^# Made from .*\n/, '') : code, name: path || 'robot.py' };
      },
      onClose: () => (($('preview').hidden = true), fit()),
      // 🗺 the student's own maps, kept with their files
      maps: {
        list: () => vfs.paths().filter((p) => /\.map\.json$/i.test(p)).sort(),
        read: (p) => vfs.get(p),
        write: (p, text) => vfs.set(p, text, 'shell'),
        remove: (p) => vfs.delete(p, 'shell'),
      },
      onBoard: () => showPico(),
      graph: on('sensorgraph'),
      challenges: on('mapchallenges'),
      // 🏁 a student's run that reached the goal goes on the class's race board
      onRun: (run) => (on('mapchallenges') && info.role === 'student' && info.classId && backend.submitRobotRun ? backend.submitRobotRun(info.classId, run) : null),
      raceBoard: on('mapchallenges') && info.classId && backend.robotBoard ? (key) => backend.robotBoard(info.classId, key) : null,
    }));
  const showSidePanel = (el) => {
    $('preview').hidden = false;
    $('previewHead').hidden = true;
    $('previewFrame').hidden = true;
    $('robotHost').hidden = false;
    if (el.parentNode !== $('robotHost')) $('robotHost').replaceChildren(el);
    fit();
  };
  const showFrame = () => {
    $('preview').hidden = false;
    $('previewHead').hidden = false;
    $('previewFrame').hidden = false;
    $('robotHost').hidden = true;
  };
  const showRobot = () => {
    const panel = robot();
    if ($('preview').hidden || $('robotHost').hidden || $('robotHost').firstChild !== panel.el) {
      showSidePanel(panel.el);
      requestAnimationFrame(() => panel.draw());
    }
    return panel;
  };
  let gameSession = null;
  let gameUi = null;
  const showGame = () => {
    gameUi ||= gamePanel({ onEvent: (ev) => gameSession?.uiEvent(ev), onClose: () => (($('preview').hidden = true), fit()) });
    if ($('preview').hidden || $('robotHost').hidden || $('robotHost').firstChild !== gameUi.el) {
      showSidePanel(gameUi.el);
      requestAnimationFrame(() => gameUi.draw());
    }
    return gameUi;
  };
  let uiSession = null;
  let appUi = null;
  const showUi = () => {
    appUi ||= uiPanel({ onEvent: (ev) => uiSession?.uiEvent(ev), onClose: () => (($('preview').hidden = true), fit()) });
    if ($('preview').hidden || $('robotHost').hidden || $('robotHost').firstChild !== appUi.el) showSidePanel(appUi.el);
    return appUi;
  };
  let turtleUi = null;
  let mbSession = null;
  let mbUi = null;
  const showMicrobit = () => {
    mbUi ||= microbitPanel({ onEvent: (ev) => mbSession?.uiEvent(ev), onClose: () => (($('preview').hidden = true), fit()) });
    showSidePanel(mbUi.el);
    return mbUi;
  };
  const showTurtle = () => {
    turtleUi ||= turtlePanel({ onClose: () => (($('preview').hidden = true), fit()) });
    if ($('preview').hidden || $('robotHost').hidden || $('robotHost').firstChild !== turtleUi.el) {
      showSidePanel(turtleUi.el);
      requestAnimationFrame(() => turtleUi.draw());
    }
    return turtleUi;
  };
  const showPico = () => {
    picoUi ||= picoPanel({
      getFile: () => {
        const f = active && /\.py$/i.test(active) ? { path: active, content: vfs.get(active) } : active && isBlocks(active) ? { path: pyFor(active), content: vfs.get(pyFor(active)) || '' } : null;
        // a VEX program on a micro:bit or Pico car takes vex.py with it
        if (f && isVexCode(f.content)) f.extra = carExtra();
        return f;
      },
      onClose: () => (($('preview').hidden = true), fit()),
    });
    showSidePanel(picoUi.el);
  };
  const isStarter = info.role === 'starter';
  // features the school or CCA has switched off (School settings)
  const on = (key) => !info.features || info.features[key] !== false;
  // quiet hours: the school rests ClassCode for students at night or at weekends
  if (info.role === 'student' && (info.kind || 'student') === 'student' && info.quiet) {
    let shown = null;
    const checkQuiet = () => {
      const q = quietNow(info.quiet);
      if (q && !shown) document.body.append((shown = quietScreen(info.quiet)));
      if (!q && shown) (shown.remove(), (shown = null));
    };
    checkQuiet();
    setInterval(checkQuiet, 30000);
  }
  // a teacher's own workspace in the class (opened by that teacher)
  const ownTeacherSpace = info.kind === 'teacher' && info.role === 'student';

  document.title = `${info.studentName} · ${info.className}`;
  $('who').textContent = `${info.className} · ${info.studentName}`;
  $('teacherBadge').hidden = !isTeacher && !isStarter;
  if (ownTeacherSpace) {
    $('teacherBadge').hidden = false;
    $('teacherBadge').textContent = 'My workspace';
    $('who').textContent = `${info.className} · ${info.studentName} (teacher)`;
    document.querySelector('#bar a.btn[href="./"]').href = `./#/class/${encodeURIComponent(info.classId)}`;
  }
  if (isStarter) {
    $('teacherBadge').textContent = 'Model workspace';
    document.querySelector('#bar a.btn[href="./"]').href = `./#/class/${encodeURIComponent(starterClass)}`;
  }
  $('followWrap').hidden = !isTeacher;
  if (isPartner) {
    $('teacherBadge').textContent = '👥 Pair programming';
    $('who').textContent = `${info.className} · ${info.studentName}'s workspace`;
    $('followWrap').lastChild.textContent = ' Follow partner';
  }

  // ---------------------------------------------------------------- files --
  const vfs = new VFS();
  let stored = await store.list();
  // changes made offline that haven't uploaded yet are newer than the server's copy
  if (store.pending) {
    const waiting = await store.pending();
    if (Object.keys(waiting).length) {
      const byPath = new Map(stored.map((f) => [f.path, f]));
      for (const [path, content] of Object.entries(waiting)) content === null ? byPath.delete(path) : byPath.set(path, { path, content });
      stored = [...byPath.values()];
      netState = { offline: !navigator.onLine, waiting: Object.keys(waiting).length };
      store.flush();
    }
  }
  vfs.load(stored);
  if (wsId && !snap) {
    // keep a copy on this device so the workspace can open without internet
    const keep = () => saveSnapshot(wsId, { user, info, files: [...[...vfs.dirs].map((d) => ({ path: `${d}/`, content: '' })), ...[...vfs.files].map(([path, content]) => ({ path, content }))] });
    keep();
    let keepTimer = null;
    vfs.onChange(() => {
      clearTimeout(keepTimer);
      keepTimer = setTimeout(keep, 1000);
    });
    addEventListener('pagehide', keep);
  }
  if (snap) {
    netState = { offline: true, waiting: netState.waiting };
    overlayNote('📡 No internet: this is the copy saved on this device. Your changes are kept here and upload when you are back online.');
  }
  if (info.role === 'student' && !stored.length) {
    vfs.files.set('main.py', STARTER);
    store.save('main.py', STARTER).catch(() => {});
  }

  // --------------------------------------------------------------- editor --
  await new Promise((resolve) => {
    require.config({ paths: { vs: 'vendor/monaco/vs' } });
    require(['vs/editor/editor.main'], resolve);
  });
  const editor = monaco.editor.create($('editor'), {
    model: null,
    // Tab types an indent here, so say how to leave the editor with the keyboard
    ariaLabel: 'Code editor. To move out with the keyboard, press Ctrl+M (on a Mac, Ctrl+Shift+M), then Tab.',
    theme: 'vs',
    automaticLayout: true,
    minimap: { enabled: false },
    fontSize: prefs.fontSize || 14,
    wordWrap: prefs.wrap ? 'on' : 'off',
    scrollBeyondLastLine: false,
    bracketPairColorization: { enabled: true },
    guides: { bracketPairs: true, indentation: true },
    stickyScroll: { enabled: true },
    renderWhitespace: 'selection',
    tabSize: 4,
    insertSpaces: true,
    smoothScrolling: true,
  });
  // 📱 a row of code symbols for tablets and phones, where they are hard to type
  const SYMBOLS = [['⇥', '    ', 'Indent'], ['(', '('], [')', ')'], [':', ':'], ['"', '"'], ["'", "'"], ['[', '['], [']', ']'], ['{', '{'], ['}', '}'], ['=', '='], ['<', '<'], ['>', '>'], ['+', '+'], ['-', '-'], ['*', '*'], ['/', '/'], ['#', '#'], ['_', '_'], [',', ','], ['.', '.'], ['←', 'left', 'Move left'], ['→', 'right', 'Move right'], ['↶', 'undo', 'Undo']];
  let symbolsWanted = false;
  try {
    symbolsWanted = localStorage.getItem('cc-symbols') ? localStorage.getItem('cc-symbols') === '1' : matchMedia('(pointer: coarse)').matches;
  } catch {}
  for (const [label, text, title] of SYMBOLS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.title = title || `Type ${text}`;
    b.addEventListener('pointerdown', (e) => e.preventDefault()); // keep the keyboard open
    b.addEventListener('click', () => {
      if (text === 'undo') editor.trigger('symbols', 'undo');
      else if (text === 'left' || text === 'right') editor.trigger('symbols', text === 'left' ? 'cursorLeft' : 'cursorRight');
      else editor.trigger('symbols', 'type', { text });
      editor.focus();
    });
    $('symbolBar').append(b);
  }
  function showSymbols() {
    $('symbolBar').hidden = !(on('symbolbar') && symbolsWanted && !$('editor').hidden);
    $('symbolsBtn').classList.toggle('on', symbolsWanted);
  }
  $('symbolsBtn').hidden = !on('symbolbar');
  $('symbolsBtn').onclick = () => {
    symbolsWanted = !symbolsWanted;
    try {
      localStorage.setItem('cc-symbols', symbolsWanted ? '1' : '0');
    } catch {}
    showSymbols();
  };
  showSymbols();


  // code hints: wavy underlines for common beginner mistakes in Python
  const hintSoon = (m) => {
    clearTimeout(m.ccHintTimer);
    m.ccHintTimer = setTimeout(() => {
      if (m.isDisposed()) return;
      const marks = on('codehints')
        ? pythonHints(m.getValue()).map((x) => ({ startLineNumber: x.line, startColumn: x.col, endLineNumber: x.line, endColumn: Math.max(x.endCol, x.col + 1), message: `💡 ${x.message}`, severity: monaco.MarkerSeverity.Warning, source: 'ClassCode hint' }))
        : [];
      monaco.editor.setModelMarkers(m, 'cc-hints', marks);
    }, 700);
  };
  const models = new Map();
  let active = null;
  let applyingRemote = false;
  const modelFor = (path) => {
    let m = models.get(path);
    if (!m) {
      m = monaco.editor.createModel(vfs.get(path) ?? '', undefined, monaco.Uri.file('/' + path));
      m.onDidChangeContent(() => {
        if (!applyingRemote) vfs.set(path, m.getValue(), 'editor');
        if (/\.py$/i.test(path)) hintSoon(m);
      });
      models.set(path, m);
      paintComments(path);
      if (/\.py$/i.test(path)) hintSoon(m);
    }
    return m;
  };

  // Teachers' comments on lines of code (from marked work) show in the editor.
  let lineComments = [];
  const commentDecos = new Map();
  function paintComments(path) {
    const m = models.get(path);
    if (!m) return;
    const here = lineComments.filter((c) => c.path === path && c.line >= 1 && c.line <= m.getLineCount());
    commentDecos.set(
      path,
      m.deltaDecorations(
        commentDecos.get(path) || [],
        here.map((c) => ({
          range: new monaco.Range(c.line, 1, c.line, 1),
          options: {
            isWholeLine: true,
            className: 'cc-comment-line',
            linesDecorationsClassName: 'cc-comment-mark',
            hoverMessage: { value: `💬 **${c.who || 'Teacher'}** (${c.assignment}): ${c.text.replace(/[\\`*_[\]<>]/g, '\\$&')}` },
          },
        })),
      ),
    );
  }
  const setLineComments = (list) => {
    lineComments = list;
    for (const p of new Set([...models.keys(), ...commentDecos.keys()])) paintComments(p);
  };

  // ---- editor tabs ----
  const openTabs = [];
  function renderTabs() {
    for (let i = openTabs.length - 1; i >= 0; i--) if (!vfs.has(openTabs[i])) openTabs.splice(i, 1);
    $('tabs').replaceChildren(
      ...openTabs.map((p) => {
        const tab = document.createElement('div');
        tab.className = 'tab' + (p === active ? ' active' : '');
        tab.title = p;
        // the name is the keyboard target; the tab itself holds two controls, so it isn't one
        const name = document.createElement('span');
        name.setAttribute('role', 'button');
        name.tabIndex = 0;
        if (p === active) name.setAttribute('aria-current', 'page');
        name.onkeydown = (ev) => (ev.key === 'Enter' || ev.key === ' ') && (ev.preventDefault(), p !== active && openFile(p));
        name.textContent = p.split('/').pop();
        // show the folder when two open files share a name
        if (openTabs.filter((q) => q.split('/').pop() === name.textContent).length > 1 && p.includes('/')) {
          const dir = document.createElement('span');
          dir.className = 'dir';
          dir.textContent = p.slice(0, p.lastIndexOf('/'));
          name.append(' ', dir);
        }
        const x = document.createElement('button');
        x.className = 'x';
        x.title = 'Close (Ctrl+W)';
        x.setAttribute('aria-label', `Close ${p.split('/').pop()}`);
        x.textContent = '×';
        x.onclick = (ev) => {
          ev.stopPropagation();
          closeTab(p);
        };
        tab.append(name, x);
        tab.onclick = () => p !== active && openFile(p);
        pressable(tab, { id: `tab:${p}`, label: `Open ${p}` });
        if (p === active) tab.setAttribute('aria-current', 'true');
        tab.onauxclick = (ev) => ev.button === 1 && closeTab(p);
        if (p === active) requestAnimationFrame(() => tab.scrollIntoView({ block: 'nearest', inline: 'nearest' }));
        return tab;
      }),
    );
  }
  function closeTab(path) {
    const i = openTabs.indexOf(path);
    if (i < 0) return;
    openTabs.splice(i, 1);
    if (path === active) openFile(openTabs[Math.min(i, openTabs.length - 1)] ?? null);
    else renderTabs();
  }

  // What Run, rename and delete act on: the open file, or a folder clicked in the tree.
  let selected = null; // { path, dir }
  const collapsed = new Set();

  function select(path, dir) {
    selected = path === null ? null : { path, dir };
    const name = path === null ? '' : path.split('/').pop() + (dir ? '/' : '');
    $('run').textContent = name ? `▶ Run ${name.length > 18 ? name.slice(0, 17) + '…' : name}` : '▶ Run';
    $('run').title = dir ? `Run the folder ${path}/ (its main file) — Ctrl+Enter` : `Run ${path || 'the open file'} — Ctrl+Enter`;
  }

  let fc = null; // 🔀 the flowchart panel
  let mc = null; // ✅ my checks
  function openFile(path, { announce = true } = {}) {
    if (path && !vfs.has(path)) path = null;
    active = path;
    select(path, false);
    // make sure the file is visible in the tree
    for (let i = path ? path.indexOf('/') : -1; i > 0; i = path.indexOf('/', i + 1)) collapsed.delete(path.slice(0, i));
    const picture = path && isDataUrl(vfs.get(path));
    const blocks = path && isBlocks(path);
    editor.setModel(path && !picture && !blocks ? modelFor(path) : null);
    $('editor').hidden = !!picture || !!blocks || !path;
    showSymbols();
    $('webCheckBtn').hidden = !(on('webcheck') && /\.(html?|css)$/i.test(path || ''));
    $('flowBtn').hidden = !(on('flowchart') && /\.py$/i.test(path || ''));
    if (fc && !$('preview').hidden && $('robotHost').firstChild === fc.el) fc.run();
    $('checksBtn').hidden = !(on('mychecks') && /\.py$/i.test(path || ''));
    $('styleBtn').hidden = !(on('stylecheck') && /\.(py|m?js|ts)$/i.test(path || ''));
    $('picBtn').hidden = !(on('codepicture') && path && !picture);
    if (mc && !$('preview').hidden && $('robotHost').firstChild === mc.el && /\.py$/i.test(path || '')) mc.run();
    $('mutBtn').hidden = !(on('mutants') && /\.py$/i.test(path || '') && (/(^|\/)test_[^/]*\.py$|_test\.py$/i.test(path) || testFileFor(path, (p) => vfs.has(p))));
    $('imageView').hidden = !picture;
    $('blocksView').hidden = !blocks;
    $('emptyState').hidden = !!path;
    if (picture) showImage(path);
    if (blocks) showBlocks(path);
    if (path && !openTabs.includes(path)) openTabs.push(path);
    renderTabs();
    updateStatus();
    renderFiles();
    if (announce && !isTeacher) channel.send('active', { path });
    if (!$('preview').hidden && path && /\.(html?|md|markdown)$/i.test(path)) showPreview(path);
  }

  // ---- block coding: a .blocks file is drag-and-drop blocks; its Python goes in the .py file next to it ----
  const isBlocks = (p) => /\.blocks$/i.test(p || '');
  const pyFor = (p) => p.replace(/\.blocks$/i, '.py');
  let blocklyReady = null;
  let bw = null; // the Blockly workspace
  let blocksPath = null;
  let loadingBlocks = false;
  let blocksKit = null; // 'V5' | 'IQ' for a robot program, else null
  // Blockly's files check for an AMD `define` (Monaco's loader adds one), so hide it while they load.
  const loadBlockly = () =>
    (blocklyReady ||= (async () => {
      const amd = window.define;
      window.define = undefined;
      try {
        for (const f of ['blockly_compressed.js', 'blocks_compressed.js', 'python_compressed.js', 'msg/en.js']) {
          await new Promise((ok, fail) => {
            const s = document.createElement('script');
            s.src = `vendor/blockly/${f}`;
            s.onload = ok;
            s.onerror = () => fail(new Error(`Couldn't load the blocks (${f})`));
            document.head.append(s);
          });
        }
      } finally {
        window.define = amd;
      }
    })());
  const shadow = (type, field, value) => ({ shadow: { type, fields: { [field]: value } } });
  const BLOCKS_TOOLBOX = {
    kind: 'categoryToolbox',
    contents: [
      { kind: 'category', name: 'Text', colour: '160', contents: [
        { kind: 'block', type: 'text_print', inputs: { TEXT: shadow('text', 'TEXT', 'Hello!') } },
        { kind: 'block', type: 'text' },
        { kind: 'block', type: 'text_join' },
        { kind: 'block', type: 'text_prompt_ext', inputs: { TEXT: shadow('text', 'TEXT', 'What is your name?') } },
        { kind: 'block', type: 'text_length', inputs: { VALUE: shadow('text', 'TEXT', 'abc') } },
      ] },
      { kind: 'category', name: 'Logic', colour: '210', contents: ['controls_if', 'logic_compare', 'logic_operation', 'logic_negate', 'logic_boolean'].map((type) => ({ kind: 'block', type })) },
      { kind: 'category', name: 'Loops', colour: '120', contents: [
        { kind: 'block', type: 'controls_repeat_ext', inputs: { TIMES: shadow('math_number', 'NUM', 10) } },
        { kind: 'block', type: 'controls_whileUntil' },
        { kind: 'block', type: 'controls_for', inputs: { FROM: shadow('math_number', 'NUM', 1), TO: shadow('math_number', 'NUM', 10), BY: shadow('math_number', 'NUM', 1) } },
        { kind: 'block', type: 'controls_forEach' },
        { kind: 'block', type: 'controls_flow_statements' },
      ] },
      { kind: 'category', name: 'Math', colour: '230', contents: [
        { kind: 'block', type: 'math_number' },
        { kind: 'block', type: 'math_arithmetic', inputs: { A: shadow('math_number', 'NUM', 1), B: shadow('math_number', 'NUM', 1) } },
        { kind: 'block', type: 'math_random_int', inputs: { FROM: shadow('math_number', 'NUM', 1), TO: shadow('math_number', 'NUM', 10) } },
        { kind: 'block', type: 'math_modulo', inputs: { DIVIDEND: shadow('math_number', 'NUM', 10), DIVISOR: shadow('math_number', 'NUM', 3) } },
        { kind: 'block', type: 'math_round' },
      ] },
      { kind: 'category', name: 'Lists', colour: '260', contents: ['lists_create_with', 'lists_getIndex', 'lists_length'].map((type) => ({ kind: 'block', type })) },
      { kind: 'category', name: 'Variables', colour: '330', custom: 'VARIABLE' },
      { kind: 'category', name: 'Functions', colour: '290', custom: 'PROCEDURE' },
    ],
  };
  // Save the blocks, and write the Python they make next to them.
  const saveBlocks = () => {
    if (!bw || !blocksPath || loadingBlocks || editor.getOption(monaco.editor.EditorOption.readOnly)) return;
    const state = Blockly.serialization.workspaces.save(bw);
    if (blocksKit) state.vex = { kit: blocksKit };
    const json = JSON.stringify(state);
    let code = '';
    try {
      code = blocksKit ? vexBlocksToCode(python, bw, blocksKit) : python.pythonGenerator.workspaceToCode(bw);
    } catch (e) {
      code = `# (couldn't turn these blocks into Python: ${e.message})\n`;
    }
    $('blocksPy').textContent = code || '# Drag blocks in from the left to start.';
    if (vfs.get(blocksPath) !== json) vfs.set(blocksPath, json, 'editor');
    const py = `# Made from ${blocksPath.split('/').pop()}: change the blocks, not this file.\n${code}`;
    if (vfs.get(pyFor(blocksPath)) !== py) vfs.set(pyFor(blocksPath), py, 'editor');
  };
  async function showBlocks(path) {
    try {
      await loadBlockly();
    } catch (e) {
      $('blocksPy').textContent = e.message;
      return;
    }
    if (active !== path) return;
    let saved = null;
    try {
      saved = JSON.parse(vfs.get(path) || 'null');
    } catch {}
    const kit = saved?.vex ? (saved.vex.kit === 'IQ' ? 'IQ' : 'V5') : null;
    if (kit) defineVexBlocks(Blockly, python);
    const toolbox = kit ? { ...BLOCKS_TOOLBOX, contents: [...VEX_CATEGORIES, ...BLOCKS_TOOLBOX.contents] } : BLOCKS_TOOLBOX;
    $('blocksKit').hidden = !kit;
    if (kit) $('blocksKit').value = kit;
    if (bw && kit !== blocksKit) bw.updateToolbox(toolbox);
    blocksKit = kit;
    if (!bw) {
      bw = Blockly.inject($('blocksArea'), { toolbox, media: 'vendor/blockly/media/', trashcan: true, zoom: { controls: true, wheel: true, startScale: 1 }, grid: { spacing: 24, length: 3, colour: '#e3e7f0', snap: true }, move: { scrollbars: true, drag: true, wheel: false } });
      bw.addChangeListener((ev) => !ev.isUiEvent && saveBlocks());
    }
    blocksPath = path;
    loadingBlocks = true;
    try {
      bw.clear();
      const content = vfs.get(path) || '';
      if (content.trim()) Blockly.serialization.workspaces.load(JSON.parse(content), bw);
    } catch {
      $('blocksPy').textContent = "# This .blocks file couldn't be read.";
    } finally {
      loadingBlocks = false;
    }
    Blockly.svgResize(bw);
    saveBlocks();
    if (!$('blocksPy').textContent) $('blocksPy').textContent = '# Drag blocks in from the left to start.';
  }
  // someone else (the teacher, or the student, live) changed the blocks being shown
  vfs.onChange((path, content, source) => {
    if (source !== 'editor' && path === blocksPath && path === active && content != null && bw && !loadingBlocks) showBlocks(path);
  });
  new ResizeObserver(() => bw && !$('blocksView').hidden && Blockly.svgResize(bw)).observe($('blocksView'));
  $('blocksKit').onchange = () => {
    blocksKit = $('blocksKit').value;
    robot().setKit(blocksKit);
    saveBlocks();
  };

  // Uploaded pictures open in a viewer instead of the code editor.
  function showImage(path) {
    const content = vfs.get(path);
    $('imageImg').src = content;
    $('imageImg').alt = path;
    $('imageImg').onload = () =>
      ($('imageInfo').textContent = `${path} · ${$('imageImg').naturalWidth} × ${$('imageImg').naturalHeight} px · ${sizeLabel(content.length)}. Use it in a web page with <img src="${path.split('/').pop()}">.`);
  }

  function renderFiles() {
    if (selected?.dir && !vfs.isDir(selected.path)) select(active, false);
    const rows = [];
    const walk = (dir, depth) => {
      for (const e of vfs.list(dir)) {
        const p = dir ? `${dir}/${e.name}` : e.name;
        const li = document.createElement('li');
        li.title = p;
        li.style.paddingLeft = 8 + depth * 14 + 'px';
        const chev = document.createElement('span');
        chev.className = 'chev';
        const label = document.createElement('span');
        label.textContent = e.name;
        li.append(chev, label);
        if (e.dir) {
          const open = !collapsed.has(p);
          li.className = 'folder' + (selected?.dir && selected.path === p ? ' active' : '');
          chev.textContent = open ? '▾' : '▸';
          chev.onclick = (ev) => {
            ev.stopPropagation();
            open ? collapsed.add(p) : collapsed.delete(p);
            renderFiles();
          };
          pressable(li, { id: `file:${p}`, label: `Folder ${p}, ${open ? 'open' : 'closed'}` });
          li.setAttribute('aria-expanded', String(open));
          li.onclick = () => {
            if (selected?.dir && selected.path === p) open ? collapsed.add(p) : collapsed.delete(p);
            else collapsed.delete(p);
            select(p, true);
            renderFiles();
          };
          rows.push(li);
          if (open) walk(p, depth + 1);
        } else {
          if (!selected?.dir && p === active) li.className = 'active';
          pressable(li, { id: `file:${p}`, label: p });
          li.onclick = () => {
            if (isTeacher) $('follow').checked = false;
            openFile(p);
          };
          rows.push(li);
        }
      }
    };
    walk('', 0);
    $('files').replaceChildren(...rows);
  }

  // Keep editor models, the file list, storage and the teacher in step with the files.
  const saveTimers = new Map();
  const sendTimers = new Map();
  let pendingSaves = 0;
  showSaved = () => {
    $('saved').className = netState.error ? 'error' : netState.waiting ? 'offline' : '';
    $('saved').textContent = pendingSaves
      ? 'Saving…'
      : netState.error
        ? `Not uploaded yet (kept on this device): ${netState.error}`
        : netState.waiting
        ? `📡 Offline: ${netState.waiting} change${netState.waiting === 1 ? '' : 's'} kept on this device, uploading when back online`
        : '✓ All changes saved';
  };

  // Apply someone else's version of a file while keeping this person's cursor:
  // replace only the changed middle part instead of the whole text.
  function applyRemote(model, content) {
    const old = model.getValue();
    let start = 0;
    while (start < old.length && start < content.length && old[start] === content[start]) start++;
    let endOld = old.length;
    let endNew = content.length;
    while (endOld > start && endNew > start && old[endOld - 1] === content[endNew - 1]) endOld--, endNew--;
    const from = model.getPositionAt(start);
    const to = model.getPositionAt(endOld);
    applyingRemote = true;
    model.pushEditOperations(
      [],
      [{ range: new monaco.Range(from.lineNumber, from.column, to.lineNumber, to.column), text: content.slice(start, endNew) }],
      () => null,
    );
    applyingRemote = false;
  }
  const later = (timers, key, ms, fn) => {
    clearTimeout(timers.get(key)?.id);
    const entry = { fn, id: setTimeout(() => (timers.delete(key), fn()), ms) };
    timers.set(key, entry);
  };
  // Ctrl+S: send and save everything waiting, right now.
  const flushAll = () => {
    for (const timers of [sendTimers, saveTimers]) {
      for (const [key, entry] of [...timers]) {
        clearTimeout(entry.id);
        timers.delete(key);
        entry.fn();
      }
    }
  };

  vfs.onChange((path, content, source) => {
    if (path.endsWith('/') && content === null) collapsed.delete(path.slice(0, -1));
    const model = models.get(path);
    if (content === null) {
      model?.dispose();
      models.delete(path);
      if (active === path) openFile(vfs.paths()[0] || null);
    } else if (model && source !== 'editor' && model.getValue() !== content) {
      applyRemote(model, content);
    }
    if (content !== null && path === active && isDataUrl(content) === $('imageView').hidden) openFile(path, { announce: false });
    else if (content !== null && path === active && isDataUrl(content)) showImage(path);
    renderFiles();
    if (content === null && openTabs.includes(path)) renderTabs();
    // refresh the web preview only when it is showing (not a side panel like the flowchart)
    if (!$('preview').hidden && !$('previewFrame').hidden) later(sendTimers, '\0preview', 400, () => showPreview(previewPath));
    // Changes that came from the other person are already saved and shared by them.
    if (source === 'remote') return;

    // Live messages have a size limit, so big files (pictures) are announced
    // once saved, and the other side loads them from storage.
    const big = content !== null && content.length > BIG_FILE;
    if (!big) {
      later(sendTimers, path, 200, () =>
        content === null ? channel.send('unlink', { path }) : channel.send('file', { path, content: vfs.get(path) ?? '' }),
      );
    }
    if (!saveTimers.has(path)) pendingSaves++;
    showSaved();
    later(saveTimers, path, 700, async () => {
      try {
        const exists = path.endsWith('/') ? vfs.dirs.has(path.slice(0, -1)) : vfs.has(path);
        if (exists) await store.save(path, vfs.get(path) ?? '');
        else await store.remove(path);
        if (exists && (vfs.get(path) ?? '').length > BIG_FILE) channel.send('refetch', { path });
      } catch (e) {
        $('saved').textContent = `Not saved: ${e.message}`;
        $('saved').className = 'error';
        pendingSaves--;
        return;
      }
      pendingSaves--;
      showSaved();
    });
  });

  // ------------------------------------------------- class controls (teacher) --
  let readOnlyView = false; // the workspace has closed
  // an archived class (the term has ended): students can look and download, not change
  if (info.archived && info.role === 'student') {
    readOnlyView = true;
    editor.updateOptions({ readOnly: true });
    const note = document.createElement('div');
    note.className = 'archived-bar';
    note.textContent = '📦 This class has ended, so this workspace is read-only. You can still open, run and download your files.';
    document.body.prepend(note);
  }
  const stateListeners = []; // other parts that follow lock / test mode / timer
  let raiseHand = null; // set in student mode
  let reportRun = () => {}; // student mode: tell the teacher's live grid how the last run went
  let steps = null; // 🪜 the student's steps bar
  let presenceExtra = {}; // more for the teacher's live views, e.g. 🪜 steps done
  let retrack = () => {};
  // Lock screens, test mode and a countdown, set on the teacher's class page.
  function setupClassState() {
    const isStudent = (info.role === 'student' && !ownTeacherSpace) || isPartner;
    const pill = document.createElement('span');
    pill.className = 'timer-pill';
    pill.hidden = true;
    $('idle').before(pill);
    const testPill = document.createElement('span');
    testPill.className = 'pill wait';
    testPill.textContent = '📝 Test mode';
    testPill.hidden = true;
    pill.before(testPill);
    const lock = document.createElement('div');
    lock.className = 'overlay lock-screen';
    lock.hidden = true;
    lock.innerHTML = '<div class="lock-card"><div class="lock-icon">🔒</div><h2>Eyes on your teacher</h2><p class="lock-msg"></p><p class="muted small">Your teacher has paused all screens. Your work is saved.</p></div>';
    document.body.append(lock);
    // keys go nowhere while the screen is locked
    window.addEventListener(
      'keydown',
      (ev) => {
        if (!lock.hidden) {
          ev.preventDefault();
          ev.stopPropagation();
        }
      },
      true,
    );
    let tick = null;
    let ding = false;
    let testOn = false;
    const apply = (st) => {
      if (!st) return;
      for (const fn of stateListeners) fn(st);
      lastState = st;
      // ⏰ timetable: closed outside lesson times
      const tt = isStudent && on('timetable') && st.timetable?.on ? ttStatus(st.timetable) : null;
      const closed = !!tt && !tt.open;
      const locked = isStudent && (!!st.locked || closed);
      lock.hidden = !locked;
      lock.querySelector('.lock-msg').textContent = st.locked ? st.lockMessage || '' : closed ? closedMessage(tt) : '';
      editor.updateOptions({ readOnly: locked || readOnlyView });
      term.options.disableStdin = locked;
      if (locked) document.activeElement?.blur?.();
      const goal = $('objective');
      if (goal) {
        goal.hidden = !st.objective || !on('objective');
        goal.querySelector('span').textContent = st.objective || '';
      }
      if (isStudent && on('steps')) {
        if (!steps) {
          steps = stepsBar({
            storageKey: `classcode_steps_${wsId}`,
            run: async (input) => {
              if (!active || !/\.py$/i.test(active)) return null;
              const dir = active.includes('/') ? active.slice(0, active.lastIndexOf('/') + 1) : '';
              const files = vfs.entries().filter(([p, c]) => p.startsWith(dir) && !isDataUrl(c) && String(c).length < 200000).slice(0, 60);
              return (await import('./contest.js')).runFiles(files, active, input, 10000);
            },
            onDone: (ids) => {
              presenceExtra = { who: user.displayName, steps: ids };
              retrack();
            },
          });
          $('objective').after(steps.el);
        }
        steps.set(st.steps || []);
      }
      const test = !!st.testMode;
      testOn = test;
      testPill.hidden = !test;
      if (isStudent) {
        $('viewLearn').hidden = test || ![...$('learnView').children].some((c) => c.childElementCount);
        if (test && !$('learnView').hidden) sideView('files');
      }
      clearInterval(tick);
      pill.hidden = !st.timerEnd;
      if (st.timerEnd) {
        const paint = () => {
          const left = Math.max(0, Math.round((new Date(st.timerEnd) - Date.now()) / 1000));
          const m = Math.floor(left / 60);
          pill.textContent = left ? `⏱ ${st.timerLabel ? st.timerLabel + ' ' : ''}${m}:${String(left % 60).padStart(2, '0')}` : `⏱ ${st.timerLabel || 'Timer'}: time's up`;
          pill.classList.toggle('urgent', left <= 60);
          if (!left) {
            clearInterval(tick);
            if (ding) pill.classList.add('flash');
          }
          ding = true;
        };
        ding = new Date(st.timerEnd) > Date.now();
        paint();
        tick = setInterval(paint, 1000);
      }
    };
    let lastState = null;
    classChannel.on('state', apply);
    backend.classState(info.classId).then(apply).catch(() => {});
    // the timetable opens and closes the class as the clock moves
    if (isStudent) setInterval(() => lastState?.timetable?.on && apply({ ...lastState }), 30000);
    // test mode: note when a student's page is hidden (another tab or app)
    if (isStudent && on('focuslog')) watchFocus({ backend, classId: info.classId, isOn: () => testOn });

    // attendance: the day the student had their workspace open, and roughly how long
    if (isStudent) {
      let last = Date.now();
      for (const ev of ['keydown', 'mousedown', 'touchstart']) window.addEventListener(ev, () => (last = Date.now()), { capture: true, passive: true });
      const ping = () => backend.markPresent(wsId).catch(() => {});
      ping();
      setInterval(() => Date.now() - last < 5 * 60000 && ping(), 5 * 60000);
    }
  }

  // ------------------------------------------------------------------- help --
  // The help robot (stored answers, nothing sent anywhere) and help requests to the class's teachers.
  // the open file, for the AI helper
  function aiOpenFile() {
    return active && !isDataUrl(vfs.get(active) || '') ? { path: active, code: vfs.get(active) || '' } : null;
  }
  const aiOn = () => on('aihelper') && typeof backend.aiHelper === 'function';
  // teachers, admins and owners: add a PDF, and save code from an answer into this workspace
  const aiStaff = ['teacher', 'admin', 'owner'].includes(user?.role);
  const aiSave = (name, text) => {
    const path = clean(name);
    if (!path || badName(path) || vfs.isDir(path)) throw new Error('That file name is not allowed.');
    if (vfs.has(path) && !confirm(`${path} already exists. Replace what is in it?`)) return;
    vfs.set(path, text);
    openFile(path);
  };
  // in their own or model workspace, the AI can see the files and make or change them (Undo in the panel)
  const aiWorkspace =
    aiStaff && (isStarter || ownTeacherSpace)
      ? {
          name: isStarter ? `model workspace of ${info.className}` : `${info.className}, my workspace`,
          list: () => vfs.paths().filter((p) => !isDataUrl(vfs.get(p) || '')).map((p) => ({ path: p, code: vfs.get(p) || '' })),
          write: (name, text) => {
            const path = clean(name);
            if (!path || badName(path) || vfs.isDir(path)) throw new Error('that file name is not allowed');
            const old = vfs.get(path);
            vfs.set(path, text);
            openFile(path);
            return old;
          },
          remove: (path) => vfs.delete(path),
        }
      : undefined;
  const aiPanel = () => aiHelperPanel({ backend, getFile: aiOpenFile, staff: aiStaff, saveFile: aiStaff ? aiSave : undefined, workspace: aiWorkspace });
  // Teachers (and teachers' own spaces) get a Help tab with just the AI helper.
  function setupAiOnly() {
    $('viewHelp').hidden = false;
    $('viewHelp').title = 'The AI helper';
    let ai = null;
    $('viewHelp').addEventListener('click', () => (ai ? ai.refresh() : $('helpView').append((ai = aiPanel()).el)));
  }

  function setupHelp() {
    $('viewHelp').hidden = false;
    const box = $('helpView');
    const el = (tag, attrs = {}, ...kids) => {
      const e = document.createElement(tag);
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null || v === false) continue;
        if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
        else if (k === 'class') e.className = v;
        else e.setAttribute(k, v === true ? '' : v);
      }
      for (const c of kids.flat()) if (c != null && c !== false) e.append(c);
      return e;
    };
    const botTab = el('button', { class: 'seg active', type: 'button' }, '🤖 Quick answers');
    const askTab = el('button', { class: 'seg', type: 'button' }, '🙋 Ask a teacher');
    const botPane = el('div', { class: 'help-pane' });
    const askPane = el('div', { class: 'help-pane', hidden: true });
    const pick = (which) => {
      botPane.hidden = which !== 'bot';
      askPane.hidden = which !== 'ask';
      aiPane.hidden = which !== 'ai';
      botTab.classList.toggle('active', which === 'bot');
      askTab.classList.toggle('active', which === 'ask');
      aiTab.classList.toggle('active', which === 'ai');
      if (which === 'ask') {
        unread(false);
        load();
      }
    };
    botTab.onclick = () => pick('bot');
    askTab.onclick = () => pick('ask');
    // ✨ the AI helper (a third tab, when the school hasn't switched it off)
    const aiTab = el('button', { class: 'seg', type: 'button' }, '✨ AI helper');
    const aiPane = el('div', { class: 'help-pane', hidden: true });
    let ai = null;
    aiTab.hidden = !aiOn();
    aiTab.onclick = () => {
      pick('ai');
      if (!ai) aiPane.append((ai = aiPanel()).el);
      else ai.refresh();
    };

    // the robot
    let lastQuestion = '';
    const chat = chatBox({
      intro: "Hi! I'm the ClassCode help robot 🤖. I know the answers to common questions about ClassCode and common errors. Can't find your answer? Use **🙋 Ask a teacher**.",
      suggestions: STUDENT_TOPICS,
      placeholder: 'Ask a question… (Enter to send)',
      send: async (text) => {
        lastQuestion = text;
        return answer(text, { signedIn: true });
      },
      footer: el(
        'div',
        { class: 'ai-foot' },
        el('button', {
          class: 'btn small',
          type: 'button',
          onclick: () => {
            if (lastQuestion && !msg.value) msg.value = lastQuestion;
            pick('ask');
            msg.focus();
          },
        }, 'Still stuck? 🙋 Ask a teacher'),
      ),
    });
    botPane.append(chat.el);

    // asking a teacher
    const msg = el('textarea', { rows: 3, maxlength: 2000, placeholder: 'What do you need help with? e.g. "My loop never stops" or "I don\'t understand question 2"' });
    const where = el('input', { type: 'checkbox', checked: true });
    const whereText = el('span', {});
    const spot = () => {
      const pos = editor.getPosition();
      return active && !isDataUrl(vfs.get(active) || '') ? { filePath: active, line: pos?.lineNumber || null } : { filePath: null, line: null };
    };
    const showSpot = () => {
      const s = spot();
      whereText.textContent = s.filePath ? ` Show where I am: ${s.filePath}, line ${s.line}` : ' (open a file to show where you are)';
      where.disabled = !s.filePath;
    };
    editor.onDidChangeCursorPosition(() => !askPane.hidden && showSpot());
    const note = el('p', { class: 'small muted' });
    const sendBtn = el('button', { class: 'btn primary small', type: 'submit' }, 'Send to my teacher');
    const list = el('div', { class: 'help-list' });
    const form = el(
      'form',
      {
        class: 'help-ask',
        onsubmit: async (ev) => {
          ev.preventDefault();
          if (!msg.value.trim()) return msg.focus();
          sendBtn.disabled = true;
          note.className = 'small muted';
          try {
            const s = where.checked ? spot() : { filePath: null, line: null };
            await backend.askTeacher({ workspaceId: wsId, message: msg.value, ...s });
            msg.value = '';
            raiseHand?.();
            note.textContent = 'Sent ✓ Your teacher will reply here.';
            await load();
          } catch (e) {
            note.textContent = e.message;
            note.className = 'small error';
          }
          sendBtn.disabled = false;
        },
      },
      msg,
      el('label', { class: 'inline small' }, where, whereText),
      el('div', { class: 'row' }, sendBtn),
      note,
    );
    msg.addEventListener('keydown', (ev) => ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey) && form.requestSubmit());
    askPane.append(form, el('div', { class: 'small muted help-mine' }, 'My requests'), list);
    box.append(el('div', { class: 'segs help-segs' }, botTab, askTab, aiTab), botPane, askPane, aiPane);
    if (on('helpers') && info.classId) box.append(peerHelpers({ backend, classId: info.classId, me: user }));

    let sig = '';
    async function load() {
      showSpot();
      let items;
      try {
        items = await backend.helpRequests(info.classId);
      } catch {
        return;
      }
      const next = JSON.stringify(items);
      if (next === sig || [...list.querySelectorAll('textarea')].some((t) => t.value.trim())) return;
      sig = next;
      list.replaceChildren(
        ...(items.length
          ? items.map((r) => requestView(r, { backend, asTeacher: false, onChange: () => ((sig = ''), load()) }))
          : [el('p', { class: 'muted small' }, 'No requests yet.')]),
      );
    }
    // a dot on the Help tab when a teacher has replied and the student isn't looking
    const unread = (on) => {
      $('viewHelp').classList.toggle('unread', on);
      askTab.textContent = on ? '🙋 Ask a teacher ●' : '🙋 Ask a teacher';
    };
    classChannel.on('help-reply', ({ workspaceId } = {}) => {
      if (workspaceId !== wsId) return;
      sig = '';
      load();
      if ($('helpView').hidden || askPane.hidden) unread(true);
    });
    setInterval(() => !document.hidden && !$('helpView').hidden && !askPane.hidden && load(), 20000);
    $('viewHelp').addEventListener('click', () => !askPane.hidden && unread(false));
    load();
  }

  // ------------------------------------------------------ publish a website --
  // A snapshot of the student's web page (and the pages next to it) goes to its
  // own link; publishing again updates it.
  function setupPublish() {
    $('publishBtn').hidden = false;
    const siteLink = (slug) =>
      /(^|\.)classcode\.net$/i.test(location.hostname) ? `${location.origin}/show/${slug}` : new URL(`show.html?site=${slug}`, location.href).href;
    const slugOf = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
    $('publishBtn').onclick = async () => {
      const pagesList = vfs.paths().filter((p) => /\.html?$/i.test(p));
      if (!pagesList.length) return alert('Make a web page first (for example index.html), then publish it.');
      const box = document.createElement('div');
      box.className = 'overlay light';
      box.innerHTML = `<form class="card publish-card">
        <div class="row spread"><h2>🌐 Publish your web page</h2><button type="button" class="icon close" title="Close">✕</button></div>
        <p class="muted small">Anyone with the link can see the page, so don't put personal information (like your full name, address or phone number) on it. Publishing makes a copy: after you change your page, publish again to update it.</p>
        <label>Page<select name="entry"></select></label>
        <label>Title<input name="title" maxlength="80" required></label>
        <label>Link<span class="slug-line"><span class="muted small prefix"></span><input name="slug" maxlength="40" required pattern="[a-z0-9]([a-z0-9-]{1,38}[a-z0-9])" title="lowercase letters, numbers and dashes"></span></label>
        <label class="inline"><input type="checkbox" name="gallery" checked> Show it in my class's gallery</label>
        <p class="error" hidden></p>
        <div class="row"><button class="btn primary" type="submit">Publish</button><span class="mine muted small"></span></div>
        <div class="result" hidden></div></form>`;
      document.body.append(box);
      const f = box.querySelector('form');
      const err = box.querySelector('.error');
      box.querySelector('.close').onclick = () => box.remove();
      box.addEventListener('click', (e) => e.target === box && box.remove());
      const pick = f.entry;
      for (const p of pagesList) pick.append(new Option(p, p));
      pick.value = active && /\.html?$/i.test(active) ? active : pagesList.find((p) => /(^|\/)index\.html?$/i.test(p)) || pagesList[0];
      box.querySelector('.prefix').textContent = siteLink('').replace(/^https?:\/\//, '');
      const fillTitle = () => {
        const t = new DOMParser().parseFromString(vfs.get(pick.value) || '', 'text/html').title.trim();
        f.title.value = t || pick.value.replace(/(^|.*\/)([^/]+)\.html?$/i, '$2');
        if (!f.slug.dataset.touched) f.slug.value = slugOf(`${f.title.value}-${shellIdentity.user}`);
      };
      pick.onchange = fillTitle;
      f.slug.oninput = () => (f.slug.dataset.touched = '1');
      fillTitle();
      // pages published before: pick one to update it
      backend.classGallery(info.classId).then((list) => {
        const mine = list.filter((x) => x.mine);
        if (!mine.length) return;
        const m = box.querySelector('.mine');
        m.append('Update: ');
        for (const x of mine) {
          const a = document.createElement('a');
          a.href = '#';
          a.textContent = x.slug;
          a.onclick = (e) => {
            e.preventDefault();
            f.slug.value = x.slug;
            f.slug.dataset.touched = '1';
            f.title.value = x.title;
          };
          m.append(a, ' ');
        }
      }).catch(() => {});
      f.onsubmit = async (e) => {
        e.preventDefault();
        err.hidden = true;
        const btn = f.querySelector('button[type=submit]');
        btn.disabled = true;
        try {
          // the chosen page and every page in its folder (so links between them work)
          const folder = pick.value.includes('/') ? pick.value.slice(0, pick.value.lastIndexOf('/') + 1) : '';
          const pages = {};
          for (const p of pagesList.filter((x) => x.startsWith(folder))) pages[p] = pageHtml(p);
          const size = JSON.stringify(pages).length;
          if (size > 3_800_000) throw new Error('These pages are too big to publish (about 3.5 MB at most). Use smaller pictures.');
          const r = await backend.publishSite({ workspaceId: wsId, slug: f.slug.value, title: f.title.value, entry: pick.value, pages, gallery: f.gallery.checked });
          const link = siteLink(r.slug);
          const res = box.querySelector('.result');
          res.hidden = false;
          res.innerHTML = '<strong>Published ✓</strong> <a target="_blank" rel="noopener"></a> <button type="button" class="btn small">Copy link</button>';
          res.querySelector('a').href = link;
          res.querySelector('a').textContent = link.replace(/^https?:\/\//, '');
          res.querySelector('button').onclick = () => navigator.clipboard?.writeText(link);
        } catch (x) {
          err.textContent = x.message;
          err.hidden = false;
        }
        btn.disabled = false;
      };
    };
  }

  // -------------------------------------------------------- show my screen --
  // A teacher, in their own workspace for the class, shows their editor live on
  // every student's screen (read-only, in a window students can shrink).
  function setupScreenShare() {
    const isStudent = (info.role === 'student' && !ownTeacherSpace) || isPartner;
    if (ownTeacherSpace) {
      const btn = document.createElement('button');
      btn.className = 'btn small share-btn';
      btn.title = "Show your editor live on every student's screen";
      btn.textContent = '📺 Show my screen';
      $('idle').after(btn);
      let sharing = false;
      let timer = null;
      let beat = null;
      const snapshot = () => {
        const content = active && vfs.has(active) ? vfs.get(active) : '';
        const pos = editor.getPosition();
        return {
          teacher: user.displayName,
          path: active || '',
          content: isDataUrl(content) ? '' : content.slice(0, 60000),
          picture: isDataUrl(content),
          line: pos?.lineNumber || 1,
          top: editor.getScrollTop(),
        };
      };
      const send = () => {
        clearTimeout(timer);
        timer = setTimeout(() => sharing && classChannel.send('screen', snapshot()), 200);
      };
      const stop = () => {
        sharing = false;
        clearInterval(beat);
        classChannel.send('screen-stop', {});
        btn.textContent = '📺 Show my screen';
        btn.classList.remove('on');
      };
      btn.onclick = () => {
        if (sharing) return stop();
        sharing = true;
        btn.textContent = '⏹ Stop showing';
        btn.classList.add('on');
        send();
        beat = setInterval(() => classChannel.send('screen', snapshot()), 4000); // for students who open their workspace later
      };
      editor.onDidChangeModelContent(send);
      editor.onDidChangeCursorPosition(send);
      editor.onDidScrollChange(send);
      editor.onDidChangeModel(send);
      window.addEventListener('pagehide', () => sharing && classChannel.send('screen-stop', {}));
      return;
    }
    if (!isStudent) return;
    let panel = null;
    let viewer = null;
    let model = null;
    let hidden = false;
    let lastSeen = 0;
    const el = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls || '', textContent: text || '' });
    const build = () => {
      panel = el('div', 'screen-panel');
      const head = el('div', 'screen-head');
      const title = el('strong', 'screen-title');
      const copy = el('button', 'icon', '⧉');
      copy.title = 'Copy the code';
      copy.onclick = () => navigator.clipboard?.writeText(model?.getValue() || '');
      const min = el('button', 'icon', '–');
      min.title = 'Make smaller / bigger';
      min.onclick = () => panel.classList.toggle('mini');
      const close = el('button', 'icon', '✕');
      close.title = 'Hide (it comes back when your teacher shows something new)';
      close.onclick = () => {
        hidden = true;
        panel.hidden = true;
      };
      // 🧑‍🏫 code-along: copy the teacher's line, or every line they added since you last copied
      const along = el('span', 'along');
      along.hidden = !on('codealong');
      const lineBtn = el('button', 'btn small', '⤵ Line');
      lineBtn.title = "Put the line your teacher is on into your code, below your cursor";
      lineBtn.onclick = () => {
        const text = model?.getLineContent(Math.min(shown.line || 1, model.getLineCount())) || '';
        if (text.trim()) insertLines([text]);
      };
      const newBtn = el('button', 'btn small', '⤵ New lines');
      newBtn.title = 'Put every line your teacher added since you last copied into your code, below your cursor';
      newBtn.onclick = () => {
        const lines = (model?.getValue() || '').split('\n');
        const fresh = addedLines(copiedFrom.split('\n'), lines).map((i) => lines[i]).filter((l) => l.trim());
        if (!fresh.length) return flash(newBtn, 'Nothing new');
        insertLines(fresh);
        copiedFrom = model.getValue();
      };
      along.append(lineBtn, newBtn);
      head.append(title, el('span', 'spacer'), along, copy, min, close);
      const body = el('div', 'screen-body');
      panel.append(head, body);
      document.body.append(panel);
      model = monaco.editor.createModel('', 'plaintext');
      viewer = monaco.editor.create(body, { model, readOnly: true, theme: 'vs', minimap: { enabled: false }, automaticLayout: true, fontSize: 14, scrollBeyondLastLine: false, lineNumbers: 'on', renderLineHighlight: 'all', domReadOnly: true });
    };
    let lastPath = '';
    let shown = {};
    let copiedFrom = '';
    let marks = [];
    const flash = (btn, text) => {
      const was = btn.textContent;
      btn.textContent = text;
      setTimeout(() => (btn.textContent = was), 1200);
    };
    const insertLines = (lines) => {
      if (!active || editor.getOption(monaco.editor.EditorOption.readOnly)) return alert('Open one of your files first, and put your cursor where the code should go.');
      const m = editor.getModel();
      const at = editor.getPosition()?.lineNumber || m.getLineCount();
      const empty = !m.getLineContent(at).trim();
      const text = lines.join('\n');
      const range = empty ? new monaco.Range(at, 1, at, m.getLineMaxColumn(at)) : new monaco.Range(at, m.getLineMaxColumn(at), at, m.getLineMaxColumn(at));
      editor.executeEdits('code-along', [{ range, text: empty ? text : `\n${text}`, forceMoveMarkers: true }]);
      const end = (empty ? at : at + 1) + lines.length - 1;
      editor.setPosition({ lineNumber: end, column: m.getLineMaxColumn(end) });
      editor.focus();
    };
    classChannel.on('screen', (s) => {
      if (!s || typeof s.content !== 'string') return;
      if (!panel) build();
      if (Date.now() - lastSeen > 6000) hidden = false; // a new showing after a pause
      lastSeen = Date.now();
      panel.hidden = hidden;
      panel.querySelector('.screen-title').textContent = `📺 ${s.teacher || 'Teacher'}'s screen${s.path ? ` · ${s.path}` : ''}`;
      if (s.path !== lastPath) {
        lastPath = s.path;
        const lang = monaco.languages.getLanguages().find((l) => (l.extensions || []).some((e) => s.path.toLowerCase().endsWith(e)));
        monaco.editor.setModelLanguage(model, lang?.id || 'plaintext');
      }
      if (model.getValue() !== s.content) {
        const before = model.getValue().split('\n');
        model.setValue(s.picture ? '(a picture)' : s.content);
        // light up the lines that just changed, so students see what to type
        if (on('codealong') && before.length > 1) {
          const now = model.getValue().split('\n');
          marks = viewer.deltaDecorations(marks, addedLines(before, now).slice(0, 40).map((i) => ({ range: new monaco.Range(i + 1, 1, i + 1, 1), options: { isWholeLine: true, className: 'screen-new' } })));
        }
      }
      shown = s;
      viewer.setPosition({ lineNumber: s.line || 1, column: 1 });
      viewer.setScrollTop(s.top || 0);
    });
    classChannel.on('screen-stop', () => {
      if (panel) panel.hidden = true;
      hidden = false;
      lastSeen = 0;
    });
  }

  // ----------------------------------------------------------- code history --
  async function showHistory() {
    const path = selected && !selected.dir ? selected.path : active;
    if (!path || isDataUrl(vfs.get(path) || '')) return alert('Pick a code or text file first, then press 🕘 to see its earlier versions.');
    const box = document.createElement('div');
    box.className = 'overlay light history';
    box.innerHTML = '<div class="card history-card"><div class="row spread"><h2></h2><span class="row"><button class="btn small play">▶ Replay</button><select class="speed" aria-label="Replay speed"><option value="1800">Slow</option><option value="900" selected>Normal</option><option value="350">Fast</option></select><button class="icon close" title="Close">✕</button></span></div><p class="muted small note"></p><input type="range" class="scrub" min="0" value="0" aria-label="Timeline: oldest on the left, newest on the right" hidden><div class="history-body"><ul class="versions"></ul><div class="diff"></div></div><div class="row"><button class="btn primary restore" disabled>Restore this version</button><span class="muted small which"></span></div></div>';
    document.body.append(box);
    const q = (s) => box.querySelector(s);
    q('h2').textContent = `🕘 History of ${path}`;
    let diff = null;
    let timer = null;
    const close = () => {
      clearInterval(timer);
      diff?.dispose();
      box.remove();
    };
    q('.close').onclick = close;
    box.addEventListener('click', (e) => e.target === box && close());
    let versions;
    try {
      versions = await backend.fileHistory(wsId, path);
    } catch (e) {
      q('.note').textContent = e.message;
      return;
    }
    const now = vfs.get(path) ?? '';
    q('.note').textContent = versions.length
      ? 'Earlier versions are kept automatically while you work (about one a minute, the last 60). Left: the old version. Right: the file now.'
      : 'No earlier versions yet. They are kept automatically as the file changes (about one a minute).';
    if (!versions.length) {
      q('.play').hidden = true;
      return;
    }
    const lang = modelFor(path).getLanguageId();
    const original = monaco.editor.createModel('', lang);
    const current = monaco.editor.createModel(now, lang);
    diff = monaco.editor.createDiffEditor(q('.diff'), { readOnly: true, automaticLayout: true, renderSideBySide: innerWidth > 800, minimap: { enabled: false }, originalEditable: false });
    diff.setModel({ original, modified: current });
    const origDispose = diff.dispose.bind(diff);
    diff.dispose = () => {
      origDispose();
      original.dispose();
      current.dispose();
    };
    let pick = -1;
    const scrub = q('.scrub');
    scrub.max = String(versions.length - 1);
    scrub.hidden = versions.length < 2;
    const stop = () => {
      clearInterval(timer);
      timer = null;
      q('.play').textContent = '▶ Replay';
    };
    scrub.oninput = () => {
      stop();
      show(versions.length - 1 - Number(scrub.value));
    };
    const show = (i) => {
      pick = i;
      scrub.value = String(versions.length - 1 - i);
      original.setValue(versions[i].content);
      for (const [j, li] of [...q('.versions').children].entries()) li.classList.toggle('active', j === i);
      q('.restore').disabled = false;
      q('.which').textContent = `Version from ${new Date(versions[i].savedAt).toLocaleString()}`;
    };
    q('.versions').replaceChildren(
      ...versions.map((v, i) => {
        const li = document.createElement('li');
        const d = new Date(v.savedAt);
        li.textContent = `${d.toLocaleDateString([], { day: 'numeric', month: 'short' })} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}${v.deleted ? ' (deleted)' : ''} · ${v.content.split('\n').length} lines`;
        li.onclick = () => {
          stop();
          show(i);
        };
        pressable(li);
        return li;
      }),
    );
    show(0);
    // Replay: from the oldest version to now, like watching the code being written
    // (from where the timeline is, or from the start; press again to pause)
    q('.play').onclick = () => {
      if (timer) return stop();
      let i = pick <= 0 ? versions.length - 1 : pick;
      show(i);
      q('.play').textContent = '⏸ Pause';
      const tick = () => {
        if (--i < 0) return stop();
        show(i);
      };
      timer = setInterval(tick, Number(q('.speed').value));
      q('.speed').onchange = () => {
        if (!timer) return;
        clearInterval(timer);
        timer = setInterval(tick, Number(q('.speed').value));
      };
    };
    q('.restore').onclick = () => {
      if (pick < 0 || !confirm(`Put this version of ${path} back? The file as it is now is kept in the history too.`)) return;
      vfs.set(path, versions[pick].content, 'shell');
      openFile(path);
      close();
    };
  }

  // ------------------------------------------------------------ assignments --
  let sideView = () => {}; // set by setupWorkbench
  function setupWork() {
    $('viewWork').hidden = false;
    const box = $('workView');
    let items = [];
    let openId = params.get('assignment');
    const full = new Map(); // id -> the whole assignment (instructions, starter files, checks)
    const lastChecks = new Map();
    const get = async (id) => full.get(id) || full.set(id, await backend.getAssignment(id)).get(id);
    const esc = (s) => String(s ?? '');
    const el = (tag, attrs = {}, ...kids) => {
      const e = document.createElement(tag);
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null || v === false) continue;
        if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
        else if (k === 'class') e.className = v;
        else e.setAttribute(k, v === true ? '' : v);
      }
      for (const c of kids.flat()) if (c != null && c !== false) e.append(c);
      return e;
    };
    const statusText = (a) => {
      const s = a.mine;
      const past = a.dueAt && new Date(a.dueAt) < new Date();
      if (s?.status === 'returned') return ['Returned', 'on'];
      if (s?.status === 'turned_in') return [a.dueAt && s.turnedInAt > a.dueAt ? 'Handed in late' : 'Handed in', 'blue'];
      if (past) return ['Missing', 'bad'];
      return ['To do', ''];
    };
    const folderOf = (a) => (a.folder ? a.folder.replace(/\/+$/, '') : '');
    const filesOf = (a) => {
      const f = folderOf(a);
      return vfs
        .paths()
        .filter((p) => !f || p === f || p.startsWith(f + '/'))
        .map((path) => ({ path, content: vfs.get(path) }));
    };

    async function start(a) {
      const x = await get(a.id);
      const f = folderOf(x);
      if (f) vfs.mkdir(f, 'editor');
      let first = null;
      let added = 0;
      for (const sf of x.starter || []) {
        const path = (f ? f + '/' : '') + sf.path;
        if (sf.path.endsWith('/')) {
          vfs.mkdir(path.slice(0, -1), 'editor');
          continue;
        }
        if (!vfs.has(path)) {
          vfs.set(path, sf.content, 'editor');
          added++;
        }
        first ||= path;
      }
      sideView('files');
      if (first) openFile(first);
      if (!added && !(x.starter || []).length && f) alert(`Made the folder ${f}/. Put your work for "${x.title}" in it.`);
    }

    // ↺ put the task's starter files back as they were (the old versions stay in Code history)
    async function startAgain(a) {
      const x = await get(a.id);
      const f = folderOf(x);
      const files = (x.starter || []).filter((sf) => !sf.path.endsWith('/'));
      if (!files.length) return;
      if (!confirm(`Start "${x.title}" again?\n\nThese files go back to how they were at the start:\n${files.map((sf) => '• ' + (f ? f + '/' : '') + sf.path).join('\n')}\n\nYour old code is kept in 🕘 Code history, and your other files are not touched.`)) return;
      if (f) vfs.mkdir(f, 'editor');
      for (const sf of files) vfs.set((f ? f + '/' : '') + sf.path, sf.content, 'reset');
      sideView('files');
      openFile((f ? f + '/' : '') + files[0].path);
      return x.title;
    }

    // Runs each check in a copy of the files, so nothing the program writes changes the real ones.
    // list: run these instead of the assignment's checks (the hidden ones: only what was printed is kept)
    async function runChecks(a, out, list) {
      const x = await get(a.id);
      const f = folderOf(x);
      const file = (f ? f + '/' : '') + x.testFile;
      if (!vfs.has(file)) throw new Error(`There is no ${file} to check yet.`);
      const how = commandFor(file);
      if (how instanceof Error || how === 'preview') throw new Error(`${file} can't be checked automatically.`);
      const copy = new VFS();
      copy.load(vfs.entries().map(([path, content]) => ({ path, content })));
      let printed = '';
      const s = new Session({ write: (d) => (printed += d), vfs: copy, onPreview() {}, compileTs, ...shellIdentity });
      s.cwd = f;
      const results = [];
      const norm = (t) => t.replace(/\x1b\[2mStarting Python\.\.\.\x1b\[0m\n?/g, '').replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').replace(/\r/g, '').split('\n').map((l) => l.replace(/\s+$/, '')).join('\n').trim();
      try {
        for (const [i, t] of (list || x.tests).entries()) {
          const name = t.name || `Check ${i + 1}`;
          out?.(`Running ${name}…`);
          printed = '';
          s.sink = (d) => (printed += d);
          const timer = setTimeout(() => s.running?.kill(), 60000); // the first Python run also loads Python
          try {
            await s.runCommandArgs([...how.split(' '), x.testFile], t.input ? t.input.replace(/\n?$/, '\n') : '');
          } finally {
            clearTimeout(timer);
            s.sink = null;
          }
          // input() echoes the prompt text; compare only what the program printed
          const got = norm(printed);
          const want = norm(t.expected || '');
          const pass = t.match === 'contains' ? got.includes(want) : got === want;
          results.push(list ? { id: t.id, printed: got.slice(0, 20000) } : { name, pass, got: pass ? null : got.slice(0, 4000) });
        }
      } finally {
        s.dispose();
      }
      return results;
    }

    async function draw() {
      const list = el('ul', { class: 'materials compact work-list' });
      if (!items.length) list.append(el('li', { class: 'muted small mat-empty' }, 'No assignments yet.'));
      for (const a of items) {
        const [label, cls] = statusText(a);
        const isOpen = openId === a.id;
        const li = el(
          'li',
          { class: 'mat' + (isOpen ? ' open' : '') },
          el(
            'button',
            { class: 'mat-head', type: 'button', onclick: () => ((openId = isOpen ? null : a.id), draw()) },
            el('span', { class: 'mat-icon' }, a.kind === 'quiz' ? '❓' : '💻'),
            el('span', { class: 'mat-text' }, el('strong', {}, a.title), el('span', { class: 'small' }, el('span', { class: `pill ${cls}` }, label), a.dueAt ? ' due ' + new Date(a.dueAt).toLocaleDateString([], { day: 'numeric', month: 'short' }) : '')),
          ),
        );
        if (isOpen) li.append(detail(a));
        list.append(li);
      }
      box.replaceChildren(list);
    }

    function detail(a) {
      const s = a.mine;
      const note = el('div', { class: 'small work-note' });
      const say = (t, bad) => {
        note.textContent = t;
        note.className = 'small work-note' + (bad ? ' error' : '');
      };
      const act = (fn) => async (ev) => {
        const b = ev.currentTarget;
        b.disabled = true;
        try {
          await fn();
        } catch (e) {
          say(e.message, true);
        }
        b.disabled = false;
      };
      const d = el('div', { class: 'mat-body work-body' });
      d.append(
        el(
          'button',
          {
            class: 'btn small',
            onclick: act(async () => {
              const x = await get(a.id);
              previewPath = null;
              showFrame();
              fit();
              $('previewName').textContent = `📝 ${x.title}`;
              $('previewFrame').srcdoc = noteHtml(`# ${x.title}\n\n${x.dueAt ? `**Due:** ${new Date(x.dueAt).toLocaleString()}  \n` : ''}**Points:** ${x.points}\n\n${x.instructions || ''}`);
            }),
          },
          '📄 Instructions',
        ),
      );
      if (a.kind === 'quiz') {
        d.append(el('a', { class: 'btn small primary', href: `./#/assignment/${a.id}`, target: '_blank' }, s?.status === 'turned_in' || s?.status === 'returned' ? 'See the quiz ↗' : 'Do the quiz ↗'));
      } else {
        const handedIn = s?.status === 'turned_in';
        if (!handedIn) d.append(el('button', { class: 'btn small', title: 'Get the folder and starter files (files you already have are kept)', onclick: act(() => start(a)) }, folderOf(a) ? `▶ Start (${folderOf(a)}/)` : '▶ Start'));
        get(a.id)
          .then(async (x) => {
            if (!handedIn && on('startagain') && (x.starter || []).some((sf) => !sf.path.endsWith('/')))
              d.children[1]?.after(el('button', { class: 'btn small', title: 'Put the starter code back (your old code stays in Code history)', onclick: act(async () => { const t = await startAgain(a); if (t) say(`↺ ${t} is back to its starter code.`); }) }, '↺ Start again'));
            // 🔒 hidden checks: answers stay on the server
            const hidden = x.testFile ? await backend.hiddenChecks?.(a.id).catch(() => []) : [];
            if (hidden?.length && on('hiddenchecks'))
              d.insertBefore(
                hiddenChecksBox({
                  backend,
                  a: x,
                  hidden,
                  run: (list) => runChecks(a, say, list).then((r) => (say(''), r)),
                  onResult: (r) => reportRun({ s: r.passed === r.total ? 'pass' : r.passed ? 'some' : 'fail', checks: `${r.passed}/${r.total}`, at: Date.now() }),
                }),
                note,
              );
            if (!x.tests?.length || !x.testFile) return;
            d.insertBefore(
              el(
                'button',
                {
                  class: 'btn small',
                  onclick: act(async () => {
                    const r = await runChecks(a, say);
                    lastChecks.set(a.id, r);
                    const passed = r.filter((t) => t.pass).length;
                    reportRun({ s: passed === r.length ? 'pass' : passed ? 'some' : 'fail', checks: `${passed}/${r.length}`, at: Date.now() });
                    say(`${passed} of ${r.length} checks passed.` + (r.find((t) => !t.pass) ? ` "${r.find((t) => !t.pass).name}" printed:\n${r.find((t) => !t.pass).got || '(nothing)'}` : ' 🎉'), passed < r.length);
                  }),
                },
                '✔ Run checks',
              ),
              note,
            );
          })
          .catch(() => {});
        if (!handedIn)
          d.append(
            el(
              'button',
              {
                class: 'btn small primary',
                onclick: act(async () => {
                  const files = filesOf(a);
                  if (!files.length) throw new Error(folderOf(a) ? `Your ${folderOf(a)}/ folder is empty. Press Start first.` : 'There are no files to hand in.');
                  const x = await get(a.id);
                  // 🪞 mark yourself first (work with a rubric): the dialog's own Hand in button confirms
                  const selfMark = on('selfmark') && x.rubric?.length;
                  if (x.settings?.checklist?.length) {
                    if (!(await askChecklist(x.settings.checklist))) return;
                  } else if (!selfMark && !confirm(`Hand in "${a.title}"? ${files.length} file${files.length === 1 ? '' : 's'}${folderOf(a) ? ` from ${folderOf(a)}/` : ''} will be sent to your teacher.`)) return;
                  await flushAll();
                  let checks = null;
                  if (x.tests?.length && x.testFile && vfs.has((folderOf(x) ? folderOf(x) + '/' : '') + x.testFile)) {
                    say('Running checks…');
                    checks = await runChecks(a, say).catch(() => null);
                  }
                  let answers;
                  if (selfMark) {
                    const self = await import('./selfmark.js').then((m) => m.askSelfMark(x.rubric));
                    if (!self) return;
                    answers = { __self: self };
                  }
                  const r = await backend.turnIn(a.id, { files, checks, answers });
                  await reload();
                  say(r.late ? 'Handed in (late).' : 'Handed in ✓');
                }),
              },
              s?.status === 'returned' ? '⬆ Hand in again' : '⬆ Hand in',
            ),
          );
        else
          d.append(
            el(
              'button',
              {
                class: 'btn small',
                onclick: act(async () => {
                  if (!confirm('Take back your hand-in so you can change it? Remember to hand it in again.')) return;
                  await backend.unsubmit(a.id);
                  await reload();
                }),
              },
              '↩ Unsubmit',
            ),
          );
      }
      if (s?.status === 'returned') {
        d.append(
          el(
            'div',
            { class: 'work-result' },
            el('strong', {}, s.score == null ? 'Returned' : `Mark: ${s.score} / ${a.points}`),
            s.feedback ? el('div', { class: 'msg-body small' }, esc(s.feedback)) : '',
            s.comments?.length ? el('div', { class: 'muted small' }, `💬 ${s.comments.length} comment${s.comments.length === 1 ? '' : 's'} in your code (lines with a blue mark).`) : '',
          ),
        );
      }
      d.append(note, el('a', { class: 'small', href: `./#/assignment/${a.id}`, target: '_blank' }, 'Open the assignment page ↗'));
      return d;
    }

    async function reload() {
      items = await backend.listAssignments(info.classId);
      setLineComments(items.filter((a) => a.mine?.comments?.length).flatMap((a) => a.mine.comments.map((c) => ({ ...c, assignment: a.title, who: 'Teacher' }))));
      await draw();
    }
    $('viewWork').addEventListener('click', () => reload().catch(() => {}));
    reload()
      .then(() => {
        if (params.get('assignment') && items.some((a) => a.id === params.get('assignment'))) sideView('work');
      })
      .catch(() => {});
  }

  // -------------------------------------------------------------- preview --
  let previewPath = null;
  function showPreview(path) {
    path ||= (active && /\.(html?|md|markdown)$/i.test(active) && active) || vfs.paths().find((p) => /\.html?$/i.test(p));
    showFrame();
    fit();
    if (!path || !vfs.has(path)) {
      previewPath = null;
      $('previewName').textContent = 'Preview';
      $('previewFrame').srcdoc = '<body style="font:15px system-ui;color:#667;padding:24px">Create an .html file to see it here.</body>';
      return;
    }
    previewPath = path;
    $('previewName').textContent = `Preview · ${path}`;
    if (isImage(path)) {
      const url = imageUrl(path, vfs.get(path));
      $('previewFrame').srcdoc = `<!doctype html><body style="margin:0;display:grid;place-items:center;min-height:100vh;background:#eef1f6"><img src="${url}" style="max-width:100%;max-height:100vh">`;
      return;
    }
    const fileDir = path.includes('/') ? path.slice(0, path.lastIndexOf('/') + 1) : '';
    if (/\.(md|markdown)$/i.test(path)) {
      // Markdown: shown formatted, like on GitHub (any <script> in it is not run).
      const mdDoc = new DOMParser().parseFromString(
        '<!doctype html><meta charset="utf-8"><style>body{font:16px/1.6 system-ui,sans-serif;max-width:46rem;margin:24px auto;padding:0 20px;color:#1c2333}' +
          'pre{background:#f4f6fb;padding:12px;border-radius:6px;overflow:auto}code{font:14px ui-monospace,Menlo,Consolas,monospace;background:#f4f6fb;padding:1px 4px;border-radius:4px}' +
          'pre code{padding:0}table{border-collapse:collapse}td,th{border:1px solid #dde2ee;padding:4px 10px}img{max-width:100%}blockquote{border-left:4px solid #dde2ee;margin:0;padding-left:14px;color:#667089}</style>' +
          '<body>' +
          marked.parse(vfs.get(path)),
        'text/html',
      );
      for (const sc of mdDoc.querySelectorAll('script')) sc.remove();
      finishPreview(mdDoc, fileDir);
      return;
    }
    const built = pageDoc(path);
    if (built.html) {
      $('previewFrame').srcdoc = built.html;
      return;
    }
    finishPreview(built.doc, built.dir);
  }

  /** The finished HTML of a web page, as the preview shows it (for publishing). */
  function pageHtml(path) {
    const built = pageDoc(path);
    if (built.html) return built.html;
    for (const b of built.doc.querySelectorAll('base')) b.remove();
    inlineImages(built.doc, built.dir);
    isolate(built.doc, built.dir);
    return '<!doctype html>' + built.doc.documentElement.outerHTML;
  }

  // A web page with its own CSS and JS put inside it, ready for a sealed frame.
  function pageDoc(path) {
    const fileDir = path.includes('/') ? path.slice(0, path.lastIndexOf('/') + 1) : '';
    const doc = new DOMParser().parseFromString(vfs.get(path), 'text/html');
    // A page with its own <base href="https://..."> loads relative files from there, not the workspace.
    const authorBase = doc.querySelector('base[href]')?.getAttribute('href') || '';
    if (/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(authorBase)) {
      return { html: '<!doctype html>' + doc.documentElement.outerHTML };
    }
    const dir = authorBase ? resolve(authorBase.replace(/[^/]*$/, '') + 'x', fileDir).replace(/x$/, '') : fileDir;
    // Inline the page's own CSS/JS files so it can run in a sandboxed frame with no access to this site.
    const local = (ref) => {
      if (!ref || /^([a-z]+:|\/\/|#)/i.test(ref)) return null;
      const p = (ref.startsWith('/') ? ref.slice(1) : dir + ref).split(/[?#]/)[0].replace(/^\.\//, '');
      return vfs.has(p) ? vfs.get(p) : null;
    };
    for (const link of doc.querySelectorAll('link[rel~="stylesheet"][href]')) {
      const css = local(link.getAttribute('href'));
      if (css !== null) {
        const style = doc.createElement('style');
        const cssPath = resolve(link.getAttribute('href'), dir) || '';
        style.dataset.ccDir = cssPath.includes('/') ? cssPath.slice(0, cssPath.lastIndexOf('/') + 1) : '';
        style.textContent = css;
        link.replaceWith(style);
      }
    }
    for (const script of doc.querySelectorAll('script[src]')) {
      const js = local(script.getAttribute('src'));
      if (js !== null) {
        script.removeAttribute('src');
        script.textContent = js;
      }
    }
    return { doc, dir };
  }

  function finishPreview(doc, dir) {
    for (const b of doc.querySelectorAll('base')) b.remove(); // relative addresses are handled below
    inlineImages(doc, dir);
    isolate(doc, dir);
    $('previewFrame').srcdoc = '<!doctype html>' + doc.documentElement.outerHTML;
  }

  // A link in the preview to another page of the workspace opens that page.
  window.addEventListener('message', (ev) => {
    if (ev.source !== $('previewFrame').contentWindow) return;
    const page = ev.data && ev.data.ccPage;
    if (typeof page === 'string' && vfs.has(page)) showPreview(page);
  });

  // ---- images inside the preview ----
  // The preview is a sealed frame that can't reach workspace files by URL, so
  // pictures are put straight into the page: <img src>, CSS url(...), and images
  // a script loads (new Image(), img.src = 'player.png') all find them.
  const resolve = (ref, baseDir) => {
    if (!ref || /^([a-z][a-z0-9+.-]*:|\/\/|#)/i.test(ref)) return null;
    const parts = (ref.startsWith('/') ? ref.slice(1) : baseDir + ref).split(/[?#]/)[0].split('/');
    const out = [];
    for (const seg of parts) {
      if (seg === '..') out.pop();
      else if (seg && seg !== '.') out.push(seg);
    }
    try {
      return decodeURIComponent(out.join('/'));
    } catch {
      return out.join('/');
    }
  };
  const imageFor = (ref, baseDir) => {
    const p = resolve(ref, baseDir);
    return p && vfs.has(p) ? imageUrl(p, vfs.get(p)) : null;
  };
  const rewriteCss = (css, baseDir) =>
    css.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (m, q, ref) => {
      const url = imageFor(ref.trim(), baseDir);
      return url ? `url("${url}")` : m;
    });

  // The preview frame would otherwise resolve addresses against this website,
  // so a page's <img src="logo.png"> could show the site's own logo and a
  // "#top" link would reload the workspace inside the preview. Giving the page
  // its own address (about:srcdoc) makes #links, :target and hashchange work
  // as usual, and files that aren't in the workspace simply fail to load.
  function isolate(doc, dir) {
    const base = doc.createElement('base');
    base.href = 'about:srcdoc';
    doc.head.prepend(base);
    // links to other workspace pages open them in the preview
    let pageLinks = false;
    for (const a of doc.querySelectorAll('a[href], area[href]')) {
      const p = resolve(a.getAttribute('href'), dir);
      if (p == null) continue;
      if (vfs.has(p)) {
        a.setAttribute('data-cc-page', p);
        pageLinks = true;
      }
    }
    if (pageLinks) {
      const nav = doc.createElement('script');
      nav.textContent =
        "document.addEventListener('click', function (e) { if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey) return;" +
        " var a = e.target.closest && e.target.closest('[data-cc-page]'); if (!a) return; e.preventDefault(); parent.postMessage({ ccPage: a.getAttribute('data-cc-page') }, '*'); });";
      doc.head.append(nav);
    }
  }

  function inlineImages(doc, dir) {
    for (const el of doc.querySelectorAll('img[src], source[src], input[type=image][src], video[poster], link[rel~=icon][href]')) {
      const attr = el.hasAttribute('poster') ? 'poster' : el.tagName === 'LINK' ? 'href' : 'src';
      const url = imageFor(el.getAttribute(attr), dir);
      if (url) el.setAttribute(attr, url);
    }
    for (const el of doc.querySelectorAll('[srcset]')) {
      el.setAttribute(
        'srcset',
        el
          .getAttribute('srcset')
          .split(',')
          .map((part) => {
            const [ref, ...rest] = part.trim().split(/\s+/);
            return [imageFor(ref, dir) || ref, ...rest].join(' ');
          })
          .join(', '),
      );
    }
    for (const el of doc.querySelectorAll('[background]')) {
      const url = imageFor(el.getAttribute('background'), dir);
      if (url) el.setAttribute('background', url);
    }
    for (const style of doc.querySelectorAll('style')) style.textContent = rewriteCss(style.textContent, style.dataset.ccDir ?? dir);
    for (const el of doc.querySelectorAll('[style]')) el.setAttribute('style', rewriteCss(el.getAttribute('style'), dir));
    // Images a script loads by name: give the page a table of workspace pictures.
    const pictures = {};
    let total = 0;
    for (const p of vfs.paths()) {
      if (!isImage(p) || total > 8_000_000) continue;
      const url = imageUrl(p, vfs.get(p));
      if (!url) continue;
      pictures[p] = url;
      total += url.length;
    }
    // ...and text files, so fetch('data.json') works as it would on a web server
    const texts = {};
    let textTotal = 0;
    for (const [p, c] of vfs.entries()) {
      if (isDataUrl(c) || c.length > 256 * 1024 || textTotal > 4_000_000) continue;
      texts[p] = c;
      textTotal += c.length;
    }
    if (doc.querySelector('script')) {
      const patch = doc.createElement('script');
      patch.textContent = `(() => {
  const PICS = ${JSON.stringify(pictures).replace(/</g, '\\u003c')}, TEXTS = ${JSON.stringify(texts).replace(/</g, '\\u003c')}, DIR = ${JSON.stringify(dir)};
  const TYPES = { json: 'application/json', html: 'text/html', htm: 'text/html', css: 'text/css', js: 'text/javascript', csv: 'text/csv', svg: 'image/svg+xml', xml: 'application/xml', md: 'text/markdown' };
  const rel = (v) => typeof v === 'string' && v !== '' && !/^([a-z][a-z0-9+.-]*:|\\/\\/|#)/i.test(v);
  const pathOf = (v) => {
    const out = [];
    for (const s of (v.startsWith('/') ? v.slice(1) : DIR + v).split(/[?#]/)[0].split('/')) s === '..' ? out.pop() : s && s !== '.' && out.push(s);
    try { return decodeURIComponent(out.join('/')); } catch (e) { return out.join('/'); }
  };
  const realFetch = self.fetch.bind(self);
  self.fetch = (input, init) => {
    const u = typeof input === 'string' ? input : input instanceof URL ? input.href : input && input.url;
    if (!rel(u)) return realFetch(input, init);
    const p = pathOf(u);
    if (p in TEXTS) return Promise.resolve(new Response(TEXTS[p], { status: 200, headers: { 'Content-Type': TYPES[p.split('.').pop().toLowerCase()] || 'text/plain' } }));
    if (p in PICS) return realFetch(PICS[p], init);
    return Promise.resolve(new Response('Not Found', { status: 404, statusText: 'Not Found' }));
  };
  // a picture from the workspace; anything else stays as written (a missing file fails to load)
  const find = (v) => (rel(v) ? PICS[pathOf(v)] || v : v);
  for (const C of [HTMLImageElement, HTMLSourceElement]) {
    const d = Object.getOwnPropertyDescriptor(C.prototype, 'src');
    Object.defineProperty(C.prototype, 'src', { get() { return d.get.call(this); }, set(v) { d.set.call(this, find(v)); }, configurable: true });
  }
  const setAttr = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function (n, v) { return setAttr.call(this, n, /^(src|href|poster)$/i.test(n) ? find(v) : v); };
})();`;
      doc.head.prepend(patch);
    }
  }
  $('previewBtn').onclick = () => ($('preview').hidden ? showPreview() : (($('preview').hidden = true), fit()));
  $('previewClose').onclick = () => (($('preview').hidden = true), fit());
  // 📱 Screen sizes: show the page as a phone, tablet or laptop would, scaled down to fit the panel.
  let previewW = 0;
  const sizePreview = () => {
    const f = $('previewFrame');
    const box = $('preview');
    if (!previewW || box.hidden) return f.removeAttribute('style');
    const room = box.clientWidth - 8;
    const scale = Math.min(1, room / previewW);
    const tall = (box.clientHeight - $('previewHead').offsetHeight - 8) / scale;
    f.style.cssText = `flex:none;width:${previewW}px;height:${tall}px;transform:scale(${scale});transform-origin:top left;margin:4px ${Math.max(4, (room - previewW * scale) / 2)}px 0;box-shadow:0 0 0 1px var(--line);`;
    $('previewName').title = `${previewW} px wide, shown at ${Math.round(scale * 100)}%`;
  };
  $('previewSizes').hidden = !on('previewsizes');
  for (const b of $('previewSizes').children)
    b.onclick = () => {
      previewW = Number(b.dataset.w);
      for (const x of $('previewSizes').children) x.setAttribute('aria-pressed', String(x === b));
      sizePreview();
    };
  new ResizeObserver(sizePreview).observe($('preview'));

  // ------------------------------------------------------------- terminal --
  const term = new Terminal({
    fontSize: prefs.fontSize || 14,
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace',
    cursorBlink: true,
    scrollback: 5000,
    // light terminal, colours like VS Code's light theme
    theme: {
      background: '#ffffff',
      foreground: '#1f2328',
      cursor: '#1f2328',
      selectionBackground: '#add6ff',
      black: '#1f2328',
      red: '#cd3131',
      green: '#107c10',
      yellow: '#949800',
      blue: '#0451a5',
      magenta: '#bc05bc',
      cyan: '#0598bc',
      white: '#555555',
      brightBlack: '#6e7781',
      brightRed: '#cd3131',
      brightGreen: '#14ce14',
      brightYellow: '#b5ba00',
      brightBlue: '#0451a5',
      brightMagenta: '#bc05bc',
      brightCyan: '#0598bc',
      brightWhite: '#a5a5a5',
    },
  });
  const fitAddon = new FitAddon.FitAddon();
  term.loadAddon(fitAddon);
  term.open($('terminal'));
  const fit = () => {
    try {
      fitAddon.fit();
    } catch {}
  };
  fit();
  new ResizeObserver(fit).observe($('terminal'));

  const noChannel = { ready: Promise.resolve(), on() {}, send() {}, track() {}, untrack() {}, onPresence() {}, close() {} };
  const channel = isStarter ? noChannel : backend.channel(`ws:${wsId}`);
  const classChannel = isStarter ? noChannel : backend.channel(`class:${info.classId}`);
  try {
    await Promise.all([channel.ready, classChannel.ready]);
  } catch (e) {
    $('termnote').textContent = 'Live connection unavailable';
    console.error(e);
  }

  // Run a file or folder in `session` (or show it, for web pages). A folder runs
  // its main file: main.py, __main__.py, app.py, index.html, main.js or index.js.
  const runPath = (session, path, isDir) => {
    if (!session || path == null) return;
    let file = path;
    if (isDir) {
      file = entryFor(vfs, path);
      if (!file) {
        session.print(`\r\nThe folder ${path}/ has nothing to run. Add a main.py, index.html or main.js to it.\r\n`);
        return;
      }
    }
    if (isBlocks(file)) file = pyFor(file); // blocks run as the Python they make
    const how = commandFor(file);
    if (how instanceof Error) session.print(`\r\n${how.message}\r\n`);
    else if (how === 'preview') showPreview(/\.css$/i.test(file) ? undefined : file);
    // paths are relative to the terminal's folder, so use the full path if it has moved
    else session.runCommand(`${how} ${quote(session.cwd ? '/' + file : file)}`);
  };
  // TypeScript -> JavaScript with the editor's built-in compiler.
  async function compileTs(path) {
    const ts = monaco.typescript || monaco.languages.typescript;
    const model = modelFor(path);
    const getWorker = await ts.getTypeScriptWorker();
    const worker = await getWorker(model.uri);
    const output = await worker.getEmitOutput(model.uri.toString());
    const js = output.outputFiles.find((f) => /\.js$/.test(f.name));
    if (!js) throw new Error('no JavaScript was produced');
    return js.text;
  }
  const runTarget = () => (selected ? { path: selected.path, dir: selected.dir } : { path: active, dir: false });
  setupWorkbench();
  const runActive = (session) => {
    const t = runTarget();
    runPath(session, t.path, t.dir);
  };
  editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => $('run').click());

  // A path from a person or the other side. A trailing "/" (a folder) is allowed.
  const badName = (path) =>
    !path ||
    path.length > 200 ||
    /[\x00-\x1f\\]/.test(path) ||
    path.replace(/\/$/, '').split('/').some((x) => !x || x === '.' || x === '..');
  const clean = (name) => name.trim().replace(/^\/+/, '').replace(/\/+$/, '');
  // New things go in the selected folder, or next to the open file.
  const baseDir = () => (selected?.dir ? selected.path : active?.includes('/') ? active.slice(0, active.lastIndexOf('/')) : '');
  const taken = (path) => vfs.has(path) || vfs.isDir(path);

  $('newFile').onclick = () => {
    const base = baseDir();
    const name = prompt('New file name (for example game.py, app.js or index.html):', base ? base + '/' : '');
    if (!name) return;
    const path = clean(name);
    if (badName(path) || path === base) return alert('That file name is not allowed.');
    if (vfs.isDir(path)) return alert('A folder with that name already exists.');
    if (!vfs.has(path)) vfs.set(path, '');
    openFile(path);
    editor.focus();
  };
  $('newBlocks').onclick = () => {
    const base = baseDir();
    const name = prompt('Name of the block program (for example game):', base ? base + '/' : '');
    if (!name) return;
    const path = clean(name.replace(/\.(blocks|py)$/i, '')) + '.blocks';
    if (badName(path)) return alert('That name is not allowed.');
    if (vfs.isDir(path)) return alert('A folder with that name already exists.');
    if (!vfs.has(path)) vfs.set(path, '');
    openFile(path);
  };
  $('newRobot').onclick = () => {
    const base = baseDir();
    const name = prompt('Name of the robot program (for example robot):', base ? base + '/robot' : 'robot');
    if (!name) return;
    const path = clean(name.replace(/\.(blocks|py)$/i, '')) + '.blocks';
    if (badName(path)) return alert('That name is not allowed.');
    if (vfs.isDir(path)) return alert('A folder with that name already exists.');
    if (!vfs.has(path)) vfs.set(path, robotBlocksStarter(robot().config().kit));
    openFile(path);
    showRobot();
  };
  $('picoBtn').onclick = () => showPico();
  $('newFolder').onclick = () => {
    const base = baseDir();
    const name = prompt('New folder name:', base ? base + '/' : '');
    if (!name) return;
    const path = clean(name);
    if (badName(path) || path === base) return alert('That folder name is not allowed.');
    if (taken(path)) return alert('Something with that name already exists.');
    vfs.mkdir(path);
    select(path, true);
    renderFiles();
  };
  // the "⋯" menu of less-used file buttons
  {
    const menu = $('fileMenu');
    const more = $('fileMore');
    const close = () => {
      menu.hidden = true;
      more.setAttribute('aria-expanded', 'false');
    };
    more.onclick = (ev) => {
      ev.stopPropagation();
      menu.hidden = !menu.hidden;
      more.setAttribute('aria-expanded', String(!menu.hidden));
      if (!menu.hidden) menu.querySelector('button:not([hidden])')?.focus();
    };
    menu.addEventListener('click', () => setTimeout(close, 0));
    document.addEventListener('click', (ev) => !menu.hidden && !menu.contains(ev.target) && close());
    menu.addEventListener('keydown', (ev) => {
      const items = [...menu.querySelectorAll('button:not([hidden])')];
      const i = items.indexOf(document.activeElement);
      if (ev.key === 'Escape') (close(), more.focus());
      else if (ev.key === 'ArrowDown') (ev.preventDefault(), items[(i + 1) % items.length]?.focus());
      else if (ev.key === 'ArrowUp') (ev.preventDefault(), items[(i - 1 + items.length) % items.length]?.focus());
    });
  }
  $('renameFile').onclick = () => {
    const target = selected?.dir ? selected : active ? { path: active, dir: false } : null;
    if (!target) return;
    const path = clean(prompt(`Rename ${target.dir ? 'folder' : 'file'} to:`, target.path) || '');
    if (!path || path === target.path) return;
    if (badName(path)) return alert('That name is not allowed.');
    if (taken(path)) return alert('Something with that name already exists.');
    if (target.dir) {
      if (path.startsWith(target.path + '/')) return alert('A folder cannot be moved into itself.');
      const reopen = active?.startsWith(target.path + '/') ? path + active.slice(target.path.length) : null;
      vfs.renameDir(target.path, path);
      if (reopen) openFile(reopen);
      select(path, true);
      renderFiles();
    } else {
      vfs.set(path, vfs.get(target.path));
      openFile(path);
      vfs.delete(target.path);
    }
  };
  $('deleteFile').onclick = () => {
    if (selected?.dir) {
      const n = vfs.paths().filter((p) => p.startsWith(selected.path + '/')).length;
      if (!confirm(`Delete the folder ${selected.path}/${n ? ` and the ${n} file${n === 1 ? '' : 's'} in it` : ''}?`)) return;
      vfs.rmdir(selected.path);
      select(active, false);
      renderFiles();
    } else if (active && confirm(`Delete ${active}?`)) vfs.delete(active);
  };

  // ------------------------------------------------------------ workbench --
  // Status bar, text size, word wrap, format, resizable panels, search,
  // quick open, keyboard shortcuts, terminal buttons, download as .zip.
  function setupWorkbench() {
    // text size: editor and terminal together
    const setFont = (size) => {
      size = Math.max(10, Math.min(28, size));
      prefs.fontSize = size;
      savePrefs();
      editor.updateOptions({ fontSize: size });
      term.options.fontSize = size;
      $('fontSize').textContent = size + 'px';
      fit();
    };
    $('fontSize').textContent = (prefs.fontSize || 14) + 'px';
    $('fontUp').onclick = () => setFont((prefs.fontSize || 14) + 1);
    $('fontDown').onclick = () => setFont((prefs.fontSize || 14) - 1);

    const setWrap = (on) => {
      prefs.wrap = on;
      savePrefs();
      editor.updateOptions({ wordWrap: on ? 'on' : 'off' });
      $('wrapBtn').textContent = `Wrap: ${on ? 'on' : 'off'}`;
    };
    setWrap(!!prefs.wrap);
    $('wrapBtn').onclick = () => setWrap(!prefs.wrap);
    editor.addCommand(monaco.KeyMod.Alt | monaco.KeyCode.KeyZ, () => setWrap(!prefs.wrap));

    $('formatBtn').onclick = async () => {
      const action = editor.getModel() && editor.getAction('editor.action.formatDocument');
      if (!action?.isSupported()) {
        $('saved').textContent = 'Format works for JavaScript, TypeScript, HTML, CSS and JSON';
        return;
      }
      await action.run();
      editor.focus();
    };

    editor.onDidChangeCursorPosition(updateStatus);
    editor.onDidChangeModel(updateStatus);

    // terminal buttons work in every mode: they act like pressing the keys
    $('termStop').onclick = () => {
      term.input('\x03');
      term.focus();
    };
    $('termClear').onclick = () => {
      term.clear();
      term.focus();
    };

    // ---- resizable panels ----
    const root = document.documentElement.style;
    const sizes = prefs.sizes || {};
    const applySizes = () => {
      if (sizes.side) root.setProperty('--side-w', sizes.side + 'px');
      if (sizes.terminal) root.setProperty('--term-h', sizes.terminal + 'px');
      if (sizes.preview) root.setProperty('--preview-w', sizes.preview + 'px');
    };
    applySizes();
    for (const g of document.querySelectorAll('[data-resize]')) {
      g.addEventListener('pointerdown', (down) => {
        down.preventDefault();
        const which = g.dataset.resize;
        const start = { x: down.clientX, y: down.clientY };
        const from = {
          side: $('side').offsetWidth,
          terminal: $('terminal').offsetHeight,
          preview: $('preview').offsetWidth,
        }[which];
        g.classList.add('dragging');
        document.body.classList.add('resizing');
        g.setPointerCapture(down.pointerId);
        const move = (ev) => {
          const dx = ev.clientX - start.x;
          const dy = ev.clientY - start.y;
          if (which === 'side') sizes.side = Math.max(120, Math.min(innerWidth * 0.5, from + dx));
          if (which === 'terminal') sizes.terminal = Math.max(60, Math.min(innerHeight - 200, from - dy));
          if (which === 'preview') sizes.preview = Math.max(200, Math.min(innerWidth * 0.75, from - dx));
          applySizes();
          fit();
        };
        const up = () => {
          g.classList.remove('dragging');
          document.body.classList.remove('resizing');
          g.removeEventListener('pointermove', move);
          prefs.sizes = sizes;
          savePrefs();
        };
        g.addEventListener('pointermove', move);
        g.addEventListener('pointerup', up, { once: true });
      });
    }
    // the preview's handle shows with the preview
    new MutationObserver(() => ($('previewGutter').hidden = $('preview').hidden)).observe($('preview'), { attributes: true, attributeFilter: ['hidden'] });

    // ---- sidebar: files / search ----
    const showView = (view) => {
      $('filesView').hidden = view !== 'files';
      $('searchView').hidden = view !== 'search';
      $('learnView').hidden = view !== 'learn';
      $('workView').hidden = view !== 'work';
      $('helpView').hidden = view !== 'help';
      $('viewHelp').classList.toggle('active', view === 'help');
      $('viewWork').classList.toggle('active', view === 'work');
      $('viewFiles').classList.toggle('active', view === 'files');
      $('viewSearch').classList.toggle('active', view === 'search');
      $('viewLearn').classList.toggle('active', view === 'learn');
      if (view === 'learn') learn?.reload().catch(() => {});
      if (view === 'search') {
        $('searchInput').focus();
        $('searchInput').select();
        runSearch();
      }
    };
    sideView = showView;
    $('viewFiles').onclick = () => showView('files');
    $('viewSearch').onclick = () => showView('search');
    $('viewLearn').onclick = () => showView('learn');
    $('viewWork').onclick = () => showView('work');
    $('viewHelp').onclick = () => showView('help');

    // ---- sidebar: the class's learning materials ----
    const learn =
      !isStarter &&
      on('materials') &&
      materialsPanel({
        backend,
        classId: info.classId,
        compact: true,
        staff: info.role === 'teacher' || ownTeacherSpace,
        features: info.features || null,
        onOpenNote: (m) => {
          previewPath = null;
          showFrame();
          fit();
          $('previewName').textContent = `📚 ${m.title}`;
          $('previewFrame').srcdoc = noteHtml(m.body);
        },
        addToFiles: (name, content) => {
          const path = (baseDir() ? baseDir() + '/' : '') + name;
          if (badName(path)) return alert(`${name}: that name is not allowed`);
          if (vfs.isDir(path) && !vfs.has(path)) return alert(`${path}: a folder has that name`);
          if (vfs.has(path) && !confirm(`${path} already exists. Replace it with the teacher's copy?`)) return;
          vfs.set(path, content);
          showView('files');
          openFile(path);
        },
      });
    // ---- sidebar: step-by-step lessons (students), above the learning materials ----
    if (!isStarter && info.role === 'student' && !ownTeacherSpace && on('lessons')) {
      // runs a file in a copy of the workspace and returns what it printed
      const runOutput = async (file) => {
        if (!vfs.has(file)) throw new Error(`There is no ${file} yet. Make it first, or use the button above to put the code in.`);
        const how = commandFor(file);
        if (how instanceof Error || how === 'preview') throw new Error(`${file} can't be checked automatically.`);
        const copy = new VFS();
        copy.load(vfs.entries().map(([path, content]) => ({ path, content })));
        let printed = '';
        const s = new Session({ write: (d) => (printed += d), vfs: copy, onPreview() {}, compileTs, ...shellIdentity });
        const dir = file.includes('/') ? file.slice(0, file.lastIndexOf('/')) : '';
        s.cwd = dir;
        s.sink = (d) => (printed += d);
        const timer = setTimeout(() => s.running?.kill(), 60000); // the first Python run also loads Python
        try {
          await s.runCommandArgs([...how.split(' '), dir ? file.slice(dir.length + 1) : file], '');
        } finally {
          clearTimeout(timer);
          s.sink = null;
          s.dispose();
        }
        return printed.replace(/\x1b\[2mStarting Python\.\.\.\x1b\[0m\n?/g, '').replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '');
      };
      const putCode = (file, code) => {
        if (badName(file)) return alert(`${file}: that name is not allowed`);
        if (vfs.has(file) && vfs.get(file) !== code && !confirm(`Replace what's in ${file} with the lesson's code?`)) return;
        vfs.set(file, code);
        showView('files');
        openFile(file);
      };
      const lessons = lessonPlayer({ backend, classId: info.classId, putCode, runOutput });
      $('learnView').prepend(lessons.el);
      lessons
        .reload()
        .then(() => {
          if (lessons.count()) $('viewLearn').hidden = false;
        })
        .catch(() => {});
      classChannel.on('lessons', () => lessons.reload().then(() => lessons.count() && ($('viewLearn').hidden = false)).catch(() => {}));
    }
    if (!isStarter) setupClassState();
    if (!isStarter && on('screen')) setupScreenShare();
    if (!isStarter && info.role === 'student' && on('publish')) setupPublish();
    if (!isStarter && info.role === 'student' && !ownTeacherSpace && on('polls')) studentPoll({ backend, classId: info.classId, classChannel });
    if (!isStarter && on('history')) $('historyBtn').hidden = false;
    $('newBlocks').hidden = !on('blocks');
    $('newRobot').hidden = !on('vex') || !on('blocks');
    $('picoBtn').hidden = !on('pico');
    $('datasetsBtn').hidden = !on('datasets');
    $('stepBtn').hidden = !on('debugger');
    $('snipBtn').hidden = !on('snippets');
    $('historyBtn').onclick = () => showHistory();

    // ---- sidebar: the help robot and help requests (students) ----
    if (!isStarter && info.role === 'student' && !ownTeacherSpace && on('help')) setupHelp();
    else if (aiOn() && (!isStarter || aiStaff)) setupAiOnly();

    // ---- sidebar: the student's assignments ----
    if (info.role === 'student' && !ownTeacherSpace && on('assignments')) setupWork();
    else if (isTeacher && !isPartner && info.kind !== 'teacher')
      backend
        .gradebook(info.classId)
        .then((gb) => {
          const titles = Object.fromEntries(gb.assignments.map((a) => [a.id, a.title]));
          setLineComments(gb.submissions.filter((s) => s.studentId === info.studentId).flatMap((s) => (s.comments || []).map((c) => ({ ...c, assignment: titles[s.assignmentId] || 'assignment', who: 'Teacher' }))));
        })
        .catch(() => {});
    if (learn) {
      $('learnView').append(learn.el);
      $('viewLearn').hidden = false;
      learn.reload().catch(() => {});
      classChannel.on('materials', () => learn.reload().catch(() => {}));
    }

    let searchTimer = null;
    function runSearch() {
      const q = $('searchInput').value;
      const matchCase = $('searchCase').checked;
      const list = $('searchResults');
      if (!q) {
        list.replaceChildren();
        $('searchSummary').textContent = 'Type to search every file in this workspace.';
        return;
      }
      const needle = matchCase ? q : q.toLowerCase();
      let hits = 0;
      let files = 0;
      const rows = [];
      for (const path of vfs.paths()) {
        const text = vfs.get(path);
        if (isDataUrl(text)) continue;
        const lines = text.split('\n');
        const found = [];
        lines.forEach((line, i) => {
          const at = (matchCase ? line : line.toLowerCase()).indexOf(needle);
          if (at >= 0 && hits < 500) found.push({ line, n: i + 1, at }), hits++;
        });
        if (!found.length) continue;
        files++;
        const head = document.createElement('li');
        head.className = 'file';
        head.textContent = `${path} (${found.length})`;
        rows.push(head);
        for (const f of found) {
          const li = document.createElement('li');
          li.className = 'hit';
          const ln = document.createElement('span');
          ln.className = 'ln';
          ln.textContent = f.n;
          const startAt = Math.max(0, f.at - 20);
          const mark = document.createElement('mark');
          mark.textContent = f.line.slice(f.at, f.at + q.length);
          li.append(ln, (startAt ? '…' : '') + f.line.slice(startAt, f.at).trimStart(), mark, f.line.slice(f.at + q.length, f.at + q.length + 80));
          li.title = `${path}:${f.n}`;
          pressable(li);
          li.onclick = () => {
            if (isTeacher) $('follow').checked = false;
            openFile(path);
            editor.setSelection(new monaco.Range(f.n, f.at + 1, f.n, f.at + 1 + q.length));
            editor.revealLineInCenter(f.n);
            editor.focus();
          };
          rows.push(li);
        }
      }
      list.replaceChildren(...rows);
      $('searchSummary').textContent = hits ? `${hits}${hits >= 500 ? '+' : ''} result${hits === 1 ? '' : 's'} in ${files} file${files === 1 ? '' : 's'}` : 'No results.';
    }
    $('searchInput').oninput = () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(runSearch, 150);
    };
    $('searchCase').onchange = runSearch;
    vfs.onChange(() => {
      if (!$('searchView').hidden && $('searchInput').value) {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(runSearch, 500);
      }
    });

    // ---- quick open (Ctrl+P) ----
    let picks = [];
    let pick = 0;
    const score = (path, q) => {
      // every typed letter must appear in order; earlier and in the file name scores higher
      const p = path.toLowerCase();
      let i = 0;
      let s = 0;
      for (const ch of q.toLowerCase()) {
        const j = p.indexOf(ch, i);
        if (j < 0) return -1;
        s += j - i;
        i = j + 1;
      }
      return s + (p.split('/').pop().includes(q.toLowerCase()) ? 0 : 50) + path.length / 100;
    };
    const drawPalette = () => {
      const q = $('paletteInput').value.trim();
      picks = vfs
        .paths()
        .map((p) => [p, q ? score(p, q) : 0])
        .filter(([, sc]) => sc >= 0)
        .sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]))
        .slice(0, 50)
        .map(([p]) => p);
      pick = Math.min(pick, Math.max(0, picks.length - 1));
      $('paletteList').replaceChildren(
        ...(picks.length
          ? picks.map((p, i) => {
              const li = document.createElement('li');
              li.className = i === pick ? 'on' : '';
              const name = document.createElement('span');
              name.textContent = p.split('/').pop();
              const dir = document.createElement('span');
              dir.className = 'dir';
              dir.textContent = p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '';
              li.append(name, dir);
              li.onmousedown = (ev) => {
                ev.preventDefault();
                choose(p);
              };
              return li;
            })
          : [Object.assign(document.createElement('li'), { className: 'none', textContent: 'No matching files' })]),
      );
      $('paletteList').children[pick]?.scrollIntoView({ block: 'nearest' });
    };
    const closePalette = () => {
      $('palette').hidden = true;
      editor.focus();
    };
    const choose = (p) => {
      $('palette').hidden = true;
      if (isTeacher) $('follow').checked = false;
      openFile(p);
      editor.focus();
    };
    const openPalette = () => {
      $('palette').hidden = false;
      $('paletteInput').value = '';
      pick = 0;
      drawPalette();
      $('paletteInput').focus();
    };
    $('paletteInput').oninput = () => {
      pick = 0;
      drawPalette();
    };
    $('paletteInput').onkeydown = (ev) => {
      if (ev.key === 'ArrowDown') pick = Math.min(pick + 1, picks.length - 1);
      else if (ev.key === 'ArrowUp') pick = Math.max(pick - 1, 0);
      else if (ev.key === 'Enter') return picks[pick] && choose(picks[pick]);
      else if (ev.key === 'Escape') return closePalette();
      else return;
      ev.preventDefault();
      drawPalette();
    };
    $('palette').onmousedown = (ev) => ev.target === $('palette') && closePalette();

    // ---- shortcuts help ----
    $('helpBtn').onclick = () => ($('help').hidden = false);
    $('helpClose').onclick = () => ($('help').hidden = true);
    $('help').onmousedown = (ev) => ev.target === $('help') && ($('help').hidden = true);

    // ---- download for GitHub: the files laid out as a repository, with a README ----
    let githubDialog = null;
    if (!isStarter && on('github')) {
      githubDialog = () => {
        const box = document.createElement('div');
        box.className = 'overlay light';
        const base = (baseDir() || info.className || 'my-project').split('/').pop();
        box.innerHTML = `<form class="card publish-card"><h2>🐙 Put this project on GitHub</h2>
          <label>Project name <input name="name" maxlength="60" required></label>
          <label>Which files <select name="which"><option value="all">The whole workspace</option></select></label>
          <ol class="gh-steps"></ol>
          <div class="row"><button class="btn primary">⬇ Download for GitHub</button><button type="button" class="btn" data-close>Close</button></div></form>`;
        const form = box.querySelector('form');
        form.name.value = base.replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'my-project';
        for (const d of vfs.allDirs().filter((d) => !d.includes('/'))) form.which.append(new Option(`The folder ${d}/`, d));
        if (baseDir() && !baseDir().includes('/')) form.which.value = baseDir();
        for (const step of GITHUB_STEPS) box.querySelector('.gh-steps').append(Object.assign(document.createElement('li'), { textContent: step }));
        const close = () => box.remove();
        box.querySelector('[data-close]').onclick = close;
        box.onmousedown = (ev) => ev.target === box && close();
        form.onsubmit = (ev) => {
          ev.preventDefault();
          const dir = form.which.value === 'all' ? '' : form.which.value + '/';
          const files = vfs
            .entries()
            .filter(([p]) => !dir || p.startsWith(dir))
            .map(([p, content]) => ({ path: p.slice(dir.length), content: isDataUrl(content) ? null : content, bytes: isDataUrl(content) ? Uint8Array.from(atob(content.slice(content.indexOf(',') + 1)), (c) => c.charCodeAt(0)) : null }));
          const name = form.name.value.trim().replace(/[^\w.-]+/g, '-') || 'my-project';
          const a = document.createElement('a');
          a.href = URL.createObjectURL(githubZip({ name, author: (info.studentName || '').split(' ')[0], className: info.className, files }));
          a.download = `${name}.zip`;
          a.click();
        };
        document.body.append(box);
        form.name.focus();
      };
    }

    // ---- download the workspace as a .zip ----
    $('downloadZip').onclick = () => {
      const enc = new TextEncoder();
      const entries = [];
      for (const d of vfs.allDirs()) entries.push({ name: d + '/', data: new Uint8Array() });
      for (const [path, content] of vfs.entries()) {
        let data;
        if (isDataUrl(content)) {
          const bin = atob(content.slice(content.indexOf(',') + 1));
          data = Uint8Array.from(bin, (c) => c.charCodeAt(0));
        } else data = enc.encode(content);
        entries.push({ name: path, data });
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(makeZip(entries));
      a.download = `${info.className}-${info.studentName}`.replace(/[^\w.-]+/g, '_').replace(/^_+|_+$/g, '') + '.zip';
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    };
    // with GitHub on, ⬇ offers both downloads
    if (githubDialog) {
      const plain = $('downloadZip').onclick;
      $('downloadZip').title = 'Download';
      $('downloadZip').onclick = (ev) => {
        ev.stopPropagation();
        document.querySelector('.dl-menu')?.remove();
        const r = $('downloadZip').getBoundingClientRect();
        const menu = document.createElement('div');
        menu.className = 'dl-menu';
        menu.style.left = `${Math.max(8, r.left)}px`;
        menu.style.top = `${r.bottom + 4}px`;
        const item = (label, fn) => Object.assign(document.createElement('button'), { type: 'button', textContent: label, onclick: () => (menu.remove(), fn()) });
        menu.append(item('⬇ Download as .zip', plain), item('🐙 Download for GitHub…', githubDialog));
        document.body.append(menu);
        setTimeout(() => document.addEventListener('mousedown', function off(e) {
          if (!menu.contains(e.target)) {
            menu.remove();
            document.removeEventListener('mousedown', off);
          }
        }));
      };
    }

    // ---- keyboard shortcuts (before the browser's own: Ctrl+S, Ctrl+P, ...) ----
    window.addEventListener(
      'keydown',
      (ev) => {
        const mod = ev.ctrlKey || ev.metaKey;
        if (!mod && !(ev.altKey && ev.key.toLowerCase() === 'w')) {
          if (ev.key === 'Escape' && !$('help').hidden) $('help').hidden = true;
          return;
        }
        const k = ev.key.toLowerCase();
        let handled = true;
        if (k === 's' && !ev.shiftKey) {
          flushAll();
          showSaved();
        } else if (k === 'p' && !ev.shiftKey) openPalette();
        else if (k === 'f' && ev.shiftKey) showView('search');
        else if (k === 'e' && ev.shiftKey) showView('files');
        else if (k === '`' || ev.code === 'Backquote') {
          if (document.activeElement?.closest('#terminal')) editor.focus();
          else term.focus();
        } else if ((k === 'w' && mod && !ev.shiftKey) || (k === 'w' && ev.altKey)) {
          if (active) closeTab(active);
        } else if (k === '=' || k === '+') setFont((prefs.fontSize || 14) + 1);
        else if (k === '-') setFont((prefs.fontSize || 14) - 1);
        else handled = false;
        if (handled) {
          ev.preventDefault();
          ev.stopPropagation();
        }
      },
      { capture: true },
    );
  }

  function updateStatus() {
    const model = editor.getModel();
    if (!model || $('editor').hidden) {
      $('cursorPos').textContent = '';
      $('langName').textContent = active && isImage(active) ? 'Picture' : '';
      return;
    }
    const pos = editor.getPosition();
    $('cursorPos').textContent = pos ? `Ln ${pos.lineNumber}, Col ${pos.column}` : '';
    const id = model.getLanguageId();
    const lang = monaco.languages.getLanguages().find((l) => l.id === id);
    $('langName').textContent = id === 'plaintext' ? 'Plain text' : lang?.aliases?.[0] || id;
  }

  // Upload images and files: button, or drag them onto the file list.
  async function addUploads(fileList) {
    const base = baseDir();
    const problems = [];
    let last = null;
    for (const file of fileList) {
      if (/\.zip$/i.test(file.name) && on('restorezip')) {
        try {
          last = (await unpackZip(file, base)) || last;
        } catch (e) {
          problems.push(`${file.name}: ${e.message}`);
        }
        continue;
      }
      const path = (base ? base + '/' : '') + file.name.replace(/[\\/]/g, '_');
      if (badName(path)) {
        problems.push(`${file.name}: that name is not allowed`);
        continue;
      }
      if (vfs.isDir(path) && !vfs.has(path)) {
        problems.push(`${file.name}: a folder has that name`);
        continue;
      }
      if (vfs.has(path) && !confirm(`${path} already exists. Replace it?`)) continue;
      try {
        const { content } = await readUpload(file);
        vfs.set(path, content);
        if (!last || (isImage(path) && !isImage(last))) last = path; // show the first picture
      } catch (e) {
        problems.push(e.message);
      }
    }
    if (last) openFile(last);
    if (problems.length) alert(problems.join('\n'));
  }
  // 💾 put back work from a .zip (like one made with ⬇ Download as .zip)
  async function unpackZip(file, base) {
    if (file.size > 20_000_000) throw new Error('that .zip is too big (20 MB at most).');
    const entries = (await readZip(await file.arrayBuffer())).filter((e) => !/(^|\/)(__MACOSX|\.git)(\/|$)|(^|\/)\.DS_Store$/.test(e.name));
    const files = entries.filter((e) => !e.name.endsWith('/'));
    if (!files.length) throw new Error('there are no files in it.');
    if (files.length > 300) throw new Error('it has more than 300 files.');
    const where = base ? `the ${base}/ folder` : 'your workspace';
    const same = files.filter((e) => vfs.has((base ? base + '/' : '') + e.name)).length;
    if (!confirm(`Unpack ${file.name} into ${where}?\n\n${files.length} file${files.length === 1 ? '' : 's'}${same ? `, ${same} of them replacing files you already have (the old versions stay in 🕘 Code history)` : ''}.`)) return null;
    const skipped = [];
    let first = null;
    for (const e of entries) {
      const path = (base ? base + '/' : '') + e.name.replace(/\/+$/, '');
      if (badName(path)) {
        skipped.push(e.name);
        continue;
      }
      if (e.name.endsWith('/')) {
        vfs.mkdir(path, 'editor');
        continue;
      }
      try {
        const { content } = await readUpload(new File([e.data], e.name.split('/').pop()));
        vfs.set(path, content);
        first ||= path;
      } catch {
        skipped.push(e.name);
      }
    }
    if (skipped.length) alert(`Unpacked ${file.name}. Not added (not a text, code or picture file, too big, or a name that is not allowed):\n${skipped.slice(0, 15).join('\n')}${skipped.length > 15 ? `\n…and ${skipped.length - 15} more` : ''}`);
    return first;
  }
  $('upload').onclick = () => $('uploadInput').click();
  // 📊 practice data: pick a ready-made file and add it to the selected folder
  // 🐞 step through Python, and 🧷 snippets
  let dbg = null;
  $('stepBtn').onclick = () => {
    dbg ||= debugPanel({
      editor,
      monaco,
      getCode: () => {
        const path = active && isBlocks(active) ? pyFor(active) : active;
        return path && /\.py$/i.test(path) ? { code: vfs.get(path) || '', name: path } : null;
      },
      onClose: () => (($('preview').hidden = true), fit()),
    });
    showSidePanel(dbg.el);
  };
  // 🩺 check a web page for common mistakes
  let wc = null;
  $('webCheckBtn').onclick = () => {
    wc ||= webCheckPanel({
      getFile: () => (active ? { path: active, content: vfs.get(active) || '' } : null),
      exists: (p) => vfs.has(p) || vfs.isDir(p),
      goTo: (line) => {
        editor.revealLineInCenter(line);
        editor.setPosition({ lineNumber: line, column: 1 });
        editor.focus();
      },
      onClose: () => (($('preview').hidden = true), fit()),
    });
    showSidePanel(wc.el);
    wc.run();
  };
  // 🔀 the open Python file as a flowchart
  $('flowBtn').onclick = () => {
    fc ||= flowchartPanel({
      getCode: () => (active ? { path: active, content: vfs.get(active) || '' } : null),
      goTo: (line) => {
        editor.revealLineInCenter(line);
        editor.setPosition({ lineNumber: line, column: 1 });
        editor.focus();
      },
      onClose: () => (($('preview').hidden = true), fit()),
    });
    showSidePanel(fc.el);
    fc.run();
  };
  // ✅ my own checks: inputs and what the program should print
  // 🧹 style tips for the open file
  let sc = null;
  $('styleBtn').onclick = async () => {
    const { styleCheckPanel } = await import('./stylecheck.js');
    sc ||= styleCheckPanel({
      getFile: () => (active && /\.(py|m?js|ts)$/i.test(active) ? { path: active, content: vfs.get(active) || '' } : null),
      goTo: (line) => {
        editor.revealLineInCenter(line);
        editor.setPosition({ lineNumber: line, column: 1 });
        editor.focus();
      },
      onClose: () => (($('preview').hidden = true), fit()),
    });
    showSidePanel(sc.el);
    sc.run();
  };
  $('checksBtn').onclick = () => {
    mc ||= myChecksPanel({
      getProgram: () => {
        if (!active || !/\.py$/i.test(active)) return null;
        const dir = active.includes('/') ? active.slice(0, active.lastIndexOf('/') + 1) : '';
        const files = vfs.entries().filter(([p, c]) => p.startsWith(dir) && /\.(py|txt|csv|json)$/i.test(p) && !isDataUrl(c) && String(c).length < 200000).slice(0, 60);
        return { path: active, files };
      },
      read: (p) => vfs.get(p) || '',
      write: (p, text) => vfs.set(p, text, 'shell'),
      runFiles: async (files, entry, input, ms) => (await import('./contest.js')).runFiles(files, entry, input, ms),
      onClose: () => (($('preview').hidden = true), fit()),
    });
    showSidePanel(mc.el);
    mc.run();
  };
  // 🧪 do my tests notice small bugs in my code?
  let mt = null;
  $('mutBtn').onclick = () => {
    mt ||= testMyTestsPanel({
      getFiles: () => {
        if (!active || !/\.py$/i.test(active)) return null;
        // on a test file, test the file it tests
        let code = active;
        const m = /^(.*?)(?:test_([^/]+)|([^/]+)_test)\.py$/i.exec(active);
        if (m) code = `${m[1]}${m[2] || m[3]}.py`;
        if (!vfs.has(code)) return null;
        const test = testFileFor(code, (p) => vfs.has(p));
        const dir = code.includes('/') ? code.slice(0, code.lastIndexOf('/') + 1) : '';
        const files = vfs.entries().filter(([p, c]) => p.startsWith(dir) && !isDataUrl(c) && String(c).length < 200000).slice(0, 60);
        return { code: [code, vfs.get(code) || ''], test: test ? [test, vfs.get(test) || ''] : null, files };
      },
      runFiles: async (files, entry, ms) => (await import('./contest.js')).runFiles(files, entry, '', ms),
      goTo: (line) => {
        const m = /^(.*?)(?:test_([^/]+)|([^/]+)_test)\.py$/i.exec(active || '');
        if (m) openFile(`${m[1]}${m[2] || m[3]}.py`);
        editor.revealLineInCenter(line);
        editor.setPosition({ lineNumber: line, column: 1 });
        editor.focus();
      },
      onClose: () => (($('preview').hidden = true), fit()),
    });
    showSidePanel(mt.el);
    mt.run();
  };
  const snips = snippetMenu({
    editor,
    getPath: () => active || '',
    // 🧷 my snippets, kept with the account
    mine: on('mysnippets') && backend.mySnippets ? { list: () => backend.mySnippets(), save: (n, l, c) => backend.saveMySnippet(n, l, c), remove: (id) => backend.deleteMySnippet(id) } : null,
  });
  $('snipBtn').after(snips.menu);
  $('snipBtn').onclick = () => snips.toggle();
  // 📸 a picture of the chosen lines, with a grey ClassCode watermark
  const codePicture = () => active && import('./codepic.js').then((m) => m.codePictureDialog({ monaco, editor, path: active }));
  $('picBtn').onclick = codePicture;
  // ⏱ focus timer and pair swap timer (kept on this device)
  if (on('focustimer') || on('pairswap')) {
    $('timerBtn').hidden = false;
    const first = (n) => (n || '').split(/\s+/)[0];
    $('timerBtn').onclick = () =>
      import('./ws-timer.js').then((m) => m.openTimer({ focus: on('focustimer'), pair: on('pairswap'), names: isPartner ? [first(user.displayName), first(info.studentName)] : [first(user.displayName), ''] }));
    import('./ws-timer.js').then((m) => m.resumeTimer());
  }
  editor.addAction({ id: 'cc-code-picture', label: '📸 Picture of these lines', contextMenuGroupId: '9_cutcopypaste', contextMenuOrder: 9, precondition: null, run: () => on('codepicture') && codePicture() });
  $('datasetsBtn').onclick = () => {
    const dlg = document.createElement('dialog');
    dlg.className = 'datasets-dialog';
    const title = document.createElement('h3');
    title.textContent = '📊 Practice data';
    const note = document.createElement('p');
    note.className = 'muted small';
    note.textContent = 'Add a data file to practise reading files, averages, charts and searching.';
    dlg.append(title, note);
    for (const d of DATASETS) {
      const b = document.createElement('button');
      b.className = 'dataset';
      b.type = 'button';
      const t = document.createElement('strong');
      t.textContent = `${d.title} · ${d.file}`;
      const a = document.createElement('span');
      a.className = 'muted small';
      a.textContent = d.about;
      b.append(t, a);
      b.onclick = () => {
        const base = baseDir();
        const path = clean((base ? base + '/' : '') + d.file);
        if (vfs.has(path) && !confirm(`${path} already exists. Replace it?`)) return;
        vfs.set(path, d.make());
        dlg.close();
        dlg.remove();
        openFile(path);
      };
      dlg.append(b);
    }
    const close = document.createElement('button');
    close.className = 'btn small';
    close.type = 'button';
    close.textContent = 'Cancel';
    close.onclick = () => (dlg.close(), dlg.remove());
    dlg.append(close);
    document.body.append(dlg);
    dlg.showModal();
  };
  $('uploadInput').onchange = async () => {
    await addUploads([...$('uploadInput').files]);
    $('uploadInput').value = '';
  };
  $('side').addEventListener('dragover', (ev) => {
    if (![...ev.dataTransfer.types].includes('Files')) return;
    ev.preventDefault();
    $('side').classList.add('dropping');
  });
  $('side').addEventListener('dragleave', () => $('side').classList.remove('dropping'));
  $('side').addEventListener('drop', (ev) => {
    ev.preventDefault();
    $('side').classList.remove('dropping');
    if (ev.dataTransfer.files.length) addUploads([...ev.dataTransfer.files]);
  });

  // Edits arriving from the other person (student <-> teacher).
  channel.on('file', ({ path, content }) => {
    if (typeof path !== 'string' || badName(path)) return;
    vfs.set(path, String(content ?? ''), 'remote');
    if (!active) openFile(path, { announce: false });
  });
  channel.on('unlink', ({ path }) => vfs.delete(String(path), 'remote'));
  channel.on('refetch', async ({ path }) => {
    if (typeof path !== 'string' || badName(path)) return;
    try {
      const f = (await store.list()).find((x) => x.path === path);
      if (f) vfs.set(path, f.content, 'remote');
    } catch {}
  });

  if (isStarter) starterMode();
  else if (isTeacher) teacherMode();
  else studentMode();
  openFile(vfs.has('main.py') ? 'main.py' : vfs.paths()[0] || null, { announce: false });

  // -------------------------------------------------------------- student --
  function studentMode() {
    let scrollback = '';
    let outBuf = '';
    let flushTimer = null;
    let closed = false;
    let lastActivity = Date.now();
    const touch = () => (lastActivity = Date.now());
    for (const ev of ['keydown', 'pointerdown', 'pointermove', 'wheel', 'touchstart']) {
      window.addEventListener(ev, touch, { capture: true, passive: true });
    }

    const write = (data) => {
      term.write(data);
      scrollback = (scrollback + data).slice(-SCROLLBACK_BYTES);
      outBuf += data;
      flushTimer ||= setTimeout(() => {
        flushTimer = null;
        // keep each live message comfortably small
        for (let i = 0; i < outBuf.length; i += 30_000) channel.send('out', { d: outBuf.slice(i, i + 30_000) });
        outBuf = '';
      }, 60);
    };

    const session = new Session({ write, vfs, onPreview: showPreview, compileTs, ...shellIdentity });
    term.onData((d) => session.input(d));
    // ⚡ a project with Python in it: start Python now, while the student reads the code
    if (vfs.entries().some(([p]) => /\.py$/.test(p))) (window.requestIdleCallback || setTimeout)(() => session.warmPython(), { timeout: 2000 });
    // The snapshot already holds everything written so far, so drop output still waiting to be sent.
    const snapshot = () => {
      clearTimeout(flushTimer);
      flushTimer = null;
      outBuf = '';
      channel.send('snapshot', { term: scrollback, active });
    };

    channel.on('hello', snapshot);
    channel.on('in', ({ d }) => {
      if (closed || typeof d !== 'string') return;
      touch(); // the teacher working here counts as activity
      session.input(d);
    });
    // ✋ raise a hand: the teacher's class page shows it until someone lowers it
    let hand = false;
    let handNote = ''; // ✋ what the student is stuck on (and their last error), shown to the teacher
    const setHand = (on, note) => {
      hand = on;
      if (!on) handNote = '';
      retrack();
      $('handBtn').classList.toggle('raised', hand);
      $('handBtn').title = hand ? 'Your hand is up. Click to lower it.' : 'Let your teacher know you need help';
      $('handBtn').lastChild.textContent = hand ? ' Hand raised' : ' Ask for help';
      if (note) $('termnote').textContent = note;
    };
    $('handBtn').hidden = ownTeacherSpace || !on('hand'); // teachers don't raise hands in their own workspace
    $('handBtn').onclick = () => {
      if (hand || !on('handnote')) return setHand(!hand, hand ? '' : 'Your teacher can see your raised hand.');
      // a short "what are you stuck on?" before the hand goes up
      const mk = (tag, attrs = {}, ...kids) => {
        const e = document.createElement(tag);
        for (const [k, v] of Object.entries(attrs)) k.startsWith('on') ? (e[k] = v) : k === 'class' ? (e.className = v) : k === 'checked' ? (e.checked = v) : e.setAttribute(k, v);
        e.append(...kids.filter((x) => x != null && x !== ''));
        return e;
      };
      document.querySelector('.hand-pop')?.remove();
      const err = lastRun?.s === 'error' ? `${lastRun.msg}${lastRun.line ? ` (line ${lastRun.line}` + (lastRun.file ? ` of ${lastRun.file})` : ')') : ''}` : '';
      const text = mk('textarea', { rows: 2, maxlength: 200, placeholder: 'What are you stuck on? What have you tried? (optional)' });
      const withErr = err ? mk('input', { type: 'checkbox', checked: true }) : null;
      const pop = mk('div', { class: 'hand-pop', role: 'dialog', 'aria-label': 'Ask for help' });
      const go = () => {
        handNote = [text.value.trim(), withErr?.checked ? `Error: ${err}` : ''].filter(Boolean).join(' · ').slice(0, 300);
        pop.remove();
        setHand(true, 'Your teacher can see your raised hand' + (handNote ? ' and your note.' : '.'));
      };
      text.onkeydown = (e) => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), go());
      pop.append(text, withErr ? mk('label', { class: 'small' }, withErr, ` Show my last error: ${err.slice(0, 80)}`) : '', mk('div', { class: 'row' }, mk('button', { class: 'btn small primary', type: 'button', onclick: go }, '✋ Raise hand'), mk('button', { class: 'btn small', type: 'button', onclick: () => pop.remove() }, 'Cancel')));
      document.body.append(pop);
      const r = $('handBtn').getBoundingClientRect();
      pop.style.top = `${r.bottom + 6}px`;
      pop.style.left = `${Math.max(8, Math.min(r.left, innerWidth - 316))}px`;
      text.focus();
    };
    raiseHand = () => !hand && setHand(true, 'Your hand is up, and your teacher can see your help request.');
    // the live grid: red when the last run stopped with an error, green when checks pass
    let lastRun = null;
    retrack = () => classChannel.track({ workspaceId: wsId, hand, ...(hand && handNote && { note: handNote }), ...(lastRun && { run: lastRun }), ...presenceExtra });
    reportRun = (run) => {
      lastRun = run;
      retrack();
      if (steps?.has() && /\.py$/i.test(active || '')) steps.check();
    };
    classChannel.on('lower-hand', ({ workspaceId } = {}) => {
      if (workspaceId === wsId && hand) setHand(false, 'Your teacher has seen your raised hand.');
    });
    setHand(false);
    if (!ownTeacherSpace && on('messages')) setupMessages();

    $('run').onclick = () => {
      runActive(session);
      term.focus();
    };
    // 🧭 a short tour the first time someone opens their workspace
    setTimeout(() => import('./tour.js').then((t) => t.startTour('workspace')), 2500);
    // The teacher pressed Run: run it here, where the student's terminal lives.
    channel.on('run', ({ path, dir }) => {
      if (closed || typeof path !== 'string' || !(dir ? vfs.isDir(path) : vfs.has(path))) return;
      touch();
      runPath(session, path, !!dir);
    });
    channel.on('file', ({ path, content }) => {
      if (typeof path !== 'string' || badName(path)) return;
      touch();
      vfs.set(path, String(content ?? ''), 'remote');
    });

    function close() {
      if (closed) return;
      closed = true;
      session.dispose();
      channel.send('bye', {});
      classChannel.untrack();
      readOnlyView = true;
      editor.updateOptions({ readOnly: true });
      $('idle').textContent = '';
      overlay(
        'This workspace has closed',
        `Workspaces close after ${IDLE_MINUTES} minutes without activity. Your files are saved — reopen it to keep working.`,
        'Reopen workspace',
        () => location.reload(),
      );
    }

    setInterval(() => {
      if (closed) return;
      const left = IDLE_MS - (Date.now() - lastActivity);
      if (left <= 0) return close();
      const el = $('idle');
      el.classList.toggle('warn', left < 5 * 60_000);
      el.textContent = left < 5 * 60_000 ? `Closing in ${Math.ceil(left / 60_000)} min — press a key or move the mouse to stay` : '';
    }, 5000);

    window.addEventListener('pagehide', () => {
      if (!closed) channel.send('bye', {});
    });

    session.start();
    snapshot();
    term.focus();
  }

  // -------------------------------------------------------------- starter --
  function starterMode() {
    const session = new Session({ write: (d) => term.write(d), vfs, onPreview: showPreview, compileTs, ...shellIdentity });
    term.onData((d) => session.input(d));
    $('run').onclick = () => {
      runActive(session);
      term.focus();
    };
    $('termnote').textContent = 'Try your starter code here. Students don\u2019t see this terminal.';
    session.start();
  }

  // ------------------------------------------------- messages from teacher --
  // Broadcasts arrive live on the class channel; ones sent while the
  // workspace was closed show when it opens (unread = newer than last seen).
  function setupMessages() {
    const seenKey = `classcode_seen_${info.classId}`;
    const getSeen = () => {
      try {
        return localStorage.getItem(seenKey) || '';
      } catch {
        return '';
      }
    };
    let all = [];
    let shown = [];
    const fmt = (iso) => new Date(iso).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' });
    const draw = () => {
      $('announceList').replaceChildren(
        ...shown.map((a) => {
          const li = document.createElement('li');
          const meta = document.createElement('div');
          meta.className = 'meta';
          meta.textContent = `${a.authorName || 'Teacher'} · ${fmt(a.createdAt)}`;
          const text = document.createElement('div');
          text.className = 'text';
          text.textContent = a.body;
          li.append(meta, text);
          return li;
        }),
      );
      $('announce').hidden = !shown.length;
      $('msgBtn').hidden = !all.length;
      $('msgBtn').classList.toggle('unread', all.some((a) => a.createdAt > getSeen()));
    };
    const markSeen = () => {
      const newest = all.reduce((m, a) => (a.createdAt > m ? a.createdAt : m), getSeen());
      try {
        localStorage.setItem(seenKey, newest);
      } catch {}
    };
    const close = () => {
      markSeen();
      shown = [];
      draw();
    };
    $('announceOk').onclick = close;
    $('announceClose').onclick = close;
    $('msgBtn').onclick = () => {
      shown = all.slice(0, 10);
      draw();
    };
    // 📤 the teacher sent a file to everyone: fetch it now
    classChannel.on('pushed-file', async ({ path } = {}) => {
      if (typeof path !== 'string' || badName(path)) return;
      try {
        const f = (await store.list()).find((x) => x.path === path);
        if (!f) return;
        const fresh = !vfs.has(path);
        if (vfs.get(path) !== f.content) vfs.set(path, f.content, 'remote');
        $('saved').textContent = `📤 Your teacher sent you ${path}`;
        $('saved').className = '';
        if (fresh && !active) openFile(path, { announce: false });
      } catch {}
    });
    classChannel.on('announce', (a) => {
      if (!a || typeof a.body !== 'string' || all.some((x) => x.id === a.id)) return;
      all = [a, ...all];
      shown = [a, ...shown.filter((x) => x.id !== a.id)].slice(0, 5);
      draw();
    });
    classChannel.on('unannounce', ({ id } = {}) => {
      all = all.filter((a) => a.id !== id);
      shown = shown.filter((a) => a.id !== id);
      draw();
    });
    backend
      .listAnnouncements(info.classId, 20)
      .then((list) => {
        all = [...all, ...list.filter((a) => !all.some((x) => x.id === a.id))].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        const seen = getSeen();
        const unread = all.filter((a) => a.createdAt > seen).slice(0, 5);
        if (unread.length) shown = unread;
        draw();
      })
      .catch(() => {});
  }

  // -------------------------------------------------------------- teacher --
  // Teachers and admins. When the student has the workspace open, the
  // terminal is the student's (live, both can type). When the student is not
  // there, the terminal runs in the teacher's own browser so they can still
  // run the code. Either way the teacher can edit files.
  function teacherMode() {
    const live = $('live');
    live.hidden = false;
    let online = false;
    let local = null; // the teacher's own terminal session while the student is away
    let localTimer = null;

    let studentHand = false; // the student's ✋, from presence (may arrive before the live connection)
    const setOnline = (on) => {
      online = on;
      live.className = on ? 'pill on' : 'pill';
      live.textContent = on ? (studentHand ? 'Live · ✋ needs help' : 'Live') : isPartner ? 'Partner not here' : 'Student not here';
      $('termnote').textContent = on
        ? `You are in ${isPartner ? 'your partner' : 'the student'}\u2019s terminal`
        : `${isPartner ? 'Your partner does' : 'The student does'} not have this workspace open. This terminal runs in your browser.`;
    };
    const startLocal = () => {
      clearTimeout(localTimer);
      if (local || online) return;
      term.reset();
      local = new Session({ write: (d) => term.write(d), vfs, onPreview: showPreview, compileTs, ...shellIdentity });
      local.start();
    };
    const stopLocal = () => {
      clearTimeout(localTimer);
      local?.dispose();
      local = null;
    };

    setOnline(false);
    $('termnote').textContent = `Connecting to ${isPartner ? 'your partner' : 'the student'}\u2019s workspace...`;
    term.write(`\x1b[2mLooking for ${isPartner ? 'your partner' : 'the student'}...\x1b[0m\r\n`);
    localTimer = setTimeout(startLocal, 3000); // no answer: the student is not here

    const follow = (path) => {
      if ($('follow').checked && path && vfs.has(path)) openFile(path, { announce: false });
    };
    let studentActive = null;
    $('follow').onchange = () => follow(studentActive);

    channel.on('snapshot', async ({ term: text, active: path }) => {
      stopLocal();
      setOnline(true);
      term.reset();
      term.write(String(text || ''));
      // the student may have changed files while we were not listening
      try {
        const fresh = await store.list();
        const seen = new Set(fresh.map((f) => f.path));
        for (const f of fresh) vfs.set(f.path, f.content, 'remote');
        for (const p of vfs.paths()) if (!seen.has(p)) vfs.delete(p, 'remote');
        for (const d of [...vfs.dirs]) if (!seen.has(d + '/')) vfs.delete(d + '/', 'remote');
      } catch {}
      studentActive = path;
      follow(path);
      if (!active) openFile(vfs.paths()[0] || null, { announce: false });
    });
    channel.on('out', ({ d }) => {
      if (online) term.write(String(d));
      else channel.send('hello', {}); // the student is back: ask for the full picture
    });
    channel.on('active', ({ path }) => {
      studentActive = path;
      follow(path);
    });
    const wentAway = () => {
      if (!online) return;
      setOnline(false);
      term.write(`\r\n\x1b[2m[${isPartner ? 'your partner' : 'the student'} closed the workspace]\x1b[0m\r\n`);
      localTimer = setTimeout(startLocal, 1500);
    };
    channel.on('bye', wentAway);
    // Closing the tab does not always get a goodbye out; presence catches that.
    classChannel.onPresence((states) => {
      const me = states.find((s) => s.workspaceId === wsId);
      studentHand = !!me?.hand;
      if (!me) return wentAway();
      if (online) live.textContent = studentHand ? 'Live · ✋ needs help' : 'Live';
    });

    term.onData((d) => {
      if (online) channel.send('in', { d });
      else local?.input(d);
    });
    $('run').onclick = () => {
      if (online) channel.send('run', runTarget());
      else runActive(local);
      term.focus();
    };
    channel.send('hello', {});
  }
}

const quote = (p) => (/[\s"']/.test(p) ? JSON.stringify(p) : p);

if (demoMode) document.body.classList.add('demo');
if (tryDemo) {
  const pill = document.createElement('a');
  pill.className = 'pill wait';
  pill.href = './';
  pill.textContent = 'Demo';
  pill.title = "You're trying ClassCode with made-up data. Nothing is saved online.";
  document.getElementById('who').after(pill);
}
main().catch((e) => {
  console.error(e);
  fatal(e.message || String(e));
});

applyReading();

/** Indexes of lines in `b` that are not in `a` (a line diff, kept small for code-along). */
function addedLines(a, b) {
  if (a.length > 600 || b.length > 600) return b.map((_, i) => i).filter((i) => a[i] !== b[i]);
  const n = a.length;
  const m = b.length;
  const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out = [];
  let i = 0;
  let j = 0;
  while (j < m) {
    if (i < n && a[i] === b[j]) i++, j++;
    else if (i < n && dp[i + 1][j] >= dp[i][j + 1]) i++;
    else out.push(j++);
  }
  return out;
}

// ✨ smooth motion on this page (motion.js)
installMotion();
