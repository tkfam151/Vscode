// Data protection (Thailand's PDPA and similar laws):
// - the privacy notice and consent on first sign-in (a parent's or guardian's for students),
// - "My data & privacy": download your data, make a request (correct, delete, object, withdraw consent),
// - the admin's Data protection page: requests, consent records, inactive accounts, the record of
//   processing and a data processing agreement to print, and what to do after a data breach.
// This is a tool to help a school meet its duties, not legal advice.

import { h, when } from './assignments.js';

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

const printDoc = (title, body) => {
  const w = window.open('', '_blank');
  if (!w) return alert('Allow pop-ups for this site to print.');
  w.document.write(`<!doctype html><meta charset="utf-8"><title>${title}</title><style>
    body{font:14px/1.6 Inter,system-ui,sans-serif;color:#1c2333;max-width:820px;margin:32px auto;padding:0 24px}
    h1{font-size:24px}h2{font-size:17px;margin-top:26px}table{border-collapse:collapse;width:100%;margin:8px 0}
    td,th{border:1px solid #cfd6e4;padding:6px 8px;text-align:left;vertical-align:top}th{background:#f1f4fa}
    .blank{display:inline-block;min-width:220px;border-bottom:1px solid #1c2333}.note{color:#667089;font-size:12px}
    .sign{display:flex;gap:40px;margin-top:40px}.sign div{flex:1}.sign .line{border-bottom:1px solid #1c2333;height:40px}
    @media print{.tip{display:none}body{margin:0}}</style>
    <p class="tip" style="background:#2563eb;color:#fff;padding:8px 12px;border-radius:6px">Fill in the blanks, then print or save as PDF. <button onclick="print()">Print</button></p>${body}`);
  w.document.close();
};

const ROPA_ROWS = [
  ['Account', 'Name, email, role, school or CCA', 'Signing in; knowing who is who', 'Contract / legitimate interest (running the class)', 'Until the account is deleted'],
  ['Learning work', 'Code and files, earlier versions, handed-in work, quiz answers, automatic check results', 'Teaching coding; marking', 'Contract / legitimate interest; consent (students)', 'Until deleted by the student, teacher or school'],
  ['Marks and feedback', 'Scores, rubric marks, comments, badges, progress reports, certificates', 'Assessment and reports to students and families', 'Legitimate interest of the school', 'As the school\'s record-keeping rules say'],
  ['Class activity', 'Attendance (days and minutes active), help requests, poll answers, peer reviews, lesson progress, seating plan, pairs', 'Running and improving lessons; helping students', 'Legitimate interest; consent (students)', 'Until the class or account is deleted'],
  ['Signed documents', 'Signatures (and a guardian\'s) on documents such as an AI-use agreement', 'Keeping a record of the agreement', 'Consent', 'Until the document or account is deleted'],
  ['Family links', 'Private links a student makes for their family, and when they were opened', 'Letting families see progress', 'Consent', 'Until the student turns the link off'],
  ['Published pages', 'Web pages a student chooses to publish', 'Sharing work', 'Consent', 'Until unpublished or deleted'],
  ['Privacy records', 'Consent records, data requests and answers', 'Showing the school meets its PDPA duties', 'Legal obligation', 'While the account exists, then as the school decides'],
];

const ropaHtml = (org) => `<h1>Record of processing activities (ROPA)</h1>
  <p><strong>Data controller:</strong> ${org || '<span class="blank"></span>'} &nbsp; <strong>Data protection officer / contact:</strong> <span class="blank"></span></p>
  <p><strong>Data processor:</strong> ClassCode (classcode.net), an online coding classroom. Hosting: Supabase (database, sign-in) and GitHub Pages (website). Region of the database: <span class="blank"></span> (see your Supabase project settings).</p>
  <p><strong>People:</strong> students, teachers and school staff. Students may be under 20 (minors under the PDPA).</p>
  <table><tr><th>Data</th><th>What</th><th>Purpose</th><th>Lawful basis (PDPA)</th><th>How long</th></tr>
  ${ROPA_ROWS.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</table>
  <h2>Security</h2><p>Encrypted connections (HTTPS); row-level security so each person only reaches what their role allows; admins can download and delete data; no advertising or tracking cookies; no sale of data.</p>
  <h2>Transfers abroad</h2><p>The database and website may be hosted outside Thailand (for example in Singapore or the USA). Record where, and the safeguards (the providers' data processing terms), here: <span class="blank"></span></p>
  <p class="note">Prepared with ClassCode on ${new Date().toLocaleDateString()}. Check it with your school's DPO or a lawyer: this is a starting point, not legal advice.</p>`;

