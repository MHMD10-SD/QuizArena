import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { attemptApi, quizApi } from '../../api/endpoints';
import { Icon } from '../../components/Icon';
import { Button, Card, ErrorAlert, LoadingBlock } from '../../components/ui';
import { useApiData } from '../../hooks/useApiData';
import { useI18n } from '../../hooks/useI18n';
import { formatDuration, formatNumber, formatPoints } from '../../utils/format';
import { buttonClass, linkClass } from '../../utils/styles';

export function QuizStartPage() {
  const { quizId } = useParams();
  const { t } = useI18n();
  const navigate = useNavigate();
  const { data, error, loading, reload } = useApiData(
    () => Promise.all([quizApi.get(quizId), attemptApi.mine()]),
    [quizId],
  );
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState(null);

  async function handleStart() {
    setStarting(true);
    setStartError(null);
    try {
      const session = await attemptApi.start(quizId);
      navigate(`/attempts/${session.attempt_id}`, { replace: true });
    } catch (err) {
      setStartError(err);
      setStarting(false);
    }
  }

  if (loading && !data) return <LoadingBlock />;
  if (error) return <ErrorAlert error={error} onRetry={reload} />;

  const [quiz, attempts] = data;
  const running = attempts.find((a) => a.quiz_id === quiz.id && a.status === 'in_progress');
  const remaining = Math.max(0, quiz.max_attempts - quiz.attempts_used);
  const canStart = Boolean(running) || remaining > 0;
  const drawn = quiz.easy_count + quiz.medium_count + quiz.hard_count > 0;

  const rules = [
    ['timer', t('quizStart.ruleDuration', { duration: formatDuration(quiz.duration_seconds) })],
    [
      'quiz',
      t(drawn ? 'quizStart.ruleQuestionsDrawn' : 'quizStart.ruleQuestions', {
        count: quiz.questions_per_attempt,
      }),
    ],
    [
      'star',
      t('quizStart.ruleScoring', {
        plus: formatPoints(quiz.points_correct),
        minus: formatPoints(-quiz.penalty_wrong),
        max: formatNumber(quiz.max_score),
      }),
    ],
    ['checkCircle', t('quizStart.ruleAutosave')],
    ['history', t('quizStart.ruleAttempts', { left: remaining, max: quiz.max_attempts })],
    quiz.max_attempts > 1 && ['visibility', t('quizStart.ruleReview')],
    quiz.help_enabled && quiz.ai_available && ['info', t('quizStart.ruleHelp')],
  ].filter(Boolean);

  return (
    <div className="mx-auto max-w-2xl">
      <Link
        to="/student/quizzes"
        className={`inline-flex items-center gap-1.5 text-sm ${linkClass}`}
      >
        <Icon name="arrowBack" className="h-[18px] w-[18px]" />
        {t('quizStart.back')}
      </Link>
      <Card className="mt-4 rounded-2xl p-6 sm:p-8">
        <h1 className="text-2xl leading-8 font-semibold break-words text-ink-900">{quiz.title}</h1>
        <p className="mt-1 text-sm text-ink-500">{t('common.by', { name: quiz.owner_name })}</p>
        {quiz.description && (
          <p className="mt-4 text-sm leading-relaxed whitespace-pre-line text-ink-700">
            {quiz.description}
          </p>
        )}

        <ul className="mt-6 space-y-3 rounded-xl bg-ink-100 p-5 text-sm text-ink-700">
          {rules.map(([icon, text]) => (
            <li key={icon} className="flex gap-3">
              <Icon name={icon} className="h-5 w-5 text-link" />
              <span>{text}</span>
            </li>
          ))}
        </ul>

        {startError && (
          <div className="mt-4">
            <ErrorAlert error={startError} title={t('quizStart.startFailed')} />
          </div>
        )}
        <div className="mt-6 flex flex-wrap justify-between gap-3">
          <Link
            to={`/messages/${quiz.owner_id}`}
            state={{ quiz: { id: quiz.id, title: quiz.title } }}
            className={buttonClass('secondary', 'lg')}
          >
            <Icon name="chat" />
            {t('messages.writeTeacher')}
          </Link>
          <Button
            size="lg"
            onClick={handleStart}
            loading={starting}
            disabled={!canStart}
            className="max-sm:w-full"
          >
            {running
              ? t('quizStart.resumeButton')
              : canStart
                ? t('quizStart.startButton')
                : t('quizStart.exhausted')}
          </Button>
        </div>
      </Card>
    </div>
  );
}
