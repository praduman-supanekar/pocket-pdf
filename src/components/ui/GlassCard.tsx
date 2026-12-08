import React from 'react';

interface GlassCardProps extends React.HTMLAttributes<HTMLDivElement> {
  elevated?: boolean;
  tone?: 'default' | 'cyan' | 'emerald' | 'danger';
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const TONE_BORDERS: Record<NonNullable<GlassCardProps['tone']>, string> = {
  default: 'border-slate-800/80',
  cyan: 'border-[#00E5FF]/35',
  emerald: 'border-emerald-500/35',
  danger: 'border-rose-500/40',
};

const PADDING_CLASSES: Record<NonNullable<GlassCardProps['padding']>, string> = {
  none: '',
  sm: 'p-4',
  md: 'p-5 md:p-6',
  lg: 'p-6 md:p-8',
};

export const GlassCard: React.FC<GlassCardProps> = ({
  elevated = false,
  tone = 'default',
  padding = 'md',
  className = '',
  children,
  ...rest
}) => {
  return (
    <div
      className={`rounded-2xl ${elevated ? 'glass-card-elevated' : 'glass-card'} ${
        TONE_BORDERS[tone]
      } ${PADDING_CLASSES[padding]} ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
};
