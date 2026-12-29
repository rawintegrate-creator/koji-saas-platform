import React from 'react';
import { Loader2 } from 'lucide-react';

export type ButtonVariant = 'primary' | 'secondary' | 'tertiary' | 'destructive' | 'glass';
export type ButtonSize = 'compact' | 'default' | 'touch';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[#E85B19] hover:bg-[#CE480F] active:bg-[#A9360C] text-white border border-transparent shadow-[0_1px_2px_rgba(232,91,25,0.28)]',
  secondary:
    'bg-white hover:bg-[#F5F6F8] active:bg-[#F0F1F3] text-[#17181B] border border-[#E3E5E8] shadow-[0_1px_2px_rgba(24,27,29,0.04)]',
  tertiary:
    'bg-transparent hover:bg-[#F0F1F3] active:bg-[#E3E5E8] text-[#64676D] hover:text-[#17181B] border border-transparent',
  destructive:
    'bg-[#C73535] hover:bg-[#A82828] active:bg-[#8E1F1F] text-white border border-transparent',
  glass:
    'koji-glass hover:bg-white/90 text-[#17181B]',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  compact: 'h-8 px-3 text-xs rounded-[8px] gap-1.5',
  default: 'h-10 px-4 text-sm rounded-[10px] gap-2',
  touch: 'h-11 min-h-[44px] px-5 text-sm rounded-[12px] gap-2',
};

export function Button({
  variant = 'primary',
  size = 'default',
  loading = false,
  disabled,
  leftIcon,
  rightIcon,
  className = '',
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      className={`inline-flex items-center justify-center font-semibold tracking-[-0.006em] transition-all duration-150 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E85B19]/40 focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none select-none cursor-pointer ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...props}
    >
      {loading ? <Loader2 className="w-4 h-4 animate-spin shrink-0" /> : leftIcon}
      {children}
      {!loading && rightIcon}
    </button>
  );
}
