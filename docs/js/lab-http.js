// 📡 HTTP and JSON lab: send GET, POST, PUT and DELETE requests to a pretend school API and see
// the status code, headers and JSON that come back, the request as it travels, and the same
// request as JavaScript and Python code. A JSON tab checks JSON with plain-English errors and
// shows it as a tree; clicking a value gives the code to reach it. Nothing leaves the browser.
import { h } from './assignments.js';
import { panel, best, labTabs } from './labs.js';
import { jsonTable } from './lab-kit.js';
import { newApi, request, rawRequest, asCode, parseJSON, accessPath, splitUrl, STATUS, CHALLENGES, runApiTests, SAMPLE_TESTS } from './http-sim.js';

const DONE = 'classcode_lab_http_done';
const EXAMPLES = [
  ['All students', 'GET', '/api/students'],
  ['One student', 'GET', '/api/students/1'],
  ['Class 7B', 'GET', '/api/students?class=7B'],
  ['Add a student', 'POST', '/api/students', '', '{\n  "name": "Kai",\n  "class": "7A"\n}'],
  ['Rename', 'PUT', '/api/students/2', '', '{\n  "name": "Sammy"\n}'],
  ['Delete', 'DELETE', '/api/students/4'],
  ['Private marks', 'GET', '/api/marks', 'Authorization: Bearer letmein'],
];
const SAMPLE_JSON = '{\n  "school": "ClassCode School",\n  "open": true,\n  "classes": [\n    { "id": "7A", "students": ["Ploy", "Sam", "Nina"] },\n    { "id": "7B", "students": ["Aiko", "Ben"] }\n  ],\n  "head": { "name": "Mrs Tan", "room": null }\n}';

/** JSON drawn as a tree; clicking a value calls pick(keys). */
export function jsonTree(value, pick, keys = [], label = null) {
  const lab = label == null ? '' : h('span', { class: 'ht-key' }, typeof label === 'number' ? `[${label}]` : `"${label}"`, ': ');
  if (value && typeof value === 'object') {
    const arr = Array.isArray(value);
    const entries = arr ? value.map((v, i) => [i, v]) : Object.entries(value);
    return h('details', { class: 'ht-node', open: keys.length < 3 },
      h('summary', {}, lab, h('span', { class: 'ht-type' }, arr ? `list of ${entries.length}` : `object with ${entries.length} ${entries.length === 1 ? 'key' : 'keys'}`)),
      h('div', { class: 'ht-kids' }, entries.map(([k, v]) => jsonTree(v, pick, [...keys, k], k))));
  }
  const t = value === null ? 'null' : typeof value;
  return h('div', { class: 'ht-leaf' }, lab, h('button', { type: 'button', class: `ht-val ht-${t}`, title: 'Show the code to get this value', onclick: () => pick(keys, value) }, JSON.stringify(value)));
}

