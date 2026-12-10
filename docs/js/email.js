// Emails to students, sent from the teacher's own Gmail, with {{tags}} filled
// in for each student ({{name}}, {{score}}, {{grade}}...).
//
// Sending uses Google's sign-in popup to get permission to send email (the
// gmail.send scope) for this browser tab only; nothing is stored. It needs
// GOOGLE_CLIENT_ID in config.js (see README.md, "Google sign-in and email").

/* global google */

import { GOOGLE_CLIENT_ID, SCHOOL_NAME } from '../config.js';
import { h, letter, percent, statusOf, when } from './assignments.js';
import { overallGrade } from './grading.js';

export const TAGS = [
  ['name', "Student's full name"],
  ['first_name', 'First name'],
  ['email', "Student's email"],
  ['class', 'Class name'],
  ['teacher', 'Your name'],
  ['school', 'School'],
  ['assignment', 'Assignment title'],
  ['score', 'Their mark'],
  ['max', 'Points it is out of'],
  ['percent', 'Mark as a percentage'],
  ['grade', 'Letter grade (A–F)'],
  ['status', 'Handed in / Missing / Returned...'],
  ['due', 'Due date'],
  ['feedback', 'Your written feedback'],
  ['average', 'Overall % in the class'],
  ['overall_grade', 'Overall letter grade'],
  ['missing_count', 'How many assignments are missing'],
  ['missing_list', 'Titles of missing assignments'],
  ['link', 'Link to ClassCode (to the assignment if one is picked)'],
  ['week_handed_in', 'Work handed in during the last 7 days'],
  ['week_marked', 'Marks given back in the last 7 days'],
  ['week_days', 'Days they coded in the last 7 days'],
  ['week_minutes', 'Minutes they coded in the last 7 days'],
  ['due_next_week', 'Work due in the next 7 days, not handed in yet'],
  ['week_news', "The class's announcements from the last 7 days"],
];

const num = (n) => (n == null ? '' : String(Math.round(Number(n) * 100) / 100));

