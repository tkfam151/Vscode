// Classwork: topics with drag-to-reorder, reusing work from any class, attachments,
// work for some students only, and joining a class by link or QR code.

import { h, when, kindIcon } from './assignments.js';
import { moreMenu } from './classtools.js';
import { icon as drawing } from './home.js';
import { qrReady, qrSvg } from './print.js';

const errorBox = () => h('p', { class: 'error', role: 'alert', hidden: true });
const showError = (box, e) => {
  box.textContent = e?.message || String(e);
  box.hidden = false;
};
const icon = (a) => kindIcon(a);

/** Groups a class's work under its topics: [{ topic (null = no topic), items }], no-topic first. */
export function groupByTopic(items, topics = []) {
  const names = [...topics];
  for (const a of items) if (a.topic && !names.includes(a.topic)) names.push(a.topic);
  const groups = [{ topic: null, items: items.filter((a) => !a.topic) }, ...names.map((t) => ({ topic: t, items: items.filter((a) => a.topic === t) }))];
  return groups;
}

// ------------------------------------------------------------- teacher list --

/** The teacher's classwork: work grouped under topics. Drag work or topics to reorder. */
export function classworkCard({ backend, classId }) {
  const err = errorBox();
  const list = h('div', { class: 'cw-list' });
  let items = [];
  let topics = [];

  // the order on screen is saved: topics in order, each item's topic and position
  const persist = async () => {
    const order = [];
    let n = 0;
    for (const sec of list.querySelectorAll('.cw-topic')) {
      const t = sec.dataset.topic || null;
      for (const li of sec.querySelectorAll('li[data-id]')) order.push({ id: li.dataset.id, topic: t, position: ++n });
    }
    topics = [...list.querySelectorAll('.cw-topic[data-topic]')].map((s) => s.dataset.topic).filter(Boolean);
    try {
      await backend.setClasswork(classId, topics, order);
      for (const o of order) Object.assign(items.find((a) => a.id === o.id) || {}, { topic: o.topic, position: o.position });
    } catch (e) {
      showError(err, e);
      reload();
    }
  };

  let dragged = null; // an <li> or a topic <section>
  const dropTarget = (ev) => {
    if (!dragged) return;
    ev.preventDefault();
  };
  const row = (a) => {
    const li = h(
      'li',
      { 'data-id': a.id, draggable: 'true' },
      h('span', { class: 'cw-grip', title: 'Drag to move', 'aria-hidden': 'true' }, '⠿'),
      h('span', { class: 'cw-pic', title: a.kind === 'quiz' ? 'Quiz' : 'Code' }, drawing(a.kind === 'quiz' ? 'ask' : 'code')),
      h('a', { href: `#/assignment-edit/${classId}/${a.id}`, class: 'assign-title' }, a.title),
      !a.published && h('span', { class: 'pill' }, 'Draft'),
      a.published && a.settings?.publishAt > new Date().toISOString() && h('span', { class: 'pill', title: 'Students see it from then' }, `Shows ${when(a.settings.publishAt)}`),
      a.assignees?.length && h('span', { class: 'pill', title: 'Only some students see it' }, `${a.assignees.length} student${a.assignees.length === 1 ? '' : 's'}`),
      h('span', { class: 'cw-when muted small' }, h('span', {}, a.dueAt ? `Due ${when(a.dueAt)}` : 'No due date'), h('span', {}, `${a.turnedIn ?? 0} handed in`)),
      h('span', { class: 'cw-move' },
        h('button', { type: 'button', class: 'icon', title: 'Move up', 'aria-label': `Move ${a.title} up`, onclick: () => move(li, -1) }, '↑'),
        h('button', { type: 'button', class: 'icon', title: 'Move down', 'aria-label': `Move ${a.title} down`, onclick: () => move(li, 1) }, '↓')),
      h('a', { class: 'icon-btn', href: `#/preview/${a.id}`, 'data-feature': 'preview', title: 'Preview as a student', 'aria-label': `Preview ${a.title} as a student` }, drawing('eye')),
      a.kind === 'code' && h('a', { class: 'icon-btn', href: `#/stuck/${classId}/${a.id}`, 'data-feature': 'stuck', title: 'Where they got stuck', 'aria-label': `Where they got stuck on ${a.title}` }, drawing('map')),
      h('a', { class: 'btn small', href: `#/grades/${classId}?a=${a.id}` }, 'Mark'),
    );
    li.addEventListener('dragstart', (ev) => {
      dragged = li;
      li.classList.add('dragging');
      ev.dataTransfer.effectAllowed = 'move';
      ev.dataTransfer.setData('text/plain', a.id);
      ev.stopPropagation();
    });
    li.addEventListener('dragend', () => {
      li.classList.remove('dragging');
      dragged = null;
    });
    li.addEventListener('dragover', (ev) => {
      if (!dragged || dragged.tagName !== 'LI' || dragged === li) return;
      ev.preventDefault();
      const r = li.getBoundingClientRect();
      li.parentNode.insertBefore(dragged, ev.clientY < r.top + r.height / 2 ? li : li.nextSibling);
    });
    return li;
  };
  // keyboard / button moves: up and down, across topics too
  const move = (li, dir) => {
    const all = [...list.querySelectorAll('.cw-topic ul')];
    const ul = li.parentNode;
    const sib = dir < 0 ? li.previousElementSibling : li.nextElementSibling;
    if (sib) ul.insertBefore(li, dir < 0 ? sib : sib.nextSibling);
    else {
      const next = all[all.indexOf(ul) + dir];
      if (!next) return;
      dir < 0 ? next.append(li) : next.prepend(li);
    }
    li.querySelector(`button[title="${dir < 0 ? 'Move up' : 'Move down'}"]`)?.focus();
    persist();
  };

  const section = (g) => {
    const ul = h('ul', { class: 'assign-list' }, ...g.items.map(row));
    ul.addEventListener('dragover', (ev) => {
      if (!dragged || dragged.tagName !== 'LI') return;
      ev.preventDefault();
      if (!ul.children.length || ev.target === ul) ul.append(dragged);
    });
    ul.addEventListener('drop', (ev) => (ev.preventDefault(), persist()));
    const head = g.topic
      ? h(
          'div',
          { class: 'cw-head row spread' },
          h('h4', {}, h('span', { class: 'cw-grip', 'aria-hidden': 'true' }, '⠿ '), g.topic),
          h(
            'span',
            { class: 'row' },
            h('button', { type: 'button', class: 'icon', title: 'Move topic up', onclick: () => moveTopic(sec, -1) }, '↑'),
            h('button', { type: 'button', class: 'icon', title: 'Move topic down', onclick: () => moveTopic(sec, 1) }, '↓'),
            h('button', { type: 'button', class: 'btn small', onclick: () => renameTopic(g.topic) }, 'Rename'),
            h('button', { type: 'button', class: 'btn small', onclick: () => removeTopic(sec) }, 'Remove topic'),
          ),
        )
      : h('div', { class: 'cw-head' }, h('h4', { class: 'muted small' }, g.items.length || topics.length ? 'No topic' : ''));
    const sec = h('section', { class: 'cw-topic', ...(g.topic ? { 'data-topic': g.topic, draggable: 'true' } : {}) }, head, ul);
    if (g.topic) {
      sec.addEventListener('dragstart', (ev) => {
        if (dragged) return;
        dragged = sec;
        sec.classList.add('dragging');
        ev.dataTransfer.effectAllowed = 'move';
        ev.dataTransfer.setData('text/plain', g.topic);
      });
      sec.addEventListener('dragend', () => {
        sec.classList.remove('dragging');
        dragged = null;
      });
      sec.addEventListener('dragover', (ev) => {
        if (!dragged || dragged.tagName !== 'SECTION' || dragged === sec) return;
        ev.preventDefault();
        const r = sec.getBoundingClientRect();
        list.insertBefore(dragged, ev.clientY < r.top + r.height / 2 ? sec : sec.nextSibling);
      });
      sec.addEventListener('drop', (ev) => (ev.preventDefault(), persist()));
    }
    return sec;
  };
  const moveTopic = (sec, dir) => {
    const sib = dir < 0 ? sec.previousElementSibling : sec.nextElementSibling;
    if (!sib || !sib.dataset.topic) return; // "No topic" stays first
    list.insertBefore(sec, dir < 0 ? sib : sib.nextSibling);
    persist();
  };
  const renameTopic = async (old) => {
    const name = (prompt('New name for this topic:', old) || '').trim();
    if (!name || name === old) return;
    if (name.length > 60) return alert('A topic name can be up to 60 characters.');
    const sec = [...list.querySelectorAll('.cw-topic[data-topic]')].find((s) => s.dataset.topic === old);
    if (!sec) return;
    sec.dataset.topic = name;
    await persist();
    reload();
  };
  const removeTopic = async (sec) => {
    if (!confirm('Remove this topic? Its work moves to "No topic". Nothing is deleted.')) return;
    const none = list.querySelector('.cw-topic:not([data-topic]) ul');
    for (const li of [...sec.querySelectorAll('li[data-id]')]) none.append(li);
    sec.remove();
    await persist();
    reload();
  };
  list.addEventListener('dragover', dropTarget);

  const draw = () => list.replaceChildren(...(items.length || topics.length ? groupByTopic(items, topics).map(section) : [h('p', { class: 'muted small' }, 'No assignments yet.')]));
  const reload = async () => {
    [items, topics] = await Promise.all([backend.listAssignments(classId), backend.classTopics ? backend.classTopics(classId) : []]);
    for (const a of items) if (a.topic && !topics.includes(a.topic)) topics.push(a.topic); // topics typed in the editor
    draw();
  };
  reload().catch((e) => showError(err, e));

  const addTopic = async () => {
    const name = (prompt('Topic name, e.g. "Week 3: Loops" or "Unit 2: Fractions":') || '').trim();
    if (!name) return;
    if (name.length > 60) return alert('A topic name can be up to 60 characters.');
    if (topics.includes(name)) return alert('There is already a topic with that name.');
    topics.push(name);
    draw();
    await persist();
  };

  const el = h(
    'div',
    { class: 'card assign-card' },
    h(
      'div',
      { class: 'row spread' },
      h('h3', { class: 'big-h' }, 'Classwork'),
      h(
        'div',
        { class: 'row' },
        h('a', { class: 'btn primary', href: `#/assignment-edit/${classId}/new` }, '＋ New assignment'),
        h('a', { class: 'btn', href: `#/grades/${classId}` }, 'Gradebook'),
        moreMenu([
          h('button', { type: 'button', 'data-feature': 'topics', onclick: addTopic }, 'New topic'),
          h('button', { type: 'button', 'data-feature': 'reuse', onclick: () => reuseDialog({ backend, classId, onDone: reload }) }, 'Reuse work'),
          h('a', { href: `#/exercises/${classId}` }, 'Exercise library'),
          h('a', { href: `#/plan/${classId}`, 'data-feature': 'termplan', title: 'Put each assignment in a week of the term' }, 'Plan the term'),
        ]),
      ),
    ),
    h('p', { class: 'muted small' }, 'Drag work or topics (or use ↑ ↓) to change the order students see.'),
    err,
    list,
  );
  return { el, reload };
}

