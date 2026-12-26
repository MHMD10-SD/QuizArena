import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { buildGoogleRequest, readGoogleAnswer } from '../src/utils/google.js';

const site = { clientId: 'id.apps.googleusercontent.com', origin: 'https://quiz.example' };
const saved = { state: 'st', nonce: 'secret', returnState: { from: '/attempts/9', userId: 5 } };

test('the request sent to Google is complete and never reveals the nonce', async () => {
  const { url, state, nonce } = await buildGoogleRequest({ ...site, lang: 'fr' });
  const { origin, pathname, searchParams } = new URL(url);
  assert.equal(origin + pathname, 'https://accounts.google.com/o/oauth2/v2/auth');
  assert.deepEqual(Object.fromEntries(searchParams), {
    client_id: site.clientId,
    redirect_uri: 'https://quiz.example/login',
    response_type: 'id_token',
    scope: 'openid email profile',
    state,
    nonce: createHash('sha256').update(nonce).digest('base64url'),
    prompt: 'select_account',
    hl: 'fr',
  });
  assert.match(nonce, /^[\w-]{43}$/);
  assert.ok(!url.includes(nonce));
});

test('every sign-in uses new random values', async () => {
  const first = await buildGoogleRequest({ ...site, lang: 'en' });
  const second = await buildGoogleRequest({ ...site, lang: 'en' });
  assert.notEqual(first.state, second.state);
  assert.notEqual(first.nonce, second.nonce);
});

test('the answer to our own request gives the token and the page to come back to', () => {
  assert.deepEqual(readGoogleAnswer('#state=st&id_token=a.b.c&authuser=0', saved), {
    credential: 'a.b.c',
    nonce: 'secret',
    returnState: saved.returnState,
  });
});

test('an answer that this tab did not ask for is refused', () => {
  assert.deepEqual(readGoogleAnswer('#state=other&id_token=a.b.c', saved), { failed: true });
  assert.deepEqual(readGoogleAnswer('#id_token=a.b.c', saved), { failed: true });
  assert.deepEqual(readGoogleAnswer('#state=st&id_token=a.b.c', null), { failed: true });
  assert.deepEqual(readGoogleAnswer('#state=null&id_token=a.b.c', {}), { failed: true });
});

test('cancelling at Google is not an error, a failure is', () => {
  const { returnState } = saved;
  const answer = (error) => readGoogleAnswer(`#error=${error}&state=st`, saved);
  assert.deepEqual(answer('access_denied'), { failed: false, returnState });
  assert.deepEqual(answer('server_error'), { failed: true, returnState });
});

test('an ordinary address is left alone', () => {
  assert.equal(readGoogleAnswer('', saved), null);
  assert.equal(readGoogleAnswer('#main', saved), null);
});
