// 🗓 Puzzle calendar puzzles: one a day, every day of the year. Each month uses its theme's words
// (pumpkins in October, gifts in December, water in April…) and puzzles get harder through the
// month. A puzzle is made from the date, so everyone gets the same one, and the answer is worked
// out here the way Python would.

// words for each month: [plural, singular, a name, a WORD for text puzzles, a few items, story]
export const MONTH_WORDS = [
  { things: 'fireworks', thing: 'firework', name: 'Nok', word: 'SPARKLE', items: ['rocket', 'star', 'fountain', 'sparkler', 'comet'], story: 'The New Year party needs fireworks.' },
  { things: 'lanterns', thing: 'lantern', name: 'Mei', word: 'DRAGON', items: ['red', 'gold', 'peach', 'jade', 'pearl'], story: 'The street is full of red lanterns for Lunar New Year.' },
  { things: 'flowers', thing: 'flower', name: 'Ploy', word: 'BLOSSOM', items: ['tulip', 'daisy', 'rose', 'lily', 'iris'], story: 'Spring flowers are coming up in the school garden.' },
  { things: 'water guns', thing: 'water gun', name: 'Ton', word: 'SONGKRAN', items: ['bucket', 'hose', 'bowl', 'cup', 'barrel'], story: 'Songkran water fights are on!' },
  { things: 'bees', thing: 'bee', name: 'Fern', word: 'MEADOW', items: ['oak', 'pine', 'fern', 'moss', 'reed'], story: 'The nature club is counting bees.' },
  { things: 'fish', thing: 'fish', name: 'Kai', word: 'CORAL', items: ['shark', 'squid', 'crab', 'eel', 'ray'], story: 'Divers are counting fish on the reef.' },
  { things: 'rockets', thing: 'rocket', name: 'Nova', word: 'ORBIT', items: ['moon', 'mars', 'venus', 'pluto', 'comet'], story: 'Mission control is launching rockets.' },
  { things: 'test tubes', thing: 'test tube', name: 'Ada', word: 'ATOMS', items: ['acid', 'salt', 'iron', 'zinc', 'gold'], story: 'The science lab is running experiments.' },
  { things: 'bugs', thing: 'bug', name: 'Linus', word: 'PYTHON', items: ['loop', 'list', 'class', 'print', 'input'], story: "It's Programmers' Day: time to squash bugs." },
  { things: 'pumpkins', thing: 'pumpkin', name: 'Bat', word: 'SPOOKY', items: ['ghost', 'witch', 'bat', 'cat', 'skull'], story: 'Pumpkins are lined up for Halloween.' },
  { things: 'krathongs', thing: 'krathong', name: 'Dao', word: 'LOTUS', items: ['candle', 'lotus', 'leaf', 'coin', 'flower'], story: 'Krathongs float down the river for Loy Krathong.' },
  { things: 'gifts', thing: 'gift', name: 'Holly', word: 'SNOWMAN', items: ['bell', 'star', 'sock', 'tree', 'cake'], story: 'The elves are packing gifts for Christmas.' },
];

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const seedOf = (s) => [...s].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) >>> 0, 2166136261);
const pyList = (a) => `[${a.map((x) => (typeof x === 'string' ? `"${x}"` : x)).join(', ')}]`;
const pyStr = (a) => `[${a.map((x) => `'${x}'`).join(', ')}]`; // how Python prints a list of strings
const pyMod = (a, b) => ((a % b) + b) % b;
const varName = (s) => s.replace(/\s+/g, '_');

