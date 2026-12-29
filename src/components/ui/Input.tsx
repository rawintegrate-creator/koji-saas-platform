import React from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  helper?: string;
  error?: string;
  leftIcon?: React.ReactNode;
}

export function Input({
  label,
  helper,
  error,
  leftIcon,
  className = '',
  id,
  ...props
}: InputProps) {
  const inputId = id || (label ? `koji-in-${label.toLowerCase().replace(/\s+/g, '-')}` : undefined);

  return (
    <div className="flex flex-col gap-1.5 w-full">
      {label && (
        <label htmlFor={inputId} className="text-xs font-semibold text-[#17181B]">
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        {leftIcon && (
          <span className="absolute left-3 text-[#858992] pointer-events-none flex items-center">
            {leftIcon}
          </span>
        )}
        <input
          id={inputId}
          className={`w-full h-10 rounded-[10px] border bg-white text-sm text-[#17181B] placeholder:text-[#858992] transition-colors focus:outline-none focus:ring-2 focus:ring-[#E85B19]/25 ${
            error
              ? 'border-[#C73535] focus:border-[#C73535]'
              : 'border-[#E3E5E8] focus:border-[#E85B19]'
          } ${leftIcon ? 'pl-9 pr-3.5' : 'px-3.5'} disabled:bg-[#F0F1F3] disabled:text-[#858992] ${className}`}
          {...props}
        />
      </div>
      {error ? (
        <span className="text-xs font-medium text-[#C73535]">{error}</span>
      ) : helper ? (
        <span className="text-xs text-[#64676D]">{helper}</span>
      ) : null}
    </div>
  );
}
