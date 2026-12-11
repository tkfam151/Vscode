// Schools and CCAs (owners), each school's own link, and the setup checklist.

import { exportButton } from './live.js';
import { applyBrand } from './brand.js';
import * as config from '../config.js';
import { h } from './assignments.js';
import { FEATURES, OFF_UNLESS_ON, featureOn } from './features.js';
import { safetySettingsCard } from './safety.js';
import { lookCard } from './school.js';
import { printDocs, titleBlock, signatures, longDate, refNo } from './print.js';
import { schoolRegisterCard, termReportCard } from './printing.js';
import { rolloverCard } from './term.js';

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

export function orgsView({ backend, page, onTheme }) {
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
    themeSlot(() => import('./themes.js').then((t) => t.ownerThemeCard({ backend, onApplied: onTheme }))),
    remoteTestCard(backend),
    list,
  );
}

// 🧪 codes that open a pretend smartboard on classcode.net/remote, for trying the remote
const TEST_LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
function remoteTestCard(backend) {
  const box = h('div', { class: 'card' });
  const msg = h('p', { class: 'small', role: 'status' });
  const listEl = h('ul', { class: 'org-admins' });
  const code = h('input', { placeholder: '8 letters or numbers', maxlength: 9, autocapitalize: 'characters', spellcheck: 'false', 'aria-label': 'Test code' });
  const label = h('input', { placeholder: 'Who it is for (optional)', maxlength: 60, 'aria-label': 'Who it is for' });
  let codes = [];
  const clean = (t) => String(t || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
  const show = () =>
    listEl.replaceChildren(
      ...(codes.length
        ? codes.map((c) =>
            h(
              'li',
              {},
              h('code', {}, `${c.code.slice(0, 4)} ${c.code.slice(4)}`),
              c.label ? ` · ${c.label} ` : ' ',
              h('a', { href: `remote.html#${c.code}`, target: '_blank' }, 'Try it'),
              ' ',
              h('button', { class: 'btn small danger', type: 'button', onclick: () => saveList(codes.filter((x) => x.code !== c.code), 'Removed') }, 'Remove'),
            ),
          )
        : [h('li', { class: 'muted small' }, 'No test codes yet.')]),
    );
  async function saveList(next, done) {
    try {
      codes = await backend.setRemoteTestCodes(next);
      show();
      msg.textContent = `✓ ${done}`;
    } catch (e) {
      msg.textContent = '⚠ ' + e.message;
    }
  }
  box.append(
    h('h3', {}, '🧪 Remote test codes'),
    h('p', { class: 'muted small' }, 'Typing one of these on classcode.net/remote opens a pretend smartboard (Simple OS) instead of a real one, so people can try the remote without a board. TAP works for everyone; signed-in teachers, admins and owners can also touch anywhere. Remove a code to stop it working.'),
    listEl,
    h(
      'form',
      {
        class: 'row',
        onsubmit: (e) => {
          e.preventDefault();
          const c = clean(code.value);
          if (c.length !== 8) {
            msg.textContent = '⚠ A code has exactly 8 letters or numbers.';
            return;
          }
          if (codes.some((x) => x.code === c)) {
            msg.textContent = '⚠ That code is already on the list.';
            return;
          }
          saveList([...codes, { code: c, label: label.value.trim() }], `Added ${c}`).then(() => {
            code.value = '';
            label.value = '';
          });
        },
      },
      code,
      h(
        'button',
        {
          class: 'btn small',
          type: 'button',
          onclick: () => {
            const r = crypto.getRandomValues(new Uint32Array(8));
            code.value = [...r].map((n) => TEST_LETTERS[n % TEST_LETTERS.length]).join('');
          },
        },
        '🎲 Make one',
      ),
      label,
      h('button', { class: 'btn primary', type: 'submit' }, 'Add test code'),
    ),
    msg,
  );
  backend.remoteTestCodes().then(
    (c) => {
      codes = c || [];
      show();
    },
    (e) => (msg.textContent = '⚠ ' + e.message),
  );
  return box;
}

// the theme cards live in themes.js, loaded only when these pages open
function themeSlot(load) {
  const slot = h('div', {});
  load().then((card) => slot.replaceWith(card), () => {});
  return slot;
}

// ------------------------------------------------------------ setup checklist --

export const SCHEMA_VERSION = 35; // classcode_schema_version() in supabase/schema.sql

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
/** Reads a picture and makes it small enough to keep: PNG/JPG/WebP are resized, SVG is kept as it is. */
async function logoDataUrl(file) {
  if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type)) throw new Error('Pick a PNG, JPG, WebP or SVG picture');
  const raw = await new Promise((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(r.result);
    r.onerror = () => fail(new Error('Could not read the picture'));
    r.readAsDataURL(file);
  });
  if (file.type === 'image/svg+xml') {
    if (raw.length > 400000) throw new Error('That SVG is too big. Use one under 300 KB.');
    return raw;
  }
  const img = await new Promise((ok, fail) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => fail(new Error('Could not open the picture'));
    i.src = raw;
  });
  const scale = Math.min(1, 800 / img.width, 400 / img.height);
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.width * scale));
  c.height = Math.max(1, Math.round(img.height * scale));
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  let out = c.toDataURL('image/png');
  if (out.length > 400000) out = c.toDataURL('image/webp', 0.9);
  if (out.length > 400000) throw new Error('That picture is too big even after shrinking it. Try a simpler logo.');
  return out;
}

