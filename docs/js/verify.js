// The public check page for printed documents: verify.html?ref=CERT-2026-XXXXXXXX
// (the QR code on a certificate or report opens this). Anyone can check one
// reference number; it shows the student's name, school, class, document and date.

import { backend } from './backend.js';
import { applyBrand } from './brand.js';
import { longDate } from './print.js';

const $ = (id) => document.getElementById(id);
const KINDS = { certificate: 'Certificate', report: 'Progress report', record: 'Course record', marksheet: 'Mark sheet', register: 'Register', letter: 'Letter', other: 'Document' };

applyBrand();

function row(label, value) {
  const dt = document.createElement('dt');
  dt.textContent = label;
  const dd = document.createElement('dd');
  dd.textContent = value;
  return [dt, dd];
}

async function check(ref) {
  ref = ref.trim().toUpperCase();
  const out = $('result');
  if (!ref) return out.replaceChildren();
  out.textContent = 'Checking…';
  let d = null;
  try {
    d = await backend.verifyDocument(ref);
  } catch {
    out.className = 'verify-result bad';
    out.textContent = "Couldn't check right now. Try again in a minute.";
    return;
  }
  const head = document.createElement('p');
  head.className = 'verify-head';
  if (!d) {
    out.className = 'verify-result bad';
    head.textContent = `✗ No document with Ref. ${ref}`;
    const tip = document.createElement('p');
    tip.className = 'small';
    tip.textContent = 'Check the number for typing mistakes. If it is right, this document was not issued from ClassCode: contact the school.';
    return out.replaceChildren(head, tip);
  }
  out.className = `verify-result ${d.revoked ? 'bad' : 'good'}`;
  head.textContent = d.revoked ? '⚠ This document was withdrawn by the school' : '✓ Genuine document';
  const dl = document.createElement('dl');
  dl.className = 'kv';
  dl.append(
    ...row('Document', d.title.toLowerCase().startsWith((KINDS[d.kind] || '').toLowerCase()) ? d.title : `${KINDS[d.kind] || 'Document'}: ${d.title}`),
    ...(d.studentName ? row('Student', d.studentName) : []),
    ...(d.schoolName ? row('School', d.schoolName) : []),
    ...row('Class', d.className),
    ...row('Issued', longDate(d.issuedAt)),
    ...row('Ref.', d.ref),
    ...(d.revoked ? row('Withdrawn', `${longDate(d.revokedAt)}${d.revokedReason ? `: ${d.revokedReason}` : ''}`) : []),
  );
  out.replaceChildren(head, dl);
}

const start = new URLSearchParams(location.search).get('ref') || '';
$('ref').value = start;
$('form').addEventListener('submit', (e) => {
  e.preventDefault();
  history.replaceState(null, '', `?ref=${encodeURIComponent($('ref').value.trim().toUpperCase())}`);
  check($('ref').value);
});
if (start) check(start);
