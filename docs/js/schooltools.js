// School tools (Batch CC):
//  🔄 new school year — new classes for next year, students and work brought across, old ones archived
//  🧑‍🤝‍🧑 departments   — groups of teachers with a shared page: their classes and useful links
//  📣 staff notices    — admins post to every teacher in the school; who has read it
//  🔐 sign-in activity — last sign-in, wrong passwords, "make them change their password"
//  📦 storage use      — how much space each class uses, and the biggest files

import { h } from './assignments.js';
import { copyAssignment } from './classwork.js';

const errorBox = () => h('p', { class: 'error', role: 'alert', hidden: true });
const showError = (box, e) => {
  box.textContent = e.message;
  box.hidden = false;
};
const when = (t) => (t ? new Date(t).toLocaleString([], { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
const bytes = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : n >= 1024 ? `${Math.round(n / 1024)} KB` : `${n || 0} B`);

/** Owners on the main site pick a school; everyone else has their own. */
function schoolPicker({ backend, orgId, pickOrg, onChange }) {
  const sel = h('select', { 'aria-label': 'School or CCA', hidden: !pickOrg });
  if (!pickOrg) {
    queueMicrotask(() => onChange(orgId));
    return sel;
  }
  backend
    .listOrgs()
    .then((orgs) => {
      sel.replaceChildren(...orgs.map((o) => h('option', { value: o.id }, o.name)));
      sel.value = orgId || orgs[0]?.id || '';
      onChange(sel.value || null);
    })
    .catch(() => onChange(orgId));
  sel.onchange = () => onChange(sel.value || null);
  return sel;
}
const back = () => h('p', {}, h('a', { href: '#/school' }, '← School dashboard'));

// ----------------------------------------------------- new school year --

/** "Y7 Python" → "Y8 Python", "M1/3" → "M2/3", "2026" → "2027": the next year's name. */
export function nextYearName(name) {
  let done = false;
  return String(name)
    .replace(/\b(19|20)\d\d\b/g, (y) => String(Number(y) + 1))
    .replace(/(^|[^\d])(\d{1,2})(?!\d)/, (all, pre, n) => {
      if (done) return all;
      done = true;
      return pre + (Number(n) + 1);
    });
}

export function newYearView({ backend, page, orgId = null, pickOrg = false }) {
  const err = errorBox();
  const list = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  const bring = h('input', { type: 'checkbox', checked: true });
  const copyWork = h('input', { type: 'checkbox' });
  const archiveOld = h('input', { type: 'checkbox', checked: true });
  const log = h('ul', { class: 'small new-year-log' });
  const go = h('button', { class: 'btn primary', type: 'button' }, '🔄 Make the new classes');
  let rows = [];
  const draw = () => {
    if (!rows.length) return list.replaceChildren(h('p', { class: 'muted' }, 'No current classes in this school.'));
    list.replaceChildren(
      h(
        'table',
        { class: 'grid-table new-year-table' },
        h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, 'This year'), h('th', {}, 'Teacher'), h('th', {}, 'Students'), h('th', {}, 'Next year'))),
        h(
          'tbody',
          {},
          rows.map((r) =>
            h('tr', {}, h('td', {}, r.pick), h('td', {}, r.name), h('td', {}, r.teacherName), h('td', {}, String(r.studentCount)), h('td', {}, r.next)),
          ),
        ),
      ),
    );
  };
  const load = async (id) => {
    orgId = id;
    err.hidden = true;
    try {
      const all = await backend.listClasses();
      rows = all
        .filter((c) => !c.archivedAt && (c.orgId || null) === (orgId || null))
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((c) => ({ ...c, pick: h('input', { type: 'checkbox', checked: true, 'aria-label': `Move ${c.name}` }), next: h('input', { value: nextYearName(c.name), maxlength: 80, 'aria-label': `New name for ${c.name}` }) }));
      draw();
    } catch (e) {
      showError(err, e);
    }
  };
  go.onclick = async () => {
    const chosen = rows.filter((r) => r.pick.checked && r.next.value.trim());
    if (!chosen.length) return;
    if (!confirm(`Make ${chosen.length} new class${chosen.length === 1 ? '' : 'es'} for next year?${archiveOld.checked ? '\n\nThe old classes are archived: students can still open their work but not change it. Nothing is deleted.' : ''}`)) return;
    go.disabled = true;
    err.hidden = true;
    log.replaceChildren();
    for (const r of chosen) {
      const line = h('li', {}, `${r.name} → ${r.next.value.trim()}: working…`);
      log.append(line);
      try {
        const created = await backend.createClass(r.next.value.trim(), r.teacherId || undefined);
        const bits = [];
        if (bring.checked) {
          const n = await backend.moveStudents(r.id, created.id);
          bits.push(`${n} student${n === 1 ? '' : 's'}`);
        }
        if (copyWork.checked) {
          const work = (await backend.listAssignments(r.id)).filter((a) => a.mine !== false);
          for (const a of work) await copyAssignment(backend, a.id, created.id);
          bits.push(`${work.length} piece${work.length === 1 ? '' : 's'} of work (as drafts)`);
        }
        if (archiveOld.checked) {
          await backend.setClassesArchived([r.id], true);
          bits.push('old class archived');
        }
        line.textContent = `✅ ${r.name} → ${r.next.value.trim()}${bits.length ? `: ${bits.join(', ')}` : ''}`;
      } catch (e) {
        line.textContent = `⚠ ${r.name}: ${e.message}`;
      }
    }
    go.disabled = false;
    load(orgId);
  };
  const picker = schoolPicker({ backend, orgId, pickOrg, onChange: load });
  return page(
    back(),
    h('div', { class: 'row spread' }, h('h2', {}, '🔄 New school year'), picker),
    h('p', { class: 'muted' }, "Make next year's classes in one go. Each new class has the same teacher; the year number in its name goes up by one (change any name you like). Untick classes that finish this year."),
    err,
    list,
    h(
      'div',
      { class: 'card' },
      h('label', { class: 'inline' }, bring, 'Bring the students across (they get the new class\'s starter files)'),
      h('label', { class: 'inline' }, copyWork, 'Copy the work (assignments and quizzes) into the new class as drafts, with no due dates'),
      h('label', { class: 'inline' }, archiveOld, 'Archive the old classes'),
      h('div', { class: 'row' }, go),
      log,
    ),
  );
}

