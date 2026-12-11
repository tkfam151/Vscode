// 🧬 Game of Life lab: Conway's cellular automaton on a grid. Click cells, play or step, try
// famous patterns, change the rule, and see the same rules written in Python.
import { h } from './assignments.js';
import { panel, best } from './labs.js';
import { lifeStep, PATTERNS, place } from './lab-kit.js';

const R = 24;
const C = 36;
const PY = `def step(grid):
    rows, cols = len(grid), len(grid[0])
    new = [[0] * cols for _ in range(rows)]
    for y in range(rows):
        for x in range(cols):
            n = 0
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    if dx or dy:
                        n += grid[(y + dy) % rows][(x + dx) % cols]
            if grid[y][x] == 1 and n in (2, 3):
                new[y][x] = 1      # survives
            elif grid[y][x] == 0 and n == 3:
                new[y][x] = 1      # is born
    return new`;

export function lab() {
  let grid = place(Array.from({ length: R }, () => Array(C).fill(0)), PATTERNS.Glider);
  let gen = 0;
  let timer = null;
  const rule = h('select', { 'aria-label': 'Rule' }, [['B3/S23', "Conway's Life (B3/S23)"], ['B36/S23', 'HighLife (B36/S23)'], ['B2/S', 'Seeds (B2/S)'], ['B3/S012345678', 'Life without death']].map(([v, t]) => h('option', { value: v }, t)));
  const board = h('div', { class: 'life-board', style: `grid-template-columns: repeat(${C}, 1fr)`, role: 'grid', 'aria-label': 'Life grid' });
  const info = h('p', { class: 'small muted' });
  const cells = [];
  for (let y = 0; y < R; y++)
    for (let x = 0; x < C; x++) {
      const c = h('button', { type: 'button', class: 'life-cell', 'aria-label': `Row ${y + 1} column ${x + 1}`, onclick: () => ((grid[y][x] ^= 1), draw()) });
      cells.push(c);
      board.append(c);
    }
  const draw = () => {
    let alive = 0;
    grid.flat().forEach((v, i) => {
      cells[i].classList.toggle('on', !!v);
      alive += v;
    });
    info.textContent = `Generation ${gen} · ${alive} alive`;
    best('life', gen);
  };
  const step = () => {
    grid = lifeStep(grid, rule.value);
    gen++;
    draw();
  };
  const playBtn = h('button', { type: 'button', class: 'btn small primary', onclick: () => toggle() }, '▶ Play');
  const toggle = (stop) => {
    if (timer || stop) {
      clearInterval(timer);
      timer = null;
      playBtn.textContent = '▶ Play';
    } else {
      timer = setInterval(() => (board.isConnected ? step() : toggle(true)), 160);
      playBtn.textContent = '⏸ Pause';
    }
  };
  const load = (pat) => ((grid = place(grid, pat)), (gen = 0), draw());
  draw();
  return h('div', {},
    panel('🧬 Game of Life',
      h('div', { class: 'row git-tools' }, playBtn,
        h('button', { type: 'button', class: 'btn small', onclick: step }, '⏭ Step'),
        h('button', { type: 'button', class: 'btn small', onclick: () => ((grid = grid.map((r) => r.map(() => (Math.random() < 0.25 ? 1 : 0)))), (gen = 0), draw()) }, '🎲 Random'),
        h('button', { type: 'button', class: 'btn small', onclick: () => ((grid = grid.map((r) => r.map(() => 0))), (gen = 0), draw()) }, '🧹 Clear'),
        rule),
      h('div', { class: 'row git-chips' }, Object.entries(PATTERNS).map(([name, pat]) => h('button', { type: 'button', class: 'chip', onclick: () => load(pat) }, name))),
      board, info),
    panel('📖 The rules',
      h('p', { class: 'small' }, 'Each square looks at its 8 neighbours. A live square with 2 or 3 live neighbours survives. An empty square with exactly 3 is born. Everything else is empty next time. The edges wrap round.'),
      h('p', { class: 'small' }, 'B3/S23 means "born with 3, survives with 2 or 3". Change the rule above to see other worlds.'),
      h('details', { class: 'small' }, h('summary', {}, 'The same rules in Python'), h('pre', { class: 'mono ht-pre' }, PY))),
  );
}
