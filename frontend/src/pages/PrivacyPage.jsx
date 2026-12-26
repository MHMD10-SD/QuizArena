import { useI18n } from '../hooks/useI18n';

const SECTIONS = [
  {
    title: 'privacy.storedTitle',
    items: [
      'privacy.storedAccount',
      'privacy.storedPassword',
      'privacy.storedResults',
      'privacy.storedMessages',
      'privacy.storedLog',
    ],
  },
  { title: 'privacy.googleTitle', paragraphs: ['privacy.googleReceive', 'privacy.googleNever'] },
  {
    title: 'privacy.visibleTitle',
    items: [
      'privacy.visibleRanking',
      'privacy.visibleTeacher',
      'privacy.visibleMessages',
      'privacy.visibleEmail',
    ],
  },
  { title: 'privacy.servicesTitle', paragraphs: ['privacy.servicesHosting', 'privacy.servicesAi'] },
  { title: 'privacy.deviceTitle', paragraphs: ['privacy.device'] },
  { title: 'privacy.deleteTitle', paragraphs: ['privacy.deleteBody'] },
];

/** Public page: Google asks for its address before any account can sign in with Google. */
export function PrivacyPage() {
  const { t } = useI18n();
  return (
    <article className="mx-auto max-w-2xl pb-8 text-ink-600">
      <h1 className="text-3xl font-bold text-ink-900">{t('privacy.title')}</h1>
      <p className="mt-2 text-sm text-ink-500">{t('privacy.updated')}</p>
      <p className="mt-6 leading-relaxed">{t('privacy.intro')}</p>
      {SECTIONS.map(({ title, items, paragraphs = [] }) => (
        <section key={title} className="mt-8">
          <h2 className="text-lg font-semibold text-ink-900">{t(title)}</h2>
          {items && (
            <ul className="mt-3 list-disc space-y-2 pl-5 leading-relaxed">
              {items.map((key) => (
                <li key={key}>{t(key)}</li>
              ))}
            </ul>
          )}
          {paragraphs.map((key) => (
            <p key={key} className="mt-3 leading-relaxed">
              {t(key)}
            </p>
          ))}
        </section>
      ))}
      <a
        href="https://github.com/MHMD10-SD/QuizArena/issues"
        className="mt-3 inline-block font-medium text-link underline underline-offset-4"
      >
        {t('privacy.deleteLink')}
      </a>
    </article>
  );
}
