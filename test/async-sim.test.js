import test from 'node:test';
import assert from 'node:assert/strict';
import { runEventLoop, ASYNC_EXAMPLES, sameOrder } from '../docs/js/async-sim.js';
import { escapeHtml, xssRisks } from '../docs/js/lab-kit.js';

/** Runs the example's real JavaScript in Node and collects what it prints. */
async function realOrder(code) {
  const out = [];
  const log = (x) => out.push(String(x));
  new Function('console', code)({ log });
  await new Promise((r) => setTimeout(r, 150));
  return out;
}

test('every example matches what JavaScript really prints', async () => {
  for (const [name, code, program] of ASYNC_EXAMPLES) assert.deepEqual(runEventLoop(program).out, await realOrder(code), name);
});

test('event loop steps show the queues', () => {
  const { out, steps } = runEventLoop(ASYNC_EXAMPLES[1][2]);
  assert.deepEqual(out, ['1', '4', '3', '2']);
  const end = steps.find((s) => /script has finished/.test(s.what));
  assert.deepEqual(end.micro, ['.then function']);
  assert.deepEqual(end.tasks, ['setTimeout 0 ms']);
  assert.deepEqual(steps.at(-1).stack, []);
  assert.throws(() => runEventLoop([{ await: true }]), /async function/);
});

test('order guesses', () => {
  assert.ok(sameOrder('1, 4 3,2', ['1', '4', '3', '2']));
  assert.ok(!sameOrder('1 3 4 2', ['1', '4', '3', '2']));
  assert.ok(!sameOrder('1 4 3', ['1', '4', '3', '2']));
});

test('xss helpers', () => {
  assert.equal(escapeHtml(`<b onclick="x">'hi' & bye</b>`), '&lt;b onclick=&quot;x&quot;&gt;&#39;hi&#39; &amp; bye&lt;/b&gt;');
  assert.equal(xssRisks('Great lesson!').length, 0);
  assert.equal(xssRisks('<b>bold</b>').length, 0);
  assert.match(xssRisks("<script>alert('hi')</script>")[0], /script/);
  assert.match(xssRisks('<img src=x onerror="alert(1)">')[0], /onerror/);
  assert.match(xssRisks('<a href="javascript:alert(1)">prize</a>').join(), /javascript:/);
});

test('search and share preview', async () => {
  const { pageMeta, previewTips } = await import('../docs/js/webcheck.js');
  const m = pageMeta(`<title>Year 9 Python club</title><!-- <meta name="description" content="old"> -->
<meta content="Learn Python every Friday after school in room 204. All years are welcome to join." name='description'>
<meta property="og:image" content="https://example.com/club.png"><meta property="og:title" content="Python club">`);
  assert.equal(m.title, 'Year 9 Python club');
  assert.match(m.description, /^Learn Python/);
  assert.equal(m.ogImage, 'https://example.com/club.png');
  assert.deepEqual(previewTips(m), []);
  const bare = previewTips(pageMeta('<h1>Hi</h1>'));
  assert.equal(bare.length, 3);
  assert.match(previewTips(pageMeta(`<title>${'x'.repeat(70)}</title>`))[0], /70 letters/);
});
