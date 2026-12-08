import React from 'react';
import { formatBytes } from '../../core/privacyProof';

interface SizeComparisonBarProps {
  inputBytes: number;
  outputBytes: number;
  durationMs: number;
}

export const SizeComparisonBar: React.FC<SizeComparisonBarProps> = ({
  inputBytes,
  outputBytes,
  durationMs,
}) => {
  const maxBytes = Math.max(inputBytes, outputBytes, 1);
  const inputPct = Math.max(6, Math.round((inputBytes / maxBytes) * 100));
  const outputPct = Math.max(6, Math.round((outputBytes / maxBytes) * 100));
  const deltaBytes = outputBytes - inputBytes;
  const deltaPct = inputBytes > 0 ? Number(((deltaBytes / inputBytes) * 100).toFixed(1)) : 0;
  const reduced = deltaBytes <= 0;

  return (
    <div
      aria-label="Input versus output size comparison"
      className="rounded-xl border border-slate-800/90 bg-[#050816]/75 p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-medium text-slate-300">Size &amp; Execution Profile</span>
        <span className="font-mono tabular-nums text-slate-300">
          <span className={reduced ? 'text-emerald-400 font-semibold' : 'text-cyan-300 font-semibold'}>
            {deltaBytes === 0
              ? '0 B (0%)'
              : `${deltaBytes > 0 ? '+' : ''}${formatBytes(deltaBytes)} (${
                  deltaPct > 0 ? '+' : ''
                }${deltaPct}%)`}
          </span>
          <span className="mx-2 text-slate-600" aria-hidden="true">
            ·
          </span>
          <span className="text-emerald-300">{durationMs.toFixed(1)} ms</span>
        </span>
      </div>

      <div className="space-y-2.5">
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400">Input</span>
            <span className="font-mono tabular-nums text-slate-200">{formatBytes(inputBytes)}</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800/90">
            <div
              className="h-full rounded-full bg-slate-500 transition-transform duration-300 origin-left"
              style={{ transform: `scaleX(${inputPct / 100})` }}
            />
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400">Output</span>
            <span className="font-mono tabular-nums text-slate-100 font-medium">
              {formatBytes(outputBytes)}
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800/90">
            <div
              className={`h-full rounded-full transition-transform duration-300 origin-left ${
                reduced
                  ? 'bg-gradient-to-r from-emerald-500 to-[#00E5FF]'
                  : 'bg-gradient-to-r from-[#00E5FF] to-violet-400'
              }`}
              style={{ transform: `scaleX(${outputPct / 100})` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
