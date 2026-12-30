import React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useMarketingTheme } from '../marketing/MarketingThemeContext';

/**
 * Shared KOJI Light / Dark Theme Toggle (Master Blueprint §28 Gate B).
 * Persists user preference in localStorage (`koji-marketing-theme`) and toggles
 * `html.koji-dark` + `data-koji-theme` globally across Marketing & Operational Portals.
 */
export function KojiThemeSwitch({ className = '' }: { className?: string }) {
  const { isDark, toggleTheme } = useMarketingTheme();

  return (
    <button
      type="button"
      onClick={toggleTheme}
      data-testid="koji-theme-toggle"
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      className={`inline-flex items-center justify-center w-9 h-9 rounded-xl border border-[#DFE3DB] bg-white/80 text-[#181B1D] hover:border-[#E85B19] hover:text-[#E85B19] transition-colors cursor-pointer ${className}`}
    >
      {isDark ? <Sun className="w-4 h-4 text-[#F2763A]" /> : <Moon className="w-4 h-4" />}
    </button>
  );
}
