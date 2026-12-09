// ⚙ Settings: your name (staff only: a student's name is set by their teacher
// or school, so it's shown greyed out), your details, and your password.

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

const status = () => h('p', { class: 'small', role: 'status' });
const say = (box, text, bad = false) => {
  box.textContent = text;
  box.className = `small ${bad ? 'error' : 'ok-line'}`;
};

export function settingsView({ backend, page, me, schoolName = '', onNameChange, onTutorial }) {
  const staff = ['teacher', 'admin', 'owner'].includes(me.role);

  // ---- name ----
  const name = h('input', { value: me.displayName, maxlength: 60, autocomplete: 'name', disabled: !staff, 'aria-describedby': 'name-note' });
  const nameMsg = status();
  const nameCard = h(
    'form',
    {
      class: 'card settings-card',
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
    h('h3', {}, '👤 Name'),
    h('label', { class: staff ? '' : 'locked-field' }, 'Name shown to others', name),
    h('p', { id: 'name-note', class: 'muted small' }, staff ? 'Students and colleagues see this name.' : '🔒 Your teacher or school sets your name. Ask your teacher if it is wrong.'),
    staff && h('button', { class: 'btn primary' }, 'Save name'),
    nameMsg,
  );

  // ---- details (read only) ----
  const row = (k, v) => v && h('div', { class: 'kv-row' }, h('dt', {}, k), h('dd', {}, v));
  const details = h(
    'div',
    { class: 'card settings-card' },
    h('h3', {}, '🪪 Details'),
    h('dl', { class: 'kv-list' }, row('Email', me.email), row('Account', ROLE[me.role] || me.role), row('School', schoolName), me.guestUntil && row('Guest until', new Date(me.guestUntil).toLocaleString())),
    h('p', { class: 'muted small' }, 'To change your email, ask your school admin. ', h('a', { href: '#/my-data' }, 'My data & privacy'), ' shows everything kept about you.'),
  );

  // ---- password ----
  const cur = h('input', { type: 'password', autocomplete: 'current-password', required: true });
  const pw1 = h('input', { type: 'password', autocomplete: 'new-password', minlength: 8, required: true });
  const pw2 = h('input', { type: 'password', autocomplete: 'new-password', minlength: 8, required: true });
  const pwMsg = status();
  const pwCard = h(
    'form',
    {
      class: 'card settings-card',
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
    h('h3', {}, '🔑 Password'),
    h('label', {}, 'Current password', cur),
    h('div', { class: 'row' }, h('label', {}, 'New password (8 or more characters)', pw1), h('label', {}, 'New password again', pw2)),
    h('button', { class: 'btn primary' }, 'Change password'),
    h('p', { class: 'muted small' }, 'If you sign in with Google, your password is looked after by Google instead.'),
    pwMsg,
  );

  // ---- help ----
  const helpCard = h('div', { class: 'card settings-card' }, h('h3', {}, '🧭 Tour'), h('p', { class: 'muted small' }, 'A short tour of the main buttons.'), h('button', { class: 'btn', type: 'button', onclick: () => onTutorial?.() }, '▶ Show the tour again'));

  return page(h('p', {}, h('a', { href: '#' }, '← Home')), h('h2', {}, '⚙ Settings'), h('div', { class: 'settings-grid' }, nameCard, details, pwCard, helpCard));
}