// --------------------------------------------------------- departments --

export function departmentsView({ backend, page, orgId = null, pickOrg = false, isAdmin = false, me }) {
  const err = errorBox();
  const list = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  const detail = h('div', {});
  const editor = h('div', {});
  let staff = [];
  let deps = [];

  const openEditor = (d = null) => {
    const name = h('input', { value: d?.name || '', maxlength: 80, placeholder: 'e.g. Computing', 'aria-label': 'Department name' });
    const inIt = new Map((d?.members || []).map((m) => [m.id, m.head]));
    const rows = staff.map((s) => ({
      s,
      member: h('input', { type: 'checkbox', checked: inIt.has(s.id), 'aria-label': `${s.displayName} is in the department` }),
      head: h('input', { type: 'checkbox', checked: !!inIt.get(s.id), 'aria-label': `${s.displayName} is head of department` }),
    }));
    const e2 = errorBox();
    editor.replaceChildren(
      h(
        'div',
        { class: 'card dept-editor' },
        h('h3', {}, d ? `✏ ${d.name}` : '＋ New department'),
        h('label', {}, 'Name', name),
        staff.length
          ? h('table', { class: 'grid-table' }, h('thead', {}, h('tr', {}, h('th', {}, 'Teacher'), h('th', {}, 'In it'), h('th', {}, 'Head'))), h('tbody', {}, rows.map((r) => h('tr', {}, h('td', {}, r.s.displayName), h('td', {}, r.member), h('td', {}, r.head)))))
          : h('p', { class: 'muted small' }, 'No teachers in this school yet.'),
        e2,
        h(
          'div',
          { class: 'row' },
          h('button', {
            class: 'btn primary', type: 'button',
            onclick: async () => {
              try {
                await backend.saveDepartment(orgId, d?.id || null, name.value, rows.filter((r) => r.member.checked).map((r) => r.s.id), rows.filter((r) => r.member.checked && r.head.checked).map((r) => r.s.id));
                editor.replaceChildren();
                load(orgId);
              } catch (e) {
                showError(e2, e);
              }
            },
          }, 'Save department'),
          d && h('button', {
            class: 'btn danger', type: 'button',
            onclick: async () => {
              if (!confirm(`Delete the ${d.name} department? Its links go too. Teachers and classes are not changed.`)) return;
              try {
                await backend.deleteDepartment(d.id);
                editor.replaceChildren();
                detail.replaceChildren();
                load(orgId);
              } catch (e) {
                showError(e2, e);
              }
            },
          }, 'Delete'),
          h('button', { class: 'btn', type: 'button', onclick: () => editor.replaceChildren() }, 'Cancel'),
        ),
      ),
    );
  };

  const openPage = async (id) => {
    detail.replaceChildren(h('p', { class: 'muted' }, 'Loading…'));
    try {
      const p = await backend.departmentPage(id);
      const title = h('input', { placeholder: 'Title, e.g. Year 8 scheme of work', maxlength: 120, 'aria-label': 'Link title' });
      const url = h('input', { type: 'url', placeholder: 'https://…', maxlength: 1000, 'aria-label': 'Link address' });
      const e3 = errorBox();
      const iAmHead = p.members.some((m) => m.id === me?.id && m.head);
      detail.replaceChildren(
        h(
          'div',
          { class: 'card dept-page' },
          h('h3', {}, `🧑‍🤝‍🧑 ${p.name}`),
          h('p', { class: 'small' }, p.members.length ? p.members.map((m) => `${m.name}${m.head ? ' (head)' : ''}`).join(', ') : 'No teachers yet.'),
          h('h4', {}, 'Classes'),
          p.classes.length
            ? h('table', { class: 'grid-table' }, h('thead', {}, h('tr', {}, h('th', {}, 'Class'), h('th', {}, 'Teacher'), h('th', {}, 'Students'), h('th', {}, 'Hand-ins this week'), h('th', {}, 'To mark'))), h('tbody', {}, p.classes.map((c) => h('tr', {}, h('td', {}, h('a', { href: `#/class/${c.id}` }, c.name)), h('td', {}, c.teacherName), h('td', {}, String(c.students)), h('td', {}, String(c.handIns7)), h('td', {}, String(c.toMark))))))
            : h('p', { class: 'muted small' }, 'No current classes.'),
          h('h4', {}, 'Shared links'),
          p.links.length
            ? h('ul', { class: 'dept-links' }, p.links.map((l) => h('li', {}, h('a', { href: l.url, target: '_blank', rel: 'noopener noreferrer' }, l.title), h('span', { class: 'muted small' }, ` · ${l.by}`), l.mine || isAdmin || iAmHead ? h('button', { class: 'btn small', type: 'button', title: 'Remove this link', onclick: async () => { try { await backend.deleteDepartmentLink(l.id); openPage(id); } catch (e) { showError(e3, e); } } }, '✕') : '')))
            : h('p', { class: 'muted small' }, 'No links yet: add schemes of work, shared slides or useful sites.'),
          h('div', { class: 'row' }, title, url, h('button', { class: 'btn', type: 'button', onclick: async () => { try { await backend.addDepartmentLink(id, title.value, url.value.trim()); openPage(id); } catch (e) { showError(e3, e); } } }, '＋ Add link')),
          e3,
        ),
      );
    } catch (e) {
      detail.replaceChildren(h('p', { class: 'error' }, e.message));
    }
  };

  const draw = () =>
    list.replaceChildren(
      deps.length
        ? h('div', { class: 'grid' }, deps.map((d) => h('div', { class: 'card' }, h('h3', {}, d.name), h('p', { class: 'muted small' }, d.members.length ? d.members.map((m) => `${m.name}${m.head ? ' (head)' : ''}`).join(', ') : 'No teachers yet'), h('div', { class: 'row' }, h('button', { class: 'btn small', type: 'button', onclick: () => openPage(d.id) }, 'Open'), isAdmin && h('button', { class: 'btn small', type: 'button', onclick: () => openEditor(d) }, '✏ Edit')))))
        : h('p', { class: 'muted' }, isAdmin ? 'No departments yet. Make one to group teachers who teach the same subject.' : "You aren't in a department yet. Your school's admins add teachers to departments."),
    );
  const load = async (id) => {
    orgId = id;
    err.hidden = true;
    try {
      deps = await backend.orgDepartments(orgId);
      if (isAdmin) staff = (await backend.listStaff()).filter((s) => (s.orgId || null) === (orgId || null) && s.role !== 'owner');
      draw();
      if (deps.length === 1 && !isAdmin) openPage(deps[0].id);
    } catch (e) {
      showError(err, e);
    }
  };
  const picker = schoolPicker({ backend, orgId, pickOrg, onChange: load });
  return page(
    isAdmin ? back() : h('p', {}, h('a', { href: '#' }, '← My classes')),
    h('div', { class: 'row spread' }, h('h2', {}, '🧑‍🤝‍🧑 Departments'), h('div', { class: 'row' }, picker, isAdmin && h('button', { class: 'btn primary', type: 'button', onclick: () => openEditor() }, '＋ New department'))),
    h('p', { class: 'muted' }, "A department groups teachers of the same subject. Its page shows their classes and the links they share."),
    err,
    editor,
    list,
    detail,
  );
}

