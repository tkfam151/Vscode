import test from 'node:test';
import assert from 'node:assert/strict';
import { DAILY_TOKENS, limitFor, dayIn, tokensLeft, replyTokens, usedTokens, buildMessages, MAX_REPLY, MAX_REPLY_EDIT, workspaceText, isStaff } from '../supabase/functions/ai-helper/limits.js';

test('daily limits by role', () => {
  assert.equal(limitFor('student'), 30000);
  assert.equal(limitFor('teacher'), 60000);
  assert.equal(limitFor('admin'), 60000);
  assert.equal(limitFor('owner'), null);
  assert.equal(limitFor('someone'), DAILY_TOKENS.student);
});

test('the day resets at midnight Bangkok time', () => {
  assert.equal(dayIn('Asia/Bangkok', new Date('2026-12-13T16:59:00Z')), '2026-12-13');
  assert.equal(dayIn('Asia/Bangkok', new Date('2026-12-13T17:00:00Z')), '2026-12-14');
});

test('tokens left and reply length', () => {
  assert.equal(tokensLeft(30000, 1000), 29000);
  assert.equal(tokensLeft(30000, 40000), 0);
  assert.equal(tokensLeft(null, 99999), null);
  assert.equal(replyTokens(null), MAX_REPLY);
  assert.equal(replyTokens(200), 200);
  assert.equal(replyTokens(999999), MAX_REPLY);
  assert.equal(usedTokens({ total_tokens: 321 }, 0, 0), 321);
  assert.equal(usedTokens(null, 40, 40), 20);
});

