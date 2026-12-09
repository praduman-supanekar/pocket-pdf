import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Braces,
  Download,
  FileCode2,
  Grid3x3,
  Layers,
  NotebookPen,
  Plus,
  Search,
  Sparkles,
  Tag,
  Trash2,
} from 'lucide-react';
import {
  applyBackgroundOrTemplateToPdf,
  generateStationeryTemplatePdf,
  inspectPdf,
  inspectPdfObjectStructure,
  setPdfPageLabels,
  tilePdfIntoPoster,
  type PageLabelStyle,
  type PageSizePreset,
  type PaperTintPreset,
  type PdfObjectStructureReport,
  type PdfPageLabelRange,
  type StationeryTemplateKind,
} from '../core/pdfEngine';
import { createPrivacyReceipt, formatBytes, type PrivacyReceipt } from '../core/privacyProof';
import type { LoadedPdfFile, SessionReceiptEntry, ToastTone } from '../types/session';
import { triggerFileDownload, triggerPdfDownload } from '../utils/download';
import { PrivacyReceiptPanel } from './PrivacyReceiptPanel';
import type { ToolId } from './toolRegistry';
import { ActionButton } from './ui/ActionButton';
import { StatusBadge } from './ui/StatusBadge';

export const V35_TOOL_IDS: ToolId[] = [
  'posterTiler',
  'pageCanvasTemplates',
  'objectStructureLab',
];

interface ToolsV35PanelsProps {
  activeToolId: ToolId;
  primaryFile: LoadedPdfFile | null;
  onChainOutput: (bytes: Uint8Array, name: string) => Promise<void>;
  onRecordReceipt: (entry: SessionReceiptEntry) => void;
  onNotify: (tone: ToastTone, title: string, detail?: string) => void;
}

interface OutputArtifact {
  bytes: Uint8Array;
  filename: string;
  receipt: PrivacyReceipt;
  notes: string[];
}

const POSTER_PRESETS: Array<{ id: string; label: string; cols: number; rows: number; hint: string }> = [
  { id: '2x2', label: '2×2 (4 Sheets)', cols: 2, rows: 2, hint: 'Standard wall poster' },
  { id: '3x3', label: '3×3 (9 Sheets)', cols: 3, rows: 3, hint: 'Large blueprint / chart' },
  { id: '2x1', label: '2×1 Wide Banner', cols: 2, rows: 1, hint: '2 sheets side-by-side' },
  { id: '1x2', label: '1×2 Tall Scroll', cols: 1, rows: 2, hint: '2 sheets stacked vertically' },
];

const TEMPLATE_OPTIONS: Array<{ id: StationeryTemplateKind; label: string; hint: string }> = [
  { id: 'lined', label: 'Ruled Lined', hint: 'Classic notebook lines + margin' },
  { id: 'graph-grid', label: 'Graph Grid', hint: 'Major/minor engineering squares' },
  { id: 'dot-grid', label: 'Dot Grid', hint: 'Bullet journal dot matrix' },
  { id: 'cornell', label: 'Cornell Notes', hint: 'Cues, notes & summary zones' },
  { id: 'formal-border', label: 'Formal Border', hint: 'Double certificate frame' },
  { id: 'solid-tint', label: 'Solid Tint Only', hint: 'Soft paper tint, no lines' },
];

const TINT_OPTIONS: Array<{ id: PaperTintPreset; label: string; swatch: string }> = [
  { id: 'white', label: 'Pure White', swatch: '#ffffff' },
  { id: 'warm-sepia', label: 'Warm Sepia', swatch: '#f9f1e2' },
  { id: 'soft-cream', label: 'Soft Cream', swatch: '#fdfaf1' },
  { id: 'blueprint-ice', label: 'Blueprint Ice', swatch: '#eef7fe' },
  { id: 'mint-ledger', label: 'Mint Ledger', swatch: '#f0fbf4' },
];

const LABEL_STYLES: Array<{ value: PageLabelStyle; label: string }> = [
  { value: 'D', label: 'Decimal (1, 2, 3)' },
  { value: 'r', label: 'Roman Lower (i, ii, iii)' },
  { value: 'R', label: 'Roman Upper (I, II, III)' },
  { value: 'a', label: 'Alpha Lower (a, b, c)' },
  { value: 'A', label: 'Alpha Upper (A, B, C)' },
  { value: 'none', label: 'Prefix Only' },
];

