import test from 'node:test';
import assert from 'node:assert/strict';
import { bitOp, toBits, heapPush, heapPop, loginQuery, looksInjected, newSite, visit, closeBrowser, activeMedia, formRequest } from '../docs/js/lab-kit.js';
import { runApiTests, SAMPLE_TESTS } from '../docs/js/http-sim.js';

test('bitwise', () => {
  assert.equal(bitOp('AND', 0b1100, 0b1010), 0b1000);
  assert.equal(bitOp('OR', 0b1100, 0b1010), 0b1110);
  assert.equal(bitOp('XOR', 0b1100, 0b1010), 0b0110);
  assert.equal(bitOp('NOT', 0b00001111, 0), 0b11110000);
  assert.equal(bitOp('SHL', 0b10000001, 1), 0b00000010);
  assert.equal(bitOp('SHR', 13, 2), 3);
  assert.equal(toBits(5, 8), '00000101');
});

test('heaps', () => {
  let h = [];
  for (const v of [5, 3, 8, 1, 9, 2]) h = heapPush(h, v).heap;
  assert.equal(h[0], 1);
  const out = [];
  while (h.length) {
    const r = heapPop(h);
    out.push(r.top);
    h = r.heap;
  }
  assert.deepEqual(out, [1, 2, 3, 5, 8, 9]);
  const mx = heapPush(heapPush([], 4, true).heap, 7, true);
  assert.equal(mx.heap[0], 7);
  assert.match(mx.steps.join(' '), /swap/);
  assert.equal(heapPop([]).top, undefined);
});

test('sql injection text', () => {
  assert.equal(loginQuery('ploy', 'x'), "SELECT * FROM Users WHERE Username = 'ploy' AND Password = 'x';");
  assert.ok(looksInjected("' OR '1'='1"));
  assert.ok(!looksInjected('ploy'));
});

test('cookies and sessions', () => {
  let s = newSite();
  let r = visit(s, {}, { path: '/login', form: { user: 'ploy', pass: 'cat123' } });
  assert.equal(r.status, 302);
  assert.ok(r.jar.sid);
  r = visit(r.site, r.jar, { path: '/' });
  assert.equal(r.who, 'ploy');
  assert.match(r.req.join('\n'), /Cookie: sid=/);
  assert.equal(visit(r.site, r.jar, { path: '/secret' }).status, 403);
  // a made-up session id gets nobody
  assert.equal(visit(r.site, { sid: { value: 'abc' } }, { path: '/' }).who, null);
  // the unsafe way: change the cookie and you are admin
  const bad = visit(newSite(), { user: { value: 'admin' } }, { path: '/secret', mode: 'name' });
  assert.equal(bad.status, 200);
  assert.deepEqual(closeBrowser(r.jar), {});
  const kept = visit(newSite(), {}, { path: '/login', form: { user: 'sam', pass: 'dog456', remember: 'on' } });
  assert.ok(closeBrowser(kept.jar).sid);
  const out = visit(r.site, r.jar, { path: '/logout' });
  assert.deepEqual(out.jar, {});
  assert.equal(visit(s, {}, { path: '/login', form: { user: 'ploy', pass: 'no' } }).status, 401);
});

test('media queries', () => {
  const css = '@media (max-width: 600px) { a{} } @media (min-width: 601px) and (max-width: 900px) { b{} }';
  assert.deepEqual(activeMedia(css, 500).map((x) => x.active), [true, false]);
  assert.deepEqual(activeMedia(css, 700).map((x) => x.active), [false, true]);
});

test('forms', () => {
  assert.equal(formRequest({ method: 'get', action: '/search', pairs: [['q', 'cats & dogs']] }).url, '/search?q=cats+%26+dogs');
  const p = formRequest({ method: 'POST', action: '/join', pairs: [['name', 'Ploy'], ['year', '7']] });
  assert.equal(p.body, 'name=Ploy&year=7');
  assert.match(p.lines.join('\n'), /Content-Length: 16/);
});

test('api tests', () => {
  const r = runApiTests(SAMPLE_TESTS);
  assert.equal(r.length, 3);
  assert.ok(r.every((t) => t.checks.every((c) => c.ok)), JSON.stringify(r, null, 1));
  const bad = runApiTests('GET /api/students/1\nexpect body.name == "Sam"\nexpect nonsense');
  assert.equal(bad[0].checks[0].ok, false);
  assert.equal(bad[0].checks[0].got, '"Ploy"');
  assert.ok(bad[0].checks[1].problem);
  assert.ok(runApiTests('expect status == 200')[0].checks[0].problem);
});

test('accessibility checks in Check my page', async () => {
  const { checkHtml, checkCss } = await import('../docs/js/webcheck.js');
  const t = (html) => checkHtml(html).filter((x) => x.text.startsWith('♿')).map((x) => x.text);
  assert.equal(t('<a href="a.html">click here</a>').length, 1);
  assert.equal(t('<a href="a.html">the homework sheet</a>').length, 0);
  assert.equal(t('<button></button><button aria-label="Close">×</button>').length, 1);
  assert.equal(t('<label>Age <select></select></label><label for="n">Name</label><textarea id="n"></textarea>').length, 0);
  assert.match(checkCss('h1 { color: yellow; background: #fff; }')[0].text, /contrast/);
  assert.equal(checkCss('h1 { color: #222; background: #fff; }').length, 0);
});

