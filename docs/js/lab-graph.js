// 🗺 Graph algorithms: breadth-first and depth-first search, Dijkstra and A* step by step on a
// weighted graph. Shows the queue / stack / priority list, visited nodes, distances and the path.
import { h } from './assignments.js';
import { panel, svg } from './labs.js';

export const GRAPHS = {
  Town: { nodes: { A: [40, 60], B: [160, 30], C: [290, 60], D: [90, 170], E: [220, 150], F: [340, 190], G: [160, 260], H: [300, 280] }, edges: 'A-B4 A-D2 B-C5 B-E3 D-E6 C-E2 C-F4 E-F3 D-G5 E-G4 G-H3 F-H2' },
  Maze: { nodes: { S: [30, 150], A: [110, 60], B: [110, 240], C: [200, 60], D: [200, 150], E: [200, 240], F: [290, 100], T: [360, 180] }, edges: 'S-A3 S-B2 A-C2 B-E4 C-D1 D-E2 C-F6 D-F2 E-T7 F-T3' },
  Line: { nodes: { A: [30, 150], B: [110, 150], C: [190, 150], D: [270, 150], E: [350, 150] }, edges: 'A-B1 B-C1 C-D1 D-E1 A-C5 B-E9' },
};

export function parse(g) {
  const adj = Object.fromEntries(Object.keys(g.nodes).map((k) => [k, []]));
  const edges = g.edges.split(/\s+/).filter(Boolean).map((e) => {
    const [, a, b, w] = /^(\w)-(\w)(\d+)$/.exec(e);
    adj[a].push([b, +w]);
    adj[b].push([a, +w]);
    return [a, b, +w];
  });
  for (const k in adj) adj[k].sort((x, y) => x[0].localeCompare(y[0]));
  return { adj, edges };
}

/** Every step of an algorithm: { current, visited, frontier, dist, prev, note }. */
export function steps(g, algo, start, goal) {
  const { adj } = parse(g);
  const out = [];
  const dist = { [start]: 0 };
  const prev = {};
  const visited = [];
  const hd = (n) => Math.round(Math.hypot(g.nodes[n][0] - g.nodes[goal][0], g.nodes[n][1] - g.nodes[goal][1]) / 40);
  const snap = (current, frontier, note) => out.push({ current, visited: [...visited], frontier: frontier.map((f) => (Array.isArray(f) ? f[1] : f)), fval: frontier.map((f) => (Array.isArray(f) ? f[0] : null)), dist: { ...dist }, prev: { ...prev }, note });
  if (algo === 'bfs' || algo === 'dfs') {
    const list = [start];
    const seen = new Set([start]);
    snap(null, list, `Start: put ${start} in the ${algo === 'bfs' ? 'queue' : 'stack'}.`);
    while (list.length) {
      const n = algo === 'bfs' ? list.shift() : list.pop();
      visited.push(n);
      if (n === goal) {
        snap(n, list, `Take ${n}: it is the goal!`);
        break;
      }
      const add = adj[n].map(([m]) => m).filter((m) => !seen.has(m));
      (algo === 'dfs' ? [...add].reverse() : add).forEach((m) => (seen.add(m), (prev[m] = n), (dist[m] = dist[n] + 1), list.push(m)));
      snap(n, list, `Take ${n} from the ${algo === 'bfs' ? 'front of the queue' : 'top of the stack'}; add ${add.length ? add.join(', ') : 'nothing new'}.`);
    }
  } else {
    const pq = [[algo === 'astar' ? hd(start) : 0, start]];
    snap(null, pq, `Start: ${start} has distance 0.`);
    while (pq.length) {
      pq.sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1]));
      const [, n] = pq.shift();
      if (visited.includes(n)) continue;
      visited.push(n);
      if (n === goal) {
        snap(n, pq, `Take ${n} (smallest ${algo === 'astar' ? 'f = g + h' : 'distance'}): it is the goal! Shortest distance ${dist[n]}.`);
        break;
      }
      const changed = [];
      for (const [m, w] of adj[n]) {
        if (visited.includes(m)) continue;
        const d = dist[n] + w;
        if (dist[m] == null || d < dist[m]) {
          dist[m] = d;
          prev[m] = n;
          pq.push([algo === 'astar' ? d + hd(m) : d, m]);
          changed.push(`${m} = ${d}`);
        }
      }
      snap(n, pq, `Take ${n}; ${changed.length ? `new shorter distances: ${changed.join(', ')}` : 'no shorter distances'}.`);
    }
  }
  return out;
}

export const pathTo = (prev, start, goal) => {
  const p = [goal];
  while (p[0] !== start && prev[p[0]]) p.unshift(prev[p[0]]);
  return p[0] === start ? p : [];
};

const NAMES = { bfs: 'Breadth-first search', dfs: 'Depth-first search', dijkstra: 'Dijkstra', astar: 'A*' };

