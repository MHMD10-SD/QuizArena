import { Link, useParams } from 'react-router';
import { quizApi } from '../api/endpoints';
import { EmptyState, ErrorAlert, LoadingBlock, PageHeader } from '../components/ui';
import { useApiData } from '../hooks/useApiData';
import { useAuth } from '../hooks/useAuth';
import { useI18n } from '../hooks/useI18n';
import { formatDate, formatDuration, formatNumber } from '../utils/format';

const MEDALS = { 1: '🥇', 2: '🥈', 3: '🥉' };

export function LeaderboardPage() {
  const { quizId } = useParams();
  const { user } = useAuth();
  const { t } = useI18n();
  const {
    data: board,
    error,
    loading,
    reload,
  } = useApiData(() => quizApi.leaderboard(quizId), [quizId]);

  const back =
    user.role === 'teacher'
      ? { to: `/teacher/quizzes/${quizId}`, label: t('leaderboard.backTeacher') }
      : { to: '/student', label: t('leaderboard.backStudent') };

  return (
    <>
      <Link to={back.to} className="text-sm font-medium text-brand-600 hover:underline">
        {back.label}
      </Link>
      <div className="mt-3">
        <PageHeader
          title={
            board ? t('leaderboard.titleWith', { title: board.quiz_title }) : t('leaderboard.title')
          }
          subtitle={t('leaderboard.subtitle')}
        />
      </div>
      {error && <ErrorAlert error={error} onRetry={reload} />}
      {loading && !board && <LoadingBlock />}
      {board && board.entries.length === 0 && (
        <EmptyState title={t('leaderboard.emptyTitle')}>{t('leaderboard.emptyBody')}</EmptyState>
      )}
      {board && board.entries.length > 0 && (
        <div className="overflow-x-auto rounded-[20px] border border-ink-200 bg-white">
          <table className="min-w-full divide-y divide-ink-200 text-sm">
            <thead className="bg-ink-50 text-left text-xs font-semibold uppercase text-ink-500">
              <tr>
                <th className="px-4 py-3">{t('leaderboard.colRank')}</th>
                <th className="px-4 py-3">{t('leaderboard.colStudent')}</th>
                <th className="px-4 py-3 text-right">{t('leaderboard.colScore')}</th>
                <th className="px-4 py-3 text-right">{t('leaderboard.colTime')}</th>
                <th className="hidden px-4 py-3 sm:table-cell">{t('leaderboard.colFinished')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {board.entries.map((entry) => (
                <tr
                  key={entry.attempt_id}
                  className={entry.is_me ? 'bg-brand-50 font-semibold' : 'hover:bg-ink-50'}
                >
                  <td className="px-4 py-3 text-lg">{MEDALS[entry.rank] ?? `#${entry.rank}`}</td>
                  <td className="px-4 py-3 text-ink-900">
                    {entry.student_name}
                    {entry.is_me && (
                      <span className="ml-2 text-xs text-brand-700">{t('common.you')}</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {formatNumber(entry.score)} / {formatNumber(entry.max_score)}
                  </td>
                  <td className="px-4 py-3 text-right text-ink-600">
                    {formatDuration(entry.time_taken_seconds)}
                  </td>
                  <td className="hidden px-4 py-3 text-ink-500 sm:table-cell">
                    {formatDate(entry.finished_at)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
