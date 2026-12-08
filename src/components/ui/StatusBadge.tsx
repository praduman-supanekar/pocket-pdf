import React from 'react';

export type StatusBadgeTone = 'cyan' | 'emerald' | 'violet' | 'danger' | 'amber' | 'neutral';

interface StatusBadgeProps {
  tone?: StatusBadgeTone;
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

const TONE_STYLES: Record<StatusBadgeTone, string> = {
  cyan: 'border-[#00E5FF]/35 bg-[#00E5FF]/10 text-cyan-200',
  emerald: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300',
  violet: 'border-violet-500/35 bg-violet-500/10 text-violet-200',
  danger: 'border-rose-500/35 bg-rose-500/10 text-rose-200',
  amber: 'border-amber-500/35 bg-amber-500/10 text-amber-200',
  neutral: 'border-slate-700/80 bg-slate-900/70 text-slate-300',
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  tone = 'neutral',
  icon,
  children,
  className = '',
}) => {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium whitespace-nowrap ${TONE_STYLES[tone]} ${className}`}
    >
      {icon && (
        <span className="shrink-0 flex items-center" aria-hidden="true">
          {icon}
        </span>
      )}
      <span>{children}</span>
    </span>
  );
};