function requestTab() {
  let api = newApi();
  const log = [];
  const done = new Set(JSON.parse(localStorage.getItem(DONE) || '[]'));
  const method = h('select', { 'aria-label': 'Method', class: 'mono' }, ['GET', 'POST', 'PUT', 'DELETE'].map((m) => h('option', {}, m)));
  const url = h('input', { class: 'mono ht-url', value: '/api/students', 'aria-label': 'Address', spellcheck: 'false', autocapitalize: 'off' });
  const headers = h('textarea', { class: 'mono', rows: 2, placeholder: 'Headers, one per line, like  Authorization: Bearer letmein', 'aria-label': 'Headers', spellcheck: 'false' });
  const body = h('textarea', { class: 'mono', rows: 5, placeholder: 'JSON body, like {"name": "Kai", "class": "7A"}', 'aria-label': 'Body', spellcheck: 'false' });
  const bodyBox = h('label', { class: 'ht-body' }, h('span', { class: 'small muted' }, 'Body (JSON)'), body);
  const out = h('div', { class: 'ht-out', 'aria-live': 'polite' }, h('p', { class: 'muted small' }, 'Press Send to see the reply.'));
  const clist = h('ol', { class: 'git-challenges' });
  const showBody = () => (bodyBox.hidden = !['POST', 'PUT'].includes(method.value));
  method.onchange = showBody;

  const drawChallenges = () => {
    CHALLENGES.forEach(([, , ok], i) => ok(log) && done.add(i));
    try {
      localStorage.setItem(DONE, JSON.stringify([...done]));
    } catch {}
    best('http', done.size);
    clist.replaceChildren(...CHALLENGES.map(([title, hint], i) => h('li', { class: done.has(i) ? 'done' : '' }, done.has(i) ? '✅ ' : '⬜ ', title, h('details', { class: 'small' }, h('summary', {}, 'Hint'), h('code', {}, hint)))), h('p', { class: 'small muted' }, `${done.size} of ${CHALLENGES.length} done`));
  };

  const send = () => {
    const req = { method: method.value, url: url.value, headers: headers.value, body: ['POST', 'PUT'].includes(method.value) ? body.value : '' };
    const r = request(api, req);
    api = r.api;
    const { path, query } = splitUrl(req.url);
    let error = '';
    try {
      error = JSON.parse(r.body || '{}').error || '';
    } catch {}
    log.push({ method: req.method, path, query: new URLSearchParams(query).toString(), status: r.status, error });
    const kind = r.status < 300 ? 'ok' : r.status < 500 ? 'bad' : 'bad';
    const parsed = r.body ? parseJSON(r.body) : null;
    const where = h('p', { class: 'small mono ht-where', hidden: true });
    const code = asCode(req);
    out.replaceChildren(
      h('div', { class: `ht-status ${kind}` }, h('b', { class: 'mono' }, `${r.status} ${r.statusText}`), ' ', h('span', { class: 'small' }, STATUS[r.status]?.[1] || '')),
      h('div', { class: 'ht-heads mono small' }, Object.entries(r.headers).map(([k, v]) => h('div', {}, h('span', { class: 'ht-key' }, k), ': ', v))),
      parsed?.ok ? h('div', { class: 'ht-tree' }, jsonTree(parsed.value, (keys) => ((where.hidden = false), (where.textContent = `JavaScript: ${accessPath(keys).js}    Python: ${accessPath(keys).py}`)))) : h('p', { class: 'muted small' }, '(no body)'),
      where,
      h('details', { class: 'small' }, h('summary', {}, 'What was sent over the network'), h('pre', { class: 'mono ht-pre' }, rawRequest(req))),
      h('details', { class: 'small' }, h('summary', {}, 'The same request as code'), h('p', { class: 'muted' }, 'JavaScript'), h('pre', { class: 'mono ht-pre' }, code.js), h('p', { class: 'muted' }, 'Python'), h('pre', { class: 'mono ht-pre' }, code.py)),
    );
    drawChallenges();
  };
  url.onkeydown = (e) => e.key === 'Enter' && (e.preventDefault(), send());

  showBody();
  drawChallenges();
  return h('div', {},
    panel('📡 Send a request',
      h('p', { class: 'small muted' }, 'A pretend school API at school.example. Nothing is sent anywhere.'),
      h('div', { class: 'row ht-line' }, method, url, h('button', { type: 'button', class: 'btn primary', onclick: send }, 'Send')),
      h('div', { class: 'row git-chips' }, EXAMPLES.map(([label, m, u, hd = '', b = '']) => h('button', { type: 'button', class: 'chip', onclick: () => ((method.value = m), (url.value = u), (headers.value = hd), (body.value = b), showBody(), send()) }, label))),
      h('details', { class: 'small' }, h('summary', {}, 'Headers'), headers),
      bodyBox,
      out,
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn small', onclick: () => ((api = newApi()), out.replaceChildren(h('p', { class: 'muted small' }, 'The pretend data is back to how it started.'))) }, '🔄 Reset the data')),
    ),
    panel('🎯 Challenges', clist),
    panel('📖 Status codes',
      h('ul', { class: 'small ht-codes' }, Object.entries(STATUS).map(([c, [t, d]]) => h('li', {}, h('b', { class: 'mono' }, `${c} ${t}`), ': ', d))),
      h('p', { class: 'small' }, h('b', {}, 'Methods: '), h('code', {}, 'GET'), ' reads, ', h('code', {}, 'POST'), ' makes something new, ', h('code', {}, 'PUT'), ' changes it, ', h('code', {}, 'DELETE'), ' removes it.')),
  );
}

function jsonTab() {
  const ta = h('textarea', { class: 'mono', rows: 12, spellcheck: 'false', 'aria-label': 'JSON' }, SAMPLE_JSON);
  const out = h('div', { 'aria-live': 'polite' });
  const draw = () => {
    const p = parseJSON(ta.value);
    if (!p.ok) return out.replaceChildren(h('p', { class: 'ht-status bad small' }, `❌ Line ${p.line}, column ${p.col}: ${p.message}`));
    const where = h('p', { class: 'small mono ht-where' }, 'Click a value to see how to get it in code.');
    out.replaceChildren(h('p', { class: 'ht-status ok small' }, '✅ This is valid JSON.'), h('div', { class: 'ht-tree' }, jsonTree(p.value, (keys, v) => (where.textContent = `JavaScript: ${accessPath(keys).js}    Python: ${accessPath(keys).py}    → ${JSON.stringify(v)}`))), where);
  };
  ta.oninput = draw;
  draw();
  const broken = (label, text) => h('button', { type: 'button', class: 'chip', onclick: () => ((ta.value = text), draw()) }, label);
  return panel('🧾 Check JSON',
    h('p', { class: 'small muted' }, 'Type or paste JSON. Mistakes are explained in plain English.'),
    h('div', { class: 'row git-chips' }, broken('Sample', SAMPLE_JSON), broken('Single quotes', "{'name': 'Ploy'}"), broken('Extra comma', '{"a": 1, "b": 2,}'), broken('No quotes on a key', '{name: "Ploy"}'), broken('Missing comma', '{"a": 1 "b": 2}')),
    ta, out);
}

