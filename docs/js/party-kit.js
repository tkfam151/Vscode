// 🎉 Pure parts of classcode.net/party (draw and guess, quiz race): word lists, questions,
// guess checking, hints, points, ranks and the drawing's strokes. No page access, so it is
// tested in test/party-kit.test.js. The page itself is party.js.

/** Words to draw, by kind. Simple things a guest can draw in a minute. */
export const WORDS = {
  christmas: ['snowman', 'reindeer', 'christmas tree', 'candy cane', 'stocking', 'santa', 'star', 'bell', 'snowflake', 'gingerbread man', 'sleigh', 'chimney', 'elf', 'wreath', 'mistletoe', 'penguin', 'fireplace', 'hot chocolate', 'mittens', 'scarf', 'igloo', 'angel', 'present', 'carrot nose', 'snowball'],
  birthday: ['birthday cake', 'candle', 'balloon', 'party hat', 'cupcake', 'confetti', 'ice cream', 'pizza', 'fireworks', 'crown', 'camera', 'pinata', 'gift bag', 'trophy', 'disco ball'],
  coding: ['computer', 'laptop', 'keyboard', 'mouse', 'robot', 'bug', 'cloud', 'wifi', 'password', 'rocket', 'game controller', 'smartphone', 'email', 'battery', 'printer', 'headphones', 'lightbulb', 'magnifying glass', 'loop', 'website'],
  everyday: ['ramen', 'tuk tuk', 'elephant', 'mango', 'beach', 'umbrella', 'bicycle', 'guitar', 'cat', 'dog', 'sun', 'rainbow', 'pyramid', 'castle', 'dinosaur', 'volcano', 'teacher', 'school bus', 'clock', 'glasses'],
};
export const WORD_KINDS = [['christmas', '🎄 Christmas'], ['birthday', '🎂 Birthday'], ['coding', '💻 Coding'], ['everyday', '🌏 Everyday']];