/** Every tag's value for one student. `gb` is backend.gradebook(), `a` an assignment (optional). */
export function tagValues({ student, gb, a, className, teacherName, attendance = [], grading = {}, news = [] }) {
  const subOf = (aid) => gb.submissions.find((s) => s.assignmentId === aid && s.studentId === student.studentId);
  const s = a ? subOf(a.id) : null;
  const forThem = gb.assignments.filter((x) => !x.assignees?.length || x.assignees.includes(student.studentId));
  const missing = [];
  const dueSoon = [];
  const inAWeek = Date.now() + 7 * 86400000;
  for (const x of forThem) {
    const sx = subOf(x.id);
    const k = statusOf(x, sx, student.studentId).key;
    if (x.published === false) continue;
    if (k === 'missing') missing.push(x.title);
    else if (k === 'assigned' && x.dueAt && new Date(x.dueAt).getTime() <= inAWeek) dueSoon.push(`- ${x.title} (due ${when(x.dueAt)})`);
  }
  // the overall grade follows the class's grading settings (total points or weighted categories)
  const avg = overallGrade(forThem, (x) => subOf(x.id)?.score ?? null, grading).pct;
  const pct = a ? percent(s?.score, a.points) : null;
  const site = location.href.split(/[?#]/)[0].replace(/[^/]*$/, '');
  // the last 7 days, for the weekly summary
  const weekAgo = Date.now() - 7 * 86400000;
  const recent = (t) => t && new Date(t).getTime() >= weekAgo;
  const mine = gb.submissions.filter((x) => x.studentId === student.studentId);
  const titleOf = (id) => gb.assignments.find((x) => x.id === id);
  const handedIn = mine.filter((x) => recent(x.turnedInAt)).map((x) => `- ${titleOf(x.assignmentId)?.title || 'Assignment'}`);
  const marked = mine
    .filter((x) => x.status === 'returned' && recent(x.returnedAt || x.gradedAt))
    .map((x) => `- ${titleOf(x.assignmentId)?.title || 'Assignment'}: ${x.score == null ? 'returned' : `${num(x.score)} / ${num(titleOf(x.assignmentId)?.points)}`}`);
  const days = attendance.filter((x) => x.workspaceId === student.workspaceId && new Date(x.day).getTime() >= weekAgo - 86400000);
  return {
    name: student.displayName,
    first_name: (student.displayName || '').split(/\s+/)[0],
    email: student.email || '',
    class: className || '',
    teacher: teacherName || '',
    school: SCHOOL_NAME || '',
    assignment: a?.title || '',
    score: a ? (s?.score == null ? 'not marked yet' : num(s.score)) : '',
    max: a ? num(a.points) : '',
    percent: pct == null ? '' : `${pct}%`,
    grade: letter(pct),
    status: a ? statusOf(a, s).label : '',
    due: a?.dueAt ? when(a.dueAt) : '',
    feedback: s?.feedback || '',
    average: avg == null ? 'not marked yet' : `${avg}%`,
    overall_grade: letter(avg) || '–',
    missing_count: String(missing.length),
    missing_list: missing.length ? missing.map((t) => `- ${t}`).join('\n') : '(none)',
    link: a ? `${site}#/assignment/${a.id}` : site,
    week_handed_in: handedIn.length ? handedIn.join('\n') : '(nothing this week)',
    week_marked: marked.length ? marked.join('\n') : '(none this week)',
    week_days: String(days.length),
    week_minutes: String(days.reduce((n, x) => n + (Number(x.minutes) || 0), 0)),
    due_next_week: dueSoon.length ? dueSoon.join('\n') : '(nothing due)',
    week_news: (() => {
      const list = news.filter((x) => recent(x.createdAt)).map((x) => `- ${String(x.body || '').split('\n')[0].slice(0, 200)}`);
      return list.length ? list.join('\n') : '(no announcements this week)';
    })(),
  };
}

/** Replace {{tag}} with its value; unknown tags are left as they are. */
export function fillTags(text, values) {
  return String(text || '').replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (all, k) => (Object.hasOwn(values, k.toLowerCase()) ? values[k.toLowerCase()] : all));
}
export const unknownTags = (text) => [...new Set([...String(text || '').matchAll(/\{\{\s*([a-z_]+)\s*\}\}/gi)].map((m) => m[1].toLowerCase()).filter((k) => !TAGS.some(([t]) => t === k)))];

// ------------------------------------------------------------------ Gmail --

let gisLoading = null;
const loadGis = () =>
  (gisLoading ||= new Promise((resolve, reject) => {
    if (window.google?.accounts?.oauth2) return resolve();
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.onload = resolve;
    s.onerror = () => {
      gisLoading = null;
      reject(new Error("Couldn't reach Google (accounts.google.com). Check the internet connection."));
    };
    document.head.append(s);
  }));

let token = null; // { value, expires }
async function gmailToken(hint, force) {
  if (!force && token && token.expires > Date.now() + 60_000) return token.value;
  await loadGis();
  return new Promise((resolve, reject) => {
    const client = google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: 'https://www.googleapis.com/auth/gmail.send',
      hint,
      callback: (r) => {
        if (r.error) return reject(new Error(r.error_description || r.error));
        if (!google.accounts.oauth2.hasGrantedAllScopes(r, 'https://www.googleapis.com/auth/gmail.send')) return reject(new Error('Permission to send email was not given. Tick the box that lets ClassCode send email for you.'));
        token = { value: r.access_token, expires: Date.now() + Number(r.expires_in || 3600) * 1000 };
        resolve(token.value);
      },
      error_callback: (e) => reject(new Error(e?.type === 'popup_closed' ? 'The Google window was closed before you allowed sending.' : e?.message || 'Google sign-in failed')),
    });
    client.requestAccessToken({ prompt: force ? 'consent' : '' });
  });
}

