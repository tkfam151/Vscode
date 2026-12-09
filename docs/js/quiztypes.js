// More kinds of quiz question, for every subject: fill in the blank, matching, put in
// order, label a picture and a number answer (maths). For each: the teacher's editor,
// what the student answers with, and the review the teacher marks from.

import { h } from './assignments.js';
import { scoreQuestion, toNumber } from './quizscore.js';

export const NEW_TYPES = [
  ['blanks', 'Fill in the blanks'],
  ['match', 'Matching'],
  ['order', 'Put in order'],
  ['label', 'Label a picture'],
  ['number', 'Number answer (maths)'],
];
export const isNewType = (t) => NEW_TYPES.some(([k]) => k === t);

// the same shuffle for one student and question
function seeded(list, seed) {
  let x = 0;
  for (const c of String(seed)) x = (x * 31 + c.charCodeAt(0)) >>> 0;
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    x = (x * 1103515245 + 12345) >>> 0;
    const j = x % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
const splitAlts = (s) => String(s || '').split('|').map((x) => x.trim()).filter(Boolean);
const BLANK = '___';

/** A new question of this type starts like this. */
export function initQuestion(q, key) {
  delete key[q.id];
  q.options = [];
  delete q.right;
  delete q.passage;
  delete q.image;
  delete q.pins;
  if (q.type === 'match') {
    q.pairs = [['', ''], ['', '']];
  } else if (q.type === 'order') q.items = ['', '', ''];
  else if (q.type === 'blanks') q.source = '';
}

/** Turns the editor's working fields into what is saved (and the key). Throws on a problem. */
export function finishQuestion(q, key, n) {
  const where = `Question ${n}`;
  if (q.type === 'blanks') {
    const src = q.source ?? rebuildSource(q, key);
    const found = [...src.matchAll(/\[([^\]]+)\]/g)].map((m) => splitAlts(m[1]));
    if (!found.length || found.some((a) => !a.length)) throw new Error(`${where}: put each answer in [square brackets], e.g. "The capital of Thailand is [Bangkok]."`);
    q.passage = src.replace(/\[([^\]]+)\]/g, BLANK);
    key[q.id] = found;
  } else if (q.type === 'match') {
    const pairs = (q.pairs ?? (q.options || []).map((l, i) => [l, key[q.id]?.[i] || ''])).filter(([l, r]) => l.trim() || r.trim());
    if (pairs.length < 2 || pairs.some(([l, r]) => !l.trim() || !r.trim())) throw new Error(`${where}: fill in at least two complete pairs`);
    q.options = pairs.map(([l]) => l.trim());
    key[q.id] = pairs.map(([, r]) => r.trim());
    q.right = [...new Set(key[q.id])].sort((x, y) => x.localeCompare(y));
  } else if (q.type === 'order') {
    const items = (q.items ?? key[q.id] ?? []).map((x) => x.trim()).filter(Boolean);
    if (items.length < 2) throw new Error(`${where}: add at least two items, in the right order`);
    key[q.id] = items;
    q.options = [...items].sort((x, y) => x.localeCompare(y));
  } else if (q.type === 'label') {
    if (!q.image) throw new Error(`${where}: add a picture`);
    const k = key[q.id] || [];
    if (!q.pins?.length || q.pins.some((p, i) => !splitAlts(k[i]?.join?.('|') ?? k[i]).length)) throw new Error(`${where}: click the picture to add labels, and type the answer for each`);
  } else if (q.type === 'number') {
    const k = key[q.id] || {};
    if (!Number.isFinite(Number(k.value)) || k.value === '' || k.value == null) throw new Error(`${where}: type the right answer as a number`);
    key[q.id] = { value: Number(k.value), tol: Math.abs(Number(k.tol) || 0) };
  }
  delete q.source;
  delete q.pairs;
  delete q.items;
}
const rebuildSource = (q, key) => {
  let i = 0;
  return String(q.passage || '').replace(/___/g, () => `[${(key[q.id]?.[i++] || []).join('|')}]`);
};

