/** Add the messages just received or sent, without duplicates, oldest first. */
export function mergeMessages(current, incoming) {
  const byId = new Map(current.map((message) => [message.id, message]));
  for (const message of incoming) byId.set(message.id, message);
  return [...byId.values()].sort((a, b) => a.id - b.id);
}

/** Id of the last message written by the other person (0 when there is none). */
export function lastReceivedId(messages) {
  return messages.reduce((last, m) => (m.mine ? last : Math.max(last, m.id)), 0);
}

// Number of unread messages, shared by the menu and the messages page.
let unread = 0;
const listeners = new Set();

export const unreadMessages = {
  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  getSnapshot: () => unread,
  set(count) {
    unread = count;
    listeners.forEach((listener) => listener());
  },
};
