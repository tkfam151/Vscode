// ⚙ Settings: one page of plain outlined cards, one under the other (profile, password,
// account, help), so everything is in sight and nothing is behind a tap.
// Your picture (photo or emoji), your name (staff only: a student's name is set by
// their teacher or school, so it's greyed out), your password and your details.

import { featureOn } from './features.js';

const ROLE = { owner: 'Owner', admin: 'School admin', teacher: 'Teacher', student: 'Student' };

function h(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k === 'value') e.value = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c);
  return e;
}

const status = () => h('p', { class: 'cs-msg', role: 'status' });
const say = (box, text, bad = false) => {
  box.textContent = text;
  box.className = `cs-msg ${bad ? 'error' : 'ok-line'}`;
};

/** A round picture for someone: their photo, their emoji, or their first letter. */
export function avatarEl(user, size = 32) {
  const a = user?.avatar || '';
  const style = `width:${size}px;height:${size}px;font-size:${Math.round(size * (a.startsWith('emoji:') ? 0.6 : 0.45))}px`;
  if (a.startsWith('data:image/')) return h('img', { class: 'avatar', src: a, alt: '', style });
  return h('span', { class: 'avatar', 'aria-hidden': 'true', style }, a.startsWith('emoji:') ? a.slice(6) : (user?.displayName || '?').trim().charAt(0).toUpperCase());
}

const EMOJIS = ['🐱', '🐶', '🦊', '🐼', '🐯', '🐸', '🐧', '🦉', '🐢', '🐙', '🦄', '🐝', '🌵', '🌻', '🍉', '⚽', '🎸', '🚀', '🤖', '💻', '🎮', '⭐', '🌈', '🔥'];

/** Squares the middle of a picture and makes it small (160×160 JPEG), so it saves quickly. */
async function squarePicture(file, size = 160) {
  if (!/^image\//.test(file.type)) throw new Error('Choose a picture file (JPEG, PNG…)');
  if (file.size > 15 * 1024 * 1024) throw new Error('That picture is too big (over 15 MB)');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error('That picture could not be opened'));
      i.src = url;
    });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, size, size);
    g.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
    return c.toDataURL('image/jpeg', 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}

const note = (text) => h('p', { class: 'cs-note' }, text);
/** One outlined card with its name on top. */
const card = (title, ...kids) => h('section', { class: 'cs-card' }, h('h3', {}, title), ...kids);
/** A fact about the account: what it is on the left, the answer on the right. */
const row = (label, value) => h('div', { class: 'cs-row' }, h('span', {}, label), h('b', {}, value));
/** Something to do: its name and what it does, with the button at the end. */
const action = (title, text, button) => h('div', { class: 'cs-row cs-act' }, h('div', {}, h('b', {}, title), note(text)), button);

