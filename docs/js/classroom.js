// 🎓 Google Classroom: bring a class list in, post ClassCode work to a Classroom class,
// and send marks back. Runs in the teacher's browser with their own Google permission
// (asked for once per tab, nothing is stored on a server). Uses GOOGLE_CLIENT_ID from
// config.js and only these Classroom permissions (no Gmail or Drive):
const SCOPES = [
  'https://www.googleapis.com/auth/classroom.courses.readonly', // the teacher's classes
  'https://www.googleapis.com/auth/classroom.rosters.readonly', // who is in them
  'https://www.googleapis.com/auth/classroom.profile.emails', // students' emails, to match accounts
  'https://www.googleapis.com/auth/classroom.coursework.students', // post work and marks
];

import { GOOGLE_CLIENT_ID } from '../config.js';
import { h } from './assignments.js';

const API = 'https://classroom.googleapis.com/v1';
const errorBox = () => h('p', { class: 'error', role: 'alert', hidden: true });
const showError = (box, e) => {
  box.textContent = e.message;
  box.hidden = false;
};

let gis = null;
const loadGis = () =>
  (gis ||= new Promise((resolve, reject) => {
    if (window.google?.accounts?.oauth2) return resolve();
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.onload = resolve;
    s.onerror = () => {
      gis = null;
      reject(new Error("Couldn't reach Google (accounts.google.com). Check the internet connection."));
    };
    document.head.append(s);
  }));

let token = null;
async function classroomToken(hint) {
  if (token && token.expires > Date.now() + 60_000) return token.value;
  if (!GOOGLE_CLIENT_ID) throw new Error('Google Classroom needs GOOGLE_CLIENT_ID in config.js (see README.md).');
  await loadGis();
  return new Promise((resolve, reject) => {
    const client = google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: SCOPES.join(' '),
      hint,
      callback: (r) => {
        if (r.error) return reject(new Error(r.error_description || r.error));
        if (!google.accounts.oauth2.hasGrantedAllScopes(r, ...SCOPES)) return reject(new Error('Google Classroom needs every box ticked on the Google screen. Try again and tick them all.'));
        token = { value: r.access_token, expires: Date.now() + Number(r.expires_in || 3600) * 1000 };
        resolve(token.value);
      },
      error_callback: (e) => reject(new Error(e?.type === 'popup_closed' ? 'The Google window was closed before you allowed it.' : e?.message || 'Google sign-in failed')),
    });
    client.requestAccessToken();
  });
}

