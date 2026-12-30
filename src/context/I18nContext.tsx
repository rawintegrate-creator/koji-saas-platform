import React, { createContext, useContext, useState } from 'react';

export type AppLocale = 'EN' | 'ID';

interface I18nContextValue {
  locale: AppLocale;
  setLocale: (loc: AppLocale) => void;
  toggleLocale: () => void;
  t: (en: string, id: string) => string;
}

const I18nContext = createContext<I18nContextValue>({
  locale: 'EN',
  setLocale: () => undefined,
  toggleLocale: () => undefined,
  t: (en) => en,
});

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<AppLocale>(() => {
    try {
      const saved = localStorage.getItem('koji_locale');
      return saved === 'ID' ? 'ID' : 'EN';
    } catch {
      return 'EN';
    }
  });

  const setLocale = (loc: AppLocale) => {
    setLocaleState(loc);
    try {
      localStorage.setItem('koji_locale', loc);
    } catch {
      // ignore storage errors
    }
  };

  const toggleLocale = () => setLocale(locale === 'EN' ? 'ID' : 'EN');
  const t = (en: string, id: string) => (locale === 'ID' ? id : en);

  return (
    <I18nContext.Provider value={{ locale, setLocale, toggleLocale, t }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}
