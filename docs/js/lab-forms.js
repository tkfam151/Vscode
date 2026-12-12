// 🧾 Form builder lab: write an HTML form, fill it in, press its button and see exactly what the
// browser would send to the server: the name=value pairs, GET in the address or POST in the body.
// Nothing is really sent anywhere, and the form runs no scripts.
import { h } from './assignments.js';
import { panel, best } from './labs.js';
import { formRequest } from './lab-kit.js';

const SAMPLES = {
  'Join the club': `<form action="/join" method="post">
  <label for="name">Name</label>
  <input id="name" name="name" required>

  <label for="year">Year</label>
  <select id="year" name="year">
    <option>7</option><option>8</option><option>9</option>
  </select>

  <p>Club:
    <label><input type="radio" name="club" value="robots" checked> Robots</label>
    <label><input type="radio" name="club" value="games"> Games</label>
  </p>
  <label><input type="checkbox" name="news" value="yes"> Send me news</label>
  <p><button>Join</button></p>
</form>`,
  Search: `<form action="/search" method="get">
  <input name="q" placeholder="Search the library" aria-label="Search">
  <button>Search</button>
</form>`,
  'Every kind of box': `<form action="/survey" method="post">
  <p><label>Email <input type="email" name="email" required></label></p>
  <p><label>Age <input type="number" name="age" min="5" max="99"></label></p>
  <p><label>Favourite colour <input type="color" name="colour"></label></p>
  <p><label>Birthday <input type="date" name="birthday"></label></p>
  <p><label>How fun is coding? <input type="range" name="fun" min="1" max="10"></label></p>
  <p><label>Anything else?<br><textarea name="notes"></textarea></label></p>
  <input type="hidden" name="class" value="7A">
  <p><button>Send</button></p>
</form>`,
};
const KEY = 'classcode_lab_forms_done';
const GOALS = [
  ['Send a field: give an input a name', (r) => r.pairs.length > 0],
  ['Send with POST so the data goes in the body', (r) => r.method === 'POST' && r.pairs.length > 0],
  ['Send two ticked checkboxes with the same name', (r) => { const n = r.boxes.map((b) => b.name); return n.some((x, i) => n.indexOf(x) !== i); }],
  ['Stop the form: leave a required box empty and press the button', (r) => r.blocked],
];

/** The name=value pairs a form would send, in order, like the browser does. */
function pairsOf(form) {
  const pairs = [];
  const boxes = [];
  const unnamed = [];
  for (const el of form.elements) {
    const type = (el.type || '').toLowerCase();
    if (el.disabled || ['submit', 'button', 'reset', 'image', 'file', 'fieldset'].includes(type) || el.tagName === 'BUTTON' || el.tagName === 'FIELDSET') continue;
    if (!el.name) {
      unnamed.push(el.id || el.getAttribute('aria-label') || el.placeholder || el.tagName.toLowerCase());
      continue;
    }
    if ((type === 'checkbox' || type === 'radio') && !el.checked) continue;
    if (type === 'checkbox') boxes.push(el);
    if (el.tagName === 'SELECT' && el.multiple) for (const o of el.selectedOptions) pairs.push([el.name, o.value]);
    else pairs.push([el.name, type === 'checkbox' || type === 'radio' ? el.value || 'on' : el.value]);
  }
  return { pairs, boxes, unnamed };
}

