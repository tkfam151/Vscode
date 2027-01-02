// Branches at classcode.net/pos/<branch>: their addresses, and that what they keep never meets another shop's.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { isBranch, pagesOf, slugOf, whereIs } from '../docs/pos/page.js';

const kept = new Map();
let limit = Infinity;
globalThis.localStorage = new Proxy({
  getItem: (k) => kept.get(k) ?? null,
  setItem: (k, v) => { let n = String(v).length; for (const [x, y] of kept) if (x !== k) n += y.length; if (n > limit) throw new Error('full'); kept.set(k, String(v)); },
  removeItem: (k) => { kept.delete(k); },
}, { ownKeys: () => [...kept.keys()], getOwnPropertyDescriptor: (_, k) => (kept.has(k) ? { enumerable: true, configurable: true, value: kept.get(k) } : undefined) });
const { addBranch, branchCopy, branchFacts, cleanBranchName, dropBranch, knowsBranch, loadBranches, nameBranch } = await import('../docs/pos/store.js');

test('a branch address never takes one of the page\'s own', () => {
  for (const x of ['siam', 'siam-2', 'a1']) assert.ok(isBranch(x), x);
  for (const x of ['kiosk', 'staff', 'guide', 'app', 'food', 'mascot', 'admin', '', 'a', '-siam', 'siam-', 'Siam', 'si am', '../x', 'สยาม', 'x'.repeat(25), null, 7]) assert.ok(!isBranch(x), String(x));
  for (const dir of fs.readdirSync(new URL('../docs/pos/', import.meta.url), { withFileTypes: true }).filter((d) => d.isDirectory())) assert.ok(!isBranch(dir.name), dir.name);
  assert.equal(slugOf('Siam Square'), 'siam-square');
  assert.equal(slugOf('Café №1!'), 'cafe-no1');
  assert.equal(slugOf('สยาม'), '');
});

test('which page and which shop an address is', () => {
  assert.deepEqual(whereIs('/pos/'), { page: 'all', branch: '', clean: '' });
  assert.deepEqual(whereIs('/pos/kiosk/'), { page: 'kiosk', branch: '', clean: '' });
  assert.deepEqual(whereIs('/pos/kiosk/', '?branch=siam'), { page: 'kiosk', branch: 'siam', clean: '/pos/siam/kiosk/' });
  assert.deepEqual(whereIs('/pos/', '?branch=siam&passprnt_code=0'), { page: 'all', branch: 'siam', clean: '/pos/siam/?passprnt_code=0' });
  assert.equal(whereIs('/pos/', '?branch=kiosk').branch, '');
  assert.equal(whereIs('/pos/', '?branch=../x').branch, '');
  assert.equal(pagesOf('').kiosk, '/pos/kiosk/');
  assert.equal(pagesOf('siam').staff, '/pos/siam/staff/');
});

test('classcode.net sends a branch address to the page, and leaves the others as they were', () => {
  const script = /<script>([^]*?)<\/script>/.exec(fs.readFileSync(new URL('../docs/404.html', import.meta.url), 'utf8'))[1];
  const go = (pathname, search = '', hash = '') => { let to = ''; new Function('location', script)({ pathname, search, hash, replace: (x) => { to = x; } }); return to; };
  assert.equal(go('/pos/siam'), '/pos/?branch=siam');
  assert.equal(go('/pos/Siam/'), '/pos/?branch=siam');
  assert.equal(go('/pos/siam/kiosk'), '/pos/kiosk/?branch=siam');
  assert.equal(go('/pos/siam/staff/', '', '#desk-abc'), '/pos/staff/?branch=siam#desk-abc');
  assert.equal(go('/pos/siam/', '?a=1'), '/pos/?branch=siam&a=1');
  for (const x of ['/pos/app', '/pos/food/', '/pos/siam/other', '/pos/kiosk/x', '/pos/a']) assert.equal(go(x), '', x);
  assert.equal(go('/myschool'), '/?school=myschool');
  assert.equal(go('/show/my-page'), '/show.html?site=my-page');
  assert.equal(go('/a/b'), '');
});

