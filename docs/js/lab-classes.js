// 🧩 Classes lab: run a class in real Python, make objects from it step by step and see every
// object's attributes change in a table, plus a quiz on what a line prints.
import { h } from './assignments.js';
import { panel, labTabs, best, rand } from './labs.js';
import { evalPy } from './py-eval.js';
import { scopeTab, inheritTab } from './lab-pytabs.js';

const EXAMPLES = {
  'Pet': [`class Pet:
    def __init__(self, name, sound):
        self.name = name
        self.sound = sound
        self.happy = 5

    def speak(self):
        return self.name + ' says ' + self.sound

    def feed(self):
        self.happy = self.happy + 1`, ["cat = Pet('Milo', 'meow')", "dog = Pet('Rex', 'woof')", 'cat.speak()', 'cat.feed()', 'cat.feed()', 'dog.happy', 'cat.happy', "dog.name = 'Max'", 'dog.speak()']],
  'Bank account': [`class Account:
    def __init__(self, owner):
        self.owner = owner
        self.balance = 0

    def deposit(self, amount):
        self.balance += amount

    def withdraw(self, amount):
        if amount > self.balance:
            return 'Not enough money'
        self.balance -= amount
        return 'Done'`, ["a = Account('Ploy')", 'a.deposit(50)', 'a.withdraw(80)', 'a.withdraw(20)', 'a.balance', "b = Account('Sam')", 'b.balance']],
  'Inheritance': [`class Shape:
    def __init__(self, name):
        self.name = name

    def describe(self):
        return 'I am a ' + self.name

class Square(Shape):
    def __init__(self, side):
        super().__init__('square')
        self.side = side

    def area(self):
        return self.side * self.side`, ['s = Square(4)', 's.describe()', 's.area()', 'isinstance(s, Shape)', "t = Shape('triangle')", 't.area()']],
};

function objectsTab() {
  let ex = 'Pet';
  const code = h('textarea', { class: 'mono', rows: 12, spellcheck: false, 'aria-label': 'The class' });
  const stepsBox = h('textarea', { class: 'mono', rows: 6, spellcheck: false, 'aria-label': 'Lines to run, one per line' });
  const out = h('div', { 'aria-live': 'polite' });
  let res = [];
  let at = 0;
  const show = () => {
    const steps = stepsBox.value.split('\n').filter((s) => s.trim());
    const r = res[at - 1];
    const objs = r && r.after ? JSON.parse(r.after) : {};
    out.replaceChildren(
      h('div', { class: 'row' }, h('button', { class: 'btn small', type: 'button', disabled: at <= 1, onclick: () => ((at -= 1), show()) }, '◀'), h('span', { class: 'small' }, `Line ${at} of ${steps.length}`), h('button', { class: 'btn small', type: 'button', disabled: at >= steps.length, onclick: () => ((at += 1), show()) }, '▶')),
      h('div', { class: 'ex-code mono' }, steps.map((s, i) => h('div', { class: `ex-line${i < at ? ' ran' : ''}` }, h('span', { class: 'ex-no' }, String(i + 1)), s, i === at - 1 && r ? h('span', { class: r.error ? 'error' : 'muted' }, `   → ${r.error || (r.repr && r.repr !== 'None' ? r.repr : r.printed || 'ok')}`) : ''))),
      h('h4', {}, 'Objects and their attributes'),
      Object.keys(objs).length ? h('div', { class: 'row cl-objs' }, Object.entries(objs).map(([name, attrs]) => h('div', { class: 'card cl-obj' }, h('b', { class: 'mono' }, name), h('table', { class: 'grid-table small' }, Object.entries(attrs).map(([k, v]) => h('tr', {}, h('td', { class: 'mono' }, `.${k}`), h('td', { class: 'mono' }, v))))))) : h('p', { class: 'muted small' }, 'No objects yet.'),
    );
  };
  const run = async () => {
    out.replaceChildren(h('p', { class: 'muted small' }, 'Running Python…'));
    const steps = stepsBox.value.split('\n').filter((s) => s.trim());
    const watch = "__import__('json').dumps({_k: {_a: repr(_b) for _a, _b in vars(_v).items()} for _k, _v in list(globals().items()) if not _k.startswith('_') and not isinstance(_v, type) and any(isinstance(_v, _c) for _c in list(globals().values()) if isinstance(_c, type))})";
    try {
      res = await evalPy(code.value, steps, watch, true);
      at = 1;
      show();
    } catch (e) {
      out.replaceChildren(h('p', { class: 'error' }, e.message));
    }
  };
  const pick = (k) => {
    ex = k;
    [code.value, stepsBox.value] = [EXAMPLES[k][0], EXAMPLES[k][1].join('\n')];
    run();
  };
  pick(ex);
  return panel('🧩 Objects made from a class',
    h('p', { class: 'small muted' }, 'A class is a plan; each object made from it has its own attributes. __init__ runs when an object is made, and self means "this object". Step through the lines with ▶ and watch the objects change. Edit the class or the lines, then run again.'),
    h('div', { class: 'row git-chips' }, Object.keys(EXAMPLES).map((k) => h('button', { type: 'button', class: 'chip', onclick: () => pick(k) }, k))),
    code, h('label', { class: 'small' }, 'Lines to run, one per line'), stepsBox,
    h('button', { class: 'btn small', type: 'button', onclick: run }, '▶ Run'), out);
}