function toRoman(num: number): string {
  const map: Array<[number, string]> = [
    [1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'],
    [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'],
    [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i'],
  ];
  let n = Math.max(1, num);
  let out = '';
  for (const [val, sym] of map) {
    while (n >= val) {
      out += sym;
      n -= val;
    }
  }
  return out;
}

function previewPageLabel(pageNumber: number, ranges: PdfPageLabelRange[]): string {
  const sorted = [...ranges].sort((a, b) => a.startPage - b.startPage);
  let active = sorted[0];
  for (const r of sorted) {
    if (r.startPage <= pageNumber) active = r;
  }
  if (!active) return String(pageNumber);
  const offset = pageNumber - active.startPage;
  const val = Math.max(1, (active.startNumber || 1) + offset);
  let numStr = '';
  if (active.style === 'D') numStr = String(val);
  else if (active.style === 'r') numStr = toRoman(val);
  else if (active.style === 'R') numStr = toRoman(val).toUpperCase();
  else if (active.style === 'a') numStr = String.fromCharCode(97 + ((val - 1) % 26));
  else if (active.style === 'A') numStr = String.fromCharCode(65 + ((val - 1) % 26));
  return `${active.prefix ?? ''}${numStr}`;
}

export const ToolsV35Panels: React.FC<ToolsV35PanelsProps> = ({
  activeToolId,
  primaryFile,
  onChainOutput,
  onRecordReceipt,
  onNotify,
}) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<OutputArtifact | null>(null);

  // Tool 50: Poster Tiler state
  const [posterCols, setPosterCols] = useState(2);
  const [posterRows, setPosterRows] = useState(2);
  const [posterPageNum, setPosterPageNum] = useState(1);
  const [posterSheetPreset, setPosterSheetPreset] = useState<PageSizePreset>('A4');
  const [posterOverlap, setPosterOverlap] = useState(16);
  const [posterCutMarks, setPosterCutMarks] = useState(true);
  const [posterLabels, setPosterLabels] = useState(true);

  // Tool 51: Page Templates & Backgrounds state
  const [tplMode, setTplMode] = useState<'generate' | 'apply'>('generate');
  const [tplKind, setTplKind] = useState<StationeryTemplateKind>('cornell');
  const [tplTint, setTplTint] = useState<PaperTintPreset>('soft-cream');
  const [tplPreset, setTplPreset] = useState<PageSizePreset>('A4');
  const [tplPages, setTplPages] = useState(4);
  const [tplSpacing, setTplSpacing] = useState(22);
  const [tplBorder, setTplBorder] = useState(false);
  const [tplHeaderTitle, setTplHeaderTitle] = useState('POCKETPDF STUDY NOTES');

  // Tool 52: Object Inspector & Page Labels state
  const [labTab, setLabTab] = useState<'objects' | 'labels'>('objects');
  const [objReport, setObjReport] = useState<PdfObjectStructureReport | null>(null);
  const [objFilter, setObjFilter] = useState('');
  const [labelRanges, setLabelRanges] = useState<PdfPageLabelRange[]>([
    { startPage: 1, style: 'r', prefix: '', startNumber: 1 },
    { startPage: 3, style: 'D', prefix: '', startNumber: 1 },
  ]);

  const totalPages = primaryFile?.inspection.pageCount ?? 0;

  useEffect(() => {
    setError(null);
    setOutput(null);
  }, [activeToolId, primaryFile?.id]);

  useEffect(() => {
    if (totalPages > 0) {
      setPosterPageNum((prev) => Math.min(prev, totalPages));
    }
  }, [totalPages]);

  // Auto-inspect object structure when Tool 52 opens with a loaded PDF
  useEffect(() => {
    if (activeToolId !== 'objectStructureLab' || !primaryFile) {
      setObjReport(null);
      return;
    }
    let cancelled = false;
    inspectPdfObjectStructure(primaryFile.bytes)
      .then((rep) => {
        if (cancelled) return;
        setObjReport(rep);
        if (rep.pageLabels.length > 0) {
          setLabelRanges(rep.pageLabels);
        } else if (rep.pageCount >= 3) {
          setLabelRanges([
            { startPage: 1, style: 'r', prefix: '', startNumber: 1 },
            { startPage: 3, style: 'D', prefix: '', startNumber: 1 },
          ]);
        } else {
          setLabelRanges([{ startPage: 1, style: 'D', prefix: 'DOC-', startNumber: 1 }]);
        }
      })
      .catch(() => {
        if (!cancelled) setObjReport(null);
      });
    return () => {
      cancelled = true;
    };
  }, [activeToolId, primaryFile]);

  const filteredObjects = useMemo(() => {
    if (!objReport) return [];
    const q = objFilter.trim().toLowerCase();
    if (!q) return objReport.objects.slice(0, 80);
    return objReport.objects
      .filter(
        (o) =>
          o.ref.toLowerCase().includes(q) ||
          o.category.toLowerCase().includes(q) ||
          o.typeName.toLowerCase().includes(q) ||
          o.subtypeName.toLowerCase().includes(q) ||
          o.keys.some((k) => k.toLowerCase().includes(q))
      )
      .slice(0, 80);
  }, [objReport, objFilter]);

  /* ---------------- TOOL 50 HANDLER ---------------- */
  const handleRunPosterTile = async () => {
    setError(null);
    setOutput(null);
    if (!primaryFile) {
      setError('Load a PDF document first (or tap Load Demo PDF) to tile into poster sheets.');
      return;
    }
    setBusy(true);
    const start = performance.now();
    try {
      const res = await tilePdfIntoPoster(primaryFile.bytes, {
        cols: posterCols,
        rows: posterRows,
        pageNumber: posterPageNum,
        targetPreset: posterSheetPreset,
        overlapPt: posterOverlap,
        drawCutMarks: posterCutMarks,
        drawTileLabels: posterLabels,
      });
      const durationMs = performance.now() - start;
      const base = primaryFile.name.replace(/\.pdf$/i, '');
      const filename = `${base}-poster-${res.cols}x${res.rows}.pdf`;
      const receipt = await createPrivacyReceipt({
        operation: `Poster Tiler (${res.cols}×${res.rows} · ${res.totalTiles} sheets)`,
        inputBuffers: [primaryFile.bytes],
        outputBuffer: res.bytes,
        durationMs,
        inputPageCount: primaryFile.inspection.pageCount,
        outputPageCount: res.totalTiles,
      });
      const notes = [
        `Vector-tiled Page ${res.sourcePageNumber} into ${res.totalTiles} ${posterSheetPreset} sheets (${res.cols} cols × ${res.rows} rows, ${posterOverlap}pt glue overlap).`,
      ];
      setOutput({ bytes: res.bytes, filename, receipt, notes });
      onRecordReceipt({
        id: `poster-${Date.now()}`,
        filename,
        bytes: res.bytes,
        receipt,
        extraNotes: notes,
      });
      onNotify(
        'success',
        `Poster Tiled (${res.totalTiles} Sheets)`,
        `Built ${res.cols}×${res.rows} vector tiles in ${durationMs.toFixed(1)} ms.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to tile PDF into poster.';
      setError(msg);
      onNotify('error', 'Poster Tiler Error', msg);
    } finally {
      setBusy(false);
    }
  };

  /* ---------------- TOOL 51 HANDLER ---------------- */
  const handleRunTemplates = async () => {
    setError(null);
    setOutput(null);
    setBusy(true);
    const start = performance.now();
    try {
      let bytes: Uint8Array;
      let filename: string;
      let inputBuffers: Uint8Array[] = [];
      let inputPages = 0;
      let notes: string[] = [];

      if (tplMode === 'apply') {
        if (!primaryFile) {
          throw new Error('Load a PDF document first, or switch to "New Printable Stationery" mode.');
        }
        inputBuffers = [primaryFile.bytes];
        inputPages = primaryFile.inspection.pageCount;
        const res = await applyBackgroundOrTemplateToPdf(primaryFile.bytes, {
          template: tplKind,
          tint: tplTint,
          spacingPt: tplSpacing,
          drawBorder: tplBorder,
        });
        bytes = res.bytes;
        const base = primaryFile.name.replace(/\.pdf$/i, '');
        filename = `${base}-${tplKind}.pdf`;
        notes = [
          `Applied "${tplKind}" pattern (${tplTint} tint) underneath ${res.pageCount} page(s) while preserving vector text.`,
        ];
      } else {
        const res = await generateStationeryTemplatePdf({
          template: tplKind,
          tint: tplTint,
          preset: tplPreset,
          pageCount: tplPages,
          spacingPt: tplSpacing,
          headerTitle: tplHeaderTitle,
        });
        bytes = res.bytes;
        inputBuffers = [bytes];
        inputPages = res.pageCount;
        filename = `pocketpdf-${tplKind}-${res.pageCount}p-${tplPreset.toLowerCase()}.pdf`;
        notes = [
          `Generated ${res.pageCount}-page printable ${tplPreset} "${tplKind}" stationery PDF (${tplTint} tint).`,
        ];
      }

      const outInfo = await inspectPdf(bytes);
      const durationMs = performance.now() - start;
      const receipt = await createPrivacyReceipt({
        operation:
          tplMode === 'apply'
            ? `Page Background & Template (${tplKind})`
            : `Stationery PDF Generator (${tplKind})`,
        inputBuffers,
        outputBuffer: bytes,
        durationMs,
        inputPageCount: inputPages,
        outputPageCount: outInfo.pageCount,
      });

      setOutput({ bytes, filename, receipt, notes });
      onRecordReceipt({
        id: `tpl-${Date.now()}`,
        filename,
        bytes,
        receipt,
        extraNotes: notes,
      });
      onNotify(
        'success',
        tplMode === 'apply' ? 'Background Applied' : 'Stationery PDF Generated',
        `${outInfo.pageCount} page(s) ready in ${durationMs.toFixed(1)} ms.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to apply page template.';
      setError(msg);
      onNotify('error', 'Template Error', msg);
    } finally {
      setBusy(false);
    }
  };

  /* ---------------- TOOL 52 HANDLER ---------------- */
  const handleEmbedPageLabels = async () => {
    setError(null);
    setOutput(null);
    if (!primaryFile) {
      setError('Load a PDF document first to embed ISO 32000 /PageLabels.');
      return;
    }
    setBusy(true);
    const start = performance.now();
    try {
      const res = await setPdfPageLabels(primaryFile.bytes, labelRanges);
      const durationMs = performance.now() - start;
      const base = primaryFile.name.replace(/\.pdf$/i, '');
      const filename = `${base}-labeled.pdf`;
      const receipt = await createPrivacyReceipt({
        operation: `ISO /PageLabels (${res.rangeCount} ranges)`,
        inputBuffers: [primaryFile.bytes],
        outputBuffer: res.bytes,
        durationMs,
        inputPageCount: primaryFile.inspection.pageCount,
        outputPageCount: primaryFile.inspection.pageCount,
      });
      const previewList = Array.from({ length: Math.min(6, primaryFile.inspection.pageCount) }, (_, i) =>
        previewPageLabel(i + 1, labelRanges)
      ).join(', ');
      const notes = [
        `Embedded ${res.rangeCount} ISO 32000 /PageLabels range(s). Logical sequence: ${previewList}${primaryFile.inspection.pageCount > 6 ? ', ...' : ''}.`,
      ];
      setOutput({ bytes: res.bytes, filename, receipt, notes });
      onRecordReceipt({
        id: `labels-${Date.now()}`,
        filename,
        bytes: res.bytes,
        receipt,
        extraNotes: notes,
      });
      onNotify('success', 'Page Labels Embedded', `Updated ${res.rangeCount} logical range(s) cleanly.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to embed /PageLabels.';
      setError(msg);
      onNotify('error', 'Page Labels Error', msg);
    } finally {
      setBusy(false);
    }
  };

  /* ---------------- RENDER: TOOL 50 POSTER TILER ---------------- */
  if (activeToolId === 'posterTiler') {
    const totalTiles = posterCols * posterRows;
    return (
      <div className="space-y-5">
        {/* Preset Grid Selector */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {POSTER_PRESETS.map((p) => {
            const active = posterCols === p.cols && posterRows === p.rows;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setPosterCols(p.cols);
                  setPosterRows(p.rows);
                }}
                className={`rounded-xl border p-3 text-left transition-colors min-h-[64px] ${
                  active
                    ? 'border-[#00E5FF] bg-[#00E5FF]/15 text-slate-50'
                    : 'border-slate-800 bg-[#050816]/85 text-slate-300 hover:border-slate-700'
                }`}
              >
                <p className="text-xs font-semibold">{p.label}</p>
                <p className="text-[11px] text-slate-400 mt-0.5">{p.hint}</p>
              </button>
            );
          })}
        </div>

        {/* Controls + Live Grid Schematic */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 rounded-xl border border-slate-800 bg-[#050816]/80 p-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="poster-page" className="block text-xs font-medium text-slate-300 mb-1">
                  Source Page (1–{Math.max(1, totalPages)})
                </label>
                <input
                  id="poster-page"
                  type="number"
                  min={1}
                  max={Math.max(1, totalPages)}
                  value={posterPageNum}
                  onChange={(e) => setPosterPageNum(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#0b1229] px-3 text-sm font-mono text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="poster-overlap" className="block text-xs font-medium text-slate-300 mb-1">
                  Glue Overlap ({posterOverlap} pt)
                </label>
                <input
                  id="poster-overlap"
                  type="range"
                  min={0}
                  max={36}
                  step={4}
                  value={posterOverlap}
                  onChange={(e) => setPosterOverlap(Number(e.target.value))}
                  className="w-full h-10 accent-[#00E5FF]"
                />
              </div>
              <div>
                <span className="block text-xs font-medium text-slate-300 mb-1">Target Sheet</span>
                <div className="flex gap-1">
                  {(['A4', 'LETTER', 'A5'] as PageSizePreset[]).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setPosterSheetPreset(sz)}
                      className={`flex-1 min-h-[42px] rounded-lg text-xs font-mono font-semibold border ${
                        posterSheetPreset === sz
                          ? 'border-[#00E5FF] bg-[#00E5FF] text-[#050816]'
                          : 'border-slate-700 text-slate-300'
                      }`}
                    >
                      {sz}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-4 pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={posterCutMarks}
                  onChange={(e) => setPosterCutMarks(e.target.checked)}
                  className="w-4 h-4 accent-[#00E5FF]"
                />
                <span>Draw dashed trim &amp; corner registration marks</span>
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={posterLabels}
                  onChange={(e) => setPosterLabels(e.target.checked)}
                  className="w-4 h-4 accent-[#00E5FF]"
                />
                <span>Print Row/Col assembly coordinates</span>
              </label>
            </div>
          </div>

          {/* Visual Tile Map Schematic */}
          <div className="rounded-xl border border-slate-800 bg-[#050816]/85 p-4 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-200">Assembly Map</span>
              <span className="font-mono text-[#00E5FF]">{totalTiles} vector tiles</span>
            </div>
            <div
              className="grid gap-1.5 py-2"
              style={{ gridTemplateColumns: `repeat(${posterCols}, minmax(0, 1fr))` }}
            >
              {Array.from({ length: totalTiles }, (_, idx) => {
                const r = Math.floor(idx / posterCols) + 1;
                const c = (idx % posterCols) + 1;
                return (
                  <div
                    key={idx}
                    className="aspect-[3/4] rounded-md border border-dashed border-[#00E5FF]/45 bg-[#0b1229] flex flex-col items-center justify-center text-[10px] font-mono text-slate-300"
                  >
                    <span className="text-[#00E5FF] font-bold">#{idx + 1}</span>
                    <span className="text-slate-500">
                      R{r}·C{c}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {error && (
          <div role="alert" className="rounded-xl border border-rose-500/45 bg-rose-950/35 px-4 py-3 text-sm text-rose-200 flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
          <span className="text-xs text-slate-400">
            Pure vector <span className="font-mono">pdf-lib</span> slicing — zero pixel blur at any print size
          </span>
          <ActionButton
            variant="primary"
            size="lg"
            loading={busy}
            loadingLabel="Tiling Poster..."
            icon={<Grid3x3 className="w-4 h-4" />}
            onClick={() => void handleRunPosterTile()}
          >
            Build Poster PDF ({totalTiles} Sheets)
          </ActionButton>
        </div>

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
  }

  /* ---------------- RENDER: TOOL 51 PAGE TEMPLATES & BACKGROUNDS ---------------- */
  if (activeToolId === 'pageCanvasTemplates') {
    return (
      <div className="space-y-5">
        {/* Mode Switcher */}
        <div className="inline-flex rounded-xl border border-slate-800 bg-[#050816] p-1 gap-1">
          <button
            type="button"
            onClick={() => setTplMode('generate')}
            className={`min-h-[42px] px-4 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
              tplMode === 'generate'
                ? 'bg-[#00E5FF] text-[#050816]'
                : 'text-slate-300 hover:text-slate-100'
            }`}
          >
            New Printable Stationery
          </button>
          <button
            type="button"
            onClick={() => setTplMode('apply')}
            className={`min-h-[42px] px-4 rounded-lg text-xs sm:text-sm font-semibold transition-colors ${
              tplMode === 'apply'
                ? 'bg-[#00E5FF] text-[#050816]'
                : 'text-slate-300 hover:text-slate-100'
            }`}
          >
            Apply to Loaded PDF {primaryFile ? `(${totalPages}p)` : ''}
          </button>
        </div>

        {/* Pattern Picker */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {TEMPLATE_OPTIONS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTplKind(t.id)}
              className={`rounded-xl border p-3 text-left transition-colors min-h-[62px] ${
                tplKind === t.id
                  ? 'border-[#00E5FF] bg-[#00E5FF]/15 text-slate-50'
                  : 'border-slate-800 bg-[#050816]/80 text-slate-300 hover:border-slate-700'
              }`}
            >
              <p className="text-xs font-semibold">{t.label}</p>
              <p className="text-[11px] text-slate-400 mt-0.5">{t.hint}</p>
            </button>
          ))}
        </div>

        {/* Paper Tint & Settings */}
        <div className="rounded-xl border border-slate-800 bg-[#050816]/80 p-4 space-y-4">
          <div className="space-y-2">
            <span className="block text-xs font-medium text-slate-300">Paper Color Tint</span>
            <div className="flex flex-wrap gap-2">
              {TINT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTplTint(opt.id)}
                  className={`inline-flex items-center gap-2 min-h-[40px] px-3 rounded-xl border text-xs font-medium ${
                    tplTint === opt.id
                      ? 'border-[#00E5FF] bg-[#00E5FF]/15 text-slate-50'
                      : 'border-slate-700 bg-[#0b1229] text-slate-300'
                  }`}
                >
                  <span
                    className="w-4 h-4 rounded-full border border-slate-500 shrink-0"
                    style={{ backgroundColor: opt.swatch }}
                  />
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="tpl-spacing" className="block text-xs font-medium text-slate-300 mb-1">
                Line / Grid Spacing ({tplSpacing} pt)
              </label>
              <input
                id="tpl-spacing"
                type="range"
                min={14}
                max={34}
                step={2}
                value={tplSpacing}
                onChange={(e) => setTplSpacing(Number(e.target.value))}
                className="w-full h-10 accent-[#00E5FF]"
              />
            </div>

            {tplMode === 'generate' ? (
              <>
                <div>
                  <label htmlFor="tpl-pages" className="block text-xs font-medium text-slate-300 mb-1">
                    Page Count (1–30)
                  </label>
                  <input
                    id="tpl-pages"
                    type="number"
                    min={1}
                    max={30}
                    value={tplPages}
                    onChange={(e) => setTplPages(Math.min(30, Math.max(1, Number(e.target.value) || 1)))}
                    className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#0b1229] px-3 text-sm font-mono text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                  />
                </div>
                <div>
                  <span className="block text-xs font-medium text-slate-300 mb-1">Sheet Size</span>
                  <div className="flex gap-1">
                    {(['A4', 'LETTER', 'A5'] as PageSizePreset[]).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setTplPreset(sz)}
                        className={`flex-1 min-h-[42px] rounded-lg text-xs font-mono font-semibold border ${
                          tplPreset === sz
                            ? 'border-[#00E5FF] bg-[#00E5FF] text-[#050816]'
                            : 'border-slate-700 text-slate-300'
                        }`}
                      >
                        {sz}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <label className="sm:col-span-2 inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer self-end min-h-[42px]">
                <input
                  type="checkbox"
                  checked={tplBorder}
                  onChange={(e) => setTplBorder(e.target.checked)}
                  className="w-4 h-4 accent-[#00E5FF]"
                />
                <span>Also draw clean outer border frame around each page</span>
              </label>
            )}
          </div>

          {tplMode === 'generate' && (
            <div>
              <label htmlFor="tpl-header" className="block text-xs font-medium text-slate-300 mb-1">
                Optional Top Header Title
              </label>
              <input
                id="tpl-header"
                type="text"
                value={tplHeaderTitle}
                onChange={(e) => setTplHeaderTitle(e.target.value)}
                placeholder="e.g. PHYSICS LAB NOTEBOOK"
                className="w-full sm:max-w-md min-h-[42px] rounded-xl border border-slate-700 bg-[#0b1229] px-3 text-sm text-slate-100 focus:border-[#00E5FF] focus:outline-none"
              />
            </div>
          )}
        </div>

        {error && (
          <div role="alert" className="rounded-xl border border-rose-500/45 bg-rose-950/35 px-4 py-3 text-sm text-rose-200 flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
          <span className="text-xs text-slate-400">
            Crisp vector paths — printable at 1200+ DPI with tiny file size
          </span>
          <ActionButton
            variant="primary"
            size="lg"
            loading={busy}
            loadingLabel="Building PDF..."
            icon={<NotebookPen className="w-4 h-4" />}
            onClick={() => void handleRunTemplates()}
          >
            {tplMode === 'generate' ? `Generate Stationery PDF (${tplPages}p)` : 'Apply Background to PDF'}
          </ActionButton>
        </div>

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
  }

  /* ---------------- RENDER: TOOL 52 OBJECT INSPECTOR & /PageLabels EDITOR ---------------- */
  return (
    <div className="space-y-5">
      {/* Sub-tab Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-800 bg-[#050816] p-1 gap-1">
          <button
            type="button"
            onClick={() => setLabTab('objects')}
            className={`inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-lg text-xs font-semibold transition-colors ${
              labTab === 'objects'
                ? 'bg-[#00E5FF] text-[#050816]'
                : 'text-slate-300 hover:text-slate-100'
            }`}
          >
            <Braces className="w-3.5 h-3.5" />
            <span>Object &amp; Font Inspector</span>
          </button>
          <button
            type="button"
            onClick={() => setLabTab('labels')}
            className={`inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-lg text-xs font-semibold transition-colors ${
              labTab === 'labels'
                ? 'bg-[#00E5FF] text-[#050816]'
                : 'text-slate-300 hover:text-slate-100'
            }`}
          >
            <Tag className="w-3.5 h-3.5" />
            <span>ISO /PageLabels Editor</span>
          </button>
        </div>

        {objReport && (
          <ActionButton
            variant="secondary"
            size="sm"
            icon={<Download className="w-3.5 h-3.5 text-emerald-400" />}
            onClick={() =>
              triggerFileDownload(
                new TextEncoder().encode(JSON.stringify(objReport, null, 2)),
                `${(primaryFile?.name ?? 'document').replace(/\.pdf$/i, '')}-structure.json`,
                'application/json'
              )
            }
          >
            Export Structure JSON
          </ActionButton>
        )}
      </div>

      {!primaryFile ? (
        <div className="rounded-xl border border-dashed border-slate-700 p-6 text-center text-sm text-slate-400">
          Load a PDF document above (or tap <strong>Load Demo PDF</strong>) to inspect internal indirect objects, font tables, and ISO 32000 <code className="text-cyan-300">/PageLabels</code>.
        </div>
      ) : labTab === 'objects' ? (
        objReport && (
          <div className="space-y-4">
            {/* Summary Strip */}
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge tone="cyan" icon={<FileCode2 className="w-3.5 h-3.5" />}>
                PDF v{objReport.pdfVersion}
              </StatusBadge>
              <StatusBadge tone="emerald" icon={<Layers className="w-3.5 h-3.5" />}>
                {objReport.totalObjects} Indirect Objects
              </StatusBadge>
              <StatusBadge tone="violet">
                {objReport.fonts.length} Font{objReport.fonts.length === 1 ? '' : 's'}
              </StatusBadge>
              {Object.entries(objReport.categoryCounts).map(([cat, count]) => (
                <span
                  key={cat}
                  className="text-xs font-mono px-2.5 py-1 rounded-lg bg-[#050816] border border-slate-800 text-slate-300"
                >
                  {cat}: {count}
                </span>
              ))}
            </div>

            {/* Font Inventory */}
            {objReport.fonts.length > 0 && (
              <div className="rounded-xl border border-slate-800 bg-[#050816]/85 p-3.5 space-y-2">
                <h3 className="text-xs font-semibold text-slate-200">Font Inventory</h3>
                <div className="divide-y divide-slate-800/75">
                  {objReport.fonts.map((f) => (
                    <div
                      key={f.ref}
                      className="py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <span className="font-mono text-slate-100">
                        {f.baseFont}{' '}
                        <span className="text-slate-500">({f.ref})</span>
                      </span>
                      <span className="font-mono text-slate-400">
                        /{f.subtype} · {f.encoding} ·{' '}
                        <span className={f.embedded ? 'text-emerald-400' : 'text-amber-300'}>
                          {f.embedded ? 'Embedded' : 'Standard / External'}
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Searchable Indirect Object Table */}
            <div className="rounded-xl border border-slate-800 bg-[#050816]/85 p-3.5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-slate-200">
                  Indirect Object Table (showing {filteredObjects.length} of {objReport.totalObjects})
                </h3>
                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={objFilter}
                    onChange={(e) => setObjFilter(e.target.value)}
                    placeholder="Filter ref, /Type, key..."
                    aria-label="Filter PDF indirect objects"
                    className="w-full min-h-[36px] rounded-lg border border-slate-700 bg-[#0b1229] pl-8 pr-3 text-xs text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                  />
                </div>
              </div>

              <div className="max-h-72 overflow-y-auto divide-y divide-slate-800/70">
                {filteredObjects.map((o) => (
                  <div
                    key={o.ref}
                    className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-[#00E5FF] shrink-0">{o.ref}</span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-800/90 text-slate-200 font-mono text-[10px] shrink-0">
                        {o.category}
                      </span>
                      <span className="text-slate-400 font-mono truncate">
                        {o.keys.map((k) => `/${k}`).join(' ')}
                      </span>
                    </div>
                    <span className="font-mono text-slate-400 shrink-0 tabular-nums">
                      {o.streamBytes > 0 ? formatBytes(o.streamBytes) : 'dict'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )
      ) : (
        <div className="space-y-4">
          {/* Quick Presets */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#050816]/85 p-3.5">
            <p className="text-xs text-slate-300">
              Logical page labels appear in Chrome, Acrobat &amp; Android PDF viewer thumbnails (e.g.{' '}
              <span className="font-mono text-cyan-300">i, ii, 1, 2</span>).
            </p>
            <div className="flex flex-wrap gap-2">
              {totalPages >= 3 && (
                <ActionButton
                  variant="secondary"
                  size="sm"
                  icon={<Sparkles className="w-3.5 h-3.5 text-[#00E5FF]" />}
                  onClick={() =>
                    setLabelRanges([
                      { startPage: 1, style: 'r', prefix: '', startNumber: 1 },
                      { startPage: 3, style: 'D', prefix: '', startNumber: 1 },
                    ])
                  }
                >
                  Front Matter (i, ii) + Body (1, 2…)
                </ActionButton>
              )}
              <ActionButton
                variant="secondary"
                size="sm"
                icon={<Plus className="w-3.5 h-3.5 text-emerald-400" />}
                onClick={() => {
                  const maxStart = labelRanges.reduce((m, r) => Math.max(m, r.startPage), 1);
                  const nextStart = Math.min(totalPages, maxStart + 1);
                  setLabelRanges((prev) => [
                    ...prev,
                    { startPage: nextStart, style: 'D', prefix: 'APP-', startNumber: 1 },
                  ]);
                }}
              >
                Add Range
              </ActionButton>
            </div>
          </div>

          {/* Editable Ranges */}
          <div className="space-y-2.5">
            {labelRanges.map((range, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-slate-800 bg-[#050816]/80 p-3 grid grid-cols-2 sm:grid-cols-5 gap-2.5 items-end"
              >
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Start Page</label>
                  <input
                    type="number"
                    min={1}
                    max={totalPages}
                    value={range.startPage}
                    onChange={(e) =>
                      setLabelRanges((prev) =>
                        prev.map((r, i) =>
                          i === idx ? { ...r, startPage: Math.max(1, Number(e.target.value) || 1) } : r
                        )
                      )
                    }
                    className="w-full min-h-[38px] rounded-lg border border-slate-700 bg-[#0b1229] px-2.5 text-xs font-mono text-slate-100"
                  />
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-[11px] text-slate-400 mb-1">Style</label>
                  <select
                    value={range.style}
                    onChange={(e) =>
                      setLabelRanges((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, style: e.target.value as PageLabelStyle } : r))
                      )
                    }
                    className="w-full min-h-[38px] rounded-lg border border-slate-700 bg-[#0b1229] px-2 text-xs text-slate-100"
                  >
                    {LABEL_STYLES.map((st) => (
                      <option key={st.value} value={st.value}>
                        {st.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Prefix</label>
                  <input
                    type="text"
                    value={range.prefix}
                    onChange={(e) =>
                      setLabelRanges((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, prefix: e.target.value } : r))
                      )
                    }
                    placeholder="e.g. A-"
                    className="w-full min-h-[38px] rounded-lg border border-slate-700 bg-[#0b1229] px-2.5 text-xs font-mono text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Start #</label>
                  <input
                    type="number"
                    min={1}
                    value={range.startNumber}
                    onChange={(e) =>
                      setLabelRanges((prev) =>
                        prev.map((r, i) =>
                          i === idx ? { ...r, startNumber: Math.max(1, Number(e.target.value) || 1) } : r
                        )
                      )
                    }
                    className="w-full min-h-[38px] rounded-lg border border-slate-700 bg-[#0b1229] px-2.5 text-xs font-mono text-slate-100"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={labelRanges.length <= 1}
                    onClick={() => setLabelRanges((prev) => prev.filter((_, i) => i !== idx))}
                    aria-label={`Remove label range ${idx + 1}`}
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-slate-800 text-slate-400 hover:text-rose-400 disabled:opacity-30"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Live Logical Sequence Preview */}
          <div className="rounded-xl border border-slate-800 bg-[#050816]/85 p-3 space-y-1.5">
            <span className="text-[11px] font-semibold text-slate-400">Live Page Label Preview</span>
            <div className="flex flex-wrap gap-1.5">
              {Array.from({ length: Math.min(12, totalPages) }, (_, i) => (
                <span
                  key={i}
                  className="px-2.5 py-1 rounded-lg bg-[#0b1229] border border-slate-700 text-xs font-mono text-cyan-300"
                >
                  P{i + 1} → {previewPageLabel(i + 1, labelRanges)}
                </span>
              ))}
            </div>
          </div>

          {error && (
            <div role="alert" className="rounded-xl border border-rose-500/45 bg-rose-950/35 px-4 py-3 text-sm text-rose-200 flex items-start gap-2.5">
              <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex justify-end pt-2 border-t border-slate-800/80">
            <ActionButton
              variant="primary"
              size="lg"
              loading={busy}
              loadingLabel="Embedding /PageLabels..."
              icon={<Tag className="w-4 h-4" />}
              onClick={() => void handleEmbedPageLabels()}
            >
              Embed ISO /PageLabels
            </ActionButton>
          </div>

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
      )}
    </div>
  );
};
