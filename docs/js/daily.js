// The daily challenge: one short "what does this print?" Python puzzle a day
// on the student home page. Only whether the answer was right is saved, for
// streaks (weekends don't break them), a point a day and the 🔥 badge.

import { h } from './assignments.js';

// [code, options, index of the right one, why]
export const PUZZLES = [
  ['print(3 + 4 * 2)', ['14', '11', '24', '10'], 1, 'Python does * before +, like in maths: 4 * 2 = 8, then 3 + 8 = 11.'],
  ['print("3" + "4")', ['7', '34', '"3""4"', 'An error'], 1, 'With text, + joins the two pieces together: "3" + "4" is "34".'],
  ['print(7 // 2)', ['3.5', '3', '4', '1'], 1, '// divides and drops the part after the point: 7 // 2 is 3.'],
  ['print(7 % 3)', ['2', '1', '0', '2.33'], 1, '% gives the remainder: 7 = 2 × 3 + 1, so the remainder is 1.'],
  ['for i in range(3):\n    print(i, end=" ")', ['1 2 3', '0 1 2', '0 1 2 3', '3'], 1, 'range(3) counts 0, 1, 2. It stops before 3.'],
  ['x = 5\nx = x + 2\nprint(x)', ['5', '2', '7', 'x + 2'], 2, 'x starts at 5, then x + 2 (7) is stored back into x.'],
  ['print(len("hello"))', ['4', '5', '6', 'hello'], 1, 'len counts the characters: h, e, l, l, o is 5.'],
  ['word = "python"\nprint(word[0])', ['p', 'y', 'n', 'python'], 0, 'Positions start at 0, so word[0] is the first letter.'],
  ['word = "python"\nprint(word[-1])', ['p', 'o', 'n', 'An error'], 2, '-1 means the last item, so word[-1] is "n".'],
  ['nums = [4, 8, 15]\nprint(nums[1])', ['4', '8', '15', 'An error'], 1, 'Lists start at 0: nums[0] is 4, nums[1] is 8.'],
  ['print(2 ** 3)', ['6', '8', '9', '23'], 1, '** means "to the power of": 2 × 2 × 2 = 8.'],
  ['print(10 / 4)', ['2', '2.5', '2.0', '3'], 1, '/ always gives a decimal answer in Python 3: 2.5.'],
  ['a = 3\nb = a\na = 10\nprint(b)', ['3', '10', '13', 'a'], 0, 'b got a copy of the number 3. Changing a later doesn\'t change b.'],
  ['print("ha" * 3)', ['ha3', 'hahaha', 'ha ha ha', 'An error'], 1, 'Text * a number repeats it: "ha" three times.'],
  ['x = 4\nif x > 5:\n    print("big")\nelse:\n    print("small")', ['big', 'small', 'big small', 'Nothing'], 1, '4 > 5 is False, so the else part runs.'],
  ['total = 0\nfor n in [1, 2, 3]:\n    total += n\nprint(total)', ['3', '6', '123', '0'], 1, 'The loop adds 1, then 2, then 3: 0 + 1 + 2 + 3 = 6.'],
  ['print(5 == 5.0)', ['True', 'False', '5', 'An error'], 0, '5 and 5.0 are the same number, so == gives True.'],
  ['print("Hi".upper())', ['hi', 'HI', 'Hi', 'HI()'], 1, '.upper() makes every letter a capital.'],
  ['nums = [3, 1, 2]\nnums.append(5)\nprint(len(nums))', ['3', '4', '5', '11'], 1, 'append adds one item to the end: 3 items + 1 = 4.'],
  ['print(int("7") + 1)', ['71', '8', '"8"', 'An error'], 1, 'int("7") turns the text into the number 7, then + 1 gives 8.'],
  ['x = 0\nwhile x < 3:\n    x += 1\nprint(x)', ['2', '3', '4', '0'], 1, 'The loop stops when x < 3 is False, which first happens when x is 3.'],
  ['print(not True)', ['True', 'False', 'None', 'An error'], 1, 'not flips True to False.'],
  ['print(True and False)', ['True', 'False', 'None', 'TrueFalse'], 1, 'and is only True when both sides are True.'],
  ['def double(n):\n    return n * 2\nprint(double(4) + 1)', ['8', '9', '10', '5'], 1, 'double(4) returns 8, then + 1 gives 9.'],
  ['letters = "abc"\nfor ch in letters:\n    print(ch, end="-")', ['abc', 'a-b-c-', 'a-b-c', '-a-b-c'], 1, 'Each letter is printed with "-" after it, including the last one.'],
  ['print(round(3.7))', ['3', '4', '3.7', '4.0'], 1, 'round goes to the nearest whole number: 3.7 is closer to 4.'],
  ['nums = [5, 2, 9]\nprint(max(nums) - min(nums))', ['3', '7', '9', '16'], 1, 'The biggest is 9 and the smallest is 2: 9 - 2 = 7.'],
  ['print("cat" in "concatenate")', ['True', 'False', '1', 'An error'], 0, '"in" checks if the text appears inside: con-CAT-enate.'],
  ['nums = [1, 2, 3, 4]\nprint(nums[1:3])', ['[1, 2, 3]', '[2, 3]', '[2, 3, 4]', '[1, 2]'], 1, 'A slice [1:3] starts at position 1 and stops before position 3.'],
  ['d = {"a": 1, "b": 2}\nprint(d["b"])', ['1', '2', 'b', 'An error'], 1, 'A dictionary looks up a value by its key: "b" gives 2.'],
  ['x = 10\nx -= 3\nx *= 2\nprint(x)', ['17', '14', '7', '4'], 1, 'x -= 3 makes 7, then x *= 2 makes 14.'],
  ['print(len([]))', ['0', '1', 'None', 'An error'], 0, 'An empty list has no items, so its length is 0.'],
  ['for i in range(2, 8, 2):\n    print(i, end=" ")', ['2 4 6 8', '2 4 6', '2 3 4 5 6 7', '4 6 8'], 1, 'range(2, 8, 2) starts at 2, goes up by 2, and stops before 8.'],
  ['s = "hello world"\nprint(s.split()[1])', ['hello', 'world', 'o', 'e'], 1, 'split() breaks the text at spaces: ["hello", "world"], and [1] is the second word.'],
  ['print(type(3.0).__name__)', ['int', 'float', 'str', 'number'], 1, 'A number with a decimal point is a float.'],
  ['n = 6\nprint("even" if n % 2 == 0 else "odd")', ['even', 'odd', 'True', '0'], 0, '6 % 2 is 0, so the condition is True and it gives "even".'],
  ['nums = [1, 2, 3]\nprint(sum(nums) / len(nums))', ['2', '2.0', '6', '3'], 1, 'The sum is 6 and there are 3 numbers: 6 / 3 = 2.0 (/ always gives a decimal).'],
  ['name = "Mai"\nprint(f"Hi {name}!")', ['Hi {name}!', 'Hi Mai!', 'Hi name!', 'An error'], 1, 'An f-string puts the value of each {variable} into the text.'],
  ['print(abs(-4) + 1)', ['-3', '5', '3', '-5'], 1, 'abs gives the distance from 0, so abs(-4) is 4. Then 4 + 1 = 5.'],
  ['print(sorted([3, 1, 2])[0])', ['3', '1', '2', '[1, 2, 3]'], 1, 'sorted gives [1, 2, 3], and [0] is the first item, 1.'],
];

