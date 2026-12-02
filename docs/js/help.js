// Help: the help robot (answers stored in faq.js, nothing sent anywhere), the
// "Need help?" corner on the sign-in page, and help requests to teachers.

/* global marked */

import { h, when } from './assignments.js';
import { answer, PUBLIC_TOPICS } from './faq.js';

/** Markdown from the AI as safe HTML: no scripts, no event handlers, links open in a new tab. */
export function safeMarkdown(md) {
  const box = document.createElement('div');
  box.className = 'ai-md';
  const doc = new DOMParser().parseFromString(`<body>${typeof marked !== 'undefined' ? marked.parse(md || '') : (md || '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])}`, 'text/html');
  for (const el of doc.querySelectorAll('script, style, iframe, object, embed, form, input, button, link, meta, base, img')) el.remove();
  for (const el of doc.querySelectorAll('*')) {
    for (const a of [...el.attributes]) if (/^on/i.test(a.name) || a.name === 'style' || (/^(href|src)$/i.test(a.name) && !/^(https?:|mailto:|#)/i.test(a.value.trim()))) el.removeAttribute(a.name);
    if (el.tagName === 'A') {
      el.target = '_blank';
      el.rel = 'noopener noreferrer';
    }
  }
  box.append(...doc.body.childNodes);
  // a copy button on each code block
  for (const pre of box.querySelectorAll('pre')) {
    const btn = h('button', { class: 'copy-code', type: 'button', title: 'Copy code' }, 'Copy');
    btn.onclick = async () => {
      try {
        await navigator.clipboard.writeText(pre.innerText.replace(/Copy$/, ''));
        btn.textContent = 'Copied ✓';
        setTimeout(() => (btn.textContent = 'Copy'), 1500);
      } catch {}
    };
    pre.append(btn);
  }
  return box;
}

/**
 * A chat box. send(text, history) -> reply (Markdown) or throws.
 * history is [{ role: 'user'|'model', text }] before this question.
 */
export function chatBox({ intro, suggestions = [], placeholder = 'Ask a question…', send, extras, footer }) {
  const history = [];
  const list = h('div', { class: 'ai-msgs', role: 'log', 'aria-live': 'polite' });
  const input = h('textarea', { rows: 2, placeholder, maxlength: 4000, 'aria-label': 'Your question' });
  const sendBtn = h('button', { class: 'btn primary', type: 'submit' }, 'Send');
  const chips = h('div', { class: 'ai-chips' });
  let busy = false;

  const bubble = (role, content) => {
    const el = h('div', { class: `ai-msg ${role}` });
    el.append(role === 'model' ? safeMarkdown(content) : h('div', { class: 'msg-body' }, content));
    list.append(el);
    list.scrollTop = list.scrollHeight;
    return el;
  };
  const reset = () => {
    history.length = 0;
    list.replaceChildren();
    if (intro) bubble('model', intro);
    chips.hidden = !suggestions.length;
  };
  const ask = async (text) => {
    text = text.trim();
    if (!text || busy) return;
    busy = true;
    sendBtn.disabled = true;
    chips.hidden = true;
    bubble('user', text);
    const wait = h('div', { class: 'ai-msg model thinking' }, h('span', { class: 'dots' }, 'Thinking'));
    list.append(wait);
    list.scrollTop = list.scrollHeight;
    try {
      const reply = await send(text, history.slice());
      history.push({ role: 'user', text }, { role: 'model', text: reply });
      wait.remove();
      bubble('model', reply);
    } catch (e) {
      wait.remove();
      list.append(h('div', { class: 'ai-msg error' }, e.message));
      list.scrollTop = list.scrollHeight;
    }
    busy = false;
    sendBtn.disabled = false;
  };
  chips.append(...suggestions.map((s) => h('button', { type: 'button', class: 'chip', onclick: () => ask(s) }, s)));
  const form = h(
    'form',
    {
      class: 'ai-form',
      onsubmit: (ev) => {
        ev.preventDefault();
        const t = input.value;
        input.value = '';
        ask(t);
      },
    },
    extras,
    h('div', { class: 'ai-input' }, input, sendBtn),
  );
  input.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) {
      ev.preventDefault();
      form.requestSubmit();
    }
  });
  reset();
  const el = h('div', { class: 'ai-chat' }, list, chips, form, footer);
  return { el, reset, focus: () => input.focus(), input };
}

// ------------------------------------------------------- sign-in page helper --

/** A "Need help?" button in the corner of the sign-in page, answering from stored answers. */
export function guideWidget() {
  const panel = h('div', { class: 'guide-panel', hidden: true, role: 'dialog', 'aria-label': 'ClassCode help' });
  const chat = chatBox({
    intro: "Hi! I'm the ClassCode help robot 🤖. I can answer simple questions about **using ClassCode**: what it is, signing in, joining your class. Pick a question or type your own.",
    suggestions: PUBLIC_TOPICS,
    placeholder: 'Ask about ClassCode…',
    send: async (text) => answer(text, { signedIn: false }),
    footer: h('p', { class: 'muted small ai-note' }, 'Never type your password here. For anything else, ask your teacher.'),
  });
  panel.append(h('div', { class: 'guide-head' }, h('strong', {}, '💬 ClassCode help'), h('button', { class: 'icon', title: 'Close', onclick: () => (panel.hidden = true) }, '✕')), chat.el);
  const btn = h(
    'button',
    {
      class: 'guide-btn',
      title: 'Questions about ClassCode? Ask here',
      onclick: () => {
        panel.hidden = !panel.hidden;
        if (!panel.hidden) chat.focus();
      },
    },
    '💬 Need help?',
  );
  return h('div', { class: 'guide' }, panel, btn);
}

