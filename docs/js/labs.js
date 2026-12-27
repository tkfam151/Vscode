// 🧪 CS labs: hands-on pages for computer science theory (number bases, data, sorting and
// searching, ciphers, networks, compression, logic gates), exam-style computing, data and CSS. Everything runs in the browser;
// nothing is saved except a few personal bests on this device. Each lab is its own switch.
import { h } from './assignments.js';
import { featureOn } from './features.js';

export const LABS = [
  ['bases', '🔢', 'Number bases', 'Binary, hex and denary: flip bits, add in binary, negative numbers, overflow and a timed drill.', 'labbases', () => import('./lab-bases.js')],
  ['bitwise', '🔧', 'Bitwise lab', 'AND, OR, XOR, NOT and shifts on two numbers’ bits, flags and masks for on/off settings, and a quick drill.', 'labbitwise', () => import('./lab-bitwise.js')],
  ['data', '🖼', 'Pictures, sound and text as data', 'Draw pixels and see the binary, colour depth and file size, sound sampling, and characters as codes.', 'labdata', () => import('./lab-data.js')],
  ['filters', '🎞', 'Image filters', 'Greyscale, invert, blur, sharpen and edge detection on a picture, with the pixel maths for any spot you click.', 'labfilters', () => import('./lab-filters.js')],
  ['sort', '📶', 'Sorting and searching', 'Step through bubble, insertion and merge sort, linear and binary search. Guess each step.', 'labsort', () => import('./lab-sort.js')],
  ['cipher', '🔐', 'Ciphers and security', 'Caesar and Vigenère ciphers, crack a message by letter counts, password strength and hashing.', 'labcipher', () => import('./lab-cipher.js')],
  ['rsa', '🔑', 'Public-key encryption', 'RSA with small primes: make a public and a private key, lock and unlock a message, and see why big keys are safe.', 'labrsa', () => import('./lab-rsa.js')],
  ['network', '🌐', 'Network simulator', 'Send packets across a network, break links and watch them reroute, and see the protocol layers.', 'labnetwork', () => import('./lab-network.js')],
  ['address', '🔗', 'Web addresses and DNS', 'Take a URL apart (scheme, domain, path, query) and follow a DNS lookup from your computer to the server.', 'labaddress', () => import('./lab-address.js')],
  ['pagespeed', '🌐', 'Web page speed', 'How long a page of files takes to load on different connections, and what squashing pictures or minifying saves.', 'labpagespeed', () => import('./lab-pagespeed.js')],
  ['compress', '🗜', 'Compression', 'Run-length encoding and building a Huffman tree, with the bits saved.', 'labcompress', () => import('./lab-compress.js')],
  ['logic', '⚡', 'Logic gates', 'Build circuits from AND, OR, NOT, XOR, NAND and NOR, see the truth table and expression, and solve challenges.', 'lablogic', () => import('./lab-logic.js')],
  ['graph', '🗺', 'Graph algorithms', 'Step through BFS, DFS, Dijkstra and A* on maps, watching the frontier and the shortest path.', 'labgraph', () => import('./lab-graph.js')],
  ['speed', '⏱', 'Algorithm speed', 'Count the steps algorithms take as the input grows, see the Big-O curves and guess the order.', 'labspeed', () => import('./lab-speed.js')],
  ['regex', '🔣', 'Regex tester', 'Type a pattern and see the matches, a plain-English explanation of each part, and challenges.', 'labregex', () => import('./lab-regex.js')],
  ['kmap', '🧮', 'Boolean algebra', 'Truth tables and Karnaugh maps from an expression, with the simplest form found for you.', 'labkmap', () => import('./lab-kmap.js')],
  ['sim', '🎲', 'Simulations', 'Roll dice, toss coins, take random walks and estimate π, thousands of times, with charts and Python.', 'labsim', () => import('./lab-sim.js')],
  ['life', '🧬', 'Game of Life', 'Cellular automata: click cells, play or step, try famous patterns and other rules, and read the rules in Python.', 'lablife', () => import('./lab-life.js')],
  ['errors', '🛡', 'Error detection', 'Parity bits, checksums and check digits, and a Hamming code that finds and fixes a flipped bit.', 'laberrors', () => import('./lab-errors.js')],
  ['hash', '#️⃣', 'Hashing', 'Fill a hash table and watch collisions, probing and chaining, then see why passwords are stored as salted hashes.', 'labhash', () => import('./lab-hash.js')],
  ['float', '🔬', 'Floating point', 'Sign, exponent and mantissa bits, why 0.1 + 0.2 isn’t 0.3, and exam-style normalised numbers.', 'labfloat', () => import('./lab-float.js')],
  ['machines', '🔁', 'State machines', 'Step through finite state machines on a diagram and run a Turing machine on its tape.', 'labmachines', () => import('./lab-machines.js')],
  ['pseudo', '📝', 'Pseudocode runner', 'Write exam-style pseudocode and run it, or step through it watching the variables and a trace table.', 'labpseudo', () => import('./lab-pseudo.js'), 'exam'],
  ['cpu', '🖥', 'Tiny CPU', 'Watch fetch, decode and execute step by step, with PC, MAR, MDR, CIR, ACC and memory.', 'labcpu', () => import('./lab-cpu.js'), 'exam'],
  ['structures', '🧱', 'Data structures', 'Stacks, circular queues, linked lists and binary search trees, drawn as you change them.', 'labstructures', () => import('./lab-structures.js'), 'exam'],
  ['recursion', '🌀', 'Recursion view', 'Run a Python function and watch the calls stack up and unwind, with a call tree.', 'labrecursion', () => import('./lab-recursion.js'), 'exam'],
  ['strings', '🔤', 'Strings lab', 'Python string methods on your own text, and slicing drawn on the letters with positive and negative indexes, plus a quiz.', 'labstrings', () => import('./lab-strings.js'), 'exam'],
  ['lists', '📚', 'Lists lab', 'A Python list drawn as boxes: run append, pop, sort and the rest and see what changes and what each gives back.', 'lablists', () => import('./lab-lists.js'), 'exam'],
  ['types', '🏷', 'Types and casting', 'The type of any Python value, what int(), float(), str() and bool() turn it into, and a guess-the-type quiz.', 'labtypes', () => import('./lab-types.js'), 'exam'],
  ['loops', '🔁', 'Loops lab', 'range() drawn as a number line, loops inside loops filling a grid in order, and a how-many-times quiz.', 'labloops', () => import('./lab-loops.js'), 'exam'],
  ['dicts', '📖', 'Dictionaries lab', 'A Python dictionary drawn as key → value rows: look up, add, change and remove keys in real Python, plus a quiz.', 'labdicts', () => import('./lab-dicts.js'), 'exam'],
  ['exceptions', '🐍', 'Exceptions lab', 'Run try, except, else and finally with different inputs and see which lines run, plus common errors in plain English.', 'labexceptions', () => import('./lab-exceptions.js'), 'exam'],
  ['files', '🗂', 'Files lab', 'Open, write, append and read a pretend file in real Python, step by step, with what the file holds after each line.', 'labfiles', () => import('./lab-files.js'), 'exam'],
  ['classes', '🧩', 'Classes and objects', 'Make objects from a class in real Python, step through the lines and watch each object’s attributes change, plus a quiz.', 'labclasses', () => import('./lab-classes.js'), 'exam'],
  ['memory', '🧠', 'Memory diagrams', 'Step through Python and see each name as an arrow to its object, so shared lists and class objects make sense.', 'labmemory', () => import('./lab-memory.js'), 'exam'],
  ['schedule', '🗂', 'CPU scheduling', 'First come first served, shortest job, shortest remaining time and round robin as timelines, with the waiting times.', 'labschedule', () => import('./lab-schedule.js'), 'exam'],
  ['parse', '🌳', 'Tokeniser and parser', 'Split a line of code into tokens, see its syntax tree, then work it out in postfix on a stack.', 'labparse', () => import('./lab-parse.js'), 'exam'],
  ['sql', '🗃', 'SQL playground', 'Sample tables to query with SELECT, WHERE, ORDER BY, GROUP BY and JOIN, plus challenges.', 'labsql', () => import('./lab-sql.js'), 'exam'],
  ['joins', '🔗', 'SQL joins', 'Two tables side by side: see which rows INNER, LEFT and RIGHT JOIN keep, and where NULLs appear.', 'labjoins', () => import('./lab-joins.js'), 'exam'],
  ['datalab', '📊', 'Data lab', 'Open a CSV or a sample, sort and filter it, see averages, draw charts and explore it with Python.', 'labdatasci', () => import('./lab-datalab.js'), 'make'],
  ['sprites', '👾', 'Sprite maker', 'Draw pixel-art sprites with animation frames, then save a PNG or sprite sheet, or code for the Python game kit.', 'spritemaker', () => import('./sprites.js'), 'make'],
  ['chatbot', '🤖', 'Chatbot builder', 'Build a rule-based chatbot from keywords, patterns and replies, chat with it, and get it as Python. No AI.', 'chatbot', () => import('./lab-chatbot.js'), 'make'],
  ['git', '🌿', 'Git playground', 'Type real Git commands and watch commits, branches, merges and conflicts appear as a drawing, with challenges.', 'labgit', () => import('./lab-git.js'), 'make'],
  ['html', '🌲', 'HTML tree', 'Type HTML and see the tree of tags (the DOM) beside the page, with unclosed tags pointed out and challenges.', 'labhtml', () => import('./lab-html.js'), 'make'],
  ['sitemap', '🗺', 'Sitemap checker', 'Write a site’s pages and links, see the map, and find orphan pages and broken links.', 'labsitemap', () => import('./lab-sitemap.js'), 'make'],
  ['selectors', '🎯', 'CSS selectors game', 'Write a CSS selector that picks exactly the starred tags of a small page, over 12 levels from p to :nth-child.', 'labselectors', () => import('./lab-selectors.js'), 'make'],
  ['paths', '📁', 'File paths', 'Relative and absolute paths on a pretend website folder: follow ../ step by step, then write paths for links and pictures.', 'labpaths', () => import('./lab-paths.js'), 'make'],
  ['forms', '🧾', 'Form builder', 'Write an HTML form, fill it in and see exactly what it sends: the name=value pairs, GET or POST, and what stops it sending.', 'labforms', () => import('./lab-forms.js'), 'make'],
  ['validate', '🔐', 'Input validation', 'Presence, type, range, length and format checks on a form, and normal, boundary and erroneous test data.', 'labvalidate', () => import('./lab-validate.js'), 'make'],
  ['events', '🖱', 'JavaScript events', 'Click, type and move the mouse to see the events that fire, what each one carries, the addEventListener code, and how clicks bubble.', 'labevents', () => import('./lab-events.js'), 'make'],
  ['async', '⏳', 'Async JavaScript', 'Guess the order setTimeout, promises and await print, then step through the event loop with the call stack and both queues drawn.', 'labasync', () => import('./lab-async.js'), 'make'],
  ['http', '📡', 'HTTP and JSON', 'Send GET, POST, PUT and DELETE to a pretend school API, read status codes and JSON, and see it as fetch() code.', 'labhttp', () => import('./lab-http.js'), 'make'],
  ['cookies', '🍪', 'Cookies and sessions', 'Log in to a pretend site and watch the cookie it sets and sends back on every page, then edit a cookie to see why session ids are safer.', 'labcookies', () => import('./lab-cookies.js'), 'make'],
  ['colours', '🌈', 'Web colours', 'One colour as hex, RGB and HSL, and a contrast check that shows whether text on a background is easy to read.', 'labcolours', () => import('./lab-colours.js'), 'make'],
  ['layout', '🎨', 'CSS layout playground', 'Flexbox and grid: change a property and see the boxes move, then match the target layouts.', 'labcss', () => import('./lab-layout.js'), 'make'],
];

