import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import { Button, Card, ErrorAlert, Field } from '../components/ui';
import { useAuth } from '../hooks/useAuth';
import { useI18n } from '../hooks/useI18n';
import { homePathFor } from '../utils/routes';
import { inputClass } from '../utils/styles';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function RegisterPage() {
  const { user, register } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    password: '',
    confirm: '',
  });
  // Errors are stored as translation keys so they follow a language switch.
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  if (user) return <Navigate to={homePathFor(user)} replace />;

  function update(field, value) {
    setForm((previous) => ({ ...previous, [field]: value }));
  }

  function validate() {
    const next = {};
    const name = form.full_name.trim();
    if (name.length < 2 || name.length > 120) next.full_name = 'validation.nameLength';
    if (!EMAIL_RE.test(form.email.trim())) next.email = 'validation.email';
    if (form.password.length < 8) next.password = 'validation.passwordMin';
    else if (new TextEncoder().encode(form.password).length > 72)
      next.password = 'validation.passwordBytes';
    else if (!/[A-Za-zÀ-ÿ]/.test(form.password) || !/\d/.test(form.password))
      next.password = 'validation.passwordMix';
    if (form.confirm !== form.password) next.confirm = 'validation.passwordMatch';
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitError(null);
    if (!validate()) return;
    setSubmitting(true);
    try {
      const created = await register({
        full_name: form.full_name.trim(),
        email: form.email.trim(),
        password: form.password,
      });
      navigate(homePathFor(created), { replace: true });
    } catch (error) {
      setSubmitError(error);
      setSubmitting(false);
    }
  }

  const error = (field) => errors[field] && t(errors[field]);

  return (
    <div className="mx-auto max-w-md">
      <div className="mb-6 text-center">
        <h1 className="text-3xl font-extrabold tracking-tight text-ink-900">
          {t('register.title')}
        </h1>
        <p className="mt-2 text-ink-500">{t('register.tagline')}</p>
      </div>
      <Card className="p-6">
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <ErrorAlert error={submitError} title={t('register.failed')} />

          <p className="rounded-xl bg-brand-50 px-3.5 py-3 text-sm text-ink-700">
            {t('register.studentNote')}
          </p>

          <Field label={t('register.fullName')} htmlFor="full_name" error={error('full_name')}>
            <input
              id="full_name"
              autoComplete="name"
              className={inputClass}
              value={form.full_name}
              onChange={(e) => update('full_name', e.target.value)}
            />
          </Field>
          <Field label={t('register.email')} htmlFor="email" error={error('email')}>
            <input
              id="email"
              type="email"
              autoComplete="email"
              className={inputClass}
              value={form.email}
              onChange={(e) => update('email', e.target.value)}
            />
          </Field>
          <Field
            label={t('register.password')}
            htmlFor="password"
            error={error('password')}
            hint={t('register.passwordHint')}
          >
            <input
              id="password"
              type="password"
              autoComplete="new-password"
              className={inputClass}
              value={form.password}
              onChange={(e) => update('password', e.target.value)}
            />
          </Field>
          <Field label={t('register.confirm')} htmlFor="confirm" error={error('confirm')}>
            <input
              id="confirm"
              type="password"
              autoComplete="new-password"
              className={inputClass}
              value={form.confirm}
              onChange={(e) => update('confirm', e.target.value)}
            />
          </Field>
          <Button type="submit" className="w-full" loading={submitting}>
            {t('register.submit')}
          </Button>
        </form>
        <p className="mt-4 text-center text-sm text-ink-500">
          {t('register.already')}{' '}
          <Link to="/login" className="font-semibold text-brand-600 hover:underline">
            {t('register.login')}
          </Link>
        </p>
      </Card>
    </div>
  );
}
