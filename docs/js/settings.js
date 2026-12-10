// ⚙ Settings, laid out like a phone's settings app: a sidebar with your profile and
// sections (coloured icons), and grouped, rounded lists on the right. On a phone the
// list comes first; tapping a row opens it, with "‹ Settings" to go back.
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

const status = () => h('p', { class: 'set-foot', role: 'status' });
const say = (box, text, bad = false) => {
  box.textContent = text;
  box.className = `set-foot ${bad ? 'error' : 'ok-line'}`;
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

// a coloured rounded square with an emoji, like the icons in a settings list
const icon = (emoji, color) => h('span', { class: 'set-icon', style: `background:${color}` }, emoji);
// one grouped, rounded list with an optional heading above and note below
const group = (title, rows, note) => h('div', { class: 'set-group-wrap' }, title && h('p', { class: 'set-head' }, title), h('div', { class: 'set-group' }, rows), note && h('p', { class: 'set-foot' }, note));
// a row: label on the left, something on the right
const row = (label, right, extra = {}) => h('div', { class: `set-row ${extra.class || ''}` }, extra.icon, h('span', { class: 'set-label' }, label), h('span', { class: 'set-value' }, right));

const SECTIONS = [
  ['profile', '👤', '#007aff', 'Name & picture'],
  ['password', '🔑', '#8e8e93', 'Password'],
  ['details', '🪪', '#34c759', 'Account details'],
  ['tour', '🧭', '#ff9500', 'Tour'],
];
const PANE_KEY = 'classcode_settings_pane';

export function settingsView({ backend, page, me, schoolName = '', onNameChange, onTutorial }) {
  const staff = ['teacher', 'admin', 'owner'].includes(me.role);
  const wide = () => matchMedia('(min-width: 760px)').matches;

  // ---------------------------------------------------------- name & picture
  const picMsg = status();
  const bigPic = h('div', { class: 'set-bigpic' });
  const sidePic = h('span', {});
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true });
  const uploadBtn = h('button', { class: 'set-link', type: 'button', onclick: () => file.click() }, '📷 Upload');
  const removeBtn = h('button', { class: 'set-link danger', type: 'button' }, 'Remove');
  const showPic = () => {
    bigPic.replaceChildren(avatarEl(me, 84));
    sidePic.replaceChildren(avatarEl(me, 52));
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
  const picNote = h('span', {}, staff ? 'Students and colleagues see it next to your name.' : 'Your teacher and classmates may see it. Use a picture you are happy for your class to see.');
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

  const name = h('input', { class: 'set-input', value: me.displayName, maxlength: 60, autocomplete: 'name', disabled: !staff, 'aria-label': 'Name shown to others' });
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
          sideName.textContent = v;
          onNameChange?.(v);
          say(nameMsg, '✓ Name saved');
        } catch (x) {
          say(nameMsg, x.message, true);
        }
      },
    },
    group('Name', [row('Name', name, { class: staff ? '' : 'locked-field' })], staff ? 'Students and colleagues see this name.' : '🔒 Your teacher or school sets your name. Ask your teacher if it is wrong.'),
    staff && h('button', { class: 'set-button' }, 'Save name'),
    nameMsg,
  );

  const profilePane = h(
    'div',
    {},
    h('div', { class: 'set-hero' }, bigPic, h('div', { class: 'set-hero-actions' }, uploadBtn, removeBtn, file)),
    group(
      'Picture',
      [h('details', { class: 'emoji-fold set-row' }, h('summary', {}, '😀 Or pick an emoji'), h('div', { class: 'emoji-picks', role: 'group', 'aria-label': 'Emoji pictures' }, EMOJIS.map((e) => h('button', { type: 'button', class: 'emoji-pick', 'aria-label': `Use ${e} as my picture`, onclick: () => savePic(`emoji:${e}`, `✓ ${e} is your picture`) }, e))))],
      picNote,
    ),
    picMsg,
    nameForm,
  );

  // ---------------------------------------------------------------- password
  const cur = h('input', { class: 'set-input', type: 'password', autocomplete: 'current-password', required: true, placeholder: 'Required', 'aria-label': 'Current password' });
  const pw1 = h('input', { class: 'set-input', type: 'password', autocomplete: 'new-password', minlength: 8, required: true, placeholder: '8 or more characters', 'aria-label': 'New password' });
  const pw2 = h('input', { class: 'set-input', type: 'password', autocomplete: 'new-password', minlength: 8, required: true, placeholder: 'Type it again', 'aria-label': 'New password again' });
  const pwMsg = status();
  const passwordPane = h(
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
    group('Change password', [row('Current', cur), row('New', pw1), row('Verify', pw2)], 'If you sign in with Google, Google looks after your password.'),
    h('button', { class: 'set-button' }, 'Change password'),
    pwMsg,
  );

  // ----------------------------------------------------------------- details
  const detailsPane = h(
    'div',
    {},
    group(
      'Account',
      [
        row('Email', me.email || '–'),
        row('Account', ROLE[me.role] || me.role),
        schoolName && row('School', schoolName),
        me.guestUntil && row('Guest until', new Date(me.guestUntil).toLocaleString()),
      ],
      'To change your email, ask your school admin.',
    ),
    group('Privacy', [h('a', { class: 'set-row set-nav', href: '#/my-data' }, icon('🔒', '#5856d6'), h('span', { class: 'set-label' }, 'My data & privacy'), h('span', { class: 'set-chev' }, '›'))], 'Everything ClassCode keeps about you, and how to download it.'),
  );

  // -------------------------------------------------------------------- tour
  const tourPane = group('Help', [h('button', { class: 'set-row set-nav', type: 'button', onclick: () => onTutorial?.() }, icon('▶', '#ff9500'), h('span', { class: 'set-label' }, 'Show the tour again'), h('span', { class: 'set-chev' }, '›'))], 'A short tour of the main buttons.');

  const panes = { profile: profilePane, password: passwordPane, details: detailsPane, tour: tourPane };

  // ----------------------------------------------------------------- layout
  const sideName = h('strong', {}, me.displayName);
  const pane = h('section', { class: 'set-pane', 'aria-live': 'polite' });
  const shell = h('div', { class: 'set-shell' });
  let current = null;
  try {
    current = sessionStorage.getItem(PANE_KEY);
  } catch {}
  if (!panes[current]) current = null;

  const navRows = SECTIONS.map(([k, emoji, color, label]) => h('button', { type: 'button', class: 'set-row set-nav', 'data-pane': k, onclick: () => open(k) }, icon(emoji, color), h('span', { class: 'set-label' }, label), h('span', { class: 'set-chev' }, '›')));
  const sidebar = h(
    'nav',
    { class: 'set-side', 'aria-label': 'Settings sections' },
    h('h2', { class: 'set-title' }, 'Settings'),
    h('button', { type: 'button', class: 'set-group set-me', onclick: () => open('profile') }, sidePic, h('span', { class: 'set-me-text' }, sideName, h('span', { class: 'muted small' }, `${ROLE[me.role] || me.role}${schoolName ? ` · ${schoolName}` : ''}`)), h('span', { class: 'set-chev' }, '›')),
    h('div', { class: 'set-group' }, navRows),
  );

  function open(k) {
    current = k;
    try {
      k ? sessionStorage.setItem(PANE_KEY, k) : sessionStorage.removeItem(PANE_KEY);
    } catch {}
    draw();
  }
  function draw() {
    const k = current || (wide() ? 'profile' : null);
    for (const b of navRows) b.classList.toggle('on', b.dataset.pane === k);
    shell.dataset.open = current ? 'pane' : 'list';
    if (!k) return pane.replaceChildren();
    const label = SECTIONS.find(([x]) => x === k)[3];
    pane.replaceChildren(h('button', { type: 'button', class: 'set-back', onclick: () => open(null) }, '‹ Settings'), h('h3', { class: 'set-pane-title' }, label), panes[k]);
  }
  shell.append(sidebar, pane);
  draw();
  const onResize = () => (shell.isConnected ? draw() : removeEventListener('resize', onResize));
  addEventListener('resize', onResize, { passive: true });

  return page(h('p', { class: 'set-home' }, h('a', { href: '#' }, '← Home')), shell);
}
