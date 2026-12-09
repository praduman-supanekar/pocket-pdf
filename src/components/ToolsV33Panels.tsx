import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Archive,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FilePlus2,
  Paperclip,
  Plus,
  QrCode,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { inspectPdf } from '../core/pdfEngine';
import {
  addAcroFormFieldsToPdf,
  attachFilesToPdf,
  createDemoAttachmentsPdf,
  encodeQrMatrix,
  inspectPdfAttachments,
  runPdfPreflightAudit,
  stampQrVerificationBadge,
  stripAllPdfAttachments,
  type AcroFormBuilderFieldType,
  type AcroFormFieldSpec,
  type PdfAttachmentsInspection,
  type PdfPreflightReport,
  type QrBadgePageScope,
  type QrBadgePosition,
} from '../core/pdfEngineV33';
import { createPrivacyReceipt, formatBytes, type PrivacyReceipt } from '../core/privacyProof';
import type { LoadedPdfFile, SessionReceiptEntry, ToastTone } from '../types/session';
import { triggerFileDownload, triggerPdfDownload } from '../utils/download';
import { PrivacyReceiptPanel } from './PrivacyReceiptPanel';
import type { ToolId } from './toolRegistry';
import { ActionButton } from './ui/ActionButton';
import { StatusBadge } from './ui/StatusBadge';

export const V33_TOOL_IDS: ToolId[] = [
  'attachmentsVault',
  'qrVerifyStamp',
  'formBuilder',
  'preflightAuditor',
];

