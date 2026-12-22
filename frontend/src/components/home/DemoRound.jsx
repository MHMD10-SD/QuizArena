import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { useI18n } from '../../hooks/useI18n';
import { formatClock, formatNumber, formatPoints } from '../../utils/format';
import { buttonClass } from '../../utils/styles';
import { RichText } from '../RichText';
import { Button } from '../ui';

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

/** The outline of the card is the clock: the amber line is the time left. */
function ClockOutline({ share, urgent }) {
  return (
    <svg className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
      <rect
        width="100%"
        height="100%"
        rx="34"
        fill="none"
        stroke="rgba(255,255,255,0.14)"
        strokeWidth="6"
      />
      <rect
        width="100%"
        height="100%"
        rx="34"
        fill="none"
        stroke={urgent ? '#FF5C6C' : '#FFB020'}
        strokeWidth="6"
        pathLength="100"
        strokeDasharray={`${share * 100} 101`}
        className="transition-[stroke-dasharray] duration-100 ease-linear"
      />
    </svg>
  );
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

  return (
    <section aria-label={t('home.demoLabel')} className="relative p-3">
      <ClockOutline share={share} urgent={phase === 'running' && left <= 5} />
      <div className="relative flex min-h-[33rem] flex-col rounded-3xl bg-white p-5 text-ink-900 sm:p-7">
        {phase === 'done' ? (
          <DemoSummary results={results} score={score} onReplay={replay} focusRef={continueRef} />
        ) : (
          <>
            <div className="flex items-baseline justify-between gap-3">
              <span
                role="timer"
                aria-label={t('take.timerLabel')}
                className="font-display text-4xl font-bold tabular-nums"
              >
                {formatClock(left)}
              </span>
              <span className="text-sm font-medium text-ink-500">
                {t('home.demoProgress', { n: index + 1, total: QUESTIONS.length })}
              </span>
            </div>

            <h2 className="mt-4 text-xl leading-snug font-bold sm:text-[22px]">
              <RichText text={text} />
            </h2>

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              {question.choices.map((choice, position) => {
                let style = 'border-ink-200 bg-white';
                if (phase === 'running') style += ' hover:border-brand-400 hover:bg-brand-50';
                if (result && position === question.correct)
                  style = 'border-[#12A06E] bg-[#EFFBF5]';
                else if (result && position === result.picked)
                  style = 'border-[#E0384B] bg-[#FFF3F4]';
                return (
                  <button
                    key={choice}
                    type="button"
                    disabled={phase !== 'running'}
                    onClick={() => answer(position, left)}
                    className={`flex min-h-13 items-center gap-2.5 rounded-xl border-2 px-3 py-2 text-left font-medium transition-colors ${style}`}
                  >
                    <span className="font-display font-bold text-ink-500">{LETTERS[position]}</span>
                    <RichText text={choice} />
                  </button>
                );
              })}
            </div>

            <div className="mt-auto pt-5" aria-live="polite">
              {phase === 'ready' && (
                <Button size="lg" className="w-full" onClick={start}>
                  {t('home.demoStart')}
                </Button>
              )}
              {phase === 'running' && (
                <p className="text-sm leading-relaxed text-ink-600">
                  {t('home.demoRule', { plus: POINTS, minus: formatNumber(PENALTY) })}{' '}
                  <button
                    type="button"
                    onClick={() => answer(null, left)}
                    className="font-semibold text-brand-700 underline underline-offset-4"
                  >
                    {t('home.demoSkip')}
                  </button>
                </p>
              )}
              {result && (
                <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
                  <p className="min-w-0 flex-[1_1_220px] text-sm leading-relaxed text-ink-700">
                    <strong className="font-display text-base text-ink-900">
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
      </div>
    </section>
  );
}

function DemoSummary({ results, score, onReplay, focusRef }) {
  const { t } = useI18n();
  const seconds = results.reduce((sum, item) => sum + item.seconds, 0);
  return (
    <>
      <h2 className="text-xl font-bold">{t('home.demoDone')}</h2>
      <p className="mt-6 font-display text-7xl leading-none font-bold tracking-tighter tabular-nums">
        {formatNumber(score)}
        <span className="text-3xl tracking-normal text-ink-400">
          {' '}
          / {QUESTIONS.length * POINTS}
        </span>
      </p>
      <p className="mt-3 text-ink-600">
        {t('home.demoTime', { seconds: formatNumber(Math.round(seconds * 10) / 10) })}
      </p>
      <ol className="mt-6 divide-y divide-ink-100 border-y border-ink-100 text-sm">
        {results.map((item, position) => (
          <li key={position} className="flex items-baseline justify-between gap-3 py-2.5">
            <span className="text-ink-700">
              {t('take.questionOf', { n: position + 1, total: QUESTIONS.length })}
            </span>
            <span
              className={`font-semibold ${
                item.picked === null
                  ? 'text-ink-500'
                  : item.right
                    ? 'text-[#0B6B49]'
                    : 'text-[#A01B2C]'
              }`}
            >
              {formatPoints(pointsOf(item))}
            </span>
          </li>
        ))}
      </ol>
      <div className="mt-auto flex flex-wrap gap-2.5 pt-6">
        <Link ref={focusRef} to="/register" className={`flex-1 ${buttonClass('primary', 'lg')}`}>
          {t('home.signUp')}
        </Link>
        <Button variant="secondary" size="lg" onClick={onReplay}>
          {t('home.demoReplay')}
        </Button>
      </div>
    </>
  );
}