/** The newest labs, marked New on the labs page. */
const NEW_LABS = new Set(['joins', 'classes', 'lists', 'loops', 'dicts', 'files', 'exceptions', 'layout', 'validate', 'sitemap']);

/** Labs switched on in at least one of the user's classes (all of them with no classes). */
async function labsOn(backend) {
  const classes = (await backend.listClasses().catch(() => [])).filter((c) => !c.archivedAt);
  return LABS.filter(([, , , , key]) => !classes.length || classes.some((c) => featureOn(c.features, 'cslabs') && featureOn(c.features, key)));
}

export function labsView({ backend, page, lab }) {
  const body = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  labsOn(backend).then(async (on) => {
    const one = lab && on.find(([k]) => k === lab);
    if (lab && !one) return body.replaceChildren(h('p', { class: 'muted' }, 'This lab is switched off for your classes. '), h('a', { href: '#/labs' }, '← All labs'));
    if (!one) {
      // 🔎 Find a lab: filters the tiles as you type; the newest labs carry a New badge.
      const find = h('input', { type: 'search', class: 'lab-find', placeholder: `🔎 Find a lab (${on.length})`, 'aria-label': 'Find a lab' });
      const none = h('p', { class: 'muted', hidden: true }, 'No lab matches that. Try another word, like binary, web or Python.');
      const groups = [
        ['', '🔬 Theory'],
        ['exam', '📝 Exam-style computing'],
        ['make', '🛠 Making things'],
      ].flatMap(([g, title]) => {
        const list = on.filter((l) => (l[6] || '') === g);
        return list.length ? [h('h3', { class: 'lab-group' }, title), h('div', { class: 'lab-grid' }, list.map(([k, icon, name, text]) => h('a', { class: 'card link lab-tile', href: `#/labs/${k}`, 'data-find': `${name} ${text} ${k}`.toLowerCase() }, h('div', { class: 'lab-icon' }, icon), h('h3', {}, name, NEW_LABS.has(k) ? h('span', { class: 'lab-new' }, 'New') : ''), h('p', { class: 'muted small' }, text))))] : [];
      });
      find.oninput = () => {
        const words = find.value.toLowerCase().split(/\s+/).filter(Boolean);
        let shown = 0;
        for (const grid of body.querySelectorAll('.lab-grid')) {
          let any = false;
          for (const t of grid.children) {
            t.hidden = !words.every((w) => t.dataset.find.includes(w));
            any ||= !t.hidden;
            shown += t.hidden ? 0 : 1;
          }
          grid.hidden = !any;
          grid.previousElementSibling.hidden = !any;
        }
        none.hidden = shown > 0;
      };
      return body.replaceChildren(h('p', { class: 'muted' }, 'Hands-on pages for the theory side of computer science. Use them in lessons, on the board, or to revise. ', h('a', { href: '#/whats-new', class: 'lab-whatsnew' }, '🆕 What’s new')), find, none, ...groups);
    }
    const [k, icon, name, , , load] = one;
    try {
      const m = await load();
      body.replaceChildren(h('p', {}, h('a', { href: '#/labs' }, '← All labs')), h('h2', {}, `${icon} ${name}`), m.lab({ backend }));
    } catch (e) {
      body.replaceChildren(h('p', { class: 'error' }, `Couldn't open the lab: ${e.message}`));
    }
  });
  return page(lab ? '' : h('h2', {}, '🧪 CS labs'), body);
}

