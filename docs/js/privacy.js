// Data protection (Thailand's PDPA and similar laws):
// - the privacy notice and consent on first sign-in (a parent's or guardian's for students),
// - "My data & privacy": download your data, make a request (correct, delete, object, withdraw consent),
// - the admin's Data protection page: requests, consent records, inactive accounts, the record of
//   processing and a data processing agreement to print, and what to do after a data breach.
// This is a tool to help a school meet its duties, not legal advice.

import { h, when } from './assignments.js';
import { printDocs, titleBlock, signatures, refNo, longDate } from './print.js';

export const CONSENT_VERSION = 1;
const errorBox = () => h('p', { class: 'error', role: 'alert', hidden: true });
const showError = (box, e) => {
  box.textContent = e.message;
  box.hidden = false;
};
export const REQUEST_KINDS = [
  ['access', '📄 Get a copy of my data', 'Your school sends you everything ClassCode keeps about you. (You can also download most of it yourself above.)'],
  ['correct', '✏️ Correct my data', 'Something about you is wrong, for example your name.'],
  ['delete', '🗑 Delete my data', 'Your account and everything in it is deleted. Your school may need to keep marks for a while; they will tell you.'],
  ['object', '✋ Object to how my data is used', 'Tell your school which use you object to and why.'],
  ['withdraw', '↩️ Withdraw my consent', 'You no longer agree to the privacy notice. Your school will tell you what happens next (usually your account is closed).'],
  ['other', '💬 Something else', 'Any other question about your personal data.'],
];
const kindLabel = (k) => REQUEST_KINDS.find(([v]) => v === k)?.[1] || k;
const STATUS = { open: ['Waiting', 'pill wait'], done: ['Done', 'pill ok'], declined: ['Declined', 'pill bad'] };