export const CLASS_QUIZ = [
  ["class Dog:\n    def __init__(self, name):\n        self.name = name\nd = Dog('Rex')\nprint(d.name)", 'Rex'],
  ["class Counter:\n    def __init__(self):\n        self.n = 0\n    def add(self):\n        self.n += 1\nc = Counter()\nc.add()\nc.add()\nprint(c.n)", '2'],
  ["class Box:\n    def __init__(self, size):\n        self.size = size\na = Box(3)\nb = Box(5)\na.size = 10\nprint(b.size)", '5'],
  ["class Cat:\n    legs = 4\n    def __init__(self, name):\n        self.name = name\nprint(Cat('Milo').legs)", '4'],
  ["class A:\n    def hi(self):\n        return 'A'\nclass B(A):\n    pass\nprint(B().hi())", 'A'],
  ["class A:\n    def hi(self):\n        return 'A'\nclass B(A):\n    def hi(self):\n        return 'B'\nprint(B().hi())", 'B'],
  ["class P:\n    def __init__(self, x):\n        self.x = x\n    def double(self):\n        return self.x * 2\nprint(P(4).double())", '8'],
  ["class P:\n    def __init__(self, x):\n        self.x = x\np = P(1)\nq = p\nq.x = 9\nprint(p.x)", '9'],
];

function quizTab() {
  let score = 0;
  let q;
  const box = h('div', {});
  const next = () => {
    q = CLASS_QUIZ[rand(0, CLASS_QUIZ.length - 1)];
    const input = h('input', { class: 'mono', 'aria-label': 'What it prints' });
    const fb = h('p', { 'aria-live': 'polite' });
    const check = () => {
      const ok = input.value.trim().replace(/^['"]|['"]$/g, '') === q[1];
      if (ok) score++;
      best('classes', score);
      fb.className = ok ? 'ok-line' : 'error';
      fb.textContent = ok ? `Right! Score: ${score}` : `It prints ${q[1]}. Score: ${score}`;
    };
    input.onkeydown = (e) => e.key === 'Enter' && check();
    box.replaceChildren(h('pre', { class: 'output' }, q[0]), h('div', { class: 'row' }, h('label', { class: 'small' }, 'It prints: ', input), h('button', { class: 'btn small', type: 'button', onclick: check }, 'Check'), h('button', { class: 'btn small', type: 'button', onclick: next }, 'Next')), fb);
  };
  next();
  return panel('🤔 What does it print?', box);
}

export function lab() {
  return labTabs([
    ['🧩 Objects', objectsTab],
    ['🤔 Quiz', quizTab],
    ['🧮 Functions and scope', scopeTab],
    ['🌳 Inheritance', inheritTab],
  ]);
}