/** The letterhead on every printed document: address, phone, the principal's title and the date style. */
function letterheadCard({ backend, org }) {
  const p = { ...(org.print || {}) };
  const field = (key, label, attrs = {}) => {
    const input = h('input', { value: p[key] || '', maxlength: attrs.maxlength || 120, placeholder: attrs.placeholder || '', oninput: (e) => (p[key] = e.target.value) });
    return h('label', {}, label, input);
  };
  const be = h('input', { type: 'checkbox', checked: !!p.beDates, onchange: (e) => ((p.beDates = e.target.checked), (sample.textContent = longDate(new Date(), p.beDates))) });
  const sample = h('span', { class: 'muted small' }, longDate(new Date(), !!p.beDates));
  const status = h('span', { class: 'muted small' });
  const err = errorBox();
  return h(
    'div',
    { class: 'card' },
    h('h3', {}, '🖨 Letterhead for printing'),
    h('p', { class: 'muted small' }, 'Printed certificates, reports and letters show the school logo, name and these details at the top, with the ClassCode logo.'),
    h(
      'div',
      { class: 'form-grid' },
      field('address', 'Address', { maxlength: 300, placeholder: 'e.g. 123 Sukhumvit Road, Bangkok 10110' }),
      field('phone', 'Phone', { maxlength: 60, placeholder: 'e.g. 02 123 4567' }),
      field('email', 'Email', { maxlength: 120, placeholder: 'e.g. office@school.ac.th' }),
      field('principalTitle', "Principal's title on signature lines", { maxlength: 80, placeholder: 'e.g. Principal, Head of School' }),
      field('principalName', "Principal's name (data controller)", { maxlength: 120, placeholder: 'e.g. Dr Somchai Jaidee' }),
      field('dpoName', 'Data protection officer (DPO)', { maxlength: 120, placeholder: 'Name and position' }),
      field('dpoContact', "DPO's email or phone", { maxlength: 160, placeholder: 'e.g. dpo@school.ac.th' }),
      field('dbRegion', 'Where the database is (Supabase region)', { maxlength: 80, placeholder: 'e.g. Singapore (ap-southeast-1)' }),
    ),
    h('p', { class: 'muted small' }, 'The last four fill in the PDPA papers (record of processing, data processing agreement) on the Data protection page.'),
    h('label', { class: 'inline' }, be, ' Buddhist-era years on printed dates ', sample),
    h(
      'div',
      { class: 'row' },
      h('button', {
        class: 'btn primary',
        type: 'button',
        onclick: async () => {
          err.hidden = true;
          try {
            await backend.setOrgPrint(org.id, p);
            org.print = { ...p };
            status.textContent = 'Saved ✓';
          } catch (e) {
            showError(err, e);
          }
        },
      }, 'Save'),
      h('button', {
        class: 'btn',
        type: 'button',
        onclick: () => {
          try {
            printDocs({ title: 'Letterhead sample', org: { ...org, print: p }, pages: [{ ref: refNo(), html: titleBlock({ title: 'Sample document', ref: refNo(), be: !!p.beDates }) + '<p>This is how printed documents from ClassCode look for your school.</p>' + signatures([{ role: 'Class teacher' }, { role: p.principalTitle || 'Principal' }], { stamp: true }) }] });
          } catch (e) {
            showError(err, e);
          }
        },
      }, 'Preview'),
      status,
    ),
    err,
  );
}