// Each template: (r, words, level 0-2) → { title, code?, question, answer, options?, explain }
const T = [
  (r, w, l) => {
    const a = 1 + Math.floor(r() * 4);
    const b = a + 4 + Math.floor(r() * (4 + l * 6));
    const total = (b - a) * (a + b - 1) / 2;
    return { title: 'Add them up', code: `${varName(w.things)} = 0\nfor day in range(${a}, ${b}):\n    ${varName(w.things)} += day\nprint(${varName(w.things)})`, question: `${w.name} adds more ${w.things} each day. What does this print?`, answer: String(total), explain: `range(${a}, ${b}) counts ${a} up to ${b - 1} (it stops before ${b}). ${a} + … + ${b - 1} = ${total}.` };
  },
  (r, w, l) => {
    const nums = Array.from({ length: 5 + l }, () => 1 + Math.floor(r() * 20));
    const k = 6 + Math.floor(r() * 8);
    const n = nums.filter((x) => x > k).length;
    return { title: 'Count the big ones', code: `${varName(w.things)} = ${pyList(nums)}\ncount = 0\nfor n in ${varName(w.things)}:\n    if n > ${k}:\n        count += 1\nprint(count)`, question: 'What does this print?', answer: String(n), explain: `The numbers bigger than ${k} are ${nums.filter((x) => x > k).join(', ') || 'none'}: that's ${n}.` };
  },
  (r, w, l) => {
    const s = w.word;
    const a = Math.floor(r() * 3);
    const b = Math.min(s.length, a + 2 + Math.floor(r() * (2 + l)));
    return { title: 'Slice it', code: `word = "${s}"\nprint(word[${a}:${b}])`, question: 'What does this print?', answer: s.slice(a, b), explain: `Positions start at 0. word[${a}:${b}] takes from position ${a} up to, but not including, ${b}: ${s.slice(a, b)}.` };
  },
  (r, w, l) => {
    const k = 3 + Math.floor(r() * 5);
    const n = k * (4 + Math.floor(r() * (5 + l * 10))) + Math.floor(r() * k);
    return { title: 'Share them out', code: `${varName(w.things)} = ${n}\nfriends = ${k}\nprint(${varName(w.things)} // friends, ${varName(w.things)} % friends)`, question: `${w.story} ${n} ${w.things} are shared between ${k} friends. What does this print?`, answer: `${Math.floor(n / k)} ${n % k}`, explain: `// gives how many each (${Math.floor(n / k)}), and % gives what's left over (${n % k}).` };
  },
  (r, w, l) => {
    const n = 5 + Math.floor(r() * (20 + l * 100));
    return { title: 'Binary', question: `${w.name} has ${n} ${w.things}. What is ${n} in binary?`, answer: n.toString(2), explain: `${n} = ${[...n.toString(2)].map((b, i, a) => (b === '1' ? 2 ** (a.length - 1 - i) : null)).filter((x) => x != null).join(' + ')}, so it's ${n.toString(2)}.`, accept: [`0b${n.toString(2)}`] };
  },
  (r, w, l) => {
    const n = 16 + Math.floor(r() * (60 + l * 180));
    return { title: 'Hexadecimal', question: `${w.name} counted 0x${n.toString(16).toUpperCase()} ${w.things} (in hexadecimal). What is that in denary?`, answer: String(n), explain: `0x${n.toString(16).toUpperCase()} = ${Math.floor(n / 16)} × 16 + ${n % 16} = ${n}.` };
  },
  (r, w) => {
    const a = r() < 0.5;
    const b = r() < 0.5;
    const c = r() < 0.5;
    const forms = [[`a and not b`, a && !b], [`a or b and c`, a || (b && c)], [`not (a or b)`, !(a || b)], [`(a or b) and not c`, (a || b) && !c]];
    const [f, v] = forms[Math.floor(r() * forms.length)];
    const py = (x) => (x ? 'True' : 'False');
    return { title: 'True or False?', code: `a = ${py(a)}\nb = ${py(b)}\nc = ${py(c)}\nprint(${f})`, question: 'What does this print?', answer: py(v), options: ['True', 'False'], explain: `not first, then and, then or. With a=${py(a)}, b=${py(b)}, c=${py(c)}, ${f} is ${py(v)}.` };
  },
  (r, w, l) => {
    const n = 20 + Math.floor(r() * (80 + l * 900));
    let x = n;
    let steps = 0;
    while (x > 1) (x = Math.floor(x / 2)), steps++;
    return { title: 'Halve it', code: `${varName(w.things)} = ${n}\nsteps = 0\nwhile ${varName(w.things)} > 1:\n    ${varName(w.things)} = ${varName(w.things)} // 2\n    steps += 1\nprint(steps)`, question: 'How many times does the loop run? (What does it print?)', answer: String(steps), explain: `Halving ${n} again and again (dropping halves) reaches 1 after ${steps} steps. That's why binary search is so fast.` };
  },
  (r, w, l) => {
    const items = [...w.items].sort(() => r() - 0.5).slice(0, 4 + (l > 0 ? 1 : 0));
    const i = Math.floor(r() * items.length);
    const neg = 1 + Math.floor(r() * 2);
    return { title: 'Pick from the list', code: `${varName(w.things)} = ${pyList(items)}\nprint(${varName(w.things)}[${i}], ${varName(w.things)}[-${neg}])`, question: 'What does this print?', answer: `${items[i]} ${items[items.length - neg]}`, explain: `[${i}] is position ${i} counting from 0 (${items[i]}); [-${neg}] counts back from the end (${items[items.length - neg]}).` };
  },
  (r, w, l) => {
    const a = 2 + Math.floor(r() * (8 + l * 20));
    const b = 2 + Math.floor(r() * (8 + l * 20));
    return { title: 'Swap trick', code: `a = ${a}\nb = ${b}\na = a + b\nb = a - b\na = a - b\nprint(a, b)`, question: 'Trace it. What does this print?', answer: `${b} ${a}`, explain: `a becomes ${a + b}, then b = ${a + b} - ${b} = ${a}, then a = ${a + b} - ${a} = ${b}. The values swapped without a spare variable.` };
  },
  (r, w, l) => {
    const nums = Array.from({ length: 5 + l }, () => 1 + Math.floor(r() * 40));
    const m = Math.max(...nums);
    return { title: 'Where is the biggest?', code: `${varName(w.things)} = ${pyList(nums)}\nprint(${varName(w.things)}.index(max(${varName(w.things)})))`, question: 'What does this print?', answer: String(nums.indexOf(m)), explain: `The biggest is ${m}, first found at position ${nums.indexOf(m)} (counting from 0).` };
  },
  (r, w, l) => {
    const kind = Math.floor(r() * 3);
    let seq;
    let next;
    let rule;
    if (kind === 0) {
      const a = 2 + Math.floor(r() * 9);
      const d = 3 + Math.floor(r() * (5 + l * 6));
      seq = [0, 1, 2, 3, 4].map((i) => a + d * i);
      next = a + d * 5;
      rule = `add ${d} each time`;
    } else if (kind === 1) {
      const a = 1 + Math.floor(r() * 3);
      const k = 2 + Math.floor(r() * 2);
      seq = [0, 1, 2, 3, 4].map((i) => a * k ** i);
      next = a * k ** 5;
      rule = `times ${k} each time`;
    } else {
      const a = 1 + Math.floor(r() * 3);
      const b = a + 1 + Math.floor(r() * 3);
      seq = [a, b];
      while (seq.length < 6) seq.push(seq.at(-1) + seq.at(-2));
      next = seq.pop();
      rule = 'add the two before it (like Fibonacci)';
    }
    return { title: 'What comes next?', question: `${w.name} lines up ${w.things}: ${seq.join(', ')}, … What comes next?`, answer: String(next), explain: `The rule is ${rule}, so next is ${next}.` };
  },
  (r, w, l) => {
    const a = 2 + Math.floor(r() * (4 + l * 3));
    const b = 2 + Math.floor(r() * (4 + l * 3));
    const c = l > 1 ? 2 : 1;
    return { title: 'Loops in loops', code: `count = 0\nfor row in range(${a}):\n    for ${varName(w.thing)} in range(${b}):\n${c > 1 ? `        for k in range(${c}):\n            count += 1` : '        count += 1'}\nprint(count)`, question: 'What does this print?', answer: String(a * b * c), explain: `The inside runs ${b} times for each of the ${a} rows${c > 1 ? `, and ${c} times inside that` : ''}: ${[a, b, c].filter((x, i) => i < 2 || c > 1).join(' × ')} = ${a * b * c}.` };
  },
  (r, w) => {
    const sounds = ['ho', 'boo', 'la', 'yo', 'ha', 'zz', 'go'];
    const s = sounds[Math.floor(r() * sounds.length)];
    const n = 2 + Math.floor(r() * 3);
    return { title: 'Repeat it', code: `sound = "${s}"\nprint(sound * ${n} + "!")`, question: 'What does this print?', answer: `${s.repeat(n)}!`, explain: `Text * ${n} repeats it ${n} times, then + "!" joins an ! on the end.` };
  },
  (r, w, l) => {
    // a whole word: a short one from the month's list early in the month, the month's big word later
    const word = l === 0 ? w.items[Math.floor(r() * w.items.length)].toUpperCase().replace(/[^A-Z]/g, '') : w.word;
    const k = 1 + Math.floor(r() * (3 + l * 5));
    const enc = [...word].map((c) => String.fromCharCode(((c.charCodeAt(0) - 65 + k) % 26) + 65)).join('');
    return { title: 'Secret message', question: `${w.name} hid a word with a Caesar cipher, shifting each letter ${k} along the alphabet: ${enc}. What was the word?`, answer: word, explain: `Shift each letter back ${k}: ${enc} → ${word}.` };
  },
  (r, w, l) => {
    const items = [...w.items].sort(() => r() - 0.5);
    const list = items.slice(0, 3);
    const steps = [];
    const out = [...list];
    const add = items[3];
    steps.push(`.append("${add}")`);
    out.push(add);
    if (l > 0) {
      steps.push('.pop(0)');
      out.shift();
    }
    const ins = items[4];
    steps.push(`.insert(1, "${ins}")`);
    out.splice(1, 0, ins);
    const v = varName(w.things);
    return { title: 'Change the list', code: `${v} = ${pyList(list)}\n${steps.map((s) => v + s).join('\n')}\nprint(${v})`, question: 'What does this print?', answer: pyStr(out), explain: `append adds to the end${l > 0 ? ', pop(0) removes the first item' : ''}, and insert(1, …) puts it at position 1. The list ends as ${pyStr(out)}.`, loose: true };
  },
  (r, w, l) => {
    const x = Math.floor(r() * (30 + l * 30));
    const a = 10 + Math.floor(r() * 10);
    const b = a + 10 + Math.floor(r() * 10);
    const [p, q, s] = w.items;
    const ans = x < a ? p : x < b ? q : s;
    return { title: 'Which branch?', code: `${varName(w.things)} = ${x}\nif ${varName(w.things)} < ${a}:\n    print("${p}")\nelif ${varName(w.things)} < ${b}:\n    print("${q}")\nelse:\n    print("${s}")`, question: 'What does this print?', answer: ans, options: [p, q, s], explain: `${x} < ${a} is ${x < a ? 'True' : 'False'}${x < a ? '' : `, ${x} < ${b} is ${x < b ? 'True' : 'False'}`}, so it prints ${ans}. Only the first true branch runs.` };
  },
  (r, w, l) => {
    const n = 3 + Math.floor(r() * (4 + l * 3));
    const m = 2 + Math.floor(r() * 3);
    const vals = Array.from({ length: n }, (_, i) => i * m);
    const total = vals.reduce((a, b) => a + b, 0);
    return { title: 'List from a loop', code: `${varName(w.things)} = [i * ${m} for i in range(${n})]\nprint(sum(${varName(w.things)}))`, question: 'What does this print?', answer: String(total), explain: `The list is ${pyList(vals)}, which adds up to ${total}.` };
  },
  (r, w, l) => {
    const a = 3 + Math.floor(r() * 9);
    const b = 2 + Math.floor(r() * 5);
    const c = 1 + Math.floor(r() * 9);
    const forms = [[`${a} + ${b} * ${c}`, a + b * c], [`(${a} + ${b}) * ${c}`, (a + b) * c], [`${a * b} // ${b} + ${c}`, a + c], [`${a} - ${c} % ${b}`, a - pyMod(c, b)], [`${b} ** 2 - ${c}`, b * b - c]];
    const [f, v] = forms[Math.floor(r() * (3 + Math.min(2, l)))];
    return { title: 'Order of operations', code: `print(${f})`, question: 'What does this print?', answer: String(v), explain: 'Brackets first, then **, then * / // %, then + and −.' };
  },
  (r, w, l) => {
    const s = w.word.toLowerCase();
    const ch = s[Math.floor(r() * s.length)];
    const n = [...s].filter((c) => c === ch).length;
    return { title: 'Count the letters', code: `word = "${s}"\nprint(word.count("${ch}") + len(word))`, question: 'What does this print?', answer: String(n + s.length), explain: `"${ch}" appears ${n} time${n === 1 ? '' : 's'} and the word has ${s.length} letters: ${n} + ${s.length} = ${n + s.length}.` };
  },
];