/** One Classroom API call; follows pages for lists. */
async function gc(path, { method = 'GET', body, hint, list } = {}) {
  const t = await classroomToken(hint);
  const out = [];
  let pageToken = '';
  for (let i = 0; i < 50; i++) {
    const url = `${API}${path}${list ? `${path.includes('?') ? '&' : '?'}pageSize=100${pageToken ? `&pageToken=${pageToken}` : ''}` : ''}`;
    const r = await fetch(url, { method, headers: { Authorization: `Bearer ${t}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      if (r.status === 401) token = null;
      const msg = data.error?.message || `Google Classroom said ${r.status}`;
      if (/ProjectPermissionDenied|@ProjectPermissionDenied/.test(msg)) throw new Error('Marks can only be sent to Classroom work that was posted from ClassCode.');
      if (/has not been used|is disabled/.test(msg)) throw new Error('The Google Classroom API is not turned on for this ClassCode site yet (see README.md, Google Classroom).');
      throw new Error(msg);
    }
    if (!list) return data;
    out.push(...(data[list] || []));
    if (!data.nextPageToken) break;
    pageToken = encodeURIComponent(data.nextPageToken);
  }
  return out;
}

const courses = (hint) => gc('/courses?teacherId=me&courseStates=ACTIVE', { list: 'courses', hint });
const students = (courseId) => gc(`/courses/${courseId}/students`, { list: 'students' });

/** "Due 25 Dec 23:59" in Classroom's form (UTC). */
const dueParts = (iso) => {
  if (!iso) return {};
  const d = new Date(iso);
  return { dueDate: { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() }, dueTime: { hours: d.getUTCHours(), minutes: d.getUTCMinutes() } };
};

const LINK_KEY = (cid) => `classcode_gc_course_${cid}`;
const remembered = (cid) => {
  try {
    return localStorage.getItem(LINK_KEY(cid)) || '';
  } catch {
    return '';
  }
};
const remember = (cid, id) => {
  try {
    localStorage.setItem(LINK_KEY(cid), id);
  } catch {}
};

export function classroomView({ backend, page, classId, me }) {
  const err = errorBox();
  const status = h('p', { class: 'small', role: 'status' });
  const pick = h('select', { 'aria-label': 'Google Classroom class', disabled: true }, h('option', { value: '' }, 'Connect to see your classes'));
  const body = h('div', { class: 'gc-body', hidden: true });
  let list = [];
  let roster = null; // Classroom students of the picked class
  let gb = null;
  let cls = null;

  const say = (t) => (status.textContent = t);
  const run = (fn) => async (e) => {
    const btn = e?.currentTarget;
    err.hidden = true;
    if (btn) btn.disabled = true;
    try {
      await fn();
    } catch (x) {
      showError(err, x);
    }
    if (btn) btn.disabled = false;
  };

  const connect = run(async () => {
    say('Asking Google…');
    list = await courses(me.email);
    if (!list.length) {
      say('');
      throw new Error('No active Google Classroom classes where you are a teacher.');
    }
    pick.replaceChildren(...list.map((c) => h('option', { value: c.id }, `${c.name}${c.section ? ` · ${c.section}` : ''}`)));
    const rem = remembered(classId);
    pick.value = list.some((c) => c.id === rem) ? rem : list.find((c) => c.name.trim().toLowerCase() === cls?.name.trim().toLowerCase())?.id || list[0].id;
    pick.disabled = false;
    body.hidden = false;
    connectBtn.hidden = true;
    roster = null;
    say(`✓ Connected: ${list.length} Google Classroom class${list.length === 1 ? '' : 'es'}.`);
    drawWork();
  });
  pick.onchange = () => {
    remember(classId, pick.value);
    roster = null;
    drawWork();
  };
  const getRoster = async () => (roster ||= await students(pick.value));

  // ---- 1. students ----
  const importOut = h('div', {});
  const importStudents = run(async () => {
    say('Reading the class list…');
    const st = await getRoster();
    const people = st.map((s) => ({ email: s.profile?.emailAddress || '', name: s.profile?.name?.fullName || '' })).filter((p) => p.email);
    const already = new Set(gb.students.map((s) => (s.email || '').toLowerCase()));
    const fresh = people.filter((p) => !already.has(p.email.toLowerCase()));
    if (!fresh.length) {
      say('');
      return importOut.replaceChildren(h('p', { class: 'small' }, `✓ All ${people.length} students are already in this ClassCode class.`));
    }
    if (!confirm(`Add ${fresh.length} student${fresh.length === 1 ? '' : 's'} from Google Classroom?\n\nThey join this class the first time they sign in to ClassCode with Google (their school account).`)) return say('');
    const r = await backend.addInvites(classId, fresh);
    remember(classId, pick.value);
    say('');
    importOut.replaceChildren(h('p', { class: 'small ok-line' }, `✓ ${r.added ?? fresh.length} added. They join when they sign in with Google.`), h('ul', { class: 'small' }, fresh.slice(0, 40).map((p) => h('li', {}, `${p.name} · ${p.email}`))));
  });

  // ---- 2. post work ----
  const workOut = h('div', {});
  const workList = h('div', {});
  const posted = (a) => a.settings?.gclassroom?.[pick.value];
  const linkFor = (a) => new URL(`#/assignment/${a.id}`, location.href).href;
  const postWork = (a) =>
    run(async () => {
      const full = await backend.getAssignment(a.id);
      const cw = await gc(`/courses/${pick.value}/courseWork`, {
        method: 'POST',
        body: {
          title: a.title.slice(0, 3000),
          description: `${(full.instructions || '').replace(/[#*_`>]/g, '').slice(0, 2500)}\n\nOpen it in ClassCode: ${linkFor(a)}`.trim(),
          materials: [{ link: { url: linkFor(a), title: `${a.title} (ClassCode)` } }],
          workType: 'ASSIGNMENT',
          state: 'PUBLISHED',
          ...(Number(a.points) > 0 ? { maxPoints: Number(a.points) } : {}),
          ...dueParts(a.dueAt),
        },
      });
      // remember it on the ClassCode assignment, to send marks to it later
      const { mine, hintCount, className, classId: _c, position, createdAt, assignees, ...rest } = full;
      const settings = { ...(full.settings || {}), gclassroom: { ...(full.settings?.gclassroom || {}), [pick.value]: cw.id } };
      await backend.saveAssignment(classId, { ...rest, settings, key: full.key || undefined, hints: full.hints || [], assignees });
      a.settings = settings;
      remember(classId, pick.value);
      workOut.replaceChildren(h('p', { class: 'small ok-line' }, '✓ Posted to Google Classroom. ', cw.alternateLink ? h('a', { href: cw.alternateLink, target: '_blank', rel: 'noopener' }, 'Open it in Classroom ↗') : ''));
      drawWork();
    });

  // ---- 3. send marks ----
  const sendMarks = (a) =>
    run(async () => {
      const cwId = posted(a);
      say('Matching students…');
      const st = await getRoster();
      const byUser = new Map(st.map((s) => [s.userId, (s.profile?.emailAddress || '').toLowerCase()]));
      const subs = await gc(`/courses/${pick.value}/courseWork/${cwId}/studentSubmissions`, { list: 'studentSubmissions' });
      const fresh = await backend.gradebook(classId);
      const byEmail = new Map(fresh.students.map((s) => [(s.email || '').toLowerCase(), s.studentId]));
      let sent = 0;
      let skipped = 0;
      for (const s of subs) {
        const sid = byEmail.get(byUser.get(s.userId) || '');
        const mine = sid && fresh.submissions.find((x) => x.assignmentId === a.id && x.studentId === sid);
        if (mine?.score == null) {
          skipped++;
          continue;
        }
        const grade = Math.max(0, Number(mine.score));
        await gc(`/courses/${pick.value}/courseWork/${cwId}/studentSubmissions/${s.id}?updateMask=draftGrade,assignedGrade`, { method: 'PATCH', body: { draftGrade: grade, assignedGrade: grade } });
        sent++;
      }
      say('');
      workOut.replaceChildren(h('p', { class: 'small ok-line' }, `✓ Sent ${sent} mark${sent === 1 ? '' : 's'} to Google Classroom${skipped ? ` (${skipped} without a mark yet, or not matched by email)` : ''}. Return the work in Classroom when you are ready for students to see them there.`));
    });

  const drawWork = () => {
    if (!gb) return;
    const work = gb.assignments.filter((a) => a.published !== false);
    workList.replaceChildren(
      work.length
        ? h(
            'table',
            { class: 'grid-table gc-table' },
            h('thead', {}, h('tr', {}, h('th', {}, 'ClassCode work'), h('th', {}, 'In Google Classroom'), h('th', {}, ''))),
            h(
              'tbody',
              {},
              work.map((a) =>
                h(
                  'tr',
                  {},
                  h('td', {}, a.title, a.dueAt ? h('div', { class: 'muted small' }, `Due ${new Date(a.dueAt).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`) : ''),
                  h('td', { class: 'small' }, posted(a) ? '✓ Posted' : '–'),
                  h('td', {}, h('div', { class: 'row' }, posted(a) ? h('button', { class: 'btn small primary', type: 'button', onclick: sendMarks(a) }, '⬆ Send marks') : h('button', { class: 'btn small', type: 'button', onclick: postWork(a) }, '📤 Post'))),
                ),
              ),
            ),
          )
        : h('p', { class: 'muted small' }, 'No published work yet.'),
    );
  };

  const connectBtn = h('button', { class: 'btn primary', type: 'button', onclick: connect }, '🎓 Connect Google Classroom');
  Promise.all([backend.gradebook(classId), backend.getRoster(classId)])
    .then(([g, r]) => {
      gb = g;
      cls = r.class;
      title.textContent = `🎓 Google Classroom · ${cls.name}`;
    })
    .catch((e) => showError(err, e));
  const title = h('h2', {}, '🎓 Google Classroom');

  body.append(
    h('div', { class: 'card' }, h('h3', {}, '👥 Students'), h('p', { class: 'muted small' }, 'Add everyone in the Google Classroom class to this class. They join when they first sign in to ClassCode with Google.'), h('button', { class: 'btn', type: 'button', onclick: importStudents }, '⬇ Bring in the class list'), importOut),
    h('div', { class: 'card' }, h('h3', {}, '📤 Work and marks'), h('p', { class: 'muted small' }, 'Post ClassCode work to Classroom (with a link back and the due date). When it is marked here, send the marks to the Classroom gradebook. Classroom only lets ClassCode send marks to work it posted.'), workList, workOut),
  );

  return page(
    h('p', {}, h('a', { href: `#/class/${classId}` }, '← Back to the class')),
    title,
    h('p', { class: 'muted' }, 'Uses your own Google account in this browser tab. Nothing is changed in Classroom until you press a button here.'),
    h('div', { class: 'row' }, connectBtn, pick),
    status,
    err,
    body,
  );
}
