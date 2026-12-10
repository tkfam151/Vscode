// 📖 Coding words: the class's word list (word, meaning, example) and a practice quiz.
// Teachers add their own words or the starter list; everyone in the class can read and practise.
import { h } from './assignments.js';

export const STARTER_WORDS = [
  ['algorithm', 'A list of steps that solves a problem, in order.', ''],
  ['variable', 'A name that stores a value so the program can use it later.', 'score = 0'],
  ['assignment', 'Giving a variable a value with =.', 'name = "Mai"'],
  ['data type', 'The kind of value: whole number (int), decimal (float), text (str) or True/False (bool).', 'type(3.5)  # float'],
  ['string', 'Text, written inside quotes.', '"Hello"'],
  ['integer', 'A whole number, with no decimal point.', 'age = 13'],
  ['float', 'A number with a decimal point.', 'price = 2.5'],
  ['boolean', 'A value that is either True or False.', 'is_ready = True'],
  ['input', 'Data that goes into a program, for example typed by the user.', 'name = input("Name? ")'],
  ['output', 'What a program shows or sends out.', 'print("Hi")'],
  ['sequence', 'Steps that run one after another, in order.', ''],
  ['selection', 'Choosing which code runs, with if, elif and else.', 'if score > 50:\n    print("Pass")'],
  ['iteration', 'Repeating code with a loop.', 'for i in range(3):\n    print(i)'],
  ['condition', 'A question that is True or False, used by if and while.', 'x > 10'],
  ['for loop', 'A loop that repeats a set number of times, or once for each item.', 'for name in names:\n    print(name)'],
  ['while loop', 'A loop that repeats while a condition is True.', 'while lives > 0:\n    play()'],
  ['function', 'A named block of code that does one job and can be used again.', 'def greet(name):\n    print("Hi", name)'],
  ['parameter', 'A variable in a function\'s brackets that receives a value.', 'def area(width, height):'],
  ['argument', 'The value you give a function when you call it.', 'area(3, 4)'],
  ['return', 'Sends a value back from a function to where it was called.', 'return width * height'],
  ['list', 'An ordered collection of items in square brackets.', 'scores = [5, 8, 3]'],
  ['index', 'The position of an item in a list or string, counting from 0.', 'scores[0]  # 5'],
  ['comment', 'A note for people reading the code; Python ignores it.', '# work out the total'],
  ['syntax error', 'A mistake in how the code is written, so it cannot run.', 'print("Hi"  # missing )'],
  ['runtime error', 'A mistake that stops the program while it is running.', '10 / 0'],
  ['logic error', 'The program runs but gives the wrong answer.', 'average = a + b / 2'],
  ['debugging', 'Finding and fixing mistakes in code.', ''],
  ['indentation', 'Spaces at the start of a line that show which block it belongs to.', 'if ok:\n    print("yes")'],
  ['operator', 'A symbol that does something with values, like + - * / == and >.', '7 // 2  # 3'],
  ['concatenation', 'Joining strings together.', '"Hello " + name'],
  ['casting', 'Changing a value from one data type to another.', 'int("42")'],
  ['nested', 'Code inside other code of the same kind, like a loop inside a loop.', ''],
  ['decomposition', 'Breaking a big problem into smaller parts.', ''],
  ['abstraction', 'Leaving out details that do not matter, to focus on what does.', ''],
];

const shuffle = (a) => {
  const x = [...a];
  for (let i = x.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [x[i], x[j]] = [x[j], x[i]];
  }
  return x;
};

