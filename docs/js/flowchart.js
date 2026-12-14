// 🔀 Flowchart: draws a student's Python as a flowchart (start, steps,
// input/output, decisions for if/elif/else, loops for for/while, and each
// function as its own small chart). Click a shape to jump to its line.
// It reads the code's layout (indents), so it works even when the code has errors.

import { pressable } from './keys.js';

const SVG = 'http://www.w3.org/2000/svg';

// ---------------------------------------------------------------- parsing --

/** Logical lines: [{ n, indent, text }], with bracketed lines joined and comments dropped. */
function logicalLines(code) {
  const out = [];
  const raw = String(code || '').replace(/\t/g, '    ').split('\n');
  for (let i = 0; i < raw.length; i++) {
    let text = raw[i];
    if (!text.trim() || /^\s*#/.test(text)) continue;
    const n = i + 1;
    const indent = text.length - text.trimStart().length;
    let depth = 0;
    const count = (t) => {
      for (const ch of t.replace(/(["'])(?:\\.|(?!\1).)*\1/g, '').replace(/#.*$/, '')) depth += '([{'.includes(ch) ? 1 : ')]}'.includes(ch) ? -1 : 0;
    };
    count(text);
    while ((depth > 0 || /\\\s*$/.test(text)) && i + 1 < raw.length) {
      i++;
      text = text.replace(/\\\s*$/, '') + ' ' + raw[i].trim();
      count(raw[i]);
    }
    out.push({ n, indent, text: text.trim().replace(/\s+#.*$/, '') });
  }
  return out;
}

/** A tree of blocks: { kind, text, n, body?, other? }. */
function parse(lines) {
  let i = 0;
  const block = (indent) => {
    const items = [];
    while (i < lines.length && lines[i].indent >= indent) {
      if (lines[i].indent > indent) {
        i++; // stray indent: skip it
        continue;
      }
      const { n, text } = lines[i++];
      const kw = /^(\w+)/.exec(text)?.[1];
      const head = text.replace(/:\s*$/, '');
      const inner = () => (i < lines.length && lines[i].indent > indent ? block(lines[i].indent) : []);
      const oneLine = /:\s*\S/.test(text) && /^(if|elif|else|for|while|def|try|except|finally|with)\b/.test(text) && !/^\w+\s*=/.test(text);
      const body = () => {
        if (oneLine) {
          const rest = text.slice(text.indexOf(':') + 1).trim();
          return [{ kind: 'stmt', text: rest, n }];
        }
        return inner();
      };
      if (kw === 'if') {
        const node = { kind: 'if', text: head.replace(/:.*$/, '').replace(/^if\s+/, ''), n, body: body(), other: [] };
        let tail = node;
        while (i < lines.length && lines[i].indent === indent && /^(elif|else)\b/.test(lines[i].text)) {
          const l = lines[i++];
          if (l.text.startsWith('elif')) {
            const next = { kind: 'if', text: l.text.replace(/:.*$/, '').replace(/^elif\s+/, ''), n: l.n, body: inner(), other: [] };
            tail.other = [next];
            tail = next;
          } else tail.other = inner();
        }
        items.push(node);
      } else if (kw === 'for' || kw === 'while') {
        const node = { kind: 'loop', text: head.replace(/:.*$/, ''), n, body: body() };
        if (i < lines.length && lines[i].indent === indent && /^else\b/.test(lines[i].text)) i++, inner(); // loop-else: rare, left out
        items.push(node);
      } else if (kw === 'def' || kw === 'class') {
        items.push({ kind: kw, text: head.replace(/^(def|class)\s+/, ''), n, body: inner() });
      } else if (kw === 'return') items.push({ kind: 'end', text: text, n });
      else if (/^(try|with|except|finally|else)\b/.test(text) && text.endsWith(':')) items.push({ kind: 'stmt', text: head, n }, ...inner());
      else if (/\binput\s*\(|\bprint\s*\(/.test(text)) items.push({ kind: 'io', text, n });
      else items.push({ kind: 'stmt', text, n });
    }
    return items;
  };
  return block(lines.length ? lines[0].indent : 0);
}

// ----------------------------------------------------------------- layout --

const short = (t, max = 34) => (t.length > max ? t.slice(0, max - 1) + '…' : t);
const textW = (t) => Math.min(280, Math.max(110, short(t).length * 7.4 + 28));
const GAP = 22;

function make(tag, attrs, text) {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text != null) e.textContent = text;
  return e;
}

/** Each layout: { w, h, draw(g, x, y) } where x is the centre and y the top. */
function shape(node, kind) {
  const label = short(node.text);
  const w = kind === 'decision' ? Math.max(150, textW(node.text) + 30) : textW(node.text);
  const h = kind === 'decision' ? 56 : 36;
  return {
    w,
    h,
    draw(g, x, y, onClick) {
      let s;
      if (kind === 'decision') s = make('polygon', { points: `${x},${y} ${x + w / 2},${y + h / 2} ${x},${y + h} ${x - w / 2},${y + h / 2}`, class: 'fc-dec' });
      else if (kind === 'io') s = make('polygon', { points: `${x - w / 2 + 10},${y} ${x + w / 2},${y} ${x + w / 2 - 10},${y + h} ${x - w / 2},${y + h}`, class: 'fc-io' });
      else if (kind === 'term') s = make('rect', { x: x - w / 2, y, width: w, height: h, rx: h / 2, class: 'fc-term' });
      else s = make('rect', { x: x - w / 2, y, width: w, height: h, rx: 4, class: 'fc-box' });
      const t = make('text', { x, y: y + h / 2 + 4, 'text-anchor': 'middle', class: 'fc-text' }, label);
      const grp = make('g', { class: node.n ? 'fc-node' : '' });
      if (node.n) {
        grp.append(make('title', {}, `Line ${node.n}: ${node.text}`));
        grp.addEventListener('click', () => onClick?.(node.n));
        pressable(grp, { label: `Go to line ${node.n}: ${node.text}` });
      }
      grp.append(s, t);
      g.append(grp);
    },
  };
}

const line = (g, pts, arrow = true) => g.append(make('polyline', { points: pts.map((p) => p.join(',')).join(' '), class: 'fc-line', 'marker-end': arrow ? 'url(#fc-arrow)' : '' }));
const tag = (g, x, y, t) => g.append(make('text', { x, y, class: 'fc-tag' }, t));

function seq(nodes) {
  const parts = nodes.map(layout).filter(Boolean);
  if (!parts.length) return { w: 40, h: 0, draw() {} };
  const w = Math.max(...parts.map((p) => p.w));
  const h = parts.reduce((s, p) => s + p.h, 0) + GAP * (parts.length - 1);
  return {
    w,
    h,
    draw(g, x, y, onClick) {
      let yy = y;
      parts.forEach((p, i) => {
        if (i) line(g, [[x, yy - GAP], [x, yy]]);
        p.draw(g, x, yy, onClick);
        yy += p.h + GAP;
      });
    },
  };
}

function layout(node) {
  if (node.kind === 'def' || node.kind === 'class') return null; // drawn as their own charts
  if (node.kind === 'stmt') return shape(node, 'box');
  if (node.kind === 'io') return shape(node, 'io');
  if (node.kind === 'end') return shape(node, 'term');
  if (node.kind === 'if') {
    const d = shape(node, 'decision');
    const a = seq(node.body);
    const b = seq(node.other);
    const colA = Math.max(a.w, 60);
    const colB = Math.max(b.w, 60);
    const w = Math.max(d.w, colA + colB + 40);
    const bodyH = Math.max(a.h, b.h);
    const h = d.h + 26 + bodyH + 26;
    return {
      w,
      h,
      draw(g, x, y, onClick) {
        d.draw(g, x, y, onClick);
        const left = x - w / 2;
        const xa = left + colA / 2;
        const xb = left + colA + 40 + colB / 2;
        const top = y + d.h + 26;
        const bottom = top + bodyH + 14;
        line(g, [[x - d.w / 2, y + d.h / 2], [xa, y + d.h / 2], [xa, top]], a.h > 0);
        tag(g, x - d.w / 2 - 26, y + d.h / 2 - 5, 'yes');
        line(g, [[x + d.w / 2, y + d.h / 2], [xb, y + d.h / 2], [xb, top]], b.h > 0);
        tag(g, x + d.w / 2 + 6, y + d.h / 2 - 5, 'no');
        a.draw(g, xa, top, onClick);
        b.draw(g, xb, top, onClick);
        line(g, [[xa, top + a.h], [xa, bottom], [x, bottom]], false);
        line(g, [[xb, top + b.h], [xb, bottom], [x, bottom], [x, y + h]], false);
      },
    };
  }
  if (node.kind === 'loop') {
    const d = shape(node, 'decision');
    const body = seq(node.body);
    const w = Math.max(d.w, body.w) + 60;
    const h = d.h + GAP + body.h + 30;
    return {
      w,
      h,
      draw(g, x, y, onClick) {
        d.draw(g, x, y, onClick);
        const top = y + d.h + GAP;
        line(g, [[x, y + d.h], [x, top]], body.h > 0);
        tag(g, x + 6, y + d.h + 14, node.text.startsWith('for') ? 'next' : 'yes');
        body.draw(g, x, top, onClick);
        const back = x - w / 2 + 8;
        line(g, [[x, top + body.h], [x, top + body.h + 12], [back, top + body.h + 12], [back, y + d.h / 2], [x - d.w / 2, y + d.h / 2]]);
        const out = x + w / 2 - 8;
        line(g, [[x + d.w / 2, y + d.h / 2], [out, y + d.h / 2], [out, y + h - 4], [x, y + h - 4], [x, y + h]], false);
        tag(g, x + d.w / 2 + 6, y + d.h / 2 - 5, node.text.startsWith('for') ? 'done' : 'no');
      },
    };
  }
  return shape(node, 'box');
}

/** Charts for a program: the main one, then one per function. */
export function flowcharts(code) {
  const tree = parse(logicalLines(code));
  const charts = [{ title: 'Main program', nodes: tree.filter((n) => n.kind !== 'def' && n.kind !== 'class'), start: 'Start', end: 'End' }];
  const walk = (nodes, prefix = '') => {
    for (const n of nodes) {
      if (n.kind === 'def') charts.push({ title: `${prefix}${n.text}`, nodes: n.body.filter((x) => x.kind !== 'def'), start: `${prefix}${n.text}`, end: 'Return', n: n.n });
      if (n.kind === 'class') walk(n.body, `${n.text.replace(/\(.*$/, '')}.`);
    }
  };
  walk(tree);
  return charts.filter((c, i) => i === 0 || c.nodes.length);
}

/** One chart as an <svg>. */
export function chartSvg(chart, onClick) {
  const body = seq([{ kind: 'end', text: chart.start, n: chart.n }, ...chart.nodes, ...(chart.nodes.at(-1)?.kind === 'end' ? [] : [{ kind: 'end', text: chart.end }])]);
  const pad = 20;
  const W = body.w + pad * 2;
  const H = body.h + pad * 2;
  const svg = make('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, class: 'fc-svg', role: 'img', 'aria-label': `Flowchart: ${chart.title}` });
  const defs = make('defs', {});
  const m = make('marker', { id: 'fc-arrow', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' });
  m.append(make('path', { d: 'M 0 0 L 10 5 L 0 10 z', class: 'fc-head' }));
  defs.append(m);
  svg.append(defs);
  const g = make('g', {});
  svg.append(g);
  body.draw(g, W / 2, pad, onClick);
  return svg;
}

/** The side panel. getCode() -> { path, content } | null. */
export function flowchartPanel({ getCode, goTo, onClose }) {
  const out = document.createElement('div');
  out.className = 'fc-out';
  const head = document.createElement('div');
  head.className = 'dbg-head';
  head.innerHTML = '<strong>🔀 Flowchart</strong>';
  const refresh = document.createElement('button');
  refresh.className = 'btn small';
  refresh.textContent = '↻ Redraw';
  const close = document.createElement('button');
  close.className = 'icon';
  close.title = 'Close';
  close.textContent = '✕';
  close.onclick = () => onClose?.();
  head.append(refresh, close);
  const note = document.createElement('p');
  note.className = 'muted small';
  note.textContent = 'Your Python as a flowchart. Diamonds are decisions (if) and loops (for, while); slanted boxes are input and output. Click a shape to go to its line.';
  const box = document.createElement('div');
  box.className = 'dbg-panel fc-panel';
  box.append(head, note, out);
  const run = () => {
    const f = getCode();
    out.replaceChildren();
    if (!f || !/\.py$/i.test(f.path)) {
      out.textContent = 'Open a .py file to see it as a flowchart.';
      return;
    }
    for (const c of flowcharts(f.content)) {
      const h = document.createElement('h4');
      h.textContent = c.title === 'Main program' ? 'Main program' : `Function ${c.title}`;
      out.append(h, chartSvg(c, goTo));
    }
  };
  refresh.onclick = run;
  return { el: box, run };
}
