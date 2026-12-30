import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { TRANSLATIONS, type Translations } from '../data/translations';
import { translatePhrase } from '../data/uiPhrases';
import type { Language } from '../types';

interface LanguageContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: Translations;
  tr: (text: string) => string;
}

const defaultValue: LanguageContextValue = {
  language: 'en',
  setLanguage: () => {},
  t: TRANSLATIONS.en,
  tr: (text: string) => text,
};

const LanguageContext = createContext<LanguageContextValue>(defaultValue);

export function LanguageProvider({
  language,
  setLanguage,
  children,
}: {
  language: Language;
  setLanguage: (lang: Language) => void;
  children: ReactNode;
}) {
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      setLanguage,
      t: TRANSLATIONS[language],
      tr: (text: string) => translatePhrase(language, text),
    }),
    [language, setLanguage]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}
