import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Crop,
  Download,
  Eye,
  FileText,
  FolderArchive,
  Grid3x3,
  ListOrdered,
  Plus,
  Regex,
  Trash2,
} from 'lucide-react';
import {
  auditAndHighlightKeywordsInLoadedPdf,
  extractCleanPlainTextFromLoadedPdf,
} from '../core/browserPdfOps';
import {
  applyLogicalPageLabels,
  applyPdfViewerPreferences,
  batchStampPdfsToZip,
  createSamplePdf,
  generateVectorStationeryPdf,
  inspectLogicalPageLabels,
  inspectPdf,
  inspectPdfViewerPreferences,
  stripHeaderFooterMargins,
  type BatchStampManifestEntry,
  type CleanedPlainTextResult,
  type KeywordAuditReport,
  type PageLabelRangeRule,
  type V52PageLabelStyle,
  type PdfDuplexPrintOption,
  type PdfPageLayoutMode,
  type PdfPageModeOption,
  type VectorStationeryKind,
  type ViewerPreferencesConfig,
} from '../core/pdfEngine';
import { createPrivacyReceipt, formatBytes, type PrivacyReceipt } from '../core/privacyProof';
import type { LoadedPdfFile, SessionReceiptEntry, ToastTone } from '../types/session';
import { triggerFileDownload, triggerPdfDownload } from '../utils/download';
import { PrivacyReceiptPanel } from './PrivacyReceiptPanel';
import type { ToolId } from './toolRegistry';
import { ActionButton } from './ui/ActionButton';

export interface ToolsV52PanelProps {
  activeToolId: ToolId;
  files: LoadedPdfFile[];
  primaryFile: LoadedPdfFile | null;
  onLoadCustomDemoPdfs: (items: Array<{ name: string; bytes: Uint8Array; isDemo: boolean }>) => Promise<void>;
  onChainOutput: (bytes: Uint8Array, name: string) => Promise<void>;
  onRecordReceipt: (entry: SessionReceiptEntry) => void;
  onNotify: (tone: ToastTone, title: string, detail?: string) => void;
}

interface LocalOut {
  bytes: Uint8Array;
  filename: string;
  receipt: PrivacyReceipt;
  notes?: string[];
}

function downloadTextBlob(content: string, filename: string, mime: string) {
  triggerFileDownload(new TextEncoder().encode(content), filename, mime);
}

