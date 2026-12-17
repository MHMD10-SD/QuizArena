import { useCallback, useEffect, useMemo, useState } from 'react';
import { setFormatLocale } from '../utils/format';
import { LanguageContext } from './language-context';
import { DEFAULT_LANGUAGE, DICTIONARIES, createTranslator, describeError } from './translate';

const STORAGE_KEY = 'quizarena.lang';

function initialLanguage() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && DICTIONARIES[saved]) return saved;
  } catch {
    // storage unavailable: fall back to the browser language
  }
  const browser = (navigator.language || '').toLowerCase();
  if (browser.startsWith('fr')) return 'fr';
  if (browser.startsWith('en')) return 'en';
  return DEFAULT_LANGUAGE;
}

const startLanguage = initialLanguage();
setFormatLocale(startLanguage);

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(startLanguage);

  const setLang = useCallback((next) => {
    if (!DICTIONARIES[next]) return;
    setFormatLocale(next); // before the re-render, so dates and numbers follow
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // the choice simply won't survive a reload
    }
    setLangState(next);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const value = useMemo(() => {
    const t = createTranslator(lang);
    return { lang, setLang, t, describeError: (error) => describeError(error, t) };
  }, [lang, setLang]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}
