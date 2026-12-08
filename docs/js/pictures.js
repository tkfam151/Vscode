// 🖼 Picture sign-in for young students on a shared class computer or tablet.
//
// A student signs in once with their password, then chooses an animal and a
// secret of three pictures. After that, on THIS device only, they tap their
// animal and their three pictures to sign in. The device keeps their sign-in
// (like "remember me"), guarded by the picture secret; nothing new is stored
// in ClassCode. Schools switch it on in School settings (it is off unless on).
// Signing out keeps the picture sign-in; "Forget me on this device" removes it.

import { h } from './assignments.js';

const KEY = 'classcode_picture_logins';
export const ANIMALS = ['🐶', '🐱', '🐼', '🦊', '🐸', '🐵', '🦁', '🐯', '🐨', '🐷', '🐰', '🐻', '🐧', '🐙', '🦄', '🐢'];
export const SECRET = ['🍎', '🍌', '🍇', '⚽', '🚗', '⭐', '🌈', '🎈', '🐟'];
const MAX_TRIES = 5;

const all = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || [];
  } catch {
    return [];
  }
};
const saveAll = (list) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, 40)));
  } catch {}
};
const hash = async (salt, userId, code) => {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}|${userId}|${code}`));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
};
export const hasPictureLogin = (userId) => all().some((x) => x.userId === userId);
export const pictureLogins = () => all();

/** Keep the stored sign-in fresh as the session renews (call once at start). */
export function keepFresh(backend) {
  backend.watchSession?.((userId, session) => {
    const list = all();
    const x = list.find((y) => y.userId === userId);
    if (x) {
      x.session = session;
      saveAll(list);
    }
  });
}

/** Before signing out: remember the latest sign-in so the pictures still work. */
export async function rememberBeforeSignOut(backend, userId) {
  const list = all();
  const x = list.find((y) => y.userId === userId);
  if (!x) return false;
  x.session = (await backend.deviceSession()) || x.session;
  saveAll(list);
  return true;
}

/** A 3×3 pad: tap three pictures. onCode('🍎⭐🐟'). */
function pad(onCode) {
  let code = [];
  const dots = h('div', { class: 'pic-dots', 'aria-live': 'polite' });
  const paint = () => dots.replaceChildren(...[0, 1, 2].map((i) => h('span', { class: i < code.length ? 'on' : '' }, i < code.length ? '●' : '○')));
  paint();
  const grid = h(
    'div',
    { class: 'pic-pad' },
    SECRET.map((p) =>
      h(
        'button',
        {
          type: 'button',
          class: 'pic',
          'aria-label': p,
          onclick: () => {
            code.push(p);
            paint();
            if (code.length === 3) {
              const c = code.join('');
              code = [];
              setTimeout(paint, 250);
              onCode(c);
            }
          },
        },
        p,
      ),
    ),
  );
  return h('div', {}, dots, grid);
}

/** On the student's home page: set up (or forget) picture sign-in on this device. */
export function pictureSetupCard({ me }) {
  const card = h('details', { class: 'card pic-setup', 'data-feature': 'picturesignin' });
  const draw = () => {
    const mine = all().find((x) => x.userId === me.id);
    if (mine) {
      card.replaceChildren(
        h('summary', {}, h('strong', {}, `${mine.animal} Picture sign-in is on for this device`)),
        h('p', { class: 'muted small' }, 'Next time, tap your animal and your three pictures on the sign-in page of this computer.'),
        h('button', { class: 'btn small', onclick: () => (saveAll(all().filter((x) => x.userId !== me.id)), draw()) }, 'Forget me on this device'),
      );
      return;
    }
    let animal = null;
    let first = null;
    const step = h('div', {});
    const chooseAnimal = () =>
      step.replaceChildren(
        h('p', {}, '1. Pick your animal'),
        h('div', { class: 'pic-pad animals' }, ANIMALS.map((a) => h('button', { type: 'button', class: 'pic', 'aria-label': a, onclick: () => ((animal = a), chooseSecret()) }, a))),
      );
    const chooseSecret = () =>
      step.replaceChildren(
        h('p', {}, `2. ${first ? 'Tap the same three pictures again' : 'Tap three pictures. This is your secret: remember it and don\'t show anyone.'}`),
        pad(async (code) => {
          if (!first) return ((first = code), chooseSecret());
          if (code !== first) return ((first = null), chooseSecret(), alert('Those were different. Try again.'));
          const salt = crypto.randomUUID();
          const session = await (await import('./backend.js')).backend.deviceSession();
          saveAll([...all().filter((x) => x.userId !== me.id), { userId: me.id, name: me.displayName.split(' ')[0], animal, salt, hash: await hash(salt, me.id, code), session, tries: 0 }]);
          draw();
        }),
      );
    card.replaceChildren(h('summary', {}, h('strong', {}, '🖼 Picture sign-in on this computer')), h('p', { class: 'muted small' }, 'For a shared class computer or tablet: sign in next time by tapping pictures instead of typing your password. Only on this device.'), step);
    chooseAnimal();
  };
  draw();
  return card;
}

/** On the sign-in page: tap your animal, then your three pictures. onDone(me). */
export function pictureSignIn({ backend, onDone }) {
  const list = all();
  if (!list.length) return null;
  const box = h('div', { class: 'card pic-signin' });
  const err = h('p', { class: 'error', role: 'alert', hidden: true });
  const choose = () =>
    box.replaceChildren(
      h('h3', {}, '🖼 Tap your picture'),
      h('div', { class: 'pic-people' }, all().map((x) => h('button', { type: 'button', class: 'pic-person', onclick: () => secret(x) }, h('span', { class: 'pic big' }, x.animal), h('span', {}, x.name)))),
    );
  const secret = (x) => {
    err.hidden = true;
    box.replaceChildren(
      h('h3', {}, `${x.animal} Hi ${x.name}! Tap your three pictures`),
      pad(async (code) => {
        const now = all();
        const y = now.find((z) => z.userId === x.userId);
        if (!y) return choose();
        if ((await hash(y.salt, y.userId, code)) !== y.hash) {
          y.tries = (y.tries || 0) + 1;
          if (y.tries >= MAX_TRIES) {
            saveAll(now.filter((z) => z.userId !== y.userId));
            err.textContent = 'Too many wrong tries. Sign in with your password, then set up your pictures again.';
            err.hidden = false;
            return choose();
          }
          saveAll(now);
          err.textContent = `Not quite. Try again (${MAX_TRIES - y.tries} tries left).`;
          err.hidden = false;
          return;
        }
        y.tries = 0;
        saveAll(now);
        try {
          onDone(await backend.resumeSession(y.session));
        } catch (e) {
          saveAll(all().filter((z) => z.userId !== y.userId));
          err.textContent = e.message;
          err.hidden = false;
          choose();
        }
      }),
      err,
      h('button', { type: 'button', class: 'btn small', onclick: choose }, '← Back'),
    );
  };
  choose();
  return box;
}
