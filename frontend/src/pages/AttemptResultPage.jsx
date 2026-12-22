import { Link, useLocation, useParams } from 'react-router';
import { attemptApi, quizApi } from '../api/endpoints';
import { HelpTranscript } from '../components/HelpChat';
import { RichText } from '../components/RichText';
import { TutorChat } from '../components/TutorChat';
import { Alert, Badge, ErrorAlert, LoadingBlock, StatCard } from '../components/ui';
import { useApiData } from '../hooks/useApiData';
import { useAuth } from '../hooks/useAuth';
import { useI18n } from '../hooks/useI18n';
import {
  formatDate,
  formatDuration,
  formatNumber,
  formatPercent,
  formatPoints,
} from '../utils/format';
import { DIFFICULTY_COLORS, buttonClass } from '../utils/styles';

const LETTERS = 'ABCDEF';
const RING = 2 * Math.PI * 62;

function ScoreRing({ ratio, label }) {
  return (
    <svg
      width="148"
      height="148"
      viewBox="0 0 148 148"
      role="img"
      aria-label={label}
      className="shrink-0"
    >
      <circle cx="74" cy="74" r="62" fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth="14" />
      <circle
        cx="74"
        cy="74"
        r="62"
        fill="none"
        stroke="#FFB020"
        strokeWidth="14"
        strokeLinecap="round"
        strokeDasharray={RING}
        strokeDashoffset={RING * (1 - ratio)}
        transform="rotate(-90 74 74)"
      />
      <text
        x="74"
        y="84"
        textAnchor="middle"
        fill="#FFFFFF"
        fontFamily="Space Grotesk, sans-serif"
        fontSize="32"
        fontWeight="700"
      >
        {formatPercent(ratio)}
      </text>
    </svg>
  );
}

/** Shown instead of the review while the student can still retry (the API sends no answers). */
function LockedReview({ result }) {
  const { t } = useI18n();
  const left = result.attempts_left ?? 0;
  return (
    <div className="rounded-[20px] border border-gold-200 bg-gold-50 p-6">
      <h3 className="text-lg font-bold text-gold-900">{t('result.lockedTitle')}</h3>
      <p className="mt-2 text-[15px] leading-relaxed text-[#5A3A10]">
        {left > 0 ? t('result.lockedBody', { count: left }) : t('result.lockedRunning')}
      </p>
      <Link to={`/quizzes/${result.quiz_id}/start`} className={`mt-5 ${buttonClass('primary')}`}>
        {left > 0 ? t('result.tryAgain') : t('result.resume')}
      </Link>
    </div>
  );
}