export const TEMPLATE_COUNT = T.length;

const dayOfYear = (y, m, d) => Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 86400000);

/** The puzzle for a date ('YYYY-MM-DD'). Easy at the start of the month, harder towards the end. */
export function puzzleFor(date) {
  const [y, m, d] = String(date).split('-').map(Number);
  const w = MONTH_WORDS[(m || 1) - 1];
  const level = d <= 10 ? 0 : d <= 20 ? 1 : 2;
  // one template after another through the year, so days next to each other are always different
  const t = (dayOfYear(y, m, d) * 7 + y) % T.length;
  const p = T[t](rng(seedOf(date)), w, level);
  return { ...p, date, month: m, day: d, level, kind: t };
}

/** Is an answer right? Spaces, quotes and capitals don't matter. */
export function checkAnswer(p, given) {
  const norm = (s) => String(s ?? '').trim().toLowerCase().replace(/["']/g, "'").replace(/\s+/g, ' ').replace(/\s*,\s*/g, ', ').replace(/\[\s*/g, '[').replace(/\s*\]/g, ']');
  const want = [p.answer, ...(p.accept || [])].map(norm);
  let g = norm(given);
  if (p.loose) g = g.replace(/'/g, "'");
  return want.includes(g) || (p.loose && want.includes(g.replace(/"/g, "'")));
}

/** Points for solving: today 10 (7 after a wrong try), a missed day this month 5, shown answer 0. */
export const pointsFor = ({ late, tries, revealed }) => (revealed ? 0 : late ? 5 : tries > 1 ? 7 : 10);
