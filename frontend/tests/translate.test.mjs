import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTranslator } from '../src/i18n/translate.js';

const fr = createTranslator('fr');
const en = createTranslator('en');

test('French punctuation never starts a line, and user content is left alone', () => {
  assert.equal(
    fr('studentDashboard.welcome', { name: 'Zoé ! Ali' }),
    'Bon retour, Zoé ! Ali\u00a0!',
  );
  assert.equal(
    fr('nav.noResult', { search: 'a : b' }),
    'Aucun quiz ne correspond à «\u00a0a : b\u00a0».',
  );
});

test('points are singular or plural in each language', () => {
  const points = (t, count) => t('leaderboard.points', { points: count, count });
  assert.deepEqual(
    [0, 1, 1.5, 2, -1.5].map((n) => points(fr, n)),
    ['0 pt', '1 pt', '1.5 pt', '2 pts', '-1.5 pt'],
  );
  assert.deepEqual(
    [0, 1, 1.5].map((n) => points(en, n)),
    ['0 pts', '1 pt', '1.5 pts'],
  );
});
