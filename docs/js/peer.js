// Peer review: students review classmates' handed-in work without names
// ("what's good" and "one idea to make it better"); teachers start and close
// rounds and can hide any review.

import { h, when, codeView } from './assignments.js';
import { reportButton } from './safety.js';

const errorBox = () => h('p', { class: 'error', role: 'alert', hidden: true });
const showError = (box, e) => {
  box.textContent = e.message;
  box.hidden = false;
};
const realFiles = (files) => (files || []).filter((f) => !f.path.endsWith('/'));

// ------------------------------------------------------------ class page --

export function peerCard({ backend, classId }) {
  const err = errorBox();
  const list = h('div', {}, h('p', { class: 'muted small' }, 'Loading…'));
  const load = async () => {
    const items = (await backend.listAssignments(classId)).filter((a) => a.kind !== 'quiz');
    list.replaceChildren(
      ...(items.length
        ? items.map((a) => {
            const count = h('input', { type: 'number', min: 1, max: 5, value: 2, class: 'pts', 'aria-label': 'Reviews each student writes' });
            const act = async (fn) => {
              err.hidden = true;
              try {
                await fn();
                await load();
              } catch (e) {
                showError(err, e);
              }
            };
            return h(
              'div',
              { class: 'row spread peer-row' },
              h('div', {}, h('strong', {}, a.title), ' ', h('span', { class: 'muted small' }, `${a.turnedIn ?? 0} handed in`), ' ', a.peerReview == null ? '' : h('span', { class: a.peerReview ? 'pill ok' : 'pill' }, a.peerReview ? 'Peer review open' : 'Peer review closed')),
              h(
                'div',
                { class: 'row' },
                a.peerReview == null
                  ? [h('label', { class: 'inline small' }, 'Each student reviews ', count), h('button', { class: 'btn small primary', type: 'button', onclick: () => act(() => backend.startPeerReview(a.id, Number(count.value) || 2)) }, '🤝 Start peer review')]
                  : [
                      h('a', { class: 'btn small', href: `#/peer-reviews/${classId}/${a.id}` }, 'See reviews'),
                      h('button', { class: 'btn small', type: 'button', onclick: () => act(() => backend.setPeerReviewOpen(a.id, !a.peerReview)) }, a.peerReview ? 'Close' : 'Reopen'),
                    ],
              ),
            );
          })
        : [h('p', { class: 'muted small' }, 'Make a coding assignment first. Once students hand it in, they can review each other\'s work.')]),
    );
  };
  load().catch((e) => showError(err, e));
  return h(
    'div',
    { class: 'card', 'data-feature': 'peerreview' },
    h('h3', {}, '🤝 Peer review'),
    h('p', { class: 'muted' }, "Students who handed in get classmates' work to review, without names: something good, and one idea to make it better. You can read every review and hide any that isn't kind."),
    err,
    list,
  );
}

/** Every review for one assignment, with names, for the teacher. */
export function peerReviewsView({ backend, page, classId, assignmentId }) {
  const err = errorBox();
  const title = h('h2', {}, '🤝 Peer reviews');
  const body = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  const load = async () => {
    const [rows, a] = await Promise.all([backend.peerReviewsFor(assignmentId), backend.getAssignment(assignmentId)]);
    title.textContent = `🤝 ${a.title} · Peer reviews`;
    const done = rows.filter((r) => r.submittedAt);
    const byAuthor = new Map();
    for (const r of rows) byAuthor.set(r.author, [...(byAuthor.get(r.author) || []), r]);
    body.replaceChildren(
      h('p', { class: 'muted' }, `${done.length} of ${rows.length} reviews written.`),
      ...(rows.length
        ? [...byAuthor].map(([author, list]) =>
            h(
              'div',
              { class: 'card' },
              h('h3', {}, `Work by ${author}`),
              ...list.map((r) =>
                h(
                  'div',
                  { class: 'peer-review' + (r.hidden ? ' hidden-review' : '') },
                  h('div', { class: 'muted small' }, `From ${r.reviewer}${r.submittedAt ? ` · ${when(r.submittedAt)}` : ' · not written yet'}${r.hidden ? ' · hidden from the student' : ''}`),
                  r.submittedAt && [h('p', {}, h('strong', {}, '👍 Good: '), r.good), h('p', {}, h('strong', {}, '💡 Idea: '), r.better)],
                  r.submittedAt &&
                    h(
                      'button',
                      {
                        class: 'btn small',
                        type: 'button',
                        onclick: async () => {
                          try {
                            await backend.hidePeerReview(r.id, !r.hidden);
                            await load();
                          } catch (e) {
                            showError(err, e);
                          }
                        },
                      },
                      r.hidden ? 'Show to the student' : 'Hide from the student',
                    ),
                ),
              ),
            ),
          )
        : [h('p', { class: 'muted' }, 'No reviews yet. Students get work to review when they open the assignment after handing it in.')]),
    );
  };
  load().catch((e) => showError(err, e));
  return page(h('p', {}, h('a', { href: `#/class/${classId}` }, '← Back to the class')), title, err, body);
}

