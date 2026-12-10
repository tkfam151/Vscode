// 🔣 Regex tester: type a pattern and some text, see every match highlighted (with its groups),
// a plain-English explanation of each part of the pattern, and challenges checked on test strings.
import { h } from './assignments.js';
import { panel, best } from './labs.js';

const PARTS = [
  [/^\\d/, 'a digit 0–9'], [/^\\D/, 'anything but a digit'], [/^\\w/, 'a letter, digit or _'], [/^\\W/, 'anything but a letter, digit or _'],
  [/^\\s/, 'a space, tab or new line'], [/^\\S/, 'anything but a space'], [/^\\b/, 'the edge of a word'], [/^\\./, 'a real full stop'], [/^\\(.)/, 'the character $1'],
  [/^\[\^([^\]]*)\]/, 'one character that is NOT one of: $1'], [/^\[([^\]]*)\]/, 'one character from: $1'],
  [/^\(\?:/, 'start a group (not captured)'], [/^\(/, 'start group'], [/^\)/, 'end of group'], [/^\|/, 'OR'],
  [/^\^/, 'the start of the text (or line)'], [/^\$/, 'the end of the text (or line)'], [/^\./, 'any one character'],
  [/^\{(\d+)\}/, 'exactly $1 times'], [/^\{(\d+),\}/, '$1 or more times'], [/^\{(\d+),(\d+)\}/, 'between $1 and $2 times'],
  [/^\*\?/, '0 or more times (as few as possible)'], [/^\+\?/, '1 or more times (as few as possible)'], [/^\*/, '0 or more times'], [/^\+/, '1 or more times'], [/^\?/, 'optional (0 or 1 time)'],
  [/^[^\\[\](){}|^$.*+?]/, 'the letter “$&”'],
];

/** Splits a pattern into [part, meaning] pairs. */
export function explain(src) {
  const out = [];
  let s = src;
  while (s) {
    const hit = PARTS.map(([re, text]) => [re.exec(s), text]).find(([m]) => m);
    if (!hit) {
      out.push([s[0], '?']);
      s = s.slice(1);
      continue;
    }
    const [m, text] = hit;
    out.push([m[0], text.replace('$&', m[0]).replace(/\$(\d)/g, (_, i) => m[i] ?? '')]);
    s = s.slice(m[0].length);
  }
  return out;
}

export const CHALLENGES = [
  ['Match a 4-digit year', ['2024', '1999', 'in 2031 we'], ['24', 'abcd', '12a4'], '\\d{4}'],
  ['Match words that start with a capital letter', ['Bangkok', 'Python', 'Ana'], ['python', 'bANGKOK', '123'], '\\b[A-Z][a-z]*'],
  ['Match a Thai mobile number like 081-234-5678', ['081-234-5678', '092-111-0000'], ['81-234-5678', '081 234 5678', '0812345678'], '0\\d{2}-\\d{3}-\\d{4}'],
  ['Match an email address', ['ana@school.ac.th', 'bo.chan@mail.com'], ['ana@', '@mail.com', 'ana school.com'], '[\\w.]+@\\w+(\\.\\w+)+'],
  ['Match a Python variable name (letters, digits, _; not starting with a digit)', ['score', 'total_2', '_x'], ['2fast', 'my-var', ''], '^[A-Za-z_]\\w*$'],
  ['Match a hex colour like #ff8800 or #F80', ['#ff8800', '#F80', '#000000'], ['ff8800', '#ggg', '#12345'], '^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$'],
];

