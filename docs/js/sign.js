// Documents to sign: teachers send one (from a template such as the AI Usage
// Agreement), students read it and sign with a finger or mouse on any phone,
// iPad or computer, and teachers see who has signed and print signed copies.

import { h, when } from './assignments.js';
import { noteFrame, noteHtml } from './materials.js';
import { TEMPLATES, fillTemplate } from './doc-templates.js';
import { SCHOOL_NAME } from '../config.js';

const errorBox = () => h('p', { class: 'error', role: 'alert', hidden: true });
const showError = (box, e) => {
  box.textContent = e.message;
  box.hidden = false;
};
const toLocalInput = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

// ---------------------------------------------------------- signature pad --

/** A box to sign in with a finger, stylus or mouse. */
export function signaturePad(label = 'Sign here') {
  const canvas = h('canvas', { class: 'sig-canvas', 'aria-label': label });
  const hint = h('span', { class: 'sig-hint' }, `✍️ ${label}`);
  let strokes = []; // [[x, y], ...] in CSS pixels, so the drawing survives a resize
  let drawing = null;
  const ctx = canvas.getContext('2d');
  const fit = () => {
    const r = canvas.getBoundingClientRect();
    if (!r.width) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(r.width * dpr);
    canvas.height = Math.round(r.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    redraw();
  };
  const line = (pts) => {
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#111827';
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    if (pts.length === 1) ctx.lineTo(pts[0][0] + 0.1, pts[0][1] + 0.1);
    ctx.stroke();
  };
  const redraw = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    strokes.forEach(line);
    hint.hidden = strokes.length > 0;
  };
  const at = (ev) => {
    const r = canvas.getBoundingClientRect();
    return [ev.clientX - r.left, ev.clientY - r.top];
  };
  canvas.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    canvas.setPointerCapture(ev.pointerId);
    drawing = [at(ev)];
    strokes.push(drawing);
    redraw();
  });
  canvas.addEventListener('pointermove', (ev) => {
    if (!drawing) return;
    ev.preventDefault();
    for (const e of ev.getCoalescedEvents?.() || [ev]) drawing.push(at(e));
    redraw();
  });
  const end = () => (drawing = null);
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  new ResizeObserver(fit).observe(canvas);

  const clear = h('button', { type: 'button', class: 'btn small', onclick: () => ((strokes = []), redraw()) }, 'Clear');
  const el = h('div', { class: 'sig' }, h('div', { class: 'sig-box' }, canvas, hint, h('span', { class: 'sig-line' })), h('div', { class: 'row' }, clear));
  return {
    el,
    isEmpty: () => strokes.reduce((n, s) => n + s.length, 0) < 4,
    /** The signature as a small PNG (a white-free, trimmed image). */
    toDataURL() {
      const pts = strokes.flat();
      const pad = 6;
      const minX = Math.max(0, Math.min(...pts.map((p) => p[0])) - pad);
      const minY = Math.max(0, Math.min(...pts.map((p) => p[1])) - pad);
      const w = Math.max(...pts.map((p) => p[0])) + pad - minX;
      const hgt = Math.max(...pts.map((p) => p[1])) + pad - minY;
      const scale = Math.min(1.5, 600 / w, 220 / hgt);
      const out = document.createElement('canvas');
      out.width = Math.max(1, Math.round(w * scale));
      out.height = Math.max(1, Math.round(hgt * scale));
      const c = out.getContext('2d');
      c.setTransform(scale, 0, 0, scale, -minX * scale, -minY * scale);
      c.lineWidth = 2.6;
      c.lineCap = 'round';
      c.lineJoin = 'round';
      c.strokeStyle = '#111827';
      for (const s of strokes) {
        c.beginPath();
        s.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
        if (s.length === 1) c.lineTo(s[0][0] + 0.1, s[0][1] + 0.1);
        c.stroke();
      }
      return out.toDataURL('image/png');
    },
  };
}

// ------------------------------------------------------------- printing --

