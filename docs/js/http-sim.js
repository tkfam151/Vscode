// 📡 A pretend school web API and a friendly JSON checker for the HTTP and JSON lab.
// Pure functions with no page code, so they can be tested in Node. Nothing is sent anywhere:
// every "request" is answered here, from a small in-memory list of students and classes.

export const HOST = 'school.example';

export const STATUS = {
  200: ['OK', 'It worked, and the answer is in the body.'],
  201: ['Created', 'It worked, and something new was made.'],
  204: ['No Content', 'It worked, and there is nothing to send back.'],
  400: ['Bad Request', 'The server could not understand what you sent.'],
  401: ['Unauthorized', 'You need to say who you are (a token) first.'],
  404: ['Not Found', 'There is nothing at that address.'],
  405: ['Method Not Allowed', 'That address does not take this method.'],
  500: ['Internal Server Error', 'Something went wrong on the server.'],
};

export const TOKEN = 'letmein';

export function newApi() {
  return {
    next: 6,
    classes: [
      { id: '7A', teacher: 'Ms Lee', room: 'C12' },
      { id: '7B', teacher: 'Mr Khan', room: 'C14' },
    ],
    students: [
      { id: 1, name: 'Ploy', class: '7A' },
      { id: 2, name: 'Sam', class: '7A' },
      { id: 3, name: 'Aiko', class: '7B' },
      { id: 4, name: 'Ben', class: '7B' },
      { id: 5, name: 'Nina', class: '7A' },
    ],
    marks: [
      { student: 1, task: 'Loops quiz', mark: 9 },
      { student: 2, task: 'Loops quiz', mark: 7 },
      { student: 3, task: 'Loops quiz', mark: 8 },
    ],
  };
}

/** JSON.parse with a plain-English error: { ok, value } or { ok: false, line, col, message }. */
export function parseJSON(text) {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch (e) {
    const src = String(text);
    let pos = Number((/position (\d+)/.exec(e.message) || [])[1]);
    if (!Number.isFinite(pos)) {
      const lc = /line (\d+) column (\d+)/.exec(e.message);
      if (lc) pos = src.split('\n').slice(0, lc[1] - 1).join('\n').length + (lc[1] > 1 ? 1 : 0) + Number(lc[2]) - 1;
    }
    if (!Number.isFinite(pos)) pos = src.length;
    const before = src.slice(0, pos);
    const line = before.split('\n').length;
    const col = pos - before.lastIndexOf('\n');
    return { ok: false, line, col, message: hint(src, pos) };
  }
}

function hint(src, pos) {
  if (!src.trim()) return 'It is empty. JSON needs a value, like {} or [].';
  const ch = src[pos];
  const prev = src.slice(0, pos).trimEnd().slice(-1);
  if (ch === "'" || /'/.test(src.slice(Math.max(0, pos - 1), pos + 1))) return "JSON uses double quotes \" for text, not single quotes '.";
  if ((ch === '}' || ch === ']') && prev === ',') return 'There is a comma before the closing bracket. Remove the last comma.';
  if (ch && /[A-Za-z_]/.test(ch) && (prev === '{' || prev === ',')) return 'Names (keys) need double quotes, like "name".';
  if (ch === undefined) return 'It ends too soon. Check that every { [ and " is closed.';
  if (ch === '"' && /[}\]"\d]|true|false|null/.test(prev)) return 'A comma is missing between two items.';
  return `Unexpected ${JSON.stringify(ch)} here.`;
}

/** Split "/api/students?class=7A" into a path and a query object. */
export function splitUrl(url) {
  let u = String(url || '').trim();
  u = u.replace(/^https?:\/\/[^/]+/i, '');
  if (!u.startsWith('/')) u = '/' + u;
  const [path, q = ''] = u.split('?');
  const query = {};
  for (const part of q.split('&').filter(Boolean)) {
    const [k, v = ''] = part.split('=');
    query[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, ' '));
  }
  return { path: path.replace(/\/+$/, '') || '/', query };
}

/** "Name: value" lines into an object with lower-case names. */
export function parseHeaders(text) {
  const out = {};
  for (const line of String(text || '').split('\n')) {
    const i = line.indexOf(':');
    if (i > 0) out[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim();
  }
  return out;
}

const copy = (o) => JSON.parse(JSON.stringify(o));
const reply = (api, status, body, extra = {}) => ({
  api,
  status,
  statusText: STATUS[status]?.[0] || '',
  headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...extra },
  body: body === undefined ? '' : JSON.stringify(body, null, 2),
});
const err = (api, status, message, extra) => reply(api, status, { error: message }, extra);