// -------------------------------------------------------------- reuse work --

/** Copy work from any of your classes (archived ones too) into this one, as a draft. */
export function reuseDialog({ backend, classId, onDone }) {
  const err = errorBox();
  const pick = h('select', {});
  const items = h('div', { class: 'reuse-list' }, h('p', { class: 'muted small' }, 'Loading…'));
  const close = () => (dlg.close(), dlg.remove());
  const dlg = h(
    'dialog',
    { class: 'card reuse-dialog', 'aria-label': 'Reuse work' },
    h('h3', {}, 'Reuse work from another class'),
    h('p', { class: 'muted small' }, 'Pick a class (past classes too), then the work to copy. Copies arrive here as drafts with no due date; check them, then untick "draft".'),
    h('label', {}, 'From class', pick),
    err,
    items,
    h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn', onclick: close }, 'Close')),
  );
  dlg.addEventListener('cancel', close);
  document.body.append(dlg);
  dlg.showModal();

  const showClass = async () => {
    err.hidden = true;
    items.replaceChildren(h('p', { class: 'muted small' }, 'Loading…'));
    try {
      const list = await backend.listAssignments(pick.value);
      items.replaceChildren(
        ...(list.length
          ? list.map((a) => {
              const btn = h('button', { type: 'button', class: 'btn small' }, 'Copy here');
              btn.onclick = async () => {
                btn.disabled = true;
                try {
                  await copyAssignment(backend, a.id, classId);
                  btn.textContent = '✓ Copied';
                  onDone?.();
                } catch (e) {
                  showError(err, e);
                  btn.disabled = false;
                }
              };
              return h('div', { class: 'row spread reuse-row' }, h('span', {}, `${icon(a)} ${a.title}`, a.topic ? h('span', { class: 'muted small' }, ` · ${a.topic}`) : ''), btn);
            })
          : [h('p', { class: 'muted small' }, 'That class has no work yet.')]),
      );
    } catch (e) {
      showError(err, e);
    }
  };
  pick.onchange = showClass;
  backend
    .listClasses()
    .then((all) => {
      const mine = all.filter((c) => c.id !== classId && c.role !== 'student' && c.mine !== false);
      if (!mine.length) return items.replaceChildren(h('p', { class: 'muted small' }, 'You have no other classes yet.'));
      pick.replaceChildren(...mine.map((c) => h('option', { value: c.id }, c.archivedAt ? `📦 ${c.name} (past)` : c.name)));
      showClass();
    })
    .catch((e) => showError(err, e));
  return dlg;
}