/** Signed copies (one page per student) in a new window, ready to print or save as PDF. */
export function printSigned(doc, sigs, nameOf = () => '') {
  const pages = sigs.map((s) => {
    const body = new DOMParser().parseFromString(noteHtml(s.signedBody), 'text/html').body.innerHTML;
    const block = (title, name, img) =>
      `<div class="sigblock"><div class="lbl">${title}</div><img src="${img}" alt=""><div class="nm">${esc(name)}</div></div>`;
    return `<section>${body}<div class="sigs">${block('Student signature', s.signerName + (nameOf(s.studentId) && nameOf(s.studentId) !== s.signerName ? ` (account: ${nameOf(s.studentId)})` : ''), s.signature)}${
      s.guardianSignature ? block('Parent / guardian signature', s.guardianName, s.guardianSignature) : ''
    }</div><p class="when">Signed electronically in ClassCode on ${esc(new Date(s.signedAt).toLocaleString())}</p></section>`;
  });
  const html = `<!doctype html><meta charset="utf-8"><title>${esc(doc.title)} – signed copies</title><style>
    body{font:14px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif;color:#111827;margin:0}
    section{padding:28px 36px;page-break-after:always;max-width:780px;margin:0 auto}
    h1{font-size:22px}h2{font-size:16px;margin-top:18px}code{background:#f3f4f6;padding:1px 4px;border-radius:3px}
    .sigs{display:flex;gap:40px;flex-wrap:wrap;margin-top:24px}.sigblock{min-width:240px}
    .sigblock img{display:block;max-width:300px;max-height:110px;border-bottom:1px solid #111827;padding-bottom:4px}
    .lbl{font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:#6b7280}.nm{font-weight:600;margin-top:4px}
    .when{color:#6b7280;font-size:12px;margin-top:16px}@media print{.bar{display:none}}
    .bar{position:sticky;top:0;background:#eef4ff;padding:10px 16px;text-align:center;font-weight:600}
  </style><div class="bar">${sigs.length} signed cop${sigs.length === 1 ? 'y' : 'ies'} · use your browser's Print (choose "Save as PDF" to keep a file)</div>${pages.join('')}`;
  const w = window.open(URL.createObjectURL(new Blob([html], { type: 'text/html' })), '_blank');
  if (!w) alert('Allow pop-ups for this site to print signed copies.');
  else setTimeout(() => w.print?.(), 800);
}
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// --------------------------------------------------- teacher: class page card --

export function documentsCard({ backend, classId }) {
  const list = h('ul', { class: 'assign-list' });
  const err = errorBox();
  backend
    .listDocuments(classId)
    .then((docs) =>
      list.replaceChildren(
        ...(docs.length
          ? docs.map((d) =>
              h(
                'li',
                {},
                h('a', { class: 'assign-title', href: `#/doc/${classId}/${d.id}` }, `✍️ ${d.title}`),
                !d.published && h('span', { class: 'pill' }, 'Draft'),
                h('span', { class: `pill ${d.signedCount >= d.studentCount && d.studentCount ? 'on' : 'wait'}` }, `${d.signedCount} / ${d.studentCount} signed`),
                d.dueAt && h('span', { class: 'muted small' }, `by ${when(d.dueAt)}`),
              ),
            )
          : [h('li', { class: 'muted small' }, 'Nothing to sign yet. Start from a template such as the AI Usage Agreement.')]),
      ),
    )
    .catch((e) => showError(err, e));
  return h(
    'div',
    { class: 'card assign-card' },
    h('div', { class: 'row spread' }, h('h3', {}, '✍️ Documents to sign'), h('a', { class: 'btn primary', href: `#/doc-edit/${classId}/new` }, '＋ New document')),
    h('p', { class: 'muted' }, 'Agreements and forms students sign with a finger on their phone or iPad (or a mouse), optionally with a parent or guardian.'),
    err,
    list,
  );
}

// ------------------------------------------------------ teacher: editor --

