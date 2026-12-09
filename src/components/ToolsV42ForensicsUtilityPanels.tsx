import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  BookOpen,
  Columns2,
  Download,
  FileArchive,
  Ruler,
  Scissors,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import {
  analyzePdfReadabilityStats,
  extractPdfTocWithFallback,
  type TocExtractionWithFallbackResult,
} from '../core/browserPdfOps';
import {
  applyAntiLeakTiledWatermark,
  applyCadRulerAndScaleGrid,
  buildParallelSideBySidePdf,
  createSamplePdf,
  inspectPdf,
  splitPdfIntoZipChunks,
  type ReadabilityStatsReport,
  type RulerUnit,
  type SplitChunkSummary,
} from '../core/pdfEngine';
import { createPrivacyReceipt, formatBytes, type PrivacyReceipt } from '../core/privacyProof';
import type { LoadedPdfFile, SessionReceiptEntry, ToastTone } from '../types/session';
import { triggerFileDownload, triggerPdfDownload } from '../utils/download';
import { PrivacyReceiptPanel } from './PrivacyReceiptPanel';
import type { ToolId } from './toolRegistry';
import { ActionButton } from './ui/ActionButton';

interface ToolsV42ForensicsUtilityPanelsProps {
  activeToolId: ToolId;
  files: LoadedPdfFile[];
  primaryFile: LoadedPdfFile | null;
  onLoadCustomDemoPdfs: (
    items: Array<{ name: string; bytes: Uint8Array; isDemo: boolean }>
  ) => Promise<void>;
  onChainOutput: (bytes: Uint8Array, name: string) => Promise<void>;
  onRecordReceipt: (entry: SessionReceiptEntry) => void;
  onNotify: (tone: ToastTone, title: string, detail?: string) => void;
}

interface PdfOutputState {
  bytes: Uint8Array;
  filename: string;
  receipt: PrivacyReceipt;
  notes: string[];
}