export function lab() {
  const pat = h('input', { class: 'mono', value: '\\b\\w+@\\w+\\.\\w+', 'aria-label': 'Pattern', spellcheck: 'false', autocapitalize: 'off' });
  const flags = { g: true, i: false, m: false };
  const text = h('textarea', { rows: 5, class: 'mono', 'aria-label': 'Test text', spellcheck: 'false' }, 'Email ana@school.com or bo@mail.org.\nPhone 081-234-5678 before 2025.');
  const view = h('div', { class: 'rx-view mono' });
  const parts = h('div', { class: 'rx-parts' });
  const groups = h('div', { class: 'small' });
  const err = h('p', { class: 'error small', hidden: true });
  const draw = () => {
    err.hidden = true;
    parts.replaceChildren(...explain(pat.value).map(([p, t]) => h('div', { class: 'rx-part' }, h('code', {}, p), ' ', h('span', { class: 'small' }, t))));
    let re;
    try {
      re = new RegExp(pat.value, 'g' + (flags.i ? 'i' : '') + (flags.m ? 'm' : ''));
    } catch (e) {
      err.textContent = e.message;
      err.hidden = false;
      view.replaceChildren(text.value);
      return;
    }
    const s = text.value;
    const out = [];
    const found = [];
    let at = 0;
    if (pat.value)
      for (const m of s.matchAll(re)) {
        if (!flags.g && found.length) break;
        if (m[0] === '') continue;
        out.push(s.slice(at, m.index), h('mark', { class: `rx-m rx-${found.length % 2}` }, m[0]));
        found.push(m);
        at = m.index + m[0].length;
      }
    out.push(s.slice(at));
    view.replaceChildren(...out);
    groups.replaceChildren(h('b', {}, `${found.length} match${found.length === 1 ? '' : 'es'}`), ...found.slice(0, 20).map((m, i) => h('div', {}, `${i + 1}. “${m[0]}”`, m.length > 1 ? h('span', { class: 'muted' }, `  groups: ${m.slice(1).map((g) => (g == null ? '–' : `“${g}”`)).join(', ')}`) : '')));
  };
  pat.oninput = draw;
  text.oninput = draw;
  const flagBox = (k, label) => h('label', { class: 'small inline' }, h('input', { type: 'checkbox', checked: flags[k], onchange: (e) => ((flags[k] = e.target.checked), draw()) }), ` ${label}`);

  // 🎯 challenges
  let ci = 0;
  const done = new Set();
  const cbox = h('div', {});
  const showC = () => {
    const [title, yes, no, answer] = CHALLENGES[ci];
    const p = h('input', { class: 'mono', placeholder: 'Your pattern', 'aria-label': 'Your pattern', spellcheck: 'false', autocapitalize: 'off' });
    const res = h('div', { class: 'rx-tests small' });
    const check = () => {
      let re;
      try {
        re = new RegExp(p.value);
      } catch (e) {
        return res.replaceChildren(h('span', { class: 'error' }, e.message));
      }
      const rows = [...yes.map((t) => [t, true]), ...no.map((t) => [t, false])].map(([t, want]) => [t, want, !!p.value && re.test(t) === want]);
      res.replaceChildren(...rows.map(([t, want, ok]) => h('div', {}, ok ? '✅ ' : '❌ ', h('code', {}, t || '(empty)'), h('span', { class: 'muted' }, want ? ' should match' : ' should not match'))));
      if (rows.every((r) => r[2])) done.add(ci), best('regex', done.size), res.prepend(h('p', { class: 'ok-line' }, `✓ Solved! ${done.size} of ${CHALLENGES.length}.`));
    };
    p.oninput = check;
    cbox.replaceChildren(
      h('div', { class: 'row' }, CHALLENGES.map((_, j) => h('button', { type: 'button', class: `chip${j === ci ? ' on' : ''}`, onclick: () => ((ci = j), showC()) }, `${done.has(j) ? '✓' : ''}${j + 1}`))),
      h('div', { class: 'lg-challenge' }, h('b', {}, `🎯 ${ci + 1}. `), title),
      p,
      res,
      h('details', { class: 'small' }, h('summary', {}, 'Show one answer'), h('code', {}, answer)),
    );
    check();
  };
  showC();
  draw();
  return h(
    'div',
    {},
    panel('🔣 Regex tester', h('div', { class: 'row rx-row' }, h('span', { class: 'mono' }, '/'), pat, h('span', { class: 'mono' }, '/'), flagBox('g', 'all matches'), flagBox('i', 'ignore case'), flagBox('m', '^ $ per line')), err, text, view, groups, h('details', { class: 'small', open: true }, h('summary', {}, 'What the pattern means'), parts)),
    panel('🎯 Challenges', cbox),
  );
}
