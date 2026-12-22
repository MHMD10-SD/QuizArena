import { useEffect, useState } from 'react';
import { adminApi } from '../../api/endpoints';
import {
  Alert,
  Badge,
  Button,
  EmptyState,
  ErrorAlert,
  LoadingBlock,
  PageHeader,
  StatCard,
} from '../../components/ui';
import { useApiData } from '../../hooks/useApiData';
import { useAuth } from '../../hooks/useAuth';
import { useI18n } from '../../hooks/useI18n';
import { formatDate } from '../../utils/format';
import { inputClass } from '../../utils/styles';

const FILTERS = ['', 'student', 'teacher', 'admin'];
const ROLE_COLORS = { student: 'blue', teacher: 'green', admin: 'amber' };

function AuditFeed({ refreshKey }) {
  const { t } = useI18n();
  const { data: events, error, reload } = useApiData(() => adminApi.audit(30), [refreshKey]);

  function describe(event) {
    const actor = event.actor_name ?? t('admin.deletedUser');
    if (event.action === 'role_changed') {
      return t('admin.auditRoleChanged', {
        actor,
        target: event.target_name ?? t('admin.deletedUser'),
        from: t(`roles.${event.details.from}`),
        to: t(`roles.${event.details.to}`),
      });
    }
    if (event.action === 'quiz_deleted') {
      return t('admin.auditQuizDeleted', {
        actor,
        title: event.details.title,
        count: event.details.attempts ?? 0,
      });
    }
    if (event.action === 'password_changed') {
      return t('admin.auditPasswordChanged', { actor });
    }
    if (event.action === 'google_linked') {
      return t('admin.auditGoogleLinked', { actor });
    }
    if (event.action === 'password_reset') {
      return t('admin.auditPasswordReset', {
        actor,
        target: event.target_name ?? t('admin.deletedUser'),
      });
    }
    return t('admin.auditOther', { actor, action: event.action });
  }

  return (
    <section aria-labelledby="activity-title" className="mt-10">
      <h2 id="activity-title" className="text-[22px] font-bold">
        {t('admin.activityTitle')}
      </h2>
      <p className="mt-1 text-sm text-ink-500">{t('admin.activitySubtitle')}</p>
      <div className="mt-4">
        {error && <ErrorAlert error={error} onRetry={reload} />}
        {events && events.length === 0 && (
          <p className="rounded-2xl border border-ink-200 bg-white p-5 text-sm text-ink-500">
            {t('admin.activityEmpty')}
          </p>
        )}
        {events && events.length > 0 && (
          <ol className="divide-y divide-ink-100 rounded-[20px] border border-ink-200 bg-white">
            {events.map((event) => (
              <li
                key={event.id}
                className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-5 py-3.5"
              >
                <span className="min-w-0 flex-[1_1_320px] text-sm text-ink-800">
                  {describe(event)}
                </span>
                <span className="text-xs text-ink-500">
                  {formatDate(event.created_at)}
                  {event.ip ? ` · ${event.ip}` : ''}
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}

/** The temporary password, shown once: the server only keeps its hash. */
function TemporaryPassword({ name, password, onClose }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(null); // null | true | false (clipboard refused)

  async function copy() {
    try {
      await navigator.clipboard.writeText(password);
      setCopied(true);
    } catch {
      setCopied(false); // the text stays selectable
    }
  }

  return (
    <div className="mb-4 rounded-2xl border border-gold-200 bg-gold-50 p-5" role="status">
      <p className="font-bold text-gold-900">{t('admin.temporaryTitle', { name })}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2.5">
        <code className="rounded-xl bg-white px-4 py-2.5 font-mono text-lg font-bold tracking-wide text-ink-900 ring-1 ring-gold-200 select-all">
          {password}
        </code>
        <Button size="sm" variant="secondary" onClick={copy}>
          {copied ? t('admin.copied') : t('admin.copy')}
        </Button>
        <Button size="sm" variant="ghost" onClick={onClose}>
          {t('admin.temporaryDone')}
        </Button>
      </div>
      {copied === false && (
        <p className="mt-2 text-sm font-semibold text-gold-900">{t('admin.copyFailed')}</p>
      )}
      <p className="mt-3 text-sm leading-relaxed text-[#5A3A10]">{t('admin.temporaryBody')}</p>
    </div>
  );
}

/** Administrators list accounts, grant / remove the teacher role and reset passwords. */
export function AdminUsersPage() {
  const { t, describeError } = useI18n();
  const { user: me } = useAuth();
  const [draft, setDraft] = useState('');
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [notice, setNotice] = useState(null); // { variant, text }
  const [auditKey, setAuditKey] = useState(0);
  const [temporary, setTemporary] = useState(null); // { name, password }

  // Search as the admin types, after a short pause.
  useEffect(() => {
    const timer = setTimeout(() => setSearch(draft.trim()), 300);
    return () => clearTimeout(timer);
  }, [draft]);

  const { data, error, loading, reload, setData } = useApiData(
    () => adminApi.users({ search, role }),
    [search, role],
  );

  async function changeRole(target, nextRole) {
    const key = nextRole === 'teacher' ? 'admin.confirmPromote' : 'admin.confirmDemote';
    const extra =
      nextRole === 'student' && target.quiz_count > 0
        ? ` ${t('admin.demoteWarning', { count: target.quiz_count })}`
        : '';
    if (!window.confirm(t(key, { name: target.full_name }) + extra)) return;
    setBusyId(target.id);
    setNotice(null);
    try {
      const updated = await adminApi.setRole(target.id, nextRole);
      setData((previous) => ({
        ...previous,
        users: previous.users
          .map((u) => (u.id === updated.id ? updated : u))
          .filter((u) => !role || u.role === role),
        counts: {
          ...previous.counts,
          [target.role]: previous.counts[target.role] - 1,
          [nextRole]: previous.counts[nextRole] + 1,
        },
      }));
      setAuditKey((key) => key + 1);
      setNotice({
        variant: 'success',
        text: t(nextRole === 'teacher' ? 'admin.promoted' : 'admin.demoted', {
          name: target.full_name,
        }),
      });
    } catch (err) {
      setNotice({ variant: 'error', text: describeError(err) });
    } finally {
      setBusyId(null);
    }
  }

  async function resetPassword(target) {
    if (!window.confirm(t('admin.confirmReset', { name: target.full_name }))) return;
    setBusyId(target.id);
    setNotice(null);
    setTemporary(null);
    try {
      const { user, temporary_password: password } = await adminApi.resetPassword(target.id);
      setData((previous) => ({
        ...previous,
        users: previous.users.map((u) => (u.id === user.id ? user : u)),
      }));
      setTemporary({ name: user.full_name, password });
      setAuditKey((key) => key + 1);
      window.scrollTo({ top: 0, behavior: 'smooth' }); // the password is above the table
    } catch (err) {
      setNotice({ variant: 'error', text: describeError(err) });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <PageHeader
        eyebrow={t('admin.eyebrow')}
        title={t('admin.title')}
        subtitle={t('admin.subtitle')}
      />

      {temporary && (
        <TemporaryPassword
          key={temporary.password}
          {...temporary}
          onClose={() => setTemporary(null)}
        />
      )}

      {data && (
        <div className="mb-7 grid grid-cols-3 gap-2.5 sm:gap-3.5">
          <StatCard label={t('admin.countStudents')} value={data.counts.student} />
          <StatCard label={t('admin.countTeachers')} value={data.counts.teacher} />
          <StatCard
            tone="dark"
            label={t('admin.countAdmins')}
            value={data.counts.admin}
            valueClassName="text-gold-400"
          />
        </div>
      )}

      <div className="mb-5 flex flex-wrap items-end gap-4">
        <div className="min-w-0 flex-[1_1_280px]">
          <label htmlFor="user-search" className="mb-1.5 block text-sm font-semibold text-ink-700">
            {t('admin.searchLabel')}
          </label>
          <input
            id="user-search"
            type="search"
            value={draft}
            maxLength={100}
            onChange={(event) => setDraft(event.target.value)}
            placeholder={t('admin.searchPlaceholder')}
            className={inputClass}
          />
        </div>
        <div
          role="group"
          aria-label={t('admin.filterLabel')}
          className="flex flex-wrap gap-1.5 rounded-[14px] bg-ink-200/70 p-[5px]"
        >
          {FILTERS.map((value) => (
            <button
              key={value || 'all'}
              type="button"
              aria-pressed={role === value}
              onClick={() => setRole(value)}
              className={`min-h-10 rounded-[10px] px-4 text-sm transition ${
                role === value
                  ? 'bg-white font-bold text-ink-900 shadow-sm'
                  : 'font-semibold text-ink-600 hover:text-ink-900'
              }`}
            >
              {value ? t(`roles.${value}Plural`) : t('common.all')}
            </button>
          ))}
        </div>
      </div>

      {notice && (
        <div className="mb-4">
          <Alert variant={notice.variant}>{notice.text}</Alert>
        </div>
      )}
      {error && <ErrorAlert error={error} onRetry={reload} />}
      {loading && !data && <LoadingBlock />}
      {data && data.users.length === 0 && <EmptyState title={t('admin.empty')} />}

      {data && data.users.length > 0 && (
        <div className="overflow-x-auto rounded-[20px] border border-ink-200 bg-white">
          <table className="min-w-full divide-y divide-ink-200 text-sm">
            <thead className="bg-ink-50 text-left text-xs font-semibold text-ink-500">
              <tr>
                <th className="px-4 py-3">{t('admin.colUser')}</th>
                <th className="px-4 py-3">{t('admin.colRole')}</th>
                <th className="hidden px-4 py-3 text-right md:table-cell">
                  {t('admin.colActivity')}
                </th>
                <th className="hidden px-4 py-3 lg:table-cell">{t('admin.colJoined')}</th>
                <th className="px-4 py-3 text-right">
                  <span className="sr-only">{t('admin.colAction')}</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {data.users.map((u) => {
                const isMe = u.id === me.id;
                return (
                  <tr key={u.id} className="hover:bg-ink-50">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-ink-900">
                        {u.full_name}
                        {isMe && (
                          <span className="ml-1.5 text-xs text-brand-700">{t('common.you')}</span>
                        )}
                      </p>
                      <p className="text-xs break-all text-ink-500">{u.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      <Badge color={ROLE_COLORS[u.role]}>{t(`roles.${u.role}`)}</Badge>
                      {u.must_change_password && (
                        <p className="mt-1 text-xs text-gold-800">{t('admin.temporaryPending')}</p>
                      )}
                    </td>
                    <td className="hidden px-4 py-3 text-right text-ink-600 md:table-cell">
                      {u.role === 'teacher'
                        ? t('admin.quizzesOwned', { count: u.quiz_count })
                        : t('admin.attemptsTaken', { count: u.attempt_count })}
                    </td>
                    <td className="hidden px-4 py-3 text-ink-600 lg:table-cell">
                      {formatDate(u.created_at)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {u.role !== 'admin' && (
                          <Button
                            size="sm"
                            variant="secondary"
                            disabled={busyId === u.id}
                            aria-label={t('admin.resetPasswordFor', { name: u.full_name })}
                            onClick={() => resetPassword(u)}
                          >
                            {t('admin.resetPassword')}
                          </Button>
                        )}
                        {u.role === 'admin' ? (
                          <span className="text-xs text-ink-500">{t('admin.adminLocked')}</span>
                        ) : u.role === 'student' ? (
                          <Button
                            size="sm"
                            loading={busyId === u.id}
                            onClick={() => changeRole(u, 'teacher')}
                          >
                            {t('admin.makeTeacher')}
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="secondary"
                            loading={busyId === u.id}
                            onClick={() => changeRole(u, 'student')}
                          >
                            {t('admin.makeStudent')}
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-4 text-xs text-ink-500">{t('admin.footnote')}</p>
      <AuditFeed refreshKey={auditKey} />
    </>
  );
}