test('messages sent to the model', () => {
  const m = buildMessages({ role: 'student', history: [{ role: 'user', text: 'hi' }, { role: 'model', text: 'hello' }, { role: 'user', text: ' ' }], question: 'why?', file: 'main.py', code: 'print(1' });
  assert.equal(m[0].role, 'system');
  assert.match(m[0].content, /students/);
  assert.deepEqual(m.slice(1, 3).map((x) => x.role), ['user', 'assistant']);
  assert.equal(m.length, 4);
  assert.match(m[3].content, /why\?[\s\S]*main\.py[\s\S]*print\(1/);
  assert.match(buildMessages({ role: 'teacher', question: 'x' })[0].content, /teachers/);
  assert.equal(buildMessages({ role: 'student', history: Array.from({ length: 20 }, () => ({ role: 'user', text: 'a' })), question: 'q' }).length, 10);
});

test('tokens line in the AI helper panel', async () => {
  const { tokensLine } = await import('../docs/js/aihelper.js');
  assert.equal(tokensLine({ limit: null, left: null }), 'Unlimited AI tokens ✨');
  assert.equal(tokensLine({ limit: 30000, left: 12345 }), '12,345 of 30,000 AI tokens left today');
  assert.match(tokensLine({ limit: 30000, left: 0 }), /No AI tokens left today/);
});

test('PDF text goes only with teachers\' and owners\' questions', () => {
  const pdf = { name: 'unit.pdf', text: 'Loops worksheet' };
  assert.match(buildMessages({ role: 'teacher', question: 'q', pdf }).at(-1).content, /unit\.pdf[\s\S]*Loops worksheet/);
  assert.match(buildMessages({ role: 'owner', question: 'q', pdf }).at(-1).content, /Loops worksheet/);
  assert.doesNotMatch(buildMessages({ role: 'student', question: 'q', pdf }).at(-1).content, /Loops worksheet/);
  assert.equal(buildMessages({ role: 'teacher', question: 'q', pdf: { text: 'x'.repeat(50000) } }).at(-1).content.length < 31000, true);
});

test('file names for saved code', async () => {
  const { fileNameFor } = await import('../docs/js/aihelper.js');
  assert.equal(fileNameFor('python'), 'ai_code.py');
  assert.equal(fileNameFor('html', 2), 'ai_code_2.html');
  assert.equal(fileNameFor('js'), 'ai_code.js');
  assert.equal(fileNameFor(''), 'ai_code.txt');
});

test('PDF text is ignored for unknown roles', () => {
  const m = buildMessages({ role: 'starter', question: 'q', pdf: { name: 'a.pdf', text: 'SECRET' } });
  assert.ok(!m.at(-1).content.includes('SECRET'));
});

test('workspace files go only to staff, with the editing rules', () => {
  const ws = { name: 'model workspace of Domain Expansion', files: [{ path: 'main.py', code: 'print(1)' }] };
  const t = buildMessages({ role: 'teacher', question: 'make a file', workspace: ws });
  assert.match(t[0].content, /file=PATH/);
  assert.match(t.at(-1).content, /Domain Expansion/);
  assert.match(t.at(-1).content, /--- main\.py ---\nprint\(1\)/);
  for (const role of ['student', 'starter', undefined]) {
    const m = buildMessages({ role, question: 'q', workspace: ws });
    assert.doesNotMatch(m[0].content, /file=PATH/);
    assert.doesNotMatch(m.at(-1).content, /print\(1\)/);
  }
  assert.ok(isStaff('owner') && !isStaff('student'));
});

test('workspace text is capped and lists an empty workspace', () => {
  assert.match(workspaceText([], 'X'), /no files yet/);
  const big = workspaceText(Array.from({ length: 10 }, (_, i) => ({ path: `f${i}.py`, code: 'x'.repeat(5000) })));
  assert.ok(big.length < 26000);
  assert.match(big, /f9\.py --- \(not shown\)/);
});

test('reply size is larger when the AI writes files', () => {
  assert.equal(replyTokens(null, MAX_REPLY_EDIT), MAX_REPLY_EDIT);
  assert.equal(replyTokens(100, MAX_REPLY_EDIT), 100);
  assert.equal(replyTokens(null), MAX_REPLY);
});

test('file blocks in an answer are found and labelled', async () => {
  const { fileBlocks, labelFileBlocks } = await import('../docs/js/aihelper.js');
  const reply = 'Here it is.\n\n```python file=capstone/main.py\nprint("hi")\n```\n\nAnd:\n```md file="./README.md"\n# Read me\n```\n```python\nnot a file\n```';
  assert.deepEqual(fileBlocks(reply), [
    { lang: 'python', path: 'capstone/main.py', code: 'print("hi")\n' },
    { lang: 'md', path: 'README.md', code: '# Read me\n' },
  ]);
  const shown = labelFileBlocks(reply);
  assert.match(shown, /\*\*📄 capstone\/main\.py\*\*\n\n```python\nprint/);
  assert.doesNotMatch(shown, /file=/);
  assert.deepEqual(fileBlocks('no code'), []);
});

test('file blocks may hold code blocks of their own, and a cut-off file is reported', async () => {
  const { fileBlocks, labelFileBlocks } = await import('../docs/js/aihelper.js');
  const readme = '# Capstone\n\n## Run it\n```bash\npython main.py\n```\n\n## Files\n```\nmain.py\n```\nDone.\n';
  const four = `Made it.\n\n\`\`\`\`markdown file=README.md\n${readme}\`\`\`\`\n\nThen:\n\`\`\`\`python file=main.py\nprint(1)\n\`\`\`\``;
  assert.deepEqual(fileBlocks(four), [
    { lang: 'markdown', path: 'README.md', code: readme },
    { lang: 'python', path: 'main.py', code: 'print(1)\n' },
  ]);
  assert.match(labelFileBlocks(four), /\*\*📄 README\.md\*\*\n\n````markdown\n# Capstone/);
  // three backticks: a ```bash block inside is kept, and the bare ``` after it closes that block, not the file
  const three = '```md file=NOTES.md\nRun:\n```bash\nls\n```\nend\n```\n';
  assert.deepEqual(fileBlocks(three), [{ lang: 'md', path: 'NOTES.md', code: 'Run:\n```bash\nls\n```\nend\n' }]);
  // the answer stopped before the file ended
  assert.deepEqual(fileBlocks('````python file=a.py\nprint(1)\n````\n````md file=GUIDE.md\n# Half'), [
    { lang: 'python', path: 'a.py', code: 'print(1)\n' },
    { lang: 'md', path: 'GUIDE.md', code: '', cut: true },
  ]);
});