function MiniLeaderboard({ board, title }) {
  const { t } = useI18n();
  if (!board || board.entries.length === 0) return null;
  return (
    <section
      aria-labelledby="board-title"
      className="rounded-[20px] border border-ink-200 bg-white p-5"
    >
      <h2 id="board-title" className="text-[17px] font-bold">
        {title}
      </h2>
      <ol className="mt-3 flex flex-col gap-1.5">
        {board.entries.slice(0, 5).map((entry) => (
          <li
            key={entry.attempt_id}
            className={`flex items-center gap-3 rounded-xl px-3 py-2.5 ${entry.is_me ? 'bg-gold-50' : ''}`}
          >
            <span
              className={`w-8 font-display font-bold ${entry.is_me ? 'text-gold-800' : 'text-ink-500'}`}
            >
              #{entry.rank}
            </span>
            <span className={`min-w-0 flex-1 truncate ${entry.is_me ? 'font-bold' : ''}`}>
              {entry.student_name} {entry.is_me && t('common.you')}
            </span>
            <span className="font-display font-bold tabular-nums">{formatNumber(entry.score)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function AttemptResultPage() {
  const { attemptId } = useParams();
  const location = useLocation();
  const { user } = useAuth();
  const { t } = useI18n();
  const {
    data: result,
    error,
    loading,
    reload,
  } = useApiData(() => attemptApi.result(attemptId), [attemptId]);
  const quizId = result?.quiz_id;
  const { data: board } = useApiData(
    () => (quizId ? quizApi.leaderboard(quizId).catch(() => null) : Promise.resolve(null)),
    [quizId],
  );

  if (loading && !result) return <LoadingBlock label={t('result.loading')} />;
  if (error?.code === 'attempt_in_progress') {
    return (
      <Alert variant="info" title={t('result.inProgressTitle')}>
        {t('result.inProgressBody')}{' '}
        {user.role === 'student' && (
          <Link to={`/attempts/${attemptId}`} className="font-semibold underline">
            {t('result.resume')}
          </Link>
        )}
      </Alert>
    );
  }
  if (error) return <ErrorAlert error={error} onRetry={reload} />;

  const ratio = result.max_score > 0 ? Math.max(0, result.score) / result.max_score : 0;
  const isStudent = user.role === 'student';
  const backLink = isStudent
    ? { to: '/student/attempts', label: t('result.backStudent') }
    : { to: `/teacher/quizzes/${result.quiz_id}/stats`, label: t('result.backTeacher') };
  const myEntry = board?.entries.find((entry) => entry.attempt_id === result.attempt_id);

  function outcome(item) {
    if (item.is_correct === null) return { color: 'slate', label: t('result.isUnanswered') };
    return item.is_correct
      ? { color: 'green', label: t('result.isCorrect') }
      : { color: 'red', label: t('result.isWrong') };
  }

  return (
    <>
      {/* Scoreboard band */}
      <section className="band -mt-[33px] bg-ink-900 pt-7 pb-10 text-white sm:-mt-[41px]">
        <Link to={backLink.to} className="text-sm font-semibold text-ink-300 hover:text-white">
          {backLink.label}
        </Link>
        <div className="mt-5 flex flex-wrap items-center gap-8">
          <ScoreRing
            ratio={ratio}
            label={t('result.scoreAria', { percent: formatPercent(ratio) })}
          />
          <div className="min-w-0 flex-[1_1_300px]">
            <p className="text-[13px] font-bold text-gold-400">
              {t(`status.${result.status}`)} · {formatDate(result.started_at)}
            </p>
            <h1 className="mt-2 text-3xl leading-tight font-bold sm:text-[40px]">
              {result.quiz_title}
            </h1>
            {!isStudent && <p className="mt-1 text-ink-300">{result.student_name}</p>}
            <p className="mt-3 font-display text-5xl leading-none font-bold tabular-nums sm:text-[56px]">
              {formatNumber(result.score)}
              <span className="text-2xl text-ink-400 sm:text-[26px]">
                {' '}
                / {formatNumber(result.max_score)}
              </span>
            </p>
          </div>
          <div className="grid flex-[0_1_380px] grid-cols-2 gap-2.5">
            <StatCard
              tone="glass"
              label={t('result.correct')}
              value={result.correct_count}
              valueClassName="text-[#5CE0A8]"
            />
            <StatCard
              tone="glass"
              label={t('result.wrong')}
              value={result.wrong_count}
              valueClassName="text-[#FF8A99]"
            />
            <StatCard
              tone="glass"
              label={t('result.time')}
              value={formatDuration(result.time_taken_seconds)}
            />
            {myEntry ? (
              <StatCard
                tone="gold"
                label={t('common.leaderboard')}
                value={t('result.rankOf', { rank: myEntry.rank, total: board.entries.length })}
              />
            ) : (
              <StatCard
                tone="glass"
                label={t('result.unanswered')}
                value={result.unanswered_count}
              />
            )}
          </div>
        </div>
      </section>

      <div className="mt-6 space-y-3">
        {location.state?.expired && (
          <Alert variant="warning" title={t('result.expiredTitle')}>
            {t('result.expiredBody')}
          </Alert>
        )}
        {location.state?.automatic && <Alert variant="info">{t('result.automatic')}</Alert>}
      </div>

      <div className="mt-8 flex flex-wrap items-start gap-7">
        <section
          aria-labelledby="review-title"
          className="flex min-w-0 flex-[999_1_520px] flex-col gap-4"
        >
          <h2 id="review-title" className="text-[22px] font-bold">
            {t('result.details')}
          </h2>
          {!result.correction_available && <LockedReview result={result} />}
          {result.items.map((item) => {
            const { color, label } = outcome(item);
            return (
              <article
                key={item.question_id}
                className="rounded-[20px] border border-ink-200 bg-white p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[13px] font-bold text-ink-500">
                    {t('result.question', { n: item.position })} ·{' '}
                    {t(`difficulty.${item.difficulty}`)}
                  </p>
                  <Badge color={color}>
                    {label} · {formatPoints(item.points_awarded)}
                  </Badge>
                </div>
                <RichText text={item.text} className="mt-2.5 text-lg font-semibold" />
                <ul className="mt-3.5 flex flex-col gap-2">
                  {item.choices.map((choice, index) => {
                    let style = 'border border-ink-200 text-ink-700';
                    if (choice.is_correct) style = 'border-2 border-[#12A06E] bg-[#EFFBF5]';
                    else if (choice.selected) style = 'border-2 border-[#E0384B] bg-[#FFF3F4]';
                    return (
                      <li
                        key={choice.id}
                        className={`flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm ${style}`}
                      >
                        <strong className="font-display">{LETTERS[index]}</strong>
                        <RichText text={choice.text} className="flex-1" />
                        {choice.selected && (
                          <span
                            className={`text-xs font-bold ${choice.is_correct ? 'text-[#0B6B49]' : 'text-[#A01B2C]'}`}
                          >
                            {t('result.yourAnswer')}
                          </span>
                        )}
                        {choice.is_correct && (
                          <span className="text-xs font-bold text-[#0B6B49]">
                            {!choice.selected && t('result.correctAnswerLabel')} ✓
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {item.explanation && (
                  <div className="mt-3.5 rounded-xl bg-brand-50 px-3.5 py-3 text-sm leading-relaxed text-ink-800">
                    <RichText text={item.explanation} />
                  </div>
                )}
              </article>
            );
          })}
        </section>

        <aside className="flex min-w-0 flex-[1_1_380px] flex-col gap-5">
          {isStudent && result.correction_available && <TutorChat attemptId={result.attempt_id} />}
          {!isStudent && <HelpTranscript attemptId={result.attempt_id} />}
          <section className="rounded-[20px] border border-ink-200 bg-white p-5">
            <h2 className="text-[17px] font-bold">
              {t(isStudent ? 'result.askTeacher' : 'result.talkToStudent')}
            </h2>
            <p className="mt-1 text-sm text-ink-600">
              {isStudent ? result.teacher_name : result.student_name}
            </p>
            <Link
              to={`/messages/${isStudent ? result.teacher_id : result.student_id}`}
              state={{ quiz: { id: result.quiz_id, title: result.quiz_title } }}
              className={`mt-3 ${buttonClass('secondary')}`}
            >
              {t('result.sendMessage')}
            </Link>
          </section>
          <MiniLeaderboard board={board} title={t('common.leaderboard')} />
          <Link
            to={`/quizzes/${result.quiz_id}/leaderboard`}
            className="text-sm font-semibold text-brand-700 hover:underline"
          >
            {t('result.viewLeaderboard')} →
          </Link>
        </aside>
      </div>
    </>
  );
}
