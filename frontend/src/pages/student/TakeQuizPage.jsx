import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Navigate, useBlocker, useNavigate, useParams } from 'react-router';
import { attemptApi } from '../../api/endpoints';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { HelpChat } from '../../components/HelpChat';
import { Icon } from '../../components/Icon';
import { LanguageSwitcher } from '../../components/LanguageSwitcher';
import { RichText } from '../../components/RichText';
import { ICON_BUTTON, ThemeToggle } from '../../components/ThemeToggle';
import {
  Alert,
  Badge,
  Button,
  Card,
  ErrorAlert,
  LoadingBlock,
  ProgressBar,
} from '../../components/ui';
import { useApiData } from '../../hooks/useApiData';
import { useAuth } from '../../hooks/useAuth';
import { useI18n } from '../../hooks/useI18n';
import { formatClock, formatNumber } from '../../utils/format';
import { plainText } from '../../utils/richText';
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
  if (error)
    return (
      <main className="mx-auto w-full max-w-2xl p-4 py-10">
        <ErrorAlert error={error} onRetry={reload} />
      </main>
    );
  return <QuizRunner key={session.attempt_id} session={session} />;
}

function QuizRunner({ session }) {
  const { t } = useI18n();
  const { holdSession } = useAuth();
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

  // A quiz can last longer than a login: stay logged in as long as it is open.
  useEffect(() => holdSession(), [holdSession]);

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

  // Ask before leaving for another page of the app (links, Back button)...
  const blocker = useBlocker(
    useCallback(
      ({ currentLocation, nextLocation }) =>
        !finishedRef.current && currentLocation.pathname !== nextLocation.pathname,
      [],
    ),
  );

  // ...and before closing or reloading the tab, while the attempt is running.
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
  const timeShare = Math.min(1, Math.max(0, remaining / session.duration_seconds));

  // Keyboard: A-F picks a choice of the current question (ignored while typing in a field).
  const keyHandlerRef = useRef(null);
  useEffect(() => {
    keyHandlerRef.current = (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey || submitting) return;
      if (blocker.state === 'blocked') return; // the "leave?" question is open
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

  const steps = (
    <>
      <Button variant="secondary" onClick={() => setCurrent((c) => c - 1)} disabled={current === 0}>
        <Icon name="arrowBack" className="h-[18px] w-[18px]" />
        {t('take.previous')}
      </Button>
      {current < questions.length - 1 ? (
        <Button onClick={() => setCurrent((c) => c + 1)}>
          {t('take.next')}
          <Icon name="arrowForward" className="h-[18px] w-[18px]" />
        </Button>
      ) : (
        <Button onClick={handleManualSubmit} loading={submitting}>
          {t('take.finish')}
        </Button>
      )}
    </>
  );

  return (
    <>
      <ConfirmDialog
        open={blocker.state === 'blocked'}
        title={t('take.leaveTitle')}
        confirmLabel={t('take.leaveConfirm')}
        cancelLabel={t('take.leaveCancel')}
        onConfirm={() => blocker.proceed?.()}
        onCancel={() => blocker.reset?.()}
      >
        {t('take.leaveBody', { time: formatClock(remaining) })}
      </ConfirmDialog>

      <header className="sticky top-0 z-20 border-b border-ink-200 bg-surface">
        <div className="mx-auto flex min-h-16 max-w-[1152px] items-center gap-2.5 px-4 py-2 sm:gap-3">
          <Link
            to="/student"
            aria-label={t('take.exit')}
            title={t('take.exit')}
            className={ICON_BUTTON}
          >
            <Icon name="arrowBack" />
          </Link>
          <div className="min-w-0 flex-1">
            <p className="truncate leading-6 font-semibold text-ink-900">{session.quiz_title}</p>
            <p className="truncate text-xs font-medium text-ink-500 max-sm:hidden">
              {t('take.progress', {
                answered: answeredCount,
                total: questions.length,
                plus: formatNumber(session.points_correct),
                minus: formatNumber(session.penalty_wrong),
              })}
            </p>
          </div>
          <span
            role="timer"
            aria-live="off"
            aria-label={t('take.timerLabel')}
            className={`flex h-10 items-center gap-2 rounded-lg px-3 font-mono text-base font-semibold tabular-nums ${
              urgent ? 'bg-bad-soft text-bad' : 'bg-warn-soft text-warn'
            } ${remaining <= 10 && remaining > 0 ? 'animate-pulse' : ''}`}
          >
            <Icon name="timer" />
            {formatClock(remaining)}
          </span>
          <span className="flex gap-3 max-sm:hidden">
            <LanguageSwitcher />
            <ThemeToggle />
          </span>
          <Button onClick={handleManualSubmit} loading={submitting}>
            {t('take.submit')}
          </Button>
        </div>
        {/* The time left, along the whole width. */}
        <ProgressBar
          share={timeShare}
          color={urgent ? 'red' : 'blue'}
          className="h-1 rounded-none"
        />
      </header>

      <main className="mx-auto w-full max-w-[1120px] flex-1 p-4 pb-24 sm:py-8">
        <div className="space-y-4 [&:not(:empty)]:mb-6">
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

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_346px]">
          <Card
            as="section"
            aria-labelledby="question-title"
            className="min-w-0 rounded-2xl p-5 sm:p-8"
          >
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs font-medium">
              <p className="text-ink-900">
                {t('take.questionOf', { n: current + 1, total: questions.length })}
              </p>
              <p className="text-ink-500">
                {t('take.pointsSingle', {
                  points: formatNumber(session.points_correct),
                  count: session.points_correct,
                })}
              </p>
            </div>
            <ProgressBar share={(current + 1) / questions.length} className="mt-2 h-2" />

            <h1
              id="question-title"
              className="mt-6 text-xl leading-7 font-semibold text-pretty text-ink-900 sm:text-[22px] sm:leading-8"
            >
              <RichText text={question.text} />
            </h1>
            <div className="mt-3 flex min-h-6 flex-wrap items-center gap-3 text-xs font-medium">
              <Badge color={DIFFICULTY_COLORS[question.difficulty]}>
                {t(`difficulty.${question.difficulty}`)}
              </Badge>
              <span aria-live="polite">
                {status === 'saving' && <span className="text-ink-500">{t('take.saving')}</span>}
                {status === 'saved' && <span className="text-good">{t('take.saved')}</span>}
                {status === 'error' && <span className="text-warn">{t('take.saveError')}</span>}
              </span>
            </div>

            <div
              className="mt-4 flex flex-col gap-3"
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
                    aria-label={`${LETTERS[index]}. ${plainText(choice.text)}`}
                    disabled={submitting}
                    onClick={() => selectChoice(question.question_id, choice.id)}
                    className={`flex min-h-[66px] w-full items-center gap-3 rounded-xl px-4 py-3 text-left transition-colors ${
                      selected
                        ? 'bg-brand-100 text-accent ring-2 ring-brand-600 ring-inset'
                        : 'bg-surface text-ink-900 ring-1 ring-ink-200 ring-inset hover:bg-ink-50 hover:ring-ink-300'
                    }`}
                  >
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-medium ${
                        selected ? 'bg-brand-600 text-white' : 'bg-ink-100 text-ink-900'
                      }`}
                    >
                      {LETTERS[index]}
                    </span>
                    <RichText text={choice.text} className="flex-1" />
                    {selected && <Icon name="checkCircle" />}
                  </button>
                );
              })}
            </div>
            <p className="mt-3 text-xs text-ink-500">
              {t('take.clearHint')}{' '}
              <span className="pointer-coarse:hidden">
                {t('take.keysHint', { last: LETTERS[question.choices.length - 1] })}
              </span>
            </p>

            <div className="mt-6 hidden justify-between gap-3 border-t border-ink-200 pt-4 sm:flex">
              {steps}
            </div>
            <div className="fixed inset-x-0 bottom-0 z-20 flex justify-between gap-3 border-t border-ink-200 bg-surface px-4 py-3 sm:hidden">
              {steps}
            </div>
          </Card>

          <aside className="flex min-w-0 flex-col gap-6">
            <Card as="nav" aria-label={t('take.goTo')} className="rounded-2xl p-5 sm:p-6">
              <h2 className="leading-6 font-semibold text-ink-900">{t('take.navTitle')}</h2>
              <p className="text-sm text-ink-500">
                {t('take.navSummary', {
                  answered: answeredCount,
                  total: questions.length,
                  left: questions.length - answeredCount,
                })}
              </p>
              <div className="mt-5 grid grid-cols-5 gap-2.5">
                {questions.map((q, index) => {
                  const answered = isAnswered(answers[q.question_id]);
                  const here = index === current;
                  return (
                    <button
                      key={q.question_id}
                      type="button"
                      onClick={() => setCurrent(index)}
                      aria-current={here ? 'step' : undefined}
                      aria-label={t(answered ? 'take.navAnswered' : 'take.navOpen', {
                        n: index + 1,
                      })}
                      className={`h-10 rounded-lg text-sm font-medium transition-colors pointer-coarse:h-11 ${
                        here
                          ? 'bg-brand-100 text-accent ring-2 ring-brand-600 ring-inset'
                          : answered
                            ? 'bg-good-soft text-good'
                            : 'bg-ink-100 text-ink-900 hover:bg-ink-200'
                      }`}
                    >
                      {index + 1}
                    </button>
                  );
                })}
              </div>
              <ul className="mt-5 space-y-2 border-t border-ink-200 pt-4 text-xs font-medium text-ink-500">
                {[
                  ['take.legendAnswered', 'bg-good-soft ring-1 ring-good-strong/40'],
                  ['take.legendHere', 'bg-brand-100 ring-1 ring-brand-600'],
                  ['take.legendOpen', 'bg-ink-100 ring-1 ring-ink-300'],
                ].map(([label, dot]) => (
                  <li key={label} className="flex items-center gap-2">
                    <span className={`h-3 w-3 rounded-full ${dot}`} />
                    {t(label)}
                  </li>
                ))}
              </ul>
            </Card>
            {session.help_enabled && (
              <HelpChat attemptId={session.attempt_id} questionId={question.question_id} />
            )}
            <p className="flex gap-2.5 px-1 text-xs leading-relaxed text-ink-500">
              <Icon name="info" className="h-4 w-4" />
              {t('take.fairBody')}
            </p>
          </aside>
        </div>
      </main>
    </>
  );
}
