// Keeping students safe: reporting something unkind or unsafe, the word
// filter, and quiet hours. The database does the real checks (schema.sql:
// cc_clean, report_content, cc_quiet_now); the word list here is the same one,
// for the demo and for a friendly warning before sending.

import { h } from './assignments.js';
import { siteLink } from './extras.js';
import { featureOn } from './features.js';

export const DEFAULT_WORDS = [
  'fuck', 'motherfucker', 'shit', 'bullshit', 'bitch', 'bastard', 'asshole', 'ass', 'dick', 'cunt', 'piss',
  'slut', 'whore', 'wanker', 'twat', 'fag', 'faggot', 'nigger', 'nigga', 'retard', 'kys', 'kill yourself', 'stfu',
  'เหี้ย', 'ควย', 'เย็ด', 'ชิบหาย', 'ไอ้สัตว์', 'อีสัตว์', 'ระยำ', 'อีดอก', 'ส้นตีน', 'แม่มึง', 'พ่อมึง', 'สัส',
];

const escape = (w) => w.replace(/[.^$*+?(){}|[\]\\-]/g, '\\$&');

/** The text with blocked words hidden as ****. English words match whole words (and -s, -ed, -ing...); Thai anywhere. */
export function cleanText(text, extra = []) {
  if (!text) return text;
  let v = String(text);
  for (let w of [...DEFAULT_WORDS, ...(Array.isArray(extra) ? extra : [])]) {
    w = String(w || '').trim().toLowerCase();
    if (!w || w.length > 40) continue;
    const re = /^[a-z0-9 ']+$/.test(w) ? new RegExp(`(?<![A-Za-z0-9_])${escape(w)}(s|es|ed|er|ers|ing|in)?(?![A-Za-z0-9_])`, 'gi') : new RegExp(escape(w), 'gi');
    v = v.replace(re, '****');
  }
  return v;
}

// ------------------------------------------------------------ quiet hours --

const DAYS = [
  [1, 'Mon'],
  [2, 'Tue'],
  [3, 'Wed'],
  [4, 'Thu'],
  [5, 'Fri'],
  [6, 'Sat'],
  [7, 'Sun'],
];

/** The time and weekday (1 = Monday) in the school's time zone. */
function schoolClock(tz, date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { timeZone: tz || 'Asia/Bangkok', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23' })
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  );
  return { time: `${parts.hour}:${parts.minute}`, day: DAYS.find(([, d]) => d === parts.weekday)?.[0] || 0 };
}

/** Is it quiet hours now? `quiet` is the school's setting ({ on, from, to, days, tz }). */
export function quietNow(quiet, date = new Date()) {
  if (!quiet?.on) return false;
  const { time, day } = schoolClock(quiet.tz, date);
  if ((quiet.days || []).includes(day)) return true;
  const { from, to } = quiet;
  if (!from || !to || from === to) return false;
  return from < to ? time >= from && time < to : time >= from || time < to;
}

/** A sentence describing the quiet hours, e.g. "21:00 to 06:00, and all day on Sun". */
export function quietText(quiet) {
  const days = DAYS.filter(([n]) => (quiet?.days || []).includes(n)).map(([, d]) => d);
  const hours = quiet?.from && quiet.to && quiet.from !== quiet.to ? `${quiet.from} to ${quiet.to}` : '';
  return [hours, days.length ? `all day on ${days.join(', ')}` : ''].filter(Boolean).join(', and ');
}

/** The screen a student sees in their workspace during quiet hours. */
export function quietScreen(quiet) {
  return h(
    'div',
    { class: 'overlay quiet-screen', role: 'alertdialog', 'aria-label': 'Quiet hours' },
    h(
      'div',
      { class: 'card' },
      h('div', { class: 'quiet-moon', 'aria-hidden': 'true' }, '🌙'),
      h('h2', {}, 'Quiet hours'),
      h('p', {}, `Your school rests ClassCode ${quietText(quiet)}. Your work is saved and waiting for you.`),
      h('p', { class: 'muted small' }, 'Time to rest, read, or be with your family. See you soon!'),
      h('a', { class: 'btn', href: './' }, '← Back to my classes'),
    ),
  );
}

// ---------------------------------------------------------------- reports --

export const REASONS = [
  ['unkind', 'Unkind or bullying'],
  ['rude', 'Rude words or pictures'],
  ['unsafe', 'Something unsafe or worrying'],
  ['personal', 'Shares private information'],
  ['copied', 'Copied my work'],
  ['other', 'Something else'],
];
const reasonLabel = (r) => (r === 'word' ? 'Blocked words (automatic)' : REASONS.find(([k]) => k === r)?.[1] || r);
const KIND_LABEL = { site: '🌐 Published page', peer: '🤝 Peer feedback', hack: '🏁 Hackathon project', help: '🙋 Help request', other: '💬 Told a teacher', auto: '🧹 Word filter' };

/** A dialog that sends a private report to the class's teachers and school admins. */
export function openReport({ backend, classId, kind = 'other', target = null, excerpt = '', title = 'Tell a teacher' }) {
  const reason = h('select', { 'aria-label': 'What is wrong?' }, h('option', { value: '' }, 'What is wrong?'), REASONS.map(([k, l]) => h('option', { value: k }, l)));
  const note = h('textarea', { rows: 4, maxlength: 1000, placeholder: kind === 'other' ? 'What happened? Who was it, and where?' : 'Anything else your teacher should know (optional)' });
  const err = h('p', { class: 'error', role: 'alert', hidden: true });
  const sendBtn = h('button', { class: 'btn primary', type: 'button' }, 'Send privately');
  const overlay = h('div', { class: 'overlay light' });
  const close = () => overlay.remove();
  const card = h(
    'div',
    { class: 'card report-dialog', role: 'dialog', 'aria-label': title },
    h('h3', {}, `🚩 ${title}`),
    h('p', { class: 'muted small' }, 'Only your teachers and the school\'s admins see this. Nobody else is told who sent it.'),
    excerpt ? h('blockquote', { class: 'report-excerpt' }, excerpt.slice(0, 300)) : '',
    reason,
    note,
    err,
    h('div', { class: 'row' }, sendBtn, h('button', { class: 'btn', type: 'button', onclick: close }, 'Cancel')),
    h('p', { class: 'muted small' }, 'If someone is in danger right now, tell a teacher or an adult you trust straight away.'),
  );
  sendBtn.onclick = async () => {
    err.hidden = true;
    if (!reason.value) {
      err.textContent = 'Pick what is wrong.';
      err.hidden = false;
      return;
    }
    if (kind === 'other' && !note.value.trim()) {
      err.textContent = 'Tell your teacher what happened.';
      err.hidden = false;
      return;
    }
    sendBtn.disabled = true;
    try {
      await backend.reportContent({ classId, kind, target, excerpt, reason: reason.value, note: note.value });
      card.replaceChildren(h('h3', {}, 'Sent ✓'), h('p', {}, 'Thank you for telling us. Your teacher will look at it.'), h('button', { class: 'btn primary', type: 'button', onclick: close }, 'Close'));
    } catch (e) {
      err.textContent = e.message;
      err.hidden = false;
      sendBtn.disabled = false;
    }
  };
  overlay.addEventListener('click', (e) => e.target === overlay && close());
  overlay.append(card);
  document.body.append(overlay);
  reason.focus();
}

// the school's switches for a class, looked up once per page
let classFeatures = null;
const featuresFor = (backend, classId) => {
  classFeatures ||= backend.listClasses().catch(() => []);
  setTimeout(() => (classFeatures = null), 30000);
  return classFeatures.then((list) => list.find((c) => c.id === classId)?.features || {});
};

/** A small 🚩 button for one thing (a page, a review, a project); hidden if the school switched reporting off. */
export function reportButton(opts) {
  const b = h('button', { class: 'btn small ghost report-btn', type: 'button', title: 'Report this privately to a teacher', onclick: () => openReport({ title: 'Report this', ...opts }) }, opts.label || '🚩 Report');
  if (opts.features) b.hidden = !featureOn(opts.features, 'reporting');
  else featuresFor(opts.backend, opts.classId).then((f) => (b.hidden = !featureOn(f, 'reporting')));
  return b;
}

/** Teachers (a class) and admins (the whole school) look after reports. */
export function safetyReportsView({ backend, page, classId = null, orgId = null, heading, pickOrg = false }) {
  // owners pick which school to look at
  const orgPick = h('select', { 'aria-label': 'School or CCA', hidden: !pickOrg }, h('option', { value: '' }, 'Classes without a school'));
  if (pickOrg) {
    backend
      .listOrgs()
      .then((orgs) => {
        orgPick.append(...orgs.map((o) => h('option', { value: o.id, selected: o.id === orgId }, o.name)));
        if (!orgId && orgs.length) orgPick.value = orgs[0].id;
        orgId = orgPick.value || null;
        load();
      })
      .catch(() => {});
    orgPick.onchange = () => {
      orgId = orgPick.value || null;
      load();
    };
  }
  const list = h('div', { class: 'report-list' }, h('p', { class: 'muted' }, 'Loading…'));
  const openOnly = h('input', { type: 'checkbox', checked: true });
  const when = (t) => new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  const load = async () => {
    let rows;
    try {
      rows = await backend.reports({ classId, orgId, openOnly: openOnly.checked });
    } catch (e) {
      list.replaceChildren(h('p', { class: 'error' }, e.message));
      return;
    }
    if (!rows.length) {
      list.replaceChildren(h('p', { class: 'muted' }, openOnly.checked ? 'Nothing to look at. 🎉' : 'No reports yet.'));
      return;
    }
    list.replaceChildren(
      ...rows.map((r) => {
        const action = h('textarea', { rows: 2, maxlength: 1000, placeholder: 'What you did (for example: talked to the student, called home). Only staff see this.' }, r.action || '');
        const set = async (status) => {
          try {
            await backend.handleReport(r.id, status, action.value);
            load();
          } catch (e) {
            alert(e.message);
          }
        };
        const badge = { open: ['Waiting', 'warn'], resolved: ['Dealt with', 'ok'], dismissed: ['No action', 'muted'] }[r.status];
        return h(
          'div',
          { class: `card report-card ${r.status}` },
          h('div', { class: 'row spread' }, h('strong', {}, `${KIND_LABEL[r.kind] || r.kind} · ${reasonLabel(r.reason)}`), h('span', { class: `pill ${badge[1]}` }, badge[0])),
          h(
            'p',
            { class: 'small muted' },
            [r.className && !classId ? r.className : '', r.reporterName ? `from ${r.reporterName}` : r.kind === 'auto' ? 'found by the word filter' : '', r.targetName ? `about ${r.targetName}` : '', when(r.createdAt)].filter(Boolean).join(' · '),
          ),
          r.excerpt ? h('blockquote', { class: 'report-excerpt' }, r.excerpt) : '',
          r.kind === 'site' && r.target ? h('p', { class: 'small' }, h('a', { href: siteLink(r.target), target: '_blank', rel: 'noopener' }, 'Open the page ↗')) : '',
          r.note ? h('p', {}, r.note) : '',
          r.status === 'open' ? action : r.action ? h('p', { class: 'small' }, h('strong', {}, `${r.handledBy || 'Staff'}: `), r.action) : '',
          h(
            'div',
            { class: 'row' },
            r.status === 'open'
              ? [h('button', { class: 'btn small primary', type: 'button', onclick: () => set('resolved') }, '✓ Dealt with'), h('button', { class: 'btn small', type: 'button', onclick: () => set('dismissed') }, 'No action needed')]
              : h('button', { class: 'btn small', type: 'button', onclick: () => set('open') }, 'Open again'),
          ),
        );
      }),
    );
  };
  openOnly.onchange = load;
  if (!pickOrg) load();
  return page(
    h('p', {}, h('a', { href: classId ? `#/class/${classId}` : '#/' }, classId ? '← Back to the class' : '← All classes')),
    h('h2', {}, heading || '🚩 Safety reports'),
    h('p', { class: 'muted' }, 'Things students reported privately, and messages the word filter cleaned up. Deal with each one, then note what you did.'),
    h('div', { class: 'row' }, orgPick, h('label', { class: 'inline small' }, openOnly, 'Only show ones still waiting')),
    list,
  );
}

/** A card on the class page (Live tab) showing how many reports are waiting. */
export function reportsCard({ backend, classId }) {
  const count = h('strong', {}, '…');
  const card = h(
    'div',
    { class: 'card row spread', 'data-feature': 'reporting' },
    h('span', {}, '🚩 Safety reports waiting: ', count),
    h('a', { class: 'btn small', href: `#/safety/${classId}` }, 'Open'),
  );
  backend
    .reports({ classId, openOnly: true })
    .then((r) => {
      count.textContent = String(r.length);
      card.classList.toggle('alert', r.length > 0);
    })
    .catch(() => (card.hidden = true));
  return card;
}

/** School settings: extra blocked words and quiet hours. */
export function safetySettingsCard({ backend, org }) {
  const s = structuredClone(org.safety || {});
  const q = { on: false, from: '21:00', to: '06:00', days: [], tz: 'Asia/Bangkok', ...(s.quiet || {}) };
  const words = h('textarea', { rows: 3, placeholder: 'One word or phrase per line', 'aria-label': 'Extra blocked words' }, (s.words || []).join('\n'));
  const on = h('input', { type: 'checkbox', checked: !!q.on });
  const from = h('input', { type: 'time', value: q.from, 'aria-label': 'Quiet from' });
  const to = h('input', { type: 'time', value: q.to, 'aria-label': 'Quiet until' });
  const days = DAYS.map(([n, d]) => h('label', { class: 'inline small' }, h('input', { type: 'checkbox', value: n, checked: q.days.includes(n) }), d));
  const zones = [...new Set(['Asia/Bangkok', Intl.DateTimeFormat().resolvedOptions().timeZone, q.tz])].filter(Boolean);
  const tz = h('select', { 'aria-label': 'Time zone' }, zones.map((z) => h('option', { value: z, selected: z === q.tz }, z)));
  const status = h('span', { class: 'muted small' });
  const save = async () => {
    const next = {
      ...s,
      words: [...new Set(words.value.split(/[\n,]/).map((w) => w.trim()).filter(Boolean))].slice(0, 300),
      quiet: { on: on.checked, from: from.value || '21:00', to: to.value || '06:00', days: days.map((l) => l.firstChild).filter((b) => b.checked).map((b) => Number(b.value)), tz: tz.value },
    };
    status.textContent = 'Saving…';
    try {
      await backend.setOrgSafety(org.id, next);
      org.safety = next;
      status.textContent = 'Saved ✓';
    } catch (e) {
      status.textContent = '';
      alert(e.message);
    }
  };
  return h(
    'div',
    { class: 'card safety-settings' },
    h('h3', {}, '🛡 Safety'),
    h('h4', {}, '🧹 Word filter'),
    h('p', { class: 'muted small' }, 'Rude words in English and Thai are hidden as **** in help requests, peer feedback, hackathon projects and names, and the teacher is told. Add your own words here. (Switch: Word filter.)'),
    words,
    h('h4', {}, '🌙 Quiet hours'),
    h('p', { class: 'muted small' }, "Students can't use their workspace at these times (teachers still can). Good for bedtime and weekends. (Switch: Quiet hours.)"),
    h('label', { class: 'inline' }, on, 'Use quiet hours'),
    h('div', { class: 'row' }, h('label', { class: 'inline small' }, 'From ', from), h('label', { class: 'inline small' }, 'until ', to), tz),
    h('div', { class: 'row small' }, h('span', { class: 'muted' }, 'All day on:'), days),
    h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'button', onclick: save }, 'Save safety settings'), status),
  );
}
