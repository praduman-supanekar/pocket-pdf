import React, { useRef, useState } from 'react';
import { FilePlus2, Lock, Upload } from 'lucide-react';
import { ActionButton } from './ui/ActionButton';
import { StatusBadge } from './ui/StatusBadge';

interface HeroDropzoneProps {
  loadingDemo: boolean;
  onAddFiles: (files: FileList) => void;
  onLoadDemo: () => void;
  onJumpToImages?: () => void;
}

export const HeroDropzone: React.FC<HeroDropzoneProps> = ({
  loadingDemo,
  onAddFiles,
  onLoadDemo,
  onJumpToImages,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onAddFiles(e.dataTransfer.files);
    }
  };

  return (
    <section aria-label="PocketPDF Vault Entry" className="space-y-6">
      {/* Compact Futuristic Hero Header */}
      <div className="space-y-3">
        <StatusBadge tone="cyan" icon={<Lock className="w-3.5 h-3.5" />}>
          Obsidian Privacy Vault · Pure Local pdf-lib
        </StatusBadge>
        <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-50 max-w-2xl">
          Process Sensitive PDFs Without Uploading a Single Byte.
        </h1>
        <p className="text-sm sm:text-base text-slate-300 max-w-2xl leading-relaxed">
          Merge, split, rotate, watermark, scrub hidden metadata, and chain batch pipelines directly
          inside device memory — verified with SHA-256 receipts.
        </p>
      </div>

      {/* Glowing Drag-and-Drop / Tap-to-Upload Vault Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`vault-dropzone rounded-2xl border-2 border-dashed p-6 sm:p-10 transition-colors ${
          dragging
            ? 'border-[#00E5FF] bg-[#00E5FF]/10'
            : 'border-slate-700/90 hover:border-[#00E5FF]/55'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              onAddFiles(e.target.files);
              e.target.value = '';
            }
          }}
          className="sr-only"
          aria-label="Upload PDF documents"
        />

        <div className="flex flex-col items-center text-center gap-5 max-w-xl mx-auto">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#00E5FF]/35 bg-[#050816]/85 text-[#00E5FF] shadow-[0_0_28px_-6px_rgba(0,229,255,0.45)]">
            <Upload className="w-6 h-6" aria-hidden="true" />
          </div>

          <div className="space-y-1.5">
            <h2 className="text-lg sm:text-xl font-semibold text-slate-50">
              Drop PDF files here or tap to open from device
            </h2>
            <p className="text-sm text-slate-400">
              Supports single or multi-file batches. Everything stays in local RAM.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 w-full sm:w-auto">
            <ActionButton
              variant="primary"
              size="lg"
              loading={loadingDemo}
              loadingLabel="Generating Demo PDF..."
              icon={<FilePlus2 className="w-4 h-4" />}
              onClick={onLoadDemo}
              className="w-full sm:w-auto"
            >
              Load Demo PDF (1-Tap Test)
            </ActionButton>

            <ActionButton
              variant="secondary"
              size="lg"
              icon={<Upload className="w-4 h-4 text-[#00E5FF]" />}
              onClick={() => inputRef.current?.click()}
              className="w-full sm:w-auto"
            >
              Select PDF from Device
            </ActionButton>
          </div>

          {onJumpToImages && (
            <button
              type="button"
              onClick={onJumpToImages}
              className="min-h-[44px] px-3 text-xs font-medium text-slate-400 hover:text-[#00E5FF] transition-colors"
            >
              Need to convert PNG or JPEG photos instead? Open Images → PDF
            </button>
          )}
        </div>
      </div>
    </section>
  );
};
