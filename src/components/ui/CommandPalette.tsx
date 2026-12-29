import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import { useI18n } from '../../context/I18nContext';

export interface CommandItem {
  id: string;
  label: string;
  group: string;
  hint?: string;
  icon?: React.ReactNode;
  onSelect: () => void;
}

export function CommandPalette({
  open,
  onClose,
  items,
}: {
  open: boolean;
  onClose: () => void;
  items: CommandItem[];
}) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) =>
        i.label.toLowerCase().includes(q) ||
        i.group.toLowerCase().includes(q) ||
        (i.hint && i.hint.toLowerCase().includes(q))
    );
  }, [items, query]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] px-4">
      <div className="fixed inset-0 bg-[#101214]/45 backdrop-blur-xs" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        className="relative z-10 w-full max-w-xl koji-glass-strong rounded-[18px] overflow-hidden"
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[#E3E5E8]/80 bg-white/80">
          <Search className="w-4 h-4 text-[#E85B19] shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('Search workspaces, modules, or actions…', 'Cari workspace, modul, atau aksi…')}
            className="w-full bg-transparent text-sm text-[#17181B] placeholder:text-[#858992] focus:outline-none"
          />
          <kbd className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded border border-[#E3E5E8] bg-[#F5F6F8] text-[#64676D]">
            ESC
          </kbd>
        </div>

        <div className="max-h-[52vh] overflow-y-auto p-2 bg-white/95">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#64676D]">
              {t('No matching commands found.', 'Tidak ada perintah yang cocok.')}
            </div>
          ) : (
            filtered.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  item.onSelect();
                  onClose();
                }}
                className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-[10px] text-left hover:bg-[#FFF1E8] hover:text-[#A9360C] transition-colors cursor-pointer group"
              >
                <div className="flex items-center gap-3 min-w-0">
                  {item.icon && (
                    <span className="w-8 h-8 rounded-lg bg-[#F5F6F8] group-hover:bg-white text-[#64676D] group-hover:text-[#E85B19] flex items-center justify-center shrink-0">
                      {item.icon}
                    </span>
                  )}
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#17181B] group-hover:text-[#A9360C] truncate">
                      {item.label}
                    </div>
                    <div className="text-[11px] text-[#858992]">{item.group}</div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {item.hint && <span className="text-[11px] text-[#64676D]">{item.hint}</span>}
                  <ArrowRight className="w-3.5 h-3.5 text-[#858992] group-hover:text-[#E85B19]" />
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
