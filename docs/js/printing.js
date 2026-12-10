// The class's 🖨 Printing page: official paperwork from the class's own data.
// Mark sheet, monthly attendance register, join-code slips, sign-in cards,
// letters to parents, course completion records, cover lesson packs, paper copies of quizzes (with
// an answer key) and the register of issued documents. Everything prints on the
// school's letterhead (print.js); documents about one student get a reference
// number and a QR code that verify.html checks.

import { h } from './assignments.js';
import { printDocs, titleBlock, signatures, orgFrom, refNo, longDate, esc, verifyBlock, qrSvg, qrReady, issue } from './print.js';

const errorBox = () => h('p', { class: 'error', role: 'alert', hidden: true });
const showError = (box, e) => {
  box.textContent = e?.message || String(e);
  box.hidden = false;
};
const siteUrl = () => new URL('./', location.href).href;
const pct = (got, max) => (max ? Math.round((got / max) * 1000) / 10 : null);
const COPY_CSS = '.sheet::after{content:"COPY";position:absolute;top:40%;left:50%;transform:translate(-50%,-50%) rotate(-30deg);font:800 70pt system-ui,sans-serif;color:rgba(220,38,38,.12);letter-spacing:.1em;pointer-events:none}';
const ORIGINAL_CSS = '.sheet::before{content:"ORIGINAL";position:absolute;top:6mm;right:16mm;font:700 7.5pt system-ui,sans-serif;letter-spacing:.2em;color:var(--accent);border:1px solid var(--accent);padding:.5mm 2mm;border-radius:2px}';

const firstPassword = () => {
  const words = ['tiger', 'mango', 'rocket', 'panda', 'river', 'cloud', 'pixel', 'comet', 'lotus', 'koala', 'maple', 'robot', 'ocean', 'zebra'];
  const n = () => crypto.getRandomValues(new Uint32Array(1))[0];
  return `${words[n() % words.length]}-${words[n() % words.length]}-${10 + (n() % 90)}`;
};

