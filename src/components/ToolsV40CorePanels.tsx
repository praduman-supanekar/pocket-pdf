import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowUpDown,
  Download,
  Eraser,
  FileSpreadsheet,
  FileText,
  Highlighter,
  Plus,
  Stamp,
  Trash2,
} from 'lucide-react';
import { convertPdfToOfflineDocx } from '../core/browserPdfOps';
import {
  addRealPdfAnnotations,
  applyWhiteoutAndTextBox,
  extractReverseOrOddEvenPages,
  generateTablePdfFromData,
  inspectPdf,
  stampVectorSealOnPdf,
  type PageSizePreset,
  type PdfAnnotationSpec,
  type PdfAnnotationSubtype,
  type ReverseOddEvenMode,
  type VectorStampPlacement,
  type VectorStampPreset,
  type WhiteoutPatchSpec,
} from '../core/pdfEngine';
import { createPrivacyReceipt, formatBytes, type PrivacyReceipt } from '../core/privacyProof';
import type { LoadedPdfFile, SessionReceiptEntry, ToastTone } from '../types/session';
import { triggerFileDownload, triggerPdfDownload } from '../utils/download';
import { PrivacyReceiptPanel } from './PrivacyReceiptPanel';
import type { ToolId } from './toolRegistry';
import { ActionButton } from './ui/ActionButton';