// 🧪 API tests: write a request and "expect" lines, run them all, see which pass.
const TESTS_KEY = 'classcode_lab_http_tests';
function testsTab() {
  const ta = h('textarea', { class: 'mono', rows: 14, spellcheck: 'false', autocapitalize: 'off', 'aria-label': 'Tests' }, localStorage.getItem(TESTS_KEY) || SAMPLE_TESTS);
  const out = h('div', { 'aria-live': 'polite' });
  const run = () => {
    try {
      localStorage.setItem(TESTS_KEY, ta.value);
    } catch {}
    const tests = runApiTests(ta.value);
    const all = tests.flatMap((t) => t.checks);
    const pass = all.filter((c) => c.ok).length;
    out.replaceChildren(
      h('p', { class: `ht-status small ${pass === all.length && all.length ? 'ok' : 'bad'}` }, all.length ? `${pass === all.length ? '✅' : '❌'} ${pass} of ${all.length} checks passed.` : 'Write a request line, then some expect lines.'),
      ...tests.map((t) => h('div', { class: 'ht-test' },
        h('div', { class: 'mono small' }, h('b', {}, t.title), t.status ? h('span', { class: 'muted' }, `  →  ${t.status} ${STATUS[t.status]?.[0] || ''}`) : ''),
        h('ul', { class: 'small ht-checks' }, t.checks.map((c) => h('li', { class: c.ok ? 'ok-line' : 'error' }, c.ok ? '✓ ' : '✗ ', h('code', {}, c.text), c.ok ? '' : h('span', {}, c.problem ? `: ${c.problem}` : `: got ${c.got}`)))),
      )),
    );
  };
  run();
  ta.onkeydown = (e) => e.key === 'Enter' && (e.ctrlKey || e.metaKey) && (e.preventDefault(), run());
  return panel('🧪 API tests',
    h('p', { class: 'small muted' }, 'Programmers write tests that call an API and check the answer. Each test is a request, then expect lines. The tests run in order on a fresh copy of the pretend API, so a POST changes what later tests see.'),
    ta,
    h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'button', onclick: run, title: 'Ctrl+Enter' }, '▶ Run the tests'), h('button', { class: 'btn', type: 'button', onclick: () => ((ta.value = SAMPLE_TESTS), run()) }, 'Start again')),
    out,
    h('details', { class: 'small' }, h('summary', {}, 'What you can write'), h('table', { class: 'grid-table small mono' }, [
      ['GET /api/students/1', 'a request (GET, POST, PUT or DELETE)'],
      ['header Authorization: Bearer letmein', 'a header for that request'],
      ['body {"name": "Kai", "class": "7A"}', 'JSON to send with POST or PUT'],
      ['expect status == 200', 'the status code'],
      ['expect body.length == 5', 'how many items came back'],
      ['expect body[0].name == "Ploy"', 'a value (text in double quotes)'],
      ['expect body.id exists', 'a field is there (or missing)'],
      ['expect body.length >= 3', 'also != > < >= <='],
    ].map(([a, b]) => h('tr', {}, h('td', {}, a), h('td', { class: 'muted' }, b))))),
  );
}