// ------------------------------------------------------- staff notices --

/** On the teacher home: notices from the school's admins. Admins also post here. */
export function staffNoticesCard({ backend, orgId = null, isAdmin = false }) {
  const box = h('div', { class: 'card staff-notices' });
  const err = errorBox();
  const title = h('input', { placeholder: 'Title, e.g. Report deadline Friday', maxlength: 120, 'aria-label': 'Notice title' });
  const body = h('textarea', { rows: 3, maxlength: 4000, placeholder: 'What every teacher needs to know', 'aria-label': 'Notice text' });
  const pinned = h('input', { type: 'checkbox' });
  const load = async () => {
    const list = await backend.myStaffNotices(orgId).catch(() => []);
    const unread = list.filter((n) => !n.read).length;
    if (!list.length && !isAdmin) return box.replaceChildren();
    box.replaceChildren(
      h('h3', {}, `📣 Staff notices${unread ? ` (${unread} new)` : ''}`),
      list.length
        ? h(
            'ul',
            { class: 'notice-list' },
            list.map((n) => {
              const readers = h('div', { class: 'small' });
              return h(
                'li',
                { class: n.read ? 'read' : 'unread' },
                h('div', { class: 'row spread' }, h('strong', {}, `${n.pinned ? '📌 ' : ''}${n.title}`), h('span', { class: 'muted small' }, `${n.author} · ${when(n.createdAt)}`)),
                n.body ? h('p', { class: 'notice-body' }, n.body) : '',
                h(
                  'div',
                  { class: 'row' },
                  !n.read && h('button', { class: 'btn small', type: 'button', onclick: async () => { await backend.markNoticeRead(n.id).catch(() => {}); load(); } }, '✓ Got it'),
                  n.readCount != null &&
                    h('button', {
                      class: 'btn small', type: 'button', title: 'Who has read it',
                      onclick: async () => {
                        const r = await backend.noticeReaders(n.id).catch((e) => showError(err, e));
                        if (r) readers.replaceChildren(h('p', {}, `Not read yet: ${r.filter((x) => !x.readAt).map((x) => x.name).join(', ') || 'nobody'}`));
                      },
                    }, `👀 Read by ${n.readCount} of ${n.staffCount}`),
                  n.readCount != null && h('button', { class: 'btn small', type: 'button', onclick: async () => { if (!confirm('Delete this notice?')) return; await backend.deleteStaffNotice(n.id).catch((e) => showError(err, e)); load(); } }, '🗑'),
                ),
                readers,
              );
            }),
          )
        : h('p', { class: 'muted small' }, 'No notices yet.'),
      isAdmin
        ? h(
            'details',
            { class: 'notice-post' },
            h('summary', {}, '＋ Post a notice to every teacher'),
            title,
            body,
            h('label', { class: 'inline small' }, pinned, '📌 Keep it at the top'),
            h('button', {
              class: 'btn primary', type: 'button',
              onclick: async () => {
                err.hidden = true;
                try {
                  await backend.postStaffNotice(orgId, title.value, body.value, pinned.checked);
                  title.value = body.value = '';
                  pinned.checked = false;
                  load();
                } catch (e) {
                  showError(err, e);
                }
              },
            }, 'Post'),
          )
        : '',
      err,
    );
  };
  load();
  return box;
}

