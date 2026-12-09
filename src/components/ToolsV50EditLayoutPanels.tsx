import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Contrast,
  FileImage,
  FilePlus2,
  Grid3x3,
  Maximize2,
  Minimize2,
  PenTool,
  Upload,
} from 'lucide-react';
import { convertPdfToDarkMode } from '../core/browserPdfOps';
import {
  applyPageBorderFrameToPdf,
  createCompactHandoutGridPdf,
  duplicateOrInsertDividerPages,
  inspectPdf,
  shrinkPagesForSafePrintMargin,
  stampImageOverlayOnPdf,
  stampVectorShapeCalloutOnPdf,
  type DarkModePalette,
  type PageBorderStyle,
  type VectorShapeKind,
} from '../core/pdfEngine';
import { createPrivacyReceipt, formatBytes, type PrivacyReceipt } from '../core/privacyProof';
import type { LoadedPdfFile, SessionReceiptEntry, ToastTone } from '../types/session';
import { createDemoPngInputs, triggerPdfDownload } from '../utils/download';
import { PrivacyReceiptPanel } from './PrivacyReceiptPanel';
import type { ToolId } from './toolRegistry';
import { ActionButton } from './ui/ActionButton';

export interface ToolsV50PanelProps {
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

export const ToolsV50EditLayoutPanels: React.FC<ToolsV50PanelProps> = ({
  activeToolId,
  primaryFile,
  onChainOutput,
  onRecordReceipt,
  onNotify,
}) => {
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<PdfOutputState | null>(null);

  // Tool 1: Vector Shapes, Arrows & Callout Annotator
  const [shapeKind, setShapeKind] = useState<VectorShapeKind>('callout');
  const [shapePage, setShapePage] = useState(1);
  const [shapeX, setShapeX] = useState(72);
  const [shapeY, setShapeY] = useState(640);
  const [shapeW, setShapeW] = useState(210);
  const [shapeH, setShapeH] = useState(64);
  const [shapeColor, setShapeColor] = useState('#00B8D4');
  const [shapeLabel, setShapeLabel] = useState('VERIFIED REVIEW POINT');

  // Tool 2: Image / Logo Overlay Stamper
  const [overlayImg, setOverlayImg] = useState<{
    name: string;
    bytes: Uint8Array;
    mimeType: 'image/png' | 'image/jpeg';
  } | null>(null);
  const [overlayX, setOverlayX] = useState(410);
  const [overlayY, setOverlayY] = useState(720);
  const [overlayWidth, setOverlayWidth] = useState(130);
  const [overlayOpacity, setOverlayOpacity] = useState(0.92);
  const [overlayScope, setOverlayScope] = useState<'all' | 'first' | 'last'>('all');
  const imgInputRef = useRef<HTMLInputElement>(null);

  // Tool 3: OLED Dark-Mode Inverter
  const [darkPalette, setDarkPalette] = useState<DarkModePalette>('obsidian');

  // Tool 4: Page Border & Decorative Frame
  const [borderStyle, setBorderStyle] = useState<PageBorderStyle>('double');
  const [borderMargin, setBorderMargin] = useState(22);
  const [borderColor, setBorderColor] = useState('#1E293B');

  // Tool 5: Page Duplicator & Section Divider Inserter
  const [dupMode, setDupMode] = useState<'duplicate' | 'insert-divider'>('insert-divider');
  const [dupTargetPage, setDupTargetPage] = useState(1);
  const [dupRepeatCount, setDupRepeatCount] = useState(3);
  const [dividerBeforePage, setDividerBeforePage] = useState(1);
  const [dividerTitle, setDividerTitle] = useState('SECTION 01 — EXHIBITS');
  const [dividerSubtitle, setDividerSubtitle] = useState('Prepared 100% Offline via PocketPDF');

  // Tool 6: Safe Print Margin Shrinker
  const [safeMarginPct, setSafeMarginPct] = useState(10);
  const [safeCutGuide, setSafeCutGuide] = useState(false);

  // Tool 7: 6-Up / 9-Up Compact Handout Grid
  const [handoutGrid, setHandoutGrid] = useState<'6-up' | '9-up'>('6-up');
  const [handoutLandscape, setHandoutLandscape] = useState(true);
  const [handoutBorders, setHandoutBorders] = useState(true);

  const baseName = primaryFile ? primaryFile.name.replace(/\.pdf$/i, '') : 'document';
  const totalPages = primaryFile?.inspection.pageCount ?? 1;

  useEffect(() => {
    setError(null);
    setOutput(null);
  }, [activeToolId, primaryFile]);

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
      extraNotes: notes,
    });
    onNotify('success', `${operation} complete`, `${filename} (${formatBytes(resultBytes.byteLength)})`);
  };

  // Tool 1 handler
  const handleRunVectorShape = async () => {
    if (!primaryFile) {
      setError('Load a PDF first.');
      return;
    }
    setRunning(true);
    setError(null);
    const start = performance.now();
    try {
      const res = await stampVectorShapeCalloutOnPdf(primaryFile.bytes, {
        shape: shapeKind,
        pageNumber: shapePage,
        x: shapeX,
        y: shapeY,
        width: shapeW,
        height: shapeH,
        strokeHex: shapeColor,
        fillHex: shapeColor,
        fillOpacity: 0.14,
        borderWidth: 2,
        label: shapeLabel,
      });
      await commitPdfResult(
        `Vector ${shapeKind} Callout`,
        [primaryFile.bytes],
        res.bytes,
        `${baseName}-${shapeKind}.pdf`,
        start,
        [`Stamped vector ${res.shape} on page ${res.pageApplied}`]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to draw vector shape.');
    } finally {
      setRunning(false);
    }
  };

  // Tool 2 handlers
  const handlePickOverlayImage = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const f = fileList[0];
    const mimeType = f.type === 'image/jpeg' || /\.jpe?g$/i.test(f.name) ? 'image/jpeg' : 'image/png';
    const bytes = new Uint8Array(await f.arrayBuffer());
    setOverlayImg({ name: f.name, bytes, mimeType });
  };

  const handleLoadDemoLogo = async () => {
    const [demo] = await createDemoPngInputs();
    if (demo) {
      setOverlayImg({ name: demo.name ?? 'pocketpdf-logo.png', bytes: demo.bytes, mimeType: demo.mimeType });
      onNotify('success', 'Demo PNG badge loaded', demo.name ?? 'demo.png');
    }
  };

  const handleRunImageOverlay = async () => {
    if (!primaryFile) {
      setError('Load a PDF document first.');
      return;
    }
    if (!overlayImg) {
      setError('Select a PNG/JPG logo or click "Load Demo Badge PNG" first.');
      return;
    }
    setRunning(true);
    setError(null);
    const start = performance.now();
    try {
      const res = await stampImageOverlayOnPdf(
        primaryFile.bytes,
        overlayImg.bytes,
        overlayImg.mimeType,
        {
          x: overlayX,
          y: overlayY,
          widthPt: overlayWidth,
          opacity: overlayOpacity,
          scope: overlayScope,
        }
      );
      await commitPdfResult(
        'Image / Logo Overlay Stamp',
        [primaryFile.bytes, overlayImg.bytes],
        res.bytes,
        `${baseName}-stamped-logo.pdf`,
        start,
        [`Stamped ${overlayImg.name} onto ${res.pagesStamped} page(s) at (${overlayX}, ${overlayY})`]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image overlay failed.');
    } finally {
      setRunning(false);
    }
  };

  // Tool 3 handler
  const handleRunDarkMode = async () => {
    if (!primaryFile) {
      setError('Load a PDF first.');
      return;
    }
    setRunning(true);
    setError(null);
    const start = performance.now();
    try {
      const res = await convertPdfToDarkMode(primaryFile.bytes, { mode: darkPalette });
      await commitPdfResult(
        `OLED Dark-Mode (${res.mode})`,
        [primaryFile.bytes],
        res.bytes,
        `${baseName}-dark-${res.mode}.pdf`,
        start,
        [`Inverted ${res.pageCount} page(s) into ${res.mode} night-reading palette`]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Dark-mode conversion failed.');
    } finally {
      setRunning(false);
    }
  };

  // Tool 4 handler
  const handleRunBorderFrame = async () => {
    if (!primaryFile) {
      setError('Load a PDF first.');
      return;
    }
    setRunning(true);
    setError(null);
    const start = performance.now();
    try {
      const res = await applyPageBorderFrameToPdf(primaryFile.bytes, {
        style: borderStyle,
        marginPt: borderMargin,
        colorHex: borderColor,
      });
      await commitPdfResult(
        'Page Border & Frame Builder',
        [primaryFile.bytes],
        res.bytes,
        `${baseName}-framed.pdf`,
        start,
        [`Applied "${borderStyle}" border frame across ${res.pageCount} page(s)`]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to apply page border.');
    } finally {
      setRunning(false);
    }
  };

  // Tool 5 handler
  const handleRunDuplicatorDivider = async () => {
    if (!primaryFile) {
      setError('Load a PDF first.');
      return;
    }
    setRunning(true);
    setError(null);
    const start = performance.now();
    try {
      const res = await duplicateOrInsertDividerPages(primaryFile.bytes, {
        mode: dupMode,
        targetPage: dupTargetPage,
        repeatCount: dupRepeatCount,
        insertBeforePage: dividerBeforePage,
        dividerTitle,
        dividerSubtitle,
      });
      await commitPdfResult(
        dupMode === 'duplicate' ? 'Page Duplicator' : 'Section Divider Inserter',
        [primaryFile.bytes],
        res.bytes,
        `${baseName}-${dupMode === 'duplicate' ? 'duplicated' : 'divider'}.pdf`,
        start,
        [`Pages: ${res.beforePages} -> ${res.afterPages}`]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Page duplication/divider failed.');
    } finally {
      setRunning(false);
    }
  };

  // Tool 6 handler
  const handleRunSafeMargin = async () => {
    if (!primaryFile) {
      setError('Load a PDF first.');
      return;
    }
    setRunning(true);
    setError(null);
    const start = performance.now();
    try {
      const res = await shrinkPagesForSafePrintMargin(primaryFile.bytes, {
        marginPercent: safeMarginPct,
        drawCutGuide: safeCutGuide,
      });
      await commitPdfResult(
        'Safe Print Margin Shrinker',
        [primaryFile.bytes],
        res.bytes,
        `${baseName}-safe-margin.pdf`,
        start,
        [`Scaled ${res.pageCount} page(s) to ${Math.round(res.scaleFactor * 100)}% centered for safe printing`]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Margin shrink failed.');
    } finally {
      setRunning(false);
    }
  };

  // Tool 7 handler
  const handleRunCompactHandout = async () => {
    if (!primaryFile) {
      setError('Load a PDF first.');
      return;
    }
    setRunning(true);
    setError(null);
    const start = performance.now();
    try {
      const res = await createCompactHandoutGridPdf(primaryFile.bytes, {
        grid: handoutGrid,
        landscape: handoutLandscape,
        drawBorders: handoutBorders,
        showPageLabels: true,
      });
      await commitPdfResult(
        `Compact ${handoutGrid.toUpperCase()} Handout Grid`,
        [primaryFile.bytes],
        res.bytes,
        `${baseName}-${handoutGrid}.pdf`,
        start,
        [`Imposed ${res.inputPages} page(s) onto ${res.outputSheets} A4 sheet(s)`]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Handout imposition failed.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-4">
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {/* TOOL 1: VECTOR SHAPES, ARROWS & CALLOUTS */}
      {activeToolId === 'vectorShapeCallout' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/5 p-3.5 text-xs text-slate-300">
            <div className="flex items-center gap-2 font-semibold text-cyan-200">
              <PenTool className="h-4 w-4 text-cyan-400" />
              Vector Shapes, Arrows &amp; Callout Annotator
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              Draws crisp vector rectangles, ellipses, directional arrows, or callout boxes with
              embedded labels directly onto any page coordinates.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <label className="block rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs">
              <span className="font-medium text-slate-300">Shape</span>
              <select
                value={shapeKind}
                onChange={(e) => setShapeKind(e.target.value as VectorShapeKind)}
                className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-white"
              >
                <option value="callout">Callout Box</option>
                <option value="rectangle">Rectangle</option>
                <option value="ellipse">Ellipse / Circle</option>
                <option value="arrow">Pointer Arrow</option>
              </select>
            </label>
            <label className="block rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs">
              <span className="font-medium text-slate-300">Page (1–{totalPages})</span>
              <input
                type="number"
                min={1}
                max={totalPages}
                value={shapePage}
                onChange={(e) => setShapePage(Math.max(1, Number(e.target.value) || 1))}
                className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 font-mono text-xs text-white"
              />
            </label>
            <label className="block rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs">
              <span className="font-medium text-slate-300">X / Y (pt)</span>
              <div className="mt-1.5 flex gap-1.5">
                <input
                  type="number"
                  value={shapeX}
                  onChange={(e) => setShapeX(Number(e.target.value) || 0)}
                  className="w-1/2 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 font-mono text-xs text-white"
                />
                <input
                  type="number"
                  value={shapeY}
                  onChange={(e) => setShapeY(Number(e.target.value) || 0)}
                  className="w-1/2 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 font-mono text-xs text-white"
                />
              </div>
            </label>
            <label className="block rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs">
              <span className="font-medium text-slate-300">W / H (pt)</span>
              <div className="mt-1.5 flex gap-1.5">
                <input
                  type="number"
                  value={shapeW}
                  onChange={(e) => setShapeW(Number(e.target.value) || 40)}
                  className="w-1/2 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 font-mono text-xs text-white"
                />
                <input
                  type="number"
                  value={shapeH}
                  onChange={(e) => setShapeH(Number(e.target.value) || 30)}
                  className="w-1/2 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 font-mono text-xs text-white"
                />
              </div>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3">
            <input
              type="color"
              value={shapeColor}
              onChange={(e) => setShapeColor(e.target.value)}
              aria-label="Shape color"
              className="h-9 w-12 cursor-pointer rounded border border-slate-700 bg-slate-950"
            />
            <input
              type="text"
              value={shapeLabel}
              onChange={(e) => setShapeLabel(e.target.value)}
              placeholder="Optional callout label..."
              className="min-w-[180px] flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
            />
            <ActionButton
              variant="primary"
              onClick={() => void handleRunVectorShape()}
              disabled={running || !primaryFile}
              icon={<PenTool className="h-4 w-4" />}
            >
              {running ? 'Drawing...' : 'Stamp Vector Shape'}
            </ActionButton>
          </div>
        </div>
      )}

      {/* TOOL 2: IMAGE / LOGO OVERLAY STAMPER */}
      {activeToolId === 'imageOverlayStamper' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/5 p-3.5 text-xs text-slate-300">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-cyan-200">
                <FileImage className="h-4 w-4 text-cyan-400" />
                Image / Logo Overlay &amp; Picture Stamper
              </div>
              <div className="flex gap-2">
                <input
                  ref={imgInputRef}
                  type="file"
                  accept="image/png,image/jpeg"
                  className="hidden"
                  onChange={(e) => void handlePickOverlayImage(e.target.files)}
                />
                <ActionButton
                  variant="secondary"
                  size="sm"
                  icon={<Upload className="h-3.5 w-3.5" />}
                  onClick={() => imgInputRef.current?.click()}
                >
                  Select PNG/JPG
                </ActionButton>
                <ActionButton
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleLoadDemoLogo()}
                >
                  Load Demo Badge PNG
                </ActionButton>
              </div>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-400">
              {overlayImg
                ? `Loaded overlay: ${overlayImg.name} (${formatBytes(overlayImg.bytes.byteLength)})`
                : 'Choose a company logo, passport photo, or PNG seal to stamp onto PDF pages.'}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <label className="block rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs">
              <span className="font-medium text-slate-300">X / Y (pt)</span>
              <div className="mt-1.5 flex gap-1.5">
                <input
                  type="number"
                  value={overlayX}
                  onChange={(e) => setOverlayX(Number(e.target.value) || 0)}
                  className="w-1/2 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 font-mono text-xs text-white"
                />
                <input
                  type="number"
                  value={overlayY}
                  onChange={(e) => setOverlayY(Number(e.target.value) || 0)}
                  className="w-1/2 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 font-mono text-xs text-white"
                />
              </div>
            </label>
            <label className="block rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs">
              <span className="font-medium text-slate-300">Width ({overlayWidth} pt)</span>
              <input
                type="range"
                min={40}
                max={340}
                value={overlayWidth}
                onChange={(e) => setOverlayWidth(Number(e.target.value))}
                className="mt-2.5 w-full accent-cyan-400"
              />
            </label>
            <label className="block rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs">
              <span className="font-medium text-slate-300">
                Opacity ({Math.round(overlayOpacity * 100)}%)
              </span>
              <input
                type="range"
                min={0.15}
                max={1}
                step={0.05}
                value={overlayOpacity}
                onChange={(e) => setOverlayOpacity(Number(e.target.value))}
                className="mt-2.5 w-full accent-cyan-400"
              />
            </label>
            <label className="block rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs">
              <span className="font-medium text-slate-300">Apply To</span>
              <select
                value={overlayScope}
                onChange={(e) => setOverlayScope(e.target.value as 'all' | 'first' | 'last')}
                className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-white"
              >
                <option value="all">All Pages</option>
                <option value="first">First Page Only</option>
                <option value="last">Last Page Only</option>
              </select>
            </label>
          </div>

          <ActionButton
            variant="primary"
            onClick={() => void handleRunImageOverlay()}
            disabled={running || !primaryFile || !overlayImg}
            icon={<FileImage className="h-4 w-4" />}
          >
            {running ? 'Stamping...' : 'Stamp Image Overlay'}
          </ActionButton>
        </div>
      )}

      {/* TOOL 3: OLED DARK-MODE NIGHT INVERTER */}
      {activeToolId === 'darkModeInverter' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-violet-500/25 bg-violet-500/5 p-3.5 text-xs text-slate-300">
            <div className="flex items-center gap-2 font-semibold text-violet-200">
              <Contrast className="h-4 w-4 text-violet-400" />
              OLED Dark-Mode Night PDF Inverter
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              Inverts harsh white-paper PDFs into eye-friendly Obsidian Navy, True OLED Black, or
              Warm Sepia Night palettes while keeping colored charts legible.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['obsidian', 'Obsidian Navy'],
                  ['pure-black', 'Pure OLED Black'],
                  ['sepia-night', 'Warm Sepia Night'],
                ] as Array<[DarkModePalette, string]>
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setDarkPalette(id)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                    darkPalette === id
                      ? 'border-violet-400/60 bg-violet-500/15 text-violet-200'
                      : 'border-slate-700 bg-slate-950 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <ActionButton
              variant="primary"
              onClick={() => void handleRunDarkMode()}
              disabled={running || !primaryFile}
              icon={<Contrast className="h-4 w-4" />}
            >
              {running ? 'Inverting Pages...' : 'Convert to Dark-Mode PDF'}
            </ActionButton>
          </div>
        </div>
      )}

      {/* TOOL 4: PAGE BORDER & DECORATIVE FRAME */}
      {activeToolId === 'pageBorderFrame' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/5 p-3.5 text-xs text-slate-300">
            <div className="flex items-center gap-2 font-semibold text-cyan-200">
              <Maximize2 className="h-4 w-4 text-cyan-400" />
              Page Border &amp; Decorative Frame Builder
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              Draws crisp vector Single, Double, Certificate Ornamental, or Legal Pleading vertical
              margin borders across every page.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs">
              <span className="font-medium text-slate-300">Border Style</span>
              <select
                value={borderStyle}
                onChange={(e) => setBorderStyle(e.target.value as PageBorderStyle)}
                className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-white"
              >
                <option value="single">Clean Single Frame</option>
                <option value="double">Classic Double Frame</option>
                <option value="certificate">Certificate Corner Frame</option>
                <option value="legal-rule">Legal Pleading Vertical Rules</option>
              </select>
            </label>
            <label className="block rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs">
              <span className="font-medium text-slate-300">Inset Margin ({borderMargin} pt)</span>
              <input
                type="range"
                min={12}
                max={54}
                value={borderMargin}
                onChange={(e) => setBorderMargin(Number(e.target.value))}
                className="mt-2.5 w-full accent-cyan-400"
              />
            </label>
            <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/60 p-3">
              <label className="flex items-center gap-2 text-xs text-slate-300">
                Color
                <input
                  type="color"
                  value={borderColor}
                  onChange={(e) => setBorderColor(e.target.value)}
                  className="h-8 w-10 cursor-pointer rounded border border-slate-700 bg-slate-950"
                />
              </label>
              <ActionButton
                variant="primary"
                onClick={() => void handleRunBorderFrame()}
                disabled={running || !primaryFile}
              >
                {running ? 'Framing...' : 'Apply Borders'}
              </ActionButton>
            </div>
          </div>
        </div>
      )}

      {/* TOOL 5: PAGE DUPLICATOR & SECTION DIVIDER INSERTER */}
      {activeToolId === 'pageDuplicatorDivider' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/5 p-3.5 text-xs text-slate-300">
            <div className="flex items-center gap-2 font-semibold text-cyan-200">
              <FilePlus2 className="h-4 w-4 text-cyan-400" />
              Page Duplicator &amp; Section Divider Inserter
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              Clone any page N times for printing forms/tickets, or insert a clean titled Section
              Divider page before any chapter.
            </p>
          </div>

          <div className="flex gap-2">
            {(
              [
                ['insert-divider', 'Insert Titled Section Divider'],
                ['duplicate', 'Duplicate Page N Times'],
              ] as const
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                onClick={() => setDupMode(m)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                  dupMode === m
                    ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200'
                    : 'border-slate-700 bg-slate-950 text-slate-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {dupMode === 'duplicate' ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs">
                <span className="font-medium text-slate-300">Page to Clone (1–{totalPages})</span>
                <input
                  type="number"
                  min={1}
                  max={totalPages}
                  value={dupTargetPage}
                  onChange={(e) => setDupTargetPage(Math.max(1, Number(e.target.value) || 1))}
                  className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 font-mono text-xs text-white"
                />
              </label>
              <label className="block rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs">
                <span className="font-medium text-slate-300">Total Copies ({dupRepeatCount}×)</span>
                <input
                  type="range"
                  min={2}
                  max={12}
                  value={dupRepeatCount}
                  onChange={(e) => setDupRepeatCount(Number(e.target.value))}
                  className="mt-2.5 w-full accent-cyan-400"
                />
              </label>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="block rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs">
                <span className="font-medium text-slate-300">Insert Before Page</span>
                <input
                  type="number"
                  min={1}
                  max={totalPages + 1}
                  value={dividerBeforePage}
                  onChange={(e) => setDividerBeforePage(Math.max(1, Number(e.target.value) || 1))}
                  className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 font-mono text-xs text-white"
                />
              </label>
              <label className="block rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs">
                <span className="font-medium text-slate-300">Section Heading</span>
                <input
                  type="text"
                  value={dividerTitle}
                  onChange={(e) => setDividerTitle(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-white"
                />
              </label>
              <label className="block rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs">
                <span className="font-medium text-slate-300">Subtitle</span>
                <input
                  type="text"
                  value={dividerSubtitle}
                  onChange={(e) => setDividerSubtitle(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-white"
                />
              </label>
            </div>
          )}

          <ActionButton
            variant="primary"
            onClick={() => void handleRunDuplicatorDivider()}
            disabled={running || !primaryFile}
            icon={<FilePlus2 className="h-4 w-4" />}
          >
            {running ? 'Building...' : dupMode === 'duplicate' ? 'Duplicate Page' : 'Insert Divider Page'}
          </ActionButton>
        </div>
      )}

      {/* TOOL 6: SAFE PRINT MARGIN SHRINKER */}
      {activeToolId === 'safePrintMarginShrinker' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/5 p-3.5 text-xs text-slate-300">
            <div className="flex items-center gap-2 font-semibold text-cyan-200">
              <Minimize2 className="h-4 w-4 text-cyan-400" />
              Scale-to-Fit Printable Margin Shrinker
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              Centers and shrinks edge-to-edge scans inside a safe white print margin so home and
              office printers never clip borders or page numbers.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
            <label className="min-w-[200px] flex-1 text-xs text-slate-300">
              Safe White Margin Each Edge ({safeMarginPct}% → content scaled to{' '}
              {100 - safeMarginPct * 2}%)
              <input
                type="range"
                min={4}
                max={20}
                value={safeMarginPct}
                onChange={(e) => setSafeMarginPct(Number(e.target.value))}
                className="mt-2 w-full accent-cyan-400"
              />
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-200">
              <input
                type="checkbox"
                checked={safeCutGuide}
                onChange={(e) => setSafeCutGuide(e.target.checked)}
                className="h-4 w-4 rounded border-slate-700 bg-slate-950 accent-cyan-400"
              />
              Hairline content guide
            </label>
            <ActionButton
              variant="primary"
              onClick={() => void handleRunSafeMargin()}
              disabled={running || !primaryFile}
              icon={<Minimize2 className="h-4 w-4" />}
            >
              {running ? 'Scaling...' : 'Apply Safe Print Margin'}
            </ActionButton>
          </div>
        </div>
      )}

      {/* TOOL 7: 6-UP / 9-UP COMPACT HANDOUT GRID */}
      {activeToolId === 'compactHandoutGrid' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-violet-500/25 bg-violet-500/5 p-3.5 text-xs text-slate-300">
            <div className="flex items-center gap-2 font-semibold text-violet-200">
              <Grid3x3 className="h-4 w-4 text-violet-400" />
              6-Up &amp; 9-Up Compact Study Handout Grid
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              Packs 6 or 9 lecture slides / PDF pages onto each crisp vector A4 sheet with subtle
              borders and page numbers to cut paper usage by up to 88%.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
            <div className="flex flex-wrap items-center gap-2">
              {(['6-up', '9-up'] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setHandoutGrid(g)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold uppercase ${
                    handoutGrid === g
                      ? 'border-violet-400/60 bg-violet-500/15 text-violet-200'
                      : 'border-slate-700 bg-slate-950 text-slate-400'
                  }`}
                >
                  {g}
                </button>
              ))}
              <label className="ml-2 flex items-center gap-1.5 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={handoutLandscape}
                  onChange={(e) => setHandoutLandscape(e.target.checked)}
                  className="h-4 w-4 accent-violet-500"
                />
                Landscape A4
              </label>
              <label className="ml-2 flex items-center gap-1.5 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={handoutBorders}
                  onChange={(e) => setHandoutBorders(e.target.checked)}
                  className="h-4 w-4 accent-violet-500"
                />
                Cell borders
              </label>
            </div>
            <ActionButton
              variant="primary"
              onClick={() => void handleRunCompactHandout()}
              disabled={running || !primaryFile}
              icon={<Grid3x3 className="h-4 w-4" />}
            >
              {running ? 'Imposing...' : `Build ${handoutGrid.toUpperCase()} Handout`}
            </ActionButton>
          </div>
        </div>
      )}

      {output && (
        <PrivacyReceiptPanel
          receipt={output.receipt}
          outputFilename={output.filename}
          outputBytes={output.bytes}
          onDownload={() => triggerPdfDownload(output.bytes, output.filename)}
          onChainIntoNextTool={() => void onChainOutput(output.bytes, output.filename)}
          extraNotes={output.notes}
        />
      )}
    </div>
  );
};