interface ToolsV40CorePanelsProps {
  activeToolId: ToolId;
  primaryFile: LoadedPdfFile | null;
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

const DEMO_CSV_SAMPLE = `Invoice No,Client Name,Service Description,GSTIN,Amount (INR),Status
INV-2026-01,Aarav Tech Pvt Ltd,Offline PDF Vault License,27AABCA1234F1Z5,14500,Paid
INV-2026-02,Sahyadri Logistics,Batch Bates & Redaction Suite,27AADCS9876K1Z2,22800,Paid
INV-2026-03,Deccan Legal LLP,Annual Compliance Audit Pack,27AAECD5541M1Z8,31200,Pending
INV-2026-04,Konkan Foods Co-op,Invoice Table Extraction Setup,27AABCK4420R1Z1,9400,Paid`;

const DEMO_JSON_SAMPLE = JSON.stringify(
  [
    { Module: 'Reverse & Odd/Even', Engine: 'pdf-lib', Mode: '100% Local', Latency: '12 ms' },
    { Module: 'Vector Stamp Studio', Engine: 'pdf-lib', Mode: '100% Local', Latency: '18 ms' },
    { Module: 'PDF to DOCX OOXML', Engine: 'pdfjs + JSZip', Mode: '100% Local', Latency: '45 ms' },
    { Module: 'AcroForm Mail-Merge', Engine: 'pdf-lib + JSZip', Mode: '100% Local', Latency: '62 ms' },
  ],
  null,
  2
);

export const ToolsV40CorePanels: React.FC<ToolsV40CorePanelsProps> = ({
  activeToolId,
  primaryFile,
  onChainOutput,
  onRecordReceipt,
  onNotify,
}) => {
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<PdfOutputState | null>(null);

  // 1. Reverse & Odd/Even
  const [orderMode, setOrderMode] = useState<ReverseOddEvenMode>('reverse');

  // 2. Vector Stamp Studio
  const [stampPreset, setStampPreset] = useState<VectorStampPreset>('APPROVED');
  const [stampCustom, setStampCustom] = useState('CHECKED & OK');
  const [stampSubText, setStampSubText] = useState('VERIFIED OFFLINE · 2026');
  const [stampPlacement, setStampPlacement] = useState<VectorStampPlacement>('top-right');
  const [stampColor, setStampColor] = useState('#15803d');
  const [stampAngle, setStampAngle] = useState(-14);
  const [stampOpacity, setStampOpacity] = useState(0.84);
  const [stampPages, setStampPages] = useState('');

  // 3. PDF -> DOCX & Text
  const [docxTitle, setDocxTitle] = useState('');
  const [docxPageBreaks, setDocxPageBreaks] = useState(true);
  const [docxPageHeaders, setDocxPageHeaders] = useState(false);
  const [docxResult, setDocxResult] = useState<{
    docxBytes: Uint8Array;
    cleanText: string;
    pageCount: number;
    paragraphCount: number;
    wordCount: number;
    baseName: string;
  } | null>(null);

  // 4. CSV / JSON -> Styled PDF
  const [tableInput, setTableInput] = useState(DEMO_CSV_SAMPLE);
  const [tableTitle, setTableTitle] = useState('Quarterly Invoice Ledger');
  const [tablePreset, setTablePreset] = useState<PageSizePreset>('A4');
  const [tableLandscape, setTableLandscape] = useState(false);
  const [tableZebra, setTableZebra] = useState(true);

  // 5. Real ISO Annotator
  const [annots, setAnnots] = useState<PdfAnnotationSpec[]>([
    {
      subtype: 'Highlight',
      pageNumber: 1,
      x: 64,
      y: 510,
      width: 240,
      height: 22,
      colorHex: '#facc15',
      author: 'PocketPDF Reviewer',
      contents: 'Key section reviewed offline',
    },
  ]);

  // 6. Whiteout & Text Box
  const [patches, setPatches] = useState<WhiteoutPatchSpec[]>([
    {
      pageNumber: 1,
      x: 64,
      y: 460,
      width: 340,
      height: 26,
      fillHex: '#ffffff',
      borderHex: '#cbd5e1',
      replacementText: 'Updated Local Revision — Verified Offline',
      textColorHex: '#0f172a',
      fontSize: 11,
      bold: true,
    },
  ]);

  const baseName = primaryFile ? primaryFile.name.replace(/\.pdf$/i, '') : 'document';

  const commitPdfResult = async (
    operation: string,
    inputBytes: Uint8Array,
    resultBytes: Uint8Array,
    filename: string,
    startTime: number,
    notes: string[]
  ) => {
    const outInfo = await inspectPdf(resultBytes);
    const receipt = await createPrivacyReceipt({
      operation,
      inputBuffers: [inputBytes],
      outputBuffer: resultBytes,
      inputPageCount: primaryFile?.inspection.pageCount ?? 0,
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
    onNotify('success', `${operation} Complete`, `${filename} generated 100% locally.`);
  };

  /* ---- Handlers ---- */

  const handleRunReverseOddEven = async () => {
    if (!primaryFile) {
      setError('Load a PDF document first.');
      return;
    }
    setRunning(true);
    setError(null);
    setOutput(null);
    const t0 = performance.now();
    try {
      const res = await extractReverseOrOddEvenPages(primaryFile.bytes, orderMode);
      await commitPdfResult(
        'Reverse / Odd-Even Extract',
        primaryFile.bytes,
        res.bytes,
        `${baseName}_${orderMode}.pdf`,
        t0,
        [
          `Mode: ${res.mode} (${res.outputPageCount} of ${res.sourcePageCount} pages)`,
          `Selected order: ${res.selectedPages1Based.slice(0, 16).join(', ')}${res.selectedPages1Based.length > 16 ? '…' : ''}`,
        ]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reorder/extract pages.');
    } finally {
      setRunning(false);
    }
  };

  const handleRunVectorStamp = async () => {
    if (!primaryFile) {
      setError('Load a PDF document first.');
      return;
    }
    setRunning(true);
    setError(null);
    setOutput(null);
    const t0 = performance.now();
    try {
      const res = await stampVectorSealOnPdf(primaryFile.bytes, {
        preset: stampPreset,
        customText: stampCustom,
        subText: stampSubText,
        colorHex: stampColor,
        placement: stampPlacement,
        angleDeg: stampAngle,
        opacity: stampOpacity,
        pageRangeExpr: stampPages,
      });
      await commitPdfResult(
        'Vector Stamp & Seal Studio',
        primaryFile.bytes,
        res.bytes,
        `${baseName}_stamped.pdf`,
        t0,
        [`Vector seal "${res.label}" stamped across ${res.stampedPages} page(s).`]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to stamp vector seal.');
    } finally {
      setRunning(false);
    }
  };

  const handleRunPdfToDocx = async () => {
    if (!primaryFile) {
      setError('Load a PDF document first.');
      return;
    }
    setRunning(true);
    setError(null);
    setDocxResult(null);
    try {
      const res = await convertPdfToOfflineDocx(primaryFile.bytes, {
        title: docxTitle.trim() || baseName,
        includePageBreaks: docxPageBreaks,
        includePageHeaders: docxPageHeaders,
      });
      setDocxResult({ ...res, baseName });
      onNotify(
        'success',
        'Offline .DOCX Built Locally',
        `${res.paragraphCount} paragraphs · ${res.wordCount} words across ${res.pageCount} page(s).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to convert PDF to DOCX.');
    } finally {
      setRunning(false);
    }
  };

  const handleRunTableToPdf = async () => {
    setRunning(true);
    setError(null);
    setOutput(null);
    const t0 = performance.now();
    try {
      const res = await generateTablePdfFromData(tableInput, {
        title: tableTitle,
        preset: tablePreset,
        landscape: tableLandscape,
        zebraStripes: tableZebra,
      });
      const inputBytes = new TextEncoder().encode(tableInput);
      const slug = (tableTitle || 'table-report').toLowerCase().replace(/[^a-z0-9]+/g, '-');
      await commitPdfResult(
        'CSV/JSON Table → Styled PDF',
        inputBytes,
        res.bytes,
        `${slug}.pdf`,
        t0,
        [
          `Detected ${res.detectedFormat.toUpperCase()}: ${res.rowCount} rows × ${res.columnCount} columns`,
          `Auto-paginated across ${res.pageCount} vector PDF page(s).`,
        ]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate PDF table.');
    } finally {
      setRunning(false);
    }
  };

  const handleRunAnnotator = async () => {
    if (!primaryFile) {
      setError('Load a PDF document first.');
      return;
    }
    setRunning(true);
    setError(null);
    setOutput(null);
    const t0 = performance.now();
    try {
      const res = await addRealPdfAnnotations(primaryFile.bytes, annots);
      await commitPdfResult(
        'ISO PDF Annotator',
        primaryFile.bytes,
        res.bytes,
        `${baseName}_annotated.pdf`,
        t0,
        [
          `Embedded ${res.addedCount} native ISO /Annots entries on page(s): ${res.pagesTouched.join(', ')}.`,
        ]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to write PDF annotations.');
    } finally {
      setRunning(false);
    }
  };

  const handleRunWhiteout = async () => {
    if (!primaryFile) {
      setError('Load a PDF document first.');
      return;
    }
    setRunning(true);
    setError(null);
    setOutput(null);
    const t0 = performance.now();
    try {
      const res = await applyWhiteoutAndTextBox(primaryFile.bytes, patches);
      await commitPdfResult(
        'Whiteout & Replacement Text Box',
        primaryFile.bytes,
        res.bytes,
        `${baseName}_whiteout.pdf`,
        t0,
        [`Applied ${res.patchesApplied} opaque vector whiteout/text patch(es).`]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to apply whiteout patches.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* 1. Reverse & Odd/Even Page Extractor */}
      {activeToolId === 'reverseOddEven' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {(
              [
                { id: 'reverse', label: 'Reverse All Pages', desc: 'Flip order N → 1 for upside-down scans' },
                { id: 'odd', label: 'Odd Pages Only (1, 3, 5…)', desc: 'Front sheets for manual duplex printing' },
                { id: 'even', label: 'Even Pages Only (2, 4, 6…)', desc: 'Back sheets in ascending order' },
                { id: 'even-reverse', label: 'Even Pages Reversed', desc: 'Ready to re-feed tray for duplex backs' },
                { id: 'odd-reverse', label: 'Odd Pages Reversed', desc: 'Descending odd sheet sequence' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setOrderMode(opt.id)}
                className={`text-left rounded-xl border p-3.5 transition-colors ${
                  orderMode === opt.id
                    ? 'border-[#00E5FF] bg-[#00E5FF]/12 text-slate-50'
                    : 'border-slate-800 bg-[#050816]/80 text-slate-300 hover:border-slate-700'
                }`}
              >
                <p className="text-sm font-semibold">{opt.label}</p>
                <p className="text-xs text-slate-400 mt-1">{opt.desc}</p>
              </button>
            ))}
          </div>
          <div className="flex justify-end pt-2 border-t border-slate-800/80">
            <ActionButton
              variant="primary"
              size="lg"
              loading={running}
              icon={<ArrowUpDown className="w-4 h-4" />}
              onClick={handleRunReverseOddEven}
            >
              Extract & Reorder Pages
            </ActionButton>
          </div>
        </div>
      )}

      {/* 2. Custom Vector Stamp & Seal Studio */}
      {activeToolId === 'vectorStampStudio' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'APPROVED', color: '#15803d' },
                { id: 'CONFIDENTIAL', color: '#b91c1c' },
                { id: 'PAID', color: '#0f766e' },
                { id: 'DRAFT', color: '#1d4ed8' },
                { id: 'VOID', color: '#991b1b' },
                { id: 'VERIFIED', color: '#6d28d9' },
                { id: 'CUSTOM', color: '#0369a1' },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setStampPreset(p.id);
                  setStampColor(p.color);
                }}
                className={`min-h-[38px] px-3 rounded-xl border text-xs font-semibold transition-colors ${
                  stampPreset === p.id
                    ? 'border-[#00E5FF] bg-[#00E5FF]/15 text-[#00E5FF]'
                    : 'border-slate-800 bg-[#050816] text-slate-300 hover:border-slate-700'
                }`}
              >
                {p.id}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {stampPreset === 'CUSTOM' && (
              <label className="space-y-1 text-xs text-slate-300">
                <span>Custom Stamp Title</span>
                <input
                  type="text"
                  value={stampCustom}
                  onChange={(e) => setStampCustom(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm text-slate-100"
                />
              </label>
            )}
            <label className="space-y-1 text-xs text-slate-300">
              <span>Subtitle / Date / Initials (Optional)</span>
              <input
                type="text"
                value={stampSubText}
                onChange={(e) => setStampSubText(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm text-slate-100"
              />
            </label>
            <label className="space-y-1 text-xs text-slate-300">
              <span>Placement</span>
              <select
                value={stampPlacement}
                onChange={(e) => setStampPlacement(e.target.value as VectorStampPlacement)}
                className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm text-slate-100"
              >
                <option value="top-right">Top Right</option>
                <option value="top-left">Top Left</option>
                <option value="bottom-right">Bottom Right</option>
                <option value="bottom-left">Bottom Left</option>
                <option value="center">Center Page</option>
              </select>
            </label>
            <label className="space-y-1 text-xs text-slate-300">
              <span>Ink Color</span>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={stampColor}
                  onChange={(e) => setStampColor(e.target.value)}
                  className="h-[42px] w-12 rounded-lg border border-slate-700 bg-[#050816] p-1"
                />
                <span className="font-mono text-xs text-slate-400">{stampColor}</span>
              </div>
            </label>
            <label className="space-y-1 text-xs text-slate-300">
              <span>Angle ({stampAngle}°)</span>
              <input
                type="range"
                min={-35}
                max={35}
                value={stampAngle}
                onChange={(e) => setStampAngle(Number(e.target.value))}
                className="w-full accent-[#00E5FF]"
              />
            </label>
            <label className="space-y-1 text-xs text-slate-300">
              <span>Opacity ({Math.round(stampOpacity * 100)}%)</span>
              <input
                type="range"
                min={20}
                max={100}
                value={Math.round(stampOpacity * 100)}
                onChange={(e) => setStampOpacity(Number(e.target.value) / 100)}
                className="w-full accent-[#00E5FF]"
              />
            </label>
            <label className="space-y-1 text-xs text-slate-300">
              <span>Pages (blank = all, e.g. 1-2, 4)</span>
              <input
                type="text"
                value={stampPages}
                onChange={(e) => setStampPages(e.target.value)}
                placeholder="All pages"
                className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm text-slate-100"
              />
            </label>
          </div>

          <div className="flex justify-end pt-2 border-t border-slate-800/80">
            <ActionButton
              variant="primary"
              size="lg"
              loading={running}
              icon={<Stamp className="w-4 h-4" />}
              onClick={handleRunVectorStamp}
            >
              Stamp Vector Seal
            </ActionButton>
          </div>
        </div>
      )}

      {/* 3. PDF -> Word-Ready (.docx) & Clean Text */}
      {activeToolId === 'pdfToDocx' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 text-xs text-slate-300">
              <span>Word Document Title (Optional)</span>
              <input
                type="text"
                value={docxTitle}
                onChange={(e) => setDocxTitle(e.target.value)}
                placeholder={baseName}
                className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm text-slate-100"
              />
            </label>
            <div className="flex flex-wrap items-center gap-4 pt-4 text-xs text-slate-300">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={docxPageBreaks}
                  onChange={(e) => setDocxPageBreaks(e.target.checked)}
                  className="accent-[#00E5FF]"
                />
                <span>Insert page breaks between PDF pages</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={docxPageHeaders}
                  onChange={(e) => setDocxPageHeaders(e.target.checked)}
                  className="accent-[#00E5FF]"
                />
                <span>Add Page headings</span>
              </label>
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t border-slate-800/80">
            <ActionButton
              variant="primary"
              size="lg"
              loading={running}
              icon={<FileText className="w-4 h-4" />}
              onClick={handleRunPdfToDocx}
            >
              Build Offline Word (.docx) & .txt
            </ActionButton>
          </div>

          {docxResult && (
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/20 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-emerald-300">
                    OOXML Word Archive Ready ({formatBytes(docxResult.docxBytes.byteLength)})
                  </p>
                  <p className="text-xs text-slate-300 font-mono tabular-nums">
                    {docxResult.pageCount} page(s) · {docxResult.paragraphCount} paragraphs ·{' '}
                    {docxResult.wordCount} words
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <ActionButton
                    variant="primary"
                    size="sm"
                    icon={<Download className="w-4 h-4" />}
                    onClick={() =>
                      triggerFileDownload(
                        docxResult.docxBytes,
                        `${docxResult.baseName}.docx`,
                        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
                      )
                    }
                  >
                    Download .docx
                  </ActionButton>
                  <ActionButton
                    variant="secondary"
                    size="sm"
                    icon={<Download className="w-4 h-4" />}
                    onClick={() =>
                      triggerFileDownload(
                        new TextEncoder().encode(docxResult.cleanText),
                        `${docxResult.baseName}.txt`,
                        'text/plain;charset=utf-8'
                      )
                    }
                  >
                    Download .txt
                  </ActionButton>
                </div>
              </div>
              <pre className="max-h-48 overflow-auto rounded-lg border border-slate-800 bg-[#050816] p-3 text-xs text-slate-300 whitespace-pre-wrap font-mono">
                {docxResult.cleanText.slice(0, 1400) || '[No selectable text extracted]'}
              </pre>
            </div>
          )}
        </div>
      )}

      {/* 4. CSV / JSON Table -> Styled PDF Generator */}
      {activeToolId === 'csvJsonToPdf' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setTableInput(DEMO_CSV_SAMPLE)}
                className="min-h-[36px] px-3 rounded-lg border border-slate-700 bg-[#050816] text-xs font-medium text-slate-200 hover:border-[#00E5FF]/60"
              >
                Load Demo CSV
              </button>
              <button
                type="button"
                onClick={() => setTableInput(DEMO_JSON_SAMPLE)}
                className="min-h-[36px] px-3 rounded-lg border border-slate-700 bg-[#050816] text-xs font-medium text-slate-200 hover:border-[#00E5FF]/60"
              >
                Load Demo JSON
              </button>
              <label className="inline-flex items-center min-h-[36px] px-3 rounded-lg border border-slate-700 bg-[#050816] text-xs font-medium text-[#00E5FF] cursor-pointer hover:border-[#00E5FF]">
                <span>Upload .csv / .json</span>
                <input
                  type="file"
                  accept=".csv,.json,text/csv,application/json"
                  className="sr-only"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      const txt = await file.text();
                      setTableInput(txt);
                      setTableTitle(file.name.replace(/\.(csv|json)$/i, ''));
                    }
                    e.target.value = '';
                  }}
                />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1 text-xs text-slate-300">
              <span>Report Title</span>
              <input
                type="text"
                value={tableTitle}
                onChange={(e) => setTableTitle(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm text-slate-100"
              />
            </label>
            <label className="space-y-1 text-xs text-slate-300">
              <span>Page Size</span>
              <select
                value={tablePreset}
                onChange={(e) => setTablePreset(e.target.value as PageSizePreset)}
                className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm text-slate-100"
              >
                <option value="A4">A4</option>
                <option value="LETTER">US Letter</option>
                <option value="LEGAL">US Legal</option>
                <option value="A5">A5</option>
              </select>
            </label>
            <div className="flex flex-wrap items-center gap-4 pt-5 text-xs text-slate-300">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={tableLandscape}
                  onChange={(e) => setTableLandscape(e.target.checked)}
                  className="accent-[#00E5FF]"
                />
                <span>Landscape</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={tableZebra}
                  onChange={(e) => setTableZebra(e.target.checked)}
                  className="accent-[#00E5FF]"
                />
                <span>Zebra Stripes</span>
              </label>
            </div>
          </div>

          <label className="block space-y-1 text-xs text-slate-300">
            <span>CSV or JSON Array Input</span>
            <textarea
              rows={7}
              value={tableInput}
              onChange={(e) => setTableInput(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-[#050816] p-3 text-xs font-mono text-slate-100 focus:border-[#00E5FF] focus:outline-none"
            />
          </label>

          <div className="flex justify-end pt-2 border-t border-slate-800/80">
            <ActionButton
              variant="primary"
              size="lg"
              loading={running}
              icon={<FileSpreadsheet className="w-4 h-4" />}
              onClick={handleRunTableToPdf}
            >
              Generate Styled Table PDF
            </ActionButton>
          </div>
        </div>
      )}

      {/* 5. Real Highlight, Underline, Strikeout & Sticky-Note Annotator */}
      {activeToolId === 'realAnnotator' && (
        <div className="space-y-4">
          <p className="text-xs text-slate-400">
            Creates authentic ISO 32000 <code className="font-mono text-slate-200">/Annots</code>{' '}
            dictionaries readable in Adobe Acrobat, Chrome, Apple Preview, and PocketPDF Reader.
            PDF coordinates start at bottom-left <code className="font-mono">(0, 0)</code>.
          </p>

          <div className="space-y-3">
            {annots.map((item, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-slate-800 bg-[#050816]/85 p-3.5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#00E5FF]">
                    Annotation #{idx + 1}
                  </span>
                  {annots.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setAnnots((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label={`Remove annotation ${idx + 1}`}
                      className="text-xs text-slate-400 hover:text-rose-400 inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Remove
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 text-xs">
                  <label className="space-y-1 text-slate-300 col-span-2 sm:col-span-2">
                    <span>Type</span>
                    <select
                      value={item.subtype}
                      onChange={(e) => {
                        const subtype = e.target.value as PdfAnnotationSubtype;
                        setAnnots((prev) =>
                          prev.map((a, i) => (i === idx ? { ...a, subtype } : a))
                        );
                      }}
                      className="w-full min-h-[38px] rounded-lg border border-slate-700 bg-[#0b1229] px-2.5 text-slate-100"
                    >
                      <option value="Highlight">Highlight (/Highlight)</option>
                      <option value="Underline">Underline (/Underline)</option>
                      <option value="StrikeOut">Strikeout (/StrikeOut)</option>
                      <option value="Text">Sticky Note (/Text)</option>
                    </select>
                  </label>
                  <label className="space-y-1 text-slate-300">
                    <span>Page</span>
                    <input
                      type="number"
                      min={1}
                      max={primaryFile?.inspection.pageCount ?? 999}
                      value={item.pageNumber}
                      onChange={(e) =>
                        setAnnots((prev) =>
                          prev.map((a, i) =>
                            i === idx ? { ...a, pageNumber: Number(e.target.value) || 1 } : a
                          )
                        )
                      }
                      className="w-full min-h-[38px] rounded-lg border border-slate-700 bg-[#0b1229] px-2.5 text-slate-100 font-mono"
                    />
                  </label>
                  <label className="space-y-1 text-slate-300">
                    <span>X (pt)</span>
                    <input
                      type="number"
                      value={item.x}
                      onChange={(e) =>
                        setAnnots((prev) =>
                          prev.map((a, i) => (i === idx ? { ...a, x: Number(e.target.value) } : a))
                        )
                      }
                      className="w-full min-h-[38px] rounded-lg border border-slate-700 bg-[#0b1229] px-2.5 text-slate-100 font-mono"
                    />
                  </label>
                  <label className="space-y-1 text-slate-300">
                    <span>Y (pt)</span>
                    <input
                      type="number"
                      value={item.y}
                      onChange={(e) =>
                        setAnnots((prev) =>
                          prev.map((a, i) => (i === idx ? { ...a, y: Number(e.target.value) } : a))
                        )
                      }
                      className="w-full min-h-[38px] rounded-lg border border-slate-700 bg-[#0b1229] px-2.5 text-slate-100 font-mono"
                    />
                  </label>
                  <label className="space-y-1 text-slate-300">
                    <span>Width × H</span>
                    <div className="flex gap-1">
                      <input
                        type="number"
                        value={item.width}
                        onChange={(e) =>
                          setAnnots((prev) =>
                            prev.map((a, i) =>
                              i === idx ? { ...a, width: Number(e.target.value) } : a
                            )
                          )
                        }
                        className="w-1/2 min-h-[38px] rounded-lg border border-slate-700 bg-[#0b1229] px-1.5 text-slate-100 font-mono"
                      />
                      <input
                        type="number"
                        value={item.height}
                        onChange={(e) =>
                          setAnnots((prev) =>
                            prev.map((a, i) =>
                              i === idx ? { ...a, height: Number(e.target.value) } : a
                            )
                          )
                        }
                        className="w-1/2 min-h-[38px] rounded-lg border border-slate-700 bg-[#0b1229] px-1.5 text-slate-100 font-mono"
                      />
                    </div>
                  </label>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <label className="space-y-1 text-slate-300 sm:col-span-2">
                    <span>Comment / Note Text</span>
                    <input
                      type="text"
                      value={item.contents ?? ''}
                      onChange={(e) =>
                        setAnnots((prev) =>
                          prev.map((a, i) => (i === idx ? { ...a, contents: e.target.value } : a))
                        )
                      }
                      className="w-full min-h-[38px] rounded-lg border border-slate-700 bg-[#0b1229] px-2.5 text-slate-100"
                    />
                  </label>
                  <label className="space-y-1 text-slate-300">
                    <span>Author & Color</span>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={item.author ?? ''}
                        onChange={(e) =>
                          setAnnots((prev) =>
                            prev.map((a, i) => (i === idx ? { ...a, author: e.target.value } : a))
                          )
                        }
                        className="flex-1 min-h-[38px] rounded-lg border border-slate-700 bg-[#0b1229] px-2.5 text-slate-100"
                      />
                      <input
                        type="color"
                        value={item.colorHex || '#facc15'}
                        onChange={(e) =>
                          setAnnots((prev) =>
                            prev.map((a, i) => (i === idx ? { ...a, colorHex: e.target.value } : a))
                          )
                        }
                        className="h-[38px] w-10 rounded-lg border border-slate-700 bg-[#0b1229] p-0.5"
                      />
                    </div>
                  </label>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
            <ActionButton
              variant="secondary"
              size="sm"
              icon={<Plus className="w-4 h-4" />}
              onClick={() =>
                setAnnots((prev) => [
                  ...prev,
                  {
                    subtype: 'Text',
                    pageNumber: 1,
                    x: 420,
                    y: 720,
                    width: 24,
                    height: 24,
                    colorHex: '#f59e0b',
                    author: 'PocketPDF Reviewer',
                    contents: 'Review note added locally',
                  },
                ])
              }
            >
              Add Annotation
            </ActionButton>
            <ActionButton
              variant="primary"
              size="lg"
              loading={running}
              icon={<Highlighter className="w-4 h-4" />}
              onClick={handleRunAnnotator}
            >
              Embed ISO Annotations
            </ActionButton>
          </div>
        </div>
      )}

      {/* 6. PDF Whiteout Eraser & Replacement Text Box */}
      {activeToolId === 'whiteoutTextBox' && (
        <div className="space-y-4">
          <p className="text-xs text-slate-400">
            Cover outdated figures or typos with an opaque vector patch and type clean replacement
            text directly on top.
          </p>

          <div className="space-y-3">
            {patches.map((p, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-slate-800 bg-[#050816]/85 p-3.5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#00E5FF]">Patch #{idx + 1}</span>
                  {patches.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setPatches((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-xs text-slate-400 hover:text-rose-400 inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Remove
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
                  <label className="space-y-1 text-slate-300">
                    <span>Page</span>
                    <input
                      type="number"
                      min={1}
                      value={p.pageNumber}
                      onChange={(e) =>
                        setPatches((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, pageNumber: Number(e.target.value) || 1 } : item
                          )
                        )
                      }
                      className="w-full min-h-[38px] rounded-lg border border-slate-700 bg-[#0b1229] px-2.5 text-slate-100 font-mono"
                    />
                  </label>
                  <label className="space-y-1 text-slate-300">
                    <span>X (pt)</span>
                    <input
                      type="number"
                      value={p.x}
                      onChange={(e) =>
                        setPatches((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, x: Number(e.target.value) } : item
                          )
                        )
                      }
                      className="w-full min-h-[38px] rounded-lg border border-slate-700 bg-[#0b1229] px-2.5 text-slate-100 font-mono"
                    />
                  </label>
                  <label className="space-y-1 text-slate-300">
                    <span>Y (pt)</span>
                    <input
                      type="number"
                      value={p.y}
                      onChange={(e) =>
                        setPatches((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, y: Number(e.target.value) } : item
                          )
                        )
                      }
                      className="w-full min-h-[38px] rounded-lg border border-slate-700 bg-[#0b1229] px-2.5 text-slate-100 font-mono"
                    />
                  </label>
                  <label className="space-y-1 text-slate-300">
                    <span>Width (pt)</span>
                    <input
                      type="number"
                      value={p.width}
                      onChange={(e) =>
                        setPatches((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, width: Number(e.target.value) } : item
                          )
                        )
                      }
                      className="w-full min-h-[38px] rounded-lg border border-slate-700 bg-[#0b1229] px-2.5 text-slate-100 font-mono"
                    />
                  </label>
                  <label className="space-y-1 text-slate-300">
                    <span>Height (pt)</span>
                    <input
                      type="number"
                      value={p.height}
                      onChange={(e) =>
                        setPatches((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, height: Number(e.target.value) } : item
                          )
                        )
                      }
                      className="w-full min-h-[38px] rounded-lg border border-slate-700 bg-[#0b1229] px-2.5 text-slate-100 font-mono"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs">
                  <label className="space-y-1 text-slate-300 sm:col-span-2">
                    <span>Replacement Text (leave blank for pure whiteout)</span>
                    <input
                      type="text"
                      value={p.replacementText ?? ''}
                      onChange={(e) =>
                        setPatches((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, replacementText: e.target.value } : item
                          )
                        )
                      }
                      className="w-full min-h-[38px] rounded-lg border border-slate-700 bg-[#0b1229] px-2.5 text-slate-100"
                    />
                  </label>
                  <label className="space-y-1 text-slate-300">
                    <span>Font Size (pt)</span>
                    <input
                      type="number"
                      min={6}
                      max={36}
                      value={p.fontSize ?? 11}
                      onChange={(e) =>
                        setPatches((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, fontSize: Number(e.target.value) || 11 } : item
                          )
                        )
                      }
                      className="w-full min-h-[38px] rounded-lg border border-slate-700 bg-[#0b1229] px-2.5 text-slate-100 font-mono"
                    />
                  </label>
                  <label className="space-y-1 text-slate-300">
                    <span>Patch Fill / Ink</span>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={p.fillHex || '#ffffff'}
                        onChange={(e) =>
                          setPatches((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, fillHex: e.target.value } : item
                            )
                          )
                        }
                        title="Patch fill color"
                        className="h-[38px] w-10 rounded-lg border border-slate-700 bg-[#0b1229] p-0.5"
                      />
                      <input
                        type="color"
                        value={p.textColorHex || '#0f172a'}
                        onChange={(e) =>
                          setPatches((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, textColorHex: e.target.value } : item
                            )
                          )
                        }
                        title="Replacement text color"
                        className="h-[38px] w-10 rounded-lg border border-slate-700 bg-[#0b1229] p-0.5"
                      />
                    </div>
                  </label>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
            <ActionButton
              variant="secondary"
              size="sm"
              icon={<Plus className="w-4 h-4" />}
              onClick={() =>
                setPatches((prev) => [
                  ...prev,
                  {
                    pageNumber: 1,
                    x: 64,
                    y: 420,
                    width: 240,
                    height: 22,
                    fillHex: '#ffffff',
                    replacementText: '',
                    textColorHex: '#0f172a',
                    fontSize: 11,
                  },
                ])
              }
            >
              Add Whiteout Patch
            </ActionButton>
            <ActionButton
              variant="primary"
              size="lg"
              loading={running}
              icon={<Eraser className="w-4 h-4" />}
              onClick={handleRunWhiteout}
            >
              Apply Whiteout & Text
            </ActionButton>
          </div>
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