/** Quiz race questions: q, then the right answer first and three wrong ones (shuffled when played). */
export const QUESTIONS = {
  christmas: [
    ['Which country gives London the Christmas tree in Trafalgar Square every year?', 'Norway', 'Sweden', 'Denmark', 'Finland'],
    ['In “The Twelve Days of Christmas”, what comes on the fifth day?', 'Five gold rings', 'Five geese a-laying', 'Five swans a-swimming', 'Five calling birds'],
    ['How many gifts are given in total in “The Twelve Days of Christmas”?', '364', '78', '144', '365'],
    ['Who wrote “A Christmas Carol”?', 'Charles Dickens', 'Mark Twain', 'Jane Austen', 'Lewis Carroll'],
    ['“A Christmas Carol” was first published in which year?', '1843', '1798', '1881', '1910'],
    ['What is the name of the mean old man in “A Christmas Carol”?', 'Ebenezer Scrooge', 'Jacob Marley', 'Bob Cratchit', 'Tiny Tim'],
    ['“Silent Night” was first written in which language?', 'German', 'English', 'French', 'Latin'],
    ['What colour are mistletoe berries?', 'White', 'Red', 'Black', 'Purple'],
    ['Which film is about Kevin McCallister, left home alone at Christmas?', 'Home Alone', 'Elf', 'The Polar Express', 'Jingle All the Way'],
    ['What did Frosty the Snowman wear on his head?', 'An old silk hat', 'A woolly beanie', 'A paper crown', 'A Santa hat'],
    ['Saint Nicholas was a bishop in a town that is now in which country?', 'Turkey', 'Finland', 'Germany', 'The Netherlands'],
    ['What is a baby reindeer called?', 'A calf', 'A kid', 'A foal', 'A cub'],
    ['Christmas Island is a territory of which country?', 'Australia', 'New Zealand', 'The United Kingdom', 'Indonesia'],
    ['Which red-leaved Christmas plant comes from Mexico?', 'Poinsettia', 'Holly', 'Amaryllis', 'Ivy'],
    ['Which song starts “I’m dreaming of a…”?', 'White Christmas', 'Jingle Bells', 'Let It Snow', 'Silent Night'],
  ],
  history: [
    ['In which year did the Berlin Wall fall?', '1989', '1979', '1985', '1991'],
    ['Who was the first person to walk on the Moon?', 'Neil Armstrong', 'Buzz Aldrin', 'Yuri Gagarin', 'John Glenn'],
    ['Which ancient wonder stood in Alexandria?', 'The Lighthouse', 'The Hanging Gardens', 'The Colossus', 'The Temple of Artemis'],
    ['Which empire built Machu Picchu?', 'The Inca', 'The Aztecs', 'The Maya', 'The Olmecs'],
    ['Ayutthaya was the capital of Siam until it fell in which year?', '1767', '1688', '1782', '1851'],
    ['Bangkok became the capital of Siam in which year?', '1782', '1767', '1851', '1932'],
    ['Siam became a constitutional monarchy in which year?', '1932', '1782', '1946', '1973'],
    ['Who was the first emperor of Rome?', 'Augustus', 'Julius Caesar', 'Nero', 'Constantine'],
    ['The Titanic sank in which year?', '1912', '1905', '1921', '1898'],
    ['The Great Pyramid of Giza was built for which pharaoh?', 'Khufu', 'Tutankhamun', 'Ramesses II', 'Cleopatra'],
    ['Who was the first woman to win a Nobel Prize?', 'Marie Curie', 'Florence Nightingale', 'Ada Lovelace', 'Rosalind Franklin'],
    ['Most of the Great Wall of China you can see today was built by which dynasty?', 'Ming', 'Qin', 'Han', 'Tang'],
    ['In which city was Archduke Franz Ferdinand shot in 1914?', 'Sarajevo', 'Vienna', 'Belgrade', 'Berlin'],
    ['Charles Darwin sailed round the world on which ship?', 'HMS Beagle', 'HMS Endeavour', 'HMS Victory', 'HMS Bounty'],
    ['Which emperor began building the Colosseum in Rome?', 'Vespasian', 'Nero', 'Augustus', 'Hadrian'],
    ['The Rosetta Stone helped people read which writing?', 'Egyptian hieroglyphs', 'Cuneiform', 'Linear B', 'Maya glyphs'],
    ['Who painted the Mona Lisa?', 'Leonardo da Vinci', 'Michelangelo', 'Raphael', 'Rembrandt'],
  ],
  maths: [
    ['What is 15% of 80?', '12', '10', '15', '18'],
    ['How many sides does a dodecagon have?', '12', '10', '20', '8'],
    ['What is the next prime number after 31?', '37', '33', '35', '39'],
    ['What is 2 + 3 × 4?', '14', '20', '24', '9'],
    ['The angles inside a hexagon add up to…', '720°', '540°', '360°', '1080°'],
    ['What is 2 to the power of 10?', '1024', '1000', '512', '2048'],
    ['What is the smallest number that 1, 2, 3, 4, 5 and 6 all divide into?', '60', '30', '120', '720'],
    ['Roll two dice. Which total is most likely?', '7', '6', '8', '12'],
    ['1, 1, 2, 3, 5, 8, … what comes next?', '13', '11', '12', '16'],
    ['A 400 baht shirt has 25% off. What does it cost?', '300 baht', '375 baht', '325 baht', '100 baht'],
    ['How many edges does a cube have?', '12', '8', '6', '24'],
    ['What is π to two decimal places?', '3.14', '3.41', '3.12', '3.16'],
    ['Which is the only even prime number?', '2', '4', '0', '8'],
    ['What is 0.375 as a fraction?', '3/8', '3/5', '3/75', '1/3'],
    ['How many seconds are there in one day?', '86,400', '3,600', '43,200', '864,000'],
  ],
  general: [
    ['Which planet is closest to the Sun?', 'Mercury', 'Venus', 'Mars', 'Earth'],
    ['What is the capital of Australia?', 'Canberra', 'Sydney', 'Melbourne', 'Perth'],
    ['Which is the largest ocean?', 'The Pacific', 'The Atlantic', 'The Indian Ocean', 'The Arctic'],
    ['Bangkok’s full ceremonial name is famous as the world’s…', 'Longest place name', 'Oldest city name', 'Shortest capital name', 'Most-spoken city name'],
    ['Which language has the most native speakers?', 'Mandarin Chinese', 'English', 'Spanish', 'Hindi'],
    ['Which gas do plants take in from the air to make food?', 'Carbon dioxide', 'Oxygen', 'Nitrogen', 'Helium'],
    ['Which is the largest planet in our solar system?', 'Jupiter', 'Saturn', 'Neptune', 'Earth'],
    ['What is the hardest natural material?', 'Diamond', 'Gold', 'Iron', 'Quartz'],
    ['Which country is home to the city of Kyoto?', 'Japan', 'China', 'South Korea', 'Vietnam'],
    ['Ramen first came to Japan from which country?', 'China', 'Korea', 'Thailand', 'Mongolia'],
  ],
  coding: [
    ['What does “www” stand for?', 'World Wide Web', 'World Web Wire', 'Wide Web World', 'Web Wide World'],
    ['Who invented the World Wide Web?', 'Tim Berners-Lee', 'Bill Gates', 'Steve Jobs', 'Alan Turing'],
    ['The Python language is named after…', 'Monty Python', 'A snake', 'A Greek god', 'A Dutch city'],
    ['What does HTML stand for?', 'HyperText Markup Language', 'High Tech Modern Language', 'Hyperlink Text Making Language', 'Home Tool Markup Language'],
    ['Who is often called the first computer programmer?', 'Ada Lovelace', 'Grace Hopper', 'Alan Turing', 'Charles Babbage'],
    ['How many bits are in a byte?', '8', '4', '10', '16'],
    ['The first real computer “bug”, found in 1947, was a…', 'Moth', 'Beetle', 'Spider', 'Fly'],
    ['In Python, what does print(3 * "ab") show?', 'ababab', '3ab', 'ab3', 'An error'],
    ['What is 101 in binary as a normal number?', '5', '3', '101', '6'],
    ['What does CPU stand for?', 'Central Processing Unit', 'Computer Power Unit', 'Core Program Utility', 'Central Program Unit'],
  ],
};
export const QUIZ_KINDS = [['christmas', '🎄 Christmas'], ['history', '🏛 History'], ['maths', '➗ Maths'], ['general', '🌍 General'], ['coding', '💻 Coding']];

