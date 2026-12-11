// The homepage visitors see before signing in: what ClassCode is, a demo, and
// how to get it for a school or CCA.

import * as config from '../config.js';
import { h } from './assignments.js';
import { installButton } from './install.js';

// read loosely, so an older config.js still works
const CONTACT = config.CONTACT_EMAIL || '';
export const OSS = config.OPEN_SOURCE_PUBLIC === true;
export const GITHUB = config.GITHUB_URL || '';

const FEATURES = [
  ['💻', 'A coding workspace for every student', 'A VS Code-style editor, a real-feeling terminal and a web page preview, all in the browser. Python, JavaScript, HTML/CSS, SQL and more. Nothing to install.'],
  ['👀', 'Help students live', "See any student's code and terminal as they type, help in their workspace, and answer ✋ raised hands and help requests."],
  ['📝', 'Assignments, quizzes and a gradebook', 'Starter files, automatic checks, auto-marked quizzes, rubrics, feedback and comments on lines of code.'],
  ['📚', 'Learning materials', 'Notes, links and files for each class, right next to the code.'],
  ['🎛', 'Run the room', 'Lock screens, start a timer or test mode, take attendance, and message the class.'],
  ['✍️', 'Agreements signed on any device', 'Students sign forms such as an AI Usage Agreement with a finger on a phone or iPad.'],
  ['🕘', 'Nothing gets lost', 'Work saves as students type, with a full history of every file to replay or restore.'],
  ['🔒', 'Private and safe', 'Students only see their own work. Built for school CCAs and classes.'],
];

/** The homepage. onSignIn(mode) shows the sign-in box ('login' or 'signup'); onDemo(role) starts the demo. */
export function landingView({ school, onSignIn, onDemo }) {
  if (school) return schoolLanding(school, onSignIn);
  const contact = contactForm();
  return h(
    'div',
    { class: 'landing' },
    h(
      'header',
      { class: 'top land-top' },
      h('a', { class: 'brand', href: '#' }, 'ClassCode'),
      h('span', { class: 'spacer' }),
      h('a', { class: 'navlink', href: '#get', onclick: (e) => (e.preventDefault(), contact.scrollIntoView({ behavior: 'smooth' })) }, 'Get it for your school'),
      h('button', { class: 'btn', onclick: () => onSignIn('login') }, 'Sign in'),
    ),
    h(
      'section',
      { class: 'hero' },
      h('div', { class: 'brand-title hero-logo' }, 'ClassCode'),
      h('h1', {}, 'The free coding classroom for CCAs and schools'),
      h('p', { class: 'lead' }, 'Every student gets their own coding workspace in the browser. Teachers set work, help live, and mark it, all in one place.'),
      OSS && h('p', { class: 'oss-line' }, '💚 Free and open source'),
      h(
        'div',
        { class: 'row hero-btns' },
        h('button', { class: 'btn primary big', onclick: () => onSignIn('login') }, 'Sign in'),
        h('button', { class: 'btn big', onclick: () => onSignIn('signup') }, 'Create a student account'),
      ),
      h(
        'div',
        { class: 'try' },
        h('span', { class: 'muted' }, 'Just looking? '),
        h('button', { class: 'btn small', onclick: () => onDemo('teacher') }, '▶ Try the demo as a teacher'),
        h('button', { class: 'btn small', onclick: () => onDemo('student') }, '▶ as a student'),
        h('div', { class: 'muted small' }, 'No account needed. Uses made-up data in your browser only.'),
      ),
    ),
    h('section', { class: 'features' }, FEATURES.map(([icon, title, text]) => h('div', { class: 'card feature' }, h('div', { class: 'f-icon' }, icon), h('h3', {}, title), h('p', { class: 'muted' }, text)))),
    h(
      'section',
      { class: 'how card' },
      h('h2', {}, 'How it works'),
      h(
        'ol',
        {},
        h('li', {}, h('strong', {}, 'Your school or CCA gets ClassCode.'), ' An admin adds the teachers.'),
        h('li', {}, h('strong', {}, 'Teachers create classes'), ' and share a join code, or add students by email.'),
        h('li', {}, h('strong', {}, 'Students sign in'), ' (with Google or an email and password), join, and start coding.'),
      ),
    ),
    contact,
    h(
      'footer',
      { class: 'site-foot land-foot' },
      h('a', { href: 'privacy.html' }, 'Privacy Policy'),
      ' · ',
      h('a', { href: 'terms.html' }, 'Terms of Service'),
      ' · ',
      h('a', { href: 'remote.html' }, 'Smartboard remote'),
      OSS && GITHUB && [' · ', h('a', { href: GITHUB, target: '_blank', rel: 'noopener' }, 'View on GitHub')],
      CONTACT && [' · ', h('a', { href: `mailto:${CONTACT}` }, CONTACT)],
      ' ',
      installButton(),
    ),
  );
}

