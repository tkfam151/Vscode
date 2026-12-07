// Schools and CCAs (owners), each school's own link, and the setup checklist.

import { exportButton } from './live.js';
import * as config from '../config.js';
import { h } from './assignments.js';
import { FEATURES, featureOn } from './features.js';

const errorBox = () => h('p', { class: 'error', role: 'alert', hidden: true });
const showError = (box, e) => {
  box.textContent = e.message;
  box.hidden = false;
};

// ------------------------------------------------------------ school links --

/**
 * Which school's link this page was opened from, if any:
 * <slug>.classcode.net (on a host with wildcard subdomains), classcode.net/<slug>
 * (GitHub Pages sends that to 404.html, which forwards to ?school=<slug>), or
 * earlier in this tab.
 */
export function schoolSlug() {
  const sub = /^([a-z0-9-]+)\.classcode\.net$/i.exec(location.hostname);
  if (sub && !['www', 'app'].includes(sub[1].toLowerCase())) return sub[1].toLowerCase();
  let slug = null;
  try {
    const q = new URLSearchParams(location.search).get('school');
    if (q !== null) sessionStorage.setItem('classcode_school', q.toLowerCase());
    slug = sessionStorage.getItem('classcode_school') || null;
  } catch {}
  return slug && /^[a-z0-9-]{1,40}$/.test(slug) ? slug : null;
}

/** The address of a school's own link. */
export const schoolLink = (slug) => `${location.origin}${location.pathname.replace(/[^/]*$/, '')}${slug}`;

/** Leave a school's link for the main site. */
export function leaveSchool() {
  try {
    sessionStorage.removeItem('classcode_school');
  } catch {}
  location.href = location.pathname.replace(/[^/]*$/, '');
}

/** On a school's link: only that school's classes, and join codes for that school only. */
export function limitToSchool(backend, school) {
  const list = backend.listClasses.bind(backend);
  backend.listClasses = async () => (await list()).filter((c) => c.orgId === school.id);
  const join = backend.joinClass.bind(backend);
  backend.joinClass = (code) => join(code, school.id);
}

// ------------------------------------------------------- owners: schools --

