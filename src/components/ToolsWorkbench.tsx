import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Combine,
  Eraser,
  FileImage,
  Hash,
  Minimize2,
  Play,
  RotateCw,
  Scissors,
  ShieldAlert,
  Stamp,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  addPageNumbers,
  addWatermark,
  deletePages,
  imagesToPdf,
  inspectAndScrubMetadata,
  inspectPdf,
  mergePdfs,
  optimizePdf,
  parsePageRange,
  reorderPages,
  rotatePdf,
  splitPdf,
  type ImageInput,
  type PageNumberPosition,
  type PdfMetadata,
  type ScrubMetadataResult,
} from '../core/pdfEngine';
import { createPrivacyReceipt, formatBytes, type PrivacyReceipt } from '../core/privacyProof';
import type { LoadedPdfFile, SessionReceiptEntry, ToastTone } from '../types/session';
import { createDemoPngInputs, triggerPdfDownload } from '../utils/download';
import { ActiveFileDeck } from './ActiveFileDeck';
import { HeroDropzone } from './HeroDropzone';
import { PrivacyReceiptPanel } from './PrivacyReceiptPanel';
import { ActionButton } from './ui/ActionButton';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { GlassCard } from './ui/GlassCard';
import { StatusBadge } from './ui/StatusBadge';

export type ToolId =
  | 'merge'
  | 'split'
  | 'rotate'
  | 'delete'
  | 'reorder'
  | 'watermark'
  | 'pageNumbers'
  | 'imagesToPdf'
  | 'scrubMetadata'
  | 'optimize';

interface ToolDefinition {
  id: ToolId;
  name: string;
  pillLabel: string;
  category: 'Organize' | 'Enhance & Convert' | 'Privacy & Optimize';
  description: string;
  multiFile?: boolean;
  icon: React.ComponentType<{ className?: string }>;
}

export const TOOLS: ToolDefinition[] = [
  {
    id: 'merge',
    name: 'Merge PDFs',
    pillLabel: 'Merge',
    category: 'Organize',
    description: 'Combine multiple PDF documents in your exact chosen order.',
    multiFile: true,
    icon: Combine,
  },
  {
    id: 'split',
    name: 'Split & Extract',
    pillLabel: 'Split',
    category: 'Organize',
    description: 'Extract exact page ranges such as "1-3, 5, 7-9" into a new PDF.',
    icon: Scissors,
  },
  {
    id: 'rotate',
    name: 'Rotate Pages',
    pillLabel: 'Rotate',
    category: 'Organize',
    description: 'Rotate all or selected pages clockwise by 90°, 180°, or 270°.',
    icon: RotateCw,
  },
  {
    id: 'delete',
    name: 'Delete Pages',
    pillLabel: 'Delete',
    category: 'Organize',
    description: 'Select unwanted pages to remove cleanly from your PDF.',
    icon: Eraser,
  },
  {
    id: 'reorder',
    name: 'Reorder Pages',
    pillLabel: 'Reorder',
    category: 'Organize',
    description: 'Rearrange page sequence arbitrarily without re-encoding content.',
    icon: ArrowLeft,
  },
  {
    id: 'watermark',
    name: 'Diagonal Watermark',
    pillLabel: 'Watermark',
    category: 'Enhance & Convert',
    description: 'Stamp a translucent diagonal text watermark across every page.',
    icon: Stamp,
  },
  {
    id: 'pageNumbers',
    name: 'Page Numbers',
    pillLabel: 'Page Numbers',
    category: 'Enhance & Convert',
    description: 'Stamp clean typographic page numbers (1 / N) in footer or header.',
    icon: Hash,
  },
  {
    id: 'imagesToPdf',
    name: 'Images to PDF',
    pillLabel: 'Images → PDF',
    category: 'Enhance & Convert',
    description: 'Convert PNG or JPEG images into a cleanly fitted multi-page A4 PDF.',
    icon: FileImage,
  },
  {
    id: 'scrubMetadata',
    name: 'Scrub Metadata',
    pillLabel: 'Scrub Metadata',
    category: 'Privacy & Optimize',
    description:
      'Audit and completely strip hidden Title, Author, Creator, Keywords, and timestamps.',
    icon: ShieldAlert,
  },
  {
    id: 'optimize',
    name: 'Optimize PDF',
    pillLabel: 'Optimize',
    category: 'Privacy & Optimize',
    description:
      'Repack PDF structures with compressed object streams and report exact byte savings.',
    icon: Minimize2,
  },
];

interface ToolsWorkbenchProps {
  files: LoadedPdfFile[];
  toolFilter: string;
  loadingDemo: boolean;
  onAddFiles: (fileList: FileList) => void;
  onLoadDemo: (addSecond?: boolean) => void;
  onRemoveFile: (id: string) => void;
  onMoveFile: (index: number, direction: -1 | 1) => void;
  onRequestClearSession: () => void;
  onChainOutput: (bytes: Uint8Array, name: string) => Promise<void>;
  onRecordReceipt: (entry: SessionReceiptEntry) => void;
  onNotify: (tone: ToastTone, title: string, detail?: string) => void;
}

