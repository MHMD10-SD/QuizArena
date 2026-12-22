import { useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { attemptApi, quizApi } from '../api/endpoints';
import { HelpTranscript } from '../components/HelpChat';
import { Icon } from '../components/Icon';
import { MiniLeaderboard } from '../components/MiniLeaderboard';
import { RichText } from '../components/RichText';
import { TutorChat } from '../components/TutorChat';
import {
  Alert,
  Badge,
  Card,
  ErrorAlert,
  LoadingBlock,
  PageHeader,
  ProgressBar,
  SectionTitle,
  Segmented,
  StatCard,
} from '../components/ui';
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
import { ratioOf } from '../utils/results';
import { DIFFICULTY_COLORS, STATUS_COLORS, buttonClass, rateTone } from '../utils/styles';

const LETTERS = 'ABCDEF';

const OUTCOMES = {
  correct: { color: 'green', icon: 'checkCircle', label: 'result.isCorrect' },
  wrong: { color: 'red', icon: 'cancel', label: 'result.isWrong' },
  unanswered: { color: 'slate', label: 'result.isUnanswered' },
};

function outcomeOf(item) {
  if (item.is_correct === null) return 'unanswered';
  return item.is_correct ? 'correct' : 'wrong';
}

/** Shown instead of the review while the student can still retry (the API sends no answers). */
function LockedReview({ result }) {
  const { t } = useI18n();
  const left = result.attempts_left ?? 0;
  return (
    <div className="rounded-xl bg-warn-soft p-6 text-warn">
      <h3 className="flex items-center gap-2 text-lg font-semibold">
        <Icon name="lock" /> {t('result.lockedTitle')}
      </h3>
      <p className="mt-2 text-sm leading-relaxed">
        {left > 0 ? t('result.lockedBody', { count: left }) : t('result.lockedRunning')}
      </p>
      <Link to={`/quizzes/${result.quiz_id}/start`} className={`mt-5 ${buttonClass('primary')}`}>
        {left > 0 ? t('result.tryAgain') : t('result.resume')}
      </Link>
    </div>
  );
}

/** One choice of the review: green for the right one, red for a wrong pick. */
function ReviewChoice({ letter, choice }) {
  const { t } = useI18n();
  let style = 'bg-ink-50 text-ink-700';
  if (choice.is_correct) style = 'bg-good-soft text-good';
  else if (choice.selected) style = 'bg-bad-soft text-bad';
  const labels = [
    choice.selected && t('result.yourAnswer'),
    choice.is_correct && t('result.correctAnswerLabel'),
  ].filter(Boolean);
  return (
    <li className={`flex items-center gap-3 rounded-lg px-4 py-3 text-sm ${style}`}>
      <span className="min-w-0 flex-1">
        {labels.length > 0 && (
          <span className="mb-0.5 block text-xs font-medium">{labels.join(' · ')}</span>
        )}
        <span className="flex gap-2">
          <span className="font-medium">{letter}.</span>
          <RichText text={choice.text} className="flex-1" />
        </span>
      </span>
      {choice.is_correct && <Icon name="checkCircle" />}
      {choice.selected && !choice.is_correct && <Icon name="cancel" />}
    </li>
  );
}

function ReviewItem({ item }) {
  const { t } = useI18n();
  const outcome = outcomeOf(item);
  const { color, icon, label } = OUTCOMES[outcome];
  return (
    <Card
      as="article"
      className={`rounded-2xl p-5 sm:p-6 ${outcome === 'wrong' ? 'border-bad-strong/60' : ''}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <Badge color={color} icon={icon}>
            {t(label)}
          </Badge>
          <span className="text-xs font-medium text-ink-500">
            {t('result.question', { n: item.position })}
          </span>
          <Badge color={DIFFICULTY_COLORS[item.difficulty]}>
            {t(`difficulty.${item.difficulty}`)}
          </Badge>
        </div>
        <span
          className={`text-sm font-medium ${
            { correct: 'text-good', wrong: 'text-bad', unanswered: 'text-ink-500' }[outcome]
          }`}
        >
          {t('result.itemPoints', {
            points: formatPoints(item.points_awarded),
            count: Math.abs(item.points_awarded),
          })}
        </span>
      </div>
      <h3 className="mt-3.5 leading-6 font-semibold text-ink-900">
        <RichText text={item.text} />
      </h3>
      <ul className="mt-3.5 grid gap-2.5 sm:grid-cols-2">
        {item.choices.map((choice, index) => (
          <ReviewChoice key={choice.id} letter={LETTERS[index]} choice={choice} />
        ))}
      </ul>
      {item.explanation && (
        <div className="mt-3.5 rounded-lg bg-ink-100 px-4 py-3 text-sm leading-relaxed text-ink-900">
          <strong className="font-medium">{t('result.explanation')}</strong>
          <RichText text={item.explanation} />
        </div>
      )}
    </Card>
  );
}

function Review({ result }) {
  const { t } = useI18n();
  const [filter, setFilter] = useState('all');
  const count = (outcome) => result.items.filter((item) => outcomeOf(item) === outcome).length;
  const filters = [
    { id: 'all', label: `${t('common.all')} (${result.items.length})` },
    ...Object.entries(OUTCOMES).map(([id, { label }]) => ({
      id,
      label: `${t(label)} (${count(id)})`,
    })),
  ].filter((item) => item.id === 'all' || count(item.id) > 0);

  return (
    <section aria-labelledby="review-title" className="flex min-w-0 flex-col gap-4">
      <SectionTitle
        id="review-title"
        title={t('result.details')}
        subtitle={result.correction_available ? t('result.detailsBody') : undefined}
      >
        {result.correction_available && (
          <Segmented
            role="group"
            label={t('result.filterLabel')}
            items={filters}
            value={filter}
            onChange={setFilter}
          />
        )}
      </SectionTitle>
      {!result.correction_available && <LockedReview result={result} />}
      {result.items
        .filter((item) => filter === 'all' || outcomeOf(item) === filter)
        .map((item) => (
          <ReviewItem key={item.question_id} item={item} />
        ))}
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

  const ratio = ratioOf(result);
  const isStudent = user.role === 'student';
  const back = isStudent
    ? { to: '/student/attempts', label: t('nav.myResults') }
    : { to: `/teacher/quizzes/${result.quiz_id}/stats`, label: t('common.statistics') };
  const entry = board?.entries.find((row) => row.attempt_id === result.attempt_id);
  const graded = result.correct_count + result.wrong_count + result.unanswered_count;

  return (
    <>
      <nav
        aria-label={t('nav.breadcrumb')}
        className="mb-2 flex flex-wrap items-center gap-1.5 text-xs font-medium text-ink-500"
      >
        <Link to={back.to} className="hover:text-ink-900 hover:underline">
          {back.label}
        </Link>
        <Icon name="chevronRight" className="h-4 w-4" />
        <span>{result.quiz_title}</span>
      </nav>
      <PageHeader
        title={result.quiz_title}
        subtitle={[!isStudent && result.student_name, formatDate(result.started_at)]
          .filter(Boolean)
          .join(' · ')}
        actions={
          <Link to={`/quizzes/${result.quiz_id}/leaderboard`} className={buttonClass('secondary')}>
            <Icon name="leaderboard" />
            {t('result.viewLeaderboard')}
          </Link>
        }
      />

      <div className="space-y-3 [&:not(:empty)]:mb-6">
        {location.state?.expired && (
          <Alert variant="warning" title={t('result.expiredTitle')}>
            {t('result.expiredBody')}
          </Alert>
        )}
        {location.state?.automatic && <Alert variant="info">{t('result.automatic')}</Alert>}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Card className="flex flex-col rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <Badge color={STATUS_COLORS[result.status]}>{t(`status.${result.status}`)}</Badge>
            {entry && (
              <span className="text-xs font-medium text-ink-500">
                {t('result.rankOf', { rank: entry.rank, total: board.entries.length })}
              </span>
            )}
          </div>
          <div className="mt-3 flex flex-wrap items-end gap-x-4 gap-y-1">
            <p className="text-5xl leading-14 font-bold tracking-tight text-ink-900 tabular-nums">
              {formatPercent(ratio)}
            </p>
            <p className="pb-1.5 text-sm text-ink-500">
              {t('result.pointsEarned', {
                score: formatNumber(result.score),
                max: formatNumber(result.max_score),
              })}
            </p>
          </div>
          <ProgressBar share={ratio} color={rateTone(ratio)} className="mt-4 h-2.5" />
        </Card>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <StatCard
            label={t('result.correct')}
            value={result.correct_count}
            valueClassName="text-good"
            hint={t('result.outOf', { total: graded })}
          />
          <StatCard
            label={t('result.wrong')}
            value={result.wrong_count}
            valueClassName={result.wrong_count > 0 ? 'text-bad' : ''}
          />
          <StatCard label={t('result.unanswered')} value={result.unanswered_count} />
          <StatCard
            label={t('result.time')}
            value={formatDuration(result.time_taken_seconds)}
            valueClassName="text-ink-900 !text-lg"
          />
        </div>
      </div>

      <div className="mt-8 grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_336px]">
        <Review key={result.attempt_id} result={result} />
        <aside className="flex min-w-0 flex-col gap-6">
          {isStudent && result.correction_available && <TutorChat attemptId={result.attempt_id} />}
          {!isStudent && <HelpTranscript attemptId={result.attempt_id} />}
          <Card as="section">
            <h2 className="leading-6 font-semibold text-ink-900">
              {t(isStudent ? 'result.askTeacher' : 'result.talkToStudent')}
            </h2>
            <p className="text-sm text-ink-500">
              {isStudent ? result.teacher_name : result.student_name}
            </p>
            <Link
              to={`/messages/${isStudent ? result.teacher_id : result.student_id}`}
              state={{ quiz: { id: result.quiz_id, title: result.quiz_title } }}
              className={`mt-4 ${buttonClass('secondary')}`}
            >
              <Icon name="chat" />
              {t('result.sendMessage')}
            </Link>
          </Card>
          <MiniLeaderboard board={board} />
        </aside>
      </div>
    </>
  );
}
