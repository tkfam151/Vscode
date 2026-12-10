// 🤖 Chatbot builder: a rule-based chatbot (no AI). Each rule has keywords or a pattern with *
// and some replies; the first rule that matches answers. A pattern can remember what * matched
// (e.g. "my name is *" → name). Test it in a chat, see which rule fired, then get the same bot as
// Python. Kept on this device.
import { h } from './assignments.js';
import { panel } from './labs.js';

const KEY = 'classcode_chatbot';
export const clean = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N}\s']/gu, ' ').replace(/\s+/g, ' ').trim();
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const TEMPLATES = {
  'Greeter': { name: 'Greety', fallback: ["Sorry, I don't understand. Try saying hello!", 'Hmm, tell me more?'], rules: [
    { match: 'my name is *', save: 'name', replies: ['Nice to meet you, {name}!'] },
    { match: 'hello, hi, hey', replies: ['Hello {name}!', 'Hi there!'] },
    { match: 'how are you', replies: ["I'm a program, so I'm always fine. How are you?"] },
    { match: 'bye, goodbye, see you', replies: ['Bye {name}!', 'See you soon!'] },
  ] },
  'School helper': { name: 'SchoolBot', fallback: ['I can help with lunch, the library and homework. Ask me about one of those.'], rules: [
    { match: 'lunch, canteen, food', replies: ['Lunch is from 12:00 to 12:45 in the canteen.'] },
    { match: 'library, books', replies: ['The library is open 7:30 to 16:30. Return books within 2 weeks.'] },
    { match: 'homework, assignment, due', replies: ['Check the To-do list in ClassCode for what is due.'] },
    { match: 'thank', replies: ["You're welcome!"] },
  ] },
  'Python helper': { name: 'PyPal', fallback: ['Ask me about print, input, if, loops or lists.'], rules: [
    { match: 'print', replies: ['print("Hello") shows text on the screen.'] },
    { match: 'input', replies: ['name = input("Name? ") asks the user and stores what they type as text.'] },
    { match: 'if, else, elif', replies: ['if x > 5:\n    print("big")\nelse:\n    print("small")'] },
    { match: 'loop, for, while, repeat', replies: ['for i in range(5): repeats 5 times. while x < 10: repeats while the condition is True.'] },
    { match: 'list, array', replies: ['nums = [3, 1, 2]; nums.append(4) adds to the end; len(nums) counts them.'] },
  ] },
};

const isPattern = (m) => m.includes('*');
const keywords = (m) => m.split(',').map(clean).filter(Boolean);

/** The first rule that matches: { i, rule, star } or null. */
export function findRule(bot, text) {
  const t = ` ${clean(text)} `;
  for (const [i, rule] of bot.rules.entries()) {
    if (isPattern(rule.match)) {
      const re = new RegExp(clean(rule.match.replace(/\*/g, ' STARHERE ')).split(' ').map((w) => (w === 'starhere' ? '(.+?)' : esc(w))).join(' ').replace(/ \(\.\+\?\)$/, ' (.+)'));
      const m = re.exec(t.trim());
      if (m) return { i, rule, star: (m[1] || '').trim() };
    } else if (keywords(rule.match).some((k) => t.includes(` ${k} `) || (k.length > 3 && t.includes(k)))) return { i, rule, star: '' };
  }
  return null;
}

/** The bot's answer to `text`, changing `memory` when a rule saves what * matched. */
export function reply(bot, text, memory, pick = (a) => a[Math.floor(Math.random() * a.length)]) {
  const f = findRule(bot, text);
  if (f?.rule.save && f.star) memory[f.rule.save] = f.star.replace(/\b\w/g, (c) => c.toUpperCase());
  const list = (f ? f.rule.replies : bot.fallback).filter(Boolean);
  const raw = list.length ? pick(list) : '…';
  return { rule: f ? f.i : -1, text: raw.replace(/\{\*\}/g, f?.star || '').replace(/\{(\w+)\}/g, (_, k) => memory[k] ?? (k === 'name' ? 'friend' : '')).replace(/\s+([!?.,])/g, '$1') };
}