/** A seeded random number generator (0 to 1), so tests can repeat. */
export function rng(seed = Date.now()) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function shuffle(list, rand = Math.random) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** n words to choose from, from the kinds picked, not used yet this game (when there are enough). */
export function pickWords(n, kinds, used = [], rand = Math.random) {
  const pool = [...new Set((kinds?.length ? kinds : Object.keys(WORDS)).flatMap((k) => WORDS[k] || []))];
  const fresh = pool.filter((w) => !used.includes(w));
  return shuffle(fresh.length >= n ? fresh : pool, rand).slice(0, n);
}

/** n quiz questions from the kinds picked, mixed up, each with its options shuffled and the right one's index. */
export function pickQuestions(n, kinds, rand = Math.random) {
  const pool = (kinds?.length ? kinds : Object.keys(QUESTIONS)).flatMap((k) => (QUESTIONS[k] || []).map((x) => ({ k, x })));
  return shuffle(pool, rand).slice(0, n).map(({ k, x: [q, right, ...wrong] }) => {
    const opts = shuffle([right, ...wrong], rand);
    return { k, q, opts, right: opts.indexOf(right) };
  });
}

/** A guess or a word made plain: lower case, letters and numbers, single spaces, no "a"/"an"/"the" in front. */
export const plain = (s) =>
  String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().replace(/^(a|an|the) /, '');
const squash = (s) => plain(s).replace(/ /g, '');

/** Is the guess the word? Spaces, case, "a"/"the" and a plural s don't matter. */
export function isRight(guess, word) {
  const g = squash(guess);
  const w = squash(word);
  const plural = (a, b) => a === `${b}s` || a === `${b}es`;
  return !!g && (g === w || plural(g, w) || plural(w, g));
}

/** Letters to change to turn a into b (Levenshtein distance). */
export function distance(a, b) {
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const t = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = t;
    }
  }
  return prev[b.length];
}

