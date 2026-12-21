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
    <div className="mx-auto grid max-w-md overflow-hidden rounded-3xl bg-white shadow-[0_24px_60px_-30px_rgba(14,22,48,0.35)] lg:max-w-none lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <aside className="hidden flex-col justify-between gap-12 bg-ink-900 p-10 text-white lg:flex xl:p-12">
        <p className="font-display text-[44px] leading-[1.02] font-bold tracking-[-0.03em] text-balance">
          {t('home.title')}
        </p>
        <ul className="space-y-6">
          {FACTS.map(({ clock, left, key }) => (
            <li key={key}>
              <div className="h-1 overflow-hidden rounded-full bg-white/15" aria-hidden="true">
                <div className="h-full bg-gold-400" style={{ width: `${left}%` }} />
              </div>
              <p className="mt-3 flex items-baseline gap-4">
                <span className="w-16 font-display text-xl font-bold tabular-nums">{clock}</span>
                <span className="text-ink-200">{t(key)}</span>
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
