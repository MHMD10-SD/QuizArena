import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sessionFrom, shouldRenew } from '../src/utils/session.js';

const MINUTE = 60_000;
const session = sessionFrom({ access_token: 't', user: {}, expires_in: 3600 }, 0);
const at = (minutes, options = {}) =>
  shouldRenew(session, { now: minutes * MINUTE, held: false, lastActivity: 0, ...options });

test('nothing happens before the last ten minutes', () => {
  assert.equal(at(49, { held: true, lastActivity: 49 * MINUTE }), false);
});

test('during a quiz the session is renewed even without any activity', () => {
  assert.equal(at(51, { held: true }), true);
});

test('elsewhere it depends on recent activity', () => {
  assert.equal(at(51, { lastActivity: 45 * MINUTE }), true);
  assert.equal(at(51, { lastActivity: 30 * MINUTE }), false);
  assert.equal(at(58, { lastActivity: 57 * MINUTE }), true); // back just in time
});

test('an expired session is not renewed', () => {
  assert.equal(at(60, { held: true }), false);
});

test('sessions stored by a previous version of the app still work', () => {
  const old = { token: 't', user: {}, expiresAt: 60 * MINUTE };
  assert.equal(shouldRenew(old, { now: 55 * MINUTE, held: true, lastActivity: 0 }), true);
});
