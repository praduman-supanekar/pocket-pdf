import React, { useEffect, useState } from 'react';
import {
  Accessibility,
  AlertCircle,
  Braces,
  ClipboardCheck,
  Download,
  FileJson,
  GraduationCap,
  Plus,
  Receipt,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import {
  auditLoadedPdfReadingOrder,
  extractCitationsFromLoadedPdf,
  extractInvoiceDataFromLoadedPdf,
} from '../core/browserPdfOps';
import {
  createSamplePdf,
  generateGstInvoicePdf,
  inspectFullCustomMetadata,
  inspectPdf,
  inspectRawPdfSyntaxAndHex,
  salvageDamagedPdfPages,
  updateFullCustomMetadata,
  validatePdfMultiStandardCompliance,
  type CitationHarvestReport,
  type ExtractedInvoiceData,
  type FullCustomMetadataSpec,
  type MultiStandardValidationReport,
  type PdfSalvageResult,
  type PdfSyntaxHexReport,
  type ReadingOrderAuditReport,
} from '../core/pdfEngine';
import { createPrivacyReceipt, formatBytes, type PrivacyReceipt } from '../core/privacyProof';
import { triggerPdfDownload } from '../utils/download';
import { PrivacyReceiptPanel } from './PrivacyReceiptPanel';
import type { ToolsV51PanelProps } from './ToolsV51SecurityReviewPanels';
import { ActionButton } from './ui/ActionButton';

interface PdfOutputState {
  bytes: Uint8Array;
  filename: string;
  receipt: PrivacyReceipt;
  notes: string[];
}

function downloadTextBlob(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const ToolsV51AuditExtractPanels: React.FC<ToolsV51PanelProps> = ({
  activeToolId,
  primaryFile,
  onLoadCustomDemoPdfs,
  onChainOutput,
  onRecordReceipt,
  onNotify,
}) => {
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<PdfOutputState | null>(null);

  // Tool 8: Deep Custom Metadata Studio
  const [metaSpec, setMetaSpec] = useState<FullCustomMetadataSpec>({
    title: '',
    author: '',
    subject: '',
    keywords: '',
    creator: '',
    producer: '',
    customFields: [{ key: 'Department', value: 'Legal & Compliance' }],
  });

  // Tool 9: Raw Syntax & Hex Inspector
  const [syntaxReport, setSyntaxReport] = useState<PdfSyntaxHexReport | null>(null);

  // Tool 10: Multi-Standard Compliance Validator
  const [stdReport, setStdReport] = useState<MultiStandardValidationReport | null>(null);

  // Tool 11: Corrupt PDF Salvage & Healer
  const [salvageLog, setSalvageLog] = useState<PdfSalvageResult | null>(null);

  // Tool 12: Screen-Reader Reading Order Auditor
  const [readingReport, setReadingReport] = useState<ReadingOrderAuditReport | null>(null);

  // Tool 13: Academic Citation Harvester
  const [citationReport, setCitationReport] = useState<
    (CitationHarvestReport & { pageCount: number }) | null
  >(null);

  // Tool 14: Invoice & GSTIN Data Extractor
  const [invoiceData, setInvoiceData] = useState<(ExtractedInvoiceData & { pageCount: number }) | null>(
    null
  );

  useEffect(() => {
    setError(null);
    setOutput(null);
    setSyntaxReport(null);
    setStdReport(null);
    setSalvageLog(null);
    setReadingReport(null);
    setCitationReport(null);
    setInvoiceData(null);
  }, [activeToolId, primaryFile?.id]);

  useEffect(() => {
    if (activeToolId !== 'deepXmpCustomMetaEditor' || !primaryFile) return;
    let cancelled = false;
    inspectFullCustomMetadata(primaryFile.bytes)
      .then((spec) => {
        if (!cancelled) {
          setMetaSpec({
            ...spec,
            customFields:
              spec.customFields.length > 0
                ? spec.customFields
                : [{ key: 'DocumentID', value: 'PPDF-2026-001' }],
          });
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [activeToolId, primaryFile]);

  const baseName = primaryFile ? primaryFile.name.replace(/\.pdf$/i, '') : 'pocketpdf-doc';

  const recordPdfResult = async (
    operation: string,
    inputBuffers: Uint8Array[],
    outBytes: Uint8Array,
    filename: string,
    startMs: number,
    notes: string[],
    inputPageCount?: number
  ) => {
    const outInfo = await inspectPdf(outBytes);
    const receipt = await createPrivacyReceipt({
      operation,
      inputBuffers,
      outputBuffer: outBytes,
      durationMs: performance.now() - startMs,
      inputPageCount,
      outputPageCount: outInfo.pageCount,
    });
    setOutput({ bytes: outBytes, filename, receipt, notes });
    onRecordReceipt({
      id: `receipt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      filename,
      bytes: outBytes,
      receipt,
      extraNotes: notes,
    });
    onNotify('success', `${operation} Complete`, `${filename} (${formatBytes(outBytes.byteLength)})`);
  };

  const handleSaveCustomMeta = async () => {
    if (!primaryFile) {
      setError('Load a PDF document first.');
      return;
    }
    setRunning(true);
    setError(null);
    const t0 = performance.now();
    try {
      const res = await updateFullCustomMetadata(primaryFile.bytes, metaSpec);
      await recordPdfResult(
        'Custom PDF Metadata Update',
        [primaryFile.bytes],
        res.bytes,
        `${baseName}-metadata-updated.pdf`,
        t0,
        [`Saved standard /Info metadata + ${res.customCount} custom key-value field(s).`],
        primaryFile.inspection.pageCount
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save metadata.');
    } finally {
      setRunning(false);
    }
  };

  const handleInspectSyntaxHex = async () => {
    if (!primaryFile) {
      setError('Load a PDF document first.');
      return;
    }
    setRunning(true);
    setError(null);
    try {
      const rep = await inspectRawPdfSyntaxAndHex(primaryFile.bytes);
      setSyntaxReport(rep);
      onNotify('success', 'Raw Syntax Inspection Complete', `%PDF-${rep.headerVersion} · ${rep.totalIndirectObjects} objects`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Syntax inspection failed.');
    } finally {
      setRunning(false);
    }
  };

  const handleValidateStandards = async () => {
    if (!primaryFile) {
      setError('Load a PDF document first.');
      return;
    }
    setRunning(true);
    setError(null);
    try {
      const rep = await validatePdfMultiStandardCompliance(primaryFile.bytes);
      setStdReport(rep);
      onNotify(
        'success',
        'Multi-Standard Audit Complete',
        `PDF/A ${rep.scores.pdfaScore}% · PDF/X ${rep.scores.pdfxScore}% · PDF/UA ${rep.scores.pdfuaScore}%`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Validation failed.');
    } finally {
      setRunning(false);
    }
  };

  const handleRunSalvage = async () => {
    if (!primaryFile) {
      setError('Load a PDF document to repair or salvage.');
      return;
    }
    setRunning(true);
    setError(null);
    const t0 = performance.now();
    try {
      const res = await salvageDamagedPdfPages(primaryFile.bytes);
      setSalvageLog(res);
      await recordPdfResult(
        'Damaged PDF Salvage & XRef Heal',
        [primaryFile.bytes],
        res.bytes,
        `${baseName}-salvaged.pdf`,
        t0,
        res.log,
        primaryFile.inspection.pageCount
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to salvage PDF stream.');
    } finally {
      setRunning(false);
    }
  };

  const handleTestCorruptDemoSalvage = async () => {
    setRunning(true);
    setError(null);
    const t0 = performance.now();
    try {
      const clean = await createSamplePdf('brief', 2);
      const prefix = new TextEncoder().encode('JUNK_HEADER_BYTES_123456');
      const suffix = new TextEncoder().encode('TRAILING_CORRUPT_PACKETS_999');
      const corrupted = new Uint8Array(prefix.length + clean.length + suffix.length);
      corrupted.set(prefix, 0);
      corrupted.set(clean, prefix.length);
      corrupted.set(suffix, prefix.length + clean.length);

      const res = await salvageDamagedPdfPages(corrupted);
      setSalvageLog(res);
      await recordPdfResult(
        'Damaged PDF Salvage (Demo Repair)',
        [corrupted],
        res.bytes,
        'salvaged-demo-repaired.pdf',
        t0,
        res.log,
        2
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo salvage failed.');
    } finally {
      setRunning(false);
    }
  };

  const handleAuditReadingOrder = async () => {
    if (!primaryFile) {
      setError('Load a PDF document first.');
      return;
    }
    setRunning(true);
    setError(null);
    try {
      const rep = await auditLoadedPdfReadingOrder(primaryFile.bytes);
      setReadingReport(rep);
      onNotify('success', 'Reading Order Audited', `Readiness Score: ${rep.readinessScore}/100`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reading order audit failed.');
    } finally {
      setRunning(false);
    }
  };

  const handleExtractCitations = async () => {
    if (!primaryFile) {
      setError('Load an academic PDF first (or tap Load Demo Research PDF).');
      return;
    }
    setRunning(true);
    setError(null);
    try {
      const rep = await extractCitationsFromLoadedPdf(primaryFile.bytes);
      setCitationReport(rep);
      onNotify('success', 'Citations Harvested', `${rep.items.length} citation identifier(s) found.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Citation extraction failed.');
    } finally {
      setRunning(false);
    }
  };

  const handleLoadDemoResearchPdf = async () => {
    try {
      const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
      const doc = await PDFDocument.create();
      const bold = await doc.embedFont(StandardFonts.HelveticaBold);
      const reg = await doc.embedFont(StandardFonts.Helvetica);
      const p = doc.addPage([595.28, 841.89]);
      p.drawText('OFFLINE PRIVACY-PRESERVING PDF ARCHITECTURE (DEMO PAPER)', {
        x: 42,
        y: 770,
        size: 13,
        font: bold,
        color: rgb(0.06, 0.1, 0.2),
      });
      const lines = [
        'Primary Identifier: DOI 10.1145/3544548.3581234 and arXiv:2405.12345v2.',
        'Reference Monograph: ISBN 978-0-13-110362-7 (Foundations of Document Engineering).',
        '',
        'References:',
        '[1] Vaswani et al. (2017). Attention Is All You Need. arXiv:1706.03762.',
        '[2] ISO 32000-2:2020 Document Management — Portable Document Format. DOI 10.1000/182.',
      ];
      let y = 730;
      for (const ln of lines) {
        p.drawText(ln, { x: 42, y, size: 10.5, font: reg, color: rgb(0.15, 0.2, 0.3) });
        y -= 20;
      }
      const bytes = await doc.save({ useObjectStreams: false });
      await onLoadCustomDemoPdfs([{ name: 'Demo-Research-Citations.pdf', bytes, isDemo: true }]);
    } catch {
      onNotify('error', 'Demo Failed', 'Unable to generate research demo PDF.');
    }
  };

  const handleExtractInvoice = async () => {
    if (!primaryFile) {
      setError('Load an invoice or receipt PDF first (or tap Load Demo GST Invoice).');
      return;
    }
    setRunning(true);
    setError(null);
    try {
      const data = await extractInvoiceDataFromLoadedPdf(primaryFile.bytes);
      setInvoiceData(data);
      onNotify(
        'success',
        'Invoice Fields Extracted',
        data.detectedGrandTotal ? `Grand Total: ${data.detectedGrandTotal}` : 'Structured report ready'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invoice extraction failed.');
    } finally {
      setRunning(false);
    }
  };

  const handleLoadDemoInvoicePdf = async () => {
    try {
      const res = await generateGstInvoicePdf({
        invoiceNumber: 'INV-2026-0418',
        invoiceDate: '2026-12-09',
        sellerName: 'PocketPDF Technologies Pvt Ltd',
        sellerGstin: '27AAACP1234F1Z5',
        sellerAddress: '104 Baner Road, Pune, Maharashtra 411045',
        buyerName: 'Sahyadri Engineering Works',
        buyerGstin: '27BBBCD5678G1Z2',
        buyerAddress: 'Plot 22, MIDC Bhosari, Pune 411026',
        interStateIgst: false,
        items: [
          {
            description: 'Offline Vault Enterprise License',
            hsnSac: '998314',
            qty: 2,
            unitPrice: 12500,
            gstRatePercent: 18,
          },
          {
            description: 'On-Premise Training & Audit',
            hsnSac: '998313',
            qty: 1,
            unitPrice: 8000,
            gstRatePercent: 18,
          },
        ],
      });
      await onLoadCustomDemoPdfs([{ name: 'Demo-GST-Invoice-0418.pdf', bytes: res.bytes, isDemo: true }]);
    } catch {
      onNotify('error', 'Demo Failed', 'Unable to generate sample GST invoice PDF.');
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

      {/* TOOL 8: FULL PDF INFO & CUSTOM KEY-VALUE METADATA STUDIO */}
      {activeToolId === 'deepXmpCustomMetaEditor' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {(
              [
                ['title', 'Title'],
                ['author', 'Author'],
                ['subject', 'Subject'],
                ['keywords', 'Keywords (comma-separated)'],
                ['creator', 'Creator'],
                ['producer', 'Producer'],
              ] as const
            ).map(([k, label]) => (
              <label key={k} className="space-y-1">
                <span className="text-slate-300 font-medium">{label}</span>
                <input
                  type="text"
                  value={metaSpec[k]}
                  onChange={(e) => setMetaSpec((prev) => ({ ...prev, [k]: e.target.value }))}
                  className="w-full rounded-xl border border-slate-700 bg-[#050816] px-3 py-2 text-slate-100"
                />
              </label>
            ))}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-300">
                Custom Trailer <code className="font-mono text-cyan-300">/Info</code> Key-Value Pairs
              </span>
              <button
                type="button"
                onClick={() =>
                  setMetaSpec((prev) => ({
                    ...prev,
                    customFields: [...prev.customFields, { key: '', value: '' }],
                  }))
                }
                className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#050816] px-2.5 py-1 text-xs text-cyan-300 hover:border-cyan-500/50"
              >
                <Plus className="w-3.5 h-3.5" /> Add Field
              </button>
            </div>
            {metaSpec.customFields.map((pair, idx) => (
              <div key={idx} className="flex items-center gap-2 text-xs">
                <input
                  type="text"
                  placeholder="Key (e.g. CaseID)"
                  value={pair.key}
                  onChange={(e) =>
                    setMetaSpec((prev) => ({
                      ...prev,
                      customFields: prev.customFields.map((c, i) =>
                        i === idx ? { ...c, key: e.target.value } : c
                      ),
                    }))
                  }
                  className="w-1/3 rounded-xl border border-slate-700 bg-[#050816] px-3 py-2 font-mono text-slate-100"
                />
                <input
                  type="text"
                  placeholder="Value"
                  value={pair.value}
                  onChange={(e) =>
                    setMetaSpec((prev) => ({
                      ...prev,
                      customFields: prev.customFields.map((c, i) =>
                        i === idx ? { ...c, value: e.target.value } : c
                      ),
                    }))
                  }
                  className="flex-1 rounded-xl border border-slate-700 bg-[#050816] px-3 py-2 text-slate-100"
                />
                <button
                  type="button"
                  aria-label="Remove custom metadata field"
                  onClick={() =>
                    setMetaSpec((prev) => ({
                      ...prev,
                      customFields: prev.customFields.filter((_, i) => i !== idx),
                    }))
                  }
                  className="p-2 rounded-lg text-slate-400 hover:text-rose-400"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <ActionButton
            variant="primary"
            loading={running}
            onClick={() => void handleSaveCustomMeta()}
            icon={<FileJson className="w-4 h-4" />}
          >
            Write Metadata to PDF
          </ActionButton>
        </div>
      )}

      {/* TOOL 9: RAW PDF SYNTAX, XREF & HEX INSPECTOR */}
      {activeToolId === 'pdfSyntaxHexInspector' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <ActionButton
              variant="primary"
              loading={running}
              onClick={() => void handleInspectSyntaxHex()}
              icon={<Braces className="w-4 h-4" />}
            >
              Inspect Raw Syntax & Hex
            </ActionButton>
            {syntaxReport && (
              <ActionButton
                variant="secondary"
                icon={<Download className="w-4 h-4" />}
                onClick={() =>
                  downloadTextBlob(
                    JSON.stringify(syntaxReport, null, 2),
                    `${baseName}-syntax-hex.json`,
                    'application/json'
                  )
                }
              >
                Export JSON
              </ActionButton>
            )}
          </div>

          {syntaxReport && (
            <div className="rounded-xl border border-slate-800 bg-[#050816]/95 p-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono">
                <div className="rounded-lg border border-slate-800 p-2.5">
                  <p className="text-slate-400">Header</p>
                  <p className="text-cyan-300 font-semibold">%PDF-{syntaxReport.headerVersion}</p>
                </div>
                <div className="rounded-lg border border-slate-800 p-2.5">
                  <p className="text-slate-400">Indirect Objects</p>
                  <p className="text-slate-100 font-semibold">{syntaxReport.totalIndirectObjects}</p>
                </div>
                <div className="rounded-lg border border-slate-800 p-2.5">
                  <p className="text-slate-400">%%EOF Trailers</p>
                  <p className="text-slate-100 font-semibold">{syntaxReport.eofMarkerCount}</p>
                </div>
                <div className="rounded-lg border border-slate-800 p-2.5">
                  <p className="text-slate-400">XRef Mode</p>
                  <p className="text-slate-100 font-semibold">
                    {syntaxReport.usesXRefStream ? 'XRef Stream' : 'Classic Table'}
                  </p>
                </div>
              </div>

              <div>
                <p className="font-semibold text-slate-300 mb-1">Header Hex Dump (First 64 Bytes)</p>
                <pre className="rounded-lg bg-slate-950 border border-slate-800 p-3 font-mono text-[11px] text-cyan-200 overflow-x-auto">
                  {syntaxReport.headerHexPreview}
                </pre>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {syntaxReport.typeHistogram.map((h) => (
                  <span
                    key={h.type}
                    className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-[11px] text-slate-300"
                  >
                    /{h.type}: {h.count}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TOOL 10: PDF/A, PDF/X & PDF/UA MULTI-STANDARD VALIDATOR */}
      {activeToolId === 'pdfStandardsComplianceChecker' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <ActionButton
              variant="primary"
              loading={running}
              onClick={() => void handleValidateStandards()}
              icon={<ClipboardCheck className="w-4 h-4" />}
            >
              Run 12-Point Standards Audit
            </ActionButton>
            {stdReport && (
              <ActionButton
                variant="secondary"
                icon={<Download className="w-4 h-4" />}
                onClick={() =>
                  downloadTextBlob(
                    JSON.stringify(stdReport, null, 2),
                    `${baseName}-standards-compliance.json`,
                    'application/json'
                  )
                }
              >
                Export Compliance JSON
              </ActionButton>
            )}
          </div>

          {stdReport && (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2.5 text-center">
                {[
                  ['PDF/A-2b (Archive)', stdReport.scores.pdfaScore],
                  ['PDF/X-4 (Prepress)', stdReport.scores.pdfxScore],
                  ['PDF/UA-1 (Access)', stdReport.scores.pdfuaScore],
                ].map(([label, score]) => (
                  <div
                    key={String(label)}
                    className="rounded-xl border border-slate-800 bg-[#050816]/90 p-3"
                  >
                    <p className="text-[11px] text-slate-400">{label}</p>
                    <p className="text-lg font-bold font-mono text-cyan-300">{score}%</p>
                  </div>
                ))}
              </div>

              <div className="space-y-1.5 text-xs">
                {stdReport.checks.map((c) => (
                  <div
                    key={c.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-slate-800 bg-[#050816]/80 px-3 py-2"
                  >
                    <div>
                      <p className="font-semibold text-slate-200">
                        <span className="font-mono text-cyan-400 mr-1.5">[{c.standard}]</span>
                        {c.label}
                      </p>
                      <p className="text-slate-400">{c.detail}</p>
                    </div>
                    <span
                      className={`shrink-0 px-2 py-0.5 rounded font-semibold ${
                        c.passed
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-rose-500/15 text-rose-300'
                      }`}
                    >
                      {c.passed ? 'PASS' : 'FAIL'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TOOL 11: DAMAGED / MALFORMED PDF SALVAGE & XREF HEALER */}
      {activeToolId === 'corruptPdfSalvageRebuilder' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3.5 text-xs text-slate-300 flex items-start gap-2.5">
            <RefreshCw className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-slate-100">Damaged PDF Header Trimmer & Page-by-Page Salvage</p>
              <p className="text-slate-400">
                Strips stray bytes before <code className="font-mono text-amber-200">%PDF-</code> and trailing garbage after <code className="font-mono text-amber-200">%%EOF</code>, then rebuilds every salvageable page into a fresh ISO PDF.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <ActionButton
              variant="primary"
              loading={running}
              onClick={() => void handleRunSalvage()}
              icon={<RefreshCw className="w-4 h-4" />}
            >
              Salvage & Heal Loaded PDF
            </ActionButton>
            <ActionButton
              variant="secondary"
              loading={running}
              onClick={() => void handleTestCorruptDemoSalvage()}
            >
              Test Demo Damaged Stream Repair
            </ActionButton>
          </div>

          {salvageLog && (
            <div className="rounded-xl border border-slate-800 bg-[#050816]/90 p-3.5 text-xs space-y-1.5">
              <p className="font-semibold text-emerald-300">
                Recovered {salvageLog.recoveredPages} page(s) · Skipped {salvageLog.skippedPages}
              </p>
              <ul className="list-disc list-inside text-slate-300 space-y-0.5 font-mono">
                {salvageLog.log.map((entry, idx) => (
                  <li key={idx}>{entry}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* TOOL 12: SCREEN-READER READING ORDER & ALT-TEXT AUDITOR */}
      {activeToolId === 'readingOrderTextAuditor' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <ActionButton
              variant="primary"
              loading={running}
              onClick={() => void handleAuditReadingOrder()}
              icon={<Accessibility className="w-4 h-4" />}
            >
              Audit Reading Order & Alt-Text
            </ActionButton>
            {readingReport && (
              <ActionButton
                variant="secondary"
                icon={<Download className="w-4 h-4" />}
                onClick={() =>
                  downloadTextBlob(
                    readingReport.orderedTranscript,
                    `${baseName}-screenreader-order.txt`,
                    'text/plain'
                  )
                }
              >
                Download Transcript .TXT
              </ActionButton>
            )}
          </div>

          {readingReport && (
            <div className="rounded-xl border border-slate-800 bg-[#050816]/90 p-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono">
                <div className="rounded-lg border border-slate-800 p-2">
                  <p className="text-slate-400">Readiness</p>
                  <p className="text-cyan-300 font-bold">{readingReport.readinessScore}/100</p>
                </div>
                <div className="rounded-lg border border-slate-800 p-2">
                  <p className="text-slate-400">Text Blocks</p>
                  <p className="text-slate-100 font-semibold">{readingReport.totalBlocks}</p>
                </div>
                <div className="rounded-lg border border-slate-800 p-2">
                  <p className="text-slate-400">Images / Alt</p>
                  <p className="text-slate-100 font-semibold">
                    {readingReport.embeddedImageCount} / {readingReport.altTagOccurrences}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-800 p-2">
                  <p className="text-slate-400">Multi-Col Pages</p>
                  <p className="text-slate-100 font-semibold">
                    {readingReport.multiColumnPages.length > 0
                      ? readingReport.multiColumnPages.join(', ')
                      : 'Single-Col'}
                  </p>
                </div>
              </div>
              <pre className="rounded-lg bg-slate-950 border border-slate-800 p-3 max-h-56 overflow-y-auto whitespace-pre-wrap text-slate-300">
                {readingReport.orderedTranscript.slice(0, 2400)}
              </pre>
            </div>
          )}
        </div>
      )}

      {/* TOOL 13: ACADEMIC DOI, arXiv, ISBN & CITATION HARVESTER */}
      {activeToolId === 'citationFootnoteExtractor' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <ActionButton
              variant="primary"
              loading={running}
              onClick={() => void handleExtractCitations()}
              icon={<GraduationCap className="w-4 h-4" />}
            >
              Harvest DOIs, arXiv & Citations
            </ActionButton>
            <ActionButton variant="secondary" onClick={() => void handleLoadDemoResearchPdf()}>
              Load Demo Research PDF
            </ActionButton>
            {citationReport && citationReport.items.length > 0 && (
              <>
                <ActionButton
                  variant="secondary"
                  icon={<Download className="w-4 h-4" />}
                  onClick={() =>
                    downloadTextBlob(citationReport.bibtex, `${baseName}-citations.bib`, 'application/x-bibtex')
                  }
                >
                  Export BibTeX (.bib)
                </ActionButton>
                <ActionButton
                  variant="secondary"
                  icon={<Download className="w-4 h-4" />}
                  onClick={() =>
                    downloadTextBlob(citationReport.ris, `${baseName}-citations.ris`, 'application/x-research-info-systems')
                  }
                >
                  Export RIS (.ris)
                </ActionButton>
              </>
            )}
          </div>

          {citationReport && (
            <div className="rounded-xl border border-slate-800 bg-[#050816]/90 p-4 space-y-2 text-xs">
              <p className="font-semibold text-slate-100">
                Harvested {citationReport.items.length} item(s) · DOIs: {citationReport.dois.length} · arXiv:{' '}
                {citationReport.arxivIds.length} · ISBNs: {citationReport.isbns.length} · Refs:{' '}
                {citationReport.references.length}
              </p>
              {citationReport.items.length > 0 ? (
                <div className="space-y-1.5 max-h-56 overflow-y-auto">
                  {citationReport.items.map((it, idx) => (
                    <div key={idx} className="rounded-lg border border-slate-800 px-3 py-2 font-mono">
                      <span className="text-cyan-300 font-semibold mr-2">[{it.kind}]</span>
                      <span className="text-slate-200">{it.rawText}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-slate-400">
                  No DOI, arXiv, ISBN, or numbered [1] references detected. Try loading the Demo Research PDF above.
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* TOOL 14: OFFLINE INVOICE, GSTIN, TOTAL & RECEIPT DATA EXTRACTOR */}
      {activeToolId === 'invoiceReceiptFieldExtractor' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <ActionButton
              variant="primary"
              loading={running}
              onClick={() => void handleExtractInvoice()}
              icon={<Receipt className="w-4 h-4" />}
            >
              Extract Invoice & Tax Fields
            </ActionButton>
            <ActionButton variant="secondary" onClick={() => void handleLoadDemoInvoicePdf()}>
              Load Demo GST Invoice
            </ActionButton>
            {invoiceData && (
              <>
                <ActionButton
                  variant="secondary"
                  icon={<Download className="w-4 h-4" />}
                  onClick={() =>
                    downloadTextBlob(invoiceData.csv, `${baseName}-invoice-data.csv`, 'text/csv')
                  }
                >
                  Download CSV
                </ActionButton>
                <ActionButton
                  variant="secondary"
                  icon={<Download className="w-4 h-4" />}
                  onClick={() =>
                    downloadTextBlob(
                      JSON.stringify(invoiceData, null, 2),
                      `${baseName}-invoice-data.json`,
                      'application/json'
                    )
                  }
                >
                  Download JSON
                </ActionButton>
              </>
            )}
          </div>

          {invoiceData && (
            <div className="rounded-xl border border-slate-800 bg-[#050816]/90 p-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono">
                <div className="rounded-lg border border-slate-800 p-2.5">
                  <p className="text-slate-400">Invoice #</p>
                  <p className="text-slate-100 font-semibold">{invoiceData.invoiceNumber ?? '—'}</p>
                </div>
                <div className="rounded-lg border border-slate-800 p-2.5">
                  <p className="text-slate-400">Date</p>
                  <p className="text-slate-100 font-semibold">{invoiceData.invoiceDate ?? '—'}</p>
                </div>
                <div className="rounded-lg border border-slate-800 p-2.5">
                  <p className="text-slate-400">Detected Total</p>
                  <p className="text-emerald-300 font-bold">{invoiceData.detectedGrandTotal ?? '—'}</p>
                </div>
                <div className="rounded-lg border border-slate-800 p-2.5">
                  <p className="text-slate-400">GSTINs Found</p>
                  <p className="text-cyan-300 font-semibold">{invoiceData.gstinNumbers.length}</p>
                </div>
              </div>
              {invoiceData.gstinNumbers.length > 0 && (
                <p className="font-mono text-slate-300">
                  GSTIN: {invoiceData.gstinNumbers.join(' · ')}
                </p>
              )}
              {invoiceData.currencyAmounts.length > 0 && (
                <div className="space-y-1 max-h-48 overflow-y-auto">
                  {invoiceData.currencyAmounts.map((amt, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between border-b border-slate-800/70 py-1"
                    >
                      <span className="text-slate-300 truncate pr-3">{amt.label}</span>
                      <span className="font-mono text-cyan-300 shrink-0">{amt.raw}</span>
                    </div>
                  ))}
                </div>
              )}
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
