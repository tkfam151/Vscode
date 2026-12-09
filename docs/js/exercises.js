// The exercise library: ready-made Python challenges with automatic checks.
// A teacher adds one to a class in one click; it becomes a normal assignment
// (folder, starter main.py, checks), which they can then edit.
//
// Checks feed the typed input to main.py and compare what it prints, so the
// starters use input() with no message (a message would be printed too).

import { ROBOT_CHALLENGES, KITS, FIELDS } from './robot.js';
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

// "Fix the bug": working programs with one or two mistakes in them. The checks pass once they're fixed.
const bug = (id, title, level, instructions, starter, tests) => ({ ...ex(id, title, level, 'Fix the bug', instructions, starter, tests), type: 'debug' });
EXERCISES.push(
  bug('bug-greet', 'Fix the greeting', 'Beginner', 'This program should read a name and print `Hello, NAME!` but it crashes. Run it, read the error, and fix it.', 'name = input()\nprint("Hello, " + nme + "!")\n', [t('Ana', 'Ana', 'Hello, Ana!'), t('Ben', 'Ben', 'Hello, Ben!')]),
  bug('bug-add', 'Fix the adding machine', 'Beginner', 'This should read two whole numbers and print their **sum**, but `2` and `3` give `23`. Why?', 'a = input()\nb = input()\nprint(a + b)\n', [t('2 + 3', '2\n3', '5'), t('10 + 20', '10\n20', '30')]),
  bug('bug-even', 'Fix even or odd', 'Beginner', 'This should print `even` or `odd` but it has a syntax error. Find it.', 'n = int(input())\nif n % 2 = 0:\n    print("even")\nelse:\n    print("odd")\n', [t('4', '4', 'even'), t('7', '7', 'odd')]),
  bug('bug-sum', 'Fix the sum', 'Beginner', 'This should print `1 + 2 + ... + N`, but for 10 it prints 45 instead of 55.', 'n = int(input())\ntotal = 0\nfor i in range(n):\n    total = total + i\nprint(total)\n', [t('10', '10', '55'), t('3', '3', '6')]),
  bug('bug-countdown', 'Fix the countdown', 'Beginner', 'This should count down from N and then print `Lift off!`, but it never stops (press ■ Stop). Fix the loop.', 'n = int(input())\nwhile n > 0:\n    print(n)\nprint("Lift off!")\n', [t('3', '3', '3\n2\n1\nLift off!')]),
  bug('bug-pass', 'Fix pass or fail', 'Beginner', 'Print `pass` for a score of 50 or more, otherwise `fail`. The program has an indentation mistake and a comparison mistake.', 'score = int(input())\nif score > 50:\nprint("pass")\nelse:\n    print("fail")\n', [t('50', '50', 'pass'), t('49', '49', 'fail'), t('90', '90', 'pass')]),
  bug('bug-last', 'Fix the last word', 'Intermediate', 'Print the **last** word of a line. It crashes with an IndexError.', 'words = input().split()\nprint(words[len(words)])\n', [t('three words', 'red green blue', 'blue'), t('one word', 'hi', 'hi')]),
  bug('bug-max', 'Fix the biggest number', 'Intermediate', 'Print the largest of a line of numbers. It works for `3 9 2` but not for negative numbers.', 'nums = [int(x) for x in input().split()]\nbiggest = 0\nfor x in nums:\n    if x > biggest:\n        biggest = x\nprint(biggest)\n', [t('3 9 2', '3 9 2', '9'), t('-4 -1 -7', '-4 -1 -7', '-1')]),
  bug('bug-vowels', 'Fix the vowel counter', 'Intermediate', 'Count vowels (small or capital). `AEIOU` should give 5 but gives 0, and the count is printed too often.', 'word = input()\ncount = 0\nfor ch in word:\n    if ch in "aeiou":\n        count += 1\n    print(count)\n', [t('banana', 'banana', '3'), t('AEIOU', 'AEIOU', '5')]),
);

