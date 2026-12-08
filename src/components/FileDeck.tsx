import React, { useRef } from 'react';
import { ArrowDown, ArrowUp, FileText, FilePlus2, Trash2, Upload } from 'lucide-react';
import type { PdfInspection } from '../core/pdfEngine';
import { formatBytes } from '../core/privacyProof';

export interface LoadedPdfFile {
  id: string;
  name: string;
  bytes: Uint8Array;
  inspection: PdfInspection;
}

interface FileDeckProps {
  files: LoadedPdfFile[];
  multiFile: boolean;
  loadingDemo: boolean;
  onAddFiles: (files: FileList) => void;
  onLoadDemo: (addSecond?: boolean) => void;
  onRemoveFile: (id: string) => void;
  onMoveFile: (index: number, direction: -1 | 1) => void;
  onClearAll: () => void;
}

export const FileDeck: React.FC<FileDeckProps> = ({
  files,
  multiFile,
  loadingDemo,
  onAddFiles,
  onLoadDemo,
  onRemoveFile,
  onMoveFile,
  onClearAll,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onAddFiles(e.dataTransfer.files);
    }
  };

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDrop}
        className="rounded-xl border border-dashed border-slate-700 bg-[#0b1229]/70 p-5 md:p-6 transition-colors hover:border-cyan-500/50"
      >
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
          aria-label={multiFile ? 'Upload PDF files' : 'Upload a PDF file'}
        />

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-100">
              {multiFile ? 'Drop PDF files here' : 'Select or drop a PDF document'}
            </h2>
            <p className="text-sm text-slate-400">
              Processed strictly inside your device memory. Never uploaded to any server.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-lg border border-slate-700 bg-slate-800 text-slate-100 font-semibold text-sm hover:bg-slate-700 hover:border-cyan-500/50 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400"
            >
              <Upload className="w-4 h-4 text-cyan-400" aria-hidden="true" />
              {files.length > 0 && multiFile ? 'Add PDFs' : 'Choose PDF'}
            </button>

            <button
              type="button"
              disabled={loadingDemo}
              onClick={() => onLoadDemo(false)}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-lg border border-slate-700 bg-[#050816] text-slate-100 font-medium text-sm hover:border-cyan-500/60 hover:text-cyan-200 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <FilePlus2 className="w-4 h-4 text-cyan-400" aria-hidden="true" />
              {loadingDemo ? 'Generating...' : 'Load Demo PDF'}
            </button>

            {multiFile && files.length === 1 && (
              <button
                type="button"
                disabled={loadingDemo}
                onClick={() => onLoadDemo(true)}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-lg border border-slate-700 bg-[#050816] text-slate-200 font-medium text-sm hover:border-emerald-500/60 hover:text-emerald-200 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <FilePlus2 className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                Add 2nd Demo PDF
              </button>
            )}
          </div>
        </div>
      </div>

      {files.length > 0 && (
        <div className="rounded-xl border border-slate-800 bg-[#0b1229] divide-y divide-slate-800/80">
          <div className="flex items-center justify-between gap-2 px-4 py-3 text-xs text-slate-400">
            <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 min-w-0">
              <span className="whitespace-nowrap">
                {files.length} {files.length === 1 ? 'doc' : 'docs'}
              </span>
              <span className="text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className="font-mono tabular-nums text-slate-300 whitespace-nowrap">
                {files.reduce((sum, f) => sum + f.inspection.pageCount, 0)} pages
              </span>
              <span className="text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className="font-mono tabular-nums text-slate-300 whitespace-nowrap">
                {formatBytes(files.reduce((sum, f) => sum + f.bytes.byteLength, 0))}
              </span>
            </span>
            <button
              type="button"
              onClick={onClearAll}
              className="text-slate-400 hover:text-rose-400 transition-colors px-2 py-1 whitespace-nowrap shrink-0"
            >
              Clear all
            </button>
          </div>

          {files.map((file, idx) => (
            <div
              key={file.id}
              className="flex items-center justify-between gap-3 px-4 py-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <FileText className="w-5 h-5 text-cyan-400 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-100 truncate">{file.name}</p>
                  <p className="text-xs text-slate-400 font-mono tabular-nums">
                    {file.inspection.pageCount} {file.inspection.pageCount === 1 ? 'page' : 'pages'}
                    <span className="mx-1.5 text-slate-600" aria-hidden="true">
                      ·
                    </span>
                    {formatBytes(file.bytes.byteLength)}
                    {file.inspection.metadata.author && (
                      <>
                        <span className="mx-1.5 text-slate-600" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-sans text-amber-300/90">
                          Metadata present
                        </span>
                      </>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {multiFile && files.length > 1 && (
                  <>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => onMoveFile(idx, -1)}
                      aria-label={`Move ${file.name} up`}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 disabled:opacity-30 transition-colors"
                    >
                      <ArrowUp className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === files.length - 1}
                      onClick={() => onMoveFile(idx, 1)}
                      aria-label={`Move ${file.name} down`}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800/60 disabled:opacity-30 transition-colors"
                    >
                      <ArrowDown className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => onRemoveFile(file.id)}
                  aria-label={`Remove ${file.name}`}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800/60 transition-colors"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