/** Shrinks a picture so the quiz stays small. */
async function smallPicture(file, max = 900) {
  const url = await new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(file);
  });
  const img = await new Promise((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => rej(new Error('That picture could not be opened'));
    i.src = url;
  });
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.8);
}

// ------------------------------------------------------------------ editor --

/** The teacher's editor for one question of a new type. */
export function editQuestion(q, key) {
  if (q.type === 'blanks') {
    q.source ??= rebuildSource(q, key);
    return h(
      'label',
      {},
      'The text, with each answer in [square brackets]. Several right answers: [colour|color]',
      h('textarea', { rows: 3, value: q.source, placeholder: 'Water boils at [100] degrees Celsius and freezes at [0].', oninput: (e) => (q.source = e.target.value) }),
    );
  }
  if (q.type === 'match') {
    q.pairs ??= (q.options || []).map((l, i) => [l, key[q.id]?.[i] || '']);
    const box = h('div', {});
    const draw = () =>
      box.replaceChildren(
        h('p', { class: 'muted small' }, 'Pairs that go together. Students see the right-hand side mixed up and match each one.'),
        ...q.pairs.map((p, i) =>
          h(
            'div',
            { class: 'row' },
            h('input', { value: p[0], placeholder: 'e.g. Dog', 'aria-label': `Left ${i + 1}`, oninput: (e) => (p[0] = e.target.value) }),
            '↔',
            h('input', { value: p[1], placeholder: 'e.g. สุนัข', 'aria-label': `Right ${i + 1}`, oninput: (e) => (p[1] = e.target.value) }),
            h('button', { type: 'button', class: 'icon', title: 'Remove pair', onclick: () => (q.pairs.splice(i, 1), draw()) }, '✕'),
          ),
        ),
        q.pairs.length < 12 ? h('button', { type: 'button', class: 'btn small', onclick: () => (q.pairs.push(['', '']), draw()) }, '＋ Pair') : '',
      );
    draw();
    return box;
  }
  if (q.type === 'order') {
    q.items ??= [...(key[q.id] || [])];
    const box = h('div', {});
    const draw = () =>
      box.replaceChildren(
        h('p', { class: 'muted small' }, 'Type the items in the RIGHT order. Students get them mixed up.'),
        ...q.items.map((t, i) =>
          h(
            'div',
            { class: 'row' },
            h('span', { class: 'muted' }, `${i + 1}.`),
            h('input', { value: t, class: 'grow', 'aria-label': `Item ${i + 1}`, oninput: (e) => (q.items[i] = e.target.value) }),
            h('button', { type: 'button', class: 'icon', title: 'Remove', onclick: () => (q.items.splice(i, 1), draw()) }, '✕'),
          ),
        ),
        q.items.length < 12 ? h('button', { type: 'button', class: 'btn small', onclick: () => (q.items.push(''), draw()) }, '＋ Item') : '',
      );
    draw();
    return box;
  }
  if (q.type === 'label') {
    q.pins ||= [];
    key[q.id] ||= [];
    const box = h('div', {});
    const file = h('input', { type: 'file', accept: 'image/*', hidden: true });
    file.onchange = async () => {
      if (!file.files[0]) return;
      try {
        q.image = await smallPicture(file.files[0]);
        draw();
      } catch (e) {
        alert(e.message);
      }
    };
    const draw = () => {
      const pic = q.image
        ? h(
            'div',
            { class: 'label-pic', title: 'Click to add a label here' },
            h('img', { src: q.image, alt: '', draggable: 'false' }),
            ...q.pins.map((p, i) => h('span', { class: 'pin', style: `left:${p.x}%;top:${p.y}%` }, String(i + 1))),
          )
        : '';
      if (pic)
        pic.onclick = (ev) => {
          if (q.pins.length >= 12) return;
          const r = pic.getBoundingClientRect();
          q.pins.push({ x: Math.round(((ev.clientX - r.left) / r.width) * 1000) / 10, y: Math.round(((ev.clientY - r.top) / r.height) * 1000) / 10 });
          key[q.id].push([]);
          draw();
        };
      box.replaceChildren(
        h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn small', onclick: () => file.click() }, q.image ? '🖼 Change picture' : '🖼 Add a picture'), file, q.image ? h('span', { class: 'muted small' }, 'Click the picture to add a numbered label.') : ''),
        pic,
        ...q.pins.map((p, i) =>
          h(
            'div',
            { class: 'row' },
            h('strong', {}, `${i + 1}.`),
            h('input', { value: (key[q.id][i] || []).join('|'), placeholder: 'The answer (several: heart|Heart muscle)', class: 'grow', 'aria-label': `Label ${i + 1}`, oninput: (e) => (key[q.id][i] = splitAlts(e.target.value)) }),
            h('button', { type: 'button', class: 'icon', title: 'Remove label', onclick: () => (q.pins.splice(i, 1), key[q.id].splice(i, 1), draw()) }, '✕'),
          ),
        ),
      );
    };
    draw();
    return box;
  }
  if (q.type === 'number') {
    key[q.id] ||= { value: '', tol: 0 };
    const k = key[q.id];
    return h(
      'div',
      { class: 'row' },
      h('label', { class: 'inline' }, 'Right answer ', h('input', { type: 'number', step: 'any', value: k.value ?? '', 'aria-label': 'Right answer', oninput: (e) => (k.value = e.target.value) })),
      h('label', { class: 'inline' }, ' ± ', h('input', { type: 'number', step: 'any', min: 0, value: k.tol || '', class: 'pts', placeholder: '0', 'aria-label': 'Allowed difference', oninput: (e) => (k.tol = e.target.value) })),
      h('span', { class: 'muted small' }, 'Students may type a decimal or a fraction like 3/4.'),
    );
  }
  return '';
}

