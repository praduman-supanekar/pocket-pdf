import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  Download,
  FileJson,
  Repeat,
  Share2,
  ShieldCheck,
} from 'lucide-react';
import type { PrivacyReceipt } from '../core/privacyProof';
import { serializeReceiptAuditJson } from '../core/uxArchitecture';
import { canShareFileNative, sharePdfNative, triggerFileDownload } from '../utils/download';
import { ActionButton } from './ui/ActionButton';
import { GlassCard } from './ui/GlassCard';
import { SizeComparisonBar } from './ui/SizeComparisonBar';

interface PrivacyReceiptPanelProps {
  receipt: PrivacyReceipt;
  outputFilename: string;
  outputBytes?: Uint8Array;
  onDownload: () => void;
  onChainIntoNextTool?: () => void;
  extraNotes?: string[];
  compact?: boolean;
}

export const PrivacyReceiptPanel: React.FC<PrivacyReceiptPanelProps> = ({
  receipt,
  outputFilename,
  outputBytes,
  onDownload,
  onChainIntoNextTool,
  extraNotes,
  compact = false,
}) => {
  const [copiedField, setCopiedField] = useState<'in' | 'out' | null>(null);
  const canNativeShare = Boolean(outputBytes) && canShareFileNative(outputFilename);

  const copyHash = async (value: string, field: 'in' | 'out') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // Clipboard unavailable in restricted contexts
    }
  };

  const handleExportReceiptJson = () => {
    const json = serializeReceiptAuditJson({
      id: outputFilename,
      filename: outputFilename,
      bytes: outputBytes ?? new Uint8Array(0),
      receipt,
      extraNotes,
    });
    const bytes = new TextEncoder().encode(json);
    const safeBase = outputFilename.replace(/\.pdf$/i, '') || 'pocketpdf';
    triggerFileDownload(bytes, `${safeBase}.integrity-receipt.json`, 'application/json');
  };

  const formattedTime = (() => {
    try {
      return new Date(receipt.executedAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch {
      return receipt.executedAt;
    }
  })();

  return (
    <GlassCard
      elevated
      tone="emerald"
      padding={compact ? 'sm' : 'md'}
      role="region"
      aria-label="Local Integrity Receipt"
      className="space-y-4"
    >
      {/* Receipt Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-slate-800/80">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-300">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Local Execution · SHA-256 Integrity Verified</span>
            </span>
            <span className="font-mono tabular-nums text-slate-400">
              {receipt.inputPageCount ?? '—'}{' '}
              <ArrowRight className="inline w-3 h-3 mx-0.5 text-slate-500" aria-hidden="true" />{' '}
              {receipt.outputPageCount ?? '—'} pages
            </span>
            <span className="font-mono tabular-nums text-slate-500">{formattedTime}</span>
          </div>
          <h3 className="text-base sm:text-lg font-semibold text-slate-50 truncate">
            {receipt.operation}
          </h3>
          <p className="text-xs font-mono text-slate-400 truncate">{outputFilename}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <ActionButton
            variant="secondary"
            size="sm"
            icon={<FileJson className="w-3.5 h-3.5 text-slate-300" />}
            onClick={handleExportReceiptJson}
          >
            Export JSON
          </ActionButton>
          {onChainIntoNextTool && (
            <ActionButton
              variant="secondary"
              size="sm"
              icon={<Repeat className="w-3.5 h-3.5 text-[#00E5FF]" />}
              onClick={onChainIntoNextTool}
            >
              Chain Next
            </ActionButton>
          )}
          {canNativeShare && outputBytes && (
            <ActionButton
              variant="secondary"
              size="sm"
              icon={<Share2 className="w-3.5 h-3.5 text-emerald-400" />}
              onClick={() => void sharePdfNative(outputBytes, outputFilename)}
            >
              Share
            </ActionButton>
          )}
          <ActionButton
            variant="emerald"
            size="sm"
            icon={<Download className="w-3.5 h-3.5" />}
            onClick={onDownload}
          >
            Download PDF
          </ActionButton>
        </div>
      </div>

      {/* Real Input vs Output Size Comparison Bar */}
      <SizeComparisonBar
        inputBytes={receipt.inputBytes}
        outputBytes={receipt.outputBytes}
        durationMs={receipt.durationMs}
      />

      {/* Cryptographic SHA-256 Digest Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-400">Input SHA-256 Digest</span>
            <button
              type="button"
              onClick={() => copyHash(receipt.inputSha256, 'in')}
              aria-label={`Copy input SHA-256 hash for ${outputFilename}`}
              className="inline-flex items-center gap-1 min-h-[36px] px-2.5 rounded-lg text-xs font-medium text-[#00E5FF] hover:bg-[#00E5FF]/10 transition-colors"
            >
              {copiedField === 'in' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  <span className="text-emerald-300">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
          <code className="block w-full rounded-xl bg-[#050816]/90 border border-slate-800 px-3 py-2.5 text-xs font-mono text-slate-300 break-all leading-relaxed">
            {receipt.inputSha256}
          </code>
        </div>

        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-400">Output SHA-256 Digest</span>
            <button
              type="button"
              onClick={() => copyHash(receipt.outputSha256, 'out')}
              aria-label={`Copy output SHA-256 hash for ${outputFilename}`}
              className="inline-flex items-center gap-1 min-h-[36px] px-2.5 rounded-lg text-xs font-medium text-[#00E5FF] hover:bg-[#00E5FF]/10 transition-colors"
            >
              {copiedField === 'out' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  <span className="text-emerald-300">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
          <code className="block w-full rounded-xl bg-[#050816]/90 border border-emerald-500/25 px-3 py-2.5 text-xs font-mono text-emerald-300 break-all leading-relaxed">
            {receipt.outputSha256}
          </code>
        </div>
      </div>

      {/* Honest Scope Disclosure */}
      <p className="text-[11px] text-slate-400 leading-relaxed">
        SHA-256 hashes verify exact local file integrity via Web Crypto API. PocketPDF runs
        client-side without cloud upload endpoints; hashes prove byte integrity rather than network
        isolation on their own.
      </p>

      {extraNotes && extraNotes.length > 0 && (
        <ul className="pt-3 border-t border-slate-800/80 space-y-1 text-xs text-slate-300">
          {extraNotes.map((note, idx) => (
            <li key={idx}>{note}</li>
          ))}
        </ul>
      )}
    </GlassCard>
  );
};
