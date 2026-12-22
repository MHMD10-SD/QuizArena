import { Link } from 'react-router';
import { DemoRound } from '../components/home/DemoRound';
import { useI18n } from '../hooks/useI18n';
import { formatDuration, formatNumber } from '../utils/format';

const WRAP = 'mx-auto max-w-6xl px-4 sm:px-8';

/** A quiz along its own countdown. Amber = time left, as everywhere on this page. */
const MOMENTS = [
  { clock: '10:00', left: 100, key: 'Draw' },
  { clock: '06:42', left: 67, key: 'Save' },
  { clock: '00:00', left: 0, key: 'End' },
];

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

const BOARD = [
  { name: 'Yasmine', score: 9.5, seconds: 402 },
  { name: 'Karim', score: 8, seconds: 251 },
  { name: 'Lina', score: 8, seconds: 318 },
  { name: 'Amine', score: 6.5, seconds: 197 },
];

export function HomePage() {
  const { t } = useI18n();
  return (
    <>
      <Hero />
      <Countdown />
      <Teachers />
      <Students />
      <section className="bg-ink-900 text-white">
        <div className={`${WRAP} flex flex-wrap items-end justify-between gap-x-12 gap-y-8 py-16`}>
          <div className="min-w-0 flex-[1_1_420px]">
            <h2 className="text-3xl leading-tight font-bold text-balance sm:text-[42px]">
              {t('home.endTitle')}
            </h2>
            <p className="mt-4 max-w-[56ch] text-[17px] leading-relaxed text-ink-300">
              {t('home.endBody')}
            </p>
          </div>
          <Actions />
        </div>
      </section>
    </>
  );
}

function Actions() {
  const { t } = useI18n();
  const base =
    'inline-flex min-h-13 items-center justify-center rounded-xl px-6 font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white';
  return (
    <div className="flex flex-wrap gap-3">
      <Link to="/register" className={`${base} bg-white text-ink-900 hover:bg-brand-100`}>
        {t('home.signUp')}
      </Link>
      <Link to="/login" className={`${base} border border-white/30 text-white hover:bg-white/10`}>
        {t('login.submit')}
      </Link>
    </div>
  );
}

function Hero() {
  const { t } = useI18n();
  return (
    // -mt-px: no hairline between the header and this band when heights are fractional.
    <section className="-mt-px bg-ink-900 text-white">
      <div
        className={`${WRAP} grid items-center gap-x-16 gap-y-12 pt-10 pb-16 sm:pt-14 sm:pb-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,500px)]`}
      >
        <div>
          <h1 className="text-[clamp(2.75rem,6.4vw,5rem)] leading-[0.98] font-bold tracking-[-0.04em] text-balance">
            {t('home.title')}
          </h1>
          <p className="mt-6 max-w-[46ch] text-lg leading-relaxed text-ink-200">
            {t('home.intro')}
          </p>
          <div className="mt-8">
            <Actions />
          </div>
        </div>
        <DemoRound />
      </div>
    </section>
  );
}

function Countdown() {
  const { t } = useI18n();
  return (
    <section className={`${WRAP} py-16 sm:py-24`}>
      <h2 className="text-3xl leading-tight font-bold text-balance sm:text-[42px]">
        {t('home.runTitle')}
      </h2>
      <ol className="mt-12 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
        {MOMENTS.map(({ clock, left, key }) => (
          <li key={key}>
            <div className="h-1.5 overflow-hidden rounded-full bg-ink-200" aria-hidden="true">
              <div className="h-full bg-gold-400" style={{ width: `${left}%` }} />
            </div>
            <p className="mt-5 font-display text-4xl font-bold tracking-tight tabular-nums">
              {clock}
            </p>
            <h3 className="mt-3 text-lg font-bold">{t(`home.run${key}Title`)}</h3>
            <p className="mt-1.5 leading-relaxed text-ink-600">{t(`home.run${key}Body`)}</p>
          </li>
        ))}
        <li>
          <div className="h-1.5 rounded-full bg-brand-600" aria-hidden="true" />
          <p className="mt-5 font-display text-4xl font-bold tracking-tight tabular-nums">
            {formatNumber(7.5)}
            <span className="text-2xl text-ink-400"> / 10</span>
          </p>
          <h3 className="mt-3 text-lg font-bold">{t('home.runScoreTitle')}</h3>
          <p className="mt-1.5 leading-relaxed text-ink-600">{t('home.runScoreBody')}</p>
        </li>
      </ol>
    </section>
  );
}

