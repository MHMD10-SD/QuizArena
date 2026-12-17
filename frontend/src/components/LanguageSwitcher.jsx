import { useI18n } from '../hooks/useI18n';
import { LANGUAGES } from '../i18n/translate';

/** FR | EN toggle shown in the header. */
export function LanguageSwitcher() {
  const { lang, setLang, t } = useI18n();
  return (
    <div
      role="group"
      aria-label={t('common.language')}
      className="flex rounded-[10px] bg-white/8 p-[3px] text-xs font-semibold"
    >
      {LANGUAGES.map((language) => (
        <button
          key={language.code}
          type="button"
          lang={language.code}
          title={language.name}
          aria-pressed={lang === language.code}
          onClick={() => setLang(language.code)}
          className={`min-h-8 rounded-[7px] px-2.5 transition ${
            lang === language.code ? 'bg-white text-ink-900' : 'text-ink-300 hover:text-white'
          }`}
        >
          {language.label}
        </button>
      ))}
    </div>
  );
}