// ---------------------------------------------------- sign-in activity --

export function signInActivityView({ backend, page, orgId = null, pickOrg = false }) {
  const err = errorBox();
  const list = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  const search = h('input', { type: 'search', placeholder: 'Search names or emails', 'aria-label': 'Search' });
  const flagged = h('input', { type: 'checkbox' });
  let rows = [];
  const draw = () => {
    const q = search.value.trim().toLowerCase();
    const shown = rows.filter((r) => (!flagged.checked || r.flag) && (!q || `${r.name} ${r.email}`.toLowerCase().includes(q)));
    list.replaceChildren(
      shown.length
        ? h(
            'table',
            { class: 'grid-table signin-table' },
            h('thead', {}, h('tr', {}, h('th', {}, 'Name'), h('th', {}, 'Role'), h('th', {}, 'Last signed in'), h('th', {}, 'Sign-ins (30 days)'), h('th', {}, 'Wrong passwords (7 days)'), h('th', {}, ''))),
            h(
              'tbody',
              {},
              shown.map((r) =>
                h(
                  'tr',
                  { class: r.flag ? 'flagged' : '' },
                  h('td', {}, r.name, h('div', { class: 'small muted' }, r.email || ''), r.flag ? h('div', { class: 'small warn' }, `⚠ ${r.flag}`) : ''),
                  h('td', {}, r.role),
                  h('td', { class: 'small' }, r.lastSignIn ? when(r.lastSignIn) : 'Never', r.places7 ? h('div', { class: 'muted' }, `${r.places7} different places this week`) : ''),
                  h('td', {}, r.signIns30 == null ? '–' : String(r.signIns30)),
                  h('td', {}, String(r.failed7 || 0)),
                  h(
                    'td',
                    {},
                    r.mustChange
                      ? h('span', { class: 'small muted' }, 'Will choose a new password')
                      : r.role !== 'owner' &&
                          h('button', {
                            class: 'btn small', type: 'button',
                            onclick: async () => {
                              if (!confirm(`Make ${r.name} choose a new password the next time they sign in?`)) return;
                              try {
                                await backend.requirePasswordChange(r.id);
                                r.mustChange = true;
                                draw();
                              } catch (e) {
                                showError(err, e);
                              }
                            },
                          }, '🔑 Make them change password'),
                  ),
                ),
              ),
            ),
          )
        : h('p', { class: 'muted' }, 'Nobody to show.'),
    );
  };
  search.oninput = draw;
  flagged.onchange = draw;
  const picker = schoolPicker({
    backend, orgId, pickOrg,
    onChange: async (id) => {
      err.hidden = true;
      try {
        rows = await backend.signInActivity(id);
        draw();
      } catch (e) {
        showError(err, e);
      }
    },
  });
  return page(
    back(),
    h('div', { class: 'row spread' }, h('h2', {}, '🔐 Sign-in activity'), picker),
    h('p', { class: 'muted' }, "When each teacher and student last signed in, and wrong passwords this week. Lots of wrong passwords can mean someone is guessing: ask the person, then make them choose a new password."),
    h('div', { class: 'row' }, search, h('label', { class: 'inline small' }, flagged, 'Only people to look at')),
    err,
    list,
  );
}