/** Nearly right: one letter off (two for long words), but not right. */
export function isClose(guess, word) {
  if (isRight(guess, word)) return false;
  const g = squash(guess);
  const w = squash(word);
  if (g.length < 3) return false;
  return distance(g, w) <= (w.length >= 8 ? 2 : 1);
}

/** The word with its letters hidden: "_ _ _ _   _ _ _ _" (spaces between words stay). shown: letter positions to give away. */
export function hintFor(word, shown = []) {
  return [...String(word)].map((c, i) => (c === ' ' ? ' ' : shown.includes(i) || !/[a-z0-9]/i.test(c) ? c.toUpperCase() : '_')).join(' ');
}

/** Which letter to give away next: a letter position not shown yet (none for words under 4 letters, and two always stay hidden). */
export function nextHint(word, shown = [], rand = Math.random) {
  const all = [...String(word)].map((c, i) => (/[a-z0-9]/i.test(c) ? i : -1)).filter((i) => i >= 0);
  const letters = all.filter((i) => !shown.includes(i));
  if (all.length < 4 || letters.length <= 2) return -1;
  return letters[Math.floor(rand() * letters.length)];
}

/** Points for a right guess: more the faster it came (100 to 300). */
export const guessPoints = (leftMs, totalMs) => 100 + Math.round(200 * Math.max(0, Math.min(1, leftMs / totalMs)));
/** Points for the drawer: 50 for each player who guessed, up to 300. */
export const drawerPoints = (got) => Math.min(300, 50 * got);
/** Quiz points: 500 for a right answer plus up to 500 for speed. */
export const quizPoints = (right, ms, limitMs) => (right ? 500 + Math.round(500 * Math.max(0, Math.min(1, 1 - ms / limitMs))) : 0);

/** Players ranked by score; equal scores share a place (1, 2, 2, 4). */
export function ranked(players) {
  const list = [...players].sort((a, b) => (b.s || 0) - (a.s || 0) || String(a.n).localeCompare(String(b.n)));
  let place = 0;
  return list.map((p, i) => {
    if (!i || (list[i - 1].s || 0) !== (p.s || 0)) place = i + 1;
    return { ...p, place };
  });
}
export const placeName = (n) => (n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`);

// ---- the drawing: a list of strokes { c: colour, w: size, p: [x, y, x, y, …] } on a 1000 × 750 board ----
export const BOARD_W = 1000;
export const BOARD_H = 750;
export const INK = ['#111827', '#ef4444', '#f59e0b', '#22c55e', '#2563eb', '#a855f7', '#ec4899', '#92400e', '#ffffff'];
export const PEN = [5, 10, 20, 44];
const MAX_STROKES = 800;
const MAX_POINTS = 30000;

/** Apply drawing steps to strokes: ['s', colour, size, x, y] starts a stroke, ['p', x, y, …] adds points to
 * the last one, ['u'] takes the last stroke away and ['c'] clears. Bad steps are skipped. Returns the strokes. */
export function applyInk(strokes, ops) {
  const coord = (v, max) => Math.max(0, Math.min(max, Math.round(Number(v) || 0)));
  let total = strokes.reduce((n, s) => n + s.p.length, 0);
  for (const op of Array.isArray(ops) ? ops.slice(0, 200) : []) {
    if (!Array.isArray(op)) continue;
    if (op[0] === 'c') (strokes.length = 0), (total = 0);
    else if (op[0] === 'u') total -= strokes.pop()?.p.length || 0;
    else if (op[0] === 's' && strokes.length < MAX_STROKES && total < MAX_POINTS) {
      const c = Math.round(Number(op[1]));
      const w = Math.round(Number(op[2]));
      if (!(c >= 0 && c < INK.length && w >= 0 && w < PEN.length)) continue;
      strokes.push({ c, w, p: [coord(op[3], BOARD_W), coord(op[4], BOARD_H)] });
      total += 2;
    } else if (op[0] === 'p' && strokes.length) {
      const p = strokes.at(-1).p;
      for (let i = 1; i + 1 < op.length && total < MAX_POINTS; i += 2) p.push(coord(op[i], BOARD_W), coord(op[i + 1], BOARD_H)), (total += 2);
    }
  }
  return strokes;
}