// ----------------------------------------------------- help request threads --

const STATUS = { open: ['Waiting for a teacher', 'wait'], answered: ['Teacher replied', 'blue'], solved: ['Solved', 'on'] };

/**
 * One help request with its replies and a reply box.
 * asTeacher: shows the student's name and "Open workspace".
 * onChange(): after a reply or status change; onReply(r): after a teacher reply (to notify the student live).
 */
export function requestView(r, { backend, asTeacher, onChange, onReply, workspaceUrl }) {
  const err = h('p', { class: 'error small', hidden: true });
  const reply = h('textarea', { rows: 2, maxlength: 4000, placeholder: asTeacher ? 'Reply to the student…' : 'Add more details or reply…' });
  const [label, cls] = STATUS[r.status] || STATUS.open;
  const act = (fn) => async (ev) => {
    const b = ev.currentTarget;
    b.disabled = true;
    err.hidden = true;
    try {
      await fn();
      await onChange?.();
    } catch (e) {
      err.textContent = e.message;
      err.hidden = false;
      b.disabled = false;
    }
  };
  const send = act(async () => {
    if (!reply.value.trim()) throw new Error('Write a reply first');
    await backend.replyHelp(r.id, reply.value);
    reply.value = '';
    if (asTeacher) onReply?.(r);
  });
  reply.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) send({ currentTarget: ev.target });
  });
  return h(
    'div',
    { class: `help-req ${r.status}` },
    h(
      'div',
      { class: 'help-head' },
      asTeacher && h('strong', {}, r.studentName),
      h('span', { class: `pill ${cls}` }, label),
      h('span', { class: 'muted small' }, when(r.createdAt)),
    ),
    h('div', { class: 'msg-body' }, r.message),
    r.filePath && h('div', { class: 'small muted' }, `📍 ${r.filePath}${r.line ? `, line ${r.line}` : ''}`),
    ...r.replies.map((x) =>
      h('div', { class: `help-reply ${x.fromStudent ? 'student' : 'teacher'}` }, h('div', { class: 'small muted' }, `${x.fromStudent ? (asTeacher ? r.studentName : 'You') : `🧑‍🏫 ${x.authorName || 'Teacher'}`} · ${when(x.createdAt)}`), h('div', { class: 'msg-body' }, x.body)),
    ),
    r.status !== 'solved' && reply,
    h(
      'div',
      { class: 'row help-actions' },
      r.status !== 'solved' && h('button', { class: 'btn small primary', onclick: send }, 'Reply'),
      r.status !== 'solved'
        ? h('button', { class: 'btn small', title: 'The problem is fixed', onclick: act(() => backend.setHelpStatus(r.id, 'solved')) }, '✓ Solved')
        : h('button', { class: 'btn small', onclick: act(() => backend.setHelpStatus(r.id, 'open')) }, 'Open again'),
      asTeacher && workspaceUrl && h('a', { class: 'btn small', href: workspaceUrl(r.workspaceId), target: '_blank' }, 'Open their workspace ↗'),
    ),
    err,
  );
}

/** The teacher's "Help requests" card on the class page. */
export function helpRequestsCard({ backend, classId, channel, workspaceUrl }) {
  const list = h('div', { class: 'help-list' });
  const count = h('span', { class: 'pill wait', hidden: true });
  const showSolved = h('input', { type: 'checkbox' });
  const err = h('p', { class: 'error', hidden: true });
  let last = '';
  const load = async () => {
    const items = await backend.helpRequests(classId, showSolved.checked);
    const sig = JSON.stringify(items);
    const waiting = items.filter((r) => r.status === 'open').length;
    count.hidden = !waiting;
    count.textContent = `${waiting} waiting`;
    if (sig === last) return; // don't wipe a half-written reply
    if ([...list.querySelectorAll('textarea')].some((t) => t.value.trim())) return;
    last = sig;
    list.replaceChildren(
      ...(items.length
        ? items.map((r) =>
            requestView(r, {
              backend,
              asTeacher: true,
              workspaceUrl,
              onChange: () => ((last = ''), load()),
              onReply: (x) => channel.send('help-reply', { workspaceId: x.workspaceId, requestId: x.id }),
            }),
          )
        : [h('p', { class: 'muted small' }, 'No help requests right now. Students send them from the Help tab in their workspace.')]),
    );
  };
  showSolved.onchange = () => ((last = ''), load().catch(() => {}));
  load().catch((e) => {
    err.textContent = e.message;
    err.hidden = false;
  });
  const timer = setInterval(() => !document.hidden && load().catch(() => {}), 8000);
  const el = h(
    'div',
    { class: 'card help-card' },
    h('div', { class: 'row spread' }, h('h3', {}, '🙋 Help requests ', count), h('label', { class: 'inline small' }, showSolved, ' Show solved')),
    err,
    list,
  );
  return { el, refresh: () => load().catch(() => {}), stop: () => clearInterval(timer), waiting: () => Number(count.hidden ? 0 : count.textContent.split(' ')[0]) };
}
