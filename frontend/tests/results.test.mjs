import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ratioOf, searchQuizzes, studentFigures } from '../src/utils/results.js';

const attempt = (quiz_id, score, status = 'submitted') => ({
  quiz_id,
  score,
  max_score: 10,
  status,
});

test('a negative score counts as 0 %', () => {
  assert.equal(ratioOf(attempt(1, -2)), 0);
  assert.equal(ratioOf({ score: 0, max_score: 0 }), 0);
});

test('figures use every finished attempt, and points only the best one of each quiz', () => {
  const figures = studentFigures([
    attempt(1, null, 'in_progress'),
    attempt(1, 8),
    attempt(1, 6),
    attempt(2, 4, 'expired'),
  ]);
  assert.equal(figures.finished.length, 3);
  assert.equal(figures.quizzes, 2);
  assert.ok(Math.abs(figures.average - 0.6) < 1e-9);
  assert.equal(figures.best, 0.8);
  assert.equal(figures.points, 12);
});

test('a student without results has no average', () => {
  const { average, best, points } = studentFigures([]);
  assert.deepEqual({ average, best, points }, { average: null, best: null, points: 0 });
});

test('the search ignores case and accents, and wants every word', () => {
  const quizzes = [
    { title: 'Réseaux informatiques', description: 'TCP', owner_name: 'Mme Haddad' },
    { title: 'Python', description: 'Les bases', owner_name: 'Mme Haddad' },
  ];
  const titles = (search) => searchQuizzes(quizzes, search).map((quiz) => quiz.title);
  assert.deepEqual(titles('RESEAUX'), ['Réseaux informatiques']);
  assert.deepEqual(titles('haddad bases'), ['Python']);
  assert.deepEqual(titles('  '), ['Réseaux informatiques', 'Python']);
  assert.deepEqual(titles('chimie'), []);
});
