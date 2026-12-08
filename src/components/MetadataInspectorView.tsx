import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, FilePlus2, FileSearch, ShieldAlert, Upload } from 'lucide-react';
import {
  inspectAndScrubMetadata,
  inspectPdf,
  type PdfMetadata,
  type ScrubMetadataResult,
} from '../core/pdfEngine';
import { createPrivacyReceipt, type PrivacyReceipt } from '../core/privacyProof';
import type { LoadedPdfFile, SessionReceiptEntry, ToastTone } from '../types/session';
import { triggerPdfDownload } from '../utils/download';
import { ActiveFileDeck } from './ActiveFileDeck';
import { PrivacyReceiptPanel } from './PrivacyReceiptPanel';
import { ActionButton } from './ui/ActionButton';
import { EmptyState } from './ui/EmptyState';
import { GlassCard } from './ui/GlassCard';
import { StatusBadge } from './ui/StatusBadge';

interface MetadataInspectorViewProps {
  files: LoadedPdfFile[];
  loadingDemo: boolean;
  onAddFiles: (files: FileList) => void;
  onLoadDemo: (addSecond?: boolean) => void;
  onRemoveFile: (id: string) => void;
  onMoveFile: (index: number, direction: -1 | 1) => void;
  onRequestClearSession: () => void;
  onChainOutput: (bytes: Uint8Array, name: string) => Promise<void>;
  onRecordReceipt: (entry: SessionReceiptEntry) => void;
  onNotify: (tone: ToastTone, title: string, detail?: string) => void;
}

const FIELDS: Array<{ key: keyof PdfMetadata; label: string; hint: string }> = [
  { key: 'title', label: 'Title', hint: 'Embedded document title' },
  { key: 'author', label: 'Author', hint: 'Often exposes real name or username' },
  { key: 'subject', label: 'Subject', hint: 'Internal topic or classification' },
  { key: 'creator', label: 'Creator App', hint: 'Originating editor or workstation' },
  { key: 'producer', label: 'PDF Producer', hint: 'PDF export library fingerprint' },
  { key: 'keywords', label: 'Keywords', hint: 'Hidden index tags' },
  { key: 'creationDate', label: 'Creation Date', hint: 'Exact creation timestamp' },
  { key: 'modificationDate', label: 'Modification Date', hint: 'Last revision timestamp' },
];

