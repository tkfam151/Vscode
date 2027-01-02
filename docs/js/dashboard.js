// Sign-in, classes and rosters.

import { backend, demoMode, tryDemo, exitTryDemo } from './backend.js';
import { setQuizUser } from './quizscore.js';
import { landingView, OSS, GITHUB } from './landing.js';
import { orgsView, setupView, schoolSlug, limitToSchool, leaveSchool, schoolLink } from './orgs.js';
import { studentProgress, badgesCard, reportsView } from './progress.js';
import { libraryView, skillsView, needsAttentionCard, coverCard } from './library.js';
import { dueThisWeekCard, bell, readingMenu, applyReading, typingView, classWork } from './aids.js';
import { calendarView, commonErrorsCard } from './teach.js';
import { focusLogCard, loansView, rolloverCard, surveysCard, answerSurveyDialog, installSearch } from './term.js';
import { pictureSignIn, pictureSetupCard, rememberBeforeSignOut, keepFresh } from './pictures.js';
import { installButton } from './install.js';
import { dailyCard } from './daily.js';
import { contestCard, contestView } from './contest.js';
import { stepsCard } from './steps.js';
import { clearSnapshots } from './offline.js';
import { journalView, classJournalsView, kudosView, kudosCard, spotlightLine, portfolioView } from './student.js';
import { featureOn, applyFeatures } from './features.js';
import { installMotion } from './motion.js';
import { schoolSettingsView } from './orgs.js';
// mark an element as part of a feature a school can switch off
const feat = (key, el) => (el && (el.dataset.feature = key), el);
import * as config from '../config.js';
import { IDLE_MINUTES, GOOGLE_SIGN_IN } from '../config.js';

const APPLE_SIGN_IN = config.APPLE_SIGN_IN ?? false; // older config.js files don't have it
import { openEmailDialog, guardianLastSent } from './email.js';
import { openReport, reportsCard, safetyReportsView } from './safety.js';
import { schoolDashboardView, bulkSetupView, activityView, applySchoolColor, holidayToday, termNow, teacherGuideCard } from './school.js';
import { classControlsCard, invitesCard, attendanceView } from './controls.js';
import { timetableCard } from './timetable.js';
import { guideWidget, helpRequestsCard } from './help.js';
import { aiCornerWidget } from './aihelper.js';
import { documentsCard, documentEditor, documentStatus, studentDocuments, signView } from './sign.js';
import { applyBrand } from './brand.js';
import { classBanner, icon, iconButton, monogram, sideLink, sideMenu, plusMenu, askBox, greeting, callName, fillStudentDue, fillTeacherDue } from './home.js';
import { lookFor, lookOf, lookStyle, openBackdropPicker } from './backdrops.js';
import { makeZip } from './zip.js';
import { pollCard, calendarCard, studentCalendar, nextSessionLine } from './live.js';
import { lessonsCard, lessonEditor } from './lessons.js';
import { peerCard, peerReviewsView, studentPeerView } from './peer.js';
import { hackathonCard, hackathonView } from './hackathon.js';
import { pairsCard, familyLinksView } from './together.js';
import { classToolsCard, moreMenu, watchView, similarityView, seatingView, codeSearchView } from './classtools.js';
import { robotCard } from './robot.js';
import { consentView, myDataView, dataProtectionView, CONSENT_VERSION } from './privacy.js';
import { materialsPanel } from './materials.js';
import { classworkCard, joinPanel, rememberJoin, takeJoin, meetControl } from './classwork.js';
import { todoView, toReviewView } from './grading.js';
import { assignmentEditor, gradebookView, gradeView, studentWork, studentAssignment } from './assignments.js';

const root = document.getElementById('app');
let me = null;
let themeId = null; // 🎄 this month's theme (set by the owner or the school admin), once it is known
let school = null; // set when the page was opened from a school's own link (classcode.net/<school>)
// the small round picture next to your name (photo, emoji or first letter)
const headAvatar = (u) => {
  const a = u?.avatar || '';
  if (a.startsWith('data:image/')) return h('img', { class: 'avatar', src: a, alt: '' });
  return h('span', { class: 'avatar', 'aria-hidden': 'true' }, a.startsWith('emoji:') ? a.slice(6) : (u?.displayName || '?').trim().charAt(0).toUpperCase());
};
const isAdminRole = (u) => u?.role === 'admin' || u?.role === 'owner';
const ROLE_NAME = { owner: 'Owner', admin: 'Admin', teacher: 'Teacher', student: 'Student' };
let cleanup = () => {};

function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === false || v == null) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null && c !== false) el.append(c);
  return el;
}

const errorBox = () => h('p', { class: 'error', role: 'alert', hidden: true });

// Screens that are opened less often load their code only when first opened, so the first page appears sooner.
const lazyView = (load, name) => (args) => {
  const box = h('div', { class: 'lazy-view' }, h('p', { class: 'muted', style: 'padding:24px' }, 'Loading…'));
  load().then(
    (m) => {
      if (!box.isConnected) return;
      box.replaceWith(m[name](args));
      applyBrand(root);
    },
    (e) => box.replaceChildren(h('p', { class: 'error' }, `Could not load this page: ${e.message}. Check your connection and reload.`)),
  );
  return box;
};
const exerciseLibrary = lazyView(() => import('./exercises.js'), 'exerciseLibrary');
const printingView = lazyView(() => import('./printing.js'), 'printingView');
const settingsView = lazyView(() => import('./settings.js'), 'settingsView');
const errorJournalView = lazyView(() => import('./mylearning.js'), 'errorJournalView');
const mySkillsView = lazyView(() => import('./mylearning.js'), 'mySkillsView');
const termPlanView = lazyView(() => import('./termplan.js'), 'termPlanView');
const insightsView = lazyView(() => import('./insights.js'), 'insightsView');
const replayView = lazyView(() => import('./replay.js'), 'replayView');
const galleryView = lazyView(() => import('./extras.js'), 'galleryView');
const statsView = lazyView(() => import('./extras.js'), 'statsView');
const certificatesView = lazyView(() => import('./extras.js'), 'certificatesView');
const battleView = lazyView(() => import('./battle.js'), 'battleView');
const puzzlesView = lazyView(() => import('./puzzles.js'), 'puzzlesView');
const rubricBankView = lazyView(() => import('./teachkit.js'), 'rubricBankView');
const secondMarkView = lazyView(() => import('./teachkit.js'), 'secondMarkView');
const lessonLogsView = lazyView(() => import('./teachkit.js'), 'lessonLogsView');
const questionBankView = lazyView(() => import('./questionbank.js'), 'questionBankView');
const labsView = lazyView(() => import('./labs.js'), 'labsView');
const whatsNewView = lazyView(() => import('./whats-new.js'), 'whatsNewView');
const stagesView = lazyView(() => import('./milestones.js'), 'stagesView');
const wordsView = lazyView(() => import('./words.js'), 'wordsView');
const flashcardsView = lazyView(() => import('./flashcards.js'), 'flashcardsView');
const revisionView = lazyView(() => import('./revision.js'), 'revisionView');
const puzzleCalendarView = lazyView(() => import('./puzzlecal.js'), 'puzzleCalendarView');
const examPaperView = lazyView(() => import('./exampaper.js'), 'examPaperView');
const targetsView = lazyView(() => import('./targets.js'), 'targetsView');
const rewardsView = lazyView(() => import('./rewards.js'), 'rewardsView');
const starterView = lazyView(() => import('./starter.js'), 'starterView');
const compareView = lazyView(() => import('./compare.js'), 'compareView');
const quizGameView = lazyView(() => import('./quizgame.js'), 'quizGameView');
const yearbookView = lazyView(() => import('./yearbook.js'), 'yearbookView');
const boardsView = lazyView(() => import('./board.js'), 'boardsView');
const bookingView = lazyView(() => import('./booking.js'), 'bookingView');
const tournamentView = lazyView(() => import('./tournament.js'), 'tournamentView');
const reviewView = lazyView(() => import('./review.js'), 'reviewView');
const classroomView = lazyView(() => import('./classroom.js'), 'classroomView');
const newYearView = lazyView(() => import('./schooltools.js'), 'newYearView');
const departmentsView = lazyView(() => import('./schooltools.js'), 'departmentsView');
const signInActivityView = lazyView(() => import('./schooltools.js'), 'signInActivityView');
const storageView = lazyView(() => import('./schooltools.js'), 'storageView');
// a card from teachkit.js, loaded when the class page opens
const kitSlot = (key, make) => {
  const d = h('div', { 'data-feature': key });
  import('./teachkit.js').then((m) => d.replaceChildren(make(m)));
  return d;
};
const kitSlotFrom = (path, key, make) => {
  const d = h('div', { 'data-feature': key });
  import(path).then((m) => d.replaceChildren(make(m)));
  return d;
};
const streamView = lazyView(() => import('./stream.js'), 'streamView');
// Cards on the class page fold up to their heading: click the heading. Remembered per card in this browser.
const FOLD_KEY = 'classcode_folded_cards';
function foldCards(panel) {
  let folded;
  try {
    folded = new Set(JSON.parse(localStorage.getItem(FOLD_KEY) || '[]'));
  } catch {
    folded = new Set();
  }
  for (const card of panel.querySelectorAll(':scope > .card')) {
    if (card.dataset.fold || card.classList.contains('tools-card')) continue;
    const h3 = card.querySelector(':scope > h3, :scope > .row > h3, :scope > .row.spread > h3');
    if (!h3) continue;
    const head = h3.parentElement === card ? h3 : h3.parentElement;
    const key = [...card.classList].find((c) => c !== 'card' && c.endsWith('-card')) || h3.textContent.trim().slice(0, 40);
    card.dataset.fold = key;
    head.classList.add('fold-head');
    h3.classList.add('fold-title');
    h3.tabIndex = 0;
    h3.setAttribute('role', 'button');
    const set = (on, save) => {
      card.classList.toggle('folded', on);
      h3.setAttribute('aria-expanded', String(!on));
      h3.title = on ? 'Show this card' : 'Fold this card up';
      if (!save) return;
      on ? folded.add(key) : folded.delete(key);
      try {
        localStorage.setItem(FOLD_KEY, JSON.stringify([...folded]));
      } catch {}
    };
    set(folded.has(key), false);
    const toggle = () => set(!card.classList.contains('folded'), true);
    h3.addEventListener('click', toggle);
    h3.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggle();
      }
    });
  }
}

function showError(box, e) {
  box.textContent = e.message;
  box.hidden = false;
}

const when = (iso) => {
  const d = new Date(iso);
  const today = new Date().toDateString() === d.toDateString();
  return today ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString([], { day: 'numeric', month: 'short' }) + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
};
const messageItem = (a, extra) =>
  h('li', { class: 'msg' }, h('div', { class: 'msg-head' }, h('strong', {}, a.authorName || me?.displayName || 'Teacher'), h('span', { class: 'muted small' }, when(a.createdAt)), extra), h('div', { class: 'msg-body' }, a.body));

// a teacher's own workspace in a class (made the first time)
async function openMyWorkspace(classId, button) {
  if (button) button.disabled = true;
  try {
    location.href = workspaceUrl(await backend.teacherWorkspace(classId));
  } catch (e) {
    if (button) button.disabled = false;
    alert(e.message);
  }
}

const workspaceUrl = (id) => `workspace.html?ws=${encodeURIComponent(id)}`;

// ------------------------------------------------------------------ auth --

// What went wrong when Google (or Apple) sent someone back, in plain words.
function oauthProblem(raw) {
  const m = String(raw || '').replace(/\+/g, ' ');
  if (/access.?denied|cancel|denied/i.test(m)) return 'Google sign-in was cancelled. Press "Continue with Google" to try again.';
  if (/database error saving new user/i.test(m)) return "Your account couldn't be created. Ask your school's ClassCode admin to re-run supabase/schema.sql in Supabase.";
  if (/unable to exchange external code|invalid_client|client secret/i.test(m)) return 'Google sign-in isn\'t set up correctly yet (Supabase couldn\'t confirm the sign-in with Google). An admin should check the Google Client ID and Client Secret in Supabase → Authentication → Providers → Google.';
  if (/email.*not.*confirmed|unverified/i.test(m)) return 'Your Google email address needs to be verified first.';
  if (/provider is not enabled|unsupported provider/i.test(m)) return 'Google sign-in isn\'t switched on for this site yet. Sign in with your email and password for now.';
  return `Sign-in with Google didn't work (${m}). Try again, or sign in with your email and password.`;
}

// Start "Try the demo" (made-up data in this browser only) as a teacher or a student.
function startDemo(role) {
  const url = `${location.pathname}?demo=1#/demo-${role}`;
  // already on the demo page: only the #part would change, so reload to switch person
  if (tryDemo) {
    history.replaceState(null, '', url);
    location.reload();
  } else location.href = url;
}

/** A password box with a 👁 button to show what you typed. */
function passwordBox(attrs) {
  const input = h('input', { ...attrs, type: 'password' });
  const eye = h('button', { type: 'button', class: 'pw-eye', 'aria-label': 'Show password', title: 'Show password', 'aria-pressed': 'false' }, icon('eye'));
  eye.onclick = () => {
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    eye.setAttribute('aria-pressed', String(show));
    eye.title = eye.ariaLabel = show ? 'Hide password' : 'Show password';
    eye.setAttribute('aria-label', eye.title);
    input.focus();
  };
  return h('span', { class: 'pw-box' }, input, eye);
}

/** A box with its name inside it; the name moves up out of the way when you type. */
const authField = (label, box, hint) => (box.querySelector?.('input')?.setAttribute('aria-label', label), h('label', { class: 'field' }, box, h('span', { class: 'field-t' }, label), hint && h('span', { class: 'field-hint' }, hint)));