// ---- small helpers the labs share ----
/** A titled panel. */
export const panel = (title, ...kids) => h('section', { class: 'card lab-panel' }, h('h3', {}, title), ...kids);
/** Tabs inside a lab: [[label, () => node], …]. */
export function labTabs(tabs) {
  const bar = h('div', { class: 'lab-tabs', role: 'tablist' });
  const out = h('div', {});
  const pick = (i) => {
    [...bar.children].forEach((b, j) => b.setAttribute('aria-selected', String(i === j)));
    out.replaceChildren(tabs[i][1]());
  };
  tabs.forEach(([label], i) => bar.append(h('button', { type: 'button', role: 'tab', class: 'lab-tab', onclick: () => pick(i) }, label)));
  pick(0);
  return h('div', {}, bar, out);
}
/** A personal best kept on this device. */
export const best = (key, score) => {
  try {
    const k = `classcode_lab_${key}`;
    const old = Number(localStorage.getItem(k)) || 0;
    if (score != null && score > old) localStorage.setItem(k, String(score));
    return Math.max(old, score || 0);
  } catch {
    return score || 0;
  }
};
export const rand = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));
export const svg = (tag, attrs = {}, ...kids) => {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null && v !== false) k.startsWith('on') ? (el[k] = v) : el.setAttribute(k, v);
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return el;
};
