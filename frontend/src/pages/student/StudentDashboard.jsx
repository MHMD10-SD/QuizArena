import { Link } from 'react-router';
import { attemptApi, quizApi } from '../../api/endpoints';
import { MiniLeaderboard } from '../../components/MiniLeaderboard';
import { AttemptsTable } from '../../components/student/AttemptsTable';
import { QuizCard } from '../../components/student/QuizCard';
import {
  EmptyState,
  ErrorAlert,
  PageHeader,
  SectionTitle,
  SkeletonCards,
  StatCard,
} from '../../components/ui';
import { useApiData } from '../../hooks/useApiData';
import { useAuth } from '../../hooks/useAuth';
import { useI18n } from '../../hooks/useI18n';
import { formatNumber, formatPercent } from '../../utils/format';
import { quizState, runningAttempts, sortQuizzes, studentFigures } from '../../utils/results';
import { linkClass } from '../../utils/styles';

const SHOWN_QUIZZES = 4;
const SHOWN_RESULTS = 5;

export function StudentDashboard() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { data, error, loading, reload } = useApiData(() =>
    Promise.all([quizApi.list(), attemptApi.mine()]),
  );
  const [quizzes, attempts] = data ?? [[], []];
  const running = runningAttempts(attempts);
  const figures = studentFigures(attempts);
  const open = sortQuizzes(quizzes, running).filter(
    (quiz) => quizState(quiz, running.get(quiz.id)) !== 'done',
  );

  // Ranking on the last finished quiz (null once it is closed to students).
  const lastQuiz = figures.finished[0]?.quiz_id;
  const { data: board } = useApiData(
    () => (lastQuiz ? quizApi.leaderboard(lastQuiz).catch(() => null) : Promise.resolve(null)),
    [lastQuiz],
  );
  const me = board?.entries.find((entry) => entry.is_me);

  const stat = (value) => (data ? value : '—');
  return (
    <>
      <PageHeader
        title={t('studentDashboard.welcome', { name: user.full_name })}
        subtitle={data ? t('studentDashboard.subtitle', { count: open.length }) : ' '}
      />
      {error && <ErrorAlert error={error} onRetry={reload} />}

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5 max-md:[&>:last-child]:col-span-2">
        <StatCard
          icon="assignment"
          label={t('studentDashboard.statOpen')}
          value={stat(open.length)}
          hint={
            running.size > 0
              ? t('studentDashboard.statRunning', { count: running.size })
              : t('studentDashboard.statOpenHint')
          }
          hintTone={running.size > 0 ? 'warn' : 'muted'}
        />
        <StatCard
          icon="done"
          label={t('studentDashboard.statDone')}
          value={stat(figures.quizzes)}
          hint={t('studentDashboard.statDoneHint', { count: figures.finished.length })}
        />
        <StatCard
          icon="star"
          label={t('studentDashboard.statAverage')}
          value={formatPercent(figures.average)}
          hint={
            figures.best === null
              ? t('studentDashboard.statNone')
              : t('studentDashboard.statBest', { best: formatPercent(figures.best) })
          }
          hintTone={figures.best === null ? 'muted' : 'good'}
        />
        <StatCard
          icon="trophy"
          label={t('studentDashboard.statRank')}
          value={
            me ? t('studentDashboard.rankOf', { rank: me.rank, total: board.entries.length }) : '—'
          }
          hint={board?.quiz_title ?? t('studentDashboard.statNone')}
        />
        <StatCard
          icon="stars"
          label={t('studentDashboard.statPoints')}
          value={stat(formatNumber(figures.points))}
          hint={t('studentDashboard.statPointsHint')}
        />
      </div>

      <div
        className={`mt-6 grid items-start gap-6 ${board ? 'xl:grid-cols-[minmax(0,1fr)_304px]' : ''}`}
      >
        <section aria-labelledby="open-title" className="min-w-0">
          <SectionTitle id="open-title" title={t('studentDashboard.openTitle')}>
            <Link to="/student/quizzes" className={`text-sm ${linkClass}`}>
              {t('studentDashboard.seeAll')}
            </Link>
          </SectionTitle>
          <div className="mt-4">
            {loading && !data && <SkeletonCards />}
            {data && open.length === 0 && (
              <EmptyState
                title={t(
                  quizzes.length === 0
                    ? 'studentDashboard.emptyTitle'
                    : 'studentDashboard.allDoneTitle',
                )}
              >
                {t(
                  quizzes.length === 0
                    ? 'studentDashboard.emptyBody'
                    : 'studentDashboard.allDoneBody',
                )}
              </EmptyState>
            )}
            {open.length > 0 && (
              <div className="grid gap-4 md:grid-cols-2 md:[&>:only-child]:col-span-2">
                {open.slice(0, SHOWN_QUIZZES).map((quiz) => (
                  <QuizCard key={quiz.id} quiz={quiz} running={running.get(quiz.id)} />
                ))}
              </div>
            )}
          </div>
        </section>
        <MiniLeaderboard board={board} />
      </div>

      {attempts.length > 0 && (
        <div className="mt-6">
          <AttemptsTable
            title={t('studentDashboard.recentTitle')}
            attempts={attempts.slice(0, SHOWN_RESULTS)}
            action={
              <Link to="/student/attempts" className={`text-sm ${linkClass}`}>
                {t('studentDashboard.seeAll')}
              </Link>
            }
          />
        </div>
      )}
    </>
  );
}
