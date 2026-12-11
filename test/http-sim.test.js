import test from 'node:test';
import assert from 'node:assert/strict';
import { newApi, request, parseJSON, splitUrl, accessPath, rawRequest, asCode, CHALLENGES } from '../docs/js/http-sim.js';

test('GET lists, one, filter and 404', () => {
  const api = newApi();
  assert.equal(JSON.parse(request(api, { url: '/api/students' }).body).length, 5);
  assert.equal(JSON.parse(request(api, { url: '/api/students/3' }).body).name, 'Aiko');
  assert.equal(JSON.parse(request(api, { url: '/api/students?class=7b' }).body).length, 2);
  assert.equal(request(api, { url: '/api/students/99' }).status, 404);
  assert.equal(request(api, { url: '/nope' }).status, 404);
  assert.equal(JSON.parse(request(api, { url: '/api/classes/7A/students' }).body).length, 3);
});

test('POST, PUT, DELETE change a copy only', () => {
  const api = newApi();
  const r = request(api, { method: 'POST', url: '/api/students', body: '{"name":"Kai","class":"7b"}' });
  assert.equal(r.status, 201);
  assert.equal(r.headers.Location, '/api/students/6');
  assert.equal(api.students.length, 5);
  assert.equal(r.api.students.length, 6);
  const p = request(r.api, { method: 'PUT', url: '/api/students/6', body: '{"name":"Kaito"}' });
  assert.equal(JSON.parse(p.body).name, 'Kaito');
  const d = request(p.api, { method: 'DELETE', url: '/api/students/6' });
  assert.equal(d.status, 204);
  assert.equal(d.body, '');
  assert.equal(d.api.students.length, 5);
});

test('errors: bad JSON, bad class, method, token', () => {
  const api = newApi();
  const bad = request(api, { method: 'POST', url: '/api/students', body: "{'name': 'x'}" });
  assert.equal(bad.status, 400);
  assert.match(JSON.parse(bad.body).error, /double quotes/);
  assert.equal(request(api, { method: 'POST', url: '/api/students', body: '{"name":"x","class":"9Z"}' }).status, 400);
  const m = request(api, { method: 'DELETE', url: '/api/students' });
  assert.equal(m.status, 405);
  assert.equal(m.headers.Allow, 'GET, POST');
  assert.equal(request(api, { url: '/api/marks' }).status, 401);
  assert.equal(request(api, { url: '/api/marks', headers: 'Authorization: Bearer letmein' }).status, 200);
});

test('JSON hints, paths and code', () => {
  assert.equal(parseJSON('{"a": 1}').ok, true);
  assert.match(parseJSON('{"a": 1,}').message, /comma/);
  assert.match(parseJSON('{name: 1}').message, /double quotes/);
  assert.match(parseJSON('{"a": 1').message, /ends too soon|Unexpected/);
  assert.deepEqual(splitUrl('https://school.example/api/students/?class=7A'), { path: '/api/students', query: { class: '7A' } });
  assert.deepEqual(accessPath(['classes', 0, 'my key']), { js: 'data.classes[0]["my key"]', py: 'data["classes"][0]["my key"]' });
  assert.match(rawRequest({ method: 'POST', url: '/api/students', body: '{"name":"Kai"}' }), /^POST \/api\/students HTTP\/1\.1\nHost: school\.example\nContent-Type: application\/json\n\n\{"name":"Kai"\}$/);
  const c = asCode({ method: 'POST', url: '/api/students', body: '{"ok": true}' });
  assert.match(c.js, /fetch\("https:\/\/school\.example\/api\/students"/);
  assert.match(c.py, /json=\{"ok": True\}|json=\{"ok":True\}/);
  const log = [{ method: 'GET', path: '/api/students', query: '', status: 200 }];
  assert.equal(CHALLENGES[0][2](log), true);
  assert.equal(CHALLENGES[1][2](log), false);
});
