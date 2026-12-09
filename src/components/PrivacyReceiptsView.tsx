import React, { useMemo, useState } from 'react';
import {
  Info,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  Wrench,
} from 'lucide-react';
import { formatBytes } from '../core/privacyProof';
import {
  filterSessionReceipts,
  getReceiptOperationOptions,
  inspectClientNetworkSession,
  type ReceiptDateFilter,
} from '../core/uxArchitecture';
import type { SessionReceiptEntry } from '../types/session';
import { triggerPdfDownload } from '../utils/download';
import { PrivacyReceiptPanel } from './PrivacyReceiptPanel';
import { ActionButton } from './ui/ActionButton';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { EmptyState } from './ui/EmptyState';
import { GlassCard } from './ui/GlassCard';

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
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedOperation, setSelectedOperation] = useState('all');
  const [dateFilter, setDateFilter] = useState<ReceiptDateFilter>('all');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const operationOptions = useMemo(() => getReceiptOperationOptions(receipts), [receipts]);

  const filteredReceipts = useMemo(
    () =>
      filterSessionReceipts(receipts, {
        query: searchQuery,
        operation: selectedOperation,
        dateFilter,
      }),
    [receipts, searchQuery, selectedOperation, dateFilter]
  );

  const networkSession = useMemo(() => inspectClientNetworkSession(), [receipts.length]);

  const totalBytesProcessed = receipts.reduce((sum, item) => sum + item.receipt.inputBytes, 0);
  const avgLatencyMs =
    receipts.length > 0
      ? receipts.reduce((sum, item) => sum + item.receipt.durationMs, 0) / receipts.length
      : 0;

  const hasActiveFilter =
    Boolean(searchQuery.trim()) || selectedOperation !== 'all' || dateFilter !== 'all';

  return (
    <div className="space-y-6 min-w-0">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-emerald-300 inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Session Integrity Ledger · Client-Side Processing</span>
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-50">
            Privacy &amp; Integrity Receipts
          </h1>
          <p className="text-sm sm:text-base text-slate-400 max-w-2xl">
            Inspect SHA-256 input/output byte digests, file-size deltas, and execution timings for
            every operation run in this session.
          </p>
        </div>

        {receipts.length > 0 && (
          <ActionButton
            variant="ghost"
            size="sm"
            icon={<Trash2 className="w-4 h-4 text-rose-400" />}
            onClick={() => setConfirmClearOpen(true)}
            className="self-start sm:self-end text-slate-300 hover:text-rose-300"
          >
            Clear Session Receipts
          </ActionButton>
        )}
      </div>

      {/* Honest Transparency Box */}
      <div className="rounded-2xl border border-slate-800/85 bg-[#0b1229]/75 p-4 flex items-start gap-3 text-xs text-slate-300 leading-relaxed">
        <Info className="w-4 h-4 text-[#00E5FF] shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-1">
          <p className="font-semibold text-slate-100">What these receipts verify (and what they do not)</p>
          <p className="text-slate-400">
            SHA-256 digests cryptographically verify exact input and output file bytes using your
            browser&apos;s Web Crypto API. Separately, PocketPDF executes all PDF processing
            client-side with no cloud upload APIs.
            {networkSession.supported
              ? ` Browser Performance API observed ${networkSession.externalRequestCount} external resource request(s) and ${networkSession.sameOriginRequestCount} same-origin asset load(s) in this tab.`
              : ''}
          </p>
        </div>
      </div>

      {receipts.length === 0 ? (
        <EmptyState
          icon={<ShieldCheck className="w-6 h-6" />}
          title="No Integrity Receipts Yet"
          description="Run any PDF tool or Batch Pipeline to record deterministic SHA-256 input/output digests, file size comparisons, and exportable JSON receipts."
          action={
            <ActionButton
              variant="primary"
              size="md"
              icon={<Wrench className="w-4 h-4" />}
              onClick={onGoToStudio}
            >
              Open Home &amp; Studio
            </ActionButton>
          }
        />
      ) : (
        <>
          {/* Real Session Summary */}
          <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <GlassCard padding="sm">
              <dt className="text-xs text-slate-400">Operations Recorded</dt>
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

          {/* Search & Filter Controls */}
          <GlassCard padding="sm" className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
              <div className="md:col-span-6 relative">
                <Search
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by filename, operation, or SHA-256 hash..."
                  aria-label="Search integrity receipts"
                  className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-slate-700 bg-[#050816] text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#00E5FF] focus:outline-none"
                />
              </div>

              <div className="md:col-span-3">
                <select
                  aria-label="Filter receipts by operation"
                  value={selectedOperation}
                  onChange={(e) => setSelectedOperation(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-xs text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                >
                  <option value="all">All Operations</option>
                  {operationOptions.map((op) => (
                    <option key={op} value={op}>
                      {op}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3">
                <select
                  aria-label="Filter receipts by time"
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value as ReceiptDateFilter)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-xs text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                >
                  <option value="all">Entire Session</option>
                  <option value="last-hour">Last 60 Minutes</option>
                  <option value="today">Last 24 Hours</option>
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
              <span className="font-mono tabular-nums">
                Showing {filteredReceipts.length} of {receipts.length} receipts
              </span>
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedOperation('all');
                    setDateFilter('all');
                  }}
                  className="inline-flex items-center gap-1 text-[#00E5FF] hover:text-cyan-300 font-medium"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  Reset Filters
                </button>
              )}
            </div>
          </GlassCard>

          {/* Filtered Receipt History List */}
          {filteredReceipts.length === 0 ? (
            <GlassCard padding="md" className="text-center space-y-2">
              <p className="text-sm font-semibold text-slate-200">
                No receipts match your current filter
              </p>
              <p className="text-xs text-slate-400">
                Try clearing the search box or switching back to All Operations.
              </p>
            </GlassCard>
          ) : (
            <div className="space-y-4">
              {filteredReceipts.map((entry) => (
                <PrivacyReceiptPanel
                  key={entry.id}
                  receipt={entry.receipt}
                  outputFilename={entry.filename}
                  outputBytes={entry.bytes}
                  extraNotes={entry.extraNotes}
                  onDownload={() => triggerPdfDownload(entry.bytes, entry.filename)}
                  onChainIntoNextTool={async () => {
                    await onChainOutput(entry.bytes, entry.filename);
                    onGoToStudio();
                  }}
                />
              ))}
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        open={confirmClearOpen}
        title="Clear Session Receipts?"
        description="This removes all recorded SHA-256 receipts and downloadable outputs from the current session history."
        details={[
          `Removes ${receipts.length} recorded receipt(s) from this browser tab`,
          'Loaded input PDFs in Studio remain intact until you remove them',
          'Files you already downloaded to your device are untouched',
        ]}
        confirmLabel="Clear Receipts"
        cancelLabel="Keep Receipts"
        destructive={true}
        onCancel={() => setConfirmClearOpen(false)}
        onConfirm={() => {
          setConfirmClearOpen(false);
          onClearReceipts();
        }}
      />
    </div>
  );
};
