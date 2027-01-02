// 📲 classcode.net/pos: each page as an app of its own. /pos, /pos/kiosk and /pos/staff each have a name and an icon
// (app/), so they can stand side by side on a Home Screen or in a Dock. An app fills its window by itself (full.js),
// and keeps its own sign-in, menu and settings on an iPad.
import { BRANCH, PAGE } from './page.js';
import { deviceKind } from './printers.js';

const APP = { all: 'all', kiosk: 'kiosk', staff: 'staff' }[PAGE];
let offer = null; // what Chrome and Edge hand over when they can install the page with one tap
let told = () => {};

/** Tells the browser the app's name and icon. Only once the owner check has passed (pos.js). */
export function asApp() {
  if (!APP) return;
  // a manifest names one address to open, which is the first shop's. Without one a branch's app opens where it was added.
  if (BRANCH) for (const name of ['apple-mobile-web-app-capable', 'mobile-web-app-capable']) document.head.append(Object.assign(document.createElement('meta'), { name, content: 'yes' }));
  for (const [rel, href] of [...(BRANCH ? [] : [['manifest', `app/${APP}.webmanifest`]]), ['apple-touch-icon', `app/${APP}-apple.png`]]) document.head.append(Object.assign(document.createElement('link'), { rel, href }));
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e; told(); });
  addEventListener('appinstalled', () => { offer = null; told(); });
}
export const canInstall = () => !!offer;
export const onOffer = (run) => { told = run; };
/** Straight from a tap: the browser's own question. */
export async function install() {
  const e = offer;
  offer = null;
  await e?.prompt().catch(() => {});
  told();
}

/** How to add it by hand here: 'ipad' · 'mac' for Safari · 'chrome' for Chrome and Edge · 'android'. */
export function byHand(nav = navigator) {
  const kind = deviceKind(nav);
  if (kind === 'ios') return 'ipad';
  if (kind === 'android') return 'android';
  return kind === 'mac' && !/Chrome|Edg|Firefox/.test(nav.userAgent || '') ? 'mac' : 'chrome';
}
