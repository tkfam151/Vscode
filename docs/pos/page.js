// 🚪 classcode.net/pos: which page this is, and of which shop. /pos/kiosk is for customers and /pos/staff for staff; /pos
// is both in one, with the staff side behind its button. /pos/guide is the picture guide for the wall.
// A branch has the same pages under its own name: /pos/siam, /pos/siam/kiosk, /pos/siam/staff. There are no such files,
// so the site's 404.html sends them here as ?branch=siam, and the address is put back at once.
const OURS = ['kiosk', 'staff', 'guide', 'app', 'food', 'mascot', 'index', 'pos', 'admin', 'kitchen', 'ready'];
/** Can this be a branch's address? 2 to 24 small letters, numbers and dashes, and none of this page's own. */
export const isBranch = (x) => typeof x === 'string' && /^[a-z0-9][a-z0-9-]{0,22}[a-z0-9]$/.test(x) && !OURS.includes(x);
/** An address made from a name. '' when nothing of it can be used, as with a Thai name. */
export const slugOf = (name) => String(name ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24).replace(/^-+|-+$/g, '');

/** { page, branch, clean } of an address. `clean` is the address to show. */
export function whereIs(path, search = '') {
  const page = /\/pos\/(kiosk|staff|guide)(\/|$)/.exec(path)?.[1] || 'all';
  const q = new URLSearchParams(search);
  const asked = q.get('branch');
  q.delete('branch');
  const branch = isBranch(asked) ? asked : '';
  const rest = q.toString();
  return { page, branch, clean: branch ? `/pos/${branch}/${page === 'all' ? '' : `${page}/`}${rest && `?${rest}`}` : '' };
}
const at = globalThis.location ? whereIs(location.pathname, location.search) : { page: 'all', branch: '', clean: '' };
if (at.clean) history.replaceState(history.state, '', at.clean + location.hash);

export const PAGE = at.page;
/** '' is the first shop, at /pos. */
export const BRANCH = at.branch;
/** The pages of a shop. */
export const pagesOf = (branch) => { const home = branch ? `/pos/${branch}/` : '/pos/'; return { home, kiosk: `${home}kiosk/`, staff: `${home}staff/`, guide: `${home}guide/` }; };
export const { home: HOME, kiosk: KIOSK, staff: STAFF, guide: GUIDE } = pagesOf(BRANCH);
