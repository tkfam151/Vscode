// 🖥 classcode.net/pos: filling the whole screen. Only staff switch it on or off (staff.js).
// What a page can and can't do on an iPad: Safari lets it fill the screen after a tap, but always keeps a way out,
// a swipe down or the X in the corner. So the page can't lock a customer in. It can only notice that someone left.
// A page opened from the Home Screen has no browser bars and no X. Guided Access, the iPad's own lock, does the rest.
const root = document.documentElement;
const ask = root.requestFullscreen || root.webkitRequestFullscreen; // iPads before 16.4 know only the second name
const leave = document.exitFullscreen || document.webkitExitFullscreen;

export const canFull = () => !!ask && (document.fullscreenEnabled ?? document.webkitFullscreenEnabled) !== false;
export const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
// how a page looks when it runs as an app of its own: from the Home Screen or the Dock, or in a window without a
// browser's bars. `fullscreen` is also a browser that someone filled the screen with, like F11 or the Mac's green button.
const MODES = ['standalone', 'minimal-ui', 'window-controls-overlay', 'fullscreen'].map((m) => matchMedia(`(display-mode: ${m})`));
/** Opened as an app, or the screen was filled without this page asking: nothing to ask the browser for. */
export const fromHome = () => navigator.standalone === true || MODES.some((m, i) => m.matches && (i < 3 || !isFull()));
/** Must be called straight from a tap. Says whether it worked. */
export async function goFull() {
  if (isFull() || fromHome()) return true;
  if (!canFull()) return false;
  try { await ask.call(root); } catch { return false; }
  return true;
}
export const leaveFull = async () => { if (isFull()) try { await leave.call(document); } catch { /* already out */ } };
export const onFull = (run) => { for (const ev of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(ev, run); for (const m of MODES) m.addEventListener?.('change', run); };
