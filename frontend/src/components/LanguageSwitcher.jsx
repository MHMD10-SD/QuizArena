import { useI18n } from '../hooks/useI18n';
import { LANGUAGES } from '../i18n/translate';

/** FR | EN toggle shown in the headers. */
export function LanguageSwitcher() {
  const { lang, setLang, t } = useI18n();
  return (
    <div
      role="group"
      aria-label={t('common.language')}
      className="flex h-10 shrink-0 items-center rounded-lg border border-ink-200 bg-surface p-1 text-xs font-semibold"
    >
      {LANGUAGES.map((language) => (
        <button
          key={language.code}
          type="button"
          lang={language.code}
          title={language.name}
          aria-pressed={lang === language.code}
          onClick={() => setLang(language.code)}
          className={`h-full rounded-md px-2.5 transition-colors ${
            lang === language.code
              ? 'bg-brand-100 text-accent'
              : 'text-ink-500 hover:bg-ink-100 hover:text-ink-900'
          }`}
        >
          {language.label}
        </button>
      ))}
    </div>
  );
}
