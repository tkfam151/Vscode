// 🍜 classcode.net/pos: Mendowa's noodle master, who greets customers. The face changes every hour by Bangkok time, all
// day: 1 sleepy, 2 excited, 3 proud, 4 sleepy, and so on. The three pictures are the same but for the face, so they lie
// on top of each other, all loaded, and only which one shows changes.
export const MOODS = ['proud', 'sleepy', 'excited'];
export const mood = (now = new Date()) => MOODS[Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bangkok', hour: '2-digit', hourCycle: 'h23' }).format(now)) % 3];
export const mascotHtml = (now) => `<div class="mascot" data-mood="${mood(now)}" aria-hidden="true">${MOODS.map((m) => `<img class="m-${m}" src="${new URL(`mascot/${m}.webp`, import.meta.url).href}" alt="" width="900" height="697" decoding="sync">`).join('')}</div>`;
/** Keeps the face right while the page stays open. */
export const watchMood = () => setInterval(() => { const now = mood(); for (const el of document.querySelectorAll('.mascot')) if (el.dataset.mood !== now) el.dataset.mood = now; }, 5000);
