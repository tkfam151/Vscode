// ✨ AI helper: coding help from NVIDIA's Nemotron model, through the ai-helper
// Edge Function (supabase/functions/ai-helper), with a daily token allowance per
// person (students 30,000, teachers 60,000, owners no limit). Shown in the
// workspace's Help tab.

import { h } from './assignments.js';
import { chatBox } from './help.js';

/** "12,345 of 30,000 AI tokens left today" / "Unlimited AI tokens". */
export function tokensLine({ limit, left } = {}) {
  if (limit == null) return 'Unlimited AI tokens ✨';
  const n = (x) => Number(x || 0).toLocaleString('en');
  return left > 0 ? `${n(left)} of ${n(limit)} AI tokens left today` : `No AI tokens left today (${n(limit)} a day). They come back at midnight.`;
}

const TEACHER_INTRO =
  "Hi! I'm ClassCode's ✨ **AI helper**. Ask me to explain an idea, write an example or an exercise, make a marking guide, or fix some code.";

/**
 * The AI helper chat. getFile() -> { path, code } for the open file, or null
 * (leave it out where there is no open file, e.g. the teachers' main page).
 */
export function aiHelperPanel({ backend, getFile, forTeachers = false }) {
  const left = h('span', { class: 'small muted' }, 'Checking your AI tokens…');
  const show = (s) => (left.textContent = tokensLine(s));
  const withFile = h('input', { type: 'checkbox', checked: true });
  const fileText = h('span', {});
  const refreshFile = () => {
    const f = getFile?.();
    fileText.textContent = f?.path ? ` Show the AI my open file (${f.path})` : ' (open a file to show it to the AI)';
    withFile.disabled = !f?.path;
  };
  const chat = chatBox({
    intro: forTeachers ? TEACHER_INTRO : "Hi! I'm ClassCode's ✨ **AI helper**. Ask me about your code, an error, or an idea you don't understand. I'll give hints and explanations so you can fix it yourself.",
    suggestions: forTeachers
      ? ['Write 5 Python practice questions on loops', 'Explain recursion for Grade 7', 'Make a marking guide for a calculator program']
      : ['Why does my code not work?', 'Explain this error', 'Give me a hint for the next step'],
    placeholder: 'Ask the AI helper… (Enter to send)',
    extras: getFile ? h('label', { class: 'inline small ai-extras' }, withFile, fileText) : null,
    send: async (text, history) => {
      const f = withFile.checked ? getFile?.() : null;
      const r = await backend.aiHelper({ action: 'ask', question: text, history, file: f?.path || null, code: f?.code || null });
      show(r);
      return r.reply;
    },
    footer: h('div', { class: 'ai-foot' }, left, h('span', { class: 'small muted' }, 'AI can be wrong: check what it says.')),
  });
  chat.input.addEventListener('focus', refreshFile);
  refreshFile();
  const status = () =>
    backend
      .aiHelper({ action: 'status' })
      .then(show)
      .catch((e) => (left.textContent = e.message));
  status();
  return { el: chat.el, refresh: () => (refreshFile(), status()) };
}
