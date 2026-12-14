// ⌨ Keyboard access, on every page.
//
// 1. A "Skip to main content" link: the first thing Tab reaches. It jumps past the
//    top bar to the page's main area (in the workspace: into the code editor).
// 2. Escape closes an open dialog box with its own close button.
// 3. pressable(el): lets something that isn't a real button (a file in the file
//    list, a line in a puzzle, a cell in a lab grid) be reached with Tab and pressed
//    with Enter or Space, like a button. If the press redraws the list, the
//    keyboard focus stays on the same item (give it an id).
//      pressable(el, { id, label, pointer: true, onDelete })
//      pointer: the item reacts to pointerdown (painting), not click
//      onDelete: what the Delete key does (removing a gate in the logic lab)

// press(id, label, pointer): the same, as attributes for h('div', { ...press(id) })
export const press = (id, label, pointer) => ({ tabindex: '0', role: 'button', 'data-press': pointer ? 'pointer' : 'click', 'data-press-id': id == null ? null : String(id), 'aria-label': label || null });

const NATIVE = 'a[href], button, input, select, textarea, summary, [contenteditable="true"]';

export function pressable(el, { id, label, pointer, onDelete } = {}) {
  if (!el) return el;
  if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '0');
  if (!el.hasAttribute('role')) el.setAttribute('role', 'button');
  el.dataset.press = pointer ? 'pointer' : 'click';
  if (id != null) el.dataset.pressId = String(id);
  if (label) el.setAttribute('aria-label', label);
  if (onDelete) el.addEventListener('keydown', (e) => (e.key === 'Delete' || e.key === 'Backspace') && (e.preventDefault(), onDelete()));
  return el;
}

const fire = (el, type, Kind = MouseEvent) => el.dispatchEvent(new Kind(type, { bubbles: true, cancelable: true, composed: true }));

if (typeof document !== 'undefined') document.addEventListener('keydown', (e) => {
  if ((e.key !== 'Enter' && e.key !== ' ') || e.altKey || e.ctrlKey || e.metaKey) return;
  const el = e.target;
  if (!(el instanceof Element) || !el.dataset?.press || el.matches(NATIVE)) return;
  e.preventDefault();
  const id = el.dataset.pressId;
  const scope = el.parentElement?.closest('ul, ol, table, svg, [role="tablist"], .card, main, body') || document.body;
  if (el.dataset.press === 'pointer') {
    const P = typeof PointerEvent === 'function' ? PointerEvent : MouseEvent;
    fire(el, 'pointerdown', P);
    fire(el.isConnected ? el : document, 'pointerup', P); // a redraw may have replaced it
  } else fire(el, 'click');
  // the press may have redrawn the list: put the focus back on the same item
  if (id != null)
    requestAnimationFrame(() => {
      // only when the focus was lost (the item was redrawn), not when the press moved it on purpose
      const now = document.activeElement;
      if (now && now !== document.body && now.isConnected) return;
      const again = [...(scope.isConnected ? scope : document).querySelectorAll('[data-press-id]')].find((x) => x.dataset.pressId === id);
      again?.focus();
    });
});

// Escape closes an open dialog box, using its own close button
// (not quiet-hours or other screens that must stay up).
const CLOSE = /^(×|✕|✖|close|cancel|not now)$/i;
if (typeof document !== 'undefined')
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented || !(e.target instanceof Element)) return;
    const box = e.target.closest('.overlay, .builder-back, [role="dialog"]:not(dialog)');
    if (!box || box.getAttribute('role') === 'alertdialog') return;
    // after the page's own Escape handling, in case it already closed the box
    setTimeout(() => {
      if (!box.isConnected) return;
      const btn = [...box.querySelectorAll('button')].find((b) => b.classList.contains('close') || CLOSE.test((b.getAttribute('aria-label') || b.textContent || '').trim()));
      btn?.click();
    });
  });

// The skip link
function skipLink() {
  if (document.querySelector('.skip-link') || !document.body) return;
  const a = document.createElement('a');
  a.className = 'skip-link';
  a.href = '#main';
  a.textContent = 'Skip to main content';
  a.addEventListener('click', (e) => {
    e.preventDefault();
    const editor = document.querySelector('#editor .monaco-editor textarea, #editor textarea');
    if (editor) return editor.focus();
    const main = document.querySelector('main, [role="main"], #app, #editor, .main') || document.body;
    // the first heading or field in the main area, or the area itself
    const into = main.querySelector('h1, h2, [autofocus]') || main;
    if (!into.matches('a[href], button, input, select, textarea, [tabindex]')) into.setAttribute('tabindex', '-1');
    into.focus();
    into.scrollIntoView?.({ block: 'start' });
  });
  document.body.prepend(a);
}
if (typeof document !== 'undefined') document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', skipLink) : skipLink();
