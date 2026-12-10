// 📝 Exam paper builder: a printable test from the class's quiz questions, approved question-bank
// questions and the teacher's own written questions, in sections, with marks and answer lines.
// Prints on the school letterhead with a mark scheme. The draft is kept on this device.
import { h } from './assignments.js';
import { printDocs, titleBlock, orgFrom, esc } from './print.js';

const rid = () => Math.random().toString(36).slice(2, 9);
const L = (j) => String.fromCharCode(65 + j);
const PRINTABLE = new Set(['choice', 'multi', 'short']);
const total = (paper) => paper.sections.reduce((n, s) => n + s.items.reduce((m, q) => m + (Number(q.marks) || 0), 0), 0);

/** The question paper and the mark scheme as HTML. */
export function paperHtml(paper, className, be = false) {
  const marks = total(paper);
  let n = 0;
  const body = paper.sections
    .map((s) => {
      const items = s.items
        .map((q) => {
          n++;
          const opts = q.type === 'choice' || q.type === 'multi' ? `<p class="hint">${q.type === 'multi' ? 'Tick every correct answer.' : 'Tick one answer.'}</p><ol class="opts">${q.options.map((o, j) => `<li>☐ <b>${L(j)}</b>&nbsp; ${esc(o)}</li>`).join('')}</ol>` : '<div class="ans"></div>'.repeat(Math.max(1, Math.min(30, Number(q.lines) || (q.type === 'short' ? 2 : 6))));
          return `<li value="${n}"><div class="qt">${esc(q.text)} <span class="pts">[${esc(q.marks)}]</span></div>${opts}</li>`;
        })
        .join('');
      const sm = s.items.reduce((m, q) => m + (Number(q.marks) || 0), 0);
      return `${s.title ? `<h3 class="sec">${esc(s.title)} <span class="pts">(${sm} marks)</span></h3>` : ''}<ol class="qs">${items}</ol>`;
    })
    .join('');
  const sub = [className, paper.minutes ? `Time allowed: ${paper.minutes} minutes` : '', `Total: ${marks} marks`].filter(Boolean).join(' · ');
  const front = `${titleBlock({ title: paper.title || 'Test', subtitle: sub, be })}
    <div class="who">Name ________________________________________ Class ____________ No. ______ Date ________________</div>
    ${paper.instructions ? `<div class="instr">${esc(paper.instructions)}</div>` : ''}${body}<p class="end">— End of paper —</p>`;
  n = 0;
  const rows = paper.sections
    .flatMap((s) =>
      s.items.map((q) => {
        n++;
        const ans = q.type === 'choice' || q.type === 'multi' ? (q.answer || '').split(';').map((x) => x.trim()).filter(Boolean).map((a) => {
          const j = q.options.indexOf(a);
          return j >= 0 ? `${L(j)}. ${a}` : a;
        }).join('; ') : q.answer;
        return `<tr><td class="num">${n}</td><td>${esc(q.text)}</td><td class="ms">${esc(ans || '–')}</td><td class="num">${esc(q.marks)}</td></tr>`;
      }),
    )
    .join('');
  const scheme = `${titleBlock({ title: `Mark scheme: ${paper.title || 'Test'}`, subtitle: 'For teachers only. Do not hand out.', be })}
    <table><thead><tr><th>#</th><th>Question</th><th>Answer / marking points</th><th class="num">Marks</th></tr></thead><tbody>${rows}</tbody>
    <tfoot><tr><td></td><td></td><td><b>Total</b></td><td class="num"><b>${marks}</b></td></tr></tfoot></table>`;
  return { front, scheme };
}