test('python slicing', async () => {
  const { sliceIndexes } = await import('../docs/js/lab-kit.js');
  const s = 'Hello, world';
  const take = (...a) => sliceIndexes(s.length, ...a).map((i) => s[i]).join('');
  assert.equal(take(0, 5), 'Hello');
  assert.equal(take(-5, null), 'world');
  assert.equal(take(null, null, -1), 'dlrow ,olleH');
  assert.equal(take(null, null, 2), 'Hlo ol');
  assert.equal(take(7, 2), '');
  assert.equal(take(-3, -100, -1), 'row ,olleH');
  assert.equal(take(100, null), '');
  assert.throws(() => take(0, 1, 0));
});

test('file paths', async () => {
  const { resolvePath, relativePath } = await import('../docs/js/lab-kit.js');
  assert.equal(resolvePath('pages/about.html', '../images/cat.png'), 'images/cat.png');
  assert.equal(resolvePath('index.html', 'pages/about.html'), 'pages/about.html');
  assert.equal(resolvePath('index.html', '../x.png'), null);
  assert.equal(resolvePath('pages/a/b.html', '/style.css'), 'style.css');
  assert.equal(relativePath('pages/about.html', 'images/cat.png'), '../images/cat.png');
  assert.equal(relativePath('index.html', 'pages/about.html'), 'pages/about.html');
  assert.equal(relativePath('pages/a.html', 'pages/b.html'), 'b.html');
});

test('big-O guess', async () => {
  const { bigOGuess } = await import('../docs/js/lab-kit.js');
  const ns = [1, 2, 4, 8, 16, 32, 64];
  assert.equal(bigOGuess(ns, ns.map(() => 3)), 'O(1)');
  assert.equal(bigOGuess(ns, ns.map((n) => 2 * n + 3)), 'O(n)');
  assert.equal(bigOGuess(ns, ns.map((n) => n * n + n + 2)), 'O(n²)');
  assert.equal(bigOGuess(ns, ns.map((n) => 2 * Math.floor(Math.log2(n)) + 4)), 'O(log n)');
  assert.equal(bigOGuess(ns, ns.map((n) => n ** 3)), 'O(n³)');
});

test('json table', async () => {
  const { jsonTable } = await import('../docs/js/lab-kit.js');
  const t = jsonTable([{ name: 'Ploy', marks: [9, 8], home: { city: 'Bangkok' } }, { name: 'Sam', age: 12 }]);
  assert.deepEqual(t.cols, ['name', 'marks', 'home.city', 'age']);
  assert.deepEqual(t.rows[0], ['Ploy', '9, 8', 'Bangkok', undefined]);
  assert.equal(jsonTable(5), null);
});

test('box model sizes', async () => {
  const { boxSizes } = await import('../docs/js/lab-kit.js');
  assert.deepEqual(boxSizes({ width: 200, padding: 20, border: 5, margin: 10, borderBox: false }), { content: 200, outer: 250, space: 270 });
  assert.deepEqual(boxSizes({ width: 200, padding: 20, border: 5, margin: 10, borderBox: true }), { content: 150, outer: 200, space: 220 });
});

test('html tags, semantic checks and tab order', async () => {
  const { htmlTags, semanticChecks, focusOrder } = await import('../docs/js/lab-kit.js');
  const t = htmlTags('<div class="nav" id=top>\n<a href="/">Home</a><!-- <b> --></div>');
  assert.deepEqual(t.map((x) => x.tag), ['div', 'a']);
  assert.equal(t[0].attrs.id, 'top');
  assert.equal(t[1].line, 2);
  const s = semanticChecks('<div id="header"><h1>Hi</h1></div><h3>Skip</h3><main></main>');
  assert.ok(s.some((x) => /could be a <header>/.test(x.text)));
  assert.ok(s.some((x) => /skipping a level/.test(x.text)));
  assert.ok(s.some((x) => x.ok && /<main>/.test(x.text)));
  assert.ok(s.some((x) => !x.ok && /No <nav>/.test(x.text)));
  const f = focusOrder('<a>no href</a><input type="hidden"><button>Go</button><input tabindex="2" name="b"><a href="/x">X</a><input tabindex="1" name="a"><button disabled>No</button><div tabindex="-1">no</div><div tabindex="0">yes</div>');
  assert.deepEqual(f.map((x) => x.label), ['a', 'b', 'Go', 'X', 'yes']);
});

