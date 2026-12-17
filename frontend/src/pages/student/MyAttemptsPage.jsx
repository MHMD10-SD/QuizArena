import { Link } from 'react-router';
import { attemptApi } from '../../api/endpoints';
import { Badge, EmptyState, ErrorAlert, LoadingBlock, PageHeader } from '../../components/ui';
import { useApiData } from '../../hooks/useApiData';
import { useI18n } from '../../hooks/useI18n';
import { formatDate, formatNumber } from '../../utils/format';
import { STATUS_COLORS } from '../../utils/styles';

export function MyAttemptsPage() {
  const { t } = useI18n();
  const { data: attempts, error, loading, reload } = useApiData(() => attemptApi.mine());

  return (
    <>
      <PageHeader title={t('myAttempts.title')} subtitle={t('myAttempts.subtitle')} />
      {error && <ErrorAlert error={error} onRetry={reload} />}
      {loading && !attempts && <LoadingBlock />}
      {attempts && attempts.length === 0 && (
        <EmptyState
          title={t('myAttempts.emptyTitle')}
          action={
            <Link to="/student" className="font-semibold text-brand-600 hover:underline">
              {t('myAttempts.browse')}
            </Link>
          }
        />
      )}
      {attempts && attempts.length > 0 && (
        <div className="overflow-x-auto rounded-[20px] border border-ink-200 bg-white">
          <table className="min-w-full divide-y divide-ink-200 text-sm">
            <thead className="bg-ink-50 text-left text-xs font-semibold uppercase text-ink-500">
              <tr>
                <th className="px-4 py-3">{t('myAttempts.colQuiz')}</th>
                <th className="px-4 py-3">{t('myAttempts.colStarted')}</th>
                <th className="px-4 py-3">{t('myAttempts.colStatus')}</th>
                <th className="px-4 py-3 text-right">{t('myAttempts.colScore')}</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-ink-100">
              {attempts.map((attempt) => (
                <tr key={attempt.attempt_id} className="hover:bg-ink-50">
                  <td className="px-4 py-3 font-medium text-ink-900">{attempt.quiz_title}</td>
                  <td className="px-4 py-3 text-ink-600">{formatDate(attempt.started_at)}</td>
                  <td className="px-4 py-3">
                    <Badge color={STATUS_COLORS[attempt.status]}>
                      {t(`status.${attempt.status}`)}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-right font-semibold">
                    {attempt.score === null
                      ? '—'
                      : `${formatNumber(attempt.score)} / ${formatNumber(attempt.max_score)}`}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {attempt.status === 'in_progress' ? (
                      <Link
                        to={`/attempts/${attempt.attempt_id}`}
                        className="font-semibold text-brand-600 hover:underline"
                      >
                        {t('myAttempts.continue')}
                      </Link>
                    ) : (
                      <Link
                        to={`/attempts/${attempt.attempt_id}/result`}
                        className="font-semibold text-brand-600 hover:underline"
                      >
                        {t('myAttempts.review')}
                      </Link>
                    )}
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