// 📋 JSON as a table: a list of objects (like an API reply) shown as rows and columns you can sort.
function tableTab() {
  const api = newApi();
  const samples = {
    students: JSON.stringify(api.students, null, 2),
    marks: JSON.stringify(api.marks, null, 2),
    nested: JSON.stringify([{ name: 'Ploy', class: '7A', contact: { email: 'ploy@school.test', phone: '0812' }, clubs: ['coding', 'chess'] }, { name: 'Sam', class: '7A', contact: { email: 'sam@school.test' }, clubs: [] }], null, 2),
  };
  const text = h('textarea', { class: 'mono', rows: 9, spellcheck: false, 'aria-label': 'JSON' }, samples.students);
  const out = h('div', { 'aria-live': 'polite' });
  let sortCol = -1;
  let dir = 1;
  const draw = () => {
    const p = parseJSON(text.value);
    if (!p.ok) return out.replaceChildren(h('p', { class: 'error' }, `Not valid JSON${p.line ? ` (line ${p.line})` : ''}: ${p.message}`));
    const t = jsonTable(p.value);
    if (!t) return out.replaceChildren(h('p', { class: 'muted' }, 'A table needs an object or a list of objects. This is a single value.'));
    const rows = t.rows.slice();
    if (sortCol >= 0) rows.sort((a, b) => {
      const x = a[sortCol];
      const y = b[sortCol];
      return (x == null) - (y == null) || (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))) * dir;
    });
    out.replaceChildren(
      h('p', { class: 'small muted' }, `${t.rows.length} row${t.rows.length === 1 ? '' : 's'} × ${t.cols.length} column${t.cols.length === 1 ? '' : 's'}. Click a column name to sort. Nested keys are joined with a dot, like contact.email.`),
      h('div', { class: 'table-wrap' }, h('table', { class: 'grid-table small' },
        h('tr', {}, t.cols.map((c, i) => h('th', {}, h('button', { type: 'button', class: 'jt-sort', onclick: () => ((dir = sortCol === i ? -dir : 1), (sortCol = i), draw()) }, `${c}${sortCol === i ? (dir > 0 ? ' ▲' : ' ▼') : ''}`)))),
        rows.map((r) => h('tr', {}, r.map((v) => h('td', { class: typeof v === 'number' ? 'num' : '' }, v === undefined ? '—' : String(v))))))),
    );
  };
  text.oninput = () => ((sortCol = -1), draw());
  draw();
  return panel('📋 JSON as a table',
    h('p', { class: 'small muted' }, 'APIs often send a list of objects. Each object becomes a row and each key a column. Paste a reply from the Requests tab, or pick a sample.'),
    h('div', { class: 'row git-chips' }, Object.keys(samples).map((k) => h('button', { type: 'button', class: 'chip', onclick: () => ((text.value = samples[k]), (sortCol = -1), draw()) }, k))),
    text, out);
}

// 🚦 Status codes game: read what happened and pick the code the server would send back. The score
// and best streak stay for the session.
const STATUS_GAME = [
  ['You open the school timetable page and it loads.', 200, [200, 404, 500]],
  ['You POST a new student and the server makes them.', 201, [200, 201, 400]],
  ['You type /api/studnets by mistake.', 404, [400, 404, 405]],
  ['You ask for the private marks without a token.', 401, [401, 404, 500]],
  ['You send JSON with a missing closing bracket.', 400, [400, 401, 500]],
  ['The server code crashes while answering you.', 500, [404, 405, 500]],
  ['You try DELETE on an address that only allows GET.', 405, [400, 405, 401]],
  ['You delete a student and the server sends nothing back.', 204, [200, 204, 404]],
  ['An old page address now points to a new one.', 301, [301, 404, 200]],
  ['You are signed in but not allowed to see the staff page.', 403, [401, 403, 404]],
];
const EXTRA_CODES = { 301: ['Moved Permanently', 'The page has a new address; the browser follows it.'], 403: ['Forbidden', 'The server knows who you are, but you may not do this.'] };
function statusTab() {
  const box = h('div', { 'aria-live': 'polite' });
  let score = 0;
  let streak = 0;
  let order = [];
  const next = () => {
    if (!order.length) order = [...STATUS_GAME].sort(() => Math.random() - 0.5);
    const [what, code, opts] = order.pop();
    const info = (c) => STATUS[c] || EXTRA_CODES[c];
    const result = h('p', { class: 'small' });
    const buttons = opts.map((c) => h('button', { class: 'btn', type: 'button', onclick: () => {
      for (const b of buttons) b.disabled = true;
      buttons[opts.indexOf(code)].classList.add('ok');
      if (c === code) { score++; streak++; best('status-codes', streak); result.textContent = `✓ ${code} ${info(code)[0]}: ${info(code)[1]}`; }
      else { streak = 0; buttons[opts.indexOf(c)].classList.add('bad'); result.textContent = `✗ It is ${code} ${info(code)[0]}: ${info(code)[1]}`; }
      tally.textContent = `Score ${score} · streak ${streak}`;
    } }, h('b', { class: 'mono' }, String(c)), ` ${info(c)[0]}`));
    const tally = h('p', { class: 'small muted' }, `Score ${score} · streak ${streak}`);
    box.replaceChildren(h('p', {}, what), h('div', { class: 'sc-opts' }, buttons), result, tally, h('button', { class: 'btn small', type: 'button', onclick: next }, 'Next ›'));
  };
  next();
  return panel('🚦 Which status code?', h('p', { class: 'small muted' }, '2xx means it worked, 3xx means look somewhere else, 4xx means the request was wrong, and 5xx means the server went wrong.'), box);
}

export function lab() {
  return labTabs([
    ['📡 Requests', requestTab],
    ['🧾 JSON', jsonTab],
    ['📋 Table', tableTab],
    ['🧪 Tests', testsTab],
    ['🚦 Status codes', statusTab],
  ]);
}