// ----------------------------------------------------------------- student --

/** The student's answer box. onChange(value) whenever it changes. */
export function answerInput(q, value, onChange, locked, seed) {
  if (q.type === 'blanks') {
    const parts = String(q.passage || '').split(BLANK);
    const vals = Array.isArray(value) ? [...value] : [];
    return h(
      'p',
      { class: 'blanks' },
      ...parts.flatMap((t, i) =>
        i < parts.length - 1
          ? [t, h('input', { class: 'blank', value: vals[i] || '', disabled: locked, 'aria-label': `Blank ${i + 1}`, size: 10, oninput: (e) => ((vals[i] = e.target.value), onChange([...vals])) })]
          : [t],
      ),
    );
  }
  if (q.type === 'match') {
    const vals = Array.isArray(value) ? [...value] : [];
    const right = seeded(q.right || [], `${seed}:r`);
    return h(
      'div',
      { class: 'match' },
      ...q.options.map((l, i) =>
        h(
          'div',
          { class: 'row' },
          h('span', { class: 'match-left' }, l),
          '→',
          h('select', { disabled: locked, 'aria-label': `Match for ${l}`, onchange: (e) => ((vals[i] = e.target.value), onChange([...vals])) }, h('option', { value: '' }, 'Choose…'), ...right.map((r) => h('option', { value: r, selected: vals[i] === r }, r))),
        ),
      ),
    );
  }
  if (q.type === 'order') {
    let list = Array.isArray(value) && value.length ? [...value] : seeded(q.options || [], `${seed}:o`);
    const box = h('ol', { class: 'order-list' });
    const draw = () =>
      box.replaceChildren(
        ...list.map((t, i) =>
          h(
            'li',
            {},
            h('span', { class: 'grow' }, t),
            !locked && h('button', { type: 'button', class: 'icon', title: 'Move up', 'aria-label': `Move ${t} up`, disabled: i === 0, onclick: () => (([list[i - 1], list[i]] = [list[i], list[i - 1]]), draw(), onChange([...list])) }, '↑'),
            !locked && h('button', { type: 'button', class: 'icon', title: 'Move down', 'aria-label': `Move ${t} down`, disabled: i === list.length - 1, onclick: () => (([list[i + 1], list[i]] = [list[i], list[i + 1]]), draw(), onChange([...list])) }, '↓'),
          ),
        ),
      );
    draw();
    if (!locked && !(Array.isArray(value) && value.length)) queueMicrotask(() => onChange([...list]));
    return box;
  }
  if (q.type === 'label') {
    const vals = Array.isArray(value) ? [...value] : [];
    return h(
      'div',
      {},
      h('div', { class: 'label-pic' }, h('img', { src: q.image, alt: 'Picture to label' }), ...(q.pins || []).map((p, i) => h('span', { class: 'pin', style: `left:${p.x}%;top:${p.y}%` }, String(i + 1)))),
      ...(q.pins || []).map((p, i) => h('label', { class: 'inline' }, h('strong', {}, `${i + 1}. `), h('input', { value: vals[i] || '', disabled: locked, 'aria-label': `Label ${i + 1}`, oninput: (e) => ((vals[i] = e.target.value), onChange([...vals])) }))),
    );
  }
  if (q.type === 'number') return h('input', { value: value ?? '', disabled: locked, inputmode: 'decimal', placeholder: 'Your answer, e.g. 12.5 or 3/4', 'aria-label': 'Your answer', oninput: (e) => onChange(e.target.value) });
  return '';
}

