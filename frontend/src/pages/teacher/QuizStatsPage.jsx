import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { quizApi } from '../../api/endpoints';
import { Icon } from '../../components/Icon';
import { RichText } from '../../components/RichText';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorAlert,
  LoadingBlock,
  PageHeader,
  ProgressBar,
  SectionTitle,
  StatCard,
  TableCard,
  TableHead,
  cellClass,
} from '../../components/ui';
import { useApiData } from '../../hooks/useApiData';
import { useI18n } from '../../hooks/useI18n';
import { downloadCsv } from '../../utils/csv';
import { formatDate, formatNumber, formatPercent } from '../../utils/format';
import { ratioOf } from '../../utils/results';
import { resultsCsv, resultsFilename } from '../../utils/resultsExport';
import {
  DIFFICULTY_COLORS,
  STATUS_COLORS,
  buttonClass,
  linkClass,
  rateTone,
} from '../../utils/styles';

function QuestionRow({ question }) {
  const { t } = useI18n();
  return (
    <Card as="li" className="p-4 sm:px-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <RichText
          text={question.text}
          className="flex-[1_1_280px] text-sm font-medium text-ink-900"
        />
        <Badge color={DIFFICULTY_COLORS[question.difficulty]}>
          {t(`difficulty.${question.difficulty}`)}
        </Badge>
      </div>
      <div className="mt-3 flex items-center gap-3">
        <ProgressBar
          share={question.success_rate ?? 0}
          color={rateTone(question.success_rate)}
          className="h-2.5 flex-1"
        />
        <span className="w-12 text-right text-sm font-medium text-ink-900">
          {formatPercent(question.success_rate)}
        </span>
      </div>
      <p className="mt-1.5 text-xs text-ink-500">
        {t('stats.questionLine', {
          drawn: question.times_drawn,
          correct: question.correct_count,
          wrong: question.wrong_count,
          unanswered: question.unanswered_count,
        })}
      </p>
    </Card>
  );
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
  const outOf = max === null ? undefined : t('stats.outOf', { max: formatNumber(max) });

  return (
    <>
      <PageHeader
        title={stats.quiz_title}
        subtitle={t('stats.subtitle', {
          total: stats.total_attempts,
          submitted: stats.submitted_count,
          expired: stats.expired_count,
          inProgress: stats.in_progress_count,
        })}
        actions={
          <>
            <Link to={`/teacher/quizzes/${quizId}`} className={buttonClass('secondary')}>
              <Icon name="edit" />
              {t('teacherDashboard.manage')}
            </Link>
            <Link to={`/quizzes/${quizId}/leaderboard`} className={buttonClass('secondary')}>
              <Icon name="leaderboard" />
              {t('common.leaderboard')}
            </Link>
          </>
        }
      />

      {exportError && (
        <div className="mb-4">
          <ErrorAlert error={exportError} title={t('common.actionFailed')} />
        </div>
      )}

      {s.count === 0 ? (
        <EmptyState title={t('stats.emptyTitle')}>{t('stats.emptyBody')}</EmptyState>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
            <StatCard
              icon="analytics"
              label={t('stats.mean')}
              value={formatNumber(s.mean)}
              hint={outOf}
            />
            <StatCard
              icon="percent"
              label={t('stats.median')}
              value={formatNumber(s.median)}
              hint={outOf}
            />
            <StatCard
              icon="speed"
              label={t('stats.minMax')}
              value={`${formatNumber(s.minimum)} / ${formatNumber(s.maximum)}`}
            />
            <StatCard icon="monitoring" label={t('stats.stdDev')} value={formatNumber(s.std_dev)} />
            <StatCard
              icon="verified"
              label={t('stats.passRate')}
              value={formatPercent(s.pass_rate)}
              hint={t('stats.passRateHint')}
            />
            <StatCard icon="grading" label={t('stats.graded')} value={s.count} />
          </div>

          <section className="mt-8">
            <SectionTitle title={t('stats.perQuestion')} subtitle={t('stats.hardestFirst')} />
            <ol className="mt-4 grid items-start gap-4 lg:grid-cols-2">
              {stats.questions.map((question) => (
                <QuestionRow key={question.question_id} question={question} />
              ))}
            </ol>
          </section>
        </>
      )}

      {stats.attempts.length > 0 && (
        <div className="mt-8">
          <TableCard
            title={t('stats.allAttempts')}
            action={
              <Button variant="secondary" onClick={exportCsv} loading={exporting}>
                {!exporting && <Icon name="download" />}
                {t('stats.export')}
              </Button>
            }
          >
            <TableHead
              columns={[
                t('stats.colStudent'),
                { label: t('stats.colStarted'), className: 'max-md:hidden' },
                { label: t('stats.colStatus'), className: 'max-sm:hidden' },
                { label: t('stats.colScore'), className: 'text-right' },
                { label: t('stats.viewCopy'), className: 'text-right' },
              ]}
            />
            <tbody className="divide-y divide-ink-200">
              {stats.attempts.map((attempt) => (
                <tr key={attempt.attempt_id}>
                  <td className={`${cellClass} font-medium text-ink-900`}>
                    {attempt.student_name}
                  </td>
                  <td className={`${cellClass} whitespace-nowrap text-ink-500 max-md:hidden`}>
                    {formatDate(attempt.started_at)}
                  </td>
                  <td className={`${cellClass} max-sm:hidden`}>
                    <Badge color={STATUS_COLORS[attempt.status]}>
                      {t(`status.${attempt.status}`)}
                    </Badge>
                  </td>
                  <td className={`${cellClass} text-right`}>
                    {attempt.score === null ? (
                      '—'
                    ) : (
                      <Badge color={rateTone(ratioOf(attempt))}>
                        {formatPercent(ratioOf(attempt))} ({formatNumber(attempt.score)}/
                        {formatNumber(attempt.max_score)})
                      </Badge>
                    )}
                  </td>
                  <td className={`${cellClass} text-right`}>
                    {attempt.status !== 'in_progress' && (
                      <Link to={`/attempts/${attempt.attempt_id}/result`} className={linkClass}>
                        {t('stats.openCopy')}
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </TableCard>
        </div>
      )}
    </>
  );
}
