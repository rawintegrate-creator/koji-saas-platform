import React, { useEffect } from 'react';
import { X } from 'lucide-react';

export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  widthClass = 'max-w-md',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  widthClass?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-[#101214]/40 backdrop-blur-xs" onClick={onClose} />
      <aside
        role="dialog"
        aria-modal="true"
        className={`relative z-10 w-full ${widthClass} h-full bg-white border-l border-[#E3E5E8] shadow-2xl flex flex-col`}
      >
        <div className="koji-glass px-5 py-4 border-b border-[#E3E5E8] flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-[#17181B]">{title}</h3>
            {subtitle && <p className="text-xs text-[#64676D] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close drawer"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#64676D] hover:text-[#17181B] hover:bg-[#F0F1F3] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">{children}</div>
        {footer && (
          <div className="px-5 py-3.5 bg-[#F5F6F8] border-t border-[#E3E5E8] flex items-center justify-end gap-2">
            {footer}
          </div>
        )}
      </aside>
    </div>
  );
}
