import { useState } from 'react';
import { Link } from 'react-router';
import { DemoRound } from '../components/home/DemoRound';
import { Icon } from '../components/Icon';
import { Badge, Card, ProgressBar, Segmented } from '../components/ui';
import { useI18n } from '../hooks/useI18n';
import { formatDuration, formatNumber } from '../utils/format';
import { buttonClass } from '../utils/styles';

const WRAP = 'mx-auto max-w-[1280px] px-4 sm:px-8';
const H2 = 'text-3xl leading-tight font-bold text-ink-900 text-balance sm:text-4xl';

const PROMISES = ['home.promise1', 'home.promise2', 'home.promise3'];
const STEPS = [
  { icon: 'editDocument', key: 'Create' },
  { icon: 'touch', key: 'Take' },
  { icon: 'grading', key: 'Grade' },
  { icon: 'leaderboard', key: 'Rank' },
];
const FEATURES = {
  teacher: [
    { icon: 'list', key: 'Build' },
    { icon: 'upload', key: 'Import' },
    { icon: 'monitoring', key: 'Stats' },
    { icon: 'chat', key: 'Chat' },
  ],
  student: [
    { icon: 'quiz', key: 'Quiz' },
    { icon: 'speed', key: 'Score' },
    { icon: 'results', key: 'Review' },
    { icon: 'award', key: 'Rank' },
  ],
};
const QUESTIONS = ['Teacher', 'Answers', 'Connection', 'Boards', 'Cost'];

export function HomePage() {
  return (
    <div className="bg-surface">
      <Hero />
      <HowItWorks />
      <Audiences />
      <Platform />
      <Faq />
    </div>
  );
}

function Hero() {
  const { t } = useI18n();
  return (
    <section
      className={`${WRAP} grid items-center gap-x-10 gap-y-12 py-12 sm:py-20 lg:grid-cols-2`}
    >
      <div>
        <Badge color="blue" icon="bolt">
          {t('home.badge')}
        </Badge>
        <h1 className="mt-6 text-[40px] leading-[1.15] font-bold text-ink-900 text-balance sm:text-5xl sm:leading-14">
          {t('home.title')}
        </h1>
        <p className="mt-6 max-w-xl leading-relaxed text-ink-500">{t('home.intro')}</p>
        <div className="mt-6 flex flex-wrap gap-4">
          <Link to="/register" className={buttonClass('primary', 'lg')}>
            {t('home.start')}
            <Icon name="arrowForward" className="h-[18px] w-[18px]" />
          </Link>
          <a href="#features" className={buttonClass('secondary', 'lg')}>
            {t('home.explore')}
          </a>
        </div>
        <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-3 text-sm text-ink-500">
          {PROMISES.map((key) => (
            <li key={key} className="flex items-center gap-2">
              <Icon name="checkCircle" className="h-[18px] w-[18px] text-good-strong" />
              {t(key)}
            </li>
          ))}
        </ul>
      </div>
      <DemoRound />
    </section>
  );
}

