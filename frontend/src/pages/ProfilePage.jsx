import { useState } from 'react';
import { Link } from 'react-router';
import { attemptApi, quizApi } from '../api/endpoints';
import { Icon } from '../components/Icon';
import { AttemptsTable } from '../components/student/AttemptsTable';
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  ErrorAlert,
  Field,
  PageHeader,
  Segmented,
  StatCard,
} from '../components/ui';
import { useApiData } from '../hooks/useApiData';
import { useAuth } from '../hooks/useAuth';
import { useI18n } from '../hooks/useI18n';
import { formatDate, formatNumber, formatPercent } from '../utils/format';
import { studentFigures } from '../utils/results';
import { inputClass, linkClass } from '../utils/styles';

const ROLE_COLORS = { admin: 'amber', teacher: 'blue', student: 'green' };

function IdentityCard({ user, onEdit }) {
  const { t } = useI18n();
  const signIn = user.google_linked
    ? t(user.has_password ? 'profile.googleAndPassword' : 'profile.googleOnly')
    : null;
  return (
    <Card className="flex flex-wrap items-center gap-5 rounded-2xl p-5 sm:p-6">
      <Avatar name={user.full_name} className="h-20 w-20 text-2xl ring-2 ring-brand-600" />
      <div className="min-w-0 flex-[1_1_260px]">
        <h2 className="flex flex-wrap items-center gap-x-3 gap-y-1 text-2xl leading-8 font-semibold text-ink-900">
          <span className="min-w-0 break-words">{user.full_name}</span>
          <Badge color={ROLE_COLORS[user.role]}>{t(`roles.${user.role}`)}</Badge>
        </h2>
        <p className="mt-1 text-sm break-all text-ink-500">{user.email}</p>
        <p className="mt-0.5 text-xs font-medium text-ink-500">
          {t('profile.memberSince')} {formatDate(user.created_at)}
          {signIn && ` · ${t('profile.signInMethod')} : ${signIn}`}
        </p>
      </div>
      <Button onClick={onEdit}>
        <Icon name="edit" className="h-[18px] w-[18px]" />
        {t('profile.edit')}
      </Button>
    </Card>
  );
}

function StudentOverview() {
  const { t } = useI18n();
  const { data: attempts, error, reload } = useApiData(() => attemptApi.mine());
  if (error) return <ErrorAlert error={error} onRetry={reload} />;
  const figures = studentFigures(attempts ?? []);
  return (
    <>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label={t('studentDashboard.statAverage')}
          value={formatPercent(figures.average)}
        />
        <StatCard label={t('profile.best')} value={formatPercent(figures.best)} />
        <StatCard
          label={t('studentDashboard.statPoints')}
          value={formatNumber(figures.points)}
          hint={t('studentDashboard.statPointsHint')}
        />
        <StatCard
          label={t('studentDashboard.statDone')}
          value={figures.quizzes}
          hint={t('studentDashboard.statDoneHint', { count: figures.finished.length })}
        />
      </div>
      {attempts?.length > 0 && (
        <AttemptsTable
          title={t('studentDashboard.recentTitle')}
          attempts={attempts.slice(0, 5)}
          action={
            <Link to="/student/attempts" className={`text-sm ${linkClass}`}>
              {t('studentDashboard.seeAll')}
            </Link>
          }
        />
      )}
    </>
  );
}

function TeacherOverview() {
  const { t } = useI18n();
  const { data, error, reload } = useApiData(() =>
    Promise.all([quizApi.list(), quizApi.overview()]),
  );
  if (error) return <ErrorAlert error={error} onRetry={reload} />;
  const [quizzes, overview] = data ?? [[], null];
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <StatCard
        label={t('teacherDashboard.statStudents')}
        value={formatNumber(overview?.student_count)}
      />
      <StatCard
        label={t('teacherDashboard.statPublished')}
        value={formatNumber(quizzes.filter((quiz) => quiz.is_published).length)}
      />
      <StatCard
        label={t('teacherDashboard.statGraded')}
        value={formatNumber(overview?.finished_count)}
      />
      <StatCard
        label={t('teacherDashboard.statAverage')}
        value={formatPercent(overview?.average)}
      />
    </div>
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
      <h2 className="leading-6 font-semibold text-ink-900">{t('profile.nameTitle')}</h2>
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
      <h2 className="leading-6 font-semibold text-ink-900">{t('profile.passwordTitle')}</h2>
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
      <h2 className="leading-6 font-semibold text-ink-900">{t('profile.passwordTitle')}</h2>
      <p className="mt-1 text-sm text-ink-500">{t('profile.noPassword')}</p>
    </Card>
  );
}

/** Every role: see the account, change the display name, change the password. */
export function ProfilePage() {
  const { user } = useAuth();
  const { t } = useI18n();
  const [tab, setTab] = useState('profile');
  // Temporary password: it must be replaced before anything else.
  const settings = tab === 'settings' || user.must_change_password;

  return (
    <>
      <PageHeader title={t('profile.title')} subtitle={t('profile.subtitle')} />
      {user.must_change_password ? (
        <div className="mb-6">
          <Alert variant="warning" title={t('profile.mustChangeTitle')}>
            {t('profile.mustChangeBody')}
          </Alert>
        </div>
      ) : (
        <Segmented
          className="mb-6"
          label={t('profile.title')}
          value={tab}
          onChange={setTab}
          items={[
            { id: 'profile', label: t('profile.title') },
            { id: 'settings', label: t('profile.settings') },
          ]}
        />
      )}
      {settings ? (
        <div className="grid items-start gap-6 lg:grid-cols-2">
          {!user.must_change_password && <NameForm user={user} />}
          {user.has_password === false ? <NoPasswordCard /> : <PasswordForm />}
          <p className="text-xs text-ink-500 lg:col-span-2">{t('profile.emailLocked')}</p>
        </div>
      ) : (
        <div className="space-y-6">
          <IdentityCard user={user} onEdit={() => setTab('settings')} />
          {user.role === 'student' && <StudentOverview />}
          {user.role === 'teacher' && <TeacherOverview />}
        </div>
      )}
    </>
  );
}
