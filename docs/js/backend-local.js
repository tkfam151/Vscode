// Demo data layer: everything lives in this browser (localStorage), and live
// channels use BroadcastChannel so two tabs can play teacher and student.
// Not secure and not shared between computers. For trying the site only.

// "Try the demo" on the real site uses its own storage, so it never mixes with anything else.
let DB_KEY = 'classcode_demo_db';
let SESSION_KEY = 'classcode_demo_user'; // sessionStorage: one signed-in user per tab
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

const load = () => {
  try {
    return JSON.parse(localStorage.getItem(DB_KEY)) || { users: [], classes: [], enrollments: [], files: {} };
  } catch {
    return { users: [], classes: [], enrollments: [], files: {} };
  }
};
const save = (db) => localStorage.setItem(DB_KEY, JSON.stringify(db));
const uid = () => crypto.randomUUID();
const publicUser = (u) => ({ id: u.id, displayName: u.displayName, role: u.role, email: u.email, orgId: u.orgId || null, guestUntil: u.guestUntil || null, mustChangePassword: !!u.mustChangePassword, avatar: u.avatar || null });
const GUEST_DOMAIN = 'guest.classcode.net';
const GUEST_HOURS = 48;

// The same limits the database enforces (supabase/schema.sql).
function checkMaterial(m) {
  m.title = String(m.title || '').trim();
  m.body = String(m.body ?? '');
  if (!['note', 'link', 'file'].includes(m.kind)) throw new Error('Unknown kind of material');
  if (!m.title || m.title.length > 120) throw new Error('A title must be 1 to 120 characters');
  if (m.body.length > 4200000) throw new Error('That is too big (about 3 MB at most)');
  if (m.kind === 'link' && !/^https?:\/\//i.test(m.body)) throw new Error('A link must start with http:// or https://');
  return m;
}

// Quiz settings: shuffle the questions, and a time limit in minutes (1 to 300).
// ✅ a mark from the checks: visible checks (run on the student's computer) plus hidden ones (checked on the server)
function checkMark(a, checks, hiddenResult, hiddenCount) {
  const visible = (a.tests || []).length;
  const passedVisible = Math.min(visible, Array.isArray(checks) ? checks.filter((c) => c?.pass === true).length : 0);
  const total = visible + hiddenCount;
  if (!total) return null;
  return Math.round(((Number(a.points) || 0) * (passedVisible + Math.min(hiddenCount, hiddenResult?.passed || 0))) / total * 10) / 10;
}
function cleanSettings(x) {
  const out = {};
  if (x?.shuffle) out.shuffle = true;
  const t = Math.round(Number(x?.timeLimit) || 0);
  if (t > 0) out.timeLimit = Math.min(t, 300);
  // skills the assignment practises (for the skills map), and easier / challenge versions
  const skills = Array.isArray(x?.skills) ? [...new Set(x.skills.map((k) => String(k || '').trim().slice(0, 30)).filter(Boolean))].slice(0, 8) : [];
  if (skills.length) out.skills = skills;
  const easy = String(x?.levels?.easy || '').trim().slice(0, 3000);
  const hard = String(x?.levels?.hard || '').trim().slice(0, 3000);
  if (easy || hard) out.levels = { ...(easy && { easy }), ...(hard && { hard }) };
  // scheduled publish, late rules and a checklist before handing in
  if (x?.publishAt && !Number.isNaN(Date.parse(x.publishAt))) out.publishAt = new Date(x.publishAt).toISOString();
  const per = Math.max(0, Math.min(100, Math.round(Number(x?.late?.perDay) || 0)));
  if (per || x?.late?.closed) out.late = { ...(per && { perDay: per }), ...(x.late.closed && { closed: true }) };
  const list = Array.isArray(x?.checklist) ? x.checklist.map((k) => String(k || '').trim().slice(0, 120)).filter(Boolean).slice(0, 6) : [];
  if (list.length) out.checklist = list;
  const cat = String(x?.category || '').trim().slice(0, 40);
  if (cat) out.category = cat;
  if (x?.board) out.board = true;
  if (x?.autoMark) out.autoMark = true;
  if (typeof x?.after === 'string' && /^[\w-]{1,60}$/.test(x.after)) out.after = x.after;
  // 🚩 project milestones
  const ms = Array.isArray(x?.milestones) ? x.milestones.map((m) => ({ title: String(m?.title || '').trim().slice(0, 80), ...(/^\d{4}-\d{2}-\d{2}$/.test(m?.due || '') ? { due: m.due } : {}) })).filter((m) => m.title).slice(0, 8) : [];
  if (ms.length) out.milestones = ms;
  // 🎓 Google Classroom: which Classroom post goes with this work (class id → post id)
  const gcl = Object.entries(x?.gclassroom || {}).filter(([k, v]) => /^\d{1,30}$/.test(k) && /^\d{1,30}$/.test(String(v))).slice(0, 10);
  if (gcl.length) out.gclassroom = Object.fromEntries(gcl.map(([k, v]) => [k, String(v)]));
  return out;
}
// Students see an assignment once it is published and its scheduled time has come.
// With a student id, it must also be for that student (assignees: null = the whole class).
const isOpen = (a, who) => !!a?.published && (!a.settings?.publishAt || a.settings.publishAt <= new Date().toISOString()) && (!who || !a.assignees || a.assignees.includes(who));
// Links, YouTube videos and small files on an assignment.
function cleanAttachments(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (const x of list.slice(0, 10)) {
    const title = String(x?.title || '').trim().slice(0, 120);
    if (x?.kind === 'file') {
      const data = String(x.data || '');
      if (!/^data:[\w.+-]+\/[\w.+-]+;base64,/.test(data)) continue;
      out.push({ kind: 'file', title: title || String(x.name || 'file').slice(0, 120), name: String(x.name || 'file').slice(0, 120), data });
    } else {
      const url = String(x?.url || '').trim();
      if (!/^https?:\/\/\S+$/.test(url) || url.length > 1000) continue;
      out.push({ kind: x?.kind === 'youtube' ? 'youtube' : 'link', title: title || url, url });
    }
  }
  if (JSON.stringify(out).length > 2000000) throw new Error('The attached files are too big (2 MB in all)');
  return out;
}
const cleanHints = (list) => (Array.isArray(list) ? list.map((x) => String(x || '').trim().slice(0, 2000)).filter(Boolean).slice(0, 5) : []);

// Days in a row with a right daily-challenge answer; weekends don't break it.
function streakOf(list, today) {
  const ok = new Set(list.filter((x) => x.correct).map((x) => x.day));
  const d = new Date(today + 'T12:00:00Z');
  const key = () => d.toISOString().slice(0, 10);
  const back = () => d.setUTCDate(d.getUTCDate() - 1);
  if (!ok.has(key())) back();
  let n = 0;
  for (;;) {
    while ([0, 6].includes(d.getUTCDay()) && !ok.has(key())) back();
    if (!ok.has(key()) || n > 2000) break;
    n++;
    back();
  }
  return n;
}

function checkAssignment(a) {
  const out = {
    classId: a.classId,
    title: String(a.title || '').trim(),
    instructions: String(a.instructions || ''),
    kind: ['code', 'quiz'].includes(a.kind) ? a.kind : 'code',
    dueAt: a.dueAt || null,
    points: Number(a.points ?? 100),
    folder: a.folder ? String(a.folder).trim() : null,
    starter: a.starter || [],
    tests: a.tests || [],
    testFile: a.testFile || null,
    quiz: a.quiz || [],
    rubric: a.rubric || [],
    published: a.published !== false,
    settings: cleanSettings(a.settings),
    topic: String(a.topic || '').trim().slice(0, 60) || null,
    assignees: Array.isArray(a.assignees) && a.assignees.length ? [...new Set(a.assignees)].slice(0, 500) : null,
    attachments: cleanAttachments(a.attachments),
  };
  if (!out.title || out.title.length > 120) throw new Error('A title must be 1 to 120 characters');
  if (!(out.points >= 0 && out.points <= 10000)) throw new Error('Points must be from 0 to 10000');
  if (out.folder && !/^[A-Za-z0-9][A-Za-z0-9 ._-]{0,59}$/.test(out.folder)) throw new Error('The folder name can use letters, numbers, spaces, dots, dashes and underscores');
  return out;
}

function quizScore(a, key, answers, who) {
  let total = 0;
  for (const q of a.quiz) total += scoreQuestion(q, answers?.[q.id], key[q.id], who);
  return Math.round(total * 100) / 100;
}

export const KUDOS_REASONS = ['helped', 'idea', 'kind', 'teamwork', 'effort'];

const THEME_IDS = ['off', 'monthly', 'jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
// 🎉 event themes, checked like the database does
const cleanEvents = (events) => {
  if (!Array.isArray(events) || events.length > 30) throw new Error('Up to 30 events');
  return events.map((e) => {
    const name = String(e?.name || '').trim();
    if (!name || name.length > 40) throw new Error('Give each event a name of up to 40 characters');
    if (String(e.deco || '').length > 40) throw new Error('Decorations: up to 40 characters');
    if (!THEME_IDS.slice(2).includes(e.colour)) throw new Error('Pick the colours for each event');
    const ok = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '') && !isNaN(new Date(d));
    if (!ok(e.from) || !ok(e.to)) throw new Error('Each event needs a start and end date');
    if (e.to < e.from || (new Date(e.to) - new Date(e.from)) / 86400000 > 62) throw new Error('An event ends on or after its start, and lasts up to 2 months');
    return { id: e.id || crypto.randomUUID(), name, deco: String(e.deco || ''), colour: e.colour, from: e.from, to: e.to };
  });
};
const eventToday = (events) => {
  const d = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Bangkok' });
  const e = (events || []).filter((x) => x.from <= d && d <= x.to).sort((a, b) => new Date(a.to) - new Date(a.from) - (new Date(b.to) - new Date(b.from)))[0];
  return e ? 'ev:' + JSON.stringify({ name: e.name, deco: e.deco, colour: e.colour }) : null;
};

const blankSubmission = (a, studentId) => ({
  id: crypto.randomUUID(), assignmentId: a.id, classId: a.classId, studentId, status: 'working', files: [], answers: {},
  turnedInAt: null, autoScore: null, checkResults: null, score: null, feedback: '', rubricScores: {}, comments: [], gradedAt: null, returnedAt: null,
});

// What a student may see of their own work: the mark and comments only once returned.
function subView(s, full) {
  const v = structuredClone(s);
  if (!full && s.status !== 'returned') for (const k of ['score', 'autoScore', 'feedback', 'rubricScores', 'comments']) v[k] = null;
  return v;
}

// A school's link name, like the database checks it.
function checkSlug(db, slug, id) {
  const v = String(slug || '').trim().toLowerCase();
  if (!v) return null;
  if (!/^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$/.test(v) || ['www', 'app', 'api', 'admin', 'docs', 'js', 'vendor', 'screenshots', 'demo', 'mail', 'classcode'].includes(v)) {
    throw new Error("The link name can use lowercase letters, numbers and dashes (2 to 40), and can't be a reserved word");
  }
  if ((db.orgs || []).some((o) => o.slug === v && o.id !== id)) throw new Error(`Another school or CCA already uses classcode.net/${v}`);
  return v;
}

import { scoreQuestion } from './quizscore.js';
import { cleanText, quietNow } from './safety.js';

const orgOf = (db, classId) => (db.orgs || []).find((o) => o.id === db.classes.find((c) => c.id === classId)?.orgId) || null;
const featOn = (o, key) => !o || (o.features || {})[key] !== false;
// the class a parents' meeting link opens (when the link, the class and the switches are on)
const ptmLinkClass = (db, token) => {
  const id = token && Object.keys(db.ptmLinks || {}).find((k) => db.ptmLinks[k].token === token);
  const c = id && db.classes.find((x) => x.id === id && !x.archivedAt);
  return c && featOn(orgOf(db, c.id), 'ptmlink') && featOn(orgOf(db, c.id), 'booking') ? c : null;
};

const localDay = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

// Code history, like the database's: the old text is kept when it is more than a minute since the last kept version.
function keepVersion(db, ws, path, old, next, deleted) {
  if (old == null || old === next || old.startsWith('data:') || old.length > 300000 || path.endsWith('/')) return;
  const list = (((db.versions ||= {})[ws] ||= {})[path] ||= []);
  const last = list[list.length - 1];
  if (!deleted && last && Date.now() - new Date(last.savedAt) < 60000) return;
  list.push({ id: Date.now() + Math.random(), savedAt: new Date().toISOString(), content: old, deleted });
  if (list.length > 60) list.splice(0, list.length - 60);
}

export function create({ tryDemo = false } = {}) {
  if (tryDemo) {
    DB_KEY = 'classcode_try_db';
    SESSION_KEY = 'classcode_try_user';
  }
  let me = null;

  // ⚔️ battles: a race lasts 10 minutes after a 5-second countdown; open invites end after 10 minutes.
  const BATTLE_MS = 605000;
  function settleBattle(b) {
    if (b.status === 'running' && Date.now() > Date.parse(b.startedAt) + BATTLE_MS) {
      Object.assign(b, { status: 'done', endedAt: new Date(Date.parse(b.startedAt) + BATTLE_MS).toISOString(), winner: b.aPassed > b.bPassed ? b.a : b.bPassed > b.aPassed ? b.b : null });
    } else if (b.status === 'invited' && Date.now() > Date.parse(b.createdAt) + 600000) Object.assign(b, { status: 'cancelled', endedAt: new Date().toISOString() });
  }
  const battleView = (db, b) => {
    const name = (id) => db.users.find((u) => u.id === id)?.displayName || '';
    return {
      id: b.id, classId: b.classId, problem: b.problem, inputs: b.tests.map((t) => ({ id: t.id, input: t.input })), total: b.tests.length,
      status: b.status, createdAt: b.createdAt, startsAt: b.startedAt || null, endedAt: b.endedAt || null,
      a: { id: b.a, name: name(b.a), passed: b.aPassed, at: b.aAt || null, tries: b.aTries },
      b: { id: b.b, name: name(b.b), passed: b.bPassed, at: b.bAt || null, tries: b.bTries },
      winner: b.winner || null, me: me?.id,
    };
  };
  const outNorm = (s) => String(s ?? '').replace(/\r/g, '').replace(/[ \t]+(\n|$)/g, '$1').replace(/^[ \n\t]+|[ \n\t]+$/g, '');
  function whyDiff(got, want) {
    if (!got) return 'nothing';
    if (got.toLowerCase() === want.toLowerCase()) return 'case';
    if (got.replace(/\s/g, '') === want.replace(/\s/g, '')) return 'space';
    if (got.includes(want)) return 'extra';
    if (want.startsWith(got)) return 'missing';
    if (got.split('\n').length !== want.split('\n').length) return 'lines';
    return 'different';
  }


  // Roles: owner (everything, every school), admin (one school or CCA), teacher, student.
  const isStaff = (u) => u && ['teacher', 'admin', 'owner'].includes(u.role);
  const isAdmin = (u) => u && (u.role === 'admin' || u.role === 'owner');
  // an owner, or an admin of that school/CCA (admins without one manage the classes without one)
  // owners: anyone; admins: staff of their school and students in their school's classes
  const adminOfUser = (db, userId) => {
    if (!me || !['admin', 'owner'].includes(me.role)) return false;
    if (me.role === 'owner') return true;
    const u = db.users.find((x) => x.id === userId);
    if (!u) return false;
    if (u.role !== 'student') return u.role !== 'owner' && (u.orgId || null) === (me.orgId || null);
    return db.enrollments.some((e) => e.studentId === userId && (db.classes.find((c) => c.id === e.classId)?.orgId || null) === (me.orgId || null));
  };
  // Remove an account and what it made (its classes if a teacher, its work if a student).
  const dropUser = (db, id) => {
    const classIds = new Set(db.classes.filter((c) => c.teacherId === id).map((c) => c.id));
    const gone = db.enrollments.filter((e) => classIds.has(e.classId) || e.studentId === id);
    for (const e of gone) delete db.files[e.id];
    db.enrollments = db.enrollments.filter((e) => !gone.includes(e));
    db.classes = db.classes.filter((c) => !classIds.has(c.id));
    db.submissions = (db.submissions || []).filter((x) => x.studentId !== id);
    db.users = db.users.filter((u) => u.id !== id);
  };
  // Guest trials whose time is up are deleted (the database does the same).
  const purgeGuests = () => {
    const db = load();
    const old = db.users.filter((u) => u.guestUntil && Date.parse(u.guestUntil) < Date.now());
    if (!old.length) return;
    for (const u of old) dropUser(db, u.id);
    save(db);
  };
  const adminOf = (orgId) => !!me && (me.role === 'owner' || (me.role === 'admin' && (me.orgId || null) === (orgId || null)));
  // the class's teacher, a co-teacher, or an admin over it
  const teaches = (c, db = load()) => !!me && !!c && (c.teacherId === me.id || (db.classTeachers || []).some((t) => t.classId === c.id && t.teacherId === me.id) || adminOf(c.orgId));
  const need = (role) => {
    if (!me) throw new Error('Please sign in');
    // 🎒 teachers can be students in classes they joined; each student action still checks the class enrolment
    const ok = !role || (role === 'teacher' ? isStaff(me) : role === 'admin' ? isAdmin(me) : role === 'student' ? me.role === 'student' || me.role === 'teacher' : me.role === role);
    if (!ok) throw new Error('Not allowed');
  };
  const ownClass = (db, classId) => {
    need('teacher');
    const c = db.classes.find((x) => x.id === classId && teaches(x, db));
    if (!c) throw new Error('Class not found');
    return c;
  };
  // a team on a project board that the signed-in user may work on (a member, or a teacher of the class)
  const boardTeam = (db, teamId) => {
    for (const b of db.boards || []) {
      const t = b.teams.find((x) => x.id === teamId);
      if (t && (t.members.includes(me.id) || teaches(db.classes.find((c) => c.id === b.classId), db))) return t;
    }
    throw new Error('Team not found');
  };
  // the activity log, like the database's cc_audit()
  const logAct = (db, orgId, action, detail = '') => {
    (db.auditLog ||= []).unshift({ id: Date.now() + Math.random(), orgId: orgId || null, actor: me?.displayName || 'ClassCode', action, detail: String(detail).slice(0, 2000), at: new Date().toISOString() });
    if (db.auditLog.length > 2000) db.auditLog.length = 2000;
  };
  // the word filter, like the database's cc_filter_text(): hides blocked words and tells the teacher
  const filter = (db, classId, text, where) => {
    const o = orgOf(db, classId);
    if (!featOn(o, 'wordfilter') || !text) return text;
    const clean = cleanText(text, o?.safety?.words);
    const c = db.classes.find((x) => x.id === classId);
    if (clean !== text && !teaches(c, db)) {
      (db.reports ||= []).push({ id: uid(), classId, orgId: c?.orgId || null, reporterId: null, kind: 'auto', target: where, targetUser: me.id, excerpt: text.slice(0, 1000), reason: 'word', note: 'The word filter hid words in this.', status: 'open', action: '', handledBy: null, handledAt: null, createdAt: new Date().toISOString() });
    }
    return clean;
  };
  const inviteLink = (u) => {
    u.inviteToken = uid();
    return new URL('set-password.html', location.href).href.split(/[?#]/)[0] + '?invite=' + u.inviteToken;
  };

  const access = (db, wsId) => {
    const e = db.enrollments.find((x) => x.id === wsId);
    const c = e && db.classes.find((x) => x.id === e.classId);
    if (!e || !c || !me) return null;
    const paired = (e.kind || 'student') === 'student' && (db.pairs || []).some((p) => p.classId === c.id && ((p.a === e.studentId && p.b === me.id) || (p.b === e.studentId && p.a === me.id)));
    const role = e.studentId === me.id ? 'student' : teaches(c, db) ? 'teacher' : paired ? 'partner' : null;
    return role ? { e, c, role } : null;
  };

  return {
    async init() {
      const id = sessionStorage.getItem(SESSION_KEY);
      const u = id && load().users.find((x) => x.id === id);
      me = u ? publicUser(u) : null;
      return me;
    },

    async signInWith(provider) {
      throw new Error(`${provider === 'apple' ? 'Apple' : 'Google'} sign-in needs the Supabase setup (it is not available in demo mode).`);
    },

    // "Try the demo": made-up teacher, student and class, created the first time.
    async demoSignInAs(role) {
      let db = load();
      if (!db.seeded) {
        localStorage.removeItem(DB_KEY);
        db = load();
        const teacher = { id: uid(), email: 'teacher@demo.classcode', password: uid(), displayName: 'Ms Demo', role: 'teacher' };
        const student = { id: uid(), email: 'student@demo.classcode', password: uid(), displayName: 'Alex Demo', role: 'student' };
        const classmate = { id: uid(), email: 'sam@demo.classcode', password: uid(), displayName: 'Sam Demo', role: 'student' };
        db.users.push(teacher, student, classmate);
        save(db);
        me = publicUser(teacher);
        const { id: classId } = await this.createClass('Demo Coding CCA');
        await this.saveStarterFile(classId, 'main.py', 'name = input("What is your name? ")\nprint(f"Hello, {name}! Welcome to ClassCode.")\n');
        await this.saveStarterFile(classId, 'index.html', '<!doctype html>\n<h1>My first web page</h1>\n<p>Edit me and press Run.</p>\n');
        await this.addMaterial(classId, { kind: 'note', title: 'Lesson 1: loops', body: '# Loops\n\nA `for` loop repeats code:\n\n```python\nfor i in range(3):\n    print("Hi", i)\n```\n\nTry changing `3` to `10`!' });
        await this.addMaterial(classId, { kind: 'link', title: 'Python for beginners', body: 'https://docs.python.org/3/tutorial/' });
        await this.saveAssignment(classId, {
          title: 'Double it', kind: 'code', points: 10, folder: 'Double-it', dueAt: new Date(Date.now() + 7 * 86400000).toISOString(),
          instructions: 'Read a whole number and print **double** it.\n\nPress **Start**, finish `main.py`, press **Run checks**, then **Hand in**.',
          starter: [{ path: 'main.py', content: 'n = int(input())\n# print double n here\n' }],
          tests: [{ name: '5 gives 10', input: '5', expected: '10', match: 'exact' }, { name: '21 gives 42', input: '21', expected: '42', match: 'exact' }],
          testFile: 'main.py', rubric: [{ id: 'r1', text: 'Correct output', points: 7 }, { id: 'r2', text: 'Tidy code', points: 3 }],
        });
        await this.saveAssignment(classId, {
          title: 'Quick quiz', kind: 'quiz', points: 2,
          quiz: [{ id: 'q1', type: 'choice', text: 'What does `print(2 + 3)` show?', options: ['23', '5', '2 + 3'], points: 1 }, { id: 'q2', type: 'short', text: 'Which keyword starts a loop that repeats a set number of times?', options: [], points: 1 }],
          key: { q1: 1, q2: ['for'] },
        });
        await this.postAnnouncement(classId, 'Welcome to the demo class! 👋 Try the "Double it" assignment in the Work tab of your workspace.');
        await this.saveDocument(classId, { title: 'AI Usage Agreement · Demo Coding CCA', body: '# AI Usage Agreement\n\nI will use AI to **understand and learn**, not to hand in work that isn\'t mine. I will say when I used AI, and I won\'t use it in tests.\n\n---\n\nBy signing, I agree.', requireGuardian: false });
        const code = load().classes.find((c) => c.id === classId).joinCode;
        for (const s of [classmate, student]) {
          me = publicUser(s);
          await this.joinClass(code);
        }
        const ws = load().enrollments.find((e) => e.studentId === classmate.id).id;
        me = publicUser(classmate);
        await this.askTeacher({ workspaceId: ws, message: 'My loop never stops, can you help?', filePath: 'main.py', line: 2 });
        db = load();
        db.seeded = true;
        save(db);
      }
      const u = load().users.find((x) => x.email === (role === 'teacher' ? 'teacher@demo.classcode' : 'student@demo.classcode'));
      sessionStorage.setItem(SESSION_KEY, u.id);
      return (me = publicUser(u));
    },

    // Sign-ups are students. Demo only: the first account becomes the owner,
    // standing in for the SQL step in the real setup.
    async signUp({ email, password, displayName }) {
      const db = load();
      email = email.trim().toLowerCase();
      if (db.users.some((u) => u.email === email)) throw new Error('That email already has an account');
      const role = db.users.some((u) => isAdmin(u)) ? 'student' : 'owner';
      const u = { id: uid(), email, password, displayName: cleanText(displayName.trim()) || email, role };
      db.users.push(u);
      save(db);
      sessionStorage.setItem(SESSION_KEY, u.id);
      return (me = publicUser(u));
    },

    async signIn({ email, password }) {
      const guest = !email.includes('@');
      if (guest) purgeGuests();
      const login = guest ? `${email.trim().toLowerCase()}@${GUEST_DOMAIN}` : email.trim().toLowerCase();
      const u = load().users.find((x) => x.email === login);
      if (guest && (!u || u.password !== password)) throw new Error('Wrong guest name or password. Guest trials stop working after 48 hours.');
      if (u?.pending) throw new Error('Set your password first, using the link from your invite');
      if (!u || u.password !== password) {
        // 🔐 count wrong passwords for the account, like the sign-in page does with the database
        if (u) {
          const db = load();
          const day = localDay(new Date());
          const f = (db.failedSignIns ||= []).find((x) => x.userId === u.id && x.day === day);
          f ? f.count++ : db.failedSignIns.push({ userId: u.id, day, count: 1 });
          save(db);
        }
        throw new Error('Wrong email or password');
      }
      {
        const db = load();
        const x = db.users.find((y) => y.id === u.id);
        x.lastSignIn = new Date().toISOString();
        (x.signIns ||= []).push(x.lastSignIn);
        x.signIns = x.signIns.slice(-200);
        save(db);
      }
      sessionStorage.setItem(SESSION_KEY, u.id);
      return (me = publicUser(u));
    },

    async signOut() {
      sessionStorage.removeItem(SESSION_KEY);
      me = null;
    },

    // ---- admin: teacher accounts. No email in demo mode: the page shows the link instead. ----
    async listStaff() {
      need('admin');
      const db = load();
      const order = { owner: 0, admin: 1, teacher: 2 };
      return db.users
        .filter((u) => isStaff(u) && !u.guestUntil && (me.role === 'owner' || (u.role !== 'owner' && adminOf(u.orgId))))
        .map((u) => ({
          id: u.id, displayName: u.displayName, role: u.role, email: u.email, status: u.pending ? 'invited' : 'active',
          classCount: db.classes.filter((c) => c.teacherId === u.id).length, orgId: u.orgId || null, orgName: (db.orgs || []).find((o) => o.id === u.orgId)?.name || '',
        }))
        .sort((a, b) => order[a.role] - order[b.role] || a.displayName.localeCompare(b.displayName));
    },

    async inviteStaff({ email, displayName, role, orgId }) {
      need('admin');
      const db = load();
      // owners choose the school/CCA; admins always add to their own
      orgId = me.role === 'owner' ? orgId || null : me.orgId || null;
      if (orgId && !(db.orgs || []).some((o) => o.id === orgId)) throw new Error('School or CCA not found');
      email = email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid email address');
      if (!displayName.trim()) throw new Error("Enter the teacher's name");
      if (db.users.some((u) => u.email === email)) throw new Error('That email already has an account');
      const u = { id: uid(), email, password: null, pending: true, displayName: displayName.trim().slice(0, 60), role: role === 'admin' ? 'admin' : 'teacher', orgId };
      const demoLink = inviteLink(u);
      db.users.push(u);
      save(db);
      return { id: u.id, demoLink };
    },

    async resendInvite(id) {
      need('admin');
      const db = load();
      const u = db.users.find((x) => x.id === id && isStaff(x) && x.role !== 'owner' && adminOf(x.orgId));
      if (!u) throw new Error('Teacher account not found');
      const demoLink = inviteLink(u);
      save(db);
      return { sent: u.pending ? 'invite' : 'reset', demoLink };
    },

    // ---- admin: guest trial accounts (48 hours) ----
    async listGuests() {
      need('admin');
      purgeGuests();
      const db = load();
      return db.users
        .filter((u) => u.guestUntil && (me.role === 'owner' || adminOf(u.orgId)))
        .map((u) => ({ id: u.id, displayName: u.displayName, role: u.role, name: u.email.split('@')[0], guestUntil: u.guestUntil, lastSignIn: u.lastSignIn || null, classCount: db.classes.filter((c) => c.teacherId === u.id).length }))
        .sort((a, b) => a.guestUntil.localeCompare(b.guestUntil));
    },
    async createGuest({ name, password, displayName, role, orgId }) {
      need('admin');
      const db = load();
      name = String(name || '').trim().toLowerCase();
      if (!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(name)) throw new Error('A guest name is 3 to 30 letters or numbers (dots, dashes and underscores are fine), with no spaces');
      if (String(password || '').length < 8) throw new Error('The password must be at least 8 characters');
      const email = `${name}@${GUEST_DOMAIN}`;
      if (db.users.some((u) => u.email === email)) throw new Error('That guest name is taken. Choose another.');
      const guestUntil = new Date(Date.now() + GUEST_HOURS * 3600_000).toISOString();
      const u = { id: uid(), email, password, displayName: cleanText(String(displayName || '').trim().slice(0, 60)) || name, role: role === 'student' ? 'student' : 'teacher', orgId: me.role === 'owner' ? orgId || me.orgId || null : me.orgId || null, guestUntil };
      db.users.push(u);
      save(db);
      return { id: u.id, guestUntil };
    },
    async extendGuest(id) {
      need('admin');
      const db = load();
      const u = db.users.find((x) => x.id === id && x.guestUntil && (me.role === 'owner' || adminOf(x.orgId)));
      if (!u) throw new Error('Guest account not found');
      u.guestUntil = new Date(Date.now() + GUEST_HOURS * 3600_000).toISOString();
      save(db);
      return { guestUntil: u.guestUntil };
    },
    async removeGuest(id) {
      need('admin');
      const db = load();
      if (!db.users.some((x) => x.id === id && x.guestUntil && (me.role === 'owner' || adminOf(x.orgId)))) throw new Error('Guest account not found');
      dropUser(db, id);
      save(db);
    },

    async removeStaff(id) {
      need('admin');
      if (id === me.id) throw new Error("You can't remove your own account");
      const db = load();
      if (!db.users.some((x) => x.id === id && isStaff(x) && x.role !== 'owner' && adminOf(x.orgId))) throw new Error('Teacher account not found');
      const classIds = new Set(db.classes.filter((c) => c.teacherId === id).map((c) => c.id));
      for (const e of db.enrollments.filter((x) => classIds.has(x.classId))) delete db.files[e.id];
      db.enrollments = db.enrollments.filter((e) => !classIds.has(e.classId));
      db.classes = db.classes.filter((c) => !classIds.has(c.id));
      db.users = db.users.filter((u) => u.id !== id);
      save(db);
    },

    // Demo mode sends no email: the page shows the reset link instead.
    async requestPasswordReset(email) {
      const db = load();
      const u = db.users.find((x) => x.email === String(email).trim().toLowerCase());
      if (!u) return {};
      const demoLink = inviteLink(u);
      save(db);
      return { demoLink };
    },

    // ---- set-password page ----
    async invitedUser() {
      const token = new URLSearchParams(location.search).get('invite');
      const u = token && load().users.find((x) => x.inviteToken === token);
      return u ? { email: u.email, displayName: u.displayName } : null;
    },

    async setPassword(password) {
      const token = new URLSearchParams(location.search).get('invite');
      const db = load();
      const u = token && db.users.find((x) => x.inviteToken === token);
      if (!u) throw new Error('This link has expired');
      u.password = password;
      u.pending = false;
      delete u.inviteToken;
      save(db);
      sessionStorage.setItem(SESSION_KEY, u.id);
      me = publicUser(u);
    },

    async listClasses() {
      need();
      const db = load();
      if (isStaff(me)) {
        return db.classes
          .filter((c) => teaches(c, db))
          .map((c) => ({
            orgId: c.orgId || null,
            orgName: (db.orgs || []).find((o) => o.id === c.orgId)?.name || '',
            features: (db.orgs || []).find((o) => o.id === c.orgId)?.features || {},
            coTeacher: c.teacherId !== me.id && (db.classTeachers || []).some((t) => t.classId === c.id && t.teacherId === me.id),
            id: c.id,
            name: c.name,
            joinCode: c.joinCode,
            studentCount: db.enrollments.filter((e) => e.classId === c.id && (e.kind || 'student') === 'student').length,
            teacherName: db.users.find((u) => u.id === c.teacherId)?.displayName || '',
            teacherId: c.teacherId,
            mine: c.teacherId === me.id || (db.classTeachers || []).some((t) => t.classId === c.id && t.teacherId === me.id),
            archivedAt: c.archivedAt || null,
            backdrop: c.backdrop || null,
          }))
          .sort((a, b) => Number(b.mine) - Number(a.mine));
      }
      return this.learningClasses();
    },

    // 🎒 the classes I am a student in (for a teacher: the ones they joined with a code)
    async learningClasses() {
      need();
      const db = load();
      return db.enrollments
        .filter((e) => e.studentId === me.id && (e.kind || 'student') === 'student')
        .map((e) => {
          const c = db.classes.find((x) => x.id === e.classId);
          const t = db.users.find((u) => u.id === c.teacherId);
          const o = (db.orgs || []).find((x) => x.id === c.orgId);
          return { id: c.id, name: c.name, teacherName: t?.displayName || '', workspaceId: e.id, meetLink: c.archivedAt ? null : c.meetLink || null, orgId: c.orgId || null, features: o?.features || {}, archivedAt: c.archivedAt || null, backdrop: c.backdrop || null, orgColor: o?.color || null, holidays: o?.calendar?.holidays || null };
        })
        .sort((a, b) => !!a.archivedAt - !!b.archivedAt);
    },

    async createClass(name, teacherId) {
      need('teacher');
      const db = load();
      const owner = teacherId || me.id;
      const teacher = db.users.find((u) => u.id === owner);
      if (owner !== me.id) {
        if (!isAdmin(me)) throw new Error('Only admins can create classes for other teachers');
        if (!isStaff(teacher) || !adminOf(teacher.orgId)) throw new Error('That person is not a teacher');
      }
      let joinCode;
      do {
        joinCode = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
      } while (db.classes.some((c) => c.joinCode === joinCode));
      const c = { id: uid(), teacherId: owner, name: name.trim(), joinCode, orgId: teacher?.orgId || null };
      db.classes.push(c);
      logAct(db, c.orgId, 'Created a class', c.name);
      save(db);
      return { id: c.id };
    },

    async deleteClass(id) {
      need('teacher');
      const db = load();
      const gone = db.classes.find((c) => c.id === id && teaches(c, db));
      if (!gone) throw new Error('Class not found');
      logAct(db, gone.orgId, 'Deleted a class', gone.name);
      for (const e of db.enrollments.filter((x) => x.classId === id)) delete db.files[e.id];
      db.enrollments = db.enrollments.filter((e) => e.classId !== id);
      db.classes = db.classes.filter((c) => c.id !== id);
      if (db.classFiles) delete db.classFiles[id];
      save(db);
    },

    async getRoster(classId) {
      need('teacher');
      const db = load();
      const c = db.classes.find((x) => x.id === classId && teaches(x, db));
      if (!c) throw new Error('Class not found');
      const students = db.enrollments
        .filter((e) => e.classId === classId && (e.kind || 'student') === 'student')
        .map((e) => {
          const u = db.users.find((x) => x.id === e.studentId);
          return { workspaceId: e.id, studentId: e.studentId, displayName: u?.displayName || '', email: u?.email || '', extraTime: e.extraTime || 0 };
        })
        .sort((a, b) => a.displayName.localeCompare(b.displayName));
      const name = (id) => db.users.find((u) => u.id === id)?.displayName || '';
      const coTeachers = (db.classTeachers || []).filter((t) => t.classId === c.id).map((t) => ({ id: t.teacherId, displayName: name(t.teacherId) }));
      return {
        class: { id: c.id, name: c.name, joinCode: c.joinCode, joinOpen: c.joinOpen !== false, topics: c.topics || [], meetLink: c.meetLink || null, backdrop: c.backdrop || null, archivedAt: c.archivedAt || null, teacherId: c.teacherId, teacherName: name(c.teacherId), orgId: c.orgId || null, orgName: (db.orgs || []).find((o) => o.id === c.orgId)?.name || '', orgLogo: (db.orgs || []).find((o) => o.id === c.orgId)?.logo || null, orgColor: (db.orgs || []).find((o) => o.id === c.orgId)?.color || null, orgPrint: (db.orgs || []).find((o) => o.id === c.orgId)?.print || {}, features: (db.orgs || []).find((o) => o.id === c.orgId)?.features || {}, coTeachers },
        students,
      };
    },

    // ---- announcements ----
    async listAnnouncements(classId, limit = 50) {
      need();
      const db = load();
      const c = db.classes.find((x) => x.id === classId);
      const member = c && (teaches(c, db) || db.enrollments.some((e) => e.classId === classId && e.studentId === me.id));
      if (!member) return [];
      return (db.announcements || [])
        .filter((a) => a.classId === classId && (a.kind || 'note') === 'note' && !a.byStudent && (!a.publishAt || a.publishAt <= new Date().toISOString() || teaches(c, db)))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, limit)
        .map((a) => ({ ...a, authorName: db.users.find((u) => u.id === a.authorId)?.displayName || 'Teacher' }));
    },

    async postAnnouncement(classId, body) {
      const db = load();
      ownClass(db, classId);
      body = String(body).trim();
      if (!body || body.length > 2000) throw new Error('A message must be 1 to 2000 characters');
      const a = { id: uid(), classId, authorId: me.id, body, createdAt: new Date().toISOString() };
      (db.announcements ||= []).push(a);
      save(db);
      return { id: a.id, classId, body, createdAt: a.createdAt };
    },

    async deleteAnnouncement(id) {
      const db = load();
      const a = (db.announcements || []).find((x) => x.id === id);
      if (!a) return;
      ownClass(db, a.classId);
      db.announcements = db.announcements.filter((x) => x.id !== id);
      save(db);
    },

    // ---- 💬 class stream: posts, comments, question posts, private comments ----
    async streamList(classId) {
      need();
      const db = load();
      const c = db.classes.find((x) => x.id === classId);
      const teacher = teaches(c, db);
      const enr = db.enrollments.find((e) => e.classId === classId && e.studentId === me.id && (e.kind || 'student') === 'student');
      if (!c || !(teacher || enr)) return { mode: 'none', muted: false, posts: [] };
      const now = new Date().toISOString();
      const name = (id) => db.users.find((u) => u.id === id)?.displayName || '';
      const isT = (id) => c.teacherId === id || (db.classTeachers || []).some((t) => t.classId === classId && t.teacherId === id);
      const posts = (db.announcements || [])
        .filter((a) => a.classId === classId && (teacher || !a.publishAt || a.publishAt <= now))
        .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.publishAt || b.createdAt).localeCompare(a.publishAt || a.createdAt))
        .slice(0, 100)
        .map((a) => {
          const answers = (db.questionAnswers || []).filter((x) => x.postId === a.id);
          const mine = answers.find((x) => x.studentId === me.id);
          const show = a.kind === 'question' && (teacher || (a.question?.showAnswers && mine));
          return {
            id: a.id, body: a.body, createdAt: a.createdAt, pinned: !!a.pinned, publishAt: a.publishAt || null, kind: a.kind || 'note', question: a.question || null, byStudent: !!a.byStudent,
            authorId: a.authorId, authorName: name(a.authorId) || 'Teacher',
            comments: (db.postComments || []).filter((x) => x.postId === a.id).map((x) => ({ ...x, authorName: name(x.authorId), teacher: isT(x.authorId) })),
            myAnswer: mine?.answer ?? null,
            answers: show ? answers.map((x) => ({ name: name(x.studentId), answer: x.answer, createdAt: x.createdAt })) : null,
          };
        });
      return { mode: c.streamMode || 'comment', muted: !!enr?.streamMuted, posts };
    },
    async streamPost(classId, { body, kind = 'note', question = null, publishAt = null, pinned = false }) {
      const db = load();
      const c = db.classes.find((x) => x.id === classId);
      const teacher = teaches(c, db);
      const enr = db.enrollments.find((e) => e.classId === classId && e.studentId === me?.id && (e.kind || 'student') === 'student');
      if (!teacher && !(enr && !enr.streamMuted && (c.streamMode || 'comment') === 'post')) throw new Error('Only your teacher can post in this class');
      body = String(body || '').trim();
      if (!body || body.length > 2000) throw new Error('A post must be 1 to 2000 characters');
      if (kind === 'question' && !teacher) throw new Error('Only teachers can ask question posts');
      const a = { id: uid(), classId, authorId: me.id, body, createdAt: new Date().toISOString(), kind, question: kind === 'question' ? question : null, publishAt: teacher ? publishAt : null, pinned: teacher && !!pinned, byStudent: !teacher };
      (db.announcements ||= []).push(a);
      save(db);
      return a.id;
    },
    async streamDelete(postId) {
      const db = load();
      const a = (db.announcements || []).find((x) => x.id === postId);
      if (!a) return;
      if (!(teaches(db.classes.find((c) => c.id === a.classId), db) || (a.byStudent && a.authorId === me.id))) throw new Error('You can only delete your own posts');
      db.announcements = db.announcements.filter((x) => x.id !== postId);
      db.postComments = (db.postComments || []).filter((x) => x.postId !== postId);
      save(db);
    },
    async streamPin(postId, pinned) {
      const db = load();
      const a = (db.announcements || []).find((x) => x.id === postId);
      if (!a) return;
      ownClass(db, a.classId);
      a.pinned = !!pinned;
      save(db);
    },
    async streamComment(postId, body) {
      const db = load();
      const a = (db.announcements || []).find((x) => x.id === postId);
      if (!a) throw new Error('Post not found');
      const c = db.classes.find((x) => x.id === a.classId);
      const enr = db.enrollments.find((e) => e.classId === a.classId && e.studentId === me?.id && (e.kind || 'student') === 'student');
      if (!teaches(c, db) && !(enr && !enr.streamMuted && ['post', 'comment'].includes(c.streamMode || 'comment'))) throw new Error('Comments are turned off for you in this class');
      body = String(body || '').trim();
      if (!body || body.length > 1000) throw new Error('A comment must be 1 to 1000 characters');
      (db.postComments ||= []).push({ id: uid(), postId, authorId: me.id, body, createdAt: new Date().toISOString() });
      save(db);
    },
    async streamDeleteComment(id) {
      const db = load();
      const x = (db.postComments || []).find((y) => y.id === id);
      if (!x) return;
      const a = (db.announcements || []).find((y) => y.id === x.postId);
      if (x.authorId !== me.id && !teaches(db.classes.find((c) => c.id === a?.classId), db)) throw new Error('You can only delete your own comments');
      db.postComments = db.postComments.filter((y) => y.id !== id);
      save(db);
    },
    async streamAnswer(postId, answer) {
      const db = load();
      const a = (db.announcements || []).find((x) => x.id === postId && x.kind === 'question');
      if (!a || !db.enrollments.some((e) => e.classId === a.classId && e.studentId === me?.id && (e.kind || 'student') === 'student')) throw new Error('Question not found');
      answer = String(answer || '').trim();
      if (!answer || answer.length > 1000) throw new Error('Write an answer of up to 1000 characters');
      db.questionAnswers = (db.questionAnswers || []).filter((x) => !(x.postId === postId && x.studentId === me.id));
      db.questionAnswers.push({ postId, studentId: me.id, answer, createdAt: new Date().toISOString() });
      save(db);
    },
    async streamSettings(classId, mode) {
      const db = load();
      const c = ownClass(db, classId);
      if (!['post', 'comment', 'none'].includes(mode)) throw new Error('Unknown setting');
      c.streamMode = mode;
      save(db);
    },
    async streamMute(classId, studentId, muted) {
      const db = load();
      ownClass(db, classId);
      const e = db.enrollments.find((x) => x.classId === classId && x.studentId === studentId && (x.kind || 'student') === 'student');
      if (e) e.streamMuted = !!muted;
      save(db);
    },
    async privateThread(assignmentId, studentId = null) {
      const db = load();
      const a = (db.assignments || []).find((x) => x.id === assignmentId);
      if (!a) return [];
      const teacher = teaches(db.classes.find((c) => c.id === a.classId), db);
      const who = teacher ? studentId : me.id;
      return (db.privateComments || []).filter((x) => x.assignmentId === assignmentId && x.studentId === who).map((x) => ({ id: x.id, body: x.body, createdAt: x.createdAt, authorName: db.users.find((u) => u.id === x.authorId)?.displayName || '', mine: x.authorId === me.id }));
    },
    async privateComment(assignmentId, body, studentId = null) {
      const db = load();
      const a = (db.assignments || []).find((x) => x.id === assignmentId);
      if (!a) throw new Error('Assignment not found');
      const teacher = teaches(db.classes.find((c) => c.id === a.classId), db);
      const who = teacher ? studentId : me.id;
      if (!db.enrollments.some((e) => e.classId === a.classId && e.studentId === who && (e.kind || 'student') === 'student')) throw new Error(teacher ? 'Student not found' : 'Assignment not found');
      body = String(body || '').trim();
      if (!body || body.length > 1000) throw new Error('A comment must be 1 to 1000 characters');
      (db.privateComments ||= []).push({ id: uid(), assignmentId, studentId: who, authorId: me.id, body, createdAt: new Date().toISOString() });
      save(db);
    },

    // ---- learning materials ----
    async listMaterials(classId) {
      need();
      const db = load();
      const c = db.classes.find((x) => x.id === classId);
      const teacher = c && teaches(c, db);
      const member = c && (teacher || db.enrollments.some((e) => e.classId === classId && e.studentId === me.id));
      if (!member) return [];
      return (db.materials || [])
        .filter((m) => m.classId === classId && (teacher || !m.hidden))
        .sort((a, b) => a.position - b.position)
        .map((m) => ({ ...m, hidden: !!m.hidden, body: m.kind === 'file' ? null : m.body, size: m.kind === 'file' ? m.body.length : null }));
    },

    async materialFile(id) {
      need();
      const db = load();
      const m = (db.materials || []).find((x) => x.id === id);
      if (!m || !(await this.listMaterials(m.classId)).some((x) => x.id === id)) throw new Error('Material not found');
      return m.body;
    },

    async addMaterial(classId, { kind, title, body, fileName, hidden = false }) {
      const db = load();
      ownClass(db, classId);
      const m = checkMaterial({ id: uid(), classId, kind, title, body, fileName: fileName || null, hidden: !!hidden, position: Math.max(Date.now() / 1000, ...(db.materials || []).filter((x) => x.classId === classId).map((x) => x.position + 0.001)), createdAt: new Date().toISOString() });
      if ((db.materials || []).filter((x) => x.classId === classId).length >= 150) throw new Error('A class can have at most 150 learning materials');
      (db.materials ||= []).push(m);
      try {
        save(db);
      } catch {
        throw new Error('The demo storage in this browser is full. Use a smaller file.');
      }
      return { ...m, body: kind === 'file' ? null : m.body, size: kind === 'file' ? m.body.length : null };
    },

    async updateMaterial(id, changes) {
      const db = load();
      const m = (db.materials || []).find((x) => x.id === id);
      if (!m) throw new Error('Material not found');
      ownClass(db, m.classId);
      for (const k of ['title', 'body', 'position', 'hidden']) if (changes[k] !== undefined) m[k] = k === 'hidden' ? !!changes[k] : changes[k];
      checkMaterial(m);
      save(db);
    },

    async deleteMaterial(id) {
      const db = load();
      const m = (db.materials || []).find((x) => x.id === id);
      if (!m) return;
      ownClass(db, m.classId);
      db.materials = db.materials.filter((x) => x.id !== id);
      save(db);
    },

    // ---- assignments and grades ----
    async listAssignments(classId) {
      need();
      const db = load();
      const c = db.classes.find((x) => x.id === classId);
      if (!c) return [];
      const teacher = teaches(c, db);
      if (!teacher && !db.enrollments.some((e) => e.classId === classId && e.studentId === me.id)) return [];
      return (db.assignments || [])
        .filter((a) => a.classId === classId && (teacher || isOpen(a, me.id)))
        .sort((a, b) => a.position - b.position)
        .map((a) => {
          const { starter, quiz, tests, instructions, attachments, assignees, ...rest } = a;
          const mine = (db.submissions || []).find((s) => s.assignmentId === a.id && s.studentId === me.id);
          return {
            ...rest,
            questions: quiz.length,
            assignees: teacher ? assignees || null : null,
            peerReview: (db.peerRounds || {})[a.id]?.open ?? null,
            turnedIn: teacher ? (db.submissions || []).filter((s) => s.assignmentId === a.id && s.status !== 'working').length : null,
            toMark: teacher ? (db.submissions || []).filter((s) => s.assignmentId === a.id && s.status === 'turned_in' && s.score == null).length : null,
            toReturn: teacher ? (db.submissions || []).filter((s) => s.assignmentId === a.id && s.status !== 'returned' && s.score != null).length : null,
            mine: mine ? (({ files, answers, ...m }) => m)(subView(mine, false)) : null,
          };
        });
    },

    async getAssignment(id) {
      need();
      const db = load();
      const a = (db.assignments || []).find((x) => x.id === id);
      const c = a && db.classes.find((x) => x.id === a.classId);
      if (!a || !c) throw new Error('Assignment not found');
      const teacher = teaches(c, db);
      if (!teacher && !(isOpen(a, me.id) && db.enrollments.some((e) => e.classId === a.classId && e.studentId === me.id))) throw new Error('Assignment not found');
      const mine = (db.submissions || []).find((s) => s.assignmentId === id && s.studentId === me.id);
      const hints = db.hints?.[id] || [];
      const out = { settings: {}, attachments: [], ...structuredClone(a) };
      if (!teacher) delete out.assignees;
      const extra = teacher ? 0 : db.enrollments.find((e) => e.classId === a.classId && e.studentId === me.id)?.extraTime || 0;
      if (out.settings.timeLimit && extra) Object.assign(out.settings, { timeLimit: Math.ceil((out.settings.timeLimit * (100 + extra)) / 100), extraTime: extra });
      return { ...out, className: c.name, key: teacher ? structuredClone(db.keys?.[id] || {}) : null, hints: teacher ? [...hints] : null, hintCount: hints.length, mine: mine ? subView(mine, false) : null };
    },

    async saveAssignment(classId, data) {
      const db = load();
      ownClass(db, classId);
      const a = checkAssignment({ ...data, classId });
      db.assignments ||= [];
      const old = data.id && db.assignments.find((x) => x.id === data.id && x.classId === classId);
      if (old) Object.assign(old, a, { id: old.id, position: old.position, createdAt: old.createdAt });
      else {
        if (db.assignments.filter((x) => x.classId === classId).length >= 300) throw new Error('A class can have at most 300 assignments');
        db.assignments.push({ ...a, id: uid(), position: Date.now() / 1000, createdAt: new Date().toISOString() });
      }
      const saved = old || db.assignments[db.assignments.length - 1];
      if (data.key) (db.keys ||= {})[saved.id] = data.key;
      if (data.hints) (db.hints ||= {})[saved.id] = cleanHints(data.hints);
      try {
        save(db);
      } catch {
        throw new Error('The demo storage in this browser is full. Use smaller starter files.');
      }
      return { id: saved.id };
    },

    async deleteAssignment(id) {
      const db = load();
      const a = (db.assignments || []).find((x) => x.id === id);
      if (!a) return;
      ownClass(db, a.classId);
      db.assignments = db.assignments.filter((x) => x.id !== id);
      db.submissions = (db.submissions || []).filter((s) => s.assignmentId !== id);
      if (db.keys) delete db.keys[id];
      save(db);
    },

    async turnIn(id, { files = [], answers = {}, checks = null } = {}) {
      need('student');
      const db = load();
      const a = (db.assignments || []).find((x) => x.id === id && isOpen(x, me.id));
      if (!a || !db.enrollments.some((e) => e.classId === a.classId && e.studentId === me.id && (e.kind || 'student') === 'student')) throw new Error('Assignment not found');
      if (JSON.stringify(files).length > 4_000_000) throw new Error('That work is too big to hand in (about 3 MB at most)');
      const due = (db.submissions || []).find((x) => x.assignmentId === id && x.studentId === me.id)?.extendedTo || a.dueAt; // ⏳ more time
      if (due && new Date().toISOString() > due && a.settings?.late?.closed) throw new Error('This assignment closed at the due date. Ask your teacher if you need more time.');
      const before = a.settings?.after && (db.assignments || []).find((x) => x.id === a.settings.after && x.classId === a.classId);
      if (before && !(db.submissions || []).some((s) => s.assignmentId === before.id && s.studentId === me.id && ['turned_in', 'returned'].includes(s.status))) throw new Error(`Hand in ${before.title} first: this one unlocks after it.`);
      let auto = a.kind === 'quiz' ? quizScore(a, db.keys?.[id] || {}, answers, me.id) : null;
      if (a.kind === 'code' && a.settings?.autoMark) auto = checkMark(a, checks, db.challenges?.[id]?.[me.id], (db.keys?.[id]?.__hidden || []).length);
      db.submissions ||= [];
      let s = db.submissions.find((x) => x.assignmentId === id && x.studentId === me.id);
      if (!s) db.submissions.push((s = blankSubmission(a, me.id)));
      Object.assign(s, { status: 'turned_in', files, answers, turnedInAt: new Date().toISOString(), autoScore: auto, checkResults: checks, updatedAt: new Date().toISOString() });
      if ((a.kind === 'quiz' || auto != null) && !s.gradedAt) s.score = auto;
      save(db);
      return { status: 'turned_in', turnedInAt: s.turnedInAt, late: !!due && s.turnedInAt > due };
    },

    async revealHint(id, more = false) {
      need('student');
      const db = load();
      const a = (db.assignments || []).find((x) => x.id === id && isOpen(x, me.id));
      if (!a || !db.enrollments.some((e) => e.classId === a.classId && e.studentId === me.id && (e.kind || 'student') === 'student')) throw new Error('Assignment not found');
      const hints = db.hints?.[id] || [];
      db.submissions ||= [];
      let s = db.submissions.find((x) => x.assignmentId === id && x.studentId === me.id);
      let used = s?.hintsUsed || 0;
      if (more && used < hints.length) {
        if (!s) db.submissions.push((s = blankSubmission(a, me.id)));
        s.hintsUsed = ++used;
        save(db);
      }
      return { total: hints.length, used, hints: hints.slice(0, used) };
    },

    async startQuiz(id) {
      need('student');
      const db = load();
      const a = (db.assignments || []).find((x) => x.id === id && isOpen(x, me.id) && x.kind === 'quiz');
      if (!a || !db.enrollments.some((e) => e.classId === a.classId && e.studentId === me.id && (e.kind || 'student') === 'student')) throw new Error('Assignment not found');
      db.submissions ||= [];
      let s = db.submissions.find((x) => x.assignmentId === id && x.studentId === me.id);
      if (!s) db.submissions.push((s = blankSubmission(a, me.id)));
      s.startedAt ||= new Date().toISOString();
      save(db);
      return s.startedAt;
    },

    // ---- daily challenge ----
    async myDaily(day) {
      need();
      const list = (load().daily || []).filter((x) => x.studentId === me.id);
      const t = list.find((x) => x.day === day);
      return { today: t ? { item: t.item, correct: t.correct } : null, streak: streakOf(list, day), solved: list.filter((x) => x.correct).length, tried: list.length };
    },

    async answerDaily(day, item, correct) {
      need();
      const db = load();
      db.daily ||= [];
      if (!db.daily.some((x) => x.studentId === me.id && x.day === day)) db.daily.push({ studentId: me.id, day, item, correct: !!correct, at: new Date().toISOString() });
      save(db);
      return this.myDaily(day);
    },

    // ---- coding contest ----
    async startContest(classId, { title, minutes, problems, mode = 'race' }) {
      const db = load();
      ownClass(db, classId);
      const mins = Math.max(5, Math.min(180, Math.round(Number(minutes) || 30)));
      if (!problems?.length || problems.length > 12) throw new Error('Pick 1 to 12 problems');
      const now = new Date();
      const c = { id: uid(), classId, title: String(title || 'Coding contest').slice(0, 120), problems, mode: mode === 'golf' ? 'golf' : 'race', startsAt: now.toISOString(), endsAt: new Date(+now + mins * 60000).toISOString(), createdAt: now.toISOString(), solves: [] };
      (db.contests ||= []).push(c);
      save(db);
      return { id: c.id };
    },

    async endContest(id) {
      const db = load();
      const c = (db.contests || []).find((x) => x.id === id);
      if (!c) throw new Error('Contest not found');
      ownClass(db, c.classId);
      c.endsAt = new Date().toISOString();
      save(db);
    },

    async currentContest(classId) {
      need();
      const db = load();
      const cls = db.classes.find((x) => x.id === classId);
      if (!cls) return null;
      const teacher = teaches(cls, db);
      if (!teacher && !db.enrollments.some((e) => e.classId === classId && e.studentId === me.id)) return null;
      const c = (db.contests || []).filter((x) => x.classId === classId && Date.parse(x.endsAt) > Date.now() - 7 * 86400000).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
      if (!c) return null;
      const now = Date.now();
      const board = db.enrollments
        .filter((e) => e.classId === classId && (e.kind || 'student') === 'student')
        .map((e) => {
          const full = db.users.find((u) => u.id === e.studentId)?.displayName || '';
          const mine = c.solves.filter((s) => s.studentId === e.studentId && s.solvedAt);
          return { name: teacher ? full : full.split(' ')[0], me: e.studentId === me.id, solved: mine.length, penalty: mine.reduce((n, s) => n + Math.floor((Date.parse(s.solvedAt) - Date.parse(c.startsAt)) / 60000) + 5 * (s.tries - 1), 0), chars: mine.reduce((n, s) => n + (s.chars || 0), 0) };
        })
        .sort((a, b) => b.solved - a.solved || (c.mode === 'golf' ? a.chars - b.chars : a.penalty - b.penalty) || a.name.localeCompare(b.name));
      const mine = {};
      for (const s of c.solves.filter((x) => x.studentId === me.id)) mine[s.problemId] = { tries: s.tries, solvedAt: s.solvedAt, chars: s.chars ?? null };
      return { id: c.id, title: c.title, mode: c.mode || 'race', problems: c.problems, startsAt: c.startsAt, endsAt: c.endsAt, running: now >= Date.parse(c.startsAt) && now <= Date.parse(c.endsAt), mine, board };
    },

    async contestAttempt(id, problemId, passed, chars = null) {
      need('student');
      const db = load();
      const c = (db.contests || []).find((x) => x.id === id);
      if (!c || !db.enrollments.some((e) => e.classId === c.classId && e.studentId === me.id && (e.kind || 'student') === 'student')) throw new Error('Contest not found');
      if (Date.now() < Date.parse(c.startsAt) || Date.now() > Date.parse(c.endsAt)) throw new Error('The contest is not running');
      if (!c.problems.some((p) => p.id === problemId)) throw new Error('Problem not found');
      let s = c.solves.find((x) => x.studentId === me.id && x.problemId === problemId);
      if (!s) c.solves.push((s = { studentId: me.id, problemId, tries: 0, solvedAt: null }));
      const n = passed && chars >= 1 && chars <= 100000 ? Math.round(chars) : null;
      if (c.mode === 'golf' && passed && n == null) throw new Error('Say how many characters the code has');
      if (!s.solvedAt) {
        s.tries++;
        if (passed) s.solvedAt = new Date().toISOString();
      }
      if (c.mode === 'golf' && n != null) s.chars = Math.min(s.chars ?? n, n);
      save(db);
      return this.currentContest(c.classId);
    },

    // ---- kudos ----
    async giveKudos(classId, toId, reason) {
      need('student');
      const db = load();
      const inClass = (id) => db.enrollments.some((e) => e.classId === classId && e.studentId === id && (e.kind || 'student') === 'student');
      if (!inClass(me.id) || !inClass(toId)) throw new Error('Pick a classmate from this class');
      if (toId === me.id) throw new Error('Give kudos to a classmate, not yourself');
      if (!KUDOS_REASONS.includes(reason)) throw new Error('Pick a reason');
      if (!featOn(orgOf(db, classId), 'kudos')) throw new Error('Kudos are switched off for this class');
      const dayAgo = new Date(Date.now() - 86400000).toISOString();
      const mine = (db.kudos || []).filter((k) => k.fromId === me.id && k.at > dayAgo);
      if (mine.length >= 3) throw new Error('You can give 3 kudos a day. Try again tomorrow!');
      if (mine.some((k) => k.toId === toId && k.classId === classId)) throw new Error('You already thanked them today');
      (db.kudos ||= []).push({ id: uid(), classId, fromId: me.id, toId, reason, at: new Date().toISOString() });
      save(db);
    },

    // ---- 🔑 teacher sets a student's password ----
    async setStudentPassword(classId, studentId, password) {
      need();
      const db = load();
      const c = db.classes.find((x) => x.id === classId);
      if (!c || !teaches(c, db)) throw new Error("Only this class's teachers can do that");
      if (!db.enrollments.some((e) => e.classId === classId && e.studentId === studentId && (e.kind || 'student') === 'student')) throw new Error('Student not found in this class');
      if (String(password).length < 6 || String(password).length > 72) throw new Error('The password needs 6 to 72 characters');
      const u = db.users.find((x) => x.id === studentId);
      Object.assign(u, { password, mustChangePassword: true });
      save(db);
      return {};
    },
    // ⚙ settings
    // 🙋 class question bank
    async writeStudentQuestion(classId, kind, text, options, answer) {
      const db = load();
      if (!db.enrollments.some((e) => e.classId === classId && e.studentId === me?.id && (e.kind || 'student') === 'student')) throw new Error('Class not found');
      if (!['choice', 'short'].includes(kind)) throw new Error('Choose a kind of question');
      text = String(text || '').trim();
      answer = String(answer || '').trim();
      if (!text || text.length > 500) throw new Error('Write a question of up to 500 characters');
      if (!answer || answer.length > 200) throw new Error('Give the right answer');
      db.studentQuestions ||= [];
      if (db.studentQuestions.filter((q) => q.authorId === me.id && q.classId === classId && q.status === 'waiting').length >= 10) throw new Error('You have 10 questions waiting for your teacher: wait until they are checked');
      let opts = (options || []).map((o) => String(o).trim().slice(0, 200)).filter(Boolean);
      if (kind === 'choice') {
        if (opts.length < 2 || opts.length > 4) throw new Error('Give 2 to 4 choices');
        if (!opts.includes(answer)) throw new Error('The right answer must be one of the choices');
      } else opts = [];
      const id = uid();
      db.studentQuestions.push({ id, classId, authorId: me.id, kind, text, options: opts, answer, status: 'waiting', note: '', createdAt: new Date().toISOString(), tries: {} });
      save(db);
      return id;
    },
    async studentQuestions(classId) {
      const db = load();
      const c = db.classes.find((x) => x.id === classId);
      const teacher = c && teaches(c, db);
      if (!c || !(teacher || db.enrollments.some((e) => e.classId === classId && e.studentId === me?.id))) throw new Error('Class not found');
      return (db.studentQuestions || [])
        .filter((q) => q.classId === classId && (teacher || q.authorId === me.id || q.status === 'approved'))
        .sort((a, b) => (b.status === 'waiting') - (a.status === 'waiting') || (b.createdAt > a.createdAt ? 1 : -1))
        .map((q) => {
          const own = teacher || q.authorId === me.id;
          const t = Object.values(q.tries || {});
          return { id: q.id, kind: q.kind, text: q.text, options: q.options, status: q.status, note: q.note, createdAt: q.createdAt, author: db.users.find((u) => u.id === q.authorId)?.displayName || '', mine: q.authorId === me.id, answer: own ? q.answer : null, tried: q.tries?.[me.id] ?? null, tries: own ? t.length : null, right: own ? t.filter(Boolean).length : null };
        });
    },
    async reviewStudentQuestion(id, approve, note = '') {
      const db = load();
      const q = (db.studentQuestions || []).find((x) => x.id === id);
      const c = q && db.classes.find((x) => x.id === q.classId);
      if (!c || !teaches(c, db)) throw new Error('Question not found');
      q.status = approve ? 'approved' : 'rejected';
      q.note = String(note || '').slice(0, 300);
      save(db);
    },
    async deleteStudentQuestion(id) {
      const db = load();
      const q = (db.studentQuestions || []).find((x) => x.id === id);
      const c = q && db.classes.find((x) => x.id === q.classId);
      if (!c || !(teaches(c, db) || (q.authorId === me?.id && q.status !== 'approved'))) throw new Error('Question not found');
      db.studentQuestions = db.studentQuestions.filter((x) => x.id !== id);
      save(db);
    },
    async tryStudentQuestion(id, answer) {
      const db = load();
      const q = (db.studentQuestions || []).find((x) => x.id === id && x.status === 'approved');
      if (!q || q.authorId === me?.id || !db.enrollments.some((e) => e.classId === q.classId && e.studentId === me?.id)) throw new Error('Question not found');
      const n = (x) => String(x ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
      const ok = n(answer) === n(q.answer);
      (q.tries ||= {})[me.id] = !!(q.tries[me.id] || ok);
      save(db);
      return ok;
    },
    // 🎙 spoken feedback
    async saveVoiceFeedback(aid, sid, audio, seconds) {
      const db = load();
      const a = (db.assignments || []).find((x) => x.id === aid);
      if (!a) throw new Error('Assignment not found');
      ownClass(db, a.classId);
      if (!/^data:audio\/(webm|ogg|mp4|mpeg|wav)(;codecs=[a-z0-9.,]+)?;base64,[A-Za-z0-9+/=]+$/.test(audio || '') || audio.length > 1500000) throw new Error('That recording is too long or not a sound file (up to 2 minutes)');
      (db.voiceFeedback ||= {})[`${aid}:${sid}`] = { audio, seconds: Math.min(120, Math.max(0, Math.round(seconds || 0))), createdAt: new Date().toISOString() };
      save(db);
    },
    async deleteVoiceFeedback(aid, sid) {
      const db = load();
      const a = (db.assignments || []).find((x) => x.id === aid);
      if (!a) throw new Error('Assignment not found');
      ownClass(db, a.classId);
      delete db.voiceFeedback?.[`${aid}:${sid}`];
      save(db);
    },
    async voiceFeedback(aid, sid = null) {
      const db = load();
      const a = (db.assignments || []).find((x) => x.id === aid);
      const c = a && db.classes.find((x) => x.id === a.classId);
      const who = sid || me?.id;
      const teacher = c && teaches(c, db);
      if (!teacher && !(who === me?.id && (db.submissions || []).some((x) => x.assignmentId === aid && x.studentId === who && x.status === 'returned'))) return null;
      return db.voiceFeedback?.[`${aid}:${who}`] || null;
    },
    // 🚩 project milestones
    async stageDone(aid, idx, note) {
      need('student');
      const db = load();
      const a = (db.assignments || []).find((x) => x.id === aid && isOpen(x, me.id));
      if (!a || !db.enrollments.some((e) => e.classId === a.classId && e.studentId === me.id && (e.kind || 'student') === 'student')) throw new Error('Assignment not found');
      if (!(idx >= 0 && idx < (a.settings?.milestones || []).length)) throw new Error('Stage not found');
      if (String(note || '').length > 500) throw new Error('The note can be up to 500 letters');
      db.stages ||= [];
      const old = db.stages.find((s) => s.assignmentId === aid && s.studentId === me.id && s.idx === idx);
      if (old) Object.assign(old, { note: String(note || ''), doneAt: new Date().toISOString(), checked: false });
      else db.stages.push({ assignmentId: aid, studentId: me.id, idx, note: String(note || ''), doneAt: new Date().toISOString(), feedback: '', checked: false });
      save(db);
    },
    async stageUndo(aid, idx) {
      need();
      const db = load();
      db.stages = (db.stages || []).filter((s) => !(s.assignmentId === aid && s.studentId === me.id && s.idx === idx && !s.checked));
      save(db);
    },
    async projectStages(aid) {
      need();
      const db = load();
      const a = (db.assignments || []).find((x) => x.id === aid);
      const c = a && db.classes.find((x) => x.id === a.classId);
      const teacher = c && teaches(c, db);
      return (db.stages || [])
        .filter((s) => s.assignmentId === aid && (teacher || s.studentId === me.id))
        .map(({ assignmentId, ...s }) => ({ ...s, name: db.users.find((u) => u.id === s.studentId)?.displayName || '' }));
    },
    async stageFeedback(aid, sid, idx, feedback, checked) {
      const db = load();
      const a = (db.assignments || []).find((x) => x.id === aid);
      if (!a) throw new Error('Assignment not found');
      ownClass(db, a.classId);
      if (String(feedback || '').length > 1000) throw new Error('Feedback can be up to 1000 letters');
      const s = (db.stages || []).find((x) => x.assignmentId === aid && x.studentId === sid && x.idx === idx);
      if (!s) throw new Error('That stage has not been handed in');
      Object.assign(s, { feedback: String(feedback || ''), checked: !!checked });
      save(db);
    },
    // 🏆 robot tournaments: a knockout from the class's best runs on one map
    async robotMaps(classId) {
      const db = load();
      ownClass(db, classId);
      const by = {};
      for (const r of (db.robotRuns || []).filter((x) => x.classId === classId)) {
        const m = (by[r.mapKey] ||= { key: r.mapKey, name: r.mapName || '', runs: 0, passed: 0 });
        m.runs++;
        if (r.passed) m.passed++;
      }
      return Object.values(by).sort((a, b) => b.runs - a.runs);
    },
    async saveTournament(classId, t) {
      const db = load();
      ownClass(db, classId);
      const title = String(t.title || '').trim();
      if (!title || title.length > 80) throw new Error('Give the tournament a name (up to 80 letters)');
      if (!/^[a-z0-9]{4,16}$/.test(t.mapKey || '')) throw new Error('Pick a map');
      if (t.map && (typeof t.map !== 'object' || JSON.stringify(t.map).length > 4000)) throw new Error('That map file is not right');
      db.tournaments ||= [];
      const row = { title, mapKey: t.mapKey, mapName: String(t.mapName || '').slice(0, 40), map: t.map || null, closesAt: t.closesAt || null };
      if (t.id) {
        const x = db.tournaments.find((y) => y.id === t.id && y.classId === classId && !y.closedAt);
        if (!x) throw new Error('Tournament not found (or its entries have closed)');
        Object.assign(x, row);
        save(db);
        return x.id;
      }
      if (db.tournaments.filter((y) => y.classId === classId).length >= 50) throw new Error('A class can have up to 50 tournaments');
      const x = { id: uid(), classId, ...row, closedAt: null, entries: [], createdAt: new Date().toISOString() };
      db.tournaments.push(x);
      save(db);
      return x.id;
    },
    async closeTournament(id, close) {
      const db = load();
      const t = (db.tournaments || []).find((x) => x.id === id);
      if (!t) throw new Error('Tournament not found');
      ownClass(db, t.classId);
      if (close) {
        t.closedAt = new Date().toISOString();
        t.entries = (db.robotRuns || [])
          .filter((r) => r.classId === t.classId && r.mapKey === t.mapKey && db.enrollments.some((e) => e.classId === t.classId && e.studentId === r.studentId && (e.kind || 'student') === 'student'))
          .sort((a, b) => b.passed - a.passed || a.seconds - b.seconds || a.hits - b.hits || a.at.localeCompare(b.at))
          .map((r) => ({ studentId: r.studentId, name: db.users.find((u) => u.id === r.studentId)?.displayName || '?', seconds: r.seconds, hits: r.hits, passed: r.passed, trail: r.trail || [] }));
      } else Object.assign(t, { closedAt: null, entries: [] });
      save(db);
    },
    async deleteTournament(id) {
      const db = load();
      const t = (db.tournaments || []).find((x) => x.id === id);
      if (!t) throw new Error('Tournament not found');
      ownClass(db, t.classId);
      db.tournaments = db.tournaments.filter((x) => x !== t);
      save(db);
    },
    async tournaments(classId) {
      need();
      const db = load();
      const c = db.classes.find((x) => x.id === classId);
      if (!c || (!teaches(c, db) && !db.enrollments.some((e) => e.classId === classId && e.studentId === me.id))) throw new Error('Class not found');
      const runs = (db.robotRuns || []).filter((r) => r.classId === classId);
      return (db.tournaments || [])
        .filter((t) => t.classId === classId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((t) => {
          const mine = runs.find((r) => r.mapKey === t.mapKey && r.studentId === me.id);
          return { id: t.id, title: t.title, mapKey: t.mapKey, mapName: t.mapName, hasMap: !!t.map, closesAt: t.closesAt, closedAt: t.closedAt, entries: t.closedAt ? t.entries.length : runs.filter((r) => r.mapKey === t.mapKey).length, mine: mine ? { seconds: mine.seconds, hits: mine.hits, passed: mine.passed } : null };
        });
    },
    async tournament(id) {
      need();
      const db = load();
      const t = (db.tournaments || []).find((x) => x.id === id);
      const c = t && db.classes.find((x) => x.id === t.classId);
      if (!c || (!teaches(c, db) && !db.enrollments.some((e) => e.classId === c.id && e.studentId === me.id))) throw new Error('Tournament not found');
      return { id: t.id, classId: t.classId, title: t.title, mapKey: t.mapKey, mapName: t.mapName, map: t.map, closesAt: t.closesAt, closedAt: t.closedAt, entries: t.entries };
    },
    // 📅 booking: the teacher offers times; students book help times, families book parents' meetings
    async bookingList(classId) {
      need();
      const db = load();
      const c = db.classes.find((x) => x.id === classId);
      const teacher = c && teaches(c, db);
      if (!c || (!teacher && !db.enrollments.some((e) => e.classId === classId && e.studentId === me.id && (e.kind || 'student') === 'student'))) throw new Error('Class not found');
      const now = Date.now();
      const name = (id) => (id && db.users.find((u) => u.id === id)?.displayName) || null;
      return (db.bookings || [])
        .filter((b) => b.classId === classId && new Date(b.startsAt) > now - 86400000 && (teacher || b.studentId === me.id || (b.kind === 'help' && new Date(b.startsAt) > now)))
        .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
        .map((b) => {
          const see = teacher || b.studentId === me.id;
          return { id: b.id, kind: b.kind, startsAt: b.startsAt, minutes: b.minutes, place: b.place, note: b.note, taken: !!b.bookedAt, mine: b.studentId === me.id, studentName: see ? name(b.studentId) : null, bookedName: see ? b.bookedName : null, bookedNote: see ? b.bookedNote : null, bookedAt: teacher ? b.bookedAt : null };
        });
    },
    // 👪 parent-teacher meetings for a whole school
    async ptmCreate(orgId, { title, starts, minutes, place = '', classIds }) {
      need();
      const db = load();
      if (!orgId || !adminOf(orgId)) throw new Error("Only this school's admins can do that");
      title = String(title || '').trim();
      if (!title || title.length > 80) throw new Error('Give the meetings a name (up to 80 letters)');
      if (!(minutes >= 5 && minutes <= 60)) throw new Error('Each meeting can be 5 to 60 minutes');
      starts = [...new Set(starts || [])].map((t) => new Date(t).toISOString()).sort();
      if (!starts.length || starts.length > 60) throw new Error('Add 1 to 60 meeting times');
      if (starts.some((t) => new Date(t) < Date.now())) throw new Error('Times must be in the future');
      if (String(place).length > 300) throw new Error('The place can be up to 300 letters');
      classIds = [...new Set(classIds || [])];
      if (!classIds.length || classIds.length > 300) throw new Error('Pick 1 to 300 classes');
      const cls = classIds.map((id) => db.classes.find((c) => c.id === id && c.orgId === orgId && !c.archivedAt));
      if (cls.some((c) => !c)) throw new Error('Every class must be a current class in this school');
      db.bookings ||= [];
      const full = cls.find((c) => db.bookings.filter((b) => b.classId === c.id && new Date(b.startsAt) > Date.now()).length + starts.length > 300);
      if (full) throw new Error(`The class ${full.name} would have more than 300 future times`);
      const id = uid();
      (db.ptm ||= []).push({ id, orgId, title, startsAt: starts[0], endsAt: new Date(new Date(starts.at(-1)).getTime() + minutes * 60000).toISOString(), minutes, place: String(place).trim(), createdAt: new Date().toISOString() });
      for (const c of cls) for (const t of starts) db.bookings.push({ id: uid(), classId: c.id, kind: 'parents', startsAt: t, minutes, place: String(place).trim(), note: title, ptmId: id, studentId: null, bookedName: '', bookedNote: '', bookedAt: null });
      save(db);
      return id;
    },
    async ptmList(orgId) {
      need();
      const db = load();
      if (!orgId || !adminOf(orgId)) throw new Error("Only this school's admins can do that");
      return (db.ptm || [])
        .filter((e) => e.orgId === orgId && new Date(e.endsAt) > Date.now() - 60 * 86400000)
        .sort((a, b) => b.startsAt.localeCompare(a.startsAt))
        .map((e) => {
          const sl = (db.bookings || []).filter((b) => b.ptmId === e.id);
          return { id: e.id, title: e.title, startsAt: e.startsAt, endsAt: e.endsAt, minutes: e.minutes, place: e.place, classes: new Set(sl.map((b) => b.classId)).size, slots: sl.length, booked: sl.filter((b) => b.bookedAt).length };
        });
    },
    async ptmSchedule(id) {
      need();
      const db = load();
      const e = (db.ptm || []).find((x) => x.id === id);
      if (!e || !adminOf(e.orgId)) throw new Error('Meetings not found');
      const name = (uid2) => db.users.find((u) => u.id === uid2)?.displayName || '';
      return (db.bookings || [])
        .filter((b) => b.ptmId === id)
        .map((b) => {
          const c = db.classes.find((k) => k.id === b.classId);
          return { teacher: name(c?.teacherId), className: c?.name || '', startsAt: b.startsAt, minutes: b.minutes, place: b.place, student: b.studentId ? name(b.studentId) : null, bookedName: b.bookedName, bookedNote: b.bookedNote };
        })
        .sort((a, b) => a.teacher.toLowerCase().localeCompare(b.teacher.toLowerCase()) || a.startsAt.localeCompare(b.startsAt) || a.className.localeCompare(b.className));
    },
    async ptmDelete(id) {
      need();
      const db = load();
      const e = (db.ptm || []).find((x) => x.id === id);
      if (!e || !adminOf(e.orgId)) throw new Error('Meetings not found');
      db.ptm = db.ptm.filter((x) => x.id !== id);
      db.bookings = (db.bookings || []).filter((b) => b.ptmId !== id);
      save(db);
    },
    async addBookingSlots(classId, x) {
      const db = load();
      ownClass(db, classId);
      if (!['help', 'parents'].includes(x.kind)) throw new Error('Unknown kind of time');
      if (!(x.minutes >= 5 && x.minutes <= 120)) throw new Error('Each time can be 5 to 120 minutes');
      const starts = [...new Set(x.starts || [])];
      if (!starts.length || starts.length > 60) throw new Error('Add 1 to 60 times at once');
      if (starts.some((t) => new Date(t) < Date.now())) throw new Error('Times must be in the future');
      if (String(x.place || '').length > 300 || String(x.note || '').length > 300) throw new Error('Place and note can be up to 300 letters');
      db.bookings ||= [];
      if (db.bookings.filter((b) => b.classId === classId && new Date(b.startsAt) > Date.now()).length + starts.length > 300) throw new Error('A class can have up to 300 future times');
      for (const t of starts) db.bookings.push({ id: uid(), classId, kind: x.kind, startsAt: new Date(t).toISOString(), minutes: x.minutes, place: String(x.place || '').trim(), note: String(x.note || '').trim(), studentId: null, bookedName: '', bookedNote: '', bookedAt: null });
      save(db);
      return starts.length;
    },
    async deleteBookingSlots(ids) {
      need('teacher');
      const db = load();
      const before = (db.bookings || []).length;
      db.bookings = (db.bookings || []).filter((b) => !(ids.includes(b.id) && teaches(db.classes.find((c) => c.id === b.classId), db)));
      save(db);
      return before - db.bookings.length;
    },
    async bookSlot(id, note) {
      need('student');
      const db = load();
      const b = (db.bookings || []).find((x) => x.id === id);
      const c = b && db.classes.find((x) => x.id === b.classId);
      if (!b || b.kind !== 'help' || !db.enrollments.some((e) => e.classId === b.classId && e.studentId === me.id && (e.kind || 'student') === 'student') || (db.orgs || []).find((o) => o.id === c?.orgId)?.features?.booking === false) throw new Error('Time not found');
      if (new Date(b.startsAt) <= Date.now()) throw new Error('That time has passed');
      if (b.bookedAt) throw new Error('Someone has just booked that time. Pick another one.');
      if (String(note || '').length > 500) throw new Error('The note can be up to 500 letters');
      if (db.bookings.filter((x) => x.classId === b.classId && x.kind === 'help' && x.studentId === me.id && new Date(x.startsAt) > Date.now()).length >= 2) throw new Error('You can book up to 2 help times at once. Cancel one first.');
      Object.assign(b, { studentId: me.id, bookedName: '', bookedNote: String(note || ''), bookedAt: new Date().toISOString() });
      save(db);
    },
    async cancelBooking(id) {
      need();
      const db = load();
      const b = (db.bookings || []).find((x) => x.id === id);
      const ok = b && (teaches(db.classes.find((c) => c.id === b.classId), db) || (b.studentId === me.id && b.kind === 'help' && new Date(b.startsAt) > Date.now()));
      if (!ok) throw new Error('Booking not found');
      Object.assign(b, { studentId: null, bookedName: '', bookedNote: '', bookedAt: null, bookedKey: null });
      save(db);
    },
    async familyBookings(token) {
      const db = load();
      const f = (db.familyLinks || []).find((x) => x.token === token);
      if (!f) return null;
      const sid = f.studentId;
      const on = (c) => { const ft = (db.orgs || []).find((o) => o.id === c.orgId)?.features || {}; return ft.family !== false && ft.booking !== false; };
      const future = (b) => new Date(b.startsAt) > Date.now();
      return db.enrollments
        .filter((e) => e.studentId === sid && (e.kind || 'student') === 'student')
        .map((e) => db.classes.find((c) => c.id === e.classId))
        .filter((c) => c && !c.archivedAt && on(c) && (db.bookings || []).some((b) => b.classId === c.id && b.kind === 'parents' && future(b)))
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((c) => ({
          classId: c.id,
          className: c.name,
          teacher: db.users.find((u) => u.id === c.teacherId)?.displayName || '',
          slots: (db.bookings || [])
            .filter((b) => b.classId === c.id && b.kind === 'parents' && future(b) && (!b.bookedAt || b.studentId === sid))
            // hide free times when the same teacher is already meeting another family then
            .filter((b) => b.bookedAt || !(db.bookings || []).some((x) => x.id !== b.id && x.kind === 'parents' && x.bookedAt && x.studentId !== sid && db.classes.find((k) => k.id === x.classId)?.teacherId === c.teacherId && new Date(x.startsAt) < new Date(new Date(b.startsAt).getTime() + b.minutes * 60000) && new Date(b.startsAt) < new Date(new Date(x.startsAt).getTime() + x.minutes * 60000)))
            .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
            .map((b) => ({ id: b.id, startsAt: b.startsAt, minutes: b.minutes, place: b.place, note: b.note, taken: !!b.bookedAt, mine: b.studentId === sid, bookedName: b.studentId === sid ? b.bookedName : null })),
        }));
    },
    async familyBook(token, id, name, note) {
      const db = load();
      const f = (db.familyLinks || []).find((x) => x.token === token);
      const b = (db.bookings || []).find((x) => x.id === id);
      const c = b && db.classes.find((x) => x.id === b.classId);
      const ft = (c && (db.orgs || []).find((o) => o.id === c.orgId)?.features) || {};
      if (!f || !b || b.kind !== 'parents' || !db.enrollments.some((e) => e.classId === b.classId && e.studentId === f.studentId && (e.kind || 'student') === 'student') || ft.family === false || ft.booking === false) throw new Error('Time not found');
      if (new Date(b.startsAt) <= Date.now()) throw new Error('That time has passed');
      if (b.bookedAt) throw new Error('Someone has just booked that time. Pick another one.');
      const nm = String(name || '').trim();
      if (!nm || nm.length > 80) throw new Error('Please give your name');
      if (String(note || '').length > 500) throw new Error('The note can be up to 500 letters');
      if (db.bookings.some((x) => x.classId === b.classId && x.kind === 'parents' && x.studentId === f.studentId && new Date(x.startsAt) > Date.now())) throw new Error('You already have a meeting booked for this class. Cancel it first to pick another time.');
      const over = (x) => new Date(x.startsAt) < new Date(new Date(b.startsAt).getTime() + b.minutes * 60000) && new Date(b.startsAt) < new Date(new Date(x.startsAt).getTime() + x.minutes * 60000);
      if (db.bookings.some((x) => x.id !== b.id && x.kind === 'parents' && x.studentId === f.studentId && over(x))) throw new Error('You already have a meeting booked at that time. Pick a different time.');
      const teacherOf = (x) => db.classes.find((k) => k.id === x.classId)?.teacherId;
      if (db.bookings.some((x) => x.id !== b.id && x.kind === 'parents' && x.bookedAt && teacherOf(x) === c.teacherId && over(x))) throw new Error('The teacher is meeting another family at that time. Pick another time.');
      Object.assign(b, { studentId: f.studentId, bookedName: nm, bookedNote: String(note || ''), bookedAt: new Date().toISOString() });
      save(db);
    },
    // 🔗 a class's parents' meeting link
    async ptmLink(classId, on = null) {
      const db = load();
      const c = db.classes.find((x) => x.id === classId);
      if (!c || !teaches(c, db)) throw new Error('Class not found');
      if (!featOn(orgOf(db, classId), 'ptmlink')) throw new Error("Parents' meeting links are turned off for this school");
      db.ptmLinks ||= {};
      if (on === true) db.ptmLinks[classId] = { token: Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => b.toString(16).padStart(2, '0')).join(''), fails: 0, failsFrom: Date.now() };
      else if (on === false) delete db.ptmLinks[classId];
      save(db);
      return db.ptmLinks[classId]?.token || null;
    },
    async ptmPublic(token) {
      const db = load();
      const c = ptmLinkClass(db, token);
      if (!c) return null;
      const teacherOf = (x) => db.classes.find((k) => k.id === x.classId)?.teacherId;
      const over = (a, b) => new Date(a.startsAt) < new Date(new Date(b.startsAt).getTime() + b.minutes * 60000) && new Date(b.startsAt) < new Date(new Date(a.startsAt).getTime() + a.minutes * 60000);
      const slots = (db.bookings || []).filter((b) => b.classId === c.id && b.kind === 'parents' && !b.bookedAt && new Date(b.startsAt) > Date.now() && !(db.bookings || []).some((x) => x.id !== b.id && x.kind === 'parents' && x.bookedAt && teacherOf(x) === c.teacherId && over(x, b)));
      return {
        className: c.name,
        teacher: db.users.find((u) => u.id === c.teacherId)?.displayName || '',
        school: (db.orgs || []).find((o) => o.id === c.orgId)?.name || null,
        slots: slots.sort((a, b) => a.startsAt.localeCompare(b.startsAt)).map(({ id, startsAt, minutes, place, note }) => ({ id, startsAt, minutes, place, note })),
      };
    },
    async ptmPublicBook(token, id, child, name, note) {
      const db = load();
      const c = ptmLinkClass(db, token);
      if (!c) throw new Error('This booking link was turned off. Ask the teacher for a new one.');
      const l = db.ptmLinks[c.id];
      if (l.failsFrom < Date.now() - 3600000) Object.assign(l, { fails: 0, failsFrom: Date.now() });
      if (l.fails >= 15) throw new Error('Too many names that did not match. Please try again in an hour, or ask the teacher.');
      const nm = String(name || '').trim();
      if (!nm || nm.length > 80) throw new Error('Please give your name');
      if (String(note || '').length > 500) throw new Error('The note can be up to 500 letters');
      const norm = (x) => String(x || '').trim().replace(/\s+/g, ' ').toLowerCase();
      const want = norm(child);
      const kids = want.length >= 2 ? db.enrollments.filter((e) => e.classId === c.id && (e.kind || 'student') === 'student' && norm(db.users.find((u) => u.id === e.studentId)?.displayName) === want) : [];
      if (kids.length !== 1) {
        l.fails++;
        save(db);
        throw new Error("We could not match that name to the class list. Type your child's first and last name as the school has them.");
      }
      const sid = kids[0].studentId;
      const b = (db.bookings || []).find((x) => x.id === id && x.classId === c.id && x.kind === 'parents');
      if (!b) throw new Error('Time not found');
      if (new Date(b.startsAt) <= Date.now()) throw new Error('That time has passed');
      if (b.bookedAt) throw new Error('Someone has just booked that time. Pick another one.');
      if (db.bookings.some((x) => x.classId === c.id && x.kind === 'parents' && x.studentId === sid && new Date(x.startsAt) > Date.now())) throw new Error('There is already a meeting booked for your child in this class. Ask the teacher if you need to change it.');
      const over = (x) => new Date(x.startsAt) < new Date(new Date(b.startsAt).getTime() + b.minutes * 60000) && new Date(b.startsAt) < new Date(new Date(x.startsAt).getTime() + x.minutes * 60000);
      if (db.bookings.some((x) => x.id !== b.id && x.kind === 'parents' && x.studentId === sid && over(x))) throw new Error('You already have a meeting booked at that time. Pick a different time.');
      const teacherOf = (x) => db.classes.find((k) => k.id === x.classId)?.teacherId;
      if (db.bookings.some((x) => x.id !== b.id && x.kind === 'parents' && x.bookedAt && teacherOf(x) === c.teacherId && over(x))) throw new Error('The teacher is meeting another family at that time. Pick another time.');
      const key = Array.from(crypto.getRandomValues(new Uint8Array(18)), (v) => v.toString(16).padStart(2, '0')).join('');
      Object.assign(b, { studentId: sid, bookedName: nm, bookedNote: String(note || ''), bookedAt: new Date().toISOString(), bookedKey: key });
      save(db);
      return { id: b.id, key, startsAt: b.startsAt, minutes: b.minutes, place: b.place };
    },
    async ptmPublicCancel(token, id, key) {
      const db = load();
      const c = ptmLinkClass(db, token);
      const b = c && (db.bookings || []).find((x) => x.id === id && x.classId === c.id && x.kind === 'parents');
      if (!b || !key || b.bookedKey !== key || new Date(b.startsAt) <= Date.now()) throw new Error('Booking not found');
      Object.assign(b, { studentId: null, bookedName: '', bookedNote: '', bookedAt: null, bookedKey: null });
      save(db);
    },
    async familyCancel(token, id) {
      const db = load();
      const f = (db.familyLinks || []).find((x) => x.token === token);
      const b = (db.bookings || []).find((x) => x.id === id);
      if (!f || !b || b.kind !== 'parents' || b.studentId !== f.studentId || new Date(b.startsAt) <= Date.now()) throw new Error('Booking not found');
      Object.assign(b, { studentId: null, bookedName: '', bookedNote: '', bookedAt: null, bookedKey: null });
      save(db);
    },
    // 🗂 team project boards (teams of students share a to do / doing / done board)
    async boardList(classId) {
      need();
      const db = load();
      const c = db.classes.find((x) => x.id === classId);
      const teacher = c && teaches(c, db);
      if (!c || (!teacher && !db.enrollments.some((e) => e.classId === classId && e.studentId === me.id && (e.kind || 'student') === 'student'))) throw new Error('Class not found');
      const name = (id) => db.users.find((u) => u.id === id)?.displayName || '';
      return (db.boards || [])
        .filter((b) => b.classId === classId && (teacher || b.teams.some((t) => t.members.includes(me.id))))
        .sort((x, y) => y.createdAt.localeCompare(x.createdAt))
        .map((b) => ({
          id: b.id,
          title: b.title,
          createdAt: b.createdAt,
          teams: b.teams
            .filter((t) => teacher || t.members.includes(me.id))
            .map((t) => {
              const cards = (db.boardCards || []).filter((x) => x.teamId === t.id);
              const n = (st) => cards.filter((x) => x.status === st).length;
              return { id: t.id, name: t.name, mine: t.members.includes(me.id), members: t.members.map((id) => ({ id, name: name(id) })).sort((a, b) => a.name.localeCompare(b.name)), counts: { todo: n('todo'), doing: n('doing'), done: n('done'), lastAt: cards.map((x) => x.updatedAt).sort().at(-1) || null } };
            }),
        }));
    },
    async saveBoard(classId, b) {
      const db = load();
      ownClass(db, classId);
      const title = String(b.title || '').trim();
      if (!title || title.length > 120) throw new Error('Give the board a title (up to 120 letters)');
      const teams = b.teams || [];
      if (!teams.length || teams.length > 30) throw new Error('A board needs 1 to 30 teams');
      db.boards ||= [];
      let board = b.id && db.boards.find((x) => x.id === b.id && x.classId === classId);
      if (b.id && !board) throw new Error('Board not found');
      const seen = new Set();
      const next = teams.map((t) => {
        const tname = String(t.name || '').trim();
        if (!tname || tname.length > 60) throw new Error('Each team needs a name (up to 60 letters)');
        for (const s of t.members || []) {
          if (!db.enrollments.some((e) => e.classId === classId && e.studentId === s && (e.kind || 'student') === 'student')) throw new Error('Only students in this class can be in a team');
          if (seen.has(s)) throw new Error('A student can only be in one team on a board');
          seen.add(s);
        }
        const old = board?.teams.find((x) => x.id === t.id);
        return { id: old ? old.id : uid(), name: tname, members: [...(t.members || [])] };
      });
      if (!board) db.boards.push((board = { id: uid(), classId, title, createdAt: new Date().toISOString(), teams: [] }));
      const keep = new Set(next.map((t) => t.id));
      db.boardCards = (db.boardCards || []).filter((x) => !board.teams.some((t) => t.id === x.teamId) || keep.has(x.teamId));
      board.title = title;
      board.teams = next;
      for (const x of db.boardCards) {
        const t = next.find((y) => y.id === x.teamId);
        if (t && x.assignee && !t.members.includes(x.assignee)) x.assignee = null;
      }
      save(db);
      return board.id;
    },
    async deleteBoard(id) {
      const db = load();
      const b = (db.boards || []).find((x) => x.id === id);
      if (!b) throw new Error('Board not found');
      ownClass(db, b.classId);
      db.boardCards = (db.boardCards || []).filter((x) => !b.teams.some((t) => t.id === x.teamId));
      db.boards = db.boards.filter((x) => x !== b);
      save(db);
    },
    async boardCards(teamId) {
      need();
      const db = load();
      boardTeam(db, teamId);
      const name = (id) => (id && db.users.find((u) => u.id === id)?.displayName) || null;
      return (db.boardCards || [])
        .filter((x) => x.teamId === teamId)
        .sort((a, b) => a.pos - b.pos || a.updatedAt.localeCompare(b.updatedAt))
        .map(({ teamId: _t, ...x }) => ({ ...x, assigneeName: name(x.assignee), updatedBy: name(x.updatedBy) }));
    },
    async saveBoardCard(teamId, card) {
      need();
      const db = load();
      const t = boardTeam(db, teamId);
      const title = String(card.title || '').trim();
      if (!title || title.length > 200) throw new Error('A card needs a title (up to 200 letters)');
      if (String(card.notes || '').length > 2000) throw new Error('Notes can be up to 2000 letters');
      const status = card.status || 'todo';
      if (!['todo', 'doing', 'done'].includes(status)) throw new Error('Unknown column');
      const assignee = card.assignee || null;
      if (assignee && !t.members.includes(assignee)) throw new Error('Only people in the team can take a card');
      db.boardCards ||= [];
      const now = new Date().toISOString();
      if (card.id) {
        const x = db.boardCards.find((y) => y.id === card.id && y.teamId === teamId);
        if (!x) throw new Error('Card not found');
        Object.assign(x, { title, notes: String(card.notes || ''), status, assignee, pos: card.pos ?? x.pos, updatedAt: now, updatedBy: me.id });
        save(db);
        return x.id;
      }
      const mine = db.boardCards.filter((y) => y.teamId === teamId);
      if (mine.length >= 200) throw new Error('A board can hold 200 cards');
      const x = { id: uid(), teamId, title, notes: String(card.notes || ''), status, assignee, pos: card.pos ?? Math.max(0, ...mine.map((y) => y.pos)) + 1, updatedAt: now, updatedBy: me.id };
      db.boardCards.push(x);
      save(db);
      return x.id;
    },
    async deleteBoardCard(id) {
      need();
      const db = load();
      const x = (db.boardCards || []).find((y) => y.id === id);
      if (!x) throw new Error('Card not found');
      boardTeam(db, x.teamId);
      db.boardCards = db.boardCards.filter((y) => y !== x);
      save(db);
    },
    // 🎯 targets and predicted grades
    async targets(classId) {
      need();
      const db = load();
      const c = db.classes.find((x) => x.id === classId);
      const teacher = c && teaches(c, db);
      if (!c || !(teacher || db.enrollments.some((e) => e.classId === classId && e.studentId === me.id))) throw new Error('Class not found');
      const t = (db.targets ||= {})[classId] || { scale: [], rows: {} };
      const rows = db.enrollments
        .filter((e) => e.classId === classId && (e.kind || 'student') === 'student' && (teacher || e.studentId === me.id))
        .map((e) => ({ studentId: e.studentId, name: db.users.find((u) => u.id === e.studentId)?.displayName || '', target: t.rows[e.studentId]?.target || '', note: t.rows[e.studentId]?.note || '' }))
        .sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
      return { scale: structuredClone(t.scale), rows };
    },
    async saveTargets(classId, scale, rows) {
      const db = load();
      ownClass(db, classId);
      const t = ((db.targets ||= {})[classId] ||= { scale: [], rows: {} });
      if (scale != null) {
        if (!Array.isArray(scale) || scale.length > 20) throw new Error('A scale can have up to 20 grades');
        if (scale.some((g) => !String(g.grade || '').trim() || String(g.grade).trim().length > 10 || typeof g.min !== 'number' || g.min < 0 || g.min > 100)) throw new Error('Each grade needs a name (up to 10 letters) and a lowest % from 0 to 100');
        t.scale = scale.map((g) => ({ grade: String(g.grade).trim(), min: g.min }));
      }
      if (rows != null) {
        if (rows.some((r) => String(r.target || '').length > 10 || String(r.note || '').length > 200)) throw new Error('Targets can be up to 10 letters and notes up to 200');
        for (const r of rows) if (db.enrollments.some((e) => e.classId === classId && e.studentId === r.studentId)) t.rows[r.studentId] = { target: String(r.target || '').trim(), note: String(r.note || '').trim() };
      }
      save(db);
    },
    // 🏅 class reward chart
    async rewards(classId) {
      need();
      const db = load();
      const c = db.classes.find((x) => x.id === classId);
      if (!c || !(teaches(c, db) || db.enrollments.some((e) => e.classId === classId && e.studentId === me.id))) throw new Error('Class not found');
      return (db.rewards || []).filter((r) => r.classId === classId).sort((a, b) => !!a.reachedAt - !!b.reachedAt || b.createdAt.localeCompare(a.createdAt)).map(({ classId: _c, ...r }) => structuredClone(r));
    },
    async saveReward(classId, { id = null, title, goal, reward = '' }) {
      const db = load();
      ownClass(db, classId);
      title = String(title || '').trim();
      reward = String(reward || '').trim();
      if (!title || title.length > 80) throw new Error('Give the goal a name (up to 80 letters)');
      if (!Number.isInteger(goal) || goal < 1 || goal > 1000) throw new Error('The goal can be 1 to 1000 points');
      if (reward.length > 120) throw new Error('The reward can be up to 120 letters');
      db.rewards ||= [];
      let r = id && db.rewards.find((x) => x.id === id && x.classId === classId);
      if (id && !r) throw new Error('Goal not found');
      if (!r) {
        if (db.rewards.filter((x) => x.classId === classId).length >= 20) throw new Error('A class can have up to 20 goals');
        r = { id: uid(), classId, points: 0, log: [], reachedAt: null, createdAt: new Date().toISOString() };
        db.rewards.push(r);
      }
      Object.assign(r, { title, goal, reward, reachedAt: r.points >= goal ? r.reachedAt || new Date().toISOString() : null });
      save(db);
      return r.id;
    },
    async addRewardPoints(id, delta, why = '') {
      const db = load();
      const r = (db.rewards || []).find((x) => x.id === id);
      if (!r) throw new Error('Goal not found');
      ownClass(db, r.classId);
      if (!Number.isInteger(delta) || !delta || delta < -50 || delta > 50) throw new Error('Add between -50 and 50 points at a time');
      if (String(why).length > 120) throw new Error('The reason can be up to 120 letters');
      r.points = Math.max(0, r.points + delta);
      r.reachedAt = r.points >= r.goal ? r.reachedAt || new Date().toISOString() : null;
      r.log = [{ d: delta, why: String(why).trim(), at: new Date().toISOString() }, ...r.log].slice(0, 20);
      save(db);
      return r.points;
    },
    async deleteReward(id) {
      const db = load();
      const r = (db.rewards || []).find((x) => x.id === id);
      if (!r) throw new Error('Goal not found');
      ownClass(db, r.classId);
      db.rewards = db.rewards.filter((x) => x.id !== id);
      save(db);
    },
    // 🃏 revision flashcards
    async flashSets(classId) {
      need();
      const db = load();
      const c = db.classes.find((x) => x.id === classId);
      const teacher = c && teaches(c, db);
      if (!c || !(teacher || db.enrollments.some((e) => e.classId === classId && e.studentId === me.id))) throw new Error('Class not found');
      return (db.flashSets || [])
        .filter((s) => s.classId === classId && (teacher || s.published))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map(({ classId: _c, createdAt, ...s }) => ({ ...structuredClone(s), mine: structuredClone((db.flashProgress || []).find((p) => p.setId === s.id && p.studentId === me.id)?.progress || null) }));
    },
    async flashSaveSet(classId, { id = null, title, cards, published = true }) {
      const db = load();
      ownClass(db, classId);
      title = String(title || '').trim();
      if (!title || title.length > 120) throw new Error('Give the set a title (up to 120 letters)');
      if (!Array.isArray(cards) || !cards.length) throw new Error('Add at least one card');
      if (cards.length > 300) throw new Error('A set can have at most 300 cards');
      const clean = cards.map((c) => ({ id: String(c.id || uid()).slice(0, 20), front: String(c.front || '').trim().slice(0, 500), back: String(c.back || '').trim().slice(0, 1000) })).filter((c) => c.front && c.back);
      if (!clean.length) throw new Error('Each card needs a front and a back');
      db.flashSets ||= [];
      let s = id && db.flashSets.find((x) => x.id === id && x.classId === classId);
      if (id && !s) throw new Error('Set not found');
      if (!s) {
        if (db.flashSets.filter((x) => x.classId === classId).length >= 100) throw new Error('A class can have at most 100 sets');
        s = { id: uid(), classId, createdAt: new Date().toISOString() };
        db.flashSets.push(s);
      }
      Object.assign(s, { title, cards: clean, published: !!published });
      save(db);
      return s.id;
    },
    async flashDeleteSet(id) {
      const db = load();
      const s = (db.flashSets || []).find((x) => x.id === id);
      if (!s) throw new Error('Set not found');
      ownClass(db, s.classId);
      db.flashSets = db.flashSets.filter((x) => x.id !== id);
      db.flashProgress = (db.flashProgress || []).filter((p) => p.setId !== id);
      save(db);
    },
    // 🗓 puzzle calendar: one solve per person per day; points are capped (10 today, 5 for a missed day)
    async puzzleCalMine(from, to) {
      need();
      const db = load();
      return (db.puzzleSolves || []).filter((x) => x.userId === me.id && x.day >= from && x.day <= to).map((x) => ({ day: x.day, points: x.points, tries: x.tries }));
    },
    async puzzleCalSolve(day, points, tries) {
      need();
      const db = load();
      const today = new Date().toLocaleDateString('en-CA');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day > today) throw new Error("That day's puzzle isn't open yet");
      if (day.slice(0, 7) !== today.slice(0, 7) && day < new Date(Date.now() - 7 * 86400000).toLocaleDateString('en-CA')) throw new Error('Missed days can be solved for points until the end of the month');
      db.puzzleSolves ||= [];
      if (db.puzzleSolves.some((x) => x.userId === me.id && x.day === day)) return;
      const cap = day === today ? 10 : 5;
      db.puzzleSolves.push({ userId: me.id, day, points: Math.max(0, Math.min(cap, Math.round(+points || 0))), tries: Math.max(1, Math.min(99, Math.round(+tries || 1))), at: new Date().toISOString() });
      save(db);
    },
    async puzzleCalBoard(classId, month) {
      need();
      const db = load();
      const c = db.classes.find((x) => x.id === classId);
      if (!c || (!teaches(c, db) && !db.enrollments.some((e) => e.classId === classId && e.studentId === me.id))) throw new Error('Class not found');
      if (!featOn(orgOf(db, classId), 'puzzlecal')) throw new Error('The puzzle calendar is switched off for this class');
      const rows = (db.puzzleSolves || []).filter((x) => x.day.startsWith(month));
      return db.enrollments
        .filter((e) => e.classId === classId && (e.kind || 'student') === 'student')
        .map((e) => {
          const mine = rows.filter((x) => x.userId === e.studentId);
          return { name: db.users.find((u) => u.id === e.studentId)?.displayName || 'Student', points: mine.reduce((a, x) => a + x.points, 0), solved: mine.length, me: e.studentId === me.id };
        })
        .sort((a, b) => b.points - a.points || b.solved - a.solved || a.name.localeCompare(b.name));
    },
    async flashSaveProgress(setId, progress) {
      need();
      const db = load();
      const s = (db.flashSets || []).find((x) => x.id === setId && x.published);
      if (!s || !db.enrollments.some((e) => e.classId === s.classId && e.studentId === me.id)) throw new Error('Set not found');
      if (!progress || typeof progress !== 'object' || JSON.stringify(progress).length > 30000) throw new Error('Progress is too big');
      db.flashProgress ||= [];
      const row = db.flashProgress.find((p) => p.setId === setId && p.studentId === me.id);
      if (row) row.progress = structuredClone(progress);
      else db.flashProgress.push({ setId, studentId: me.id, progress: structuredClone(progress) });
      save(db);
    },
    async flashClassProgress(setId) {
      const db = load();
      const s = (db.flashSets || []).find((x) => x.id === setId);
      if (!s) throw new Error('Set not found');
      ownClass(db, s.classId);
      return db.enrollments
        .filter((e) => e.classId === s.classId && (e.kind || 'student') === 'student')
        .map((e) => {
          const p = (db.flashProgress || []).find((x) => x.setId === setId && x.studentId === e.studentId)?.progress || {};
          const cards = Object.values(p).filter((v) => v && typeof v === 'object');
          return { name: db.users.find((u) => u.id === e.studentId)?.displayName || 'Student', learnt: cards.filter((v) => v.box >= 4).length, seen: cards.length, best: typeof p.best === 'number' ? p.best : null };
        })
        .sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
    },
    // 📖 coding words
    async classWords(classId) {
      need();
      const db = load();
      const c = db.classes.find((x) => x.id === classId);
      if (!c || !(teaches(c, db) || db.enrollments.some((e) => e.classId === classId && e.studentId === me.id))) throw new Error('Class not found');
      return (db.classWords || []).filter((w) => w.classId === classId).map(({ classId, ...w }) => w).sort((x, y) => x.word.toLowerCase().localeCompare(y.word.toLowerCase()));
    },
    async saveClassWords(classId, words) {
      const db = load();
      ownClass(db, classId);
      if (!Array.isArray(words) || words.length > 300) throw new Error('Too many words at once');
      db.classWords ||= [];
      for (const x of words) {
        const word = String(x.word || '').trim();
        const meaning = String(x.meaning || '').trim();
        const example = String(x.example || '');
        if (!word || word.length > 60 || !meaning || meaning.length > 400 || example.length > 1000) throw new Error('Each word needs a word (up to 60 letters) and a meaning (up to 400)');
        const old = x.id ? db.classWords.find((w) => w.id === x.id && w.classId === classId) : null;
        if (old) Object.assign(old, { word, meaning, example });
        else if (!db.classWords.some((w) => w.classId === classId && w.word.toLowerCase() === word.toLowerCase())) db.classWords.push({ id: uid(), classId, word, meaning, example });
      }
      if (db.classWords.filter((w) => w.classId === classId).length > 300) throw new Error('A class can have at most 300 words');
      save(db);
      return words.length;
    },
    async deleteClassWord(id) {
      const db = load();
      const w = (db.classWords || []).find((x) => x.id === id);
      if (!w) throw new Error('Word not found');
      ownClass(db, w.classId);
      db.classWords = db.classWords.filter((x) => x.id !== id);
      save(db);
    },
    // 🔁 spaced review
    async reviewCards() {
      need();
      const db = load();
      return (db.reviewCards || []).filter((r) => r.studentId === me.id).map(({ studentId, ...r }) => r);
    },
    async saveReviewCard(aid, qid, box, due) {
      need();
      const db = load();
      if (!(db.submissions || []).some((x) => x.assignmentId === aid && x.studentId === me.id && x.status === 'returned')) throw new Error('Assignment not found');
      if (!qid || String(qid).length > 80 || !(box >= 0 && box <= 5) || !/^\d{4}-\d{2}-\d{2}$/.test(due)) throw new Error('That review card is not right');
      db.reviewCards ||= [];
      const old = db.reviewCards.find((r) => r.studentId === me.id && r.assignmentId === aid && r.questionId === qid);
      if (old) Object.assign(old, { box, due });
      else db.reviewCards.push({ studentId: me.id, assignmentId: aid, questionId: qid, box, due });
      save(db);
    },
    async setMyAvatar(avatar) {
      need();
      if (avatar && !((/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(avatar) && avatar.length <= 60000) || (/^emoji:/.test(avatar) && avatar.length <= 20))) throw new Error('That picture is too big or not a picture');
      const db = load();
      const u = db.users.find((x) => x.id === me.id);
      u.avatar = avatar || null;
      save(db);
      me = publicUser(u);
    },
    async setMyName(name) {
      need();
      if (!['teacher', 'admin', 'owner'].includes(me.role)) throw new Error('Ask your teacher to change your name');
      const v = String(name || '').trim();
      if (!v || v.length > 60) throw new Error('A name is 1 to 60 characters');
      const db = load();
      const u = db.users.find((x) => x.id === me.id);
      u.displayName = v;
      save(db);
      me = publicUser(u);
      return v;
    },
    async changeMyPassword(current, password) {
      need();
      if (String(password).length < 8) throw new Error('Use at least 8 characters');
      const db = load();
      const u = db.users.find((x) => x.id === me.id);
      if (u.password !== current) throw new Error('Your current password is not right');
      u.password = password;
      save(db);
    },
    async chooseOwnPassword(password) {
      need();
      if (String(password).length < 8) throw new Error('Use at least 8 characters');
      const db = load();
      const u = db.users.find((x) => x.id === me.id);
      Object.assign(u, { password, mustChangePassword: false });
      save(db);
      me = publicUser(u);
    },

    // ---- ⚔️ code battles (the server version compares on the server) ----
    async classBattles(classId) {
      need();
      const db = load();
      const c = db.classes.find((x) => x.id === classId);
      const teacher = c && teaches(c, db);
      const isStudent = (id) => db.enrollments.some((e) => e.classId === classId && e.studentId === id && (e.kind || 'student') === 'student');
      if (!c || (!teacher && !isStudent(me.id))) throw new Error('Class not found');
      const list = (db.battles ||= []).filter((x) => x.classId === classId);
      list.forEach(settleBattle);
      save(db);
      const name = (id) => db.users.find((u) => u.id === id)?.displayName || '';
      const wins = {};
      for (const x of list) if (x.status === 'done' && x.winner) wins[name(x.winner)] = (wins[name(x.winner)] || 0) + 1;
      return {
        mates: teacher ? null : db.enrollments.filter((e) => e.classId === classId && (e.kind || 'student') === 'student' && e.studentId !== me.id).map((e) => ({ id: e.studentId, name: name(e.studentId) })).sort((a, b) => a.name.localeCompare(b.name)),
        battles: list.filter((x) => teacher || [x.a, x.b].includes(me.id)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 50).map((x) => battleView(db, x)),
        wins: Object.entries(wins).map(([n, w]) => ({ name: n, wins: w })).sort((a, b) => b.wins - a.wins).slice(0, 10),
      };
    },

    async battleChallenge(classId, opponentId, problem, tests) {
      need('student');
      const db = load();
      const isStudent = (id) => db.enrollments.some((e) => e.classId === classId && e.studentId === id && (e.kind || 'student') === 'student');
      if (!isStudent(me.id) || !isStudent(opponentId)) throw new Error('Pick a classmate from this class');
      if (opponentId === me.id) throw new Error('Pick a classmate, not yourself');
      if (!featOn(orgOf(db, classId), 'battle')) throw new Error('Code battles are switched off for this class');
      if (!Array.isArray(tests) || !tests.length || tests.length > 10) throw new Error('A battle needs 1 to 10 checks');
      const list = (db.battles ||= []);
      list.forEach(settleBattle);
      if (list.some((x) => x.classId === classId && ['invited', 'running'].includes(x.status) && [x.a, x.b].some((p) => p === me.id || p === opponentId))) throw new Error('One of you is already in a battle. Finish it first!');
      const b = {
        id: uid(), classId, a: me.id, b: opponentId, status: 'invited', createdAt: new Date().toISOString(),
        problem: { id: problem.id, title: problem.title, text: problem.text, starter: problem.starter, level: problem.level },
        tests: tests.map((t, i) => ({ id: `t${i + 1}`, input: String(t.input ?? ''), expected: String(t.expected ?? '') })),
        aPassed: 0, bPassed: 0, aTries: 0, bTries: 0,
      };
      list.push(b);
      save(db);
      return battleView(db, b);
    },

    async battleRespond(id, action) {
      need();
      const db = load();
      const b = (db.battles || []).find((x) => x.id === id && [x.a, x.b].includes(me.id));
      if (!b) throw new Error('Battle not found');
      settleBattle(b);
      const now = new Date().toISOString();
      if (action === 'accept' && b.status === 'invited' && me.id === b.b) Object.assign(b, { status: 'running', startedAt: new Date(Date.now() + 5000).toISOString() });
      else if (action === 'decline' && b.status === 'invited' && me.id === b.b) Object.assign(b, { status: 'declined', endedAt: now });
      else if (action === 'cancel' && b.status === 'invited' && me.id === b.a) Object.assign(b, { status: 'cancelled', endedAt: now });
      else if (action === 'give_up' && b.status === 'running') Object.assign(b, { status: 'done', endedAt: now, winner: me.id === b.a ? b.b : b.a });
      else throw new Error('That battle has already started or ended');
      save(db);
      return battleView(db, b);
    },

    async battleSubmit(id, outputs) {
      need();
      const db = load();
      const b = (db.battles || []).find((x) => x.id === id && [x.a, x.b].includes(me.id));
      if (!b) throw new Error('Battle not found');
      settleBattle(b);
      if (b.status !== 'running') throw new Error('This battle has ended');
      if (Date.now() < Date.parse(b.startedAt)) throw new Error('Wait for the countdown!');
      const side = me.id === b.a ? 'a' : 'b';
      const results = b.tests.map((t) => {
        const got = outNorm(outputs?.[t.id]);
        const want = outNorm(t.expected);
        const pass = got === want;
        return { id: t.id, input: t.input, pass, why: pass ? null : whyDiff(got, want) };
      });
      const passed = results.filter((r) => r.pass).length;
      b[side + 'Tries']++;
      if (passed > b[side + 'Passed']) Object.assign(b, { [side + 'Passed']: passed, [side + 'At']: new Date().toISOString() });
      if (passed === results.length) Object.assign(b, { status: 'done', endedAt: new Date().toISOString(), winner: me.id });
      save(db);
      return { passed, total: results.length, results, battle: battleView(db, b) };
    },

    async classKudos(classId) {
      need();
      const db = load();
      const c = db.classes.find((x) => x.id === classId);
      if (!c) return null;
      const teacher = teaches(c, db);
      const student = db.enrollments.some((e) => e.classId === classId && e.studentId === me.id && (e.kind || 'student') === 'student');
      if (!teacher && !student) return null;
      const name = (id) => db.users.find((u) => u.id === id)?.displayName || '';
      const list = (db.kudos || []).filter((k) => k.classId === classId).sort((a, b) => b.at.localeCompare(a.at));
      const dayAgo = new Date(Date.now() - 86400000).toISOString();
      return {
        mates: student ? db.enrollments.filter((e) => e.classId === classId && (e.kind || 'student') === 'student' && e.studentId !== me.id).map((e) => ({ id: e.studentId, name: name(e.studentId) })).sort((a, b) => a.name.localeCompare(b.name)) : null,
        received: list.filter((k) => k.toId === me.id).map((k) => ({ reason: k.reason, at: k.at })),
        givenToday: (db.kudos || []).filter((k) => k.fromId === me.id && k.at > dayAgo).length,
        all: teacher ? list.slice(0, 300).map((k) => ({ from: name(k.fromId), to: name(k.toId), reason: k.reason, at: k.at })) : null,
      };
    },

    // ---- journal and goals ----
    async listJournal(classId, studentId = null) {
      need();
      const db = load();
      const c = db.classes.find((x) => x.id === classId);
      if (!c) return [];
      const teacher = teaches(c, db);
      const name = (id) => db.users.find((u) => u.id === id)?.displayName || '';
      return (db.journal || [])
        .filter((j) => j.classId === classId && (teacher ? !studentId || j.studentId === studentId : j.studentId === me.id))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((j) => ({ ...structuredClone(j), studentName: name(j.studentId) }));
    },

    async saveJournal(classId, x) {
      need('student');
      const db = load();
      if (!db.enrollments.some((e) => e.classId === classId && e.studentId === me.id && (e.kind || 'student') === 'student')) throw new Error('Class not found');
      const body = String(x.body || '').trim();
      if (!body || body.length > 2000) throw new Error('Write 1 to 2000 characters');
      db.journal ||= [];
      const now = new Date().toISOString();
      const fields = { kind: x.kind === 'goal' ? 'goal' : 'entry', body, mood: [1, 2, 3, 4, 5].includes(Number(x.mood)) ? Number(x.mood) : null, done: !!x.done, due: x.due || null, updatedAt: now };
      const old = x.id && db.journal.find((j) => j.id === x.id && j.studentId === me.id);
      if (old) Object.assign(old, fields);
      else {
        if (db.journal.filter((j) => j.classId === classId && j.studentId === me.id).length >= 500) throw new Error('A journal can have at most 500 entries and goals');
        db.journal.push({ id: uid(), classId, studentId: me.id, teacherNote: '', createdAt: now, ...fields });
      }
      save(db);
    },

    async deleteJournal(id) {
      need();
      const db = load();
      db.journal = (db.journal || []).filter((j) => !(j.id === id && j.studentId === me.id));
      save(db);
    },

    async journalNote(id, note) {
      need();
      const db = load();
      const j = (db.journal || []).find((x) => x.id === id);
      const c = j && db.classes.find((x) => x.id === j.classId);
      if (!c || !teaches(c, db)) throw new Error('Entry not found');
      j.teacherNote = String(note || '').slice(0, 1000);
      save(db);
    },

    // ---- spotlight ----
    async setSpotlight(classId, slug, note = '') {
      const db = load();
      ownClass(db, classId);
      const c = db.classes.find((x) => x.id === classId);
      if (!slug) c.spotlight = null;
      else {
        const site = (db.sites || []).find((x) => x.slug === slug && x.classId === classId);
        if (!site) throw new Error('That page is not in this class');
        c.spotlight = { slug, title: site.title, author: (db.users.find((u) => u.id === site.authorId)?.displayName || '').split(' ')[0], note: String(note || '').slice(0, 300), at: new Date().toISOString() };
      }
      save(db);
    },

    async classSpotlight(classId) {
      need();
      const db = load();
      const c = db.classes.find((x) => x.id === classId);
      if (!c || (!teaches(c, db) && !db.enrollments.some((e) => e.classId === classId && e.studentId === me.id))) return null;
      return c.spotlight && (db.sites || []).some((x) => x.slug === c.spotlight.slug) ? structuredClone(c.spotlight) : null;
    },

    async saveDraft(id, { files = [], answers = {} } = {}) {
      need();
      const db = load();
      const a = (db.assignments || []).find((x) => x.id === id && isOpen(x, me.id));
      if (!a || !db.enrollments.some((e) => e.classId === a.classId && e.studentId === me.id)) throw new Error('Assignment not found');
      db.submissions ||= [];
      let s = db.submissions.find((x) => x.assignmentId === id && x.studentId === me.id);
      if (!s) db.submissions.push((s = blankSubmission(a, me.id)));
      if (s.status !== 'working') return;
      s.files = files;
      s.answers = answers;
      try {
        save(db);
      } catch {
        throw new Error('The demo storage in this browser is full.');
      }
    },

    async unsubmit(id) {
      need();
      const db = load();
      const s = (db.submissions || []).find((x) => x.assignmentId === id && x.studentId === me.id && x.status === 'turned_in');
      if (s) {
        s.status = 'working';
        save(db);
      }
    },

    async gradebook(classId) {
      const db = load();
      ownClass(db, classId);
      return {
        students: db.enrollments
          .filter((e) => e.classId === classId && (e.kind || 'student') === 'student')
          .map((e) => {
            const u = db.users.find((x) => x.id === e.studentId);
            return { studentId: e.studentId, workspaceId: e.id, displayName: u?.displayName || '', email: u?.email || '' };
          })
          .sort((a, b) => a.displayName.localeCompare(b.displayName)),
        assignments: (db.assignments || [])
          .filter((a) => a.classId === classId)
          .sort((a, b) => a.position - b.position)
          .map(({ id, title, kind, dueAt, points, published, folder, rubric, settings, topic, assignees, createdAt }) => ({ id, title, kind, dueAt, points, published, folder, rubric, settings: settings || {}, topic: topic || null, assignees: assignees || null, createdAt: createdAt || null, hintCount: (db.hints?.[id] || []).length })),
        submissions: (db.submissions || [])
          .filter((s) => s.classId === classId)
          .map((s) => {
            const lim0 = (db.assignments || []).find((x) => x.id === s.assignmentId)?.settings?.timeLimit;
            const lim = lim0 && Math.ceil((lim0 * (100 + (db.enrollments.find((e) => e.classId === classId && e.studentId === s.studentId)?.extraTime || 0))) / 100);
            const overtime = !!(lim && s.startedAt && s.turnedInAt && new Date(s.turnedInAt) - new Date(s.startedAt) > (lim + 1) * 60000);
            return { ...(({ files, answers, ...m }) => m)(subView(s, true)), overtime };
          }),
      };
    },

    async getSubmission(assignmentId, studentId) {
      const db = load();
      const a = (db.assignments || []).find((x) => x.id === assignmentId);
      if (!a) throw new Error('Assignment not found');
      ownClass(db, a.classId);
      const s = (db.submissions || []).find((x) => x.assignmentId === assignmentId && x.studentId === studentId);
      return s ? subView(s, true) : null;
    },

    async gradeSubmission(assignmentId, studentId, changes) {
      const db = load();
      const a = (db.assignments || []).find((x) => x.id === assignmentId);
      if (!a) throw new Error('Assignment not found');
      ownClass(db, a.classId);
      if (!db.enrollments.some((e) => e.classId === a.classId && e.studentId === studentId)) throw new Error('That student is not in this class');
      db.submissions ||= [];
      let s = db.submissions.find((x) => x.assignmentId === assignmentId && x.studentId === studentId);
      if (!s) db.submissions.push((s = blankSubmission(a, studentId)));
      for (const k of ['score', 'feedback', 'rubricScores', 'comments', 'status']) if (changes[k] !== undefined) s[k] = changes[k];
      if (s.score != null && (isNaN(s.score) || s.score < 0 || s.score > 10000)) throw new Error('The score must be a number from 0 to 10000');
      const now = new Date().toISOString();
      s.gradedAt = changes.score !== undefined || changes.feedback !== undefined ? now : s.gradedAt;
      if (changes.status === 'returned') s.returnedAt = now;
      s.updatedAt = now;
      save(db);
      return subView(s, true);
    },

    // ---- documents to sign ----
    async listDocuments(classId) {
      need();
      const db = load();
      const c = db.classes.find((x) => x.id === classId);
      if (!c) return [];
      const teacher = teaches(c, db);
      if (!teacher && !db.enrollments.some((e) => e.classId === classId && e.studentId === me.id)) return [];
      const sigs = db.signatures || [];
      return (db.documents || [])
        .filter((d) => d.classId === classId && (teacher || d.published))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map(({ body, ...d }) => ({
          ...d,
          signedAt: sigs.find((s) => s.documentId === d.id && s.studentId === me.id)?.signedAt || null,
          signedCount: teacher ? sigs.filter((s) => s.documentId === d.id).length : null,
          studentCount: teacher ? db.enrollments.filter((e) => e.classId === classId && (e.kind || 'student') === 'student').length : null,
        }));
    },

    async getDocument(id) {
      need();
      const db = load();
      const d = (db.documents || []).find((x) => x.id === id);
      const c = d && db.classes.find((x) => x.id === d.classId);
      const teacher = c && teaches(c, db);
      if (!d || !(teacher || (d.published && db.enrollments.some((e) => e.classId === d.classId && e.studentId === me.id)))) throw new Error('Document not found');
      const mine = (db.signatures || []).find((s) => s.documentId === id && s.studentId === me.id) || null;
      return { ...d, mine };
    },

    async saveDocument(classId, d) {
      const db = load();
      ownClass(db, classId);
      const title = String(d.title || '').trim();
      if (!title || title.length > 150) throw new Error('A title must be 1 to 150 characters');
      const fields = { title, body: String(d.body || ''), requireGuardian: !!d.requireGuardian, dueAt: d.dueAt || null, published: d.published !== false };
      db.documents ||= [];
      let doc = d.id && db.documents.find((x) => x.id === d.id && x.classId === classId);
      if (doc) Object.assign(doc, fields);
      else db.documents.push((doc = { id: uid(), classId, ...fields, createdAt: new Date().toISOString() }));
      save(db);
      return { id: doc.id };
    },

    async deleteDocument(id) {
      const db = load();
      const d = (db.documents || []).find((x) => x.id === id);
      if (!d) return;
      ownClass(db, d.classId);
      db.documents = db.documents.filter((x) => x.id !== id);
      db.signatures = (db.signatures || []).filter((s) => s.documentId !== id);
      save(db);
    },

    async signDocument(id, { name, signature, guardianName = null, guardianSignature = null }) {
      need('student');
      const db = load();
      const d = (db.documents || []).find((x) => x.id === id && x.published);
      if (!d || !db.enrollments.some((e) => e.classId === d.classId && e.studentId === me.id && (e.kind || 'student') === 'student')) throw new Error('Document not found');
      if ((db.signatures || []).some((s) => s.documentId === id && s.studentId === me.id)) throw new Error('You have already signed this');
      if (!String(name || '').trim()) throw new Error('Type your full name');
      if (!/^data:image\/png;base64,/.test(signature || '')) throw new Error('Sign in the box first');
      if (d.requireGuardian && (!String(guardianName || '').trim() || !guardianSignature)) throw new Error('A parent or guardian needs to type their name and sign too');
      const s = {
        documentId: id, classId: d.classId, studentId: me.id, signerName: String(name).trim().slice(0, 100), signature,
        guardianName: d.requireGuardian ? String(guardianName).trim().slice(0, 100) : null, guardianSignature: d.requireGuardian ? guardianSignature : null,
        signedTitle: d.title, signedBody: d.body, signedAt: new Date().toISOString(),
      };
      (db.signatures ||= []).push(s);
      try {
        save(db);
      } catch {
        throw new Error('The demo storage in this browser is full.');
      }
      return { signedAt: s.signedAt };
    },

    async documentSignatures(id) {
      const db = load();
      const d = (db.documents || []).find((x) => x.id === id);
      if (!d) throw new Error('Document not found');
      ownClass(db, d.classId);
      return (db.signatures || []).filter((s) => s.documentId === id);
    },

    async resetSignature(documentId, studentId) {
      const db = load();
      const d = (db.documents || []).find((x) => x.id === documentId);
      if (!d) return;
      ownClass(db, d.classId);
      db.signatures = (db.signatures || []).filter((s) => !(s.documentId === documentId && s.studentId === studentId));
      save(db);
    },

    // ---- ✨ AI helper: needs the online version (an NVIDIA key on Supabase) ----
    async aiHelper() {
      throw new Error('The AI helper works on the online ClassCode site, not in demo mode.');
    },

    // ---- help requests ----
    async askTeacher({ workspaceId, message, filePath = null, line = null }) {
      need('student');
      const db = load();
      const e = db.enrollments.find((x) => x.id === workspaceId && x.studentId === me.id && (x.kind || 'student') === 'student');
      if (!e) throw new Error('You can only ask for help from your own workspace');
      message = String(message || '').trim();
      if (!message) throw new Error('Write what you need help with');
      const now = new Date().toISOString();
      const r = { id: uid(), classId: e.classId, workspaceId, studentId: me.id, message: filter(db, e.classId, message.slice(0, 2000), 'help_requests'), filePath: filePath || null, line: line || null, status: 'open', createdAt: now, updatedAt: now, replies: [] };
      (db.help ||= []).push(r);
      save(db);
      return r.id;
    },

    async helpRequests(classId, includeSolved = true) {
      need();
      const db = load();
      const c = db.classes.find((x) => x.id === classId);
      if (!c) return [];
      const teacher = teaches(c, db);
      const name = (id) => db.users.find((u) => u.id === id)?.displayName || '';
      return (db.help || [])
        .filter((r) => r.classId === classId && (teacher || r.studentId === me.id) && (includeSolved || r.status !== 'solved'))
        .sort((a, b) => (a.status === 'solved') - (b.status === 'solved') || b.updatedAt.localeCompare(a.updatedAt))
        .map((r) => ({ ...r, studentName: name(r.studentId), replies: r.replies.map((x) => ({ ...x, authorName: name(x.authorId), fromStudent: x.authorId === r.studentId })) }));
    },

    async replyHelp(requestId, body) {
      need();
      const db = load();
      const r = (db.help || []).find((x) => x.id === requestId);
      const c = r && db.classes.find((x) => x.id === r.classId);
      const teacher = c && teaches(c, db);
      if (!r || !(teacher || r.studentId === me.id)) throw new Error('Request not found');
      body = String(body || '').trim();
      if (!body) throw new Error('Write a reply first');
      const now = new Date().toISOString();
      r.replies.push({ id: Date.now(), authorId: me.id, body: filter(db, r.classId, body.slice(0, 4000), 'help_replies'), createdAt: now });
      r.status = teacher ? 'answered' : 'open';
      r.updatedAt = now;
      save(db);
    },

    async setHelpStatus(requestId, status) {
      need();
      const db = load();
      const r = (db.help || []).find((x) => x.id === requestId);
      const c = r && db.classes.find((x) => x.id === r.classId);
      if (!r || !(teaches(c, db) || r.studentId === me.id)) throw new Error('Request not found');
      if (!['open', 'solved'].includes(status)) throw new Error('Unknown status');
      r.status = status;
      r.updatedAt = new Date().toISOString();
      save(db);
    },

    // ---- starter files ----
    async listStarterFiles(classId) {
      const db = load();
      ownClass(db, classId);
      return Object.entries(db.classFiles?.[classId] || {}).map(([path, content]) => ({ path, content }));
    },

    async saveStarterFile(classId, path, content) {
      const db = load();
      ownClass(db, classId);
      ((db.classFiles ||= {})[classId] ||= {})[path] = content;
      save(db);
    },

    async deleteStarterFile(classId, path) {
      const db = load();
      ownClass(db, classId);
      if (db.classFiles?.[classId]) delete db.classFiles[classId][path];
      save(db);
    },

    // 🗓 plan the term: when each assignment appears (and is due)
    async planAssignments(classId, plan) {
      const db = load();
      ownClass(db, classId);
      if (!Array.isArray(plan) || plan.length > 300) throw new Error('Bad plan');
      let n = 0;
      for (const x of plan) {
        const a = (db.assignments || []).find((y) => y.id === x.id && y.classId === classId);
        if (!a) continue;
        a.settings ||= {};
        if (x.publishAt) Object.assign(a, { published: true }), (a.settings.publishAt = new Date(x.publishAt).toISOString());
        else delete a.settings.publishAt;
        if ('dueAt' in x) a.dueAt = x.dueAt ? new Date(x.dueAt).toISOString() : null;
        n++;
      }
      save(db);
      return n;
    },

    // 🔍 find text in every student's files
    async assignmentInsights(id) {
      const db = load();
      const a = (db.assignments || []).find((x) => x.id === id);
      if (!a) throw new Error('Assignment not found');
      ownClass(db, a.classId);
      const from = a.createdAt || '';
      const to = new Date(Date.parse(a.dueAt || new Date().toISOString()) + 86400000).toISOString();
      const subs = (db.submissions || []).filter((s) => s.assignmentId === id && s.status !== 'working');
      const checks = [];
      for (const s of subs) (s.checkResults || []).forEach((r, i) => ((checks[i] ||= { name: r.name, failed: 0, total: 0 }).total++, r.pass || checks[i].failed++));
      const errs = new Map();
      for (const x of (db.errorEvents || []).filter((x) => x.classId === a.classId && x.at >= from && x.at <= to)) {
        const e = errs.get(x.kind) || { kind: x.kind, times: 0, who: new Set() };
        e.times++;
        e.who.add(x.studentId);
        errs.set(x.kind, e);
      }
      const dir = a.folder ? `${a.folder}/` : null;
      const starterPaths = new Set((a.starter || []).map((f) => f.path));
      const lineMap = new Map();
      const students = db.enrollments
        .filter((e) => e.classId === a.classId && (e.kind || 'student') === 'student' && (!a.assignees?.length || a.assignees.includes(e.studentId)))
        .map((e) => {
          let saves = 0;
          let last = null;
          for (const [path, list] of Object.entries(db.versions?.[e.id] || {})) {
            if (!dir || !path.startsWith(dir)) continue;
            const inWindow = list.filter((v) => v.savedAt >= from && v.savedAt <= to);
            saves += inWindow.length;
            for (const v of inWindow) if (!last || v.savedAt > last) last = v.savedAt;
            const rel = path.slice(dir.length);
            if (!starterPaths.has(rel)) continue;
            const texts = [...inWindow.map((v) => v.content), db.files[e.id]?.[path]].filter((t) => typeof t === 'string');
            for (let k = 1; k < texts.length; k++) {
              const x = texts[k - 1].split('\n');
              const y = texts[k].split('\n');
              for (let n = 0; n < Math.min(400, Math.max(x.length, y.length)); n++)
                if (x[n] !== y[n]) {
                  const key = `${rel}:${n + 1}`;
                  const l = lineMap.get(key) || { path: rel, line: n + 1, changes: 0, who: new Set() };
                  l.changes++;
                  l.who.add(e.id);
                  lineMap.set(key, l);
                }
            }
          }
          const sub = (db.submissions || []).find((s) => s.assignmentId === id && s.studentId === e.studentId);
          return { name: db.users.find((u) => u.id === e.studentId)?.displayName || '', saves, lastSave: last, status: sub?.status || 'not started' };
        })
        .sort((x, y) => y.saves - x.saves || x.name.localeCompare(y.name));
      return {
        checks: checks.filter(Boolean),
        hidden: { students: 0, allPassed: 0, avgTries: null },
        errors: [...errs.values()].sort((x, y) => y.times - x.times).slice(0, 12).map((e) => ({ kind: e.kind, times: e.times, students: e.who.size })),
        students,
        lines: [...lineMap.values()].map(({ who, ...l }) => ({ ...l, students: who.size })),
        starter: (a.starter || []).filter((f) => !String(f.content).startsWith('data:')).map((f) => ({ path: f.path, content: f.content })),
      };
    },

    async classCodeSearch(classId, query, matchCase = false) {
      const db = load();
      ownClass(db, classId);
      const q = String(query || '').slice(0, 100);
      if (q.trim().length < 2) throw new Error('Type at least 2 letters to search for');
      const out = [];
      const name = (id) => db.users.find((u) => u.id === id)?.displayName || '';
      const studs = db.enrollments.filter((x) => x.classId === classId && (x.kind || 'student') === 'student').sort((a, b) => name(a.studentId).toLowerCase().localeCompare(name(b.studentId).toLowerCase()));
      for (const e of studs) {
        for (const [path, content] of Object.entries(db.files[e.id] || {}).sort(([a], [b]) => a.localeCompare(b))) {
          if (typeof content !== 'string' || content.startsWith('data:')) continue;
          content.split('\n').forEach((line, i) => {
            if (out.length < 500 && (matchCase ? line.includes(q) : line.toLowerCase().includes(q.toLowerCase()))) out.push({ workspaceId: e.id, studentId: e.studentId, name: name(e.studentId), path, line: i + 1, text: line.slice(0, 300) });
          });
        }
      }
      return out;
    },

    // 📤 put a file into every student's workspace now
    async pushFileToClass(classId, path, content, replace = false) {
      const db = load();
      ownClass(db, classId);
      if (!path || /^\/|\/$|(^|\/)\.\.?(\/|$)|[\\:*?"<>|]/.test(path) || path.length > 200) throw new Error('That file name will not work');
      let added = 0;
      let replaced = 0;
      let kept = 0;
      for (const e of db.enrollments.filter((x) => x.classId === classId && (x.kind || 'student') === 'student')) {
        const mine = (db.files[e.id] ||= {});
        if (!(path in mine)) (mine[path] = content), added++;
        else if (replace) {
          if (mine[path] !== content) keepVersion(db, e.id, path, mine[path], content, false);
          mine[path] = content;
          replaced++;
        } else kept++;
      }
      save(db);
      return { added, replaced, kept };
    },

    async copyStarterToStudents(classId) {
      const db = load();
      ownClass(db, classId);
      let files = 0;
      let students = 0;
      for (const e of db.enrollments.filter((x) => x.classId === classId && (x.kind || 'student') === 'student')) {
        const mine = (db.files[e.id] ||= {});
        let added = 0;
        for (const [path, content] of Object.entries(db.classFiles?.[classId] || {})) {
          if (!(path in mine)) (mine[path] = content), added++;
        }
        files += added;
        if (added) students++;
      }
      save(db);
      return { files, students };
    },

    // the teacher's own workspace in a class (made on first use, with the starter files)
    // ---- co-teachers ----
    async addCoTeacher(classId, teacherId) {
      const db = load();
      const c = ownClass(db, classId);
      const t = db.users.find((u) => u.id === teacherId);
      if (!isStaff(t) || (me.role !== 'owner' && (t.orgId || null) !== (c.orgId || null))) throw new Error('That person is not a teacher at this school or CCA');
      if (t.id === c.teacherId) throw new Error('They already teach this class');
      db.classTeachers ||= [];
      if (!db.classTeachers.some((x) => x.classId === classId && x.teacherId === teacherId)) db.classTeachers.push({ classId, teacherId });
      save(db);
    },

    async removeCoTeacher(classId, teacherId) {
      const db = load();
      ownClass(db, classId);
      db.classTeachers = (db.classTeachers || []).filter((x) => !(x.classId === classId && x.teacherId === teacherId));
      save(db);
    },

    // teachers who could be added to a class: the class's school/CCA
    async classTeacherChoices(classId) {
      const db = load();
      const c = ownClass(db, classId);
      return db.users
        .filter((u) => isStaff(u) && u.id !== c.teacherId && (me.role === 'owner' || (u.orgId || null) === (c.orgId || null)))
        .map((u) => ({ id: u.id, displayName: u.displayName }))
        .sort((a, b) => a.displayName.localeCompare(b.displayName));
    },

    // ---- schools and CCAs (owners) ----
    async listOrgs() {
      need('owner');
      const db = load();
      return (db.orgs || []).map((o) => ({
        ...o,
        admins: db.users.filter((u) => u.orgId === o.id && u.role === 'admin').map((u) => ({ id: u.id, displayName: u.displayName, email: u.email, status: u.pending ? 'invited' : 'active' })),
        teacherCount: db.users.filter((u) => u.orgId === o.id && u.role === 'teacher').length,
        classCount: db.classes.filter((c) => c.orgId === o.id).length,
      }));
    },

    async createOrg({ name, kind, slug }) {
      need('owner');
      name = String(name || '').trim();
      if (!name || name.length > 120) throw new Error('A name must be 1 to 120 characters');
      const db = load();
      const o = { id: uid(), name, kind: kind === 'cca' ? 'cca' : 'school', slug: checkSlug(db, slug, null), createdAt: new Date().toISOString() };
      (db.orgs ||= []).push(o);
      save(db);
      return { id: o.id };
    },

    async setOrgLogo(orgId, logo) {
      need('admin');
      const db = load();
      const o = (db.orgs || []).find((x) => x.id === orgId);
      if (!o || !(me.role === 'owner' || me.orgId === orgId)) throw new Error("Only this school's admins can change its settings");
      if (logo && (!/^data:image\/(png|jpeg|webp|svg\+xml);base64,/.test(logo) || logo.length > 400000)) throw new Error('Use a PNG, JPG, WebP or SVG picture of about 300 KB or less');
      o.logo = logo || null;
      save(db);
    },

    // 🎨 themes
    async siteTheme() {
      const t = load().siteTheme || {};
      return { theme: t.theme || 'off', orgs: t.orgs || [] };
    },
    async setSiteTheme(theme, orgs = []) {
      need('owner');
      if (!THEME_IDS.includes(theme)) throw new Error('Unknown theme');
      const db = load();
      db.siteTheme = { theme, orgs: orgs.filter((id) => (db.orgs || []).some((o) => o.id === id)) };
      save(db);
      return db.siteTheme;
    },
    async setOrgTheme(orgId, theme) {
      need('admin');
      if (!(me.role === 'owner' || me.orgId === orgId)) throw new Error("Only this school's admins can change its theme");
      if (!['', 'site', ...THEME_IDS].includes(theme)) throw new Error('Unknown theme');
      const db = load();
      const o = (db.orgs || []).find((x) => x.id === orgId);
      if (!o) throw new Error('School or CCA not found');
      o.theme = theme === 'site' ? '' : theme;
      save(db);
    },
    // 🔄 new school year: students of one class into another
    async moveStudents(from, to) {
      if (from === to) throw new Error('Pick two different classes');
      const db = load();
      const a = db.classes.find((c) => c.id === from);
      const b = db.classes.find((c) => c.id === to);
      if (!a || !b || !((teaches(a, db) && teaches(b, db)) || (adminOf(a.orgId) && adminOf(b.orgId)))) throw new Error('Class not found');
      let n = 0;
      for (const e of db.enrollments.filter((x) => x.classId === from && (x.kind || 'student') === 'student')) {
        if (db.enrollments.some((x) => x.classId === to && x.studentId === e.studentId)) continue;
        const ws = { id: uid(), classId: to, studentId: e.studentId };
        db.enrollments.push(ws);
        db.files[ws.id] = { ...(db.classFiles?.[to] || {}) };
        n++;
      }
      save(db);
      return n;
    },

    // 🧑‍🤝‍🧑 departments
    async orgDepartments(orgId) {
      need('teacher');
      const db = load();
      const name = (id) => db.users.find((u) => u.id === id)?.displayName || '';
      return (db.departments || [])
        .filter((d) => d.orgId === orgId && (adminOf(orgId) || d.members.some((m) => m.id === me.id)))
        .map((d) => ({ id: d.id, name: d.name, members: d.members.map((m) => ({ id: m.id, name: name(m.id), head: !!m.head })) }))
        .sort((a, b) => a.name.localeCompare(b.name));
    },
    async saveDepartment(orgId, id, name, members = [], heads = []) {
      if (!adminOf(orgId)) throw new Error("Only the school's admins can change departments");
      name = String(name || '').trim();
      if (!name || name.length > 80) throw new Error('Give the department a name of up to 80 characters');
      const db = load();
      db.departments ||= [];
      let d = id && db.departments.find((x) => x.id === id && x.orgId === orgId);
      if (id && !d) throw new Error('Department not found');
      if (!d) db.departments.push((d = { id: uid(), orgId, links: [] }));
      d.name = name;
      d.members = members.filter((m) => db.users.some((u) => u.id === m && isStaff(u) && (u.orgId || null) === orgId)).map((m) => ({ id: m, head: heads.includes(m) }));
      save(db);
      return d.id;
    },
    async deleteDepartment(id) {
      const db = load();
      const d = (db.departments || []).find((x) => x.id === id);
      if (!d || !adminOf(d.orgId)) throw new Error('Department not found');
      db.departments = db.departments.filter((x) => x.id !== id);
      save(db);
    },
    async departmentPage(id) {
      need('teacher');
      const db = load();
      const d = (db.departments || []).find((x) => x.id === id);
      if (!d || !(adminOf(d.orgId) || d.members.some((m) => m.id === me.id))) throw new Error('Department not found');
      const name = (uid2) => db.users.find((u) => u.id === uid2)?.displayName || '';
      const ids = new Set(d.members.map((m) => m.id));
      const week = new Date(Date.now() - 7 * 86400000).toISOString();
      return {
        id: d.id, name: d.name,
        members: d.members.map((m) => ({ id: m.id, name: name(m.id), head: !!m.head })),
        classes: db.classes.filter((c) => ids.has(c.teacherId) && !c.archivedAt).map((c) => {
          const subs = (db.submissions || []).filter((x) => x.classId === c.id);
          return { id: c.id, name: c.name, teacherName: name(c.teacherId), students: db.enrollments.filter((e) => e.classId === c.id && (e.kind || 'student') === 'student').length, handIns7: subs.filter((x) => x.turnedInAt > week).length, toMark: subs.filter((x) => x.status === 'turned_in').length };
        }),
        links: (d.links || []).map((l) => ({ ...l, by: name(l.addedBy), mine: l.addedBy === me.id })),
      };
    },
    async addDepartmentLink(id, title, url) {
      const db = load();
      const d = (db.departments || []).find((x) => x.id === id);
      if (!d || !(adminOf(d.orgId) || d.members.some((m) => m.id === me?.id))) throw new Error('Department not found');
      title = String(title || '').trim();
      if (!title || title.length > 120) throw new Error('Give the link a title');
      if (!/^https?:\/\//.test(url || '') || url.length > 1000) throw new Error('Links start with https://');
      (d.links ||= []).unshift({ id: uid(), title, url: url.trim(), addedBy: me.id, at: new Date().toISOString() });
      save(db);
    },
    async deleteDepartmentLink(linkId) {
      const db = load();
      const d = (db.departments || []).find((x) => (x.links || []).some((l) => l.id === linkId));
      const l = d?.links.find((x) => x.id === linkId);
      if (!l || !(l.addedBy === me?.id || adminOf(d.orgId) || d.members.some((m) => m.id === me?.id && m.head))) throw new Error('Link not found');
      d.links = d.links.filter((x) => x.id !== linkId);
      save(db);
    },

    // 📣 staff notices
    async postStaffNotice(orgId, title, body, pinned = false) {
      if (!adminOf(orgId)) throw new Error("Only the school's admins can post staff notices");
      title = String(title || '').trim();
      if (!title || title.length > 120) throw new Error('Give the notice a title of up to 120 characters');
      if (String(body || '').length > 4000) throw new Error('A notice can be up to 4000 characters');
      const db = load();
      const id = uid();
      (db.staffNotices ||= []).push({ id, orgId, authorId: me.id, title, body: String(body || ''), pinned: !!pinned, createdAt: new Date().toISOString(), reads: { [me.id]: new Date().toISOString() } });
      save(db);
      return id;
    },
    async deleteStaffNotice(id) {
      const db = load();
      const n = (db.staffNotices || []).find((x) => x.id === id);
      if (!n || !adminOf(n.orgId)) throw new Error('Notice not found');
      db.staffNotices = db.staffNotices.filter((x) => x.id !== id);
      save(db);
    },
    async myStaffNotices(orgId = null) {
      if (!me || !isStaff(me)) return [];
      const db = load();
      const org = orgId || me.orgId;
      if (!org || !(org === me.orgId || adminOf(org))) return [];
      const staff = db.users.filter((u) => u.orgId === org && ['teacher', 'admin'].includes(u.role)).length;
      return (db.staffNotices || [])
        .filter((n) => n.orgId === org)
        .sort((a, b) => b.pinned - a.pinned || (b.createdAt > a.createdAt ? 1 : -1))
        .slice(0, 40)
        .map((n) => ({ id: n.id, title: n.title, body: n.body, pinned: n.pinned, createdAt: n.createdAt, author: db.users.find((u) => u.id === n.authorId)?.displayName || '', read: !!n.reads[me.id], readCount: adminOf(org) ? db.users.filter((u) => u.orgId === org && ['teacher', 'admin'].includes(u.role) && n.reads[u.id]).length : null, staffCount: adminOf(org) ? staff : null }));
    },
    async markNoticeRead(id) {
      const db = load();
      const n = (db.staffNotices || []).find((x) => x.id === id && x.orgId === me?.orgId);
      if (!n) throw new Error('Notice not found');
      n.reads[me.id] ||= new Date().toISOString();
      save(db);
    },
    async noticeReaders(id) {
      const db = load();
      const n = (db.staffNotices || []).find((x) => x.id === id);
      if (!n || !adminOf(n.orgId)) throw new Error('Notice not found');
      return db.users.filter((u) => u.orgId === n.orgId && ['teacher', 'admin'].includes(u.role)).map((u) => ({ name: u.displayName, readAt: n.reads[u.id] || null })).sort((a, b) => !!a.readAt - !!b.readAt || a.name.localeCompare(b.name));
    },

    // 🔐 sign-in activity
    async noteFailedSignIn() {},
    async signInActivity(orgId) {
      if (!adminOf(orgId)) throw new Error("Only the school's admins can see this");
      const db = load();
      const week = localDay(new Date(Date.now() - 6 * 86400000));
      const month = new Date(Date.now() - 30 * 86400000).toISOString();
      const inOrg = new Set(db.enrollments.filter((e) => db.classes.find((c) => c.id === e.classId && c.orgId === orgId && !c.archivedAt)).map((e) => e.studentId));
      return db.users
        .filter((u) => u.orgId === orgId || inOrg.has(u.id))
        .map((u) => {
          const failed7 = (db.failedSignIns || []).filter((f) => f.userId === u.id && f.day >= week).reduce((n, f) => n + f.count, 0);
          const flag = failed7 >= 5 ? 'Many wrong passwords this week' : !u.lastSignIn ? 'Never signed in' : null;
          return { id: u.id, name: u.displayName, role: u.role, email: u.email, lastSignIn: u.lastSignIn || null, mustChange: !!u.mustChangePassword, failed7, signIns30: (u.signIns || []).filter((t) => t > month).length, ...(flag ? { flag } : {}) };
        })
        .sort((a, b) => !a.flag - !b.flag || a.name.localeCompare(b.name));
    },
    async requirePasswordChange(userId) {
      const db = load();
      const u = db.users.find((x) => x.id === userId);
      const orgs = new Set([u?.orgId, ...db.enrollments.filter((e) => e.studentId === userId).map((e) => db.classes.find((c) => c.id === e.classId)?.orgId)].filter(Boolean));
      if (!u || u.role === 'owner' || ![...orgs].some((o) => adminOf(o))) throw new Error('Person not found');
      u.mustChangePassword = true;
      save(db);
    },

    // 📦 storage use
    async orgStorage(orgId) {
      if (!adminOf(orgId)) throw new Error("Only the school's admins can see this");
      const db = load();
      const size = (x) => new Blob([typeof x === 'string' ? x : JSON.stringify(x || '')]).size;
      const classes = db.classes.filter((c) => c.orgId === orgId);
      const biggest = [];
      const out = classes.map((c) => {
        const ws = db.enrollments.filter((e) => e.classId === c.id);
        let files = 0;
        for (const e of ws)
          for (const [path, content] of Object.entries(db.files?.[e.id] || {})) {
            const n = size(content);
            files += n;
            if ((e.kind || 'student') === 'student') biggest.push({ workspaceId: e.id, path, size: n, className: c.name, owner: db.users.find((u) => u.id === e.studentId)?.displayName || '', updatedAt: null });
          }
        return { id: c.id, name: c.name, teacherName: db.users.find((u) => u.id === c.teacherId)?.displayName || '', archivedAt: c.archivedAt || null, files, starter: size(db.classFiles?.[c.id] || ''), handIns: (db.submissions || []).filter((x) => x.classId === c.id).reduce((n, x) => n + size(x.files || []), 0), history: 0 };
      });
      return { classes: out, biggest: biggest.sort((a, b) => b.size - a.size).slice(0, 30) };
    },
    async adminDeleteFile(workspaceId, path) {
      const db = load();
      const e = db.enrollments.find((x) => x.id === workspaceId);
      const c = e && db.classes.find((x) => x.id === e.classId);
      if (!c || !adminOf(c.orgId)) throw new Error('File not found');
      if (db.files?.[workspaceId]) delete db.files[workspaceId][path];
      save(db);
    },

    // 🗂 rubric bank
    async rubricBank() {
      need('teacher');
      const db = load();
      return (db.rubricBank || [])
        .filter((r) => r.ownerId === me.id || (r.shared && r.orgId && r.orgId === me.orgId))
        .map((r) => ({ id: r.id, name: r.name, rubric: r.rubric, shared: r.shared, mine: r.ownerId === me.id, ownerName: db.users.find((u) => u.id === r.ownerId)?.displayName || '' }))
        .sort((a, b) => b.mine - a.mine || a.name.localeCompare(b.name));
    },
    async saveRubric(name, rubric, shared = false, id = null) {
      need('teacher');
      name = String(name || '').trim();
      if (!name || name.length > 80) throw new Error('Give the rubric a name of up to 80 characters');
      const clean = (rubric || []).filter((r) => String(r.text || '').trim()).map((r) => ({ id: r.id || uid(), text: String(r.text).slice(0, 300), points: Math.max(0, Math.min(1000, Number(r.points) || 0)) }));
      if (!clean.length || clean.length > 20) throw new Error('A rubric has 1 to 20 criteria');
      const db = load();
      db.rubricBank ||= [];
      if (id) {
        const r = db.rubricBank.find((x) => x.id === id && x.ownerId === me.id);
        if (!r) throw new Error('Rubric not found');
        Object.assign(r, { name, rubric: clean, shared: !!shared });
      } else {
        if (db.rubricBank.filter((x) => x.ownerId === me.id).length >= 100) throw new Error('You have 100 saved rubrics: delete one first');
        db.rubricBank.push({ id: (id = uid()), ownerId: me.id, orgId: me.orgId || null, name, rubric: clean, shared: !!shared });
      }
      save(db);
      return id;
    },
    async deleteRubric(id) {
      need('teacher');
      const db = load();
      db.rubricBank = (db.rubricBank || []).filter((x) => !(x.id === id && x.ownerId === me.id));
      save(db);
    },

    // ⏳ ask for more time
    async requestExtension(assignmentId, days, reason) {
      need('student');
      const db = load();
      const a = (db.assignments || []).find((x) => x.id === assignmentId && isOpen(x, me.id));
      if (!a || !db.enrollments.some((e) => e.classId === a.classId && e.studentId === me.id && (e.kind || 'student') === 'student')) throw new Error('Assignment not found');
      if (!a.dueAt) throw new Error('This work has no due date');
      days = Number(days);
      if (!(days >= 1 && days <= 30)) throw new Error('Ask for 1 to 30 days');
      reason = String(reason || '').trim();
      if (reason.length < 3 || reason.length > 300) throw new Error('Say why in a few words (up to 300 characters)');
      if ((db.submissions || []).some((x) => x.assignmentId === assignmentId && x.studentId === me.id && x.status === 'returned')) throw new Error('This work has already been marked');
      db.extensions ||= [];
      let r = db.extensions.find((x) => x.assignmentId === assignmentId && x.studentId === me.id);
      if (r?.status === 'pending') throw new Error('You have already asked: wait for your teacher to answer');
      if (!r) db.extensions.push((r = { id: uid(), assignmentId, classId: a.classId, studentId: me.id }));
      Object.assign(r, { days, reason, status: 'pending', reply: '', createdAt: new Date().toISOString(), decidedAt: null });
      save(db);
      return this.myExtension(assignmentId);
    },
    async myExtension(assignmentId) {
      need();
      const db = load();
      const r = (db.extensions || []).find((x) => x.assignmentId === assignmentId && x.studentId === me.id);
      if (!r) return null;
      const extendedTo = (db.submissions || []).find((x) => x.assignmentId === assignmentId && x.studentId === me.id)?.extendedTo || null;
      return { days: r.days, reason: r.reason, status: r.status, reply: r.reply, createdAt: r.createdAt, decidedAt: r.decidedAt, extendedTo };
    },
    async classExtensions(classId) {
      const db = load();
      ownClass(db, classId);
      const month = new Date(Date.now() - 30 * 86400000).toISOString();
      return (db.extensions || [])
        .filter((r) => r.classId === classId && (r.status === 'pending' || r.decidedAt > month))
        .map((r) => {
          const a = db.assignments.find((x) => x.id === r.assignmentId);
          return { ...r, title: a?.title || '', dueAt: a?.dueAt || null, studentName: db.users.find((u) => u.id === r.studentId)?.displayName || '', extendedTo: (db.submissions || []).find((x) => x.assignmentId === r.assignmentId && x.studentId === r.studentId)?.extendedTo || null };
        })
        .sort((a, b) => (a.status !== 'pending') - (b.status !== 'pending') || (b.createdAt > a.createdAt ? 1 : -1));
    },
    async decideExtension(id, approve, days = null, reply = '') {
      const db = load();
      const r = (db.extensions || []).find((x) => x.id === id);
      if (!r) throw new Error('Request not found');
      ownClass(db, r.classId);
      const d = Number(days ?? r.days);
      if (approve && !(d >= 1 && d <= 60)) throw new Error('Give 1 to 60 days');
      Object.assign(r, { status: approve ? 'approved' : 'declined', reply: String(reply || '').slice(0, 300), days: approve ? d : r.days, decidedAt: new Date().toISOString() });
      if (approve) {
        const a = db.assignments.find((x) => x.id === r.assignmentId);
        const from = Math.max(new Date(a.dueAt).getTime(), Date.now());
        db.submissions ||= [];
        let sub = db.submissions.find((x) => x.assignmentId === r.assignmentId && x.studentId === r.studentId);
        if (!sub) db.submissions.push((sub = blankSubmission(a, r.studentId)));
        sub.extendedTo = new Date(from + d * 86400000).toISOString();
      }
      save(db);
    },

    // 📊 question analysis
    async quizAnswers(assignmentId) {
      const db = load();
      const a = (db.assignments || []).find((x) => x.id === assignmentId);
      if (!a) throw new Error('Assignment not found');
      ownClass(db, a.classId);
      return (db.submissions || []).filter((x) => x.assignmentId === assignmentId && ['turned_in', 'returned'].includes(x.status)).map((x) => ({ studentId: x.studentId, answers: (({ __self, ...rest }) => rest)(x.answers || {}) }));
    },

    // 🧾 second marking
    async setSecondMarkSample(assignmentId, students) {
      const db = load();
      const a = (db.assignments || []).find((x) => x.id === assignmentId);
      if (!a) throw new Error('Assignment not found');
      ownClass(db, a.classId);
      if (students.length > 40) throw new Error('Pick up to 40 pieces of work');
      const inClass = new Set(db.enrollments.filter((e) => e.classId === a.classId && (e.kind || 'student') === 'student').map((e) => e.studentId));
      a.settings = { ...(a.settings || {}), secondMark: { sample: [...new Set(students)].filter((x) => inClass.has(x)), by: me.id, at: new Date().toISOString() } };
      save(db);
    },
    async saveSecondMark(assignmentId, studentId, score, rubricScores = {}, note = '') {
      const db = load();
      const a = (db.assignments || []).find((x) => x.id === assignmentId);
      if (!a) throw new Error('Assignment not found');
      ownClass(db, a.classId);
      if (!(a.settings?.secondMark?.sample || []).includes(studentId)) throw new Error('That work is not in the sample');
      db.secondMarks ||= [];
      let m = db.secondMarks.find((x) => x.assignmentId === assignmentId && x.studentId === studentId && x.markerId === me.id);
      if (!m) db.secondMarks.push((m = { assignmentId, studentId, markerId: me.id }));
      Object.assign(m, { score: score == null || score === '' ? null : Number(score), rubricScores: rubricScores || {}, note: String(note || '').slice(0, 1000), at: new Date().toISOString() });
      save(db);
    },
    async secondMarks(assignmentId) {
      const db = load();
      const a = (db.assignments || []).find((x) => x.id === assignmentId);
      if (!a) throw new Error('Assignment not found');
      ownClass(db, a.classId);
      return (db.secondMarks || []).filter((x) => x.assignmentId === assignmentId).map((x) => ({ ...x, markerName: db.users.find((u) => u.id === x.markerId)?.displayName || '' }));
    },

    // 📝 lesson log
    async saveLessonLog(classId, title, note, data) {
      const db = load();
      ownClass(db, classId);
      title = String(title || '').trim();
      if (!title || title.length > 120) throw new Error('Give the lesson a title of up to 120 characters');
      if (JSON.stringify(data || {}).length > 60000) throw new Error('This lesson log is too big');
      db.lessonLogs ||= [];
      const id = uid();
      db.lessonLogs.push({ id, classId, by: me.displayName, title, note: String(note || '').slice(0, 4000), data: data || {}, createdAt: new Date().toISOString() });
      save(db);
      return id;
    },
    async lessonLogs(classId) {
      const db = load();
      ownClass(db, classId);
      return (db.lessonLogs || []).filter((x) => x.classId === classId).sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
    },
    async deleteLessonLog(id) {
      const db = load();
      const l = (db.lessonLogs || []).find((x) => x.id === id);
      if (!l) throw new Error('Lesson log not found');
      ownClass(db, l.classId);
      db.lessonLogs = db.lessonLogs.filter((x) => x.id !== id);
      save(db);
    },

    // 📇 Pokémon card Pokédex: each person's own cards
    async pokedexCards() {
      need();
      return (load().pokedex || []).filter((x) => x.userId === me.id).map(({ userId, ...c }) => c).sort((a, b) => String(b.addedAt).localeCompare(String(a.addedAt)));
    },
    async pokedexSave(c) {
      need();
      const db = load();
      db.pokedex ||= [];
      const at = db.pokedex.findIndex((x) => x.userId === me.id && x.key === c.key);
      if (!(c.qty > 0)) {
        if (at >= 0) db.pokedex.splice(at, 1);
      } else if (at >= 0) db.pokedex[at] = { ...db.pokedex[at], ...c, userId: me.id };
      else {
        if (db.pokedex.filter((x) => x.userId === me.id).length >= 5000) throw new Error('Your collection has 5000 different cards, the most it can hold');
        db.pokedex.push({ ...c, userId: me.id, addedAt: c.addedAt || new Date().toISOString() });
      }
      save(db);
    },
    // 🧷 my snippets
    async mySnippets() {
      need();
      return (load().mySnippets || []).filter((x) => x.userId === me.id).map(({ id, name, lang, code }) => ({ id, name, lang, code }));
    },
    async saveMySnippet(name, lang, code) {
      need();
      name = String(name || '').trim();
      if (!name || name.length > 60) throw new Error('Give the snippet a name of up to 60 characters');
      if (!['python', 'javascript', 'html', 'css'].includes(lang)) throw new Error('Snippets work in Python, JavaScript, HTML and CSS');
      if (!code || code.length > 4000) throw new Error('A snippet can be up to 4000 characters');
      const db = load();
      db.mySnippets ||= [];
      if (db.mySnippets.filter((x) => x.userId === me.id).length >= 60) throw new Error('You have 60 snippets: delete one to save another');
      const id = crypto.randomUUID();
      db.mySnippets.push({ id, userId: me.id, name, lang, code });
      save(db);
      return id;
    },
    async deleteMySnippet(id) {
      need();
      const db = load();
      db.mySnippets = (db.mySnippets || []).filter((x) => !(x.id === id && x.userId === me.id));
      save(db);
    },
    async siteEvents() {
      need('owner');
      return load().siteEvents || [];
    },
    async remoteTestCodes() {
      need('owner');
      return load().remoteTests || [];
    },
    async setRemoteTestCodes(codes) {
      need('owner');
      const db = load();
      const seen = new Set();
      db.remoteTests = (Array.isArray(codes) ? codes : [])
        .map((c) => ({ code: String(c?.code || '').toUpperCase(), label: String(c?.label || '').slice(0, 60) }))
        .filter((c) => /^[A-Z0-9]{8}$/.test(c.code) && !seen.has(c.code) && seen.add(c.code))
        .slice(0, 50)
        .sort((x, y) => x.code.localeCompare(y.code));
      save(db);
      return db.remoteTests;
    },
    async setSiteEvents(events) {
      need('owner');
      const db = load();
      db.siteEvents = cleanEvents(events);
      save(db);
      return db.siteEvents;
    },
    async orgEvents(orgId) {
      need('admin');
      if (!(me.role === 'owner' || me.orgId === orgId)) throw new Error("Only this school's admins can see its events");
      return (load().orgs || []).find((x) => x.id === orgId)?.events || [];
    },
    async setOrgEvents(orgId, events) {
      need('admin');
      if (!(me.role === 'owner' || me.orgId === orgId)) throw new Error("Only this school's admins can change its events");
      const db = load();
      const o = (db.orgs || []).find((x) => x.id === orgId);
      if (!o) throw new Error('School or CCA not found');
      o.events = cleanEvents(events);
      save(db);
      return o.events;
    },
    async orgTheme(orgId) {
      return (load().orgs || []).find((x) => x.id === orgId)?.theme || '';
    },
    async myTheme(orgId = null) {
      const db = load();
      const site = db.siteTheme || {};
      let org = orgId;
      if (!org && me) {
        const u = db.users.find((x) => x.id === me.id);
        org = u?.orgId || db.enrollments.filter((e) => e.studentId === me.id).map((e) => db.classes.find((c) => c.id === e.classId)?.orgId).find(Boolean) || null;
      }
      if (org) {
        const ev = eventToday((db.orgs || []).find((x) => x.id === org)?.events);
        if (ev) return ev;
        const own = (db.orgs || []).find((x) => x.id === org)?.theme;
        if (own) return own;
        if (!(site.orgs || []).includes(org)) return 'off';
      }
      return eventToday(db.siteEvents) || site.theme || 'off';
    },

    async getOrg(id) {
      need('teacher');
      const o = (load().orgs || []).find((x) => x.id === id);
      if (!o || !(me.role === 'owner' || me.orgId === id)) throw new Error('School or CCA not found');
      return { id: o.id, name: o.name, kind: o.kind, slug: o.slug || null, features: o.features || {}, logo: o.logo || null, safety: o.safety || {}, color: o.color || null, calendar: o.calendar || {}, print: o.print || {} };
    },

    async setOrgPrint(orgId, print) {
      need('admin');
      const db = load();
      const o = (db.orgs || []).find((x) => x.id === orgId);
      if (!o || !(me.role === 'owner' || me.orgId === orgId)) throw new Error("Only this school's admins can change its settings");
      const t = (v, n) => String(v || '').trim().slice(0, n) || undefined;
      o.print = JSON.parse(JSON.stringify({ address: t(print.address, 300), phone: t(print.phone, 60), email: t(print.email, 120), principalTitle: t(print.principalTitle, 80), principalName: t(print.principalName, 120), dpoName: t(print.dpoName, 120), dpoContact: t(print.dpoContact, 160), dbRegion: t(print.dbRegion, 80), beDates: print.beDates ? true : undefined }));
      save(db);
    },

    async setExtraTime(classId, studentId, pct) {
      const db = load();
      ownClass(db, classId);
      const e = db.enrollments.find((x) => x.classId === classId && x.studentId === studentId && (x.kind || 'student') === 'student');
      if (!e) throw new Error('Student not found in this class');
      e.extraTime = Math.min(200, Math.max(0, Math.round(Number(pct) || 0)));
      save(db);
    },

    // ---- test mode: when a student's page was hidden ----
    async logFocus(classId, leftAt, seconds) {
      const db = load();
      const c = db.classes.find((x) => x.id === classId);
      if (!c?.testMode && !(db.classState?.[classId]?.testMode)) return;
      if (!db.enrollments.some((e) => e.classId === classId && e.studentId === me?.id)) return;
      (db.focusEvents ||= []).push({ classId, studentId: me.id, leftAt, seconds: Math.max(1, Math.round(seconds)) });
      save(db);
    },
    async focusLog(classId, hours = 12) {
      const db = load();
      ownClass(db, classId);
      const from = new Date(Date.now() - hours * 3600000).toISOString();
      return (db.focusEvents || []).filter((f) => f.classId === classId && f.leftAt > from).map((f) => ({ ...f, name: db.users.find((u) => u.id === f.studentId)?.displayName || '' })).sort((a, b) => (a.leftAt < b.leftAt ? 1 : -1));
    },

    // ---- 🙋 peer helpers (an offer lasts 3 hours) ----
    async listHelpers(classId) {
      const db = load();
      if (!db.enrollments.some((e) => e.classId === classId && e.studentId === me?.id) && !db.classes.some((c) => c.id === classId && teaches(c, db))) return [];
      const from = new Date(Date.now() - 3 * 3600000).toISOString();
      return (db.helpers || []).filter((x) => x.classId === classId && x.since > from).map((x) => ({ ...x, name: db.users.find((u) => u.id === x.studentId)?.displayName || '' }));
    },
    async setHelper(classId, topic) {
      const db = load();
      if (!db.enrollments.some((e) => e.classId === classId && e.studentId === me?.id && (e.kind || 'student') === 'student')) throw new Error('Only students in this class can offer help');
      db.helpers = (db.helpers || []).filter((x) => !(x.classId === classId && x.studentId === me.id));
      if (topic != null) db.helpers.push({ classId, studentId: me.id, topic: String(topic).trim().slice(0, 60), since: new Date().toISOString() });
      save(db);
    },

    // ---- 🔥 common errors right now ----
    async logError(classId, kind) {
      if (!/^[A-Za-z]{1,40}$/.test(kind || '')) return;
      const db = load();
      if (!db.enrollments.some((e) => e.classId === classId && e.studentId === me?.id && (e.kind || 'student') === 'student')) return;
      const dayAgo = new Date(Date.now() - 86400000).toISOString();
      db.errorEvents = (db.errorEvents || []).filter((x) => x.at > dayAgo);
      db.errorEvents.push({ classId, studentId: me.id, kind, at: new Date().toISOString() });
      const mine = ((db.errorJournal ||= {})[me.id] ||= {});
      const now = new Date().toISOString();
      mine[kind] = mine[kind] ? { ...mine[kind], n: mine[kind].n + 1, lastAt: now } : { n: 1, firstAt: now, lastAt: now, note: '' };
      save(db);
    },
    // 📓 my error journal (private to the student)
    // 🔐 escape rooms and 🐛 bug bounties (the same rules as schema.sql)
    async classPuzzles(classId) {
      need();
      const db = load();
      const c = db.classes.find((x) => x.id === classId);
      const teacher = c && teaches(c, db);
      if (!teacher && !db.enrollments.some((e) => e.classId === classId && e.studentId === me.id)) throw new Error('Not your class');
      return (db.puzzles || [])
        .filter((x) => x.classId === classId && (teacher || x.published))
        .map((x) => {
          const pp = (db.puzzleProgress || []).find((q) => q.puzzleId === x.id && q.studentId === me.id);
          const body = teacher || x.kind === 'bugs' ? x.body : { ...x.body, clues: (x.body.clues || []).slice(0, (pp?.solved || 0) + 1) };
          return { id: x.id, kind: x.kind, title: x.title, published: x.published, createdAt: x.createdAt, total: x.key.length, body, key: teacher ? x.key : null, mine: pp ? { solved: pp.solved, finishedAt: pp.finishedAt, finds: pp.finds.map(({ why, ...f }) => f) } : null };
        })
        .reverse();
    },
    async savePuzzle(classId, p) {
      need();
      const db = load();
      const c = db.classes.find((x) => x.id === classId);
      if (!c || !teaches(c, db)) throw new Error("Only the class's teachers can do that");
      if (!Array.isArray(p.key) || p.key.length < 1 || p.key.length > 30) throw new Error('Add 1 to 30 puzzles or bugs');
      const list = (db.puzzles ||= []);
      let x = p.id && list.find((y) => y.id === p.id && y.classId === classId);
      if (p.id && !x) throw new Error('Not found');
      if (!x) list.push((x = { id: crypto.randomUUID(), classId, createdAt: new Date().toISOString() }));
      Object.assign(x, { kind: p.kind, title: String(p.title).trim(), body: p.body || {}, key: p.key, published: !!p.published });
      save(db);
      return x.id;
    },
    async deletePuzzle(id) {
      need();
      const db = load();
      const x = (db.puzzles || []).find((y) => y.id === id);
      if (!x || !teaches(db.classes.find((c) => c.id === x.classId), db)) throw new Error("Only the class's teachers can do that");
      db.puzzles = db.puzzles.filter((y) => y.id !== id);
      db.puzzleProgress = (db.puzzleProgress || []).filter((q) => q.puzzleId !== id);
      save(db);
    },
    async puzzleTry(id, answer) {
      need();
      const db = load();
      const x = (db.puzzles || []).find((y) => y.id === id && y.published && y.kind === 'escape');
      if (!x || !db.enrollments.some((e) => e.classId === x.classId && e.studentId === me.id && (e.kind || 'student') === 'student')) throw new Error('Not found');
      const list = (db.puzzleProgress ||= []);
      let pp = list.find((q) => q.puzzleId === id && q.studentId === me.id);
      if (!pp) list.push((pp = { puzzleId: id, studentId: me.id, solved: 0, tries: 0, finds: [], finishedAt: null }));
      if (pp.solved >= x.key.length) return { ok: true, solved: pp.solved, done: true };
      if (pp.tries >= 300) throw new Error("That's a lot of guesses. Ask your teacher for a hint.");
      const norm = (t) => String(t ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
      const right = x.key[pp.solved];
      const ok = (Array.isArray(right) ? right : [right]).some((a) => norm(a) === norm(answer));
      pp.tries++;
      if (ok) pp.solved++;
      if (ok && pp.solved >= x.key.length) pp.finishedAt = new Date().toISOString();
      pp.updatedAt = new Date().toISOString();
      save(db);
      return { ok, solved: pp.solved, done: ok && pp.solved >= x.key.length };
    },
    async reportBug(id, line, why) {
      need();
      const db = load();
      const x = (db.puzzles || []).find((y) => y.id === id && y.published && y.kind === 'bugs');
      if (!x || !db.enrollments.some((e) => e.classId === x.classId && e.studentId === me.id && (e.kind || 'student') === 'student')) throw new Error('Not found');
      if (String(why || '').trim().length < 3) throw new Error('Say what is wrong with the line');
      const list = (db.puzzleProgress ||= []);
      let pp = list.find((q) => q.puzzleId === id && q.studentId === me.id);
      if (!pp) list.push((pp = { puzzleId: id, studentId: me.id, solved: 0, tries: 0, finds: [], finishedAt: null }));
      if (pp.finds.some((f) => f.line === line)) throw new Error(`You already reported line ${line}`);
      if (pp.finds.filter((f) => !f.ok).length >= 10) throw new Error("You've used your 10 wrong guesses. Read the code carefully, then ask your teacher.");
      const ok = x.key.some((b) => Number(b.line) === line);
      pp.finds.push({ line, why: String(why).trim().slice(0, 300), ok, at: new Date().toISOString() });
      if (ok) pp.solved++;
      if (ok && pp.solved >= x.key.length) pp.finishedAt = new Date().toISOString();
      pp.updatedAt = new Date().toISOString();
      save(db);
      return { ok, found: pp.solved, total: x.key.length };
    },
    async puzzleBoard(id) {
      need();
      const db = load();
      const x = (db.puzzles || []).find((y) => y.id === id);
      const c = x && db.classes.find((k) => k.id === x.classId);
      const teacher = c && teaches(c, db);
      if (!x || (!teacher && !db.enrollments.some((e) => e.classId === x.classId && e.studentId === me.id))) throw new Error('Not found');
      return (db.puzzleProgress || [])
        .filter((q) => q.puzzleId === id)
        .sort((a, b) => b.solved - a.solved || String(a.finishedAt || '9').localeCompare(String(b.finishedAt || '9')))
        .map((q) => ({ studentId: q.studentId, name: db.users.find((u) => u.id === q.studentId)?.displayName || '?', solved: q.solved, tries: q.tries, finishedAt: q.finishedAt, finds: teacher ? q.finds : null }));
    },
    async submitRobotRun(classId, run) {
      need();
      const db = load();
      if (!db.enrollments.some((e) => e.classId === classId && e.studentId === me.id && (e.kind || 'student') === 'student')) throw new Error('Only students in this class can post a run');
      const runs = (db.robotRuns ||= []);
      const old = runs.find((r) => r.classId === classId && r.mapKey === run.mapKey && r.studentId === me.id);
      if (old && ((old.passed && !run.passed) || (old.passed === !!run.passed && (old.seconds < run.seconds || (old.seconds === run.seconds && old.hits <= run.hits))))) return false;
      const row = { classId, studentId: me.id, mapKey: run.mapKey, mapName: run.mapName, seconds: Math.round(run.seconds * 100) / 100, hits: run.hits | 0, passed: !!run.passed, code: String(run.code || '').slice(0, 20000), trail: run.trail || [], at: new Date().toISOString() };
      if (old) Object.assign(old, row);
      else runs.push(row);
      save(db);
      return true;
    },
    async robotBoard(classId, mapKey) {
      need();
      const db = load();
      const c = db.classes.find((x) => x.id === classId);
      const teacher = c && teaches(c, db);
      if (!teacher && !db.enrollments.some((e) => e.classId === classId && e.studentId === me.id)) throw new Error('Not your class');
      return (db.robotRuns || [])
        .filter((r) => r.classId === classId && r.mapKey === mapKey)
        .map((r) => ({ studentId: r.studentId, name: db.users.find((u) => u.id === r.studentId)?.displayName || '?', seconds: r.seconds, hits: r.hits, passed: r.passed, at: r.at, trail: r.trail, code: teacher || r.studentId === me.id ? r.code : '' }))
        .sort((a, b) => b.passed - a.passed || a.seconds - b.seconds || a.hits - b.hits);
    },
    async myErrors() {
      need();
      const mine = load().errorJournal?.[me.id] || {};
      return Object.entries(mine)
        .map(([kind, x]) => ({ kind, ...x }))
        .sort((a, b) => b.n - a.n);
    },
    async setErrorNote(kind, note) {
      need();
      const db = load();
      const x = db.errorJournal?.[me.id]?.[kind];
      if (!x) return;
      x.note = String(note || '').slice(0, 500);
      save(db);
    },
    // 🔁 practise a returned quiz: marks each answer without showing the key
    async quizPractice(id, answers) {
      need('student');
      const db = load();
      const a = (db.assignments || []).find((x) => x.id === id);
      if (!a || !(db.submissions || []).some((s) => s.assignmentId === id && s.studentId === me.id && s.status === 'returned')) throw new Error('You can practise once your teacher has returned this quiz');
      const key = db.keys?.[id] || {};
      const out = {};
      for (const q of a.quiz || []) if (answers && q.id in answers) out[q.id] = { got: scoreQuestion(q, answers[q.id], key[q.id], me.id), max: Number(q.points ?? 1) };
      return out;
    },
    async classErrors(classId, minutes = 20) {
      const db = load();
      ownClass(db, classId);
      const from = new Date(Date.now() - minutes * 60000).toISOString();
      const groups = {};
      for (const x of db.errorEvents || []) {
        if (x.classId !== classId || x.at <= from) continue;
        const g = (groups[x.kind] ||= { kind: x.kind, n: 0, ids: new Set() });
        g.n++;
        g.ids.add(x.studentId);
      }
      return Object.values(groups)
        .sort((a, b) => b.ids.size - a.ids.size || b.n - a.n)
        .map((g) => ({ kind: g.kind, n: g.n, students: [...g.ids].map((id) => db.users.find((u) => u.id === id)?.displayName || '') }));
    },

    // ---- equipment loans ----
    async listLoans(classId) {
      const db = load();
      ownClass(db, classId);
      return (db.loans || []).filter((l) => l.classId === classId).sort((a, b) => (a.outAt < b.outAt ? 1 : -1));
    },
    async addLoan(classId, { studentId = null, item, note = '', dueAt = null }) {
      const db = load();
      ownClass(db, classId);
      if (!String(item || '').trim()) throw new Error('Say what is lent');
      const l = { id: uid(), classId, studentId, item: String(item).trim().slice(0, 120), note: String(note).slice(0, 300), outAt: new Date().toISOString(), dueAt, backAt: null };
      (db.loans ||= []).push(l);
      save(db);
      return l;
    },
    async returnLoan(id, back = true) {
      const db = load();
      const l = (db.loans || []).find((x) => x.id === id);
      if (!l) throw new Error('Loan not found');
      ownClass(db, l.classId);
      l.backAt = back ? new Date().toISOString() : null;
      save(db);
    },
    async deleteLoan(id) {
      const db = load();
      const l = (db.loans || []).find((x) => x.id === id);
      if (!l) return;
      ownClass(db, l.classId);
      db.loans = db.loans.filter((x) => x.id !== id);
      save(db);
    },

    // ---- end-of-term surveys ----
    async saveSurvey(classId, { id = null, title, questions, open = true }) {
      const db = load();
      ownClass(db, classId);
      const list = (db.surveys ||= []);
      let sv = id && list.find((x) => x.id === id && x.classId === classId);
      if (!sv) list.push((sv = { id: uid(), classId, createdAt: new Date().toISOString(), answers: {} }));
      Object.assign(sv, { title: String(title).trim().slice(0, 120), questions: structuredClone(questions), open: !!open });
      save(db);
      return sv.id;
    },
    async deleteSurvey(id) {
      const db = load();
      const sv = (db.surveys || []).find((x) => x.id === id);
      if (!sv) throw new Error('Survey not found');
      ownClass(db, sv.classId);
      db.surveys = db.surveys.filter((x) => x.id !== id);
      save(db);
    },
    async classSurveys(classId) {
      const db = load();
      ownClass(db, classId);
      return (db.surveys || []).filter((x) => x.classId === classId).map((sv) => ({ id: sv.id, title: sv.title, questions: sv.questions, open: sv.open, createdAt: sv.createdAt, count: Object.keys(sv.answers).length, answers: Object.values(sv.answers) }));
    },
    async openSurveys(classId) {
      const db = load();
      if (!db.enrollments.some((e) => e.classId === classId && e.studentId === me?.id && (e.kind || 'student') === 'student')) return [];
      return (db.surveys || []).filter((x) => x.classId === classId && x.open).map((sv) => ({ id: sv.id, title: sv.title, questions: sv.questions, answered: !!sv.answers[me.id] }));
    },
    async answerSurvey(id, answers) {
      const db = load();
      const sv = (db.surveys || []).find((x) => x.id === id && x.open);
      if (!sv || !db.enrollments.some((e) => e.classId === sv.classId && e.studentId === me?.id)) throw new Error('This survey is closed');
      sv.answers[me.id] = structuredClone(answers);
      save(db);
    },

    // ---- picture sign-in on a shared device ----
    async deviceSession() {
      return me ? JSON.stringify({ demo: me.id }) : null;
    },
    async resumeSession(s) {
      const id = JSON.parse(s || '{}').demo;
      const u = id && load().users.find((x) => x.id === id);
      if (!u) throw new Error('Sign in with your password once more, then set up your picture sign-in again.');
      sessionStorage.setItem(SESSION_KEY, u.id);
      return (me = publicUser(u));
    },
    watchSession() {},

    // ---- the school library: shared assignments, lessons, questions and comments ----
    async libraryAdd(kind, title, data, tags = []) {
      need('teacher');
      const db = load();
      const id = uid();
      (db.library ||= []).unshift({ id, orgId: me.orgId || null, kind, title: String(title).trim().slice(0, 160), data: structuredClone(data || {}), tags: tags.slice(0, 10), createdBy: me.id, createdAt: new Date().toISOString() });
      save(db);
      return id;
    },

    async libraryList(kind = null) {
      need('teacher');
      const db = load();
      return (db.library || [])
        .filter((l) => (!kind || l.kind === kind) && ((l.orgId && l.orgId === me.orgId) || l.createdBy === me.id || me.role === 'owner'))
        .map((l) => ({ ...structuredClone(l), author: db.users.find((u) => u.id === l.createdBy)?.displayName || '', mine: l.createdBy === me.id }));
    },

    async libraryDelete(id) {
      const db = load();
      const l = (db.library || []).find((x) => x.id === id);
      if (!l || !(l.createdBy === me?.id || (l.orgId && adminOf(l.orgId)) || me?.role === 'owner')) throw new Error('Only the teacher who shared it, or a school admin, can remove it');
      db.library = db.library.filter((x) => x.id !== id);
      save(db);
    },

    // ---- cover (substitute) teacher links ----
    async coverCreate(classId, note = '', hours = 8) {
      const db = load();
      ownClass(db, classId);
      const token = uid().replace(/-/g, '');
      (db.coverLinks ||= []).push({ token, classId, note: String(note).slice(0, 4000), createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + Math.min(48, Math.max(1, hours)) * 3600000).toISOString() });
      save(db);
      return token;
    },

    async coverList(classId) {
      const db = load();
      ownClass(db, classId);
      return (db.coverLinks || []).filter((l) => l.classId === classId && l.expiresAt > new Date().toISOString()).map(({ token, note, expiresAt, createdAt }) => ({ token, note, expiresAt, createdAt }));
    },

    async coverDelete(token) {
      const db = load();
      const l = (db.coverLinks || []).find((x) => x.token === token);
      if (!l) throw new Error('Link not found');
      ownClass(db, l.classId);
      db.coverLinks = db.coverLinks.filter((x) => x.token !== token);
      save(db);
    },

    async coverView(token) {
      const db = load();
      const l = (db.coverLinks || []).find((x) => x.token === token && x.expiresAt > new Date().toISOString());
      const c = l && db.classes.find((x) => x.id === l.classId);
      if (!c) return null;
      const org = (db.orgs || []).find((o) => o.id === c.orgId);
      const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString();
      return {
        className: c.name,
        note: l.note,
        expiresAt: l.expiresAt,
        teacher: db.users.find((u) => u.id === c.teacherId)?.displayName || '',
        school: org?.name || null,
        logo: org?.logo || null,
        students: db.enrollments.filter((e) => e.classId === c.id && (e.kind || 'student') === 'student').map((e) => db.users.find((u) => u.id === e.studentId)?.displayName || '').sort((a, b) => a.localeCompare(b)),
        work: (db.assignments || []).filter((a) => a.classId === c.id && isOpen({ published: a.published !== false, settings: a.settings }) && (!a.dueAt || a.dueAt > weekAgo)).map((a) => ({ title: a.title, kind: a.kind, dueAt: a.dueAt || null })),
      };
    },

    // ---- issued documents (official printouts with a reference number) ----
    async issueDocuments(classId, kind, items) {
      const db = load();
      const c = ownClass(db, classId);
      const reg = (db.issuedDocs ||= []);
      const org = (db.orgs || []).find((o) => o.id === c.orgId);
      for (const it of items.slice(0, 300)) {
        const old = reg.find((d) => d.ref === it.ref);
        if (old) { if (old.classId === classId) old.printedCount++; continue; }
        const enrolled = db.enrollments.some((e) => e.classId === classId && e.studentId === it.studentId);
        const stu = enrolled ? db.users.find((u) => u.id === it.studentId) : null;
        reg.push({ ref: it.ref, classId, orgId: c.orgId || null, studentId: stu?.id || null, kind, title: String(it.title || 'Document').slice(0, 120), studentName: stu?.displayName || '', className: c.name, schoolName: org?.name || '', issuedBy: me.displayName, issuedAt: new Date().toISOString(), printedCount: 1, revoked: false, revokedReason: '' });
      }
      save(db);
      return items.length;
    },

    async verifyDocument(ref) {
      const d = (load().issuedDocs || []).find((x) => x.ref === String(ref || '').trim().toUpperCase());
      if (!d) return null;
      const { ref: r, kind, title, studentName, className, schoolName, issuedAt, revoked, revokedAt = null, revokedReason } = d;
      return { ref: r, kind, title, studentName, className, schoolName, issuedAt, revoked, revokedAt, revokedReason };
    },

    async listIssued({ classId = null, orgId = null } = {}) {
      need('teacher');
      const db = load();
      if (classId) ownClass(db, classId);
      else if (!adminOf(orgId)) throw new Error("Only this school's admins can see its register");
      return (db.issuedDocs || []).filter((d) => (classId ? d.classId === classId : d.orgId === orgId)).sort((a, b) => (a.issuedAt < b.issuedAt ? 1 : -1));
    },

    async revokeDocument(ref, reason = '') {
      const db = load();
      const d = (db.issuedDocs || []).find((x) => x.ref === ref);
      const c = d && db.classes.find((x) => x.id === d.classId);
      if (!d || !(teaches(c, db) || adminOf(d.orgId))) throw new Error('Document not found');
      d.revoked = !d.revoked;
      d.revokedAt = d.revoked ? new Date().toISOString() : null;
      d.revokedReason = d.revoked ? String(reason).slice(0, 300) : '';
      save(db);
    },

    async setOrgFeatures(orgId, features) {
      const db = load();
      const o = (db.orgs || []).find((x) => x.id === orgId);
      if (!o || !adminOf(orgId)) throw new Error("Only this school's admins can change its settings");
      const changed = [...new Set([...Object.keys(o.features || {}), ...Object.keys(features)])].filter((k) => (o.features || {})[k] !== features[k]).map((k) => `${k} ${features[k] === false ? 'off' : 'on'}`);
      o.features = { ...features };
      logAct(db, orgId, 'Changed feature switches', changed.join(', '));
      save(db);
    },

    // ---- safety ----
    async setOrgSafety(orgId, safety) {
      const db = load();
      const o = (db.orgs || []).find((x) => x.id === orgId);
      if (!o || !adminOf(orgId)) throw new Error("Only this school's admins can change its settings");
      const t = /^([01]\d|2[0-3]):[0-5]\d$/;
      if (safety.quiet && !(t.test(safety.quiet.from) && t.test(safety.quiet.to))) throw new Error('Quiet hours need a start and end time like 21:00');
      if ((safety.words || []).length > 300) throw new Error('Up to 300 blocked words');
      o.safety = structuredClone(safety);
      logAct(db, orgId, 'Changed safety settings');
      save(db);
    },

    async reportContent({ classId, kind = 'other', target = null, excerpt = '', reason, note = '' }) {
      need();
      const db = load();
      const c = db.classes.find((x) => x.id === classId);
      if (!c || !(teaches(c, db) || db.enrollments.some((e) => e.classId === classId && e.studentId === me.id))) throw new Error('Class not found');
      if (!featOn(orgOf(db, classId), 'reporting')) throw new Error('Reporting is switched off for this school');
      if (!['site', 'peer', 'hack', 'help', 'other'].includes(kind)) throw new Error('Unknown kind of report');
      if (!['unkind', 'rude', 'unsafe', 'personal', 'copied', 'other'].includes(reason)) throw new Error('Pick a reason');
      let targetUser = null;
      if (kind === 'site') targetUser = (db.sites || []).find((x) => x.slug === target)?.authorId || null;
      if (kind === 'peer') {
        const p = (db.peerReviews || []).find((x) => x.id === target && (x.authorId === me.id || teaches(c, db)));
        if (!p) throw new Error('Review not found');
        targetUser = p.reviewerId;
        excerpt = [p.good, p.better].filter(Boolean).join('\n');
      }
      const r = { id: uid(), classId, orgId: c.orgId || null, reporterId: me.id, kind, target: target ? String(target).slice(0, 200) : null, targetUser, excerpt: String(excerpt || '').slice(0, 1000), reason, note: String(note || '').trim().slice(0, 1000), status: 'open', action: '', handledBy: null, handledAt: null, createdAt: new Date().toISOString() };
      (db.reports ||= []).push(r);
      save(db);
      return r.id;
    },

    async reports({ classId = null, orgId = null, openOnly = true } = {}) {
      need('teacher');
      const db = load();
      if (classId) ownClass(db, classId);
      else if (!adminOf(orgId)) throw new Error("Only the school's admins can see this");
      const name = (id) => db.users.find((u) => u.id === id)?.displayName || null;
      return (db.reports || [])
        .filter((r) => (classId ? r.classId === classId : (r.orgId || null) === (orgId || null)) && (!openOnly || r.status === 'open'))
        .sort((a, b) => (a.status !== 'open') - (b.status !== 'open') || b.createdAt.localeCompare(a.createdAt))
        .map((r) => ({ ...r, className: db.classes.find((c) => c.id === r.classId)?.name || '', targetName: name(r.targetUser), reporterName: name(r.reporterId), handledBy: name(r.handledBy) }));
    },

    async handleReport(id, status, action = '') {
      const db = load();
      const r = (db.reports || []).find((x) => x.id === id);
      const c = r && db.classes.find((x) => x.id === r.classId);
      if (!r || !((c && teaches(c, db)) || adminOf(r.orgId))) throw new Error('Report not found');
      if (!['open', 'resolved', 'dismissed'].includes(status)) throw new Error('Unknown status');
      Object.assign(r, { status, action: String(action || '').trim().slice(0, 1000), handledBy: status === 'open' ? null : me.id, handledAt: status === 'open' ? null : new Date().toISOString() });
      logAct(db, r.orgId, `Safety report: ${{ resolved: 'dealt with', dismissed: 'no action', open: 'opened again' }[status]}`, `${c?.name || ''}${r.action ? `: ${r.action}` : ''}`);
      save(db);
    },

    // ---- school admin ----
    async schoolDashboard(orgId) {
      const db = load();
      if (!adminOf(orgId)) throw new Error("Only the school's admins can see this");
      const week = Date.now() - 7 * 86400000;
      const dayAgo = localDay(new Date(Date.now() - 6 * 86400000));
      return db.classes
        .filter((c) => (c.orgId || null) === (orgId || null))
        .map((c) => {
          const ws = db.enrollments.filter((e) => e.classId === c.id && (e.kind || 'student') === 'student');
          const ids = new Set(ws.map((e) => e.id));
          const att = (db.attendance || []).filter((a) => ids.has(a.workspaceId) && a.day >= dayAgo);
          const subs = (db.submissions || []).filter((x) => x.classId === c.id);
          return {
            id: c.id, name: c.name, teacherName: db.users.find((u) => u.id === c.teacherId)?.displayName || '', archivedAt: c.archivedAt || null, createdAt: c.createdAt,
            students: ws.length,
            active7: new Set(att.map((a) => ws.find((e) => e.id === a.workspaceId)?.studentId)).size,
            minutes7: att.reduce((n, a) => n + (a.minutes || 0), 0),
            handIns7: subs.filter((x) => x.turnedInAt && new Date(x.turnedInAt) >= week).length,
            toMark: subs.filter((x) => x.status === 'turned_in').length,
            oldestToMark: subs.filter((x) => x.status === 'turned_in' && x.turnedInAt).map((x) => x.turnedInAt).sort()[0] || null,
            openHelp: (db.help || []).filter((r) => r.classId === c.id && r.status === 'open').length,
            openReports: (db.reports || []).filter((r) => r.classId === c.id && r.status === 'open').length,
          };
        })
        .sort((a, b) => !!a.archivedAt - !!b.archivedAt || a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
    },

    async schoolAnnounce(orgId, body) {
      const db = load();
      if (!adminOf(orgId)) throw new Error("Only the school's admins can do this");
      body = String(body || '').trim();
      if (!body || body.length > 2000) throw new Error('Write a message of up to 2000 characters');
      const list = db.classes.filter((c) => (c.orgId || null) === (orgId || null) && !c.archivedAt);
      for (const c of list) (db.announcements ||= []).push({ id: uid(), classId: c.id, authorId: me.id, body, createdAt: new Date().toISOString() });
      logAct(db, orgId, 'Sent a message to the whole school', body.slice(0, 300));
      save(db);
      return list.length;
    },

    async setClassesArchived(classIds, archived) {
      const db = load();
      for (const id of classIds) {
        const c = db.classes.find((x) => x.id === id);
        if (!c || !(c.teacherId === me?.id || adminOf(c.orgId))) throw new Error("Only the class's teacher or an admin can archive it");
        c.archivedAt = archived ? c.archivedAt || new Date().toISOString() : null;
        logAct(db, c.orgId, archived ? 'Archived a class (end of term)' : 'Restored a class', c.name);
      }
      save(db);
      return classIds.length;
    },

    async activityLog(orgId, limit = 300) {
      const db = load();
      if (!adminOf(orgId)) throw new Error("Only the school's admins can see this");
      return (db.auditLog || []).filter((l) => (l.orgId || null) === (orgId || null)).slice(0, limit);
    },

    async setOrgLook(orgId, { color = null, calendar = null }) {
      const db = load();
      const o = (db.orgs || []).find((x) => x.id === orgId);
      if (!o || !adminOf(orgId)) throw new Error("Only this school's admins can change its settings");
      if (color && !/^#[0-9a-f]{6}$/i.test(color)) throw new Error('Pick a colour like #2563eb');
      const d = /^\d{4}-\d{2}-\d{2}$/;
      if (calendar && ((calendar.terms || []).some((t) => !d.test(t.start) || !d.test(t.end) || t.start > t.end) || (calendar.holidays || []).some((x) => !d.test(x.date)))) throw new Error('Check the dates: each term needs a start and an end, and each holiday a date');
      if ((o.color || null) !== (color ? color.toLowerCase() : null)) logAct(db, orgId, 'Changed the school colour', color || 'default');
      if (calendar && JSON.stringify(calendar) !== JSON.stringify(o.calendar || {})) logAct(db, orgId, 'Changed term dates and holidays');
      o.color = color ? color.toLowerCase() : null;
      if (calendar) o.calendar = structuredClone(calendar);
      save(db);
    },

    async orgBySlug(slug) {
      const o = (load().orgs || []).find((x) => x.slug && x.slug === String(slug || '').trim().toLowerCase());
      return o ? { id: o.id, name: o.name, kind: o.kind, slug: o.slug, logo: o.logo || null } : null;
    },

    async updateOrg(id, { name, kind, slug }) {
      need('owner');
      const db = load();
      const o = (db.orgs || []).find((x) => x.id === id);
      if (!o) throw new Error('School or CCA not found');
      if (name !== undefined) o.name = String(name).trim().slice(0, 120) || o.name;
      if (kind) o.kind = kind === 'cca' ? 'cca' : 'school';
      if (slug !== undefined) o.slug = checkSlug(db, slug, id);
      save(db);
    },

    async deleteOrg(id) {
      need('owner');
      const db = load();
      if (db.classes.some((c) => c.orgId === id) || db.users.some((u) => u.orgId === id)) throw new Error('Move or remove its teachers and classes first');
      db.orgs = (db.orgs || []).filter((o) => o.id !== id);
      save(db);
    },

    // owners: move a teacher or admin (and their classes) to another school/CCA
    async setUserOrg(userId, orgId) {
      need('owner');
      const db = load();
      const u = db.users.find((x) => x.id === userId && isStaff(x) && x.role !== 'owner');
      if (!u) throw new Error('Teacher account not found');
      if (orgId && !(db.orgs || []).some((o) => o.id === orgId)) throw new Error('School or CCA not found');
      u.orgId = orgId || null;
      for (const c of db.classes.filter((x) => x.teacherId === userId)) c.orgId = orgId || null;
      save(db);
    },

    // ---- pair programming ----
    async setPairs(classId, pairs) {
      need();
      const db = load();
      ownClass(db, classId);
      const seen = new Set();
      const inClass = (id) => db.enrollments.some((e) => e.classId === classId && e.studentId === id && (e.kind || 'student') === 'student');
      const out = [];
      for (const [x, y] of pairs) {
        if (x === y || seen.has(x) || seen.has(y)) throw new Error('Each student can be in one pair');
        if (!inClass(x) || !inClass(y)) throw new Error('Both students must be in this class');
        seen.add(x).add(y);
        out.push({ classId, a: x < y ? x : y, b: x < y ? y : x });
      }
      db.pairs = (db.pairs || []).filter((p) => p.classId !== classId).concat(out);
      save(db);
    },

    async listPairs(classId) {
      need();
      const db = load();
      ownClass(db, classId);
      return (db.pairs || []).filter((p) => p.classId === classId).map((p) => [p.a, p.b]);
    },

    // ---- watch the class & seating ----
    async classSnapshot(classId) {
      need();
      const db = load();
      ownClass(db, classId);
      return db.enrollments
        .filter((e) => e.classId === classId && (e.kind || 'student') === 'student')
        .map((e) => {
          const files = Object.entries(db.files[e.id] || {}).filter(([p]) => !p.endsWith('/'));
          const times = db.fileTimes?.[e.id] || {};
          const latest = files.reduce((best, f) => (!best || (times[f[0]] || '') > (times[best[0]] || '') ? f : best), null);
          return {
            workspaceId: e.id,
            studentId: e.studentId,
            name: db.users.find((u) => u.id === e.studentId)?.displayName || 'Student',
            path: latest?.[0] || null,
            content: latest ? latest[1].slice(0, 4000) : null,
            updatedAt: latest ? times[latest[0]] || null : null,
            files: files.length,
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name));
    },

    async getSeating(classId) {
      need();
      const db = load();
      ownClass(db, classId);
      return db.seating?.[classId] || { cols: 6, rows: 5, layout: {} };
    },

    async saveSeating(classId, { cols, rows, layout }) {
      need();
      const db = load();
      ownClass(db, classId);
      if (!(cols >= 1 && cols <= 12 && rows >= 1 && rows <= 12)) throw new Error('Rows and columns must be from 1 to 12');
      (db.seating ||= {})[classId] = { cols, rows, layout };
      save(db);
    },

    // 📔 class yearbook
    async yearbook(classId) {
      need();
      const db = load();
      const c = db.classes.find((x) => x.id === classId);
      const teacher = c && teaches(c, db);
      if (!c || !(teacher || db.enrollments.some((e) => e.classId === classId && e.studentId === me.id)) || !featOn(orgOf(db, classId), 'yearbook')) return null;
      const from = localDay(new Date(Date.now() - 364 * 86400000));
      const ws = db.enrollments.filter((e) => e.classId === classId && (e.kind || 'student') === 'student');
      const att = (db.attendance || []).filter((a) => a.day >= from);
      const cards = ws.map((e) => {
        const mine = att.filter((a) => a.workspaceId === e.id);
        return {
          id: e.studentId, name: db.users.find((u) => u.id === e.studentId)?.displayName || 'Student',
          days: mine.length, minutes: mine.reduce((n, a) => n + (a.minutes || 0), 0),
          puzzles: (db.puzzleSolves || []).filter((x) => x.userId === e.studentId && x.day >= from).length,
          quote: (db.yearbookQuotes || {})[`${classId}:${e.studentId}`] || null, mine: e.studentId === me.id,
        };
      }).sort((a, b) => a.name.localeCompare(b.name));
      const ids = new Set(ws.map((e) => e.id));
      const studs = new Set(ws.map((e) => e.studentId));
      const work = new Set((db.assignments || []).filter((a) => a.classId === classId).map((a) => a.id));
      return {
        className: c.name, teacher: db.users.find((u) => u.id === c.teacherId)?.displayName || '', school: (db.orgs || []).find((o) => o.id === c.orgId)?.name || null, teacherView: !!teacher,
        students: cards.map(({ minutes, ...k }) => k),
        totals: {
          days: new Set(att.filter((a) => ids.has(a.workspaceId)).map((a) => a.day)).size,
          minutes: cards.reduce((n, k) => n + k.minutes, 0),
          puzzles: cards.reduce((n, k) => n + k.puzzles, 0),
          handIns: (db.submissions || []).filter((x) => work.has(x.assignmentId) && studs.has(x.studentId) && ['turned_in', 'returned'].includes(x.status)).length,
        },
      };
    },
    async yearbookQuote(classId, quote) {
      need();
      const db = load();
      if (!db.enrollments.some((e) => e.classId === classId && e.studentId === me.id && (e.kind || 'student') === 'student') || !featOn(orgOf(db, classId), 'yearbook')) throw new Error('Class not found');
      const q = String(quote || '').trim();
      if (q.length > 140) throw new Error('Keep it to 140 letters');
      db.yearbookQuotes ||= {};
      if (q) db.yearbookQuotes[`${classId}:${me.id}`] = q;
      else delete db.yearbookQuotes[`${classId}:${me.id}`];
      save(db);
    },
    async yearbookClear(classId, studentId) {
      const db = load();
      ownClass(db, classId);
      delete (db.yearbookQuotes || {})[`${classId}:${studentId}`];
      save(db);
    },
    // 🎮 live quiz game (the same rules as the database)
    async quizGameSave(classId, { id = null, title, questions }) {
      const db = load();
      ownClass(db, classId);
      if (!featOn(orgOf(db, classId), 'quizgame')) throw new Error('Class not found');
      if (!Array.isArray(questions) || questions.length < 1 || questions.length > 30) throw new Error('A game has 1 to 30 questions');
      for (const q of questions)
        if (!q.q || q.q.length > 300 || (q.code || '').length > 600 || !Array.isArray(q.options) || q.options.length < 2 || q.options.length > 4 || q.options.some((o) => !o || o.length > 120) || !(q.answer >= 0 && q.answer < q.options.length) || !(q.seconds >= 5 && q.seconds <= 120))
          throw new Error('Each question needs text, 2 to 4 answers with one marked right, and 5 to 120 seconds');
      db.quizGames ||= [];
      const t = String(title || '').trim();
      if (!t || t.length > 80) throw new Error('Give the game a name');
      if (!id) {
        if (db.quizGames.filter((g) => g.classId === classId).length >= 50) throw new Error('A class can keep up to 50 games. Delete an old one first.');
        const g = { id: uid(), classId, title: t, questions: structuredClone(questions), state: 'ready', qIndex: 0, qStartedAt: null, updatedAt: new Date().toISOString(), answers: [] };
        db.quizGames.push(g);
        save(db);
        return g.id;
      }
      const g = db.quizGames.find((x) => x.id === id && x.classId === classId && ['ready', 'done'].includes(x.state));
      if (!g) throw new Error('Stop the game before changing it');
      Object.assign(g, { title: t, questions: structuredClone(questions), updatedAt: new Date().toISOString() });
      save(db);
      return g.id;
    },
    async quizGameList(classId) {
      const db = load();
      ownClass(db, classId);
      return (db.quizGames || []).filter((g) => g.classId === classId).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map(({ id, title, questions, state, updatedAt }) => ({ id, title, questions, state, updatedAt }));
    },
    async quizGameDelete(id) {
      const db = load();
      const g = (db.quizGames || []).find((x) => x.id === id);
      if (g) ownClass(db, g.classId);
      db.quizGames = (db.quizGames || []).filter((x) => x.id !== id);
      save(db);
    },
    async quizGameStep(id, action) {
      const db = load();
      const g = (db.quizGames || []).find((x) => x.id === id);
      if (!g) throw new Error('Game not found');
      ownClass(db, g.classId);
      const now = new Date().toISOString();
      if (action === 'open') {
        for (const x of db.quizGames) if (x.classId === g.classId && x.id !== id && ['lobby', 'question', 'reveal'].includes(x.state)) Object.assign(x, { state: 'done', updatedAt: now });
        Object.assign(g, { state: 'lobby', qIndex: 0, qStartedAt: null, answers: [] });
      } else if (action === 'next') {
        if (g.state === 'lobby') Object.assign(g, { state: 'question', qIndex: 0, qStartedAt: now });
        else if (['question', 'reveal'].includes(g.state) && g.qIndex + 1 < g.questions.length) Object.assign(g, { state: 'question', qIndex: g.qIndex + 1, qStartedAt: now });
        else g.state = 'done';
      } else if (action === 'reveal' && g.state === 'question') g.state = 'reveal';
      else if (action === 'end') g.state = 'done';
      else if (action === 'close') g.state = 'ready';
      else throw new Error('Not now');
      g.updatedAt = now;
      save(db);
    },
    async quizGameAnswer(id, qi, choice) {
      need();
      const db = load();
      const g = (db.quizGames || []).find((x) => x.id === id);
      if (!g || !db.enrollments.some((e) => e.classId === g.classId && e.studentId === me.id && (e.kind || 'student') === 'student')) throw new Error('Game not found');
      if (g.state !== 'question' || g.qIndex !== qi) throw new Error('Too late: that question has closed');
      const q = g.questions[g.qIndex];
      const ms = Math.max(0, Date.now() - new Date(g.qStartedAt).getTime());
      if (ms > q.seconds * 1000 + 1500) throw new Error('Too late: time is up');
      if (!(choice >= 0 && choice < q.options.length)) throw new Error('Pick an answer');
      if (g.answers.some((a) => a.q === qi && a.studentId === me.id)) return;
      g.answers.push({ q: qi, studentId: me.id, choice, ms, points: choice === q.answer ? 500 + Math.round(500 * Math.max(0, 1 - ms / (q.seconds * 1000))) : 0 });
      save(db);
    },
    async quizGameState(classId, id = null) {
      need();
      const db = load();
      const c = db.classes.find((x) => x.id === classId);
      const teacher = c && teaches(c, db);
      if (!c || !(teacher || db.enrollments.some((e) => e.classId === classId && e.studentId === me.id)) || !featOn(orgOf(db, classId), 'quizgame')) return null;
      const g = (db.quizGames || [])
        .filter((x) => x.classId === classId && ((teacher && x.id === id) || (!id && ['lobby', 'question', 'reveal', 'done'].includes(x.state) && Date.parse(x.updatedAt) > Date.now() - 3 * 3600000)))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
      if (!g) return null;
      const q = g.questions[g.qIndex];
      const shown = ['reveal', 'done'].includes(g.state);
      const name = (sid) => db.users.find((u) => u.id === sid)?.displayName || 'Student';
      const totals = new Map();
      for (const a of g.answers) totals.set(a.studentId, (totals.get(a.studentId) || 0) + a.points);
      const ranked = [...totals].map(([sid, points]) => ({ sid, name: name(sid), points })).sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
      const mine = g.answers.find((a) => a.q === g.qIndex && a.studentId === me.id);
      return {
        id: g.id, title: g.title, state: g.state, qIndex: g.qIndex, total: g.questions.length,
        elapsedMs: g.state === 'question' ? Date.now() - new Date(g.qStartedAt).getTime() : null,
        question: ['question', 'reveal'].includes(g.state) ? { q: q.q, code: q.code || null, options: q.options, seconds: q.seconds, answer: g.state === 'reveal' ? q.answer : null } : null,
        players: new Set(g.answers.map((a) => a.studentId)).size,
        answered: g.answers.filter((a) => a.q === g.qIndex).length,
        classSize: db.enrollments.filter((e) => e.classId === classId && (e.kind || 'student') === 'student').length,
        counts: shown ? q.options.map((_, i) => g.answers.filter((a) => a.q === g.qIndex && a.choice === i).length) : null,
        mine: mine ? { choice: mine.choice, points: g.state === 'question' ? null : mine.points } : null,
        myTotal: g.answers.filter((a) => a.studentId === me.id && (a.q < g.qIndex || shown)).reduce((n, a) => n + a.points, 0),
        board: shown ? ranked.slice(0, teacher || g.state === 'done' ? 50 : 5).map((r) => ({ name: r.name, points: r.points, me: r.sid === me.id })) : null,
        myRank: shown && !teacher ? (() => { const i = ranked.findIndex((r) => r.sid === me.id); return i < 0 ? null : 1 + ranked.filter((r) => r.points > ranked[i].points).length; })() : null,
      };
    },

    // 📊 the same numbers side by side for classes you teach (or run as an admin)
    async compareClasses(ids) {
      need();
      const db = load();
      const now = Date.now();
      const d7 = localDay(new Date(now - 6 * 86400000));
      const d30 = localDay(new Date(now - 29 * 86400000));
      return db.classes
        .filter((c) => ids.slice(0, 12).includes(c.id) && (teaches(c, db) || adminOf(c.orgId)))
        .map((c) => {
          const ws = db.enrollments.filter((e) => e.classId === c.id && (e.kind || 'student') === 'student');
          const who = new Map(ws.map((e) => [e.id, e.studentId]));
          const att = (db.attendance || []).filter((a) => who.has(a.workspaceId) && a.day >= d30);
          const work = (db.assignments || []).filter((a) => a.classId === c.id && a.published !== false);
          const byId = new Map(work.map((a) => [a.id, a]));
          const studs = new Set(ws.map((e) => e.studentId));
          const subs = (db.submissions || []).filter((x) => byId.has(x.assignmentId) && studs.has(x.studentId)).map((x) => ({ ...x, a: byId.get(x.assignmentId) }));
          const past = (a) => a.dueAt && new Date(a.dueAt) < now;
          const marks = subs.filter((x) => x.status === 'returned' && x.score != null && Number(x.a.points) > 0).map((x) => (x.score * 100) / x.a.points);
          return {
            id: c.id, name: c.name, teacherName: db.users.find((u) => u.id === c.teacherId)?.displayName || '',
            students: ws.length,
            active7: new Set(att.filter((a) => a.day >= d7).map((a) => who.get(a.workspaceId))).size,
            active30: new Set(att.map((a) => who.get(a.workspaceId))).size,
            minutes30: att.reduce((n, a) => n + (a.minutes || 0), 0),
            work: work.length,
            due: work.filter(past).length,
            handedIn: subs.filter((x) => past(x.a) && (x.status === 'turned_in' || x.status === 'returned')).length,
            late: subs.filter((x) => x.turnedInAt && x.a.dueAt && x.turnedInAt > x.a.dueAt).length,
            toMark: subs.filter((x) => x.status === 'turned_in').length,
            avgMark: marks.length ? Math.round(marks.reduce((n, m) => n + m, 0) / marks.length) : null,
          };
        })
        .sort((a, b) => a.name.localeCompare(b.name));
    },

    // 🔥 the days the student had a workspace open, and for how long
    async myActivityDays(days = 189) {
      need();
      const db = load();
      const ws = new Set(db.enrollments.filter((e) => e.studentId === me.id && (e.kind || 'student') === 'student').map((e) => e.id));
      const from = localDay(new Date(Date.now() - Math.min(Math.max(days, 1), 400) * 86400000));
      const out = new Map();
      for (const a of db.attendance || []) if (ws.has(a.workspaceId) && a.day >= from) out.set(a.day, (out.get(a.day) || 0) + (a.minutes || 0));
      return [...out].map(([day, minutes]) => ({ day, minutes })).sort((x, y) => x.day.localeCompare(y.day));
    },

    async myPartner(classId) {
      need();
      const db = load();
      const p = (db.pairs || []).find((x) => x.classId === classId && (x.a === me.id || x.b === me.id));
      if (!p) return null;
      const other = p.a === me.id ? p.b : p.a;
      const e = db.enrollments.find((x) => x.classId === classId && x.studentId === other && (x.kind || 'student') === 'student');
      return e ? { studentId: other, name: db.users.find((u) => u.id === other)?.displayName || '', workspaceId: e.id } : null;
    },

    // ---- family view ----
    async createFamilyLink() {
      need();
      if (me.role !== 'student') throw new Error('Not allowed'); // only student accounts, as on the server
      const db = load();
      db.familyLinks ||= [];
      if (db.familyLinks.filter((f) => f.studentId === me.id).length >= 5) throw new Error('You can have up to 5 family links. Turn one off first.');
      const token = Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => b.toString(16).padStart(2, '0')).join('');
      db.familyLinks.push({ token, studentId: me.id, createdAt: new Date().toISOString(), lastViewed: null });
      save(db);
      return token;
    },

    // ---- data protection (PDPA) ----
    async myDataExport() {
      need();
      const db = load();
      const mine = db.enrollments.filter((e) => e.studentId === me.id);
      return {
        exportedAt: new Date().toISOString(),
        account: { id: me.id, name: me.displayName, role: me.role, email: db.users.find((u) => u.id === me.id)?.email },
        consent: (db.consents || {})[me.id] || null,
        classes: mine.map((e) => ({
          class: db.classes.find((c) => c.id === e.classId)?.name,
          files: Object.entries(db.files[e.id] || {}).map(([path, content]) => ({ path, content })),
          attendance: (db.attendance || []).filter((a) => a.workspaceId === e.id),
        })),
        submissions: (db.submissions || []).filter((x) => x.studentId === me.id).map((x) => ({ assignment: (db.assignments || []).find((a) => a.id === x.assignmentId)?.title, status: x.status, files: x.files, answers: x.answers, score: x.status === 'returned' ? x.score : null })),
        helpRequests: (db.help || []).filter((r) => r.studentId === me.id),
        dailyChallenge: (db.daily || []).filter((x) => x.studentId === me.id).map(({ day, correct }) => ({ day, correct })),
        errorJournal: Object.entries(db.errorJournal?.[me.id] || {}).map(([kind, x]) => ({ kind, ...x })),
        journal: (db.journal || []).filter((j) => j.studentId === me.id),
        kudosReceived: (db.kudos || []).filter((k) => k.toId === me.id).map(({ reason, at }) => ({ reason, at })),
        familyLinks: (db.familyLinks || []).filter((f) => f.studentId === me.id).map(({ createdAt, lastViewed }) => ({ createdAt, lastViewed })),
        dataRequests: (db.dataRequests || []).filter((r) => r.userId === me.id),
      };
    },

    async makeDataRequest(kind, message = '') {
      need();
      const db = load();
      if (!['access', 'correct', 'delete', 'object', 'withdraw', 'other'].includes(kind)) throw new Error('Unknown request');
      if ((db.dataRequests || []).filter((r) => r.userId === me.id && r.status === 'open').length >= 5) throw new Error('You already have 5 open requests. Please wait for an answer.');
      const r = { id: uid(), userId: me.id, requesterName: me.displayName, kind, message: String(message).slice(0, 2000), status: 'open', response: '', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
      (db.dataRequests ||= []).push(r);
      save(db);
      return r.id;
    },

    async myDataRequests() {
      need();
      return (load().dataRequests || []).filter((r) => r.userId === me.id).reverse();
    },

    async dataRequests() {
      need('admin');
      const db = load();
      return (db.dataRequests || []).filter((r) => adminOfUser(db, r.userId)).reverse();
    },

    async answerDataRequest(id, status, response = '') {
      need('admin');
      const db = load();
      const r = (db.dataRequests || []).find((x) => x.id === id);
      if (!r || !adminOfUser(db, r.userId)) throw new Error('Request not found');
      Object.assign(r, { status, response: String(response).slice(0, 2000), updatedAt: new Date().toISOString(), handledBy: me.displayName });
      save(db);
    },

    async myConsent() {
      need();
      return (load().consents || {})[me.id] || null;
    },

    async giveConsent(version, guardianName = '', guardianRelation = '') {
      need();
      const db = load();
      (db.consents ||= {})[me.id] = { version, guardianName: guardianName.slice(0, 100), guardianRelation: guardianRelation.slice(0, 40), acceptedAt: new Date().toISOString() };
      save(db);
    },

    async withdrawConsent(message = '') {
      need();
      const db = load();
      delete (db.consents || {})[me.id];
      save(db);
      return this.makeDataRequest('withdraw', message);
    },

    async consentStatus(orgId) {
      need('admin');
      if (!adminOf(orgId)) throw new Error("Only the school's admins can see this");
      const db = load();
      const classIds = new Set(db.classes.filter((c) => (c.orgId || null) === (orgId || null)).map((c) => c.id));
      const ids = [...new Set(db.enrollments.filter((e) => classIds.has(e.classId) && (e.kind || 'student') === 'student').map((e) => e.studentId))];
      return ids
        .map((id) => {
          const u = db.users.find((x) => x.id === id);
          const c = (db.consents || {})[id];
          const ws = new Set(db.enrollments.filter((e) => e.studentId === id).map((e) => e.id));
          const days = (db.attendance || []).filter((a) => ws.has(a.workspaceId)).map((a) => a.day).sort();
          return { userId: id, name: u?.displayName || 'Student', role: u?.role, version: c?.version ?? null, guardian: c?.guardianName || '', relation: c?.guardianRelation || '', acceptedAt: c?.acceptedAt || null, lastActive: days.pop() || null };
        })
        .sort((a, b) => a.name.localeCompare(b.name));
    },

    async eraseStudent(id) {
      need('admin');
      const db = load();
      const u = db.users.find((x) => x.id === id && x.role === 'student');
      if (!u || !adminOfUser(db, id)) throw new Error('Student account not found');
      const ws = new Set(db.enrollments.filter((e) => e.studentId === id).map((e) => e.id));
      for (const w of ws) delete db.files[w];
      db.enrollments = db.enrollments.filter((e) => e.studentId !== id);
      db.users = db.users.filter((x) => x.id !== id);
      db.submissions = (db.submissions || []).filter((x) => x.studentId !== id);
      db.help = (db.help || []).filter((x) => x.studentId !== id);
      db.reports = (db.reports || []).filter((x) => x.targetUser !== id);
      db.familyLinks = (db.familyLinks || []).filter((x) => x.studentId !== id);
      delete (db.consents || {})[id];
      for (const r of db.dataRequests || []) if (r.userId === id) r.userId = null;
      save(db);
    },

    async listFamilyLinks() {
      need();
      return (load().familyLinks || []).filter((f) => f.studentId === me.id).map(({ token, createdAt, lastViewed }) => ({ token, createdAt, lastViewed }));
    },

    async deleteFamilyLink(token) {
      need();
      const db = load();
      db.familyLinks = (db.familyLinks || []).filter((f) => !(f.token === token && f.studentId === me.id));
      save(db);
    },

    async familyReport(token) {
      const db = load();
      const f = (db.familyLinks || []).find((x) => x.token === token);
      if (!f) return null;
      f.lastViewed = new Date().toISOString();
      save(db);
      const sid = f.studentId;
      const org = (id) => (db.orgs || []).find((o) => o.id === id);
      const since = localDay(new Date(Date.now() - 29 * 86400000));
      return {
        name: (db.users.find((u) => u.id === sid)?.displayName || '').split(' ')[0],
        classes: db.enrollments
          .filter((e) => e.studentId === sid && (e.kind || 'student') === 'student')
          .map((e) => ({ e, c: db.classes.find((c) => c.id === e.classId) }))
          .filter(({ c }) => c && org(c.orgId)?.features?.family !== false)
          .sort((x, y) => x.c.name.localeCompare(y.c.name))
          .map(({ e, c }) => {
            const att = (db.attendance || []).filter((a) => a.workspaceId === e.id);
            return {
              name: c.name,
              teacher: db.users.find((u) => u.id === c.teacherId)?.displayName || '',
              school: org(c.orgId)?.name || null,
              logo: org(c.orgId)?.logo || null,
              daysActive30: att.filter((a) => a.day >= since).length,
              lastActive: att.map((a) => a.day).sort().pop() || null,
              work: (db.assignments || [])
                .filter((a) => a.classId === c.id && isOpen(a, sid))
                .map((a) => {
                  const s = (db.submissions || []).find((x) => x.assignmentId === a.id && x.studentId === sid);
                  return { title: a.title, dueAt: a.dueAt || null, points: a.points, status: s?.status || 'not started', score: s?.status === 'returned' ? s.score : null, feedback: s?.status === 'returned' ? s.feedback || null : null };
                }),
            };
          }),
      };
    },

    // ---- step-by-step lessons ----
    async listLessons(classId) {
      need();
      const db = load();
      const c = db.classes.find((x) => x.id === classId);
      if (!c) return [];
      const teacher = teaches(c, db);
      if (!teacher && !db.enrollments.some((e) => e.classId === classId && e.studentId === me.id)) return [];
      return (db.lessons || [])
        .filter((l) => l.classId === classId && (teacher || l.published))
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        .map((l) => ({ ...l, done: (db.lessonProgress || {})[`${l.id}:${me.id}`]?.done || 0 }));
    },

    async saveLesson(classId, l) {
      need();
      const db = load();
      ownClass(db, classId);
      const title = String(l.title || '').trim();
      if (!title || title.length > 120) throw new Error('Give the lesson a title (up to 120 characters)');
      if (!Array.isArray(l.steps) || l.steps.length > 60) throw new Error('A lesson can have up to 60 steps');
      db.lessons ||= [];
      const now = new Date().toISOString();
      let x = l.id && db.lessons.find((y) => y.id === l.id && y.classId === classId);
      if (!x) db.lessons.push((x = { id: uid(), classId, createdAt: now }));
      Object.assign(x, { title, steps: l.steps, published: !!l.published, updatedAt: now });
      save(db);
      return { id: x.id };
    },

    async deleteLesson(id) {
      need();
      const db = load();
      const l = (db.lessons || []).find((x) => x.id === id);
      if (!l) return;
      ownClass(db, l.classId);
      db.lessons = db.lessons.filter((x) => x.id !== id);
      save(db);
    },

    async setLessonDone(id, done) {
      need();
      const db = load();
      const l = (db.lessons || []).find((x) => x.id === id);
      if (!l || !l.published || !db.enrollments.some((e) => e.classId === l.classId && e.studentId === me.id && (e.kind || 'student') === 'student')) throw new Error('Lesson not found');
      db.lessonProgress ||= {};
      const k = `${id}:${me.id}`;
      const n = Math.max(db.lessonProgress[k]?.done || 0, Math.min(Math.max(Number(done) || 0, 0), l.steps.length));
      db.lessonProgress[k] = { done: n, at: new Date().toISOString() };
      save(db);
      return n;
    },

    async lessonProgress(id) {
      need();
      const db = load();
      const l = (db.lessons || []).find((x) => x.id === id);
      if (!l) return [];
      ownClass(db, l.classId);
      return db.enrollments
        .filter((e) => e.classId === l.classId && (e.kind || 'student') === 'student')
        .map((e) => {
          const p = (db.lessonProgress || {})[`${id}:${e.studentId}`];
          return { studentId: e.studentId, name: db.users.find((u) => u.id === e.studentId)?.displayName || '', done: p?.done || 0, at: p?.at || null };
        })
        .sort((a, b) => a.name.localeCompare(b.name));
    },

    // ---- peer review ----
    async startPeerReview(assignmentId, perStudent = 2) {
      need();
      const db = load();
      const a = (db.assignments || []).find((x) => x.id === assignmentId);
      if (!a) throw new Error('Assignment not found');
      ownClass(db, a.classId);
      db.peerRounds ||= {};
      db.peerRounds[assignmentId] = { open: true, perStudent: Math.min(5, Math.max(1, perStudent)), startedAt: new Date().toISOString() };
      save(db);
    },

    async setPeerReviewOpen(assignmentId, open) {
      need();
      const db = load();
      const a = (db.assignments || []).find((x) => x.id === assignmentId);
      if (!a || !(db.peerRounds || {})[assignmentId]) throw new Error('Peer review not found');
      ownClass(db, a.classId);
      db.peerRounds[assignmentId].open = !!open;
      save(db);
    },

    async myPeerReviews(assignmentId) {
      need();
      const db = load();
      const a = (db.assignments || []).find((x) => x.id === assignmentId);
      if (!a || !db.enrollments.some((e) => e.classId === a.classId && e.studentId === me.id && (e.kind || 'student') === 'student')) throw new Error('Assignment not found');
      const r = (db.peerRounds || {})[assignmentId];
      const handedIn = (s) => s && (s.status === 'turned_in' || s.status === 'returned');
      const subs = (db.submissions || []).filter((s) => s.assignmentId === assignmentId);
      const mine = subs.find((s) => s.studentId === me.id);
      db.peerReviews ||= [];
      const reviews = db.peerReviews.filter((p) => p.assignmentId === assignmentId);
      if (r?.open && handedIn(mine)) {
        let have = reviews.filter((p) => p.reviewerId === me.id).length;
        while (have < r.perStudent) {
          const pick = subs
            .filter((s) => handedIn(s) && s.studentId !== me.id && db.enrollments.some((e) => e.classId === a.classId && e.studentId === s.studentId) && !db.peerReviews.some((p) => p.assignmentId === assignmentId && p.reviewerId === me.id && p.authorId === s.studentId))
            .map((s) => ({ s, n: db.peerReviews.filter((p) => p.assignmentId === assignmentId && p.authorId === s.studentId).length + Math.random() / 2 }))
            .sort((x, y) => x.n - y.n)[0];
          if (!pick) break;
          db.peerReviews.push({ id: uid(), assignmentId, reviewerId: me.id, authorId: pick.s.studentId, good: null, better: null, hidden: false, createdAt: new Date().toISOString(), submittedAt: null });
          have++;
        }
        save(db);
      }
      return {
        open: !!r?.open,
        started: !!r,
        handedIn: handedIn(mine),
        toReview: db.peerReviews
          .filter((p) => p.assignmentId === assignmentId && p.reviewerId === me.id)
          .map((p) => {
            const s = subs.find((x) => x.studentId === p.authorId);
            return { id: p.id, good: p.good, better: p.better, submittedAt: p.submittedAt, files: s?.files || [], answers: a.kind === 'quiz' ? s?.answers : null };
          }),
        aboutMe: db.peerReviews.filter((p) => p.assignmentId === assignmentId && p.authorId === me.id && p.submittedAt && !p.hidden).map((p) => ({ id: p.id, good: p.good, better: p.better, at: p.submittedAt })),
      };
    },

    async submitPeerReview(id, good, better) {
      need();
      const db = load();
      const p = (db.peerReviews || []).find((x) => x.id === id && x.reviewerId === me.id);
      if (!String(good || '').trim() || !String(better || '').trim()) throw new Error('Write something good about the work and one idea to make it better');
      if (!p || !(db.peerRounds || {})[p.assignmentId]?.open) throw new Error('This review is closed');
      const cls = (db.assignments || []).find((a) => a.id === p.assignmentId)?.classId;
      const both = filter(db, cls, `${String(good).trim().slice(0, 2000)}\u0000${String(better).trim().slice(0, 2000)}`, 'peer_reviews').split('\u0000');
      Object.assign(p, { good: both[0], better: both[1], submittedAt: new Date().toISOString() });
      save(db);
    },

    async peerReviewsFor(assignmentId) {
      need();
      const db = load();
      const a = (db.assignments || []).find((x) => x.id === assignmentId);
      if (!a) return [];
      ownClass(db, a.classId);
      const name = (id) => db.users.find((u) => u.id === id)?.displayName || '';
      return (db.peerReviews || [])
        .filter((p) => p.assignmentId === assignmentId)
        .map((p) => ({ id: p.id, reviewer: name(p.reviewerId), author: name(p.authorId), good: p.good, better: p.better, hidden: p.hidden, submittedAt: p.submittedAt }))
        .sort((x, y) => x.author.localeCompare(y.author));
    },

    async hidePeerReview(id, hidden) {
      need();
      const db = load();
      const p = (db.peerReviews || []).find((x) => x.id === id);
      if (!p) return;
      ownClass(db, (db.assignments || []).find((a) => a.id === p.assignmentId)?.classId);
      p.hidden = !!hidden;
      save(db);
    },

    // ---- hackathons ----
    async currentHackathon(classId) {
      need();
      const db = load();
      const c = db.classes.find((x) => x.id === classId);
      if (!c) return null;
      const teacher = teaches(c, db);
      if (!teacher && !db.enrollments.some((e) => e.classId === classId && e.studentId === me.id)) return null;
      const x = (db.hackathons || []).filter((h) => h.classId === classId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
      if (!x) return null;
      const teams = (db.hackTeams || []).filter((t) => t.hackathonId === x.id);
      const votes = (db.hackVotes || []).filter((v) => v.hackathonId === x.id);
      return {
        id: x.id, title: x.title, theme: x.theme, startsAt: x.startsAt, endsAt: x.endsAt, stage: x.stage,
        myTeam: teams.find((t) => t.members.includes(me.id))?.id || null,
        myVote: votes.find((v) => v.voterId === me.id)?.teamId || null,
        votes: votes.length,
        teams: teams
          .map((t) => ({ id: t.id, name: t.name, members: t.members, memberNames: t.members.map((m) => db.users.find((u) => u.id === m)?.displayName || '').sort(), entry: (db.hackEntries || {})[t.id] || null, votes: x.stage === 'results' || teacher ? votes.filter((v) => v.teamId === t.id).length : null }))
          .sort((a, b) => a.name.localeCompare(b.name)),
      };
    },

    async createHackathon(classId, { title, theme = '', startsAt, endsAt }) {
      need();
      const db = load();
      ownClass(db, classId);
      title = String(title || '').trim();
      if (!title || title.length > 120) throw new Error('Give the hackathon a name');
      startsAt ||= new Date().toISOString();
      if (!(new Date(endsAt) > new Date(startsAt))) throw new Error('The hackathon must end after it starts');
      db.hackathons ||= [];
      const x = { id: uid(), classId, title, theme: String(theme).slice(0, 2000), startsAt, endsAt, stage: 'building', createdAt: new Date().toISOString() };
      db.hackathons.push(x);
      save(db);
      return { id: x.id };
    },

    async updateHackathon(id, changes) {
      need();
      const db = load();
      const x = (db.hackathons || []).find((h) => h.id === id);
      if (!x) throw new Error('Hackathon not found');
      ownClass(db, x.classId);
      for (const k of ['title', 'theme', 'startsAt', 'endsAt', 'stage']) if (changes[k] !== undefined) x[k] = changes[k];
      save(db);
    },

    async deleteHackathon(id) {
      need();
      const db = load();
      const x = (db.hackathons || []).find((h) => h.id === id);
      if (!x) return;
      ownClass(db, x.classId);
      const teams = new Set((db.hackTeams || []).filter((t) => t.hackathonId === id).map((t) => t.id));
      db.hackathons = db.hackathons.filter((h) => h.id !== id);
      db.hackTeams = (db.hackTeams || []).filter((t) => !teams.has(t.id));
      db.hackVotes = (db.hackVotes || []).filter((v) => v.hackathonId !== id);
      for (const t of teams) delete (db.hackEntries || {})[t];
      save(db);
    },

    async setHackTeams(hackathonId, teams) {
      need();
      const db = load();
      const x = (db.hackathons || []).find((h) => h.id === hackathonId);
      if (!x) throw new Error('Hackathon not found');
      ownClass(db, x.classId);
      db.hackTeams ||= [];
      const keep = new Set(teams.filter((t) => t.id).map((t) => t.id));
      const gone = db.hackTeams.filter((t) => t.hackathonId === hackathonId && !keep.has(t.id)).map((t) => t.id);
      db.hackTeams = db.hackTeams.filter((t) => !gone.includes(t.id));
      db.hackVotes = (db.hackVotes || []).filter((v) => !gone.includes(v.teamId));
      for (const t of gone) delete (db.hackEntries || {})[t];
      for (const t of teams) {
        const old = t.id && db.hackTeams.find((y) => y.id === t.id);
        if (old) Object.assign(old, { name: t.name, members: t.members });
        else db.hackTeams.push({ id: uid(), hackathonId, name: t.name, members: t.members });
      }
      save(db);
    },

    async saveHackEntry(teamId, { title, description = '', link = '' }) {
      need();
      const db = load();
      const t = (db.hackTeams || []).find((y) => y.id === teamId && y.members.includes(me.id));
      if (!t) throw new Error('You are not in this team');
      const x = db.hackathons.find((h) => h.id === t.hackathonId);
      if (x.stage !== 'building' || new Date(x.startsAt) > Date.now()) throw new Error('Projects can only be handed in while the hackathon is running');
      title = String(title || '').trim();
      if (!title) throw new Error('Give your project a name');
      link = String(link || '').trim();
      if (link && !/^https:\/\//.test(link)) throw new Error('The link must start with https://');
      const hx = filter(db, x.classId, `${title.slice(0, 120)}\u0000${String(description).slice(0, 3000)}`, 'hack_entries').split('\u0000');
      (db.hackEntries ||= {})[teamId] = { title: hx[0], description: hx[1], link: link || null, updatedAt: new Date().toISOString() };
      save(db);
    },

    async voteHack(hackathonId, teamId) {
      need();
      const db = load();
      const x = (db.hackathons || []).find((h) => h.id === hackathonId);
      if (!x || !db.enrollments.some((e) => e.classId === x.classId && e.studentId === me.id && (e.kind || 'student') === 'student')) throw new Error('Hackathon not found');
      if (x.stage !== 'voting') throw new Error('Voting is not open');
      const t = (db.hackTeams || []).find((y) => y.id === teamId && y.hackathonId === hackathonId);
      if (!t) throw new Error('Team not found');
      if (t.members.includes(me.id)) throw new Error("Vote for another team's project");
      db.hackVotes = (db.hackVotes || []).filter((v) => !(v.hackathonId === hackathonId && v.voterId === me.id)).concat({ hackathonId, voterId: me.id, teamId });
      save(db);
    },

    // ---- live polls ----
    async startPoll(classId, { question, kind = 'choice', options = [] }) {
      need();
      const db = load();
      ownClass(db, classId);
      question = String(question || '').trim();
      if (!question || question.length > 300) throw new Error('Type a question (up to 300 characters)');
      if (kind === 'choice' && (options.length < 2 || options.length > 8)) throw new Error('Give 2 to 8 answers to pick from');
      if (kind === 'exit') options = ['1', '2', '3', '4', '5'];
      db.polls ||= [];
      for (const p of db.polls) if (p.classId === classId) p.open = false;
      const poll = { id: uid(), classId, question, kind, options: kind === 'text' ? [] : options, open: true, resultsShared: false, createdAt: new Date().toISOString(), answers: {} };
      db.polls.push(poll);
      save(db);
      return { id: poll.id };
    },

    async updatePoll(id, { open, resultsShared }) {
      need();
      const db = load();
      const p = (db.polls || []).find((x) => x.id === id);
      if (!p) throw new Error('Poll not found');
      ownClass(db, p.classId);
      if (open !== undefined) p.open = open;
      if (resultsShared !== undefined) p.resultsShared = resultsShared;
      save(db);
    },

    async currentPoll(classId) {
      need();
      const db = load();
      const c = db.classes.find((x) => x.id === classId);
      if (!c) return null;
      const teacher = teaches(c, db);
      if (!teacher && !db.enrollments.some((e) => e.classId === classId && e.studentId === me.id)) return null;
      const p = (db.polls || []).filter((x) => x.classId === classId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
      if (!p) return null;
      const all = Object.values(p.answers);
      const counts = {};
      for (const a of all) {
        const k = p.kind === 'exit' ? String(JSON.parse(a.answer).c) : a.answer;
        counts[k] = (counts[k] || 0) + 1;
      }
      return { id: p.id, question: p.question, kind: p.kind, options: p.options, open: p.open, resultsShared: p.resultsShared, createdAt: p.createdAt, myAnswer: p.answers[me.id]?.answer ?? null, counts: p.resultsShared || teacher ? counts : null, total: all.length };
    },

    async answerPoll(pollId, answer) {
      need();
      const db = load();
      const p = (db.polls || []).find((x) => x.id === pollId);
      if (!p || !db.enrollments.some((e) => e.classId === p.classId && e.studentId === me.id && (e.kind || 'student') === 'student')) throw new Error('Poll not found');
      if (!p.open) throw new Error('This poll has closed');
      if (p.kind === 'exit') {
        let j;
        try {
          j = JSON.parse(answer);
        } catch {
          throw new Error('Bad answer');
        }
        if (![1, 2, 3, 4, 5].includes(Number(j?.c))) throw new Error('Pick how confident you feel (1 to 5)');
        answer = JSON.stringify({ c: Number(j.c), learned: String(j.learned || '').trim().slice(0, 400), question: String(j.question || '').trim().slice(0, 400) });
      }
      answer = String(answer || '').trim();
      if (p.kind !== 'exit') answer = answer.slice(0, 300);
      if (!answer) throw new Error('Pick or type an answer');
      if (p.kind === 'choice' && !p.options.includes(answer)) throw new Error('Pick one of the answers');
      p.answers[me.id] = { answer, at: new Date().toISOString() };
      save(db);
    },

    async pollAnswers(pollId) {
      need();
      const db = load();
      const p = (db.polls || []).find((x) => x.id === pollId);
      if (!p) return [];
      ownClass(db, p.classId);
      return Object.entries(p.answers)
        .map(([id, a]) => ({ name: db.users.find((u) => u.id === id)?.displayName || '', answer: a.answer, at: a.at }))
        .sort((a, b) => a.at.localeCompare(b.at));
    },

    // ---- session calendar ----
    async listSessions(classId) {
      need();
      const db = load();
      const c = db.classes.find((x) => x.id === classId);
      if (!c || (!teaches(c, db) && !db.enrollments.some((e) => e.classId === classId && e.studentId === me.id))) return [];
      return (db.sessions || []).filter((x) => x.classId === classId).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    },

    async saveSessions(classId, list) {
      need();
      const db = load();
      ownClass(db, classId);
      db.sessions ||= [];
      for (const x of list) {
        if (!(new Date(x.endsAt) > new Date(x.startsAt))) throw new Error('A session must end after it starts');
        db.sessions.push({ id: uid(), classId, startsAt: x.startsAt, endsAt: x.endsAt, title: String(x.title || '').slice(0, 120), location: String(x.location || '').slice(0, 120) });
      }
      save(db);
    },

    async deleteSession(id) {
      need();
      const db = load();
      const x = (db.sessions || []).find((s) => s.id === id);
      if (!x) return;
      ownClass(db, x.classId);
      db.sessions = db.sessions.filter((s) => s.id !== id);
      save(db);
    },

    // ---- school data export ----
    async schoolCodingReport(orgId, from) {
      need('admin');
      const db = load();
      orgId = orgId || null;
      if (me.role !== 'owner' && (me.orgId || null) !== orgId) throw new Error("Only this school's admins can see this");
      const since = new Date(from).toISOString();
      const avg = (xs) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 100) : null);
      return db.classes
        .filter((c) => (c.orgId || null) === orgId)
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((c) => {
          const code = (db.assignments || []).filter((a) => a.classId === c.id && a.kind === 'code');
          const subs = (db.submissions || []).filter((s) => code.some((a) => a.id === s.assignmentId) && s.turnedInAt >= since);
          const withChecks = subs.filter((s) => Array.isArray(s.checkResults) && s.checkResults.length);
          const hidden = Object.entries(db.challenges || {}).filter(([id]) => code.some((a) => a.id === id)).flatMap(([, by]) => Object.values(by)).filter((r) => r.total && (r.bestAt || '') >= since);
          return {
            class: c.name,
            codeHandedIn: subs.length,
            checksPct: avg(withChecks.map((s) => s.checkResults.filter((t) => t.pass).length / s.checkResults.length)),
            hiddenPct: avg(hidden.map((r) => r.passed / r.total)),
            battles: (db.battles || []).filter((b) => b.classId === c.id && b.status === 'done' && b.createdAt >= since).length,
            contestSolves: (db.contests || []).filter((k) => k.classId === c.id).flatMap((k) => k.solves).filter((x) => x.solvedAt && x.solvedAt >= since).length,
            sites: (db.sites || []).filter((x) => x.classId === c.id).length,
          };
        });
    },

    async schoolExport(orgId) {
      need('admin');
      const db = load();
      orgId = orgId || null;
      if (me.role !== 'owner' && (me.orgId || null) !== orgId) throw new Error("Only this school's admins can export its data");
      const name = (id) => db.users.find((u) => u.id === id)?.displayName || '';
      const email = (id) => db.users.find((u) => u.id === id)?.email || '';
      const cls = db.classes.filter((c) => (c.orgId || null) === orgId).sort((a, b) => a.name.localeCompare(b.name));
      const out = { school: (db.orgs || []).find((o) => o.id === orgId)?.name || null, exportedAt: new Date().toISOString(), classes: [], students: [], marks: [], attendance: [] };
      for (const c of cls) {
        const enr = db.enrollments.filter((e) => e.classId === c.id && (e.kind || 'student') === 'student');
        out.classes.push({ class: c.name, teacher: name(c.teacherId), joinCode: c.joinCode, students: enr.length, createdAt: c.createdAt || null });
        for (const e of enr) out.students.push({ class: c.name, student: name(e.studentId), email: email(e.studentId) });
        for (const a of (db.assignments || []).filter((x) => x.classId === c.id))
          for (const e of enr) {
            const s = (db.submissions || []).find((x) => x.assignmentId === a.id && x.studentId === e.studentId);
            out.marks.push({ class: c.name, assignment: a.title, student: name(e.studentId), email: email(e.studentId), status: s?.status || 'not started', score: s?.score ?? null, outOf: a.points, dueAt: a.dueAt || null, turnedInAt: s?.turnedInAt || null });
          }
        for (const t of (db.attendance || []).filter((x) => enr.some((e) => e.id === x.workspaceId))) {
          const e = enr.find((x) => x.id === t.workspaceId);
          out.attendance.push({ class: c.name, student: name(e.studentId), day: t.day, minutes: t.minutes });
        }
      }
      return out;
    },

    // ---- published websites ----
    async publishSite({ workspaceId, slug, title, entry, pages, gallery = true }) {
      need();
      const db = load();
      const e = db.enrollments.find((x) => x.id === workspaceId && x.studentId === me.id);
      if (!e) throw new Error('You can only publish from your own workspace');
      slug = String(slug || '').trim().toLowerCase();
      if (!/^[a-z0-9]([a-z0-9-]{1,38}[a-z0-9])$/.test(slug)) throw new Error('The link name can use lowercase letters, numbers and dashes (3 to 40)');
      title = String(title || '').trim();
      if (!title || title.length > 80) throw new Error('Give your page a title (up to 80 characters)');
      if (!pages || !(entry in pages)) throw new Error('Pick the page to publish');
      db.sites ||= [];
      const old = db.sites.find((x) => x.slug === slug);
      if (old && old.authorId !== me.id) throw new Error(`classcode.net/show/${slug} is already taken. Try another link name.`);
      if (!old && db.sites.filter((x) => x.authorId === me.id).length >= 20) throw new Error('You can have up to 20 published pages. Take one down first.');
      const now = new Date().toISOString();
      const site = { slug, workspaceId, classId: e.classId, authorId: me.id, title, entry, pages, showInGallery: gallery !== false, publishedAt: old?.publishedAt || now, updatedAt: now };
      db.sites = db.sites.filter((x) => x.slug !== slug).concat(site);
      try {
        save(db);
      } catch {
        throw new Error('The demo storage in this browser is full. Use smaller pictures.');
      }
      return { slug };
    },

    async getSite(slug) {
      const s = (load().sites || []).find((x) => x.slug === String(slug || '').toLowerCase());
      return s ? { slug: s.slug, title: s.title, entry: s.entry, pages: s.pages, updatedAt: s.updatedAt } : null;
    },

    async classGallery(classId) {
      need();
      const db = load();
      const c = db.classes.find((x) => x.id === classId);
      if (!c) return [];
      const teacher = teaches(c, db);
      if (!teacher && !db.enrollments.some((e) => e.classId === classId && e.studentId === me.id)) return [];
      return (db.sites || [])
        .filter((x) => x.classId === classId && (x.showInGallery || x.authorId === me.id || teacher))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .map((x) => ({ slug: x.slug, title: x.title, author: (db.users.find((u) => u.id === x.authorId)?.displayName || '').split(' ')[0], updatedAt: x.updatedAt, mine: x.authorId === me.id, inGallery: x.showInGallery }));
    },

    async unpublishSite(slug) {
      need();
      const db = load();
      const s = (db.sites || []).find((x) => x.slug === slug);
      if (!s) return;
      const c = db.classes.find((x) => x.id === s.classId);
      if (s.authorId !== me.id && !teaches(c, db)) throw new Error('Not allowed');
      db.sites = db.sites.filter((x) => x.slug !== slug);
      save(db);
    },

    async usageStats() {
      need('admin');
      const db = load();
      const owner = me.role === 'owner';
      const cls = db.classes.filter((c) => owner || (c.orgId || null) === (me.orgId || null));
      const ids = new Set(cls.map((c) => c.id));
      const enr = db.enrollments.filter((e) => ids.has(e.classId) && (e.kind || 'student') === 'student');
      const ws = new Map(enr.map((e) => [e.id, e.studentId]));
      const att = (db.attendance || []).filter((a) => ws.has(a.workspaceId));
      const day = (n) => localDay(new Date(Date.now() - n * 86400000));
      const active = (from) => new Set(att.filter((a) => a.day >= from).map((a) => ws.get(a.workspaceId))).size;
      const byDay = {};
      for (const a of att.filter((x) => x.day >= day(29))) (byDay[a.day] ||= new Set()).add(ws.get(a.workspaceId));
      return {
        scope: owner ? 'all' : 'school',
        schools: owner ? (db.orgs || []).length : null,
        classes: cls.length,
        teachers: db.users.filter((u) => (u.role === 'teacher' || u.role === 'admin') && (owner || (u.orgId || null) === (me.orgId || null))).length,
        students: new Set(enr.map((e) => e.studentId)).size,
        activeToday: active(day(0)),
        active7: active(day(6)),
        active30: active(day(29)),
        handIns30: (db.submissions || []).filter((s) => ids.has(s.classId) && s.turnedInAt && s.turnedInAt >= new Date(Date.now() - 30 * 86400000).toISOString()).length,
        sites: (db.sites || []).filter((s) => ids.has(s.classId)).length,
        byDay: Object.entries(byDay).sort().map(([d, set]) => ({ day: d, students: set.size })),
        bySchool: owner
          ? [...new Set(db.classes.map((c) => c.orgId || null))].map((o) => ({
              name: (db.orgs || []).find((x) => x.id === o)?.name || 'No school or CCA',
              classes: db.classes.filter((c) => (c.orgId || null) === o).length,
              students: new Set(db.enrollments.filter((e) => db.classes.some((c) => c.id === e.classId && (c.orgId || null) === o) && (e.kind || 'student') === 'student').map((e) => e.studentId)).size,
            }))
          : null,
      };
    },

    // badges & points, the same way as the database's class_progress
    async classProgress(classId) {
      need();
      const db = load();
      const c = db.classes.find((x) => x.id === classId);
      if (!c) return { showLeaderboard: false, students: [] };
      const teacher = teaches(c, db);
      if (!teacher && !db.enrollments.some((e) => e.classId === classId && e.studentId === me.id)) return { showLeaderboard: false, students: [] };
      const rows = db.enrollments
        .filter((e) => e.classId === classId && (e.kind || 'student') === 'student')
        .map((e) => {
          const subs = (db.submissions || []).filter((s) => s.classId === classId && s.studentId === e.studentId);
          const a = (id) => (db.assignments || []).find((x) => x.id === id) || {};
          const handed = subs.filter((s) => s.status !== 'working');
          const onTime = handed.filter((s) => !a(s.assignmentId).dueAt || s.turnedInAt <= a(s.assignmentId).dueAt).length;
          const returned = subs.filter((s) => s.status === 'returned' && s.score != null && a(s.assignmentId).points > 0);
          const markPoints = returned.reduce((n, s) => n + Math.min(Math.round((10 * s.score) / a(s.assignmentId).points), 10), 0);
          const days = (db.attendance || []).filter((x) => x.workspaceId === e.id).length;
          const dl = (db.daily || []).filter((x) => x.studentId === e.studentId);
          const daily = dl.filter((x) => x.correct).length;
          const kd = (db.kudos || []).filter((k) => k.classId === classId && k.toId === e.studentId);
          return {
            studentId: e.studentId, displayName: db.users.find((u) => u.id === e.studentId)?.displayName || '',
            handIns: handed.length, onTime, perfect: returned.filter((s) => s.score >= a(s.assignmentId).points).length,
            quizzes: handed.filter((s) => a(s.assignmentId).kind === 'quiz').length, days, daily, streak: streakOf(dl, localDay(new Date())), kudos: kd.length, helped: kd.filter((k) => k.reason === 'helped').length,
            points: 10 * handed.length + 5 * onTime + markPoints + 2 * days + daily + 2 * kd.length,
          };
        })
        .sort((x, y) => y.points - x.points || x.displayName.localeCompare(y.displayName));
      const show = !!c.showLeaderboard;
      return {
        showLeaderboard: show,
        students: rows
          .filter((r) => teacher || r.studentId === me.id || show)
          .map((r) => (teacher || r.studentId === me.id ? { ...r, me: r.studentId === me.id } : { displayName: r.displayName, points: r.points })),
      };
    },

    async setupStatus() {
      return { demo: true };
    },

    // ---- classwork: topics and order, join code ----
    async classTopics(classId) {
      need();
      const db = load();
      const c = db.classes.find((x) => x.id === classId);
      if (!c || !(teaches(c, db) || db.enrollments.some((e) => e.classId === classId && e.studentId === me.id))) return [];
      return [...(c.topics || [])];
    },

    async setClasswork(classId, topics, order) {
      const db = load();
      const c = ownClass(db, classId);
      c.topics = [...new Set((topics || []).map((t) => String(t || '').trim()).filter((t) => t && t.length <= 60))].slice(0, 40);
      for (const x of order || []) {
        const a = (db.assignments || []).find((y) => y.id === x.id && y.classId === classId);
        if (!a) continue;
        a.topic = String(x.topic || '').trim() || null;
        if (Number.isFinite(x.position)) a.position = x.position;
      }
      save(db);
    },

    async classGrading(classId) {
      need();
      const db = load();
      const c = db.classes.find((x) => x.id === classId);
      if (!c || !(teaches(c, db) || db.enrollments.some((e) => e.classId === classId && e.studentId === me.id))) return {};
      return structuredClone(c.grading || {});
    },

    async setGrading(classId, g) {
      const db = load();
      const c = ownClass(db, classId);
      const cats = g?.categories || [];
      const pers = g?.periods || [];
      if (cats.length > 12 || pers.length > 8) throw new Error('Up to 12 categories and 8 grading periods');
      if (cats.reduce((n, x) => n + (Number(x.weight) || 0), 0) > 100) throw new Error('The category weights add up to more than 100%');
      if (JSON.stringify(g).length > 8000) throw new Error('Bad grading settings');
      c.grading = structuredClone(g);
      save(db);
    },

    async resetJoinCode(classId) {
      const db = load();
      const c = ownClass(db, classId);
      let joinCode;
      do {
        joinCode = Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
      } while (db.classes.some((x) => x.joinCode === joinCode));
      c.joinCode = joinCode;
      save(db);
      return joinCode;
    },

    async setMeetLink(classId, link) {
      const db = load();
      const c = ownClass(db, classId);
      const v = String(link || '').trim();
      if (v && !/^https:\/\/[^\s<>"]{4,400}$/.test(v)) throw new Error('The link must start with https://');
      c.meetLink = v || null;
      save(db);
    },

    async setClassBackdrop(classId, backdrop) {
      const db = load();
      const c = ownClass(db, classId);
      if (backdrop && !/^[a-z]{2,20}$/.test(backdrop)) throw new Error('Pick one of the backdrops');
      c.backdrop = backdrop || null;
      save(db);
    },

    async setJoinOpen(classId, open) {
      const db = load();
      ownClass(db, classId).joinOpen = !!open;
      save(db);
    },

    async setJoinCode(classId, code) {
      need('admin');
      const db = load();
      const c = db.classes.find((x) => x.id === classId);
      if (!c || !adminOf(c.orgId)) throw new Error('Class not found');
      const v = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (v.length < 4 || v.length > 20) throw new Error('A join code must have 4 to 20 letters or numbers');
      if (db.classes.some((x) => x.joinCode === v && x.id !== classId)) throw new Error(`Another class already uses the code ${v}`);
      c.joinCode = v;
      save(db);
      return { id: classId, joinCode: v };
    },

    async setClassTeacher(classId, teacherId) {
      need('admin');
      const db = load();
      const c = db.classes.find((x) => x.id === classId);
      if (!c || !adminOf(c.orgId)) throw new Error('Class not found');
      const t = db.users.find((u) => u.id === teacherId);
      if (!isStaff(t) || !adminOf(t.orgId)) throw new Error('That person is not a teacher');
      c.teacherId = teacherId;
      db.classTeachers = (db.classTeachers || []).filter((x) => !(x.classId === classId && x.teacherId === teacherId));
      save(db);
      return { id: classId, teacherId };
    },

    async teacherWorkspace(classId) {
      const db = load();
      ownClass(db, classId);
      let e = db.enrollments.find((x) => x.classId === classId && x.studentId === me.id);
      if (!e) {
        e = { id: uid(), classId, studentId: me.id, kind: 'teacher' };
        db.enrollments.push(e);
        db.files[e.id] = { ...(db.classFiles?.[classId] || {}) };
        save(db);
      }
      return e.id;
    },

    async joinClass(code, orgId = null) {
      need('student');
      const db = load();
      const c = db.classes.find((x) => x.joinCode === code.toUpperCase().replace(/[^A-Z0-9]/g, '') && (!orgId || x.orgId === orgId));
      if (!c) throw new Error('No class found with that code');
      if (teaches(c, db)) throw new Error('You teach this class, so you cannot join it as a student');
      if (c.joinOpen === false && !db.enrollments.some((e) => e.classId === c.id && e.studentId === me.id)) throw new Error('Joining this class is turned off. Ask your teacher.');
      if (c.archivedAt && !db.enrollments.some((e) => e.classId === c.id && e.studentId === me.id)) throw new Error("This class has ended. Ask your teacher for the code of this term's class.");
      if (!db.enrollments.some((e) => e.classId === c.id && e.studentId === me.id)) {
        const e = { id: uid(), classId: c.id, studentId: me.id };
        db.enrollments.push(e);
        db.files[e.id] = { ...(db.classFiles?.[c.id] || {}) }; // a copy of the starter files
        save(db);
      }
    },

    async removeStudent(workspaceId) {
      need('teacher');
      const db = load();
      if (access(db, workspaceId)?.role !== 'teacher') throw new Error('Not found');
      db.enrollments = db.enrollments.filter((e) => e.id !== workspaceId);
      delete db.files[workspaceId];
      save(db);
    },

    async getWorkspace(id) {
      need();
      const db = load();
      const a = access(db, id);
      if (!a) throw new Error('Workspace not found');
      return {
        id,
        classId: a.c.id,
        className: a.c.name,
        studentId: a.e.studentId,
        studentName: db.users.find((u) => u.id === a.e.studentId)?.displayName || '',
        role: a.role,
        kind: a.e.kind || 'student',
        features: (db.orgs || []).find((o) => o.id === a.c.orgId)?.features || {},
        quiet: featOn(orgOf(db, a.c.id), 'quiethours') ? orgOf(db, a.c.id)?.safety?.quiet || null : null,
        archived: !!a.c.archivedAt,
      };
    },

    async listFiles(workspaceId) {
      const db = load();
      if (!access(db, workspaceId)) throw new Error('Workspace not found');
      return Object.entries(db.files[workspaceId] || {}).map(([path, content]) => ({ path, content }));
    },

    async saveFile(workspaceId, path, content) {
      const db = load();
      const acc = access(db, workspaceId);
      if (!acc) throw new Error('Not allowed');
      if (acc.role === 'student' && (acc.e.kind || 'student') === 'student' && acc.c.archivedAt) throw new Error('This class has ended, so its workspace is read-only. Download your files to keep them.');
      if (acc.role === 'student' && (acc.e.kind || 'student') === 'student' && featOn(orgOf(db, acc.c.id), 'quiethours') && quietNow(orgOf(db, acc.c.id)?.safety?.quiet)) {
        throw new Error('Quiet hours: your school has ClassCode resting right now. Your work is safe; try again later.');
      }
      keepVersion(db, workspaceId, path, db.files[workspaceId]?.[path], content, false);
      (db.files[workspaceId] ||= {})[path] = content;
      ((db.fileTimes ||= {})[workspaceId] ||= {})[path] = new Date().toISOString();
      save(db);
    },

    async deleteFile(workspaceId, path) {
      const db = load();
      if (!access(db, workspaceId)) throw new Error('Not allowed');
      keepVersion(db, workspaceId, path, db.files[workspaceId]?.[path], null, true);
      if (db.files[workspaceId]) delete db.files[workspaceId][path];
      save(db);
    },

    // ---- 🔒 hidden checks: the same comparison the database does (check_hidden) ----
    async hiddenChecks(id) {
      need();
      const db = load();
      const a = (db.assignments || []).find((x) => x.id === id);
      if (!a) return [];
      const teacher = db.classes.some((c) => c.id === a.classId && c.teacherId === me.id) || isAdmin(me);
      if (!teacher && !(isOpen(a, me.id) && db.enrollments.some((e) => e.classId === a.classId && e.studentId === me.id))) return [];
      return (db.keys?.[id]?.__hidden || []).map((t) => ({ id: t.id, name: t.name || null, input: t.input }));
    },
    async checkHidden(id, outputs) {
      need('student');
      const db = load();
      const a = (db.assignments || []).find((x) => x.id === id && x.kind === 'code' && isOpen(x, me.id));
      if (!a || !db.enrollments.some((e) => e.classId === a.classId && e.studentId === me.id && (e.kind || 'student') === 'student')) throw new Error('Assignment not found');
      const hidden = db.keys?.[id]?.__hidden || [];
      if (!hidden.length) throw new Error('This assignment has no hidden checks');
      const norm = (t) => String(t ?? '').replace(/\r/g, '').replace(/[ \t]+(\n|$)/g, '$1').replace(/^[\s]+|[\s]+$/g, '');
      const rec = ((db.challenges ||= {})[id] ||= {})[me.id] || { passed: 0, total: 0, tries: 0, bestAt: new Date().toISOString() };
      if (rec.tries >= 300) throw new Error('That is a lot of tries! Ask your teacher to look at your code with you.');
      const results = hidden.map((t, i) => {
        const got = norm(outputs?.[t.id]);
        const want = norm(t.expected);
        const pass = t.match === 'contains' ? got.includes(want) : got === want;
        const why = pass ? null : !got ? 'nothing' : got.toLowerCase() === want.toLowerCase() ? 'case' : got.replace(/\s/g, '') === want.replace(/\s/g, '') ? 'space' : got.includes(want) ? 'extra' : want.startsWith(got) ? 'missing' : got.split('\n').length !== want.split('\n').length ? 'lines' : 'different';
        return { id: t.id, name: t.name || `Hidden check ${i + 1}`, input: t.input, pass, why };
      });
      const passed = results.filter((r) => r.pass).length;
      if (passed > rec.passed) rec.bestAt = new Date().toISOString();
      Object.assign(rec, { passed: Math.max(rec.passed, passed), total: hidden.length, tries: rec.tries + 1 });
      db.challenges[id][me.id] = rec;
      save(db);
      return { passed, total: hidden.length, results };
    },
    async challengeBoard(id) {
      need();
      const db = load();
      const a = (db.assignments || []).find((x) => x.id === id);
      const teacher = a && (db.classes.some((c) => c.id === a.classId && c.teacherId === me.id) || isAdmin(me));
      if (!a || !(teacher || (a.settings?.board && isOpen(a, me.id) && db.enrollments.some((e) => e.classId === a.classId && e.studentId === me.id)))) throw new Error('Leaderboard not found');
      return Object.entries(db.challenges?.[id] || {})
        .map(([sid, r]) => ({ studentId: teacher || sid === me.id ? sid : null, name: db.users.find((u) => u.id === sid)?.displayName || 'Student', passed: r.passed, total: r.total, tries: r.tries, at: r.bestAt, me: sid === me.id }))
        .sort((x, y) => y.passed - x.passed || x.at.localeCompare(y.at));
    },

    // Every version of every file, oldest first, with the same paste / pause flags the database works out.
    async workspaceTimeline(workspaceId) {
      need();
      const db = load();
      const e = db.enrollments.find((x) => x.id === workspaceId);
      if (!e) throw new Error('Workspace not found');
      ownClass(db, e.classId);
      const snaps = [];
      for (const [path, list] of Object.entries(db.versions?.[workspaceId] || {})) for (const v of list) snaps.push({ path, content: v.content, deleted: !!v.deleted, at: v.savedAt });
      for (const [path, content] of Object.entries(db.files[workspaceId] || {}))
        if (!path.endsWith('/') && !String(content).startsWith('data:') && content.length <= 300000) snaps.push({ path, content, deleted: false, at: db.fileTimes?.[workspaceId]?.[path] || new Date().toISOString() });
      snaps.sort((a, b) => a.at.localeCompare(b.at) || a.path.localeCompare(b.path));
      const lastOf = new Map();
      let prevAt = null;
      return snaps.map((s) => {
        const before = lastOf.get(s.path);
        const delta = s.content.length - (before ? before.content.length : 0);
        const gapFile = before ? (Date.parse(s.at) - Date.parse(before.at)) / 1000 : null;
        const gap = prevAt ? (Date.parse(s.at) - Date.parse(prevAt)) / 1000 : null;
        lastOf.set(s.path, s);
        prevAt = s.at;
        const flag = delta >= 200 && gapFile > 0 && delta / gapFile > 3 ? 'paste' : (gap || 0) >= 600 ? 'pause' : null;
        return { ...s, delta, lines: s.content.split('\n').length, flag, gap };
      });
    },

    async fileHistory(workspaceId, path) {
      const db = load();
      if (!access(db, workspaceId)) throw new Error('Workspace not found');
      return (db.versions?.[workspaceId]?.[path] || []).slice().reverse();
    },

    // ---- class controls ----
    async classState(classId) {
      need();
      const db = load();
      const c = db.classes.find((x) => x.id === classId);
      if (!c) return null;
      return { locked: !!c.locked, lockMessage: c.lockMessage || '', testMode: !!c.testMode, timerEnd: c.timerEnd || null, timerLabel: c.timerLabel || '', showLeaderboard: !!c.showLeaderboard, objective: c.objective || '', steps: c.steps || [], problems: c.problems || [], timetable: c.timetable || {} };
    },

    async setClassState(classId, changes) {
      const db = load();
      const c = ownClass(db, classId);
      for (const k of ['locked', 'lockMessage', 'testMode', 'timerEnd', 'timerLabel', 'showLeaderboard', 'objective']) if (changes[k] !== undefined) c[k] = k === 'objective' ? String(changes[k] || '').slice(0, 300) : changes[k];
      if (Array.isArray(changes.steps)) {
        if (changes.steps.length > 8 || JSON.stringify(changes.steps).length > 30000) throw new Error('At most 8 steps');
        c.steps = changes.steps;
      }
      if (changes.timetable && typeof changes.timetable === 'object') {
        const t = changes.timetable;
        if (!Array.isArray(t.lessons) || t.lessons.length > 40 || JSON.stringify(t).length > 8000) throw new Error('At most 40 lessons');
        c.timetable = { on: !!t.on, tz: String(t.tz || 'Asia/Bangkok').slice(0, 60), early: Math.max(0, Math.min(30, Number(t.early) || 0)), lessons: t.lessons };
      }
      if (Array.isArray(changes.problems)) {
        if (changes.problems.length > 20 || JSON.stringify(changes.problems).length > 60000) throw new Error('At most 20 problems');
        c.problems = changes.problems;
      }
      save(db);
      return this.classState(classId);
    },

    async markPresent(workspaceId) {
      const db = load();
      const e = db.enrollments.find((x) => x.id === workspaceId && x.studentId === me?.id && (x.kind || 'student') === 'student');
      if (!e) return;
      const now = new Date();
      const day = localDay(now);
      db.attendance ||= [];
      let a = db.attendance.find((x) => x.workspaceId === workspaceId && x.day === day);
      if (!a) db.attendance.push((a = { workspaceId, day, firstSeen: now.toISOString(), lastSeen: now.toISOString(), minutes: 0 }));
      else {
        a.minutes += Math.min(Math.max(Math.floor((now - new Date(a.lastSeen)) / 60000), 0), 6);
        a.lastSeen = now.toISOString();
      }
      save(db);
    },

    async attendance(classId, days = 14) {
      const db = load();
      ownClass(db, classId);
      const ws = new Set(db.enrollments.filter((e) => e.classId === classId).map((e) => e.id));
      const from = localDay(new Date(Date.now() - days * 86400000));
      return (db.attendance || []).filter((a) => ws.has(a.workspaceId) && a.day >= from);
    },

    async listInvites(classId) {
      const db = load();
      ownClass(db, classId);
      return (db.invites || []).filter((i) => i.classId === classId).map(({ email, name, createdAt }) => ({ email, name, createdAt }));
    },

    async addInvites(classId, people) {
      const db = load();
      ownClass(db, classId);
      db.invites ||= [];
      let added = 0;
      for (const p of people) {
        const email = String(p.email || '').trim().toLowerCase();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error(`Not an email address: ${p.email}`);
        if (db.invites.some((i) => i.classId === classId && i.email === email)) continue;
        db.invites.push({ classId, email, name: String(p.name || '').slice(0, 60), createdAt: new Date().toISOString() });
        added++;
      }
      save(db);
      return { added };
    },

    async removeInvite(classId, email) {
      const db = load();
      ownClass(db, classId);
      db.invites = (db.invites || []).filter((i) => !(i.classId === classId && i.email === email));
      save(db);
    },

    async claimInvites() {
      if (!me || (me.role !== 'student' && me.role !== 'teacher')) return 0;
      const db = load();
      let n = 0;
      for (const inv of (db.invites || []).filter((i) => i.email === me.email)) {
        if (db.classes.some((c) => c.id === inv.classId && !teaches(c, db)) && !db.enrollments.some((e) => e.classId === inv.classId && e.studentId === me.id)) {
          const e = { id: uid(), classId: inv.classId, studentId: me.id };
          db.enrollments.push(e);
          db.files[e.id] = { ...(db.classFiles?.[inv.classId] || {}) };
          n++;
        }
      }
      db.invites = (db.invites || []).filter((i) => i.email !== me.email);
      save(db);
      return n;
    },

    channel(name) {
      const bc = new BroadcastChannel('classcode:' + name);
      const handlers = new Map();
      const peers = new Map(); // id -> { state, seen }
      const self = uid();
      let tracked = null;
      let presenceCb = null;
      const emitPresence = () => presenceCb?.([...peers.values()].map((p) => p.state));
      const beat = () => tracked && bc.postMessage({ event: '__here', payload: { id: self, state: tracked } });
      const timer = setInterval(() => {
        beat();
        const cutoff = Date.now() - 5000;
        let changed = false;
        for (const [id, p] of peers) if (p.seen < cutoff) changed = peers.delete(id) || changed;
        if (changed) emitPresence();
      }, 2000);
      bc.onmessage = ({ data }) => {
        if (data.event === '__here') {
          const before = peers.get(data.payload.id);
          peers.set(data.payload.id, { state: data.payload.state, seen: Date.now() });
          if (!before || JSON.stringify(before.state) !== JSON.stringify(data.payload.state)) emitPresence();
        } else if (data.event === '__gone') {
          if (peers.delete(data.payload.id)) emitPresence();
        } else if (data.event === '__who') beat();
        else handlers.get(data.event)?.(data.payload);
      };
      return {
        ready: Promise.resolve(),
        on: (event, cb) => handlers.set(event, cb),
        send: (event, payload) => bc.postMessage({ event, payload }),
        track(state) {
          tracked = state;
          beat();
        },
        untrack() {
          tracked = null;
          bc.postMessage({ event: '__gone', payload: { id: self } });
        },
        onPresence(cb) {
          presenceCb = cb;
          bc.postMessage({ event: '__who' });
        },
        close() {
          clearInterval(timer);
          if (tracked) bc.postMessage({ event: '__gone', payload: { id: self } });
          bc.close();
        },
      };
    },
  };
}
