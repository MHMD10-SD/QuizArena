import { useState } from 'react';
import { Alert, Badge, Button, Card, ErrorAlert, Field, PageHeader } from '../components/ui';
import { useAuth } from '../hooks/useAuth';
import { useI18n } from '../hooks/useI18n';
import { formatDate } from '../utils/format';
import { inputClass } from '../utils/styles';

const ROLE_COLORS = { admin: 'amber', teacher: 'green', student: 'brand' };

function initials(name) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
}

function AccountCard({ user }) {
  const { t } = useI18n();
  return (
    <Card className="flex flex-col items-center text-center">
      <span
        aria-hidden="true"
        className="flex h-20 w-20 items-center justify-center rounded-full bg-gold-400 font-display text-2xl font-bold text-ink-900"
      >
        {initials(user.full_name)}
      </span>
      <p className="mt-4 font-display text-xl font-bold text-ink-900">{user.full_name}</p>
      <p className="mt-0.5 text-sm break-all text-ink-500">{user.email}</p>
      <div className="mt-3">
        <Badge color={ROLE_COLORS[user.role]}>{t(`roles.${user.role}`)}</Badge>
      </div>
      <dl className="mt-6 w-full border-t border-ink-100 pt-4 text-left text-sm">
        <div className="flex justify-between gap-3">
          <dt className="text-ink-500">{t('profile.memberSince')}</dt>
          <dd className="font-medium text-ink-800">{formatDate(user.created_at)}</dd>
        </div>
        {user.google_linked && (
          <div className="mt-2 flex justify-between gap-3">
            <dt className="text-ink-500">{t('profile.signInMethod')}</dt>
            <dd className="font-medium text-ink-800">
              {t(user.has_password ? 'profile.googleAndPassword' : 'profile.googleOnly')}
            </dd>
          </div>
        )}
      </dl>
      <p className="mt-4 text-xs text-ink-500">{t('profile.emailLocked')}</p>
    </Card>
  );
}

function NameForm({ user }) {
  const { updateProfile } = useAuth();
  const { t } = useI18n();
  const [name, setName] = useState(user.full_name);
  const [error, setError] = useState(null); // i18n key
  const [submitError, setSubmitError] = useState(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  const trimmed = name.trim();
  const unchanged = trimmed === user.full_name;

  async function handleSubmit(event) {
    event.preventDefault();
    setSaved(false);
    setSubmitError(null);
    if (trimmed.length < 2 || trimmed.length > 120) {
      setError('validation.nameLength');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await updateProfile({ full_name: trimmed });
      setName(trimmed);
      setSaved(true);
    } catch (err) {
      setSubmitError(err);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <h2 className="text-lg font-bold text-ink-900">{t('profile.nameTitle')}</h2>
      <p className="mt-1 text-sm text-ink-500">{t('profile.nameSubtitle')}</p>
      <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
        <ErrorAlert error={submitError} title={t('profile.saveFailed')} />
        {saved && <Alert variant="success">{t('profile.nameSaved')}</Alert>}
        <Field label={t('register.fullName')} htmlFor="profile_name" error={error && t(error)}>
          <input
            id="profile_name"
            autoComplete="name"
            className={inputClass}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setSaved(false);
            }}
          />
        </Field>
        <Button type="submit" loading={saving} disabled={unchanged}>
          {t('profile.saveName')}
        </Button>
      </form>
    </Card>
  );
}

const EMPTY_PASSWORDS = { current: '', next: '', confirm: '' };

function PasswordForm() {
  const { user, changePassword } = useAuth();
  const { t } = useI18n();
  const [form, setForm] = useState(EMPTY_PASSWORDS);
  const [errors, setErrors] = useState({}); // i18n keys
  const [submitError, setSubmitError] = useState(null);
  const [changed, setChanged] = useState(false);
  const [saving, setSaving] = useState(false);

  function update(field, value) {
    setForm((previous) => ({ ...previous, [field]: value }));
    setChanged(false);
  }

  function validate() {
    const next = {};
    if (!form.current) next.current = 'profile.currentRequired';
    if (form.next.length < 8) next.next = 'validation.passwordMin';
    else if (new TextEncoder().encode(form.next).length > 72)
      next.next = 'validation.passwordBytes';
    else if (!/[A-Za-zÀ-ÿ]/.test(form.next) || !/\d/.test(form.next))
      next.next = 'validation.passwordMix';
    else if (form.next === form.current) next.next = 'errors.password_unchanged';
    if (form.confirm !== form.next) next.confirm = 'validation.passwordMatch';
    setErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setChanged(false);
    setSubmitError(null);
    if (!validate()) return;
    setSaving(true);
    try {
      await changePassword(form.current, form.next);
      setForm(EMPTY_PASSWORDS);
      setChanged(true);
    } catch (err) {
      setSubmitError(err);
    } finally {
      setSaving(false);
    }
  }

  const error = (field) => errors[field] && t(errors[field]);

  return (
    <Card>
      <h2 className="text-lg font-bold text-ink-900">{t('profile.passwordTitle')}</h2>
      <p className="mt-1 text-sm text-ink-500">{t('profile.passwordSubtitle')}</p>
      <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
        <ErrorAlert error={submitError} title={t('profile.passwordFailed')} />
        {changed && <Alert variant="success">{t('profile.passwordChanged')}</Alert>}
        <Field
          label={t(
            user.must_change_password ? 'profile.temporaryPassword' : 'profile.currentPassword',
          )}
          htmlFor="current_password"
          error={error('current')}
        >
          <input
            id="current_password"
            type="password"
            autoComplete="current-password"
            className={inputClass}
            value={form.current}
            onChange={(e) => update('current', e.target.value)}
          />
        </Field>
        <Field
          label={t('profile.newPassword')}
          htmlFor="new_password"
          error={error('next')}
          hint={t('register.passwordHint')}
        >
          <input
            id="new_password"
            type="password"
            autoComplete="new-password"
            className={inputClass}
            value={form.next}
            onChange={(e) => update('next', e.target.value)}
          />
        </Field>
        <Field
          label={t('profile.confirmPassword')}
          htmlFor="confirm_password"
          error={error('confirm')}
        >
          <input
            id="confirm_password"
            type="password"
            autoComplete="new-password"
            className={inputClass}
            value={form.confirm}
            onChange={(e) => update('confirm', e.target.value)}
          />
        </Field>
        <Button type="submit" loading={saving}>
          {t('profile.changePassword')}
        </Button>
      </form>
    </Card>
  );
}

/** Account created with Google: there is no password to change. */
function NoPasswordCard() {
  const { t } = useI18n();
  return (
    <Card>
      <h2 className="text-lg font-bold text-ink-900">{t('profile.passwordTitle')}</h2>
      <p className="mt-1 text-sm text-ink-500">{t('profile.noPassword')}</p>
    </Card>
  );
}

/** Every role: see the account, change the display name, change the password. */
export function ProfilePage() {
  const { user } = useAuth();
  const { t } = useI18n();

  return (
    <>
      <PageHeader
        eyebrow={t('profile.eyebrow')}
        title={t('profile.title')}
        subtitle={t('profile.subtitle')}
      />
      {user.must_change_password && (
        <div className="mb-6">
          <Alert variant="warning" title={t('profile.mustChangeTitle')}>
            {t('profile.mustChangeBody')}
          </Alert>
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <div>
          <AccountCard user={user} />
        </div>
        <div className="space-y-6">
          {!user.must_change_password && <NameForm user={user} />}
          {user.has_password === false ? <NoPasswordCard /> : <PasswordForm />}
        </div>
      </div>
    </>
  );
}