// Project templates: starter files for a bigger, open project (no automatic checks).
const proj = (id, title, level, instructions, files) => ({ id, title, level, topic: 'Project templates', type: 'project', instructions, files, tests: [] });
EXERCISES.push(
  proj('proj-guess', 'Number guessing game', 'Beginner', 'Make a game where the computer picks a secret number and the player guesses it, with "too high" and "too low" hints.\n\n**Ideas to add:** count the guesses, a difficulty level, play again.', [
    { path: 'main.py', content: 'import random\n\nsecret = random.randint(1, 100)\nprint("I am thinking of a number from 1 to 100.")\n\nwhile True:\n    guess = int(input("Your guess: "))\n    # TODO: tell the player if the guess is too high or too low\n    # TODO: stop the loop when they get it right\n    break\n' },
  ]),
  proj('proj-quiz', 'Quiz app', 'Beginner', 'Make a quiz about something you like. Ask questions, check the answers and give a score at the end.\n\n**Ideas to add:** shuffle the questions, multiple choice, a high score.', [
    { path: 'main.py', content: 'questions = [\n    ("What is 7 x 8?", "56"),\n    ("What is the capital of Thailand?", "bangkok"),\n    # TODO: add your own questions\n]\n\nscore = 0\nfor question, answer in questions:\n    reply = input(question + " ")\n    # TODO: check the reply (ignore capitals) and add to the score\n\nprint("You scored", score, "out of", len(questions))\n' },
  ]),
  proj('proj-adventure', 'Choose your own adventure', 'Beginner', 'Write an interactive story where the reader makes choices. Each scene is a function.\n\n**Ideas to add:** an inventory, more endings, a secret path.', [
    { path: 'main.py', content: 'def start():\n    print("You wake up in a dark forest. Paths go LEFT and RIGHT.")\n    choice = input("Which way? ").lower()\n    if choice == "left":\n        river()\n    else:\n        cave()\n\n\ndef river():\n    print("You find a river. A boat is tied to a tree.")\n    # TODO: give the reader a choice\n\n\ndef cave():\n    print("A cave! Something is breathing inside...")\n    # TODO: give the reader a choice\n\n\nstart()\n' },
  ]),
  proj('proj-calc', 'Calculator', 'Beginner', 'Make a calculator with a menu: add, subtract, multiply and divide.\n\n**Ideas to add:** powers, square roots, keep a history, don\'t crash when dividing by 0.', [
    { path: 'main.py', content: 'def add(a, b):\n    return a + b\n\n# TODO: subtract, multiply, divide\n\nwhile True:\n    print("1) add  2) subtract  3) multiply  4) divide  5) quit")\n    choice = input("Choose: ")\n    if choice == "5":\n        break\n    a = float(input("First number: "))\n    b = float(input("Second number: "))\n    if choice == "1":\n        print("=", add(a, b))\n    # TODO: the other choices\n' },
  ]),
  proj('proj-website', 'My personal website', 'Beginner', 'Make a website about yourself or a hobby: a home page, an about page and your own style. Press **Preview** to see it, and **🌐 Publish** to share it.\n\n**Ideas to add:** pictures, a table, a favourite-things list, a contact page.', [
    { path: 'index.html', content: '<!doctype html>\n<html>\n<head>\n  <meta charset="utf-8">\n  <title>My website</title>\n  <link rel="stylesheet" href="style.css">\n</head>\n<body>\n  <nav><a href="index.html">Home</a> · <a href="about.html">About me</a></nav>\n  <h1>Hello! 👋</h1>\n  <p>Welcome to my website. <!-- TODO: write something about your site --></p>\n</body>\n</html>\n' },
    { path: 'about.html', content: '<!doctype html>\n<html>\n<head>\n  <meta charset="utf-8">\n  <title>About me</title>\n  <link rel="stylesheet" href="style.css">\n</head>\n<body>\n  <nav><a href="index.html">Home</a> · <a href="about.html">About me</a></nav>\n  <h1>About me</h1>\n  <ul>\n    <li>My favourite food: ...</li>\n    <li>My hobby: ...</li>\n  </ul>\n</body>\n</html>\n' },
    { path: 'style.css', content: 'body {\n  font-family: system-ui, sans-serif;\n  max-width: 700px;\n  margin: 40px auto;\n  padding: 0 16px;\n  background: #f4f6fb;\n  color: #1c2333;\n}\n\nh1 {\n  color: #2563eb; /* TODO: pick your own colour */\n}\n\nnav a {\n  color: #2563eb;\n}\n' },
  ]),
  proj('proj-catch', 'Catch game (JavaScript)', 'Intermediate', 'A browser game: move the basket with the arrow keys and catch the falling stars. Press **Preview** to play.\n\n**Ideas to add:** lives, faster stars, a high score, sounds.', [
    { path: 'index.html', content: '<!doctype html>\n<html>\n<head>\n  <meta charset="utf-8">\n  <title>Catch!</title>\n  <link rel="stylesheet" href="style.css">\n</head>\n<body>\n  <h1>Catch the stars ⭐</h1>\n  <p>Score: <span id="score">0</span></p>\n  <canvas id="game" width="400" height="400"></canvas>\n  <script src="game.js"></script>\n</body>\n</html>\n' },
    { path: 'game.js', content: "const canvas = document.getElementById('game');\nconst ctx = canvas.getContext('2d');\nlet basket = 180;\nlet star = { x: Math.random() * 380, y: 0 };\nlet score = 0;\n\ndocument.addEventListener('keydown', (e) => {\n  if (e.key === 'ArrowLeft') basket -= 20;\n  if (e.key === 'ArrowRight') basket += 20;\n});\n\nfunction loop() {\n  ctx.clearRect(0, 0, 400, 400);\n  star.y += 3;\n  // TODO: when the star reaches the basket, add 1 to the score and drop a new star\n  if (star.y > 400) star = { x: Math.random() * 380, y: 0 };\n  ctx.font = '24px serif';\n  ctx.fillText('⭐', star.x, star.y);\n  ctx.fillStyle = '#2563eb';\n  ctx.fillRect(basket, 370, 60, 15);\n  document.getElementById('score').textContent = score;\n  requestAnimationFrame(loop);\n}\nloop();\n" },
    { path: 'style.css', content: 'body { font-family: system-ui, sans-serif; text-align: center; background: #0f172a; color: #fff; }\ncanvas { background: #1e293b; border-radius: 8px; }\n' },
  ]),
  proj('proj-turtle', 'Turtle art', 'Beginner', 'Draw a picture with Python\'s turtle: shapes, colours and loops. Press **▶ Run** to watch it draw.\n\n**Ideas to add:** a house, a flower, a spiral, your name.', [
    { path: 'main.py', content: 'import turtle\n\nt = turtle.Turtle()\nt.speed(6)\nt.color("royalblue")\n\n# a square\nfor i in range(4):\n    t.forward(100)\n    t.left(90)\n\n# TODO: draw a star, a spiral, or anything you like\n' },
  ]),
  proj('proj-music', 'Make a tune', 'Beginner', 'Play music with Python: notes, tunes and tones with `import sound`. Notes look like `C4` (a note and an octave); `:2` makes a note 2 beats long and `R` is a rest.\n\n**Ideas to add:** your favourite song, a tune that gets faster each time, a quiz that plays a happy or sad sound.', [
    { path: 'main.py', content: 'import sound\n\nsound.set_tempo(160)\nsound.play(sound.TWINKLE)\n\n# notes go up from C4 to C5\nfor n in ["C4", "D4", "E4", "F4", "G4", "A4", "B4", "C5"]:\n    print("Playing", n)\n    sound.note(n, 0.5)\n\nsound.say("Well done!")\n\n# TODO: write your own tune with sound.play("...")\n' },
  ]),
  proj('proj-game', 'Catch the apples', 'Beginner', 'Make a game with `import game`: a board of squares, the arrow keys and a loop that runs a few times a second. Press **▶ Run**, click the board and use ◀ ▶ to catch the apples.\n\n**Ideas to add:** a bomb 💣 that ends the game, apples that fall faster as your score goes up, lives ❤️, a high score.', [
    { path: 'main.py', content: 'import game\nimport random\n\nW, H = 12, 14\ngame.board(W, H)\nbasket = W // 2\napples = []\nscore = 0\n\ndef tick():\n    global basket, score\n    key = game.key()\n    if key == "left" and basket > 0:\n        basket -= 1\n    if key == "right" and basket < W - 1:\n        basket += 1\n    # a new apple at the top, now and then\n    if random.random() < 0.3:\n        apples.append([random.randrange(W), 0])\n    game.clear()\n    for a in apples:\n        a[1] += 1\n    for a in apples[:]:\n        if a[1] == H - 1 and a[0] == basket:\n            score += 1\n            apples.remove(a)\n        elif a[1] >= H:\n            apples.remove(a)\n            game.over(f"Missed one! You caught {score}")\n    for x, y in apples:\n        game.put(x, y, "🍎")\n    game.put(basket, H - 1, "🧺")\n    game.text(f"Score: {score}")\n\ngame.run(tick, speed=4)\n' },
  ]),
  proj('proj-snake', 'Snake', 'Intermediate', 'The classic: steer with the arrow keys, eat the food and grow. Uses a list for the body and `game.empty_square()` for the food.\n\n**Ideas to add:** walls, speeding up, two kinds of food, a second player on W A S D.', [
    { path: 'main.py', content: 'import game\n\nW, H = 16, 12\ngame.board(W, H)\nbody = [(4, 6), (3, 6), (2, 6)]\nmove = (1, 0)\nfood = game.empty_square()\n\nDIRS = {"up": (0, -1), "down": (0, 1), "left": (-1, 0), "right": (1, 0)}\n\ndef tick():\n    global move, food\n    key = game.key()\n    if key in DIRS:\n        dx, dy = DIRS[key]\n        if (dx, dy) != (-move[0], -move[1]):  # no turning straight back\n            move = (dx, dy)\n    head = (body[0][0] + move[0], body[0][1] + move[1])\n    if not game.inside(*head) or head in body:\n        game.over(f"Game over! Length {len(body)}")\n        return\n    body.insert(0, head)\n    if head == food:\n        food = game.empty_square()\n    else:\n        body.pop()\n    game.clear()\n    game.put(*food, "🍓")\n    for x, y in body:\n        game.put(x, y, "#22c55e")\n    game.put(*head, "#15803d")\n    game.text(f"Length: {len(body)}")\n\ngame.run(tick, speed=6)\n' },
  ]),
  proj('proj-app', 'My first app', 'Beginner', 'Build a small app with buttons and text boxes using `import ui`. `ui.run()` waits for clicks: each button runs a function.\n\n**Ideas to add:** a tip calculator, a times-table checker, a quiz with a score, a random team picker.', [
    { path: 'main.py', content: 'import ui\nimport random\n\nui.title("Magic 8 ball")\nquestion = ui.textbox("Ask a yes or no question")\nanswer = ui.label("", size=22, bold=True)\n\ndef shake():\n    if question.value.strip() == "":\n        answer.text = "Type a question first!"\n    else:\n        answer.text = random.choice(["Yes!", "No.", "Maybe...", "Ask again later"])\n\nui.button("Shake 🎱", shake)\nui.run()\n\n# TODO: add a counter that shows how many questions were asked\n' },
  ]),
);