export const ToolsV42ForensicsUtilityPanels: React.FC<ToolsV42ForensicsUtilityPanelsProps> = ({
  activeToolId,
  files,
  primaryFile,
  onLoadCustomDemoPdfs,
  onChainOutput,
  onRecordReceipt,
  onNotify,
}) => {
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<PdfOutputState | null>(null);

  // Tool 31: CAD Measurement Ruler & Scale Grid Overlay
  const [cadUnit, setCadUnit] = useState<RulerUnit>('mm');
  const [cadStep, setCadStep] = useState(10);
  const [cadScaleLabel, setCadScaleLabel] = useState('1:100');
  const [cadShowGrid, setCadShowGrid] = useState(true);
  const [cadShowCallout, setCadShowCallout] = useState(true);

  // Tool 32: Anti-Leak Tiled Forensic Watermark
  const [recipientLabel, setRecipientLabel] = useState('CONFIDENTIAL — INTERNAL REVIEW');
  const [trackingId, setTrackingId] = useState('TRK-2026-VAULT');
  const [tileOpacity, setTileOpacity] = useState(0.14);
  const [tileFontSize, setTileFontSize] = useState(11);
  const [tileAngle, setTileAngle] = useState(32);

  // Tool 33: PDF TOC & Outline Extractor
  const [tocResult, setTocResult] = useState<TocExtractionWithFallbackResult | null>(null);

  // Tool 34: Reading Time & Readability Analyzer
  const [readability, setReadability] = useState<(ReadabilityStatsReport & { pageCount: number }) | null>(null);

  // Tool 35: Bilingual Parallel Side-by-Side Document Builder
  const [leftIdx, setLeftIdx] = useState(0);
  const [rightIdx, setRightIdx] = useState(1);
  const [leftHeader, setLeftHeader] = useState('Original Document (Left)');
  const [rightHeader, setRightHeader] = useState('Translation / Reference (Right)');

  // Tool 36: Batch Split by Bookmarks or Every N Pages -> ZIP
  const [splitMode, setSplitMode] = useState<'every-n' | 'bookmarks'>('every-n');
  const [everyN, setEveryN] = useState(2);
  const [splitZip, setSplitZip] = useState<{ bytes: Uint8Array; filename: string; chunks: SplitChunkSummary[] } | null>(null);

  const baseName = primaryFile ? primaryFile.name.replace(/\.pdf$/i, '') : 'document';

  useEffect(() => {
    setError(null);
    setOutput(null);
    setTocResult(null);
    setReadability(null);
    setSplitZip(null);
    if (files.length >= 2) {
      setLeftIdx(0);
      setRightIdx(1);
    }
  }, [activeToolId, primaryFile, files.length]);

  const commitPdfResult = async (
    operation: string,
    inputBuffers: Uint8Array[],
    resultBytes: Uint8Array,
    filename: string,
    startTime: number,
    notes: string[],
    inputPages = primaryFile?.inspection.pageCount ?? 0
  ) => {
    const outInfo = await inspectPdf(resultBytes);
    const receipt = await createPrivacyReceipt({
      operation,
      inputBuffers,
      outputBuffer: resultBytes,
      inputPageCount: inputPages,
      outputPageCount: outInfo.pageCount,
      durationMs: performance.now() - startTime,
    });
    setOutput({ bytes: resultBytes, filename, receipt, notes });
    onRecordReceipt({
      id: `receipt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      filename,
      bytes: resultBytes,
      receipt,
    });
  };

  /* -------------------- Tool 31: CAD Ruler & Scale Grid -------------------- */
  const handleApplyCadOverlay = async () => {
    if (!primaryFile) {
      setError('Load a PDF blueprint or document first.');
      return;
    }
    setRunning(true);
    setError(null);
    setOutput(null);
    const start = performance.now();
    try {
      const res = await applyCadRulerAndScaleGrid(primaryFile.bytes, {
        unit: cadUnit,
        gridSpacingUnits: cadStep,
        scaleLabel: cadScaleLabel,
        showGridLines: cadShowGrid,
        showDimensionCallout: cadShowCallout,
      });
      await commitPdfResult(
        `CAD Ruler & Scale Grid (${cadUnit})`,
        [primaryFile.bytes],
        res.bytes,
        `${baseName}-cad-${cadUnit}.pdf`,
        start,
        [
          `Annotated ${res.pagesAnnotated} page(s) · Page 1 dimensions: ${res.pageSizeLabel}`,
          `Grid step: ${cadStep} ${cadUnit} · Scale label: ${cadScaleLabel}`,
        ]
      );
      onNotify('success', 'CAD Ruler & Grid Applied', `${res.pageSizeLabel} (${cadScaleLabel})`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'CAD overlay failed.');
    } finally {
      setRunning(false);
    }
  };

  /* -------------------- Tool 32: Anti-Leak Tiled Watermark -------------------- */
  const handleApplyAntiLeak = async () => {
    if (!primaryFile) {
      setError('Load a PDF first to stamp anti-leak forensic tiles.');
      return;
    }
    setRunning(true);
    setError(null);
    setOutput(null);
    const start = performance.now();
    try {
      const res = await applyAntiLeakTiledWatermark(primaryFile.bytes, {
        recipientLabel,
        trackingId,
        opacity: tileOpacity,
        fontSize: tileFontSize,
        angleDeg: tileAngle,
      });
      await commitPdfResult(
        'Anti-Leak Tiled Forensic Watermark',
        [primaryFile.bytes],
        res.bytes,
        `${baseName}-antileak.pdf`,
        start,
        [
          `Stamped ~${res.tilesPerPageAvg} brick-tiled diagonal watermarks per page`,
          `Forensic Catalog Trace Fingerprint: ${res.fingerprintHex}`,
        ]
      );
      onNotify('success', 'Anti-Leak Deterrent Applied', `Trace ID ${res.fingerprintHex}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Anti-leak watermarking failed.');
    } finally {
      setRunning(false);
    }
  };

  /* -------------------- Tool 33: TOC & Outline Extractor -------------------- */
  const handleExtractToc = async () => {
    if (!primaryFile) {
      setError('Load a PDF first to extract its Table of Contents.');
      return;
    }
    setRunning(true);
    setError(null);
    setTocResult(null);
    try {
      const res = await extractPdfTocWithFallback(primaryFile.bytes);
      setTocResult(res);
      onNotify(
        'success',
        'TOC Extracted Locally',
        `${res.nodes.length} entries (${res.source === 'outlines' ? 'Embedded /Outlines' : 'Inferred Headings'})`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'TOC extraction failed.');
    } finally {
      setRunning(false);
    }
  };

  /* -------------------- Tool 34: Readability & Word Frequency -------------------- */
  const handleAnalyzeReadability = async () => {
    if (!primaryFile) {
      setError('Load a PDF first to analyze reading time and readability.');
      return;
    }
    setRunning(true);
    setError(null);
    setReadability(null);
    try {
      const res = await analyzePdfReadabilityStats(primaryFile.bytes);
      setReadability(res);
      onNotify(
        'success',
        'Readability Analysis Ready',
        `${res.wordCount} words · ~${res.readingTimeMinutes} min read`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Readability analysis failed.');
    } finally {
      setRunning(false);
    }
  };

  /* -------------------- Tool 35: Bilingual Parallel Builder -------------------- */
  const handleLoadDemoBilingualPair = async () => {
    setRunning(true);
    setError(null);
    try {
      const leftBytes = await createSamplePdf('brief', 2);
      const rightBytes = await createSamplePdf('appendix', 2);
      await onLoadCustomDemoPdfs([
        { name: 'Document_Original_EN.pdf', bytes: leftBytes, isDemo: true },
        { name: 'Document_Reference_Translation.pdf', bytes: rightBytes, isDemo: true },
      ]);
      onNotify('success', 'Loaded Demo Parallel Pair', 'Ready to build A4 Landscape side-by-side spreads');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load demo pair.');
    } finally {
      setRunning(false);
    }
  };

  const handleBuildParallelPdf = async () => {
    if (files.length < 2) {
      setError('Load at least 2 PDFs (or click "Load Demo Parallel Pair").');
      return;
    }
    const leftDoc = files[leftIdx] ?? files[0];
    const rightDoc = files[rightIdx] ?? files[1];
    setRunning(true);
    setError(null);
    setOutput(null);
    const start = performance.now();
    try {
      const res = await buildParallelSideBySidePdf(leftDoc.bytes, rightDoc.bytes, {
        leftHeader,
        rightHeader,
      });
      await commitPdfResult(
        'Bilingual Parallel Side-by-Side Spread',
        [leftDoc.bytes, rightDoc.bytes],
        res.bytes,
        `parallel-spread-${leftDoc.name.replace(/\.pdf$/i, '')}.pdf`,
        start,
        [
          `Created ${res.spreadCount} synchronized A4 Landscape side-by-side spread(s)`,
          `Left: ${leftDoc.name} · Right: ${rightDoc.name}`,
        ],
        leftDoc.inspection.pageCount + rightDoc.inspection.pageCount
      );
      onNotify('success', 'Parallel Spread PDF Ready', `${res.spreadCount} synchronized spreads`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Parallel spread build failed.');
    } finally {
      setRunning(false);
    }
  };

  /* -------------------- Tool 36: Batch Split to ZIP -------------------- */
  const handleSplitZip = async () => {
    if (!primaryFile) {
      setError('Load a multi-page PDF first to split into a ZIP archive.');
      return;
    }
    setRunning(true);
    setError(null);
    setSplitZip(null);
    try {
      const res = await splitPdfIntoZipChunks(primaryFile.bytes, {
        mode: splitMode,
        everyN,
        baseName,
      });
      const filename = `${baseName}-split-${splitMode}.zip`;
      setSplitZip({ bytes: res.zipBytes, filename, chunks: res.chunks });
      onNotify('success', 'Split ZIP Archive Ready', `${res.chunks.length} PDF chunk(s) + split-manifest.json`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Batch chunk split failed.');
    } finally {
      setRunning(false);
    }
  };

  const renderError = () =>
    error ? (
      <div
        role="alert"
        className="rounded-xl border border-rose-500/45 bg-rose-950/35 px-4 py-3 text-sm text-rose-200 flex items-start gap-2.5"
      >
        <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
        <span>{error}</span>
      </div>
    ) : null;

  const renderReceipt = () =>
    output ? (
      <PrivacyReceiptPanel
        receipt={output.receipt}
        outputFilename={output.filename}
        outputBytes={output.bytes}
        onDownload={() => triggerPdfDownload(output.bytes, output.filename)}
        onChainIntoNextTool={async () => {
          await onChainOutput(output.bytes, output.filename);
          setOutput(null);
        }}
        extraNotes={output.notes}
      />
    ) : null;

  /* ============================== RENDER VIEWS ============================== */

  if (activeToolId === 'cadScaleGridOverlay') {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-300">Measurement Unit</span>
            <select
              value={cadUnit}
              onChange={(e) => {
                const u = e.target.value as RulerUnit;
                setCadUnit(u);
                setCadStep(u === 'mm' ? 10 : 0.5);
              }}
              className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm text-slate-100"
            >
              <option value="mm">Millimeters (mm)</option>
              <option value="in">Inches (in)</option>
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-300">Grid Step ({cadUnit})</span>
            <input
              type="number"
              step={cadUnit === 'mm' ? 5 : 0.25}
              min={cadUnit === 'mm' ? 5 : 0.25}
              value={cadStep}
              onChange={(e) => setCadStep(Number(e.target.value) || (cadUnit === 'mm' ? 10 : 0.5))}
              className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm text-slate-100 font-mono"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-300">Scale Label</span>
            <input
              type="text"
              value={cadScaleLabel}
              onChange={(e) => setCadScaleLabel(e.target.value)}
              placeholder="e.g. 1:100"
              className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm text-slate-100 font-mono"
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-3">
          <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={cadShowGrid}
              onChange={(e) => setCadShowGrid(e.target.checked)}
              className="w-4 h-4 accent-[#00E5FF]"
            />
            Draw calibrated translucent scale grid
          </label>
          <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={cadShowCallout}
              onChange={(e) => setCadShowCallout(e.target.checked)}
              className="w-4 h-4 accent-[#00E5FF]"
            />
            Stamp page dimension callout badge
          </label>
        </div>

        {renderError()}

        <div className="flex justify-end pt-2 border-t border-slate-800/80">
          <ActionButton
            variant="primary"
            size="lg"
            loading={running}
            loadingLabel="Overlaying CAD Grid..."
            icon={<Ruler className="w-4 h-4" />}
            onClick={handleApplyCadOverlay}
          >
            Apply CAD Ruler &amp; Scale Grid
          </ActionButton>
        </div>

        {renderReceipt()}
      </div>
    );
  }

  if (activeToolId === 'antiLeakTiledWatermark') {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-300">Recipient / Deterrent Text</span>
            <input
              type="text"
              value={recipientLabel}
              onChange={(e) => setRecipientLabel(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm text-slate-100"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-300">Forensic Tracking ID</span>
            <input
              type="text"
              value={trackingId}
              onChange={(e) => setTrackingId(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm text-slate-100 font-mono"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-300">
              Opacity: {Math.round(tileOpacity * 100)}%
            </span>
            <input
              type="range"
              min={0.06}
              max={0.4}
              step={0.02}
              value={tileOpacity}
              onChange={(e) => setTileOpacity(Number(e.target.value))}
              className="w-full accent-[#00E5FF]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-300">Font Size ({tileFontSize} pt)</span>
            <input
              type="number"
              min={8}
              max={24}
              value={tileFontSize}
              onChange={(e) => setTileFontSize(Number(e.target.value) || 11)}
              className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm text-slate-100 font-mono"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-300">Diagonal Angle ({tileAngle}°)</span>
            <input
              type="number"
              min={-75}
              max={75}
              value={tileAngle}
              onChange={(e) => setTileAngle(Number(e.target.value) || 32)}
              className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm text-slate-100 font-mono"
            />
          </label>
        </div>

        {renderError()}

        <div className="flex justify-end pt-2 border-t border-slate-800/80">
          <ActionButton
            variant="primary"
            size="lg"
            loading={running}
            loadingLabel="Tiling Forensic Marks..."
            icon={<ShieldAlert className="w-4 h-4" />}
            onClick={handleApplyAntiLeak}
          >
            Stamp Anti-Leak Tiled Watermark
          </ActionButton>
        </div>

        {renderReceipt()}
      </div>
    );
  }

  if (activeToolId === 'tocOutlineExtractor') {
    return (
      <div className="space-y-4">
        <p className="text-sm text-slate-300">
          Reads embedded ISO 32000 <span className="font-mono">/Outlines</span> bookmark trees—or automatically
          infers section headings by spatial font scale when bookmarks are missing—and exports Markdown, CSV, or
          JSON.
        </p>

        {renderError()}

        <div className="flex flex-wrap items-center justify-end gap-2">
          <ActionButton
            variant="primary"
            size="lg"
            loading={running}
            loadingLabel="Extracting TOC..."
            icon={<BookOpen className="w-4 h-4" />}
            onClick={handleExtractToc}
          >
            Extract Table of Contents
          </ActionButton>
        </div>

        {tocResult && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#00E5FF]">
                {tocResult.nodes.length} TOC node(s) · Source:{' '}
                {tocResult.source === 'outlines' ? 'Embedded ISO /Outlines' : 'Inferred Spatial Headings'}
              </span>
              <div className="flex flex-wrap gap-2">
                <ActionButton
                  variant="secondary"
                  size="sm"
                  icon={<Download className="w-3.5 h-3.5" />}
                  onClick={() =>
                    triggerFileDownload(
                      new TextEncoder().encode(tocResult.markdown),
                      `${baseName}-toc.md`,
                      'text/markdown'
                    )
                  }
                >
                  Markdown (.md)
                </ActionButton>
                <ActionButton
                  variant="secondary"
                  size="sm"
                  icon={<Download className="w-3.5 h-3.5" />}
                  onClick={() =>
                    triggerFileDownload(
                      new TextEncoder().encode(tocResult.csv),
                      `${baseName}-toc.csv`,
                      'text/csv'
                    )
                  }
                >
                  CSV
                </ActionButton>
                <ActionButton
                  variant="secondary"
                  size="sm"
                  icon={<Download className="w-3.5 h-3.5" />}
                  onClick={() =>
                    triggerFileDownload(
                      new TextEncoder().encode(tocResult.json),
                      `${baseName}-toc.json`,
                      'application/json'
                    )
                  }
                >
                  JSON
                </ActionButton>
              </div>
            </div>

            {tocResult.nodes.length === 0 ? (
              <p className="text-xs text-slate-400 rounded-xl border border-slate-800 bg-[#050816]/70 p-3">
                No embedded bookmarks or large headings were detected on this PDF.
              </p>
            ) : (
              <ul className="rounded-xl border border-slate-800 bg-[#050816]/85 divide-y divide-slate-800/70 max-h-72 overflow-y-auto">
                {tocResult.nodes.map((n, i) => (
                  <li
                    key={`${n.title}-${i}`}
                    style={{ paddingLeft: `${12 + (n.level - 1) * 16}px` }}
                    className="pr-3 py-2 text-xs flex items-center justify-between gap-2 text-slate-200"
                  >
                    <span className={n.level === 1 ? 'font-semibold text-slate-100' : 'text-slate-300'}>
                      {n.title}
                    </span>
                    {n.pageNumber !== null && (
                      <span className="font-mono text-slate-400 shrink-0">p. {n.pageNumber}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    );
  }

  if (activeToolId === 'readabilityStatsLab') {
    const maxKwCount = readability?.topKeywords[0]?.count ?? 1;
    return (
      <div className="space-y-4">
        <p className="text-sm text-slate-300">
          Computes word count, Flesch Reading Ease, Flesch-Kincaid Grade Level, silent reading &amp; speaking
          durations, and top domain keywords 100% locally.
        </p>

        {renderError()}

        <div className="flex flex-wrap justify-end gap-2">
          {readability && (
            <ActionButton
              variant="secondary"
              size="md"
              icon={<Download className="w-4 h-4" />}
              onClick={() =>
                triggerFileDownload(
                  new TextEncoder().encode(JSON.stringify(readability, null, 2)),
                  `${baseName}-readability.json`,
                  'application/json'
                )
              }
            >
              Export Stats JSON
            </ActionButton>
          )}
          <ActionButton
            variant="primary"
            size="lg"
            loading={running}
            loadingLabel="Analyzing Text..."
            icon={<BarChart3 className="w-4 h-4" />}
            onClick={handleAnalyzeReadability}
          >
            Analyze Readability &amp; Keywords
          </ActionButton>
        </div>

        {readability && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="rounded-xl border border-slate-800 bg-[#050816]/85 p-3">
                <div className="text-[11px] text-slate-400">Words ({readability.pageCount}p)</div>
                <div className="text-lg font-bold font-mono text-slate-100">
                  {readability.wordCount.toLocaleString()}
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#050816]/85 p-3">
                <div className="text-[11px] text-slate-400">Reading / Speaking</div>
                <div className="text-lg font-bold font-mono text-[#00E5FF]">
                  {readability.readingTimeMinutes}m / {readability.speakingTimeMinutes}m
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#050816]/85 p-3">
                <div className="text-[11px] text-slate-400">Flesch Ease</div>
                <div className="text-lg font-bold font-mono text-emerald-400">
                  {readability.fleschReadingEase}
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#050816]/85 p-3">
                <div className="text-[11px] text-slate-400">Grade Level</div>
                <div className="text-lg font-bold font-mono text-violet-300">
                  G{readability.fleschKincaidGrade}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#050816]/80 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-200">
                  Classification: <span className="text-[#00E5FF]">{readability.readabilityLabel}</span>
                </span>
                <span className="font-mono text-slate-400">
                  Avg {readability.avgWordsPerSentence} words/sentence
                </span>
              </div>
              {readability.topKeywords.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide">
                    Top Keywords
                  </div>
                  {readability.topKeywords.slice(0, 10).map((kw) => (
                    <div key={kw.word} className="flex items-center gap-2 text-xs">
                      <span className="w-28 truncate font-mono text-slate-200">{kw.word}</span>
                      <div className="flex-1 h-2 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-[#00E5FF] to-violet-500 rounded-full"
                          style={{ width: `${Math.max(8, Math.round((kw.count / maxKwCount) * 100))}%` }}
                        />
                      </div>
                      <span className="w-8 text-right font-mono text-slate-400">{kw.count}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (activeToolId === 'bilingualParallelBuilder') {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#050816]/70 p-3">
          <span className="text-xs text-slate-300">
            {files.length >= 2
              ? `Ready: select any 2 loaded PDFs to pair page-for-page on A4 Landscape spreads.`
              : 'Load 2 PDFs (Original + Translation) or click "Load Demo Parallel Pair".'}
          </span>
          <ActionButton
            variant="secondary"
            size="sm"
            loading={running}
            icon={<Sparkles className="w-3.5 h-3.5 text-[#00E5FF]" />}
            onClick={handleLoadDemoBilingualPair}
          >
            Load Demo Parallel Pair
          </ActionButton>
        </div>

        {files.length >= 2 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-300">Left Column PDF</span>
              <select
                value={leftIdx}
                onChange={(e) => setLeftIdx(Number(e.target.value))}
                className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm text-slate-100"
              >
                {files.map((f, i) => (
                  <option key={f.id} value={i}>
                    {f.name} ({f.inspection.pageCount}p)
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-300">Right Column PDF</span>
              <select
                value={rightIdx}
                onChange={(e) => setRightIdx(Number(e.target.value))}
                className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm text-slate-100"
              >
                {files.map((f, i) => (
                  <option key={f.id} value={i}>
                    {f.name} ({f.inspection.pageCount}p)
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-300">Left Spread Header</span>
            <input
              type="text"
              value={leftHeader}
              onChange={(e) => setLeftHeader(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm text-slate-100"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-300">Right Spread Header</span>
            <input
              type="text"
              value={rightHeader}
              onChange={(e) => setRightHeader(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm text-slate-100"
            />
          </label>
        </div>

        {renderError()}

        <div className="flex justify-end pt-2 border-t border-slate-800/80">
          <ActionButton
            variant="primary"
            size="lg"
            loading={running}
            loadingLabel="Building Spreads..."
            icon={<Columns2 className="w-4 h-4" />}
            onClick={handleBuildParallelPdf}
          >
            Build Side-by-Side Parallel PDF
          </ActionButton>
        </div>

        {renderReceipt()}
      </div>
    );
  }

  // Tool 36: smartChunkSplitterZip
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="block space-y-1">
          <span className="text-xs font-medium text-slate-300">Split Strategy</span>
          <select
            value={splitMode}
            onChange={(e) => setSplitMode(e.target.value as 'every-n' | 'bookmarks')}
            className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm text-slate-100"
          >
            <option value="every-n">Split Every N Pages</option>
            <option value="bookmarks">Split by Top-Level Bookmarks (/Outlines)</option>
          </select>
        </label>
        {splitMode === 'every-n' && (
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-300">Pages per Chunk (N)</span>
            <input
              type="number"
              min={1}
              max={primaryFile?.inspection.pageCount ?? 500}
              value={everyN}
              onChange={(e) => setEveryN(Math.max(1, Number(e.target.value) || 1))}
              className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm text-slate-100 font-mono"
            />
          </label>
        )}
      </div>

      {renderError()}

      <div className="flex justify-end pt-2 border-t border-slate-800/80">
        <ActionButton
          variant="primary"
          size="lg"
          loading={running}
          loadingLabel="Splitting & Zipping..."
          icon={<Scissors className="w-4 h-4" />}
          onClick={handleSplitZip}
        >
          Split &amp; Package ZIP Archive
        </ActionButton>
      </div>

      {splitZip && (
        <div className="space-y-3 rounded-xl border border-emerald-500/35 bg-emerald-950/15 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm font-semibold text-emerald-300">
              {splitZip.chunks.length} PDF chunk(s) ready · {formatBytes(splitZip.bytes.byteLength)}
            </div>
            <ActionButton
              variant="primary"
              size="md"
              icon={<FileArchive className="w-4 h-4" />}
              onClick={() => triggerFileDownload(splitZip.bytes, splitZip.filename, 'application/zip')}
            >
              Download Chunks ZIP
            </ActionButton>
          </div>
          <ul className="divide-y divide-slate-800/70 text-xs max-h-56 overflow-y-auto">
            {splitZip.chunks.map((c) => (
              <li key={c.filename} className="py-1.5 flex items-center justify-between gap-2 text-slate-200">
                <span className="truncate font-mono">{c.filename}</span>
                <span className="text-slate-400 font-mono shrink-0">
                  pp. {c.startPage}–{c.endPage} ({c.pageCount}p)
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
