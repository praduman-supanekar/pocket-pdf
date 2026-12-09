import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Columns2,
  Contrast,
  Download,
  FileCode2,
  Gauge,
  Images,
  Scan,
  Upload,
} from 'lucide-react';
import {
  autoDeskewPdfPages,
  convertPdfToMonochromeDithered,
  convertPdfToStandaloneHtml,
} from '../core/browserPdfOps';
import {
  analyzePdfPageBloat,
  buildPhotoContactSheetPdf,
  convertHtmlSnippetToPdf,
  inspectPdf,
  stitchPagesIntoFacingSpreads,
  type ContactSheetPhotoInput,
  type PdfBloatReport,
} from '../core/pdfEngine';
import { createPrivacyReceipt, formatBytes, type PrivacyReceipt } from '../core/privacyProof';
import { createDemoPngInputs, triggerFileDownload, triggerPdfDownload } from '../utils/download';
import { PrivacyReceiptPanel } from './PrivacyReceiptPanel';
import type { ToolsV50PanelProps } from './ToolsV50EditLayoutPanels';
import { ActionButton } from './ui/ActionButton';

interface PdfOutputState {
  bytes: Uint8Array;
  filename: string;
  receipt: PrivacyReceipt;
  notes: string[];
}

const DEFAULT_HTML_SNIPPET = `<h1>PocketPDF Offline Architecture Brief</h1>
<p>This document was rendered locally from raw HTML without any browser print dialog or external server.</p>
<h2>Key Offline Guarantees</h2>
<ul>
  <li>Zero cloud uploads — every byte stays inside local device RAM.</li>
  <li>Deterministic SHA-256 verification receipts on every export.</li>
  <li>Supports headings, bullet lists, callout quotes, and monospace code blocks.</li>
</ul>
<blockquote>Privacy is built into the execution layer, not promised in a policy document.</blockquote>
<pre>const verified = await computeSha256(outputBytes);</pre>`;

