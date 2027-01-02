// 💬 The class stream: announcements, question posts and (if the teacher
// allows) students' own posts, each with comments. Plus private comments
// between a student and the teacher on an assignment.

import { h, when } from './assignments.js';
import { monogram } from './home.js';
const errorBox = () => h('p', { class: 'error', role: 'alert', hidden: true });
const showError = (box, e) => {
  box.textContent = e?.message || String(e);
  box.hidden = false;
};

const text = (s) => h('div', { class: 'post-body' }, ...String(s || '').split('\n').flatMap((line, i) => (i ? [h('br'), line] : [line])));
const toIso = (v) => (v ? new Date(v).toISOString() : null);

// the writer's initials in a circle, beside what they wrote
const pic = (name, teacher) => h('span', { class: `mono-pic${teacher ? ' staff' : ''}`, 'aria-hidden': 'true' }, monogram(name));

export function streamView({ backend, page, classId, me, hero, aside }) {
  const err = errorBox();
  const list = h('div', { class: 'stream-list' }, h('p', { class: 'muted' }, 'Loading…'));
  const top = h('div', {});
  let teacher = false;
  let data = null;

  backend
    .listClasses()
    .then((all) => {
      const c = all.find((x) => x.id === classId);
      teacher = !!c && c.role !== 'student' && me.role !== 'student';
      return load();
    })
    .catch((e) => showError(err, e));

  async function load() {
    data = await backend.streamList(classId);
    drawTop();
    list.replaceChildren(...(data.posts.length ? data.posts.map(post) : [h('div', { class: 'card empty-card' }, h('h3', {}, 'Nothing here yet'), h('p', { class: 'muted' }, teacher ? 'Post a message or a question, and your class sees it here.' : 'Messages and questions from your teacher show here.'))]));
  }
  const act = (fn) => async () => {
    err.hidden = true;
    try {
      await fn();
      await load();
    } catch (e) {
      showError(err, e);
    }
  };

  // ---- writing a post ----
  function drawTop() {
    if (!teacher) {
      top.replaceChildren(
        data.mode === 'post' && !data.muted ? composer(false) : '',
        data.muted ? h('p', { class: 'muted small' }, '🔇 Your teacher has turned off posting and comments for you in this class.') : '',
      );
      return;
    }
    const mode = h('select', { 'aria-label': 'What students can do' }, h('option', { value: 'post' }, 'Students can post and comment'), h('option', { value: 'comment' }, 'Students can only comment'), h('option', { value: 'none' }, 'Only teachers can post and comment'));
    mode.value = data.mode;
    mode.onchange = act(() => backend.streamSettings(classId, mode.value));
    top.replaceChildren(composer(true), h('div', { class: 'row small stream-settings' }, h('label', { class: 'inline' }, mode)));
  }

  function composer(isTeacher) {
    const body = h('textarea', { rows: 3, maxlength: 2000, placeholder: isTeacher ? 'Share something with your class…' : 'Write to your class…' });
    const kind = h('select', { 'aria-label': 'Kind of post' }, h('option', { value: 'note' }, 'Announcement'), h('option', { value: 'question' }, 'Question'));
    const qType = h('select', { 'aria-label': 'Answer type' }, h('option', { value: 'short' }, 'Short answer'), h('option', { value: 'choice' }, 'Multiple choice'));
    const options = h('textarea', { rows: 3, placeholder: 'One choice per line', hidden: true });
    const showAnswers = h('input', { type: 'checkbox' });
    const qBox = h('div', { class: 'q-box', hidden: true }, h('div', { class: 'row' }, qType), options, h('label', { class: 'inline small' }, showAnswers, ' Students see classmates\' answers after answering'));
    const at = h('input', { type: 'datetime-local', 'aria-label': 'Post later' });
    const pin = h('input', { type: 'checkbox' });
    kind.onchange = () => (qBox.hidden = kind.value !== 'question');
    qType.onchange = () => (options.hidden = qType.value !== 'choice');
    const post = h('button', { class: 'btn primary', type: 'button' }, 'Post');
    post.onclick = act(async () => {
      const q = kind.value === 'question' ? { type: qType.value, options: qType.value === 'choice' ? options.value.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 10) : [], showAnswers: showAnswers.checked } : null;
      if (q?.type === 'choice' && q.options.length < 2) throw new Error('Add at least two choices');
      await backend.streamPost(classId, { body: body.value, kind: kind.value, question: q, publishAt: toIso(at.value), pinned: pin.checked });
      body.value = '';
      options.value = '';
      at.value = '';
      pin.checked = false;
    });
    return h(
      'div',
      { class: 'card composer' },
      h('div', { class: 'composer-top' }, pic(me.displayName, isTeacher), body),
      isTeacher ? qBox : '',
      h('div', { class: 'row' }, isTeacher ? kind : '', isTeacher ? h('label', { class: 'inline small', 'data-feature': 'schedule' }, 'Post at ', at) : '', isTeacher ? h('label', { class: 'inline small' }, pin, ' Pin to the top') : '', h('span', { class: 'grow' }), post),
    );
  }

  // ---- a post ----
  function post(p) {
    const mine = p.authorId === me.id;
    const canComment = teacher || (!data.muted && data.mode !== 'none');
    const later = p.publishAt && new Date(p.publishAt) > new Date();
    const tools = h(
      'div',
      { class: 'row post-tools' },
      teacher && h('button', { class: 'btn small', type: 'button', onclick: act(() => backend.streamPin(p.id, !p.pinned)) }, p.pinned ? 'Unpin' : 'Pin'),
      (teacher || (mine && p.byStudent)) && h('button', { class: 'btn small', type: 'button', onclick: () => confirm('Delete this post and its comments?') && act(() => backend.streamDelete(p.id))() }, 'Delete'),
      teacher && p.byStudent && h('button', { class: 'btn small', type: 'button', title: 'Turn off posting and comments for this student', onclick: () => confirm(`Mute ${p.authorName} in the stream?`) && act(() => backend.streamMute(classId, p.authorId, true))() }, 'Mute'),
    );
    return h(
      'article',
      { class: `card post${p.pinned ? ' pinned' : ''}${p.kind === 'question' ? ' question' : ''}` },
      h(
        'div',
        { class: 'post-head' },
        pic(p.authorName, !p.byStudent),
        h('div', { class: 'post-who' }, h('strong', {}, p.authorName), h('span', { class: 'muted small' }, when(p.publishAt || p.createdAt))),
        p.pinned ? h('span', { class: 'pill' }, 'Pinned') : '',
        later ? h('span', { class: 'pill' }, `Posts ${when(p.publishAt)}`) : '',
        p.kind === 'question' ? h('span', { class: 'pill' }, 'Question') : '',
        tools,
      ),
      text(p.body),
      p.kind === 'question' ? question(p) : '',
      comments(p, canComment),
    );
  }

  function question(p) {
    const q = p.question || { type: 'short' };
    const answers = p.answers ? h('div', { class: 'answers' }, h('p', { class: 'small' }, h('strong', {}, `${p.answers.length} answer${p.answers.length === 1 ? '' : 's'}`)), ...p.answers.map((a) => h('p', { class: 'small' }, h('strong', {}, a.name), `: ${a.answer}`))) : '';
    if (teacher) return answers;
    let input;
    if (q.type === 'choice') {
      const name = `q-${p.id}`;
      input = h('div', { class: 'choices' }, ...(q.options || []).map((o) => h('label', { class: 'inline' }, h('input', { type: 'radio', name, value: o, checked: p.myAnswer === o }), ' ', o)));
    } else input = h('textarea', { rows: 2, maxlength: 1000, placeholder: 'Your answer' });
    if (q.type !== 'choice' && p.myAnswer) input.value = p.myAnswer;
    const send = h('button', { class: 'btn small primary', type: 'button' }, p.myAnswer ? 'Change answer' : 'Answer');
    send.onclick = act(() => backend.streamAnswer(p.id, q.type === 'choice' ? input.querySelector('input:checked')?.value || '' : input.value));
    return h('div', { class: 'q-answer' }, p.myAnswer ? h('p', { class: 'small' }, '✓ You answered: ', h('strong', {}, p.myAnswer)) : '', input, send, answers);
  }

  function comments(p, canComment) {
    const box = h('input', { maxlength: 1000, placeholder: 'Add a comment…', 'aria-label': 'Add a comment' });
    const send = () => box.value.trim() && act(() => backend.streamComment(p.id, box.value))();
    box.addEventListener('keydown', (e) => e.key === 'Enter' && send());
    return h(
      'div',
      { class: 'comments' },
      ...p.comments.map((c) =>
        h(
          'div',
          { class: 'comment' },
          pic(c.authorName, c.teacher),
          h('div', {},
          h('strong', {}, c.authorName), c.teacher ? h('span', { class: 'pill small' }, 'Teacher') : '',
          h('span', { class: 'muted small' }, ` ${when(c.createdAt)}`),
          (teacher || c.authorId === me.id) && h('button', { class: 'icon', type: 'button', title: 'Delete', onclick: act(() => backend.streamDeleteComment(c.id)) }, '✕'),
          h('div', {}, c.body)),
        ),
      ),
      canComment ? h('div', { class: 'row comment-new' }, box, h('button', { class: 'btn small', type: 'button', onclick: send }, 'Send')) : '',
    );
  }

  return page(hero, h('h2', { class: 'sr-only' }, 'Stream'), h('div', { class: 'class-cols' }, aside, h('div', { class: 'stream-col' }, err, top, list)));
}

