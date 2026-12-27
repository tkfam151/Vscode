// Small Python tabs shared by the labs: each one is a bit of setup code and a list of lines you can
// click to run in real Python, with what they give back. Used for truthy values (types lab), sorting
// with key= (lists lab), docstrings (strings lab) and the random module (loops lab).
import { h } from './assignments.js';
import { panel } from './labs.js';
import { evalPy } from './py-eval.js';

export function pyTable(title, intro, setup, rows, own) {
  const code = h('textarea', { class: 'mono', rows: Math.min(10, setup.split('\n').length + 1), spellcheck: false, 'aria-label': 'Setup code' });
  code.value = setup;
  const mine = h('input', { class: 'mono', placeholder: own, 'aria-label': 'Your own Python' });
  const out = h('div', { 'aria-live': 'polite' });
  const run = async (exprs) => {
    out.replaceChildren(h('p', { class: 'muted small' }, 'Running Python…'));
    try {
      const res = await evalPy(code.value, exprs);
      out.replaceChildren(h('table', { class: 'grid-table small' }, h('tr', {}, h('th', {}, 'Python'), h('th', {}, 'Gives')),
        exprs.map((e, i) => {
          const r = res[i];
          const shown = r.error ? h('td', { class: 'error' }, r.error) : h('td', { class: 'mono' }, r.printed ? h('pre', { class: 'output small' }, r.printed) : '', r.repr != null && !(r.printed && r.repr === 'None') ? r.repr : r.printed ? '' : '(ran)');
          return h('tr', {}, h('td', { class: 'mono py-step' }, e), shown);
        })));
    } catch (e) {
      out.replaceChildren(h('p', { class: 'error' }, e.message));
    }
  };
  mine.onkeydown = (e) => e.key === 'Enter' && mine.value.trim() && run([mine.value.trim()]);
  return panel(title, h('p', { class: 'small muted' }, intro), code,
    h('div', { class: 'row git-chips' }, rows.map(([e, tip]) => h('button', { type: 'button', class: 'chip mono py-step', title: tip, onclick: () => run([e]) }, e))),
    h('div', { class: 'row' }, mine, h('button', { class: 'btn small', type: 'button', onclick: () => mine.value.trim() && run([mine.value.trim()]) }, 'Run'), h('button', { class: 'btn small', type: 'button', onclick: () => run(rows.map((r) => r[0])) }, 'Run them all')),
    out);
}

export const truthyTab = () => pyTable('🤔 Truthy and falsy', 'if and while treat every value as True or False. Empty things, 0 and None count as False; almost everything else counts as True. Click a line to see what bool() makes of it.',
  "name = ''\nscores = []\nlives = 3",
  [['bool(0)', '0 is falsy'], ['bool(7)', 'any other number is truthy'], ["bool('')", 'empty text is falsy'], ["bool(' ')", 'a space is not empty'], ["bool('False')", 'text that says False is still truthy'], ['bool([])', 'an empty list is falsy'], ['bool([0])', 'a list with something in it is truthy'], ['bool(None)', 'None is falsy'], ['bool(0.0)', '0.0 is falsy'],
    ["'has a name' if name else 'no name yet'", 'if name: checks for empty text'], ["'no scores' if not scores else 'some scores'", 'not turns it around'], ['lives and "still playing"', 'and gives back the first falsy value, or the last'], ["name or 'Guest'", 'or gives back the first truthy value: a default']],
  'Try bool({}) or 0 or "x"');

export const sortKeyTab = () => pyTable('🔀 Sorting with key=', 'sorted() can sort by anything: key= is a function it calls on each item, and it sorts by what that gives back. reverse=True flips the order. The list itself never changes.',
  "words = ['banana', 'Kiwi', 'apple', 'fig']\nmarks = [('Ploy', 72), ('Sam', 91), ('Aiko', 85)]\npeople = [{'name': 'Ploy', 'age': 13}, {'name': 'Sam', 'age': 12}]",
  [['sorted(words)', 'capitals come before small letters'], ['sorted(words, key=str.lower)', 'ignore capitals'], ['sorted(words, key=len)', 'shortest first'], ['sorted(words, key=len, reverse=True)', 'longest first'], ['sorted(marks, key=lambda m: m[1])', 'by the mark, not the name'], ['sorted(marks, key=lambda m: m[1], reverse=True)[0]', 'top of the class'], ["sorted(people, key=lambda p: p['age'])", 'a list of dictionaries by one key'], ['max(marks, key=lambda m: m[1])', 'max and min take key= too'], ['words.sort(key=len)', 'sort() changes the list itself and gives back None'], ['words', 'see the change']],
  'Try sorted(words, key=lambda w: w[-1])');

