import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loginState, pathAfterLogin } from '../src/utils/routes.js';

const lina = { id: 5, role: 'student' };
const karim = { id: 4, role: 'student' };
const quiz = '/attempts/9';

test('a session that expired during a quiz brings the same person back to it', () => {
  const state = loginState(quiz, { userId: 5, voluntary: false });
  assert.equal(pathAfterLogin(lina, state), quiz);
});

test('someone else on the same computer starts from their own home page', () => {
  const state = loginState(quiz, { userId: 5, voluntary: false });
  assert.equal(pathAfterLogin(karim, state), '/student');
  assert.equal(pathAfterLogin({ id: 1, role: 'teacher' }, state), '/teacher');
});

test('after choosing to log out, the next login starts from the home page', () => {
  assert.equal(pathAfterLogin(lina, loginState(quiz, { userId: 5, voluntary: true })), '/student');
});

test('a direct link opened without a session works after logging in', () => {
  assert.equal(pathAfterLogin(lina, loginState('/profile', null)), '/profile');
  assert.equal(pathAfterLogin(lina, null), '/student');
});