export function orgsView({ backend, page }) {
  const err = errorBox();
  const notice = h('div', { class: 'card notice', hidden: true });
  const list = h('div', { class: 'org-list' }, h('p', { class: 'muted' }, 'Loading…'));
  const name = h('input', { placeholder: 'e.g. Bangkok International School, or Robotics CCA', maxlength: 120, required: true });
  const kind = h('select', {}, h('option', { value: 'school' }, 'School'), h('option', { value: 'cca' }, 'CCA / club'));
  const slug = h('input', { placeholder: 'link name, e.g. robotics', maxlength: 40, pattern: '[a-z0-9]([a-z0-9-]*[a-z0-9])?', title: 'lowercase letters, numbers and dashes' });
  name.addEventListener('input', () => {
    if (!slug.dataset.touched) slug.value = name.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  });
  slug.addEventListener('input', () => (slug.dataset.touched = '1'));
  const load = async () => {
    const orgs = await backend.listOrgs();
    list.replaceChildren(...(orgs.length ? orgs.map(orgCard) : [h('p', { class: 'muted' }, 'No schools or CCAs yet. Add the first one above.')]));
  };
  function orgCard(o) {
    const err2 = errorBox();
    const aName = h('input', { placeholder: "Admin's name", maxlength: 60, required: true });
    const aEmail = h('input', { type: 'email', placeholder: 'Their email', required: true });
    return h(
      'div',
      { class: 'card org' },
      h(
        'div',
        { class: 'row spread' },
        h('h3', {}, `${o.kind === 'cca' ? '🤖' : '🏫'} ${o.name}`),
        h(
          'span',
          { class: 'row' },
          h(
            'button',
            {
              class: 'btn small',
              onclick: async () => {
                const n = prompt('Name', o.name);
                if (n == null) return;
                const s = prompt('Link name (classcode.net/…), lowercase letters, numbers and dashes. Leave empty for none.', o.slug || '');
                if (s == null) return;
                try {
                  await backend.updateOrg(o.id, { name: n, kind: o.kind, slug: s });
                  load();
                } catch (e) {
                  showError(err2, e);
                }
              },
            },
            '✎ Edit',
          ),
          h('a', { class: 'btn small', href: `#/school-settings/${o.id}` }, '⚙ Features'),
          h(
            'button',
            {
              class: 'btn small danger',
              onclick: async () => {
                if (!confirm(`Delete ${o.name}? (Only possible once it has no teachers or classes.)`)) return;
                try {
                  await backend.deleteOrg(o.id);
                  load();
                } catch (e) {
                  showError(err2, e);
                }
              },
            },
            'Delete',
          ),
        ),
      ),
      h(
        'p',
        { class: 'muted small' },
        `${o.teacherCount} teacher${o.teacherCount === 1 ? '' : 's'} · ${o.classCount} class${o.classCount === 1 ? '' : 'es'}`,
        o.slug && [' · Link: ', h('a', { href: schoolLink(o.slug), target: '_blank' }, schoolLink(o.slug).replace(/^https?:\/\//, ''))],
      ),
      h('strong', { class: 'small' }, 'School admins'),
      h(
        'ul',
        { class: 'org-admins' },
        o.admins.length ? o.admins.map((a) => h('li', {}, `${a.displayName} · ${a.email}`, a.status === 'invited' && h('span', { class: 'pill wait' }, 'invited'))) : h('li', { class: 'muted small' }, 'None yet'),
      ),
      h(
        'form',
        {
          class: 'row',
          onsubmit: async (ev) => {
            ev.preventDefault();
            err2.hidden = true;
            try {
              const r = await backend.inviteStaff({ email: aEmail.value, displayName: aName.value, role: 'admin', orgId: o.id });
              notice.replaceChildren(`Invite sent to ${aEmail.value}: they'll be a school admin of ${o.name}. `, r?.demoLink ? h('a', { href: r.demoLink }, 'Demo: open their set-password link') : '');
              notice.hidden = false;
              aName.value = aEmail.value = '';
              load();
            } catch (e) {
              showError(err2, e);
            }
          },
        },
        aName,
        aEmail,
        h('button', { class: 'btn primary small', type: 'submit' }, '＋ Add school admin'),
      ),
      err2,
    );
  }
  const form = h(
    'form',
    {
      class: 'card org-new',
      onsubmit: async (ev) => {
        ev.preventDefault();
        err.hidden = true;
        try {
          await backend.createOrg({ name: name.value, kind: kind.value, slug: slug.value });
          name.value = slug.value = '';
          delete slug.dataset.touched;
          load();
        } catch (e) {
          showError(err, e);
        }
      },
    },
    h('h3', {}, '＋ New school or CCA'),
    h('div', { class: 'row' }, name, kind),
    h('label', { class: 'inline small slug-row' }, h('span', { class: 'muted' }, `${schoolLink('').replace(/^https?:\/\//, '')}`), slug),
    h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'submit' }, 'Add')),
  );
  load().catch((e) => showError(err, e));
  return page(
    h('h2', {}, 'Schools & CCAs'),
    h('p', { class: 'muted' }, "As the owner you see every school and CCA. Each one has its own admins, teachers and classes, and its own link that only shows that school. School admins manage their own school's teachers under Manage teachers."),
    form,
    err,
    notice,
    list,
  );
}

// ------------------------------------------------------------ setup checklist --

export const SCHEMA_VERSION = 25; // classcode_schema_version() in supabase/schema.sql

