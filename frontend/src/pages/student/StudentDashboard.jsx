import { Link } from 'react-router';
import { attemptApi, quizApi } from '../../api/endpoints';
import {
  Badge,
  DifficultyMix,
  EmptyState,
  ErrorAlert,
  PageHeader,
  SkeletonCards,
  StatCard,
} from '../../components/ui';
import { useApiData } from '../../hooks/useApiData';
import { useAuth } from '../../hooks/useAuth';
import { useI18n } from '../../hooks/useI18n';
import { buttonClass } from '../../utils/styles';
import {
  formatDate,
  formatDuration,
  formatNumber,
  formatPercent,
  formatPoints,
} from '../../utils/format';

function ratio(attempt) {
  return attempt.max_score > 0 ? Math.max(0, attempt.score) / attempt.max_score : 0;
}

function percentTone(value) {
  if (value >= 0.7) return 'bg-[#DDF5EB] text-[#0B6B49]';
  if (value >= 0.4) return 'bg-gold-100 text-gold-800';
  return 'bg-[#FDE7EA] text-[#A01B2C]';
}

function QuizCard({ quiz, runningAttempt }) {
  const { t } = useI18n();
  const exhausted = !runningAttempt && quiz.attempts_used >= quiz.max_attempts;
  const drawn = quiz.easy_count + quiz.medium_count + quiz.hard_count > 0;
  const mix = drawn
    ? { easy: quiz.easy_count, medium: quiz.medium_count, hard: quiz.hard_count }
    : quiz.questions_by_difficulty;

  return (
    <article
      className={`flex flex-col gap-4 rounded-[20px] bg-white p-5 sm:p-6 ${
        runningAttempt ? 'ring-3 ring-gold-400' : 'border border-ink-200'
      }`}
    >
      <div className="flex min-h-7 items-center justify-between gap-2">
        <span className="text-xs text-ink-500">{t('common.by', { name: quiz.owner_name })}</span>
        {runningAttempt && <Badge color="amber">{t('studentDashboard.inProgress')}</Badge>}
      </div>
      <div>
        <h3 className="text-[22px] leading-tight font-bold">{quiz.title}</h3>
        {quiz.description && (
          <p className="mt-2.5 line-clamp-3 text-sm leading-relaxed text-ink-700">
            {quiz.description}
          </p>
        )}
      </div>
      <dl className="grid grid-cols-3 gap-2 rounded-2xl bg-ink-50 p-3.5">
        {[
          ['studentDashboard.duration', formatDuration(quiz.duration_seconds)],
          [
            'studentDashboard.scoring',
            `${formatPoints(quiz.points_correct)} / ${formatPoints(-quiz.penalty_wrong)}`,
          ],
          [
            'studentDashboard.attempts',
            `${formatNumber(quiz.attempts_used)} / ${quiz.max_attempts}`,
          ],
        ].map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-[11px] font-semibold text-ink-500">{t(label)}</dt>
            <dd className="mt-1 font-display text-lg font-bold">{value}</dd>
          </div>
        ))}
      </dl>
      <DifficultyMix
        {...mix}
        label={
          drawn
            ? t('studentDashboard.mixDrawn', mix)
            : t('studentDashboard.mixAll', { count: quiz.questions_per_attempt })
        }
      />
      <div className="mt-auto flex gap-2.5">
        {runningAttempt ? (
          <Link to={`/attempts/${runningAttempt}`} className={`flex-1 ${buttonClass('primary')}`}>
            {t('studentDashboard.resume')}
          </Link>
        ) : exhausted ? (
          <span className="flex min-h-11 flex-1 items-center justify-center rounded-xl bg-ink-100 px-4 text-sm font-semibold text-ink-500">
            {t('studentDashboard.exhausted')}
          </span>
        ) : (
          <Link to={`/quizzes/${quiz.id}/start`} className={`flex-1 ${buttonClass('primary')}`}>
            {t('studentDashboard.start')}
          </Link>
        )}
        <Link to={`/quizzes/${quiz.id}/leaderboard`} className={buttonClass('secondary')}>
          {t('common.leaderboard')}
        </Link>
      </div>
    </article>
  );
}

