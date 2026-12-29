import React from 'react';

export type BadgeTone = 'orange' | 'success' | 'warning' | 'danger' | 'info' | 'neutral';

const TONE_CLASSES: Record<BadgeTone, string> = {
  orange: 'bg-[#FFF1E8] text-[#A9360C] border-[#FFDCC8]',
  success: 'bg-[#ECFDF3] text-[#16834A] border-[#B7EACD]',
  warning: 'bg-[#FFF8EB] text-[#A96500] border-[#F5D799]',
  danger: 'bg-[#FEF2F2] text-[#C73535] border-[#FAC8C8]',
  info: 'bg-[#EFF7FF] text-[#1769AA] border-[#BFE0FB]',
  neutral: 'bg-[#F0F1F3] text-[#64676D] border-[#E3E5E8]',
};

const DOT_COLORS: Record<BadgeTone, string> = {
  orange: 'bg-[#E85B19]',
  success: 'bg-[#16834A]',
  warning: 'bg-[#A96500]',
  danger: 'bg-[#C73535]',
  info: 'bg-[#1769AA]',
  neutral: 'bg-[#858992]',
};

export function Badge({
  tone = 'neutral',
  dot = false,
  icon,
  children,
  className = '',
}: {
  tone?: BadgeTone;
  dot?: boolean;
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold leading-4 whitespace-nowrap ${TONE_CLASSES[tone]} ${className}`}
    >
      {dot && <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${DOT_COLORS[tone]}`} />}
      {icon}
      {children}
    </span>
  );
}
