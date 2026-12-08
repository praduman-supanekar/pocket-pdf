import React, { useState } from 'react';
import { ArrowRight, Check, Copy, Download, RotateCcw, ShieldCheck } from 'lucide-react';
import { formatBytes, type PrivacyReceipt } from '../core/privacyProof';

interface PrivacyReceiptPanelProps {
  receipt: PrivacyReceipt;
  outputFilename: string;
  onDownload: () => void;
  onUseAsInput?: () => void;
  extraNotes?: string[];
}

export const PrivacyReceiptPanel: React.FC<PrivacyReceiptPanelProps> = ({
  receipt,
  outputFilename,
  onDownload,
  onUseAsInput,
  extraNotes,
}) => {
  const [copiedField, setCopiedField] = useState<'in' | 'out' | null>(null);

  const copyHash = async (value: string, field: 'in' | 'out') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  const deltaLabel =
    receipt.sizeDeltaBytes === 0
      ? '0 B (0%)'
      : `${receipt.sizeDeltaBytes > 0 ? '+' : ''}${formatBytes(receipt.sizeDeltaBytes)} (${
          receipt.sizeDeltaPercent > 0 ? '+' : ''
        }${receipt.sizeDeltaPercent}%)`;

  return (
    <section
      aria-label="Zero-Upload Privacy Receipt"
      className="rounded-xl border border-emerald-500/30 bg-[#0b1229] p-5 md:p-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-800/80">
        <div>
          <div className="flex items-center gap-2 text-emerald-400 text-sm font-semibold">
            <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Zero-Upload Privacy Receipt</span>
          </div>
          <p className="mt-1 text-sm text-slate-300">
            {receipt.operation}
            <span className="mx-2 text-slate-600" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums text-emerald-300">
              {receipt.durationMs.toFixed(1)} ms
            </span>
            <span className="mx-2 text-slate-600" aria-hidden="true">
              ·
            </span>
            <span className="text-slate-400">0 network requests</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {onUseAsInput && (
            <button
              type="button"
              onClick={onUseAsInput}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-lg border border-slate-700 text-slate-200 text-sm font-medium hover:border-cyan-500/60 hover:text-cyan-200 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              Chain as Input
            </button>
          )}
          <button
            type="button"
            onClick={onDownload}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2 rounded-lg bg-emerald-500 text-slate-950 text-sm font-semibold hover:bg-emerald-400 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            Download {outputFilename}
          </button>
        </div>
      </div>

      {/* Metrics row */}
      <dl className="grid grid-cols-2 lg:grid-cols-4 gap-4 py-5 border-b border-slate-800/80 text-sm">
        <div>
          <dt className="text-xs text-slate-400">Input Size</dt>
          <dd className="mt-1 font-mono tabular-nums text-slate-100 font-medium">
            {formatBytes(receipt.inputBytes)}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-400">Output Size</dt>
          <dd className="mt-1 font-mono tabular-nums text-slate-100 font-medium flex items-center gap-1.5">
            <span>{formatBytes(receipt.outputBytes)}</span>
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-400">Size Delta</dt>
          <dd
            className={`mt-1 font-mono tabular-nums font-medium ${
              receipt.sizeDeltaBytes <= 0 ? 'text-emerald-400' : 'text-cyan-300'
            }`}
          >
            {deltaLabel}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-slate-400">Pages</dt>
          <dd className="mt-1 font-mono tabular-nums text-slate-100 font-medium flex items-center gap-1.5">
            <span>{receipt.inputPageCount ?? '—'}</span>
            <ArrowRight className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
            <span>{receipt.outputPageCount ?? '—'}</span>
          </dd>
        </div>
      </dl>

      {/* SHA-256 Digest proof */}
      <div className="pt-5 grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400">Input SHA-256</span>
            <button
              type="button"
              onClick={() => copyHash(receipt.inputSha256, 'in')}
              aria-label="Copy input SHA-256 hash"
              className="inline-flex items-center gap-1 text-xs text-cyan-400 hover:text-cyan-300 py-1 px-2 -mr-2 rounded transition-colors"
            >
              {copiedField === 'in' ? (
                <>
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  Copy
                </>
              )}
            </button>
          </div>
          <code className="block w-full rounded-lg bg-[#050816] border border-slate-800/90 px-3 py-2 text-xs font-mono text-slate-300 break-all leading-relaxed">
            {receipt.inputSha256}
          </code>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-400">Output SHA-256</span>
            <button
              type="button"
              onClick={() => copyHash(receipt.outputSha256, 'out')}
              aria-label="Copy output SHA-256 hash"
              className="inline-flex items-center gap-1 text-xs text-cyan-400 hover:text-cyan-300 py-1 px-2 -mr-2 rounded transition-colors"
            >
              {copiedField === 'out' ? (
                <>
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  Copy
                </>
              )}
            </button>
          </div>
          <code className="block w-full rounded-lg bg-[#050816] border border-slate-800/90 px-3 py-2 text-xs font-mono text-emerald-300 break-all leading-relaxed">
            {receipt.outputSha256}
          </code>
        </div>
      </div>

      {extraNotes && extraNotes.length > 0 && (
        <ul className="mt-4 pt-4 border-t border-slate-800/80 space-y-1 text-xs text-slate-300">
          {extraNotes.map((note, idx) => (
            <li key={idx}>{note}</li>
          ))}
        </ul>
      )}
    </section>
  );
};
