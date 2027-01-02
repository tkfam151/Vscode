// ⌨️ classcode.net/pos: the number pads and the coupon letters also take a real keyboard, like a Mac's or one on an iPad.
// A key presses the button on the screen, so typing and tapping do exactly the same.

/** What a key means here: a digit, a letter, 'back', 'go', 'star' or ''. With a Thai or Japanese layout the key's place counts. */
export function meaning({ key = '', code = '' }) {
  if (key === 'Backspace' || key === 'Delete') return 'back';
  if (key === 'Enter') return 'go';
  if (key === '*') return 'star';
  if (/^[0-9]$/.test(key)) return key;
  if (/^[a-z]$/i.test(key)) return key.toUpperCase();
  return /^(?:Digit([0-9])|Key([A-Z]))$/.exec(code)?.slice(1).find(Boolean) || '';
}

/** The button that a meaning presses among those on the screen now, or null when no pad is open. */
export function buttonFor(what, box) {
  const at = (q) => box.querySelector(q);
  const pad = at('.pad');
  const letters = at('.letters');
  if (!what || !(pad || letters)) return null;
  if (what === 'back') return at(pad ? '.pad [data-do=erase]:not([data-v])' : '.letters [data-do=unletter]');
  if (what === 'star') return at('.pad [data-do=star]');
  if (what === 'go') return at(pad ? '[data-do=lookup]' : '[data-do=tryCoupon]');
  return at(pad ? `.pad [data-do=digit][data-v="${what}"]` : `.letters [data-do=letter][data-v="${what}"]`);
}

export function takeKeys($) {
  let tabbed = false; // someone who moves with Tab presses the button they are on
  document.addEventListener('pointerdown', () => { tabbed = false; });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') { tabbed = true; return; }
    if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || e.defaultPrevented) return;
    if (e.target.closest?.('input, textarea, select, [contenteditable]')) return; // a real box gets its own typing
    if ($('ask').open || (!$('sheet').open && !$('hold').hidden)) return; // something else is in front
    const what = meaning(e);
    const box = $('sheet').open ? $('sheet') : document;
    if (!what || !box.querySelector('.pad, .letters')) return;
    if (what === 'go' && tabbed) return;
    e.preventDefault(); // or Enter would press what has the focus, like the × of the box
    if (e.repeat && what !== 'back') return;
    if (what !== 'go') tabbed = false;
    buttonFor(what, box)?.click();
  });
}