function Teachers() {
  const { t } = useI18n();
  const total = IMPORT.imported + IMPORT.rejected;
  return (
    <section className="border-y border-ink-200 bg-white">
      <div
        className={`${WRAP} grid items-center gap-x-16 gap-y-10 py-16 sm:py-24 lg:grid-cols-[minmax(0,1fr)_minmax(0,520px)]`}
      >
        <div>
          <h2 className="text-3xl leading-tight font-bold text-balance sm:text-[42px]">
            {t('home.teacherTitle')}
          </h2>
          <p className="mt-5 max-w-[54ch] text-[17px] leading-relaxed text-ink-600">
            {t('home.teacherBody')}
          </p>
          <ul className="mt-7 space-y-3 text-[17px] text-ink-800">
            {['home.teacherWrite', 'home.teacherOpentdb', 'home.teacherStats'].map((key) => (
              <li key={key} className="border-l-4 border-brand-600 pl-4">
                {t(key)}
              </li>
            ))}
          </ul>
        </div>

        <figure className="rounded-2xl bg-ink-50 p-5 sm:p-7">
          <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <span className="font-display text-lg font-bold break-all">{IMPORT.file}</span>
            <span className="text-sm text-ink-600">{t('home.importRows', { count: total })}</span>
          </figcaption>
          <div className="mt-4 flex h-3 gap-1" aria-hidden="true">
            <div className="rounded-l-full bg-[#12A06E]" style={{ flex: IMPORT.imported }} />
            <div className="rounded-r-full bg-[#E0384B]" style={{ flex: IMPORT.rejected }} />
          </div>
          <div className="mt-2 flex justify-between gap-4 text-sm font-semibold">
            <span className="text-[#0B6B49]">{t('home.importOk', { count: IMPORT.imported })}</span>
            <span className="text-[#A01B2C]">
              {t('home.importBad', { count: IMPORT.rejected })}
            </span>
          </div>
          <ul className="mt-6 divide-y divide-ink-200 border-t border-ink-200 text-[15px]">
            {IMPORT.rows.map(({ line, code, params }) => (
              <li key={line} className="flex gap-4 py-3">
                <span className="w-16 shrink-0 font-semibold text-ink-500">
                  {t('home.importLine', { line })}
                </span>
                <span className="text-ink-800">{t(`importReasons.${code}`, params)}</span>
              </li>
            ))}
          </ul>
        </figure>
      </div>
    </section>
  );
}

function Students() {
  const { t } = useI18n();
  return (
    <section
      className={`${WRAP} grid items-center gap-x-16 gap-y-10 py-16 sm:py-24 lg:grid-cols-[minmax(0,520px)_minmax(0,1fr)]`}
    >
      <figure className="order-last lg:order-first">
        <ol className="space-y-2">
          {BOARD.map((row, position) => {
            const tied = row.score === 8;
            return (
              <li
                key={row.name}
                className={`flex items-center gap-4 rounded-xl px-4 py-3.5 sm:px-5 ${
                  tied ? 'bg-gold-100' : 'bg-white'
                }`}
              >
                <span className="w-7 font-display text-xl font-bold text-ink-500">
                  {position + 1}
                </span>
                <span className="min-w-0 flex-1 truncate font-semibold">{row.name}</span>
                <span
                  className={`text-sm tabular-nums ${tied ? 'font-bold text-gold-900' : 'text-ink-500'}`}
                >
                  {formatDuration(row.seconds)}
                </span>
                <span className="w-12 text-right font-display text-xl font-bold tabular-nums">
                  {formatNumber(row.score)}
                </span>
              </li>
            );
          })}
        </ol>
        <figcaption className="mt-3 text-sm text-ink-500">{t('home.boardCaption')}</figcaption>
      </figure>
      <div>
        <h2 className="text-3xl leading-tight font-bold text-balance sm:text-[42px]">
          {t('home.studentTitle')}
        </h2>
        <p className="mt-5 max-w-[54ch] text-[17px] leading-relaxed text-ink-600">
          {t('home.studentBody')}
        </p>
      </div>
    </section>
  );
}