export function StudentDashboard() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { data, error, loading, reload } = useApiData(() =>
    Promise.all([quizApi.list(), attemptApi.mine()]),
  );

  const [quizzes, attempts] = data ?? [[], []];
  const running = new Map(
    attempts.filter((a) => a.status === 'in_progress').map((a) => [a.quiz_id, a.attempt_id]),
  );
  const finished = attempts.filter((a) => a.status !== 'in_progress' && a.score !== null);
  const best = finished.reduce((top, a) => (top === null || ratio(a) > ratio(top) ? a : top), null);
  const open = quizzes.filter((q) => running.has(q.id) || q.attempts_used < q.max_attempts);
  const firstName = user.full_name.split(/\s+/)[0];
  // What can be done now comes first: running quiz, then open ones, then finished ones.
  const order = (quiz) => (running.has(quiz.id) ? 0 : open.includes(quiz) ? 1 : 2);
  const sorted = [...quizzes].sort((a, b) => order(a) - order(b));

  return (
    <>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-x-6 sm:mb-10">
        <div className="min-w-0 flex-[1_1_420px]">
          <PageHeader
            eyebrow={t('studentDashboard.welcome', { name: firstName })}
            title={t('studentDashboard.title')}
            subtitle={t('studentDashboard.subtitle')}
          />
        </div>
        <div className="grid max-w-md flex-[1_1_340px] grid-cols-3 gap-2.5 sm:mb-8 sm:gap-3">
          <StatCard label={t('studentDashboard.statOpen')} value={data ? open.length : '—'} />
          <StatCard
            label={t('studentDashboard.statBest')}
            value={best ? formatPercent(ratio(best)) : '—'}
          />
          <StatCard
            tone="dark"
            label={t('studentDashboard.statDone')}
            value={data ? finished.length : '—'}
            valueClassName="text-gold-400"
          />
        </div>
      </div>

      {error && <ErrorAlert error={error} onRetry={reload} />}

      <div className="flex flex-wrap items-start gap-7">
        <section aria-labelledby="open-title" className="min-w-0 flex-[999_1_560px]">
          <h2 id="open-title" className="mb-4 text-[22px] font-bold">
            {t('studentDashboard.openTitle')}
          </h2>
          {loading && !data && <SkeletonCards />}
          {data && quizzes.length === 0 && (
            <EmptyState title={t('studentDashboard.emptyTitle')}>
              {t('studentDashboard.emptyBody')}
            </EmptyState>
          )}
          {data && quizzes.length > 0 && (
            <div className="grid gap-5 [grid-template-columns:repeat(auto-fit,minmax(300px,1fr))]">
              {sorted.map((quiz) => (
                <QuizCard key={quiz.id} quiz={quiz} runningAttempt={running.get(quiz.id)} />
              ))}
            </div>
          )}
        </section>

        <aside
          aria-labelledby="recent-title"
          className="min-w-0 flex-[1_1_300px] rounded-[20px] border border-ink-200 bg-white p-6"
        >
          <h2 id="recent-title" className="text-lg font-bold">
            {t('studentDashboard.recentTitle')}
          </h2>
          {!data ? (
            <div className="mt-4 h-16 animate-pulse rounded-xl bg-ink-100" aria-hidden="true" />
          ) : finished.length === 0 ? (
            <p className="mt-3 text-sm text-ink-500">{t('studentDashboard.recentEmpty')}</p>
          ) : (
            <ul className="mt-4 flex flex-col gap-1.5">
              {finished.slice(0, 4).map((attempt) => (
                <li key={attempt.attempt_id}>
                  <Link
                    to={`/attempts/${attempt.attempt_id}/result`}
                    className="flex items-center gap-3 rounded-xl bg-ink-50 p-3 transition-colors hover:bg-brand-50"
                  >
                    <span
                      className={`flex h-11 w-12 shrink-0 items-center justify-center rounded-xl font-display text-sm font-bold ${percentTone(ratio(attempt))}`}
                    >
                      {formatPercent(ratio(attempt))}
                    </span>
                    <span className="min-w-0 flex-1">
                      <strong className="line-clamp-2 block text-sm">{attempt.quiz_title}</strong>
                      <span className="mt-0.5 block text-xs text-ink-500">
                        {formatDate(attempt.started_at)}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-5 rounded-2xl bg-ink-900 p-4 text-white">
            <p className="text-[13px] font-semibold text-gold-400">
              {t('studentDashboard.tutorTitle')}
            </p>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-200">
              {t('studentDashboard.tutorBody')}
            </p>
            {finished[0] && (
              <Link
                to={`/attempts/${finished[0].attempt_id}/result`}
                className="mt-3 inline-block text-sm font-semibold text-white underline-offset-4 hover:underline"
              >
                {t('studentDashboard.tutorLink')} →
              </Link>
            )}
          </div>
        </aside>
      </div>
    </>
  );
}