// --------------------------------------------------------- storage use --

export function storageView({ backend, page, orgId = null, pickOrg = false }) {
  const err = errorBox();
  const out = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  const load = async (id) => {
    orgId = id;
    err.hidden = true;
    try {
      const s = await backend.orgStorage(orgId);
      const total = (c) => c.files + c.starter + c.handIns + c.history;
      const classes = [...s.classes].sort((a, b) => total(b) - total(a));
      const all = classes.reduce((n, c) => n + total(c), 0);
      const max = Math.max(1, ...classes.map(total));
      out.replaceChildren(
        h('p', { class: 'storage-total' }, h('strong', {}, bytes(all)), ` in ${classes.length} class${classes.length === 1 ? '' : 'es'}`),
        classes.length
          ? h(
              'table',
              { class: 'grid-table storage-table' },
              h('thead', {}, h('tr', {}, h('th', {}, 'Class'), h('th', {}, 'Students\' files'), h('th', {}, 'Starter'), h('th', {}, 'Hand-ins'), h('th', {}, 'History'), h('th', {}, 'Total'))),
              h('tbody', {}, classes.map((c) => h('tr', {}, h('td', {}, c.name, c.archivedAt ? ' 📦' : '', h('div', { class: 'small muted' }, c.teacherName)), h('td', {}, bytes(c.files)), h('td', {}, bytes(c.starter)), h('td', {}, bytes(c.handIns)), h('td', {}, bytes(c.history)), h('td', {}, h('div', { class: 'storage-bar', style: `--w:${Math.round((total(c) / max) * 100)}%` }), bytes(total(c)))))),
            )
          : h('p', { class: 'muted' }, 'No classes.'),
        h('h3', {}, 'Biggest files'),
        s.biggest.length
          ? h(
              'table',
              { class: 'grid-table storage-table' },
              h('thead', {}, h('tr', {}, h('th', {}, 'File'), h('th', {}, 'Student'), h('th', {}, 'Class'), h('th', {}, 'Size'), h('th', {}, ''))),
              h(
                'tbody',
                {},
                s.biggest.map((f) =>
                  h('tr', {}, h('td', {}, h('code', {}, f.path)), h('td', {}, f.owner), h('td', {}, f.className), h('td', {}, bytes(f.size)), h('td', {}, h('button', {
                    class: 'btn small danger', type: 'button',
                    onclick: async () => {
                      if (!confirm(`Delete ${f.path} from ${f.owner}'s workspace? This can't be undone. Tell the student first.`)) return;
                      try {
                        await backend.adminDeleteFile(f.workspaceId, f.path);
                        load(orgId);
                      } catch (e) {
                        showError(err, e);
                      }
                    },
                  }, '🗑 Delete'))),
                ),
              ),
            )
          : h('p', { class: 'muted' }, 'No files yet.'),
      );
    } catch (e) {
      showError(err, e);
    }
  };
  const picker = schoolPicker({ backend, orgId, pickOrg, onChange: load });
  return page(
    back(),
    h('div', { class: 'row spread' }, h('h2', {}, '📦 Storage use'), picker),
    h('p', { class: 'muted' }, "How much space each class's work takes, and the biggest files. Big files are often videos or images a student uploaded by mistake."),
    err,
    out,
  );
}
