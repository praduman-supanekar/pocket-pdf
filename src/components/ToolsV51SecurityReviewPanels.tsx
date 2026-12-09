import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Download,
  FileDiff,
  FileSpreadsheet,
  Layers,
  Lock,
  MessageSquareWarning,
  PenTool,
  ShieldCheck,
} from 'lucide-react';
import {
  addSignaturePlaceholderField,
  bulkUpdateAcroFormFields,
  compareTwoPdfsStructurally,
  createSampleFormPdf,
  createSamplePdf,
  detectInvisibleForensicFingerprint,
  embedInvisibleForensicFingerprint,
  extractAnnotationsReviewReport,
  flattenAndBakeAnnotations,
  generateAnnotationsReportPdf,
  inspectDetailedAcroFormFields,
  inspectPdf,
  inspectPdfPermissionsAndEncryption,
  type AnnotationsReportResult,
  type DetailedAcroFormField,
  type ForensicFingerprintPayload,
  type PdfPermissionsAuditReport,
  type StructuralPdfDiffReport,
} from '../core/pdfEngine';
import { createPrivacyReceipt, formatBytes, type PrivacyReceipt } from '../core/privacyProof';
import type { LoadedPdfFile, SessionReceiptEntry, ToastTone } from '../types/session';
import { triggerPdfDownload } from '../utils/download';
import { PrivacyReceiptPanel } from './PrivacyReceiptPanel';
import type { ToolId } from './toolRegistry';
import { ActionButton } from './ui/ActionButton';

