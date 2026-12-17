import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { Alert, Button, Card, ErrorAlert, Field } from '../components/ui';
import { useAuth } from '../hooks/useAuth';
import { useI18n } from '../hooks/useI18n';
import { homePathFor } from '../utils/routes';
import { inputClass } from '../utils/styles';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function LoginPage() {
  const { user, login, sessionMessage } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  if (user) return <Navigate to={homePathFor(user)} replace />;

  function validate() {
    const next = {};
    if (!EMAIL_RE.test(form.email.trim())) next.email = 'validation.email';
    if (!form.password) next.password = 'validation.passwordRequired';
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitError(null);
    if (!validate()) return;
    setSubmitting(true);
    try {
      const loggedUser = await login(form.email.trim(), form.password);
      const from = location.state?.from;
      navigate(from && from !== '/login' ? from : homePathFor(loggedUser), { replace: true });
    } catch (error) {
      setSubmitError(error);
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-md">
      <div className="mb-6 text-center">
        <h1 className="text-3xl font-extrabold tracking-tight text-ink-900">{t('login.title')}</h1>
        <p className="mt-2 text-ink-500">{t('login.tagline')}</p>
      </div>
      <Card className="p-6">
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {sessionMessage && <Alert variant="warning">{t(sessionMessage)}</Alert>}
          <ErrorAlert error={submitError} title={t('login.failed')} />
          <Field label={t('login.email')} htmlFor="email" error={errors.email && t(errors.email)}>
            <input
              id="email"
              type="email"
              autoComplete="email"
              className={inputClass}
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </Field>
          <Field
            label={t('login.password')}
            htmlFor="password"
            error={errors.password && t(errors.password)}
          >
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              className={inputClass}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
          </Field>
          <Button type="submit" className="w-full" loading={submitting}>
            {t('login.submit')}
          </Button>
        </form>
        <p className="mt-4 text-center text-sm text-ink-500">
          {t('login.noAccount')}{' '}
          <Link to="/register" className="font-semibold text-brand-600 hover:underline">
            {t('login.createAccount')}
          </Link>
        </p>
      </Card>
    </div>
  );
}
