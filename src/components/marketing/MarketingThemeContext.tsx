import React, { createContext, useContext, useEffect, useState } from 'react';

export type MarketingTheme = 'light' | 'dark';

interface MarketingThemeContextValue {
  theme: MarketingTheme;
  isDark: boolean;
  setTheme: (theme: MarketingTheme) => void;
  toggleTheme: () => void;
}

const STORAGE_KEY = 'koji-marketing-theme';

const MarketingThemeContext = createContext<MarketingThemeContextValue>({
  theme: 'light',
  isDark: false,
  setTheme: () => {},
  toggleTheme: () => {},
});

function resolveInitialTheme(): MarketingTheme {
  if (typeof window === 'undefined') return 'light';
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === 'dark' || stored === 'light') return stored;
  } catch {
    // ignore storage errors
  }
  return 'light';
}

export function MarketingThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<MarketingTheme>(resolveInitialTheme);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.kojiTheme = theme;
    root.classList.toggle('koji-dark', theme === 'dark');
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const setTheme = (next: MarketingTheme) => setThemeState(next);
  const toggleTheme = () => setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));

  return (
    <MarketingThemeContext.Provider value={{ theme, isDark: theme === 'dark', setTheme, toggleTheme }}>
      {children}
    </MarketingThemeContext.Provider>
  );
}

export function useMarketingTheme() {
  return useContext(MarketingThemeContext);
}
