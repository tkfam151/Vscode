// 🔒 classcode.net/pos, with its pages /pos/kiosk and /pos/staff, is for owners who are signed in on ClassCode. School admins, teachers, students
// and visitors go to classcode.net. The page itself is loaded only after the check, so nothing of it shows first.
// The role comes from the database (profiles, under Row Level Security), not from anything kept in the browser.
// This keeps people out of the page; like every file on the site, its code can still be read by its address.
import { backend, demoMode } from '../js/backend.js';
import { BRANCH, PAGE } from './page.js';
import { fromHome } from './full.js';

const leave = () => location.replace('/');

// signed out in another tab, or came back with the Back button: check again
addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
addEventListener('storage', (e) => { if (e.key === null || (/^sb-.*-auth-token$/.test(e.key) && !e.newValue)) leave(); });

// "Try the demo" has a pretend owner anyone can be, so it doesn't count. No answer counts as no.
const slow = new Promise((no) => setTimeout(no, 15000, null));
/** Someone is signed in, though ClassCode couldn't say who: no internet just now, so no form. */
const signedIn = async () => !!(await backend.deviceSession?.().catch(() => null));
const me = demoMode ? null : await Promise.race([backend.init().catch(() => null), slow]);
const start = () => import(PAGE === 'guide' ? './guidepage.js' : PAGE === 'all' && /^#(kitchen|ready)-/.test(location.hash) ? './board.js' : './pos.js');
/** A branch that isn't on this device gets its door first. A staff page that only looks after another device needs nothing here. */
async function open() {
  if (BRANCH && !/^#(kitchen|ready)-/.test(location.hash)) {
    const { knowsBranch, loadDesk } = await import('./store.js');
    if (!knowsBranch() && !(PAGE === 'staff' && (/^#desk-/.test(location.hash) || loadDesk()))) return (await import('./branchdoor.js')).branchDoor(start);
  }
  return start();
}
if (me?.role === 'owner') await open();
// an app of its own, and nobody is signed in there yet (appdoor.js). Anyone but an owner still goes to classcode.net.
else if (!me && !demoMode && fromHome() && !(await signedIn())) (await import('./appdoor.js')).appDoor((user) => (user?.role === 'owner' ? open() : leave()));
else leave();