export const docstringTab = () => pyTable('📝 Comments and docstrings', 'A # comment is for people reading the code and Python ignores it. A docstring is the string on the first line of a function: Python keeps it, and help() shows it.',
  "def area(width, height):\n    \"\"\"Give back the area of a rectangle.\n\n    width and height are in cm.\n    \"\"\"\n    # multiply the two sides\n    return width * height\n\ndef shout(text):\n    return text.upper() + '!'",
  [['area(3, 4)', 'call it'], ['area.__doc__', 'the docstring itself'], ['help(area)', 'what help() prints'], ['shout.__doc__', 'no docstring gives None'], ['help(len)', 'built-in functions have docstrings too'], ['help(str.upper)', 'and so do methods']],
  'Try help(print)');

export const randomTab = () => pyTable('🎲 The random module', 'random picks numbers and items for games and simulations. random.seed() makes it pick the same "random" values every run, which helps when testing. Change the seed and run again.',
  "import random\nrandom.seed(42)\nnames = ['Ploy', 'Sam', 'Aiko', 'Ben']",
  [['random.randint(1, 6)', 'a dice roll: 1 to 6, both included'], ['[random.randint(1, 6) for i in range(10)]', 'ten rolls'], ['random.random()', 'a decimal from 0 up to (not including) 1'], ['random.choice(names)', 'one item'], ['random.sample(names, 2)', 'two different items'], ['random.shuffle(names)', 'mixes the list itself and gives back None'], ['names', 'see the shuffled list'], ['random.randrange(0, 100, 10)', 'like range(), but one value'], ['round(random.uniform(1.5, 2.5), 2)', 'a decimal in a range']],
  'Try random.choices(names, k=5)');

export const scopeTab = () => pyTable('🧮 Functions and scope', 'A variable made inside a function is local: it lives only while the function runs. One made outside is global. A function gives a value back with return; without return it gives back None.',
  "score = 10\n\ndef add_bonus(points):\n    bonus = 5\n    return points + bonus\n\ndef no_return(points):\n    points + 5\n\ndef change_score():\n    global score\n    score = score + 1\n\ndef shadow():\n    score = 99\n    return score",
  [['add_bonus(score)', 'return gives the answer back'], ['bonus', 'bonus was local, so it is gone'], ['no_return(score)', 'no return gives back None'], ['shadow()', 'a local score that hides the global one'], ['score', 'the global score did not change'], ['change_score()', 'global lets the function change it'], ['score', 'now it changed'], ['total = add_bonus(add_bonus(1))', 'one function’s answer fed into another'], ['total', 'see the result']],
  'Try add_bonus(points=3)');

export const tupleTab = () => pyTable('📦 Tuples and unpacking', 'A tuple is like a list in round brackets that can’t be changed. Unpacking puts each item into its own variable in one line, which is how a function gives back more than one value.',
  "point = (3, 7)\nrgb = (255, 128, 0)\na, b = 'left', 'right'\ndef min_max(nums):\n    return min(nums), max(nums)",
  [['point[0]', 'index like a list'], ['x, y = point', 'unpack into two variables'], ['y', 'y got the second item'], ['point[0] = 5', 'tuples can’t be changed'], ['red, green, blue = rgb', 'three at once'], ['a, b = b, a', 'swap two variables in one line'], ['(a, b)', 'see the swap'], ['low, high = min_max([4, 9, 1, 7])', 'a function that gives back two values'], ['(low, high)', 'see both'], ['first, *rest = [1, 2, 3, 4]', '* takes everything left'], ['rest', 'see the rest'], ['len(point)', 'len works on tuples'], ["type((5,))", 'a one-item tuple needs a comma']],
  'Try x, y = (1, 2, 3)');

