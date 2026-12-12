// ✨ Smooth motion: 20 small animations on top of every page, so ClassCode feels polished.
// Errors shake (the last shake smaller), loading text shimmers over a skeleton and the
// content fades in when it arrives, lab tiles tilt toward the pointer with a glare and the
// other tiles step back, numbers pop in, success lines draw a tick, "All checks passed!"
// bursts confetti, button labels swap smoothly and a changed icon flips (▶ Run ⇄ ⏹ Stop),
// "＋ Add" buttons fill with a gooey blob, avatars lift, a cleared search box dissolves its
// old text, the landing headline rises word by word, lab tabs slide their underline,
// ticked boxes pop, buttons squish when pressed and primary ones ripple, pop-up windows
// spring open, and opened <details> sections fade in.
// Nothing has to call these: installMotion() watches the page. All of it is off when the
// device asks for reduced motion. The plain helpers below are tested in test/motion.test.js.

// "Loading…", "Loading the class…", "Loading today's challenge…"
export const isLoadingText = (t) => typeof t === 'string' && t.length < 60 && /^\s*Loading\b.*…\s*$/s.test(t);
// a result line that deserves confetti
export const isWin = (t) => /^\s*(✅|🎉)\s*(All \d+ (hidden )?checks passed!|You escaped!|You found every bug!)/.test(t || '');
// a button label change worth animating: the words or icon changed, not only a number (timers, counts)
export const labelChanged = (a, b) => {
  const key = (s) => (s || '').replace(/[\d\s]+/g, ' ').trim();
  return !!key(a) && !!key(b) && key(a) !== key(b);
};
// the icon at the start of a label ("▶ Run" → "▶"), or '' when it starts with a word
export const iconOf = (s) => (/^\s*([^\p{L}\p{N}\s])/u.exec(s || '') || [])[1] || '';
// tilt (degrees) and glare position (%) for a pointer at x, y inside a w × h box
export const tiltFor = (x, y, w, h, max = 8) => {
  const px = Math.min(1, Math.max(0, x / (w || 1))), py = Math.min(1, Math.max(0, y / (h || 1)));
  const r = (n) => Math.round(n * 100) / 100;
  return { rx: r((0.5 - py) * 2 * max), ry: r((px - 0.5) * 2 * max), gx: Math.round(px * 100), gy: Math.round(py * 100) };
};

const SKIP = '.monaco-editor, .xterm, .cm-editor, svg, canvas, .cc-confetti, .cc-ghost, .cc-ripple, .cc-tabbar';
const TILT = '.lab-tile, .card.link';