/** Answer one request. Never changes the api passed in; returns the new one in .api. */
export function request(api0, { method = 'GET', url = '/', headers = '', body = '' } = {}) {
  const api = copy(api0);
  const m = String(method).toUpperCase();
  const { path, query } = splitUrl(url);
  const head = typeof headers === 'string' ? parseHeaders(headers) : headers;
  const parts = path.split('/').filter(Boolean);
  if (parts[0] !== 'api') return err(api, 404, `Nothing at ${path}. Try /api/students.`);
  const [, what, id, extra] = parts;
  const allow = (list) => err(api, 405, `${path} takes ${list.join(', ')}, not ${m}.`, { Allow: list.join(', ') });
  const readBody = () => {
    const p = parseJSON(body);
    if (!p.ok) return { bad: err(api, 400, `Your JSON is broken at line ${p.line}, column ${p.col}: ${p.message}`) };
    if (!p.value || typeof p.value !== 'object' || Array.isArray(p.value)) return { bad: err(api, 400, 'Send one JSON object, like {"name": "Kai", "class": "7A"}.') };
    return { value: p.value };
  };

  if (!what) return parts.length === 1 && m === 'GET' ? reply(api, 200, { endpoints: ['/api/students', '/api/students/1', '/api/classes', '/api/marks'] }) : allow(['GET']);

  if (what === 'classes') {
    if (m !== 'GET') return allow(['GET']);
    if (!id) return reply(api, 200, api.classes);
    const c = api.classes.find((x) => x.id.toLowerCase() === String(id).toLowerCase());
    if (!c) return err(api, 404, `There is no class ${id}.`);
    if (extra === 'students') return reply(api, 200, api.students.filter((s) => s.class === c.id));
    return extra ? err(api, 404, `Nothing at ${path}.`) : reply(api, 200, c);
  }

  if (what === 'marks') {
    if (m !== 'GET') return allow(['GET']);
    const auth = head.authorization || '';
    if (auth !== `Bearer ${TOKEN}`) return err(api, 401, `Marks are private. Add the header  Authorization: Bearer ${TOKEN}`, { 'WWW-Authenticate': 'Bearer' });
    return reply(api, 200, api.marks);
  }

  if (what !== 'students' || extra) return err(api, 404, `Nothing at ${path}. Try /api/students.`);

  if (!id) {
    if (m === 'GET') {
      let list = api.students;
      if (query.class) list = list.filter((s) => s.class.toLowerCase() === query.class.toLowerCase());
      if (query.name) list = list.filter((s) => s.name.toLowerCase().includes(query.name.toLowerCase()));
      return reply(api, 200, list);
    }
    if (m === 'POST') {
      const r = readBody();
      if (r.bad) return r.bad;
      const name = String(r.value.name || '').trim();
      if (!name) return err(api, 400, 'A new student needs a "name".');
      const cls = String(r.value.class || '7A').toUpperCase();
      if (!api.classes.some((c) => c.id === cls)) return err(api, 400, `There is no class ${cls}. Use 7A or 7B.`);
      const s = { id: api.next++, name, class: cls };
      api.students.push(s);
      return reply(api, 201, s, { Location: `/api/students/${s.id}` });
    }
    return allow(['GET', 'POST']);
  }

  const n = Number(id);
  const i = api.students.findIndex((s) => s.id === n);
  if (!['GET', 'PUT', 'DELETE'].includes(m)) return allow(['GET', 'PUT', 'DELETE']);
  if (i < 0) return err(api, 404, `There is no student with id ${id}.`);
  if (m === 'GET') return reply(api, 200, api.students[i]);
  if (m === 'DELETE') {
    api.students.splice(i, 1);
    return reply(api, 204, undefined);
  }
  const r = readBody();
  if (r.bad) return r.bad;
  const s = api.students[i];
  if ('name' in r.value) s.name = String(r.value.name).trim() || s.name;
  if ('class' in r.value) {
    const cls = String(r.value.class).toUpperCase();
    if (!api.classes.some((c) => c.id === cls)) return err(api, 400, `There is no class ${cls}. Use 7A or 7B.`);
    s.class = cls;
  }
  return reply(api, 200, s);
}

