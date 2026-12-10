// 🎯 Targets and predicted grades. The teacher picks a grade scale (each grade's lowest %), gives
// each student a target grade and a short note, and sees the predicted grade from the marks so
// far (work marked and returned), with who is on track. Students see their own.
import { h } from './assignments.js';

export const SCALES = {
  'GCSE 9–1': [[9, 90], [8, 80], [7, 70], [6, 60], [5, 50], [4, 40], [3, 30], [2, 20], [1, 10], ['U', 0]],
  'A*–U': [['A*', 90], ['A', 80], ['B', 70], ['C', 60], ['D', 50], ['E', 40], ['U', 0]],
  'IB 7–1': [[7, 85], [6, 72], [5, 60], [4, 48], [3, 36], [2, 24], [1, 0]],
  '4.0 scale': [['4', 80], ['3.5', 75], ['3', 70], ['2.5', 65], ['2', 60], ['1.5', 55], ['1', 50], ['0', 0]],
  'Percent bands': [['A', 80], ['B', 70], ['C', 60], ['D', 50], ['F', 0]],
};
const toScale = (rows) => rows.map(([grade, min]) => ({ grade: String(grade), min }));

/** The grade for a %, from a scale sorted best first. */
export const gradeFor = (scale, pct) => (pct == null ? null : [...scale].sort((a, b) => b.min - a.min).find((g) => pct >= g.min)?.grade ?? null);
/** -1 below the target, 0 on it, 1 above; null if either grade is not on the scale. */
export function compare(scale, predicted, target) {
  const order = [...scale].sort((a, b) => b.min - a.min).map((g) => g.grade.toLowerCase());
  const p = order.indexOf(String(predicted ?? '').toLowerCase());
  const t = order.indexOf(String(target ?? '').trim().toLowerCase());
  if (p < 0 || t < 0) return null;
  return p === t ? 0 : p < t ? 1 : -1;
}
/** % from returned marks: [{score, points}] */
export const percent = (list) => {
  const got = list.reduce((n, x) => n + x.score, 0);
  const max = list.reduce((n, x) => n + x.points, 0);
  return max ? Math.round((got / max) * 1000) / 10 : null;
};
const status = (c) => (c == null ? h('span', { class: 'tg-st muted' }, '–') : c < 0 ? h('span', { class: 'tg-st below' }, '⚠ Below') : c > 0 ? h('span', { class: 'tg-st above' }, '⭐ Above') : h('span', { class: 'tg-st on' }, '✅ On track'));