/** Copies one assignment (with its answer key and hints) into a class as a draft. */
export async function copyAssignment(backend, id, toClass) {
  const full = await backend.getAssignment(id);
  const { mine, hintCount, className, classId, position, createdAt, assignees, ...rest } = full;
  const s = { ...(rest.settings || {}) };
  delete s.publishAt;
  return backend.saveAssignment(toClass, { ...rest, id: undefined, published: false, dueAt: null, settings: s, key: full.key || undefined, hints: full.hints || [] });
}

// ----------------------------------------------- editor: topic, who, files --

const youTubeId = (url) => /(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/))([\w-]{11})/.exec(url || '')?.[1] || null;
const MAX_FILES = 2_000_000;

/** The editor's "Topic, who it is for, and attachments" box. values() gives { topic, assignees, attachments }. */
export function editorExtras({ backend, classId, a, isCode, addStarter }) {
  // topic
  const topic = h('input', { value: a.topic || '', maxlength: 60, list: 'cw-topics', placeholder: 'e.g. Week 3: Loops (optional)' });
  const topicList = h('datalist', { id: 'cw-topics' });
  backend.classTopics?.(classId).then((t) => topicList.replaceChildren(...t.map((x) => h('option', { value: x })))).catch(() => {});

  // grade category (when the class uses weighted categories)
  const category = h('select', {}, h('option', { value: '' }, 'No category'));
  const catLabel = h('label', { hidden: true, 'data-feature': 'gradecategories' }, 'Grade category', category);
  backend.classGrading?.(classId)
    .then((g) => {
      if (g?.mode !== 'weighted' || !g.categories?.length) return;
      category.append(...g.categories.map((c) => h('option', { value: c.id }, `${c.name} (${c.weight}%)`)));
      category.value = a.settings?.category || '';
      catLabel.hidden = false;
    })
    .catch(() => {});

  // who it is for
  const everyone = h('input', { type: 'radio', name: 'cw-who', checked: !a.assignees?.length });
  const some = h('input', { type: 'radio', name: 'cw-who', checked: !!a.assignees?.length });
  const picks = h('div', { class: 'chip-row cw-who', hidden: !a.assignees?.length });
  const chosen = new Set(a.assignees || []);
  backend
    .getRoster(classId)
    .then((r) =>
      picks.replaceChildren(
        ...(r.students.length
          ? r.students.map((s) => {
              const box = h('input', { type: 'checkbox', value: s.studentId, checked: chosen.has(s.studentId) });
              box.onchange = () => (box.checked ? chosen.add(s.studentId) : chosen.delete(s.studentId));
              return h('label', { class: 'inline chip' }, box, ' ', s.displayName);
            })
          : [h('span', { class: 'muted small' }, 'No students have joined yet.')]),
      ),
    )
    .catch(() => {});
  everyone.onchange = some.onchange = () => (picks.hidden = !some.checked);

  // attachments
  let files = structuredClone(a.attachments || []);
  const list = h('ul', { class: 'file-chips' });
  const draw = () =>
    list.replaceChildren(
      ...(files.length
        ? files.map((f, i) =>
            h(
              'li',
              {},
              f.kind === 'youtube' ? '▶ ' : f.kind === 'file' ? '📎 ' : '🔗 ',
              h('span', {}, f.title),
              h('button', { type: 'button', class: 'icon', title: 'Remove', onclick: () => (files.splice(i, 1), draw()) }, '✕'),
            ),
          )
        : [h('li', { class: 'muted small' }, 'Nothing attached.')]),
    );
  draw();
  const addLink = () => {
    const url = (prompt('Paste a link (a web page or a YouTube video):') || '').trim();
    if (!url) return;
    if (!/^https?:\/\/\S+$/.test(url)) return alert('That does not look like a web address. It should start with https://');
    if (files.length >= 10) return alert('Up to 10 attachments.');
    const yt = youTubeId(url);
    const title = (prompt('A short title for it (optional):', '') || '').trim();
    files.push({ kind: yt ? 'youtube' : 'link', url, title: title || (yt ? 'YouTube video' : url.replace(/^https?:\/\//, '').slice(0, 80)) });
    draw();
  };
  const upload = h('input', { type: 'file', multiple: true, hidden: true });
  const copyBox = h('input', { type: 'checkbox' });
  const copyLabel = h('label', { class: 'inline small' }, copyBox, ' 📄 Give each student their own copy to edit (text and code files go into their folder)');
  upload.onchange = async () => {
    for (const f of upload.files) {
      if (copyBox.checked && isCode() && f.size < 500_000 && !/\.(pdf|png|jpe?g|gif|webp|docx?|xlsx?|pptx?|zip)$/i.test(f.name)) {
        addStarter({ path: f.name.replace(/[\\/]/g, '_'), content: await f.text() });
        continue;
      }
      const data = await new Promise((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(r.result);
        r.onerror = () => rej(r.error);
        r.readAsDataURL(f);
      });
      if (files.length >= 10) return alert('Up to 10 attachments.');
      if (JSON.stringify(files).length + data.length > MAX_FILES) {
        alert(`${f.name} is too big. Attached files can be 2 MB in all; put bigger files in Google Drive and attach the link.`);
        continue;
      }
      files.push({ kind: 'file', name: f.name, title: f.name, data: data.replace(/^data:;/, 'data:application/octet-stream;') });
    }
    upload.value = '';
    draw();
  };
  const showCopy = () => (copyLabel.hidden = !isCode());
  showCopy();

  const el = h(
    'fieldset',
    { class: 'card' },
    h('legend', {}, 'Topic, who it is for, and attachments'),
    h('div', { class: 'two' }, h('label', { 'data-feature': 'topics' }, 'Topic', topic, topicList), catLabel),
    h(
      'div',
      { 'data-feature': 'assignsome' },
      h('p', { class: 'small' }, 'For'),
      h('div', { class: 'row' }, h('label', { class: 'inline' }, everyone, ' All students'), h('label', { class: 'inline' }, some, ' Only some students')),
      picks,
    ),
    h(
      'div',
      { 'data-feature': 'attachments' },
      h('p', { class: 'small' }, 'Attachments'),
      list,
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn small', onclick: addLink }, 'Link or YouTube'), h('button', { type: 'button', class: 'btn small', onclick: () => upload.click() }, 'File'), upload),
      copyLabel,
      h('p', { class: 'muted small' }, 'Students can open links and download files. Files can be 2 MB in all.'),
    ),
  );
  return {
    el,
    showCopy,
    values: () => {
      if (some.checked && !chosen.size) throw new Error('Pick at least one student, or choose "All students"');
      return { topic: topic.value.trim() || null, assignees: some.checked ? [...chosen] : null, attachments: files, category: category.value || null };
    },
  };
}

/** Attachments on a student's assignment page: links, videos you can play here, files to download. */
export function attachmentsView(list = []) {
  if (!list.length) return '';
  return h(
    'div',
    { class: 'card cw-attach' },
    h('h3', {}, 'Attached'),
    ...list.map((f) => {
      if (f.kind === 'youtube') {
        const id = youTubeId(f.url);
        return h(
          'div',
          { class: 'cw-video' },
          h('p', {}, '▶ ', h('a', { href: f.url, target: '_blank', rel: 'noopener' }, f.title)),
          id && h('iframe', { src: `https://www.youtube-nocookie.com/embed/${id}`, title: f.title, loading: 'lazy', allow: 'encrypted-media; picture-in-picture', allowfullscreen: true, referrerpolicy: 'strict-origin-when-cross-origin' }),
        );
      }
      if (f.kind === 'file') return h('p', {}, '📎 ', h('a', { href: f.data, download: f.name }, f.title), h('span', { class: 'muted small' }, ' (download)'));
      return h('p', {}, '🔗 ', h('a', { href: f.url, target: '_blank', rel: 'noopener noreferrer' }, f.title));
    }),
  );
}

// ---------------------------------------------------------- join by link --

/** The link that joins a class. */
export const joinLink = (code) => `${location.origin}${location.pathname}#/join/${encodeURIComponent(code)}`;

/** Teacher: the join code, a link and QR code to share, a new code, or joining off. */
export function joinPanel({ backend, classId, cls, onChange }) {
  const err = errorBox();
  const body = h('div', {});
  let c = { ...cls };
  const draw = () => {
    const link = joinLink(c.joinCode);
    const qr = h('div', { class: 'cw-qr' });
    qrReady().then(() => (qr.innerHTML = qrSvg(link, 45)));
    const copy = h('button', { type: 'button', class: 'btn small' }, 'Copy link');
    copy.onclick = async () => {
      try {
        await navigator.clipboard.writeText(link);
        copy.textContent = '✓ Copied';
      } catch {
        prompt('Copy this link:', link);
      }
    };
    const open = h('input', { type: 'checkbox', checked: c.joinOpen !== false });
    open.onchange = async () => {
      err.hidden = true;
      try {
        await backend.setJoinOpen(classId, open.checked);
        c.joinOpen = open.checked;
        draw();
        onChange?.(c);
      } catch (e) {
        open.checked = !open.checked;
        showError(err, e);
      }
    };
    const reset = h('button', { type: 'button', class: 'btn small' }, 'New code');
    reset.onclick = async () => {
      if (!confirm('Make a new join code? The old code and link stop working. Students already in the class stay in it.')) return;
      try {
        c.joinCode = await backend.resetJoinCode(classId);
        draw();
        onChange?.(c);
      } catch (e) {
        showError(err, e);
      }
    };
    body.replaceChildren(
      h(
        'div',
        { class: 'cw-join' },
        h(
          'div',
          {},
          c.joinOpen === false ? h('p', {}, h('span', { class: 'pill' }, 'Joining is off: the code and link do not work')) : '',
          h('p', { class: 'small' }, 'Link: ', h('code', { class: 'cw-link' }, link)),
          h('div', { class: 'row' }, copy, reset),
          h('label', { class: 'inline' }, open, ' Students can join with the code or link'),
        ),
        c.joinOpen !== false ? qr : '',
      ),
    );
  };
  draw();
  return h('details', { class: 'card join-panel', 'data-feature': 'joinlink' }, h('summary', {}, 'Join link and QR code, a new code, or turn joining off'), err, body);
}

const PENDING = 'classcode_join';
/** Remember a join code from a link until the student has signed in. */
export function rememberJoin(code) {
  try {
    sessionStorage.setItem(PENDING, code);
  } catch {}
}
/** A join code waiting from a link, if any (and forget it). */
export function takeJoin() {
  try {
    const v = sessionStorage.getItem(PENDING);
    sessionStorage.removeItem(PENDING);
    return v;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------- video call link --

/** Teacher: the class's video call link (Google Meet, Zoom, Teams...): start it, change it or remove it. */
export function meetControl({ backend, classId, link }) {
  const box = h('p', { class: 'meet-line muted' });
  const draw = () =>
    box.replaceChildren(
            link ? h('a', { class: 'btn small primary', href: link, target: '_blank', rel: 'noopener noreferrer' }, 'Start the call') : h('span', {}, 'No link yet.'),
      h(
        'button',
        {
          type: 'button',
          class: 'btn small',
          onclick: async () => {
            const v = prompt('Paste the link of your video call (Google Meet, Zoom, Microsoft Teams…). Students see a "Join video call" button. Leave it empty to remove it.', link || '');
            if (v == null) return;
            try {
              await backend.setMeetLink(classId, v.trim() || null);
              link = v.trim() || null;
              draw();
            } catch (e) {
              alert(e.message || String(e));
            }
          },
        },
        link ? 'Change link' : 'Add a link',
      ),
    );
  draw();
  return box;
}