export function documentEditor({ backend, page, classId, id, me }) {
  const err = errorBox();
  const body = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  const view = page(h('p', {}, h('a', { href: id === 'new' ? `#/class/${classId}` : `#/doc/${classId}/${id}` }, '← Back')), h('h2', {}, id === 'new' ? 'New document to sign' : 'Edit document'), err, body);
  (async () => {
    const roster = await backend.getRoster(classId);
    const d = id === 'new' ? { ...fillTemplate(TEMPLATES[0], { className: roster.class.name, teacherName: roster.class.teacherName || me.displayName, schoolName: SCHOOL_NAME }), published: true } : await backend.getDocument(id);
    const title = h('input', { value: d.title, maxlength: 150, required: true });
    const text = h('textarea', { rows: 18, class: 'doc-text' });
    text.value = d.body;
    const guardian = h('input', { type: 'checkbox', checked: !!d.requireGuardian });
    const due = h('input', { type: 'datetime-local', value: toLocalInput(d.dueAt) });
    const published = h('input', { type: 'checkbox', checked: d.published !== false });
    const preview = h('div', { class: 'mat-preview', hidden: true });
    const tpl =
      id === 'new' &&
      h(
        'div',
        { class: 'tpl-row' },
        h('span', { class: 'small muted' }, 'Start from a template:'),
        ...TEMPLATES.map((t, i) =>
          h(
            'button',
            {
              type: 'button',
              class: 'chip' + (i === 0 ? ' active' : ''),
              onclick: (ev) => {
                if (text.value !== d.body && !confirm('Replace what you have written with this template?')) return;
                const f = fillTemplate(t, { className: roster.class.name, teacherName: roster.class.teacherName || me.displayName, schoolName: SCHOOL_NAME });
                title.value = f.title;
                text.value = d.body = f.body;
                guardian.checked = f.requireGuardian;
                for (const c of ev.target.parentNode.querySelectorAll('.chip')) c.classList.toggle('active', c === ev.target);
                preview.hidden = true;
              },
            },
            t.name,
          ),
        ),
      );
    const saveBtn = h('button', { class: 'btn primary', type: 'submit' }, id === 'new' ? 'Send to the class' : 'Save');
    body.replaceChildren(
      h(
        'form',
        {
          class: 'assign-form',
          onsubmit: async (ev) => {
            ev.preventDefault();
            err.hidden = true;
            saveBtn.disabled = true;
            try {
              const r = await backend.saveDocument(classId, { id: id === 'new' ? undefined : id, title: title.value, body: text.value, requireGuardian: guardian.checked, dueAt: due.value ? new Date(due.value).toISOString() : null, published: published.checked });
              location.hash = `#/doc/${classId}/${r.id}`;
            } catch (e) {
              showError(err, e);
            }
            saveBtn.disabled = false;
          },
        },
        tpl,
        h('label', {}, 'Title', title),
        h('label', {}, 'Text (Markdown: # heading, **bold**, - list)', text),
        h(
          'div',
          { class: 'row' },
          h(
            'button',
            {
              type: 'button',
              class: 'btn small',
              onclick: () => {
                preview.hidden = !preview.hidden;
                if (!preview.hidden) preview.replaceChildren(noteFrame(text.value));
              },
            },
            'Preview',
          ),
        ),
        preview,
        h('label', { class: 'inline' }, guardian, ' A parent or guardian must sign too (they sign on the same device, after the student)'),
        h('div', { class: 'two' }, h('label', {}, 'Sign by (optional)', due)),
        h('label', { class: 'inline' }, published, ' Students can see it (untick to keep it as a draft)'),
        id !== 'new' && h('p', { class: 'muted small' }, 'Changing the text later doesn\'t change what students already signed: each signature keeps the exact text that was signed.'),
        h('div', { class: 'row' }, saveBtn),
      ),
    );
  })().catch((e) => showError(err, e));
  return view;
}

// ---------------------------------------------------- teacher: who signed --