const TYPES = [
  ['exercise', 'Exercises', null],
  ['debug', 'Fix the bug', 'debugging'],
  ['project', 'Project templates', 'templates'],
  ['robot', '🤖 VEX robotics', 'vex'],
];
const LEVELS = ['All levels', 'Beginner', 'Intermediate'];

/** The library page for a class (teachers). */
export function exerciseLibrary({ backend, page, classId, kind }) {
  const err = h('p', { class: 'error', role: 'alert', hidden: true });
  const type = h('select', { 'aria-label': 'Kind' }, TYPES.map(([v, label]) => h('option', { value: v }, label)));
  let features = {};
  const level = h('select', {}, LEVELS.map((l) => h('option', {}, l)));
  const topics = ['All topics', ...new Set(EXERCISES.filter((e) => !e.type).map((e) => e.topic))];
  const kit = h('select', { 'aria-label': 'Robot kit', hidden: true }, KITS.map(([v, l]) => h('option', { value: v }, l)));
  try {
    kit.value = localStorage.getItem('classcode_robot_kit') || 'V5';
  } catch {}
  if (kind && TYPES.some(([v]) => v === kind)) type.value = kind;
  const items = () =>
    type.value === 'robot'
      ? ROBOT_CHALLENGES(kit.value).map((c) => ({ ...c, type: 'robot', topic: 'VEX robotics', tests: [], instructions: `${c.instructions}\n\n**Practice field:** ${FIELDS.find(([v]) => v === c.field)[1]} (choose it above the field). Press **▶ Run** to test, then send it to the real robot with **⬇ Download for VEXcode**.` }))
      : EXERCISES;
  const topic = h('select', {}, topics.map((x) => h('option', {}, x)));
  const list = h('div', { class: 'grid ex-grid' });
  const added = new Set();
  const draw = () =>
    list.replaceChildren(
      ...items().filter((e) => (e.type || 'exercise') === type.value && (level.value === 'All levels' || e.level === level.value) && (type.value !== 'exercise' || topic.value === 'All topics' || e.topic === topic.value)).map((e) =>
        h(
          'div',
          { class: 'card ex' },
          h('div', { class: 'row spread' }, h('strong', {}, e.title), h('span', { class: `pill ${e.level === 'Beginner' ? 'on' : 'blue'}` }, e.level)),
          h('div', { class: 'muted small' }, e.files ? `${e.files.length} file${e.files.length === 1 ? '' : 's'}: ${e.files.map((f) => f.path).join(', ')}` : `${e.topic} · ${e.tests.length} automatic checks`),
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
                  const folder = e.title.replace(/[^A-Za-z0-9 ._-]+/g, '').trim().replace(/\s+/g, '-');
                  await backend.saveAssignment(
                    classId,
                    e.files
                      ? {
                          title: e.title,
                          kind: 'code',
                          instructions: `${e.instructions}\n\nPress **▶ Start** to get the starter files in the \`${folder}\` folder. Make it your own, then **⬆ Hand in**.`,
                          points: 20,
                          folder,
                          starter: e.files,
                          tests: [],
                          testFile: null,
                          rubric: [{ id: 'r1', text: 'It works', points: 8 }, { id: 'r2', text: 'Your own ideas and creativity', points: 8 }, { id: 'r3', text: 'Clear, tidy code', points: 4 }],
                        }
                      : {
                          title: e.title,
                          kind: 'code',
                          instructions: `${e.instructions}\n\nPress **▶ Start**, ${e.type === 'debug' ? 'fix the code' : 'write your code'} in \`main.py\`, press **✔ Run checks**, then **⬆ Hand in**.`,
                          points: 10,
                          folder,
                          starter: [{ path: 'main.py', content: e.starter }],
                          tests: e.tests,
                          testFile: 'main.py',
                          rubric: e.type === 'debug' ? [{ id: 'r1', text: 'Passes the checks', points: 7 }, { id: 'r2', text: 'Explains the bug (comment in the code)', points: 3 }] : [{ id: 'r1', text: 'Passes the checks', points: 7 }, { id: 'r2', text: 'Clear, tidy code', points: 3 }],
                        },
                  );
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
  kit.onchange = () => {
    try {
      localStorage.setItem('classcode_robot_kit', kit.value);
    } catch {}
    draw();
  };
  topic.hidden = type.value !== 'exercise';
  kit.hidden = type.value !== 'robot';
  type.onchange = () => {
    kit.hidden = type.value !== 'robot';
    topic.hidden = type.value !== 'exercise';
    draw();
  };
  // hide the kinds the school switched off
  backend
    .getRoster(classId)
    .then((r) => {
      features = r.class.features || {};
      for (const o of type.options) {
        const key = TYPES.find(([v]) => v === o.value)[2];
        o.hidden = o.disabled = !!key && features[key] === false;
      }
    })
    .catch(() => {});
  draw();
  return page(
    h('p', {}, h('a', { href: `#/class/${classId}` }, '← Back to the class')),
    h('div', { class: 'row spread' }, h('h2', {}, '📚 Exercise library'), h('div', { class: 'row' }, type, kit, level, topic)),
    h('p', { class: 'muted' }, 'Ready-made challenges with automatic checks, "fix the bug" puzzles, and starter projects. Adding one creates an assignment with a short rubric that you can edit before or after students start.'),
    err,
    list,
  );
}
