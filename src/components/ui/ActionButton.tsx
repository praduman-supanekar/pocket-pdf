import React from 'react';
import { Loader2 } from 'lucide-react';

export type ActionButtonVariant = 'primary' | 'emerald' | 'secondary' | 'ghost' | 'danger';

interface ActionButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ActionButtonVariant;
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  loadingLabel?: string;
  icon?: React.ReactNode;
}

const VARIANT_CLASSES: Record<ActionButtonVariant, string> = {
  primary:
    'bg-[#00E5FF] text-[#050816] font-semibold hover:bg-[#38ecff] shadow-[0_0_24px_-6px_rgba(0,229,255,0.55)]',
  emerald:
    'bg-emerald-500 text-[#050816] font-semibold hover:bg-emerald-400 shadow-[0_0_22px_-6px_rgba(16,185,129,0.55)]',
  secondary:
    'border border-slate-700/90 bg-slate-900/75 text-slate-100 font-medium hover:border-[#00E5FF]/50 hover:text-cyan-100 hover:bg-slate-800/80',
  ghost:
    'border border-transparent bg-transparent text-slate-300 font-medium hover:bg-slate-800/60 hover:text-slate-100',
  danger:
    'border border-rose-500/50 bg-rose-500/15 text-rose-200 font-semibold hover:bg-rose-500/25 hover:text-rose-100',
};

const SIZE_CLASSES: Record<NonNullable<ActionButtonProps['size']>, string> = {
  sm: 'min-h-[44px] px-3.5 py-2 text-xs',
  md: 'min-h-[44px] px-4 py-2.5 text-sm',
  lg: 'min-h-[48px] px-6 py-3 text-sm',
};

export const ActionButton: React.FC<ActionButtonProps> = ({
  variant = 'primary',
  size = 'md',
  loading = false,
  loadingLabel,
  icon,
  disabled,
  className = '',
  children,
  type = 'button',
  ...rest
}) => {
  const isDisabled = disabled || loading;

  return (
    <button
      type={type}
      disabled={isDisabled}
      className={`inline-flex items-center justify-center gap-2 rounded-xl transition-[transform,background-color,border-color,color,opacity] duration-150 active:scale-[0.98] whitespace-nowrap shrink-0 disabled:opacity-45 disabled:cursor-not-allowed disabled:active:scale-100 ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...rest}
    >
      {loading ? (
        <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
      ) : icon ? (
        <span className="shrink-0 flex items-center" aria-hidden="true">
          {icon}
        </span>
      ) : null}
      <span>{loading && loadingLabel ? loadingLabel : children}</span>
    </button>
  );
};