/** Private comments between a student and the teacher, on one assignment. */
export function privateComments({ backend, assignmentId, studentId = null, teacherView = false }) {
  const list = h('div', { class: 'pc-list' });
  const input = h('input', { maxlength: 1000, placeholder: teacherView ? 'Private reply to this student…' : 'Private comment to your teacher…', 'aria-label': 'Private comment' });
  const err = h('p', { class: 'error small', hidden: true });
  const load = async () => {
    const msgs = await backend.privateThread(assignmentId, studentId);
    list.replaceChildren(...(msgs.length ? msgs.map((m) => h('div', { class: `pc${m.mine ? ' mine' : ''}` }, h('strong', {}, m.authorName), h('span', { class: 'muted small' }, ` ${when(m.createdAt)}`), h('div', {}, m.body))) : [h('p', { class: 'muted small' }, 'No private comments yet.')]));
  };
  const send = async () => {
    if (!input.value.trim()) return;
    err.hidden = true;
    try {
      await backend.privateComment(assignmentId, input.value, studentId);
      input.value = '';
      await load();
    } catch (e) {
      err.textContent = e.message;
      err.hidden = false;
    }
  };
  input.addEventListener('keydown', (e) => e.key === 'Enter' && send());
  load().catch(() => {});
  return h('details', { class: 'card private-comments', 'data-feature': 'privatecomments', open: true }, h('summary', {}, h('strong', {}, 'Private comments')), h('p', { class: 'muted small' }, teacherView ? 'Only this student and the class\'s teachers see these.' : 'Only you and your teachers see these.'), list, h('div', { class: 'row' }, input, h('button', { class: 'btn small', type: 'button', onclick: send }, 'Send')), err);
}