export function targetsView({ backend, page, classId, me }) {
  const teacher = me.role !== 'student';
  const err = h('p', { class: 'error small', role: 'alert', hidden: true });
  const fail = (e) => ((err.textContent = e?.message || String(e)), (err.hidden = false));
  const body = h('div', {}, h('p', { class: 'muted' }, 'Loading…'));

  const load = async () => {
    const t = await backend.targets(classId);
    if (!teacher) {
      const list = (await backend.listAssignments(classId)).filter((a) => a.mine?.status === 'returned' && a.mine.score != null && a.points > 0).map((a) => ({ score: a.mine.score, points: a.points }));
      const pct = percent(list);
      const row = t.rows[0] || { target: '', note: '' };
      const pred = gradeFor(t.scale, pct);
      const c = compare(t.scale, pred, row.target);
      return body.replaceChildren(
        h('div', { class: 'card tg-me' },
          h('div', { class: 'tg-big' }, h('div', {}, h('small', {}, 'My target'), h('b', {}, row.target || '–')), h('div', {}, h('small', {}, 'Predicted now'), h('b', {}, pred ?? '–')), h('div', {}, h('small', {}, 'Marks so far'), h('b', {}, pct == null ? '–' : `${pct}%`))),
          status(c),
          row.note ? h('p', {}, '💬 ', row.note) : '',
          h('p', { class: 'muted small' }, pct == null ? 'Your prediction appears once marked work is returned to you.' : `From ${list.length} piece${list.length === 1 ? '' : 's'} of marked work. It changes as you hand in more.`),
          t.scale.length && pct != null && c != null && c < 0 ? h('p', { class: 'small' }, `To reach ${row.target} you need about ${t.scale.find((g) => g.grade.toLowerCase() === row.target.trim().toLowerCase())?.min}% overall.`) : '',
        ),
      );
    }
    const gb = await backend.gradebook(classId);
    const pts = new Map(gb.assignments.filter((a) => a.published !== false).map((a) => [a.id, Number(a.points) || 0]));
    let scale = t.scale.length ? t.scale : toScale(SCALES['GCSE 9–1']);
    const rows = t.rows.map((r) => {
      const list = gb.submissions.filter((s) => s.studentId === r.studentId && s.score != null && s.status === 'returned' && pts.get(s.assignmentId) > 0).map((s) => ({ score: Number(s.score), points: pts.get(s.assignmentId) }));
      return { ...r, pct: percent(list), n: list.length };
    });
    const scaleText = h('input', { class: 'mono', 'aria-label': 'Grade scale', title: 'grade:lowest% separated by commas, best first' });
    const showScale = () => (scaleText.value = scale.map((g) => `${g.grade}:${g.min}`).join(', '));
    showScale();
    const preset = h('select', { 'aria-label': 'Scale preset', onchange: () => preset.value && ((scale = toScale(SCALES[preset.value])), showScale(), (preset.value = ''), draw()) }, h('option', { value: '' }, 'Use a scale…'), Object.keys(SCALES).map((k) => h('option', { value: k }, k)));
    scaleText.onchange = () => {
      const s = scaleText.value.split(',').map((x) => x.split(':')).filter((x) => x.length === 2).map(([g, m]) => ({ grade: g.trim(), min: Number(m) }));
      if (s.length && s.every((g) => g.grade && g.min >= 0 && g.min <= 100)) (scale = s.sort((a, b) => b.min - a.min)), draw();
      else fail(new Error('Write the scale as grade:lowest%, e.g. A:80, B:70, C:0'));
    };
    const table = h('tbody', {});
    const summary = h('p', { class: 'small' });
    const draw = () => {
      err.hidden = true;
      let below = 0;
      table.replaceChildren(
        ...rows.map((r) => {
          const pred = gradeFor(scale, r.pct);
          const c = compare(scale, pred, r.target);
          if (c != null && c < 0) below++;
          const ti = h('input', { value: r.target, maxlength: 10, class: 'tg-target', 'aria-label': `Target for ${r.name}`, list: 'tg-grades', oninput: (e) => ((r.target = e.target.value), (r.dirty = true)), onchange: draw });
          const ni = h('input', { value: r.note, maxlength: 200, 'aria-label': `Note for ${r.name}`, placeholder: 'note', oninput: (e) => ((r.note = e.target.value), (r.dirty = true)) });
          return h('tr', {}, h('td', {}, r.name), h('td', { class: 'num' }, r.pct == null ? '–' : `${r.pct}%`, h('span', { class: 'muted small' }, ` (${r.n})`)), h('td', { class: 'num' }, h('b', {}, pred ?? '–')), h('td', {}, ti), h('td', {}, status(c)), h('td', {}, ni));
        }),
      );
      summary.textContent = `${rows.length} students · ${below} below target`;
    };
    draw();
    const saveBtn = h('button', { type: 'button', class: 'btn primary small', onclick: async () => {
      err.hidden = true;
      try {
        await backend.saveTargets(classId, scale, rows.map(({ studentId, target, note }) => ({ studentId, target, note })));
        saveBtn.textContent = '✓ Saved';
        setTimeout(() => (saveBtn.textContent = 'Save'), 1500);
      } catch (e) {
        fail(e);
      }
    } }, 'Save');
    const csv = () => {
      const q = (x) => `"${String(x ?? '').replace(/"/g, '""')}"`;
      const lines = [['Student', 'Marks %', 'Predicted', 'Target', 'Note'].join(','), ...rows.map((r) => [r.name, r.pct ?? '', gradeFor(scale, r.pct) ?? '', r.target, r.note].map(q).join(','))];
      const a = h('a', { href: URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' })), download: 'targets.csv' });
      a.click();
    };
    body.replaceChildren(
      h('div', { class: 'row tg-scale' }, h('span', { class: 'small' }, 'Grade scale'), scaleText, preset),
      h('datalist', { id: 'tg-grades' }, scale.map((g) => h('option', { value: g.grade }))),
      h('div', { class: 'table-wrap' }, h('table', { class: 'grid-table small tg-table' }, h('thead', {}, h('tr', {}, h('th', {}, 'Student'), h('th', {}, 'Marks'), h('th', {}, 'Predicted'), h('th', {}, 'Target'), h('th', {}, ''), h('th', {}, 'Note'))), table)),
      h('div', { class: 'row spread' }, summary, h('span', { class: 'row' }, h('button', { type: 'button', class: 'btn small', onclick: csv }, '⬇ CSV'), saveBtn)),
      h('p', { class: 'muted small' }, 'Predicted = the grade for the % of marks in work marked and returned (the number in brackets). Students see their own target, prediction and note.'),
    );
  };
  load().catch(fail);
  return page(h('p', {}, h('a', { href: teacher ? `#/class/${classId}` : '#/' }, teacher ? '← Back to the class' : '← My classes')), h('h2', {}, teacher ? '🎯 Targets and predicted grades' : '🎯 My target'), err, body);
}
