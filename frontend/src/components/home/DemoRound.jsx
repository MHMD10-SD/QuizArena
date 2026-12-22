import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useI18n } from '../../hooks/useI18n';
import { formatClock, formatNumber, formatPoints } from '../../utils/format';
import { buttonClass } from '../../utils/styles';
import { Icon } from '../Icon';
import { RichText } from '../RichText';
import { Badge, Button, Card, ProgressBar } from '../ui';

const LETTERS = 'ABCD';
const SECONDS = 20;
const POINTS = 2;
const PENALTY = 0.5;

/** Sample questions: `correct` is the index of the right choice. */
const QUESTIONS = [
  {
    text: 'home.demoQ1',
    code: 'total = 0\nfor n in range(1, 4):\n    total += n\nprint(total)',
    choices: ['`10`', '`6`', '`4`', '`3`'],
    correct: 1,
    why: 'home.demoWhy1',
  },
  { text: 'home.demoQ2', choices: ['80', '8080', '443', '22'], correct: 2, why: 'home.demoWhy2' },
  {
    text: 'home.demoQ3',
    choices: ['`DISTINCT`', '`LIMIT`', '`ORDER BY`', '`WHERE`'],
    correct: 0,
    why: 'home.demoWhy3',
  },
];

function pointsOf(result) {
  if (result.picked === null) return 0;
  return result.right ? POINTS : -PENALTY;
}