/** The request as it travels over the network. */
export function rawRequest({ method = 'GET', url = '/', headers = '', body = '' }) {
  const { path, query } = splitUrl(url);
  const q = Object.entries(query).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');
  const h = Object.entries(parseHeaders(headers)).map(([k, v]) => `${k.replace(/(^|-)\w/g, (c) => c.toUpperCase())}: ${v}`);
  const sends = ['POST', 'PUT'].includes(method) && body.trim();
  return [`${method} ${path}${q ? '?' + q : ''} HTTP/1.1`, `Host: ${HOST}`, ...h, ...(sends ? ['Content-Type: application/json', '', body.trim()] : [])].join('\n');
}

/** The same request as JavaScript fetch() and Python requests code. */
export function asCode({ method = 'GET', url = '/', headers = '', body = '' }) {
  const { path, query } = splitUrl(url);
  const q = Object.entries(query).map(([k, v]) => `${k}=${v}`).join('&');
  const full = `https://${HOST}${path}${q ? '?' + q : ''}`;
  const hd = parseHeaders(headers);
  const sends = ['POST', 'PUT'].includes(method) && body.trim();
  if (sends) hd['content-type'] = 'application/json';
  const hdJs = Object.keys(hd).length ? `,\n  headers: ${JSON.stringify(Object.fromEntries(Object.entries(hd).map(([k, v]) => [k.replace(/(^|-)\w/g, (c) => c.toUpperCase()), v])))}` : '';
  const js = `const res = await fetch("${full}", {\n  method: "${method}"${hdJs}${sends ? `,\n  body: JSON.stringify(${body.trim()})` : ''}\n});\nconsole.log(res.status);\n${method === 'DELETE' ? '' : 'console.log(await res.json());'}`.trim();
  const pyHd = Object.keys(hd).filter((k) => k !== 'content-type');
  const py = `import requests\n\nres = requests.${method.toLowerCase()}("${full}"${pyHd.length ? `,\n    headers={${pyHd.map((k) => `"${k.replace(/(^|-)\w/g, (c) => c.toUpperCase())}": "${hd[k]}"`).join(', ')}}` : ''}${sends ? `,\n    json=${pyJson(body)}` : ''})\nprint(res.status_code)${method === 'DELETE' ? '' : '\nprint(res.json())'}`;
  return { js, py };
}
function pyJson(body) {
  const p = parseJSON(body);
  return p.ok ? JSON.stringify(p.value).replace(/\btrue\b/g, 'True').replace(/\bfalse\b/g, 'False').replace(/\bnull\b/g, 'None') : body.trim();
}

/** How to reach a value from the top of some JSON, in JavaScript and Python. */
export function accessPath(keys, root = 'data') {
  let js = root;
  let py = root;
  for (const k of keys) {
    if (typeof k === 'number') {
      js += `[${k}]`;
      py += `[${k}]`;
    } else {
      js += /^[A-Za-z_$][\w$]*$/.test(k) ? `.${k}` : `[${JSON.stringify(k)}]`;
      py += `[${JSON.stringify(k)}]`;
    }
  }
  return { js, py };
}

/** Challenges: [title, hint, check(log)] where log is a list of { method, url, status }. */
export const CHALLENGES = [
  ['Get the list of all students', 'GET /api/students', (log) => log.some((r) => r.method === 'GET' && r.path === '/api/students' && !r.query && r.status === 200)],
  ['Get one student by their id', 'Put the id at the end: GET /api/students/3', (log) => log.some((r) => r.method === 'GET' && /^\/api\/students\/\d+$/.test(r.path) && r.status === 200)],
  ['Get only the students in 7B', 'Add a query: /api/students?class=7B', (log) => log.some((r) => r.method === 'GET' && r.path === '/api/students' && /class=7b/i.test(r.query) && r.status === 200)],
  ['Get a 404 Not Found', 'Ask for a student who isn’t there, like /api/students/99', (log) => log.some((r) => r.status === 404)],
  ['Add a new student', 'POST to /api/students with a body like {"name": "Kai", "class": "7A"}', (log) => log.some((r) => r.method === 'POST' && r.status === 201)],
  ['Send broken JSON and get a 400', 'POST with a body that has a mistake, like single quotes', (log) => log.some((r) => r.status === 400 && /JSON/.test(r.error || ''))],
  ['Read the private marks', `GET /api/marks with the header  Authorization: Bearer ${TOKEN}`, (log) => log.some((r) => r.path === '/api/marks' && r.status === 200)],
];