export function lab() {
  let gname = 'Town';
  let algo = 'bfs';
  let list = [];
  let i = 0;
  const pic = h('div', { class: 'gr-pic' });
  const info = h('div', { class: 'gr-info' });
  const startSel = h('select', { 'aria-label': 'Start', onchange: () => reset() });
  const goalSel = h('select', { 'aria-label': 'Goal', onchange: () => reset() });
  const fill = () => {
    const ks = Object.keys(GRAPHS[gname].nodes);
    startSel.replaceChildren(...ks.map((k) => h('option', {}, k)));
    goalSel.replaceChildren(...ks.map((k) => h('option', {}, k)));
    goalSel.value = ks.at(-1);
  };
  const draw = () => {
    const g = GRAPHS[gname];
    const { edges } = parse(g);
    const s = list[i] || { visited: [], frontier: [], dist: {}, prev: {}, note: 'Press Step.' };
    const path = s.current === goalSel.value ? pathTo(s.prev, startSel.value, goalSel.value) : [];
    const onPath = (a, b) => path.some((n, j) => j && ((path[j - 1] === a && n === b) || (path[j - 1] === b && n === a)));
    pic.replaceChildren(
      svg('svg', { viewBox: '0 0 390 310', class: 'gr-svg', role: 'img', 'aria-label': 'The graph' },
        ...edges.flatMap(([a, b, w]) => {
          const [x1, y1] = g.nodes[a];
          const [x2, y2] = g.nodes[b];
          return [svg('line', { x1, y1, x2, y2, class: onPath(a, b) ? 'gr-edge path' : 'gr-edge' }), algo === 'dijkstra' || algo === 'astar' ? svg('text', { x: (x1 + x2) / 2 + 4, y: (y1 + y2) / 2 - 4, class: 'gr-w' }, String(w)) : ''];
        }),
        ...Object.entries(g.nodes).map(([k, [x, y]]) =>
          svg('g', {}, svg('circle', { cx: x, cy: y, r: 16, class: `gr-node${k === s.current ? ' now' : s.visited.includes(k) ? ' done' : s.frontier.includes(k) ? ' front' : ''}` }), svg('text', { x, y: y + 5, class: 'gr-label' }, k), s.dist[k] != null && algo !== 'bfs' && algo !== 'dfs' ? svg('text', { x: x + 18, y: y - 14, class: 'gr-d' }, String(s.dist[k])) : ''),
        ),
      ),
    );
    const fname = algo === 'bfs' ? 'Queue' : algo === 'dfs' ? 'Stack (top on the right)' : 'Priority list';
    info.replaceChildren(
      h('p', { class: 'gr-note' }, list.length ? `Step ${i + 1} of ${list.length}: ` : '', s.note),
      h('div', { class: 'small' }, h('b', {}, `${fname}: `), s.frontier.length ? s.frontier.map((f, j) => (s.fval?.[j] != null ? `${f}(${s.fval[j]})` : f)).join(', ') : '(empty)'),
      h('div', { class: 'small' }, h('b', {}, 'Visited: '), s.visited.join(' → ') || '–'),
      path.length ? h('div', { class: 'small ok-line' }, `Path: ${path.join(' → ')}${algo === 'dijkstra' || algo === 'astar' ? ` (total ${s.dist[goalSel.value]})` : ` (${path.length - 1} edges)`}`) : '',
      h('div', { class: 'small muted' }, h('span', { class: 'gr-key now' }), ' now ', h('span', { class: 'gr-key front' }), ' waiting ', h('span', { class: 'gr-key done' }), ' visited'),
    );
  };
  const reset = () => ((list = steps(GRAPHS[gname], algo, startSel.value, goalSel.value)), (i = 0), draw());
  fill();
  reset();
  return panel(
    '🗺 Graph algorithms',
    h('div', { class: 'row' },
      h('select', { 'aria-label': 'Graph', onchange: (e) => ((gname = e.target.value), fill(), reset()) }, Object.keys(GRAPHS).map((k) => h('option', {}, k))),
      h('select', { 'aria-label': 'Algorithm', onchange: (e) => ((algo = e.target.value), reset()) }, Object.entries(NAMES).map(([k, t]) => h('option', { value: k }, t))),
      h('label', { class: 'small' }, 'From ', startSel), h('label', { class: 'small' }, 'to ', goalSel),
      h('button', { class: 'btn small', type: 'button', onclick: () => i > 0 && (i--, draw()) }, '◀'),
      h('button', { class: 'btn small primary', type: 'button', onclick: () => i < list.length - 1 && (i++, draw()) }, 'Step ▶'),
      h('button', { class: 'btn small', type: 'button', onclick: () => ((i = list.length - 1), draw()) }, '⏭ End'),
    ),
    h('div', { class: 'gr-wrap' }, pic, info),
    h('p', { class: 'small muted' }, 'BFS and DFS ignore the weights; BFS finds the fewest edges. Dijkstra finds the shortest total distance. A* adds a guess of the distance left (straight-line, h) so it often visits fewer nodes.'),
  );
}
