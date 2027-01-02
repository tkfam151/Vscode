// 🧭 A short first-time tour: it points at the main buttons one at a time.
// It shows once per person and page (remembered on this device), skips
// anything that isn't on screen, and can be shown again from ⚙ Settings.

const KEY = 'classcode_tour_';
const seen = (id) => {
  try {
    return localStorage.getItem(KEY + id) === '1';
  } catch {
    return true;
  }
};
const remember = (id) => {
  try {
    localStorage.setItem(KEY + id, '1');
  } catch {}
};
export const resetTours = () => {
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith(KEY)) localStorage.removeItem(k);
  } catch {}
};

// steps: [{ sel, title, text }] (sel: a CSS selector, or none for a centred card)
export const TOURS = {
  teacher: [
    { title: '👋 Welcome to ClassCode', text: 'A quick tour of the main things. It takes 30 seconds, and you can skip it.' },
    { sel: '.plus > summary', title: '1. Make a class', text: 'Press ＋, then Create class, and type its name. Each class gets a code students type to join.' },
    { sel: '.class-card, .grid .card', title: '2. Your classes', text: 'Open a class for its Work, Live lesson, People and Tools tabs.' },
    { sel: 'button[aria-label=Search]', title: '3. Search', text: 'Find any class, student or assignment (Ctrl+K).' },
    { sel: '.bell > summary', title: '4. Notifications', text: 'Hand-ins, help requests and messages show up here.' },
    { sel: 'a[href="#/settings"]', title: '5. Settings', text: 'Change your name and password here, and show this tour again.' },
  ],
  student: [
    { title: '👋 Welcome to ClassCode', text: 'A quick tour. It takes 30 seconds, and you can skip it.' },
    { sel: '.plus > summary', title: '1. Join a class', text: 'Press ＋, then Join class, and type the class code from your teacher.' },
    { sel: 'a.btn.primary[href*="workspace"], .grid .card', title: '2. Your classes', text: 'Open your workspace to write and run code. Your work saves by itself.' },
    { sel: 'a[href="#/todo"]:not([hidden])', title: '3. To-do', text: 'All the work you need to do, in every class.' },
    { sel: 'a[href="#/settings"]', title: '4. Settings', text: 'Change your password here, and show this tour again.' },
  ],
  workspace: [
    { title: '💻 Your workspace', text: 'Where you write and run code. A quick look around.' },
    { sel: '#files', title: 'Files', text: 'Your files and folders. Use ＋ to make a new file.' },
    { sel: '#editor', title: 'Editor', text: 'Write your code here. It saves by itself.' },
    { sel: '#run', title: 'Run', text: 'Runs the open file. What it prints shows in the terminal below.' },
    { sel: '#handBtn:not([hidden])', title: 'Ask for help', text: 'Raises your hand so your teacher knows you need help.' },
    { sel: '#status', title: 'Tools', text: 'More tools are along the bottom: flowchart, my checks, code picture and more.' },
  ],
};

const visible = (el) => {
  if (!el) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && !el.closest('[hidden]');
};

// the first one on the screen: some links are both in the side menu and on the page
const find = (sel) => [...document.querySelectorAll(sel)].find(visible) || null;

/** Runs the tour `id` with `steps` (only the first time, unless force). */
export function startTour(id, steps = TOURS[id], { force = false } = {}) {
  if (!steps || (!force && seen(id)) || document.querySelector('.tour-card')) return;
  const list = steps.filter((s) => !s.sel || find(s.sel));
  if (list.length < 2) return;
  let i = 0;
  const shade = document.createElement('div');
  shade.className = 'tour-shade';
  const ring = document.createElement('div');
  ring.className = 'tour-ring';
  const card = document.createElement('div');
  card.className = 'tour-card';
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-live', 'polite');
  const end = () => {
    remember(id);
    shade.remove();
    ring.remove();
    card.remove();
    removeEventListener('resize', place);
    removeEventListener('keydown', key);
    removeEventListener('hashchange', away);
  };
  // leaving the page closes the tour; it shows again next time
  const away = () => {
    shade.remove();
    ring.remove();
    card.remove();
    removeEventListener('resize', place);
    removeEventListener('keydown', key);
    removeEventListener('hashchange', away);
  };
  const place = () => {
    const s = list[i];
    const el = s.sel && document.querySelector(s.sel);
    if (el && visible(el)) {
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const r = el.getBoundingClientRect();
      Object.assign(ring.style, { display: 'block', top: `${r.top - 6}px`, left: `${r.left - 6}px`, width: `${r.width + 12}px`, height: `${r.height + 12}px` });
      shade.classList.add('clear');
      const cw = Math.min(320, innerWidth - 24);
      const below = r.bottom + 14 + 170 < innerHeight;
      const top = below ? r.bottom + 14 : Math.max(12, r.top - 14 - card.offsetHeight);
      Object.assign(card.style, { top: `${top}px`, left: `${Math.max(12, Math.min(r.left, innerWidth - cw - 12))}px`, transform: 'none' });
    } else {
      ring.style.display = 'none';
      shade.classList.remove('clear');
      Object.assign(card.style, { top: '50%', left: '50%', transform: 'translate(-50%, -50%)' });
    }
  };
  const draw = () => {
    const s = list[i];
    const last = i === list.length - 1;
    card.innerHTML = '';
    const t = document.createElement('strong');
    t.textContent = s.title;
    const p = document.createElement('p');
    p.textContent = s.text;
    const row = document.createElement('div');
    row.className = 'tour-row';
    const dots = document.createElement('span');
    dots.className = 'tour-dots';
    dots.textContent = `${i + 1} / ${list.length}`;
    const skip = Object.assign(document.createElement('button'), { className: 'btn small', type: 'button', textContent: last ? 'Close' : 'Skip' });
    skip.onclick = end;
    const back = Object.assign(document.createElement('button'), { className: 'btn small', type: 'button', textContent: '← Back', hidden: i === 0 });
    back.onclick = () => ((i -= 1), draw());
    const next = Object.assign(document.createElement('button'), { className: 'btn small primary', type: 'button', textContent: last ? 'Done ✓' : 'Next →' });
    next.onclick = () => (last ? end() : ((i += 1), draw()));
    row.append(dots, skip, back, next);
    card.append(t, p, row);
    place();
    next.focus();
  };
  const key = (e) => {
    if (e.key === 'Escape') end();
    else if (e.key === 'ArrowRight' && i < list.length - 1) (i += 1), draw();
    else if (e.key === 'ArrowLeft' && i > 0) (i -= 1), draw();
  };
  shade.onclick = end;
  document.body.append(shade, ring, card);
  addEventListener('resize', place);
  addEventListener('keydown', key);
  addEventListener('hashchange', away);
  draw();
}