export function lab() {
  const done = new Set(JSON.parse(localStorage.getItem(KEY) || '[]'));
  const ta = h('textarea', { class: 'mono', rows: 12, spellcheck: 'false', autocapitalize: 'off', 'aria-label': 'HTML form' }, SAMPLES['Join the club']);
  const frame = h('iframe', { class: 'fm-frame', sandbox: 'allow-same-origin', title: 'Your form' });
  const out = h('div', { 'aria-live': 'polite' });
  const goals = h('ol', { class: 'git-challenges' });
  const drawGoals = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify([...done]));
    } catch {}
    best('forms', done.size);
    goals.replaceChildren(...GOALS.map(([t], i) => h('li', { class: done.has(i) ? 'done' : '' }, done.has(i) ? '✅ ' : '⬜ ', t)), h('p', { class: 'small muted' }, `${done.size} of ${GOALS.length} done`));
  };
  const send = () => {
    const d = frame.contentDocument;
    const form = d?.querySelector('form');
    if (!form) return out.replaceChildren(h('p', { class: 'error small' }, 'There is no <form> on the page yet.'));
    const bad = [...form.elements].find((el) => el.willValidate && !el.checkValidity());
    const method = (form.getAttribute('method') || 'get').toUpperCase() === 'POST' ? 'POST' : 'GET';
    const got = pairsOf(form);
    const r = { ...got, method, blocked: !!bad };
    GOALS.forEach(([, ok], i) => ok(r) && done.add(i));
    drawGoals();
    if (bad) {
      bad.focus?.();
      return out.replaceChildren(h('p', { class: 'error' }, `🛑 The browser stops here and sends nothing: ${bad.name || bad.id || 'a box'} says "${bad.validationMessage}"`), h('p', { class: 'small muted' }, 'Checks like required, type="email" and min/max run in the browser before anything is sent. A real server must still check again, because people can get round them.'));
    }
    const req = formRequest({ method, action: form.getAttribute('action') || '/submit', pairs: got.pairs });
    out.replaceChildren(
      h('h4', {}, '📨 What the server gets'),
      got.pairs.length ? h('table', { class: 'grid-table small' }, h('tr', {}, h('th', {}, 'name'), h('th', {}, 'value')), got.pairs.map(([n, v]) => h('tr', {}, h('td', { class: 'mono' }, n), h('td', { class: 'mono' }, v === '' ? '(empty)' : v)))) : h('p', { class: 'error small' }, 'Nothing! Only boxes with a name="…" are sent.'),
      got.unnamed.length ? h('p', { class: 'small error' }, `⚠️ Not sent because they have no name: ${got.unnamed.join(', ')}.`) : '',
      h('p', { class: 'small muted' }, method === 'GET' ? 'GET puts the fields in the address, so they show in the address bar and history. Fine for a search, not for a password.' : 'POST puts the fields in the body of the request, so they are not in the address.'),
      h('pre', { class: 'mono small ck-wire' }, req.lines.join('\n')),
      h('details', { class: 'small' }, h('summary', {}, 'Read it on the server (Python Flask)'), h('pre', { class: 'mono' }, got.pairs.length ? got.pairs.map(([n]) => `${n} = request.${method === 'GET' ? 'args' : 'form'}.get(${JSON.stringify(n)})`).join('\n') : '# nothing to read')),
    );
  };
  const draw = () => {
    frame.srcdoc = `<style>body{font-family:system-ui,sans-serif;margin:10px}label{margin-right:8px}input,select,textarea,button{font:inherit;margin:2px 0}</style>${ta.value.replace(/<script[\s\S]*?<\/script>/gi, '')}`;
  };
  frame.onload = () => {
    const d = frame.contentDocument;
    if (!d) return;
    // Pressing the form's own button, or Enter in a box, shows what would be sent.
    d.addEventListener('click', (e) => {
      const b = e.target.closest?.('button, input[type=submit]');
      if (b && (b.type || 'submit') === 'submit') (e.preventDefault(), send());
    });
    d.addEventListener('keydown', (e) => e.key === 'Enter' && e.target.tagName === 'INPUT' && (e.preventDefault(), send()));
  };
  ta.oninput = draw;
  draw();
  drawGoals();
  return h('div', {},
    panel('🧾 Build a form',
      h('p', { class: 'small muted' }, 'Write a form on the left, fill it in on the right, then press its button to see what the browser would send. Nothing really leaves the page.'),
      h('div', { class: 'row git-chips' }, Object.keys(SAMPLES).map((k) => h('button', { type: 'button', class: 'chip', onclick: () => ((ta.value = SAMPLES[k]), draw(), out.replaceChildren()) }, k))),
      h('div', { class: 'tr-two' }, ta, h('div', {}, frame, h('button', { type: 'button', class: 'btn primary small', onclick: send }, '📨 Send the form'))),
      out),
    panel('🎯 Goals', goals),
  );
}