interface ToolOutputState {
  bytes: Uint8Array;
  filename: string;
  receipt: PrivacyReceipt;
  extraNotes?: string[];
  scrubResult?: ScrubMetadataResult;
}

const METADATA_LABELS: Array<{ key: keyof PdfMetadata; label: string }> = [
  { key: 'title', label: 'Title' },
  { key: 'author', label: 'Author' },
  { key: 'subject', label: 'Subject' },
  { key: 'creator', label: 'Creator App' },
  { key: 'producer', label: 'PDF Producer' },
  { key: 'keywords', label: 'Keywords' },
  { key: 'creationDate', label: 'Created At' },
  { key: 'modificationDate', label: 'Modified At' },
];

export const ToolsWorkbench: React.FC<ToolsWorkbenchProps> = ({
  files,
  toolFilter,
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
  const [activeToolId, setActiveToolId] = useState<ToolId>('watermark');
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<ToolOutputState | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  // Split state
  const [splitExpr, setSplitExpr] = useState('1-2');

  // Rotate state
  const [rotateDeg, setRotateDeg] = useState<90 | 180 | 270>(90);
  const [rotateScope, setRotateScope] = useState<'all' | 'range'>('all');
  const [rotateRangeExpr, setRotateRangeExpr] = useState('1');

  // Delete state
  const [deleteSelected, setDeleteSelected] = useState<number[]>([]);

  // Reorder state
  const [pageOrder, setPageOrder] = useState<number[]>([]);

  // Watermark state
  const [wmText, setWmText] = useState('CONFIDENTIAL');
  const [wmOpacity, setWmOpacity] = useState(0.22);
  const [wmFontSize, setWmFontSize] = useState(48);
  const [wmAngle, setWmAngle] = useState(45);

  // Page numbers state
  const [numPosition, setNumPosition] = useState<PageNumberPosition>('bottom-center');
  const [numFormat, setNumFormat] = useState<'page-of-total' | 'page-only' | 'dash-page'>(
    'page-of-total'
  );
  const [numFontSize, setNumFontSize] = useState(11);
  const [numStartAt, setNumStartAt] = useState(1);

  // Images to PDF state
  const [images, setImages] = useState<ImageInput[]>([]);
  const imgInputRef = useRef<HTMLInputElement>(null);
  const receiptRef = useRef<HTMLDivElement>(null);

  const filteredTools = useMemo(() => {
    const q = toolFilter.trim().toLowerCase();
    if (!q) return TOOLS;
    return TOOLS.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.pillLabel.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
    );
  }, [toolFilter]);

  // If user searches and active tool is filtered out, jump smoothly to first match
  useEffect(() => {
    if (filteredTools.length > 0 && !filteredTools.some((t) => t.id === activeToolId)) {
      setActiveToolId(filteredTools[0].id);
      setError(null);
      setOutput(null);
    }
  }, [filteredTools, activeToolId]);

  useEffect(() => {
    if (output && receiptRef.current) {
      receiptRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [output]);

  const activeTool = useMemo(
    () => TOOLS.find((t) => t.id === activeToolId) ?? TOOLS[0],
    [activeToolId]
  );

  const primaryFile = files[0] ?? null;
  const totalPages = primaryFile?.inspection.pageCount ?? 0;

  useEffect(() => {
    if (totalPages > 0) {
      setPageOrder(Array.from({ length: totalPages }, (_, i) => i));
      setDeleteSelected([]);
      setSplitExpr(totalPages >= 2 ? `1-${Math.min(2, totalPages)}` : '1');
    } else {
      setPageOrder([]);
      setDeleteSelected([]);
    }
  }, [primaryFile?.id, totalPages]);

  const handleSelectTool = (toolId: ToolId) => {
    setActiveToolId(toolId);
    setError(null);
    setOutput(null);
  };

  const handleImageUpload = async (fileList: FileList) => {
    setError(null);
    const next: ImageInput[] = [];
    for (const file of Array.from(fileList)) {
      const mime =
        file.type === 'image/png' || file.name.toLowerCase().endsWith('.png')
          ? 'image/png'
          : file.type === 'image/jpeg' ||
              file.name.toLowerCase().endsWith('.jpg') ||
              file.name.toLowerCase().endsWith('.jpeg')
            ? 'image/jpeg'
            : null;
      if (!mime) {
        const msg = `Unsupported image "${file.name}". Please choose PNG or JPEG files.`;
        setError(msg);
        onNotify('error', 'Unsupported Image', msg);
        continue;
      }
      const buf = await file.arrayBuffer();
      next.push({
        bytes: new Uint8Array(buf),
        mimeType: mime,
        name: file.name,
      });
    }
    if (next.length > 0) {
      setImages((prev) => [...prev, ...next]);
      onNotify('info', `Added ${next.length} image${next.length > 1 ? 's' : ''}`);
    }
  };

  const handleLoadSampleImages = async () => {
    setError(null);
    const demoImgs = await createDemoPngInputs();
    setImages(demoImgs);
    onNotify('success', 'Demo PNGs Ready', 'Generated 2 local canvas PNGs (0 bytes uploaded).');
  };

  const moveImage = (index: number, dir: -1 | 1) => {
    setImages((prev) => {
      const target = index + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const toggleDeletePage = (idx: number) => {
    setDeleteSelected((prev) =>
      prev.includes(idx) ? prev.filter((p) => p !== idx) : [...prev, idx]
    );
  };

  const movePageOrder = (pos: number, dir: -1 | 1) => {
    setPageOrder((prev) => {
      const target = pos + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(pos, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const executeTool = async () => {
    setError(null);
    setOutput(null);
    setRunning(true);
    const start = performance.now();

    try {
      let resultBytes: Uint8Array;
      let filename = 'pocketpdf-output.pdf';
      let inputBuffers: Uint8Array[] = [];
      let inputPages: number | undefined;
      let extraNotes: string[] | undefined;
      let scrubResult: ScrubMetadataResult | undefined;

      const baseName = primaryFile
        ? primaryFile.name.replace(/\.pdf$/i, '')
        : 'pocketpdf-document';

      switch (activeToolId) {
        case 'merge': {
          if (files.length < 2) {
            throw new Error(
              'Load at least 2 PDF files to merge. Tap "Add 2nd Demo PDF" above to test immediately.'
            );
          }
          inputBuffers = files.map((f) => f.bytes);
          inputPages = files.reduce((s, f) => s + f.inspection.pageCount, 0);
          resultBytes = await mergePdfs(inputBuffers);
          filename = `merged-${files.length}-files.pdf`;
          break;
        }
        case 'split': {
          if (!primaryFile) throw new Error('Load a PDF document first.');
          inputBuffers = [primaryFile.bytes];
          inputPages = primaryFile.inspection.pageCount;
          resultBytes = await splitPdf(primaryFile.bytes, splitExpr);
          filename = `${baseName}-split.pdf`;
          break;
        }
        case 'rotate': {
          if (!primaryFile) throw new Error('Load a PDF document first.');
          inputBuffers = [primaryFile.bytes];
          inputPages = primaryFile.inspection.pageCount;
          const targetIndices =
            rotateScope === 'range'
              ? parsePageRange(rotateRangeExpr, primaryFile.inspection.pageCount)
              : undefined;
          resultBytes = await rotatePdf(primaryFile.bytes, rotateDeg, targetIndices);
          filename = `${baseName}-rotated-${rotateDeg}.pdf`;
          break;
        }
        case 'delete': {
          if (!primaryFile) throw new Error('Load a PDF document first.');
          inputBuffers = [primaryFile.bytes];
          inputPages = primaryFile.inspection.pageCount;
          resultBytes = await deletePages(primaryFile.bytes, deleteSelected);
          filename = `${baseName}-trimmed.pdf`;
          break;
        }
        case 'reorder': {
          if (!primaryFile) throw new Error('Load a PDF document first.');
          inputBuffers = [primaryFile.bytes];
          inputPages = primaryFile.inspection.pageCount;
          resultBytes = await reorderPages(primaryFile.bytes, pageOrder);
          filename = `${baseName}-reordered.pdf`;
          break;
        }
        case 'watermark': {
          if (!primaryFile) throw new Error('Load a PDF document first.');
          inputBuffers = [primaryFile.bytes];
          inputPages = primaryFile.inspection.pageCount;
          resultBytes = await addWatermark(primaryFile.bytes, {
            text: wmText,
            opacity: wmOpacity,
            fontSize: wmFontSize,
            angle: wmAngle,
          });
          filename = `${baseName}-watermarked.pdf`;
          break;
        }
        case 'pageNumbers': {
          if (!primaryFile) throw new Error('Load a PDF document first.');
          inputBuffers = [primaryFile.bytes];
          inputPages = primaryFile.inspection.pageCount;
          resultBytes = await addPageNumbers(primaryFile.bytes, {
            position: numPosition,
            format: numFormat,
            fontSize: numFontSize,
            startAt: numStartAt,
          });
          filename = `${baseName}-numbered.pdf`;
          break;
        }
        case 'imagesToPdf': {
          if (images.length === 0) {
            throw new Error('Add at least one PNG or JPEG image (or load Sample PNGs).');
          }
          inputBuffers = images.map((i) => i.bytes);
          inputPages = images.length;
          resultBytes = await imagesToPdf(images);
          filename = `images-${images.length}-pages.pdf`;
          break;
        }
        case 'scrubMetadata': {
          if (!primaryFile) throw new Error('Load a PDF document first.');
          inputBuffers = [primaryFile.bytes];
          inputPages = primaryFile.inspection.pageCount;
          scrubResult = await inspectAndScrubMetadata(primaryFile.bytes);
          resultBytes = scrubResult.bytes;
          filename = `${baseName}-scrubbed.pdf`;
          extraNotes = [
            scrubResult.strippedFields.length > 0
              ? `Stripped ${scrubResult.strippedFields.length} metadata fields: ${scrubResult.strippedFields.join(', ')}.`
              : 'All metadata fields verified clean.',
          ];
          break;
        }
        case 'optimize': {
          if (!primaryFile) throw new Error('Load a PDF document first.');
          inputBuffers = [primaryFile.bytes];
          inputPages = primaryFile.inspection.pageCount;
          const opt = await optimizePdf(primaryFile.bytes);
          resultBytes = opt.bytes;
          filename = `${baseName}-optimized.pdf`;
          extraNotes = [
            `Object stream repacking: ${formatBytes(opt.beforeBytes)} → ${formatBytes(opt.afterBytes)} (${
              opt.savedBytes >= 0
                ? `saved ${formatBytes(opt.savedBytes)} / ${opt.savingsPercent}%`
                : `delta +${formatBytes(Math.abs(opt.savedBytes))}`
            }).`,
          ];
          break;
        }
      }

      const outInfo = await inspectPdf(resultBytes);
      const durationMs = performance.now() - start;
      const receipt = await createPrivacyReceipt({
        operation: activeTool.name,
        inputBuffers,
        outputBuffer: resultBytes,
        durationMs,
        inputPageCount: inputPages,
        outputPageCount: outInfo.pageCount,
      });

      const nextOut: ToolOutputState = {
        bytes: resultBytes,
        filename,
        receipt,
        extraNotes,
        scrubResult,
      };
      setOutput(nextOut);
      onRecordReceipt({
        id: `receipt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        filename,
        bytes: resultBytes,
        receipt,
        extraNotes,
      });
      onNotify(
        'success',
        `${activeTool.name} Complete`,
        `Processed locally in ${receipt.durationMs.toFixed(1)} ms · 0 bytes uploaded.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to process PDF.';
      setError(msg);
      onNotify('error', `${activeTool.name} Validation`, msg);
    } finally {
      setRunning(false);
    }
  };

  const handleRunClick = () => {
    if (activeToolId === 'delete') {
      if (!primaryFile) {
        setError('Load a PDF document first.');
        return;
      }
      if (deleteSelected.length === 0) {
        setError('Select at least one page to delete.');
        return;
      }
      if (deleteSelected.length >= totalPages) {
        setError('Cannot delete every page; at least one page must remain.');
        return;
      }
      setConfirmDeleteOpen(true);
      return;
    }
    void executeTool();
  };

  const showHeroEmpty = files.length === 0 && activeToolId !== 'imagesToPdf';

  return (
    <div className="space-y-6 min-w-0">
      {/* Hero Dropzone when no file is loaded */}
      {showHeroEmpty ? (
        <HeroDropzone
          loadingDemo={loadingDemo}
          onAddFiles={onAddFiles}
          onLoadDemo={() => onLoadDemo(false)}
          onJumpToImages={() => handleSelectTool('imagesToPdf')}
        />
      ) : null}

      {/* Quick-Switch Pills for All 10 Tools */}
      <section aria-label="PDF Tool Selector" className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold text-slate-400">
            {toolFilter.trim()
              ? `Matching Tools (${filteredTools.length} of 10)`
              : 'All 10 Offline PDF Tools'}
          </h2>
          <span className="text-xs text-slate-500 font-mono tabular-nums">
            {activeTool.category}
          </span>
        </div>

        {filteredTools.length === 0 ? (
          <GlassCard padding="sm" className="text-sm text-slate-400">
            No tools match &ldquo;{toolFilter}&rdquo;. Try Merge, Split, Watermark, Scrub, or
            Optimize.
          </GlassCard>
        ) : (
          <div
            role="tablist"
            aria-label="PDF tools"
            className="flex flex-wrap gap-2"
          >
            {filteredTools.map((tool) => {
              const Icon = tool.icon;
              const isActive = tool.id === activeToolId;
              return (
                <button
                  key={tool.id}
                  role="tab"
                  type="button"
                  aria-selected={isActive}
                  onClick={() => handleSelectTool(tool.id)}
                  className={`inline-flex items-center gap-2 min-h-[44px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-medium border transition-colors whitespace-nowrap ${
                    isActive
                      ? 'border-[#00E5FF]/60 bg-[#00E5FF]/15 text-[#00E5FF] shadow-[0_0_20px_-8px_rgba(0,229,255,0.55)]'
                      : 'border-slate-800 bg-[#0b1229]/75 text-slate-300 hover:border-slate-700 hover:text-slate-100'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{tool.pillLabel}</span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Active Workspace (Shown when a file is loaded OR in Images -> PDF mode) */}
      {!showHeroEmpty && (
        <div className="space-y-5">
          {/* Active File Deck (PDF mode) or Image Queue (Images -> PDF mode) */}
          {activeToolId === 'imagesToPdf' ? (
            <GlassCard padding="md" className="space-y-4">
              <input
                ref={imgInputRef}
                type="file"
                accept="image/png,image/jpeg,.png,.jpg,.jpeg"
                multiple
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    void handleImageUpload(e.target.files);
                    e.target.value = '';
                  }
                }}
                className="sr-only"
                aria-label="Upload PNG or JPEG images"
              />
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h2 className="text-base font-semibold text-slate-100">Image Queue (PNG / JPG)</h2>
                  <p className="text-sm text-slate-400">
                    Each image is auto-oriented (portrait or landscape A4) and embedded locally.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <ActionButton
                    variant="secondary"
                    size="md"
                    icon={<Upload className="w-4 h-4 text-[#00E5FF]" />}
                    onClick={() => imgInputRef.current?.click()}
                  >
                    Choose Images
                  </ActionButton>
                  <ActionButton
                    variant="secondary"
                    size="md"
                    icon={<FileImage className="w-4 h-4 text-emerald-400" />}
                    onClick={handleLoadSampleImages}
                  >
                    Load Demo PNGs
                  </ActionButton>
                </div>
              </div>

              {images.length > 0 && (
                <div className="rounded-xl border border-slate-800/90 bg-[#050816]/75 divide-y divide-slate-800/80">
                  <div className="flex items-center justify-between px-4 py-2.5 text-xs text-slate-400">
                    <span className="font-mono tabular-nums">
                      {images.length} {images.length === 1 ? 'image' : 'images'} ·{' '}
                      {formatBytes(images.reduce((s, img) => s + img.bytes.byteLength, 0))}
                    </span>
                    <button
                      type="button"
                      onClick={() => setImages([])}
                      className="min-h-[36px] px-2 text-slate-400 hover:text-rose-400 transition-colors"
                    >
                      Clear images
                    </button>
                  </div>
                  {images.map((img, idx) => (
                    <div
                      key={`${img.name ?? 'img'}-${idx}`}
                      className="flex items-center justify-between gap-3 px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-100 truncate">
                          {img.name ?? `Image ${idx + 1}`}
                        </p>
                        <p className="text-xs text-slate-400 font-mono tabular-nums">
                          {img.mimeType === 'image/png' ? 'PNG' : 'JPEG'} ·{' '}
                          {formatBytes(img.bytes.byteLength)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveImage(idx, -1)}
                          aria-label={`Move ${img.name ?? `Image ${idx + 1}`} up`}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-100 disabled:opacity-30"
                        >
                          <ArrowUp className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === images.length - 1}
                          onClick={() => moveImage(idx, 1)}
                          aria-label={`Move ${img.name ?? `Image ${idx + 1}`} down`}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-100 disabled:opacity-30"
                        >
                          <ArrowDown className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                          aria-label={`Remove ${img.name ?? `Image ${idx + 1}`}`}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-400"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </GlassCard>
          ) : (
            <ActiveFileDeck
              files={files}
              multiFile={Boolean(activeTool.multiFile)}
              loadingDemo={loadingDemo}
              onAddFiles={onAddFiles}
              onLoadDemo={onLoadDemo}
              onRemoveFile={onRemoveFile}
              onMoveFile={onMoveFile}
              onRequestClearSession={onRequestClearSession}
            />
          )}

          {/* Active Tool Control Panel */}
          <GlassCard
            role="region"
            aria-label={`${activeTool.name} Settings`}
            className="space-y-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-800/80">
              <div>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-50">{activeTool.name}</h1>
                <p className="mt-0.5 text-sm text-slate-400">{activeTool.description}</p>
              </div>
              <StatusBadge tone="cyan" className="self-start sm:self-center">
                {activeTool.category}
              </StatusBadge>
            </div>

            {activeToolId === 'merge' && (
              <div className="space-y-2 text-sm text-slate-300">
                <p>
                  PDFs merge top-to-bottom in the exact sequence listed in the Active File Deck.
                </p>
                {files.length < 2 && (
                  <p className="text-amber-300 text-xs">
                    Load at least 2 PDF files (or tap &ldquo;Add 2nd Demo PDF&rdquo;) to merge.
                  </p>
                )}
              </div>
            )}

            {activeToolId === 'split' && (
              <div className="space-y-4">
                <div>
                  <label htmlFor="split-range" className="block text-sm font-medium text-slate-200">
                    Page Range Expression
                  </label>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Comma-separated pages or ranges (example:{' '}
                    <span className="font-mono text-cyan-300">1-2, 4</span>). Document has{' '}
                    <span className="font-mono tabular-nums text-slate-200">{totalPages}</span>{' '}
                    pages.
                  </p>
                  <input
                    id="split-range"
                    type="text"
                    value={splitExpr}
                    onChange={(e) => {
                      setSplitExpr(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="1-3, 5"
                    className="mt-2 w-full sm:max-w-sm min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3.5 py-2 text-sm font-mono text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                  />
                </div>
                {totalPages > 1 && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setSplitExpr(`1-${Math.ceil(totalPages / 2)}`)}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-700 bg-[#050816] text-xs font-medium text-slate-200 hover:border-[#00E5FF]/60 hover:text-[#00E5FF]"
                    >
                      First half (1–{Math.ceil(totalPages / 2)})
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSplitExpr(
                          Array.from({ length: totalPages }, (_, i) => i + 1)
                            .filter((n) => n % 2 === 1)
                            .join(', ')
                        )
                      }
                      className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-700 bg-[#050816] text-xs font-medium text-slate-200 hover:border-[#00E5FF]/60 hover:text-[#00E5FF]"
                    >
                      Odd pages
                    </button>
                    <button
                      type="button"
                      onClick={() => setSplitExpr(`${totalPages}`)}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-700 bg-[#050816] text-xs font-medium text-slate-200 hover:border-[#00E5FF]/60 hover:text-[#00E5FF]"
                    >
                      Last page only
                    </button>
                  </div>
                )}
              </div>
            )}

            {activeToolId === 'rotate' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div>
                  <span className="block text-sm font-medium text-slate-200 mb-2">
                    Clockwise Angle
                  </span>
                  <div className="inline-flex rounded-xl border border-slate-800 bg-[#050816] p-1 gap-1">
                    {([90, 180, 270] as const).map((deg) => (
                      <button
                        key={deg}
                        type="button"
                        onClick={() => setRotateDeg(deg)}
                        className={`min-h-[44px] px-4 rounded-lg text-sm font-mono font-semibold transition-colors ${
                          rotateDeg === deg
                            ? 'bg-[#00E5FF] text-[#050816]'
                            : 'text-slate-300 hover:text-slate-100'
                        }`}
                      >
                        {deg}°
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-sm font-medium text-slate-200 mb-2">
                    Target Pages
                  </span>
                  <div className="inline-flex rounded-xl border border-slate-800 bg-[#050816] p-1 gap-1">
                    <button
                      type="button"
                      onClick={() => setRotateScope('all')}
                      className={`min-h-[44px] px-3.5 rounded-lg text-sm font-medium transition-colors ${
                        rotateScope === 'all'
                          ? 'bg-[#00E5FF] text-[#050816] font-semibold'
                          : 'text-slate-300 hover:text-slate-100'
                      }`}
                    >
                      All Pages
                    </button>
                    <button
                      type="button"
                      onClick={() => setRotateScope('range')}
                      className={`min-h-[44px] px-3.5 rounded-lg text-sm font-medium transition-colors ${
                        rotateScope === 'range'
                          ? 'bg-[#00E5FF] text-[#050816] font-semibold'
                          : 'text-slate-300 hover:text-slate-100'
                      }`}
                    >
                      Specific Pages
                    </button>
                  </div>
                  {rotateScope === 'range' && (
                    <input
                      type="text"
                      aria-label="Pages to rotate"
                      value={rotateRangeExpr}
                      onChange={(e) => setRotateRangeExpr(e.target.value)}
                      placeholder="e.g. 1, 3-4"
                      className="mt-3 w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3.5 py-2 text-sm font-mono text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                    />
                  )}
                </div>
              </div>
            )}

            {activeToolId === 'delete' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-medium text-slate-200">
                    Tap pages to mark for removal
                  </span>
                  <span className="text-xs font-mono tabular-nums text-slate-400">
                    {deleteSelected.length} selected ·{' '}
                    {Math.max(0, totalPages - deleteSelected.length)} remaining
                  </span>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                  {Array.from({ length: totalPages }, (_, idx) => {
                    const marked = deleteSelected.includes(idx);
                    return (
                      <button
                        key={idx}
                        type="button"
                        aria-pressed={marked}
                        onClick={() => toggleDeletePage(idx)}
                        className={`min-h-[48px] rounded-xl border text-sm font-mono font-medium transition-colors ${
                          marked
                            ? 'border-rose-500 bg-rose-500/18 text-rose-200 line-through'
                            : 'border-slate-700 bg-[#050816] text-slate-200 hover:border-[#00E5FF]/60'
                        }`}
                      >
                        P{idx + 1}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {activeToolId === 'reorder' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-medium text-slate-200">Output Page Sequence</span>
                  {pageOrder.length > 1 && (
                    <div className="flex items-center gap-2">
                      <ActionButton
                        variant="secondary"
                        size="sm"
                        onClick={() => setPageOrder((prev) => [...prev].reverse())}
                      >
                        Reverse Order
                      </ActionButton>
                      <ActionButton
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          setPageOrder(Array.from({ length: totalPages }, (_, i) => i))
                        }
                      >
                        Reset
                      </ActionButton>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {pageOrder.map((origIdx, pos) => (
                    <div
                      key={`${origIdx}-${pos}`}
                      className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#050816]/85 px-3 py-2"
                    >
                      <span className="text-sm font-mono tabular-nums text-slate-200">
                        #{pos + 1} → P{origIdx + 1}
                      </span>
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          disabled={pos === 0}
                          onClick={() => movePageOrder(pos, -1)}
                          aria-label={`Move Page ${origIdx + 1} earlier`}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-[#00E5FF] disabled:opacity-30"
                        >
                          <ArrowLeft className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={pos === pageOrder.length - 1}
                          onClick={() => movePageOrder(pos, 1)}
                          aria-label={`Move Page ${origIdx + 1} later`}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-[#00E5FF] disabled:opacity-30"
                        >
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeToolId === 'watermark' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="sm:col-span-2">
                  <label htmlFor="wm-text" className="block text-sm font-medium text-slate-200">
                    Watermark Text
                  </label>
                  <input
                    id="wm-text"
                    type="text"
                    value={wmText}
                    onChange={(e) => setWmText(e.target.value)}
                    placeholder="CONFIDENTIAL"
                    className="mt-1.5 w-full sm:max-w-md min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3.5 py-2 text-sm text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-sm">
                    <label htmlFor="wm-opacity" className="font-medium text-slate-200">
                      Opacity
                    </label>
                    <span className="font-mono tabular-nums text-[#00E5FF]">
                      {Math.round(wmOpacity * 100)}%
                    </span>
                  </div>
                  <input
                    id="wm-opacity"
                    type="range"
                    min={0.08}
                    max={0.7}
                    step={0.02}
                    value={wmOpacity}
                    onChange={(e) => setWmOpacity(Number(e.target.value))}
                    className="mt-2.5 w-full accent-[#00E5FF]"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-sm">
                    <label htmlFor="wm-size" className="font-medium text-slate-200">
                      Font Size
                    </label>
                    <span className="font-mono tabular-nums text-[#00E5FF]">{wmFontSize} pt</span>
                  </div>
                  <input
                    id="wm-size"
                    type="range"
                    min={20}
                    max={96}
                    step={2}
                    value={wmFontSize}
                    onChange={(e) => setWmFontSize(Number(e.target.value))}
                    className="mt-2.5 w-full accent-[#00E5FF]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <span className="block text-sm font-medium text-slate-200 mb-2">Angle</span>
                  <div className="inline-flex rounded-xl border border-slate-800 bg-[#050816] p-1 gap-1">
                    {[-45, 0, 30, 45].map((ang) => (
                      <button
                        key={ang}
                        type="button"
                        onClick={() => setWmAngle(ang)}
                        className={`min-h-[44px] px-3.5 rounded-lg text-sm font-mono font-medium transition-colors ${
                          wmAngle === ang
                            ? 'bg-[#00E5FF] text-[#050816] font-semibold'
                            : 'text-slate-300 hover:text-slate-100'
                        }`}
                      >
                        {ang}°
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeToolId === 'pageNumbers' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div>
                  <span className="block text-sm font-medium text-slate-200 mb-2">Position</span>
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        { id: 'bottom-center', label: 'Bottom Center' },
                        { id: 'bottom-right', label: 'Bottom Right' },
                        { id: 'top-right', label: 'Top Right' },
                      ] as const
                    ).map((pos) => (
                      <button
                        key={pos.id}
                        type="button"
                        onClick={() => setNumPosition(pos.id)}
                        className={`min-h-[44px] px-3.5 rounded-xl border text-sm font-medium transition-colors ${
                          numPosition === pos.id
                            ? 'border-[#00E5FF] bg-[#00E5FF] text-[#050816] font-semibold'
                            : 'border-slate-700 bg-[#050816] text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        {pos.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-sm font-medium text-slate-200 mb-2">Format</span>
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        { id: 'page-of-total', label: '1 / N' },
                        { id: 'page-only', label: '1' },
                        { id: 'dash-page', label: '- 1 -' },
                      ] as const
                    ).map((fmt) => (
                      <button
                        key={fmt.id}
                        type="button"
                        onClick={() => setNumFormat(fmt.id)}
                        className={`min-h-[44px] px-3.5 rounded-xl border text-sm font-mono font-medium transition-colors ${
                          numFormat === fmt.id
                            ? 'border-[#00E5FF] bg-[#00E5FF] text-[#050816] font-semibold'
                            : 'border-slate-700 bg-[#050816] text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        {fmt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor="num-size" className="block text-sm font-medium text-slate-200">
                    Font Size ({numFontSize} pt)
                  </label>
                  <input
                    id="num-size"
                    type="range"
                    min={8}
                    max={20}
                    value={numFontSize}
                    onChange={(e) => setNumFontSize(Number(e.target.value))}
                    className="mt-2.5 w-full accent-[#00E5FF]"
                  />
                </div>

                <div>
                  <label htmlFor="num-start" className="block text-sm font-medium text-slate-200">
                    Start Numbering At
                  </label>
                  <input
                    id="num-start"
                    type="number"
                    min={1}
                    max={9999}
                    value={numStartAt}
                    onChange={(e) => setNumStartAt(Math.max(1, Number(e.target.value) || 1))}
                    className="mt-1.5 w-32 min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm font-mono text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                  />
                </div>
              </div>
            )}

            {activeToolId === 'imagesToPdf' && (
              <p className="text-sm text-slate-300">
                All queued PNG and JPEG images will be embedded losslessly into a clean multi-page
                A4 PDF locally.
              </p>
            )}

            {activeToolId === 'scrubMetadata' && primaryFile && (
              <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#050816]/85">
                <table className="w-full text-left text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 text-xs text-slate-400">
                      <th className="py-2.5 px-3.5 font-medium">Metadata Field</th>
                      <th className="py-2.5 px-3.5 font-medium">Current Value</th>
                      {output?.scrubResult && (
                        <th className="py-2.5 px-3.5 font-medium">After Scrub</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {METADATA_LABELS.map(({ key, label }) => {
                      const beforeVal = primaryFile.inspection.metadata[key];
                      const afterVal = output?.scrubResult?.after[key];
                      return (
                        <tr key={key}>
                          <td className="py-2.5 px-3.5 text-slate-400 whitespace-nowrap">
                            {label}
                          </td>
                          <td className="py-2.5 px-3.5 font-mono text-xs text-slate-200 break-all">
                            {beforeVal ?? <span className="text-slate-600">(empty)</span>}
                          </td>
                          {output?.scrubResult && (
                            <td className="py-2.5 px-3.5 font-mono text-xs text-emerald-400">
                              {afterVal ?? 'Cleared'}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {activeToolId === 'optimize' && primaryFile && (
              <div className="space-y-2 text-sm text-slate-300">
                <p>
                  Rebuilds cross-reference structures using compressed object streams (
                  <code className="font-mono text-xs text-[#00E5FF]">useObjectStreams: true</code>)
                  and reports exact byte delta.
                </p>
                <p className="text-xs font-mono tabular-nums text-slate-400">
                  Current size: {formatBytes(primaryFile.bytes.byteLength)} (
                  {primaryFile.bytes.byteLength.toLocaleString()} bytes)
                </p>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-rose-500/45 bg-rose-950/35 px-4 py-3 text-sm text-rose-200 flex items-start gap-2.5"
              >
                <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <div className="pt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80">
              <span className="text-xs text-slate-400">
                Deterministic local <span className="font-mono">pdf-lib</span> execution
              </span>
              <ActionButton
                variant={activeToolId === 'delete' ? 'danger' : 'primary'}
                size="lg"
                loading={running}
                loadingLabel="Processing Locally..."
                icon={<Play className="w-4 h-4 fill-current" />}
                onClick={handleRunClick}
              >
                Run {activeTool.name}
              </ActionButton>
            </div>
          </GlassCard>

          {/* Cryptographic Privacy Receipt Output */}
          {output && (
            <div ref={receiptRef}>
              <PrivacyReceiptPanel
                receipt={output.receipt}
                outputFilename={output.filename}
                onDownload={() => triggerPdfDownload(output.bytes, output.filename)}
                onChainIntoNextTool={async () => {
                  await onChainOutput(output.bytes, output.filename);
                  setOutput(null);
                  if (activeToolId === 'imagesToPdf') {
                    setActiveToolId('watermark');
                  }
                }}
                extraNotes={output.extraNotes}
              />
            </div>
          )}
        </div>
      )}

      {/* Confirmation before deleting pages */}
      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Remove Selected Pages?"
        description={`This will permanently omit ${deleteSelected.length} page${
          deleteSelected.length === 1 ? '' : 's'
        } (${deleteSelected
          .slice()
          .sort((a, b) => a - b)
          .map((i) => `P${i + 1}`)
          .join(', ')}) from the generated output PDF. Your original file on disk is untouched.`}
        confirmLabel="Remove Pages"
        cancelLabel="Keep Pages"
        destructive={true}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => {
          setConfirmDeleteOpen(false);
          void executeTool();
        }}
      />
    </div>
  );
};