test('css specificity', async () => {
  const { specificity, specificityWinner } = await import('../docs/js/lab-kit.js');
  assert.deepEqual(specificity('p'), [0, 0, 1]);
  assert.deepEqual(specificity('.warning'), [0, 1, 0]);
  assert.deepEqual(specificity('#title'), [1, 0, 0]);
  assert.deepEqual(specificity('ul li a'), [0, 0, 3]);
  assert.deepEqual(specificity('nav > a:hover'), [0, 1, 2]);
  assert.deepEqual(specificity('a[href^="https"]'), [0, 1, 1]);
  assert.deepEqual(specificity('#main .card p::first-line'), [1, 1, 2]);
  assert.deepEqual(specificity('.card:not(.done)'), [0, 2, 0]);
  assert.deepEqual(specificity('li:nth-child(2n+1)'), [0, 1, 1]);
  assert.deepEqual(specificity(':where(#x) p'), [0, 0, 1]);
  assert.deepEqual(specificity('*'), [0, 0, 0]);
  assert.equal(specificityWinner('#a', '.b.c.d'), 1);
  assert.equal(specificityWinner('p', 'div p'), 2);
  assert.equal(specificityWinner('.a', '.b'), 0);
});

test('range values and set operations', async () => {
  const { rangeValues, setOp } = await import('../docs/js/lab-kit.js');
  assert.deepEqual(rangeValues(0, 5), [0, 1, 2, 3, 4]);
  assert.deepEqual(rangeValues(2, 10, 3), [2, 5, 8]);
  assert.deepEqual(rangeValues(10, 0, -3), [10, 7, 4, 1]);
  assert.deepEqual(rangeValues(5, 1), []);
  assert.throws(() => rangeValues(0, 5, 0));
  assert.deepEqual(setOp([1, 2, 3], [2, 3, 4], '|'), [1, 2, 3, 4]);
  assert.deepEqual(setOp([1, 2, 3], [2, 3, 4], '&'), [2, 3]);
  assert.deepEqual(setOp([1, 2, 3], [2, 3, 4], '-'), [1]);
  assert.deepEqual(setOp([1, 2, 3], [2, 3, 4], '^'), [1, 4]);
});

test('validation, page speed and sitemaps', async () => {
  const { validateValue, pageLoad, sitemapCheck } = await import('../docs/js/lab-kit.js');
  const age = { presence: true, type: 'integer', min: 11, max: 18 };
  assert.ok(validateValue('13', age).every((c) => c.ok));
  assert.equal(validateValue('', age).length, 1);
  assert.equal(validateValue('', age)[0].ok, false);
  assert.deepEqual(validateValue('9', age).filter((c) => !c.ok).map((c) => c.check), ['Range']);
  assert.deepEqual(validateValue('12.5', age).filter((c) => !c.ok).map((c) => c.check), ['Type']);
  assert.equal(validateValue('a@b.co', { format: 'email' })[0].ok, true);
  assert.equal(validateValue('a@b', { format: 'email' })[0].ok, false);
  assert.equal(validateValue('abc', { minLen: 8 })[0].ok, false);
  const r = pageLoad([{ kb: 500 }, { kb: 500 }], 8, 100, 6);
  assert.equal(r.totalKb, 1000);
  assert.equal(r.rounds, 1);
  assert.equal(r.seconds, 1.2);
  const s = sitemapCheck({ 'index.html': ['about.html', 'shop.html'], 'about.html': ['index.html'], 'old.html': ['gone.html'], 'shop.html': ['cart.html'] });
  assert.deepEqual(s.orphans, ['old.html']);
  assert.deepEqual(s.broken, [['shop.html', 'cart.html'], ['old.html', 'gone.html']]);
  assert.equal(s.reached.length, 3);
});

test('sql joins', async () => {
  const { sqlJoin } = await import('../docs/js/lab-kit.js');
  const S = [[1, 'Ploy'], [2, 'Sam'], [3, 'Aiko']];
  const C = [[1, 'Robotics'], [3, 'Chess'], [3, 'Coding'], [5, 'Drama']];
  assert.equal(sqlJoin(S, C, 0, 0, 'INNER').length, 3);
  const left = sqlJoin(S, C, 0, 0, 'LEFT');
  assert.equal(left.length, 4);
  assert.deepEqual(left.find((r) => r[0] === 2), [2, 'Sam', null, null]);
  const right = sqlJoin(S, C, 0, 0, 'RIGHT');
  assert.equal(right.length, 4);
  assert.deepEqual(right.at(-1), [null, null, 5, 'Drama']);
});

test('sql group by', async () => {
  const { sqlGroup } = await import('../docs/js/lab-kit.js');
  const rows = [['Ploy', 'Blue', 12], ['Sam', 'Red', 7], ['Aiko', 'Blue', 9], ['Ben', 'Green', 4]];
  const g = sqlGroup(rows, 1, 2);
  assert.deepEqual(g.map((x) => [x.key, x.count, x.sum]), [['Blue', 2, 21], ['Green', 1, 4], ['Red', 1, 7]]);
  assert.equal(g[0].avg, 10.5);
  const h = sqlGroup(rows, 1, 2, (x) => x.count > 1);
  assert.deepEqual(h.filter((x) => x.kept).map((x) => x.key), ['Blue']);
});