export function printingView({ backend, page, classId, me }) {
  const err = errorBox();
  const title = h('h2', {}, '🖨 Printing');
  const body = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  Promise.all([backend.getRoster(classId), backend.gradebook(classId).catch(() => ({ students: [], assignments: [], submissions: [] })), backend.attendance(classId, 366).catch(() => [])])
    .then(([roster, gb, att]) => {
      const cls = roster.class;
      const org = orgFrom(cls);
      const be = !!org.print.beDates;
      const teacher = cls.teacherName || me.displayName;
      const principal = org.print.principalTitle || 'Principal';
      title.textContent = `🖨 ${cls.name} · Printing`;
      const students = roster.students;
      const published = gb.assignments.filter((a) => a.published !== false);
      const subOf = (a, st) => gb.submissions.find((s) => s.assignmentId === a.id && s.studentId === st.studentId);
      const marked = (s) => s && s.score != null && (s.status === 'returned' || s.gradedAt);

      // which students the per-student documents are for (item 8: the whole class at once)
      const picks = students.map((st) => ({ st, box: h('input', { type: 'checkbox', checked: true }) }));
      const chosen = () => picks.filter((p) => p.box.checked).map((p) => p.st);
      const copyMode = h('select', { 'aria-label': 'Original or copy' }, h('option', { value: '' }, 'Plain'), h('option', { value: 'original' }, 'Mark as ORIGINAL'), h('option', { value: 'copy' }, 'Mark as COPY'));
      const markCss = () => (copyMode.value === 'copy' ? COPY_CSS : copyMode.value === 'original' ? ORIGINAL_CSS : '');
      const run = async (fn) => {
        err.hidden = true;
        try {
          await qrReady();
          await fn();
        } catch (e) {
          showError(err, e);
        }
      };
      const needStudents = () => {
        const list = chosen();
        if (!list.length) throw new Error('Pick at least one student (Students, above).');
        return list;
      };

      // ---- mark sheet: every student × every assignment ----
      const markSheet = () => {
        const ref = refNo('MKS');
        const rows = students.map((st, i) => {
          let got = 0;
          let max = 0;
          const cells = published.map((a) => {
            const s = subOf(a, st);
            if (!marked(s)) return `<td class="num">${s && s.status !== 'working' ? '●' : '–'}</td>`;
            got += Number(s.score);
            max += Number(a.points);
            return `<td class="num">${esc(s.score)}</td>`;
          });
          const p = pct(got, max);
          return `<tr><td class="num">${i + 1}</td><td>${esc(st.displayName)}</td>${cells.join('')}<td class="num"><b>${max ? `${got}/${max}` : '–'}</b></td><td class="num"><b>${p == null ? '–' : `${p}%`}</b></td></tr>`;
        });
        const html = `${titleBlock({ title: 'Mark sheet', subtitle: `${cls.name} · teacher: ${teacher}`, ref, be })}
          <table class="marks"><thead><tr><th>#</th><th>Student</th>${published.map((a) => `<th class="num" title="${esc(a.title)}">${esc(a.title)}<br><small>/${esc(a.points)}</small></th>`).join('')}<th class="num">Total</th><th class="num">%</th></tr></thead>
          <tbody>${rows.join('') || `<tr><td colspan="${published.length + 4}">No students yet.</td></tr>`}</tbody></table>
          <p class="legend">– not handed in · ● handed in, not marked yet. Totals count marked work only.</p>
          ${signatures([{ role: 'Class teacher', name: teacher }, { role: 'Head of department' }, { role: principal }])}`;
        printDocs({ title: `${cls.name} – mark sheet`, org, pages: [{ html, ref }], landscape: true, flow: true, css: `.marks{font-size:8pt}.marks th{font-size:7.5pt;max-width:24mm;overflow-wrap:anywhere}.legend{font-size:8pt;color:var(--soft)}${markCss()}` });
        issue(backend, classId, 'marksheet', [{ ref, title: `Mark sheet – ${cls.name}`.slice(0, 120) }]);
      };

      // ---- monthly attendance register ----
      const month = h('input', { type: 'month', value: new Date().toISOString().slice(0, 7), 'aria-label': 'Month' });
      const register = () => {
        const [y, m] = month.value.split('-').map(Number);
        if (!y) throw new Error('Pick a month.');
        const days = new Date(y, m, 0).getDate();
        const ref = refNo('REG');
        const dayNums = [...Array(days)].map((_, i) => i + 1);
        const key = (d) => `${month.value}-${String(d).padStart(2, '0')}`;
        const weekend = (d) => [0, 6].includes(new Date(y, m - 1, d).getDay());
        const rows = students.map((st, i) => {
          const here = new Set(att.filter((a) => a.workspaceId === st.workspaceId).map((a) => a.day));
          const n = dayNums.filter((d) => here.has(key(d))).length;
          return `<tr><td class="num">${i + 1}</td><td class="nm">${esc(st.displayName)}</td>${dayNums.map((d) => `<td class="d${weekend(d) ? ' we' : ''}">${here.has(key(d)) ? '✓' : ''}</td>`).join('')}<td class="num"><b>${n}</b></td></tr>`;
        });
        const monthName = longDate(`${month.value}-01`, be, { weekday: false }).replace(/^1 /, '');
        const html = `${titleBlock({ title: 'Attendance register', subtitle: `${cls.name} · ${monthName}`, ref, be })}
          <table class="reg"><thead><tr><th>#</th><th>Student</th>${dayNums.map((d) => `<th class="d${weekend(d) ? ' we' : ''}">${d}</th>`).join('')}<th class="num">Days</th></tr></thead><tbody>${rows.join('')}</tbody></table>
          <p class="legend">✓ = opened ClassCode in class that day (recorded automatically). Shaded columns are weekends. Teachers may add marks by hand.</p>
          ${signatures([{ role: 'Class teacher', name: teacher }, { role: principal }])}`;
        printDocs({ title: `${cls.name} – register ${month.value}`, org, pages: [{ html, ref }], landscape: true, flow: true, css: `.reg{font-size:7.5pt}.reg th,.reg td{padding:2px 3px}.reg .d{width:5mm;text-align:center}.reg .we{background:#f3f4f6}.reg .nm{white-space:nowrap}.legend{font-size:8pt;color:var(--soft)}${markCss()}` });
        issue(backend, classId, 'register', [{ ref, title: `Attendance register – ${cls.name}, ${month.value}` }]);
      };

      // ---- join-code slips: 10 per A4 page, to cut out ----
      const slips = () => {
        const url = siteUrl();
        const qr = qrSvg(url, 20);
        const slip = `<div class="slip">${qr}<div><div class="s-cls">${esc(cls.name)}</div><div class="s-lbl">Join code</div><div class="s-code">${esc(cls.joinCode)}</div><div class="s-how">1. Open <b>${esc(url.replace(/^https?:\/\//, ''))}</b> and sign in<br>2. Choose <b>Join a class</b> and type the code</div></div></div>`;
        printDocs({ title: `${cls.name} – join slips`, org, pages: [{ html: `<div class="slips">${slip.repeat(10)}</div>` }], note: '10 slips · cut along the dashed lines', css: '.slips{display:grid;grid-template-columns:1fr 1fr;grid-auto-rows:46mm;margin-top:3mm}.slip{display:flex;gap:4mm;align-items:center;border:1px dashed #9ca3af;padding:3mm 4mm}.s-cls{font-weight:700}.s-lbl{font-size:7.5pt;color:var(--soft);text-transform:uppercase;letter-spacing:.1em;margin-top:1mm}.s-code{font:700 17pt ui-monospace,monospace;letter-spacing:.12em}.s-how{font-size:7.5pt;color:var(--soft);margin-top:1mm}' });
      };

      // ---- sign-in cards: one per student, with the class code and a QR to the site ----
      // 🔑 optional first passwords, printed on the cards (the student chooses their own after signing in)
      const firstPw = new Map();
      const pwNote = h('span', { class: 'small muted', role: 'status' });
      const makePw = h(
        'button',
        {
          class: 'btn small',
          type: 'button',
          'data-feature': 'setpassword',
          title: 'Sets a new password for each chosen student and prints it on their card. They choose their own after signing in.',
          onclick: async () => {
            const list = chosen();
            if (!list.length) return showError(err, new Error('Pick at least one student (Students, above).'));
            if (!confirm(`Give ${list.length} student${list.length === 1 ? '' : 's'} a new first password? Their old passwords stop working.`)) return;
            makePw.disabled = true;
            let done = 0;
            const failed = [];
            for (const st of list) {
              const pw = firstPassword();
              try {
                await backend.setStudentPassword(classId, st.studentId, pw);
                firstPw.set(st.studentId, pw);
                done++;
              } catch (e) {
                failed.push(`${st.displayName}: ${e.message}`);
              }
              pwNote.textContent = `${done} of ${list.length}…`;
            }
            pwNote.textContent = `✓ ${done} first password${done === 1 ? '' : 's'} made. Now press Print.${failed.length ? ' Not done: ' + failed.join('; ') : ''}`;
            makePw.disabled = false;
          },
        },
        '🔑 Make first passwords',
      );
      const cards = () => {
        const list = needStudents();
        const url = siteUrl();
        const qr = qrSvg(url, 18);
        const card = (st) => `<div class="cardp">${qr}<div><div class="c-name">${esc(st.displayName)}</div><div class="c-cls">${esc(cls.name)}</div><div class="c-row">Site: <b>${esc(url.replace(/^https?:\/\//, ''))}</b></div>${st.email ? `<div class="c-row">Sign in as: <b>${esc(st.email)}</b></div>` : ''}<div class="c-row">Class code: <b class="mono">${esc(cls.joinCode)}</b></div>${firstPw.has(st.studentId) ? `<div class="c-row">First password: <b class="mono">${esc(firstPw.get(st.studentId))}</b></div><div class="c-row small">You will choose your own secret password after you sign in.</div>` : '<div class="c-row small">Password: your own. Never write it on this card.</div>'}</div></div>`;
        const pages = [];
        for (let i = 0; i < list.length; i += 8) pages.push({ html: `<div class="cards">${list.slice(i, i + 8).map(card).join('')}</div>` });
        printDocs({ title: `${cls.name} – sign-in cards`, org, pages, note: `${list.length} card${list.length === 1 ? '' : 's'} · 8 per page`, css: '.cards{display:grid;grid-template-columns:1fr 1fr;grid-auto-rows:58mm;gap:0;margin-top:3mm}.cardp{display:flex;gap:4mm;align-items:center;border:1px dashed #9ca3af;padding:3mm 4mm}.c-name{font-size:13pt;font-weight:700}.c-cls{color:var(--accent);font-weight:600;margin-bottom:1.5mm}.c-row{font-size:8.5pt}.c-row.small{color:var(--soft);font-size:7.5pt;margin-top:1mm}.mono{font-family:ui-monospace,monospace;letter-spacing:.08em}' });
      };

      // ---- letter to parents ----
      const subject = h('input', { maxlength: 120, value: `${cls.name}: coding class`, 'aria-label': 'Subject' });
      const letterText = h('textarea', { rows: 6, 'aria-label': 'Letter' });
      letterText.value = `Dear parent or guardian of {name},\n\n{name} is taking part in ${cls.name}${org.name ? ` at ${org.name}` : ''}. In this class students learn to code in ClassCode, a website used in lessons and at home.\n\n[Write your message here.]\n\nIf you have any questions, please contact me through the school.\n\nYours sincerely,`;
      const reply = h('input', { type: 'checkbox', checked: true });
      const letters = () => {
        const list = needStudents();
        const issued = [];
        const pages = list.map((st) => {
          const ref = refNo('LTR');
          issued.push({ ref, studentId: st.studentId, title: subject.value.slice(0, 120) || 'Letter to parents' });
          const text = esc(letterText.value).replaceAll('{name}', esc(st.displayName)).replaceAll('{class}', esc(cls.name));
          return {
            ref,
            html: `${titleBlock({ title: subject.value || 'Letter to parents', ref, be })}<div class="letter">${text}</div>${signatures([{ role: 'Class teacher', name: teacher }])}
              ${reply.checked ? `<div class="reply"><div class="cut">✂ - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - - -</div><b>Reply slip</b> · ${esc(subject.value)} · Ref. ${esc(ref)}<p>Student: <b>${esc(st.displayName)}</b> (${esc(cls.name)})</p><p>☐ I have read this letter.&nbsp;&nbsp; ☐ I have a question: please contact me.</p><p>Parent / guardian name ______________________________ Signature ____________________ Date ______________</p></div>` : ''}`,
          };
        });
        printDocs({ title: `${cls.name} – letters`, org, pages, note: `${pages.length} letter${pages.length === 1 ? '' : 's'} · one per student`, css: `.letter{white-space:pre-wrap;margin-top:4mm;line-height:1.6}.reply{margin-top:auto;padding-top:4mm;font-size:9pt}.reply p{margin:2mm 0}.cut{color:#9ca3af;overflow:hidden;white-space:nowrap;margin-bottom:2mm}${markCss()}` });
        issue(backend, classId, 'letter', issued);
      };

      // ---- course completion record ----
      const recordNote = h('textarea', { rows: 2, 'aria-label': 'What the course covered', placeholder: 'What the course covered (optional), e.g. "Python basics: variables, loops, functions, lists and a final project."' });
      const records = () => {
        const list = needStudents();
        const issued = [];
        const pages = list.map((st) => {
          const ref = refNo('REC');
          issued.push({ ref, studentId: st.studentId, title: `Course record – ${cls.name}`.slice(0, 120) });
          const days = att.filter((a) => a.workspaceId === st.workspaceId).map((a) => a.day).sort();
          let got = 0;
          let max = 0;
          let handed = 0;
          const lines = published.map((a) => {
            const s = subOf(a, st);
            if (s && s.status !== 'working') handed++;
            if (marked(s)) {
              got += Number(s.score);
              max += Number(a.points);
            }
            return `<tr><td>${esc(a.title)}</td><td>${s && s.status !== 'working' ? 'Handed in' : 'Not handed in'}</td><td class="num">${marked(s) ? `${esc(s.score)} / ${esc(a.points)}` : '–'}</td></tr>`;
          });
          const p = pct(got, max);
          return {
            ref,
            html: `${titleBlock({ title: 'Course completion record', ref, be })}
              <dl class="kv"><dt>Student</dt><dd>${esc(st.displayName)}</dd><dt>Course</dt><dd>${esc(cls.name)}</dd><dt>Teacher</dt><dd>${esc(teacher)}</dd>${org.name ? `<dt>School</dt><dd>${esc(org.name)}</dd>` : ''}
              <dt>Attended</dt><dd>${days.length ? `${days.length} day${days.length === 1 ? '' : 's'}, ${esc(longDate(days[0], be, { weekday: false }))} to ${esc(longDate(days[days.length - 1], be, { weekday: false }))}` : '–'}</dd>
              <dt>Work handed in</dt><dd>${handed} of ${published.length}</dd><dt>Overall mark</dt><dd>${p == null ? '–' : `${p}%`}</dd></dl>
              ${recordNote.value.trim() ? `<h2>The course</h2><p class="pre">${esc(recordNote.value)}</p>` : ''}
              <h2>Work</h2><table><thead><tr><th>Assignment</th><th>Status</th><th class="num">Mark</th></tr></thead><tbody>${lines.join('') || '<tr><td colspan="3">No assignments.</td></tr>'}</tbody></table>
              ${signatures([{ role: 'Class teacher', name: teacher }, { role: principal }], { stamp: true })}${verifyBlock(ref)}`,
          };
        });
        printDocs({ title: `${cls.name} – completion records`, org, pages, flow: true, note: `${pages.length} record${pages.length === 1 ? '' : 's'} · one per student`, css: `.pre{white-space:pre-wrap}${markCss()}` });
        issue(backend, classId, 'record', issued);
      };

      // ---- a paper copy of a quiz, with an answer key ----
      const quizzes = published.filter((a) => a.kind === 'quiz');
      const quizPick = h('select', { 'aria-label': 'Quiz' }, quizzes.length ? quizzes.map((a) => h('option', { value: a.id }, a.title)) : h('option', { value: '' }, 'No quizzes yet'));
      const withKey = h('input', { type: 'checkbox', checked: true });
      const paperQuiz = async () => {
        if (!quizPick.value) throw new Error('This class has no quizzes yet (Work tab → add a quiz).');
        const a = await backend.getAssignment(quizPick.value);
        const qs = a.quiz || [];
        const key = a.key || {};
        const L = (j) => String.fromCharCode(65 + j);
        const total = qs.reduce((n, q) => n + Number(q.points ?? 1), 0);
        const paper = `${titleBlock({ title: a.title, subtitle: `${cls.name} · ${total} mark${total === 1 ? '' : 's'}`, be })}
          <div class="who">Name ________________________________________ Class ____________ No. ______ Date ________________</div>
          ${a.instructions ? `<p class="instr">${esc(a.instructions)}</p>` : ''}
          <ol class="qs">${qs
            .map(
              (q) => `<li><div class="qt">${esc(q.text)} <span class="pts">[${esc(q.points ?? 1)}]</span></div>${
                q.type === 'short'
                  ? '<div class="ans"></div><div class="ans"></div>'
                  : `<p class="hint">${q.type === 'multi' ? 'Tick every correct answer.' : 'Tick one answer.'}</p><ol class="opts">${(q.options || []).map((o, j) => `<li>☐ <b>${L(j)}</b>&nbsp; ${esc(o)}</li>`).join('')}</ol>`
              }</li>`,
            )
            .join('')}</ol>`;
        const keyPage = `${titleBlock({ title: `Answer key: ${a.title}`, subtitle: 'For teachers only. Do not hand out.', be })}
          <table><thead><tr><th>#</th><th>Question</th><th>Answer</th><th class="num">Marks</th></tr></thead><tbody>${qs
            .map((q, i) => {
              const k = key[q.id];
              const ans = q.type === 'short' ? (k || []).join(' / ') : (Array.isArray(k) ? k : [k]).filter((x) => x != null).map((j) => `${L(j)}. ${q.options?.[j] ?? ''}`).join('; ');
              return `<tr><td class="num">${i + 1}</td><td>${esc(q.text)}</td><td><b>${esc(ans || '–')}</b></td><td class="num">${esc(q.points ?? 1)}</td></tr>`;
            })
            .join('')}</tbody></table>`;
        printDocs({ title: `${a.title} – paper copy`, org, pages: [{ html: paper }, ...(withKey.checked ? [{ html: keyPage }] : [])], flow: true, note: withKey.checked ? 'The question paper, then the answer key on its own page' : 'The question paper', css: '.who{margin:3mm 0 4mm;font-size:9.5pt}.instr{white-space:pre-wrap}.qs>li{margin:0 0 5mm;break-inside:avoid}.qt{font-weight:600}.pts{color:var(--soft);font-weight:400}.hint{margin:0;font-size:8pt;color:var(--soft)}.opts{list-style:none;padding-left:2mm;margin:1mm 0}.opts li{margin:1mm 0}.ans{border-bottom:1px solid #9ca3af;height:9mm}' });
      };

      // ---- coursework evidence pack: each student's handed-in code, marks and feedback ----
      const evidence = async () => {
        const list = needStudents();
        const work = published.filter((a) => a.kind !== 'quiz');
        if (!work.length) throw new Error('This class has no coding assignments yet.');
        const pages = [];
        for (const st of list) {
          const parts = [];
          for (const a of work) {
            const s = await backend.getSubmission(a.id, st.studentId).catch(() => null);
            if (!s || s.status === 'working') continue;
            const files = (s.files || []).filter((f) => typeof f.content === 'string' && !f.content.startsWith('data:')).slice(0, 12);
            parts.push(`<h2>${esc(a.title)}</h2><p class="meta">Handed in ${esc(longDate(s.turnedInAt, be))}${marked(s) ? ` · Mark ${esc(s.score)} / ${esc(a.points)}` : ''}</p>
              ${s.feedback ? `<div class="box"><b>Teacher's feedback:</b> ${esc(s.feedback)}</div>` : ''}
              ${files.map((f) => { const lines = f.content.split('\n'); return `<div class="file"><div class="fname">${esc(f.path)}</div><pre>${esc(lines.slice(0, 220).join('\n'))}${lines.length > 220 ? `\n… ${lines.length - 220} more lines` : ''}</pre></div>`; }).join('') || '<p class="meta">(no text files)</p>'}`);
          }
          const ref = refNo('EVD');
          pages.push({ ref, html: `${titleBlock({ title: 'Coursework evidence', subtitle: `${st.displayName} · ${cls.name}`, ref, be })}${parts.join('') || '<p>No work handed in yet.</p>'}${signatures([{ role: 'Class teacher', name: teacher }, { role: 'Moderator' }])}` });
        }
        printDocs({ title: `${cls.name} – coursework evidence`, org, pages, flow: true, note: `${pages.length} pack${pages.length === 1 ? '' : 's'} · one student each`, css: `.meta{color:var(--soft);font-size:8.5pt;margin:0 0 2mm}.file{margin:2mm 0 4mm;break-inside:auto}.fname{font:600 8.5pt ui-monospace,monospace;background:#f3f4f6;border:1px solid var(--line);border-bottom:0;padding:1mm 2mm}pre{margin:0;border:1px solid var(--line);padding:2mm;font:7.5pt/1.35 ui-monospace,monospace;white-space:pre-wrap;overflow-wrap:anywhere}${markCss()}` });
      };

      // ---- honour roll ----
      const honourMin = h('input', { type: 'number', min: 0, max: 100, value: 80, class: 'pts', 'aria-label': 'Lowest overall mark' });
      const honourRoll = () => {
        const list = students
          .map((st) => {
            let got = 0;
            let max = 0;
            for (const a of published) {
              const s = subOf(a, st);
              if (marked(s)) {
                got += Number(s.score);
                max += Number(a.points);
              }
            }
            return { st, p: pct(got, max) };
          })
          .filter((x) => x.p != null && x.p >= Number(honourMin.value))
          .sort((a, b) => b.p - a.p);
        if (!list.length) throw new Error(`No student has an overall mark of ${honourMin.value}% or more yet.`);
        const ref = refNo('HON');
        const html = `${titleBlock({ title: 'Honour roll', subtitle: `${cls.name} · overall mark of ${honourMin.value}% or more`, ref, be })}
          <ol class="honour">${list.map((x) => `<li><span>${esc(x.st.displayName)}</span><b>${x.p}%</b></li>`).join('')}</ol>
          <p class="meta">Congratulations to every student on this list for their hard work.</p>${signatures([{ role: 'Class teacher', name: teacher }, { role: principal }], { stamp: true })}`;
        printDocs({ title: `${cls.name} – honour roll`, org, pages: [{ html, ref }], css: '.honour{font-size:13pt;columns:2;column-gap:12mm;margin:6mm 0}.honour li{display:flex;justify-content:space-between;border-bottom:1px dotted var(--line);padding:1.5mm 0;break-inside:avoid}.meta{color:var(--soft)}' });
        issue(backend, classId, 'other', [{ ref, title: `Honour roll – ${cls.name}`.slice(0, 120) }]);
      };

      // ---- parent meeting sheet ----
      const meeting = () => {
        const list = needStudents();
        const pages = list.map((st) => {
          let got = 0;
          let max = 0;
          const missing = [];
          const recent = [];
          for (const a of published) {
            const s = subOf(a, st);
            if (marked(s)) {
              got += Number(s.score);
              max += Number(a.points);
              recent.push(`<tr><td>${esc(a.title)}</td><td class="num">${esc(s.score)} / ${esc(a.points)}</td></tr>`);
            } else if ((!s || s.status === 'working') && a.dueAt && new Date(a.dueAt) < Date.now()) missing.push(esc(a.title));
          }
          const days = att.filter((a) => a.workspaceId === st.workspaceId);
          const last30 = days.filter((a) => new Date(a.day) > Date.now() - 30 * 86400000).length;
          const p = pct(got, max);
          return {
            html: `${titleBlock({ title: 'Parent meeting', subtitle: `${st.displayName} · ${cls.name}`, be })}
              <dl class="kv"><dt>Overall mark</dt><dd>${p == null ? '–' : `${p}%`}</dd><dt>Days in class</dt><dd>${days.length} (${last30} in the last 30 days)</dd><dt>Missing work</dt><dd>${missing.length ? missing.join(', ') : 'None'}</dd></dl>
              <h2>Recent marks</h2><table><tbody>${recent.slice(-8).join('') || '<tr><td>No marked work yet.</td></tr>'}</tbody></table>
              <h2>Strengths</h2><div class="lines"></div><h2>To work on</h2><div class="lines"></div><h2>Agreed next steps</h2><div class="lines"></div>
              ${signatures([{ role: 'Class teacher', name: teacher }, { role: 'Parent / guardian' }])}`,
          };
        });
        printDocs({ title: `${cls.name} – parent meetings`, org, pages, note: `${pages.length} sheet${pages.length === 1 ? '' : 's'} · one per student`, css: '.lines{height:22mm;background:repeating-linear-gradient(transparent 0 6.5mm,#d1d5db 6.5mm 6.8mm)}' });
      };

      // ---- scheme of work: lessons and assignments in date order ----
      const scheme = async () => {
        const lessons = await backend.listLessons(classId).catch(() => []);
        const rows = [
          ...published.map((a) => ({ when: a.dueAt || null, kind: a.kind === 'quiz' ? 'Quiz' : 'Assignment', title: a.title })),
          ...lessons.filter((l) => l.published !== false).map((l) => ({ when: null, kind: 'Lesson', title: `${l.title} (${l.steps?.length || 0} steps)` })),
        ].sort((a, b) => (a.when || '9') < (b.when || '9') ? -1 : 1);
        const html = `${titleBlock({ title: 'Scheme of work', subtitle: `${cls.name} · ${teacher}`, be })}
          <table><thead><tr><th>#</th><th>Due / date</th><th>Type</th><th>Topic</th><th style="width:38%">Learning objectives</th></tr></thead><tbody>${rows.map((r, i) => `<tr><td class="num">${i + 1}</td><td>${r.when ? esc(longDate(r.when, be, { weekday: false })) : '–'}</td><td>${r.kind}</td><td>${esc(r.title)}</td><td></td></tr>`).join('') || '<tr><td colspan="5">Nothing planned yet.</td></tr>'}</tbody></table>
          ${signatures([{ role: 'Class teacher', name: teacher }, { role: 'Head of department' }])}`;
        printDocs({ title: `${cls.name} – scheme of work`, org, pages: [{ html }], landscape: true, flow: true });
      };

      // ---- incident record (not kept in ClassCode: printed only) ----
      const incWho = h('select', { 'aria-label': 'Student' }, students.map((st) => h('option', { value: st.studentId }, st.displayName)));
      const incWhat = h('textarea', { rows: 3, 'aria-label': 'What happened', placeholder: 'What happened (facts only: when, where, who was involved)' });
      const incDone = h('textarea', { rows: 2, 'aria-label': 'Action taken', placeholder: 'Action taken so far' });
      const incident = () => {
        const st = students.find((x) => x.studentId === incWho.value);
        if (!st) throw new Error('Pick the student.');
        const ref = refNo('INC');
        const html = `${titleBlock({ title: 'Incident record', subtitle: 'Confidential', ref, be })}
          <dl class="kv"><dt>Student</dt><dd>${esc(st.displayName)}</dd><dt>Class</dt><dd>${esc(cls.name)}</dd><dt>Recorded by</dt><dd>${esc(me.displayName)}</dd><dt>Date and time</dt><dd>${esc(longDate(new Date(), be))}, ____:____</dd></dl>
          <h2>What happened</h2><div class="box">${esc(incWhat.value) || '<div class="lines"></div>'}</div>
          <h2>Action taken</h2><div class="box">${esc(incDone.value) || '<div class="lines"></div>'}</div>
          <h2>Follow-up</h2><div class="lines"></div>
          <p class="meta">☐ Parent / guardian informed on ______________ by ______________</p>
          ${signatures([{ role: 'Teacher', name: me.displayName }, { role: 'Head of year' }, { role: 'Parent / guardian' }])}
          <p class="meta">This record is printed only; ClassCode does not keep a copy. File it under the school's own procedures.</p>`;
        printDocs({ title: `Incident record – ${st.displayName}`, org, pages: [{ html, ref }], css: `.lines{height:26mm;background:repeating-linear-gradient(transparent 0 6.5mm,#d1d5db 6.5mm 6.8mm)}.meta{color:var(--soft);font-size:8.5pt}${markCss()}` });
      };

      // ---- exam seating chart ----
      const seatRows = h('input', { type: 'number', min: 1, max: 20, value: 5, class: 'pts', 'aria-label': 'Rows' });
      const seatCols = h('input', { type: 'number', min: 1, max: 12, value: 6, class: 'pts', 'aria-label': 'Desks per row' });
      const seatOrder = h('select', { 'aria-label': 'Order' }, h('option', { value: 'az' }, 'A to Z'), h('option', { value: 'random' }, 'Mixed up'), h('option', { value: 'gap' }, 'A to Z, an empty desk between'));
      const seating = () => {
        const r = Math.max(1, Math.min(20, Number(seatRows.value) || 5));
        const c = Math.max(1, Math.min(12, Number(seatCols.value) || 6));
        let order = [...students];
        if (seatOrder.value === 'random') for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
        if (seatOrder.value === 'gap') order = order.flatMap((x) => [x, null]);
        if (order.filter(Boolean).length && order.length > r * c) throw new Error(`${r} × ${c} = ${r * c} desks is not enough for this order. Add rows or desks.`);
        const seats = [...Array(r * c)].map((_, i) => order[i] || null);
        const label = (i) => `${String.fromCharCode(65 + Math.floor(i / c))}${(i % c) + 1}`;
        const html = `${titleBlock({ title: 'Exam seating', subtitle: `${cls.name} · ${students.length} student${students.length === 1 ? "" : "s"}`, be })}
          <div class="front">FRONT · teacher's desk / board</div>
          <div class="grid" style="grid-template-columns:repeat(${c},1fr)">${seats.map((st, i) => `<div class="desk${st ? '' : ' empty'}"><small>${label(i)}</small>${st ? esc(st.displayName) : ''}</div>`).join('')}</div>
          <h2>Seat list</h2><p class="list">${seats.map((st, i) => (st ? `<span><b>${label(i)}</b> ${esc(st.displayName)}</span>` : '')).filter(Boolean).join('')}</p>
          ${signatures([{ role: 'Invigilator' }])}`;
        printDocs({ title: `${cls.name} – exam seating`, org, pages: [{ html }], landscape: c > 6, flow: true, css: '.front{text-align:center;border:1px solid var(--ink);padding:1.5mm;font-weight:700;letter-spacing:.15em;margin:3mm 25% 4mm}.grid{display:grid;gap:2mm}.desk{border:1px solid var(--ink);border-radius:2px;min-height:13mm;padding:1mm 1.5mm;font-size:8.5pt;font-weight:600;break-inside:avoid}.desk small{display:block;color:var(--soft);font-weight:400}.desk.empty{border-style:dashed;border-color:#d1d5db}.list{columns:3;font-size:8.5pt}.list span{display:block}' });
      };

      // ---- register of issued documents (with withdraw) ----
      const regBox = h('div', {}, h('p', { class: 'muted small' }, 'Loading…'));
      const loadRegister = () =>
        backend
          .listIssued({ classId })
          .then((list) => {
            if (!list.length) return regBox.replaceChildren(h('p', { class: 'muted small' }, 'Nothing printed with a reference number yet.'));
            regBox.replaceChildren(
              h(
                'table',
                { class: 'issued' },
                h('thead', {}, h('tr', {}, h('th', {}, 'Ref.'), h('th', {}, 'Document'), h('th', {}, 'Student'), h('th', {}, 'Issued'), h('th', {}, ''))),
                h(
                  'tbody',
                  {},
                  list.map((d) =>
                    h(
                      'tr',
                      { class: d.revoked ? 'revoked' : '' },
                      h('td', {}, h('code', {}, d.ref)),
                      h('td', {}, d.title, d.printedCount > 1 ? h('span', { class: 'muted small' }, ` · printed ${d.printedCount}×`) : null),
                      h('td', {}, d.studentName || '–'),
                      h('td', {}, longDate(d.issuedAt, be, { weekday: false })),
                      h(
                        'td',
                        {},
                        h(
                          'button',
                          {
                            class: 'btn small',
                            title: d.revoked ? 'Make this document valid again' : 'verify.html will say this document was withdrawn',
                            onclick: async () => {
                              const reason = d.revoked ? '' : prompt('Why is this document being withdrawn? (shown on the check page)', 'Replaced by a corrected copy');
                              if (reason === null) return;
                              try {
                                await backend.revokeDocument(d.ref, reason);
                                loadRegister();
                              } catch (e) {
                                showError(err, e);
                              }
                            },
                          },
                          d.revoked ? 'Restore' : 'Withdraw',
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            );
          })
          .catch(() => regBox.replaceChildren(h('p', { class: 'muted small' }, 'The register needs the latest database update (run supabase/schema.sql again).')));
      loadRegister();

      // ---- cover lesson pack: what a cover teacher needs (the work, the register, seats, sign-in help) ----
      const coverWhen = h('input', { value: `${new Date().toLocaleDateString()} · Period `, 'aria-label': 'Date and period', placeholder: 'Date and period' });
      const coverWork = h('textarea', { rows: 3, 'aria-label': 'The work', placeholder: 'What the class should do, e.g. Carry on with the "Loops" assignment in ClassCode. Finished? Try the Typing practice.' });
      const coverNotes = h('textarea', { rows: 2, 'aria-label': 'Notes for the cover teacher', placeholder: 'Notes for the cover teacher (optional), e.g. Sam may leave at 10:30 for music.' });
      const cover = async () => {
        const plan = await backend.getSeating(classId).catch(() => null);
        const now = new Date().toISOString();
        const open = published.filter((a) => !a.dueAt || a.dueAt >= now).slice(0, 8);
        const url = siteUrl();
        const seatsHtml = (() => {
          const placed = plan && Object.keys(plan.layout || {}).length ? plan : null;
          if (!placed) return '';
          const who = new Map(students.map((st) => [st.studentId, st.displayName]));
          const cells = [];
          for (let y = 0; y < placed.rows; y++)
            for (let x = 0; x < placed.cols; x++) {
              const id = Object.keys(placed.layout).find((k) => placed.layout[k].x === x && placed.layout[k].y === y);
              cells.push(`<div class="desk${id && who.has(id) ? '' : ' empty'}">${id && who.has(id) ? esc(who.get(id)) : ''}</div>`);
            }
          return `<h2>Seating plan</h2><div class="front">FRONT · board</div><div class="grid" style="grid-template-columns:repeat(${placed.cols},1fr)">${cells.join('')}</div>`;
        })();
        const html = `${titleBlock({ title: 'Cover lesson', subtitle: `${cls.name} · ${coverWhen.value} · class teacher ${teacher}`, be })}
          <h2>The work</h2><div class="box">${esc(coverWork.value.trim() || 'Students carry on with their open work in ClassCode (below).')}</div>
          ${open.length ? `<h2>Open in ClassCode now</h2><ul>${open.map((a) => `<li><b>${esc(a.title)}</b>${a.dueAt ? ` · due ${esc(longDate(new Date(a.dueAt), be, { weekday: false }))}` : ''}</li>`).join('')}</ul>` : ''}
          <h2>Signing in</h2><ol class="help"><li>Open <b>${esc(url.replace(/^https?:\/\//, ''))}</b> and sign in with their school account.</li><li>New to the class? Join with the code <b class="code">${esc(cls.joinCode || '')}</b>.</li><li>Forgotten password: write their name below; the class teacher will reset it. Students can work on paper meanwhile.</li><li>Site not loading: try another browser or computer, or work on paper and type it up next lesson.</li></ol>
          ${coverNotes.value.trim() ? `<h2>Notes</h2><div class="box">${esc(coverNotes.value.trim())}</div>` : ''}
          <h2>Register</h2><table><thead><tr><th>#</th><th>Student</th><th class="c">Here</th><th>Notes (behaviour, work done, sign-in problems)</th></tr></thead><tbody>${students.map((st, i) => `<tr><td class="num">${i + 1}</td><td>${esc(st.displayName)}</td><td class="c">☐</td><td></td></tr>`).join('')}</tbody></table>
          ${seatsHtml}
          ${signatures([{ role: 'Cover teacher' }])}`;
        printDocs({ title: `${cls.name} – cover lesson`, org, pages: [{ html }], flow: true, note: 'Cover plan, register and seating', css: 'h2{font-size:11pt;margin:4mm 0 1.5mm}.box{white-space:pre-wrap;border:1px solid var(--line);border-radius:2mm;padding:2.5mm}.help{margin:0;padding-left:5mm}.help li{margin:1mm 0}.code{letter-spacing:.15em}td.c,th.c{text-align:center;width:12mm}tbody td{height:7mm}.front{text-align:center;border:1px solid var(--ink);padding:1mm;font-weight:700;font-size:8pt;margin-bottom:2mm}.grid{display:grid;gap:1.5mm}.desk{border:1px solid var(--line);border-radius:1.5mm;min-height:10mm;padding:1mm;font-size:8pt;text-align:center}.desk.empty{background:#f3f4f6}' });
      };

      const item = (icon, name, text, controls, fn) =>
        h('div', { class: 'print-item' }, h('div', {}, h('strong', {}, `${icon} ${name}`), h('p', { class: 'muted small' }, text)), h('div', { class: 'print-controls' }, ...(controls ? [].concat(controls) : [])), h('button', { class: 'btn small primary', onclick: () => run(fn).then(() => setTimeout(loadRegister, 800)) }, 'Print'));

      body.replaceChildren(
        h('p', { class: 'muted' }, 'Official paperwork on your school letterhead. Documents about one student get a reference number and a QR code anyone can scan to check they are genuine. Set the letterhead in School settings.'),
        h(
          'details',
          { class: 'card print-students' },
          h('summary', {}, `Students: ${picks.length} (for letters, records, evidence, meeting sheets and cards)`),
          h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: () => picks.forEach((p) => (p.box.checked = true)) }, 'Select all'), h('button', { class: 'btn small', onclick: () => picks.forEach((p) => (p.box.checked = false)) }, 'Select none')),
          h('div', { class: 'cert-list' }, picks.length ? picks.map((p) => h('label', { class: 'inline' }, p.box, p.st.displayName)) : h('p', { class: 'muted' }, 'No students yet.')),
        ),
        h('div', { class: 'row' }, h('label', { class: 'inline' }, 'Marking ', copyMode)),
        h(
          'div',
          { class: 'card print-items' },
          item('📊', 'Mark sheet', 'Every student and assignment, with totals, for the head of department. A4 landscape.', null, markSheet),
          item('🗓', 'Attendance register', 'One month, a column for each day.', month, register),
          item('📋', 'Completion records', 'One page per student: attendance, work and marks, with a QR check.', recordNote, records),
          item('✉', 'Letter to parents', 'One letter per student. {name} becomes the student\'s name.', [subject, letterText, h('label', { class: 'inline small' }, reply, ' Add a reply slip')], letters),
          item('📝', 'Paper quiz', 'A quiz as a question paper, for a test without computers.', [quizPick, h('label', { class: 'inline small' }, withKey, ' With the answer key')], paperQuiz),
          item('🎫', 'Join-code slips', '10 slips per page with the class code, to cut out and hand round.', null, slips),
          item('🪪', 'Sign-in cards', 'A card per student with their sign-in email and the class code. Press 🔑 first to print a new first password on each card.', [makePw, pwNote], cards),
          item('📚', 'Coursework evidence', "One pack per student: the code they handed in for each assignment, with marks and feedback, for moderators.", null, evidence),
          item('🏆', 'Honour roll', 'Students with a high overall mark, best first.', h('label', { class: 'inline small' }, 'From ', honourMin, ' %'), honourRoll),
          item('🤝', 'Parent meeting sheet', 'One page per student with marks, attendance and missing work, and space for notes.', null, meeting),
          item('🗂', 'Scheme of work', 'Your lessons and assignments in date order, with a column for objectives.', null, scheme),
          item('⚠', 'Incident record', 'A confidential form for the school file. Printed only: ClassCode keeps no copy.', [incWho, incWhat, incDone], incident),
          item('🧑‍🏫', 'Cover lesson pack', 'For a cover teacher: the work, what is open in ClassCode, sign-in help, a register to tick and your seating plan.', [coverWhen, coverWork, coverNotes], cover),
          item('🪑', 'Exam seating', 'Desks in rows with names, for a test.', h('div', { class: 'row' }, h('label', { class: 'inline small' }, 'Rows ', seatRows), h('label', { class: 'inline small' }, 'Desks per row ', seatCols), seatOrder), seating),
        ),
        h('h3', {}, '📒 Issued documents'),
        h('p', { class: 'muted small' }, 'Everything printed with a reference number. Withdraw one if it was replaced or printed by mistake: its QR check will then say so.'),
        regBox,
      );
    })
    .catch((e) => showError(err, e));
  return page(h('p', {}, h('a', { href: `#/class/${classId}` }, '← Back to the class')), title, err, body);
}

/** The whole school's register of issued documents (School settings, for admins). */
export function schoolRegisterCard({ backend, orgId }) {
  const box = h('div', {}, h('p', { class: 'muted small' }, 'Loading…'));
  const card = h('details', { class: 'card' }, h('summary', {}, h('strong', {}, '📒 Register of issued documents')), h('p', { class: 'muted small' }, 'Every certificate, report, record and letter printed with a reference number in this school.'), box);
  card.addEventListener(
    'toggle',
    () =>
      backend
        .listIssued({ orgId })
        .then((list) =>
          box.replaceChildren(
            list.length
              ? h('table', { class: 'issued' }, h('thead', {}, h('tr', {}, h('th', {}, 'Ref.'), h('th', {}, 'Document'), h('th', {}, 'Student'), h('th', {}, 'Class'), h('th', {}, 'Issued by'), h('th', {}, 'Date'))), h('tbody', {}, list.map((d) => h('tr', { class: d.revoked ? 'revoked' : '' }, h('td', {}, h('code', {}, d.ref)), h('td', {}, d.title + (d.revoked ? ' (withdrawn)' : '')), h('td', {}, d.studentName || '–'), h('td', {}, d.className), h('td', {}, d.issuedBy || '–'), h('td', {}, longDate(d.issuedAt, false, { weekday: false }))))))
              : h('p', { class: 'muted small' }, 'Nothing issued yet.'),
          ),
        )
        .catch(() => box.replaceChildren(h('p', { class: 'muted small' }, 'The register needs the latest database update (run supabase/schema.sql again).'))),
    { once: true },
  );
  return card;
}

/** The principal's term report: every class in the school, with marks, hand-ins and attendance (School settings). */
export function termReportCard({ backend, org }) {
  const err = errorBox();
  const from = h('input', { type: 'date', value: new Date(Date.now() - 120 * 86400000).toISOString().slice(0, 10), 'aria-label': 'Term started' });
  const go = async () => {
    err.hidden = true;
    try {
      const x = await backend.schoolExport(org.id);
      const coding = await backend.schoolCodingReport?.(org.id, from.value || '2000-01-01').catch(() => null);
      const be = !!org.print?.beDates;
      const start = from.value || '0000';
      const rows = x.classes.map((c) => {
        const marks = x.marks.filter((m) => m.class === c.class);
        const due = marks.filter((m) => !m.dueAt || m.dueAt <= new Date().toISOString());
        const handed = due.filter((m) => ['turned_in', 'returned', 'late'].includes(m.status)).length;
        const byStudent = new Map();
        for (const m of marks) if (m.score != null && m.outOf) { const t = byStudent.get(m.student) || [0, 0]; t[0] += Number(m.score); t[1] += Number(m.outOf); byStudent.set(m.student, t); }
        const avgs = [...byStudent.values()].map(([g, o]) => (g / o) * 100);
        const days = x.attendance.filter((a) => a.class === c.class && a.day >= start);
        return { ...c, avg: avgs.length ? Math.round(avgs.reduce((a, b) => a + b, 0) / avgs.length) : null, handIn: due.length ? Math.round((handed / due.length) * 100) : null, days: c.students ? Math.round((days.length / c.students) * 10) / 10 : 0, minutes: days.reduce((t, a) => t + (Number(a.minutes) || 0), 0) };
      });
      const students = rows.reduce((t, r) => t + r.students, 0);
      const ref = refNo('TRM');
      const html = `${titleBlock({ title: 'Term report', subtitle: `Coding classes since ${longDate(start, be, { weekday: false })}`, ref, be })}
        <div class="stats"><div><b>${rows.length}</b><span>classes</span></div><div><b>${students}</b><span>student places</span></div><div><b>${Math.round(rows.reduce((t, r) => t + r.minutes, 0) / 60)}</b><span>hours of coding</span></div></div>
        <table><thead><tr><th>Class</th><th>Teacher</th><th class="num">Students</th><th class="num">Average mark</th><th class="num">Work handed in</th><th class="num">Days per student</th></tr></thead>
        <tbody>${rows.map((r) => `<tr><td>${esc(r.class)}</td><td>${esc(r.teacher)}</td><td class="num">${r.students}</td><td class="num">${r.avg == null ? '–' : `${r.avg}%`}</td><td class="num">${r.handIn == null ? '–' : `${r.handIn}%`}</td><td class="num">${r.days}</td></tr>`).join('') || '<tr><td colspan="6">No classes yet.</td></tr>'}</tbody></table>
        <p class="meta">Average mark: the mean of each student's overall mark on marked work. Work handed in: of the work that is due. Days: days a student opened ClassCode in class since the start date.</p>
        ${coding?.length ? `<h2>Coding</h2>
        <table><thead><tr><th>Class</th><th class="num">Code handed in</th><th class="num">Checks passed</th><th class="num">Hidden checks passed</th><th class="num">Battles</th><th class="num">Contest problems solved</th><th class="num">Websites published</th></tr></thead>
        <tbody>${coding.map((r) => `<tr><td>${esc(r.class)}</td><td class="num">${r.codeHandedIn}</td><td class="num">${r.checksPct == null ? '–' : `${r.checksPct}%`}</td><td class="num">${r.hiddenPct == null ? '–' : `${r.hiddenPct}%`}</td><td class="num">${r.battles}</td><td class="num">${r.contestSolves}</td><td class="num">${r.sites}</td></tr>`).join('')}</tbody></table>
        <p class="meta">Code handed in: code work handed in since the start date. Checks passed: the average share of a task's checks that handed-in work passed. Hidden checks: the average best result on hidden checks (checked on the server).</p>` : ''}
        <h2>Comments</h2><div class="lines"></div>
        ${signatures([{ role: 'Head of department' }, { role: org.print?.principalTitle || 'Principal' }], { stamp: true })}`;
      printDocs({ title: `${org.name} – term report`, org, pages: [{ html, ref }], flow: true, css: '.stats{display:flex;gap:3mm;margin:3mm 0 4mm}.stats div{flex:1;border:1px solid var(--line);border-radius:3px;padding:2mm;text-align:center}.stats b{display:block;font-size:15pt}.stats span{color:var(--soft);font-size:8pt}.meta{color:var(--soft);font-size:8pt}.lines{height:26mm;background:repeating-linear-gradient(transparent 0 6.5mm,#d1d5db 6.5mm 6.8mm)}' });
    } catch (e) {
      showError(err, e);
    }
  };
  return h('details', { class: 'card', 'data-feature': 'printing' }, h('summary', {}, h('strong', {}, "🏫 Term report for the principal")), h('p', { class: 'muted small' }, 'One page with every class in the school: students, average marks, work handed in, attendance, and how the coding went (checks passed, battles, contests, websites).'), h('div', { class: 'row' }, h('label', { class: 'inline' }, 'Term started ', from), h('button', { class: 'btn small primary', onclick: go }, '🖨 Print')), err);
}