// -------------------------------------------------------------- students --

/** The student's peer review page for one assignment. */
export function studentPeerView({ backend, page, assignmentId }) {
  const err = errorBox();
  const title = h('h2', {}, '🤝 Peer review');
  const back = h('a', { href: '#' }, '← My classes');
  const body = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  const load = async () => {
    const [a, r] = await Promise.all([backend.getAssignment(assignmentId), backend.myPeerReviews(assignmentId)]);
    title.textContent = `🤝 ${a.title} · Peer review`;
    back.href = `#/assignment/${assignmentId}`;
    back.textContent = `← ${a.title}`;
    const parts = [];
    if (!r.started) parts.push(h('p', { class: 'muted' }, "Your teacher hasn't started peer review for this assignment."));
    else if (!r.handedIn && r.open) parts.push(h('div', { class: 'card' }, h('p', {}, "Hand in your own work first. Then you'll get classmates' work to review here.")));
    else if (!r.toReview.length) parts.push(h('div', { class: 'card' }, h('p', { class: 'muted' }, r.open ? 'No classmates have handed in yet. Come back a bit later.' : 'Peer review has closed.')));
    r.toReview.forEach((rv, i) => {
      const good = h('textarea', { rows: 2, maxlength: 2000, placeholder: 'Something they did well, e.g. "Clear variable names"', disabled: !r.open });
      const better = h('textarea', { rows: 2, maxlength: 2000, placeholder: 'One idea to make it better, e.g. "Add a comment above each function"', disabled: !r.open });
      good.value = rv.good || '';
      better.value = rv.better || '';
      const msg = h('span', { class: 'muted small' }, rv.submittedAt ? `Sent ${when(rv.submittedAt)}` : '');
      const files = realFiles(rv.files);
      parts.push(
        h(
          'div',
          { class: 'card' },
          h('h3', {}, `Classmate ${i + 1}`),
          files.length ? files.map((f) => codeView(f, [], null, false)) : h('p', { class: 'muted' }, 'No files.'),
          h(
            'form',
            {
              class: 'peer-form',
              onsubmit: async (ev) => {
                ev.preventDefault();
                err.hidden = true;
                try {
                  await backend.submitPeerReview(rv.id, good.value, better.value);
                  msg.textContent = 'Sent ✓';
                } catch (e) {
                  showError(err, e);
                }
              },
            },
            h('label', {}, '👍 What is good about it?', good),
            h('label', {}, '💡 One idea to make it better', better),
            r.open && h('div', { class: 'row' }, h('button', { class: 'btn primary' }, rv.submittedAt ? 'Update review' : 'Send review'), msg),
            h('p', { class: 'muted small' }, 'Be kind and specific. Your classmate sees what you write but not your name; your teacher sees both.'),
          ),
        ),
      );
    });
    parts.push(
      h(
        'div',
        { class: 'card' },
        h('h3', {}, 'What classmates said about your work'),
        ...(r.aboutMe.length ? r.aboutMe.map((x) => h('div', { class: 'peer-review' }, h('p', {}, h('strong', {}, '👍 '), x.good), h('p', {}, h('strong', {}, '💡 '), x.better), x.id ? reportButton({ backend, classId: a.classId, kind: 'peer', target: x.id, excerpt: `${x.good}\n${x.better}` }) : '')) : [h('p', { class: 'muted small' }, 'Nothing yet.')]),
      ),
    );
    body.replaceChildren(...parts);
  };
  load().catch((e) => showError(err, e));
  return page(h('p', {}, back), title, err, body);
}
