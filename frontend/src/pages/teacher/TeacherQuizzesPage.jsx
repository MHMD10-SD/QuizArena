import { Link, useSearchParams } from 'react-router';
import { quizApi } from '../../api/endpoints';
import { QuizSearch } from '../../components/AppShell';
import { Icon } from '../../components/Icon';
import { QuizTable } from '../../components/teacher/QuizTable';
import { EmptyState, ErrorAlert, LoadingBlock, PageHeader } from '../../components/ui';
import { useApiData } from '../../hooks/useApiData';
import { useDuplicateQuiz } from '../../hooks/useDuplicateQuiz';
import { useI18n } from '../../hooks/useI18n';
import { figuresById, searchQuizzes } from '../../utils/results';
import { buttonClass } from '../../utils/styles';

export function TeacherQuizzesPage() {
  const { t } = useI18n();
  const [params] = useSearchParams();
  const search = params.get('q') ?? '';
  const { data, error, loading, reload } = useApiData(() =>
    Promise.all([quizApi.list(), quizApi.overview()]),
  );
  const [quizzes, overview] = data ?? [[], null];
  const { duplicate, copyingId, error: copyError } = useDuplicateQuiz();
  const shown = searchQuizzes(quizzes, search);

  return (
    <>
      <PageHeader
        title={t('teacherDashboard.title')}
        subtitle={t('teacherDashboard.quizzesBody')}
        actions={
          <Link to="/teacher/quizzes/new" className={buttonClass('primary')}>
            <Icon name="add" className="h-[18px] w-[18px]" />
            {t('teacherDashboard.new')}
          </Link>
        }
      />
      <QuizSearch page="/teacher/quizzes" className="mb-4 md:hidden" />
      {error && <ErrorAlert error={error} onRetry={reload} />}
      {copyError && (
        <div className="mb-4">
          <ErrorAlert error={copyError} title={t('common.actionFailed')} />
        </div>
      )}
      {loading && !data && <LoadingBlock />}
      {data && quizzes.length === 0 && (
        <EmptyState title={t('teacherDashboard.emptyTitle')}>
          {t('teacherDashboard.emptyBody')}
        </EmptyState>
      )}
      {data && quizzes.length > 0 && shown.length === 0 && (
        <EmptyState title={t('nav.noResult', { search })} />
      )}
      {shown.length > 0 && (
        <QuizTable
          quizzes={shown}
          figures={figuresById(overview)}
          onDuplicate={duplicate}
          copyingId={copyingId}
        />
      )}
    </>
  );
}
