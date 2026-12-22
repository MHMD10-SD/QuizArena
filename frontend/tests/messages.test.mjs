import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lastReceivedId, mergeMessages, unreadMessages } from '../src/utils/messages.js';

const message = (id, mine = false) => ({ id, mine, content: `m${id}` });

test('new messages are added in order, once each', () => {
  const merged = mergeMessages([message(1), message(4)], [message(4), message(6), message(5)]);
  assert.deepEqual(
    merged.map((m) => m.id),
    [1, 4, 5, 6],
  );
});

test('only messages from the other person count as received', () => {
  assert.equal(lastReceivedId([message(3), message(7), message(9, true)]), 7);
  assert.equal(lastReceivedId([message(9, true)]), 0);
  assert.equal(lastReceivedId([]), 0);
});

test('the unread count is shared until the subscriber leaves', () => {
  const seen = [];
  const leave = unreadMessages.subscribe(() => seen.push(unreadMessages.getSnapshot()));
  unreadMessages.set(3);
  leave();
  unreadMessages.set(0);
  assert.deepEqual(seen, [3]);
});
