import React from 'react';
import { AlertTriangle, Inbox } from 'lucide-react';
import { Button } from './Button';

export function EmptyState({
  title,
  description,
  icon,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  icon?: React.ReactNode;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="koji-surface p-10 text-center flex flex-col items-center justify-center gap-3">
      <div className="w-12 h-12 rounded-2xl bg-[#FFF1E8] text-[#E85B19] flex items-center justify-center">
        {icon || <Inbox className="w-6 h-6" />}
      </div>
      <div className="max-w-sm space-y-1">
        <h4 className="text-sm font-semibold text-[#17181B]">{title}</h4>
        <p className="text-xs text-[#64676D] leading-relaxed">{description}</p>
      </div>
      {actionLabel && onAction && (
        <Button size="compact" onClick={onAction} className="mt-1">
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

export function ErrorBanner({
  title = 'Unable to load data',
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="rounded-[14px] border border-[#FAC8C8] bg-[#FEF2F2] p-4 flex items-start justify-between gap-4">
      <div className="flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-[#C73535] shrink-0 mt-0.5" />
        <div>
          <h4 className="text-sm font-semibold text-[#17181B]">{title}</h4>
          <p className="text-xs text-[#64676D] mt-0.5">{message}</p>
        </div>
      </div>
      {onRetry && (
        <Button variant="secondary" size="compact" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}

export function SkeletonBlock({ className = 'h-24 w-full' }: { className?: string }) {
  return <div className={`animate-pulse rounded-[12px] bg-[#F0F1F3] ${className}`} />;
}