const localDay = (d = new Date()) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
/** Today's puzzle number: everyone gets the same one on the same day. */
export const puzzleFor = (day) => Math.floor(Date.parse(day + 'T00:00:00Z') / 86400000) % PUZZLES.length;

/** The card on the student home page. */
export function dailyCard({ backend }) {
  const el = h('div', { class: 'card daily-card' }, h('p', { class: 'muted small' }, 'Loading today\'s challenge…'));
  const day = localDay();
  const item = puzzleFor(day);
  const [code, options, right, why] = PUZZLES[item];

  const draw = (st, picked = null) => {
    const done = st?.today;
    const streak = st?.streak || 0;
    el.replaceChildren(
      h(
        'div',
        { class: 'row spread' },
        h('h3', {}, '🧩 Daily challenge'),
        h('span', { class: 'streak' + (streak ? ' on' : ''), title: 'Days in a row with a right answer (weekends don\'t break it)' }, `🔥 ${streak} day${streak === 1 ? '' : 's'}`),
      ),
      h('p', { class: 'small muted' }, 'What does this print?'),
      h('pre', { class: 'daily-code' }, code),
      h(
        'div',
        { class: 'daily-options' },
        options.map((o, i) =>
          h(
            'button',
            {
              type: 'button',
              class: 'btn' + (done && i === right ? ' right' : '') + (done && picked === i && i !== right ? ' wrong' : ''),
              disabled: !!done,
              onclick: async () => {
                try {
                  draw(await backend.answerDaily(day, item, i === right), i);
                } catch (e) {
                  el.append(h('p', { class: 'error small' }, e.message));
                }
              },
            },
            o,
          ),
        ),
      ),
      done
        ? h(
            'div',
            { class: 'daily-result' },
            h('p', {}, done.correct ? '✅ Right! ' : '❌ Not this time. ', why),
            h('p', { class: 'small muted' }, `${st.solved} solved so far · a new puzzle every day.${done.correct ? ' +1 point in each class with badges.' : ' Try again tomorrow!'}`),
          )
        : h('p', { class: 'small muted' }, 'One try a day. Get it right to keep your streak going.'),
    );
  };
  backend
    .myDaily(day)
    .then((st) => draw(st))
    .catch(() => (el.hidden = true));
  return el;
}
