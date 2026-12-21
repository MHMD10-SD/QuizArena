/** When a login must be renewed so that it does not expire under someone using the app. */

const MAX_WINDOW_MS = 10 * 60 * 1000;

/** Renewal happens in the last 10 minutes of a token (or its last half, if it is very short). */
function windowOf(lifetimeMs) {
  return Math.min(MAX_WINDOW_MS, lifetimeMs / 2);
}

/** What is stored for a token response of the API. */
export function sessionFrom(data, now = Date.now()) {
  const lifetime = data.expires_in * 1000;
  return {
    token: data.access_token,
    user: data.user,
    expiresAt: now + lifetime,
    renewWindow: windowOf(lifetime),
  };
}

/**
 * - During a quiz (`held`) the session is always renewed.
 * - Elsewhere, only if the person was active recently: a session left open on an unattended
 *   computer still ends by itself.
 */
export function shouldRenew(session, { now, held, lastActivity }) {
  const renewWindow = session.renewWindow ?? MAX_WINDOW_MS; // sessions stored by older versions
  if (now >= session.expiresAt || now < session.expiresAt - renewWindow) return false;
  return held || now - lastActivity < renewWindow;
}