export const comprehensionTab = () => pyTable('⚡ List comprehensions', 'A list comprehension builds a new list in one line: [what for item in list if test]. Each one here does the same job as a for loop that appends.',
  "nums = [3, 8, 1, 6, 10, 5]\nnames = ['ploy', 'sam', 'aiko']",
  [['[n * 2 for n in nums]', 'double every number'], ['[n for n in nums if n > 4]', 'keep only some'], ['[n * n for n in range(1, 6)]', 'squares from range()'], ['[name.title() for name in names]', 'change text'], ["['even' if n % 2 == 0 else 'odd' for n in nums]", 'if and else go before for'], ['sum([n for n in nums if n % 2 == 0])', 'add up the even ones'], ['{name: len(name) for name in names}', 'a dictionary comprehension'], ['list(map(str, nums))', 'map does the same as [str(n) for n in nums]'], ['list(filter(lambda n: n > 4, nums))', 'filter does the same as the if version']],
  'Try [c for c in "hello" if c != "l"]');

export const enumerateTab = () => pyTable('🔢 enumerate() and zip()', 'enumerate() gives each item with its index, so you don’t need range(len(...)). zip() walks two lists side by side.',
  "names = ['Ploy', 'Sam', 'Aiko']\nmarks = [72, 91, 85]",
  [['list(enumerate(names))', 'pairs of (index, item)'], ["for i, name in enumerate(names):\n    print(i, name)", 'index and item in one loop'], ["for i, name in enumerate(names, start=1):\n    print(str(i) + '.', name)", 'count from 1'], ['list(zip(names, marks))', 'pairs from two lists'], ["for name, mark in zip(names, marks):\n    print(name, 'scored', mark)", 'two lists in one loop'], ['dict(zip(names, marks))', 'make a dictionary from two lists'], ['max(zip(marks, names))', 'top mark with its name']],
  'Try list(zip(names, range(3)))');

export const countTab = () => pyTable('🧮 Counting with a dictionary', 'A dictionary is a good way to count things: the thing is the key and its count is the value. get() gives 0 the first time a key turns up.',
  "votes = ['pizza', 'sushi', 'pizza', 'ramen', 'pizza', 'sushi']\ncounts = {}",
  [["for v in votes:\n    counts[v] = counts.get(v, 0) + 1", 'count each vote'], ['counts', 'see the counts'], ['max(counts, key=counts.get)', 'the winner'], ['sorted(counts.items(), key=lambda kv: kv[1], reverse=True)', 'most votes first'], ["letters = {}\nfor c in 'banana':\n    letters[c] = letters.get(c, 0) + 1", 'count letters'], ['letters', 'see the letters'], ['from collections import Counter', 'Python has a counter built in'], ["Counter('banana').most_common(2)", 'the two most common']],
  'Try Counter(votes)');

export const jsonCsvTab = () => pyTable('🗂 The same data as JSON and as CSV', 'CSV keeps a table: one row per line, values split by commas. JSON keeps nested data like lists and dictionaries. Python has a module for each. Here the "files" are text in memory.',
  "import json, csv, io\nstudents = [{'name': 'Ploy', 'mark': 72}, {'name': 'Sam', 'mark': 91}]",
  [['print(json.dumps(students, indent=2))', 'as JSON text'], ["buf = io.StringIO()\nw = csv.DictWriter(buf, fieldnames=['name', 'mark'])\nw.writeheader()\nw.writerows(students)\nprint(buf.getvalue())", 'as CSV text'], ["back = json.loads('[{\"name\": \"Aiko\", \"mark\": 85}]')", 'read JSON back'], ["back[0]['mark']", 'numbers stay numbers in JSON'], ["rows = list(csv.DictReader(io.StringIO('name,mark\\nBen,64\\n')))", 'read CSV back'], ["rows[0]['mark']", 'CSV gives back text, so use int()'], ["int(rows[0]['mark']) + 1", 'now it’s a number']],
  'Try json.dumps({"house": "Blue", "points": [3, 5]})');

export const whileTab = () => pyTable('🔁 while loops', 'A while loop runs again and again as long as its condition is True, so something inside has to change or it never stops. break leaves the loop straight away. Use for when you know how many times; use while when you don’t.',
  "n = 1\nwhile n < 100:\n    n = n * 2\n\ncount = 0\nwhile True:\n    count += 1\n    if count == 5:\n        break\n\nguesses = ['3', '9', '7']\nsecret = '7'\ntries = 0\nwhile guesses[tries] != secret:\n    tries += 1",
  [['n', 'doubled until it reached 100 or more'], ['count', 'while True only stops at break'], ['tries', 'how many wrong guesses came first'], ["x = 10\nwhile x > 0:\n    print(x)\n    x -= 3", 'x changes each time, so the loop ends'], ["total = 0\ni = 0\nwhile i < 4:\n    total += i\n    i += 1\nprint(total)", 'the same as sum(range(4))'], ["i = 0\nwhile i < 3:\n    i += 1\nelse:\n    print('finished without break')", 'else runs when the condition becomes False']],
  'Try a loop of your own');