export interface ToolsV51PanelProps {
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

export const ToolsV51SecurityReviewPanels: React.FC<ToolsV51PanelProps> = ({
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

  // Tool 1: Permission & Encryption Auditor
  const [permReport, setPermReport] = useState<PdfPermissionsAuditReport | null>(null);

  // Tool 2: Invisible Forensic Fingerprint
  const [fpRecipient, setFpRecipient] = useState('audit-partner@enterprise.local');
  const [fpCampaign, setFpCampaign] = useState('Q4-CONFIDENTIAL-REVIEW');
  const [fpIncludeStream, setFpIncludeStream] = useState(true);
  const [fpDetected, setFpDetected] = useState<{
    found: boolean;
    payload: ForensicFingerprintPayload | null;
    keywordTrace: string | null;
  } | null>(null);

  // Tool 3: Signature Placeholder Builder
  const [sigPage, setSigPage] = useState(1);
  const [sigFieldName, setSigFieldName] = useState('Client_Signature_1');
  const [sigSignerLabel, setSigSignerLabel] = useState('Authorized Signatory');
  const [sigX, setSigX] = useState(320);
  const [sigY, setSigY] = useState(84);
  const [sigW, setSigW] = useState(220);
  const [sigH, setSigH] = useState(68);
  const [sigDateLine, setSigDateLine] = useState(true);

  // Tool 4: AcroForm Field Bulk Renamer & Tooltip Editor
  const [formFields, setFormFields] = useState<DetailedAcroFormField[]>([]);
  const [fieldEdits, setFieldEdits] = useState<
    Record<string, { newName: string; tooltip: string; readOnly: boolean; required: boolean }>
  >({});
  const [globalPrefix, setGlobalPrefix] = useState('');
  const [markAllReadOnly, setMarkAllReadOnly] = useState(false);

  // Tool 5: Annotations Report Exporter
  const [annotReport, setAnnotReport] = useState<AnnotationsReportResult | null>(null);

  // Tool 6: Annotation Flattener
  const [keepLinks, setKeepLinks] = useState(true);
  const [bakeTextBadges, setBakeTextBadges] = useState(true);

  // Tool 7: Structural Schema Diff
  const [diffReport, setDiffReport] = useState<StructuralPdfDiffReport | null>(null);

  useEffect(() => {
    setError(null);
    setOutput(null);
    setPermReport(null);
    setFpDetected(null);
    setAnnotReport(null);
    setDiffReport(null);
  }, [activeToolId, primaryFile?.id]);

  useEffect(() => {
    if (activeToolId !== 'formFieldRenamerBulk' || !primaryFile) {
      setFormFields([]);
      setFieldEdits({});
      return;
    }
    let cancelled = false;
    inspectDetailedAcroFormFields(primaryFile.bytes)
      .then((list) => {
        if (cancelled) return;
        setFormFields(list);
        const init: typeof fieldEdits = {};
        for (const f of list) {
          init[f.name] = {
            newName: f.name,
            tooltip: f.tooltip,
            readOnly: f.readOnly,
            required: f.required,
          };
        }
        setFieldEdits(init);
      })
      .catch(() => {
        if (!cancelled) {
          setFormFields([]);
          setFieldEdits({});
        }
      });
    return () => {
      cancelled = true;
    };
  }, [activeToolId, primaryFile]);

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

  const baseName = primaryFile ? primaryFile.name.replace(/\.pdf$/i, '') : 'pocketpdf-doc';

  const handleRunPermAudit = async () => {
    if (!primaryFile) {
      setError('Load a PDF document first to audit encryption and permissions.');
      return;
    }
    setRunning(true);
    setError(null);
    try {
      const report = await inspectPdfPermissionsAndEncryption(primaryFile.bytes);
      setPermReport(report);
      onNotify('success', 'Permission Audit Ready', report.securityGrade);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to audit PDF permissions.');
    } finally {
      setRunning(false);
    }
  };

  const handleEmbedFingerprint = async () => {
    if (!primaryFile) {
      setError('Load a PDF document first.');
      return;
    }
    setRunning(true);
    setError(null);
    const t0 = performance.now();
    try {
      const res = await embedInvisibleForensicFingerprint(primaryFile.bytes, {
        recipientId: fpRecipient,
        campaignTag: fpCampaign,
        includeInvisiblePageTag: fpIncludeStream,
      });
      setFpDetected({
        found: true,
        payload: res.payload,
        keywordTrace: `PPDF-FP:${res.payload.fingerprintHash.slice(0, 12)}`,
      });
      await recordPdfResult(
        'Invisible Forensic Fingerprint',
        [primaryFile.bytes],
        res.bytes,
        `${baseName}-fingerprinted.pdf`,
        t0,
        [
          `Recipient: ${res.payload.recipientId}`,
          `SHA-256 Trace ID: ${res.payload.fingerprintHash}`,
        ],
        primaryFile.inspection.pageCount
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fingerprint embedding failed.');
    } finally {
      setRunning(false);
    }
  };

  const handleDetectFingerprint = async () => {
    if (!primaryFile) {
      setError('Load a PDF document to inspect for invisible forensic fingerprints.');
      return;
    }
    setRunning(true);
    setError(null);
    try {
      const res = await detectInvisibleForensicFingerprint(primaryFile.bytes);
      setFpDetected(res);
      onNotify(
        res.found ? 'success' : 'info',
        res.found ? 'Forensic Fingerprint Found' : 'No PocketPDF Fingerprint Detected',
        res.payload?.recipientId ?? res.keywordTrace ?? 'Clean document catalog'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Detection failed.');
    } finally {
      setRunning(false);
    }
  };

  const handleAddSigField = async () => {
    if (!primaryFile) {
      setError('Load a PDF document first.');
      return;
    }
    setRunning(true);
    setError(null);
    const t0 = performance.now();
    try {
      const res = await addSignaturePlaceholderField(primaryFile.bytes, {
        pageNumber: sigPage,
        fieldName: sigFieldName,
        signerLabel: sigSignerLabel,
        x: sigX,
        y: sigY,
        width: sigW,
        height: sigH,
        includeDateLine: sigDateLine,
      });
      await recordPdfResult(
        'Digital Signature Placeholder (/Sig)',
        [primaryFile.bytes],
        res.bytes,
        `${baseName}-sig-field.pdf`,
        t0,
        [`Added interactive /FT /Sig field "${res.fieldName}" on Page ${res.pageApplied}.`],
        primaryFile.inspection.pageCount
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add signature field.');
    } finally {
      setRunning(false);
    }
  };

  const handleLoadDemoAcroForm = async () => {
    try {
      const bytes = await createSampleFormPdf();
      await onLoadCustomDemoPdfs([{ name: 'Demo-AcroForm-Fields.pdf', bytes, isDemo: true }]);
    } catch {
      onNotify('error', 'Demo Form Failed', 'Unable to generate local demo AcroForm.');
    }
  };

  const handleApplyBulkFieldUpdates = async () => {
    if (!primaryFile) {
      setError('Load an interactive AcroForm PDF first (or tap Load Demo AcroForm).');
      return;
    }
    setRunning(true);
    setError(null);
    const t0 = performance.now();
    try {
      const edits = formFields.map((f) => ({
        oldName: f.name,
        newName: fieldEdits[f.name]?.newName ?? f.name,
        tooltip: fieldEdits[f.name]?.tooltip ?? f.tooltip,
        readOnly: fieldEdits[f.name]?.readOnly ?? f.readOnly,
        required: fieldEdits[f.name]?.required ?? f.required,
      }));
      const res = await bulkUpdateAcroFormFields(primaryFile.bytes, edits, {
        globalPrefix,
        markAllReadOnly,
      });
      await recordPdfResult(
        'AcroForm Bulk Rename & Flags',
        [primaryFile.bytes],
        res.bytes,
        `${baseName}-renamed-fields.pdf`,
        t0,
        [`Updated ${res.updatedCount} AcroForm field definition(s) offline.`],
        primaryFile.inspection.pageCount
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update AcroForm fields.');
    } finally {
      setRunning(false);
    }
  };

  const handleExtractAnnotations = async () => {
    if (!primaryFile) {
      setError('Load a PDF document first.');
      return;
    }
    setRunning(true);
    setError(null);
    try {
      const rep = await extractAnnotationsReviewReport(primaryFile.bytes);
      setAnnotReport(rep);
      onNotify('success', 'Annotation Audit Complete', `Found ${rep.totalAnnotations} annotation(s).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to extract annotations.');
    } finally {
      setRunning(false);
    }
  };

  const handleExportAnnotDigestPdf = async () => {
    if (!annotReport || !primaryFile) return;
    setRunning(true);
    const t0 = performance.now();
    try {
      const bytes = await generateAnnotationsReportPdf(annotReport, primaryFile.name);
      await recordPdfResult(
        'Annotation Digest PDF',
        [primaryFile.bytes],
        bytes,
        `${baseName}-review-digest.pdf`,
        t0,
        [`Compiled ${annotReport.totalAnnotations} extracted review annotation(s) into a printable PDF.`],
        primaryFile.inspection.pageCount
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to build digest PDF.');
    } finally {
      setRunning(false);
    }
  };

  const handleFlattenAnnotations = async () => {
    if (!primaryFile) {
      setError('Load a PDF document first.');
      return;
    }
    setRunning(true);
    setError(null);
    const t0 = performance.now();
    try {
      const res = await flattenAndBakeAnnotations(primaryFile.bytes, {
        keepLinks,
        bakeTextBadges,
      });
      await recordPdfResult(
        'Annotation Flattener & Baker',
        [primaryFile.bytes],
        res.bytes,
        `${baseName}-flattened-annots.pdf`,
        t0,
        [
          `Flattened ${res.flattenedCount} editable annotation(s) into static page graphics.`,
          `Preserved ${res.preservedLinks} clickable /Link annotation(s).`,
        ],
        primaryFile.inspection.pageCount
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Flattening failed.');
    } finally {
      setRunning(false);
    }
  };

  const handleLoadTwoDemoDiffPdfs = async () => {
    try {
      const a = await createSamplePdf('brief', 2);
      const b = await createSamplePdf('appendix', 3);
      await onLoadCustomDemoPdfs([
        { name: 'Revision-A-Brief.pdf', bytes: a, isDemo: true },
        { name: 'Revision-B-Expanded.pdf', bytes: b, isDemo: true },
      ]);
    } catch {
      onNotify('error', 'Demo Load Failed', 'Unable to build sample pair.');
    }
  };

  const handleRunStructuralDiff = async () => {
    if (files.length < 2) {
      setError('Load 2 PDFs to compare structure (or tap Load 2 Demo PDFs).');
      return;
    }
    setRunning(true);
    setError(null);
    try {
      const rep = await compareTwoPdfsStructurally(
        files[0].bytes,
        files[1].bytes,
        files[0].name,
        files[1].name
      );
      setDiffReport(rep);
      onNotify('success', 'Structural Diff Ready', `${rep.totalDifferences} difference(s) detected.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Structural comparison failed.');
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

      {/* TOOL 1: PERMISSION & ENCRYPTION AUDITOR */}
      {activeToolId === 'permissionLockInspector' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/5 p-3.5 text-xs text-slate-300 flex items-start gap-2.5">
            <Lock className="w-4 h-4 text-[#00E5FF] shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-slate-100">ISO 32000 Encryption & Permission Bitmask Auditor</p>
              <p className="text-slate-400">
                Inspects <code className="font-mono text-cyan-300">/Encrypt</code> cipher strength (RC4 vs AES-128 vs AES-256) and decodes all 8 ISO Table 22 <code className="font-mono text-cyan-300">/P</code> restriction flags locally.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <ActionButton
              variant="primary"
              loading={running}
              onClick={() => void handleRunPermAudit()}
              icon={<Lock className="w-4 h-4" />}
            >
              Audit Encryption & Permissions
            </ActionButton>
            {permReport && (
              <ActionButton
                variant="secondary"
                icon={<Download className="w-4 h-4" />}
                onClick={() =>
                  downloadTextBlob(
                    JSON.stringify(permReport, null, 2),
                    `${baseName}-permissions-audit.json`,
                    'application/json'
                  )
                }
              >
                Export Audit JSON
              </ActionButton>
            )}
          </div>

          {permReport && (
            <div className="rounded-xl border border-slate-800 bg-[#050816]/90 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs text-slate-400">Cipher & Revision</p>
                  <p className="text-sm font-semibold text-slate-100">{permReport.cipherSummary}</p>
                </div>
                <span className="px-2.5 py-1 rounded-lg text-xs font-semibold border border-cyan-500/40 bg-cyan-500/10 text-cyan-300">
                  {permReport.securityGrade}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                {Object.entries(permReport.permissions).map(([k, allowed]) => (
                  <div
                    key={k}
                    className={`rounded-lg border px-2.5 py-2 ${
                      allowed
                        ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-300'
                        : 'border-rose-500/30 bg-rose-500/5 text-rose-300'
                    }`}
                  >
                    <p className="font-mono text-[11px] truncate">{k}</p>
                    <p className="font-semibold">{allowed ? 'Allowed' : 'Restricted'}</p>
                  </div>
                ))}
              </div>
              <ul className="list-disc list-inside text-xs text-slate-400 space-y-1">
                {permReport.recommendations.map((rec, i) => (
                  <li key={i}>{rec}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* TOOL 2: INVISIBLE FORENSIC FINGERPRINT */}
      {activeToolId === 'steganographyTextWatermark' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-violet-500/30 bg-violet-500/5 p-3.5 text-xs text-slate-300 flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-violet-300 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-slate-100">Invisible Forensic Fingerprint Embedder & Detector</p>
              <p className="text-slate-400">
                Embeds a SHA-256 recipient trace inside the PDF Catalog, Keywords, and an optional near-invisible micro-text layer so leaked copies remain traceable offline.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-slate-300 font-medium">Recipient ID / Email</span>
              <input
                type="text"
                value={fpRecipient}
                onChange={(e) => setFpRecipient(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-[#050816] px-3 py-2 text-slate-100"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-300 font-medium">Distribution / Campaign Tag</span>
              <input
                type="text"
                value={fpCampaign}
                onChange={(e) => setFpCampaign(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-[#050816] px-3 py-2 text-slate-100"
              />
            </label>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={fpIncludeStream}
              onChange={(e) => setFpIncludeStream(e.target.checked)}
              className="rounded border-slate-600"
            />
            <span>Also embed 0.01-opacity micro-trace in every page content stream</span>
          </label>

          <div className="flex flex-wrap gap-2">
            <ActionButton
              variant="primary"
              loading={running}
              onClick={() => void handleEmbedFingerprint()}
              icon={<ShieldCheck className="w-4 h-4" />}
            >
              Embed Invisible Fingerprint
            </ActionButton>
            <ActionButton
              variant="secondary"
              loading={running}
              onClick={() => void handleDetectFingerprint()}
            >
              Detect Fingerprint in Loaded PDF
            </ActionButton>
          </div>

          {fpDetected && (
            <div className="rounded-xl border border-slate-800 bg-[#050816]/90 p-3.5 text-xs space-y-1">
              <p className="font-semibold text-slate-100">
                {fpDetected.found ? 'Forensic Trace Verified' : 'No PocketPDF Forensic Trace Found'}
              </p>
              {fpDetected.payload && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-slate-300 font-mono">
                  <p>Recipient: {fpDetected.payload.recipientId}</p>
                  <p>Campaign: {fpDetected.payload.campaignTag}</p>
                  <p className="sm:col-span-2 text-cyan-300">
                    SHA-256 ID: {fpDetected.payload.fingerprintHash}
                  </p>
                </div>
              )}
              {fpDetected.keywordTrace && (
                <p className="text-slate-400 font-mono">Keyword Token: {fpDetected.keywordTrace}</p>
              )}
            </div>
          )}
        </div>
      )}

      {/* TOOL 3: INTERACTIVE DIGITAL SIGNATURE PLACEHOLDER (/Sig) */}
      {activeToolId === 'signatureFieldPlacer' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/5 p-3.5 text-xs text-slate-300 flex items-start gap-2.5">
            <PenTool className="w-4 h-4 text-[#00E5FF] shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-slate-100">Interactive Digital Signature Field (/FT /Sig) Builder</p>
              <p className="text-slate-400">
                Places a real ISO 32000 <code className="font-mono text-cyan-300">/FT /Sig</code> AcroForm widget box with visual SIGN HERE cue and date line onto any page.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-slate-300 font-medium">Field Name</span>
              <input
                type="text"
                value={sigFieldName}
                onChange={(e) => setSigFieldName(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-[#050816] px-3 py-2 text-slate-100"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-300 font-medium">Signer Caption</span>
              <input
                type="text"
                value={sigSignerLabel}
                onChange={(e) => setSigSignerLabel(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-[#050816] px-3 py-2 text-slate-100"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-300 font-medium">Target Page</span>
              <input
                type="number"
                min={1}
                max={Math.max(1, primaryFile?.inspection.pageCount ?? 1)}
                value={sigPage}
                onChange={(e) => setSigPage(Number(e.target.value) || 1)}
                className="w-full rounded-xl border border-slate-700 bg-[#050816] px-3 py-2 text-slate-100"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-300 font-medium">X (pt)</span>
              <input
                type="number"
                value={sigX}
                onChange={(e) => setSigX(Number(e.target.value) || 0)}
                className="w-full rounded-xl border border-slate-700 bg-[#050816] px-3 py-2 text-slate-100"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-300 font-medium">Y (pt)</span>
              <input
                type="number"
                value={sigY}
                onChange={(e) => setSigY(Number(e.target.value) || 0)}
                className="w-full rounded-xl border border-slate-700 bg-[#050816] px-3 py-2 text-slate-100"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-300 font-medium">Width × Height (pt)</span>
              <div className="flex gap-2">
                <input
                  type="number"
                  value={sigW}
                  onChange={(e) => setSigW(Number(e.target.value) || 200)}
                  className="w-1/2 rounded-xl border border-slate-700 bg-[#050816] px-2.5 py-2 text-slate-100"
                />
                <input
                  type="number"
                  value={sigH}
                  onChange={(e) => setSigH(Number(e.target.value) || 64)}
                  className="w-1/2 rounded-xl border border-slate-700 bg-[#050816] px-2.5 py-2 text-slate-100"
                />
              </div>
            </label>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={sigDateLine}
              onChange={(e) => setSigDateLine(e.target.checked)}
              className="rounded border-slate-600"
            />
            <span>Include visual date line inside signature box</span>
          </label>

          <div>
            <ActionButton
              variant="primary"
              loading={running}
              onClick={() => void handleAddSigField()}
              icon={<PenTool className="w-4 h-4" />}
            >
              Place /Sig Signature Box
            </ActionButton>
          </div>
        </div>
      )}

      {/* TOOL 4: ACROFORM FIELD BULK RENAMER & TOOLTIP EDITOR */}
      {activeToolId === 'formFieldRenamerBulk' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#050816]/80 p-3.5 text-xs">
            <div className="space-y-0.5">
              <p className="font-semibold text-slate-100">
                Detected AcroForm Fields ({formFields.length})
              </p>
              <p className="text-slate-400">
                Batch-rename <code className="font-mono text-cyan-300">/T</code> names, add accessibility <code className="font-mono text-cyan-300">/TU</code> tooltips, or lock Read-Only / Required flags.
              </p>
            </div>
            <ActionButton variant="secondary" size="sm" onClick={() => void handleLoadDemoAcroForm()}>
              Load Demo AcroForm
            </ActionButton>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-slate-300 font-medium">Optional Global Name Prefix</span>
              <input
                type="text"
                placeholder="e.g. client_"
                value={globalPrefix}
                onChange={(e) => setGlobalPrefix(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-[#050816] px-3 py-2 text-slate-100"
              />
            </label>
            <label className="flex items-center gap-2 text-slate-300 pt-5 cursor-pointer">
              <input
                type="checkbox"
                checked={markAllReadOnly}
                onChange={(e) => setMarkAllReadOnly(e.target.checked)}
                className="rounded border-slate-600"
              />
              <span>Lock all fields Read-Only</span>
            </label>
          </div>

          {formFields.length > 0 && (
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {formFields.map((f) => {
                const ed = fieldEdits[f.name] ?? {
                  newName: f.name,
                  tooltip: f.tooltip,
                  readOnly: f.readOnly,
                  required: f.required,
                };
                return (
                  <div
                    key={f.name}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center rounded-xl border border-slate-800 bg-[#050816]/80 p-2.5 text-xs"
                  >
                    <div className="sm:col-span-3 truncate font-mono text-slate-400" title={f.name}>
                      {f.name} <span className="text-cyan-400">({f.fieldType})</span>
                    </div>
                    <input
                      type="text"
                      value={ed.newName}
                      onChange={(e) =>
                        setFieldEdits((prev) => ({
                          ...prev,
                          [f.name]: { ...ed, newName: e.target.value },
                        }))
                      }
                      aria-label={`New name for ${f.name}`}
                      className="sm:col-span-4 rounded-lg border border-slate-700 bg-[#0b1229] px-2.5 py-1.5 text-slate-100"
                    />
                    <input
                      type="text"
                      placeholder="Tooltip (/TU)"
                      value={ed.tooltip}
                      onChange={(e) =>
                        setFieldEdits((prev) => ({
                          ...prev,
                          [f.name]: { ...ed, tooltip: e.target.value },
                        }))
                      }
                      aria-label={`Tooltip for ${f.name}`}
                      className="sm:col-span-3 rounded-lg border border-slate-700 bg-[#0b1229] px-2.5 py-1.5 text-slate-100"
                    />
                    <div className="sm:col-span-2 flex items-center gap-2 text-[11px] text-slate-300">
                      <label className="inline-flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={ed.required}
                          onChange={(e) =>
                            setFieldEdits((prev) => ({
                              ...prev,
                              [f.name]: { ...ed, required: e.target.checked },
                            }))
                          }
                        />
                        Req
                      </label>
                      <label className="inline-flex items-center gap-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={ed.readOnly}
                          onChange={(e) =>
                            setFieldEdits((prev) => ({
                              ...prev,
                              [f.name]: { ...ed, readOnly: e.target.checked },
                            }))
                          }
                        />
                        RO
                      </label>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <ActionButton
            variant="primary"
            loading={running}
            disabled={formFields.length === 0}
            onClick={() => void handleApplyBulkFieldUpdates()}
            icon={<FileSpreadsheet className="w-4 h-4" />}
          >
            Apply Bulk Field Updates
          </ActionButton>
        </div>
      )}

      {/* TOOL 5: ANNOTATIONS & REVIEW REPORT EXPORTER */}
      {activeToolId === 'annotationSummaryExporter' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <ActionButton
              variant="primary"
              loading={running}
              onClick={() => void handleExtractAnnotations()}
              icon={<MessageSquareWarning className="w-4 h-4" />}
            >
              Extract All Comments & Highlights
            </ActionButton>
            {annotReport && (
              <>
                <ActionButton
                  variant="secondary"
                  icon={<Download className="w-4 h-4" />}
                  onClick={() =>
                    downloadTextBlob(annotReport.markdown, `${baseName}-annotations.md`, 'text/markdown')
                  }
                >
                  Download Markdown
                </ActionButton>
                <ActionButton
                  variant="secondary"
                  icon={<Download className="w-4 h-4" />}
                  onClick={() =>
                    downloadTextBlob(annotReport.csv, `${baseName}-annotations.csv`, 'text/csv')
                  }
                >
                  Download CSV
                </ActionButton>
                <ActionButton
                  variant="secondary"
                  loading={running}
                  onClick={() => void handleExportAnnotDigestPdf()}
                >
                  Build Digest PDF
                </ActionButton>
              </>
            )}
          </div>

          {annotReport && (
            <div className="rounded-xl border border-slate-800 bg-[#050816]/90 p-4 space-y-2 text-xs">
              <p className="font-semibold text-slate-100">
                Total Extracted Annotations: {annotReport.totalAnnotations}
              </p>
              {annotReport.items.length === 0 ? (
                <p className="text-slate-400">
                  No comments, highlights, or sticky notes found in this PDF. Try annotating first in ISO Highlight Annotator.
                </p>
              ) : (
                <div className="space-y-1.5 max-h-60 overflow-y-auto">
                  {annotReport.items.map((it, idx) => (
                    <div key={idx} className="rounded-lg border border-slate-800 px-3 py-2">
                      <p className="font-semibold text-cyan-300">
                        Page {it.pageNumber} · {it.subtype} · {it.author}
                      </p>
                      <p className="text-slate-300">{it.contents || '(Visual markup)'}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TOOL 6: ANNOTATION & STAMP PERMANENT FLATTENER */}
      {activeToolId === 'annotationFlattenerBaker' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/5 p-3.5 text-xs text-slate-300 flex items-start gap-2.5">
            <Layers className="w-4 h-4 text-[#00E5FF] shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-slate-100">Permanent Annotation & Review Markup Flattener</p>
              <p className="text-slate-400">
                Burns highlights, underlines, strikeouts, and sticky-note callouts permanently into page content streams and removes editable <code className="font-mono text-cyan-300">/Annots</code> entries.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-4 text-xs text-slate-300">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={keepLinks}
                onChange={(e) => setKeepLinks(e.target.checked)}
              />
              <span>Preserve clickable hyperlinks (/Link)</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={bakeTextBadges}
                onChange={(e) => setBakeTextBadges(e.target.checked)}
              />
              <span>Bake sticky notes as visible yellow badges</span>
            </label>
          </div>

          <ActionButton
            variant="primary"
            loading={running}
            onClick={() => void handleFlattenAnnotations()}
            icon={<Layers className="w-4 h-4" />}
          >
            Flatten & Bake Annotations
          </ActionButton>
        </div>
      )}

      {/* TOOL 7: TWO-PDF STRUCTURAL & METADATA DIFF INSPECTOR */}
      {activeToolId === 'structuralSchemaDiff' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <ActionButton
              variant="primary"
              loading={running}
              onClick={() => void handleRunStructuralDiff()}
              icon={<FileDiff className="w-4 h-4" />}
            >
              Compare Structure of Loaded Pair
            </ActionButton>
            {files.length < 2 && (
              <ActionButton variant="secondary" onClick={() => void handleLoadTwoDemoDiffPdfs()}>
                Load 2 Demo PDFs
              </ActionButton>
            )}
            {diffReport && (
              <ActionButton
                variant="secondary"
                icon={<Download className="w-4 h-4" />}
                onClick={() =>
                  downloadTextBlob(diffReport.markdown, 'structural-pdf-diff.md', 'text/markdown')
                }
              >
                Export Diff Markdown
              </ActionButton>
            )}
          </div>

          {diffReport && (
            <div className="rounded-xl border border-slate-800 bg-[#050816]/90 p-4 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-slate-100">
                  Differences Found: {diffReport.totalDifferences} · Page Delta:{' '}
                  {diffReport.pageCountDelta >= 0 ? `+${diffReport.pageCountDelta}` : diffReport.pageCountDelta}
                </p>
                <span className="font-mono text-cyan-300">
                  Size Delta: {diffReport.byteDelta >= 0 ? `+${formatBytes(diffReport.byteDelta)}` : `-${formatBytes(Math.abs(diffReport.byteDelta))}`}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-1.5 pr-3">Property</th>
                      <th className="py-1.5 pr-3">Document A</th>
                      <th className="py-1.5 pr-3">Document B</th>
                      <th className="py-1.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {diffReport.entries.map((row) => (
                      <tr key={row.field}>
                        <td className="py-1.5 pr-3 text-slate-300 font-medium">{row.field}</td>
                        <td className="py-1.5 pr-3 font-mono text-slate-400">{row.valueA}</td>
                        <td className="py-1.5 pr-3 font-mono text-slate-400">{row.valueB}</td>
                        <td className="py-1.5">
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                              row.changed
                                ? 'bg-amber-500/15 text-amber-300'
                                : 'bg-emerald-500/10 text-emerald-400'
                            }`}
                          >
                            {row.changed ? 'Changed' : 'Same'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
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
