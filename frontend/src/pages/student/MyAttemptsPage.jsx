import { Link } from 'react-router';
import { attemptApi } from '../../api/endpoints';
import { AttemptsTable } from '../../components/student/AttemptsTable';
import { EmptyState, ErrorAlert, LoadingBlock, PageHeader } from '../../components/ui';
import { useApiData } from '../../hooks/useApiData';
import { useI18n } from '../../hooks/useI18n';
import { buttonClass } from '../../utils/styles';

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
            <Link to="/student/quizzes" className={buttonClass('primary')}>
              {t('myAttempts.browse')}
            </Link>
          }
        />
      )}
      {attempts && attempts.length > 0 && <AttemptsTable attempts={attempts} />}
    </>
  );
}
