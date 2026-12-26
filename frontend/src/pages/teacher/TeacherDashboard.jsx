import { Link } from 'react-router';
import { quizApi } from '../../api/endpoints';
import { Icon } from '../../components/Icon';
import { QuizTable } from '../../components/teacher/QuizTable';
import {
  Avatar,
  Card,
  EmptyState,
  ErrorAlert,
  PageHeader,
  ProgressBar,
  SectionTitle,
  SkeletonCards,
  StatCard,
} from '../../components/ui';
import { useApiData } from '../../hooks/useApiData';
import { useAuth } from '../../hooks/useAuth';
import { useI18n } from '../../hooks/useI18n';
import { formatDate, formatNumber, formatPercent } from '../../utils/format';
import { figuresById } from '../../utils/results';
import { buttonClass, linkClass, rateTone } from '../../utils/styles';

const SHOWN_QUIZZES = 5;

/** Average score of each quiz that has results, as bars. */
function Performance({ quizzes, figures }) {
  const { t } = useI18n();
  const rows = quizzes.filter((quiz) => typeof figures?.get(quiz.id)?.average === 'number');
  return (
    <Card as="section">
      <SectionTitle
        title={t('teacherDashboard.performanceTitle')}
        subtitle={t('teacherDashboard.performanceBody')}
      />
      {rows.length === 0 ? (
        <p className="mt-6 rounded-lg bg-ink-100 p-5 text-sm text-ink-600">
          {t('teacherDashboard.performanceEmpty')}
        </p>
      ) : (
        <ul className="mt-6 grid gap-x-8 gap-y-5 md:grid-cols-2">
          {rows.slice(0, 8).map((quiz) => {
            const { average, participants } = figures.get(quiz.id);
            return (
              <li key={quiz.id}>
                <Link
                  to={`/teacher/quizzes/${quiz.id}/stats`}
                  className="group block rounded text-sm"
                >
                  <span className="flex justify-between gap-3">
                    <span className="min-w-0 truncate text-ink-900 group-hover:underline">
                      {quiz.title}
                    </span>
                    <span className="font-medium text-ink-900 tabular-nums">
                      {formatPercent(average)}
                    </span>
                  </span>
                  <ProgressBar share={average} color={rateTone(average)} className="mt-2 h-2.5" />
                  <span className="mt-1.5 block text-xs text-ink-500">
                    {t('teacherDashboard.participants', { count: participants })}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function RecentResults({ results }) {
  const { t } = useI18n();
  return (
    <Card as="section">
      <SectionTitle title={t('teacherDashboard.recentTitle')} />
      {results.length === 0 ? (
        <p className="mt-4 text-sm text-ink-500">{t('teacherDashboard.recentEmpty')}</p>
      ) : (
        <ul className="mt-3 divide-y divide-ink-200">
          {results.map((result) => (
            <li key={result.attempt_id}>
              <Link
                to={`/attempts/${result.attempt_id}/result`}
                className="group flex gap-3 rounded py-3.5"
              >
                <Avatar name={result.student_name} className="h-8 w-8 text-xs" />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm text-ink-900 group-hover:underline">
                    {t('teacherDashboard.recentLine', {
                      name: result.student_name,
                      score: formatPercent(result.ratio),
                    })}
                  </span>
                  <span className="mt-0.5 block text-xs font-medium text-ink-500">
                    {result.quiz_title} · {formatDate(result.finished_at)}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function TeacherDashboard() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { data, error, loading, reload } = useApiData(() =>
    Promise.all([quizApi.list(), quizApi.overview()]),
  );
  const [quizzes, overview] = data ?? [[], null];
  const figures = figuresById(overview);
  const published = quizzes.filter((quiz) => quiz.is_published).length;
  const drafts = quizzes.length - published;
  const stat = (value) => (data ? formatNumber(value) : '—');

  return (
    <>
      <PageHeader
        title={t('teacherDashboard.welcome', { name: user.full_name })}
        subtitle={t('teacherDashboard.subtitle')}
        actions={
          <Link to="/teacher/quizzes/new" className={buttonClass('primary')}>
            <Icon name="add" className="h-[18px] w-[18px]" />
            {t('teacherDashboard.new')}
          </Link>
        }
      />
      {error && <ErrorAlert error={error} onRetry={reload} />}

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5 max-md:[&>:last-child]:col-span-2">
        <StatCard
          icon="groups"
          label={t('teacherDashboard.statStudents')}
          value={stat(overview?.student_count)}
          hint={t('teacherDashboard.statStudentsHint')}
        />
        <StatCard
          icon="quiz"
          label={t('teacherDashboard.statQuizzes')}
          value={stat(quizzes.length)}
          hint={t('teacherDashboard.statDrafts', { count: drafts })}
        />
        <StatCard
          icon="publish"
          label={t('teacherDashboard.statPublished')}
          value={stat(published)}
          hint={t('teacherDashboard.statPublishedHint')}
        />
        <StatCard
          icon="grading"
          label={t('teacherDashboard.statGraded')}
          value={stat(overview?.finished_count)}
          hint={t('teacherDashboard.statGradedHint')}
        />
        <StatCard
          icon="analytics"
          label={t('teacherDashboard.statAverage')}
          value={formatPercent(overview?.average)}
          hint={t('teacherDashboard.statAverageHint')}
        />
      </div>

      {loading && !data && (
        <div className="mt-6">
          <SkeletonCards />
        </div>
      )}
      {data && quizzes.length === 0 && (
        <div className="mt-6">
          <EmptyState
            title={t('teacherDashboard.emptyTitle')}
            action={
              <Link to="/teacher/quizzes/new" className={buttonClass('primary')}>
                {t('teacherDashboard.createFirst')}
              </Link>
            }
          >
            {t('teacherDashboard.emptyBody')}
          </EmptyState>
        </div>
      )}
      {data && quizzes.length > 0 && (
        <>
          <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_304px]">
            <Performance quizzes={quizzes} figures={figures} />
            <RecentResults results={overview.recent} />
          </div>
          <div className="mt-6">
            <QuizTable
              title={t('teacherDashboard.tableTitle')}
              subtitle={t('teacherDashboard.tableBody')}
              quizzes={quizzes.slice(0, SHOWN_QUIZZES)}
              figures={figures}
              action={
                <Link to="/teacher/quizzes" className={`text-sm ${linkClass}`}>
                  {t('teacherDashboard.seeAll')}
                </Link>
              }
            />
          </div>
        </>
      )}
    </>
  );
}
