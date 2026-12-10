// 🗃 SQL playground: sample tables, write queries, see results and errors (SQLite, in the browser
// through Python). Each run starts from the sample data. Challenges compare your result with the answer.
import { h } from './assignments.js';
import { panel } from './labs.js';

export const DATASETS = {
  School: {
    setup: `CREATE TABLE Students (StudentID INTEGER PRIMARY KEY, FirstName TEXT, LastName TEXT, Year INTEGER, House TEXT);
INSERT INTO Students VALUES (1,'Ana','Silva',9,'Red'),(2,'Ben','Wong',10,'Blue'),(3,'Chai','Saetang',9,'Green'),(4,'Dao','Nguyen',11,'Red'),(5,'Eve','Smith',10,'Green'),(6,'Fah','Chen',9,'Blue'),(7,'Gus','Brown',11,'Blue'),(8,'Hana','Kato',10,'Red');
CREATE TABLE Results (ResultID INTEGER PRIMARY KEY, StudentID INTEGER REFERENCES Students(StudentID), Subject TEXT, Mark INTEGER);
INSERT INTO Results (StudentID, Subject, Mark) VALUES (1,'Computing',78),(1,'Maths',65),(2,'Computing',91),(2,'Maths',88),(3,'Computing',55),(3,'Maths',72),(4,'Computing',84),(4,'Maths',59),(5,'Computing',67),(5,'Maths',94),(6,'Computing',73),(6,'Maths',81),(7,'Computing',49),(7,'Maths',62),(8,'Computing',88),(8,'Maths',70);`,
    start: 'SELECT FirstName, LastName, Year\nFROM Students\nWHERE House = \'Red\'\nORDER BY LastName;',
    challenges: [
      ['Everyone in Year 9', 'SELECT * FROM Students WHERE Year = 9;'],
      ['First names of students in Blue house, A to Z', "SELECT FirstName FROM Students WHERE House = 'Blue' ORDER BY FirstName;"],
      ['Computing marks of 80 or more (StudentID and Mark), highest first', "SELECT StudentID, Mark FROM Results WHERE Subject = 'Computing' AND Mark >= 80 ORDER BY Mark DESC;"],
      ['How many students are in each house (House and the count)', 'SELECT House, COUNT(*) FROM Students GROUP BY House ORDER BY House;'],
      ['The average Maths mark', "SELECT AVG(Mark) FROM Results WHERE Subject = 'Maths';"],
      ['Each student’s first name with their Computing mark (join), A to Z', "SELECT Students.FirstName, Results.Mark FROM Students JOIN Results ON Students.StudentID = Results.StudentID WHERE Results.Subject = 'Computing' ORDER BY Students.FirstName;"],
    ],
  },
  Library: {
    setup: `CREATE TABLE Books (BookID INTEGER PRIMARY KEY, Title TEXT, Author TEXT, Genre TEXT, Pages INTEGER, Year INTEGER);
INSERT INTO Books VALUES (1,'The Hidden Robot','K. Lee','Sci-fi',320,2019),(2,'Ocean Secrets','M. Diaz','Nature',210,2021),(3,'Code Quest','K. Lee','Adventure',275,2022),(4,'Stars Above','P. Okafor','Sci-fi',410,2017),(5,'Jungle Run','S. Patel','Adventure',190,2020),(6,'Tiny Bugs','M. Diaz','Nature',150,2018),(7,'Mars Base','P. Okafor','Sci-fi',365,2023);
CREATE TABLE Loans (LoanID INTEGER PRIMARY KEY, BookID INTEGER, Borrower TEXT, DueDate TEXT);
INSERT INTO Loans (BookID, Borrower, DueDate) VALUES (1,'Ana','2026-03-01'),(3,'Ben','2026-02-20'),(4,'Ana','2026-03-05'),(7,'Chai','2026-02-28');`,
    start: 'SELECT Title, Author\nFROM Books\nWHERE Genre = \'Sci-fi\';',
    challenges: [
      ['Titles of books with more than 300 pages', 'SELECT Title FROM Books WHERE Pages > 300;'],
      ['Books by K. Lee or M. Diaz (Title, Author)', "SELECT Title, Author FROM Books WHERE Author = 'K. Lee' OR Author = 'M. Diaz';"],
      ['The newest book’s title', 'SELECT Title FROM Books ORDER BY Year DESC LIMIT 1;'],
      ['The titles of books Ana has borrowed', "SELECT Books.Title FROM Books JOIN Loans ON Books.BookID = Loans.BookID WHERE Loans.Borrower = 'Ana';"],
      ['Total pages for each genre (Genre and total), A to Z', 'SELECT Genre, SUM(Pages) FROM Books GROUP BY Genre ORDER BY Genre;'],
    ],
  },
};

