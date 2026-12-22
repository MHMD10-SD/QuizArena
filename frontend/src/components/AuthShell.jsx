import { useI18n } from '../hooks/useI18n';

const FACTS = [
  { clock: '10:00', left: 100, key: 'home.runDrawTitle' },
  { clock: '06:42', left: 67, key: 'home.runSaveTitle' },
  { clock: '00:00', left: 0, key: 'home.runEndTitle' },
];

/** Frame of the login and sign-up pages: the form, next to a reminder of how a quiz runs. */
export function AuthShell({ title, tagline, children }) {
  const { t } = useI18n();
  return (
    <div className="mx-auto grid max-w-md overflow-hidden rounded-2xl border border-ink-200 bg-surface shadow-sm lg:max-w-none lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      {/* Same blue in both themes: the text on it is always white. */}
      <aside className="hidden flex-col justify-between gap-12 bg-brand-600 p-10 text-white lg:flex xl:p-12">
        <p className="text-[44px] leading-[1.08] font-bold tracking-tight text-balance">
          {t('home.runShort')}
        </p>
        <ul className="space-y-6">
          {FACTS.map(({ clock, left, key }) => (
            <li key={key}>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/25" aria-hidden="true">
                <div className="h-full rounded-full bg-white" style={{ width: `${left}%` }} />
              </div>
              <p className="mt-3 flex items-baseline gap-4">
                <span className="w-16 text-xl font-semibold tabular-nums">{clock}</span>
                <span className="text-white/90">{t(key)}</span>
              </p>
            </li>
          ))}
        </ul>
      </aside>
      <div className="p-6 sm:p-10 xl:px-16">
        <div className="mx-auto max-w-md">
          <h1 className="text-3xl font-bold text-ink-900 sm:text-4xl">{title}</h1>
          <p className="mt-2 text-ink-600">{tagline}</p>
          <div className="mt-7">{children}</div>
        </div>
      </div>
    </div>
  );
}
