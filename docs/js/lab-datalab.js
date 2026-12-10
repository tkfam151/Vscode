// 📊 Data lab: load a CSV (or a sample), see it as a table with column summaries, draw bar, line
// and scatter charts, and explore it with Python (the CSV is ready as `rows`; bar(), line() and
// scatter() draw charts here). Everything stays in the browser.
import { h } from './assignments.js';
import { panel, labTabs } from './labs.js';

export const SAMPLES = {
  'Class marks': `Name,House,Year,Test1,Test2,Homework
Ana,Red,9,62,71,8
Ben,Blue,9,48,55,6
Chen,Green,10,81,78,9
Dao,Red,11,90,94,10
Eli,Blue,10,55,67,7
Fay,Green,9,73,70,8
Gus,Red,10,38,52,4
Hana,Blue,11,88,85,9
Ivan,Green,11,66,74,7
Jo,Red,9,59,63,5`,
  'Weather': `Month,Rain_mm,MaxTemp_C,SunHours
Jan,10,32,260
Feb,25,33,240
Mar,40,34,250
Apr,80,35,230
May,190,34,190
Jun,150,33,160
Jul,160,33,160
Aug,190,33,150
Sep,320,32,140
Oct,240,32,170
Nov,50,31,220
Dec,15,31,250`,
  'Screen time survey': `Student,Age,ScreenHours,SleepHours,Sport
S1,12,3.5,8.5,Yes
S2,13,5.0,7.5,No
S3,12,2.0,9.0,Yes
S4,14,6.5,6.5,No
S5,13,4.0,8.0,Yes
S6,15,7.0,6.0,No
S7,14,3.0,8.5,Yes
S8,15,5.5,7.0,Yes
S9,12,1.5,9.5,Yes
S10,13,4.5,7.5,No`,
};

/** Parses CSV text (quoted fields allowed) into { cols, rows } where rows are arrays of strings. */
export function parseCsv(text) {
  const lines = [];
  let row = [];
  let cell = '';
  let q = false;
  const s = String(text || '').replace(/\r\n?/g, '\n');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"' && s[i + 1] === '"') (cell += '"'), i++;
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') row.push(cell), (cell = '');
    else if (c === '\n') row.push(cell), lines.push(row), (row = []), (cell = '');
    else cell += c;
  }
  if (cell !== '' || row.length) row.push(cell), lines.push(row);
  const full = lines.filter((r) => r.some((x) => x.trim() !== ''));
  if (!full.length) return { cols: [], rows: [] };
  const cols = full[0].map((c, i) => c.trim() || `Column${i + 1}`);
  return { cols, rows: full.slice(1).map((r) => cols.map((_, i) => (r[i] ?? '').trim())) };
}