export function settingsView({ backend, page, me, schoolName = '', onNameChange, onTutorial }) {
  const staff = ['teacher', 'admin', 'owner'].includes(me.role);

  // ---------------------------------------------------------- name & picture
  const picMsg = status();
  const bigPic = h('div', { class: 'cs-pic' });
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true });
  const uploadBtn = h('button', { class: 'btn', type: 'button', onclick: () => file.click() }, 'Upload a photo');
  const removeBtn = h('button', { class: 'btn danger', type: 'button' }, 'Remove');
  const showPic = () => {
    bigPic.replaceChildren(avatarEl(me, 72));
    removeBtn.hidden = !me.avatar;
  };
  const savePic = async (value, text) => {
    try {
      await backend.setMyAvatar(value);
      me.avatar = value || null;
      showPic();
      onNameChange?.();
      say(picMsg, text);
    } catch (x) {
      say(picMsg, x.message, true);
    }
  };
  file.onchange = async () => {
    const f = file.files[0];
    file.value = '';
    if (!f) return;
    try {
      await savePic(await squarePicture(f), '✓ Picture saved');
    } catch (x) {
      say(picMsg, x.message, true);
    }
  };
  removeBtn.onclick = () => savePic(null, '✓ Picture removed');
  showPic();
  const picNote = h('span', { class: 'cs-note' }, staff ? 'Students and colleagues see it next to your name.' : 'Your teacher and classmates may see it. Use a picture you are happy for your class to see.');
  // students: a school can switch photo uploads off (emoji only)
  if (!staff) {
    uploadBtn.hidden = true;
    backend
      .listClasses()
      .then((cl) => {
        const off = cl.some((c) => c.orgId && !featureOn(c.features, 'studentphotos'));
        uploadBtn.hidden = off;
        if (off) picNote.textContent = 'Your school has turned off uploading photos: pick an emoji instead.';
      })
      .catch(() => (uploadBtn.hidden = false));
  }

  const name = h('input', { value: me.displayName, maxlength: 60, autocomplete: 'name', disabled: !staff });
  const nameMsg = status();
  const nameForm = h(
    'form',
    {
      onsubmit: async (e) => {
        e.preventDefault();
        if (!staff) return;
        try {
          const v = await backend.setMyName(name.value);
          me.displayName = v;
          onNameChange?.(v);
          say(nameMsg, '✓ Name saved');
        } catch (x) {
          say(nameMsg, x.message, true);
        }
      },
    },
    h('label', {}, 'Name', name),
    note(staff ? 'Students and colleagues see this name.' : '🔒 Your teacher or school sets your name. Ask your teacher if it is wrong.'),
    staff && h('div', { class: 'cs-end' }, h('button', { class: 'btn primary' }, 'Save name')),
    nameMsg,
  );

  const profile = card(
    'Profile',
    h(
      'div',
      { class: 'cs-who' },
      bigPic,
      h('div', { class: 'cs-who-t' }, h('b', {}, 'Profile picture'), picNote),
      h('div', { class: 'cs-acts' }, uploadBtn, removeBtn, file),
    ),
    h('details', { class: 'cs-emoji' }, h('summary', {}, 'Or pick an emoji'), h('div', { class: 'cs-picks', role: 'group', 'aria-label': 'Emoji pictures' }, EMOJIS.map((e) => h('button', { type: 'button', class: 'emoji-pick', 'aria-label': `Use ${e} as my picture`, onclick: () => savePic(`emoji:${e}`, `✓ ${e} is your picture`) }, e)))),
    picMsg,
    nameForm,
  );

  // ---------------------------------------------------------------- password
  const cur = h('input', { type: 'password', autocomplete: 'current-password', required: true });
  const pw1 = h('input', { type: 'password', autocomplete: 'new-password', minlength: 8, required: true, placeholder: '8 or more characters' });
  const pw2 = h('input', { type: 'password', autocomplete: 'new-password', minlength: 8, required: true });
  const pwMsg = status();
  const password = h(
    'form',
    {
      onsubmit: async (e) => {
        e.preventDefault();
        if (pw1.value !== pw2.value) return say(pwMsg, 'The two new passwords are not the same', true);
        if (pw1.value === cur.value) return say(pwMsg, 'Choose a password that is different from the current one', true);
        try {
          await backend.changeMyPassword(cur.value, pw1.value);
          cur.value = pw1.value = pw2.value = '';
          say(pwMsg, '✓ Password changed. Use it next time you sign in.');
        } catch (x) {
          say(pwMsg, x.message, true);
        }
      },
    },
    h('label', {}, 'Current password', cur),
    h('div', { class: 'cs-two' }, h('label', {}, 'New password', pw1), h('label', {}, 'New password again', pw2)),
    note('If you sign in with Google, Google looks after your password.'),
    h('div', { class: 'cs-end' }, h('button', { class: 'btn primary' }, 'Change password')),
    pwMsg,
  );

  // ------------------------------------------------- account details and help
  const account = card(
    'Account',
    row('Email', me.email || '–'),
    row('Account type', ROLE[me.role] || me.role),
    schoolName && row('School', schoolName),
    me.guestUntil && row('Guest until', new Date(me.guestUntil).toLocaleString()),
    note('To change your email, ask your school admin.'),
    action('My data & privacy', 'Everything ClassCode keeps about you, and how to download it.', h('a', { class: 'btn', href: '#/my-data', 'aria-label': 'Open My data & privacy' }, 'Open')),
  );
  const help = card('Help', action('Tour', 'A short tour of the main buttons.', h('button', { class: 'btn', type: 'button', onclick: () => onTutorial?.() }, 'Show the tour again')));

  return page(h('div', { class: 'cs' }, h('p', { class: 'cs-home' }, h('a', { href: '#' }, '← Home')), h('h2', { class: 'sr-only' }, 'Settings'), profile, card('Password', password), account, help));
}