export const MetadataInspectorView: React.FC<MetadataInspectorViewProps> = ({
  files,
  loadingDemo,
  onAddFiles,
  onLoadDemo,
  onRemoveFile,
  onMoveFile,
  onRequestClearSession,
  onChainOutput,
  onRecordReceipt,
  onNotify,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const receiptRef = useRef<HTMLDivElement>(null);
  const [scrubbing, setScrubbing] = useState(false);
  const [scrubResult, setScrubResult] = useState<ScrubMetadataResult | null>(null);
  const [receipt, setReceipt] = useState<PrivacyReceipt | null>(null);
  const [outputFilename, setOutputFilename] = useState('');

  const primaryFile = files[0] ?? null;

  useEffect(() => {
    setScrubResult(null);
    setReceipt(null);
  }, [primaryFile?.id]);

  useEffect(() => {
    if (receipt && receiptRef.current) {
      receiptRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [receipt]);

  const populatedCount = primaryFile
    ? FIELDS.filter(({ key }) => primaryFile.inspection.metadata[key] !== null).length
    : 0;

  const handleScrub = async () => {
    if (!primaryFile) return;
    setScrubbing(true);
    const start = performance.now();
    try {
      const res = await inspectAndScrubMetadata(primaryFile.bytes);
      const outInfo = await inspectPdf(res.bytes);
      const durationMs = performance.now() - start;
      const base = primaryFile.name.replace(/\.pdf$/i, '');
      const outName = `${base}-scrubbed.pdf`;
      const newReceipt = await createPrivacyReceipt({
        operation: 'Metadata Privacy Scrub',
        inputBuffers: [primaryFile.bytes],
        outputBuffer: res.bytes,
        durationMs,
        inputPageCount: primaryFile.inspection.pageCount,
        outputPageCount: outInfo.pageCount,
      });

      const notes = [
        res.strippedFields.length > 0
          ? `Stripped ${res.strippedFields.length} hidden fields: ${res.strippedFields.join(', ')}.`
          : 'Verified document contained no embedded metadata fields.',
      ];

      setScrubResult(res);
      setReceipt(newReceipt);
      setOutputFilename(outName);
      onRecordReceipt({
        id: `scrub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        filename: outName,
        bytes: res.bytes,
        receipt: newReceipt,
        extraNotes: notes,
      });
      onNotify(
        'success',
        'Metadata Scrubbed',
        res.strippedFields.length > 0
          ? `Removed ${res.strippedFields.length} hidden metadata properties locally.`
          : 'Document verified clean.'
      );
    } catch (err) {
      onNotify(
        'error',
        'Scrub Failed',
        err instanceof Error ? err.message : 'Unable to scrub metadata.'
      );
    } finally {
      setScrubbing(false);
    }
  };

  return (
    <div className="space-y-6 min-w-0">
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onAddFiles(e.target.files);
            e.target.value = '';
          }
        }}
        className="sr-only"
        aria-label="Select PDF to inspect metadata"
      />

      <div className="space-y-2">
        <StatusBadge tone="cyan" icon={<FileSearch className="w-3.5 h-3.5" />}>
          Pre-Share Privacy Audit
        </StatusBadge>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-50">
          Metadata Inspector &amp; Scrubber
        </h1>
        <p className="text-sm sm:text-base text-slate-400 max-w-2xl">
          Inspect embedded PDF Info dictionary entries and strip identifying author, software,
          keyword, and timestamp fingerprints before sharing contracts or resumes.
        </p>
      </div>

      {!primaryFile ? (
        <EmptyState
          icon={<FileSearch className="w-6 h-6" />}
          title="Load a PDF to Inspect Hidden Metadata"
          description="Open any PDF from your device or load our Demo PDF (which includes realistic sample metadata) to audit and scrub all 8 fields."
          action={
            <div className="flex flex-wrap items-center justify-center gap-3">
              <ActionButton
                variant="primary"
                size="md"
                loading={loadingDemo}
                icon={<FilePlus2 className="w-4 h-4" />}
                onClick={() => onLoadDemo(false)}
              >
                Load Demo PDF (1-Tap Test)
              </ActionButton>
              <ActionButton
                variant="secondary"
                size="md"
                icon={<Upload className="w-4 h-4 text-[#00E5FF]" />}
                onClick={() => inputRef.current?.click()}
              >
                Select PDF
              </ActionButton>
            </div>
          }
        />
      ) : (
        <>
          <ActiveFileDeck
            files={files}
            multiFile={false}
            loadingDemo={loadingDemo}
            onAddFiles={onAddFiles}
            onLoadDemo={onLoadDemo}
            onRemoveFile={onRemoveFile}
            onMoveFile={onMoveFile}
            onRequestClearSession={onRequestClearSession}
          />

          <GlassCard padding="md" className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-semibold text-slate-100">Embedded PDF Properties</h2>
                  {populatedCount > 0 ? (
                    <StatusBadge tone="amber" icon={<ShieldAlert className="w-3.5 h-3.5" />}>
                      {populatedCount} of 8 Fields Populated
                    </StatusBadge>
                  ) : (
                    <StatusBadge tone="emerald" icon={<CheckCircle2 className="w-3.5 h-3.5" />}>
                      0 Fields Populated (Clean)
                    </StatusBadge>
                  )}
                </div>
                <p className="text-xs text-slate-400">
                  Inspecting <span className="font-mono text-slate-200">{primaryFile.name}</span>
                </p>
              </div>

              <ActionButton
                variant="primary"
                size="md"
                loading={scrubbing}
                loadingLabel="Scrubbing Locally..."
                icon={<ShieldAlert className="w-4 h-4" />}
                onClick={handleScrub}
              >
                Scrub Hidden Metadata
              </ActionButton>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#050816]/85">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-xs text-slate-400">
                    <th className="py-3 px-4 font-medium">Property</th>
                    <th className="py-3 px-4 font-medium">Current Value</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/75">
                  {FIELDS.map(({ key, label, hint }) => {
                    const currentVal = primaryFile.inspection.metadata[key];
                    const afterVal = scrubResult ? scrubResult.after[key] : undefined;
                    const wasStripped = scrubResult && currentVal !== null && afterVal === null;

                    return (
                      <tr key={key}>
                        <td className="py-3 px-4 align-top whitespace-nowrap">
                          <p className="font-medium text-slate-200">{label}</p>
                          <p className="text-xs text-slate-500">{hint}</p>
                        </td>
                        <td className="py-3 px-4 align-top font-mono text-xs text-slate-200 break-all">
                          {currentVal ?? <span className="text-slate-600">(empty)</span>}
                        </td>
                        <td className="py-3 px-4 align-top whitespace-nowrap">
                          {wasStripped ? (
                            <StatusBadge tone="emerald">Stripped</StatusBadge>
                          ) : currentVal !== null ? (
                            <StatusBadge tone="amber">Detected</StatusBadge>
                          ) : (
                            <StatusBadge tone="neutral">Clean</StatusBadge>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </GlassCard>

          {receipt && scrubResult && (
            <div ref={receiptRef}>
              <PrivacyReceiptPanel
                receipt={receipt}
                outputFilename={outputFilename}
                extraNotes={[
                  scrubResult.strippedFields.length > 0
                    ? `Removed ${scrubResult.strippedFields.length} fields: ${scrubResult.strippedFields.join(', ')}.`
                    : 'Verified clean — no embedded metadata remained.',
                ]}
                onDownload={() => triggerPdfDownload(scrubResult.bytes, outputFilename)}
                onChainIntoNextTool={async () => {
                  await onChainOutput(scrubResult.bytes, outputFilename);
                  setScrubResult(null);
                  setReceipt(null);
                }}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
};
