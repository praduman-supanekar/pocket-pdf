import React from 'react';
import { Download, HardDriveDownload, ShieldCheck } from 'lucide-react';
import type { SplitBySizeChunk } from '../core/pdfEngine';
import { formatBytes } from '../core/privacyProof';
import { triggerPdfDownload } from '../utils/download';
import { ActionButton } from './ui/ActionButton';
import { GlassCard } from './ui/GlassCard';
import { StatusBadge } from './ui/StatusBadge';

interface SplitSizeResultsProps {
  baseName: string;
  maxBytes: number;
  durationMs: number;
  chunks: SplitBySizeChunk[];
}

export const SplitSizeResults: React.FC<SplitSizeResultsProps> = ({
  baseName,
  maxBytes,
  durationMs,
  chunks,
}) => {
  const handleDownloadAll = () => {
    chunks.forEach((chunk, idx) => {
      setTimeout(() => {
        triggerPdfDownload(chunk.bytes, `${baseName}-part-${chunk.index}.pdf`);
      }, idx * 140);
    });
  };

  return (
    <GlassCard
      elevated
      role="region"
      aria-label="Split by Size Output Chunks"
      className="space-y-4 border-emerald-500/35"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge tone="emerald" icon={<ShieldCheck className="w-3.5 h-3.5" />}>
              0 Bytes Sent Over Network
            </StatusBadge>
            <span className="text-xs font-mono tabular-nums text-slate-400">
              {chunks.length} {chunks.length === 1 ? 'chunk' : 'chunks'} · target ≤{' '}
              {formatBytes(maxBytes)} · {durationMs.toFixed(1)} ms
            </span>
          </div>
          <h3 className="text-base font-bold text-slate-50">Portal-Ready Split Chunks</h3>
        </div>

        <ActionButton
          variant="emerald"
          size="md"
          icon={<HardDriveDownload className="w-4 h-4" />}
          onClick={handleDownloadAll}
        >
          Download All ({chunks.length})
        </ActionButton>
      </div>

      <div className="divide-y divide-slate-800/80 rounded-xl border border-slate-800 bg-[#050816]/80">
        {chunks.map((chunk) => (
          <div
            key={chunk.index}
            className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
          >
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-slate-100">
                  Part {chunk.index} · Pages {chunk.pageRange}
                </span>
                <StatusBadge tone={chunk.exceedsLimit ? 'amber' : 'emerald'}>
                  {chunk.exceedsLimit ? 'Single Page > Limit' : 'Under Limit'}
                </StatusBadge>
              </div>
              <p className="text-xs font-mono tabular-nums text-slate-400">
                {chunk.pageCount} {chunk.pageCount === 1 ? 'page' : 'pages'} ·{' '}
                {formatBytes(chunk.byteLength)}
              </p>
            </div>

            <ActionButton
              variant="secondary"
              size="sm"
              icon={<Download className="w-4 h-4 text-[#00E5FF]" />}
              onClick={() => triggerPdfDownload(chunk.bytes, `${baseName}-part-${chunk.index}.pdf`)}
            >
              Download Part {chunk.index}
            </ActionButton>
          </div>
        ))}
      </div>
    </GlassCard>
  );
};
