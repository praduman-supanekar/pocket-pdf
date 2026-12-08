import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Moon,
  Search,
  Sparkles,
  Sun,
  Upload,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  extractPdfSpatialText,
  renderPdfPageToCanvas,
  type ExtractedPdfTextResult,
} from '../core/browserPdfOps';
import type { LoadedPdfFile, ToastTone } from '../types/session';
import { ActionButton } from './ui/ActionButton';
import { EmptyState } from './ui/EmptyState';
import { GlassCard } from './ui/GlassCard';
import { StatusBadge } from './ui/StatusBadge';

type ReadingTheme = 'normal' | 'night' | 'sepia';

interface PdfViewerProps {
  files: LoadedPdfFile[];
  loadingDemo: boolean;
  onAddFiles: (fileList: FileList) => void;
  onLoadDemo: (addSecond?: boolean) => void;
  onNotify: (tone: ToastTone, title: string, detail?: string) => void;
}

export const PdfViewer: React.FC<PdfViewerProps> = ({
  files,
  loadingDemo,
  onAddFiles,
  onLoadDemo,
  onNotify,
}) => {
  const [selectedFileIndex, setSelectedFileIndex] = useState(0);
  const [pageNumber, setPageNumber] = useState(1);
  const [zoomMode, setZoomMode] = useState<'fit' | 'manual'>('fit');
  const [scale, setScale] = useState(1.2);
  const [theme, setTheme] = useState<ReadingTheme>('normal');
  const [rendering, setRendering] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);

  // Extracted text for in-document search + offline TTS
  const [extracted, setExtracted] = useState<ExtractedPdfTextResult | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [speaking, setSpeaking] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewportBoxRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeFile = files[selectedFileIndex] ?? files[0] ?? null;
  const totalPages = activeFile?.inspection.pageCount ?? 0;

  useEffect(() => {
    if (selectedFileIndex >= files.length && files.length > 0) {
      setSelectedFileIndex(0);
    }
  }, [files.length, selectedFileIndex]);

  useEffect(() => {
    setPageNumber(1);
    setSearchQuery('');
    setExtracted(null);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  }, [activeFile?.id]);

  // Cancel TTS cleanly on unmount
  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  // Lazily extract document text for in-doc search & TTS
  useEffect(() => {
    if (!activeFile) return;
    let cancelled = false;
    extractPdfSpatialText(activeFile.bytes)
      .then((res) => {
        if (!cancelled) setExtracted(res);
      })
      .catch(() => {
        if (!cancelled) setExtracted(null);
      });
    return () => {
      cancelled = true;
    };
  }, [activeFile]);

  const computeEffectiveScale = useCallback(() => {
    if (!activeFile || zoomMode === 'manual') return scale;
    const containerW = viewportBoxRef.current?.clientWidth ?? 640;
    const availW = Math.max(260, containerW - 24);
    const pageDim = activeFile.inspection.pageDimensions[pageNumber - 1] ?? {
      width: 595,
      height: 842,
    };
    return Math.min(2.2, Math.max(0.5, Number((availW / pageDim.width).toFixed(2))));
  }, [activeFile, pageNumber, scale, zoomMode]);

  // Render active page to canvas
  useEffect(() => {
    if (!activeFile || !canvasRef.current) return;
    let cancelled = false;
    setRendering(true);
    setRenderError(null);

    const effScale = computeEffectiveScale();
    renderPdfPageToCanvas(activeFile.bytes, pageNumber, canvasRef.current, effScale)
      .then(() => {
        if (!cancelled) setRendering(false);
      })
      .catch((err) => {
        if (!cancelled) {
          setRendering(false);
          setRenderError(err instanceof Error ? err.message : 'Unable to render PDF page.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeFile, pageNumber, computeEffectiveScale]);

  // Stop speech when navigating pages
  useEffect(() => {
    if (speaking && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageNumber]);

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q || !extracted) return [];
    const results: Array<{ pageNumber: number; count: number; snippet: string }> = [];
    for (const p of extracted.pages) {
      const lower = p.text.toLowerCase();
      let idx = lower.indexOf(q);
      if (idx === -1) continue;
      let count = 0;
      const firstIdx = idx;
      while (idx !== -1) {
        count += 1;
        idx = lower.indexOf(q, idx + q.length);
      }
      const start = Math.max(0, firstIdx - 32);
      const end = Math.min(p.text.length, firstIdx + q.length + 52);
      const snippet = p.text.slice(start, end).replace(/\s+/g, ' ').trim();
      results.push({ pageNumber: p.pageNumber, count, snippet });
    }
    return results;
  }, [searchQuery, extracted]);

  const handleToggleSpeech = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      onNotify('error', 'Speech Unavailable', 'This browser does not support offline Web Speech TTS.');
      return;
    }

    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }

    const pageText = extracted?.pages[pageNumber - 1]?.text.trim() ?? '';
    if (!pageText) {
      onNotify('info', 'No Readable Text', `Page ${pageNumber} has no selectable text to read aloud.`);
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(pageText);
    utterance.rate = 1.0;
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const canvasFilterClass =
    theme === 'night'
      ? 'invert-[0.92] hue-rotate-180'
      : theme === 'sepia'
        ? 'sepia-[0.45] contrast-[0.96] brightness-[0.97]'
        : '';

  if (!activeFile) {
    return (
      <div className="space-y-4">
        <input
          ref={fileInputRef}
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
          aria-label="Open PDF in Reader"
        />
        <EmptyState
          icon={<BookOpen className="w-7 h-7" />}
          title="Offline Mobile PDF Reader"
          description="Open any PDF to read offline with Fit-to-Width zoom, Night & Sepia modes, in-document search, and local Text-to-Speech."
          action={
            <div className="flex flex-wrap items-center justify-center gap-3">
              <ActionButton
                variant="primary"
                size="md"
                loading={loadingDemo}
                icon={<Sparkles className="w-4 h-4" />}
                onClick={() => onLoadDemo(false)}
              >
                Load Demo PDF (1-Tap Test)
              </ActionButton>
              <ActionButton
                variant="secondary"
                size="md"
                icon={<Upload className="w-4 h-4 text-[#00E5FF]" />}
                onClick={() => fileInputRef.current?.click()}
              >
                Open PDF from Device
              </ActionButton>
            </div>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-4 min-w-0">
      {/* Reader Header & Controls */}
      <GlassCard padding="sm" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="min-w-0 flex items-center gap-2.5">
            <h1 className="text-base sm:text-lg font-bold text-slate-50 truncate">
              {activeFile.name}
            </h1>
            {activeFile.isDemo && <StatusBadge tone="violet">Demo PDF</StatusBadge>}
          </div>

          {files.length > 1 && (
            <select
              aria-label="Switch open PDF"
              value={selectedFileIndex}
              onChange={(e) => setSelectedFileIndex(Number(e.target.value))}
              className="min-h-[40px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-xs text-slate-200 focus:border-[#00E5FF] focus:outline-none"
            >
              {files.map((f, idx) => (
                <option key={f.id} value={idx}>
                  {f.name} ({f.inspection.pageCount}p)
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Toolbar Row: Page Nav + Zoom + Reading Theme + Offline TTS */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-800/80">
          {/* Page Navigation */}
          <div className="inline-flex items-center gap-1 rounded-xl border border-slate-800 bg-[#050816] p-1">
            <button
              type="button"
              disabled={pageNumber <= 1}
              onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
              aria-label="Previous page"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-300 hover:text-[#00E5FF] disabled:opacity-30"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2.5 text-xs font-mono tabular-nums text-slate-200 whitespace-nowrap">
              Page {pageNumber} / {totalPages}
            </span>
            <button
              type="button"
              disabled={pageNumber >= totalPages}
              onClick={() => setPageNumber((p) => Math.min(totalPages, p + 1))}
              aria-label="Next page"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-300 hover:text-[#00E5FF] disabled:opacity-30"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Zoom Controls */}
          <div className="inline-flex items-center gap-1 rounded-xl border border-slate-800 bg-[#050816] p-1">
            <button
              type="button"
              onClick={() => {
                setZoomMode('manual');
                setScale((s) => Math.max(0.6, Number((s - 0.2).toFixed(2))));
              }}
              aria-label="Zoom out"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-300 hover:text-[#00E5FF]"
            >
              <ZoomOut className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setZoomMode('fit')}
              className={`min-h-[40px] px-2.5 rounded-lg text-xs font-medium transition-colors inline-flex items-center gap-1 ${
                zoomMode === 'fit'
                  ? 'bg-[#00E5FF]/15 text-[#00E5FF]'
                  : 'text-slate-300 hover:text-slate-100'
              }`}
            >
              <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Fit</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setZoomMode('manual');
                setScale((s) => Math.min(2.4, Number((s + 0.2).toFixed(2))));
              }}
              aria-label="Zoom in"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-300 hover:text-[#00E5FF]"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
          </div>

          {/* Reading Modes: Normal / Night / Sepia */}
          <div
            role="group"
            aria-label="Reading theme"
            className="inline-flex items-center gap-1 rounded-xl border border-slate-800 bg-[#050816] p-1"
          >
            {(
              [
                { id: 'normal', label: 'Light', icon: Sun },
                { id: 'night', label: 'Night', icon: Moon },
                { id: 'sepia', label: 'Sepia', icon: BookOpen },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = theme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setTheme(opt.id)}
                  className={`min-h-[40px] px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                    active
                      ? 'bg-[#00E5FF] text-[#050816] font-semibold'
                      : 'text-slate-300 hover:text-slate-100'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          {/* Offline Text-to-Speech */}
          <ActionButton
            variant={speaking ? 'danger' : 'secondary'}
            size="sm"
            icon={speaking ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-[#00E5FF]" />}
            onClick={handleToggleSpeech}
          >
            {speaking ? 'Stop Speech' : 'Read Aloud'}
          </ActionButton>
        </div>

        {/* In-Document Search Bar */}
        <div className="space-y-2 pt-1">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search text inside this PDF locally..."
              aria-label="Search inside PDF"
              className="w-full min-h-[44px] rounded-xl border border-slate-700/80 bg-[#050816] pl-9 pr-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#00E5FF] focus:outline-none"
            />
          </div>

          {searchQuery.trim().length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {searchMatches.length === 0 ? (
                <span className="text-slate-400">
                  No matches for &ldquo;{searchQuery}&rdquo; in extracted text.
                </span>
              ) : (
                searchMatches.map((m) => (
                  <button
                    key={m.pageNumber}
                    type="button"
                    onClick={() => setPageNumber(m.pageNumber)}
                    className={`min-h-[36px] px-3 rounded-lg border text-left transition-colors ${
                      pageNumber === m.pageNumber
                        ? 'border-[#00E5FF] bg-[#00E5FF]/15 text-[#00E5FF]'
                        : 'border-slate-700 bg-[#050816] text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <span className="font-mono font-semibold">P{m.pageNumber}</span> ({m.count}{' '}
                    {m.count === 1 ? 'hit' : 'hits'})
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </GlassCard>

      {/* Rendered PDF Canvas Surface */}
      <div
        ref={viewportBoxRef}
        className={`rounded-2xl border border-slate-800 p-3 sm:p-5 flex flex-col items-center justify-center overflow-x-auto min-h-[420px] ${
          theme === 'night'
            ? 'bg-[#03050d]'
            : theme === 'sepia'
              ? 'bg-[#1a1611]'
              : 'bg-[#070d20]'
        }`}
      >
        {renderError ? (
          <p role="alert" className="text-sm text-rose-300">
            {renderError}
          </p>
        ) : (
          <div className="relative inline-block">
            <canvas
              ref={canvasRef}
              data-testid="pdf-reader-canvas"
              aria-label={`Rendered page ${pageNumber} of ${activeFile.name}`}
              className={`block rounded-lg shadow-2xl max-w-full h-auto transition-[filter] duration-150 ${canvasFilterClass}`}
            />
            {rendering && (
              <div className="absolute inset-0 flex items-center justify-center rounded-lg bg-[#050816]/60 text-xs font-mono text-[#00E5FF]">
                Rendering page {pageNumber} locally...
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
