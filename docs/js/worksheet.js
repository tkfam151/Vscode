// 🖨 Printable worksheets: a quiz on paper, for lessons without computers, with an
// answer sheet for the teacher. Opens a print-ready page in a new window.

const esc = (x) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const code = (t) => `<pre class="code">${esc(t)}</pre>`;
const lines = (n) => '<div class="lines">' + '<div></div>'.repeat(n) + '</div>';
const alts = (r) => (Array.isArray(r) ? r.map((x) => (Array.isArray(x) ? x.join(' / ') : x)) : [r]);

function questionHtml(q, n) {
  const pts = Number(q.points ?? 1);
  const head = `<h3>${n}. ${esc(q.type === 'calc' ? q.template : q.text || '')} <span class="pts">(${pts} mark${pts === 1 ? '' : 's'})</span></h3>`;
  switch (q.type) {
    case 'choice':
    case 'multi':
      return head + `<p class="hint">${q.type === 'multi' ? 'Tick every right answer.' : 'Tick one answer.'}</p><ul class="opts">${(q.options || []).map((o) => `<li>☐ ${esc(o)}</li>`).join('')}</ul>`;
    case 'blanks':
      return head + `<p class="passage">${esc(q.passage).replace(/___/g, '<span class="blank"></span>')}</p>`;
    case 'match':
      return head + `<table class="grid"><tr><th></th><th>Matches with</th></tr>${(q.options || []).map((l) => `<tr><td>${esc(l)}</td><td class="write"></td></tr>`).join('')}</table><p class="hint">Choose from: ${(q.right || []).map(esc).join(' · ')}</p>`;
    case 'order':
      return head + `<p class="hint">Number them 1, 2, 3… in the right order.</p><ul class="opts">${(q.options || []).map((o) => `<li>☐ ${esc(o)}</li>`).join('')}</ul>`;
    case 'parsons':
      return head + `<p class="hint">Write the lines in the right order, with their indents. Some lines may not be needed.</p><ul class="opts mono">${(q.options || []).map((o) => `<li>${esc(o)}</li>`).join('')}</ul>${lines(Math.min(14, (q.options || []).length + 2))}`;
    case 'predict':
      return head + code(q.code) + (q.input ? `<p class="hint">Typed in: ${esc(q.input.split('\n').join(' ⏎ '))}</p>` : '') + `<p class="hint">What will it print?</p>${lines(5)}`;
    case 'trace': {
      const cols = q.cols || [];
      return head + code(q.code) + `<p class="hint">Write each variable's new value when it changes, one row per change.</p><table class="grid trace"><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr>${`<tr>${cols.map(() => '<td class="write"></td>').join('')}</tr>`.repeat(q.rows || 5)}</table>`;
    }
    case 'label':
      return head + `<div class="pic"><img src="${esc(q.image)}" alt="">${(q.pins || []).map((p, i) => `<span class="pin" style="left:${p.x}%;top:${p.y}%">${i + 1}</span>`).join('')}</div>${(q.pins || []).map((_, i) => `<p>${i + 1}. <span class="blank wide"></span></p>`).join('')}`;
    case 'code':
      return head + lines(10);
    default:
      return head + lines(q.type === 'long' ? 8 : 2);
  }
}

