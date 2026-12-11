// ⧉ Copy a class: a new, empty class (no students) with this class's setup:
// starter files, work (as drafts), learning materials, step-by-step lessons
// and coding words. Handy for a second group of the same course.
import { h } from './assignments.js';
import { copyAssignment } from './classwork.js';

export function openCopyClass({ backend, classId, className }) {
  const dlg = h('dialog', { class: 'cc-dialog', 'aria-label': 'Copy this class' });
  const name = h('input', { maxlength: 80, value: `${className} (copy)`, 'aria-label': 'Name of the new class' });
  const tick = (label, on = true) => {
    const box = h('input', { type: 'checkbox', checked: on });
    return [box, h('label', { class: 'check' }, box, ` ${label}`)];
  };
  const [files, filesL] = tick('Starter files (the model workspace)');
  const [work, workL] = tick('Work, as drafts with no due dates');
  const [mats, matsL] = tick('Learning materials');
  const [lessons, lessonsL] = tick('Step-by-step lessons (hidden until you show them)');
  const [words, wordsL] = tick('Coding words');
  const log = h('ul', { class: 'cc-log small' });
  const err = h('p', { class: 'error small', role: 'alert', hidden: true });
  const close = () => (dlg.close(), dlg.remove());
  const go = h('button', { class: 'btn primary', type: 'button' }, 'Make the copy');
  const step = async (label, fn) => {
    const li = h('li', {}, `${label}: working…`);
    log.append(li);
    try {
      const n = await fn();
      li.textContent = `✅ ${label}${n == null ? '' : `: ${n}`}`;
    } catch (e) {
      li.textContent = `⚠ ${label}: ${e.message}`;
    }
  };
  go.onclick = async () => {
    const nm = name.value.trim();
    if (!nm) return ((err.textContent = 'Give the new class a name.'), (err.hidden = false));
    err.hidden = true;
    go.disabled = true;
    log.replaceChildren();
    let created;
    try {
      created = await backend.createClass(nm);
    } catch (e) {
      go.disabled = false;
      return ((err.textContent = e.message), (err.hidden = false));
    }
    const to = created.id;
    if (files.checked)
      await step('Starter files', async () => {
        const list = (await backend.listStarterFiles(classId)) || [];
        for (const f of list) await backend.saveStarterFile(to, f.path, f.content);
        return list.length;
      });
    if (work.checked)
      await step('Work', async () => {
        const list = (await backend.listAssignments(classId)).filter((a) => a.mine !== false);
        for (const a of list) await copyAssignment(backend, a.id, to);
        return list.length;
      });
    if (mats.checked)
      await step('Learning materials', async () => {
        const list = await backend.listMaterials(classId);
        for (const m of list) {
          const body = m.kind === 'file' && m.body == null ? await backend.materialFile(m.id) : m.body;
          await backend.addMaterial(to, { kind: m.kind, title: m.title, body, fileName: m.fileName, hidden: !!m.hidden });
        }
        return list.length;
      });
    if (lessons.checked)
      await step('Lessons', async () => {
        const list = await backend.listLessons(classId);
        for (const l of list) await backend.saveLesson(to, { title: l.title, steps: l.steps, published: false });
        return list.length;
      });
    if (words.checked && backend.classWords)
      await step('Coding words', async () => {
        const list = await backend.classWords(classId);
        if (list.length) await backend.saveClassWords(to, list.map(({ word, meaning, example }) => ({ word, meaning, example })));
        return list.length;
      });
    go.replaceWith(h('a', { class: 'btn primary', href: `#/class/${to}`, onclick: close }, 'Open the new class'));
  };
  dlg.append(
    h('h3', {}, '⧉ Copy this class'),
    h('p', { class: 'muted small' }, 'Makes a new class with no students, set up like this one. Nothing in this class changes. Students join the new class with its own code.'),
    h('label', { class: 'cc-name' }, 'Name ', name),
    h('div', { class: 'cc-ticks' }, filesL, workL, matsL, lessonsL, wordsL),
    err,
    log,
    h('div', { class: 'row' }, go, h('button', { class: 'btn', type: 'button', onclick: close }, 'Close')),
  );
  document.body.append(dlg);
  dlg.showModal();
  name.select();
}