const num = (v) => (v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
const round = (x) => Math.round(x * 100) / 100;

/** Count, mean, median, min and max for a numeric column; counts of values for a text column. */
export function summarise(values) {
  const nums = values.map(num);
  if (values.length && nums.every((x) => x != null)) {
    const s = [...nums].sort((a, b) => a - b);
    const mid = s.length >> 1;
    return { kind: 'number', count: s.length, mean: round(s.reduce((a, b) => a + b, 0) / s.length), median: s.length % 2 ? s[mid] : round((s[mid - 1] + s[mid]) / 2), min: s[0], max: s.at(-1) };
  }
  const counts = {};
  values.forEach((v) => (counts[v] = (counts[v] || 0) + 1));
  return { kind: 'text', count: values.length, counts };
}

const COLOURS = ['#2563eb', '#16a34a', '#ea580c', '#9333ea', '#dc2626', '#0891b2'];

/** An SVG chart: kind bar | line | scatter; labels are x values, series [{name, values}]. */
export function chartSvg({ kind, labels, series, title = '', xTitle = '', yTitle = '' }) {
  const W = 560;
  const H = 300;
  const L = 52;
  const B = 46;
  const T = 26;
  const R = 12;
  const all = series.flatMap((s) => s.values).filter((v) => Number.isFinite(v));
  const xs = kind === 'scatter' ? labels.map(Number) : [];
  let lo = Math.min(0, ...all);
  let hi = Math.max(...all, 1);
  if (hi === lo) hi = lo + 1;
  const ys = (v) => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
  const x0 = Math.min(...xs);
  const x1 = Math.max(...xs);
  const xsPos = (i) => (kind === 'scatter' ? L + (W - L - R) * (x1 === x0 ? 0.5 : (xs[i] - x0) / (x1 - x0)) : L + ((W - L - R) * (i + 0.5)) / labels.length);
  const ns = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs, text) => {
    const e = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    if (text != null) e.textContent = text;
    return e;
  };
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'dl-chart', role: 'img', 'aria-label': title || `${kind} chart` });
  if (title) svg.append(el('text', { x: W / 2, y: 16, 'text-anchor': 'middle', class: 'dl-title' }, title));
  for (let k = 0; k <= 4; k++) {
    const v = lo + ((hi - lo) * k) / 4;
    svg.append(el('line', { x1: L, x2: W - R, y1: ys(v), y2: ys(v), class: 'dl-grid' }), el('text', { x: L - 6, y: ys(v) + 4, 'text-anchor': 'end', class: 'dl-tick' }, String(round(v))));
  }
  svg.append(el('line', { x1: L, x2: W - R, y1: ys(Math.max(lo, 0)), y2: ys(Math.max(lo, 0)), class: 'dl-axis' }));
  const every = Math.ceil(labels.length / 14);
  if (kind === 'scatter')
    for (let k = 0; k <= 4; k++) {
      const v = x0 + ((x1 - x0) * k) / 4;
      svg.append(el('text', { x: L + ((W - L - R) * k) / 4, y: H - B + 16, 'text-anchor': 'middle', class: 'dl-tick' }, String(round(v))));
    }
  else labels.forEach((l, i) => i % every === 0 && svg.append(el('text', { x: xsPos(i), y: H - B + 16, 'text-anchor': 'middle', class: 'dl-tick' }, String(l).slice(0, 10))));
  if (xTitle) svg.append(el('text', { x: L + (W - L - R) / 2, y: H - 8, 'text-anchor': 'middle', class: 'dl-axis-title' }, xTitle));
  if (yTitle) svg.append(el('text', { x: 12, y: T + (H - T - B) / 2, 'text-anchor': 'middle', transform: `rotate(-90 12 ${T + (H - T - B) / 2})`, class: 'dl-axis-title' }, yTitle));
  const slot = (W - L - R) / Math.max(1, labels.length);
  const bw = (slot * 0.8) / series.length;
  series.forEach((s, si) => {
    const c = COLOURS[si % COLOURS.length];
    if (kind === 'bar')
      s.values.forEach((v, i) => {
        if (!Number.isFinite(v)) return;
        const x = L + slot * i + slot * 0.1 + bw * si;
        const y = ys(Math.max(v, 0));
        svg.append(el('rect', { x, y, width: Math.max(1, bw - 1), height: Math.abs(ys(v) - ys(0)), fill: c }, null), el('title', {}, `${labels[i]}: ${v}`));
      });
    else if (kind === 'line') {
      const pts = s.values.map((v, i) => (Number.isFinite(v) ? `${xsPos(i)},${ys(v)}` : null)).filter(Boolean);
      svg.append(el('polyline', { points: pts.join(' '), fill: 'none', stroke: c, 'stroke-width': 2.5 }));
      s.values.forEach((v, i) => Number.isFinite(v) && svg.append(el('circle', { cx: xsPos(i), cy: ys(v), r: 3.5, fill: c })));
    } else s.values.forEach((v, i) => Number.isFinite(v) && Number.isFinite(xs[i]) && svg.append(el('circle', { cx: xsPos(i), cy: ys(v), r: 5, fill: c, 'fill-opacity': 0.75 })));
  });
  if (series.length > 1) series.forEach((s, si) => svg.append(el('rect', { x: L + 8 + si * 110, y: T - 4, width: 10, height: 10, fill: COLOURS[si % COLOURS.length] }), el('text', { x: L + 22 + si * 110, y: T + 5, class: 'dl-tick' }, s.name)));
  return svg;
}

