// Pair programming (teachers pair students who then share each other's
// workspace), family links (a private, read-only progress page for a
// student's family), and the GitHub-ready download.

import { h, when } from './assignments.js';
import { makeZip } from './zip.js';

const errorBox = () => h('p', { class: 'error', role: 'alert', hidden: true });
const showError = (box, e) => {
  box.textContent = e.message;
  box.hidden = false;
};

// ------------------------------------------------------------------ pairs --

export function pairsCard({ backend, classId }) {
  const err = errorBox();
  const body = h('div', {}, h('p', { class: 'muted small' }, 'Loading…'));
  const saved = h('span', { class: 'muted small' });
  let students = [];
  let pairs = [];
  const draw = () => {
    const taken = new Set(pairs.flat());
    const free = students.filter((s) => !taken.has(s.id));
    const name = (id) => students.find((s) => s.id === id)?.name || 'Student';
    const pickA = h('select', { 'aria-label': 'First student' }, h('option', { value: '' }, 'Pick a student…'), free.map((s) => h('option', { value: s.id }, s.name)));
    const pickB = h('select', { 'aria-label': 'Second student' }, h('option', { value: '' }, '…and a partner'), free.map((s) => h('option', { value: s.id }, s.name)));
    body.replaceChildren(
      pairs.length
        ? h(
            'div',
            { class: 'chips' },
            pairs.map((p, i) => h('span', { class: 'chip' }, `${name(p[0])} + ${name(p[1])}`, h('button', { type: 'button', title: 'Split this pair', onclick: () => (pairs.splice(i, 1), draw()) }, '×'))),
          )
        : h('p', { class: 'muted small' }, 'No pairs yet.'),
      free.length < 2 ? '' :
        h(
          'div',
          { class: 'row wrap' },
          pickA,
          pickB,
          h('button', { class: 'btn small', type: 'button', onclick: () => pickA.value && pickB.value && pickA.value !== pickB.value && (pairs.push([pickA.value, pickB.value]), draw()) }, 'Pair them'),
          h(
            'button',
            {
              class: 'btn small',
              type: 'button',
              onclick: () => {
                const mixed = [...free].sort(() => Math.random() - 0.5);
                for (let i = 0; i + 1 < mixed.length; i += 2) pairs.push([mixed[i].id, mixed[i + 1].id]);
                draw();
              },
            },
            'Pair everyone else at random',
          ),
        ),
      free.length === 1 ? h('p', { class: 'muted small' }, `${free[0].name} has no partner (odd number of students).`) : '',
      h(
        'div',
        { class: 'row' },
        h(
          'button',
          {
            class: 'btn primary small',
            type: 'button',
            onclick: async () => {
              err.hidden = true;
              try {
                await backend.setPairs(classId, pairs);
                saved.textContent = 'Saved ✓';
              } catch (e) {
                showError(err, e);
              }
            },
          },
          'Save pairs',
        ),
        pairs.length > 0 && h('button', { class: 'btn small', type: 'button', onclick: () => ((pairs = []), draw()) }, 'Split everyone'),
        saved,
      ),
    );
  };
  Promise.all([backend.getRoster(classId), backend.listPairs(classId)])
    .then(([r, p]) => {
      students = r.students.map((s) => ({ id: s.studentId, name: s.displayName }));
      pairs = p;
      draw();
    })
    .catch((e) => showError(err, e));
  return h(
    'div',
    { class: 'card', 'data-feature': 'pairs' },
    h('h3', {}, 'Pair programming'),
    h('p', { class: 'muted' }, "Paired students can open each other's workspace from their dashboard and code together live: both see the same files and terminal. Splitting a pair ends it at once."),
    err,
    body,
  );
}

// ------------------------------------------------------------ family links --