function authView(startMode = 'login') {
  let mode = startMode;
  const container = h('div', { class: 'center auth-page' });

  const draw = () => {
    const err = errorBox();
    const providerButton = (provider, ...label) =>
      h(
        'button',
        {
          type: 'button',
          class: `btn wide oauth ${provider}`,
          onclick: async (ev) => {
            const btn = ev.currentTarget;
            btn.disabled = true;
            err.hidden = true;
            try {
              await backend.signInWith(provider);
            } catch (e) {
              showError(err, e);
              btn.disabled = false;
            }
          },
        },
        ...label,
      );
    const signup = mode === 'signup';
    if (mode === 'forgot') return drawForgot();
    const form = h(
      'form',
      {
        class: 'auth',
        onsubmit: async (ev) => {
          ev.preventDefault();
          const f = Object.fromEntries(new FormData(form).entries());
          const button = form.querySelector('button[type=submit]');
          button.disabled = true;
          try {
            me = signup ? await backend.signUp(f) : await backend.signIn(f);
            if (!me) throw new Error('Your account has no profile yet. Ask your teacher to check the Supabase setup.');
            if (!school && me.orgId && me.role !== 'student') homeOrg = await backend.getOrg(me.orgId).catch(() => null);
            render();
          } catch (e) {
            showError(err, e);
            button.disabled = false;
          }
        },
      },
      signup && authField('Your name', h('input', { name: 'displayName', required: true, maxlength: 60, autocomplete: 'name', placeholder: 'First and last name' })),
      signup
        ? authField('Email', h('input', { name: 'email', type: 'email', required: true, autocomplete: 'email', inputmode: 'email', autocapitalize: 'none', spellcheck: 'false', placeholder: 'you@school.com' }))
        : authField('Email or guest name', h('input', { name: 'email', type: 'text', required: true, autocomplete: 'username', inputmode: 'email', autocapitalize: 'none', spellcheck: 'false', placeholder: 'you@school.com' })),
      authField('Password', passwordBox({ name: 'password', required: true, placeholder: ' ', minlength: signup ? 8 : null, autocomplete: signup ? 'new-password' : 'current-password' }), signup && 'At least 8 letters or numbers'),
      !signup && h('a', { href: '#', class: 'small forgot', onclick: (ev) => (ev.preventDefault(), (mode = 'forgot'), draw()) }, 'Forgot password?'),
      err,
      h(
        'div',
        { class: 'auth-go' },
        h('a', { class: 'btn auth-swap', href: '#', onclick: (ev) => (ev.preventDefault(), (mode = signup ? 'login' : 'signup'), draw()) }, signup ? 'Sign in instead' : 'Create account'),
        h('button', { type: 'submit', class: 'btn primary big-go' }, signup ? 'Create account' : 'Sign in'),
      ),
      (GOOGLE_SIGN_IN || APPLE_SIGN_IN) && !demoMode && h('div', { class: 'or' }, h('span', {}, 'or')),
      GOOGLE_SIGN_IN && !demoMode && providerButton('google', h('span', { class: 'g', 'aria-hidden': 'true' }, 'G'), ' Continue with Google'),
      APPLE_SIGN_IN && !demoMode && providerButton('apple', h('span', { class: 'apple-logo', 'aria-hidden': 'true' }, '\uF8FF'), ' Continue with Apple'),
      h('p', { class: 'muted small auth-note' }, signup ? 'For students. ' : '', "Teachers: your school's admin creates your account and emails you a link to set your password."),
      signup && demoMode && h('p', { class: 'muted small' }, 'Demo mode: the first account created becomes the admin.'),
      !tryDemo &&
        h(
          'div',
          { class: 'try-row' },
          h('button', { type: 'button', class: 'btn small', onclick: () => startDemo('teacher') }, 'Try the demo'),
          h('span', { class: 'muted small' }, 'no account needed, made-up data'),
        ),
    );
    const foot = [
      h(
        'p',
        { class: 'legal-links' },
        signup ? 'By creating an account you agree to the ' : '',
        h('a', { href: 'terms.html' }, 'Terms of Service'),
        ' · ',
        h('a', { href: 'privacy.html' }, 'Privacy Policy'),
        OSS && GITHUB && [' · ', h('a', { href: GITHUB, target: '_blank', rel: 'noopener' }, 'View on GitHub')],
      ),
      h('p', { class: 'legal-links' }, h('a', { href: '#', onclick: (ev) => (ev.preventDefault(), (location.hash = ''), render()) }, '← About ClassCode')),
    ];
    // coming back from Google with a problem (e.g. it was cancelled)
    const back = new URLSearchParams(location.search + '&' + location.hash.slice(1));
    if (back.get('error_description') || back.get('error')) {
      showError(err, { message: oauthProblem(`${back.get('error') || ''} ${back.get('error_description') || ''}`.trim()) });
      history.replaceState(null, '', location.pathname + (school ? `?school=${school.slug}` : '') + '#/signin');
    }
    const pics = !signup ? pictureSignIn({ backend, onDone: (u) => ((me = u), (location.hash = ''), render()) }) : null;
    container.replaceChildren(...authCard(signup ? 'Create your account' : 'Sign in', signup ? 'It only takes a minute.' : 'Write and run code in your browser, together with your class.', pics ? h('div', { class: 'pic-wrap' }, pics, form) : form, foot));
    applyBrand(container);
    form.querySelector('input')?.focus({ preventScroll: true });
  };

  /** One card: ClassCode's logo and what to do on the left, the boxes on the right (stacked on a phone). */
  const authCard = (title, text, right, foot) => [
    h(
      'div',
      { class: 'card auth-split' },
      h(
        'div',
        { class: 'auth-side' },
        h('div', { class: 'brand-title auth-logo' }, 'ClassCode'),
        school && h('h2', { class: 'school-title' }, school.name),
        h('h1', { class: 'auth-hello' }, title),
        h('p', { class: 'auth-tag' }, text),
        OSS && h('p', { class: 'oss-line small' }, 'Free and open source'),
      ),
      h('div', { class: 'auth-main' }, right),
    ),
    foot && h('div', { class: 'auth-foot' }, foot),
  ].filter(Boolean);

  const drawForgot = () => {
    const err = errorBox();
    const done = h('div', { class: 'notice-box', hidden: true });
    const email = h('input', { name: 'email', type: 'email', required: true, autocomplete: 'email', placeholder: 'you@school.com' });
    const form = h(
      'form',
      {
        class: 'auth',
        onsubmit: async (ev) => {
          ev.preventDefault();
          const button = form.querySelector('button[type=submit]');
          button.disabled = true;
          err.hidden = true;
          try {
            const r = await backend.requestPasswordReset(email.value);
            done.replaceChildren(
              h('p', {}, `If ${email.value.trim()} has an account, an email with a link to choose a new password is on its way. Check the spam folder too.`),
              r?.demoLink && h('p', { class: 'small' }, 'Demo mode sends no email. Open this link: ', h('a', { href: r.demoLink }, 'choose a new password')),
            );
            done.hidden = false;
          } catch (e) {
            showError(err, e);
          }
          button.disabled = false;
        },
      },
      authField('Email', email),
      err,
      done,
      h(
        'div',
        { class: 'auth-go' },
        h('a', { class: 'btn auth-swap', href: '#', onclick: (ev) => (ev.preventDefault(), (mode = 'login'), draw()) }, 'Back to sign in'),
        h('button', { type: 'submit', class: 'btn primary big-go' }, 'Send reset link'),
      ),
    );
    container.replaceChildren(...authCard('Forgot your password?', "That's OK! Enter your email and we'll send you a link to choose a new one.", form));
    applyBrand(container);
  };
  draw();
  // a corner help robot with stored answers about ClassCode
  return h('div', {}, container, guideWidget());
}

// ---------------------------------------------------------------- layout --

/** "× [logo] School name" next to ClassCode in the header. */
const schoolTag = (o) => o && h('span', { class: 'school-name' + (o.logo ? ' with-logo' : '') }, o.logo && [h('span', { class: 'logo-x' }, '×'), h('img', { class: 'school-tag-logo', src: o.logo, alt: '' })], o.name);
let homeOrg = null; // a teacher's or admin's own school/CCA, for the header

// the links that were always in the header: [picture, name, attributes]. On the home page they are in the side menu.
function navLinks() {
  const admin = isAdminRole(me);
  const owner = me.role === 'owner';
  return [
    admin && ['home', 'All classes', { href: '#' }],
    owner && ['school', 'Schools & CCAs', { href: '#/orgs' }],
    owner && ['bingo', 'Bingo', { href: 'bingo', title: 'Number bingo: call numbers and make cards' }],
    owner && ['party', 'Party', { href: 'party', title: 'Party games: draw and guess, and a quiz race' }],
    admin && ['people', owner ? 'Staff' : 'Manage teachers', { href: '#/admin' }],
    me.role === 'admin' && me.orgId && ['school', 'School settings', { href: '#/school-settings' }],
    admin && ['compare', 'Dashboard', { href: '#/school' }],
    admin && ['setup', 'Setup', { href: '#/setup' }],
    admin && ['safety', 'Safety', { href: '#/safety' }],
    admin && ['lock', 'Data protection', { href: '#/data-protection' }],
    me.role !== 'student' && !me.guestUntil && ['remote', 'Remote', { href: 'remote.html', title: 'Control a smartboard from this device' }, '📱 '],
    me.role === 'teacher' && !me.guestUntil && backend.learningClasses && ['learner', 'Learner view', { href: '#', title: 'Classes you joined as a student, e.g. a CCA', onclick: (ev) => (ev.preventDefault(), switchLearner(true)) }, '🎒 '],
  ].filter(Boolean);
}

async function signOut() {
  const kept = await rememberBeforeSignOut(backend, me.id).catch(() => false);
  await backend.signOut({ keepOnDevice: kept }).catch(() => {});
  await clearSnapshots();
  setLearner(false);
  if (tryDemo) return exitTryDemo();
  me = null;
  location.hash = '';
  render();
}

// 🔔 with the same simple line drawing as the other buttons in the header
function bellButton() {
  const box = bell({ backend, me });
  box.querySelector('summary').firstChild.replaceWith(icon('bell'));
  return box;
}
// every page of someone signed in has the side menu, and a class's pages have the class's tabs on top
const page = (...content) => framed(content);
const settled = () => me && consentNeeded === false && consentFor === me.id && !me.mustChangePassword;
let known = { who: '', at: 0, classes: null }; // the classes, kept so the menu and tabs show at once
const whoNow = () => [me?.id, me?.role, !!me?.asTeacher, school?.id].join();
const knowClasses = (classes) => (known = { who: whoNow(), at: Date.now(), classes });
let asking = null; // one request, even when the menu, the tabs and the page all want the classes
const askClasses = () => {
  const who = whoNow();
  if (asking?.who === who) return asking.p;
  const p = backend.listClasses().then((all) => (who === whoNow() && knowClasses(all), all)).finally(() => asking?.p === p && (asking = null));
  asking = { who, p };
  return p;
};
function framed(content, tabs = null) {
  if (!settled()) return shell(content);
  const menu = me.role === 'student' ? studentMenu() : teacherMenu();
  const bar = tabs ? null : classBar();
  const crumb = h('span', { class: 'crumb' });
  let id = /^#\/[\w-]+\/([\w-]+)/.exec(location.hash)?.[1];
  const fill = (classes) => {
    const c = id && classes.find((x) => x.id === id);
    const looks = menu.show(classes, c?.id);
    bar?.show(c);
    crumb.replaceChildren(...(c ? [h('span', { 'aria-hidden': 'true' }, '›'), h('a', { href: classHome(c) }, c.name)] : []));
    if (looks.get(c?.id)) view.querySelector('.page-col').style.setProperty('--cls', looks.get(c.id).colour);
  };
  const view = shell(content, menu.side, { bar: tabs || bar.el, crumb });
  const mine = known.who === whoNow() ? known.classes : null;
  if (mine) fill(mine);
  if (!mine || Date.now() - known.at > 60_000 || (id && !mine.some((c) => c.id === id))) askClasses().then(fill, () => {});
  // a page that only knows its class later (one piece of work) says so, and gets the class's tabs too
  const named = (ev) => {
    if (!view.isConnected) return removeEventListener('cc-class', named);
    id = ev.detail;
    askClasses().then(fill, () => {});
  };
  if (bar) addEventListener('cc-class', named);
  return view;
}

/** Where a class's name takes you: a teacher to its page, a student to its stream (or its work). */
const classHome = (c) => {
  if (me.role !== 'student') return `#/class/${c.id}`;
  if (c.archivedAt) return workspaceUrl(c.workspaceId);
  return featureOn(c.features, 'stream') ? `#/stream/${c.id}` : featureOn(c.features, 'assignments') ? `#/work/${c.id}` : workspaceUrl(c.workspaceId);
};

// The class's tabs, on every page that belongs to a class. The first five are parts of the class page.
const CLASS_TABS = [
  ['live', 'Live lesson'],
  ['students', 'Students'],
  ['work', 'Work'],
  ['content', 'Content'],
  ['extras', 'Extras'],
];
const TAB_KEY = 'classcode_class_tab';
const openTab = (id) => () => {
  try {
    localStorage.setItem(TAB_KEY, id);
  } catch {}
};
// which tab a page belongs to
const TAB_OF = {
  stream: 'stream', grades: 'marks', grade: 'marks', targets: 'marks', progress: 'badges',
  materials: 'content', calendar: 'content', words: 'content', flashcards: 'content',
  attendance: 'students', reports: 'students', certificates: 'students', printing: 'students', loans: 'students', journals: 'students', gallery: 'students', seating: 'students', replay: 'students',
  watch: 'live', codesearch: 'live', similar: 'live', 'lesson-logs': 'live', battle: 'live', escape: 'live', bugs: 'live', safety: 'live',
};
function classBar() {
  const el = h('nav', { class: 'cbar', 'aria-label': 'This class', hidden: true });
  const route = /^#\/([\w-]+)/.exec(location.hash)?.[1];
  const show = (c) => {
    el.hidden = !c;
    if (!c) return;
    const { id } = c;
    const f = (k) => featureOn(c.features, k);
    const on = TAB_OF[route] || 'work';
    const tab = (key, label, attrs) => h('a', { class: 'class-tab' + (key === on ? ' active' : ''), 'aria-current': key === on && 'page', ...attrs }, label);
    el.replaceChildren(
      h(
        'div',
        { class: 'class-tabs' },
        f('stream') && tab('stream', 'Stream', { href: `#/stream/${id}` }),
        ...(me.role === 'student'
          ? [
              f('assignments') && tab('work', 'Work', { href: `#/work/${id}` }),
              f('materials') && tab('content', 'Materials', { href: `#/materials/${id}` }),
              f('badges') && tab('badges', 'Badges', { href: `#/progress/${id}` }),
            ]
          : [...CLASS_TABS.map(([key, label]) => tab(key, label, { href: `#/class/${id}`, onclick: openTab(key) })), f('assignments') && tab('marks', 'Marks', { href: `#/grades/${id}` })]),
      ),
      ...(me.role === 'student' ? [h('a', { class: 'btn primary', title: 'Write and run your code for this class', href: workspaceUrl(c.workspaceId) }, icon('code'), h('span', { class: 'cbar-t' }, 'Open workspace'))] : []),
    );
    seeTab(el);
  };
  return { el, show };
}
/** On a phone the tabs scroll sideways: brings the one that is open into view. */
const seeTab = (el) => setTimeout(() => {
  const on = el.querySelector('.class-tab.active');
  if (on) on.parentElement.scrollLeft = on.offsetLeft - 60;
});

/** The big picture at the top of a class: its name, a line under it and, for its teachers, Change backdrop. */
function classHero(classId) {
  const title = h('h2', {}, 'Class');
  const sub = h('p', {});
  const btn = h('button', { class: 'btn hero-btn', type: 'button', hidden: true }, icon('picture'), 'Change backdrop');
  const el = h('div', { class: 'class-hero' }, h('div', { class: 'cl-name' }, title, sub), btn);
  let look;
  const wear = (next) => {
    look = next;
    el.classList.toggle('has-bd', !!look.picture);
    el.setAttribute('style', lookStyle(look));
    // the class's colour goes on its tabs and headings too
    el.closest('.page-col')?.style.setProperty('--cls', look.colour);
  };
  const show = (all) => {
    const c = all.find((x) => x.id === classId);
    wear(lookFor(all).get(classId) || lookOf('code', classId));
    if (!c) return;
    title.textContent = c.name;
    sub.textContent = me.role === 'student' ? c.teacherName : `${c.studentCount} student${c.studentCount === 1 ? '' : 's'}`;
    btn.hidden = me.role === 'student' || c.backdrop === undefined || !!c.archivedAt;
  };
  wear(lookOf('code', classId));
  if (known.who === whoNow() && known.classes) show(known.classes);
  const ready = askClasses().then((all) => (show(all), all));
  ready.catch(() => {});
  btn.onclick = () =>
    openBackdropPicker({
      name: title.textContent,
      seed: classId,
      current: look.id,
      save: async (id) => {
        await backend.setClassBackdrop(classId, id);
        const c = known.classes?.find((x) => x.id === classId);
        if (c) c.backdrop = id;
        wear(lookOf(id, classId));
      },
    });
  return { el, title, sub, btn, ready };
}

/** The stream page: the class's picture, what's due beside it, and the posts. */
function classStream(classId) {
  const hero = classHero(classId);
  const due = h('div', { class: 'cl-due-box' });
  const upcoming = h('div', { class: 'card aside-card', 'data-feature': 'assignments' }, h('h3', {}, 'Upcoming'), due, h('a', { class: 'aside-more', href: me.role === 'student' ? `#/work/${classId}` : `#/grades/${classId}` }, 'View all'));
  const code = h('code', { class: 'code big' });
  const codeCard = me.role !== 'student' && h('div', { class: 'card aside-card', hidden: true }, h('h3', {}, 'Class code'), code);
  const aside = h('aside', { class: 'aside' }, codeCard, upcoming);
  hero.ready.then((all) => {
    const c = all.find((x) => x.id === classId);
    if (!c) return;
    applyFeatures(aside, c.features);
    if (codeCard && !c.archivedAt) {
      code.textContent = c.joinCode;
      codeCard.hidden = false;
    }
    return classWork(backend, me.id).then((list) => {
      const work = list.find((x) => x.c.id === classId)?.work;
      (me.role === 'student' ? fillStudentDue : fillTeacherDue)(due, c, work);
    });
  }).catch(() => {});
  return streamView({ backend, page, classId, me, hero: hero.el, aside });
}

