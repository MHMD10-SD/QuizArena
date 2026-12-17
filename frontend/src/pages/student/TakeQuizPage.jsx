import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { attemptApi } from '../../api/endpoints';
import { Alert, Badge, Button, ErrorAlert, LoadingBlock } from '../../components/ui';
import { useApiData } from '../../hooks/useApiData';
import { useI18n } from '../../hooks/useI18n';
import { formatClock, formatNumber } from '../../utils/format';
import { DIFFICULTY_COLORS } from '../../utils/styles';

const LETTERS = 'ABCDEF';
const FINISHED_CODES = new Set(['attempt_finished', 'attempt_expired']);

function isAnswered(choiceId) {
  return choiceId !== null && choiceId !== undefined;
}

export function TakeQuizPage() {
  const { attemptId } = useParams();
  const { t } = useI18n();
  const {
    data: session,
    error,
    loading,
    reload,
  } = useApiData(() => attemptApi.session(attemptId), [attemptId]);

  if (error && FINISHED_CODES.has(error.code)) {
    return <Navigate to={`/attempts/${attemptId}/result`} replace />;
  }
  if (loading && !session) return <LoadingBlock label={t('take.loading')} />;
  if (error) return <ErrorAlert error={error} onRetry={reload} />;
  return <QuizRunner key={session.attempt_id} session={session} />;
}

