// 🔒 classcode.net/pos, with its pages /pos/kiosk and /pos/staff, is for owners who are signed in on ClassCode. School admins, teachers, students
// and visitors go to classcode.net. The page itself is loaded only after the check, so nothing of it shows first.
// The role comes from the database (profiles, under Row Level Security), not from anything kept in the browser.
// This keeps people out of the page; like every file on the site, its code can still be read by its address.
import { backend, demoMode } from '../js/backend.js';
import { PAGE } from './page.js';

const leave = () => location.replace('/');

// signed out in another tab, or came back with the Back button: check again
addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
addEventListener('storage', (e) => { if (e.key === null || (/^sb-.*-auth-token$/.test(e.key) && !e.newValue)) leave(); });

// "Try the demo" has a pretend owner anyone can be, so it doesn't count. No answer counts as no.
const slow = new Promise((no) => setTimeout(no, 15000, null));
const me = demoMode ? null : await Promise.race([backend.init().catch(() => null), slow]);
if (me?.role === 'owner') await import(PAGE === 'guide' ? './guidepage.js' : PAGE === 'all' && /^#(kitchen|ready)-/.test(location.hash) ? './board.js' : './pos.js');
else leave();