export function setupView({ backend, page, me }) {
  const list = h('ul', { class: 'checklist' }, h('li', { class: 'muted' }, 'Checking…'));
  const item = (state, title, detail) => h('li', { class: `check ${state}` }, h('span', { class: 'mark' }, state === 'ok' ? '✅' : state === 'bad' ? '❌' : state === 'warn' ? '⚠️' : '👉'), h('div', {}, h('strong', {}, title), detail && h('div', { class: 'small muted' }, detail)));
  backend
    .setupStatus()
    .then((st) => {
      if (st.demo) return list.replaceChildren(item('warn', 'Demo mode', 'ClassCode is running on made-up data in this browser. To use it with real classes, add your Supabase details to docs/config.js (README: Setup).'));
      const items = [
        st.schemaVersion >= SCHEMA_VERSION
          ? item('ok', 'Database is up to date')
          : item('bad', 'Database needs updating', st.schemaVersion ? `Run supabase/schema.sql again in Supabase's SQL Editor (it is at version ${st.schemaVersion}; this site needs ${SCHEMA_VERSION}).` : "Run supabase/schema.sql in Supabase's SQL Editor."),
        st.adminFunction === 'ok'
          ? item('ok', 'Teacher invites (admin-users function) are working')
          : item('bad', st.adminFunction === 'old' ? 'The admin-users function is out of date' : 'The admin-users function is not deployed', `Deploy supabase/functions/admin-users/index.ts again (README: step 4).${st.adminFunctionError ? ` (${st.adminFunctionError})` : ''}`),
        config.GOOGLE_SIGN_IN
          ? st.googleProvider
            ? item('ok', 'Sign in with Google is on')
            : item('bad', 'Sign in with Google is not switched on in Supabase', 'Supabase → Authentication → Sign In / Providers → Google (README: step 6).')
          : item('todo', 'Sign in with Google is off', 'Optional. See README step 6.'),
        config.GOOGLE_CLIENT_ID ? item('ok', 'Emailing students from Gmail is set up') : item('todo', 'Emailing students from Gmail is not set up', 'Optional: GOOGLE_CLIENT_ID in docs/config.js (README: step 6).'),
        item('todo', 'Check: email (SMTP) for invites and password resets', 'Supabase → Authentication → Emails → SMTP Settings. Supabase\'s built-in email only sends a few emails an hour (README: step 3).'),
        item('todo', 'Check: Site URL', `Supabase → Authentication → URL Configuration: Site URL ${location.origin}, and ${location.origin}/** under Redirect URLs.`),
        config.CONTACT_EMAIL ? item('ok', `Contact address: ${config.CONTACT_EMAIL}`) : item('todo', 'No contact address', 'Set CONTACT_EMAIL in docs/config.js so people know who to ask.'),
        me.role === 'owner' ? item('ok', 'You are an owner') : item('todo', 'Owners', 'An owner runs the whole site. See the top of supabase/schema.sql for how to make one.'),
      ];
      list.replaceChildren(...items);
    })
    .catch((e) => list.replaceChildren(item('bad', "Couldn't check the setup", e.message)));
  return page(h('h2', {}, 'Setup checklist'), h('p', { class: 'muted' }, "What's set up, and what to fix. Green means it's working."), list);
}

// ------------------------------------------------------ school settings --

/** A school's or CCA's on/off switches for features. orgId: the admin's own school, or one an owner picked. */
export function schoolSettingsView({ backend, page, orgId, me }) {
  const err = errorBox();
  const title = h('h2', {}, 'School settings');
  const body = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  const saved = h('span', { class: 'muted small' });
  if (!orgId) {
    return page(title, h('p', { class: 'muted' }, "Your account isn't part of a school or CCA, so there are no school settings to change. The owner can add you to one."));
  }
  backend
    .getOrg(orgId)
    .then((org) => {
      title.textContent = `${org.name} · settings`;
      const features = { ...(org.features || {}) };
      const save = async () => {
        err.hidden = true;
        saved.textContent = 'Saving…';
        try {
          await backend.setOrgFeatures(orgId, features);
          saved.textContent = 'Saved ✓ Everyone sees the change the next time they open a page.';
        } catch (e) {
          saved.textContent = '';
          showError(err, e);
        }
      };
      body.replaceChildren(
        h('p', { class: 'muted' }, `Switch off anything ${org.name} doesn't need. It disappears for every teacher and student here. Nothing is deleted: switch it back on and it all comes back.`),
        h(
          'div',
          { class: 'feature-list' },
          FEATURES.map(([key, label, text]) => {
            const box = h('input', { type: 'checkbox', role: 'switch', checked: featureOn(features, key) });
            box.onchange = () => {
              if (box.checked) delete features[key];
              else features[key] = false;
              row.classList.toggle('off', !box.checked);
              save();
            };
            const row = h('label', { class: 'feature-row' + (featureOn(features, key) ? '' : ' off') }, h('span', { class: 'toggle' }, box, h('span', { class: 'knob' })), h('span', {}, h('strong', {}, label), h('span', { class: 'muted small' }, text)));
            return row;
          }),
        ),
        saved,
        exportButton({ backend, orgId, name: org.name }),
      );
    })
    .catch((e) => showError(err, e));
  return page(
    me.role === 'owner' && h('p', {}, h('a', { href: '#/orgs' }, '← Schools & CCAs')),
    title,
    err,
    body,
  );
}
