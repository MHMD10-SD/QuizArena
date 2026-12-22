/**
 * "Continue with Google" (OpenID Connect). The browser goes to Google's own page and comes back to
 * /login with an identity token signed by Google, which only the server can accept or refuse.
 * No Google script runs in our pages, so the Content-Security-Policy stays strict.
 * https://developers.google.com/identity/openid-connect/openid-connect#authenticationuriparameters
 */

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const STORAGE_KEY = 'quizarena.google';
const RETURN_PATH = '/login'; // registered at Google as an authorized redirect URI

// Public identifier of the app at Google (not a secret). Empty: the button is not shown.
export const GOOGLE_CLIENT_ID = (import.meta.env?.VITE_GOOGLE_CLIENT_ID ?? '').trim();

function base64url(bytes) {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
}

const randomText = () => base64url(crypto.getRandomValues(new Uint8Array(32)));

/**
 * - `state` proves that the answer belongs to a sign-in started in this tab;
 * - `nonce` stays secret: Google only copies its SHA-256 into the token, and the server asks for
 *   the original, so a token stolen on the way is useless.
 */
export async function buildGoogleRequest({ clientId, origin, lang }) {
  const state = randomText();
  const nonce = randomText();
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(nonce));
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: `${origin}${RETURN_PATH}`,
    response_type: 'id_token',
    scope: 'openid email profile',
    state,
    nonce: base64url(new Uint8Array(digest)),
    prompt: 'select_account', // shared computers: never pick the previous student's account
    hl: lang,
  });
  return { url: `${AUTH_URL}?${params}`, state, nonce };
}

/** `returnState`: what the login page needs to bring the person back where they were. */
export async function startGoogleSignIn({ lang, returnState }) {
  const { url, state, nonce } = await buildGoogleRequest({
    clientId: GOOGLE_CLIENT_ID,
    origin: window.location.origin,
    lang,
  });
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ state, nonce, returnState }));
  window.location.assign(url);
}

/** Read Google's answer (URL fragment). Null when the fragment is something else. */
export function readGoogleAnswer(fragment, saved) {
  const params = new URLSearchParams(fragment.replace(/^#/, ''));
  const credential = params.get('id_token');
  const error = params.get('error');
  if (!credential && !error) return null;
  if (!saved?.state || params.get('state') !== saved.state) return { failed: true };
  const returnState = saved.returnState ?? null;
  if (credential) return { credential, nonce: saved.nonce, returnState };
  return { failed: error !== 'access_denied', returnState }; // access_denied: the person cancelled
}

function takeAnswerFromUrl() {
  if (typeof window === 'undefined' || window.location.pathname !== RETURN_PATH) return null;
  let saved = null;
  try {
    saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY));
  } catch {
    // unreadable or unavailable storage: the answer cannot be matched, so it is refused
  }
  const answer = readGoogleAnswer(window.location.hash, saved);
  if (answer) {
    sessionStorage.removeItem(STORAGE_KEY);
    window.history.replaceState(null, '', RETURN_PATH); // keep the token out of the history
  }
  return answer;
}

// Read once, when the app starts and before the router looks at the address.
let pendingAnswer = takeAnswerFromUrl();

export const peekGoogleAnswer = () => pendingAnswer;

/** Google's answer, given only once. */
export function takeGoogleAnswer() {
  const answer = pendingAnswer;
  pendingAnswer = null;
  return answer;
}