export function installMotion() {
  if (typeof document === 'undefined' || document.documentElement.dataset.ccMotion) return;
  document.documentElement.dataset.ccMotion = '1';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const calm = () => reduced.matches;

  // restart a CSS animation class on an element
  const replay = (el, cls) => {
    if (!el || calm()) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    const done = (e) => {
      if (e.target !== el) return;
      el.classList.remove(cls);
      el.removeEventListener('animationend', done);
    };
    el.addEventListener('animationend', done);
  };

  // 1. error shake: the message, plus the field it is about
  let lastShake = 0;
  const shake = (el) => {
    replay(el, 'cc-shake');
    if (el.matches?.('input, textarea, select')) {
      el.classList.add('cc-bad');
      setTimeout(() => el.classList.remove('cc-bad'), 1400);
    }
  };
  const isAlert = (el) =>
    el.nodeType === 1 && !el.hidden && !el.closest(SKIP) && el.textContent.trim() !== '' &&
    (el.getAttribute('role') === 'alert' || (el.classList.contains('error') && /^(P|DIV)$/.test(el.tagName) && !el.closest('table')));
  const shakeError = (err) => {
    if (Date.now() - lastShake < 300) return;
    lastShake = Date.now();
    shake(err);
    const scope = err.closest('form, dialog, .card, .overlay');
    if (!scope) return;
    const fields = [...scope.querySelectorAll('input:not([type=hidden]), textarea, select')];
    const active = document.activeElement;
    const field = fields.find((f) => f.getAttribute('aria-invalid') === 'true' || (f.value && f.matches(':invalid'))) || (fields.includes(active) ? active : null);
    if (field) shake(field);
  };
  document.addEventListener('invalid', (e) => {
    if (Date.now() - lastShake < 300) return;
    lastShake = Date.now();
    shake(e.target);
  }, true);

  // 2 & 3. loading shimmer and skeleton, then the content fades in
  const awaiting = new WeakMap(); // element -> when its loading placeholder left
  const markLoading = (el) => {
    for (const p of [el, ...el.querySelectorAll('.muted')]) {
      if (p.classList.contains('muted') && !p.children.length && isLoadingText(p.textContent)) p.classList.add('cc-loading');
    }
  };
  const reveal = (el, i) => {
    el.style.setProperty('--cc-i', i);
    replay(el, 'cc-reveal');
  };

  // 5. number pop-in
  const pop = (el, i = 0) => {
    el.style.setProperty('--cc-i', i);
    replay(el, 'cc-pop');
  };

  // 6. success tick
  const success = (el) => {
    if (calm() || el.hidden || !el.textContent.trim()) return;
    if (!/^\s*[✓✅✔]/.test(el.textContent) && !el.querySelector(':scope > .cc-check')) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('class', 'cc-check');
      svg.setAttribute('viewBox', '0 0 16 16');
      svg.setAttribute('aria-hidden', 'true');
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', 'M3 8.5l3.2 3L13 4.5');
      svg.append(path);
      el.prepend(svg);
    }
    replay(el, 'cc-ok');
  };

  // 7. confetti burst
  let lastBurst = 0;
  const burst = (el) => {
    if (calm() || Date.now() - lastBurst < 3000) return;
    lastBurst = Date.now();
    const r = el.getBoundingClientRect();
    const x = r.width ? r.left + Math.min(r.width, 200) / 2 : innerWidth / 2;
    const y = r.height ? r.top + r.height / 2 : innerHeight / 3;
    const layer = document.createElement('div');
    layer.className = 'cc-confetti';
    layer.setAttribute('aria-hidden', 'true');
    const colours = ['#2563eb', '#16a34a', '#f59e0b', '#ef4444', '#a855f7', '#06b6d4'];
    for (let i = 0; i < 36; i++) {
      const bit = document.createElement('i');
      bit.style.cssText = `left:${x}px;top:${y}px;background:${colours[i % colours.length]}`;
      layer.append(bit);
      const a = Math.random() * Math.PI * 2, d = 60 + Math.random() * 120;
      const dx = Math.cos(a) * d, dy = Math.sin(a) * d - 50;
      bit.animate(
        [
          { transform: 'translate(-50%, -50%) scale(.5)', opacity: 1 },
          { transform: `translate(${dx}px, ${dy}px) rotate(${Math.random() * 360}deg)`, opacity: 1, offset: 0.45 },
          { transform: `translate(${dx * 1.2}px, ${dy + 170}px) rotate(${Math.random() * 720}deg)`, opacity: 0 },
        ],
        { duration: 1100 + Math.random() * 500, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' },
      );
    }
    document.body.append(layer);
    setTimeout(() => layer.remove(), 1800);
  };

  // 10. landing headline, word by word
  const words = (h1) => {
    if (calm() || h1.dataset.ccWords || h1.children.length || !h1.textContent.trim()) return;
    h1.dataset.ccWords = '1';
    let i = 0;
    h1.replaceChildren(...h1.textContent.split(/(\s+)/).map((w) => {
      if (!w.trim()) return document.createTextNode(w);
      const s = document.createElement('span');
      s.className = 'cc-word';
      s.style.setProperty('--cc-i', i++);
      s.textContent = w;
      return s;
    }));
  };

  const each = (el, sel, fn) => [...(el.matches(sel) ? [el] : []), ...el.querySelectorAll(sel)].slice(0, 12).forEach(fn);
  const onAdded = (el) => {
    if (el.closest(SKIP)) return;
    markLoading(el);
    each(el, '[role=alert], p.error, div.error', (e) => isAlert(e) && shakeError(e));
    each(el, '.ok-line', success);
    each(el, 'p, .hidden-score, .escaped', (e) => isWin(e.textContent) && burst(e));
    each(el, '.stat-n, [data-pop]', pop);
    each(el, '.hero h1', words);
    each(el, '.overlay', (o) => {
      replay(o, 'cc-fade');
      replay(o.firstElementChild, 'cc-spring');
    });
    for (const b of [...(el.matches('.btn') ? [el] : []), ...el.querySelectorAll('.btn')]) if (/^\s*[+＋➕]/.test(b.textContent)) b.classList.add('cc-plusbtn');
  };

  // 8. a button's label changed, or a watched number / message changed
  const textChanged = (t, before, after) => {
    if (before === after) return;
    const btn = t.closest('button, .btn');
    if (btn && labelChanged(before, after)) replay(btn, iconOf(before) && iconOf(after) && iconOf(before) !== iconOf(after) ? 'cc-flip' : 'cc-swap');
    const num = t.closest('.stat-n, [data-pop]');
    if (num) pop(num);
    if (isAlert(t)) shakeError(t);
    if (t.classList.contains('ok-line')) success(t);
    if (isWin(after)) burst(t);
  };

  new MutationObserver((records) => {
    if (calm()) return;
    for (const m of records) {
      const t = m.target.nodeType === 1 ? m.target : m.target.parentElement;
      if (!t || t.closest(SKIP)) continue;
      if (m.type === 'attributes') {
        if (t.hidden) continue;
        if (isAlert(t)) shakeError(t);
        else if (t.classList.contains('ok-line')) success(t);
        continue;
      }
      if (m.type === 'characterData') {
        textChanged(t, m.oldValue || '', m.target.data);
        continue;
      }
      if ([...m.removedNodes].some((n) => n.nodeType === 1 && (n.classList.contains('cc-loading') || n.querySelector('.cc-loading')))) awaiting.set(t, Date.now());
      const added = [...m.addedNodes].filter((n) => n.nodeType === 1);
      if (added.length && Date.now() - (awaiting.get(t) || 0) < 15000 && !added.some((n) => n.classList.contains('cc-loading') || isLoadingText(n.textContent))) {
        awaiting.delete(t);
        added.slice(0, 12).forEach(reveal);
      }
      added.forEach(onAdded);
      if (!added.length && m.removedNodes.length) {
        const before = [...m.removedNodes].map((n) => n.textContent).join('');
        textChanged(t, before, t.textContent);
      }
    }
  }).observe(document.documentElement, { subtree: true, childList: true, characterData: true, characterDataOldValue: true, attributes: true, attributeFilter: ['hidden'] });

  // 4. 3D tilt with a glare, on lab tiles and link cards (mouse and trackpad only)
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  let tilted = null;
  const untilt = () => {
    tilted?.classList.remove('cc-tilt');
    tilted = null;
  };
  document.addEventListener('pointermove', (e) => {
    const card = !calm() && fine.matches ? e.target.closest?.(TILT) : null;
    if (card !== tilted) untilt();
    if (!card) return;
    const r = card.getBoundingClientRect();
    const t = tiltFor(e.clientX - r.left, e.clientY - r.top, r.width, r.height, r.width > 360 ? 3 : 8);
    card.style.setProperty('--rx', `${t.rx}deg`);
    card.style.setProperty('--ry', `${t.ry}deg`);
    card.style.setProperty('--gx', `${t.gx}%`);
    card.style.setProperty('--gy', `${t.gy}%`);
    card.classList.add('cc-tilt');
    tilted = card;
  }, { passive: true });
  document.addEventListener('pointerout', (e) => tilted && !tilted.contains(e.relatedTarget) && untilt());

  // 9. clearing a search box dissolves the old text
  const last = new WeakMap();
  document.addEventListener('input', (e) => {
    const box = e.target;
    if (!(box instanceof HTMLInputElement) || box.type !== 'search') return;
    const before = last.get(box) || '';
    last.set(box, box.value);
    if (box.value || before.trim().length < 2 || calm()) return;
    const cs = getComputedStyle(box), r = box.getBoundingClientRect();
    const ghost = document.createElement('div');
    ghost.className = 'cc-ghost';
    ghost.setAttribute('aria-hidden', 'true');
    const left = r.left + parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth);
    Object.assign(ghost.style, { left: `${left}px`, top: `${r.top}px`, height: `${r.height}px`, width: `${Math.max(0, r.right - left - 8)}px`, fontFamily: cs.fontFamily, fontSize: cs.fontSize, fontWeight: cs.fontWeight, letterSpacing: cs.letterSpacing, color: cs.color });
    [...before.slice(0, 30)].forEach((ch, i) => {
      const s = document.createElement('span');
      s.textContent = ch;
      s.style.cssText = `--cc-i:${i};--dx:${(Math.random() * 16 - 8).toFixed(1)}px;--dy:${(-6 - Math.random() * 14).toFixed(1)}px`;
      ghost.append(s);
    });
    document.body.append(ghost);
    setTimeout(() => ghost.remove(), 1300);
  }, true);

  // 15. lab tabs: the underline slides from the old tab to the new one
  document.addEventListener('click', (e) => {
    const tab = e.target.closest?.('.lab-tab');
    const old = tab?.parentElement.querySelector('[aria-selected=true]');
    if (!tab || !old || old === tab || calm()) return;
    const from = old.getBoundingClientRect();
    requestAnimationFrame(() => {
      const to = tab.getBoundingClientRect();
      const bar = document.createElement('div');
      bar.className = 'cc-tabbar';
      bar.style.cssText = `left:${from.left}px;top:${from.bottom - 3}px;width:${from.width}px`;
      document.body.append(bar);
      tab.parentElement.classList.add('cc-tabmoving');
      bar.animate([{ transform: 'none' }, { transform: `translate(${to.left - from.left}px, ${to.bottom - from.bottom}px) scaleX(${to.width / (from.width || 1)})` }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' })
        .finished.then(() => {
          bar.remove();
          tab.parentElement.classList.remove('cc-tabmoving');
        });
    });
  }, true);

  // 16. a ticked box pops
  document.addEventListener('change', (e) => e.target.matches?.('input[type=checkbox], input[type=radio]') && e.target.checked && replay(e.target, 'cc-tick'), true);

  // 19. primary buttons ripple from where they were pressed (17, the press squish, is CSS)
  document.addEventListener('pointerdown', (e) => {
    const btn = e.target.closest?.('.btn.primary');
    if (!btn || btn.disabled || calm()) return;
    const r = btn.getBoundingClientRect();
    const ripple = document.createElement('span');
    ripple.className = 'cc-ripple';
    ripple.setAttribute('aria-hidden', 'true');
    const size = Math.max(r.width, r.height) * 2;
    ripple.style.cssText = `width:${size}px;height:${size}px;left:${e.clientX - r.left - size / 2}px;top:${e.clientY - r.top - size / 2}px`;
    btn.classList.add('cc-rippling');
    btn.append(ripple);
    setTimeout(() => {
      ripple.remove();
      if (!btn.querySelector('.cc-ripple')) btn.classList.remove('cc-rippling');
    }, 600);
  }, { passive: true });

  // 20. an opened <details> section fades its contents in
  document.addEventListener('toggle', (e) => {
    const d = e.target;
    if (d.tagName === 'DETAILS' && d.open && !d.closest(SKIP)) [...d.children].filter((c) => c.tagName !== 'SUMMARY').slice(0, 12).forEach(reveal);
  }, true);

  // anything already on the page when this starts
  if (document.body) onAdded(document.body);
}