/** The JSON file with everything kept about the signed-in person. */
async function downloadMyData(backend, me) {
  const data = await backend.myDataExport();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  a.download = `classcode-my-data-${(me.displayName || 'me').replace(/[^\w-]+/g, '_')}-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

// --------------------------------------------------------- consent on sign-in --

/** The privacy notice to agree to before using ClassCode (once, and again when the notice changes). */
export function consentView({ backend, page, me, onDone }) {
  const err = errorBox();
  const student = me.role === 'student';
  const agree = h('input', { type: 'checkbox', required: true });
  const guardianOk = h('input', { type: 'checkbox', required: student });
  const gName = h('input', { placeholder: 'Parent or guardian\'s full name', maxlength: 100, required: student, autocomplete: 'off' });
  const gRel = h('select', { required: student, 'aria-label': 'Relationship to the student' }, ['', 'Mother', 'Father', 'Guardian', 'Other family member', 'I am 20 or older'].map((x) => h('option', { value: x }, x || 'Relationship…')));
  gRel.onchange = () => {
    const adult = gRel.value === 'I am 20 or older';
    gName.required = guardianOk.required = !adult;
    gName.disabled = guardianOk.disabled = adult;
  };
  return page(
    h(
      'form',
      {
        class: 'card consent-card',
        onsubmit: async (ev) => {
          ev.preventDefault();
          err.hidden = true;
          try {
            await backend.giveConsent(CONSENT_VERSION, student && !gName.disabled ? gName.value.trim() : '', student ? gRel.value : '');
            onDone();
          } catch (e) {
            showError(err, e);
          }
        },
      },
      h('h2', {}, '🔐 Your privacy'),
      h('p', {}, `Hi ${me.displayName.split(' ')[0]}! Before you start, please read how ClassCode looks after your personal data.`),
      h(
        'ul',
        { class: 'consent-points' },
        h('li', {}, h('strong', {}, 'What we keep: '), 'your name, email, the code and work you make, your marks and feedback, help requests, poll answers and when you use your workspace.'),
        h('li', {}, h('strong', {}, 'Why: '), 'so you can learn to code in class, and your teachers can teach, help and mark your work. We never sell your data or show you ads.'),
        h('li', {}, h('strong', {}, 'Who sees it: '), 'you, your teachers and your school\'s admins. Classmates only see what you choose to share (for example a published web page).'),
        h('li', {}, h('strong', {}, 'Your rights: '), 'you can download your data, ask for it to be corrected or deleted, object, or withdraw this consent at any time from ', h('strong', {}, 'My data & privacy'), '.'),
      ),
      h('p', {}, h('a', { href: 'privacy.html', target: '_blank', rel: 'noopener' }, 'Read the full privacy notice ↗')),
      h('label', { class: 'check' }, agree, ' I have read the privacy notice and I agree to ClassCode using my personal data as it describes.'),
      student &&
        h(
          'fieldset',
          { class: 'guardian' },
          h('legend', {}, 'Parent or guardian (for students under 20)'),
          h('p', { class: 'muted small' }, "Under Thailand's PDPA, a parent or guardian agrees for students under 20. Show this page to them, or ask your teacher if your school already has their consent."),
          h('div', { class: 'row' }, gRel, gName),
          h('label', { class: 'check' }, guardianOk, ' My parent or guardian has read the privacy notice and agrees.'),
        ),
      err,
      h('div', { class: 'row' }, h('button', { class: 'btn primary' }, 'I agree, continue'), h('a', { class: 'btn', href: 'privacy.html', target: '_blank', rel: 'noopener' }, 'Read the full notice')),
      h('p', { class: 'muted small' }, 'If you do not agree, sign out and talk to your teacher or school.'),
    ),
  );
}

// ------------------------------------------------------- my data & privacy --

export function myDataView({ backend, page, me }) {
  const err = errorBox();
  const consentBox = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  const list = h('div', {}, h('p', { class: 'muted small' }, 'Loading…'));
  const kind = h('select', { 'aria-label': 'What do you want?' }, REQUEST_KINDS.map(([v, l]) => h('option', { value: v }, l)));
  const hint = h('p', { class: 'muted small' });
  const message = h('textarea', { rows: 3, maxlength: 2000, placeholder: 'Tell your school what you need, e.g. "My name should be spelled Somchai".' });
  const sent = h('span', { class: 'muted small', role: 'status' });
  const showHint = () => (hint.textContent = REQUEST_KINDS.find(([v]) => v === kind.value)[2]);
  kind.onchange = showHint;
  showHint();
  const load = async () => {
    const [consent, requests] = await Promise.all([backend.myConsent(), backend.myDataRequests()]);
    consentBox.replaceChildren(
      consent
        ? h('p', {}, `✅ You agreed to the privacy notice on ${when(consent.acceptedAt)}${consent.guardianName ? `, with ${consent.guardianName} (${consent.guardianRelation})` : ''}.`)
        : h('p', { class: 'muted' }, 'You have not agreed to the privacy notice yet (or your school collects consent on paper).'),
    );
    list.replaceChildren(
      ...(requests.length
        ? requests.map((r) =>
            h(
              'div',
              { class: 'data-request' },
              h('div', { class: 'row spread' }, h('strong', {}, kindLabel(r.kind)), h('span', { class: STATUS[r.status][1] }, STATUS[r.status][0])),
              r.message ? h('p', {}, r.message) : '',
              h('p', { class: 'muted small' }, `Sent ${when(r.createdAt)}${r.status !== 'open' ? ` · answered ${when(r.updatedAt)}` : ''}`),
              r.response ? h('p', { class: 'data-answer' }, h('strong', {}, 'School: '), r.response) : '',
            ),
          )
        : [h('p', { class: 'muted small' }, 'No requests yet.')]),
    );
  };
  load().catch((e) => showError(err, e));
  return page(
    h('p', {}, h('a', { href: '#' }, '← Back')),
    h('h2', {}, '🔐 My data & privacy'),
    err,
    h(
      'div',
      { class: 'card' },
      h('h3', {}, '⬇ Download my data'),
      h('p', { class: 'muted' }, 'A file with everything ClassCode keeps about you: your account, classes, code, handed-in work, marks you have been given back, help requests and more.'),
      h('button', { class: 'btn primary', type: 'button', onclick: () => downloadMyData(backend, me).catch((e) => showError(err, e)) }, '⬇ Download my data (.json)'),
    ),
    h(
      'div',
      { class: 'card' },
      h('h3', {}, '✅ My consent'),
      consentBox,
      h(
        'button',
        {
          class: 'btn small',
          type: 'button',
          onclick: async () => {
            const why = prompt('Withdraw your consent? Your school will be told and will contact you about closing your account.\n\nAnything you want to add (optional):', '');
            if (why === null) return;
            try {
              await backend.withdrawConsent(why);
              await load();
            } catch (e) {
              showError(err, e);
            }
          },
        },
        '↩️ Withdraw my consent',
      ),
    ),
    h(
      'form',
      {
        class: 'card',
        onsubmit: async (ev) => {
          ev.preventDefault();
          err.hidden = true;
          try {
            await backend.makeDataRequest(kind.value, message.value);
            message.value = '';
            sent.textContent = 'Sent ✓ Your school will answer here (usually within 30 days, as the law asks).';
            await load();
          } catch (e) {
            showError(err, e);
          }
        },
      },
      h('h3', {}, '📮 Ask your school about your data'),
      h('p', { class: 'muted small' }, "Your school decides what happens to your data (it is the 'data controller'); ClassCode keeps it for them. Requests go to your school's ClassCode admins."),
      h('label', {}, 'What do you want?', kind),
      hint,
      h('label', {}, 'Details', message),
      h('div', { class: 'row' }, h('button', { class: 'btn primary' }, 'Send request'), sent),
    ),
    h('div', { class: 'card' }, h('h3', {}, 'My requests'), list),
    h('p', { class: 'muted small' }, 'Read the ', h('a', { href: 'privacy.html', target: '_blank', rel: 'noopener' }, 'privacy notice'), '. If you are not happy with an answer you can complain to Thailand\'s Personal Data Protection Committee (PDPC, pdpc.or.th).'),
  );
}

// ---------------------------------------------------- admin: data protection --

// Official PDPA papers (ROPA, agreement) on the school letterhead. They fill in
// from School settings (principal, DPO, database region); anything missing is a
// line to fill in by hand. Both are signed by hand and stamped.
let docOrg = {};
const DOC_CSS = `.blank{display:inline-block;min-width:45mm;border-bottom:1px solid var(--ink)}
  .note{color:var(--soft);font-size:8pt;margin-top:6mm}
  .control{width:100%;margin:0 0 4mm;font-size:8.5pt}.control td{border:1px solid var(--line);padding:3px 6px}.control td:nth-child(odd){background:#f3f4f6;color:var(--soft);width:22%}
  .parties td:first-child{width:28%;background:#f9fafb;font-weight:600}
  table.ropa{font-size:8.5pt;table-layout:fixed}.ropa th{background:var(--accent);color:#fff;border-color:var(--accent)}.ropa tr:nth-child(even) td{background:#f9fafb}
  .ropa td:first-child{font-weight:600}
  ol.tight,ul.tight{margin:1mm 0;padding-left:6mm}ol.tight li,ul.tight li{margin:.6mm 0}`;
const fill = (v, w = 45) => (v ? esc(v) : `<span class="blank" style="min-width:${w}mm"></span>`);
const esc = (x) => String(x ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const nextYear = () => new Date(Date.now() + 365 * 86400000);
const control = (ref, be) =>
  `<table class="control"><tr><td>Document no.</td><td><b>${esc(ref)}</b></td><td>Version</td><td>1.0</td></tr>
  <tr><td>Effective from</td><td>${esc(longDate(new Date(), be, { weekday: false }))}</td><td>Next review</td><td>${esc(longDate(nextYear(), be, { weekday: false }))}</td></tr>
  <tr><td>Classification</td><td>Confidential: internal record</td><td>Owner</td><td>Data protection officer</td></tr></table>`;
const printDoc = (title, make) => {
  const be = !!docOrg.print?.beDates;
  const ref = refNo(title.startsWith('Record') ? 'ROPA' : 'DPA');
  try {
    printDocs({ title, org: docOrg, pages: [{ html: make(docOrg, ref, be), ref }], flow: true, confidential: true, note: 'Check the details, sign, stamp and keep it with your PDPA records', css: DOC_CSS });
  } catch (e) {
    alert(e.message);
  }
};

const ROPA_ROWS = [
  ['Account', 'Name, email, role, school or CCA; sign-in records', 'Signing in; knowing who is who', 'Contract; legitimate interest', 'Until the account is deleted'],
  ['Learning work', 'Code and files, earlier versions (up to 60 per file), handed-in work (written answers, drawings, annotated worksheets), quiz answers, automatic check results', 'Teaching; marking', 'Contract; legitimate interest', 'Until deleted by the student, teacher or school'],
  ['Voice and video answers', 'Recordings of a student’s voice or face that they choose to make and hand in (up to 3 minutes, low resolution)', 'Speaking, reading-aloud and performance work; marking', 'Consent (the student records it themselves); legitimate interest', 'Until deleted by the student, teacher or school'],
  ['Guest trial accounts', 'A sign-in word, a name and a password chosen by a school admin; what the guest makes', 'Letting someone try ClassCode', 'Legitimate interest', '48 hours, unless the admin extends it, then deleted'],
  ['Marks and feedback', 'Scores, rubric marks, comments, badges, progress reports, certificates', 'Assessment; reports to students and families', 'Legitimate interest', "As the school's record-keeping rules say"],
  ['Printed documents', 'Register of documents issued with a reference number: kind, title, student name, class, who printed it and when', 'Letting anyone check a document is genuine', 'Legitimate interest', 'While the school keeps the document'],
  ['Class activity', 'Attendance (days, times, minutes active), stream posts, comments and private comments, help requests, polls, exit tickets, journals and goals, peer reviews, lesson progress, flashcard progress, seating plan, pairs, teams', 'Running and improving lessons; helping students', 'Legitimate interest', 'Until the class or account is deleted'],
  ['Tests and support', 'Extra time on timed quizzes; when a workspace was hidden during a test (test mode only); the kind of error a program stopped with (kept one day)', 'Fair tests; special educational needs', 'Legitimate interest; consent for SEN details', 'Until the class is deleted'],
  ['Loans and surveys', 'Equipment lent to students; end-of-term survey answers (shown to teachers without names)', 'Looking after equipment; improving teaching', 'Legitimate interest', 'Until the class is deleted'],
  ['Cover links', 'Student names on a cover-teacher page', 'Registering the class when the teacher is away', 'Legitimate interest', 'At most 48 hours'],
  ['Signed documents', "Signatures (and a guardian's) on agreements and forms", 'Keeping a record of the agreement', 'Consent', 'Until the document or account is deleted'],
  ['Family links, published pages', 'Private family links and when they were opened; web pages a student publishes', 'Sharing progress and work', 'Consent', 'Until turned off, unpublished or deleted'],
  ['Privacy records', 'Consent records, data requests and the answers', 'Showing the school meets the PDPA', 'Legal obligation', 'While the account exists, then as the school decides'],
];

const parties = (o) => {
  const p = o.print || {};
  return `<table class="parties">
  <tr><td>Data controller</td><td>${fill(o.name, 70)}${p.address ? `<br><span style="color:var(--soft)">${esc(p.address)}</span>` : ''}</td></tr>
  <tr><td>Represented by</td><td>${fill(p.principalName, 60)}, ${esc(p.principalTitle || 'Principal')}</td></tr>
  <tr><td>Data protection officer</td><td>${fill(p.dpoName, 60)} · ${fill(p.dpoContact, 45)}</td></tr>
  <tr><td>Data processor</td><td>ClassCode (classcode.net), an online coding classroom</td></tr>
  <tr><td>Hosting</td><td>Supabase (database, sign-in), region: ${fill(p.dbRegion, 40)}; GitHub Pages (website, no personal data)</td></tr></table>`;
};
const sigs = (o, other) => signatures([{ role: `Data controller: ${o.print?.principalTitle || 'Principal'}`, name: o.print?.principalName || '' }, other], { stamp: true });

const ropaHtml = (o, ref, be) => `${titleBlock({ title: 'Record of processing activities', subtitle: 'Personal Data Protection Act B.E. 2562 (2019), section 39', ref, be })}
  ${control(ref, be)}
  <h2>1. Who is responsible</h2>${parties(o)}
  <h2>2. Whose data</h2><p>Students, teachers and school staff who use ClassCode. Students may be under 20 (minors under the PDPA); a parent or guardian gives consent where it is needed.</p>
  <h2>3. What is processed, why, and for how long</h2>
  <table class="ropa"><colgroup><col style="width:15%"><col style="width:31%"><col style="width:20%"><col style="width:15%"><col style="width:19%"></colgroup>
  <thead><tr><th>Data</th><th>What</th><th>Purpose</th><th>Lawful basis</th><th>Kept for</th></tr></thead><tbody>
  ${ROPA_ROWS.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>
  <h2>4. Security measures</h2><ul class="tight"><li>Encrypted connections (HTTPS) and encrypted storage at the host.</li><li>Row-level security: each person reaches only what their role and class allow.</li><li>School admins can download, correct and delete data; old accounts are reviewed on the Data protection page.</li><li>No advertising, tracking cookies or sale of data.</li></ul>
  <h2>5. Transfers outside Thailand</h2><p>The database is hosted in ${fill(o.print?.dbRegion, 40)}, under the provider's data processing terms (PDPA sections 28–29).</p>
  <h2>6. People's rights</h2><p>Students and staff can see, download, correct and ask to delete their data on the <b>My data</b> page; requests are answered on the Data protection page within 30 days.</p>
  ${sigs(o, { role: 'Data protection officer', name: o.print?.dpoName || '' })}
  <p class="note">Prepared with ClassCode. Have it checked by your DPO or a lawyer: it is a starting point, not legal advice.</p>`;

const dpaHtml = (o, ref, be) => `${titleBlock({ title: 'Data processing agreement', subtitle: 'Personal Data Protection Act B.E. 2562 (2019), section 40', ref, be })}
  ${control(ref, be)}
  <h2>1. The parties</h2>${parties(o)}
  <h2>2. What is processed</h2><p>Personal data of students and staff listed in the school's record of processing, only to provide the ClassCode online coding classroom, as the school instructs.</p>
  <h2>3. The processor will</h2><ol class="tight">
  <li>process the data only on the school's documented instructions, and not for its own purposes, advertising or sale;</li>
  <li>keep the data confidential, and make sure anyone with access is bound to confidentiality;</li>
  <li>use appropriate security (encrypted connections, access control, backups) and keep it up to date;</li>
  <li>tell the school within 24 hours of finding a personal data breach, so the school can tell the PDPC within 72 hours where required;</li>
  <li>help the school answer requests from people about their data;</li>
  <li>use only the sub-processors below, and tell the school before changing them;</li>
  <li>at the end of the service, delete or return the school's data, as the school chooses, within ${fill('', 15)} days;</li>
  <li>give the school the information it needs to show it meets the PDPA.</li></ol>
  <h2>4. Sub-processors</h2><table class="ropa"><thead><tr><th>Who</th><th>For</th><th>Where</th></tr></thead><tbody>
  <tr><td>Supabase</td><td>Database, sign-in, live connections</td><td>${fill(o.print?.dbRegion, 40)}</td></tr>
  <tr><td>GitHub Pages</td><td>Hosting the website (no personal data stored)</td><td>Worldwide</td></tr>
  <tr><td>Google (optional)</td><td>Google sign-in; teachers' own Gmail for emails they send</td><td>Worldwide</td></tr></tbody></table>
  <h2>5. Transfers outside Thailand</h2><p>Allowed only with the safeguards the PDPA requires (sections 28–29), such as the providers' data processing terms.</p>
  ${sigs(o, { role: 'Data processor: for ClassCode', name: '' })}
  <p class="note">A template prepared with ClassCode. Have it checked by your DPO or a lawyer before signing: it is not legal advice.</p>`;

const BREACH_STEPS = [
  ['Stop it', 'Contain the problem: reset passwords, remove access, unpublish anything exposed. In Supabase, rotate keys if they leaked.'],
  ['Write it down', 'What happened, when you found out, whose data, what data, how many people. Keep notes of everything you do.'],
  ['Judge the risk', 'Could it harm the people involved (e.g. their contact details, marks or signatures were seen by strangers)?'],
  ['Tell the PDPC within 72 hours', "If there is a risk to people's rights, report to Thailand's Personal Data Protection Committee within 72 hours of finding out (PDPA section 37(4)), unless the breach is unlikely to cause any risk."],
  ['Tell the people affected', 'If the risk is high, tell the students (and their families) and staff without delay, with what happened and what they can do.'],
  ['Fix the cause', 'Change what allowed it to happen, and add the breach to your records.'],
];

export function dataProtectionView({ backend, page, me, orgId, orgName, docOrgId = orgId }) {
  docOrg = { name: orgName || '' };
  if (docOrgId) backend.getOrg(docOrgId).then((o) => (docOrg = o)).catch(() => {});
  const err = errorBox();
  const tabs = [
    ['requests', '📮 Requests'],
    ['consent', '✅ Consent'],
    ['inactive', '🧹 Old accounts'],
    ['docs', '📄 Documents'],
    ['breach', '🚨 Data breach'],
  ];
  const panels = {};
  const btns = {};
  const show = (id) => {
    for (const [t] of tabs) {
      panels[t].hidden = t !== id;
      btns[t].classList.toggle('active', t === id);
    }
  };
  const bar = h('div', { class: 'class-tabs', role: 'tablist' }, tabs.map(([id, l]) => (btns[id] = h('button', { type: 'button', class: 'class-tab', role: 'tab', onclick: () => show(id) }, l))));

  // requests
  const reqList = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  const onlyOpen = h('input', { type: 'checkbox', checked: true });
  const loadRequests = async () => {
    const all = await backend.dataRequests();
    const rows = onlyOpen.checked ? all.filter((r) => r.status === 'open') : all;
    btns.requests.textContent = `📮 Requests${all.some((r) => r.status === 'open') ? ` (${all.filter((r) => r.status === 'open').length})` : ''}`;
    reqList.replaceChildren(
      ...(rows.length
        ? rows.map((r) => {
            const answer = h('textarea', { rows: 2, maxlength: 2000, placeholder: 'Your answer to them (they see it on their My data page)' });
            answer.value = r.response || '';
            const act = async (status) => {
              try {
                await backend.answerDataRequest(r.id, status, answer.value);
                await loadRequests();
              } catch (e) {
                showError(err, e);
              }
            };
            const age = Math.floor((Date.now() - new Date(r.createdAt)) / 86_400_000);
            return h(
              'div',
              { class: 'card data-request' },
              h('div', { class: 'row spread' }, h('strong', {}, `${kindLabel(r.kind)} · ${r.requesterName || 'Deleted account'}`), h('span', { class: STATUS[r.status][1] }, STATUS[r.status][0])),
              r.message ? h('p', {}, r.message) : '',
              h('p', { class: 'muted small' }, `Received ${when(r.createdAt)}${r.status === 'open' ? ` · ${age} day${age === 1 ? '' : 's'} ago${age >= 25 ? ' ⚠️ answer within 30 days' : ''}` : ` · answered ${when(r.updatedAt)}`}`),
              answer,
              h(
                'div',
                { class: 'row' },
                h('button', { class: 'btn small primary', type: 'button', onclick: () => act('done') }, '✓ Done'),
                h('button', { class: 'btn small', type: 'button', onclick: () => act('declined') }, 'Decline (say why)'),
                r.status !== 'open' ? h('button', { class: 'btn small', type: 'button', onclick: () => act('open') }, 'Reopen') : '',
                r.kind === 'delete' && r.userId
                  ? h(
                      'button',
                      {
                        class: 'btn small danger',
                        type: 'button',
                        title: 'Delete the account and all its data now',
                        onclick: async () => {
                          if (!confirm(`Delete ${r.requesterName}'s account and ALL their work, marks and records? This cannot be undone. Download anything you must keep first.`)) return;
                          try {
                            await backend.eraseStudent(r.userId);
                            await backend.answerDataRequest(r.id, 'done', answer.value || 'Your account and data have been deleted.').catch(() => {});
                            await loadRequests();
                          } catch (e) {
                            showError(err, e);
                          }
                        },
                      },
                      '🗑 Erase student now',
                    )
                  : '',
              ),
            );
          })
        : [h('p', { class: 'muted' }, onlyOpen.checked ? 'No open requests. 🎉' : 'No requests yet.')]),
    );
  };
  onlyOpen.onchange = () => loadRequests().catch((e) => showError(err, e));
  panels.requests = h(
    'div',
    {},
    h('p', { class: 'muted' }, "Students and staff ask about their personal data from My data & privacy. Under the PDPA, answer within 30 days. Erasing a student deletes their account, work and marks for good."),
    h('label', { class: 'inline small' }, onlyOpen, ' Only show open requests'),
    reqList,
  );

  // consent
  const consentBody = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  let consentRows = [];
  const csv = () => {
    const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const text = ['Name,Agreed,Version,Parent or guardian,Relationship,Agreed on', ...consentRows.map((r) => [r.name, r.acceptedAt ? 'yes' : 'no', r.version ?? '', r.guardian, r.relation, r.acceptedAt ? new Date(r.acceptedAt).toLocaleString() : ''].map(q).join(','))].join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv' }));
    a.download = 'consent-records.csv';
    a.click();
  };
  const loadConsent = async () => {
    consentRows = await backend.consentStatus(orgId);
    const missing = consentRows.filter((r) => !r.acceptedAt || r.version < CONSENT_VERSION);
    consentBody.replaceChildren(
      h('p', {}, `${consentRows.length - missing.length} of ${consentRows.length} students have agreed to the current privacy notice.`, missing.length ? ` ${missing.length} have not yet: they are asked the next time they sign in.` : ' ✅'),
      h('button', { class: 'btn small', type: 'button', onclick: csv }, '⬇ Download consent records (CSV)'),
      h(
        'table',
        { class: 'consent-table' },
        h('thead', {}, h('tr', {}, h('th', {}, 'Student'), h('th', {}, 'Agreed'), h('th', {}, 'Parent or guardian'), h('th', {}, 'When'))),
        h(
          'tbody',
          {},
          consentRows.map((r) => h('tr', {}, h('td', {}, r.name), h('td', {}, r.acceptedAt && r.version >= CONSENT_VERSION ? '✅' : '—'), h('td', {}, r.guardian ? `${r.guardian} (${r.relation})` : r.relation || ''), h('td', {}, r.acceptedAt ? when(r.acceptedAt) : ''))),
        ),
      ),
    );
  };
  panels.consent = h(
    'div',
    {},
    h('p', { class: 'muted' }, "Everyone agrees to the privacy notice the first time they sign in; students also confirm a parent's or guardian's agreement. If your school collects consent on its own forms, switch off \"Privacy consent on sign-in\" in School settings."),
    consentBody,
  );

  // inactive accounts
  const months = h('select', { 'aria-label': 'Inactive for' }, [6, 12, 18, 24].map((m) => h('option', { value: m }, `${m} months`)));
  months.value = '12';
  const inactiveBody = h('div', {});
  const loadInactive = async () => {
    if (!consentRows.length) consentRows = await backend.consentStatus(orgId);
    const cutoff = new Date(Date.now() - Number(months.value) * 30.5 * 86_400_000).toISOString().slice(0, 10);
    const old = consentRows.filter((r) => !r.lastActive || r.lastActive < cutoff);
    inactiveBody.replaceChildren(
      h('p', {}, old.length ? `${old.length} student account${old.length === 1 ? '' : 's'} not used for ${months.value} months or more (or never):` : 'No old accounts. ✅'),
      ...old.map((r) =>
        h(
          'div',
          { class: 'row spread inactive-row' },
          h('span', {}, h('strong', {}, r.name), ' ', h('span', { class: 'muted small' }, r.lastActive ? `last active ${r.lastActive}` : 'never active')),
          h(
            'button',
            {
              class: 'btn small danger',
              type: 'button',
              onclick: async () => {
                if (!confirm(`Delete ${r.name}'s account and all their work and marks? This cannot be undone.`)) return;
                try {
                  await backend.eraseStudent(r.userId);
                  consentRows = [];
                  await loadInactive();
                } catch (e) {
                  showError(err, e);
                }
              },
            },
            '🗑 Erase',
          ),
        ),
      ),
    );
  };
  months.onchange = () => loadInactive().catch((e) => showError(err, e));
  panels.inactive = h(
    'div',
    {},
    h('p', { class: 'muted' }, "The PDPA says not to keep personal data longer than needed. Review accounts nobody has used for a long time, for example after students leave. Download reports or certificates you must keep first."),
    h('label', { class: 'inline small' }, 'Not used for ', months),
    inactiveBody,
  );

  // documents
  panels.docs = h(
    'div',
    { class: 'doc-cards' },
    h('div', { class: 'card' }, h('h3', {}, '📋 Record of processing (ROPA)'), h('p', { class: 'muted' }, 'The PDPA (section 39) asks the school to keep a record of what personal data it processes and why. Filled in from School settings (principal, DPO and database region): sign, stamp and keep it with your records.'), h('button', { class: 'btn', type: 'button', onclick: () => printDoc('Record of processing', ropaHtml) }, '🖨 Open and print')),
    h('div', { class: 'card' }, h('h3', {}, '🤝 Data processing agreement'), h('p', { class: 'muted' }, 'The agreement between the school (data controller) and whoever runs ClassCode for it (data processor), as PDPA section 40 expects. A template to fill in and sign.'), h('button', { class: 'btn', type: 'button', onclick: () => printDoc('Data processing agreement', dpaHtml) }, '🖨 Open and print')),
    h('div', { class: 'card' }, h('h3', {}, '🔐 Privacy notice'), h('p', { class: 'muted' }, "ClassCode's privacy notice, which everyone agrees to on sign-in. Link to it from your school's own privacy notice."), h('a', { class: 'btn', href: 'privacy.html', target: '_blank', rel: 'noopener' }, 'Open the privacy notice')),
    h('p', { class: 'muted small' }, 'These documents help you meet the PDPA; they are not legal advice. Have them checked by your data protection officer (DPO) or a lawyer.'),
  );

  // breach
  panels.breach = h(
    'div',
    {},
    h('p', { class: 'muted' }, 'If personal data is lost, leaked or seen by someone who should not see it:'),
    h('ol', { class: 'breach-steps' }, BREACH_STEPS.map(([t, d]) => h('li', {}, h('strong', {}, t), h('p', {}, d)))),
    h('p', { class: 'muted small' }, 'The PDPC website (pdpc.or.th) has the current reporting form. Tell whoever runs ClassCode for your school too, so they can help investigate.'),
  );

  for (const [id] of tabs) panels[id].classList.add('class-panel');
  show('requests');
  loadRequests().catch((e) => showError(err, e));
  loadConsent()
    .then(loadInactive)
    .catch((e) => showError(err, e));
  return page(
    h('p', {}, h('a', { href: '#' }, '← All classes')),
    h('h2', {}, '🔐 Data protection (PDPA)'),
    h('p', { class: 'muted' }, `${orgName ? `${orgName} is` : 'Your school is'} the data controller for its students' and staff's personal data. This page helps you look after it: answer requests, keep consent records, remove old accounts, and keep the documents the PDPA asks for.`),
    err,
    bar,
    ...tabs.map(([id]) => panels[id]),
  );
}
