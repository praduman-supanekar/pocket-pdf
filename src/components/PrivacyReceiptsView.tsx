import React from 'react';
import { ShieldCheck, Trash2, Wrench } from 'lucide-react';
import { formatBytes } from '../core/privacyProof';
import type { SessionReceiptEntry } from '../types/session';
import { triggerPdfDownload } from '../utils/download';
import { PrivacyReceiptPanel } from './PrivacyReceiptPanel';
import { ActionButton } from './ui/ActionButton';
import { EmptyState } from './ui/EmptyState';
import { GlassCard } from './ui/GlassCard';
import { StatusBadge } from './ui/StatusBadge';

interface PrivacyReceiptsViewProps {
  receipts: SessionReceiptEntry[];
  onGoToStudio: () => void;
  onChainOutput: (bytes: Uint8Array, name: string) => Promise<void>;
  onClearReceipts: () => void;
}

export const PrivacyReceiptsView: React.FC<PrivacyReceiptsViewProps> = ({
  receipts,
  onGoToStudio,
  onChainOutput,
  onClearReceipts,
}) => {
  const totalBytesProcessed = receipts.reduce((sum, item) => sum + item.receipt.inputBytes, 0);
  const avgLatencyMs =
    receipts.length > 0
      ? receipts.reduce((sum, item) => sum + item.receipt.durationMs, 0) / receipts.length
      : 0;

  return (
    <div className="space-y-6 min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-2">
          <StatusBadge tone="emerald" icon={<ShieldCheck className="w-3.5 h-3.5" />}>
            Current Session Ledger · 0 Network Uploads
          </StatusBadge>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-50">
            Cryptographic Privacy Receipts
          </h1>
          <p className="text-sm sm:text-base text-slate-400 max-w-2xl">
            Every PDF operation in this session records deterministic Input &amp; Output SHA-256
            digests, real execution latency, and size comparisons computed locally.
          </p>
        </div>

        {receipts.length > 0 && (
          <ActionButton
            variant="ghost"
            size="sm"
            icon={<Trash2 className="w-4 h-4 text-rose-400" />}
            onClick={onClearReceipts}
            className="self-start sm:self-end text-slate-300 hover:text-rose-300"
          >
            Clear History
          </ActionButton>
        )}
      </div>

      {receipts.length === 0 ? (
        <EmptyState
          icon={<ShieldCheck className="w-6 h-6" />}
          title="No Privacy Receipts Yet"
          description="Run any PDF tool or batch pipeline to generate a real SHA-256 receipt proving 0 bytes were transmitted over the network."
          action={
            <ActionButton
              variant="primary"
              size="md"
              icon={<Wrench className="w-4 h-4" />}
              onClick={onGoToStudio}
            >
              Open Tool Studio
            </ActionButton>
          }
        />
      ) : (
        <>
          {/* Real Session Summary (strictly computed from current session receipts) */}
          <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <GlassCard padding="sm">
              <dt className="text-xs text-slate-400">Operations Verified</dt>
              <dd className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-slate-50">
                {receipts.length}
              </dd>
            </GlassCard>
            <GlassCard padding="sm">
              <dt className="text-xs text-slate-400">Local Bytes Processed</dt>
              <dd className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#00E5FF]">
                {formatBytes(totalBytesProcessed)}
              </dd>
            </GlassCard>
            <GlassCard padding="sm">
              <dt className="text-xs text-slate-400">Average Local Latency</dt>
              <dd className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-emerald-400">
                {avgLatencyMs.toFixed(1)} ms
              </dd>
            </GlassCard>
          </dl>

          {/* Receipt History List */}
          <div className="space-y-4">
            {receipts.map((entry) => (
              <PrivacyReceiptPanel
                key={entry.id}
                receipt={entry.receipt}
                outputFilename={entry.filename}
                extraNotes={entry.extraNotes}
                onDownload={() => triggerPdfDownload(entry.bytes, entry.filename)}
                onChainIntoNextTool={async () => {
                  await onChainOutput(entry.bytes, entry.filename);
                  onGoToStudio();
                }}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
};