export function wordsView({ backend, page, classId, me }) {
  const teacher = me?.role !== 'student';
  const err = h('p', { class: 'error', role: 'alert', hidden: true });
  const search = h('input', { type: 'search', placeholder: 'Find a word', 'aria-label': 'Find a word' });
  const list = h('div', { class: 'words-list' });
  const quizBox = h('div', {});
  const title = h('h2', {}, '📖 Coding words');
  let words = [];
  const fail = (e) => {
    err.textContent = e.message;
    err.hidden = false;
  };

  const draw = () => {
    const q = search.value.trim().toLowerCase();
    const shown = words.filter((w) => !q || w.word.toLowerCase().includes(q) || w.meaning.toLowerCase().includes(q));
    list.replaceChildren(
      ...(shown.length
        ? shown.map((w) =>
            h(
              'div',
              { class: 'card word-card' },
              h('div', { class: 'row spread' }, h('h3', {}, w.word), teacher && h('div', { class: 'row' }, h('button', { class: 'btn small', type: 'button', onclick: () => editor(w) }, '✎'), h('button', { class: 'btn small', type: 'button', title: 'Delete', onclick: () => confirm(`Delete "${w.word}"?`) && backend.deleteClassWord(w.id).then(reload, fail) }, '🗑'))),
              h('p', {}, w.meaning),
              w.example && h('pre', { class: 'word-example' }, w.example),
            ),
          )
        : [h('p', { class: 'muted' }, words.length ? 'No word matches.' : teacher ? 'No words yet. Add your own, or add the starter list of Python words.' : 'Your teacher has not added any words yet.')]),
    );
  };

  const editor = (w = {}) => {
    const word = h('input', { value: w.word || '', placeholder: 'Word', maxlength: 60, 'aria-label': 'Word' });
    const meaning = h('textarea', { rows: 2, placeholder: 'What it means, in simple words', maxlength: 400, 'aria-label': 'Meaning' }, w.meaning || '');
    const example = h('textarea', { rows: 2, class: 'mono', placeholder: 'Example code (optional)', maxlength: 1000, 'aria-label': 'Example' }, w.example || '');
    const box = h(
      'div',
      { class: 'card word-edit' },
      h('h3', {}, w.id ? 'Change word' : 'Add a word'),
      word,
      meaning,
      example,
      h(
        'div',
        { class: 'row' },
        h('button', { class: 'btn primary', type: 'button', onclick: () => backend.saveClassWords(classId, [{ ...(w.id ? { id: w.id } : {}), word: word.value, meaning: meaning.value, example: example.value }]).then(() => (box.remove(), reload()), fail) }, 'Save'),
        h('button', { class: 'btn', type: 'button', onclick: () => box.remove() }, 'Cancel'),
      ),
    );
    list.before(box);
    word.focus();
  };

  const addStarter = () => {
    const have = new Set(words.map((w) => w.word.toLowerCase()));
    const fresh = STARTER_WORDS.filter(([w]) => !have.has(w));
    if (!fresh.length) return alert('All the starter words are already here.');
    if (!confirm(`Add ${fresh.length} starter Python words? You can change or delete any of them.`)) return;
    backend.saveClassWords(classId, fresh.map(([word, meaning, example]) => ({ word, meaning, example }))).then(reload, fail);
  };

  // practice: pick the right meaning (nothing is saved)
  const quiz = () => {
    if (words.length < 4) return quizBox.replaceChildren(h('p', { class: 'muted' }, 'The quiz needs at least 4 words.'));
    const qs = shuffle(words).slice(0, Math.min(8, words.length));
    let i = 0;
    let right = 0;
    const flip = Math.random() < 0.5; // sometimes show the meaning and ask for the word
    const next = () => {
      if (i >= qs.length) return quizBox.replaceChildren(h('div', { class: 'card' }, h('h3', {}, `${right} of ${qs.length} right`), h('button', { class: 'btn primary', type: 'button', onclick: quiz }, 'Again')));
      const w = qs[i];
      const options = shuffle([w, ...shuffle(words.filter((x) => x.id !== w.id)).slice(0, 3)]);
      const out = h('p', { role: 'status', class: 'small' });
      const btns = options.map((o) =>
        h(
          'button',
          {
            class: 'btn word-opt',
            type: 'button',
            onclick: () => {
              const ok = o.id === w.id;
              if (ok) right++;
              for (const [k, b] of btns.entries()) {
                b.disabled = true;
                if (options[k].id === w.id) b.classList.add('right');
              }
              if (!ok) btns[options.indexOf(o)].classList.add('wrong');
              out.textContent = ok ? '✓ Right' : `✗ It was: ${flip ? w.word : w.meaning}`;
              out.className = `small ${ok ? 'ok-line' : 'error'}`;
              setTimeout(() => (i++, next()), ok ? 700 : 1800);
            },
          },
          flip ? o.word : o.meaning,
        ),
      );
      quizBox.replaceChildren(h('div', { class: 'card word-quiz' }, h('div', { class: 'row spread' }, h('b', {}, flip ? 'Which word means…' : 'What does this mean?'), h('span', { class: 'pill' }, `${i + 1} of ${qs.length}`)), h('p', { class: 'word-q' }, flip ? w.meaning : w.word), h('div', { class: 'word-opts' }, btns), out));
    };
    next();
  };

  const reload = () =>
    Promise.all([backend.classWords(classId), backend.listClasses().then((l) => l.find((x) => x.id === classId), () => null)])
      .then(([w, c]) => {
        words = w;
        if (c?.name) title.textContent = `📖 Coding words · ${c.name}`;
        draw();
      })
      .catch(fail);
  search.oninput = draw;
  reload();

  return page(
    h('p', {}, h('a', { href: teacher ? `#/class/${classId}` : '#' }, '← Back')),
    title,
    h('p', { class: 'muted' }, 'Words to know, what they mean and an example.'),
    h(
      'div',
      { class: 'row' },
      search,
      h('button', { class: 'btn', type: 'button', onclick: quiz }, '🎯 Practise'),
      teacher && h('button', { class: 'btn', type: 'button', onclick: () => editor() }, '＋ Add a word'),
      teacher && h('button', { class: 'btn', type: 'button', onclick: addStarter }, '📦 Add starter words'),
    ),
    err,
    quizBox,
    list,
  );
}