export const inheritTab = () => pyTable('🌳 Inheritance', 'A class can inherit from another: it gets all its methods and can change some of them. Python looks for a method in the class first, then in its parent, then the parent’s parent. That list is the MRO.',
  "class Animal:\n    def __init__(self, name):\n        self.name = name\n    def speak(self):\n        return '...'\n    def describe(self):\n        return f'{self.name} says {self.speak()}'\n\nclass Dog(Animal):\n    def speak(self):\n        return 'Woof'\n\nclass Puppy(Dog):\n    def speak(self):\n        return super().speak() + ' (tiny)'\n\nrex = Dog('Rex')\nbit = Puppy('Bit')",
  [['rex.describe()', 'describe comes from Animal, speak from Dog'], ['bit.describe()', 'Puppy changes speak and uses super()'], ['[c.__name__ for c in Puppy.__mro__]', 'the order Python looks in'], ['isinstance(bit, Animal)', 'a Puppy is also an Animal'], ['isinstance(rex, Puppy)', 'but a Dog is not a Puppy'], ["Animal('Generic').speak()", 'the parent’s own version'], ['issubclass(Puppy, Dog)', 'Puppy inherits from Dog'], ["'speak' in Puppy.__dict__, 'describe' in Puppy.__dict__", 'which methods Puppy has itself']],
  "Try Puppy.__bases__");

export const mathTab = () => pyTable('🧮 The math module', 'import math gives square roots, rounding up and down, pi and more. round() is built in but rounds halves to the even number, which surprises people. Decimals are stored in binary, so 0.1 + 0.2 is not exactly 0.3.',
  "import math",
  [['math.sqrt(49)', 'square root, always a float'], ['math.floor(7.8)', 'round down'], ['math.ceil(7.2)', 'round up'], ['math.floor(-7.2)', 'down means towards minus infinity'], ['int(-7.8)', 'int() just cuts off the decimal'], ['round(2.5), round(3.5)', 'halves go to the even number'], ['round(3.14159, 2)', 'round to 2 places'], ['math.pi', 'pi'], ['0.1 + 0.2', 'binary decimals are not exact'], ['math.isclose(0.1 + 0.2, 0.3)', 'compare decimals this way'], ['math.gcd(12, 18), math.factorial(5)', 'highest common factor and 5!'], ['7 // 2, 7 % 2, -7 // 2', 'whole-number division and remainder']],
  'Try math.hypot(3, 4)');

export const recLoopTab = () => pyTable('🔁 Recursion or a loop?', 'Most recursive functions can be written as a loop too. Here each version counts how much work it does. The plain recursive Fibonacci repeats the same calls again and again, so its call count grows very fast.',
  "calls = {'fact': 0, 'fib': 0}\n\ndef fact_rec(n):\n    calls['fact'] += 1\n    return 1 if n <= 1 else n * fact_rec(n - 1)\n\ndef fact_loop(n):\n    total = 1\n    for i in range(2, n + 1):\n        total *= i\n    return total\n\ndef fib_rec(n):\n    calls['fib'] += 1\n    return n if n < 2 else fib_rec(n - 1) + fib_rec(n - 2)\n\ndef fib_loop(n):\n    a, b = 0, 1\n    for i in range(n):\n        a, b = b, a + b\n    return a\n\ndef fib_calls(n):\n    calls['fib'] = 0\n    fib_rec(n)\n    return calls['fib']",
  [['fact_rec(6), fact_loop(6)', 'same answer both ways'], ["calls['fact']", 'one call for each number'], ['fib_rec(10), fib_loop(10)', 'same answer both ways'], ['fib_calls(10)', 'calls for fib(10)'], ['fib_calls(20)', 'calls for fib(20): far more'], ['[fib_calls(n) for n in range(1, 11)]', 'how the count grows'], ['fib_loop(50)', 'the loop is quick even for 50']],
  'Try fib_calls(15)');
