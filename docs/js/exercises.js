// The exercise library: ready-made Python challenges with automatic checks.
// A teacher adds one to a class in one click; it becomes a normal assignment
// (folder, starter main.py, checks), which they can then edit.
//
// Checks feed the typed input to main.py and compare what it prints, so the
// starters use input() with no message (a message would be printed too).

import { h } from './assignments.js';

const ex = (id, title, level, topic, instructions, starter, tests) => ({ id, title, level, topic, instructions, starter, tests });
const t = (name, input, expected) => ({ name, input, expected, match: 'exact' });

export const EXERCISES = [
  ex('hello', 'Hello, you!', 'Beginner', 'Input & output', 'Read a name and print `Hello, NAME!`\n\nFor example, if the input is `Ana`, print `Hello, Ana!`', 'name = input()\n# print the greeting\n', [t('Ana', 'Ana', 'Hello, Ana!'), t('Ben', 'Ben', 'Hello, Ben!')]),
  ex('double', 'Double it', 'Beginner', 'Numbers', 'Read a whole number and print **double** it.', 'n = int(input())\n', [t('5 gives 10', '5', '10'), t('21 gives 42', '21', '42'), t('0 gives 0', '0', '0')]),
  ex('add', 'Add two numbers', 'Beginner', 'Numbers', 'Read two whole numbers (one per line) and print their **sum**.', 'a = int(input())\nb = int(input())\n', [t('2 + 3', '2\n3', '5'), t('10 + -4', '10\n-4', '6')]),
  ex('temp', 'Celsius to Fahrenheit', 'Beginner', 'Numbers', 'Read a temperature in °C and print it in °F, rounded to 1 decimal place.\n\n`F = C × 9 / 5 + 32`. Use `round(f, 1)`.', 'c = float(input())\n', [t('100 °C', '100', '212.0'), t('37 °C', '37', '98.6'), t('0 °C', '0', '32.0')]),
  ex('evenodd', 'Even or odd', 'Beginner', 'Conditions', 'Read a whole number. Print `even` if it is even, or `odd` if it is odd.\n\nHint: `n % 2` is the remainder after dividing by 2.', 'n = int(input())\n', [t('4', '4', 'even'), t('7', '7', 'odd'), t('0', '0', 'even')]),
  ex('biggest', 'Biggest of three', 'Beginner', 'Conditions', 'Read three whole numbers (one per line) and print the **biggest**.', 'a = int(input())\nb = int(input())\nc = int(input())\n', [t('3 9 2', '3\n9\n2', '9'), t('7 7 1', '7\n7\n1', '7'), t('-5 -2 -9', '-5\n-2\n-9', '-2')]),
  ex('grade', 'Letter grade', 'Beginner', 'Conditions', 'Read a score from 0 to 100 and print its grade:\n\n- 80 or more: `A`\n- 70 or more: `B`\n- 60 or more: `C`\n- 50 or more: `D`\n- below 50: `F`', 'score = int(input())\n', [t('85', '85', 'A'), t('70', '70', 'B'), t('64', '64', 'C'), t('50', '50', 'D'), t('12', '12', 'F')]),
  ex('count', 'Count to N', 'Beginner', 'Loops', 'Read a whole number N and print the numbers from 1 to N, one per line.', 'n = int(input())\n', [t('3', '3', '1\n2\n3'), t('5', '5', '1\n2\n3\n4\n5')]),
  ex('times', 'Times table', 'Beginner', 'Loops', 'Read a whole number N and print its times table from 1 to 10, like this:\n\n```\n3 x 1 = 3\n3 x 2 = 6\n...\n3 x 10 = 30\n```', 'n = int(input())\n', [t('3', '3', Array.from({ length: 10 }, (_, i) => `3 x ${i + 1} = ${3 * (i + 1)}`).join('\n')), t('7', '7', Array.from({ length: 10 }, (_, i) => `7 x ${i + 1} = ${7 * (i + 1)}`).join('\n'))]),
  ex('sumn', 'Sum 1 to N', 'Beginner', 'Loops', 'Read a whole number N and print the sum `1 + 2 + ... + N`.', 'n = int(input())\n', [t('10', '10', '55'), t('1', '1', '1'), t('100', '100', '5050')]),
  ex('reverse', 'Reverse a word', 'Beginner', 'Text', 'Read a word and print it **backwards**.\n\nHint: `word[::-1]`, or build it with a loop.', 'word = input()\n', [t('hello', 'hello', 'olleh'), t('Python', 'Python', 'nohtyP')]),
  ex('vowels', 'Count the vowels', 'Intermediate', 'Text', 'Read a word and print how many vowels (`a e i o u`, small or capital) it has.', 'word = input()\n', [t('banana', 'banana', '3'), t('Sky', 'Sky', '0'), t('AEIOU', 'AEIOU', '5')]),
  ex('palindrome', 'Palindrome?', 'Intermediate', 'Text', 'Read a word. Print `yes` if it reads the same backwards (ignore capitals), otherwise `no`.', 'word = input()\n', [t('racecar', 'racecar', 'yes'), t('Level', 'Level', 'yes'), t('hello', 'hello', 'no')]),
  ex('password', 'Strong password?', 'Intermediate', 'Text', 'Read a password. Print `strong` if it is **at least 8 characters** long **and** has **at least one digit**, otherwise `weak`.', 'password = input()\n', [t('long with digit', 'sunshine7', 'strong'), t('too short', 'ab1', 'weak'), t('no digit', 'longpassword', 'weak')]),
  ex('fizzbuzz', 'FizzBuzz', 'Intermediate', 'Loops', 'Read N and print the numbers 1 to N, one per line, but:\n\n- multiples of 3: print `Fizz`\n- multiples of 5: print `Buzz`\n- multiples of both: print `FizzBuzz`', 'n = int(input())\n', [t('15', '15', '1\n2\nFizz\n4\nBuzz\nFizz\n7\n8\nFizz\nBuzz\n11\nFizz\n13\n14\nFizzBuzz'), t('5', '5', '1\n2\nFizz\n4\nBuzz')]),
  ex('factorial', 'Factorial', 'Intermediate', 'Loops', 'Read a whole number N (0 or more) and print N! (`1 × 2 × ... × N`). Remember `0! = 1`.', 'n = int(input())\n', [t('5', '5', '120'), t('0', '0', '1'), t('10', '10', '3628800')]),
  ex('average', 'Average', 'Intermediate', 'Lists', 'The first line says how many numbers follow. Read them (one per line) and print their **average**, rounded to 1 decimal place.', 'count = int(input())\n', [t('4 5 6', '3\n4\n5\n6', '5.0'), t('1 2', '2\n1\n2', '1.5')]),
  ex('largest', 'Largest in a list', 'Intermediate', 'Lists', 'Read one line of whole numbers separated by spaces and print the **largest**.\n\nHint: `input().split()` gives a list of the pieces.', 'numbers = input().split()\n', [t('3 9 2', '3 9 2', '9'), t('-4 -1 -7', '-4 -1 -7', '-1'), t('42', '42', '42')]),
];