async function runSql(setup, sql, check) {
  const py = `import sqlite3, json
con = sqlite3.connect(':memory:')
con.executescript(${JSON.stringify(setup)})
out = []
def run_all(text, keep):
    buf = ''
    last = None
    for line in text.split('\\n'):
        buf += line + '\\n'
        if sqlite3.complete_statement(buf):
            stmt = buf.strip()
            buf = ''
            if not stmt.strip(';').strip():
                continue
            try:
                cur = con.execute(stmt)
                if cur.description:
                    rows = cur.fetchmany(200)
                    last = {'sql': stmt, 'cols': [d[0] for d in cur.description], 'rows': [list(r) for r in rows]}
                else:
                    last = {'sql': stmt, 'changed': cur.rowcount}
            except Exception as e:
                last = {'sql': stmt, 'error': str(e)}
            if keep:
                out.append(last)
            if 'error' in last:
                break
    if buf.strip() and keep:
        out.append({'sql': buf.strip(), 'error': 'incomplete statement: is a ; missing at the end?'})
    return last
run_all(${JSON.stringify(sql)}, True)
ref = None
if ${JSON.stringify(check || '')}:
    ref = run_all(${JSON.stringify(check || '')}, False)
print('@@SQL@@' + json.dumps({'out': out, 'ref': ref}, default=str))
`;
  const { runPython } = await import('./contest.js');
  const r = await runPython(py, '', 20000);
  const at = r.output.lastIndexOf('@@SQL@@');
  if (at < 0) throw new Error(r.status === 124 ? 'It took too long.' : `It could not be run. ${r.output.slice(-300)}`);
  return JSON.parse(r.output.slice(at + 7).trim().split('\n')[0]);
}

const sameRows = (a, b, ordered) => {
  if (!a?.rows || !b?.rows || a.cols.length !== b.cols.length || a.rows.length !== b.rows.length) return false;
  const key = (r) => JSON.stringify(r.map((x) => (typeof x === 'number' ? Math.round(x * 1000) / 1000 : x)));
  const x = a.rows.map(key);
  const y = b.rows.map(key);
  return ordered ? x.every((v, i) => v === y[i]) : JSON.stringify([...x].sort()) === JSON.stringify([...y].sort());
};

