import React from 'react';

export function Card({
  children,
  className = '',
  padding = 'md',
}: {
  children: React.ReactNode;
  className?: string;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}) {
  const pad =
    padding === 'none' ? '' : padding === 'sm' ? 'p-4' : padding === 'lg' ? 'p-6' : 'p-5';
  return <div className={`koji-surface ${pad} ${className}`}>{children}</div>;
}

export function KpiTile({
  label,
  value,
  delta,
  deltaTone = 'success',
  icon,
  hint,
  className = '',
}: {
  label: string;
  value: string | number;
  delta?: string;
  deltaTone?: 'success' | 'warning' | 'danger' | 'neutral';
  icon?: React.ReactNode;
  hint?: string;
  className?: string;
}) {
  const deltaColor =
    deltaTone === 'success'
      ? 'text-[#16834A]'
      : deltaTone === 'warning'
      ? 'text-[#A96500]'
      : deltaTone === 'danger'
      ? 'text-[#C73535]'
      : 'text-[#64676D]';

  return (
    <Card className={`flex flex-col justify-between gap-3 ${className}`} padding="md">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-semibold text-[#64676D]">{label}</span>
        {icon && (
          <div className="w-8 h-8 rounded-[10px] bg-[#FFF1E8] text-[#E85B19] flex items-center justify-center shrink-0">
            {icon}
          </div>
        )}
      </div>
      <div>
        <div className="text-[26px] font-semibold leading-[1.1] tracking-[-0.02em] text-[#17181B] tabular-nums">
          {value}
        </div>
        {(delta || hint) && (
          <div className="mt-1.5 flex items-center gap-2 text-xs">
            {delta && <span className={`font-semibold tabular-nums ${deltaColor}`}>{delta}</span>}
            {hint && <span className="text-[#858992]">{hint}</span>}
          </div>
        )}
      </div>
    </Card>
  );
}