function QuizRunner({ session }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const questions = session.questions;
  const [current, setCurrent] = useState(0);
  const [answers, setAnswers] = useState(() =>
    Object.fromEntries(questions.map((q) => [q.question_id, q.selected_choice_id])),
  );
  const [saveState, setSaveState] = useState({});
  const [remaining, setRemaining] = useState(session.remaining_seconds);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const finishedRef = useRef(false);
  const answersRef = useRef(answers);
  const submitRef = useRef(null);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  const goToResult = useCallback(
    (state) => {
      finishedRef.current = true;
      navigate(`/attempts/${session.attempt_id}/result`, { replace: true, state });
    },
    [navigate, session.attempt_id],
  );

  const submit = useCallback(
    async (automatic) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      setSubmitting(true);
      setSubmitError(null);
      const payload = Object.entries(answersRef.current).map(([questionId, choiceId]) => ({
        question_id: Number(questionId),
        choice_id: choiceId ?? null,
      }));
      try {
        await attemptApi.submit(session.attempt_id, payload);
        goToResult({ automatic });
      } catch (error) {
        if (error.code === 'attempt_expired') goToResult({ expired: true });
        else if (error.code === 'attempt_finished') goToResult({});
        else {
          finishedRef.current = false;
          setSubmitting(false);
          setSubmitError(error);
        }
      }
    },
    [goToResult, session.attempt_id],
  );

  useEffect(() => {
    submitRef.current = submit;
  }, [submit]);

  // Countdown based on the SERVER's remaining time (no dependency on the client clock).
  useEffect(() => {
    const mountedAt = performance.now();
    const initial = session.remaining_seconds;
    const timer = setInterval(() => {
      const left = initial - (performance.now() - mountedAt) / 1000;
      setRemaining(Math.max(0, left));
      if (left <= 0 && !finishedRef.current) submitRef.current?.(true);
    }, 250);
    return () => clearInterval(timer);
  }, [session.remaining_seconds]);

  // Warn before leaving the page while the attempt is running.
  useEffect(() => {
    function onBeforeUnload(event) {
      if (finishedRef.current) return;
      event.preventDefault();
      event.returnValue = '';
    }
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  async function selectChoice(questionId, choiceId) {
    if (finishedRef.current) return;
    const next = answers[questionId] === choiceId ? null : choiceId; // click again to clear
    setAnswers((previous) => ({ ...previous, [questionId]: next }));
    setSaveState((previous) => ({ ...previous, [questionId]: 'saving' }));
    try {
      await attemptApi.saveAnswer(session.attempt_id, questionId, next);
      setSaveState((previous) => ({ ...previous, [questionId]: 'saved' }));
    } catch (error) {
      if (FINISHED_CODES.has(error.code)) {
        goToResult({ expired: error.code === 'attempt_expired' });
        return;
      }
      // The answer stays selected locally and will be sent with the final submission.
      setSaveState((previous) => ({ ...previous, [questionId]: 'error' }));
    }
  }

  function handleManualSubmit() {
    const unanswered = questions.filter((q) => !isAnswered(answers[q.question_id])).length;
    const message =
      unanswered > 0 ? t('take.confirmUnanswered', { count: unanswered }) : t('take.confirmSubmit');
    if (window.confirm(message)) submit(false);
  }

  const question = questions[current];
  const answeredCount = questions.filter((q) => isAnswered(answers[q.question_id])).length;
  const urgent = remaining <= 60;
  const status = saveState[question.question_id];
  const elapsedShare = Math.min(1, Math.max(0, remaining / session.duration_seconds));

  // Keyboard: A-F picks a choice of the current question (ignored while typing in a field).
  const keyHandlerRef = useRef(null);
  useEffect(() => {
    keyHandlerRef.current = (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey || submitting) return;
      const tag = event.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const index = LETTERS.indexOf(event.key.toUpperCase());
      const choice = index >= 0 ? question.choices[index] : null;
      if (choice) {
        event.preventDefault();
        selectChoice(question.question_id, choice.id);
      }
    };
  });
  useEffect(() => {
    const listener = (event) => keyHandlerRef.current?.(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  return (
    <div className="-mt-8 sm:-mt-10">
      {/* Sticky status bar */}
      <div className="sticky top-0 z-10 -mx-4 mb-8 border-b border-ink-200 bg-white/95 px-4 pt-3.5 pb-3 backdrop-blur sm:-mx-8 sm:px-8">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <div className="min-w-0 flex-[1_1_260px]">
            <p className="truncate font-display text-lg font-bold">{session.quiz_title}</p>
            <p className="text-[13px] text-ink-500">
              {t('take.progress', {
                answered: answeredCount,
                total: questions.length,
                plus: formatNumber(session.points_correct),
                minus: formatNumber(session.penalty_wrong),
              })}
            </p>
          </div>
          <div
            className={`flex items-center gap-3 rounded-full py-1.5 pr-4 pl-1.5 text-white ${
              urgent ? 'bg-red-700' : 'bg-ink-900'
            } ${remaining <= 10 && remaining > 0 ? 'animate-pulse' : ''}`}
            role="timer"
            aria-live="off"
            aria-label={t('take.timerLabel')}
          >
            <svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
              <circle
                cx="20"
                cy="20"
                r="16"
                fill="none"
                stroke="rgba(255,255,255,0.16)"
                strokeWidth="4"
              />
              <circle
                cx="20"
                cy="20"
                r="16"
                fill="none"
                stroke="#FFB020"
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray="100.5"
                strokeDashoffset={100.5 * (1 - elapsedShare)}
                transform="rotate(-90 20 20)"
              />
            </svg>
            <span className="font-display text-[26px] font-bold tracking-wide tabular-nums">
              {formatClock(remaining)}
            </span>
          </div>
          <Button onClick={handleManualSubmit} loading={submitting} variant="success" size="lg">
            {t('take.submit')}
          </Button>
        </div>
        <div
          className="mt-3 grid gap-1.5"
          style={{ gridTemplateColumns: `repeat(${questions.length}, minmax(0, 1fr))` }}
          aria-hidden="true"
        >
          {questions.map((q, index) => (
            <span
              key={q.question_id}
              className={`h-1.5 rounded-full ${
                index === current
                  ? 'bg-ink-900'
                  : isAnswered(answers[q.question_id])
                    ? 'bg-brand-600'
                    : 'bg-ink-200'
              }`}
            />
          ))}
        </div>
      </div>

      <div className="space-y-4">
        {submitting && <Alert variant="info">{t('take.submitting')}</Alert>}
        {submitError && (
          <ErrorAlert
            error={submitError}
            title={t('take.submitFailed')}
            onRetry={() => submit(false)}
          />
        )}
        {urgent && remaining > 0 && !submitting && (
          <Alert variant="warning">{t('take.lastMinute')}</Alert>
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-start gap-7">
        {/* Question */}
        <section
          aria-labelledby="question-title"
          className="min-w-0 flex-[999_1_560px] rounded-3xl border border-ink-200 bg-white p-6 sm:p-9"
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <p className="text-sm font-bold tracking-[0.04em] text-brand-600 uppercase">
              {t('take.questionOf', { n: current + 1, total: questions.length })}
            </p>
            <div className="flex items-center gap-2.5">
              {status === 'saving' && (
                <span className="text-[13px] text-ink-500">{t('take.saving')}</span>
              )}
              {status === 'saved' && (
                <span className="text-[13px] font-semibold text-[#0B7A53]">{t('take.saved')}</span>
              )}
              {status === 'error' && (
                <span className="text-[13px] text-gold-900">{t('take.saveError')}</span>
              )}
              <Badge color={DIFFICULTY_COLORS[question.difficulty]}>
                {t(`difficulty.${question.difficulty}`)}
              </Badge>
            </div>
          </div>
          <h1
            id="question-title"
            className="mt-4 text-2xl leading-snug font-bold whitespace-pre-line sm:text-[30px]"
          >
            {question.text}
          </h1>

          <div
            className="mt-7 flex flex-col gap-3"
            role="radiogroup"
            aria-labelledby="question-title"
          >
            {question.choices.map((choice, index) => {
              const selected = answers[question.question_id] === choice.id;
              return (
                <button
                  key={choice.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={`${LETTERS[index]}. ${choice.text}`}
                  disabled={submitting}
                  onClick={() => selectChoice(question.question_id, choice.id)}
                  className={`flex min-h-16 w-full items-center gap-4 rounded-2xl border-2 px-4.5 py-3.5 text-left text-[17px] font-medium transition ${
                    selected
                      ? 'border-brand-600 bg-brand-50'
                      : 'border-ink-200 bg-white hover:border-brand-300 hover:bg-ink-50'
                  }`}
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] font-display text-base font-bold ${
                      selected ? 'bg-brand-600 text-white' : 'bg-ink-100 text-ink-700'
                    }`}
                  >
                    {LETTERS[index]}
                  </span>
                  <span className="flex-1 text-ink-900">{choice.text}</span>
                </button>
              );
            })}
          </div>
          <p className="mt-3.5 text-[13px] text-ink-500">
            {t('take.clearHint')}{' '}
            {t('take.keysHint', { last: LETTERS[question.choices.length - 1] })}
          </p>

          <div className="mt-8 flex justify-between gap-3">
            <Button
              variant="secondary"
              onClick={() => setCurrent((c) => c - 1)}
              disabled={current === 0}
            >
              {t('take.previous')}
            </Button>
            {current < questions.length - 1 ? (
              <Button onClick={() => setCurrent((c) => c + 1)}>{t('take.next')}</Button>
            ) : (
              <Button variant="success" onClick={handleManualSubmit} loading={submitting}>
                {t('take.finish')}
              </Button>
            )}
          </div>
        </section>

        <aside className="flex min-w-0 flex-[1_1_280px] flex-col gap-5">
          <nav
            aria-label={t('take.goTo')}
            className="rounded-[20px] border border-ink-200 bg-white p-5"
          >
            <p className="font-display text-base font-bold">{t('take.navTitle')}</p>
            <div className="mt-3.5 grid grid-cols-5 gap-2">
              {questions.map((q, index) => {
                const answered = isAnswered(answers[q.question_id]);
                return (
                  <button
                    key={q.question_id}
                    type="button"
                    onClick={() => setCurrent(index)}
                    aria-current={index === current ? 'step' : undefined}
                    aria-label={t(answered ? 'take.navAnswered' : 'take.navOpen', { n: index + 1 })}
                    className={`h-12 rounded-xl border-2 font-display text-base font-bold transition ${
                      answered
                        ? 'border-brand-600 bg-brand-600 text-white'
                        : 'border-ink-300 bg-white text-ink-700 hover:bg-ink-50'
                    } ${index === current ? 'ring-2 ring-ink-900 ring-offset-2' : ''}`}
                  >
                    {index + 1}
                  </button>
                );
              })}
            </div>
            <div className="mt-3.5 flex gap-4 text-xs text-ink-500">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-[3px] bg-brand-600" />
                {t('take.legendAnswered')}
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-[3px] border-2 border-ink-300" />
                {t('take.legendOpen')}
              </span>
            </div>
          </nav>
          <div className="rounded-[20px] border border-gold-200 bg-gold-50 p-5">
            <p className="text-sm font-bold text-gold-900">{t('take.fairTitle')}</p>
            <p className="mt-1.5 text-sm leading-relaxed text-[#5A3A10]">{t('take.fairBody')}</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