export function documentStatus({ backend, page, classId, docId }) {
  const err = errorBox();
  const title = h('h2', {}, 'Document');
  const tools = h('div', { class: 'row' });
  const table = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));
  const view = page(h('p', {}, h('a', { href: `#/class/${classId}` }, '← Back to the class')), h('div', { class: 'row spread' }, title, tools), err, table);
  const load = async () => {
    const [doc, roster, sigs] = await Promise.all([backend.getDocument(docId), backend.getRoster(classId), backend.documentSignatures(docId)]);
    title.textContent = `✍️ ${doc.title}`;
    const byStudent = new Map(sigs.map((s) => [s.studentId, s]));
    const nameOf = (id) => roster.students.find((x) => x.studentId === id)?.displayName || '';
    const signed = roster.students.filter((s) => byStudent.has(s.studentId));
    tools.replaceChildren(
      h('a', { class: 'btn', href: `#/doc-edit/${classId}/${docId}` }, '✎ Edit'),
      h('button', { class: 'btn', disabled: !signed.length, onclick: () => printSigned(doc, signed.map((s) => byStudent.get(s.studentId)), nameOf) }, '🖨 Print / PDF signed copies'),
      h(
        'button',
        {
          class: 'btn',
          onclick: () => {
            const q = (x) => (/[",\n]/.test(x) ? '"' + x.replace(/"/g, '""') + '"' : x);
            const rows = [['Student', 'Email', 'Signed', 'Name typed', 'Parent/guardian', 'Signed at'].join(',')].concat(
              roster.students.map((s) => {
                const g = byStudent.get(s.studentId);
                return [s.displayName, s.email || '', g ? 'yes' : 'no', g?.signerName || '', g?.guardianName || '', g ? new Date(g.signedAt).toLocaleString() : ''].map((x) => q(String(x))).join(',');
              }),
            );
            const a = h('a', { href: URL.createObjectURL(new Blob(['﻿' + rows.join('\r\n')], { type: 'text/csv' })), download: `${doc.title.replace(/[^\w.-]+/g, '_')}-signatures.csv` });
            document.body.append(a);
            a.click();
            a.remove();
          },
        },
        '⬇ CSV',
      ),
      h(
        'button',
        {
          class: 'btn danger',
          onclick: async () => {
            if (!confirm(`Delete "${doc.title}" and all ${sigs.length} signatures?`)) return;
            await backend.deleteDocument(docId).catch((e) => showError(err, e));
            location.hash = `#/class/${classId}`;
          },
        },
        'Delete',
      ),
    );
    table.replaceChildren(
      h('p', { class: 'muted' }, `${signed.length} of ${roster.students.length} students have signed${doc.requireGuardian ? ' (with a parent or guardian)' : ''}${doc.dueAt ? ` · sign by ${when(doc.dueAt)}` : ''}. Students sign from ✍️ on their dashboard, on any phone, iPad or computer.`),
      h(
        'table',
        {},
        h('thead', {}, h('tr', {}, h('th', {}, 'Student'), h('th', {}, 'Signature'), h('th', {}, 'Signed'), h('th', {}, ''))),
        h(
          'tbody',
          {},
          roster.students.map((st) => {
            const s = byStudent.get(st.studentId);
            return h(
              'tr',
              {},
              h('td', {}, h('strong', {}, st.displayName)),
              h(
                'td',
                {},
                s
                  ? h('div', { class: 'sig-cell' }, h('img', { src: s.signature, alt: `Signature of ${s.signerName}` }), h('span', { class: 'small' }, s.signerName), s.guardianSignature && h('img', { src: s.guardianSignature, alt: 'Guardian signature' }), s.guardianName && h('span', { class: 'small muted' }, `Guardian: ${s.guardianName}`))
                  : h('span', { class: 'pill wait' }, 'Not signed yet'),
              ),
              h('td', { class: 'small' }, s ? new Date(s.signedAt).toLocaleString() : ''),
              h(
                'td',
                { class: 'actions' },
                s && h('button', { class: 'btn small', onclick: () => printSigned(doc, [s], nameOf) }, '🖨'),
                s &&
                  h(
                    'button',
                    {
                      class: 'btn small danger',
                      title: 'Remove this signature so the student signs again',
                      onclick: async () => {
                        if (!confirm(`Remove ${st.displayName}'s signature? They will need to sign again.`)) return;
                        await backend.resetSignature(docId, st.studentId).catch((e) => showError(err, e));
                        load();
                      },
                    },
                    'Reset',
                  ),
              ),
            );
          }),
        ),
      ),
    );
  };
  load().catch((e) => showError(err, e));
  return view;
}

// -------------------------------------------------------------- students --

/** The documents a student has to sign in a class. */
export function studentDocuments({ backend, page, classId }) {
  const err = errorBox();
  const title = h('h2', {}, 'Documents to sign');
  const list = h('div', { class: 'grid' });
  const view = page(h('p', {}, h('a', { href: '#' }, '← My classes')), title, err, list);
  Promise.all([backend.listClasses(), backend.listDocuments(classId)])
    .then(([classes, docs]) => {
      const c = classes.find((x) => x.id === classId);
      if (c) title.textContent = `${c.name} · Documents to sign`;
      list.replaceChildren(
        ...(docs.length
          ? docs.map((d) =>
              h(
                'a',
                { class: 'card link assign-tile', href: `#/sign/${d.id}` },
                h('strong', {}, `✍️ ${d.title}`),
                h('span', { class: `pill ${d.signedAt ? 'on' : 'wait'}` }, d.signedAt ? `Signed ${when(d.signedAt)}` : 'Please sign'),
                d.dueAt && !d.signedAt && h('span', { class: 'muted small' }, `Sign by ${when(d.dueAt)}`),
              ),
            )
          : [h('p', { class: 'muted' }, 'Nothing to sign.')]),
      );
    })
    .catch((e) => showError(err, e));
  return view;
}

/** Read and sign one document. Works on phones and iPads (sign with a finger). */
export function signView({ backend, page, id, me }) {
  const err = errorBox();
  const body = h('div', { class: 'sign-page' }, h('p', { class: 'muted' }, 'Loading…'));
  const back = h('a', { href: '#' }, '← My classes');
  const view = page(h('p', {}, back), err, body);
  const load = async () => {
    const d = await backend.getDocument(id);
    back.href = `#/docs/${d.classId}`;
    back.textContent = '← Documents to sign';
    if (d.mine) {
      body.replaceChildren(
        h('div', { class: 'card result' }, h('strong', {}, `✓ You signed this on ${new Date(d.mine.signedAt).toLocaleString()}.`)),
        h('div', { class: 'card' }, noteFrame(d.mine.signedBody)),
        h('div', { class: 'card sig-done' }, h('div', { class: 'small muted' }, 'Your signature'), h('img', { src: d.mine.signature, alt: 'Your signature' }), h('div', {}, d.mine.signerName), d.mine.guardianSignature && h('div', {}, h('div', { class: 'small muted' }, 'Parent / guardian'), h('img', { src: d.mine.guardianSignature, alt: 'Guardian signature' }), h('div', {}, d.mine.guardianName))),
      );
      return;
    }
    const name = h('input', { value: me.displayName, maxlength: 100, autocomplete: 'name' });
    const agree = h('input', { type: 'checkbox' });
    const pad = signaturePad('Sign here with your finger or mouse');
    const gName = h('input', { maxlength: 100, placeholder: "Parent or guardian's full name" });
    const gPad = d.requireGuardian && signaturePad('Parent or guardian signs here');
    const signBtn = h('button', { class: 'btn primary wide', type: 'submit' }, '✍️ Sign');
    body.replaceChildren(
      ...[
      h('h2', {}, d.title),
      d.dueAt && h('p', { class: 'muted' }, `Please sign by ${when(d.dueAt)}.`),
      h('div', { class: 'card' }, noteFrame(d.body)),
      h(
        'form',
        {
          class: 'card sign-form',
          onsubmit: async (ev) => {
            ev.preventDefault();
            err.hidden = true;
            try {
              if (!agree.checked) throw new Error('Tick the box to say you have read it and agree.');
              if (!name.value.trim()) throw new Error('Type your full name.');
              if (pad.isEmpty()) throw new Error('Sign in the box first.');
              if (gPad && (!gName.value.trim() || gPad.isEmpty())) throw new Error('A parent or guardian needs to type their name and sign too.');
              signBtn.disabled = true;
              await backend.signDocument(id, { name: name.value, signature: pad.toDataURL(), guardianName: gPad ? gName.value : null, guardianSignature: gPad ? gPad.toDataURL() : null });
              await load();
              window.scrollTo(0, 0);
            } catch (e) {
              showError(err, e);
              err.scrollIntoView({ block: 'center' });
              signBtn.disabled = false;
            }
          },
        },
        h('label', { class: 'inline agree' }, agree, ' I have read this and I agree.'),
        h('label', {}, 'Your full name', name),
        pad.el,
        gPad && h('h3', { class: 'guardian-head' }, 'Parent / guardian'),
        gPad && h('label', {}, 'Full name', gName),
        gPad && gPad.el,
        signBtn,
        h('p', { class: 'muted small' }, 'Your signature is saved with the date and the exact text above. Your teacher can see it.'),
      ),
      ].filter(Boolean),
    );
  };
  load().catch((e) => showError(err, e));
  return view;
}
