import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { quizApi } from '../../api/endpoints';
import {
  Badge,
  Button,
  EmptyState,
  ErrorAlert,
  LoadingBlock,
  PageHeader,
  StatCard,
} from '../../components/ui';
import { RichText } from '../../components/RichText';
import { useApiData } from '../../hooks/useApiData';
import { useI18n } from '../../hooks/useI18n';
import { downloadCsv } from '../../utils/csv';
import { formatDate, formatNumber, formatPercent } from '../../utils/format';
import { resultsCsv, resultsFilename } from '../../utils/resultsExport';
import { DIFFICULTY_COLORS, STATUS_COLORS } from '../../utils/styles';

function rateColor(rate) {
  if (rate === null) return 'bg-ink-300';
  if (rate >= 0.7) return 'bg-emerald-500';
  if (rate >= 0.4) return 'bg-amber-500';
  return 'bg-red-500';
}

export function QuizStatsPage() {
  const { quizId } = useParams();
  const { t } = useI18n();
  const {
    data: stats,
    error,
    loading,
    reload,
    setData,
  } = useApiData(() => quizApi.stats(quizId), [quizId]);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState(null);

  // Always export the latest results: this page may have been open since before the last ones.
  async function exportCsv() {
    setExporting(true);
    setExportError(null);
    try {
      const latest = await quizApi.stats(quizId);
      setData(latest);
      downloadCsv(resultsFilename(latest, t), resultsCsv(latest, t));
    } catch (err) {
      setExportError(err);
    } finally {
      setExporting(false);
    }
  }

  if (loading && !stats) return <LoadingBlock label={t('stats.loading')} />;
  if (error) return <ErrorAlert error={error} onRetry={reload} />;

  const s = stats.scores;
  const max = stats.max_score;
  const withMax = (value) =>
    value === null ? '—' : `${formatNumber(value)}${max !== null ? ` / ${formatNumber(max)}` : ''}`;

  return (
    <>
      <Link
        to={`/teacher/quizzes/${quizId}`}
        className="text-sm font-medium text-brand-600 hover:underline"
      >
        {t('stats.back')}
      </Link>
      <div className="mt-3">
        <PageHeader
          title={t('stats.title', { title: stats.quiz_title })}
          subtitle={t('stats.subtitle', {
            total: stats.total_attempts,
            submitted: stats.submitted_count,
            expired: stats.expired_count,
            inProgress: stats.in_progress_count,
          })}
          actions={
            <Link
              to={`/quizzes/${quizId}/leaderboard`}
              className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
            >
              {t('common.leaderboard')}
            </Link>
          }
        />
      </div>

      {exportError && (
        <div className="mb-4">
          <ErrorAlert error={exportError} title={t('common.actionFailed')} />
        </div>
      )}

      {s.count === 0 ? (
        <EmptyState title={t('stats.emptyTitle')}>{t('stats.emptyBody')}</EmptyState>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatCard label={t('stats.mean')} value={withMax(s.mean)} />
            <StatCard label={t('stats.median')} value={withMax(s.median)} />
            <StatCard
              label={t('stats.minMax')}
              value={`${formatNumber(s.minimum)} / ${formatNumber(s.maximum)}`}
            />
            <StatCard label={t('stats.stdDev')} value={formatNumber(s.std_dev)} />
            <StatCard
              label={t('stats.passRate')}
              value={formatPercent(s.pass_rate)}
              hint={t('stats.passRateHint')}
            />
            <StatCard label={t('stats.graded')} value={s.count} />
          </div>

          <h2 className="mt-8 mb-3 text-lg font-bold text-ink-900">
            {t('stats.perQuestion')}{' '}
            <span className="text-sm font-normal text-ink-500">{t('stats.hardestFirst')}</span>
          </h2>
          <div className="space-y-2">
            {stats.questions.map((q) => (
              <div key={q.question_id} className="rounded-lg border border-ink-200 bg-white p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <RichText text={q.text} className="flex-1 text-sm font-medium text-ink-900" />
                  <Badge color={DIFFICULTY_COLORS[q.difficulty]}>
                    {t(`difficulty.${q.difficulty}`)}
                  </Badge>
                </div>
                <div className="mt-2 flex items-center gap-3">
                  <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-ink-100">
                    <div
                      className={`h-full rounded-full ${rateColor(q.success_rate)}`}
                      style={{ width: `${(q.success_rate ?? 0) * 100}%` }}
                    />
                  </div>
                  <span className="w-14 text-right text-sm font-semibold">
                    {formatPercent(q.success_rate)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-ink-500">
                  {t('stats.questionLine', {
                    drawn: q.times_drawn,
                    correct: q.correct_count,
                    wrong: q.wrong_count,
                    unanswered: q.unanswered_count,
                  })}
                </p>
              </div>
            ))}
          </div>
        </>
      )}

      {stats.attempts.length > 0 && (
        <>
          <div className="mt-8 mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-bold text-ink-900">{t('stats.allAttempts')}</h2>
            <Button variant="secondary" size="sm" onClick={exportCsv} loading={exporting}>
              {t('stats.export')}
            </Button>
          </div>
          <div className="overflow-x-auto rounded-[20px] border border-ink-200 bg-white">
            <table className="min-w-full divide-y divide-ink-200 text-sm">
              <thead className="bg-ink-50 text-left text-xs font-semibold text-ink-500">
                <tr>
                  <th className="px-4 py-3">{t('stats.colStudent')}</th>
                  <th className="px-4 py-3">{t('stats.colStarted')}</th>
                  <th className="px-4 py-3">{t('stats.colStatus')}</th>
                  <th className="px-4 py-3 text-right">{t('stats.colScore')}</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-ink-100">
                {stats.attempts.map((a) => (
                  <tr key={a.attempt_id} className="hover:bg-ink-50">
                    <td className="px-4 py-3 font-medium text-ink-900">{a.student_name}</td>
                    <td className="px-4 py-3 text-ink-600">{formatDate(a.started_at)}</td>
                    <td className="px-4 py-3">
                      <Badge color={STATUS_COLORS[a.status]}>{t(`status.${a.status}`)}</Badge>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold">
                      {a.score === null
                        ? '—'
                        : `${formatNumber(a.score)} / ${formatNumber(a.max_score)}`}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {a.status !== 'in_progress' && (
                        <Link
                          to={`/attempts/${a.attempt_id}/result`}
                          className="font-semibold text-brand-600 hover:underline"
                        >
                          {t('stats.viewCopy')}
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
