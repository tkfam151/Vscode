// 🍜 classcode.net/pos: Mendowa's noodle master, who greets customers. The face changes every hour by Bangkok time, all
// day: 1 sleepy, 2 excited, 3 proud, 4 sleepy, and so on. The three pictures are the same but for the face, so they lie
// on top of each other, all loaded, and only which one shows changes. On the first screen the master also flies in, lands
// and waves, for each new customer and then every minute, and in between that hour's picture stays.
export const MOODS = ['proud', 'sleepy', 'excited'];
export const mood = (now = new Date()) => MOODS[Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bangkok', hour: '2-digit', hourCycle: 'h23' }).format(now)) % 3];
const src = (name) => new URL(`mascot/${name}.webp`, import.meta.url).href;
export const mascotHtml = (now) => `<div class="mascot" data-mood="${mood(now)}" aria-hidden="true">${MOODS.map((m) => `<img class="m-${m}" src="${src(m)}" alt="" width="900" height="697" decoding="sync">`).join('')}</div>`;
/** The same master, standing still, where there is a little room. */
export const masterHtml = (now) => `<img class="master" src="${src(mood(now))}" alt="" width="900" height="697">`;
/** Keeps the face right while the page stays open. */
export const watchMood = () => setInterval(() => { const now = mood(); for (const el of document.querySelectorAll('.mascot')) if (el.dataset.mood !== now) el.dataset.mood = now; }, 5000);

export const HELLO = 5150; // how long the flying in and waving takes
export const AGAIN = 60000; // from one hello to the next
const REST = 4000; // the picture stays this long before the picture show may cover it
/** The hello. `box()` is the mascot on the screen now, or nothing; `still()` says to leave the picture as it is. */
export function helloShow({ box, still, load = () => fetch(src('hello')).then((r) => (r.ok ? r.blob() : null)) }) {
  let film = null; // fetched once, after the page itself, and kept
  let img = null;
  let wanted = false;
  let timer = 0;
  let at = 0; // when it last flew
  let asked = 0;
  function stop() {
    clearTimeout(timer);
    if (img) { img.closest('.mascot')?.classList.remove('waving'); URL.revokeObjectURL(img.src); img.remove(); }
    img = null;
    wanted = false;
  }
  function play() {
    stop();
    at = Date.now();
    if (still() || !box()) return;
    if (!film) { wanted = true; return; } // as soon as it is here
    const mine = new Image();
    img = mine;
    mine.className = 'm-hello';
    mine.alt = '';
    mine.src = URL.createObjectURL(film); // a new address each time, so it starts from the beginning
    mine.decode().then(() => {
      const el = box();
      if (img !== mine || !el) { if (img === mine) stop(); return; }
      el.append(mine);
      el.classList.add('waving');
      timer = setTimeout(stop, HELLO);
    }, () => { if (img === mine) stop(); });
  }
  const ready = () => { asked = Date.now(); return load().then((got) => { film = got; if (film && wanted) play(); }, () => {}); };
  return {
    play,
    stop,
    ready,
    /** Asked every second: time to fly again. */
    due: (now = Date.now()) => !!film && !img && !still() && !!box() && now - at >= AGAIN,
    /** Flying, or just landed. */
    busy: (now = Date.now()) => !!film && !still() && now - at < HELLO + REST,
    /** The film didn't arrive the first time: asked for again now and then. */
    again: (now = Date.now()) => { if (!film && !still() && asked && now - asked > 5 * AGAIN) ready(); },
  };
}