/** The same bot as a Python program. */
export function pythonCode(bot) {
  const py = (s) => JSON.stringify(String(s));
  const rules = bot.rules.map((r) => `    {"match": ${py(r.match)}, "save": ${r.save ? py(r.save) : 'None'}, "replies": [${r.replies.map(py).join(', ')}]},`).join('\n');
  return `# ${bot.name}: a rule-based chatbot made in ClassCode
import random
import re

RULES = [
${rules}
]
FALLBACK = [${bot.fallback.map(py).join(', ')}]
memory = {"name": "friend"}

def clean(text):
    return " ".join(re.sub(r"[^\\w\\s']", " ", text.lower()).split())

def find_rule(text):
    t = " " + clean(text) + " "
    for rule in RULES:
        if "*" in rule["match"]:
            words = clean(rule["match"].replace("*", " STARHERE ")).split()
            pattern = " ".join("(.+)" if w == "starhere" else re.escape(w) for w in words)
            m = re.search(pattern, t.strip())
            if m:
                return rule, m.group(1).strip() if m.groups() else ""
        else:
            for k in rule["match"].split(","):
                k = clean(k)
                if k and (" " + k + " " in t or (len(k) > 3 and k in t)):
                    return rule, ""
    return None, ""

def answer(text):
    rule, star = find_rule(text)
    if rule and rule["save"] and star:
        memory[rule["save"]] = star.title()
    reply = random.choice(rule["replies"] if rule else FALLBACK)
    reply = reply.replace("{*}", star)
    for key, value in memory.items():
        reply = reply.replace("{" + key + "}", value)
    return reply

print("${bot.name.replace(/"/g, '')}: Hi! Type bye to stop.")
while True:
    said = input("You: ")
    print("${bot.name.replace(/"/g, '')}:", answer(said))
    if clean(said) in ("bye", "goodbye", "quit"):
        break
`;
}

