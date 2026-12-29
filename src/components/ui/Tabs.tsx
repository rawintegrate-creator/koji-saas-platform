import React from 'react';

export interface TabItem {
  id: string;
  label: string;
  badge?: string | number;
}

export function SegmentedTabs({
  items,
  activeId,
  onChange,
  className = '',
}: {
  items: TabItem[];
  activeId: string;
  onChange: (id: string) => void;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      className={`inline-flex items-center gap-1 p-1 rounded-[12px] bg-[#F0F1F3] border border-[#E3E5E8] overflow-x-auto max-w-full ${className}`}
    >
      {items.map((item) => {
        const active = item.id === activeId;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className={`px-3 py-1.5 rounded-[9px] text-xs font-semibold whitespace-nowrap transition-all duration-150 cursor-pointer flex items-center gap-1.5 ${
              active
                ? 'bg-white text-[#17181B] shadow-[0_1px_2px_rgba(24,27,29,0.06)]'
                : 'text-[#64676D] hover:text-[#17181B]'
            }`}
          >
            {item.label}
            {item.badge !== undefined && (
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold tabular-nums ${
                  active ? 'bg-[#FFF1E8] text-[#CE480F]' : 'bg-[#E3E5E8] text-[#64676D]'
                }`}
              >
                {item.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