/** A playable three-question round for visitors. Runs in the browser, nothing is recorded. */
export function DemoRound() {
  const { t } = useI18n();
  const [phase, setPhase] = useState('ready'); // ready | running | answered | done
  const [index, setIndex] = useState(0);
  const [left, setLeft] = useState(SECONDS);
  const [results, setResults] = useState([]); // { picked, right, seconds }
  const continueRef = useRef(null);

  function answer(picked, secondsLeft) {
    setResults((previous) => [
      ...previous,
      {
        picked,
        right: picked === QUESTIONS[index].correct,
        seconds: SECONDS - secondsLeft,
      },
    ]);
    setPhase('answered');
  }

  const answerRef = useRef(null);
  useEffect(() => {
    answerRef.current = answer;
  });

  useEffect(() => {
    if (phase !== 'running') return undefined;
    const startedAt = performance.now();
    const timer = setInterval(() => {
      const value = Math.max(0, SECONDS - (performance.now() - startedAt) / 1000);
      setLeft(value);
      if (value === 0) {
        clearInterval(timer);
        answerRef.current(null, 0);
      }
    }, 100);
    return () => clearInterval(timer);
  }, [phase, index]);

  // The choices are disabled once answered: move the focus to the next step.
  useEffect(() => {
    if (phase === 'answered' || phase === 'done') continueRef.current?.focus();
  }, [phase]);

  function start() {
    setLeft(SECONDS);
    setPhase('running');
  }

  function next() {
    if (index === QUESTIONS.length - 1) {
      setPhase('done');
      return;
    }
    setIndex(index + 1);
    start();
  }

  function replay() {
    setResults([]);
    setIndex(0);
    start();
  }

  const question = QUESTIONS[index];
  const result = phase === 'answered' ? results[index] : null;
  const score = results.reduce((sum, item) => sum + pointsOf(item), 0);
  const share = phase === 'done' ? 0 : left / SECONDS;
  const text = question.code
    ? `${t(question.text)}\n\`\`\`\n${question.code}\n\`\`\``
    : t(question.text);

  const urgent = phase === 'running' && left <= 5;

  return (
    <section
      aria-label={t('home.demoLabel')}
      className="flex min-h-[33rem] flex-col rounded-2xl border border-ink-200 bg-canvas p-4 shadow-sm sm:p-5"
    >
      <header className="flex items-center gap-2 border-b border-ink-200 pb-4">
        <Icon name="quiz" className="h-5 w-5 text-link" />
        <h2 className="font-semibold text-ink-900">{t('home.demoLabel')}</h2>
        <span
          role="timer"
          aria-label={t('take.timerLabel')}
          className={`ml-auto flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-sm font-semibold tabular-nums ${
            urgent ? 'bg-bad-soft text-bad' : 'bg-good-soft text-good'
          }`}
        >
          <Icon name="timer" className="h-4 w-4" />
          {formatClock(phase === 'done' ? 0 : left)}
        </span>
      </header>
      <ProgressBar share={share} color={urgent ? 'red' : 'blue'} className="mt-4 h-1.5" />

      {phase === 'done' ? (
        <DemoSummary results={results} score={score} onReplay={replay} focusRef={continueRef} />
      ) : (
        <>
          <Card className="mt-4 p-4">
            <div className="flex justify-between gap-3 text-xs font-medium text-ink-500">
              <span>{t('home.demoProgress', { n: index + 1, total: QUESTIONS.length })}</span>
              <span>{t('home.demoPoints', { count: POINTS })}</span>
            </div>
            <h3 className="mt-3 leading-6 font-semibold text-ink-900">
              <RichText text={text} />
            </h3>
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              {question.choices.map((choice, position) => {
                let style = 'border-ink-200 bg-surface text-ink-900';
                if (phase === 'running') style += ' hover:border-brand-400 hover:bg-brand-50';
                let icon = null;
                if (result && position === question.correct) {
                  style = 'border-good-strong bg-good-soft text-good';
                  icon = 'checkCircle';
                } else if (result && position === result.picked) {
                  style = 'border-bad-strong bg-bad-soft text-bad';
                  icon = 'cancel';
                }
                return (
                  <button
                    key={choice}
                    type="button"
                    disabled={phase !== 'running'}
                    onClick={() => answer(position, left)}
                    className={`flex min-h-12 items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm font-medium transition-colors ${style}`}
                  >
                    <span>{LETTERS[position]}.</span>
                    <RichText text={choice} className="flex-1" />
                    {icon && <Icon name={icon} />}
                  </button>
                );
              })}
            </div>
          </Card>

          <div className="mt-auto pt-4" aria-live="polite">
            {phase === 'ready' && (
              <Button size="lg" className="w-full" onClick={start}>
                {t('home.demoStart')}
              </Button>
            )}
            {phase === 'running' && (
              <p className="text-sm leading-relaxed text-ink-500">
                {t('home.demoRule', { plus: POINTS, minus: formatNumber(PENALTY) })}{' '}
                <button
                  type="button"
                  onClick={() => answer(null, left)}
                  className="font-medium text-link underline underline-offset-4"
                >
                  {t('home.demoSkip')}
                </button>
              </p>
            )}
            {result && (
              <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
                <p className="min-w-0 flex-[1_1_220px] text-sm leading-relaxed text-ink-600">
                  <strong className="text-base text-ink-900">
                    {formatPoints(pointsOf(result))}
                  </strong>{' '}
                  {t(question.why)}
                </p>
                <Button ref={continueRef} onClick={next}>
                  {t(index === QUESTIONS.length - 1 ? 'home.demoFinish' : 'home.demoNext')}
                </Button>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}

function DemoSummary({ results, score, onReplay, focusRef }) {
  const { t } = useI18n();
  const seconds = results.reduce((sum, item) => sum + item.seconds, 0);
  return (
    <>
      <div className="mt-4 grid grid-cols-2 gap-4">
        <Card className="p-4">
          <p className="text-xs font-medium text-ink-500">{t('home.demoDone')}</p>
          <p className="mt-1 text-2xl font-semibold text-ink-900 tabular-nums">
            {formatNumber(score)} / {QUESTIONS.length * POINTS}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-medium text-ink-500">{t('home.demoTimeLabel')}</p>
          <p className="mt-1 text-2xl font-semibold text-ink-900 tabular-nums">
            {t('home.demoSeconds', { seconds: formatNumber(Math.round(seconds * 10) / 10) })}
          </p>
        </Card>
      </div>
      <ol className="mt-4 space-y-2.5 text-sm">
        {results.map((item, position) => (
          <li
            key={position}
            className="flex items-center justify-between gap-3 rounded-lg bg-ink-100 px-4 py-3"
          >
            <span className="font-medium text-ink-900">
              {t('take.questionOf', { n: position + 1, total: QUESTIONS.length })}
            </span>
            <Badge color={item.picked === null ? 'slate' : item.right ? 'green' : 'red'}>
              {formatPoints(pointsOf(item))}
            </Badge>
          </li>
        ))}
      </ol>
      <div className="mt-auto flex flex-wrap gap-2.5 pt-6">
        <Link ref={focusRef} to="/register" className={`flex-1 ${buttonClass('primary', 'lg')}`}>
          {t('login.createAccount')}
        </Link>
        <Button variant="secondary" size="lg" onClick={onReplay}>
          {t('home.demoReplay')}
        </Button>
      </div>
    </>
  );
}