const table = (d, max = 100) =>
  h('div', { class: 'table-wrap' }, h('table', { class: 'grid-table small' }, h('tr', {}, d.cols.map((c) => h('th', {}, c))), d.rows.slice(0, max).map((r) => h('tr', {}, r.map((v) => h('td', { class: num(v) != null ? 'num' : '' }, v))))), d.rows.length > max ? h('p', { class: 'muted small' }, `Showing ${max} of ${d.rows.length} rows.`) : '');

const PY_START = `# rows is a list of dictionaries, one for each row of the CSV.
# Numbers are already numbers. Try changing this, then press Run.
print(len(rows), "rows")
print(rows[0])

# Draw a chart: bar(labels, values), line(labels, values) or scatter(xs, ys)
`;

async function runPy(d, code) {
  const head = `import json as _j
_cols = ${JSON.stringify(d.cols)}
def _n(v):
    try:
        f = float(v)
        return int(f) if f.is_integer() and '.' not in v else f
    except ValueError:
        return v
rows = [{c: _n(v) for c, v in zip(_cols, r)} for r in _j.loads(${JSON.stringify(JSON.stringify(d.rows))})]
columns = _cols
def _chart(kind, a, b, title='', name=''):
    print('@@CHART@@' + _j.dumps({'kind': kind, 'labels': [str(x) if kind != 'scatter' else x for x in a], 'values': list(b), 'title': str(title), 'name': str(name)}, default=str))
def bar(labels, values, title=''): _chart('bar', labels, values, title)
def line(labels, values, title=''): _chart('line', labels, values, title)
def scatter(xs, ys, title=''): _chart('scatter', xs, ys, title)
`;
  const { runPython } = await import('./contest.js');
  const r = await runPython(head + code, '', 20000);
  const lines = String(r.output || '').split('\n');
  const charts = [];
  const text = [];
  for (const l of lines) {
    if (l.startsWith('@@CHART@@')) {
      try {
        charts.push(JSON.parse(l.slice(9)));
      } catch {}
    } else text.push(l);
  }
  return { text: text.join('\n').replace(/\n+$/, ''), charts, status: r.status };
}

