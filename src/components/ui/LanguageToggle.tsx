import React from 'react';
import { Globe } from 'lucide-react';
import { useI18n } from '../../context/I18nContext';

export function LanguageToggle({ className = '' }: { className?: string }) {
  const { locale, setLocale } = useI18n();

  return (
    <div
      role="group"
      aria-label="Language switcher"
      className={`inline-flex items-center p-0.5 rounded-[10px] border border-[#E3E5E8] bg-[#F5F6F8] text-xs font-semibold ${className}`}
    >
      <Globe className="w-3.5 h-3.5 text-[#64676D] mx-1.5 shrink-0" />
      <button
        type="button"
        onClick={() => setLocale('EN')}
        className={`px-2 py-1 rounded-[7px] transition-colors cursor-pointer ${
          locale === 'EN' ? 'bg-white text-[#17181B] shadow-xs' : 'text-[#64676D] hover:text-[#17181B]'
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLocale('ID')}
        className={`px-2 py-1 rounded-[7px] transition-colors cursor-pointer ${
          locale === 'ID' ? 'bg-white text-[#17181B] shadow-xs' : 'text-[#64676D] hover:text-[#17181B]'
        }`}
      >
        ID
      </button>
    </div>
  );
}