export const ToolsV52LayoutTextPanels: React.FC<ToolsV52PanelProps> = ({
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
  const [output, setOutput] = useState<LocalOut | null>(null);

  // Tool 1: Logical /PageLabels
  const [labelRules, setLabelRules] = useState<PageLabelRangeRule[]>([
    { startPage: 1, style: 'r', prefix: '', startNumber: 1 },
    { startPage: 3, style: 'D', prefix: '', startNumber: 1 },
    { startPage: 5, style: 'A', prefix: 'App-', startNumber: 1 },
  ]);

  // Tool 2: Viewer Preferences
  const [vpConfig, setVpConfig] = useState<ViewerPreferencesConfig>({
    pageLayout: 'TwoPageRight',
    pageMode: 'UseOutlines',
    direction: 'L2R',
    duplex: 'DuplexFlipLongEdge',
    displayDocTitle: true,
    fitWindow: true,
    centerWindow: false,
    hideToolbar: false,
    hideMenubar: false,
  });

  // Tool 3: Batch Watermark & Bates ZIP
  const [batchWmText, setBatchWmText] = useState('CONFIDENTIAL — INTERNAL');
  const [batchWmOpacity, setBatchWmOpacity] = useState(0.2);
  const [batchEnableBates, setBatchEnableBates] = useState(true);
  const [batchBatesPrefix, setBatchBatesPrefix] = useState('EXH-');
  const [batchBatesStart, setBatchBatesStart] = useState(1);
  const [batchZipResult, setBatchZipResult] = useState<{
    zipBytes: Uint8Array;
    entries: BatchStampManifestEntry[];
    totalPages: number;
  } | null>(null);

  // Tool 4: Header/Footer Margin Stripper
  const [stripTopPt, setStripTopPt] = useState(46);
  const [stripBottomPt, setStripBottomPt] = useState(42);
  const [stripLeftPt, setStripLeftPt] = useState(0);
  const [stripRightPt, setStripRightPt] = useState(0);
  const [stripMode, setStripMode] = useState<'whiteout-mask' | 'cropbox-trim'>('whiteout-mask');
  const [stripSkipFirst, setStripSkipFirst] = useState(false);

  // Tool 5: Vector Stationery Generator
  const [stationeryTpl, setStationeryTpl] = useState<VectorStationeryKind>('dot-grid');
  const [stationerySize, setStationerySize] = useState<'A4' | 'Letter' | 'A5'>('A4');
  const [stationeryPages, setStationeryPages] = useState(2);
  const [stationerySpacingMm, setStationerySpacingMm] = useState(5);
  const [stationeryHeader, setStationeryHeader] = useState('PocketPDF Field Notes');

  // Tool 6: Plain Text Reflower
  const [dehyphenate, setDehyphenate] = useState(true);
  const [stripHeaders, setStripHeaders] = useState(true);
  const [reflowParas, setReflowParas] = useState(true);
  const [cleanTextResult, setCleanTextResult] = useState<
    (CleanedPlainTextResult & { pageCount: number }) | null
  >(null);

  // Tool 7: Keyword / Pattern Audit & Highlight
  const [auditPatternsInput, setAuditPatternsInput] = useState(
    'confidential, metadata, SHA-256, offline'
  );
  const [auditUseRegex, setAuditUseRegex] = useState(false);
  const [auditBurnHighlights, setAuditBurnHighlights] = useState(true);
  const [keywordReport, setKeywordReport] = useState<KeywordAuditReport | null>(null);

  useEffect(() => {
    setError(null);
    setOutput(null);
    setBatchZipResult(null);
    setCleanTextResult(null);
    setKeywordReport(null);
  }, [activeToolId, primaryFile?.id]);

  useEffect(() => {
    if (!primaryFile) return;
    if (activeToolId === 'pageLabelNumberingStudio') {
      void inspectLogicalPageLabels(primaryFile.bytes)
        .then((existing) => {
          if (existing.length > 0) setLabelRules(existing);
        })
        .catch(() => {});
    } else if (activeToolId === 'viewerPreferencesStudio') {
      void inspectPdfViewerPreferences(primaryFile.bytes)
        .then((cfg) => setVpConfig(cfg))
        .catch(() => {});
    }
  }, [activeToolId, primaryFile]);

  const baseName = primaryFile ? primaryFile.name.replace(/\.pdf$/i, '') : 'document';

  const emitPdfOutput = async (
    operation: string,
    inputBuffers: Uint8Array[],
    inputPages: number,
    outBytes: Uint8Array,
    filename: string,
    startTime: number,
    notes?: string[]
  ) => {
    const outInfo = await inspectPdf(outBytes);
    const receipt = await createPrivacyReceipt({
      operation,
      inputBuffers,
      outputBuffer: outBytes,
      durationMs: performance.now() - startTime,
      inputPageCount: inputPages,
      outputPageCount: outInfo.pageCount,
    });
    setOutput({ bytes: outBytes, filename, receipt, notes });
    onRecordReceipt({
      id: `v52-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      filename,
      bytes: outBytes,
      receipt,
      extraNotes: notes,
    });
    onNotify('success', `${operation} Complete`, `${filename} (${formatBytes(outBytes.byteLength)})`);
  };

  // Tool 1 handler
  const handleApplyPageLabels = async () => {
    if (!primaryFile) {
      setError('Load a PDF first (or tap Load Demo 6-Page Report).');
      return;
    }
    setRunning(true);
    setError(null);
    const t0 = performance.now();
    try {
      const res = await applyLogicalPageLabels(primaryFile.bytes, labelRules);
      await emitPdfOutput(
        'Logical /PageLabels Numbering',
        [primaryFile.bytes],
        primaryFile.inspection.pageCount,
        res.bytes,
        `${baseName}-page-labels.pdf`,
        t0,
        [`Embedded ${res.appliedRanges} ISO 32000 /PageLabels numbering range(s).`]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to apply page labels.');
    } finally {
      setRunning(false);
    }
  };

  // Tool 2 handler
  const handleApplyViewerPrefs = async () => {
    if (!primaryFile) {
      setError('Load a PDF document first.');
      return;
    }
    setRunning(true);
    setError(null);
    const t0 = performance.now();
    try {
      const res = await applyPdfViewerPreferences(primaryFile.bytes, vpConfig);
      await emitPdfOutput(
        'PDF Viewer Preferences',
        [primaryFile.bytes],
        primaryFile.inspection.pageCount,
        res.bytes,
        `${baseName}-viewer-prefs.pdf`,
        t0,
        [
          `Layout: ${vpConfig.pageLayout} · Open Mode: ${vpConfig.pageMode} · Direction: ${vpConfig.direction} · Duplex: ${vpConfig.duplex}.`,
        ]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save viewer preferences.');
    } finally {
      setRunning(false);
    }
  };

  // Tool 3 handler
  const handleRunBatchStamp = async () => {
    if (files.length === 0) {
      setError('Load 1 or more PDFs first (or tap Load 2 Demo PDFs).');
      return;
    }
    setRunning(true);
    setError(null);
    try {
      const res = await batchStampPdfsToZip(
        files.map((f) => ({ name: f.name, bytes: f.bytes })),
        {
          watermarkText: batchWmText,
          watermarkOpacity: batchWmOpacity,
          enableBates: batchEnableBates,
          batesPrefix: batchBatesPrefix,
          batesStart: batchBatesStart,
        }
      );
      setBatchZipResult(res);
      onNotify(
        'success',
        'Batch ZIP Ready',
        `Stamped ${res.entries.length} PDFs (${res.totalPages} pages) locally.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Batch stamping failed.');
    } finally {
      setRunning(false);
    }
  };

  // Tool 4 handler
  const handleStripMargins = async () => {
    if (!primaryFile) {
      setError('Load a PDF document first.');
      return;
    }
    setRunning(true);
    setError(null);
    const t0 = performance.now();
    try {
      const res = await stripHeaderFooterMargins(primaryFile.bytes, {
        topPt: stripTopPt,
        bottomPt: stripBottomPt,
        leftPt: stripLeftPt,
        rightPt: stripRightPt,
        mode: stripMode,
        skipFirstPage: stripSkipFirst,
      });
      await emitPdfOutput(
        'Header & Footer Margin Stripper',
        [primaryFile.bytes],
        primaryFile.inspection.pageCount,
        res.bytes,
        `${baseName}-margins-cleaned.pdf`,
        t0,
        [
          `Applied ${stripMode} across ${res.pagesProcessed} page(s) (T:${stripTopPt} B:${stripBottomPt} L:${stripLeftPt} R:${stripRightPt} pt).`,
        ]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Margin strip failed.');
    } finally {
      setRunning(false);
    }
  };

  // Tool 5 handler
  const handleGenerateStationery = async () => {
    setRunning(true);
    setError(null);
    const t0 = performance.now();
    try {
      const res = await generateVectorStationeryPdf({
        template: stationeryTpl,
        pageSize: stationerySize,
        pageCount: stationeryPages,
        spacingMm: stationerySpacingMm,
        titleHeader: stationeryHeader,
      });
      await emitPdfOutput(
        'Vector Stationery Paper Builder',
        [new TextEncoder().encode(`${stationeryTpl}:${stationerySize}:${stationeryPages}`)],
        0,
        res.bytes,
        `pocketpdf-${stationeryTpl}-${stationerySize.toLowerCase()}.pdf`,
        t0,
        [`Generated ${res.pageCount} crisp vector ${stationerySize} ${stationeryTpl} sheet(s).`]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate stationery PDF.');
    } finally {
      setRunning(false);
    }
  };

  // Tool 6 handler
  const handleReflowPlainText = async () => {
    if (!primaryFile) {
      setError('Load a PDF document first.');
      return;
    }
    setRunning(true);
    setError(null);
    try {
      const res = await extractCleanPlainTextFromLoadedPdf(primaryFile.bytes, {
        dehyphenate,
        stripRepeatedHeaders: stripHeaders,
        reflowParagraphs: reflowParas,
      });
      setCleanTextResult(res);
      onNotify(
        'success',
        'Clean Text Reflowed',
        `${res.wordCount} words across ${res.paragraphCount} paragraphs.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Text reflow failed.');
    } finally {
      setRunning(false);
    }
  };

  // Tool 7 handler
  const handleAuditKeywords = async () => {
    if (!primaryFile) {
      setError('Load a PDF document first (or tap Load Demo Brief).');
      return;
    }
    const pats = auditPatternsInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (pats.length === 0) {
      setError('Enter one or more comma-separated keywords or regex patterns.');
      return;
    }
    setRunning(true);
    setError(null);
    const t0 = performance.now();
    try {
      const res = await auditAndHighlightKeywordsInLoadedPdf(primaryFile.bytes, pats, {
        useRegex: auditUseRegex,
        burnHighlights: auditBurnHighlights,
      });
      setKeywordReport(res.report);
      if (res.highlightedBytes && res.highlightsAdded > 0) {
        await emitPdfOutput(
          'Keyword Audit & ISO Highlighter',
          [primaryFile.bytes],
          primaryFile.inspection.pageCount,
          res.highlightedBytes,
          `${baseName}-keyword-audit.pdf`,
          t0,
          [
            `Found ${res.report.totalMatches} match(es) and burned ${res.highlightsAdded} ISO /Highlight annotation(s).`,
          ]
        );
      } else {
        onNotify(
          'success',
          'Keyword Audit Complete',
          `Found ${res.report.totalMatches} match(es) across ${res.pageCount} page(s).`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Keyword audit failed.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-4">
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/45 bg-rose-950/35 px-4 py-3 text-sm text-rose-200 flex items-start gap-2.5"
        >
          <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* TOOL 1: LOGICAL /PageLabels ROMAN/ALPHA/PREFIX NUMBERING STUDIO */}
      {activeToolId === 'pageLabelNumberingStudio' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <ActionButton
              variant="secondary"
              size="sm"
              onClick={async () => {
                const bytes = await createSamplePdf('brief', 6);
                await onLoadCustomDemoPdfs([{ name: 'Demo-6Page-Thesis-Report.pdf', bytes, isDemo: true }]);
              }}
            >
              Load Demo 6-Page Report
            </ActionButton>
            <ActionButton
              variant="secondary"
              size="sm"
              icon={<Plus className="w-3.5 h-3.5" />}
              onClick={() =>
                setLabelRules((prev) => [
                  ...prev,
                  { startPage: (prev[prev.length - 1]?.startPage ?? 0) + 2, style: 'D', prefix: '', startNumber: 1 },
                ])
              }
            >
              Add Range Rule
            </ActionButton>
          </div>

          <div className="space-y-2">
            {labelRules.map((rule, idx) => (
              <div
                key={idx}
                className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-center rounded-xl border border-slate-800 bg-[#050816]/80 p-2.5 text-xs"
              >
                <label className="space-y-1">
                  <span className="text-slate-400">Start Page</span>
                  <input
                    type="number"
                    min={1}
                    value={rule.startPage}
                    onChange={(e) =>
                      setLabelRules((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, startPage: Math.max(1, Number(e.target.value) || 1) } : r))
                      )
                    }
                    className="w-full min-h-[36px] rounded-lg border border-slate-700 bg-slate-950 px-2 font-mono text-slate-100"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">Style</span>
                  <select
                    value={rule.style}
                    onChange={(e) =>
                      setLabelRules((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, style: e.target.value as V52PageLabelStyle } : r))
                      )
                    }
                    className="w-full min-h-[36px] rounded-lg border border-slate-700 bg-slate-950 px-2 text-slate-100"
                  >
                    <option value="r">Roman (i, ii, iii)</option>
                    <option value="R">ROMAN (I, II, III)</option>
                    <option value="D">Decimal (1, 2, 3)</option>
                    <option value="A">Alpha (A, B, C)</option>
                    <option value="a">alpha (a, b, c)</option>
                    <option value="none">Prefix Only</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">Prefix</span>
                  <input
                    type="text"
                    value={rule.prefix ?? ''}
                    placeholder="e.g. App-"
                    onChange={(e) =>
                      setLabelRules((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, prefix: e.target.value } : r))
                      )
                    }
                    className="w-full min-h-[36px] rounded-lg border border-slate-700 bg-slate-950 px-2 font-mono text-slate-100"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">Start #</span>
                  <input
                    type="number"
                    min={1}
                    value={rule.startNumber ?? 1}
                    onChange={(e) =>
                      setLabelRules((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, startNumber: Math.max(1, Number(e.target.value) || 1) } : r))
                      )
                    }
                    className="w-full min-h-[36px] rounded-lg border border-slate-700 bg-slate-950 px-2 font-mono text-slate-100"
                  />
                </label>
                <button
                  type="button"
                  disabled={labelRules.length <= 1}
                  onClick={() => setLabelRules((prev) => prev.filter((_, i) => i !== idx))}
                  aria-label="Remove range rule"
                  className="min-h-[36px] flex items-center justify-center rounded-lg border border-slate-800 text-slate-400 hover:text-rose-400 disabled:opacity-30 mt-4"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <ActionButton
            variant="primary"
            loading={running}
            onClick={() => void handleApplyPageLabels()}
            icon={<ListOrdered className="w-4 h-4" />}
          >
            Write ISO /PageLabels Tree
          </ActionButton>
        </div>
      )}

      {/* TOOL 2: VIEWER PREFERENCES & OPEN-LAYOUT CONFIGURATOR */}
      {activeToolId === 'viewerPreferencesStudio' && (
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="space-y-1">
              <span className="text-slate-300 font-medium">Initial Page Layout</span>
              <select
                value={vpConfig.pageLayout}
                onChange={(e) =>
                  setVpConfig((p) => ({ ...p, pageLayout: e.target.value as PdfPageLayoutMode }))
                }
                className="w-full min-h-[40px] rounded-xl border border-slate-700 bg-[#050816] px-2.5 text-slate-100"
              >
                <option value="SinglePage">Single Page</option>
                <option value="OneColumn">Continuous Scroll</option>
                <option value="TwoPageLeft">Two-Page Spread (Odd Left)</option>
                <option value="TwoPageRight">Book Spread (Cover Solo)</option>
                <option value="TwoColumnLeft">Two-Column Continuous</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-300 font-medium">Open Panel Mode</span>
              <select
                value={vpConfig.pageMode}
                onChange={(e) =>
                  setVpConfig((p) => ({ ...p, pageMode: e.target.value as PdfPageModeOption }))
                }
                className="w-full min-h-[40px] rounded-xl border border-slate-700 bg-[#050816] px-2.5 text-slate-100"
              >
                <option value="UseNone">Default (No Panel)</option>
                <option value="UseOutlines">Open Bookmarks Panel</option>
                <option value="UseThumbs">Open Page Thumbnails</option>
                <option value="FullScreen">Full-Screen Presentation</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-300 font-medium">Reading Direction</span>
              <select
                value={vpConfig.direction}
                onChange={(e) =>
                  setVpConfig((p) => ({ ...p, direction: e.target.value as 'L2R' | 'R2L' }))
                }
                className="w-full min-h-[40px] rounded-xl border border-slate-700 bg-[#050816] px-2.5 text-slate-100"
              >
                <option value="L2R">Left-to-Right (Standard)</option>
                <option value="R2L">Right-to-Left (Manga / RTL)</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-300 font-medium">Print Duplex Default</span>
              <select
                value={vpConfig.duplex}
                onChange={(e) =>
                  setVpConfig((p) => ({ ...p, duplex: e.target.value as PdfDuplexPrintOption }))
                }
                className="w-full min-h-[40px] rounded-xl border border-slate-700 bg-[#050816] px-2.5 text-slate-100"
              >
                <option value="Simplex">Simplex (Single-Sided)</option>
                <option value="DuplexFlipLongEdge">Duplex Flip Long Edge</option>
                <option value="DuplexFlipShortEdge">Duplex Flip Short Edge</option>
              </select>
            </label>
          </div>

          <div className="flex flex-wrap gap-3">
            {(
              [
                ['displayDocTitle', 'Display Document Title'],
                ['fitWindow', 'Fit Window on Open'],
                ['centerWindow', 'Center Window'],
                ['hideToolbar', 'Hide Viewer Toolbar'],
                ['hideMenubar', 'Hide Viewer Menubar'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={vpConfig[key]}
                  onChange={(e) => setVpConfig((p) => ({ ...p, [key]: e.target.checked }))}
                  className="accent-[#00E5FF]"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>

          <ActionButton
            variant="primary"
            loading={running}
            onClick={() => void handleApplyViewerPrefs()}
            icon={<Eye className="w-4 h-4" />}
          >
            Save Viewer Preferences into PDF
          </ActionButton>
        </div>
      )}

      {/* TOOL 3: MULTI-PDF BATCH WATERMARK & BATES ZIP STAMPER */}
      {activeToolId === 'batchWatermarkStamperZip' && (
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-slate-300 font-medium">Diagonal Watermark Text (optional)</span>
              <input
                type="text"
                value={batchWmText}
                onChange={(e) => setBatchWmText(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-slate-100"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-300 font-medium">
                Opacity ({Math.round(batchWmOpacity * 100)}%)
              </span>
              <input
                type="range"
                min={0.08}
                max={0.6}
                step={0.02}
                value={batchWmOpacity}
                onChange={(e) => setBatchWmOpacity(Number(e.target.value))}
                className="w-full mt-2 accent-[#00E5FF]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-300 font-medium">Continuous Bates Prefix</span>
              <input
                type="text"
                value={batchBatesPrefix}
                disabled={!batchEnableBates}
                onChange={(e) => setBatchBatesPrefix(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-700 bg-[#050816] px-3 font-mono text-slate-100 disabled:opacity-40"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-300 font-medium">Bates Starting Number</span>
              <input
                type="number"
                min={1}
                disabled={!batchEnableBates}
                value={batchBatesStart}
                onChange={(e) => setBatchBatesStart(Math.max(1, Number(e.target.value) || 1))}
                className="w-full min-h-[40px] rounded-xl border border-slate-700 bg-[#050816] px-3 font-mono text-slate-100 disabled:opacity-40"
              />
            </label>
          </div>

          <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={batchEnableBates}
              onChange={(e) => setBatchEnableBates(e.target.checked)}
              className="accent-[#00E5FF]"
            />
            <span>Stamp continuous sequential Bates numbers across all PDFs in batch</span>
          </label>

          <div className="flex flex-wrap gap-2">
            <ActionButton
              variant="primary"
              loading={running}
              onClick={() => void handleRunBatchStamp()}
              icon={<FolderArchive className="w-4 h-4" />}
            >
              Stamp Batch ({files.length} PDF{files.length === 1 ? '' : 's'}) → ZIP
            </ActionButton>
            <ActionButton
              variant="secondary"
              onClick={async () => {
                const a = await createSamplePdf('brief', 2);
                const b = await createSamplePdf('appendix', 2);
                await onLoadCustomDemoPdfs([
                  { name: 'Contract-Part-A.pdf', bytes: a, isDemo: true },
                  { name: 'Exhibit-Appendix-B.pdf', bytes: b, isDemo: true },
                ]);
              }}
            >
              Load 2 Demo PDFs
            </ActionButton>
          </div>

          {batchZipResult && (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/20 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-emerald-300">
                  Stamped {batchZipResult.entries.length} PDFs ({batchZipResult.totalPages} pages) ·{' '}
                  {formatBytes(batchZipResult.zipBytes.byteLength)}
                </p>
                <ActionButton
                  variant="primary"
                  size="sm"
                  icon={<Download className="w-4 h-4" />}
                  onClick={() =>
                    triggerFileDownload(
                      batchZipResult.zipBytes,
                      'pocketpdf-batch-stamped.zip',
                      'application/zip'
                    )
                  }
                >
                  Download Batch ZIP + SHA-256 Manifest
                </ActionButton>
              </div>
              <div className="space-y-1 font-mono text-slate-300">
                {batchZipResult.entries.map((e) => (
                  <p key={e.outputName}>
                    {e.outputName} · {e.pageCount}p {e.batesRange ? `· ${e.batesRange}` : ''} ·{' '}
                    {e.sha256.slice(0, 12)}…
                  </p>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TOOL 4: RUNNING HEADER, FOOTER & MARGIN ARTIFACT STRIPPER */}
      {activeToolId === 'headerFooterCropStripper' && (
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              ['Top Header (pt)', stripTopPt, setStripTopPt],
              ['Bottom Footer (pt)', stripBottomPt, setStripBottomPt],
              ['Left Margin (pt)', stripLeftPt, setStripLeftPt],
              ['Right Margin (pt)', stripRightPt, setStripRightPt],
            ].map(([label, val, setter]) => (
              <label key={label as string} className="space-y-1">
                <span className="text-slate-300 font-medium">{label as string}</span>
                <input
                  type="number"
                  min={0}
                  max={200}
                  value={val as number}
                  onChange={(e) => (setter as (n: number) => void)(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full min-h-[40px] rounded-xl border border-slate-700 bg-[#050816] px-3 font-mono text-slate-100"
                />
              </label>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-2 text-slate-200 cursor-pointer">
              <input
                type="radio"
                checked={stripMode === 'whiteout-mask'}
                onChange={() => setStripMode('whiteout-mask')}
                className="accent-[#00E5FF]"
              />
              <span>Whiteout Band Mask (preserves page size)</span>
            </label>
            <label className="inline-flex items-center gap-2 text-slate-200 cursor-pointer">
              <input
                type="radio"
                checked={stripMode === 'cropbox-trim'}
                onChange={() => setStripMode('cropbox-trim')}
                className="accent-[#00E5FF]"
              />
              <span>Tighten ISO /CropBox</span>
            </label>
            <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={stripSkipFirst}
                onChange={(e) => setStripSkipFirst(e.target.checked)}
                className="accent-[#00E5FF]"
              />
              <span>Skip Cover Page (Page 1)</span>
            </label>
          </div>

          <ActionButton
            variant="primary"
            loading={running}
            onClick={() => void handleStripMargins()}
            icon={<Crop className="w-4 h-4" />}
          >
            Strip Headers / Footers & Export PDF
          </ActionButton>
        </div>
      )}

      {/* TOOL 5: VECTOR DOT-GRID, GRAPH, ISOMETRIC, MUSIC & CORNELL PAPER */}
      {activeToolId === 'vectorLineGridNotebook' && (
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="space-y-1">
              <span className="text-slate-300 font-medium">Stationery Pattern</span>
              <select
                value={stationeryTpl}
                onChange={(e) => setStationeryTpl(e.target.value as VectorStationeryKind)}
                className="w-full min-h-[40px] rounded-xl border border-slate-700 bg-[#050816] px-2.5 text-slate-100"
              >
                <option value="dot-grid">Bullet Journal Dot Grid</option>
                <option value="graph-mm">Engineering Graph (5×5 Major)</option>
                <option value="isometric">30° Isometric 3D CAD Grid</option>
                <option value="music-staff">Music Manuscript Staves</option>
                <option value="cornell-notes">Cornell Study Notes Sheet</option>
                <option value="lined-ruled">Classic Ruled Legal Pad</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-300 font-medium">Paper Size</span>
              <select
                value={stationerySize}
                onChange={(e) => setStationerySize(e.target.value as 'A4' | 'Letter' | 'A5')}
                className="w-full min-h-[40px] rounded-xl border border-slate-700 bg-[#050816] px-2.5 text-slate-100"
              >
                <option value="A4">A4 (210 × 297 mm)</option>
                <option value="Letter">US Letter (8.5 × 11 in)</option>
                <option value="A5">A5 Pocket Notebook</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-300 font-medium">Grid Spacing (mm)</span>
              <input
                type="number"
                min={4}
                max={12}
                value={stationerySpacingMm}
                onChange={(e) => setStationerySpacingMm(Math.max(4, Math.min(12, Number(e.target.value) || 5)))}
                className="w-full min-h-[40px] rounded-xl border border-slate-700 bg-[#050816] px-3 font-mono text-slate-100"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-300 font-medium">Pages (1–20)</span>
              <input
                type="number"
                min={1}
                max={20}
                value={stationeryPages}
                onChange={(e) => setStationeryPages(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                className="w-full min-h-[40px] rounded-xl border border-slate-700 bg-[#050816] px-3 font-mono text-slate-100"
              />
            </label>
          </div>
          <label className="block space-y-1.5">
            <span className="block text-slate-300 font-medium">Optional Top Header Title</span>
            <input
              type="text"
              value={stationeryHeader}
              onChange={(e) => setStationeryHeader(e.target.value)}
              className="block w-full sm:max-w-md min-h-[40px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-slate-100"
            />
          </label>
          <ActionButton
            variant="primary"
            loading={running}
            onClick={() => void handleGenerateStationery()}
            icon={<Grid3x3 className="w-4 h-4" />}
          >
            Generate Vector Stationery PDF
          </ActionButton>
        </div>
      )}

      {/* TOOL 6: SMART DE-HYPHENATED PLAIN TEXT & PARAGRAPH REFLOWER */}
      {activeToolId === 'pdfToPlainTextCleaner' && (
        <div className="space-y-4 text-xs">
          <div className="flex flex-wrap gap-4">
            <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
              <input type="checkbox" checked={dehyphenate} onChange={(e) => setDehyphenate(e.target.checked)} className="accent-[#00E5FF]" />
              <span>Rejoin Hyphenated Line Breaks</span>
            </label>
            <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
              <input type="checkbox" checked={stripHeaders} onChange={(e) => setStripHeaders(e.target.checked)} className="accent-[#00E5FF]" />
              <span>Strip Repeated Running Headers/Footers</span>
            </label>
            <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
              <input type="checkbox" checked={reflowParas} onChange={(e) => setReflowParas(e.target.checked)} className="accent-[#00E5FF]" />
              <span>Smart Paragraph Reflow</span>
            </label>
          </div>

          <div className="flex flex-wrap gap-2">
            <ActionButton
              variant="primary"
              loading={running}
              onClick={() => void handleReflowPlainText()}
              icon={<FileText className="w-4 h-4" />}
            >
              Extract & Reflow Clean Text
            </ActionButton>
            {cleanTextResult && (
              <ActionButton
                variant="secondary"
                icon={<Download className="w-4 h-4" />}
                onClick={() =>
                  downloadTextBlob(cleanTextResult.cleanedText, `${baseName}-clean.txt`, 'text/plain')
                }
              >
                Download Clean .TXT
              </ActionButton>
            )}
          </div>

          {cleanTextResult && (
            <div className="rounded-xl border border-slate-800 bg-[#050816]/90 p-4 space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono">
                <div className="rounded-lg border border-slate-800 p-2">
                  <p className="text-slate-400">Words</p>
                  <p className="text-cyan-300 font-bold">{cleanTextResult.wordCount}</p>
                </div>
                <div className="rounded-lg border border-slate-800 p-2">
                  <p className="text-slate-400">Paragraphs</p>
                  <p className="text-slate-100 font-semibold">{cleanTextResult.paragraphCount}</p>
                </div>
                <div className="rounded-lg border border-slate-800 p-2">
                  <p className="text-slate-400">De-Hyphenated</p>
                  <p className="text-emerald-300 font-semibold">{cleanTextResult.dehyphenatedCount}</p>
                </div>
                <div className="rounded-lg border border-slate-800 p-2">
                  <p className="text-slate-400">Headers Stripped</p>
                  <p className="text-slate-100 font-semibold">{cleanTextResult.removedRepeatedHeaders}</p>
                </div>
              </div>
              <pre className="rounded-lg bg-slate-950 border border-slate-800 p-3 max-h-60 overflow-y-auto whitespace-pre-wrap text-slate-300">
                {cleanTextResult.cleanedText.slice(0, 3000)}
              </pre>
            </div>
          )}
        </div>
      )}

      {/* TOOL 7: CUSTOM KEYWORD / PATTERN AUDIT & HIGHLIGHT REPORT BUILDER */}
      {activeToolId === 'keywordRegexRedactionAudit' && (
        <div className="space-y-4 text-xs">
          <label className="block space-y-1">
            <span className="text-slate-300 font-medium">
              Comma-Separated Keywords or Regex Patterns
            </span>
            <input
              type="text"
              value={auditPatternsInput}
              onChange={(e) => setAuditPatternsInput(e.target.value)}
              className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#050816] px-3 font-mono text-slate-100"
            />
          </label>
          <div className="flex flex-wrap gap-4">
            <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
              <input type="checkbox" checked={auditUseRegex} onChange={(e) => setAuditUseRegex(e.target.checked)} className="accent-[#00E5FF]" />
              <span>Treat Patterns as Regular Expressions</span>
            </label>
            <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
              <input type="checkbox" checked={auditBurnHighlights} onChange={(e) => setAuditBurnHighlights(e.target.checked)} className="accent-[#00E5FF]" />
              <span>Burn ISO /Highlight Annotations onto Matched Terms</span>
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <ActionButton
              variant="primary"
              loading={running}
              onClick={() => void handleAuditKeywords()}
              icon={<Regex className="w-4 h-4" />}
            >
              Audit & Highlight Keywords
            </ActionButton>
            <ActionButton
              variant="secondary"
              onClick={async () => {
                const bytes = await createSamplePdf('brief', 4);
                await onLoadCustomDemoPdfs([{ name: 'Demo-Compliance-Brief.pdf', bytes, isDemo: true }]);
              }}
            >
              Load Demo Brief
            </ActionButton>
            {keywordReport && (
              <ActionButton
                variant="secondary"
                icon={<Download className="w-4 h-4" />}
                onClick={() =>
                  downloadTextBlob(keywordReport.csv, `${baseName}-keyword-audit.csv`, 'text/csv')
                }
              >
                Export Audit CSV
              </ActionButton>
            )}
          </div>

          {keywordReport && (
            <div className="rounded-xl border border-slate-800 bg-[#050816]/90 p-4 space-y-3">
              <div className="flex flex-wrap gap-2">
                {Object.entries(keywordReport.countsByKeyword).map(([k, cnt]) => (
                  <span
                    key={k}
                    className="rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 font-mono text-cyan-200"
                  >
                    {k}: {cnt}
                  </span>
                ))}
              </div>
              <div className="max-h-52 overflow-y-auto divide-y divide-slate-800/80">
                {keywordReport.matches.slice(0, 25).map((m, i) => (
                  <div key={i} className="py-1.5 flex items-start gap-2">
                    <span className="font-mono text-cyan-400 shrink-0">P{m.pageNumber}</span>
                    <span className="font-semibold text-slate-200 shrink-0">[{m.keyword}]</span>
                    <span className="text-slate-400 truncate">{m.snippet}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {output && (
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
      )}
    </div>
  );
};