const b64 = (s) => {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};
const header = (s) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`);
const address = (name, email) => (name ? `${header(name.replace(/["\\\r\n]/g, ''))} <${email}>` : email);

/** The raw RFC 2822 message Gmail expects (base64url). */
export function mimeMessage({ to, toName, subject, body }) {
  const text = b64(body.replace(/\r?\n/g, '\r\n')).replace(/.{76}/g, '$&\r\n');
  const msg = [`To: ${address(toName, to)}`, `Subject: ${header(subject.replace(/[\r\n]+/g, ' '))}`, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset="UTF-8"', 'Content-Transfer-Encoding: base64', '', text].join('\r\n');
  return b64(msg).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function sendOne(accessToken, message) {
  const r = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ raw: mimeMessage(message) }),
  });
  if (r.ok) return;
  let why = `${r.status}`;
  try {
    why = (await r.json()).error?.message || why;
  } catch {}
  const e = new Error(why);
  e.status = r.status;
  throw e;
}

// ----------------------------------------------------------------- dialog --

const TEMPLATES = {
  blank: { label: 'Blank', subject: '', body: 'Hi {{first_name}},\n\n\n\n{{teacher}}' },
  score: {
    label: 'Mark for an assignment',
    subject: '{{class}}: your mark for {{assignment}}',
    body: 'Hi {{first_name}},\n\nYour mark for {{assignment}} is {{score}} / {{max}} ({{percent}}, grade {{grade}}).\n\n{{feedback}}\n\nSee it here: {{link}}\n\n{{teacher}}',
  },
  missing: {
    label: 'Missing work reminder',
    subject: '{{class}}: work to hand in',
    body: 'Hi {{first_name}},\n\nYou have {{missing_count}} assignment(s) that are past their due date and not handed in yet:\n{{missing_list}}\n\nPlease hand them in as soon as you can: {{link}}\n\n{{teacher}}',
  },
  weekly: {
    label: '📬 Weekly summary',
    feature: 'weekly',
    subject: '{{class}}: your week in coding',
    body: 'Hi {{first_name}},\n\nHere is your week in {{class}}.\n\nDays you coded: {{week_days}} ({{week_minutes}} minutes)\n\nHanded in:\n{{week_handed_in}}\n\nMarks given back:\n{{week_marked}}\n\nStill to hand in ({{missing_count}}):\n{{missing_list}}\n\nOverall so far: {{average}} (grade {{overall_grade}})\n\nKeep it up!\n{{teacher}}',
  },
  guardians: {
    label: '👪 Weekly summary for families',
    feature: 'guardiansummary',
    subject: '{{class}}: weekly summary for {{name}}',
    body: 'Dear parent or guardian of {{name}},\n\nHere is the week in {{class}}.\n\nHanded in this week:\n{{week_handed_in}}\n\nMarks given back this week:\n{{week_marked}}\n\nDue in the next 7 days:\n{{due_next_week}}\n\nMissing work ({{missing_count}}):\n{{missing_list}}\n\nOverall so far: {{average}} (grade {{overall_grade}})\nDays in ClassCode this week: {{week_days}}\n\nClass announcements:\n{{week_news}}\n\nIf you have any questions, please reply to this email.\n\nKind regards,\n{{teacher}}',
  },
  parents: {
    label: '👪 Report for parents',
    subject: '{{class}}: progress report for {{name}}',
    body: 'Dear parent or guardian of {{name}},\n\nHere is how {{first_name}} is doing in {{class}}.\n\nOverall mark so far: {{average}} (grade {{overall_grade}})\nDays coding in the last week: {{week_days}} ({{week_minutes}} minutes)\n\nWork handed in this week:\n{{week_handed_in}}\n\nWork still to hand in ({{missing_count}}):\n{{missing_list}}\n\nIf you have any questions, please reply to this email.\n\nKind regards,\n{{teacher}}',
  },
  report: {
    label: 'Progress report',
    subject: '{{class}}: your progress',
    body: 'Hi {{first_name}},\n\nYour overall mark in {{class}} so far is {{average}} (grade {{overall_grade}}).\nMissing assignments: {{missing_count}}\n{{missing_list}}\n\n{{teacher}}',
  },
};

const SENT_KEY = (classId) => `classcode_guardian_sent_${classId}`;
/** When this browser last sent the weekly family summaries for a class (or null). */
export function guardianLastSent(classId) {
  try {
    return localStorage.getItem(SENT_KEY(classId));
  } catch {
    return null;
  }
}

/** preset 'guardians': the weekly family summary, to every student's parents. */
export async function openEmailDialog({ backend, classId, me, preset = null }) {
  const overlay = h('div', { class: 'overlay light email-overlay' });
  const card = h('div', { class: 'card email-dialog' }, h('p', { class: 'muted' }, 'Loading the class…'));
  overlay.append(card);
  document.body.append(overlay);
  const close = () => overlay.remove();
  overlay.addEventListener('click', (e) => e.target === overlay && !sending && close());
  let sending = false;
  let gb;
  let attendance = [];
  let grading = {};
  let news = [];
  let features = {};
  let className = '';
  try {
    const [roster, data, att, g, ann] = await Promise.all([
      backend.getRoster(classId),
      backend.gradebook(classId),
      backend.attendance(classId, 8).catch(() => []),
      backend.classGrading ? backend.classGrading(classId).catch(() => ({})) : {},
      backend.listAnnouncements(classId, 20).catch(() => []),
    ]);
    gb = data;
    attendance = att;
    grading = g || {};
    news = ann || [];
    features = roster.class.features || {};
    className = roster.class.name;
    // the gradebook has emails; older setups may only have them on the roster
    for (const st of gb.students) st.email ||= roster.students.find((x) => x.studentId === st.studentId)?.email || '';
  } catch (e) {
    card.replaceChildren(h('p', { class: 'error' }, e.message), h('button', { class: 'btn', onclick: close }, 'Close'));
    return;
  }

  const err = h('p', { class: 'error', role: 'alert', hidden: true });
  const fail = (e) => {
    err.textContent = e.message;
    err.hidden = false;
  };
  const who = h('select', {}, h('option', { value: 'all' }, 'Everyone in the class'), h('option', { value: 'pick' }, 'Students I choose'), h('option', { value: 'missing' }, 'Students who haven\'t handed in the assignment'), h('option', { value: 'below' }, 'Students below a mark on the assignment'), h('option', { value: 'anymissing' }, 'Students with any missing work'));
  // parents' addresses: typed by the teacher, kept only in this browser (never uploaded)
  const sendTo = h('select', { 'aria-label': 'Who receives it' }, h('option', { value: 'students' }, 'Students'), h('option', { value: 'parents' }, 'Parents'), h('option', { value: 'both' }, 'Students and parents'));
  const PKEY = `classcode_parents_${classId}`;
  const parentsBox = h('textarea', { rows: 3, hidden: true, 'aria-label': "Parents' email addresses", placeholder: "One student per line: the student's email or full name, then the parent's email\nalex@school.ac.th, mum@example.com, dad@example.com" });
  try {
    parentsBox.value = localStorage.getItem(PKEY) || '';
  } catch {}
  const parentsNote = h('p', { class: 'muted small', hidden: true }, "Parents' addresses are kept only in this browser, not in ClassCode.");
  const parentMap = () => {
    const m = new Map();
    for (const line of parentsBox.value.split('\n')) {
      const [who, ...rest] = line.split(/[,;\t]+/).map((x) => x.trim()).filter(Boolean);
      const mails = rest.flatMap((x) => x.split(/\s+/)).filter((x) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x));
      if (who && mails.length) m.set(who.toLowerCase(), [...(m.get(who.toLowerCase()) || []), ...mails]);
    }
    return m;
  };
  /** Each student becomes one email per address: theirs, their parents', or both. */
  const expand = (list) => {
    const m = sendTo.value === 'students' ? null : parentMap();
    return list.flatMap((s) => [
      ...(sendTo.value !== 'parents' && s.email ? [{ ...s, to: s.email, toName: s.displayName }] : []),
      ...(m ? m.get((s.email || '').toLowerCase()) || m.get(s.displayName.toLowerCase()) || [] : []).map((to) => ({ ...s, to, toName: `Parent of ${s.displayName}` })),
    ]);
  };
  const asg = h('select', {}, h('option', { value: '' }, '(no assignment)'), gb.assignments.map((a) => h('option', { value: a.id }, a.title)));
  const below = h('input', { type: 'number', min: 0, max: 100, value: 50, class: 'pts' });
  const belowWrap = h('label', { class: 'inline small', hidden: true }, 'Below', below, '%');
  const picks = new Set(gb.students.map((s) => s.studentId));
  const pickList = h('div', { class: 'pick-list', hidden: true });
  pickList.append(
    ...gb.students.map((s) =>
      h('label', { class: 'inline small' }, h('input', { type: 'checkbox', checked: true, onchange: (e) => (e.target.checked ? picks.add(s.studentId) : picks.delete(s.studentId), refresh()) }), s.displayName),
    ),
  );
  const tpl = h('select', {}, Object.entries(TEMPLATES).filter(([, t]) => !t.feature || features[t.feature] !== false).map(([k, t]) => h('option', { value: k }, t.label)));
  const subject = h('input', { placeholder: 'Subject', maxlength: 250 });
  const body = h('textarea', { rows: 10 });
  const useTpl = () => {
    const t = TEMPLATES[tpl.value];
    subject.value = t.subject;
    body.value = t.body;
    refresh();
  };
  tpl.onchange = () => {
    if ((subject.value || body.value.replace(TEMPLATES.blank.body, '').trim()) && !confirm('Replace what you have written with this template?')) return;
    if (tpl.value === 'score' && !asg.value && gb.assignments[0]) asg.value = gb.assignments[gb.assignments.length - 1].id;
    if (tpl.value === 'missing') who.value = 'anymissing';
    useTpl();
  };
  const chips = h(
    'div',
    { class: 'tag-chips' },
    TAGS.map(([t, label]) =>
      h(
        'button',
        {
          type: 'button',
          class: 'chip',
          title: label,
          onclick: () => {
            const target = document.activeElement === subject ? subject : body;
            const at = target.selectionStart ?? target.value.length;
            target.setRangeText(`{{${t}}}`, at, target.selectionEnd ?? at, 'end');
            target.focus();
            refresh();
          },
        },
        `{{${t}}}`,
      ),
    ),
  );
  const previewWho = h('select', {});
  const preview = h('div', { class: 'email-preview' });
  const count = h('strong', {});
  const warn = h('p', { class: 'small warn', hidden: true });
  const progress = h('p', { class: 'small' });
  const sendBtn = h('button', { class: 'btn primary', type: 'button' }, '✉ Send with Gmail');
  const a = () => gb.assignments.find((x) => x.id === asg.value) || null;

  function recipients() {
    const x = a();
    return gb.students.filter((s) => {
      const sub = x && gb.submissions.find((y) => y.assignmentId === x.id && y.studentId === s.studentId);
      switch (who.value) {
        case 'pick':
          return picks.has(s.studentId);
        case 'missing':
          return x && !['turned_in', 'late', 'returned', 'notassigned'].includes(statusOf(x, sub, s.studentId).key);
        case 'below':
          return x && sub?.score != null && percent(sub.score, x.points) < Number(below.value);
        case 'anymissing':
          return tagValues({ student: s, gb }).missing_count !== '0';
        default:
          return true;
      }
    });
  }
  const valuesFor = (s) => tagValues({ student: s, gb, a: a(), className, teacherName: me.displayName, attendance, grading, news });

  function refresh() {
    pickList.hidden = who.value !== 'pick';
    belowWrap.hidden = who.value !== 'below';
    const list = recipients();
    parentsBox.hidden = parentsNote.hidden = sendTo.value === 'students';
    const noEmail = list.filter((s) => !expand([s]).length);
    const n = expand(list).length;
    count.textContent = `${list.length} student${list.length === 1 ? '' : 's'}${n !== list.length ? ` (${n} email${n === 1 ? '' : 's'})` : ''}`;
    const keep = previewWho.value;
    previewWho.replaceChildren(...list.map((s) => h('option', { value: s.studentId }, s.displayName)));
    if (list.some((s) => s.studentId === keep)) previewWho.value = keep;
    const s = list.find((x) => x.studentId === previewWho.value) || list[0];
    const problems = [];
    if ((who.value === 'missing' || who.value === 'below') && !a()) problems.push('Pick the assignment.');
    const unknown = unknownTags(subject.value + body.value);
    if (unknown.length) problems.push(`Unknown tag${unknown.length === 1 ? '' : 's'}: ${unknown.map((t) => `{{${t}}}`).join(', ')}`);
    if (!a() && /\{\{\s*(assignment|score|max|percent|grade|status|due|feedback)\s*\}\}/i.test(subject.value + body.value)) problems.push('Assignment tags like {{score}} are empty until you pick an assignment.');
    if (noEmail.length) problems.push(`No ${sendTo.value === 'parents' ? "parent's " : ''}email address for: ${noEmail.map((x) => x.displayName).join(', ')}`);
    warn.textContent = problems.join(' ');
    warn.hidden = !problems.length;
    if (!s) {
      preview.replaceChildren(h('p', { class: 'muted' }, 'Nobody matches.'));
    } else {
      const v = valuesFor(s);
      preview.replaceChildren(
        h('div', { class: 'small muted' }, `To: ${expand([s]).map((t) => `${t.toName} <${t.to}>`).join(', ') || `${s.displayName} (no email)`}`),
        h('div', { class: 'small' }, h('strong', {}, 'Subject: '), fillTags(subject.value, v)),
        h('div', { class: 'msg-body' }, fillTags(body.value, v)),
      );
    }
    sendBtn.disabled = sending || !n || !subject.value.trim() || !body.value.trim() || ((who.value === 'missing' || who.value === 'below') && !a());
  }
  for (const el of [who, asg, below, previewWho, sendTo]) el.addEventListener('change', refresh);
  parentsBox.addEventListener('input', () => {
    try {
      localStorage.setItem(PKEY, parentsBox.value);
    } catch {}
    refresh();
  });
  for (const el of [subject, body, below]) el.addEventListener('input', refresh);

  sendBtn.onclick = async () => {
    const list = expand(recipients());
    if (!list.length) return;
    if (!GOOGLE_CLIENT_ID) return fail(new Error('Sending needs GOOGLE_CLIENT_ID in config.js (see README.md). Until then, use "Copy addresses" or "Download for mail merge".'));
    if (!confirm(`Send ${list.length} email${list.length === 1 ? '' : 's'} from your Gmail? Each ${sendTo.value === 'students' ? 'student' : 'person'} gets their own email.`)) return;
    err.hidden = true;
    sending = true;
    refresh();
    let accessToken;
    try {
      accessToken = await gmailToken(me.email);
    } catch (e) {
      sending = false;
      refresh();
      return fail(e);
    }
    const failed = [];
    let sent = 0;
    for (const s of list) {
      progress.textContent = `Sending ${sent + failed.length + 1} of ${list.length}…`;
      const v = valuesFor(s);
      const msg = { to: s.to, toName: s.toName, subject: fillTags(subject.value, v), body: fillTags(body.value, v) };
      try {
        try {
          await sendOne(accessToken, msg);
        } catch (e) {
          if (e.status !== 401) throw e;
          accessToken = await gmailToken(me.email, true); // the permission ran out: ask again once
          await sendOne(accessToken, msg);
        }
        sent++;
      } catch (e) {
        failed.push(`${s.toName}: ${e.message}`);
        if (e.status === 429) await new Promise((r) => setTimeout(r, 2000));
      }
      await new Promise((r) => setTimeout(r, 150)); // gentle on Gmail's limits
    }
    sending = false;
    refresh();
    if (sent && tpl.value === 'guardians')
      try {
        localStorage.setItem(SENT_KEY(classId), new Date().toISOString());
      } catch {}
    progress.replaceChildren(h('strong', {}, `Sent ${sent} email${sent === 1 ? '' : 's'}.`), failed.length ? h('span', { class: 'error' }, ` ${failed.length} failed: ${failed.join('; ')}`) : ' They are in your Gmail "Sent" folder.');
  };

  const copyBtn = h(
    'button',
    {
      type: 'button',
      class: 'btn',
      title: 'Copy the email addresses, to paste into the BCC box of any email',
      onclick: async () => {
        const list = [...new Set(expand(recipients()).map((s) => s.to))].join(', ');
        try {
          await navigator.clipboard.writeText(list);
          progress.textContent = 'Addresses copied. Paste them into BCC.';
        } catch {
          prompt('Copy these addresses:', list);
        }
      },
    },
    'Copy addresses',
  );
  const csvBtn = h(
    'button',
    {
      type: 'button',
      class: 'btn',
      title: 'Each student with their own subject and message filled in, for a mail-merge tool',
      onclick: () => {
        const q = (x) => (/[",\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x);
        const rows = [['Name', 'Email', 'Subject', 'Message'].join(',')].concat(
          expand(recipients()).map((s) => {
            const v = valuesFor(s);
            return [s.toName, s.to, fillTags(subject.value, v), fillTags(body.value, v)].map(q).join(',');
          }),
        );
        const link = h('a', { href: URL.createObjectURL(new Blob(['﻿' + rows.join('\r\n')], { type: 'text/csv' })), download: `${className.replace(/[^\w.-]+/g, '_')}-emails.csv` });
        document.body.append(link);
        link.click();
        link.remove();
      },
    },
    'Download for mail merge',
  );

  card.replaceChildren(
    ...[
    h('div', { class: 'row spread' }, h('h2', {}, `✉ Email students · ${className}`), h('button', { class: 'icon', title: 'Close', onclick: () => !sending && close() }, '✕')),
    !GOOGLE_CLIENT_ID && h('p', { class: 'notice-box small' }, 'Sending from Gmail is not set up yet (GOOGLE_CLIENT_ID in config.js, see README.md). You can still write and preview the emails, copy the addresses, or download them for a mail-merge tool.'),
    h('div', { class: 'email-grid' }, h('label', {}, 'Who receives it', sendTo), h('label', {}, 'About', who), h('label', {}, 'Assignment (for {{score}} and similar)', asg)),
    parentsBox,
    parentsNote,
    belowWrap,
    pickList,
    h('label', {}, 'Template', tpl),
    h('label', {}, 'Subject', subject),
    h('label', {}, 'Message', body),
    h('div', {}, h('span', { class: 'small muted' }, 'Click a tag to add it. Each student gets their own values:'), chips),
    h('div', { class: 'row spread' }, h('span', {}, 'Preview for ', previewWho), h('span', {}, 'Sending to ', count)),
    preview,
    warn,
    err,
    h('div', { class: 'row' }, sendBtn, copyBtn, csvBtn),
    progress,
    h('p', { class: 'muted small' }, 'Emails are sent from your own Gmail account, one per student, and appear in your Sent folder. The first time, Google asks you to allow ClassCode to send email for you.'),
    ].filter(Boolean),
  );
  if (preset === 'guardians' && [...tpl.options].some((o) => o.value === 'guardians')) {
    tpl.value = 'guardians';
    sendTo.value = 'parents';
    who.value = 'all';
  }
  useTpl();
}
