import { useEffect, useState } from 'react';
import { adminApi } from '../../api/endpoints';
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorAlert,
  LoadingBlock,
  PageHeader,
  SectionTitle,
  Segmented,
  StatCard,
  TableCard,
  TableHead,
  cellClass,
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
    <section aria-labelledby="activity-title" className="mt-8">
      <SectionTitle
        id="activity-title"
        title={t('admin.activityTitle')}
        subtitle={t('admin.activitySubtitle')}
      />
      <div className="mt-4">
        {error && <ErrorAlert error={error} onRetry={reload} />}
        {events && events.length === 0 && (
          <Card className="p-5 text-sm text-ink-500">{t('admin.activityEmpty')}</Card>
        )}
        {events && events.length > 0 && (
          <Card as="ol" className="divide-y divide-ink-200">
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
          </Card>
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
    <div className="mb-6 rounded-xl bg-warn-soft p-5 text-warn" role="status">
      <p className="font-semibold">{t('admin.temporaryTitle', { name })}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2.5">
        <code className="rounded-lg bg-surface px-4 py-2 font-mono text-lg font-semibold tracking-wide text-ink-900 select-all">
          {password}
        </code>
        <Button size="sm" variant="secondary" onClick={copy}>
          {copied ? t('admin.copied') : t('admin.copy')}
        </Button>
        <Button size="sm" variant="ghost" onClick={onClose}>
          {t('admin.temporaryDone')}
        </Button>
      </div>
      {copied === false && <p className="mt-2 text-sm font-semibold">{t('admin.copyFailed')}</p>}
      <p className="mt-3 text-sm leading-relaxed">{t('admin.temporaryBody')}</p>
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
      <PageHeader title={t('admin.title')} subtitle={t('admin.subtitle')} />

      {temporary && (
        <TemporaryPassword
          key={temporary.password}
          {...temporary}
          onClose={() => setTemporary(null)}
        />
      )}

      {data && (
        <div className="mb-6 grid grid-cols-3 gap-3 sm:gap-4">
          <StatCard icon="groups" label={t('admin.countStudents')} value={data.counts.student} />
          <StatCard icon="board" label={t('admin.countTeachers')} value={data.counts.teacher} />
          <StatCard
            icon="manageAccounts"
            label={t('admin.countAdmins')}
            value={data.counts.admin}
          />
        </div>
      )}

      <div className="mb-5 flex flex-wrap items-end gap-4">
        <div className="min-w-0 flex-[1_1_280px]">
          <label htmlFor="user-search" className="mb-1.5 block text-sm font-medium text-ink-900">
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
        <Segmented
          role="group"
          label={t('admin.filterLabel')}
          value={role}
          onChange={setRole}
          items={FILTERS.map((value) => ({
            id: value,
            label: value ? t(`roles.${value}Plural`) : t('common.all'),
          }))}
        />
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
        <TableCard>
          <TableHead
            columns={[
              t('admin.colUser'),
              t('admin.colRole'),
              { label: t('admin.colActivity'), className: 'text-right max-md:hidden' },
              { label: t('admin.colJoined'), className: 'max-2xl:hidden' },
              { label: t('admin.colAction'), hidden: true },
            ]}
          />
          <tbody className="divide-y divide-ink-200">
            {data.users.map((u) => {
              const isMe = u.id === me.id;
              return (
                <tr key={u.id}>
                  <td className={cellClass}>
                    <div className="flex items-center gap-3">
                      <Avatar name={u.full_name} className="h-8 w-8 text-xs max-sm:hidden" />
                      <div className="min-w-0">
                        <p className="font-medium text-ink-900">
                          {u.full_name} {isMe && t('common.you')}
                        </p>
                        <p className="text-xs break-all text-ink-500">{u.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className={cellClass}>
                    <Badge color={ROLE_COLORS[u.role]}>{t(`roles.${u.role}`)}</Badge>
                    {u.must_change_password && (
                      <p className="mt-1 text-xs text-warn">{t('admin.temporaryPending')}</p>
                    )}
                  </td>
                  <td className={`${cellClass} text-right text-ink-500 max-md:hidden`}>
                    {u.role === 'teacher'
                      ? t('admin.quizzesOwned', { count: u.quiz_count })
                      : t('admin.attemptsTaken', { count: u.attempt_count })}
                  </td>
                  <td className={`${cellClass} whitespace-nowrap text-ink-500 max-2xl:hidden`}>
                    {formatDate(u.created_at)}
                  </td>
                  <td className={`${cellClass} text-right`}>
                    <div className="flex items-center justify-end gap-2 max-sm:flex-col max-sm:items-end">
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
        </TableCard>
      )}
      <p className="mt-4 text-xs text-ink-500">{t('admin.footnote')}</p>
      <AuditFeed refreshKey={auditKey} />
    </>
  );
}