export function lab() {
  let bot;
  try {
    bot = JSON.parse(localStorage.getItem(KEY) || 'null');
  } catch {}
  if (!bot?.rules) bot = structuredClone(TEMPLATES.Greeter);
  let memory = {};
  const keep = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(bot));
    } catch {}
  };
  const rulesBox = h('div', { class: 'cb-rules' });
  const log = h('div', { class: 'cb-log', 'aria-live': 'polite' });
  const say = h('input', { placeholder: 'Say something to your bot…', 'aria-label': 'Message', maxlength: 200 });
  const nameIn = h('input', { value: bot.name, maxlength: 30, 'aria-label': 'Bot name', oninput: () => ((bot.name = nameIn.value || 'Bot'), keep()) });
  const fb = h('textarea', { rows: 2, value: bot.fallback.join('\n'), 'aria-label': 'Fallback replies', oninput: () => ((bot.fallback = fb.value.split('\n').filter((x) => x.trim())), keep()) });
  const code = h('pre', { class: 'output small cb-code', hidden: true });

  const drawRules = (lit = -1) => {
    rulesBox.replaceChildren(
      ...bot.rules.map((r, i) => {
        const match = h('input', { value: r.match, class: 'mono', 'aria-label': `Rule ${i + 1} keywords or pattern`, placeholder: 'hello, hi  — or —  my name is *', oninput: () => ((r.match = match.value), keep()) });
        const save = h('input', { value: r.save || '', class: 'mono cb-save', 'aria-label': `Rule ${i + 1} save * as`, placeholder: 'save * as', maxlength: 20, oninput: () => ((r.save = save.value.replace(/\W/g, '')), keep()) });
        const replies = h('textarea', { rows: Math.min(4, Math.max(1, r.replies.length)), value: r.replies.join('\n'), 'aria-label': `Rule ${i + 1} replies`, oninput: () => ((r.replies = replies.value.split('\n').filter((x) => x.trim())), keep()) });
        const move = (d) => () => {
          const j = i + d;
          if (j < 0 || j >= bot.rules.length) return;
          [bot.rules[i], bot.rules[j]] = [bot.rules[j], bot.rules[i]];
          keep();
          drawRules();
        };
        return h(
          'div',
          { class: `cb-rule${i === lit ? ' lit' : ''}` },
          h('span', { class: 'cb-n' }, String(i + 1)),
          h('div', { class: 'cb-if' }, h('span', { class: 'small muted' }, 'If they say'), match, isPattern(r.match) || r.save ? save : ''),
          h('div', { class: 'cb-then' }, h('span', { class: 'small muted' }, 'Reply (one per line, picked at random)'), replies),
          h('span', { class: 'cb-tools' }, h('button', { type: 'button', class: 'icon', title: 'Move up', onclick: move(-1) }, '↑'), h('button', { type: 'button', class: 'icon', title: 'Move down', onclick: move(1) }, '↓'), h('button', { type: 'button', class: 'icon', title: 'Delete rule', onclick: () => (bot.rules.splice(i, 1), keep(), drawRules()) }, '✕')),
        );
      }),
    );
  };
  const line = (who, text, note) => {
    log.append(h('div', { class: `cb-msg ${who}` }, h('span', {}, text), note ? h('span', { class: 'cb-why' }, note) : ''));
    log.scrollTop = log.scrollHeight;
  };
  const send = () => {
    const t = say.value.trim();
    if (!t) return;
    say.value = '';
    line('you', t);
    const r = reply(bot, t, memory);
    line('bot', r.text, r.rule >= 0 ? `rule ${r.rule + 1}` : 'no rule matched: fallback');
    drawRules(r.rule);
  };
  say.onkeydown = (e) => e.key === 'Enter' && send();
  drawRules();

  const tpl = h('select', { 'aria-label': 'Start from a template', onchange: () => {
    if (!tpl.value) return;
    if (!confirm(`Replace your bot with the "${tpl.value}" template?`)) return void (tpl.value = '');
    bot = structuredClone(TEMPLATES[tpl.value]);
    nameIn.value = bot.name;
    fb.value = bot.fallback.join('\n');
    tpl.value = '';
    memory = {};
    log.replaceChildren();
    keep();
    drawRules();
  } }, h('option', { value: '' }, 'Start from…'), Object.keys(TEMPLATES).map((k) => h('option', { value: k }, k)));

  return h(
    'div',
    {},
    panel(
      '🤖 Chatbot builder',
      h('p', { class: 'small muted' }, 'No AI here: your bot only knows your rules. It checks them from the top and the first match answers, so put specific rules above general ones. Use * in a pattern to catch words (my name is *), save them, and use {name} or {*} in a reply.'),
      h('div', { class: 'row' }, h('label', { class: 'small' }, 'Name ', nameIn), tpl, h('button', { type: 'button', class: 'btn small', onclick: () => (bot.rules.push({ match: '', replies: [''] }), keep(), drawRules()) }, '＋ Rule'), h('button', { type: 'button', class: 'btn small', onclick: () => ((code.hidden = !code.hidden), (code.textContent = pythonCode(bot))) }, '🐍 Python'), h('button', { type: 'button', class: 'btn small', onclick: () => {
        const a = h('a', { href: URL.createObjectURL(new Blob([pythonCode(bot)], { type: 'text/x-python' })), download: `${bot.name.replace(/\W+/g, '_') || 'chatbot'}.py` });
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      } }, '⬇ .py')),
      code,
      h('div', { class: 'cb-wrap' },
        h('div', { class: 'cb-left' }, rulesBox, h('label', { class: 'small' }, 'If nothing matches, reply (one per line)', fb)),
        h('div', { class: 'cb-chat' }, log, h('div', { class: 'row' }, say, h('button', { type: 'button', class: 'btn primary small', onclick: send }, 'Send'), h('button', { type: 'button', class: 'btn small', title: 'Clear the chat and what the bot remembers', onclick: () => ((memory = {}), log.replaceChildren(), drawRules()) }, '↺')))),
    ),
  );
}
