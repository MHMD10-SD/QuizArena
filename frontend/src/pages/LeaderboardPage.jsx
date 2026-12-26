import { useMemo } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { quizApi } from '../api/endpoints';
import {
  Avatar,
  Badge,
  Card,
  EmptyState,
  ErrorAlert,
  LoadingBlock,
  PageHeader,
  TableCard,
  TableHead,
  cellClass,
} from '../components/ui';
import { useApiData } from '../hooks/useApiData';
import { useAuth } from '../hooks/useAuth';
import { useI18n } from '../hooks/useI18n';
import { formatDate, formatDuration, formatNumber, formatPercent } from '../utils/format';
import { ratioOf } from '../utils/results';
import { buttonClass, inputClass } from '../utils/styles';

/** "Leaderboards" in the menu: opens the one of the first quiz that has results. */
export function LeaderboardsPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { data: quizzes, error, reload } = useApiData(() => quizApi.list());
  if (error) return <ErrorAlert error={error} onRetry={reload} />;
  if (!quizzes) return <LoadingBlock />;
  const quiz = quizzes.find((q) => q.has_attempts) ?? quizzes[0];
  if (quiz) return <Navigate to={`/quizzes/${quiz.id}/leaderboard`} replace />;
  return (
    <>
      <PageHeader title={t('leaderboard.title')} subtitle={t('leaderboard.subtitle')} />
      <EmptyState title={t('leaderboard.noQuiz')}>
        {user.role === 'student' && t('studentDashboard.emptyBody')}
      </EmptyState>
    </>
  );
}

// Second, first, third: the winner stands in the middle.
const PODIUM_ORDER = ['sm:order-2', 'sm:order-1', 'sm:order-3'];

function Podium({ entries }) {
  const { t } = useI18n();
  return (
    <ol className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-stretch sm:justify-center sm:gap-6">
      {entries.slice(0, 3).map((entry, index) => (
        <Card
          as="li"
          key={entry.attempt_id}
          className={`flex flex-col items-center rounded-2xl p-6 text-center sm:w-[calc((100%-3rem)/3)] ${PODIUM_ORDER[index]} ${
            entry.is_me ? 'ring-2 ring-brand-600' : ''
          }`}
        >
          <Badge
            color={entry.rank === 1 ? 'amber' : entry.is_me ? 'blue' : 'slate'}
            icon={entry.rank === 1 ? 'trophy' : undefined}
          >
            {t(entry.is_me ? 'leaderboard.rankMe' : 'leaderboard.rankBadge', { rank: entry.rank })}
          </Badge>
          <Avatar
            name={entry.student_name}
            className={`mt-3 ${index === 0 ? 'h-20 w-20 text-2xl' : 'h-16 w-16 text-xl'}`}
          />
          <p className="mt-3 font-semibold break-words text-ink-900">{entry.student_name}</p>
          <p className="text-sm text-ink-500">
            {formatPercent(ratioOf(entry))} · {formatDuration(entry.time_taken_seconds)}
          </p>
          <p
            className={`mt-3 text-2xl font-semibold tabular-nums ${entry.is_me ? 'text-link' : 'text-ink-900'}`}
          >
            {t('leaderboard.points', { points: formatNumber(entry.score), count: entry.score })}
          </p>
        </Card>
      ))}
    </ol>
  );
}

export function LeaderboardPage() {
  const { quizId } = useParams();
  const { user } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const {
    data: board,
    error,
    loading,
    reload,
  } = useApiData(() => quizApi.leaderboard(quizId), [quizId]);
  // Only for the list of the other leaderboards: the page works without it.
  const { data: quizzes } = useApiData(() => quizApi.list().catch(() => []));
  const options = useMemo(() => {
    const list = (quizzes ?? []).map((quiz) => ({ id: quiz.id, title: quiz.title }));
    if (board && !list.some((quiz) => quiz.id === board.quiz_id))
      list.unshift({ id: board.quiz_id, title: board.quiz_title });
    return list;
  }, [quizzes, board]);

  return (
    <>
      <PageHeader
        title={t('leaderboard.title')}
        subtitle={t('leaderboard.subtitle')}
        actions={
          options.length > 0 && (
            <label className="flex max-w-full items-center gap-2 text-xs font-medium text-ink-500">
              {t('leaderboard.quiz')}
              <select
                className={`${inputClass} w-64 min-w-0 font-medium`}
                value={quizId}
                onChange={(event) => navigate(`/quizzes/${event.target.value}/leaderboard`)}
              >
                {options.map((quiz) => (
                  <option key={quiz.id} value={quiz.id}>
                    {quiz.title}
                  </option>
                ))}
              </select>
            </label>
          )
        }
      />
      {error && <ErrorAlert error={error} onRetry={reload} />}
      {loading && !board && <LoadingBlock />}
      {!error && board && board.entries.length === 0 && (
        <EmptyState title={t('leaderboard.emptyTitle')}>{t('leaderboard.emptyBody')}</EmptyState>
      )}
      {!error && board && board.entries.length > 0 && (
        <>
          <Podium entries={board.entries} />
          <TableCard
            title={board.quiz_title}
            action={
              <span className="flex items-center gap-4">
                <span className="text-xs font-medium text-ink-500">
                  {t('leaderboard.count', { count: board.entries.length })}
                </span>
                {user.role === 'teacher' && (
                  <Link
                    to={`/teacher/quizzes/${board.quiz_id}/stats`}
                    className={buttonClass('secondary', 'sm')}
                  >
                    {t('common.statistics')}
                  </Link>
                )}
              </span>
            }
          >
            <TableHead
              columns={[
                t('leaderboard.colRank'),
                t('leaderboard.colStudent'),
                { label: t('leaderboard.colFinished'), className: 'max-md:hidden' },
                { label: t('leaderboard.colTime'), className: 'text-right max-sm:hidden' },
                { label: t('leaderboard.colRate'), className: 'text-right max-sm:hidden' },
                { label: t('leaderboard.colScore'), className: 'text-right' },
              ]}
            />
            <tbody className="divide-y divide-ink-200">
              {board.entries.map((entry) => (
                <tr
                  key={entry.attempt_id}
                  className={entry.is_me ? 'bg-brand-100 text-accent' : 'text-ink-900'}
                >
                  <td className={`${cellClass} tabular-nums`}>{entry.rank}</td>
                  <td className={`${cellClass} font-medium`}>
                    {entry.student_name} {entry.is_me && t('common.you')}
                  </td>
                  <td className={`${cellClass} whitespace-nowrap max-md:hidden`}>
                    {formatDate(entry.finished_at)}
                  </td>
                  <td className={`${cellClass} text-right whitespace-nowrap max-sm:hidden`}>
                    {formatDuration(entry.time_taken_seconds)}
                  </td>
                  <td className={`${cellClass} text-right tabular-nums max-sm:hidden`}>
                    {formatPercent(ratioOf(entry))}
                  </td>
                  <td className={`${cellClass} text-right font-medium whitespace-nowrap`}>
                    {formatNumber(entry.score)} / {formatNumber(entry.max_score)}
                  </td>
                </tr>
              ))}
            </tbody>
          </TableCard>
        </>
      )}
    </>
  );
}
