import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  FilePlus2,
  FileText,
  Trash2,
  Upload,
} from 'lucide-react';
import { formatBytes } from '../core/privacyProof';
import type { LoadedPdfFile } from '../types/session';
import { ActionButton } from './ui/ActionButton';
import { GlassCard } from './ui/GlassCard';
import { StatusBadge } from './ui/StatusBadge';

interface ActiveFileDeckProps {
  files: LoadedPdfFile[];
  multiFile: boolean;
  loadingDemo: boolean;
  onAddFiles: (files: FileList) => void;
  onLoadDemo: (addSecond?: boolean) => void;
  onRemoveFile: (id: string) => void;
  onMoveFile: (index: number, direction: -1 | 1) => void;
  onRequestClearSession: () => void;
}

export const ActiveFileDeck: React.FC<ActiveFileDeckProps> = ({
  files,
  multiFile,
  loadingDemo,
  onAddFiles,
  onLoadDemo,
  onRemoveFile,
  onMoveFile,
  onRequestClearSession,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const totalPages = files.reduce((sum, f) => sum + f.inspection.pageCount, 0);
  const totalBytes = files.reduce((sum, f) => sum + f.bytes.byteLength, 0);

  const copyPrefix = async (file: LoadedPdfFile) => {
    try {
      await navigator.clipboard.writeText(file.sha256);
      setCopiedId(file.id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <GlassCard padding="none" className="overflow-hidden">
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        multiple={multiFile}
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onAddFiles(e.target.files);
            e.target.value = '';
          }
        }}
        className="sr-only"
        aria-label={multiFile ? 'Add PDF files to active deck' : 'Replace PDF file'}
      />

      {/* Deck Summary Header */}
      <div className="px-4 sm:px-5 py-3.5 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-300 min-w-0">
          <span className="font-semibold text-slate-100 whitespace-nowrap">Active File Deck</span>
          <span className="text-slate-600" aria-hidden="true">
            ·
          </span>
          <span className="font-mono tabular-nums whitespace-nowrap">
            {files.length} {files.length === 1 ? 'file' : 'files'}
          </span>
          <span className="text-slate-600" aria-hidden="true">
            ·
          </span>
          <span className="font-mono tabular-nums whitespace-nowrap">{totalPages} pages</span>
          <span className="text-slate-600" aria-hidden="true">
            ·
          </span>
          <span className="font-mono tabular-nums text-[#00E5FF] whitespace-nowrap">
            {formatBytes(totalBytes)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ActionButton
            variant="secondary"
            size="sm"
            icon={<Upload className="w-3.5 h-3.5 text-[#00E5FF]" />}
            onClick={() => inputRef.current?.click()}
          >
            {multiFile ? 'Add PDFs' : 'Replace PDF'}
          </ActionButton>

          {multiFile && files.length < 2 && (
            <ActionButton
              variant="secondary"
              size="sm"
              loading={loadingDemo}
              icon={<FilePlus2 className="w-3.5 h-3.5 text-emerald-400" />}
              onClick={() => onLoadDemo(true)}
            >
              Add 2nd Demo PDF
            </ActionButton>
          )}

          <ActionButton
            variant="ghost"
            size="sm"
            onClick={onRequestClearSession}
            className="text-slate-400 hover:text-rose-300"
          >
            Clear Session
          </ActionButton>
        </div>
      </div>

      {/* File Rows */}
      <div className="divide-y divide-slate-800/75">
        {files.map((file, idx) => {
          const hasMeta = Object.values(file.inspection.metadata).some((v) => v !== null);
          return (
            <div
              key={file.id}
              className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start sm:items-center gap-3 min-w-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#00E5FF]/30 bg-[#050816]/85 text-[#00E5FF]">
                  <FileText className="w-5 h-5" aria-hidden="true" />
                </div>

                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <p className="text-sm font-semibold text-slate-100 truncate max-w-[230px] sm:max-w-md">
                      {file.name}
                    </p>
                    {file.isDemo && <StatusBadge tone="violet">Demo PDF</StatusBadge>}
                    {file.isEncrypted && <StatusBadge tone="cyan">Encrypted PDF</StatusBadge>}
                    {!file.isEncrypted && hasMeta && (
                      <StatusBadge tone="amber">Metadata Found</StatusBadge>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400 font-mono tabular-nums">
                    <span>
                      {file.isEncrypted
                        ? 'Password Protected'
                        : `${file.inspection.pageCount} ${
                            file.inspection.pageCount === 1 ? 'page' : 'pages'
                          }`}
                    </span>
                    <span className="text-slate-600" aria-hidden="true">
                      ·
                    </span>
                    <span>{formatBytes(file.bytes.byteLength)}</span>
                    <span className="text-slate-600" aria-hidden="true">
                      ·
                    </span>
                    <button
                      type="button"
                      onClick={() => copyPrefix(file)}
                      aria-label={`Copy full input SHA-256 for ${file.name}`}
                      className="inline-flex items-center gap-1 text-cyan-300 hover:text-[#00E5FF] transition-colors"
                    >
                      <span>SHA-256: {file.sha256.slice(0, 12)}…</span>
                      {copiedId === file.id ? (
                        <Check className="w-3 h-3 text-emerald-400" aria-hidden="true" />
                      ) : (
                        <Copy className="w-3 h-3" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-1 shrink-0">
                {multiFile && files.length > 1 && (
                  <>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => onMoveFile(idx, -1)}
                      aria-label={`Move ${file.name} up`}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 disabled:opacity-30 transition-colors"
                    >
                      <ArrowUp className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === files.length - 1}
                      onClick={() => onMoveFile(idx, 1)}
                      aria-label={`Move ${file.name} down`}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 disabled:opacity-30 transition-colors"
                    >
                      <ArrowDown className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => onRemoveFile(file.id)}
                  aria-label={`Remove ${file.name}`}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </GlassCard>
  );
};