function HowItWorks() {
  const { t } = useI18n();
  return (
    <section id="how" className="border-y border-ink-200 bg-canvas">
      <div className={`${WRAP} py-16`}>
        <h2 className={H2}>{t('home.howTitle')}</h2>
        <p className="mt-3 text-ink-500">{t('home.howBody')}</p>
        <ol className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(({ icon, key }) => (
            <Card as="li" key={key} className="p-6">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-100 text-accent">
                <Icon name={icon} />
              </span>
              <h3 className="mt-3 font-semibold text-ink-900">{t(`home.step${key}Title`)}</h3>
              <p className="mt-2 text-sm text-ink-500">{t(`home.step${key}Body`)}</p>
            </Card>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Audience({ role, color, icon, link }) {
  const { t } = useI18n();
  return (
    <article className="rounded-2xl border border-ink-200 bg-canvas p-6 sm:p-8">
      <div className="flex items-center justify-between">
        <Badge color={color}>{t(`home.${role}Badge`)}</Badge>
        <Icon name={icon} className="h-6 w-6 text-link" />
      </div>
      <h2 className="mt-5 text-2xl leading-8 font-semibold text-ink-900 text-balance">
        {t(`home.${role}Title`)}
      </h2>
      <ul className="mt-6 grid gap-x-6 gap-y-5 sm:grid-cols-2">
        {FEATURES[role].map((feature) => (
          <li key={feature.key} className="flex gap-2.5">
            <Icon name={feature.icon} className="mt-0.5 h-[18px] w-[18px] text-link" />
            <div>
              <h3 className="font-semibold text-ink-900">{t(`home.${role}${feature.key}Title`)}</h3>
              <p className="text-sm text-ink-500">{t(`home.${role}${feature.key}Body`)}</p>
            </div>
          </li>
        ))}
      </ul>
      {link}
    </article>
  );
}

function Audiences() {
  const { t } = useI18n();
  const linkClass =
    'mt-6 inline-flex items-center gap-2 text-sm font-medium text-link underline-offset-4 hover:underline';
  const arrow = <Icon name="arrowForward" className="h-[18px] w-[18px]" />;
  return (
    <section id="features" className={`${WRAP} grid gap-10 py-16 lg:grid-cols-2`}>
      <Audience
        role="teacher"
        color="blue"
        icon="board"
        link={
          <a href="#faq" className={linkClass}>
            {t('home.teacherLink')} {arrow}
          </a>
        }
      />
      <Audience
        role="student"
        color="green"
        icon="trophy"
        link={
          <Link to="/register" className={linkClass}>
            {t('home.studentLink')} {arrow}
          </Link>
        }
      />
    </section>
  );
}

// ------------------------------------------------------------------ examples of the real screens

/** What the import of backend/samples/questions_reseaux_sale.csv really answers. */
const IMPORT = {
  file: 'questions_reseaux.csv',
  imported: 11,
  rejected: 8,
  rows: [
    { line: 6, code: 'missing_question' },
    { line: 8, code: 'answer_no_column', params: { value: 'E' } },
    { line: 10, code: 'duplicate_in_file', params: { line: 2 } },
    { line: 14, code: 'answer_empty_choice', params: { value: 'C' } },
  ],
};

function ImportExample() {
  const { t } = useI18n();
  return (
    <figure>
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className="font-semibold break-all text-ink-900">{IMPORT.file}</span>
        <span className="text-sm text-ink-500">
          {t('home.importRows', { count: IMPORT.imported + IMPORT.rejected })}
        </span>
      </figcaption>
      <div className="mt-3 flex h-2 gap-1" aria-hidden="true">
        <div className="rounded-full bg-good-strong" style={{ flex: IMPORT.imported }} />
        <div className="rounded-full bg-bad-strong" style={{ flex: IMPORT.rejected }} />
      </div>
      <div className="mt-2 flex justify-between gap-4 text-sm font-medium">
        <span className="text-good">{t('home.importOk', { count: IMPORT.imported })}</span>
        <span className="text-bad">{t('home.importBad', { count: IMPORT.rejected })}</span>
      </div>
      <ul className="mt-4 divide-y divide-ink-200 border-t border-ink-200 text-sm">
        {IMPORT.rows.map(({ line, code, params }) => (
          <li key={line} className="flex gap-4 py-2.5">
            <span className="w-16 shrink-0 font-medium text-ink-500">
              {t('home.importLine', { line })}
            </span>
            <span className="text-ink-800">{t(`importReasons.${code}`, params)}</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

const BOARD = [
  { name: 'Yasmine', score: 9.5, seconds: 402 },
  { name: 'Karim', score: 8, seconds: 251 },
  { name: 'Lina', score: 8, seconds: 318 },
];

function BoardExample() {
  const { t } = useI18n();
  return (
    <figure>
      <ol className="space-y-3">
        {BOARD.map((row, position) => (
          <li
            key={row.name}
            className={`flex items-center gap-4 rounded-lg px-4 py-3 text-sm ${
              position === 1
                ? 'bg-brand-100 text-accent ring-2 ring-brand-600 ring-inset'
                : 'bg-ink-100 text-ink-900'
            }`}
          >
            <span className="w-5 text-base font-semibold">{position + 1}</span>
            <span className="min-w-0 flex-1 truncate font-medium">{row.name}</span>
            <span className="tabular-nums">{formatDuration(row.seconds)}</span>
            <span className="w-14 text-right font-semibold tabular-nums">
              {formatNumber(row.score)} / 10
            </span>
          </li>
        ))}
      </ol>
      <figcaption className="mt-3 text-sm text-ink-500">{t('home.boardCaption')}</figcaption>
    </figure>
  );
}

/** A ten-minute quiz along its own countdown. */
const MOMENTS = [
  { clock: '10:00', left: 1, key: 'Draw' },
  { clock: '06:42', left: 0.67, key: 'Save' },
  { clock: '00:00', left: 0, key: 'End' },
];

function QuizExample() {
  const { t } = useI18n();
  return (
    <ol className="space-y-5">
      {MOMENTS.map(({ clock, left, key }) => (
        <li key={key}>
          <ProgressBar share={left} className="h-1.5" />
          <div className="mt-2.5 flex gap-4">
            <span className="w-14 shrink-0 font-mono font-semibold text-ink-900">{clock}</span>
            <div>
              <h4 className="font-semibold text-ink-900">{t(`home.run${key}Title`)}</h4>
              <p className="text-sm text-ink-500">{t(`home.run${key}Body`)}</p>
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}

const VIEWS = { Teacher: ImportExample, Student: BoardExample, Quiz: QuizExample };

function Platform() {
  const { t } = useI18n();
  const [view, setView] = useState('Teacher');
  const Example = VIEWS[view];
  return (
    <section id="platform" className="border-y border-ink-200 bg-canvas">
      <div className={`${WRAP} py-16`}>
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <h2 className={H2}>{t('home.platformTitle')}</h2>
            <p className="mt-2 text-ink-500">{t('home.platformBody')}</p>
          </div>
          <Segmented
            label={t('home.platformTitle')}
            value={view}
            onChange={setView}
            items={Object.keys(VIEWS).map((id) => ({ id, label: t(`home.view${id}`) }))}
          />
        </div>
        <Card className="mt-8 grid items-center gap-x-12 gap-y-8 rounded-2xl p-6 sm:p-8 lg:min-h-[23rem] lg:grid-cols-2">
          <div>
            <p className="text-xs font-medium tracking-wider text-link uppercase">
              {t(`home.view${view}`)}
            </p>
            <h3 className="mt-3 text-2xl leading-8 font-semibold text-ink-900 text-balance">
              {t(`home.view${view}Title`)}
            </h3>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-ink-500">
              {t(`home.view${view}Body`)}
            </p>
            <Link to="/register" className={`mt-6 ${buttonClass('primary')}`}>
              {t('login.createAccount')}
              <Icon name="arrowForward" className="h-[18px] w-[18px]" />
            </Link>
          </div>
          <Example />
        </Card>
      </div>
    </section>
  );
}

function Faq() {
  const { t } = useI18n();
  return (
    <section
      id="faq"
      className={`${WRAP} grid items-start gap-x-12 gap-y-8 py-16 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]`}
    >
      <div>
        <h2 className="text-2xl leading-8 font-semibold text-ink-900">{t('home.faqTitle')}</h2>
        <p className="mt-3 text-sm leading-relaxed text-ink-500">{t('home.faqBody')}</p>
      </div>
      <div className="space-y-4">
        {QUESTIONS.map((key, index) => (
          <details
            key={key}
            open={index === 0}
            className="group rounded-xl border border-ink-200 bg-canvas"
          >
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-xl p-5 font-semibold text-ink-900 [&::-webkit-details-marker]:hidden">
              {t(`home.faq${key}Q`)}
              <Icon
                name="expand"
                className="h-5 w-5 text-ink-500 transition-transform group-open:rotate-180"
              />
            </summary>
            <p className="-mt-2 px-5 pb-5 text-sm leading-relaxed text-ink-500">
              {t(`home.faq${key}A`)}
            </p>
          </details>
        ))}
      </div>
    </section>
  );
}