export function lab() {
  let d = parseCsv(SAMPLES['Class marks']);
  const csv = h('textarea', { class: 'code-input', rows: 7, spellcheck: 'false', 'aria-label': 'CSV data' }, SAMPLES['Class marks']);
  const info = h('div', {});
  const pick = h('select', { 'aria-label': 'Sample data', onchange: () => ((csv.value = SAMPLES[pick.value] || csv.value), load()) }, h('option', { value: '' }, 'Choose a sample…'), Object.keys(SAMPLES).map((k) => h('option', { value: k }, `📄 ${k}`)));
  const file = h('input', {
    type: 'file',
    accept: '.csv,text/csv,text/plain',
    'aria-label': 'Open a CSV file',
    onchange: async () => {
      const f = file.files[0];
      if (!f) return;
      if (f.size > 500000) return info.replaceChildren(h('p', { class: 'error' }, 'That file is too big (500 KB at most).'));
      csv.value = await f.text();
      load();
    },
  });
  const load = () => {
    d = parseCsv(csv.value);
    info.replaceChildren(d.cols.length ? h('p', { class: 'ok-line small' }, `✓ ${d.rows.length} rows and ${d.cols.length} columns.`) : h('p', { class: 'error' }, 'No data: the first line should be the column names.'));
    redraw();
  };
  const view = h('div', {});
  let redraw = () => {};
  const tabs = labTabs([
    [
      '📋 Table',
      () => {
        const box = h('div', {});
        const sortSel = h('select', { 'aria-label': 'Sort by', onchange: () => draw() });
        const filt = h('input', { type: 'search', placeholder: 'Show rows containing…', 'aria-label': 'Filter rows', oninput: () => draw() });
        const draw = () => {
          sortSel.replaceChildren(h('option', { value: '' }, 'In file order'), ...d.cols.flatMap((c, i) => [h('option', { value: `${i}:a`, selected: sortSel.value === `${i}:a` }, `${c} ↑`), h('option', { value: `${i}:d`, selected: sortSel.value === `${i}:d` }, `${c} ↓`)]));
          let rows = d.rows.filter((r) => !filt.value || r.some((v) => v.toLowerCase().includes(filt.value.toLowerCase())));
          if (sortSel.value) {
            const [i, dir] = sortSel.value.split(':');
            rows = [...rows].sort((a, b) => {
              const x = num(a[i]);
              const y = num(b[i]);
              const c = x != null && y != null ? x - y : String(a[i]).localeCompare(String(b[i]));
              return dir === 'd' ? -c : c;
            });
          }
          box.replaceChildren(table({ cols: d.cols, rows }));
        };
        redraw = draw;
        draw();
        return h('div', {}, h('div', { class: 'row' }, sortSel, filt), box);
      },
    ],
    [
      '🧮 Summary',
      () => {
        const box = h('div', {});
        const draw = () =>
          box.replaceChildren(
            h('div', { class: 'dl-sum' }, d.cols.map((c, i) => {
              const s = summarise(d.rows.map((r) => r[i]));
              return h(
                'div',
                { class: 'card dl-col' },
                h('b', {}, c),
                s.kind === 'number'
                  ? h('table', { class: 'grid-table small' }, [['Count', s.count], ['Mean', s.mean], ['Median', s.median], ['Min', s.min], ['Max', s.max], ['Range', round(s.max - s.min)]].map(([a, b]) => h('tr', {}, h('td', {}, a), h('td', { class: 'num' }, String(b)))))
                  : h('div', { class: 'small' }, Object.keys(s.counts).length > 8 ? `${Object.keys(s.counts).length} different values` : Object.entries(s.counts).map(([v, n]) => h('div', {}, `${v || '(blank)'}: ${n}`))),
              );
            })),
          );
        redraw = draw;
        draw();
        return box;
      },
    ],
    [
      '📈 Chart',
      () => {
        const box = h('div', { class: 'dl-chart-box' });
        const kind = h('select', { 'aria-label': 'Chart type', onchange: () => draw() }, [['bar', '📊 Bar'], ['line', '📈 Line'], ['scatter', '⚬ Scatter']].map(([v, t]) => h('option', { value: v }, t)));
        const xSel = h('select', { 'aria-label': 'Across the bottom', onchange: () => draw() });
        const ySel = h('select', { 'aria-label': 'Up the side', multiple: true, size: 3, onchange: () => draw() });
        const avg = h('input', { type: 'checkbox', onchange: () => draw() });
        const note = h('p', { class: 'muted small' });
        const fill = () => {
          const numeric = d.cols.filter((_, i) => d.rows.length && d.rows.every((r) => num(r[i]) != null));
          const keepX = xSel.value;
          const keepY = [...ySel.selectedOptions].map((o) => o.value);
          xSel.replaceChildren(...d.cols.map((c) => h('option', { value: c, selected: c === keepX }, c)));
          ySel.replaceChildren(...numeric.map((c) => h('option', { value: c, selected: keepY.includes(c) }, c)));
          if (!ySel.selectedOptions.length) {
            const first = [...ySel.options].find((o) => o.value !== (xSel.value || d.cols[0])) || ySel.options[0];
            if (first) first.selected = true;
          }
        };
        const draw = () => {
          if (!d.cols.length) return box.replaceChildren(h('p', { class: 'muted' }, 'Load some data first.'));
          if (!xSel.options.length) fill();
          const xi = d.cols.indexOf(xSel.value);
          const ycols = [...ySel.selectedOptions].map((o) => o.value);
          if (!ycols.length) return box.replaceChildren(h('p', { class: 'muted' }, 'Pick a number column to go up the side.'));
          let labels = d.rows.map((r) => r[xi]);
          let series = ycols.map((c) => ({ name: c, values: d.rows.map((r) => num(r[d.cols.indexOf(c)])) }));
          note.textContent = '';
          if (avg.checked && kind.value !== 'scatter') {
            const groups = [...new Set(labels)];
            series = series.map((s) => ({ name: `${s.name} (mean)`, values: groups.map((g) => round(s.values.filter((_, i) => labels[i] === g).reduce((a, b) => a + b, 0) / labels.filter((l) => l === g).length)) }));
            labels = groups;
            note.textContent = `One ${kind.value === 'bar' ? 'bar' : 'point'} for each ${xSel.value}, showing the mean.`;
          }
          if (kind.value === 'scatter' && labels.some((v) => num(v) == null)) return box.replaceChildren(h('p', { class: 'error' }, `A scatter graph needs numbers across the bottom too: ${xSel.value} isn't all numbers.`));
          box.replaceChildren(chartSvg({ kind: kind.value, labels, series, xTitle: xSel.value, yTitle: ycols.length === 1 ? ycols[0] : '' }));
        };
        redraw = () => (xSel.replaceChildren(), ySel.replaceChildren(), draw());
        draw();
        return h('div', {}, h('div', { class: 'row dl-controls' }, h('label', {}, 'Chart ', kind), h('label', {}, 'Across ', xSel), h('label', {}, 'Up ', ySel), h('label', { class: 'small' }, avg, ' Group the same values (mean)')), note, box, h('p', { class: 'muted small' }, 'Hold Ctrl (or ⌘) to pick more than one column to go up the side.'));
      },
    ],
    [
      '🐍 Python',
      () => {
        const code = h('textarea', { class: 'code-input', rows: 10, spellcheck: 'false', autocapitalize: 'off', 'aria-label': 'Python code' }, PY_START);
        const out = h('div', {});
        const go = async () => {
          out.replaceChildren(h('p', { class: 'muted' }, 'Running… (the first run takes a few seconds)'));
          try {
            const r = await runPy(d, code.value);
            out.replaceChildren(
              r.text ? h('pre', { class: 'output dl-out' }, r.text) : '',
              ...r.charts.map((c) => (Array.isArray(c.values) && c.values.length ? chartSvg({ kind: c.kind, labels: c.labels, series: [{ name: c.name || 'values', values: c.values.map(Number) }], title: c.title }) : h('p', { class: 'error' }, 'A chart needs some values.'))),
              r.status === 124 ? h('p', { class: 'error' }, 'It took too long and was stopped.') : '',
            );
          } catch (e) {
            out.replaceChildren(h('p', { class: 'error' }, e.message));
          }
        };
        code.onkeydown = (e) => e.key === 'Enter' && (e.ctrlKey || e.metaKey) && (e.preventDefault(), go());
        const ideas = [
          ['Mean of a column', `marks = [r["${d.cols.find((c, i) => d.rows.every((x) => num(x[i]) != null)) || d.cols[0]}"] for r in rows]\nprint("Mean:", sum(marks) / len(marks))\n`],
          ['Count each value', `from collections import Counter\nprint(Counter(r["${d.cols[1] || d.cols[0]}"] for r in rows))\n`],
          ['Bar chart', `bar([r["${d.cols[0]}"] for r in rows], [r["${d.cols.find((c, i) => d.rows.every((x) => num(x[i]) != null)) || d.cols[0]}"] for r in rows], "My chart")\n`],
          ['Filter rows', `for r in rows:\n    if r["${d.cols.find((c, i) => d.rows.every((x) => num(x[i]) != null)) || d.cols[0]}"] > 50:\n        print(r["${d.cols[0]}"])\n`],
        ];
        return h('div', {}, h('div', { class: 'row' }, h('span', { class: 'small muted' }, 'Add: '), ideas.map(([t, c]) => h('button', { class: 'btn small', type: 'button', onclick: () => ((code.value = code.value.replace(/\n*$/, '\n\n') + c), code.focus()) }, t))), code, h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'button', onclick: go, title: 'Ctrl+Enter' }, '▶ Run'), h('span', { class: 'muted small' }, `Columns: ${d.cols.join(', ')}`)), out);
      },
    ],
  ]);
  load();
  return h('div', {}, panel('📄 Data', h('div', { class: 'row' }, pick, h('label', { class: 'btn small' }, '📂 Open a CSV file', file), h('button', { class: 'btn small', type: 'button', onclick: load }, '↻ Use this data')), csv, info), view, tabs);
}
