import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Contrast,
  Download,
  EyeOff,
  FileMinus2,
  FileSpreadsheet,
  Regex,
  ScanSearch,
  ShieldCheck,
  Sparkles,
  Table2,
  Trash2,
} from 'lucide-react';
import {
  convertPdfToGrayscalePrint,
  createDemoPiiInvoicePdf,
  extractPdfSpatialText,
  scanPdfBlankAndDuplicatePages,
  trueRasterizedRedaction,
  type BlankDupScanReport,
} from '../core/browserPdfOps';
import { deletePages, inspectPdf } from '../core/pdfEngine';
import {
  REGEX_PRESETS,
  createDemoBlankAndDupPdf,
  createDemoFinancialTablePdf,
  extractRegexMatchesFromPages,
  extractTablesFromSpatialPages,
  tableToCsv,
  type ExtractedTable,
  type GrayscalePrintMode,
  type RegexExtractionReport,
} from '../core/pdfEngineV32';
import { createPrivacyReceipt, formatBytes, type PrivacyReceipt } from '../core/privacyProof';
import type { LoadedPdfFile, SessionReceiptEntry, ToastTone } from '../types/session';
import { triggerFileDownload, triggerPdfDownload } from '../utils/download';
import { PrivacyReceiptPanel } from './PrivacyReceiptPanel';
import type { ToolId } from './toolRegistry';
import { ActionButton } from './ui/ActionButton';
import { StatusBadge } from './ui/StatusBadge';

export const V32_TOOL_IDS: ToolId[] = [
  'tableExtractor',
  'blankDupCleaner',
  'grayscalePrint',
  'regexStudio',
];

interface ToolsV32PanelsProps {
  activeToolId: ToolId;
  primaryFile: LoadedPdfFile | null;
  onLoadCustomDemoPdfs: (
    items: Array<{ name: string; bytes: Uint8Array; isDemo: boolean }>
  ) => Promise<void>;
  onChainOutput: (bytes: Uint8Array, name: string) => Promise<void>;
  onRecordReceipt: (entry: SessionReceiptEntry) => void;
  onNotify: (tone: ToastTone, title: string, detail?: string) => void;
}

interface PdfResultBundle {
  bytes: Uint8Array;
  filename: string;
  receipt: PrivacyReceipt;
  extraNotes?: string[];
}