const LEVELS = ['All levels', 'Beginner', 'Intermediate'];

/** The library page for a class (teachers). */
export function exerciseLibrary({ backend, page, classId }) {
  const err = h('p', { class: 'error', role: 'alert', hidden: true });
  const level = h('select', {}, LEVELS.map((l) => h('option', {}, l)));
  const topics = ['All topics', ...new Set(EXERCISES.map((e) => e.topic))];
  const topic = h('select', {}, topics.map((x) => h('option', {}, x)));
  const list = h('div', { class: 'grid ex-grid' });
  const added = new Set();
  const draw = () =>
    list.replaceChildren(
      ...EXERCISES.filter((e) => (level.value === 'All levels' || e.level === level.value) && (topic.value === 'All topics' || e.topic === topic.value)).map((e) =>
        h(
          'div',
          { class: 'card ex' },
          h('div', { class: 'row spread' }, h('strong', {}, e.title), h('span', { class: `pill ${e.level === 'Beginner' ? 'on' : 'blue'}` }, e.level)),
          h('div', { class: 'muted small' }, `${e.topic} · ${e.tests.length} automatic checks`),
          h('p', { class: 'small ex-text' }, e.instructions.split('\n')[0].replace(/[`*]/g, '')),
          h(
            'button',
            {
              class: 'btn small primary',
              disabled: added.has(e.id),
              onclick: async (ev) => {
                const b = ev.currentTarget;
                b.disabled = true;
                err.hidden = true;
                try {
                  await backend.saveAssignment(classId, {
                    title: e.title,
                    kind: 'code',
                    instructions: `${e.instructions}\n\nPress **▶ Start**, write your code in \`main.py\`, press **✔ Run checks**, then **⬆ Hand in**.`,
                    points: 10,
                    folder: e.title.replace(/[^A-Za-z0-9 ._-]+/g, '').trim().replace(/\s+/g, '-'),
                    starter: [{ path: 'main.py', content: e.starter }],
                    tests: e.tests,
                    testFile: 'main.py',
                    rubric: [{ id: 'r1', text: 'Passes the checks', points: 7 }, { id: 'r2', text: 'Clear, tidy code', points: 3 }],
                  });
                  added.add(e.id);
                  b.textContent = 'Added ✓';
                } catch (x) {
                  err.textContent = x.message;
                  err.hidden = false;
                  b.disabled = false;
                }
              },
            },
            added.has(e.id) ? 'Added ✓' : '＋ Add to class',
          ),
        ),
      ),
    );
  level.onchange = topic.onchange = draw;
  draw();
  return page(
    h('p', {}, h('a', { href: `#/class/${classId}` }, '← Back to the class')),
    h('div', { class: 'row spread' }, h('h2', {}, '📚 Exercise library'), h('div', { class: 'row' }, level, topic)),
    h('p', { class: 'muted' }, 'Ready-made Python challenges with automatic checks. Adding one creates an assignment (worth 10 points, with a short rubric) that you can edit before or after students start.'),
    err,
    list,
  );
}