/** A school's own link: its name, and signing in. */
function schoolLanding(school, onSignIn) {
  return h(
    'div',
    { class: 'landing' },
    h('header', { class: 'top land-top' }, h('a', { class: 'brand', href: '#' }, 'ClassCode'), h('span', { class: 'school-name' + (school.logo ? ' with-logo' : '') }, school.logo && [h('span', { class: 'logo-x' }, '×'), h('img', { class: 'school-tag-logo', src: school.logo, alt: '' })], school.name), h('span', { class: 'spacer' }), h('button', { class: 'btn', onclick: () => onSignIn('login') }, 'Sign in')),
    h(
      'section',
      { class: 'hero' },
      school.logo
        ? h('div', { class: 'cobrand' }, h('div', { class: 'brand-title hero-logo' }, 'ClassCode'), h('span', { class: 'logo-x' }, '×'), h('img', { class: 'school-logo', src: school.logo, alt: `${school.name} logo` }))
        : h('div', { class: 'brand-title hero-logo' }, 'ClassCode'),
      h('h1', {}, school.name),
      h('p', { class: 'lead' }, `${school.kind === 'cca' ? 'This CCA' : 'This school'} uses ClassCode: write and run code in your browser, together with your class.`),
      h('div', { class: 'row hero-btns' }, h('button', { class: 'btn primary big', onclick: () => onSignIn('login') }, 'Sign in'), h('button', { class: 'btn big', onclick: () => onSignIn('signup') }, 'Create a student account')),
      h('p', { class: 'muted small' }, 'Students: sign in, then type the class code from your teacher.'),
    ),
    h('footer', { class: 'site-foot land-foot' }, h('a', { href: 'privacy.html' }, 'Privacy Policy'), ' · ', h('a', { href: 'terms.html' }, 'Terms of Service'), ' · ', h('a', { href: 'apk.html' }, 'Android app'), CONTACT && [' · ', h('a', { href: `mailto:${CONTACT}` }, CONTACT)]),
  );
}

/** "Get ClassCode for your school or CCA": fills in an email to the contact address. */
function contactForm() {
  const f = (name, label, attrs = {}) => h('label', {}, label, h(attrs.rows ? 'textarea' : attrs.options ? 'select' : 'input', { name, ...attrs, options: null }, ...(attrs.options || []).map((o) => h('option', {}, o))));
  const note = h('p', { class: 'small muted' });
  const form = h(
    'form',
    {
      class: 'contact-form',
      onsubmit: (ev) => {
        ev.preventDefault();
        const d = Object.fromEntries(new FormData(form));
        const subject = `ClassCode for ${d.org || 'our school'}`;
        const body = `Hi,\n\nWe'd like to use ClassCode.\n\nName: ${d.name}\nEmail: ${d.email}\nSchool or CCA: ${d.org}\nI am a: ${d.role}\nAbout how many students: ${d.students || '-'}\n\n${d.message || ''}\n`;
        location.href = `mailto:${CONTACT}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
        note.textContent = `Your email app should open with the message ready to send. If it doesn't, email ${CONTACT} directly.`;
      },
    },
    h('div', { class: 'two' }, f('name', 'Your name', { required: true, autocomplete: 'name' }), f('email', 'Your email', { type: 'email', required: true, autocomplete: 'email' })),
    h('div', { class: 'two' }, f('org', 'School or CCA', { required: true }), f('role', 'I am a…', { options: ['Teacher', 'School admin / IT', 'CCA leader', 'Student', 'Parent', 'Other'] })),
    f('students', 'About how many students?', { type: 'number', min: 1 }),
    f('message', 'Anything else? (optional)', { rows: 3 }),
    h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'submit' }, '✉ Send request'), h('span', { class: 'muted small' }, 'or email ', h('a', { href: `mailto:${CONTACT}` }, CONTACT))),
    note,
  );
  return h(
    'section',
    { class: 'card get', id: 'get' },
    h('h2', {}, 'Get ClassCode for your school or CCA'),
    h('p', { class: 'muted' }, "Want ClassCode for your classes? Tell us a little about your school or CCA and we'll get you set up."),
    CONTACT ? form : h('p', {}, 'Ask your school\'s ClassCode admin.'),
  );
}