// ------------------------------------------------------------------ review --

/** What the student answered next to the right answer, for marking. */
export function reviewAnswer(q, ans, right) {
  const show = (x) => (x == null || x === '' ? '(blank)' : String(x));
  const rows = (labels, theirs, rights, good) =>
    h('ul', { class: 'opts-review' }, labels.map((l, i) => h('li', { class: good(i) ? 'right' : 'wrong' }, `${l}${l ? ': ' : ''}${show(theirs?.[i])}`, good(i) ? ' ✓' : ` ✗ (${rights[i]})`)));
  const norm = (x) => String(x ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  const okAlt = (r, a) => (Array.isArray(r) ? r : [r]).some((x) => norm(x) === norm(a));
  if (q.type === 'blanks') return rows((right || []).map((_, i) => `Blank ${i + 1}`), ans, (right || []).map((r) => r.join(' / ')), (i) => okAlt(right[i], ans?.[i]));
  if (q.type === 'label') return h('div', {}, h('div', { class: 'label-pic small' }, h('img', { src: q.image, alt: '' }), ...(q.pins || []).map((p, i) => h('span', { class: 'pin', style: `left:${p.x}%;top:${p.y}%` }, String(i + 1)))), rows((right || []).map((_, i) => `${i + 1}`), ans, (right || []).map((r) => r.join(' / ')), (i) => okAlt(right[i], ans?.[i])));
  if (q.type === 'match') return rows(q.options, ans, right || [], (i) => okAlt(right[i], ans?.[i]));
  if (q.type === 'order') return h('div', {}, h('p', { class: 'small' }, 'Their order: ', h('strong', {}, (ans || []).join(' → ') || '(none)')), h('p', { class: 'muted small' }, `Right order: ${(right || []).join(' → ')}`));
  if (q.type === 'number') return h('div', {}, h('div', {}, 'Answer: ', h('strong', {}, show(ans)), toNumber(ans) == null && ans ? h('span', { class: 'muted small' }, ' (not a number)') : ''), h('div', { class: 'muted small' }, `Right: ${right?.value}${right?.tol ? ` ± ${right.tol}` : ''}`));
  return '';
}

export { scoreQuestion };
