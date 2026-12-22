import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTranslator } from '../src/i18n/translate.js';
import { fileSlug, toCsv } from '../src/utils/csv.js';
import { resultsCsv, resultsFilename } from '../src/utils/resultsExport.js';

const fr = createTranslator('fr');
const en = createTranslator('en');

const attempt = (data) => ({
  student_id: 1,
  student_name: 'Lina',
  status: 'submitted',
  score: 4.5,
  max_score: 6,
  rank: 1,
  correct_count: 2,
  wrong_count: 1,
  unanswered_count: 0,
  // No "Z": read as local time, so the test does not depend on the computer's time zone.
  started_at: '2026-12-21T09:05:07',
  time_taken_seconds: 754,
  ...data,
});

test('separators follow the language, so the file opens in columns', () => {
  const rows = [['Lina', 1.5, -0.5, null]];
  assert.equal(toCsv(rows, 'fr'), 'Lina;1,5;-0,5;');
  assert.equal(toCsv(rows, 'en'), 'Lina,1.5,-0.5,');
});

test('separators, quotes and line breaks inside a text are escaped', () => {
  assert.equal(toCsv([['Ben; "Ali"', 'a\nb', 'x,y']], 'fr'), '"Ben; ""Ali""";"a\nb";x,y');
  assert.equal(toCsv([['x,y']], 'en'), '"x,y"');
});

test('a name cannot run as a spreadsheet formula', () => {
  for (const name of ['=1+1', '+1', '-1', '@SUM(A1)', ' =1', '\t=1'])
    assert.equal(toCsv([[name]], 'fr'), `'${name}`);
  assert.equal(toCsv([['=HYPERLINK("http://x";"y")']], 'fr'), `"'=HYPERLINK(""http://x"";""y"")"`);
});

test('one line per attempt, grouped by student, oldest first', () => {
  const stats = {
    attempts: [
      attempt({ student_id: 2, student_name: 'Zoé', rank: 2, score: 1 }),
      attempt({
        started_at: '2026-12-21T10:00:00',
        status: 'in_progress',
        score: null,
        rank: null,
        time_taken_seconds: null,
      }),
      attempt({}),
    ],
  };
  const lines = resultsCsv(stats, fr).split('\r\n');
  assert.equal(lines.length, 4);
  assert.equal(lines[0].split(';').length, 11);
  assert.equal(
    lines[1],
    `Lina;1;${fr('status.submitted')};4,5;6;75;2;1;0;2026-12-21 09:05:07;00:12:34`,
  );
  assert.equal(lines[2], `Lina;;${fr('status.in_progress')};;6;;;;;2026-12-21 10:00:00;`);
  assert.match(lines[3], /^Zoé;2;.*;16,7;/);
  assert.match(resultsCsv(stats, en).split('\r\n')[1], /^Lina,1,.*,4\.5,6,75,/);
});

test('the file name has no accents, spaces or path characters', () => {
  assert.equal(fileSlug('Révision : les réseaux / n°1'), 'revision-les-reseaux-n-1');
  const day = new Date(2026, 11, 21);
  assert.equal(
    resultsFilename({ quiz_title: 'Python' }, fr, day),
    'resultats-python-2026-12-21.csv',
  );
  assert.equal(resultsFilename({ quiz_title: 'شبكات' }, en, day), 'results-2026-12-21.csv');
});