/** The school's logo: shown next to ClassCode on certificates and the school's own page. */
function logoCard({ backend, org }) {
  const err = errorBox();
  const preview = h('div', { class: 'logo-preview' });
  const status = h('span', { class: 'muted small' });
  const input = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/svg+xml', hidden: true });
  const removeBtn = h('button', { class: 'btn small danger', type: 'button' }, 'Remove logo');
  const pickBtn = h('button', { class: 'btn', type: 'button', onclick: () => input.click() });
  const draw = () => {
    pickBtn.textContent = org.logo ? 'Change logo' : 'Upload logo';
    preview.replaceChildren(
      h('span', { class: 'brand' }, 'ClassCode'),
      h('span', { class: 'logo-x' }, '×'),
      org.logo ? h('img', { src: org.logo, alt: `${org.name} logo` }) : h('span', { class: 'muted small' }, 'No logo yet'),
    );
    applyBrand(preview);
    removeBtn.hidden = !org.logo;
  };
  const set = async (logo) => {
    err.hidden = true;
    status.textContent = 'Saving…';
    try {
      await backend.setOrgLogo(org.id, logo);
      org.logo = logo;
      status.textContent = 'Saved ✓';
      draw();
    } catch (e) {
      status.textContent = '';
      showError(err, e);
    }
  };
  input.onchange = async () => {
    const f = input.files[0];
    input.value = '';
    if (!f) return;
    try {
      await set(await logoDataUrl(f));
    } catch (e) {
      showError(err, e);
    }
  };
  removeBtn.onclick = () => confirm('Remove the school logo?') && set(null);
  draw();
  return h(
    'div',
    { class: 'card' },
    h('h3', {}, '🏫 School logo'),
    h('p', { class: 'muted' }, `Shown next to the ClassCode logo on certificates and on ${org.name}'s own page. A logo on a clear or white background works best.`),
    preview,
    h('div', { class: 'row' }, pickBtn, removeBtn, status),
    input,
    err,
  );
}

export function schoolSettingsView({ backend, page, orgId, me, onTheme }) {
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
              if (OFF_UNLESS_ON.has(key)) box.checked ? (features[key] = true) : delete features[key];
              else if (box.checked) delete features[key];
              else features[key] = false;
              row.classList.toggle('off', !box.checked);
              save();
            };
            const row = h('label', { class: 'feature-row' + (featureOn(features, key) ? '' : ' off') }, h('span', { class: 'toggle' }, box, h('span', { class: 'knob' })), h('span', {}, h('strong', {}, label), h('span', { class: 'muted small' }, text)));
            return row;
          }),
        ),
        saved,
        logoCard({ backend, org }),
        letterheadCard({ backend, org }),
        schoolRegisterCard({ backend, orgId: org.id }),
        termReportCard({ backend, org }),
        themeSlot(() => import('./ptm.js').then((m) => m.ptmCard({ backend, org }))),
        rolloverCard({ backend, org }),
        lookCard({ backend, org }),
        themeSlot(() => import('./themes.js').then((t) => t.orgThemeCard({ backend, orgId: org.id, onApplied: onTheme }))),
        safetySettingsCard({ backend, org }),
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
