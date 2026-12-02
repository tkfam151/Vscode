// The AI helper (Gemini, through Supabase): the chat box used in the workspace
// and on the sign-in page, the teacher's settings card, and the conversation log.

/* global marked */

import { h } from './assignments.js';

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

/** A "Need help?" button in the corner of the sign-in page that answers questions about ClassCode only. */
export function guideWidget({ backend }) {
  const panel = h('div', { class: 'guide-panel', hidden: true, role: 'dialog', 'aria-label': 'ClassCode help' });
  const chat = chatBox({
    intro: "Hi! I can help with **using ClassCode**: signing in, joining your class, and what ClassCode is. What would you like to know?",
    suggestions: ['What is ClassCode?', 'How do I join my class?', 'I forgot my password', "I'm a teacher. How do I get an account?"],
    placeholder: 'Ask about ClassCode…',
    send: (text, history) => backend.aiGuide([...history, { role: 'user', text }]),
    footer: h('p', { class: 'muted small ai-note' }, 'AI answers can be wrong. Never type your password here.'),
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

// ------------------------------------------------------ teacher: settings --

export const LEVEL_TEXT = {
  hints: 'Hints only: guiding questions and explanations, never the answer',
  explain: 'Explain: explains errors and fixes the lines that are wrong, but no whole programs',
  solutions: 'Full help: may write complete code, with explanations',
};

export function aiSettingsCard({ backend, classId }) {
  const err = h('p', { class: 'error', role: 'alert', hidden: true });
  const enabled = h('input', { type: 'checkbox' });
  const level = h('select', {}, Object.entries(LEVEL_TEXT).map(([k, t]) => h('option', { value: k }, t)));
  const limit = h('input', { type: 'number', min: 0, max: 1000, class: 'pts' });
  const instructions = h('textarea', {
    rows: 5,
    maxlength: 4000,
    placeholder:
      'Personalise the AI for this class, e.g.\n• We are learning Python loops this week; only use for and while loops, no list comprehensions.\n• Answer in simple English and give a Thai translation of key words.\n• If a student asks about the robot project, remind them to check the wiring first.',
  });
  const saved = h('span', { class: 'muted small' });
  const keyNote = h('p', { class: 'small notice-box', hidden: true });
  const saveBtn = h('button', { class: 'btn primary', type: 'submit' }, 'Save AI settings');
  backend
    .aiSettings(classId)
    .then((s) => {
      enabled.checked = s.enabled;
      level.value = s.helpLevel;
      limit.value = s.dailyLimit;
      instructions.value = s.instructions;
    })
    .catch((e) => {
      err.textContent = e.message;
      err.hidden = false;
    });
  backend
    .aiCheck()
    .then((r) => {
      if (r.configured) return;
      keyNote.textContent = r.demo
        ? 'Demo mode: you can try the settings, but the AI only answers once ClassCode is connected to Supabase with a Gemini API key.'
        : '⚠️ No Gemini API key yet. The school\'s admin adds it in Supabase (Edge Functions → Secrets → GEMINI_API_KEY); see "AI helper" in README.md.';
      keyNote.hidden = false;
    })
    .catch((e) => {
      keyNote.textContent = `⚠️ ${e.message}`;
      keyNote.hidden = false;
    });
  const form = h(
    'form',
    {
      class: 'ai-settings',
      onsubmit: async (ev) => {
        ev.preventDefault();
        err.hidden = true;
        saveBtn.disabled = true;
        try {
          await backend.saveAiSettings(classId, { enabled: enabled.checked, helpLevel: level.value, dailyLimit: Number(limit.value || 0), instructions: instructions.value });
          saved.textContent = 'Saved ✓';
          setTimeout(() => (saved.textContent = ''), 2500);
        } catch (e) {
          err.textContent = e.message;
          err.hidden = false;
        }
        saveBtn.disabled = false;
      },
    },
    h('label', { class: 'inline' }, enabled, ' Students in this class can use the AI helper (the AI tab in their workspace)'),
    h('label', {}, 'How much help', level),
    h('label', { class: 'inline' }, 'Questions per student per day', limit),
    h('label', {}, 'Your instructions for the AI in this class (optional)', instructions),
    h('div', { class: 'row' }, saveBtn, saved, h('span', { class: 'spacer' }), h('a', { class: 'btn', href: `#/ai/${classId}` }, "📜 See students' questions")),
  );
  return h(
    'details',
    { class: 'card ai-card' },
    h('summary', {}, h('strong', {}, '🤖 AI helper'), h('span', { class: 'muted small' }, ' (Gemini; switched off automatically in test mode)')),
    keyNote,
    form,
    err,
  );
}

// -------------------------------------------------- teacher: conversation log --

export function aiLogView({ backend, page, classId }) {
  const err = h('p', { class: 'error', role: 'alert', hidden: true });
  const title = h('h2', {}, 'AI questions');
  const who = h('select', {}, h('option', { value: '' }, 'Everyone'));
  const list = h('div', { class: 'ai-log' }, h('p', { class: 'muted' }, 'Loading…'));
  let rows = [];
  const draw = () => {
    const shown = rows.filter((r) => !who.value || r.userId === who.value);
    if (!shown.length) return list.replaceChildren(h('p', { class: 'muted' }, 'No AI questions yet.'));
    // oldest first within the view, grouped as question -> answer
    list.replaceChildren(
      ...shown
        .slice()
        .reverse()
        .map((r) =>
          h(
            'div',
            { class: `ai-msg ${r.role === 'assistant' ? 'model' : 'user'} log` },
            h('div', { class: 'small muted' }, `${r.role === 'assistant' ? '🤖 AI → ' : ''}${r.userName || 'Unknown'} · ${new Date(r.createdAt).toLocaleString()}`),
            r.role === 'assistant' ? safeMarkdown(r.content) : h('div', { class: 'msg-body' }, r.content),
          ),
        ),
    );
  };
  who.onchange = draw;
  Promise.all([backend.getRoster(classId), backend.aiLog(classId)])
    .then(([roster, log]) => {
      title.textContent = `${roster.class.name} · AI questions`;
      rows = log;
      const people = new Map(log.map((r) => [r.userId, r.userName]));
      who.append(...[...people].map(([id, name]) => h('option', { value: id }, name || 'Unknown')));
      draw();
    })
    .catch((e) => {
      err.textContent = e.message;
      err.hidden = false;
    });
  return page(
    h('p', {}, h('a', { href: `#/class/${classId}` }, '← Back to the class')),
    h('div', { class: 'row spread' }, title, who),
    h('p', { class: 'muted' }, 'Every question students asked the AI helper in this class, with its answer (newest at the bottom). Questions include the file and terminal output the student chose to send.'),
    err,
    list,
  );
}