export const familyUrl = (token) => new URL(`family.html?t=${encodeURIComponent(token)}`, location.href).href.replace(/#.*$/, '');

export function familyLinksView({ backend, page }) {
  const err = errorBox();
  const list = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  const load = async () => {
    const links = await backend.listFamilyLinks();
    list.replaceChildren(
      ...(links.length
        ? links.map((l) => {
            const url = familyUrl(l.token);
            const copied = h('span', { class: 'muted small' });
            return h(
              'div',
              { class: 'card family-link' },
              h('input', { value: url, readonly: true, onfocus: (ev) => ev.target.select(), 'aria-label': 'Family link' }),
              h(
                'div',
                { class: 'row' },
                h('button', { class: 'btn small primary', type: 'button', onclick: () => navigator.clipboard?.writeText(url).then(() => (copied.textContent = 'Copied ✓')) }, 'Copy link'),
                h('a', { class: 'btn small', href: url, target: '_blank', rel: 'noopener' }, 'Open'),
                h(
                  'button',
                  {
                    class: 'btn small danger',
                    type: 'button',
                    onclick: async () => {
                      if (!confirm('Turn this link off? Anyone who has it will no longer see your progress.')) return;
                      try {
                        await backend.deleteFamilyLink(l.token);
                        await load();
                      } catch (e) {
                        showError(err, e);
                      }
                    },
                  },
                  'Turn off',
                ),
                copied,
              ),
              h('p', { class: 'muted small' }, `Made ${when(l.createdAt)} · ${l.lastViewed ? `last opened ${when(l.lastViewed)}` : 'not opened yet'}`),
            );
          })
        : [h('p', { class: 'muted' }, 'No family links yet.')]),
    );
  };
  load().catch((e) => showError(err, e));
  return page(
    h('p', {}, h('a', { href: '#' }, '← My classes')),
    h('h2', {}, 'Family view'),
    h(
      'div',
      { class: 'card' },
      h('p', {}, 'Make a private link for your parents or carers. It shows your classes, your work and marks (once your teacher returns them), and how often you code. It does not show your code or let anyone change anything.'),
      h('p', { class: 'muted small' }, 'Anyone who has the link can see the page, so only send it to your family. You can turn a link off at any time.'),
      h(
        'button',
        {
          class: 'btn primary',
          type: 'button',
          onclick: async () => {
            err.hidden = true;
            try {
              await backend.createFamilyLink();
              await load();
            } catch (e) {
              showError(err, e);
            }
          },
        },
        '+ Make a family link',
      ),
    ),
    err,
    list,
  );
}

// ------------------------------------------------------------ GitHub export --

/** A .zip laid out like a GitHub repository: the files, a README and a .gitignore. */
export function githubZip({ name, author, className, files }) {
  const enc = new TextEncoder();
  const paths = files.map((f) => f.path);
  const kinds = [
    [/\.py$/, 'Python', (p) => `python3 ${p}`],
    [/\.(js|mjs)$/, 'JavaScript', (p) => `node ${p}`],
    [/\.ts$/, 'TypeScript', (p) => `npx tsx ${p}`],
    [/\.lua$/, 'Lua', (p) => `lua ${p}`],
    [/\.html?$/, 'HTML', (p) => `open ${p} in a browser`],
  ];
  const main = ['main.py', 'index.html', 'main.js', ...paths].find((p) => paths.includes(p) && kinds.some(([re]) => re.test(p)));
  const lang = [...new Set(paths.flatMap((p) => kinds.filter(([re]) => re.test(p)).map(([, l]) => l)))];
  const run = main ? kinds.find(([re]) => re.test(main))[2](main) : null;
  const readme = `# ${name}\n\nMade by ${author} in ${className} on [ClassCode](https://classcode.net).\n\n${lang.length ? `Written in ${lang.join(', ')}.\n\n` : ''}${run ? `## How to run it\n\n\`\`\`\n${run}\n\`\`\`\n\n` : ''}## Files\n\n${paths.map((p) => `- \`${p}\``).join('\n')}\n`;
  const out = [];
  const dirs = new Set();
  for (const f of files) {
    const parts = f.path.split('/');
    for (let i = 1; i < parts.length; i++) dirs.add(parts.slice(0, i).join('/') + '/');
  }
  for (const d of dirs) out.push({ name: `${name}/${d}`, data: new Uint8Array() });
  for (const f of files) out.push({ name: `${name}/${f.path}`, data: f.bytes || enc.encode(f.content) });
  if (!paths.some((p) => p.toLowerCase() === 'readme.md')) out.push({ name: `${name}/README.md`, data: enc.encode(readme) });
  if (!paths.includes('.gitignore')) out.push({ name: `${name}/.gitignore`, data: enc.encode('__pycache__/\n*.pyc\n.DS_Store\nnode_modules/\n') });
  return makeZip(out);
}

export const GITHUB_STEPS = [
  'Unzip the file you just downloaded.',
  'Sign in at github.com (you need to be 13 or older; ask your teacher or a parent if you are not sure).',
  'Press + at the top right, then "New repository". Give it a name and press "Create repository".',
  'Click "uploading an existing file", then drag in everything inside the unzipped folder.',
  'Press "Commit changes". Your project is now on GitHub to share or keep working on.',
];