test('a new branch starts with a copy of the menu and nothing else, and deleting it touches no other shop', () => {
  const first = branchCopy('').menu;
  first.items[0] = { ...first.items[0], price: 777, left: 3 };
  localStorage.setItem('mendowa-pos-menu', JSON.stringify(first));
  localStorage.setItem('mendowa-pos-orders', '[{"n":1}]');
  localStorage.setItem('mendowa-pos-pay', '{"live":true,"promptpay":"0812345678"}');
  localStorage.setItem('mendowa-pos-code', '{"hash":"x"}');
  const before = [...kept].filter(([k]) => k !== 'mendowa-pos-branches');
  assert.equal(addBranch({ id: 'siam', name: ' Siam <b> ', menu: branchCopy('').menu }), 'ok');
  assert.equal(addBranch({ id: 'siam-2', name: 'สยาม 2', menu: branchCopy('').menu }), 'ok');
  assert.equal(addBranch({ id: 'siam', name: 'Again', menu: first }), 'full', 'never twice');
  assert.equal(addBranch({ id: 'kiosk', name: 'No', menu: first }), 'full');
  assert.deepEqual(loadBranches(), [{ id: 'siam', name: 'Siam b' }, { id: 'siam-2', name: 'สยาม 2' }]);
  assert.deepEqual([...kept.keys()].filter((k) => k.includes('siam/')).sort(), ['mendowa-pos-siam/menu', 'mendowa-pos-siam/settings']);
  const copy = branchCopy('siam').menu.items[0];
  assert.equal(copy.price, 777);
  assert.equal(copy.left, null, "today's portions stay with the shop that counted them");
  localStorage.setItem('mendowa-pos-siam/days', JSON.stringify({ '2027-01-02': { real: { n: 2, total: 400 }, test: { n: 1 } } }));
  localStorage.setItem('mendowa-pos-siam/orders', JSON.stringify([{ state: 'wait' }, { state: 'paid' }]));
  assert.deepEqual(branchFacts('siam'), { real: 3, sum: 400, test: 1 });
  assert.deepEqual(branchFacts('siam-2'), { real: 0, sum: 0, test: 0 });
  nameBranch('siam', 'Siam Paragon');
  assert.ok(knowsBranch('siam') && !knowsBranch('sima'));
  dropBranch('siam');
  assert.deepEqual(loadBranches().map((x) => x.id), ['siam-2']);
  assert.equal([...kept.keys()].filter((k) => k.startsWith('mendowa-pos-siam/')).length, 0);
  assert.ok(kept.has('mendowa-pos-siam-2/menu'));
  dropBranch('');
  dropBranch('siam-2');
  assert.deepEqual([...kept].filter(([k]) => k !== 'mendowa-pos-branches'), before, 'the first shop is as it was');
  assert.equal(cleanBranchName('a\nb'), 'ab');
});

test('on a full device a branch is made without photos or not at all, and the shop keeps room to write', () => {
  const size = () => [...kept.values()].reduce((n, x) => n + x.length, 0);
  const menu = branchCopy('').menu;
  menu.items[0] = { ...menu.items[0], photo: `data:image/jpeg;base64,${'A'.repeat(60000)}` };
  const was = [...kept];
  limit = size() + 440000;
  assert.equal(addBranch({ id: 'rama', name: 'Rama', menu }), 'bare');
  assert.equal(branchCopy('rama').menu.items[0].photo, '');
  dropBranch('rama');
  limit = size() + 300000;
  assert.equal(addBranch({ id: 'rama', name: 'Rama', menu }), 'full');
  limit = Infinity;
  assert.deepEqual([...kept], was);
});

test('a branch sends nothing to Lumen POS or the CRM', () => {
  const link = fs.readFileSync(new URL('../docs/pos/link.js', import.meta.url), 'utf8');
  assert.match(link, /const call = async \(body\) => \{\n {2}if \(BRANCH\) throw/);
  assert.match(link, /if \(BRANCH\) return Object\.assign\(link, \{ pos: 'no', crm: 'no'/);
  assert.match(link, /if \(BRANCH \|\| busy/);
});