const dpaHtml = (org) => `<h1>Data processing agreement</h1>
  <p>Between <strong>${org || '<span class="blank"></span>'}</strong> (the <em>school</em>, data controller) and <strong><span class="blank"></span></strong>, who runs ClassCode for the school (the <em>processor</em>).</p>
  <h2>1. What is processed</h2><p>Personal data of students and staff listed in the school's record of processing (ROPA), only to provide the ClassCode online coding classroom, as the school instructs.</p>
  <h2>2. The processor will</h2><ol>
  <li>process the data only on the school's documented instructions, and not for its own purposes, advertising or sale;</li>
  <li>keep the data confidential, and make sure anyone with access is bound to confidentiality;</li>
  <li>use appropriate security (encrypted connections, access control, backups) and keep it up to date;</li>
  <li>tell the school without delay, and within 24 hours of finding out, about any personal data breach, so the school can tell the PDPC within 72 hours where required;</li>
  <li>help the school answer requests from people about their data (copy, correction, deletion, objection, withdrawal of consent);</li>
  <li>use only the sub-processors listed below, and tell the school before changing them;</li>
  <li>at the end of the service, delete or return all the school's data, as the school chooses, within <span class="blank" style="min-width:60px"></span> days;</li>
  <li>give the school the information it needs to show it meets the PDPA.</li></ol>
  <h2>3. Sub-processors</h2><table><tr><th>Who</th><th>For</th><th>Where</th></tr>
  <tr><td>Supabase</td><td>Database, sign-in, live connections</td><td><span class="blank" style="min-width:120px"></span></td></tr>
  <tr><td>GitHub Pages</td><td>Hosting the website (no personal data stored)</td><td>Worldwide CDN</td></tr>
  <tr><td>Google (optional)</td><td>Google sign-in; teachers' own Gmail for emails they send</td><td>Worldwide</td></tr></table>
  <h2>4. Transfers outside Thailand</h2><p>Allowed only with the safeguards the PDPA requires (section 28/29), such as the providers' data processing terms.</p>
  <div class="sign"><div><div class="line"></div>For the school (name, position, date)</div><div><div class="line"></div>For the processor (name, date)</div></div>
  <p class="note">A template prepared with ClassCode. Have it checked by your DPO or a lawyer before signing: this is not legal advice.</p>`;

const BREACH_STEPS = [
  ['Stop it', 'Contain the problem: reset passwords, remove access, unpublish anything exposed. In Supabase, rotate keys if they leaked.'],
  ['Write it down', 'What happened, when you found out, whose data, what data, how many people. Keep notes of everything you do.'],
  ['Judge the risk', 'Could it harm the people involved (e.g. their contact details, marks or signatures were seen by strangers)?'],
  ['Tell the PDPC within 72 hours', "If there is a risk to people's rights, report to Thailand's Personal Data Protection Committee within 72 hours of finding out (PDPA section 37(4)), unless the breach is unlikely to cause any risk."],
  ['Tell the people affected', 'If the risk is high, tell the students (and their families) and staff without delay, with what happened and what they can do.'],
  ['Fix the cause', 'Change what allowed it to happen, and add the breach to your records.'],
];

export function dataProtectionView({ backend, page, me, orgId, orgName }) {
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
    h('div', { class: 'card' }, h('h3', {}, '📋 Record of processing (ROPA)'), h('p', { class: 'muted' }, 'The PDPA (section 39) asks the school to keep a record of what personal data it processes and why. This one is filled in for ClassCode; add your details and keep it with your records.'), h('button', { class: 'btn', type: 'button', onclick: () => printDoc('Record of processing', ropaHtml(orgName)) }, '🖨 Open and print')),
    h('div', { class: 'card' }, h('h3', {}, '🤝 Data processing agreement'), h('p', { class: 'muted' }, 'The agreement between the school (data controller) and whoever runs ClassCode for it (data processor), as PDPA section 40 expects. A template to fill in and sign.'), h('button', { class: 'btn', type: 'button', onclick: () => printDoc('Data processing agreement', dpaHtml(orgName)) }, '🖨 Open and print')),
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