export function lab() {
  let ds = 'School';
  let challenge = null;
  const sql = h('textarea', { class: 'code-input', rows: 8, spellcheck: 'false', autocapitalize: 'off', 'aria-label': 'SQL' }, DATASETS[ds].start);
  const out = h('div', {});
  const schema = h('div', { class: 'sql-schema' });
  const chBox = h('div', {});
  const chSel = h('select', { 'aria-label': 'Challenge', onchange: () => setChallenge(chSel.value === '' ? null : Number(chSel.value)) });
  const dsSel = h('select', { 'aria-label': 'Tables', onchange: () => ((ds = dsSel.value), (sql.value = DATASETS[ds].start), setChallenge(null), drawSchema()) }, Object.keys(DATASETS).map((k) => h('option', { value: k }, `🗃 ${k}`)));
  const setChallenge = (i) => {
    challenge = i;
    chSel.replaceChildren(h('option', { value: '' }, 'Free play'), ...DATASETS[ds].challenges.map(([t], j) => h('option', { value: j, selected: j === i }, `🎯 ${j + 1}. ${t}`)));
    chBox.replaceChildren(i == null ? '' : h('div', { class: 'lg-challenge' }, h('b', {}, '🎯 '), DATASETS[ds].challenges[i][0], h('div', { class: 'small muted' }, 'Write a query, then press Run: your last result is checked.')));
  };
  const table = (r) => h('div', { class: 'table-wrap' }, h('table', { class: 'grid-table small' }, h('tr', {}, r.cols.map((c) => h('th', {}, c))), r.rows.map((row) => h('tr', {}, row.map((v) => h('td', {}, v == null ? 'NULL' : String(v)))))), r.rows.length >= 200 ? h('p', { class: 'muted small' }, 'Showing the first 200 rows.') : '');
  const drawSchema = () => {
    const tables = [...DATASETS[ds].setup.matchAll(/CREATE TABLE (\w+) \(([^;]+)\);/g)].map(([, n, cols]) => [n, cols.split(',').map((c) => c.trim().split(' ')[0])]);
    schema.replaceChildren(...tables.map(([n, cols]) => h('div', { class: 'sql-table' }, h('b', {}, n), h('div', { class: 'small mono' }, cols.join(', ')), h('button', { class: 'btn small', type: 'button', onclick: () => ((sql.value = `SELECT * FROM ${n};`), go()) }, 'Show all'))));
  };
  const go = async () => {
    out.replaceChildren(h('p', { class: 'muted' }, 'Running… (the first run takes a few seconds)'));
    try {
      const ref = challenge != null ? DATASETS[ds].challenges[challenge][1] : '';
      const r = await runSql(DATASETS[ds].setup, sql.value, ref);
      if (!r.out.length) return out.replaceChildren(h('p', { class: 'muted' }, 'Type a SQL statement ending with ;'));
      const parts = r.out.map((x) => h('div', { class: 'sql-res' }, h('pre', { class: 'sql-stmt' }, x.sql), x.error ? h('p', { class: 'error' }, `✗ ${x.error}`) : x.cols ? [h('p', { class: 'small muted' }, `${x.rows.length} row${x.rows.length === 1 ? '' : 's'}`), table(x)] : h('p', { class: 'ok-line small' }, `✓ Done (${x.changed} row${x.changed === 1 ? '' : 's'} changed). Each run starts again from the sample data.`)));
      if (r.ref) {
        const mine = [...r.out].reverse().find((x) => x.cols);
        const ok = sameRows(mine, r.ref, /ORDER BY/i.test(ref));
        parts.unshift(h('p', { class: ok ? 'ok-line' : 'error' }, ok ? '✓ Correct! That is the right result.' : `✗ Not quite: the answer has ${r.ref.rows.length} row${r.ref.rows.length === 1 ? '' : 's'} and ${r.ref.cols.length} column${r.ref.cols.length === 1 ? '' : 's'}${/ORDER BY/i.test(ref) ? ', in a set order' : ''}.`));
      }
      out.replaceChildren(...parts);
    } catch (e) {
      out.replaceChildren(h('p', { class: 'error' }, e.message));
    }
  };
  sql.onkeydown = (e) => e.key === 'Enter' && (e.ctrlKey || e.metaKey) && (e.preventDefault(), go());
  setChallenge(null);
  drawSchema();
  return h(
    'div',
    {},
    panel('🗃 SQL playground', h('div', { class: 'row' }, dsSel, chSel), chBox, schema, sql, h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'button', onclick: go, title: 'Ctrl+Enter' }, '▶ Run'), h('span', { class: 'muted small' }, 'End each statement with ;')), out),
    h(
      'details',
      { class: 'card' },
      h('summary', {}, '📖 SQL you need'),
      h(
        'table',
        { class: 'grid-table small mono' },
        [
          ['SELECT Name, Year FROM Students', 'pick columns'],
          ["WHERE House = 'Red' AND Year > 9", 'pick rows'],
          ['ORDER BY LastName ASC / DESC', 'sort'],
          ['COUNT(*), SUM(Mark), AVG(Mark), MIN, MAX', 'totals'],
          ['GROUP BY House', 'one row for each house'],
          ['JOIN Results ON Students.StudentID = Results.StudentID', 'combine tables'],
          ["INSERT INTO Students VALUES (9, 'Ivy', 'Tan', 9, 'Red')", 'add a row'],
          ["UPDATE Students SET House = 'Blue' WHERE StudentID = 1", 'change rows'],
          ['DELETE FROM Results WHERE Mark < 50', 'remove rows'],
          ["LIKE 'A%'", 'starts with A'],
        ].map(([a, b]) => h('tr', {}, h('td', {}, a), h('td', { class: 'muted' }, b))),
      ),
    ),
  );
}