export const ToolsV32Panels: React.FC<ToolsV32PanelsProps> = ({
  activeToolId,
  primaryFile,
  onLoadCustomDemoPdfs,
  onChainOutput,
  onRecordReceipt,
  onNotify,
}) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pdfResult, setPdfResult] = useState<PdfResultBundle | null>(null);

  // Tool 39: Table -> CSV / JSON
  const [tables, setTables] = useState<ExtractedTable[] | null>(null);
  const [tableScanMs, setTableScanMs] = useState<number | null>(null);

  // Tool 40: Blank & Duplicate Cleaner
  const [blankThreshold, setBlankThreshold] = useState<number>(0.0035);
  const [scanReport, setScanReport] = useState<BlankDupScanReport | null>(null);
  const [selectedToRemove, setSelectedToRemove] = useState<number[]>([]);

  // Tool 41: Grayscale & Ink-Saver Print
  const [printMode, setPrintMode] = useState<GrayscalePrintMode>('ink-saver');
  const [printQualityPreset, setPrintQualityPreset] = useState<'balanced' | 'crisp'>('balanced');

  // Tool 42: Regex Extractor & Redactor
  const [regexPresetId, setRegexPresetId] = useState<string>('currency');
  const [regexPattern, setRegexPattern] = useState<string>(
    REGEX_PRESETS.find((p) => p.id === 'currency')?.pattern ?? ''
  );
  const [regexFlags, setRegexFlags] = useState<string>('gi');
  const [regexReport, setRegexReport] = useState<RegexExtractionReport | null>(null);
  const [redactionVerifiedClean, setRedactionVerifiedClean] = useState<{
    clean: boolean;
    boxesPainted: number;
    checkedCount: number;
    leakedTerms: string[];
  } | null>(null);

  // Reset transient results when switching tools or active PDF
  useEffect(() => {
    setError(null);
    setPdfResult(null);
    setTables(null);
    setTableScanMs(null);
    setScanReport(null);
    setSelectedToRemove([]);
    setRegexReport(null);
    setRedactionVerifiedClean(null);
  }, [activeToolId, primaryFile?.id]);

  const baseName = primaryFile
    ? primaryFile.name.replace(/\.pdf$/i, '')
    : 'pocketpdf-document';

  const commitPdfOutput = async (params: {
    operation: string;
    inputBuffers: Uint8Array[];
    outputBytes: Uint8Array;
    filename: string;
    durationMs: number;
    inputPageCount?: number;
    extraNotes?: string[];
  }) => {
    const outInfo = await inspectPdf(params.outputBytes);
    const receipt = await createPrivacyReceipt({
      operation: params.operation,
      inputBuffers: params.inputBuffers,
      outputBuffer: params.outputBytes,
      durationMs: params.durationMs,
      inputPageCount: params.inputPageCount,
      outputPageCount: outInfo.pageCount,
    });
    const bundle: PdfResultBundle = {
      bytes: params.outputBytes,
      filename: params.filename,
      receipt,
      extraNotes: params.extraNotes,
    };
    setPdfResult(bundle);
    onRecordReceipt({
      id: `receipt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      filename: params.filename,
      bytes: params.outputBytes,
      receipt,
      extraNotes: params.extraNotes,
    });
    onNotify(
      'success',
      `${params.operation} Complete`,
      `Processed locally in ${receipt.durationMs.toFixed(1)} ms · 0 bytes uploaded.`
    );
  };

  // ============================================================================
  // Tool 39: PDF Table -> CSV & JSON Extractor
  // ============================================================================
  const handleLoadDemoTablePdf = async () => {
    setError(null);
    setBusy(true);
    try {
      const bytes = await createDemoFinancialTablePdf();
      await onLoadCustomDemoPdfs([
        { name: 'Demo-Financial-Ledger-Tables.pdf', bytes, isDemo: true },
      ]);
      onNotify(
        'success',
        'Demo Ledger PDF Loaded',
        '1-page synthetic expense & budget table PDF ready offline.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate demo table PDF.');
    } finally {
      setBusy(false);
    }
  };

  const handleExtractTables = async () => {
    if (!primaryFile) {
      setError('Load a PDF document or tap "Load Demo Financial Table PDF" first.');
      return;
    }
    setError(null);
    setBusy(true);
    const t0 = performance.now();
    try {
      const extracted = await extractPdfSpatialText(primaryFile.bytes);
      const found = extractTablesFromSpatialPages(
        extracted.pages.map((p) => ({ pageNumber: p.pageNumber, items: p.items }))
      );
      setTables(found);
      const elapsed = Number((performance.now() - t0).toFixed(1));
      setTableScanMs(elapsed);
      onNotify(
        found.length > 0 ? 'success' : 'info',
        found.length > 0
          ? `Detected ${found.length} Table${found.length === 1 ? '' : 's'}`
          : 'No Multi-Column Tables Detected',
        `Scanned ${extracted.pageCount} page(s) locally in ${elapsed} ms.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to extract tables from this PDF.');
    } finally {
      setBusy(false);
    }
  };

  // ============================================================================
  // Tool 40: Blank & Duplicate Page Auto-Cleaner
  // ============================================================================
  const handleLoadDemoMessyPdf = async () => {
    setError(null);
    setBusy(true);
    try {
      const bytes = await createDemoBlankAndDupPdf();
      await onLoadCustomDemoPdfs([
        { name: 'Demo-Messy-Scanner-Stack.pdf', bytes, isDemo: true },
      ]);
      onNotify(
        'success',
        'Demo Scanner Stack Loaded',
        '5-page fixture with Blank P2 and Duplicate P4 ready for scanning.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate messy scanner PDF.');
    } finally {
      setBusy(false);
    }
  };

  const handleScanBlankDup = async () => {
    if (!primaryFile) {
      setError('Load a PDF or tap "Load Demo Messy Scanner PDF" first.');
      return;
    }
    setError(null);
    setPdfResult(null);
    setBusy(true);
    try {
      const report = await scanPdfBlankAndDuplicatePages(primaryFile.bytes, {
        blankInkThreshold: blankThreshold,
      });
      setScanReport(report);
      const autoFlagged = report.findings
        .filter((f) => f.isBlank || f.duplicateOfPage !== null)
        .map((f) => f.pageIndex);
      setSelectedToRemove(autoFlagged);
      onNotify(
        'success',
        `Scanned ${report.totalPages} Pages Locally`,
        `Flagged ${report.blankCount} blank and ${report.duplicateCount} duplicate page(s).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to scan PDF pages.');
    } finally {
      setBusy(false);
    }
  };

  const toggleRemovePageIndex = (pageIndex: number) => {
    setSelectedToRemove((prev) =>
      prev.includes(pageIndex) ? prev.filter((idx) => idx !== pageIndex) : [...prev, pageIndex]
    );
  };

  const handleApplyBlankDupClean = async () => {
    if (!primaryFile || !scanReport) return;
    if (selectedToRemove.length === 0) {
      setError('Select at least one page to remove.');
      return;
    }
    if (selectedToRemove.length >= scanReport.totalPages) {
      setError('Cannot remove every page; at least 1 page must remain.');
      return;
    }
    setError(null);
    setBusy(true);
    const t0 = performance.now();
    try {
      const cleanedBytes = await deletePages(primaryFile.bytes, selectedToRemove);
      const removedLabels = [...selectedToRemove]
        .sort((a, b) => a - b)
        .map((i) => `P${i + 1}`)
        .join(', ');
      await commitPdfOutput({
        operation: 'Blank & Duplicate Page Auto-Cleaner',
        inputBuffers: [primaryFile.bytes],
        outputBytes: cleanedBytes,
        filename: `${baseName}-cleaned.pdf`,
        durationMs: performance.now() - t0,
        inputPageCount: scanReport.totalPages,
        extraNotes: [
          `Removed ${selectedToRemove.length} flagged page(s): ${removedLabels}. Kept ${scanReport.totalPages - selectedToRemove.length} clean page(s).`,
        ],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to clean selected pages.');
    } finally {
      setBusy(false);
    }
  };

  // ============================================================================
  // Tool 41: Grayscale & Ink-Saver Print Mode
  // ============================================================================
  const handleRunGrayscalePrint = async () => {
    if (!primaryFile) {
      setError('Load a PDF document first.');
      return;
    }
    setError(null);
    setPdfResult(null);
    setBusy(true);
    const t0 = performance.now();
    try {
      const res = await convertPdfToGrayscalePrint(primaryFile.bytes, {
        mode: printMode,
        scale: printQualityPreset === 'crisp' ? 2.0 : 1.55,
        quality: printQualityPreset === 'crisp' ? 0.88 : 0.8,
      });
      const modeLabel =
        printMode === 'ink-saver'
          ? 'Ink-Saver Toner Mode'
          : printMode === 'high-contrast-bw'
            ? 'High-Contrast Monochrome B&W'
            : 'Standard BT.709 Grayscale';
      await commitPdfOutput({
        operation: `Grayscale Print (${modeLabel})`,
        inputBuffers: [primaryFile.bytes],
        outputBytes: res.bytes,
        filename: `${baseName}-${printMode}.pdf`,
        durationMs: performance.now() - t0,
        inputPageCount: primaryFile.inspection.pageCount,
        extraNotes: [
          `Rendered ${res.pageCount} page(s) in ${modeLabel} (${formatBytes(res.beforeBytes)} → ${formatBytes(res.afterBytes)}).`,
        ],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to convert PDF to grayscale.');
    } finally {
      setBusy(false);
    }
  };

  // ============================================================================
  // Tool 42: Regex Pattern Extractor & Permanent Redactor
  // ============================================================================
  const handleLoadDemoKycPdf = async () => {
    setError(null);
    setBusy(true);
    try {
      const bytes = await createDemoPiiInvoicePdf('v1');
      await onLoadCustomDemoPdfs([
        { name: 'Demo-KYC-Consulting-Invoice.pdf', bytes, isDemo: true },
      ]);
      onNotify(
        'success',
        'Demo KYC & Invoice PDF Loaded',
        'Synthetic document with currency amounts, phone, email, PAN & Aadhaar ready.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate demo KYC PDF.');
    } finally {
      setBusy(false);
    }
  };

  const handleSelectRegexPreset = (presetId: string) => {
    const preset = REGEX_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setRegexPresetId(preset.id);
    setRegexPattern(preset.pattern);
    setRegexFlags(preset.flags);
    setError(null);
  };

  const handleRunRegexExtract = async () => {
    if (!primaryFile) {
      setError('Load a PDF or tap "Load Demo KYC & Invoice PDF" first.');
      return;
    }
    setError(null);
    setPdfResult(null);
    setRedactionVerifiedClean(null);
    setBusy(true);
    try {
      const extracted = await extractPdfSpatialText(primaryFile.bytes);
      const report = extractRegexMatchesFromPages(
        extracted.pages.map((p) => ({ pageNumber: p.pageNumber, text: p.text })),
        regexPattern,
        regexFlags
      );
      setRegexReport(report);
      onNotify(
        report.totalMatches > 0 ? 'success' : 'info',
        report.totalMatches > 0
          ? `Found ${report.totalMatches} Match${report.totalMatches === 1 ? '' : 'es'}`
          : '0 Matches Found',
        `${report.uniqueValues.length} unique string(s) across ${extracted.pageCount} page(s).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Regex extraction failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRedactRegexMatches = async () => {
    if (!primaryFile || !regexReport || regexReport.uniqueValues.length === 0) return;
    setError(null);
    setBusy(true);
    const t0 = performance.now();
    try {
      const red = await trueRasterizedRedaction(primaryFile.bytes, {
        termsToRedact: regexReport.uniqueValues,
      });
      setRedactionVerifiedClean({
        clean: red.verification.clean,
        boxesPainted: red.boxesPainted,
        checkedCount: red.verification.checkedCount,
        leakedTerms: red.verification.leakedTerms.map((l) => l.term),
      });
      await commitPdfOutput({
        operation: 'Regex Permanent Pattern Redaction',
        inputBuffers: [primaryFile.bytes],
        outputBytes: red.bytes,
        filename: `${baseName}-regex-redacted.pdf`,
        durationMs: performance.now() - t0,
        inputPageCount: primaryFile.inspection.pageCount,
        extraNotes: [
          `Permanently rasterized & painted ${red.boxesPainted} blackout box(es) across page(s) ${red.redactedPageNumbers.join(', ') || 'none'}.`,
          red.verification.clean
            ? `Post-redaction verification PASSED: 0 of ${red.verification.checkedCount} matched strings survived in text stream.`
            : `Warning: ${red.verification.leakedTerms.length} term(s) still detected.`,
        ],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to redact regex matches.');
    } finally {
      setBusy(false);
    }
  };

  const exportRegexCsv = () => {
    if (!regexReport) return;
    const esc = (v: string) => (/[",]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
    const lines = [
      'Match,Page,Hits',
      ...regexReport.entries.map((e) => `${esc(e.value)},${e.pageNumber},${e.count}`),
    ];
    triggerFileDownload(lines.join('\n'), `${baseName}-regex-matches.csv`, 'text/csv;charset=utf-8');
  };

  const exportRegexJson = () => {
    if (!regexReport) return;
    triggerFileDownload(
      JSON.stringify(regexReport, null, 2),
      `${baseName}-regex-matches.json`,
      'application/json;charset=utf-8'
    );
  };

  return (
    <div className="space-y-5">
      {/* ==================================================================== */}
      {/* Tool 39: PDF Table -> CSV & JSON Extractor                           */}
      {/* ==================================================================== */}
      {activeToolId === 'tableExtractor' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-800 bg-[#050816]/75 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-sm font-medium text-slate-100">
                Spatial Row &amp; Column Table Reconstruction
              </p>
              <p className="text-xs text-slate-400">
                Detects structured tables from bank statements, invoices, and ledgers offline — export
                clean RFC-4180 CSV or JSON.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <ActionButton
                variant="secondary"
                size="md"
                loading={busy && !primaryFile}
                icon={<Sparkles className="w-4 h-4 text-emerald-400" />}
                onClick={() => void handleLoadDemoTablePdf()}
              >
                Load Demo Financial Table PDF
              </ActionButton>
              <ActionButton
                variant="primary"
                size="md"
                loading={busy && Boolean(primaryFile)}
                loadingLabel="Extracting Tables..."
                icon={<Table2 className="w-4 h-4" />}
                onClick={() => void handleExtractTables()}
              >
                Extract Tables Locally
              </ActionButton>
            </div>
          </div>

          {tables !== null && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <StatusBadge tone={tables.length > 0 ? 'emerald' : 'amber'}>
                    {tables.length} {tables.length === 1 ? 'Table Found' : 'Tables Found'}
                  </StatusBadge>
                  {tableScanMs !== null && (
                    <span className="text-xs font-mono tabular-nums text-slate-400">
                      {tableScanMs} ms local scan
                    </span>
                  )}
                </div>
                {tables.length > 1 && (
                  <ActionButton
                    variant="secondary"
                    size="sm"
                    icon={<Download className="w-3.5 h-3.5 text-[#00E5FF]" />}
                    onClick={() =>
                      triggerFileDownload(
                        JSON.stringify(tables, null, 2),
                        `${baseName}-all-tables.json`,
                        'application/json;charset=utf-8'
                      )
                    }
                  >
                    Download All Tables JSON
                  </ActionButton>
                )}
              </div>

              {tables.length === 0 ? (
                <div className="rounded-xl border border-amber-500/35 bg-amber-950/20 p-4 text-sm text-amber-200">
                  No multi-column selectable tables were found. If this PDF is a scanned image, text
                  extraction requires a vector PDF text layer.
                </div>
              ) : (
                tables.map((tbl) => (
                  <div
                    key={`p${tbl.pageNumber}-t${tbl.tableIndex}`}
                    className="rounded-xl border border-slate-800 bg-[#050816]/90 overflow-hidden"
                  >
                    <div className="px-4 py-3 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <FileSpreadsheet className="w-4 h-4 text-[#00E5FF]" aria-hidden="true" />
                        <span className="text-sm font-semibold text-slate-100">
                          Page {tbl.pageNumber} · Table {tbl.tableIndex}
                        </span>
                        <span className="text-xs font-mono tabular-nums text-slate-400">
                          {tbl.columnCount} cols × {tbl.rowCount} rows
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <ActionButton
                          variant="secondary"
                          size="sm"
                          icon={<Download className="w-3.5 h-3.5 text-emerald-400" />}
                          onClick={() =>
                            triggerFileDownload(
                              tableToCsv(tbl),
                              `${baseName}-p${tbl.pageNumber}-table${tbl.tableIndex}.csv`,
                              'text/csv;charset=utf-8'
                            )
                          }
                        >
                          Download CSV
                        </ActionButton>
                        <ActionButton
                          variant="secondary"
                          size="sm"
                          icon={<Download className="w-3.5 h-3.5 text-[#00E5FF]" />}
                          onClick={() =>
                            triggerFileDownload(
                              JSON.stringify(
                                {
                                  pageNumber: tbl.pageNumber,
                                  headers: tbl.headers,
                                  rows: tbl.rows.map((r) =>
                                    Object.fromEntries(
                                      tbl.headers.map((h, i) => [h || `col_${i + 1}`, r[i] ?? ''])
                                    )
                                  ),
                                },
                                null,
                                2
                              ),
                              `${baseName}-p${tbl.pageNumber}-table${tbl.tableIndex}.json`,
                              'application/json;charset=utf-8'
                            )
                          }
                        >
                          Download JSON
                        </ActionButton>
                      </div>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs sm:text-sm">
                        <thead>
                          <tr className="border-b border-slate-800 bg-[#0b1229]/80 text-slate-200">
                            {tbl.headers.map((h, idx) => (
                              <th
                                key={`h-${idx}`}
                                className="px-3.5 py-2.5 font-semibold whitespace-nowrap"
                              >
                                {h || `Col ${idx + 1}`}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums text-slate-300">
                          {tbl.rows.map((row, rIdx) => (
                            <tr key={`r-${rIdx}`} className="hover:bg-slate-900/40">
                              {row.map((cell, cIdx) => (
                                <td key={`c-${cIdx}`} className="px-3.5 py-2 whitespace-nowrap">
                                  {cell || '—'}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {/* ==================================================================== */}
      {/* Tool 40: Blank & Duplicate Page Auto-Cleaner                         */}
      {/* ==================================================================== */}
      {activeToolId === 'blankDupCleaner' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-800 bg-[#050816]/75 p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-sm font-medium text-slate-100">
                  Local Ink-Ratio &amp; 16×16 Perceptual Duplicate Scanner
                </p>
                <p className="text-xs text-slate-400">
                  Auto-flags blank scanner back-sides and accidental double-fed duplicate sheets so
                  you can clean them in one click.
                </p>
              </div>
              <ActionButton
                variant="secondary"
                size="md"
                icon={<Sparkles className="w-4 h-4 text-emerald-400" />}
                onClick={() => void handleLoadDemoMessyPdf()}
              >
                Load Demo Messy Scanner PDF
              </ActionButton>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-800/80">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-medium text-slate-300">Blank Sensitivity:</span>
                {[
                  { label: 'Strict (0.20% ink)', value: 0.002 },
                  { label: 'Balanced (0.35% ink)', value: 0.0035 },
                  { label: 'Aggressive (1.0% ink)', value: 0.01 },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={blankThreshold === opt.value}
                    onClick={() => setBlankThreshold(opt.value)}
                    className={`min-h-[40px] px-3 rounded-lg text-xs font-medium border transition-colors ${
                      blankThreshold === opt.value
                        ? 'border-[#00E5FF] bg-[#00E5FF]/15 text-[#00E5FF]'
                        : 'border-slate-700 bg-[#0b1229]/70 text-slate-300 hover:border-slate-600'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <ActionButton
                variant="primary"
                size="md"
                loading={busy}
                loadingLabel="Scanning Pages..."
                icon={<ScanSearch className="w-4 h-4" />}
                onClick={() => void handleScanBlankDup()}
              >
                Scan Pages for Blanks &amp; Duplicates
              </ActionButton>
            </div>
          </div>

          {scanReport && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#0b1229]/70 px-4 py-3">
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums">
                  <StatusBadge tone="neutral">{scanReport.totalPages} Pages</StatusBadge>
                  <StatusBadge tone={scanReport.blankCount > 0 ? 'amber' : 'emerald'}>
                    {scanReport.blankCount} Blank
                  </StatusBadge>
                  <StatusBadge tone={scanReport.duplicateCount > 0 ? 'danger' : 'emerald'}>
                    {scanReport.duplicateCount} Duplicate
                  </StatusBadge>
                  <span className="text-slate-300">
                    Selected to remove: <strong className="text-[#00E5FF]">{selectedToRemove.length}</strong>
                  </span>
                </div>
                <ActionButton
                  variant="danger"
                  size="md"
                  loading={busy}
                  disabled={selectedToRemove.length === 0}
                  icon={<Trash2 className="w-4 h-4" />}
                  onClick={() => void handleApplyBlankDupClean()}
                >
                  Remove Selected Pages ({selectedToRemove.length})
                </ActionButton>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {scanReport.findings.map((f) => {
                  const marked = selectedToRemove.includes(f.pageIndex);
                  return (
                    <button
                      key={f.pageIndex}
                      type="button"
                      aria-pressed={marked}
                      aria-label={`Page ${f.pageNumber}, ${
                        f.isBlank
                          ? 'Blank page'
                          : f.duplicateOfPage !== null
                            ? `Duplicate of Page ${f.duplicateOfPage}`
                            : 'Unique page'
                      }, ${marked ? 'marked for removal' : 'kept'}`}
                      onClick={() => toggleRemovePageIndex(f.pageIndex)}
                      className={`group rounded-xl border p-2.5 text-left transition-colors flex flex-col gap-2 ${
                        marked
                          ? 'border-rose-500/70 bg-rose-950/30'
                          : 'border-slate-800 bg-[#050816]/80 hover:border-slate-600'
                      }`}
                    >
                      <div className="relative rounded-lg overflow-hidden bg-white aspect-[3/4] border border-slate-800/80">
                        <img
                          src={f.thumbnailUrl}
                          alt={`Thumbnail of page ${f.pageNumber}`}
                          className={`w-full h-full object-contain ${marked ? 'opacity-55' : ''}`}
                        />
                        <span
                          className={`absolute top-1.5 right-1.5 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide ${
                            marked
                              ? 'bg-rose-600 text-white'
                              : 'bg-emerald-600/90 text-white'
                          }`}
                        >
                          {marked ? 'Remove' : 'Keep'}
                        </span>
                      </div>
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                          <span className="font-semibold text-slate-100">Page {f.pageNumber}</span>
                          <span className="text-slate-400">{f.inkPercent}% ink</span>
                        </div>
                        <div className="text-[11px] font-medium">
                          {f.isBlank ? (
                            <span className="text-amber-300">Blank sheet detected</span>
                          ) : f.duplicateOfPage !== null ? (
                            <span className="text-rose-300">
                              Duplicate of P{f.duplicateOfPage}
                            </span>
                          ) : (
                            <span className="text-emerald-400">Clean unique page</span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================================================================== */}
      {/* Tool 41: Grayscale & Ink-Saver Print Mode                            */}
      {/* ==================================================================== */}
      {activeToolId === 'grayscalePrint' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {(
              [
                {
                  id: 'grayscale',
                  title: 'Standard Grayscale',
                  desc: 'Exact BT.709 perceptual luminance conversion for clean monochrome handouts.',
                },
                {
                  id: 'ink-saver',
                  title: 'Ink-Saver Toner Mode',
                  desc: 'Whitens tinted/gray backgrounds to pure #FFF and eases mid-tones to save ink.',
                },
                {
                  id: 'high-contrast-bw',
                  title: 'High-Contrast B&W',
                  desc: 'Crisp pure black & white thresholding ideal for laser printers & fax portals.',
                },
              ] as const
            ).map((opt) => {
              const active = printMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setPrintMode(opt.id)}
                  className={`min-h-[88px] rounded-xl border p-3.5 text-left transition-colors ${
                    active
                      ? 'border-[#00E5FF] bg-[#00E5FF]/12 text-slate-50'
                      : 'border-slate-800 bg-[#050816]/80 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <p className="text-sm font-semibold">{opt.title}</p>
                  <p className="mt-1 text-xs text-slate-400 leading-relaxed">{opt.desc}</p>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#050816]/75 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-slate-300">Print Resolution:</span>
              {(
                [
                  { id: 'balanced', label: 'Balanced (150 DPI)' },
                  { id: 'crisp', label: 'Crisp Print (200 DPI)' },
                ] as const
              ).map((q) => (
                <button
                  key={q.id}
                  type="button"
                  aria-pressed={printQualityPreset === q.id}
                  onClick={() => setPrintQualityPreset(q.id)}
                  className={`min-h-[40px] px-3 rounded-lg text-xs font-medium border transition-colors ${
                    printQualityPreset === q.id
                      ? 'border-[#00E5FF] bg-[#00E5FF]/15 text-[#00E5FF]'
                      : 'border-slate-700 bg-[#0b1229]/70 text-slate-300'
                  }`}
                >
                  {q.label}
                </button>
              ))}
            </div>
            <ActionButton
              variant="primary"
              size="lg"
              loading={busy}
              loadingLabel="Converting Pages..."
              icon={<Contrast className="w-4 h-4" />}
              onClick={() => void handleRunGrayscalePrint()}
            >
              Convert for B&amp;W Print
            </ActionButton>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* Tool 42: Regex Pattern Extractor & Permanent Pattern Redactor        */}
      {/* ==================================================================== */}
      {activeToolId === 'regexStudio' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-800 bg-[#050816]/75 p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-sm font-medium text-slate-100">
                  Pattern Presets &amp; Custom Regex Studio
                </p>
                <p className="text-xs text-slate-400">
                  Extract structured data to CSV/JSON or permanently burn opaque blackout boxes over
                  every match with 0-leak proof.
                </p>
              </div>
              <ActionButton
                variant="secondary"
                size="md"
                icon={<Sparkles className="w-4 h-4 text-emerald-400" />}
                onClick={() => void handleLoadDemoKycPdf()}
              >
                Load Demo KYC &amp; Invoice PDF
              </ActionButton>
            </div>

            <div className="flex flex-wrap gap-2" role="group" aria-label="Regex presets">
              {REGEX_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={regexPresetId === preset.id}
                  onClick={() => handleSelectRegexPreset(preset.id)}
                  className={`min-h-[40px] px-3 rounded-lg text-xs font-medium border transition-colors ${
                    regexPresetId === preset.id
                      ? 'border-[#00E5FF] bg-[#00E5FF]/15 text-[#00E5FF]'
                      : 'border-slate-700 bg-[#0b1229]/70 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-[1fr_110px_auto] gap-3 items-end">
              <div>
                <label
                  htmlFor="regex-pattern-input"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Regular Expression Pattern
                </label>
                <input
                  id="regex-pattern-input"
                  type="text"
                  value={regexPattern}
                  onChange={(e) => {
                    setRegexPattern(e.target.value);
                    setRegexPresetId('custom');
                    if (error) setError(null);
                  }}
                  placeholder="(?:Rs\.?|INR)\s*\d[\d,]*(?:\.\d{1,2})?"
                  className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#0b1229] px-3.5 py-2 text-sm font-mono text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="regex-flags-input"
                  className="block text-xs font-medium text-slate-300 mb-1.5"
                >
                  Flags
                </label>
                <input
                  id="regex-flags-input"
                  type="text"
                  value={regexFlags}
                  onChange={(e) => setRegexFlags(e.target.value)}
                  placeholder="gi"
                  className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#0b1229] px-3 py-2 text-sm font-mono text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                />
              </div>
              <ActionButton
                variant="primary"
                size="md"
                loading={busy}
                loadingLabel="Scanning..."
                icon={<Regex className="w-4 h-4" />}
                onClick={() => void handleRunRegexExtract()}
              >
                Extract Matches
              </ActionButton>
            </div>
          </div>

          {regexReport && (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-800 bg-[#0b1229]/75 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums text-xs">
                  <StatusBadge tone={regexReport.totalMatches > 0 ? 'emerald' : 'amber'}>
                    {regexReport.totalMatches} Total Hits
                  </StatusBadge>
                  <StatusBadge tone="cyan">
                    {regexReport.uniqueValues.length} Unique Strings
                  </StatusBadge>
                </div>
                <div className="flex flex-wrap gap-2">
                  <ActionButton
                    variant="secondary"
                    size="sm"
                    disabled={regexReport.entries.length === 0}
                    icon={<Download className="w-3.5 h-3.5 text-emerald-400" />}
                    onClick={exportRegexCsv}
                  >
                    Export CSV
                  </ActionButton>
                  <ActionButton
                    variant="secondary"
                    size="sm"
                    disabled={regexReport.entries.length === 0}
                    icon={<Download className="w-3.5 h-3.5 text-[#00E5FF]" />}
                    onClick={exportRegexJson}
                  >
                    Export JSON
                  </ActionButton>
                  <ActionButton
                    variant="danger"
                    size="sm"
                    loading={busy}
                    disabled={regexReport.uniqueValues.length === 0}
                    icon={<EyeOff className="w-3.5 h-3.5" />}
                    onClick={() => void handleRedactRegexMatches()}
                  >
                    Permanently Redact All Matches
                  </ActionButton>
                </div>
              </div>

              {redactionVerifiedClean && (
                <div
                  className={`rounded-xl border px-4 py-3 text-sm flex items-start gap-2.5 ${
                    redactionVerifiedClean.clean
                      ? 'border-emerald-500/45 bg-emerald-950/30 text-emerald-200'
                      : 'border-amber-500/45 bg-amber-950/30 text-amber-200'
                  }`}
                >
                  {redactionVerifiedClean.clean ? (
                    <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <p className="font-semibold">
                      {redactionVerifiedClean.clean
                        ? 'Post-Redaction Audit Passed · 0 Leaked Matches'
                        : 'Post-Redaction Warning'}
                    </p>
                    <p className="text-xs opacity-90 mt-0.5 font-mono tabular-nums">
                      Painted {redactionVerifiedClean.boxesPainted} rasterized blackout box(es) ·
                      Verified {redactionVerifiedClean.checkedCount} unique matched string(s).
                    </p>
                  </div>
                </div>
              )}

              {regexReport.entries.length > 0 && (
                <div className="rounded-xl border border-slate-800 bg-[#050816]/90 overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-slate-800 bg-[#0b1229]/80 text-slate-200">
                        <th className="px-4 py-2.5 font-semibold">Matched Value</th>
                        <th className="px-4 py-2.5 font-semibold whitespace-nowrap">Page</th>
                        <th className="px-4 py-2.5 font-semibold whitespace-nowrap">Hits</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums text-slate-300">
                      {regexReport.entries.slice(0, 120).map((entry, idx) => (
                        <tr key={`${entry.pageNumber}-${idx}`} className="hover:bg-slate-900/40">
                          <td className="px-4 py-2 text-[#00E5FF] break-all">{entry.value}</td>
                          <td className="px-4 py-2 whitespace-nowrap">P{entry.pageNumber}</td>
                          <td className="px-4 py-2 whitespace-nowrap">{entry.count}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Shared Error Alert */}
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/45 bg-rose-950/35 px-4 py-3 text-sm text-rose-200 flex items-start gap-2.5"
        >
          <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Shared SHA-256 Privacy Receipt Output */}
      {pdfResult && (
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs text-emerald-400 font-medium">
            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            <span>Output sealed locally with SHA-256 verification receipt</span>
          </div>
          <PrivacyReceiptPanel
            receipt={pdfResult.receipt}
            outputFilename={pdfResult.filename}
            outputBytes={pdfResult.bytes}
            onDownload={() => triggerPdfDownload(pdfResult.bytes, pdfResult.filename)}
            onChainIntoNextTool={async () => {
              await onChainOutput(pdfResult.bytes, pdfResult.filename);
              setPdfResult(null);
            }}
            extraNotes={pdfResult.extraNotes}
          />
        </div>
      )}
    </div>
  );
};

// Re-export icon reference used in sibling files if needed
export { FileMinus2 };