export const ToolsV50ConvertScanPanels: React.FC<ToolsV50PanelProps> = ({
  activeToolId,
  primaryFile,
  onChainOutput,
  onRecordReceipt,
  onNotify,
}) => {
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<PdfOutputState | null>(null);

  // Tool 8: Facing Two-Page Spread Stitcher
  const [keepCoverSingle, setKeepCoverSingle] = useState(false);
  const [spreadGutter, setSpreadGutter] = useState(4);

  // Tool 9: HTML Snippet -> Styled PDF
  const [htmlTitle, setHtmlTitle] = useState('Offline HTML Brief');
  const [htmlSource, setHtmlSource] = useState(DEFAULT_HTML_SNIPPET);

  // Tool 10: PDF -> Clean Standalone HTML Webpage
  const [htmlTheme, setHtmlTheme] = useState<'obsidian' | 'light'>('obsidian');
  const [exportedHtml, setExportedHtml] = useState<{ html: string; pageCount: number } | null>(null);

  // Tool 11: Multi-Photo Album & Contact Sheet Grid PDF
  const [albumPhotos, setAlbumPhotos] = useState<ContactSheetPhotoInput[]>([]);
  const [albumGrid, setAlbumGrid] = useState<2 | 3 | 4>(2);
  const [albumTitle, setAlbumTitle] = useState('Field Photo Contact Sheet');
  const photoInputRef = useRef<HTMLInputElement>(null);

  // Tool 12: Page-by-Page Size & Bloat Analyzer
  const [bloatReport, setBloatReport] = useState<PdfBloatReport | null>(null);

  // Tool 13: Monochrome Dithered Ultra-Compact Archival PDF
  const [ditherContrast, setDitherContrast] = useState(1.15);

  // Tool 14: Auto-Deskew Scan Angle Detector & Straightener
  const [manualAngleStr, setManualAngleStr] = useState('');
  const [deskewAngles, setDeskewAngles] = useState<Array<{ pageNumber: number; angleDeg: number }>>([]);

  const baseName = primaryFile ? primaryFile.name.replace(/\.pdf$/i, '') : 'document';

  useEffect(() => {
    setError(null);
    setOutput(null);
    setExportedHtml(null);
    setBloatReport(null);
    setDeskewAngles([]);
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

  // Tool 8 handler
  const handleRunSpreadStitcher = async () => {
    if (!primaryFile) {
      setError('Load a multi-page PDF first.');
      return;
    }
    setRunning(true);
    setError(null);
    const start = performance.now();
    try {
      const res = await stitchPagesIntoFacingSpreads(primaryFile.bytes, {
        keepCoverSingle,
        gutterPt: spreadGutter,
        drawCenterFold: true,
      });
      await commitPdfResult(
        'Facing Two-Page Spread Stitcher',
        [primaryFile.bytes],
        res.bytes,
        `${baseName}-spreads.pdf`,
        start,
        [`Stitched ${res.inputPages} single pages into ${res.spreadCount} facing spread(s)`]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Spread stitching failed.');
    } finally {
      setRunning(false);
    }
  };

  // Tool 9 handler
  const handleRunHtmlToPdf = async () => {
    if (!htmlSource.trim()) {
      setError('Enter HTML content to render.');
      return;
    }
    setRunning(true);
    setError(null);
    const start = performance.now();
    try {
      const res = await convertHtmlSnippetToPdf(htmlSource, { title: htmlTitle });
      await commitPdfResult(
        'HTML Snippet -> Styled PDF',
        [new TextEncoder().encode(htmlSource)],
        res.bytes,
        `${htmlTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'html-doc'}.pdf`,
        start,
        [`Parsed ${res.blockCount} HTML blocks across ${res.pageCount} vector page(s)`],
        0
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'HTML to PDF conversion failed.');
    } finally {
      setRunning(false);
    }
  };

  // Tool 10 handler
  const handleRunPdfToHtml = async () => {
    if (!primaryFile) {
      setError('Load a PDF first.');
      return;
    }
    setRunning(true);
    setError(null);
    try {
      const res = await convertPdfToStandaloneHtml(primaryFile.bytes, baseName, { theme: htmlTheme });
      setExportedHtml(res);
      onNotify('success', 'Standalone HTML ready', `${res.pageCount} page(s) formatted into 1 offline .html`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PDF to HTML export failed.');
    } finally {
      setRunning(false);
    }
  };

  // Tool 11 handlers
  const handlePickPhotos = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const loaded: ContactSheetPhotoInput[] = [];
    for (const f of Array.from(fileList)) {
      const mimeType = f.type === 'image/jpeg' || /\.jpe?g$/i.test(f.name) ? 'image/jpeg' : 'image/png';
      loaded.push({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()), mimeType });
    }
    setAlbumPhotos((prev) => [...prev, ...loaded]);
  };

  const handleLoadDemoPhotos = async () => {
    const demos = await createDemoPngInputs();
    const mapped: ContactSheetPhotoInput[] = [
      ...demos.map((d, i) => ({
        name: d.name ?? `Exhibit-Photo-${i + 1}.png`,
        bytes: d.bytes,
        mimeType: d.mimeType,
      })),
      ...demos.map((d, i) => ({
        name: `Field-Copy-${i + 3}.png`,
        bytes: d.bytes,
        mimeType: d.mimeType,
      })),
    ];
    setAlbumPhotos(mapped);
    onNotify('success', `${mapped.length} demo photos loaded`, 'Ready to generate contact sheet PDF');
  };

  const handleRunPhotoContactSheet = async () => {
    if (albumPhotos.length === 0) {
      setError('Select photos or tap "Load 4 Demo Photos" first.');
      return;
    }
    setRunning(true);
    setError(null);
    const start = performance.now();
    try {
      const res = await buildPhotoContactSheetPdf(albumPhotos, {
        cols: albumGrid,
        rows: albumGrid,
        title: albumTitle,
        showFilenames: true,
      });
      await commitPdfResult(
        'Photo Album Contact Sheet PDF',
        albumPhotos.map((p) => p.bytes),
        res.bytes,
        `contact-sheet-${albumGrid}x${albumGrid}.pdf`,
        start,
        [`Arranged ${res.photoCount} photo(s) into ${res.pageCount} A4 sheet(s)`],
        0
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Contact sheet build failed.');
    } finally {
      setRunning(false);
    }
  };

  // Tool 12 handler
  const handleRunBloatAnalyzer = async () => {
    if (!primaryFile) {
      setError('Load a PDF to inspect per-page size breakdown.');
      return;
    }
    setRunning(true);
    setError(null);
    try {
      const report = await analyzePdfPageBloat(primaryFile.bytes);
      setBloatReport(report);
      onNotify('success', 'Page bloat analysis complete', `Heaviest page: Page ${report.heaviestPage}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bloat analysis failed.');
    } finally {
      setRunning(false);
    }
  };

  // Tool 13 handler
  const handleRunBayerDither = async () => {
    if (!primaryFile) {
      setError('Load a PDF first.');
      return;
    }
    setRunning(true);
    setError(null);
    const start = performance.now();
    try {
      const res = await convertPdfToMonochromeDithered(primaryFile.bytes, {
        contrastBoost: ditherContrast,
      });
      await commitPdfResult(
        'Monochrome Bayer Dithered Archival PDF',
        [primaryFile.bytes],
        res.bytes,
        `${baseName}-dithered-bw.pdf`,
        start,
        [
          `Halftoned ${res.pageCount} page(s) via 4x4 Bayer matrix`,
          `Average black ink density: ${res.avgBlackPercent}%`,
        ]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Monochrome dithering failed.');
    } finally {
      setRunning(false);
    }
  };

  // Tool 14 handler
  const handleRunAutoDeskew = async () => {
    if (!primaryFile) {
      setError('Load a scanned PDF first.');
      return;
    }
    setRunning(true);
    setError(null);
    const start = performance.now();
    try {
      const manualNum = manualAngleStr.trim() === '' ? null : Number(manualAngleStr);
      const res = await autoDeskewPdfPages(primaryFile.bytes, {
        manualOverrideDeg: Number.isFinite(manualNum) ? manualNum : null,
      });
      setDeskewAngles(res.detectedAngles);
      await commitPdfResult(
        'Auto-Deskew Scan Straightener',
        [primaryFile.bytes],
        res.bytes,
        `${baseName}-deskewed.pdf`,
        start,
        [
          `Deskewed ${res.pageCount} page(s)`,
          `Angles: ${res.detectedAngles.map((a) => `P${a.pageNumber}: ${a.angleDeg}°`).join(', ')}`,
        ]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Auto-deskew failed.');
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

      {/* TOOL 8: FACING TWO-PAGE SPREAD STITCHER */}
      {activeToolId === 'facingSpreadStitcher' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/5 p-3.5 text-xs text-slate-300">
            <div className="flex items-center gap-2 font-semibold text-cyan-200">
              <Columns2 className="h-4 w-4 text-cyan-400" />
              Facing Two-Page Spread Stitcher
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              Joins consecutive single pages (1+2, 3+4 or cover 1 then 2+3) into wide magazine or
              book facing spreads with optional center-fold gutter.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-200">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={keepCoverSingle}
                  onChange={(e) => setKeepCoverSingle(e.target.checked)}
                  className="h-4 w-4 accent-cyan-400"
                />
                Keep Page 1 as standalone cover
              </label>
              <label className="flex items-center gap-2">
                Spine gutter (pt):
                <input
                  type="number"
                  min={0}
                  max={48}
                  value={spreadGutter}
                  onChange={(e) => setSpreadGutter(Math.max(0, Number(e.target.value) || 0))}
                  className="w-16 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs text-white"
                />
              </label>
            </div>
            <ActionButton
              variant="primary"
              onClick={() => void handleRunSpreadStitcher()}
              disabled={running || !primaryFile}
              icon={<Columns2 className="h-4 w-4" />}
            >
              {running ? 'Stitching...' : 'Stitch Facing Spreads'}
            </ActionButton>
          </div>
        </div>
      )}

      {/* TOOL 9: HTML / RICH TEXT SNIPPET -> STYLED PDF */}
      {activeToolId === 'htmlSnippetToPdf' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-violet-500/25 bg-violet-500/5 p-3.5 text-xs text-slate-300">
            <div className="flex items-center gap-2 font-semibold text-violet-200">
              <FileCode2 className="h-4 w-4 text-violet-400" />
              HTML / Rich Text Snippet → Styled Vector PDF
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              Parses HTML headings, lists, blockquotes, and code snippets strictly offline (scripts
              stripped) and generates a crisp multi-page vector PDF.
            </p>
          </div>

          <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
            <label className="block text-xs">
              <span className="font-medium text-slate-300">Document Title</span>
              <input
                type="text"
                value={htmlTitle}
                onChange={(e) => setHtmlTitle(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
            </label>
            <label className="block text-xs">
              <span className="font-medium text-slate-300">HTML Markup</span>
              <textarea
                rows={7}
                value={htmlSource}
                onChange={(e) => setHtmlSource(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100"
              />
            </label>
            <ActionButton
              variant="primary"
              onClick={() => void handleRunHtmlToPdf()}
              disabled={running}
              icon={<FileCode2 className="h-4 w-4" />}
            >
              {running ? 'Rendering PDF...' : 'Render HTML → Vector PDF'}
            </ActionButton>
          </div>
        </div>
      )}

      {/* TOOL 10: PDF -> CLEAN STANDALONE HTML WEBPAGE */}
      {activeToolId === 'pdfToStandaloneHtml' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/5 p-3.5 text-xs text-slate-300">
            <div className="flex items-center gap-2 font-semibold text-cyan-200">
              <FileCode2 className="h-4 w-4 text-cyan-400" />
              PDF → Clean Standalone HTML Webpage Exporter
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              Extracts structured headings and paragraphs into a responsive single-file{' '}
              <code className="font-mono text-cyan-200">.html</code> document with clickable page
              anchor navigation.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
            <div className="flex gap-2">
              {(['obsidian', 'light'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setHtmlTheme(t)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium capitalize ${
                    htmlTheme === t
                      ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200'
                      : 'border-slate-700 bg-slate-950 text-slate-400'
                  }`}
                >
                  {t} Theme
                </button>
              ))}
            </div>
            <ActionButton
              variant="primary"
              onClick={() => void handleRunPdfToHtml()}
              disabled={running || !primaryFile}
              icon={<FileCode2 className="h-4 w-4" />}
            >
              {running ? 'Building HTML...' : 'Export Standalone .HTML'}
            </ActionButton>
          </div>

          {exportedHtml && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs">
              <span className="text-emerald-200">
                Standalone HTML built ({exportedHtml.pageCount} page(s) ·{' '}
                {formatBytes(new TextEncoder().encode(exportedHtml.html).byteLength)})
              </span>
              <ActionButton
                variant="primary"
                size="sm"
                icon={<Download className="h-3.5 w-3.5" />}
                onClick={() =>
                  triggerFileDownload(
                    new TextEncoder().encode(exportedHtml.html),
                    `${baseName}.html`,
                    'text/html;charset=utf-8'
                  )
                }
              >
                Download {baseName}.html
              </ActionButton>
            </div>
          )}
        </div>
      )}

      {/* TOOL 11: MULTI-PHOTO ALBUM & CONTACT SHEET GRID PDF */}
      {activeToolId === 'photoContactSheetPdf' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/5 p-3.5 text-xs text-slate-300">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-cyan-200">
                <Images className="h-4 w-4 text-cyan-400" />
                Multi-Photo Album &amp; Contact Sheet Grid PDF
              </div>
              <div className="flex gap-2">
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/png,image/jpeg"
                  multiple
                  className="hidden"
                  onChange={(e) => void handlePickPhotos(e.target.files)}
                />
                <ActionButton
                  variant="secondary"
                  size="sm"
                  icon={<Upload className="h-3.5 w-3.5" />}
                  onClick={() => photoInputRef.current?.click()}
                >
                  Add Photos
                </ActionButton>
                <ActionButton
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleLoadDemoPhotos()}
                >
                  Load 4 Demo Photos
                </ActionButton>
              </div>
            </div>
            <p className="mt-1.5 text-[11px] text-slate-400">
              {albumPhotos.length > 0
                ? `${albumPhotos.length} photo(s) queued for A4 contact sheet grid.`
                : 'Arrange PNG/JPEG photos into clean 2×2, 3×3, or 4×4 framed A4 sheets with filename captions.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
            <input
              type="text"
              value={albumTitle}
              onChange={(e) => setAlbumTitle(e.target.value)}
              className="min-w-[180px] flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white"
            />
            <div className="flex gap-1.5">
              {([2, 3, 4] as const).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setAlbumGrid(n)}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-mono ${
                    albumGrid === n
                      ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200'
                      : 'border-slate-700 bg-slate-950 text-slate-400'
                  }`}
                >
                  {n}×{n}
                </button>
              ))}
            </div>
            <ActionButton
              variant="primary"
              onClick={() => void handleRunPhotoContactSheet()}
              disabled={running || albumPhotos.length === 0}
              icon={<Images className="h-4 w-4" />}
            >
              {running ? 'Building Album...' : 'Generate Contact Sheet'}
            </ActionButton>
          </div>
        </div>
      )}

      {/* TOOL 12: PAGE-BY-PAGE SIZE & BLOAT ANALYZER */}
      {activeToolId === 'pageSizeBloatAnalyzer' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3.5 text-xs text-slate-300">
            <div className="flex items-center gap-2 font-semibold text-emerald-200">
              <Gauge className="h-4 w-4 text-emerald-400" />
              Page-by-Page Size &amp; Content Stream Bloat Analyzer
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              Pinpoints which exact pages carry heavy embedded raster images or verbose content
              streams so you know where file size bloat originates.
            </p>
          </div>

          <ActionButton
            variant="primary"
            onClick={() => void handleRunBloatAnalyzer()}
            disabled={running || !primaryFile}
            icon={<Gauge className="h-4 w-4" />}
          >
            {running ? 'Analyzing Streams...' : 'Analyze Per-Page Bloat'}
          </ActionButton>

          {bloatReport && (
            <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/75 p-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-white">
                  Total File: {formatBytes(bloatReport.fileBytes)} · Heaviest: Page{' '}
                  {bloatReport.heaviestPage}
                </span>
                <span className="text-[11px] text-cyan-300">{bloatReport.recommendation}</span>
              </div>
              <div className="space-y-2">
                {bloatReport.pages.map((p) => (
                  <div key={p.pageNumber} className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-mono text-slate-200">
                        Page {p.pageNumber} ({p.imageCount} img · {p.fontCount} fonts)
                      </span>
                      <span className="font-mono text-cyan-300">
                        {formatBytes(p.totalEstimatedBytes)} ({p.sharePercent}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className="h-full bg-gradient-to-r from-cyan-400 to-violet-400"
                        style={{ width: `${Math.min(100, Math.max(2, p.sharePercent))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TOOL 13: MONOCHROME BAYER DITHERING ARCHIVAL PDF */}
      {activeToolId === 'monochromeDitherArchiver' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/5 p-3.5 text-xs text-slate-300">
            <div className="flex items-center gap-2 font-semibold text-cyan-200">
              <Contrast className="h-4 w-4 text-cyan-400" />
              Monochrome Halftone / Bayer Dithered Archival PDF
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              Applies 4×4 Bayer ordered halftoning so photos and shaded forms stay legible in crisp
              1-bit black &amp; white for ultra-compact monochrome printing.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
            <label className="min-w-[200px] flex-1 text-xs text-slate-300">
              Halftone Contrast Boost ({ditherContrast.toFixed(2)}×)
              <input
                type="range"
                min={0.85}
                max={1.55}
                step={0.05}
                value={ditherContrast}
                onChange={(e) => setDitherContrast(Number(e.target.value))}
                className="mt-2 w-full accent-cyan-400"
              />
            </label>
            <ActionButton
              variant="primary"
              onClick={() => void handleRunBayerDither()}
              disabled={running || !primaryFile}
              icon={<Contrast className="h-4 w-4" />}
            >
              {running ? 'Halftoning...' : 'Convert to Dithered B&W'}
            </ActionButton>
          </div>
        </div>
      )}

      {/* TOOL 14: AUTO-DESKEW SCAN STRAIGHTENER */}
      {activeToolId === 'autoDeskewStraightener' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-violet-500/25 bg-violet-500/5 p-3.5 text-xs text-slate-300">
            <div className="flex items-center gap-2 font-semibold text-violet-200">
              <Scan className="h-4 w-4 text-violet-400" />
              Scanned Page Auto-Deskew Angle Detector &amp; Straightener
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              Sweeps horizontal text-row projection variance across -8° to +8° locally to detect
              crooked scans and straighten every page automatically.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
            <label className="flex items-center gap-2 text-xs text-slate-300">
              Optional Manual Angle Override (°):
              <input
                type="number"
                step={0.5}
                min={-15}
                max={15}
                placeholder="Auto"
                value={manualAngleStr}
                onChange={(e) => setManualAngleStr(e.target.value)}
                className="w-24 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-xs text-white"
              />
            </label>
            <ActionButton
              variant="primary"
              onClick={() => void handleRunAutoDeskew()}
              disabled={running || !primaryFile}
              icon={<Scan className="h-4 w-4" />}
            >
              {running ? 'Deskewing...' : 'Auto-Detect & Straighten'}
            </ActionButton>
          </div>

          {deskewAngles.length > 0 && (
            <div className="flex flex-wrap gap-2 rounded-xl border border-slate-800 bg-slate-950/75 p-3 text-xs">
              {deskewAngles.map((a) => (
                <span
                  key={a.pageNumber}
                  className="rounded-md border border-violet-500/30 bg-violet-500/10 px-2.5 py-1 font-mono text-[11px] text-violet-200"
                >
                  P{a.pageNumber}: {a.angleDeg > 0 ? `+${a.angleDeg}°` : `${a.angleDeg}°`}
                </span>
              ))}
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
          onChainIntoNextTool={() => void onChainOutput(output.bytes, output.filename)}
          extraNotes={output.notes}
        />
      )}
    </div>
  );
};