export function examPaperView({ backend, page, classId }) {
  const KEY = `classcode_exampaper_${classId}`;
  let paper = { title: '', minutes: 45, instructions: 'Answer all the questions.\nWrite your answers in the spaces provided.', sections: [{ id: rid(), title: 'Section A', items: [] }] };
  try {
    const old = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (old?.sections) paper = old;
  } catch {}
  const keep = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(paper));
    } catch {}
  };
  let cls = {};
  const err = h('p', { class: 'error small', role: 'alert', hidden: true });
  const fail = (e) => ((err.textContent = e?.message || String(e)), (err.hidden = false));
  const sumEl = h('span', { class: 'pill' });
  const paperBox = h('div', { class: 'ep-paper' });
  const sources = h('div', { class: 'ep-sources' }, h('p', { class: 'muted small' }, 'Loading questions…'));
  const target = () => paper.sections[paper.sections.length - 1];
  const has = (src) => paper.sections.some((s) => s.items.some((q) => q.src === src));

  const add = (q) => {
    target().items.push({ id: rid(), ...q });
    keep();
    draw();
  };

  function draw() {
    sumEl.textContent = `${paper.sections.reduce((n, s) => n + s.items.length, 0)} questions · ${total(paper)} marks`;
    let n = 0;
    paperBox.replaceChildren(
      ...paper.sections.map((s, si) =>
        h(
          'div',
          { class: 'ep-sec' },
          h('div', { class: 'row ep-sec-head' }, h('input', { value: s.title, placeholder: 'Section title (optional)', 'aria-label': 'Section title', oninput: (e) => ((s.title = e.target.value), keep()) }), paper.sections.length > 1 && h('button', { type: 'button', class: 'icon', title: 'Remove this section (its questions too)', onclick: () => (paper.sections.splice(si, 1), keep(), draw()) }, '✕')),
          s.items.length ? '' : h('p', { class: 'muted small' }, si === paper.sections.length - 1 ? 'Add questions from the left: they go into this section.' : 'Empty section.'),
          ...s.items.map((q, qi) => {
            n++;
            const move = (d) => () => {
              const flat = paper.sections.flatMap((x, a) => x.items.map((_, b) => [a, b]));
              const k = flat.findIndex(([a, b]) => a === si && b === qi) + d;
              if (k < 0 || k >= flat.length) return;
              const [a, b] = flat[k];
              const item = s.items.splice(qi, 1)[0];
              paper.sections[a].items.splice(a === si ? b : d > 0 ? 0 : paper.sections[a].items.length, 0, item);
              keep();
              draw();
            };
            return h(
              'div',
              { class: 'ep-q' },
              h('span', { class: 'ep-n' }, `${n}.`),
              h('span', { class: 'ep-text', title: q.text }, q.text, h('span', { class: 'muted small' }, ` · ${q.type === 'long' ? 'written' : q.type}`)),
              h('label', { class: 'small inline' }, h('input', { type: 'number', min: 0, max: 50, value: q.marks, class: 'ep-marks', 'aria-label': `Marks for question ${n}`, oninput: (e) => ((q.marks = Math.max(0, Math.min(50, Number(e.target.value) || 0))), keep(), (sumEl.textContent = `${paper.sections.reduce((x, y) => x + y.items.length, 0)} questions · ${total(paper)} marks`)) }), ' mk'),
              h('span', { class: 'ep-tools' }, h('button', { type: 'button', class: 'icon', title: 'Up', onclick: move(-1) }, '↑'), h('button', { type: 'button', class: 'icon', title: 'Down', onclick: move(1) }, '↓'), h('button', { type: 'button', class: 'icon', title: 'Remove', onclick: () => (s.items.splice(qi, 1), keep(), draw(), drawSources()) }, '✕')),
            );
          }),
        ),
      ),
    );
  }

  let quizzes = [];
  let bank = [];
  function drawSources() {
    const qRow = (q, src) =>
      h('div', { class: `ep-src${has(src) ? ' used' : ''}` }, h('button', { type: 'button', class: 'btn small', disabled: has(src), onclick: () => (add(q), drawSources()) }, has(src) ? '✓' : '＋'), h('span', { class: 'small' }, q.text));
    // the teacher's own written question
    const wText = h('textarea', { rows: 2, placeholder: 'e.g. Explain why binary search needs a sorted list.', 'aria-label': 'Question' });
    const wMarks = h('input', { type: 'number', min: 1, max: 50, value: 4, 'aria-label': 'Marks' });
    const wLines = h('input', { type: 'number', min: 1, max: 30, value: 6, 'aria-label': 'Answer lines' });
    const wAns = h('textarea', { rows: 2, placeholder: 'Mark scheme: one marking point per line', 'aria-label': 'Mark scheme' });
    sources.replaceChildren(
      h('details', { class: 'ep-box', open: true }, h('summary', {}, '✍ Write a question'), wText, h('div', { class: 'row' }, h('label', { class: 'small inline' }, 'Marks ', wMarks), h('label', { class: 'small inline' }, 'Lines ', wLines)), wAns, h('button', { type: 'button', class: 'btn small primary', onclick: () => {
        if (!wText.value.trim()) return fail(new Error('Write the question first.'));
        err.hidden = true;
        add({ src: `own-${rid()}`, type: 'long', text: wText.value.trim(), options: [], answer: wAns.value.trim(), marks: Number(wMarks.value) || 1, lines: Number(wLines.value) || 6 });
        wText.value = wAns.value = '';
      } }, '＋ Add')),
      ...quizzes.map((a) =>
        h('details', { class: 'ep-box' }, h('summary', {}, `📝 ${a.title} (${a.qs.length})`), a.qs.length ? h('button', { type: 'button', class: 'btn small', onclick: () => (a.qs.forEach(([q, src]) => !has(src) && target().items.push({ id: rid(), ...q })), keep(), draw(), drawSources()) }, '＋ All') : '', ...a.qs.map(([q, src]) => qRow(q, src)), a.skipped ? h('p', { class: 'muted small' }, `${a.skipped} question${a.skipped === 1 ? '' : 's'} of other kinds can't go on paper.`) : ''),
      ),
      bank.length ? h('details', { class: 'ep-box' }, h('summary', {}, `🙋 Question bank (${bank.length})`), ...bank.map(([q, src]) => qRow(q, src))) : '',
    );
  }

  Promise.all([backend.getRoster(classId), backend.listAssignments(classId), backend.studentQuestions?.(classId).catch(() => []) || []])
    .then(async ([roster, list, sq]) => {
      cls = roster.class;
      if (!paper.title) paper.title = `${cls.name} test`;
      titleIn.value = paper.title;
      quizzes = await Promise.all(
        list
          .filter((a) => a.questions > 0)
          .map(async (a) => {
            const full = await backend.getAssignment(a.id);
            const key = full.key || {};
            const qs = [];
            let skipped = 0;
            for (const q of full.quiz || []) {
              if (!PRINTABLE.has(q.type)) {
                skipped++;
                continue;
              }
              const k = key[q.id];
              const answer = q.type === 'short' ? (k || []).join(' / ') : (Array.isArray(k) ? k : [k]).filter((j) => j != null).map((j) => q.options[j]).join('; ');
              qs.push([{ src: `${a.id}:${q.id}`, type: q.type, text: q.text, options: [...(q.options || [])], answer, marks: Number(q.points ?? 1), lines: 2 }, `${a.id}:${q.id}`]);
            }
            return { title: a.title, qs, skipped };
          }),
      );
      bank = (sq || []).filter((q) => q.status === 'approved' && q.answer != null).map((q) => [{ src: `bank:${q.id}`, type: q.kind === 'choice' ? 'choice' : 'short', text: q.text, options: [...(q.options || [])], answer: String(q.answer), marks: 1, lines: 2 }, `bank:${q.id}`]);
      drawSources();
      draw();
    })
    .catch(fail);

  const titleIn = h('input', { value: paper.title, maxlength: 120, 'aria-label': 'Paper title', oninput: () => ((paper.title = titleIn.value), keep()) });
  const minutes = h('input', { type: 'number', min: 0, max: 300, value: paper.minutes, 'aria-label': 'Minutes', oninput: () => ((paper.minutes = Number(minutes.value) || 0), keep()) });
  const instr = h('textarea', { rows: 2, value: paper.instructions, 'aria-label': 'Instructions', oninput: () => ((paper.instructions = instr.value), keep()) });
  const withScheme = h('input', { type: 'checkbox', checked: true });
  const print = () => {
    err.hidden = true;
    try {
      if (!total(paper) && !paper.sections.some((s) => s.items.length)) throw new Error('Add some questions first.');
      const org = orgFrom(cls);
      const { front, scheme } = paperHtml(paper, cls.name || '', !!org.print?.beDates);
      printDocs({ title: paper.title || 'Test', org, pages: [{ html: front }, ...(withScheme.checked ? [{ html: scheme }] : [])], flow: true, note: withScheme.checked ? 'The question paper, then the mark scheme on its own page' : 'The question paper', css: '.who{margin:3mm 0 4mm;font-size:9.5pt}.instr{white-space:pre-wrap;margin-bottom:3mm}.sec{font-size:11pt;margin:5mm 0 2mm;border-bottom:1px solid var(--line)}.qs>li{margin:0 0 5mm;break-inside:avoid}.qt{font-weight:600;white-space:pre-wrap}.pts{color:var(--soft);font-weight:400}.hint{margin:0;font-size:8pt;color:var(--soft)}.opts{list-style:none;padding-left:2mm;margin:1mm 0}.opts li{margin:1mm 0}.ans{border-bottom:1px solid #9ca3af;height:9mm}.end{text-align:center;color:var(--soft);margin-top:6mm}.ms{white-space:pre-wrap}' });
    } catch (e) {
      fail(e);
    }
  };

  draw();
  return page(
    h('p', {}, h('a', { href: `#/class/${classId}` }, '← Back to the class')),
    h('div', { class: 'row spread' }, h('h2', {}, '📝 Exam paper'), sumEl),
    err,
    h('div', { class: 'ep-head' }, h('label', { class: 'small' }, 'Title', titleIn), h('label', { class: 'small' }, 'Minutes', minutes), h('label', { class: 'small ep-instr' }, 'Instructions', instr)),
    h('div', { class: 'ep-wrap' },
      h('div', {}, h('h3', { class: 'small-h' }, 'Add questions'), sources),
      h('div', {}, h('div', { class: 'row spread' }, h('h3', { class: 'small-h' }, 'The paper'), h('span', { class: 'row' }, h('button', { type: 'button', class: 'btn small', onclick: () => (paper.sections.push({ id: rid(), title: `Section ${L(paper.sections.length)}`, items: [] }), keep(), draw()) }, '＋ Section'), h('button', { type: 'button', class: 'btn small', onclick: () => confirm('Start a new empty paper?') && ((paper.sections = [{ id: rid(), title: 'Section A', items: [] }]), keep(), draw(), drawSources()) }, 'Clear'))), paperBox,
        h('div', { class: 'row' }, h('label', { class: 'inline small' }, withScheme, ' With the mark scheme'), h('button', { type: 'button', class: 'btn primary', onclick: print }, '🖨 Print')),
        h('p', { class: 'muted small' }, 'Kept on this device. Prints on your school letterhead.'))),
  );
}
