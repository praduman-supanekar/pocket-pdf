import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eraser,
  FileArchive,
  FolderEdit,
  Layers,
  Link2,
  Scan,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import {
  autoLinkUrlsInPdf,
  dewarpImageFileToPdf,
  downsamplePdfByDpi,
  runSmartBatchRenamePdfsToZip,
  type NormalizedQuad,
} from '../core/browserPdfOps';
import {
  convertPdfToArchivalPdfA2b,
  createDemoLayeredPdf,
  generateGstInvoicePdf,
  inspectPdf,
  inspectPdfLayers,
  scrubStandardWatermarksFromPdf,
  updateOrFlattenPdfLayers,
  type DetectedLinkRegion,
  type PdfAConversionReport,
  type PdfLayersInspection,
  type SmartRenamedEntry,
} from '../core/pdfEngine';
import { createPrivacyReceipt, formatBytes, type PrivacyReceipt } from '../core/privacyProof';
import type { LoadedPdfFile, SessionReceiptEntry, ToastTone } from '../types/session';
import { triggerFileDownload, triggerPdfDownload } from '../utils/download';
import { PrivacyReceiptPanel } from './PrivacyReceiptPanel';
import type { ToolId } from './toolRegistry';
import { ActionButton } from './ui/ActionButton';

interface ToolsV41OpsPanelsProps {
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

export const ToolsV41OpsPanels: React.FC<ToolsV41OpsPanelsProps> = ({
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

  // Tool 18: PDF Layers (/OCG) Lab
  const [layersInfo, setLayersInfo] = useState<PdfLayersInspection | null>(null);
  const [layerToggles, setLayerToggles] = useState<Record<string, boolean>>({});

  // Tool 19: 4-Corner Perspective Dewarp
  const [dewarpFile, setDewarpFile] = useState<{ name: string; blob: Blob; previewUrl: string } | null>(null);
  const [dewarpResultUrl, setDewarpResultUrl] = useState<string | null>(null);
  const [enhanceScan, setEnhanceScan] = useState(true);
  const [quad, setQuad] = useState<NormalizedQuad>({
    topLeft: { x: 0.12, y: 0.1 },
    topRight: { x: 0.86, y: 0.14 },
    bottomRight: { x: 0.94, y: 0.9 },
    bottomLeft: { x: 0.06, y: 0.86 },
  });

  // Tool 20: Selective DPI Downsampler
  const [targetDpi, setTargetDpi] = useState<72 | 96 | 120 | 150>(96);
  const [dpiGrayscale, setDpiGrayscale] = useState(false);
  const [dpiQuality, setDpiQuality] = useState(0.72);

  // Tool 21: PDF/A-2b Archival Converter
  const [pdfaTitle, setPdfaTitle] = useState('');
  const [pdfaAuthor, setPdfaAuthor] = useState('');
  const [pdfaLang, setPdfaLang] = useState('en-IN');
  const [pdfaReport, setPdfaReport] = useState<PdfAConversionReport | null>(null);

  // Tool 22: Smart Batch Renamer & CSV Indexer
  const [renamePattern, setRenamePattern] = useState('{ref}_{date}_{slug}');
  const [renameEntries, setRenameEntries] = useState<SmartRenamedEntry[]>([]);
  const [renameZip, setRenameZip] = useState<{ bytes: Uint8Array; filename: string; csvIndex: string } | null>(null);

  // Tool 23: Watermark & Overlay Scrubber
  const [scrubStamps, setScrubStamps] = useState(true);
  const [scrubXObjects, setScrubXObjects] = useState(true);

  // Tool 24: Auto-Hyperlink Detector
  const [drawUnderline, setDrawUnderline] = useState(true);
  const [detectedLinks, setDetectedLinks] = useState<DetectedLinkRegion[]>([]);

  const baseName = primaryFile ? primaryFile.name.replace(/\.pdf$/i, '') : 'document';

  useEffect(() => {
    setError(null);
    setOutput(null);
    setPdfaReport(null);
    setDetectedLinks([]);
    if (activeToolId === 'pdfLayersLab' && primaryFile) {
      inspectPdfLayers(primaryFile.bytes)
        .then((info) => {
          setLayersInfo(info);
          const init: Record<string, boolean> = {};
          info.layers.forEach((l) => {
            init[l.refTag] = l.visibleByDefault;
          });
          setLayerToggles(init);
        })
        .catch(() => setLayersInfo(null));
    } else if (activeToolId === 'pdfaArchivalConverter' && primaryFile) {
      setPdfaTitle(primaryFile.inspection.metadata.title || primaryFile.name.replace(/\.pdf$/i, ''));
      setPdfaAuthor(primaryFile.inspection.metadata.author || 'PocketPDF Offline Archiver');
    }
  }, [activeToolId, primaryFile]);

  const commitPdfResult = async (
    operation: string,
    inputBytes: Uint8Array,
    resultBytes: Uint8Array,
    filename: string,
    startTime: number,
    notes: string[],
    inputPages = primaryFile?.inspection.pageCount ?? 0
  ) => {
    const outInfo = await inspectPdf(resultBytes);
    const receipt = await createPrivacyReceipt({
      operation,
      inputBuffers: [inputBytes],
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
    onNotify('success', `${operation} Complete`, `${filename} processed 100% locally.`);
  };

  /* ---- Tool 18: PDF Layers (/OCG) ---- */
  const handleLoadDemoLayeredPdf = async () => {
    setRunning(true);
    setError(null);
    try {
      const bytes = await createDemoLayeredPdf();
      await onLoadCustomDemoPdfs([{ name: 'demo-cad-layers-ocg.pdf', bytes, isDemo: true }]);
      onNotify('info', 'Demo Layered PDF Loaded', '3 ISO /OCG layers ready for inspection and flattening.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate layered demo PDF.');
    } finally {
      setRunning(false);
    }
  };

  const handleApplyLayers = async (flattenAll: boolean) => {
    if (!primaryFile) {
      setError('Load a PDF or tap "Load Demo 3-Layer PDF" first.');
      return;
    }
    setRunning(true);
    setError(null);
    setOutput(null);
    const t0 = performance.now();
    try {
      const res = await updateOrFlattenPdfLayers(primaryFile.bytes, {
        flattenAll,
        visibilityMap: layerToggles,
      });
      await commitPdfResult(
        flattenAll ? 'Flatten PDF /OCG Layers' : 'Update PDF Layer Defaults',
        primaryFile.bytes,
        res.bytes,
        flattenAll ? `${baseName}_layers_flattened.pdf` : `${baseName}_layers_updated.pdf`,
        t0,
        [res.actionSummary, `Remaining /OCG layers: ${res.remainingLayers}`]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process PDF layers.');
    } finally {
      setRunning(false);
    }
  };

  /* ---- Tool 19: Perspective Camera Dewarp ---- */
  const handleCreateSkewedDemoPhoto = async () => {
    const c = document.createElement('canvas');
    c.width = 640;
    c.height = 820;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    // Dark desk background
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, c.width, c.height);

    // Draw skewed white paper quadrilateral matching default quad
    ctx.beginPath();
    ctx.moveTo(0.12 * 640, 0.1 * 820);
    ctx.lineTo(0.86 * 640, 0.14 * 820);
    ctx.lineTo(0.94 * 640, 0.9 * 820);
    ctx.lineTo(0.06 * 640, 0.86 * 820);
    ctx.closePath();
    ctx.fillStyle = '#f8fafc';
    ctx.fill();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('SKEWED FIELD RECEIPT', 145, 220);
    ctx.font = '18px monospace';
    ctx.fillStyle = '#334155';
    ctx.fillText('REF: INV-2026-9914', 135, 280);
    ctx.fillText('DATE: 2026-12-09', 135, 320);
    ctx.fillText('TOTAL: Rs. 14,500.00', 135, 360);
    ctx.fillText('Rectify with 4-Corner Dewarp', 120, 440);

    const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/jpeg', 0.9));
    if (!blob) return;
    setDewarpFile({
      name: 'demo-skewed-camera-scan.jpg',
      blob,
      previewUrl: c.toDataURL('image/jpeg', 0.85),
    });
    setDewarpResultUrl(null);
    setError(null);
  };

  const handlePickDewarpPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setDewarpFile({ name: f.name, blob: f, previewUrl: URL.createObjectURL(f) });
    setDewarpResultUrl(null);
    setError(null);
    e.target.value = '';
  };

  const handleRunDewarp = async () => {
    if (!dewarpFile) {
      setError('Upload a skewed document photo or tap "Generate Skewed Demo Photo".');
      return;
    }
    setRunning(true);
    setError(null);
    setOutput(null);
    const t0 = performance.now();
    try {
      const res = await dewarpImageFileToPdf(dewarpFile.blob, quad, {
        enhanceScanContrast: enhanceScan,
      });
      setDewarpResultUrl(res.previewDataUrl);
      const inputBuf = new Uint8Array(await dewarpFile.blob.arrayBuffer());
      await commitPdfResult(
        '4-Corner Perspective Camera Dewarp',
        inputBuf,
        res.bytes,
        `${dewarpFile.name.replace(/\.[^.]+$/, '')}_dewarped.pdf`,
        t0,
        [
          `Rectified output: ${res.outWidth}×${res.outHeight} px wrapped to A4 PDF`,
          `Scan Contrast Stretch: ${enhanceScan ? 'Enabled' : 'Off'}`,
        ],
        0
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to dewarp document photo.');
    } finally {
      setRunning(false);
    }
  };

  /* ---- Tool 20: Selective DPI Downsampler ---- */
  const handleRunDpiDownsample = async () => {
    if (!primaryFile) {
      setError('Load a PDF document first.');
      return;
    }
    setRunning(true);
    setError(null);
    setOutput(null);
    const t0 = performance.now();
    try {
      const res = await downsamplePdfByDpi(primaryFile.bytes, {
        targetDpi,
        grayscale: dpiGrayscale,
        quality: dpiQuality,
      });
      await commitPdfResult(
        `Selective ${targetDpi} DPI Downsampler`,
        primaryFile.bytes,
        res.bytes,
        `${baseName}_${targetDpi}dpi${dpiGrayscale ? '_gray' : ''}.pdf`,
        t0,
        [
          `Before: ${formatBytes(res.beforeBytes)} → After: ${formatBytes(res.afterBytes)} (${res.savingsPercent}% change)`,
          `Target DPI: ${res.targetDpi} · Color Space: ${dpiGrayscale ? 'Grayscale' : 'RGB'} · JPEG Q: ${Math.round(dpiQuality * 100)}%`,
        ]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to downsample PDF DPI.');
    } finally {
      setRunning(false);
    }
  };

  /* ---- Tool 21: PDF/A-2b Archival Converter ---- */
  const handleRunPdfA2b = async () => {
    if (!primaryFile) {
      setError('Load a PDF document first.');
      return;
    }
    setRunning(true);
    setError(null);
    setOutput(null);
    const t0 = performance.now();
    try {
      const res = await convertPdfToArchivalPdfA2b(primaryFile.bytes, {
        title: pdfaTitle,
        author: pdfaAuthor,
        languageTag: pdfaLang,
      });
      setPdfaReport(res);
      await commitPdfResult(
        'ISO PDF/A-2b Archival Conversion',
        primaryFile.bytes,
        res.bytes,
        `${baseName}_pdfa2b.pdf`,
        t0,
        [
          ...res.appliedStandards,
          res.strippedThreats.length > 0
            ? `Sanitized threats: ${res.strippedThreats.join(', ')}`
            : 'No prohibited JavaScript/OpenAction triggers found',
        ]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to convert PDF to PDF/A-2b.');
    } finally {
      setRunning(false);
    }
  };

  /* ---- Tool 22: Smart Batch Renamer & CSV Indexer ---- */
  const handleLoadDemoBatchInvoices = async () => {
    setRunning(true);
    setError(null);
    try {
      const inv1 = await generateGstInvoicePdf({
        invoiceNumber: 'INV-2026-101',
        invoiceDate: '2026-11-18',
        sellerName: 'Sahyadri Systems',
        sellerGstin: '27AABCS1429B1ZB',
        sellerAddress: 'Pune',
        buyerName: 'Alpha Traders',
        buyerAddress: 'Mumbai',
        items: [{ description: 'Consulting', qty: 1, unitPrice: 10000, gstRatePercent: 18 }],
      });
      const inv2 = await generateGstInvoicePdf({
        invoiceNumber: 'INV-2026-205',
        invoiceDate: '2026-12-02',
        sellerName: 'Deccan Logistics',
        sellerGstin: '27AADCD8821M1Z4',
        sellerAddress: 'Nashik',
        buyerName: 'Beta Retail',
        buyerAddress: 'Nagpur',
        items: [{ description: 'Freight Audit', qty: 2, unitPrice: 6500, gstRatePercent: 18 }],
      });
      await onLoadCustomDemoPdfs([
        { name: 'scan_001.pdf', bytes: inv1.bytes, isDemo: true },
        { name: 'scan_002.pdf', bytes: inv2.bytes, isDemo: true },
      ]);
      onNotify('info', '2 Demo Invoices Loaded', 'Run Smart Batch Renamer to auto-extract INV numbers, dates, and GSTINs.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to build demo invoices.');
    } finally {
      setRunning(false);
    }
  };

  const handleRunSmartBatchRename = async () => {
    if (files.length === 0) {
      setError('Load one or more PDFs (or tap "Load 2 Demo Invoice PDFs").');
      return;
    }
    setRunning(true);
    setError(null);
    setRenameZip(null);
    const t0 = performance.now();
    try {
      const res = await runSmartBatchRenamePdfsToZip(
        files.map((f) => ({
          name: f.name,
          bytes: f.bytes,
          pageCount: f.inspection.pageCount,
          titleMeta: f.inspection.metadata.title,
        })),
        renamePattern
      );
      setRenameEntries(res.entries);
      const filename = `pocketpdf_smart_renamed_${res.entries.length}files.zip`;
      setRenameZip({ bytes: res.zipBytes, filename, csvIndex: res.csvIndex });
      const receipt = await createPrivacyReceipt({
        operation: 'Smart Content Batch Rename + CSV Index',
        inputBuffers: files.map((f) => f.bytes),
        outputBuffer: res.zipBytes,
        inputPageCount: files.reduce((s, f) => s + f.inspection.pageCount, 0),
        outputPageCount: files.reduce((s, f) => s + f.inspection.pageCount, 0),
        durationMs: performance.now() - t0,
      });
      onRecordReceipt({
        id: `receipt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        filename,
        bytes: res.zipBytes,
        receipt,
        extraNotes: [
          `Pattern: ${renamePattern}`,
          `Renamed ${res.entries.length} PDF(s) + included index.csv & rename-manifest.json`,
        ],
      });
      onNotify('success', 'Smart Batch Rename Ready', `${res.entries.length} file(s) packaged into ZIP with CSV index.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Smart Batch Rename failed.');
    } finally {
      setRunning(false);
    }
  };

  /* ---- Tool 23: Watermark & Overlay Scrubber ---- */
  const handleRunWatermarkScrub = async () => {
    if (!primaryFile) {
      setError('Load a PDF document first.');
      return;
    }
    setRunning(true);
    setError(null);
    setOutput(null);
    const t0 = performance.now();
    try {
      const res = await scrubStandardWatermarksFromPdf(primaryFile.bytes, {
        removeStampAnnots: scrubStamps,
        removeNamedWatermarkXObjects: scrubXObjects,
      });
      await commitPdfResult(
        'Standard Watermark & Overlay Scrubber',
        primaryFile.bytes,
        res.bytes,
        `${baseName}_scrubbed.pdf`,
        t0,
        [
          `Removed /Watermark annotations: ${res.removedWatermarkAnnots} · /Stamp annotations: ${res.removedStampAnnots}`,
          `Removed named watermark /XObjects: ${res.removedWatermarkXObjects} · Pages touched: ${res.pagesCleaned}`,
        ]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to scrub watermark overlays.');
    } finally {
      setRunning(false);
    }
  };

  /* ---- Tool 24: Auto-Hyperlink Detector ---- */
  const handleRunAutoHyperlinks = async () => {
    if (!primaryFile) {
      setError('Load a PDF document first.');
      return;
    }
    setRunning(true);
    setError(null);
    setOutput(null);
    setDetectedLinks([]);
    const t0 = performance.now();
    try {
      const res = await autoLinkUrlsInPdf(primaryFile.bytes, {
        drawUnderlineBorder: drawUnderline,
      });
      setDetectedLinks(res.detected);
      await commitPdfResult(
        'Auto-Hyperlink Detector (/URI)',
        primaryFile.bytes,
        res.bytes,
        `${baseName}_hyperlinked.pdf`,
        t0,
        [
          `Embedded ${res.linksAdded} clickable ISO /URI Link annotation(s)`,
          `Subtle blue underline: ${drawUnderline ? 'Enabled' : 'Invisible hit-box only'}`,
        ]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No URLs or emails could be linked in this PDF.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* TOOL 18: PDF LAYERS (/OCG) LAB */}
      {activeToolId === 'pdfLayersLab' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/60 p-3">
            <p className="text-xs text-slate-300">
              Inspect ISO 32000 <code className="text-cyan-300">/OCProperties</code> Optional Content Groups (CAD blueprints, notes, overlays).
            </p>
            <button
              type="button"
              onClick={handleLoadDemoLayeredPdf}
              className="inline-flex items-center gap-1.5 rounded-lg border border-violet-400/50 bg-violet-500/15 px-3 py-1.5 text-xs font-semibold text-violet-200 hover:bg-violet-500/25"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Load Demo 3-Layer PDF
            </button>
          </div>

          {layersInfo && (
            <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/40 p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-200">
                  Detected Layers: {layersInfo.layers.length}
                </span>
                <span className="font-mono text-[11px] text-slate-400">
                  BaseState: {layersInfo.baseState}
                </span>
              </div>
              {layersInfo.layers.length === 0 ? (
                <p className="text-xs text-slate-400">
                  Current PDF has no <code>/OCG</code> layers. Tap &ldquo;Load Demo 3-Layer PDF&rdquo; above to test live toggling &amp; flattening.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {layersInfo.layers.map((layer) => (
                    <label
                      key={layer.refTag}
                      className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs text-slate-200"
                    >
                      <span>
                        <span className="font-medium">{layer.name}</span>{' '}
                        <span className="font-mono text-[10px] text-slate-500">({layer.refTag})</span>
                      </span>
                      <span className="flex items-center gap-2">
                        <span className={layerToggles[layer.refTag] ? 'text-emerald-400' : 'text-amber-400'}>
                          {layerToggles[layer.refTag] ? 'ON' : 'OFF'}
                        </span>
                        <input
                          type="checkbox"
                          checked={Boolean(layerToggles[layer.refTag])}
                          onChange={(e) =>
                            setLayerToggles((prev) => ({ ...prev, [layer.refTag]: e.target.checked }))
                          }
                          className="accent-cyan-400"
                        />
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <ActionButton
              onClick={() => handleApplyLayers(false)}
              loading={running}
              disabled={!layersInfo?.hasOcProperties}
              icon={<Layers className="h-4 w-4" />}
            >
              Save Layer Visibility Defaults
            </ActionButton>
            <button
              type="button"
              disabled={running || !layersInfo?.hasOcProperties}
              onClick={() => handleApplyLayers(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500/15 px-4 py-2.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 disabled:opacity-40"
            >
              <Layers className="h-4 w-4" />
              Flatten &amp; Strip /OCProperties
            </button>
          </div>
        </div>
      )}

      {/* TOOL 19: 4-CORNER PERSPECTIVE DEWARP */}
      {activeToolId === 'perspectiveDewarp' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-cyan-500/50 bg-cyan-500/15 px-3 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25">
              <Scan className="h-4 w-4" />
              Upload Camera Photo (JPG / PNG / WebP)
              <input type="file" accept="image/*" onChange={handlePickDewarpPhoto} className="hidden" />
            </label>
            <button
              type="button"
              onClick={handleCreateSkewedDemoPhoto}
              className="inline-flex items-center gap-1.5 rounded-lg border border-violet-400/40 bg-violet-500/15 px-3 py-2 text-xs font-semibold text-violet-200 hover:bg-violet-500/25"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Generate Skewed Demo Photo
            </button>
          </div>

          {dewarpFile && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-300">Source Photo + 4-Corner Crop Quad</p>
                <div className="relative overflow-hidden rounded-xl border border-slate-700 bg-slate-950">
                  <img src={dewarpFile.previewUrl} alt="Skewed source" className="block w-full" />
                  <svg
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    className="pointer-events-none absolute inset-0 h-full w-full"
                  >
                    <polygon
                      points={`${quad.topLeft.x * 100},${quad.topLeft.y * 100} ${quad.topRight.x * 100},${quad.topRight.y * 100} ${quad.bottomRight.x * 100},${quad.bottomRight.y * 100} ${quad.bottomLeft.x * 100},${quad.bottomLeft.y * 100}`}
                      fill="rgba(34,211,238,0.14)"
                      stroke="#22d3ee"
                      strokeWidth="0.9"
                    />
                  </svg>
                </div>
              </div>

              <div className="space-y-3">
                <p className="text-xs font-medium text-slate-300">Fine-Tune 4 Corner Coordinates (%)</p>
                {(
                  [
                    ['topLeft', 'Top-Left'],
                    ['topRight', 'Top-Right'],
                    ['bottomRight', 'Bottom-Right'],
                    ['bottomLeft', 'Bottom-Left'],
                  ] as const
                ).map(([key, label]) => (
                  <div key={key} className="grid grid-cols-2 gap-2 rounded-lg border border-slate-800 bg-slate-950/60 p-2">
                    <label className="text-[11px] text-slate-300">
                      {label} X: {Math.round(quad[key].x * 100)}%
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round(quad[key].x * 100)}
                        onChange={(e) =>
                          setQuad((prev) => ({
                            ...prev,
                            [key]: { ...prev[key], x: Number(e.target.value) / 100 },
                          }))
                        }
                        className="mt-1 w-full accent-cyan-400"
                      />
                    </label>
                    <label className="text-[11px] text-slate-300">
                      {label} Y: {Math.round(quad[key].y * 100)}%
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round(quad[key].y * 100)}
                        onChange={(e) =>
                          setQuad((prev) => ({
                            ...prev,
                            [key]: { ...prev[key], y: Number(e.target.value) / 100 },
                          }))
                        }
                        className="mt-1 w-full accent-violet-400"
                      />
                    </label>
                  </div>
                ))}

                <label className="flex items-center gap-2 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={enhanceScan}
                    onChange={(e) => setEnhanceScan(e.target.checked)}
                    className="accent-cyan-400"
                  />
                  Auto Scan Contrast Stretch (whiten paper background)
                </label>

                {dewarpResultUrl && (
                  <div className="rounded-xl border border-emerald-500/40 bg-slate-950 p-2">
                    <p className="mb-1 text-[11px] font-medium text-emerald-300">Rectified Upright Preview</p>
                    <img src={dewarpResultUrl} alt="Dewarped result" className="max-h-56 w-full rounded object-contain" />
                  </div>
                )}
              </div>
            </div>
          )}

          <ActionButton onClick={handleRunDewarp} loading={running} icon={<Scan className="h-4 w-4" />}>
            Rectify 4-Corner Perspective &amp; Export A4 PDF
          </ActionButton>
        </div>
      )}

      {/* TOOL 20: SELECTIVE IMAGE DPI DOWNSAMPLER */}
      {activeToolId === 'selectiveDpiDownsampler' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {([72, 96, 120, 150] as const).map((dpi) => (
              <button
                key={dpi}
                type="button"
                onClick={() => setTargetDpi(dpi)}
                className={`rounded-lg border px-3 py-2.5 text-center text-xs font-semibold ${
                  targetDpi === dpi
                    ? 'border-cyan-400/70 bg-cyan-500/15 text-cyan-200'
                    : 'border-slate-700 bg-slate-900/70 text-slate-300'
                }`}
              >
                {dpi} DPI
                <span className="mt-0.5 block text-[10px] font-normal text-slate-400">
                  {dpi === 72 ? 'Ultra Compact' : dpi === 96 ? 'Web / Portal' : dpi === 120 ? 'Balanced' : 'Crisp Archive'}
                </span>
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-300">
              JPEG Recompression Quality: <span className="font-mono text-cyan-300">{Math.round(dpiQuality * 100)}%</span>
              <input
                type="range"
                min={40}
                max={92}
                value={Math.round(dpiQuality * 100)}
                onChange={(e) => setDpiQuality(Number(e.target.value) / 100)}
                className="mt-2 w-full accent-cyan-400"
              />
            </label>
            <label className="flex items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-200">
              <input
                type="checkbox"
                checked={dpiGrayscale}
                onChange={(e) => setDpiGrayscale(e.target.checked)}
                className="accent-cyan-400"
              />
              Convert RGB pages to Grayscale for extra size savings
            </label>
          </div>
          <ActionButton
            onClick={handleRunDpiDownsample}
            loading={running}
            icon={<SlidersHorizontal className="h-4 w-4" />}
          >
            Downsample PDF to {targetDpi} DPI
          </ActionButton>
        </div>
      )}

      {/* TOOL 21: ISO PDF/A-2b ARCHIVAL CONVERTER */}
      {activeToolId === 'pdfaArchivalConverter' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs text-slate-300">Archival Document Title</label>
              <input
                value={pdfaTitle}
                onChange={(e) => setPdfaTitle(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">Author / Organization</label>
              <input
                value={pdfaAuthor}
                onChange={(e) => setPdfaAuthor(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-slate-300">BCP-47 Language Tag</label>
              <input
                value={pdfaLang}
                onChange={(e) => setPdfaLang(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 font-mono text-xs text-white"
                placeholder="en-IN"
              />
            </div>
          </div>

          <ActionButton
            onClick={handleRunPdfA2b}
            loading={running}
            icon={<FileArchive className="h-4 w-4" />}
          >
            Convert to ISO PDF/A-2b Archival Profile
          </ActionButton>

          {pdfaReport && (
            <div className="space-y-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3.5 text-xs">
              <div className="flex items-center gap-2 font-semibold text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                ISO 19005-2 ({pdfaReport.conformance}) Compliance Checklist Passed
              </div>
              <ul className="space-y-1 text-slate-200">
                {pdfaReport.appliedStandards.map((st, idx) => (
                  <li key={idx}>• {st}</li>
                ))}
                {pdfaReport.strippedThreats.map((th, idx) => (
                  <li key={`t-${idx}`} className="text-amber-300">
                    • Sanitized: {th}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* TOOL 22: SMART CONTENT BATCH RENAMER & CSV INDEXER */}
      {activeToolId === 'smartBatchRenamer' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/60 p-3">
            <span className="text-xs text-slate-300">
              Loaded PDFs in Queue: <strong className="text-cyan-300">{files.length}</strong>
            </span>
            <button
              type="button"
              onClick={handleLoadDemoBatchInvoices}
              className="inline-flex items-center gap-1.5 rounded-lg border border-violet-400/50 bg-violet-500/15 px-3 py-1.5 text-xs font-semibold text-violet-200 hover:bg-violet-500/25"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Load 2 Demo Invoice PDFs
            </button>
          </div>

          <div>
            <label className="mb-1 block text-xs text-slate-300">
              Filename Pattern (Tokens: <code>{'{ref}'}</code>, <code>{'{date}'}</code>, <code>{'{gstin}'}</code>, <code>{'{slug}'}</code>, <code>{'{pages}'}</code>, <code>{'{index}'}</code>)
            </label>
            <input
              value={renamePattern}
              onChange={(e) => setRenamePattern(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-2 font-mono text-xs text-white"
            />
          </div>

          <ActionButton
            onClick={handleRunSmartBatchRename}
            loading={running}
            icon={<FolderEdit className="h-4 w-4" />}
          >
            Auto-Rename {files.length || ''} PDF(s) &amp; Build CSV Index ZIP
          </ActionButton>

          {renameEntries.length > 0 && renameZip && (
            <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <ActionButton
                  onClick={() => triggerFileDownload(renameZip.bytes, renameZip.filename, 'application/zip')}
                  icon={<Download className="h-4 w-4" />}
                >
                  Download {renameZip.filename} ({formatBytes(renameZip.bytes.byteLength)})
                </ActionButton>
                <button
                  type="button"
                  onClick={() =>
                    triggerFileDownload(
                      new TextEncoder().encode(renameZip.csvIndex),
                      'smart-rename-index.csv',
                      'text/csv'
                    )
                  }
                  className="rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-3.5 py-2.5 text-xs font-semibold text-cyan-200"
                >
                  Download CSV Index Only
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[11px] text-slate-300">
                  <thead className="border-b border-slate-800 text-slate-400">
                    <tr>
                      <th className="py-1.5 pr-3">Original</th>
                      <th className="py-1.5 pr-3">New Smart Name</th>
                      <th className="py-1.5 pr-3">Ref</th>
                      <th className="py-1.5">Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {renameEntries.map((e, i) => (
                      <tr key={i} className="border-b border-slate-800/50">
                        <td className="py-1.5 pr-3 font-mono text-slate-400">{e.originalName}</td>
                        <td className="py-1.5 pr-3 font-mono text-cyan-300">{e.newName}</td>
                        <td className="py-1.5 pr-3">{e.detectedRef}</td>
                        <td className="py-1.5">{e.detectedDate}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TOOL 23: STANDARD WATERMARK & OVERLAY SCRUBBER */}
      {activeToolId === 'watermarkScrubber' && (
        <div className="space-y-4">
          <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-300">
            <p>
              Safely strips standard ISO <code>/Watermark</code> annotations, optional <code>/Stamp</code> overlays, and named watermark <code>/XObject</code> resources without rasterizing your core document text.
            </p>
            <label className="flex items-center gap-2 pt-1 text-slate-200">
              <input
                type="checkbox"
                checked={scrubStamps}
                onChange={(e) => setScrubStamps(e.target.checked)}
                className="accent-cyan-400"
              />
              Also remove standard <code>/Stamp</code> annotations
            </label>
            <label className="flex items-center gap-2 text-slate-200">
              <input
                type="checkbox"
                checked={scrubXObjects}
                onChange={(e) => setScrubXObjects(e.target.checked)}
                className="accent-cyan-400"
              />
              Remove named watermark / draft <code>/XObject</code> overlays
            </label>
          </div>
          <ActionButton
            onClick={handleRunWatermarkScrub}
            loading={running}
            icon={<Eraser className="h-4 w-4" />}
          >
            Scrub Standard Watermark Overlays
          </ActionButton>
        </div>
      )}

      {/* TOOL 24: AUTO-HYPERLINK DETECTOR */}
      {activeToolId === 'autoHyperlinkDetector' && (
        <div className="space-y-4">
          <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-300">
            <p>
              Scans every PDF page locally for plain-text <code>https://</code>, <code>www.</code> URLs and email addresses, mapping exact spatial bounding boxes into native clickable ISO <code>/URI</code> Link annotations.
            </p>
            <label className="flex items-center gap-2 pt-1 text-slate-200">
              <input
                type="checkbox"
                checked={drawUnderline}
                onChange={(e) => setDrawUnderline(e.target.checked)}
                className="accent-cyan-400"
              />
              Draw subtle blue hyperlink underline beneath detected links
            </label>
          </div>

          <ActionButton
            onClick={handleRunAutoHyperlinks}
            loading={running}
            icon={<Link2 className="h-4 w-4" />}
          >
            Detect &amp; Embed Clickable PDF Hyperlinks
          </ActionButton>

          {detectedLinks.length > 0 && (
            <div className="space-y-1.5 rounded-xl border border-slate-800 bg-slate-950/50 p-3 text-xs">
              <p className="font-semibold text-cyan-300">
                Detected &amp; Linked ({detectedLinks.length}):
              </p>
              <div className="max-h-40 space-y-1 overflow-y-auto">
                {detectedLinks.map((lk, i) => (
                  <div key={i} className="flex items-center justify-between rounded bg-slate-900/70 px-2.5 py-1">
                    <span className="truncate font-mono text-slate-200">{lk.uri}</span>
                    <span className="shrink-0 text-[10px] text-slate-400">Page {lk.pageNumber}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {output && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <ActionButton
              onClick={() => triggerPdfDownload(output.bytes, output.filename)}
              icon={<Download className="h-4 w-4" />}
            >
              Download {output.filename} ({formatBytes(output.bytes.byteLength)})
            </ActionButton>
            <button
              type="button"
              onClick={() => onChainOutput(output.bytes, output.filename)}
              className="rounded-xl border border-violet-400/40 bg-violet-500/15 px-3.5 py-2.5 text-xs font-semibold text-violet-200 hover:bg-violet-500/25"
            >
              Send Output Back to Studio
            </button>
          </div>
          <PrivacyReceiptPanel
            receipt={output.receipt}
            outputFilename={output.filename}
            outputBytes={output.bytes}
            onDownload={() => triggerPdfDownload(output.bytes, output.filename)}
            onChainIntoNextTool={() => void onChainOutput(output.bytes, output.filename)}
            extraNotes={output.notes}
          />
        </div>
      )}
    </div>
  );
};