/** The header, the page and the footer; side is the menu, bar the class's tabs. */
function shell(content, side, { bar, crumb } = {}) {
  // the link to the page you're on is marked, for the eye and for screen readers
  const nav = ([, label, attrs, emoji = '']) => h('a', { class: 'navlink', ...attrs, 'aria-current': !attrs.onclick && (location.hash || '#') === attrs.href && 'page' }, emoji + label);
  return h(
    'div',
    { class: side && 'with-side' },
    h(
      'header',
      { class: 'top' },
      side?.button,
      h('a', { class: 'brand', href: '#' }, 'ClassCode'),
      schoolTag(school || homeOrg),
      crumb,
      me.guestUntil && h('span', { class: 'pill wait', title: 'This guest account and everything it makes are deleted when the trial ends' }, `🎟 Guest trial · ${hoursLeft(me.guestUntil)} h left`),
      !side && h('nav', { class: 'top-nav', 'aria-label': 'Main' }, navLinks().map(nav)),
      me.asTeacher && h('span', { class: 'pill learner-pill', title: 'You are seeing the classes you joined as a student' }, '🎒 Learner view'),
      me.asTeacher && h('button', { class: 'btn small', onclick: () => switchLearner(false) }, '↩ Back to teaching'),
      h('span', { class: 'spacer' }),
      side?.plus,
      h('button', { class: 'btn small', title: 'Search (Ctrl+K)', 'aria-label': 'Search', onclick: () => openSearch() }, icon('search')),
      readingMenu(),
      bellButton(),
      h('a', { class: 'muted me-link', href: '#/settings', title: 'Settings: picture, name, password and details' }, headAvatar(me), h('span', { class: 'me-name' }, `${me.displayName} · ${ROLE_NAME[(me.asTeacher || me).role] || me.role}`), h('span', { class: 'me-gear', 'aria-label': 'Settings' }, ' ⚙')),
      h('button', { class: 'btn sign-out', onclick: signOut }, 'Sign out'),
    ),
    side ? h('div', { class: 'shell' }, side.nav, side.shade, h('div', { class: 'page-col' }, bar, h('main', { class: bar && !content[0]?.classList?.contains('cs') && 'pg' }, content))) : h('main', {}, content),
    h(
      'footer',
      { class: 'site-foot' },
      h('a', { href: 'privacy.html' }, 'Privacy Policy'),
      ' · ',
      h('a', { href: 'terms.html' }, 'Terms of Service'),
      ' · ',
      h('a', { href: '#/my-data' }, 'My data & privacy'),
      school && me.role === 'owner' && [' · ', h('a', { href: '#', onclick: (ev) => (ev.preventDefault(), leaveSchool()) }, "Leave this school's link")],
      ' ',
      installButton(),
    ),
  );
}

// --------------------------------------------------------------- student --

// the top of both home pages: a greeting and the date
function homeHello() {
  const first = callName(me.displayName);
  return h('div', { class: 'home-hello' }, h('h2', {}, `${greeting(new Date().getHours())}${first ? `, ${first}` : ''}`), h('p', { class: 'muted small' }, new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })));
}
const homePage = (side, ...content) => shell(h('div', { class: 'home' }, content), side);
// the end of both side menus
const accountLinks = () => [sideLink('settings', 'Settings', { href: '#/settings', 'aria-current': here('#/settings'), title: 'Settings: picture, name, password and details' }), sideLink('signout', 'Sign out', { tag: 'button', onclick: signOut })];

