import { useSearchParams } from 'react-router';
import { attemptApi, quizApi } from '../../api/endpoints';
import { QuizSearch } from '../../components/AppShell';
import { QuizCard } from '../../components/student/QuizCard';
import { EmptyState, ErrorAlert, PageHeader, SkeletonCards } from '../../components/ui';
import { useApiData } from '../../hooks/useApiData';
import { useI18n } from '../../hooks/useI18n';
import { runningAttempts, searchQuizzes, sortQuizzes } from '../../utils/results';

export function AvailableQuizzesPage() {
  const { t } = useI18n();
  const [params] = useSearchParams();
  const search = params.get('q') ?? '';
  const { data, error, loading, reload } = useApiData(() =>
    Promise.all([quizApi.list(), attemptApi.mine()]),
  );
  const [quizzes, attempts] = data ?? [[], []];
  const running = runningAttempts(attempts);
  const shown = sortQuizzes(searchQuizzes(quizzes, search), running);

  return (
    <>
      <PageHeader title={t('nav.availableQuizzes')} subtitle={t('studentDashboard.quizzesBody')} />
      <QuizSearch page="/student/quizzes" className="mb-4 md:hidden" />
      {error && <ErrorAlert error={error} onRetry={reload} />}
      {loading && !data && <SkeletonCards count={4} />}
      {data && quizzes.length === 0 && (
        <EmptyState title={t('studentDashboard.emptyTitle')}>
          {t('studentDashboard.emptyBody')}
        </EmptyState>
      )}
      {data && quizzes.length > 0 && shown.length === 0 && (
        <EmptyState title={t('nav.noResult', { search })} />
      )}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {shown.map((quiz) => (
          <QuizCard key={quiz.id} quiz={quiz} running={running.get(quiz.id)} />
        ))}
      </div>
    </>
  );
}