function answerHtml(q, right, n) {
  if (right == null) return `<li>${n}. <em>Marked by the teacher</em></li>`;
  let a;
  if (q.type === 'choice') a = esc(q.options?.[right] ?? right);
  else if (q.type === 'multi') a = (right || []).map((i) => esc(q.options?.[i] ?? i)).join(', ');
  else if (q.type === 'match') a = (q.options || []).map((l, i) => `${esc(l)} → ${esc(alts(right[i])[0])}`).join('; ');
  else if (q.type === 'order') a = (right || []).map(esc).join(' → ');
  else if (q.type === 'parsons' || q.type === 'predict') a = code(Array.isArray(right) ? right.join('\n') : right);
  else if (q.type === 'trace') {
    const cols = q.cols || [];
    a = `<table class="grid trace"><tr>${cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr>${Array.from({ length: q.rows || 0 }, (_, r) => `<tr>${cols.map((c, ci) => `<td>${esc(right[r * cols.length + ci] || '')}</td>`).join('')}</tr>`).join('')}</table>`;
  } else if (q.type === 'number') a = `${esc(right.value)}${right.tol ? ` ± ${esc(right.tol)}` : ''}`;
  else if (q.type === 'calc') a = `Each student's numbers differ: ${esc(right.formula)}`;
  else a = alts(right).map(esc).join(' / ');
  return `<li>${n}. ${a}</li>`;
}

const CSS = `
body { font-family: system-ui, sans-serif; color: #111; margin: 24px; }
header { display: flex; justify-content: space-between; border-bottom: 2px solid #111; padding-bottom: 8px; margin-bottom: 14px; }
header h1 { font-size: 20px; margin: 0; } .who { font-size: 14px; } .who span { display: inline-block; border-bottom: 1px solid #555; width: 180px; margin-left: 4px; }
h3 { font-size: 15px; margin: 18px 0 6px; } .pts { font-weight: normal; color: #555; font-size: 13px; }
.hint { color: #444; font-size: 13px; margin: 4px 0; } .code { background: #f4f4f4; border: 1px solid #ccc; padding: 8px; font-size: 13px; white-space: pre-wrap; }
.opts { list-style: none; padding-left: 8px; } .opts li { margin: 4px 0; } .mono li { font-family: ui-monospace, monospace; font-size: 13px; }
.blank { display: inline-block; border-bottom: 1px solid #333; width: 110px; height: 1em; } .blank.wide { width: 260px; }
.lines div { border-bottom: 1px solid #bbb; height: 26px; }
.grid { border-collapse: collapse; margin: 6px 0; } .grid td, .grid th { border: 1px solid #555; padding: 4px 10px; min-width: 80px; height: 22px; font-size: 13px; }
.pic { position: relative; display: inline-block; max-width: 420px; } .pic img { max-width: 100%; } .pin { position: absolute; transform: translate(-50%, -50%); background: #111; color: #fff; border-radius: 50%; width: 20px; height: 20px; font-size: 12px; text-align: center; line-height: 20px; }
.q { break-inside: avoid; } .answers { break-before: page; } .answers li { margin: 6px 0; list-style: none; }
.bar { margin-bottom: 14px; } @media print { .bar { display: none; } body { margin: 0; } }
`;

/** Opens a print-ready worksheet for a quiz (and, after it, the answers). */
export async function printWorksheet(backend, assignmentId, className = '') {
  const a = await backend.getAssignment(assignmentId);
  const qs = a.quiz || [];
  const key = a.key || {};
  const w = window.open('', '_blank');
  if (!w) throw new Error('Allow pop-ups for ClassCode to print a worksheet');
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(a.title)} · worksheet</title><style>${CSS}</style></head><body>
<div class="bar"><button onclick="print()">🖨 Print</button> <label><input type="checkbox" id="ans" checked onchange="document.querySelector('.answers').hidden=!this.checked"> Include the answer sheet (on its own page)</label></div>
<header><div><h1>${esc(a.title)}</h1><div class="hint">${esc(className)}</div></div><div class="who">Name <span></span><br><br>Date <span></span></div></header>
${a.instructions ? `<p>${esc(a.instructions).slice(0, 2000)}</p>` : ''}
${qs.map((q, i) => `<div class="q">${questionHtml(q, i + 1)}</div>`).join('')}
<section class="answers"><header><h1>Answers · ${esc(a.title)}</h1></header><ol>${qs.map((q, i) => answerHtml(q, key[q.id], i + 1)).join('')}</ol></section>
</body></html>`);
  w.document.close();
}