// Join class, from ＋: the box for a class code. joined() shows the new class.
function joinBox(joined, text = 'Type the class code your teacher gave you.') {
  const input = h('input', { name: 'code', required: true, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', class: 'code-input' });
  return askBox({
    title: 'Join class',
    text,
    fields: h('label', {}, 'Class code', input),
    button: 'Join class',
    send: async () => {
      await backend.joinClass(input.value);
      await joined();
    },
  });
}
// teachers can join a class as a student too (it shows in Learner view)
const canLearn = () => me.role === 'teacher' && !me.guestUntil && !!backend.learningClasses;

const here = (href) => (location.hash || '#') === href && 'page';

/** A student's side menu: show(classes) fills in the classes and the tools those classes use. */
function studentMenu() {
  // each tool shows once a class that uses it is found
  const tool = (pic, label, href, title) => sideLink(pic, label, { href, hidden: true, title, 'aria-current': here(href) });
  const familyBtn = tool('people', 'Family view', '#/family', 'A private page for your parents or carers');
  const typingBtn = tool('typing', 'Typing', '#/typing', 'Practise typing real code');
  const calBtn = tool('calendar', 'Calendar', '#/calendar', 'Everything due, month by month');
  const todoBtn = tool('todo', 'To-do', '#/todo', 'Work to do, missing and done, in every class');
  const labsBtn = tool('labs', 'CS labs', '#/labs', 'Hands-on computer science labs');
  const revisionBtn = tool('plan', 'Revision plan', '#/revision', 'Plan revision before your exams, a little each day');
  const puzzlesBtn = tool('puzzle', 'Puzzle calendar', '#/puzzles', 'A new coding puzzle every day of the month');
  const reviewBtn = tool('review', 'Review', '#/review', 'Practise the quiz questions you got wrong, a little each day');
  const errorsBtn = tool('errors', 'My errors', '#/my-errors', 'The errors you met and how you fix them');
  const portfolioBtn = tool('portfolio', 'My portfolio', '#/portfolio', 'Everything you have made and earned, ready to print');
  const side = sideMenu([
    { links: [sideLink('home', 'Home', { href: '#', 'aria-current': here('#') }), calBtn] },
    { title: 'Tools', links: [labsBtn, puzzlesBtn, reviewBtn, revisionBtn, typingBtn, errorsBtn, portfolioBtn, familyBtn] },
    { title: 'Account', links: accountLinks() },
  ], { pic: 'learner', title: 'My classes', links: [todoBtn] });
  const show = (everything, at) => {
    const classes = everything.filter((c) => !c.archivedAt);
    const any = (...keys) => classes.some((c) => keys.every((k) => featureOn(c.features, k)));
    familyBtn.hidden = !!me.asTeacher || !any('family');
    errorsBtn.hidden = !any('errorjournal');
    portfolioBtn.hidden = !everything.some((c) => featureOn(c.features, 'portfolio'));
    labsBtn.hidden = !any('cslabs');
    revisionBtn.hidden = !any('revisionplanner');
    puzzlesBtn.hidden = !any('puzzlecal');
    reviewBtn.hidden = !any('spacedreview', 'assignments');
    typingBtn.hidden = !any('typing');
    calBtn.hidden = !any('duecalendar', 'assignments');
    todoBtn.hidden = !any('todo', 'assignments');
    const looks = lookFor(classes);
    side.setClasses(classes.map((c) => ({ name: c.name, sub: c.teacherName, href: classHome(c), colour: looks.get(c.id).colour, here: c.id === at })));
    return looks;
  };
  return { side, show, calBtn, todoBtn };
}

function studentHome() {
  const list = h('div', { class: 'grid' });
  const pastWrap = h('div', {});
  const err = errorBox();
  const dailyWrap = h('div', {});
  const streakWrap = h('div', {});
  const gameWrap = h('div', {});
  const picWrap = h('div', {});
  const menu = studentMenu();
  const { side } = menu;
  const join = joinBox(() => load());
  side.plus = plusMenu('Join a class', [{ pic: 'people', label: 'Join class', hint: 'With the code from your teacher', onclick: join.open }]);
  // To-do and Calendar stay on the page where the side menu is folded away
  const quickTodo = h('a', { class: 'quick-link', href: '#/todo', hidden: true }, icon('todo'), 'To-do');
  const quickCal = h('a', { class: 'quick-link', href: '#/calendar', hidden: true }, icon('calendar'), 'Calendar');
  const load = async () => {
    const everything = await backend.listClasses();
    knowClasses(everything);
    const classes = everything.filter((c) => !c.archivedAt);
    if (classes.some((c) => featureOn(c.features, 'daily')) && !dailyWrap.firstChild) dailyWrap.replaceChildren(dailyCard({ backend }));
    const gameClasses = classes.filter((c) => featureOn(c.features, 'quizgame') && !c.archivedAt);
    if (gameClasses.length && !gameWrap.dataset.on) {
      gameWrap.dataset.on = '1';
      const look = () =>
        document.body.contains(gameWrap) &&
        import('./quizgame.js').then((m) => m.liveGameIn(backend, gameClasses)).then((g) => {
          gameWrap.replaceChildren(g ? h('a', { class: 'qg-banner', href: `#/quizgame/${g.classId}` }, h('span', { class: 'qg-banner-i' }, '🎮'), h('span', {}, h('b', {}, `Live quiz in ${g.className}`), h('span', { class: 'small' }, ` · ${g.title}`)), h('span', { class: 'btn primary small' }, 'Join')) : '');
          setTimeout(look, 15000);
        }, () => {});
      look();
    }
    if (classes.some((c) => featureOn(c.features, 'streakmap')) && !streakWrap.firstChild) import('./streakmap.js').then((m) => streakWrap.replaceChildren(m.streakCard({ backend })));
    const past = everything.filter((c) => c.archivedAt);
    applySchoolColor(classes.find((c) => c.orgColor)?.orgColor || null);
    const looks = menu.show(everything);
    quickCal.hidden = menu.calBtn.hidden;
    quickTodo.hidden = menu.todoBtn.hidden;
    picWrap.replaceChildren(...(classes.some((c) => c.features?.picturesignin === true) ? [pictureSetupCard({ me })] : []));
    // each class card shows the teacher's latest message
    await Promise.all(
      classes.map(async (c) => {
        // all at once, not one after another
        const f = (k) => featureOn(c.features, k);
        [c.latest, c.docs, c.sessions, c.hack, c.partner, c.contest, c.battles, c.surveys, c.spot] = await Promise.all([
          backend.listAnnouncements(c.id, 1).then((l) => l[0], () => undefined),
          backend.listDocuments(c.id).catch(() => []),
          f('calendar') ? backend.listSessions(c.id).catch(() => []) : [],
          f('hackathon') ? backend.currentHackathon(c.id).catch(() => null) : null,
          f('pairs') ? backend.myPartner(c.id).catch(() => null) : null,
          f('contest') ? backend.currentContest(c.id).catch(() => null) : null,
          f('battle') ? backend.classBattles(c.id).catch(() => null) : null,
          f('survey') ? backend.openSurveys(c.id).catch(() => []) : [],
          f('spotlight') && f('publish') ? backend.classSpotlight(c.id).catch(() => null) : null,
        ]);
      }),
    );
    // what's due in each class goes on its card as soon as it is known
    const dueBoxes = new Map(classes.map((c) => [c.id, h('div', { class: 'cl-due-box' })]));
    classWork(backend, me.id).then((all) => all.forEach(({ c, work }) => dueBoxes.has(c.id) && fillStudentDue(dueBoxes.get(c.id), c, work)), () => {});
    list.replaceChildren(
      ...(classes.length
        ? classes.map((c) =>
            h(
              'div',
              { class: 'card st-class cl-card', style: lookStyle(looks.get(c.id)) },
              classBanner({ name: c.name, sub: c.teacherName, href: classHome(c), title: 'Open class', initials: c.teacherName, look: looks.get(c.id) }),
              dueBoxes.get(c.id),
              holidayToday(c.holidays) ? h('p', { class: 'holiday-line small' }, `🏖 Today is a holiday: ${holidayToday(c.holidays).name || 'school holiday'}`) : '',
              nextSessionLine(c.sessions),
              spotlightLine(c.spot),
              c.latest && featureOn(c.features, 'messages') && h('div', { class: 'latest' }, h('span', { class: 'small muted' }, `📢 ${c.latest.authorName} · ${when(c.latest.createdAt)}`), h('div', { class: 'msg-body' }, c.latest.body)),
              (() => {
                const todo = featureOn(c.features, 'documents') ? c.docs.filter((d) => !d.signedAt).length : 0;
                const hackOn = c.hack && Date.now() - new Date(c.hack.endsAt) < 14 * 86400000;
                // the few things used every lesson stay in view; everything else is under "More"
                const more = [
                  featureOn(c.features, 'materials') && h('a', { href: `#/materials/${c.id}` }, 'Materials'),
                  featureOn(c.features, 'badges') && h('a', { href: `#/progress/${c.id}` }, 'Badges'),
                  featureOn(c.features, 'journal') && h('a', { href: `#/journal/${c.id}` }, 'Journal'),
                  featureOn(c.features, 'myskills') && featureOn(c.features, 'assignments') && h('a', { href: `#/my-skills/${c.id}` }, 'My skills'),
                  featureOn(c.features, 'kudos') && h('a', { href: `#/kudos/${c.id}` }, 'Kudos'),
                  c.battles && h('a', { href: `#/battle/${c.id}` }, 'Battle'),
                  featureOn(c.features, 'escape') && h('a', { href: `#/escape/${c.id}` }, 'Escape rooms'),
                  featureOn(c.features, 'bugbounty') && h('a', { href: `#/bugs/${c.id}` }, 'Bug bounty'),
                  featureOn(c.features, 'publish') && h('a', { href: `#/gallery/${c.id}` }, 'Gallery'),
                  c.sessions.length > 0 && h('a', { href: `#/calendar/${c.id}` }, 'Sessions'),
                  c.contest && !c.contest.running && h('a', { href: `#/contest/${c.id}` }, 'Contest results'),
                  hackOn && c.hack.stage === 'results' && h('a', { href: `#/hackathon/${c.id}` }, 'Hackathon'),
                  featureOn(c.features, 'documents') && c.docs.length > 0 && !todo && h('a', { href: `#/docs/${c.id}` }, 'Signed'),
                  featureOn(c.features, 'questionbank') && !c.archivedAt && h('a', { href: `#/questions/${c.id}`, title: 'Write questions for your classmates and answer theirs' }, 'Questions'),
                  featureOn(c.features, 'codingwords') && h('a', { href: `#/words/${c.id}`, title: 'Words to know, with a practice quiz' }, 'Words'),
                  featureOn(c.features, 'targets') && h('a', { href: `#/targets/${c.id}`, title: 'Your target grade and where you are now' }, 'Target'),
                  featureOn(c.features, 'rewards') && h('a', { href: `#/rewards/${c.id}`, title: 'Goals the class earns points towards together' }, 'Rewards'),
                  featureOn(c.features, 'flashcards') && h('a', { href: `#/flashcards/${c.id}`, title: 'Revision cards to learn, with a match game' }, 'Flashcards'),
                  featureOn(c.features, 'quizgame') && !c.archivedAt && h('a', { href: `#/quizgame/${c.id}`, title: 'Play the class quiz game when your teacher starts one' }, 'Live quiz'),
                  featureOn(c.features, 'yearbook') && h('a', { href: `#/yearbook/${c.id}`, title: 'The class yearbook: everyone’s year in coding, and your own message' }, 'Yearbook'),
                  featureOn(c.features, 'teamboards') && h('a', { href: `#/boards/${c.id}`, title: 'Your team’s project board' }, 'Team board'),
                  featureOn(c.features, 'booking') && !c.archivedAt && h('a', { href: `#/booking/${c.id}`, title: 'Book a time to get help from your teacher' }, 'Book help'),
                  featureOn(c.features, 'robottournament') && featureOn(c.features, 'mapchallenges') && h('a', { href: `#/tournament/${c.id}`, title: 'Robot races on a map, played as a knockout' }, 'Robot tournament'),
                  featureOn(c.features, 'reporting') && h('button', { type: 'button', title: 'Tell your teacher privately about something unkind or unsafe', onclick: () => openReport({ backend, classId: c.id }) }, 'Tell a teacher'),
                ].filter(Boolean);
                // things that are on right now get a full button with words, above the row of icons
                const now = [
                  c.partner && h('a', { class: 'btn', href: workspaceUrl(c.partner.workspaceId), title: "Code together in your partner's workspace" }, `${c.partner.name.split(' ')[0]}`),
                  c.meetLink && featureOn(c.features, 'videocall') && h('a', { class: 'btn', href: c.meetLink, target: '_blank', rel: 'noopener noreferrer', title: 'Opens the video call in a new tab' }, 'Join video call'),
                  c.contest?.running && h('a', { class: 'btn sign-btn', href: `#/contest/${c.id}` }, 'Contest is on!'),
                  (() => {
                    const b = c.battles?.battles.find((x) => ['invited', 'running'].includes(x.status) && (x.status === 'running' || x.b.id === x.me));
                    return b && h('a', { class: 'btn sign-btn', href: `#/battle/${c.id}` }, b.status === 'running' ? '⚔️ Back to your battle' : `⚔️ ${b.a.name.split(' ')[0]} challenged you!`);
                  })(),
                  ...c.surveys.filter((x) => !x.answered).map((sv) => h('button', { type: 'button', class: 'btn sign-btn', onclick: () => answerSurveyDialog({ backend, survey: sv, onDone: () => render() }) }, `${sv.title}`)),
                  hackOn && c.hack.stage !== 'results' && h('a', { class: 'btn sign-btn', href: `#/hackathon/${c.id}` }, `${c.hack.stage === 'voting' ? 'Vote now' : 'Hackathon'}`),
                  todo > 0 && h('a', { class: 'btn sign-btn', href: todo === 1 ? `#/sign/${c.docs.find((d) => !d.signedAt).id}` : `#/docs/${c.id}` }, `To sign (${todo})`),
                ].filter(Boolean);
                const menu = more.length > 0 && moreMenu(more, '');
                if (menu) {
                  const top = menu.querySelector('summary');
                  top.className = 'icon-btn';
                  top.title = 'More';
                  top.append(icon('more'), h('span', { class: 'sr-only' }, `More in ${c.name}`));
                }
                return [
                  now.length > 0 && h('div', { class: 'row cl-now' }, now),
                  h(
                    'div',
                    { class: 'row card-actions' },
                    h('a', { class: 'btn primary', href: workspaceUrl(c.workspaceId) }, icon('code'), 'Open workspace'),
                    h('span', { class: 'spacer' }),
                    featureOn(c.features, 'assignments') && iconButton('work', 'Assignments', { href: `#/work/${c.id}` }),
                    featureOn(c.features, 'stream') && iconButton('stream', 'Stream', { href: `#/stream/${c.id}` }),
                    menu,
                  ),
                ];
              })(),
            ),
          )
        : [
            h(
              'div',
              { class: 'card cl-none' },
              h('p', { class: 'muted' }, past.length ? 'No classes this term yet. Ask your teacher for the new class code.' : me.asTeacher ? 'You have not joined a class as a student yet. Use its class code, e.g. the code of a CCA you take part in.' : 'You have not joined a class yet. Ask your teacher for the class code.'),
              h('button', { class: 'btn primary', type: 'button', onclick: join.open }, 'Join class'),
            ),
          ]),
    );
    pastWrap.replaceChildren(
      past.length
        ? h(
            'details',
            { class: 'past-classes' },
            h('summary', {}, `Past classes (${past.length})`),
            h('div', { class: 'grid' }, past.map((c) => h('div', { class: 'card' }, h('h3', {}, c.name), h('p', { class: 'muted small' }, `Teacher: ${c.teacherName} · this class has ended`), h('a', { class: 'btn', href: workspaceUrl(c.workspaceId) }, 'Open my work (read-only)')))),
          )
        : '',
    );
  };

  load().catch((e) => showError(err, e));
  return homePage(
    side,
    h('div', { class: 'st-head' }, homeHello()),
    join.el,
    err,
    h('nav', { class: 'quick', 'aria-label': 'Quick links' }, quickTodo, quickCal),
    gameWrap,
    h(
      'div',
      { class: 'st-layout' },
      h('div', { class: 'st-main' }, picWrap, h('h3', { class: 'st-sec sr-only' }, 'My classes'), list, pastWrap, h('p', { class: 'muted small st-foot' }, `Your workspace closes after ${IDLE_MINUTES} minutes without activity. Your files are kept, so just open it again.`)),
      h('aside', { class: 'st-side' }, dueThisWeekCard({ backend, me }), dailyWrap, streakWrap),
    ),
  );
}

// A class's learning materials, for students.
function studentMaterials(classId) {
  const title = h('h2', {}, 'Learning materials');
  const err = errorBox();
  const panel = materialsPanel({ backend, classId });
  backend
    .listClasses()
    .then((classes) => {
      const c = classes.find((x) => x.id === classId);
      if (!c) throw new Error("You aren't in this class.");
      panel.setFeatures(c.features);
      return backend.classState(classId).then((st) => {
        if (st?.testMode) return panel.el.replaceChildren(h('p', { class: 'muted' }, '📝 Your class is in test mode, so learning materials are hidden until the test is over.'));
        return panel.reload();
      });
    })
    .catch((e) => showError(err, e));
  return page(title, err, h('div', { class: 'card' }, panel.el));
}

// --------------------------------------------------------------- teacher --

/** A teacher's or admin's side menu: show(classes) fills in the classes they teach. */
function teacherMenu() {
  const isAdmin = isAdminRole(me);
  const tools = [
    ['inbox', 'To review', { href: '#/to-review', 'data-feature': 'toreview', title: 'Work waiting to be marked or returned, in all your classes' }],
    ['compare', 'Compare', { href: '#/compare', 'data-feature': 'compareclasses', title: 'The same numbers side by side for your classes' }],
    ['labs', 'CS labs', { href: '#/labs', 'data-feature': 'cslabs', title: 'Hands-on computer science labs' }],
    me.orgId && ['people', 'Department', { href: '#/departments', 'data-feature': 'departments', title: "Your department's classes and shared links" }],
  ];
  const sideLinks = (list) => list.filter(Boolean).map(([pic, label, attrs]) => sideLink(pic, label, { ...attrs, 'aria-current': !attrs.onclick && here(attrs.href) }));
  const links = navLinks().filter(([pic]) => pic !== 'home');
  const extras = new Set(['bingo', 'party', 'remote', 'learner']);
  const side = sideMenu([
    { links: [sideLink('home', isAdmin ? 'All classes' : 'Home', { href: '#', 'aria-current': here('#') }), ...sideLinks(tools.filter((t) => t && t[0] !== 'inbox'))] },
    ...(isAdmin ? [{ title: 'Manage', links: sideLinks(links.filter(([pic]) => !extras.has(pic))) }] : []),
    { title: 'More', links: sideLinks(links.filter(([pic]) => extras.has(pic))) },
    { title: 'Account', links: accountLinks() },
  ], { pic: 'people', title: 'Teaching', links: sideLinks(tools.filter((t) => t && t[0] === 'inbox')) });
  const show = (classes, at) => {
    const looks = lookFor(classes);
    side.setClasses(classes.filter((c) => !c.archivedAt && (!isAdmin || c.mine)).map((c) => ({ name: c.name, sub: `${c.studentCount} student${c.studentCount === 1 ? '' : 's'}`, href: `#/class/${c.id}`, colour: looks.get(c.id).colour, here: c.id === at })));
    return looks;
  };
  return { side, show, tools };
}

function teacherHome() {
  const isAdmin = isAdminRole(me);
  const isOwner = me.role === 'owner' && !school; // owners on the main link: grouped by school
  const menu = teacherMenu();
  const { side, tools } = menu;
  const list = h('div', {});
  const err = errorBox();
  const input = h('input', { name: 'name', placeholder: 'e.g. Period 3 Python', required: true, maxlength: 80, autocomplete: 'off' });
  // admins: create a class for any teacher, and search every class
  const teacherPick = isAdmin && h('select', { name: 'teacher' }, h('option', { value: '' }, 'For me'));
  const search = isAdmin && h('input', { type: 'search', placeholder: 'Search classes or teachers', class: 'class-search', autocomplete: 'off' });
  let classes = [];

  const create = askBox({
    title: 'Create class',
    text: 'The class gets a code for your students to join with.',
    fields: [h('label', {}, 'Class name', input), teacherPick && h('label', {}, 'Teacher', teacherPick)],
    button: 'Create class',
    send: async () => {
      const created = await backend.createClass(input.value, teacherPick?.value || undefined);
      location.hash = `#/class/${created.id}`;
    },
  });
  const join = canLearn() && joinBox(() => switchLearner(true), 'You join as a student. The class shows in Learner view.');
  side.plus = plusMenu(join ? 'Create or join a class' : 'Create a class', [
    { pic: 'school', label: 'Create class', hint: 'A new class to teach', onclick: create.open },
    join && { pic: 'people', label: 'Join class', hint: 'As a student, with a class code', onclick: join.open },
  ]);

  // each class keeps its backdrop while you search, and its due box while the list is redrawn
  let looks = new Map();
  const dueBoxes = new Map();
  const backdropButton = (c) => {
    const label = `Change the backdrop of ${c.name}`;
    return h(
      'button',
      {
        class: 'icon-btn',
        type: 'button',
        title: label,
        'aria-label': label,
        onclick: () =>
          openBackdropPicker({
            name: c.name,
            seed: c.id,
            current: looks.get(c.id).id,
            save: async (id) => {
              await backend.setClassBackdrop(c.id, id);
              c.backdrop = id;
              showLooks();
              draw();
            },
          }),
      },
      icon('picture'),
    );
  };
  const card = (c) => {
    if (!dueBoxes.has(c.id)) dueBoxes.set(c.id, h('div', { class: 'cl-due-box' }));
    const people = `${c.studentCount} student${c.studentCount === 1 ? '' : 's'}${c.coTeacher ? ` · co-teaching with ${c.teacherName}` : c.mine === false && !isAdmin ? ` · ${c.teacherName}` : ''}`;
    return h(
      'div',
      { class: 'card link cl-card' + (c.archivedAt ? ' past' : ''), style: lookStyle(looks.get(c.id)) },
      classBanner({ name: c.name, sub: people, href: `#/class/${c.id}`, look: looks.get(c.id) }),
      !c.archivedAt && dueBoxes.get(c.id),
      h(
        'div',
        { class: 'row cl-foot small muted' },
        c.archivedAt ? '📦 Archived' : h('span', {}, 'Join code ', h('code', { class: 'code' }, c.joinCode)),
        h('span', { class: 'spacer' }),
        // (a database without the column yet doesn't say, so there is nothing to change)
        !c.archivedAt && c.backdrop !== undefined && backdropButton(c),
        !c.archivedAt && featureOn(c.features, 'assignments') && iconButton('marks', `Marks for ${c.name}`, { href: `#/grades/${c.id}` }),
      ),
    );
  };

  // archived classes (past terms) go in a fold at the bottom
  const pastFold = (past) =>
    past.length ? h('details', { class: 'past-classes' }, h('summary', {}, `Past classes (${past.length})`), h('div', { class: 'grid' }, past.map(card))) : '';
  const draw = () => {
    const q = (search?.value || '').trim().toLowerCase();
    const all = q ? classes.filter((c) => c.name.toLowerCase().includes(q) || (c.teacherName || '').toLowerCase().includes(q) || c.joinCode.toLowerCase() === q) : classes;
    if (!classes.length) return list.replaceChildren(h('div', { class: 'card cl-none' }, h('p', { class: 'muted' }, 'No classes yet. Create one, then give students its join code.'), h('button', { class: 'btn primary', type: 'button', onclick: create.open }, 'Create class')));
    if (!all.length) return list.replaceChildren(h('p', { class: 'muted' }, 'No classes match your search.'));
    const shown = all.filter((c) => !c.archivedAt);
    const past = all.filter((c) => c.archivedAt);
    if (!isAdmin) return list.replaceChildren(h('div', { class: 'grid' }, shown.map(card)), pastFold(past));
    // admins: grouped by teacher, their own classes first
    const groups = new Map();
    for (const c of shown) {
      const key = c.mine ? '' : isOwner ? `${c.orgName || 'No school or CCA'} · ${c.teacherName || 'Unknown teacher'}` : c.teacherName || 'Unknown teacher';
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(c);
    }
    const keys = [...groups.keys()].sort((a, b) => (a === '' ? -1 : b === '' ? 1 : a.localeCompare(b)));
    list.replaceChildren(
      ...keys.map((k) =>
        h(
          'section',
          { class: 'teacher-group' },
          h('h3', { class: 'group-title' }, k === '' ? `My classes (${groups.get(k).length})` : `${k} (${groups.get(k).length})`),
          h('div', { class: 'grid' }, groups.get(k).map(card)),
        ),
      ),
      pastFold(past),
    );
  };

  const guide = h('div', {});
  const showLooks = () => {
    looks = menu.show(classes);
    knowClasses(classes);
  };
  const load = async () => {
    classes = await backend.listClasses();
    showLooks();
    draw();
    classWork(backend, me.id).then((all) => all.forEach(({ c, work }) => dueBoxes.has(c.id) && fillTeacherDue(dueBoxes.get(c.id), c, work)), () => {});
    if (!guide.firstChild && !tryDemo && classes.filter((c) => c.mine !== false).length < 3) guide.replaceChildren(teacherGuideCard({ backend, classes }));
  };
  if (search) search.oninput = draw;
  // the school's term and today's holiday, from School settings
  const org = school || homeOrg;
  const term = termNow(org?.calendar);
  const holiday = holidayToday(org?.calendar?.holidays);
  const termLine =
    term || holiday
      ? h('p', { class: 'term-line small' }, holiday ? `🏖 Today is a holiday: ${holiday.name || 'school holiday'}. ` : '', term ? (term.now ? `🗓 ${term.term.name || 'This term'}: ${term.daysLeft} day${term.daysLeft === 1 ? '' : 's'} left (ends ${term.term.end}).` : `🗓 ${term.term.name || 'Next term'} starts in ${term.daysLeft} day${term.daysLeft === 1 ? '' : 's'} (${term.term.start}).`) : '')
      : '';

  if (isAdmin) {
    backend
      .listStaff()
      .then((staff) => {
        for (const st of staff.filter((x) => x.id !== me.id)) teacherPick.append(h('option', { value: st.id }, `For ${st.displayName}${st.status === 'invited' ? ' (invited)' : ''}`));
      })
      .catch(() => {});
  }

  // ✨ the AI helper for teachers, admins and owners: a button in the bottom corner, like the sign-in page's help
  const aiCorner = featureOn(org?.features, 'aihelper') && typeof backend.aiHelper === 'function' ? aiCornerWidget({ backend }) : '';

  load().catch((e) => showError(err, e));
  return homePage(
    side,
    h('div', { class: 'st-head' }, homeHello()),
    create.el,
    join && join.el,
    h('nav', { class: 'quick', 'aria-label': 'Quick links' }, tools.filter(Boolean).map(([pic, label, attrs]) => h('a', { class: 'quick-link', ...attrs }, icon(pic), label))),
    termLine,
    (me.orgId || (isAdmin && school)) && kitSlotFrom('./schooltools.js', 'staffnotices', (m) => m.staffNoticesCard({ backend, orgId: me.orgId || school?.id || null, isAdmin })),
    guide,
    isAdmin && h('p', { class: 'muted' }, me.role === 'owner' ? (school ? `As the owner you can manage every class at ${school.name}.` : 'As the owner you can open and manage every class at every school and CCA.') : 'As an admin you can open and manage every class in your school or CCA.'),
    err,
    h('div', { class: 'row spread home-sec' }, h('h3', { class: 'st-sec' + (isAdmin ? '' : ' sr-only') }, isAdmin ? 'All classes' : 'My classes'), search),
    list,
    aiCorner,
  );
}

function teacherClass(classId) {
  let archived = false;
  const archivedBanner = h('p', { class: 'notice-box', hidden: true }, "📦 This class is archived (the term has ended). Students can open their work but can't change it, and nobody can join. Restore it to use it again.");
  const archiveBtn = h('button', {
    type: 'button',
    title: "End of term: students keep read-only access to their work, and nobody can join. Nothing is deleted.",
    onclick: async () => {
      if (!archived && !confirm("Archive this class?\n\nStudents can still open and download their work but can't change it, and nobody can join. You can restore it at any time.")) return;
      try {
        await backend.setClassesArchived([classId], !archived);
        render();
      } catch (e) {
        showError(err, e);
      }
    },
  }, 'Archive class');
  const starterInfo = h('p', { class: 'small' });
  const copyBtn = h(
    'button',
    {
      class: 'btn',
      title: 'Adds any starter files a student is missing. Files a student already has are left as they are.',
      onclick: async () => {
        if (!confirm('Give the starter files to students already in this class?\n\nStudents get any starter files they don\'t have yet. Files they already have, including their own changes, are not touched.')) return;
        err.hidden = true;
        copyBtn.disabled = true;
        try {
          const r = await backend.copyStarterToStudents(classId);
          alert(r.files ? `Added ${r.files} new file${r.files === 1 ? "" : "s"} or folder${r.files === 1 ? "" : "s"} for ${r.students} student${r.students === 1 ? "" : "s"}.` : 'Every student already has all the starter files.');
        } catch (e) {
          showError(err, e);
        }
        copyBtn.disabled = false;
      },
    },
    'Give to students already in the class',
  );
  // ---- broadcast a message to everyone in the class ----
  const msgText = h('textarea', { rows: 2, maxlength: 2000, placeholder: 'Write a message to everyone in this class, e.g. "Open lesson3.py and finish the quiz before 10:30."' });
  const msgList = h('ul', { class: 'msgs' });
  const msgErr = errorBox();
  let messages = [];
  const drawMessages = () =>
    msgList.replaceChildren(
      ...(messages.length
        ? messages.map((a) =>
            messageItem(
              a,
              h(
                'button',
                {
                  class: 'btn small danger',
                  title: 'Delete this message for everyone',
                  onclick: async () => {
                    if (!confirm('Delete this message for everyone?')) return;
                    try {
                      await backend.deleteAnnouncement(a.id);
                      channel.send('unannounce', { id: a.id });
                      messages = messages.filter((m) => m.id !== a.id);
                      drawMessages();
                    } catch (e) {
                      showError(msgErr, e);
                    }
                  },
                },
                'Delete',
              ),
            ),
          )
        : [h('li', { class: 'muted small' }, 'No messages sent yet.')]),
    );
  const sendBtn = h('button', { class: 'btn primary', type: 'submit' }, 'Send to class');
  const msgForm = h(
    'form',
    {
      class: 'broadcast',
      onsubmit: async (ev) => {
        ev.preventDefault();
        const text = msgText.value.trim();
        if (!text) return;
        msgErr.hidden = true;
        sendBtn.disabled = true;
        try {
          const a = { ...(await backend.postAnnouncement(classId, text)), authorName: me.displayName };
          channel.send('announce', a); // students with the class open see it at once
          messages = [a, ...messages];
          msgText.value = '';
          drawMessages();
        } catch (e) {
          showError(msgErr, e);
        }
        sendBtn.disabled = false;
      },
    },
    msgText,
    h('div', { class: 'row' }, (sendBtn.title = 'Students see it right away if their workspace is open, otherwise the next time they open it.', sendBtn)),
  );
  msgText.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) msgForm.requestSubmit();
  });
  const loadMessages = async () => {
    messages = await backend.listAnnouncements(classId);
    drawMessages();
  };

  // ---- everyone's work in one .zip (a folder per student), e.g. for marking ----
  const zipBtn = h(
    'button',
    {
      class: 'btn',
      title: "Download every student's files for this class",
      onclick: async () => {
        err.hidden = true;
        zipBtn.disabled = true;
        const label = zipBtn.textContent;
        try {
          const enc = new TextEncoder();
          const entries = [];
          const used = new Set();
          let n = 0;
          for (const st of students) {
            zipBtn.textContent = `Collecting ${++n}/${students.length}…`;
            // a safe, unique folder name per student
            let folder = st.displayName.replace(/[\\/:*?"<>|]+/g, '_').trim() || 'student';
            for (let i = 2; used.has(folder.toLowerCase()); i++) folder = `${st.displayName} (${i})`;
            used.add(folder.toLowerCase());
            entries.push({ name: folder + '/', data: new Uint8Array() });
            for (const f of await backend.listFiles(st.workspaceId)) {
              let data;
              if (f.content.startsWith('data:')) data = Uint8Array.from(atob(f.content.slice(f.content.indexOf(',') + 1)), (c) => c.charCodeAt(0));
              else data = enc.encode(f.content);
              entries.push({ name: `${folder}/${f.path}`, data: f.path.endsWith('/') ? new Uint8Array() : data });
            }
          }
          const a = h('a', { href: URL.createObjectURL(makeZip(entries)), download: `${(title.textContent || 'class').replace(/[^\w.-]+/g, '_')}-work.zip` });
          document.body.append(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
        } catch (e) {
          showError(err, e);
        }
        zipBtn.textContent = label;
        zipBtn.disabled = !students.length;
      },
    },
    "Download all work (.zip)",
  );

  const hero = classHero(classId);
  const { title } = hero;
  const code = h('code', { class: 'code big' });
  const sideCode = h('code', { class: 'code big' }); // the same code, beside the live lesson
  const showCode = (c) => (code.textContent = sideCode.textContent = c);
  const teacherLine = h('p', { class: 'muted teacher-line' });
  const isAdmin = isAdminRole(me);
  const changeBox = isAdmin && h('span', { class: 'change-teacher' });
  const coLine = h('p', { class: 'muted teacher-line co-line' });
  // co-teachers: other teachers who share this class
  const showCoTeachers = (cls) => {
    const canManage = cls.teacherId === me.id || isAdmin;
    const chips = (cls.coTeachers || []).map((t) =>
      h(
        'span',
        { class: 'co-chip' },
        t.displayName,
        canManage &&
          h(
            'button',
            {
              class: 'icon',
              title: `Remove ${t.displayName} as a co-teacher`,
              onclick: async () => {
                if (!confirm(`Remove ${t.displayName} as a co-teacher of this class?`)) return;
                await backend.removeCoTeacher(classId, t.id).catch((e) => showError(err, e));
                load();
              },
            },
            '✕',
          ),
      ),
    );
    coLine.replaceChildren('Co-teachers: ', ...(chips.length ? chips : [h('span', {}, 'none')]));
    if (!canManage) return;
    const add = h('button', { class: 'btn small', type: 'button' }, '＋ Add co-teacher');
    add.onclick = async () => {
      const choices = (await backend.classTeacherChoices(classId).catch(() => [])).filter((t) => !(cls.coTeachers || []).some((x) => x.id === t.id));
      if (!choices.length) return alert('There are no other teachers at this school or CCA to add. An admin can invite more under Manage teachers.');
      const pick = h('select', {}, choices.map((t) => h('option', { value: t.id }, t.displayName)));
      const ok = h('button', { class: 'btn small primary', type: 'button' }, 'Add');
      ok.onclick = async () => {
        try {
          await backend.addCoTeacher(classId, pick.value);
          pick.remove(); // lets the line redraw with the new co-teacher
          await load();
        } catch (e) {
          showError(err, e);
        }
      };
      add.replaceWith(pick, ok);
    };
    coLine.append(' ', add);
  };
  let staffLoaded = false;
  const showTeacher = (cls) => {
    teacherLine.replaceChildren(`Teacher: ${cls.teacherName || 'unknown'}${cls.teacherId === me.id ? ' (you)' : ''}`);
    if (!isAdmin) return;
    teacherLine.append(' · ', changeBox);
    if (staffLoaded) return;
    staffLoaded = true;
    const pick = h('select', { title: 'Give this class to another teacher' });
    const btn = h('button', { class: 'btn small', type: 'button' }, 'Change teacher');
    changeBox.replaceChildren(pick, btn);
    backend
      .listStaff()
      .then((staff) => {
        for (const st of staff) pick.append(h('option', { value: st.id, selected: st.id === cls.teacherId }, st.displayName + (st.id === me.id ? ' (you)' : st.status === 'invited' ? ' (invited)' : '')));
      })
      .catch(() => (changeBox.hidden = true));
    btn.onclick = async () => {
      const name = pick.selectedOptions[0]?.textContent;
      if (!pick.value || !confirm(`Give this class to ${name}? Its students, files and messages stay with the class.`)) return;
      err.hidden = true;
      try {
        await backend.setClassTeacher(classId, pick.value);
        await load();
      } catch (e) {
        showError(err, e);
      }
    };
  };
  const rosterCount = h('span', { class: 'muted' });
  const body = h('tbody');
  const empty = h('p', { class: 'muted', hidden: true }, 'No students have joined yet. Share the class code below.');
  const err = errorBox();
  let students = [];
  let online = new Set();
  let hands = new Set();
  let handNotes = new Map(); // ✋ what each student wrote when raising their hand
  const plainTitle = () => document.title.replace(/^✋ \d+ · /, '');

  const draw = () => {
    empty.hidden = students.length > 0;
    rosterCount.textContent = students.length ? `${students.length} student${students.length === 1 ? '' : 's'}` : '';
    document.title = (hands.size ? `✋ ${hands.size} · ` : '') + plainTitle();
    // raised hands first, then whoever is online
    const order = [...students].sort((a, b) => hands.has(b.workspaceId) - hands.has(a.workspaceId) || online.has(b.workspaceId) - online.has(a.workspaceId));
    body.replaceChildren(
      ...order.map((s) => {
        const on = online.has(s.workspaceId);
        const up = hands.has(s.workspaceId);
        return h(
          'tr',
          { class: up ? 'hand-up' : '' },
          h(
            'td',
            {},
            h('span', { class: 'mono-pic', 'aria-hidden': 'true' }, monogram(s.displayName)),
            h('strong', {}, s.displayName),
            ' ',
            h(
              'select',
              {
                class: `extra-time${s.extraTime ? ' on' : ''}`,
                'data-feature': 'extratime',
                'aria-label': `Extra time on timed quizzes for ${s.displayName}`,
                title: 'Extra time on timed quizzes (for special educational needs)',
                onchange: async (e) => {
                  try {
                    await backend.setExtraTime(classId, s.studentId, Number(e.target.value));
                    s.extraTime = Number(e.target.value);
                    e.target.classList.toggle('on', !!s.extraTime);
                  } catch (x) {
                    showError(err, x);
                  }
                },
              },
              [0, 25, 50, 100].map((n) => h('option', { value: n, selected: (s.extraTime || 0) === n }, n ? `⏱ +${n}%` : '⏱ –')),
            ),
          ),
          h('td', {}, up ? h('span', { class: 'pill hand' }, '✋ Needs help') : h('span', { class: on ? 'pill on' : 'pill' }, on ? 'Open now' : 'Closed'), up && handNotes.get(s.workspaceId) && h('div', { class: 'hand-note small' }, `“${handNotes.get(s.workspaceId)}”`)),
          h(
            'td',
            { class: 'actions' },
            up &&
              h(
                'button',
                {
                  class: 'btn small',
                  title: "Lower the student's hand (they see that you've noticed)",
                  onclick: () => {
                    channel.send('lower-hand', { workspaceId: s.workspaceId });
                    hands.delete(s.workspaceId);
                    draw();
                  },
                },
                'Lower hand',
              ),
            h('a', { class: `btn small${on ? ' primary' : ''}`, href: workspaceUrl(s.workspaceId) }, on ? 'Join live' : 'Open workspace'),
            h('button', { class: 'icon-btn', type: 'button', 'data-feature': 'setpassword', title: `Give ${s.displayName} a new password (they choose their own after signing in)`, 'aria-label': `New password for ${s.displayName}`, onclick: () => setPasswordDialog(s) }, icon('lock')),
            h(
              'button',
              {
                class: 'btn small danger',
                onclick: async () => {
                  if (!confirm(`Remove ${s.displayName} from this class? Their files for this class will be deleted.`)) return;
                  try {
                    await backend.removeStudent(s.workspaceId);
                    await load();
                  } catch (e) {
                    showError(err, e);
                  }
                },
              },
              'Remove',
            ),
          ),
        );
      }),
    );
  };

  const setPasswordDialog = (s) => {
    const dlg = h('dialog', { class: 'pw-dialog' });
    const box = h('input', { value: kidPassword(), minlength: 6, maxlength: 72, 'aria-label': 'New password', class: 'mono' });
    const msg = h('p', { class: 'small', role: 'status' });
    dlg.append(
      h('h3', {}, `New password for ${s.displayName}`),
      h('p', { class: 'muted small' }, 'For a student who forgot their password. They sign in with it once, then choose their own.'),
      h('div', { class: 'row' }, box, h('button', { class: 'btn small', type: 'button', title: 'Make another', onclick: () => (box.value = kidPassword()) }, '🎲')),
      msg,
      h(
        'div',
        { class: 'row' },
        h(
          'button',
          {
            class: 'btn primary',
            type: 'button',
            onclick: async (e) => {
              e.currentTarget.disabled = true;
              try {
                await backend.setStudentPassword(classId, s.studentId, box.value.trim());
                msg.className = 'ok-line small';
                msg.textContent = `Done. Tell ${s.displayName.split(' ')[0]}: sign in with ${s.email || 'their email'} and the password ${box.value.trim()}`;
              } catch (x) {
                msg.className = 'error small';
                msg.textContent = x.message;
                e.currentTarget.disabled = false;
              }
            },
          },
          'Set password',
        ),
        h('button', { class: 'btn', type: 'button', onclick: () => (dlg.close(), dlg.remove()) }, 'Close'),
      ),
    );
    document.body.append(dlg);
    dlg.showModal();
  };

  const load = async () => {
    const data = await backend.getRoster(classId);
    materials.setFeatures(data.class.features);
    title.textContent = data.class.name;
    hero.sub.textContent = `${data.students.length} student${data.students.length === 1 ? '' : 's'}`;
    hero.btn.hidden = data.class.backdrop === undefined || !!data.class.archivedAt;
    archived = !!data.class.archivedAt;
    archiveBtn.textContent = archived ? 'Restore class' : 'Archive class';
    liveAside.hidden = archived;
    archivedBanner.hidden = !archived;
    showCode(data.class.joinCode);
    if (!meetHost.firstChild && !data.class.archivedAt) meetHost.append(meetControl({ backend, classId, link: data.class.meetLink }));
    const jkey = `${data.class.joinCode}:${data.class.joinOpen !== false}`;
    if (joinHost.dataset.key !== jkey && !data.class.archivedAt) {
      joinHost.dataset.key = jkey;
      joinHost.replaceChildren(joinPanel({ backend, classId, cls: data.class, onChange: (c) => (showCode(c.joinCode), (joinHost.dataset.key = `${c.joinCode}:${c.joinOpen !== false}`)) }));
      applyFeatures(joinHost, data.class.features);
    }
    showTeacher(data.class);
    applyFeatures(view, data.class.features);
    refreshTabs();
    if (!coLine.querySelector('select')) showCoTeachers(data.class);
    students = data.students;
    if (!zipBtn.textContent.startsWith('Collecting')) zipBtn.disabled = !students.length;
    const starter = await backend.listStarterFiles(classId);
    const files = starter.filter((f) => !f.path.endsWith('/')).map((f) => f.path).sort();
    const folders = starter.length - files.length;
    const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
    starterInfo.textContent = starter.length
      ? `${plural(files.length, 'file')}${folders ? `, ${plural(folders, 'empty folder')}` : ''}: ${files.slice(0, 6).join(', ')}${files.length > 6 ? ', …' : ''}`
      : 'No starter files yet. New students start with a one-line main.py.';
    copyBtn.disabled = !starter.length || !students.length;
    draw();
  };

  // Who has their workspace open right now, plus a slow refresh for new joiners.
  const channel = backend.channel(`class:${classId}`);
  channel.ready
    .then(() =>
      channel.onPresence((states) => {
        online = new Set(states.map((s) => s.workspaceId).filter(Boolean));
        const before = hands.size;
        hands = new Set(states.filter((s) => s.hand).map((s) => s.workspaceId));
        handNotes = new Map(states.filter((s) => s.hand && typeof s.note === 'string' && s.note).map((s) => [s.workspaceId, s.note.slice(0, 300)]));
        if (hands.size > before) help?.refresh(); // a help request raises the student's hand
        draw();
      }),
    )
    .catch(() => {});
  const timer = setInterval(() => !document.hidden && load().catch(() => {}), 10_000);
  cleanup = () => {
    clearInterval(timer);
    channel.close();
    document.title = plainTitle();
  };

  // A class that doesn't exist, or isn't this teacher's (any more), gets a clear page instead of an empty one.
  load().catch((e) => {
    if (!/not found/i.test(e.message)) return showError(err, e);
    clearInterval(timer);
    view.querySelector('main').replaceChildren(
      h('p', {}, h('a', { href: '#' }, '← All classes')),
      h(
        'div',
        { class: 'card' },
        h('h2', {}, 'Class not found'),
        h('p', { class: 'muted' }, "This class doesn't exist, or it isn't one of your classes. It may have been deleted, or given to another teacher by an admin."),
      ),
    );
  });
  loadMessages().catch(() => {});
  const materials = materialsPanel({
    backend,
    classId,
    canEdit: true,
    // "Tell the class": a message students see at once, like any other
    onAdded: async (m) => {
      const a = { ...(await backend.postAnnouncement(classId, `📚 New learning material: ${m.title}\nFind it under Materials on your dashboard, or the Learn tab in your workspace.`)), authorName: me.displayName };
      channel.send('announce', a);
      channel.send('materials', { id: m.id });
      messages = [a, ...messages];
      drawMessages();
    },
  });
  materials.reload().catch((e) => showError(err, e));
  const assignments = classworkCard({ backend, classId });
  const joinHost = h('div', {});
  // the weekly family summary: says when this browser last sent it
  const familyBtn = () => {
    const last = guardianLastSent(classId);
    const days = last ? Math.floor((Date.now() - new Date(last)) / 86400000) : null;
    return h(
      'button',
      { class: 'btn', 'data-feature': 'guardiansummary', title: last ? `Last sent ${new Date(last).toLocaleDateString()}` : 'Not sent from this browser yet', onclick: () => openEmailDialog({ backend, classId, me, preset: 'guardians' }) },
      'Family summary',
      days == null || days >= 7 ? h('span', { class: 'pill wait' }, days == null ? 'not sent' : `${days} days ago`) : h('span', { class: 'muted small' }, days === 0 ? ' sent today' : ` ${days}d ago`),
    );
  };
  const meetHost = h('div', { 'data-feature': 'videocall' });
  const controls = classControlsCard({ backend, classId, channel });
  const timetable = timetableCard({ backend, classId, channel });
  const poll = pollCard({ backend, classId, channel });
  const hack = hackathonCard({ backend, classId, channel });
  const contest = contestCard({ backend, classId });
  const help = helpRequestsCard({ backend, classId, channel, workspaceUrl });
  const stopOther = cleanup;
  cleanup = () => {
    stopOther();
    controls.stop();
    timetable.stop();
    poll.stop();
    hack.stop();
    contest.stop();
    help.stop();
  };
  // The class page is split into tabs so it isn't one long page; the last tab used is remembered.
  const TABS = CLASS_TABS;
  let tab = 'live';
  try {
    tab = localStorage.getItem(TAB_KEY) || 'live';
  } catch {}
  const panels = {};
  const tabButtons = {};
  let shown = null;
  const showTab = (id) => {
    if (!panels[id] || tabButtons[id]?.hidden) id = TABS.find(([t]) => !tabButtons[t]?.hidden)?.[0] || 'live';
    tab = id;
    try {
      localStorage.setItem(TAB_KEY, id);
    } catch {}
    hero.el.hidden = liveCols.hidden = id !== 'live';
    foldCards(panels[id]);
    setTimeout(() => foldCards(panels[id]), 800); // cards that draw their heading later
    for (const [t] of TABS) {
      panels[t].hidden = t !== id;
      tabButtons[t].classList.toggle('active', t === id);
      tabButtons[t].setAttribute('aria-selected', String(t === id));
    }
    if (shown !== id) seeTab(tabBar); // not every time the page refreshes itself
    shown = id;
  };
  const more = moreMenu(
    [
      h('button', { type: 'button', 'data-feature': 'copyclass', title: 'A new class set up like this one (starter files, work, materials, lessons, words), with no students', onclick: () => import('./classcopy.js').then((m) => m.openCopyClass({ backend, classId, className: title.textContent })) }, 'Copy class'),
      archiveBtn,
      h(
        'button',
        {
          type: 'button',
          class: 'danger',
          onclick: async () => {
            if (!confirm('Delete this class? Every student workspace in it will be deleted.')) return;
            try {
              await backend.deleteClass(classId);
              location.hash = '';
            } catch (e) {
              showError(err, e);
            }
          },
        },
        'Delete class',
      ),
    ],
    '',
  );
  const moreBtn = more.querySelector('summary');
  moreBtn.className = 'icon-btn';
  moreBtn.title = 'Copy, archive or delete this class';
  moreBtn.append(icon('more'), h('span', { class: 'sr-only' }, 'More for this class'));
  const tabBar = h(
    'div',
    { class: 'cbar' },
    h(
      'div',
      { class: 'class-tabs', role: 'tablist', 'aria-label': 'This class' },
      h('a', { class: 'class-tab', role: 'tab', 'aria-selected': 'false', href: `#/stream/${classId}`, 'data-feature': 'stream' }, 'Stream'),
      TABS.map(([id, label]) => (tabButtons[id] = h('button', { type: 'button', role: 'tab', class: 'class-tab', onclick: () => showTab(id) }, label))),
      h('a', { class: 'class-tab', role: 'tab', 'aria-selected': 'false', href: `#/grades/${classId}`, 'data-feature': 'assignments' }, 'Marks'),
    ),
    h(
      'button',
      {
        class: 'btn',
        type: 'button',
        title: 'Your own workspace in this class, for demos and trying things out. Students don\'t see it.',
        onclick: (ev) => openMyWorkspace(classId, ev.currentTarget),
      },
      icon('code'),
      h('span', { class: 'cbar-t' }, 'My workspace'),
    ),
    more,
  );
  // beside the live lesson: the code to join with, and the video call
  const liveAside = h(
    'aside',
    { class: 'aside' },
    h('div', { class: 'card aside-card' }, h('h3', {}, 'Class code'), sideCode, h('button', { type: 'button', class: 'aside-more', onclick: () => showTab('students') }, 'Invite students')),
    h('div', { class: 'card aside-card', 'data-feature': 'videocall' }, h('h3', {}, 'Video call'), meetHost),
  );
  const tabPanel = (id, ...children) => (panels[id] = h('div', { class: 'class-panel', role: 'tabpanel', hidden: true }, ...children));
  // hide a tab whose every card the school switched off
  const refreshTabs = () => {
    for (const [id] of TABS) tabButtons[id].hidden = ![...panels[id].children].some((c) => !c.hidden);
    showTab(tab);
  };
  const livePanel = tabPanel('live',
    feat('help', help.el),
    commonErrorsCard({ backend, classId }),
    feat('controls', controls.el),
    feat('timetable', timetable.el),
    stepsCard({ backend, classId, channel }),
    poll.el,
    kitSlot('lessonlog', (m) => m.lessonLogButton({ backend, classId })),
    h('div', { class: 'card broadcast-card', 'data-feature': 'messages' }, h('h3', {}, 'Message the class'), msgForm, msgErr, msgList),
    reportsCard({ backend, classId }),
    classToolsCard({ backend, classId, channel }),
    focusLogCard({ backend, classId }),
  );
  const liveCols = h('div', { class: 'class-cols' }, liveAside, livePanel);
  const view = framed(
    [
    hero.el,
    archivedBanner,
    err,
    liveCols,
    tabPanel('students',
      h('section', { class: 'people' }, h('h3', { class: 'big-h' }, 'Teachers'), teacherLine, coLine),
      h('div', { class: 'row spread roster-head' }, h('h3', { class: 'big-h' }, 'Students'), rosterCount),
      h('div', { class: 'row tool-row' }, h('a', { class: 'btn', href: `#/gallery/${classId}`, 'data-feature': 'publish' }, 'Gallery'), h('a', { class: 'btn', href: `#/certificates/${classId}`, 'data-feature': 'certificates' }, 'Certificates'), h('a', { class: 'btn', href: `#/reports/${classId}`, 'data-feature': 'reports' }, 'Reports'), h('a', { class: 'btn', href: `#/printing/${classId}`, 'data-feature': 'printing' }, 'Printing'), h('a', { class: 'btn', href: `#/loans/${classId}`, 'data-feature': 'loans' }, 'Loans'), h('a', { class: 'btn', href: `#/attendance/${classId}`, 'data-feature': 'attendance' }, 'Attendance'), h('a', { class: 'btn', href: `#/journals/${classId}`, 'data-feature': 'journal' }, 'Journals'), h('button', { class: 'btn', 'data-feature': 'email', title: 'Email every student, or some, with their own marks filled in', onclick: () => openEmailDialog({ backend, classId, me }) }, 'Email students'), familyBtn(), zipBtn),
      h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Student'), h('th', {}, 'Workspace'), h('th', {}, ''))), body),
      empty,
      h(
        'div',
        { class: 'card joinbox' },
        h('span', {}, 'Students join with this code:'),
        code,
        isAdmin &&
          h(
            'button',
            {
              class: 'btn small',
              title: 'Admins: choose your own code, e.g. CCA2026',
              onclick: async () => {
                const next = prompt('New join code (4 to 20 letters or numbers, e.g. CCA2026).\nStudents who already joined stay in the class.', code.textContent);
                if (next == null || next.trim() === code.textContent) return;
                err.hidden = true;
                try {
                  showCode((await backend.setJoinCode(classId, next)).joinCode);
                  load().catch(() => {});
                } catch (e) {
                  showError(err, e);
                  err.scrollIntoView({ block: 'center' });
                }
              },
            },
            '✎ Change code',
          ),
      ),
      joinHost,
      feat('invites', invitesCard({ backend, classId, onChange: () => load().catch(() => {}) })),
      needsAttentionCard({ backend, classId }),
      coverCard({ backend, classId }),
      kitSlotFrom('./booking.js', 'booking', (m) => m.classPtmCard({ backend, classId, className: () => title.textContent.split(' · ')[0] })),
      pairsCard({ backend, classId }),
      kudosCard({ backend, classId }),
    ),
    tabPanel('work',
      feat('assignments', assignments.el),
      h('section', { class: 'class-tools' }, h('h3', { class: 'big-h' }, 'Class tools'), h('div', { class: 'tool-grid' },
          h('a', { class: 'tool-tile', href: `#/library/${classId}`, 'data-feature': 'library' }, icon('school'), h('span', {}, 'School library')),
          h('a', { class: 'tool-tile', href: `#/skills/${classId}`, 'data-feature': 'skills' }, icon('map'), h('span', {}, 'Skills map')),
          h('a', { class: 'tool-tile', href: `#/questions/${classId}`, 'data-feature': 'questionbank', title: 'Questions students wrote for each other, to check' }, icon('ask'), h('span', {}, 'Question bank')),
          h('a', { class: 'tool-tile', href: `#/words/${classId}`, 'data-feature': 'codingwords', title: 'The class word list, with a practice quiz' }, icon('book'), h('span', {}, 'Coding words')),
          h('a', { class: 'tool-tile', href: `#/targets/${classId}`, 'data-feature': 'targets', title: 'Target grades, predicted grades from the marks, and who is on track' }, icon('target'), h('span', {}, 'Targets')),
          h('a', { class: 'tool-tile', href: `#/yearbook/${classId}`, 'data-feature': 'yearbook', title: 'The class yearbook: the year in numbers, a card for every student and their own message, to print' }, icon('portfolio'), h('span', {}, 'Yearbook')),
          h('a', { class: 'tool-tile', href: `#/quizgame/${classId}`, 'data-feature': 'quizgame', title: 'A multiple-choice game on the board; students answer on their screens against the clock' }, icon('play'), h('span', {}, 'Live quiz')),
          h('a', { class: 'tool-tile', href: `#/starter/${classId}`, 'data-feature': 'starter', title: 'One slide for the board as students come in: today\u2019s plan, a do-now question, the join code and a countdown' }, icon('board'), h('span', {}, 'Lesson starter')),
          h('a', { class: 'tool-tile', href: `#/rewards/${classId}`, 'data-feature': 'rewards', title: 'Class goals with a points bar and a celebration' }, icon('star'), h('span', {}, 'Rewards')),
          h('a', { class: 'tool-tile', href: `#/puzzles/${classId}`, 'data-feature': 'puzzlecal', title: 'A coding puzzle a day for every month, with a class board' }, icon('puzzle'), h('span', {}, 'Puzzle calendar')),
          h('a', { class: 'tool-tile', href: `#/exampaper/${classId}`, 'data-feature': 'exampaper', title: 'Build a printable test with a mark scheme from your quiz questions, the question bank and your own questions' }, icon('work'), h('span', {}, 'Exam paper')),
          h('a', { class: 'tool-tile', href: `#/flashcards/${classId}`, 'data-feature': 'flashcards', title: 'Revision card sets from your own cards, the coding words or quiz answers' }, icon('cards'), h('span', {}, 'Flashcards')),
          h('a', { class: 'tool-tile', href: `#/boards/${classId}`, 'data-feature': 'teamboards', title: 'Split the class into teams, each with a to do / doing / done board' }, icon('columns'), h('span', {}, 'Team boards')),
          h('a', { class: 'tool-tile', href: `#/booking/${classId}`, 'data-feature': 'booking', title: 'Help times students book, and parents’ meetings families book from the family page' }, icon('calendar'), h('span', {}, 'Bookings')),
          h('a', { class: 'tool-tile', href: `#/tournament/${classId}`, 'data-feature': 'robottournament', title: 'A knockout robot race from everyone’s best run on a map' }, icon('trophy'), h('span', {}, 'Robot tournament')),
          h('a', { class: 'tool-tile', href: `#/gclassroom/${classId}`, 'data-feature': 'gclassroom', title: 'Bring in a Google Classroom class list, post work there and send marks back' }, icon('learner'), h('span', {}, 'Google Classroom')),
      )),
      kitSlot('extensions', (m) => m.extensionsCard({ backend, classId })),
      lessonsCard({ backend, classId }),
      peerCard({ backend, classId }),
      feat('documents', documentsCard({ backend, classId })),
      hack.el,
      contest.el,
    ),
    tabPanel('content',
      h(
        'div',
        { class: 'card starter' },
        h('div', {}, h('h3', {}, 'Model workspace'), h('p', { class: 'muted' }, 'Starter files every student gets a copy of when they join this class.'), starterInfo),
        h(
          'div',
          { class: 'row' },
          h('a', { class: 'btn primary', href: `workspace.html?starter=${encodeURIComponent(classId)}` }, 'Edit model workspace'),
          copyBtn,
        ),
      ),
      h(
        'div',
        { class: 'card materials-card', 'data-feature': 'materials' },
        h('h3', {}, 'Learning materials'),
        h('p', { class: 'muted' }, 'Notes, links and files for this class. Students see them on their dashboard and in the Learn tab of their workspace.'),
        materials.el,
      ),
      calendarCard({ backend, classId, className: () => title.textContent.split(' · ')[0] }),
    ),
    tabPanel('extras',
      feat('vex', robotCard({ backend, classId })),
      badgesCard({ backend, classId }),
      surveysCard({ backend, classId }),
    ),
    ],
    tabBar,
  );
  showTab(tab);
  return view;
}

// ----------------------------------------------------------------- admin --

function adminView() {
  const err = errorBox();
  const notice = h('div', { class: 'card notice', hidden: true });
  const body = h('tbody');
  const name = h('input', { name: 'displayName', placeholder: 'Name', required: true, maxlength: 60, autocomplete: 'off' });
  const email = h('input', { name: 'email', type: 'email', placeholder: 'Email', required: true, autocomplete: 'off' });
  const role = h('select', { name: 'role' }, h('option', { value: 'teacher' }, 'Teacher'), h('option', { value: 'admin' }, 'School admin'));
  // owners choose which school or CCA the new account belongs to
  const isOwner = me.role === 'owner';
  const orgPick = isOwner && h('select', { name: 'org', title: 'School or CCA' }, h('option', { value: '' }, 'No school or CCA'));
  let orgs = [];

  const tell = (text, link) => {
    notice.replaceChildren(
      h('span', {}, text),
      link && h('div', { class: 'small' }, 'Demo mode sends no email. Open this link to set the password: ', h('a', { href: link, target: '_blank', rel: 'noopener' }, 'set password')),
    );
    notice.hidden = false;
  };

  const act = (fn) => async (ev) => {
    const button = ev.currentTarget;
    err.hidden = true;
    button.disabled = true;
    try {
      await fn();
      await load();
    } catch (e) {
      showError(err, e);
    }
    button.disabled = false;
  };

  const load = async () => {
    if (isOwner && !orgs.length) {
      orgs = await backend.listOrgs().catch(() => []);
      orgPick.append(...orgs.map((o) => h('option', { value: o.id, selected: school?.id === o.id }, o.name)));
    }
    const staff = await backend.listStaff();
    body.replaceChildren(
      ...staff.map((s) =>
        h(
          'tr',
          {},
          h('td', {}, h('strong', {}, s.displayName), h('div', { class: 'muted small' }, s.email)),
          h(
            'td',
            {},
            ROLE_NAME[s.role] || s.role,
            s.classCount != null && h('div', { class: 'muted small' }, `${s.classCount} class${s.classCount === 1 ? '' : 'es'}`),
            isOwner &&
              s.role !== 'owner' &&
              h(
                'select',
                {
                  class: 'org-move',
                  title: 'Move to another school or CCA (their classes move too)',
                  onchange: async (ev) => {
                    err.hidden = true;
                    try {
                      await backend.setUserOrg(s.id, ev.target.value || null);
                      tell(`${s.displayName} moved to ${ev.target.selectedOptions[0].textContent}.`);
                    } catch (e) {
                      showError(err, e);
                      await load();
                    }
                  },
                },
                h('option', { value: '' }, 'No school or CCA'),
                orgs.map((o) => h('option', { value: o.id, selected: o.id === s.orgId }, o.name)),
              ),
            !isOwner && s.orgName && h('div', { class: 'muted small' }, s.orgName),
          ),
          h('td', {}, h('span', { class: s.status === 'active' ? 'pill on' : 'pill wait' }, s.status === 'active' ? 'Active' : 'Invite sent')),
          h(
            'td',
            { class: 'actions' },
            s.id !== me.id &&
              h(
                'button',
                {
                  class: 'btn small',
                  onclick: act(async () => {
                    const r = await backend.resendInvite(s.id);
                    tell(r.sent === 'reset' ? `Password reset email sent to ${s.email}.` : `Invite sent again to ${s.email}.`, r.demoLink);
                  }),
                },
                s.status === 'active' ? 'Send password reset' : 'Resend invite',
              ),
            s.id !== me.id &&
              h(
                'button',
                {
                  class: 'btn small danger',
                  onclick: act(async () => {
                    if (!confirm(`Remove ${s.displayName}'s account? Their classes, and every student's work in those classes, will be deleted.`)) return;
                    await backend.removeStaff(s.id);
                    tell(`${s.displayName}'s account was removed.`);
                  }),
                },
                'Remove',
              ),
          ),
        ),
      ),
    );
  };

  const form = h(
    'form',
    {
      class: 'row join',
      onsubmit: async (ev) => {
        ev.preventDefault();
        err.hidden = true;
        const button = form.querySelector('button[type=submit]');
        button.disabled = true;
        try {
          const r = await backend.inviteStaff({ email: email.value, displayName: name.value, role: role.value, orgId: orgPick?.value || null });
          tell(`Invite sent to ${email.value.trim()}. They set their own password from the link in the email.`, r?.demoLink);
          form.reset();
          await load();
        } catch (e) {
          showError(err, e);
        }
        button.disabled = false;
      },
    },
    name,
    email,
    role,
    orgPick,
    h('button', { class: 'btn primary', type: 'submit' }, 'Send invite'),
  );

  load().catch((e) => showError(err, e));
  return page(
    h('h2', {}, isOwner ? 'Staff (every school and CCA)' : 'Teacher accounts'),
    h('p', { class: 'muted' }, 'Teachers cannot sign up on the website. Add them here: they get an email with a link to set their own password.'),
    form,
    err,
    notice,
    h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Name'), h('th', {}, 'Role'), h('th', {}, 'Status'), h('th', {}, ''))), body),
    guestsCard(orgPick),
  );
}

const hoursLeft = (until) => Math.max(0, Math.round((Date.parse(until) - Date.now()) / 3600_000));
const kidPassword = () => {
  const words = ['tiger', 'mango', 'rocket', 'panda', 'river', 'cloud', 'pixel', 'comet', 'lotus', 'koala', 'maple', 'robot', 'ocean', 'zebra'];
  const pick = () => words[crypto.getRandomValues(new Uint32Array(1))[0] % words.length];
  return `${pick()}-${pick()}-${10 + (crypto.getRandomValues(new Uint32Array(1))[0] % 90)}`;
};

/** Guest accounts: sign in with a word and a password, for 48 hours, then deleted. */
function guestsCard(orgPick) {
  const err = errorBox();
  const out = h('div', { class: 'notice-box', hidden: true });
  const list = h('tbody');
  const gname = h('input', { placeholder: 'Guest name, e.g. visitor1', required: true, maxlength: 30, autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', 'aria-label': 'Guest name (they sign in with this)' });
  const shown = h('input', { placeholder: 'Shown as (optional)', maxlength: 60, autocomplete: 'off', 'aria-label': 'Name shown in ClassCode' });
  const pw = h('input', { required: true, minlength: 8, maxlength: 60, autocomplete: 'off', value: kidPassword(), 'aria-label': 'Password' });
  const role = h('select', { 'aria-label': 'Guest is a' }, h('option', { value: 'teacher' }, 'Teacher guest'), h('option', { value: 'student' }, 'Student guest'));
  const load = async () => {
    const rows = await backend.listGuests();
    list.replaceChildren(
      ...(rows.length
        ? rows.map((g) =>
            h(
              'tr',
              {},
              h('td', {}, h('strong', {}, g.displayName), h('div', { class: 'muted small' }, 'signs in as ', h('code', {}, g.name))),
              h('td', {}, g.role === 'student' ? 'Student' : 'Teacher', g.classCount ? h('div', { class: 'muted small' }, `${g.classCount} class${g.classCount === 1 ? '' : 'es'}`) : ''),
              h('td', {}, h('span', { class: `pill ${hoursLeft(g.guestUntil) < 6 ? 'wait' : 'on'}` }, `${hoursLeft(g.guestUntil)} h left`)),
              h(
                'td',
                { class: 'actions' },
                h('button', { class: 'btn small', type: 'button', title: 'Give them another 48 hours from now', onclick: async () => (await backend.extendGuest(g.id).catch((e) => showError(err, e)), load()) }, '+48 h'),
                h('button', { class: 'btn small danger', type: 'button', onclick: async () => confirm(`Delete the guest account "${g.name}" and everything it made now?`) && (await backend.removeGuest(g.id).catch((e) => showError(err, e)), load()) }, 'Delete'),
              ),
            ),
          )
        : [h('tr', {}, h('td', { colspan: 4, class: 'muted' }, 'No guest accounts.'))]),
    );
  };
  const form = h(
    'form',
    {
      class: 'row join guest-form',
      onsubmit: async (ev) => {
        ev.preventDefault();
        err.hidden = true;
        const btn = form.querySelector('button[type=submit]');
        btn.disabled = true;
        try {
          const name = gname.value.trim().toLowerCase();
          const password = pw.value;
          await backend.createGuest({ name, password, displayName: shown.value.trim() || name, role: role.value, orgId: orgPick?.value || null });
          const text = `Try ClassCode for 48 hours: go to ${location.origin}${location.pathname}#/signin and sign in with\nName: ${name}\nPassword: ${password}`;
          out.replaceChildren(
            h('p', {}, h('strong', {}, `Guest "${name}" is ready for 48 hours.`), ' Send them these details:'),
            h('pre', { class: 'guest-details' }, text),
            h('button', { class: 'btn small', type: 'button', onclick: (e) => navigator.clipboard?.writeText(text).then(() => (e.target.textContent = '✓ Copied')) }, 'Copy'),
          );
          out.hidden = false;
          gname.value = shown.value = '';
          pw.value = kidPassword();
          await load();
        } catch (e) {
          showError(err, e);
        }
        btn.disabled = false;
      },
    },
    gname,
    shown,
    h('span', { class: 'pw-pick' }, pw, h('button', { type: 'button', class: 'btn small', title: 'Make a new password', 'aria-label': 'Make a new password', onclick: () => (pw.value = kidPassword()) }, '🎲')),
    role,
    h('button', { class: 'btn primary', type: 'submit' }, 'Make guest'),
  );
  load().catch((e) => showError(err, e));
  return h(
    'section',
    { class: 'card guests-card', 'data-feature': 'guests' },
    h('h3', {}, 'Guest accounts (48-hour trial)'),
    h('p', { class: 'muted small' }, 'For someone who wants to try ClassCode. They sign in with a word instead of an email, and the password you send them. After 48 hours the account and everything it made are deleted. Teacher guests can make classes; student guests can join one with a code.'),
    form,
    err,
    out,
    h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Guest'), h('th', {}, 'Kind'), h('th', {}, 'Time left'), h('th', {}, ''))), list),
  );
}

// A teacher or admin from another school opened a school's link.
function wrongSchoolView() {
  return h(
    'div',
    { class: 'center' },
    h(
      'div',
      { class: 'card auth' },
      h('h1', { class: 'brand-title' }, 'ClassCode'),
      h('h2', {}, school.name),
      h('p', {}, `Your account (${me.email}) isn't part of ${school.name}.`),
      h('div', { class: 'row' }, h('button', { class: 'btn primary', onclick: leaveSchool }, 'Go to classcode.net'), h('button', { class: 'btn', onclick: async () => (await backend.signOut().catch(() => {}), (me = null), render()) }, 'Sign out')),
    ),
  );
}

// ---------------------------------------------------------------- router --

let claimedInvites = false;
let consentNeeded; // undefined until checked after sign-in
let consentFor = null; // whose consent was checked
let consentCheck = null;
async function checkConsent() {
  const who = me.id;
  await findConsentNeeded();
  consentFor = who;
}
async function findConsentNeeded() {
  if (tryDemo) return (consentNeeded = false);
  const c = await backend.myConsent();
  if (c && c.version >= CONSENT_VERSION) return (consentNeeded = false);
  // on unless every school this person belongs to switched "Privacy consent on sign-in" off
  if (me.role === 'student') {
    const classes = await backend.listClasses().catch(() => []);
    consentNeeded = !classes.length || classes.some((c) => featureOn(c.features, 'consent'));
  } else consentNeeded = me.role === 'owner' || featureOn(homeOrg?.features, 'consent');
  return consentNeeded;
}
// 🎄 the theme the owner or the school admin picked (classic when off); called again after either saves one
let themeFor; // who the theme was looked up for (it changes on sign-in and sign-out)
function loadTheme() {
  themeFor = me?.id || null;
  if (!backend.myTheme) return;
  backend.myTheme(school?.id || null).then((id) => {
    themeId = id && id !== 'off' ? id : null;
    import('./themes.js').then((t) => t.applyTheme(themeId));
  });
}

// 🎒 Learner view: a teacher who joined a class (e.g. a CCA) as a student sees the student pages
const teachList = backend.listClasses;
const learnerOn = () => {
  try {
    return sessionStorage.getItem('cc-learner') === '1';
  } catch {
    return false;
  }
};
function setLearner(on) {
  try {
    if (on) sessionStorage.setItem('cc-learner', '1');
    else sessionStorage.removeItem('cc-learner');
  } catch {
    /* private mode */
  }
}
function learnerSwap() {
  const real = me?.asTeacher || me;
  const want = !!real && real.role === 'teacher' && !real.guestUntil && learnerOn();
  if (real) me = want ? (me.asTeacher ? me : { ...real, role: 'student', asTeacher: real }) : real;
  backend.listClasses = want ? backend.learningClasses : teachList;
}
function switchLearner(on) {
  setLearner(on);
  learnerSwap();
  if (location.hash && location.hash !== '#') location.hash = '';
  else render();
}

function render() {
  learnerSwap();
  // came from the smartboard remote's (or 🎱 bingo's) Sign in button: go back there once signed in
  if (me && !me.mustChangePassword && !(me.guestUntil && Date.parse(me.guestUntil) < Date.now())) {
    let next = null;
    try {
      next = sessionStorage.getItem('cc-next');
      sessionStorage.removeItem('cc-next');
    } catch {
      /* private mode */
    }
    if (next === 'remote') {
      location.replace('remote.html');
      return;
    }
    if (/^bingo(#s=\d{1,7}&c=\d{1,3})?$/.test(next || '')) {
      location.replace(next);
      return;
    }
    if (next === 'party') {
      location.replace('party');
      return;
    }
    if (next === 'pokemondex') {
      location.replace('pokemondex');
      return;
    }
  }
  setQuizUser(me?.id); // 🎲 a student's own numbers in questions with variants
  document.querySelectorAll('.tour-shade, .tour-ring, .tour-card').forEach((e) => e.remove());
  if (me && (me.role !== 'student' || school)) applySchoolColor((school || homeOrg)?.color || null);
  cleanup();
  cleanup = () => {};
  let view;
  // a join link (#/join/CODE): remember the code, then sign in or join
  const jm = /^#\/join\/([A-Za-z0-9-]{4,24})$/.exec(location.hash);
  if (jm) {
    rememberJoin(jm[1].toUpperCase());
    history.replaceState(null, '', location.pathname + location.search + (me ? '' : '#/signin'));
  }
  if (!me) {
    // the homepage first; the sign-in box at #/signin or #/signup
    const back = new URLSearchParams(location.search + '&' + location.hash.slice(1));
    const m = back.get('error_description') || back.get('error') ? ['', 'signin'] : /^#\/(signin|signup)$/.exec(location.hash);
    view = m ? authView(m[1] === 'signup' ? 'signup' : 'login') : h('div', {}, landingView({ school, onSignIn: (mode) => (location.hash = mode === 'signup' ? '#/signup' : '#/signin'), onDemo: startDemo }), guideWidget());
  }
  else if (me.guestUntil && Date.parse(me.guestUntil) < Date.now()) {
    // the guest trial is over
    backend.signOut().catch(() => {});
    me = null;
    view = h('div', { class: 'center' }, h('div', { class: 'card auth' }, h('h1', { class: 'auth-hello' }, 'Your trial has ended'), h('p', {}, 'Thanks for trying ClassCode! Guest accounts last 48 hours. Ask the person who gave you the account if you need more time.'), h('a', { class: 'btn primary wide', href: '#/signin' }, 'Back to sign in')));
  }
  else if (me.mustChangePassword) {
    // a teacher set this password: the student chooses their own first
    const pw = passwordBox({ name: 'password', required: true, minlength: 8, autocomplete: 'new-password' });
    const again = passwordBox({ name: 'again', required: true, minlength: 8, autocomplete: 'new-password' });
    const err = h('p', { class: 'error', role: 'alert', hidden: true });
    view = h(
      'div',
      { class: 'center' },
      h(
        'form',
        {
          class: 'card auth',
          onsubmit: async (e) => {
            e.preventDefault();
            const a = pw.querySelector('input').value;
            if (a !== again.querySelector('input').value) return Object.assign(err, { hidden: false, textContent: 'The two passwords are not the same. Try again.' });
            try {
              await backend.chooseOwnPassword(a);
              me.mustChangePassword = false;
              render();
            } catch (x) {
              Object.assign(err, { hidden: false, textContent: x.message });
            }
          },
        },
        h('h1', { class: 'auth-hello' }, 'Choose your own password'),
        h('p', {}, `Hi ${me.displayName.split(' ')[0]}! Your teacher gave you a password to get in. Now make your own secret one (at least 8 letters or numbers) that only you know.`),
        h('label', {}, 'New password', pw),
        h('label', {}, 'Type it again', again),
        err,
        h('button', { class: 'btn primary wide big-go', type: 'submit' }, 'Save my password'),
      ),
    );
  }
  else if (location.hash === '#/my-data') view = myDataView({ backend, page, me });
  else if (location.hash === '#/settings')
    view = settingsView({
      backend,
      page,
      me,
      schoolName: (school || homeOrg)?.name || '',
      onNameChange: () => setTimeout(render, 600),
      onTutorial: () => import('./tour.js').then((t) => ((location.hash = ''), setTimeout(() => t.startTour(`home-${me.id}`, t.TOURS[me.role === 'student' ? 'student' : 'teacher'], { force: true }), 1500))),
    });
  else if (consentNeeded === undefined || consentFor !== me.id) {
    // the privacy notice: once, before anything else (unless the school collects consent itself)
    view = page(h('p', { class: 'muted' }, 'Loading…'));
    (consentCheck ||= checkConsent()
      .catch(() => ((consentNeeded = false), (consentFor = me?.id)))
      .finally(() => (consentCheck = null))).then(() => me && render());
  } else if (consentNeeded) view = consentView({ backend, page, me, onDone: () => { consentNeeded = false; // a hash change renders by itself; render now only when it won't change
    if (location.hash && location.hash !== '#') location.hash = ''; else render(); } });
  else if (me.role === 'student') {
    const pj = takeJoin();
    if (pj)
      backend
        .joinClass(pj)
        .then(() => (location.hash && location.hash !== '#' ? (location.hash = '') : render()))
        .catch((e) => alert(e.message || String(e)));
    // students a teacher added by email join those classes now
    if (!claimedInvites) {
      claimedInvites = true;
      backend
        .claimInvites()
        .then((n) => n && render())
        .catch(() => {});
    }
    const hash = location.hash;
    let m;
    if ((m = /^#\/materials\/([\w-]+)$/.exec(hash))) view = studentMaterials(m[1]);
    else if ((m = /^#\/work\/([\w-]+)$/.exec(hash))) view = studentWork({ backend, page, classId: m[1], workspaceUrl });
    else if ((m = /^#\/progress\/([\w-]+)$/.exec(hash))) view = studentProgress({ backend, page, classId: m[1] });
    else if ((m = /^#\/gallery\/([\w-]+)$/.exec(hash))) view = galleryView({ backend, page, classId: m[1], me });
    else if ((m = /^#\/calendar\/([\w-]+)$/.exec(hash))) view = studentCalendar({ backend, page, classId: m[1] });
    else if (hash === '#/family') view = familyLinksView({ backend, page });
    else if (hash === '#/portfolio') view = portfolioView({ backend, page, me });
    else if (hash === '#/typing') view = typingView({ page });
    else if (hash === '#/calendar') view = calendarView({ backend, page, me });
    else if ((m = /^#\/questions\/([\w-]+)$/.exec(hash))) view = questionBankView({ backend, page, classId: m[1], me });
    else if ((m = /^#\/words\/([\w-]+)$/.exec(hash))) view = wordsView({ backend, page, classId: m[1], me });
    else if ((m = /^#\/flashcards\/([\w-]+)$/.exec(hash))) view = flashcardsView({ backend, page, classId: m[1], me });
    else if (hash === '#/revision') view = revisionView({ backend, page, me });
    else if (hash === '#/puzzles') view = puzzleCalendarView({ backend, page, me });
    else if ((m = /^#\/puzzles\/([\w-]+)$/.exec(hash))) view = puzzleCalendarView({ backend, page, me, classId: m[1] });
    else if ((m = /^#\/exampaper\/([\w-]+)$/.exec(hash))) view = examPaperView({ backend, page, classId: m[1], me });
    else if ((m = /^#\/targets\/([\w-]+)$/.exec(hash))) view = targetsView({ backend, page, classId: m[1], me });
    else if ((m = /^#\/rewards\/([\w-]+)$/.exec(hash))) view = rewardsView({ backend, page, classId: m[1], me });
    else if ((m = /^#\/starter\/([\w-]+)$/.exec(hash))) view = starterView({ backend, page, classId: m[1] });
    else if (hash === '#/compare') view = compareView({ backend, page });
    else if ((m = /^#\/quizgame\/([\w-]+)$/.exec(hash))) view = quizGameView({ backend, page, me, classId: m[1] });
    else if ((m = /^#\/yearbook\/([\w-]+)$/.exec(hash))) view = yearbookView({ backend, page, classId: m[1] });
    else if ((m = /^#\/booking\/([\w-]+)$/.exec(hash))) view = bookingView({ backend, page, classId: m[1], me });
    else if ((m = /^#\/tournament\/([\w-]+)(?:\/([\w-]+))?$/.exec(hash))) view = tournamentView({ backend, page, classId: m[1], tid: m[2] || null, me });
    else if ((m = /^#\/boards\/([\w-]+)(?:\/([\w-]+))?$/.exec(hash))) view = boardsView({ backend, page, classId: m[1], teamId: m[2] || null, me });
    else if ((m = /^#\/labs(?:\/(\w+))?$/.exec(hash))) view = labsView({ backend, page, lab: m[1] });
    else if (hash === '#/whats-new') view = whatsNewView({ page });
    else if (hash === '#/todo') view = todoView({ backend, page, me });
    else if (hash === '#/my-errors') view = errorJournalView({ backend, page });
    else if (hash === '#/review') view = reviewView({ backend, page });
    else if ((m = /^#\/my-skills\/([\w-]+)$/.exec(hash))) view = mySkillsView({ backend, page, classId: m[1] });
    else if ((m = /^#\/stream\/([\w-]+)$/.exec(hash))) view = classStream(m[1]);
    else if ((m = /^#\/journal\/([\w-]+)$/.exec(hash))) view = journalView({ backend, page, classId: m[1] });
    else if ((m = /^#\/kudos\/([\w-]+)$/.exec(hash))) view = kudosView({ backend, page, classId: m[1] });
    else if ((m = /^#\/contest\/([\w-]+)$/.exec(hash))) view = contestView({ backend, page, classId: m[1] });
    else if ((m = /^#\/battle\/([\w-]+)$/.exec(hash))) view = battleView({ backend, page, classId: m[1] });
    else if ((m = /^#\/(escape|bugs)\/([\w-]+)$/.exec(hash))) view = puzzlesView({ backend, page, classId: m[2], kind: m[1], me });
    else if ((m = /^#\/peer\/([\w-]+)$/.exec(hash))) view = studentPeerView({ backend, page, assignmentId: m[1] });
    else if ((m = /^#\/hackathon\/([\w-]+)$/.exec(hash))) view = hackathonView({ backend, page, classId: m[1], me });
    else if ((m = /^#\/docs\/([\w-]+)$/.exec(hash))) view = studentDocuments({ backend, page, classId: m[1] });
    else if ((m = /^#\/sign\/([\w-]+)$/.exec(hash))) view = signView({ backend, page, id: m[1], me });
    else if ((m = /^#\/assignment\/([\w-]+)$/.exec(hash))) view = studentAssignment({ backend, page, id: m[1], workspaceUrl });
    else view = studentHome();
  }
  else if (school && me.role !== 'owner' && (me.orgId || null) !== school.id) view = wrongSchoolView();
  else if (isAdminRole(me) && location.hash === '#/admin') view = adminView();
  else if (me.role === 'owner' && location.hash === '#/orgs') view = orgsView({ backend, page, onTheme: loadTheme });
  else if (isAdminRole(me) && location.hash === '#/setup') view = setupView({ backend, page, me });
  else if (isAdminRole(me) && location.hash === '#/data-protection')
    view = dataProtectionView({ backend, page, me, orgId: me.role === 'owner' ? school?.id || null : me.orgId || null, orgName: (school || homeOrg)?.name || '', docOrgId: (school || homeOrg)?.id || me.orgId || null });
  else if (isAdminRole(me) && location.hash === '#/school')
    view = schoolDashboardView({ backend, page, orgId: me.role === 'owner' ? school?.id || null : me.orgId || null, pickOrg: me.role === 'owner' && !school, orgName: (school || homeOrg)?.name || '' });
  else if (isAdminRole(me) && location.hash === '#/bulk') view = bulkSetupView({ backend, page });
  else if (isAdminRole(me) && location.hash === '#/activity')
    view = activityView({ backend, page, orgId: me.role === 'owner' ? school?.id || null : me.orgId || null, pickOrg: me.role === 'owner' && !school });
  else if (isAdminRole(me) && ['#/new-year', '#/departments', '#/sign-in-activity', '#/storage'].includes(location.hash)) {
    const args = { backend, page, me, isAdmin: true, orgId: me.role === 'owner' ? school?.id || null : me.orgId || null, pickOrg: me.role === 'owner' && !school };
    view = { '#/new-year': newYearView, '#/departments': departmentsView, '#/sign-in-activity': signInActivityView, '#/storage': storageView }[location.hash](args);
  }
  else if (isAdminRole(me) && location.hash === '#/safety')
    view = safetyReportsView({ backend, page, orgId: me.role === 'owner' ? school?.id || null : me.orgId || null, pickOrg: me.role === 'owner' && !school, heading: `Safety reports${(school || homeOrg)?.name ? ` · ${(school || homeOrg).name}` : ''}` });
  else if (isAdminRole(me) && location.hash === '#/stats') view = statsView({ backend, page });
  else if (isAdminRole(me) && /^#\/school-settings(\/[\w-]+)?$/.test(location.hash))
    view = schoolSettingsView({ backend, page, me, onTheme: loadTheme, orgId: me.role === 'owner' ? location.hash.split('/')[2] || school?.id || null : me.orgId });
  else {
    const hash = location.hash;
    let m;
    if ((m = /^#\/class\/([\w-]+)$/.exec(hash))) view = teacherClass(m[1]);
    else if (hash === '#/to-review') view = toReviewView({ backend, page, me });
    else if ((m = /^#\/safety\/([\w-]+)$/.exec(hash))) view = safetyReportsView({ backend, page, classId: m[1] });
    else if ((m = /^#\/journals\/([\w-]+)$/.exec(hash))) view = classJournalsView({ backend, page, classId: m[1] });
    else if ((m = /^#\/doc-edit\/([\w-]+)\/([\w-]+)$/.exec(hash))) view = documentEditor({ backend, page, classId: m[1], id: m[2], me });
    else if ((m = /^#\/doc\/([\w-]+)\/([\w-]+)$/.exec(hash))) view = documentStatus({ backend, page, classId: m[1], docId: m[2] });
    else if ((m = /^#\/gallery\/([\w-]+)$/.exec(hash))) view = galleryView({ backend, page, classId: m[1], me });
    else if ((m = /^#\/lesson-edit\/([\w-]+)\/([\w-]+)$/.exec(hash))) view = lessonEditor({ backend, page, classId: m[1], id: m[2] });
    else if ((m = /^#\/peer-reviews\/([\w-]+)\/([\w-]+)$/.exec(hash))) view = peerReviewsView({ backend, page, classId: m[1], assignmentId: m[2] });
    else if ((m = /^#\/hackathon\/([\w-]+)$/.exec(hash))) view = hackathonView({ backend, page, classId: m[1], me });
    else if ((m = /^#\/watch\/([\w-]+)$/.exec(hash))) view = watchView({ backend, page, classId: m[1], workspaceUrl });
    else if ((m = /^#\/codesearch\/([\w-]+)$/.exec(hash))) view = codeSearchView({ backend, page, classId: m[1], workspaceUrl });
    else if ((m = /^#\/plan\/([\w-]+)$/.exec(hash))) view = termPlanView({ backend, page, classId: m[1] });
    else if ((m = /^#\/battle\/([\w-]+)$/.exec(hash))) view = battleView({ backend, page, classId: m[1] });
    else if ((m = /^#\/(escape|bugs)\/([\w-]+)$/.exec(hash))) view = puzzlesView({ backend, page, classId: m[2], kind: m[1], me });
    else if (hash === '#/rubrics') view = rubricBankView({ backend, page });
    else if ((m = /^#\/gclassroom\/([\w-]+)$/.exec(hash))) view = classroomView({ backend, page, classId: m[1], me });
    else if ((m = /^#\/questions\/([\w-]+)$/.exec(hash))) view = questionBankView({ backend, page, classId: m[1], me });
    else if ((m = /^#\/words\/([\w-]+)$/.exec(hash))) view = wordsView({ backend, page, classId: m[1], me });
    else if ((m = /^#\/flashcards\/([\w-]+)$/.exec(hash))) view = flashcardsView({ backend, page, classId: m[1], me });
    else if (hash === '#/revision') view = revisionView({ backend, page, me });
    else if (hash === '#/puzzles') view = puzzleCalendarView({ backend, page, me });
    else if ((m = /^#\/puzzles\/([\w-]+)$/.exec(hash))) view = puzzleCalendarView({ backend, page, me, classId: m[1] });
    else if ((m = /^#\/exampaper\/([\w-]+)$/.exec(hash))) view = examPaperView({ backend, page, classId: m[1], me });
    else if ((m = /^#\/targets\/([\w-]+)$/.exec(hash))) view = targetsView({ backend, page, classId: m[1], me });
    else if ((m = /^#\/rewards\/([\w-]+)$/.exec(hash))) view = rewardsView({ backend, page, classId: m[1], me });
    else if ((m = /^#\/starter\/([\w-]+)$/.exec(hash))) view = starterView({ backend, page, classId: m[1] });
    else if (hash === '#/compare') view = compareView({ backend, page });
    else if ((m = /^#\/quizgame\/([\w-]+)$/.exec(hash))) view = quizGameView({ backend, page, me, classId: m[1] });
    else if ((m = /^#\/yearbook\/([\w-]+)$/.exec(hash))) view = yearbookView({ backend, page, classId: m[1] });
    else if ((m = /^#\/booking\/([\w-]+)$/.exec(hash))) view = bookingView({ backend, page, classId: m[1], me });
    else if ((m = /^#\/tournament\/([\w-]+)(?:\/([\w-]+))?$/.exec(hash))) view = tournamentView({ backend, page, classId: m[1], tid: m[2] || null, me });
    else if ((m = /^#\/boards\/([\w-]+)(?:\/([\w-]+))?$/.exec(hash))) view = boardsView({ backend, page, classId: m[1], teamId: m[2] || null, me });
    else if ((m = /^#\/labs(?:\/(\w+))?$/.exec(hash))) view = labsView({ backend, page, lab: m[1] });
    else if (hash === '#/whats-new') view = whatsNewView({ page });
    else if ((m = /^#\/milestones\/([\w-]+)\/([\w-]+)$/.exec(hash))) view = stagesView({ backend, page, classId: m[1], assignmentId: m[2] });
    else if ((m = /^#\/second-mark\/([\w-]+)\/([\w-]+)$/.exec(hash))) view = secondMarkView({ backend, page, classId: m[1], assignmentId: m[2], me });
    else if ((m = /^#\/lesson-logs\/([\w-]+)$/.exec(hash))) view = lessonLogsView({ backend, page, classId: m[1] });
    else if (hash === '#/departments') view = departmentsView({ backend, page, me, orgId: me.orgId || null });
    else if ((m = /^#\/replay\/([\w-]+)\/([\w-]+)$/.exec(hash))) view = replayView({ backend, page, classId: m[1], workspaceId: m[2] });
    else if ((m = /^#\/seating\/([\w-]+)$/.exec(hash))) view = seatingView({ backend, page, classId: m[1], workspaceUrl });
    else if ((m = /^#\/similar\/([\w-]+)(?:\/([\w-]+))?$/.exec(hash))) view = similarityView({ backend, page, classId: m[1], assignmentId: m[2] });
    else if ((m = /^#\/certificates\/([\w-]+)$/.exec(hash))) view = certificatesView({ backend, page, classId: m[1], me });
    else if ((m = /^#\/reports\/([\w-]+)$/.exec(hash))) view = reportsView({ backend, page, classId: m[1], me });
    else if ((m = /^#\/printing\/([\w-]+)$/.exec(hash))) view = printingView({ backend, page, classId: m[1], me });
    else if ((m = /^#\/library\/([\w-]+)$/.exec(hash))) view = libraryView({ backend, page, classId: m[1] });
    else if ((m = /^#\/skills\/([\w-]+)$/.exec(hash))) view = skillsView({ backend, page, classId: m[1] });
    else if ((m = /^#\/loans\/([\w-]+)$/.exec(hash))) view = loansView({ backend, page, classId: m[1] });
    else if ((m = /^#\/stream\/([\w-]+)$/.exec(hash))) view = classStream(m[1]);
    else if ((m = /^#\/exercises\/([\w-]+)(?:\?kind=(\w+))?$/.exec(hash))) view = exerciseLibrary({ backend, page, classId: m[1], kind: m[2] });
    else if ((m = /^#\/attendance\/([\w-]+)$/.exec(hash))) view = attendanceView({ backend, page, classId: m[1] });
    else if ((m = /^#\/assignment-edit\/([\w-]+)\/([\w-]+)$/.exec(hash))) view = assignmentEditor({ backend, page, classId: m[1], id: m[2] });
    else if ((m = /^#\/preview\/([\w-]+)$/.exec(hash))) view = studentAssignment({ backend, page, id: m[1], workspaceUrl, preview: true });
    else if ((m = /^#\/stuck\/([\w-]+)\/([\w-]+)$/.exec(hash))) view = insightsView({ backend, page, classId: m[1], assignmentId: m[2] });
    else if ((m = /^#\/grades\/([\w-]+)(?:\?a=([\w-]+))?$/.exec(hash))) {
      const classId = m[1];
      view = gradebookView({ backend, page, classId, focus: m[2], openEmail: () => openEmailDialog({ backend, classId, me }) });
    }
    else if ((m = /^#\/grade\/([\w-]+)\/([\w-]+)\/([\w-]+)$/.exec(hash))) view = gradeView({ backend, page, classId: m[1], assignmentId: m[2], studentId: m[3], workspaceUrl, me });
    else view = teacherHome();
  }
  root.replaceChildren(view);
  applyBrand(root);
  if (themeFor !== undefined && themeFor !== (me?.id || null)) loadTheme();
  else if (themeId) import('./themes.js').then((t) => t.applyTheme(themeId));
  // 🧭 the first time someone signs in, a short tour of their home page
  if (me && (location.hash === '' || location.hash === '#' || location.hash === '#/')) {
    const who = me;
    setTimeout(() => me === who && root.contains(view) && import('./tour.js').then((t) => t.startTour(`home-${who.id}`, t.TOURS[who.role === 'student' ? 'student' : 'teacher'])), 1500);
  }
}

const banner = document.getElementById('demo');
banner.hidden = !demoMode;
// written here, not in index.html, where search engines took it as the site's description
if (demoMode && !tryDemo) banner.append('Demo mode: accounts and files are stored in this browser only. Add your Supabase details to ', h('code', {}, 'config.js'), ' to use it with a class.');
if (tryDemo) {
  banner.replaceChildren(
    "You're trying ClassCode with made-up data. Nothing is saved online. ",
    h('button', { class: 'btn small', onclick: () => backend.signOut().then(() => startDemo(me?.role === 'teacher' ? 'student' : 'teacher')) }, 'Switch to the other view'),
    ' ',
    h('button', { class: 'btn small', onclick: exitTryDemo }, 'Exit demo'),
  );
  banner.classList.add('try-banner');
}
window.addEventListener('hashchange', render);
applyReading();
keepFresh(backend);
const openSearch = installSearch({ backend, getMe: () => me });
// who is signed in: started now, in parallel with the school lookup below
const initP = backend.init().then((u) => ({ u }), (e) => ({ e }));
// opened from a school's own link (classcode.net/<school>)?
const slug = tryDemo ? null : schoolSlug();
if (slug) {
  school = await backend.orgBySlug(slug).catch(() => null);
  if (!school) {
    root.replaceChildren(
      h('div', { class: 'center' }, h('div', { class: 'card auth' }, h('h1', { class: 'brand-title' }, 'ClassCode'), h('h2', {}, 'School not found'), h('p', { class: 'muted' }, `There's no school or CCA at classcode.net/${slug}. Check the link with your teacher.`), h('button', { class: 'btn primary', onclick: leaveSchool }, 'Go to classcode.net'))),
    );
    applyBrand(root);
    throw new Error('stop'); // nothing else to show
  }
  limitToSchool(backend, school);
  document.title = `${school.name} · ClassCode`;
}
try {
  const r = await initP;
  if (r.e) throw r.e;
  me = r.u;
  const d = tryDemo && /^#\/demo-(teacher|student)$/.exec(location.hash);
  if (d) {
    me = await backend.demoSignInAs(d[1]);
    history.replaceState(null, '', location.pathname + location.search);
  }
} catch (e) {
  console.error(e);
}
if (me && !school && me.orgId && me.role !== 'student') homeOrg = await backend.getOrg(me.orgId).catch(() => null);
render();
loadTheme();

// ✨ smooth motion on this page (motion.js)
installMotion();
