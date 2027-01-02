// 🚪 classcode.net/pos/<branch> on a device that doesn't have that branch. With the code from the Admin tab it is
// fetched from the other device (branches.js); without it, the page says how to get it here. Nothing is made up: a
// wrong address never becomes a new shop.
import { cleanMenu } from './menu.js';
import { cleanMap } from './map.js';
import { isRoom } from './lock.js';
import { BRANCH } from './page.js';
import { addBranch, cleanBranchName } from './store.js';
import { staffWords } from './words.js';

const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const both = (k, ...a) => ['en', 'th'].map((l) => { const x = staffWords(l)[k]; return typeof x === 'function' ? x(...a) : x; });

/** Shows the door. `open()` starts the page once the branch is here. */
export function branchDoor(open) {
  const code = /^#copy-(\w+)$/.exec(location.hash)?.[1];
  history.replaceState(null, '', location.pathname);
  addEventListener('hashchange', () => location.reload(), { once: true }); // scanned while this page was already open
  document.title = 'Mendowa';
  const show = (head, body) => {
    document.body.innerHTML = `<style>
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #f7f3ec; color: #1a1714; font: 17px/1.45 "Helvetica Neue", Helvetica, Arial, "Noto Sans Thai", sans-serif; }
    main { box-sizing: border-box; width: min(520px, calc(100vw - 32px)); padding: 30px 28px; border-radius: 26px; background: #fff; text-align: center; box-shadow: 0 1px 2px #3a2f2014, 0 6px 20px #3a2f2012; }
    img { width: 84px; height: 84px; } h1 { margin: 12px 0 4px; font-size: 24px; } h1 small { display: block; font-size: 18px; font-weight: 600; } p { margin: 12px 0 0; color: #655c50; }
    a, button { display: block; box-sizing: border-box; width: 100%; margin-top: 18px; padding: 14px; border: 0; border-radius: 14px; font: inherit; font-weight: 700; background: #0b7d4b; color: #fff; text-decoration: none; cursor: pointer; }
    progress { width: 100%; height: 10px; margin-top: 22px; accent-color: #b6976b; }
  </style><main><img src="logo-mark.png" alt="Mendowa" width="300" height="300"><h1>${esc(head[0])}<small lang="th">${esc(head[1])}</small></h1>${body}</main>`;
  };
  const say = (x) => `<p>${esc(x[0])}</p><p lang="th">${esc(x[1])}</p>`;
  const help = (why) => show(both(why, BRANCH), `${say(both('bdHow'))}<a href="/pos/staff/">${both('brFirst').map(esc).join(' · ')}</a>`);
  if (!isRoom(code)) return help('bdNone');

  show(both('bdGetting'), '<progress></progress>');
  let room = null;
  let got = null;
  let tries = 0;
  let over = false;
  const photos = new Map();
  const missing = () => Object.keys(got.own).filter((id) => !photos.has(id));
  const end = () => { over = true; clearInterval(timer); setTimeout(() => room?.close(), 1500); };
  function done() {
    if (over || missing().length) return;
    const withPhotos = (list) => list.map((x) => (photos.has(x.id) ? { ...x, photo: photos.get(x.id) } : x));
    const menu = cleanMenu({ ...got.menu, items: withPhotos(got.menu.items), extras: withPhotos(got.menu.extras) });
    const went = menu ? addBranch({ id: BRANCH, name: got.name, menu, map: got.map, tables: got.tables }) : 'full';
    if (went === 'full') { end(); return help('bdFull'); }
    room.send('copy-done', {});
    end();
    show(both('bdReady', got.name), `<button id="go">${both('bdStart').map(esc).join(' · ')}</button>`);
    document.getElementById('go').onclick = () => { document.body.innerHTML = ''; open(); };
    return undefined;
  }
  const ask = () => { tries += 1; if (tries > 12) { end(); return help('bdLost'); } return got ? room?.send('copy-photos', { ids: missing().slice(0, 30) }) : room?.send('copy-hello', {}); };
  const timer = setInterval(() => { if (room) ask(); else tries += 1; }, 5000);
  import('./room.js').then(({ joinRoom }) => joinRoom(code, (kind, x) => {
    if (over) return;
    if (kind === 'open') { if (room) ask(); return; }
    if (kind === 'copy' && !got && x?.id === BRANCH) {
      const menu = cleanMenu(x.menu);
      if (!menu) return;
      got = { name: cleanBranchName(x.name) || BRANCH, menu, map: cleanMap(x.map), tables: x.tables, own: x.own && typeof x.own === 'object' ? x.own : {} };
      tries = 0;
      if (missing().length) ask(); else done();
    }
    if (kind === 'copy-photo' && got && Object.hasOwn(got.own, x?.id) && typeof x.photo === 'string') { photos.set(x.id, x.photo); tries = 0; const bar = document.querySelector('progress'); if (bar) { bar.max = Object.keys(got.own).length; bar.value = photos.size; } done(); }
  })).then((r) => { room = r; ask(); });
  return undefined;
}
