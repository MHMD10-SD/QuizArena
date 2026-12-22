import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { ApiError } from '../api/client';
import { useAuth } from '../hooks/useAuth';
import { useI18n } from '../hooks/useI18n';
import {
  GOOGLE_CLIENT_ID,
  peekGoogleAnswer,
  startGoogleSignIn,
  takeGoogleAnswer,
} from '../utils/google';
import { inputClass } from '../utils/styles';
import { Button, ErrorAlert, Field, Spinner } from './ui';

/** Official colours, required by Google's branding rules. */
function GoogleLogo() {
  return (
    <svg className="h-[18px] w-[18px]" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

/** An account with this email already exists: its password is asked once, to connect Google. */
function LinkForm({ email, onSubmit, onCancel, error, busy }) {
  const { t } = useI18n();
  const [password, setPassword] = useState('');
  const [missing, setMissing] = useState(false);

  function handleSubmit(event) {
    event.preventDefault();
    setMissing(!password);
    if (password) onSubmit(password);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      <h2 className="text-lg font-bold text-ink-900">{t('google.linkTitle')}</h2>
      <p className="text-sm break-words text-ink-600">{t('google.linkBody', { email })}</p>
      <ErrorAlert error={error} title={t('login.failed')} />
      <Field
        label={t('google.linkPassword')}
        htmlFor="google_password"
        error={missing && t('validation.passwordRequired')}
      >
        <input
          id="google_password"
          type="password"
          autoComplete="current-password"
          className={inputClass}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </Field>
      <Button type="submit" className="w-full" loading={busy}>
        {t('google.linkSubmit')}
      </Button>
      <Button variant="secondary" className="w-full" onClick={onCancel} disabled={busy}>
        {t('common.cancel')}
      </Button>
      <p className="text-center text-sm text-ink-500">{t('login.forgot')}</p>
    </form>
  );
}

const refused = () =>
  new ApiError(401, 'Google sign-in was not completed', 'google_invalid_credential');

/**
 * Google button above the email form (`children`) of the login and sign-up pages. Google sends
 * the person back to /login, which finishes the job and redirects as soon as the user is known.
 * Without a client ID, only the form is shown.
 */
export function GoogleSignIn({ children }) {
  const { loginWithGoogle } = useAuth();
  const { t, lang } = useI18n();
  const location = useLocation();
  const navigate = useNavigate();
  const [link, setLink] = useState(null); // { answer, email } while the password is asked
  // Set from the start when the person is just coming back from Google.
  const [error, setError] = useState(() => (peekGoogleAnswer()?.failed ? refused() : null));
  const [busy, setBusy] = useState(() => Boolean(peekGoogleAnswer()?.credential));

  useEffect(() => {
    const answer = takeGoogleAnswer();
    if (answer?.returnState) navigate('/login', { replace: true, state: answer.returnState });
    if (!answer?.credential) return;
    loginWithGoogle(answer.credential, answer.nonce).catch((err) => {
      setBusy(false);
      if (err.code === 'google_link_required') {
        setLink({ answer, email: err.data.params.email });
      } else {
        setError(err);
      }
    });
  }, [loginWithGoogle, navigate]);

  async function connect(password) {
    setError(null);
    setBusy(true);
    try {
      await loginWithGoogle(link.answer.credential, link.answer.nonce, password);
    } catch (err) {
      setBusy(false);
      setError(err);
      // Google's token lasts one hour. If it has expired meanwhile, start again.
      if (err.code === 'google_invalid_credential') setLink(null);
    }
  }

  if (!GOOGLE_CLIENT_ID) return children;

  if (link)
    return (
      <LinkForm
        email={link.email}
        error={error}
        busy={busy}
        onSubmit={connect}
        onCancel={() => {
          setLink(null);
          setError(null);
        }}
      />
    );

  if (busy)
    return (
      <p className="flex items-center gap-3 py-6 text-ink-600" role="status">
        <Spinner className="h-5 w-5 text-brand-600" />
        {t('google.signingIn')}
      </p>
    );

  return (
    <>
      {error && (
        <div className="mb-4">
          <ErrorAlert error={error} title={t('login.failed')} />
        </div>
      )}
      <Button
        variant="secondary"
        className="w-full"
        onClick={() =>
          startGoogleSignIn({ lang, returnState: location.state }).catch(() => setError(refused()))
        }
      >
        <GoogleLogo />
        {t('google.button')}
      </Button>
      <div className="my-5 flex items-center gap-4 text-sm text-ink-500">
        <span className="h-px flex-1 bg-ink-200" aria-hidden="true" />
        {t('google.or')}
        <span className="h-px flex-1 bg-ink-200" aria-hidden="true" />
      </div>
      {children}
    </>
  );
}
