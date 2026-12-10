// {{tags}} filled in for each student ({{name}}, {{score}}, {{grade}}...), used in marking
// feedback. (ClassCode used to send email from the teacher's Gmail; that was removed so the app
// asks Google for no Gmail permission.)

import { SCHOOL_NAME } from '../config.js';
import { letter, percent, statusOf, when } from './assignments.js';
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