interface ToolsV33PanelsProps {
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

interface EditableFieldSpec extends AcroFormFieldSpec {
  uid: string;
}

const KYC_PRESET_FIELDS: AcroFormFieldSpec[] = [
  {
    name: 'applicant_full_name',
    label: 'Applicant Full Name',
    type: 'text',
    pageNumber: 1,
    x: 48,
    y: 356,
    width: 240,
    height: 24,
    defaultValue: '',
  },
  {
    name: 'applicant_email',
    label: 'Email Address',
    type: 'text',
    pageNumber: 1,
    x: 310,
    y: 356,
    width: 235,
    height: 24,
    defaultValue: '',
  },
  {
    name: 'document_status',
    label: 'Verification Status',
    type: 'dropdown',
    pageNumber: 1,
    x: 48,
    y: 298,
    width: 240,
    height: 24,
    options: ['Verified Locally', 'Pending Review', 'Requires Clarification'],
    defaultValue: 'Verified Locally',
  },
  {
    name: 'privacy_consent',
    label: 'I confirm all submitted data is accurate',
    type: 'checkbox',
    pageNumber: 1,
    x: 48,
    y: 254,
    width: 18,
    height: 18,
    defaultValue: true,
  },
];

const APPROVAL_PRESET_FIELDS: AcroFormFieldSpec[] = [
  {
    name: 'approver_name',
    label: 'Authorized Approver Name',
    type: 'text',
    pageNumber: 1,
    x: 48,
    y: 168,
    width: 230,
    height: 24,
  },
  {
    name: 'approval_decision',
    label: 'Decision',
    type: 'dropdown',
    pageNumber: 1,
    x: 300,
    y: 168,
    width: 220,
    height: 24,
    options: ['Approved', 'Approved with Notes', 'Rejected'],
    defaultValue: 'Approved',
  },
  {
    name: 'final_signoff_check',
    label: 'Ready for external distribution',
    type: 'checkbox',
    pageNumber: 1,
    x: 48,
    y: 124,
    width: 18,
    height: 18,
    defaultValue: false,
  },
];

export const ToolsV33Panels: React.FC<ToolsV33PanelsProps> = ({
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

  // Tool 43: Attachments Vault
  const [attachmentsReport, setAttachmentsReport] = useState<PdfAttachmentsInspection | null>(null);
  const attachInputRef = useRef<HTMLInputElement>(null);

  // Tool 44: QR Code & SHA-256 Verification Stamp
  const [qrMode, setQrMode] = useState<'sha256' | 'custom'>('sha256');
  const [qrCustomPayload, setQrCustomPayload] = useState('https://pocketpdf.local/verify');
  const [qrBadgeTitle, setQrBadgeTitle] = useState('LOCAL VERIFICATION SEAL');
  const [qrPosition, setQrPosition] = useState<QrBadgePosition>('bottom-right');
  const [qrPageScope, setQrPageScope] = useState<QrBadgePageScope>('first');

  // Tool 45: AcroForm Field Builder
  const [formSpecs, setFormSpecs] = useState<EditableFieldSpec[]>(() =>
    KYC_PRESET_FIELDS.slice(0, 2).map((f, idx) => ({ ...f, uid: `init-${idx}` }))
  );

  // Tool 46: Print & Portal Preflight Auditor
  const [preflightReport, setPreflightReport] = useState<PdfPreflightReport | null>(null);

  const baseName = primaryFile
    ? primaryFile.name.replace(/\.pdf$/i, '')
    : 'pocketpdf-document';

  useEffect(() => {
    setError(null);
    setPdfResult(null);
    setPreflightReport(null);
    setAttachmentsReport(null);
  }, [activeToolId, primaryFile?.id]);

  // Auto-inspect attachments when Attachments Vault is open and a PDF is loaded
  useEffect(() => {
    if (activeToolId !== 'attachmentsVault' || !primaryFile) return;
    let cancelled = false;
    inspectPdfAttachments(primaryFile.bytes)
      .then((res) => {
        if (!cancelled) setAttachmentsReport(res);
      })
      .catch(() => {
        if (!cancelled) setAttachmentsReport(null);
      });
    return () => {
      cancelled = true;
    };
  }, [activeToolId, primaryFile]);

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
  // Tool 43: PDF Attachments Vault handlers
  // ============================================================================
  const handleLoadDemoAttachmentsPdf = async () => {
    setError(null);
    setBusy(true);
    try {
      const bytes = await createDemoAttachmentsPdf();
      await onLoadCustomDemoPdfs([
        { name: 'Demo-Compliance-Dossier-Attachments.pdf', bytes, isDemo: true },
      ]);
      onNotify(
        'success',
        'Demo Attachments PDF Loaded',
        'Includes 2 embedded files (audit-summary.json & compliance-notes.txt).'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate demo attachments PDF.');
    } finally {
      setBusy(false);
    }
  };

  const handleAttachLocalFiles = async (fileList: FileList) => {
    if (!primaryFile) {
      setError('Load a target PDF first before attaching files.');
      return;
    }
    setError(null);
    setPdfResult(null);
    setBusy(true);
    const t0 = performance.now();
    try {
      const inputs = await Promise.all(
        Array.from(fileList).map(async (f) => ({
          name: f.name,
          mimeType: f.type || 'application/octet-stream',
          bytes: new Uint8Array(await f.arrayBuffer()),
          description: `Attached locally via PocketPDF (${formatBytes(f.size)})`,
        }))
      );
      const res = await attachFilesToPdf(primaryFile.bytes, inputs);
      await commitPdfOutput({
        operation: 'Embed PDF Attachments',
        inputBuffers: [primaryFile.bytes],
        outputBytes: res.bytes,
        filename: `${baseName}-with-attachments.pdf`,
        durationMs: performance.now() - t0,
        inputPageCount: primaryFile.inspection.pageCount,
        extraNotes: [
          `Embedded ${res.attachedCount} local file(s) into ISO 32000 /EmbeddedFiles: ${inputs.map((i) => i.name).join(', ')}.`,
        ],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to attach files.');
    } finally {
      setBusy(false);
    }
  };

  const handleStripAllAttachments = async () => {
    if (!primaryFile) return;
    setError(null);
    setPdfResult(null);
    setBusy(true);
    const t0 = performance.now();
    try {
      const res = await stripAllPdfAttachments(primaryFile.bytes);
      await commitPdfOutput({
        operation: 'Strip PDF Attachments',
        inputBuffers: [primaryFile.bytes],
        outputBytes: res.bytes,
        filename: `${baseName}-no-attachments.pdf`,
        durationMs: performance.now() - t0,
        inputPageCount: primaryFile.inspection.pageCount,
        extraNotes: [`Removed ${res.removedCount} embedded attachment(s) cleanly from the PDF catalog.`],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to strip attachments.');
    } finally {
      setBusy(false);
    }
  };

  // ============================================================================
  // Tool 44: QR Code & SHA-256 Verification Stamp
  // ============================================================================
  const effectiveQrPayload = useMemo(() => {
    if (qrMode === 'sha256') {
      const digest = primaryFile?.sha256?.slice(0, 32) ?? '00000000000000000000000000000000';
      return `POCKETPDF|SHA256:${digest}`;
    }
    return qrCustomPayload.trim();
  }, [qrMode, primaryFile?.sha256, qrCustomPayload]);

  const qrPreview = useMemo(() => {
    if (!effectiveQrPayload) return { matrix: null, err: 'Enter payload text to preview QR code.' };
    try {
      return { matrix: encodeQrMatrix(effectiveQrPayload), err: null };
    } catch (e) {
      return { matrix: null, err: e instanceof Error ? e.message : 'Invalid QR payload.' };
    }
  }, [effectiveQrPayload]);

  const handleStampQr = async () => {
    if (!primaryFile) {
      setError('Load a PDF document first.');
      return;
    }
    setError(null);
    setPdfResult(null);
    setBusy(true);
    const t0 = performance.now();
    try {
      const res = await stampQrVerificationBadge(primaryFile.bytes, {
        payload: qrMode === 'custom' ? qrCustomPayload : undefined,
        title: qrBadgeTitle,
        position: qrPosition,
        pageScope: qrPageScope,
      });
      await commitPdfOutput({
        operation: 'Vector QR & SHA-256 Verification Stamp',
        inputBuffers: [primaryFile.bytes],
        outputBytes: res.bytes,
        filename: `${baseName}-qr-verified.pdf`,
        durationMs: performance.now() - t0,
        inputPageCount: primaryFile.inspection.pageCount,
        extraNotes: [
          `Stamped ISO/IEC 18004 QR v${res.qrVersion}-M vector badge onto page(s): ${res.stampedPages.join(', ')}.`,
          `Encoded payload: ${res.payload}`,
        ],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to stamp QR verification badge.');
    } finally {
      setBusy(false);
    }
  };

  // ============================================================================
  // Tool 45: Interactive AcroForm Field Builder
  // ============================================================================
  const applyFieldPreset = (preset: AcroFormFieldSpec[]) => {
    setFormSpecs(preset.map((f, idx) => ({ ...f, uid: `preset-${Date.now()}-${idx}` })));
    setError(null);
  };

  const addCustomFieldRow = () => {
    const idx = formSpecs.length + 1;
    setFormSpecs((prev) => [
      ...prev,
      {
        uid: `field-${Date.now()}-${idx}`,
        name: `custom_field_${idx}`,
        label: `Custom Field ${idx}`,
        type: 'text',
        pageNumber: 1,
        x: 48,
        y: Math.max(48, 360 - idx * 46),
        width: 240,
        height: 24,
        defaultValue: '',
      },
    ]);
  };

  const updateFieldSpec = (uid: string, patch: Partial<AcroFormFieldSpec>) => {
    setFormSpecs((prev) => prev.map((f) => (f.uid === uid ? { ...f, ...patch } : f)));
  };

  const removeFieldSpec = (uid: string) => {
    setFormSpecs((prev) => prev.filter((f) => f.uid !== uid));
  };

  const handleBuildAcroForm = async () => {
    if (!primaryFile) {
      setError('Load a PDF document first.');
      return;
    }
    setError(null);
    setPdfResult(null);
    setBusy(true);
    const t0 = performance.now();
    try {
      const res = await addAcroFormFieldsToPdf(primaryFile.bytes, formSpecs);
      await commitPdfOutput({
        operation: 'Interactive AcroForm Field Builder',
        inputBuffers: [primaryFile.bytes],
        outputBytes: res.bytes,
        filename: `${baseName}-fillable-form.pdf`,
        durationMs: performance.now() - t0,
        inputPageCount: primaryFile.inspection.pageCount,
        extraNotes: [
          `Embedded ${res.fieldsCreated} interactive AcroForm field(s): ${res.fieldNames.join(', ')}.`,
          'Tip: Tap "Chain into Next Tool" and open AcroForm Fill to test filling & flattening immediately.',
        ],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to build interactive form fields.');
    } finally {
      setBusy(false);
    }
  };

  // ============================================================================
  // Tool 46: Print, Accessibility & Portal Preflight Auditor
  // ============================================================================
  const handleRunPreflight = async () => {
    if (!primaryFile) {
      setError('Load a PDF document first.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const report = await runPdfPreflightAudit(primaryFile.bytes);
      setPreflightReport(report);
      onNotify(
        report.score >= 80 ? 'success' : 'info',
        `Preflight Score: ${report.score}/100`,
        `Audited ${report.checks.length} print, accessibility & portal checks locally.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to run preflight audit.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* ==================================================================== */}
      {/* Tool 43: PDF Attachments Vault (/EmbeddedFiles)                      */}
      {/* ==================================================================== */}
      {activeToolId === 'attachmentsVault' && (
        <div className="space-y-4">
          <input
            ref={attachInputRef}
            type="file"
            multiple
            className="sr-only"
            aria-label="Choose local files to embed inside PDF"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                void handleAttachLocalFiles(e.target.files);
                e.target.value = '';
              }
            }}
          />

          <div className="rounded-xl border border-slate-800 bg-[#050816]/75 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-sm font-medium text-slate-100">
                ISO 32000 Embedded Files Vault (<span className="font-mono text-[#00E5FF]">/EmbeddedFiles</span>)
              </p>
              <p className="text-xs text-slate-400">
                Inspect hidden file payloads inside PDFs, extract them individually or as a ZIP,
                attach supporting files, or strip all attachments cleanly.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <ActionButton
                variant="secondary"
                size="md"
                icon={<Sparkles className="w-4 h-4 text-emerald-400" />}
                onClick={() => void handleLoadDemoAttachmentsPdf()}
              >
                Load Demo Attachments PDF
              </ActionButton>
              <ActionButton
                variant="primary"
                size="md"
                disabled={!primaryFile}
                loading={busy}
                icon={<Upload className="w-4 h-4" />}
                onClick={() => attachInputRef.current?.click()}
              >
                Attach Local File(s)
              </ActionButton>
            </div>
          </div>

          {primaryFile && attachmentsReport && (
            <div className="space-y-3">
              <div className="rounded-xl border border-slate-800 bg-[#0b1229]/75 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums">
                  <StatusBadge tone={attachmentsReport.count > 0 ? 'cyan' : 'emerald'}>
                    {attachmentsReport.count}{' '}
                    {attachmentsReport.count === 1 ? 'Attachment Found' : 'Attachments Found'}
                  </StatusBadge>
                  <span className="text-slate-400">
                    Total payload: {formatBytes(attachmentsReport.totalBytes)}
                  </span>
                </div>
                {attachmentsReport.count > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {attachmentsReport.zipBytes && (
                      <ActionButton
                        variant="secondary"
                        size="sm"
                        icon={<Archive className="w-3.5 h-3.5 text-[#00E5FF]" />}
                        onClick={() =>
                          triggerFileDownload(
                            attachmentsReport.zipBytes!,
                            `${baseName}-attachments.zip`,
                            'application/zip'
                          )
                        }
                      >
                        Download All ZIP
                      </ActionButton>
                    )}
                    <ActionButton
                      variant="danger"
                      size="sm"
                      loading={busy}
                      icon={<Trash2 className="w-3.5 h-3.5" />}
                      onClick={() => void handleStripAllAttachments()}
                    >
                      Strip All Attachments
                    </ActionButton>
                  </div>
                )}
              </div>

              {attachmentsReport.items.length === 0 ? (
                <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/20 px-4 py-3 text-sm text-emerald-200 flex items-center gap-2.5">
                  <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
                  <span>
                    0 embedded attachments detected in this PDF. Use &ldquo;Attach Local File(s)&rdquo;
                    above to bundle supporting JSON, CSV, or TXT files inside.
                  </span>
                </div>
              ) : (
                <div className="rounded-xl border border-slate-800 bg-[#050816]/90 divide-y divide-slate-800/80">
                  {attachmentsReport.items.map((item, idx) => (
                    <div
                      key={`${item.name}-${idx}`}
                      className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <Paperclip className="w-4 h-4 text-[#00E5FF] shrink-0" aria-hidden="true" />
                          <p className="text-sm font-semibold text-slate-100 truncate">{item.name}</p>
                        </div>
                        <p className="text-xs text-slate-400 font-mono tabular-nums">
                          {item.mimeType} · {formatBytes(item.sizeBytes)} · SHA-256:{' '}
                          {item.sha256.slice(0, 12)}…
                        </p>
                        {item.description && (
                          <p className="text-xs text-slate-400">{item.description}</p>
                        )}
                      </div>
                      <ActionButton
                        variant="secondary"
                        size="sm"
                        icon={<Download className="w-3.5 h-3.5 text-emerald-400" />}
                        onClick={() => triggerFileDownload(item.bytes, item.name, item.mimeType)}
                      >
                        Download
                      </ActionButton>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ==================================================================== */}
      {/* Tool 44: Offline QR Code & SHA-256 Verification Stamp                */}
      {/* ==================================================================== */}
      {activeToolId === 'qrVerifyStamp' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_240px] gap-4">
            <div className="rounded-xl border border-slate-800 bg-[#050816]/75 p-4 space-y-4">
              <div className="flex flex-wrap gap-2" role="group" aria-label="QR payload mode">
                <button
                  type="button"
                  aria-pressed={qrMode === 'sha256'}
                  onClick={() => setQrMode('sha256')}
                  className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold border transition-colors ${
                    qrMode === 'sha256'
                      ? 'border-[#00E5FF] bg-[#00E5FF]/15 text-[#00E5FF]'
                      : 'border-slate-700 bg-[#0b1229]/70 text-slate-300'
                  }`}
                >
                  Auto SHA-256 Document Seal
                </button>
                <button
                  type="button"
                  aria-pressed={qrMode === 'custom'}
                  onClick={() => setQrMode('custom')}
                  className={`min-h-[44px] px-3.5 rounded-xl text-xs font-semibold border transition-colors ${
                    qrMode === 'custom'
                      ? 'border-[#00E5FF] bg-[#00E5FF]/15 text-[#00E5FF]'
                      : 'border-slate-700 bg-[#0b1229]/70 text-slate-300'
                  }`}
                >
                  Custom URL / Verification Text
                </button>
              </div>

              {qrMode === 'custom' ? (
                <div>
                  <label
                    htmlFor="qr-custom-payload"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    QR Code Text or URL (max 106 bytes)
                  </label>
                  <input
                    id="qr-custom-payload"
                    type="text"
                    value={qrCustomPayload}
                    onChange={(e) => setQrCustomPayload(e.target.value)}
                    placeholder="https://example.org/verify/DOC-2026"
                    className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#0b1229] px-3.5 py-2 text-sm font-mono text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                  />
                </div>
              ) : (
                <div className="rounded-xl border border-slate-800 bg-[#0b1229]/80 px-3.5 py-2.5 text-xs font-mono text-cyan-200 break-all">
                  Payload: {effectiveQrPayload}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="qr-badge-title"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Seal Title
                  </label>
                  <input
                    id="qr-badge-title"
                    type="text"
                    value={qrBadgeTitle}
                    onChange={(e) => setQrBadgeTitle(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#0b1229] px-3 py-2 text-xs text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="qr-position-select"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Corner Placement
                  </label>
                  <select
                    id="qr-position-select"
                    value={qrPosition}
                    onChange={(e) => setQrPosition(e.target.value as QrBadgePosition)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#0b1229] px-3 py-2 text-xs text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                  >
                    <option value="bottom-right">Bottom Right</option>
                    <option value="bottom-left">Bottom Left</option>
                    <option value="top-right">Top Right</option>
                    <option value="top-left">Top Left</option>
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="qr-scope-select"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    Target Pages
                  </label>
                  <select
                    id="qr-scope-select"
                    value={qrPageScope}
                    onChange={(e) => setQrPageScope(e.target.value as QrBadgePageScope)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#0b1229] px-3 py-2 text-xs text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                  >
                    <option value="first">First Page Only</option>
                    <option value="last">Last Page Only</option>
                    <option value="all">Every Page</option>
                  </select>
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <ActionButton
                  variant="primary"
                  size="lg"
                  loading={busy}
                  disabled={!qrPreview.matrix}
                  icon={<QrCode className="w-4 h-4" />}
                  onClick={() => void handleStampQr()}
                >
                  Stamp Vector QR Badge
                </ActionButton>
              </div>
            </div>

            {/* Live Vector SVG QR Preview */}
            <div className="rounded-xl border border-slate-800 bg-[#050816]/90 p-4 flex flex-col items-center justify-center gap-2.5 text-center">
              <span className="text-xs font-semibold text-slate-300">Live Vector QR Preview</span>
              {qrPreview.matrix ? (
                <>
                  <div className="p-2.5 rounded-xl bg-white shadow-inner">
                    <svg
                      role="img"
                      aria-label={`QR Code preview for ${effectiveQrPayload}`}
                      width={148}
                      height={148}
                      viewBox={`0 0 ${qrPreview.matrix.size} ${qrPreview.matrix.size}`}
                      shapeRendering="crispEdges"
                    >
                      <rect
                        x={0}
                        y={0}
                        width={qrPreview.matrix.size}
                        height={qrPreview.matrix.size}
                        fill="#ffffff"
                      />
                      {qrPreview.matrix.modules.flatMap((row, r) =>
                        row.map((dark, c) =>
                          dark ? (
                            <rect
                              key={`${r}-${c}`}
                              x={c}
                              y={r}
                              width={1}
                              height={1}
                              fill="#050816"
                            />
                          ) : null
                        )
                      )}
                    </svg>
                  </div>
                  <span className="text-[11px] font-mono text-cyan-300 tabular-nums">
                    ISO 18004 · v{qrPreview.matrix.version}-M ({qrPreview.matrix.size}×
                    {qrPreview.matrix.size})
                  </span>
                </>
              ) : (
                <p className="text-xs text-amber-300">{qrPreview.err}</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* Tool 45: Interactive AcroForm Field Builder                          */}
      {/* ==================================================================== */}
      {activeToolId === 'formBuilder' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-800 bg-[#050816]/75 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-sm font-medium text-slate-100">
                Insert Real Interactive AcroForm Inputs
              </p>
              <p className="text-xs text-slate-400">
                Add native PDF text boxes, checkboxes, and dropdown menus with crisp captions —
                fillable in Chrome, Acrobat, and PocketPDF AcroForm Fill.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <ActionButton
                variant="secondary"
                size="sm"
                icon={<Sparkles className="w-3.5 h-3.5 text-emerald-400" />}
                onClick={() => applyFieldPreset(KYC_PRESET_FIELDS)}
              >
                + KYC Block (4)
              </ActionButton>
              <ActionButton
                variant="secondary"
                size="sm"
                icon={<Sparkles className="w-3.5 h-3.5 text-[#00E5FF]" />}
                onClick={() => applyFieldPreset(APPROVAL_PRESET_FIELDS)}
              >
                + Approval Block (3)
              </ActionButton>
              <ActionButton
                variant="secondary"
                size="sm"
                icon={<Plus className="w-3.5 h-3.5" />}
                onClick={addCustomFieldRow}
              >
                Add Field
              </ActionButton>
            </div>
          </div>

          <div className="space-y-2.5">
            {formSpecs.map((spec, index) => (
              <div
                key={spec.uid}
                className="rounded-xl border border-slate-800 bg-[#050816]/85 p-3.5 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
              >
                <div className="sm:col-span-3">
                  <label className="block text-[11px] text-slate-400 mb-1">Field Name</label>
                  <input
                    type="text"
                    aria-label={`Field ${index + 1} name`}
                    value={spec.name}
                    onChange={(e) => updateFieldSpec(spec.uid, { name: e.target.value })}
                    className="w-full min-h-[40px] rounded-lg border border-slate-700 bg-[#0b1229] px-2.5 text-xs font-mono text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-[11px] text-slate-400 mb-1">Visible Label</label>
                  <input
                    type="text"
                    aria-label={`Field ${index + 1} label`}
                    value={spec.label}
                    onChange={(e) => updateFieldSpec(spec.uid, { label: e.target.value })}
                    className="w-full min-h-[40px] rounded-lg border border-slate-700 bg-[#0b1229] px-2.5 text-xs text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] text-slate-400 mb-1">Type</label>
                  <select
                    aria-label={`Field ${index + 1} type`}
                    value={spec.type}
                    onChange={(e) =>
                      updateFieldSpec(spec.uid, {
                        type: e.target.value as AcroFormBuilderFieldType,
                        width: e.target.value === 'checkbox' ? 18 : 220,
                        height: e.target.value === 'checkbox' ? 18 : 24,
                      })
                    }
                    className="w-full min-h-[40px] rounded-lg border border-slate-700 bg-[#0b1229] px-2 text-xs text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                  >
                    <option value="text">Text Input</option>
                    <option value="checkbox">Checkbox</option>
                    <option value="dropdown">Dropdown</option>
                  </select>
                </div>
                <div className="sm:col-span-1">
                  <label className="block text-[11px] text-slate-400 mb-1">Page</label>
                  <input
                    type="number"
                    min={1}
                    max={primaryFile?.inspection.pageCount ?? 999}
                    aria-label={`Field ${index + 1} page`}
                    value={spec.pageNumber}
                    onChange={(e) =>
                      updateFieldSpec(spec.uid, {
                        pageNumber: Math.max(1, Number.parseInt(e.target.value, 10) || 1),
                      })
                    }
                    className="w-full min-h-[40px] rounded-lg border border-slate-700 bg-[#0b1229] px-2 text-xs font-mono text-slate-100"
                  />
                </div>
                <div className="sm:col-span-2 grid grid-cols-2 gap-1.5">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">X (pt)</label>
                    <input
                      type="number"
                      aria-label={`Field ${index + 1} X`}
                      value={spec.x}
                      onChange={(e) =>
                        updateFieldSpec(spec.uid, { x: Number.parseInt(e.target.value, 10) || 48 })
                      }
                      className="w-full min-h-[40px] rounded-lg border border-slate-700 bg-[#0b1229] px-2 text-xs font-mono text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Y (pt)</label>
                    <input
                      type="number"
                      aria-label={`Field ${index + 1} Y`}
                      value={spec.y}
                      onChange={(e) =>
                        updateFieldSpec(spec.uid, { y: Number.parseInt(e.target.value, 10) || 120 })
                      }
                      className="w-full min-h-[40px] rounded-lg border border-slate-700 bg-[#0b1229] px-2 text-xs font-mono text-slate-100"
                    />
                  </div>
                </div>
                <div className="sm:col-span-1 flex justify-end">
                  <button
                    type="button"
                    aria-label={`Remove ${spec.name}`}
                    onClick={() => removeFieldSpec(spec.uid)}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-700 text-slate-400 hover:text-rose-400 hover:border-rose-500/50"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <span className="text-xs font-mono tabular-nums text-slate-400">
              {formSpecs.length} interactive field{formSpecs.length === 1 ? '' : 's'} queued
            </span>
            <ActionButton
              variant="primary"
              size="lg"
              loading={busy}
              disabled={formSpecs.length === 0}
              icon={<FilePlus2 className="w-4 h-4" />}
              onClick={() => void handleBuildAcroForm()}
            >
              Build Fillable PDF ({formSpecs.length} Fields)
            </ActionButton>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* Tool 46: Print, Accessibility & Portal Preflight Auditor             */}
      {/* ==================================================================== */}
      {activeToolId === 'preflightAuditor' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-800 bg-[#050816]/75 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-sm font-medium text-slate-100">
                ISO 32000 Print, Accessibility &amp; Portal Compliance Preflight
              </p>
              <p className="text-xs text-slate-400">
                Audits PDF version, uniform page geometry, font embedding, encryption/scripts,
                portal file size gates, and WCAG/PDF-UA accessibility tags locally.
              </p>
            </div>
            <ActionButton
              variant="primary"
              size="md"
              loading={busy}
              loadingLabel="Auditing PDF..."
              icon={<ClipboardCheck className="w-4 h-4" />}
              onClick={() => void handleRunPreflight()}
            >
              Run Preflight Audit
            </ActionButton>
          </div>

          {preflightReport && (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-800 bg-[#0b1229]/80 p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div
                    className={`w-16 h-16 rounded-2xl border flex flex-col items-center justify-center font-mono tabular-nums ${
                      preflightReport.score >= 85
                        ? 'border-emerald-500/50 bg-emerald-950/40 text-emerald-300'
                        : preflightReport.score >= 65
                          ? 'border-amber-500/50 bg-amber-950/40 text-amber-300'
                          : 'border-rose-500/50 bg-rose-950/40 text-rose-300'
                    }`}
                  >
                    <span className="text-xl font-bold leading-none">{preflightReport.score}</span>
                    <span className="text-[10px] opacity-80">/100</span>
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-slate-100">
                      Preflight Compliance Score
                    </p>
                    <p className="text-xs font-mono tabular-nums text-slate-400">
                      PDF v{preflightReport.pdfVersion} · {preflightReport.pageCount} page(s) ·{' '}
                      {formatBytes(preflightReport.fileSizeBytes)}
                    </p>
                  </div>
                </div>

                <ActionButton
                  variant="secondary"
                  size="sm"
                  icon={<Download className="w-3.5 h-3.5 text-[#00E5FF]" />}
                  onClick={() =>
                    triggerFileDownload(
                      JSON.stringify(preflightReport, null, 2),
                      `${baseName}-preflight-report.json`,
                      'application/json;charset=utf-8'
                    )
                  }
                >
                  Export Report JSON
                </ActionButton>
              </div>

              <div className="space-y-2">
                {preflightReport.checks.map((chk) => (
                  <div
                    key={chk.id}
                    className="rounded-xl border border-slate-800 bg-[#050816]/85 px-4 py-3 flex items-start justify-between gap-3"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      {chk.severity === 'pass' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      ) : chk.severity === 'warn' ? (
                        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-sm font-medium text-slate-100">{chk.label}</p>
                        <p className="text-xs text-slate-400 leading-relaxed">{chk.detail}</p>
                      </div>
                    </div>
                    <StatusBadge
                      tone={
                        chk.severity === 'pass'
                          ? 'emerald'
                          : chk.severity === 'warn'
                            ? 'amber'
                            : 'danger'
                      }
                    >
                      {chk.category}
                    </StatusBadge>
                  </div>
                ))}
              </div>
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
