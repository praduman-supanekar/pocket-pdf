import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FileArchive,
  FileWarning,
  KeyRound,
  Languages,
  Lock,
  ScanEye,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Unlock,
  Upload,
  Wrench,
} from 'lucide-react';
import {
  createDemoExifAndDupImagesPdf,
  createDemoThreatAndXmpPdf,
  extractEmbeddedImagesAndAuditExif,
  sanitizePdfDeep,
  scanPdfSecurityThreats,
  stripEmbeddedImageExif,
  type ImageExifAuditReport,
  type PdfThreatScanReport,
} from '../core/forensicsV3';
import {
  analyzePdfSizeBreakdown,
  deduplicatePdfXObjects,
  type PdfSizeBreakdown,
} from '../core/optimizerV3';
import { inspectPdf } from '../core/pdfEngine';
import { createPrivacyReceipt, formatBytes, type PrivacyReceipt } from '../core/privacyProof';
import {
  decryptPdfAuthorized,
  encryptPdfAes256,
  inspectPdfEncryption,
  repairAndLinearizePdf,
  type PdfEncryptionInfo,
  type PdfModifyPermission,
  type PdfPrintPermission,
} from '../core/qpdfOps';
import { stampUnicodeText, type UnicodeStampPosition } from '../core/unicodeFont';
import type { LoadedPdfFile, SessionReceiptEntry, ToastTone } from '../types/session';
import { triggerFileDownload, triggerPdfDownload } from '../utils/download';
import { PrivacyReceiptPanel } from './PrivacyReceiptPanel';
import type { ToolId } from './toolRegistry';
import { ActionButton } from './ui/ActionButton';
import { StatusBadge } from './ui/StatusBadge';

interface ToolsV3PanelsProps {
  activeToolId: ToolId;
  primaryFile: LoadedPdfFile | null;
  onLoadCustomDemoPdfs: (
    items: Array<{ name: string; bytes: Uint8Array; isDemo: boolean }>
  ) => Promise<void>;
  onChainOutput: (bytes: Uint8Array, name: string) => Promise<void>;
  onRecordReceipt: (entry: SessionReceiptEntry) => void;
  onNotify: (tone: ToastTone, title: string, detail?: string) => void;
}

interface V3OutputState {
  bytes: Uint8Array;
  filename: string;
  receipt: PrivacyReceipt;
  extraNotes?: string[];
}

export const V3_TOOL_IDS: ToolId[] = [
  'pdfSecurity',
  'threatSanitizer',
  'imageExtractor',
  'smartOptimizer',
  'unicodeStamp',
];

const BUCKET_COLORS: Record<string, string> = {
  images: 'bg-[#00E5FF]',
  fonts: 'bg-violet-400',
  contentStreams: 'bg-emerald-400',
  metadataXmp: 'bg-amber-400',
  attachments: 'bg-rose-400',
  structureOverhead: 'bg-slate-500',
};

export const ToolsV3Panels: React.FC<ToolsV3PanelsProps> = ({
  activeToolId,
  primaryFile,
  onLoadCustomDemoPdfs,
  onChainOutput,
  onRecordReceipt,
  onNotify,
}) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<V3OutputState | null>(null);

  // 1. AES-256 Lock & Unlock state
  const [secMode, setSecMode] = useState<'encrypt' | 'decrypt' | 'inspect'>('encrypt');
  const [userPassword, setUserPassword] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [printPerm, setPrintPerm] = useState<PdfPrintPermission>('full');
  const [modifyPerm, setModifyPerm] = useState<PdfModifyPermission>('none');
  const [allowExtract, setAllowExtract] = useState(false);
  const [allowAnnotate, setAllowAnnotate] = useState(false);
  const [decryptPassword, setDecryptPassword] = useState('');
  const [encReport, setEncReport] = useState<PdfEncryptionInfo | null>(null);

  // 2. Threat Scan & Deep Scrub state
  const [threatReport, setThreatReport] = useState<PdfThreatScanReport | null>(null);

  // 3. Image Extract & EXIF Audit state
  const [imageReport, setImageReport] = useState<ImageExifAuditReport | null>(null);

  // 4. Smart Optimizer (Size Breakdown + Dedup + Repair/Linearize) state
  const [sizeReport, setSizeReport] = useState<PdfSizeBreakdown | null>(null);
  const [optLinearize, setOptLinearize] = useState(true);
  const [optPdf14, setOptPdf14] = useState(false);

  // 5. Unicode Custom Font Stamp state
  const [fontFileName, setFontFileName] = useState<string | null>(null);
  const [fontBytes, setFontBytes] = useState<Uint8Array | null>(null);
  const [unicodeText, setUnicodeText] = useState('सत्यापित दस्तऐवज · Verified Offline');
  const [unicodeFontSize, setUnicodeFontSize] = useState(18);
  const [unicodePosition, setUnicodePosition] = useState<UnicodeStampPosition>('top-center');
  const [unicodeOpacity, setUnicodeOpacity] = useState(0.92);
  const fontInputRef = useRef<HTMLInputElement>(null);

  // Reset transient errors/reports when switching tool or primary file
  useEffect(() => {
    setBusy(false);
    setError(null);
    setOutput(null);
    setEncReport(null);
    setThreatReport(null);
    setImageReport(null);
    setSizeReport(null);

    if (activeToolId === 'pdfSecurity' && primaryFile?.isEncrypted) {
      setSecMode('decrypt');
    }
  }, [activeToolId, primaryFile?.id, primaryFile?.isEncrypted]);

  const recordPdfResult = async (
    operation: string,
    inputBytes: Uint8Array,
    outBytes: Uint8Array,
    filename: string,
    durationMs: number,
    extraNotes?: string[]
  ) => {
    let inPages: number | undefined = primaryFile?.isEncrypted
      ? undefined
      : primaryFile?.inspection.pageCount;
    let outPages: number | undefined;
    try {
      const inspectedOut = await inspectPdf(outBytes);
      outPages = inspectedOut.pageCount;
    } catch {
      // Encrypted outputs cannot be page-counted without password; leave undefined honestly
      outPages = undefined;
    }
    const receipt = await createPrivacyReceipt({
      operation,
      inputBuffers: [inputBytes],
      outputBuffer: outBytes,
      durationMs,
      inputPageCount: inPages,
      outputPageCount: outPages,
    });
    setOutput({ bytes: outBytes, filename, receipt, extraNotes });
    onRecordReceipt({
      id: `v3-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      filename,
      bytes: outBytes,
      receipt,
      extraNotes,
    });
  };

  // --- Handlers: 1. AES-256 Lock / Unlock / Inspect ---
  const handleEncrypt = async () => {
    if (!primaryFile) return;
    if (!userPassword.trim() && !ownerPassword.trim()) {
      setError('Enter a user password (or owner password) before encrypting.');
      return;
    }
    setBusy(true);
    setError(null);
    const t0 = performance.now();
    try {
      const outBytes = await encryptPdfAes256(primaryFile.bytes, {
        userPassword,
        ownerPassword: ownerPassword || undefined,
        print: printPerm,
        modify: modifyPerm,
        extract: allowExtract,
        annotate: allowAnnotate,
      });
      const base = primaryFile.name.replace(/\.pdf$/i, '');
      await recordPdfResult(
        'AES-256 Encryption (QPDF WASM)',
        primaryFile.bytes,
        outBytes,
        `${base}-aes256-locked.pdf`,
        performance.now() - t0,
        [
          'Encrypted locally with ISO 32000-2 256-bit AES (R=6) via bundled QPDF WASM.',
          `Permissions: Print=${printPerm}, Modify=${modifyPerm}, Copy=${allowExtract ? 'Allowed' : 'Blocked'}, Annotate=${allowAnnotate ? 'Allowed' : 'Blocked'}.`,
        ]
      );
      setUserPassword('');
      setOwnerPassword('');
      onNotify('success', 'PDF Encrypted with AES-256', '0 bytes uploaded · Password cleared from form.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AES-256 encryption failed.';
      setError(msg);
      onNotify('error', 'Encryption Failed', msg);
    } finally {
      setBusy(false);
    }
  };

  const handleDecrypt = async () => {
    if (!primaryFile) return;
    if (!decryptPassword) {
      setError('Enter the authorized password for this PDF.');
      return;
    }
    setBusy(true);
    setError(null);
    const t0 = performance.now();
    try {
      const outBytes = await decryptPdfAuthorized(primaryFile.bytes, decryptPassword);
      const base = primaryFile.name.replace(/\.pdf$/i, '');
      await recordPdfResult(
        'Authorized PDF Unlock (QPDF WASM)',
        primaryFile.bytes,
        outBytes,
        `${base}-unlocked.pdf`,
        performance.now() - t0,
        ['Authorized decryption completed locally via QPDF WASM.']
      );
      setDecryptPassword('');
      onNotify('success', 'PDF Unlocked Locally', 'Encryption removed cleanly in browser memory.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authorized unlock failed.';
      setError(msg);
      onNotify('error', 'Unlock Failed', msg);
    } finally {
      setBusy(false);
    }
  };

  const handleInspectEncryption = async () => {
    if (!primaryFile) return;
    setBusy(true);
    setError(null);
    try {
      const info = await inspectPdfEncryption(primaryFile.bytes, decryptPassword);
      setEncReport(info);
      onNotify('info', 'Encryption Audit Complete', info.cipher);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to inspect encryption.';
      setError(msg);
    } finally {
      setBusy(false);
    }
  };

  // --- Handlers: 2. Threat Scan & Deep Sanitize ---
  const handleRunThreatScan = async () => {
    if (!primaryFile) return;
    setBusy(true);
    setError(null);
    try {
      const report = await scanPdfSecurityThreats(primaryFile.bytes);
      setThreatReport(report);
      onNotify(
        report.riskLevel === 'high' ? 'error' : 'info',
        `Threat Audit: ${report.riskLevel.toUpperCase()}`,
        `${report.findings.length} finding(s), ${report.xmpStreams.length} XMP stream(s), ${report.eofMarkerCount} %%EOF marker(s).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Threat scan failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeepSanitize = async () => {
    if (!primaryFile) return;
    if (primaryFile.isEncrypted) {
      setError('Unlock this encrypted PDF first in "AES-256 Lock & Unlock" before deep sanitizing.');
      return;
    }
    setBusy(true);
    setError(null);
    const t0 = performance.now();
    try {
      const res = await sanitizePdfDeep(primaryFile.bytes);
      const afterScan = await scanPdfSecurityThreats(res.bytes);
      setThreatReport(afterScan);
      const base = primaryFile.name.replace(/\.pdf$/i, '');
      await recordPdfResult(
        'Deep Threat & XMP Sanitization',
        primaryFile.bytes,
        res.bytes,
        `${base}-sanitized.pdf`,
        performance.now() - t0,
        [
          `Removed ${res.removedXmpStreams} XMP XML metadata stream(s) and flattened ${res.previousEofCount} → ${res.newEofCount} %%EOF revision(s).`,
          ...(res.removedThreats.length > 0
            ? res.removedThreats.slice(0, 4)
            : ['Verified zero active /JS, /OpenAction, /AA, or /Launch triggers remaining.']),
        ]
      );
      onNotify('success', 'PDF Deep-Sanitized Locally', `Remaining threats: ${afterScan.findings.length}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Deep sanitization failed.';
      setError(msg);
      onNotify('error', 'Sanitization Failed', msg);
    } finally {
      setBusy(false);
    }
  };

  // --- Handlers: 3. Image Extract & EXIF Audit ---
  const handleRunImageAudit = async () => {
    if (!primaryFile) return;
    if (primaryFile.isEncrypted) {
      setError('Unlock this encrypted PDF first before inspecting embedded images.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const report = await extractEmbeddedImagesAndAuditExif(primaryFile.bytes);
      setImageReport(report);
      onNotify(
        'info',
        `Found ${report.totalImages} Embedded Image${report.totalImages === 1 ? '' : 's'}`,
        report.imagesWithGps > 0
          ? `Warning: ${report.imagesWithGps} image(s) carry hidden GPS EXIF tags!`
          : `${report.imagesWithExif} image(s) contain EXIF/XMP metadata.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image extraction failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleStripImageExif = async () => {
    if (!primaryFile) return;
    if (primaryFile.isEncrypted) {
      setError('Unlock this encrypted PDF first before stripping embedded image EXIF.');
      return;
    }
    setBusy(true);
    setError(null);
    const t0 = performance.now();
    try {
      const res = await stripEmbeddedImageExif(primaryFile.bytes);
      const afterAudit = await extractEmbeddedImagesAndAuditExif(res.bytes);
      setImageReport(afterAudit);
      const base = primaryFile.name.replace(/\.pdf$/i, '');
      await recordPdfResult(
        'Lossless Embedded Image EXIF & GPS Strip',
        primaryFile.bytes,
        res.bytes,
        `${base}-no-exif.pdf`,
        performance.now() - t0,
        [
          `Scanned ${res.jpegsScanned} JPEG stream(s); stripped ${res.segmentsRemoved} APP1/APP13/COM segment(s) from ${res.jpegsStripped} image(s) (${formatBytes(res.exifBytesRemoved)} removed losslessly).`,
        ]
      );
      onNotify('success', 'Embedded Image EXIF Stripped', 'Zero pixel re-encoding · 100% lossless.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'EXIF strip failed.';
      setError(msg);
      onNotify('error', 'EXIF Strip Failed', msg);
    } finally {
      setBusy(false);
    }
  };

  // --- Handlers: 4. Size Breakdown, Dedup & QPDF Repair ---
  const handleAnalyzeSize = async () => {
    if (!primaryFile) return;
    setBusy(true);
    setError(null);
    try {
      const report = await analyzePdfSizeBreakdown(primaryFile.bytes);
      setSizeReport(report);
      onNotify('info', 'Size Breakdown Ready', `${report.totalIndirectObjects} PDF objects analyzed locally.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Size analysis failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeduplicate = async () => {
    if (!primaryFile) return;
    if (primaryFile.isEncrypted) {
      setError('Unlock this encrypted PDF first before deduplicating XObjects.');
      return;
    }
    setBusy(true);
    setError(null);
    const t0 = performance.now();
    try {
      const res = await deduplicatePdfXObjects(primaryFile.bytes);
      const afterSize = await analyzePdfSizeBreakdown(res.bytes);
      setSizeReport(afterSize);
      const base = primaryFile.name.replace(/\.pdf$/i, '');
      await recordPdfResult(
        'SHA-256 Image XObject Deduplication',
        primaryFile.bytes,
        res.bytes,
        `${base}-deduped.pdf`,
        performance.now() - t0,
        [
          `Found ${res.totalImagesFound} embedded image(s): kept ${res.uniqueImagesKept} canonical object(s), collapsed ${res.duplicatesRemoved} exact duplicate(s).`,
          res.savedBytes > 0
            ? `Saved ${formatBytes(res.savedBytes)} losslessly with zero quality loss.`
            : 'No duplicate image streams found; repacked cleanly with object streams.',
        ]
      );
      onNotify('success', 'Deduplication Complete', `${res.duplicatesRemoved} duplicate image(s) collapsed.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Deduplication failed.';
      setError(msg);
      onNotify('error', 'Deduplication Failed', msg);
    } finally {
      setBusy(false);
    }
  };

  const handleRepairLinearize = async () => {
    if (!primaryFile) return;
    setBusy(true);
    setError(null);
    const t0 = performance.now();
    try {
      const res = await repairAndLinearizePdf(primaryFile.bytes, {
        linearize: optLinearize,
        forcePdf14: optPdf14,
      });
      const base = primaryFile.name.replace(/\.pdf$/i, '');
      const suffix = optPdf14 ? 'pdf14-compat' : optLinearize ? 'linearized' : 'repaired';
      await recordPdfResult(
        `QPDF ${optLinearize ? 'Linearize & ' : ''}Repair${optPdf14 ? ' (PDF 1.4)' : ''}`,
        primaryFile.bytes,
        res.bytes,
        `${base}-${suffix}.pdf`,
        performance.now() - t0,
        [
          `Rebuilt cross-reference structure via bundled QPDF WASM.`,
          optLinearize ? 'Fast Web View (Linearization) enabled for instant first-page streaming.' : 'Standard object streams enabled.',
          ...(optPdf14 ? ['Downgraded strictly to PDF 1.4 for legacy government/banking portals.'] : []),
          ...(res.warnings.length > 0 ? [`QPDF repaired ${res.warnings.length} structural warning(s).`] : []),
        ]
      );
      onNotify('success', 'PDF Repaired Locally', optPdf14 ? 'PDF 1.4 compatibility applied.' : 'Structure rebuilt cleanly.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'QPDF repair failed.';
      setError(msg);
      onNotify('error', 'Repair Failed', msg);
    } finally {
      setBusy(false);
    }
  };

  // --- Handlers: 5. Unicode Custom Font Stamp ---
  const handleFontFileChange = async (file: File | null) => {
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      setFontBytes(new Uint8Array(buf));
      setFontFileName(file.name);
      setError(null);
    } catch {
      setError('Could not read the selected font file.');
    }
  };

  const handleStampUnicode = async () => {
    if (!primaryFile) return;
    if (primaryFile.isEncrypted) {
      setError('Unlock this encrypted PDF first before stamping text.');
      return;
    }
    if (!fontBytes) {
      setError('Upload a local .ttf or .otf Unicode font file first (e.g. NotoSansDevanagari-Regular.ttf).');
      return;
    }
    setBusy(true);
    setError(null);
    const t0 = performance.now();
    try {
      const outBytes = await stampUnicodeText(primaryFile.bytes, {
        text: unicodeText,
        fontBytes,
        fontSize: unicodeFontSize,
        position: unicodePosition,
        opacity: unicodeOpacity,
      });
      const base = primaryFile.name.replace(/\.pdf$/i, '');
      await recordPdfResult(
        `Unicode Font Stamp (${fontFileName ?? 'Custom TTF'})`,
        primaryFile.bytes,
        outBytes,
        `${base}-unicode-stamped.pdf`,
        performance.now() - t0,
        [`Embedded subsetted font "${fontFileName}" via @pdf-lib/fontkit locally.`]
      );
      onNotify('success', 'Unicode Text Stamped', 'Subsetted custom font embedded 100% locally.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unicode font stamping failed.';
      setError(msg);
      onNotify('error', 'Unicode Stamp Failed', msg);
    } finally {
      setBusy(false);
    }
  };

  // --- 1-Tap Demo Fixture Loaders ---
  const loadDemoThreatFixture = async () => {
    setBusy(true);
    setError(null);
    try {
      const bytes = await createDemoThreatAndXmpPdf();
      await onLoadCustomDemoPdfs([
        { name: 'Demo-Threat-XMP-Fixture.pdf', bytes, isDemo: true },
      ]);
    } finally {
      setBusy(false);
    }
  };

  const loadDemoExifDupFixture = async () => {
    setBusy(true);
    setError(null);
    try {
      const bytes = await createDemoExifAndDupImagesPdf();
      await onLoadCustomDemoPdfs([
        { name: 'Demo-EXIF-DupImages.pdf', bytes, isDemo: true },
      ]);
    } finally {
      setBusy(false);
    }
  };

  if (!V3_TOOL_IDS.includes(activeToolId)) {
    return null;
  }

  return (
    <div className="space-y-5">
      {/* 1. AES-256 Lock & Unlock */}
      {activeToolId === 'pdfSecurity' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'encrypt', label: 'AES-256 Lock', icon: Lock },
                { id: 'decrypt', label: 'Authorized Unlock', icon: Unlock },
                { id: 'inspect', label: 'Inspect Encryption', icon: KeyRound },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = secMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setSecMode(tab.id);
                    setError(null);
                  }}
                  className={`inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl text-sm font-medium border transition-colors ${
                    active
                      ? 'bg-[#00E5FF]/15 border-[#00E5FF] text-[#00E5FF]'
                      : 'bg-[#050816]/75 border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <Icon className="w-4 h-4" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {secMode === 'encrypt' && (
            <div className="space-y-4 rounded-xl border border-slate-800 bg-[#050816]/70 p-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1.5 text-sm">
                  <span className="text-slate-300 font-medium">User Password (to open PDF)</span>
                  <div className="relative">
                    <input
                      type={showPasswords ? 'text' : 'password'}
                      value={userPassword}
                      onChange={(e) => setUserPassword(e.target.value)}
                      placeholder="Enter open password..."
                      autoComplete="new-password"
                      className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#070d22] pl-3.5 pr-11 text-sm text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPasswords((p) => !p)}
                      aria-label={showPasswords ? 'Hide passwords' : 'Show passwords'}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-400 hover:text-slate-100"
                    >
                      {showPasswords ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </label>

                <label className="space-y-1.5 text-sm">
                  <span className="text-slate-300 font-medium">Owner Password (optional)</span>
                  <input
                    type={showPasswords ? 'text' : 'password'}
                    value={ownerPassword}
                    onChange={(e) => setOwnerPassword(e.target.value)}
                    placeholder="Defaults to User Password"
                    autoComplete="new-password"
                    className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#070d22] px-3.5 text-sm text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <label className="space-y-1.5 text-sm">
                  <span className="text-slate-400 text-xs font-medium">Printing Permission</span>
                  <select
                    value={printPerm}
                    onChange={(e) => setPrintPerm(e.target.value as PdfPrintPermission)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#070d22] px-3 text-sm text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                  >
                    <option value="full">Allow High-Res Printing</option>
                    <option value="low">Low-Res Printing Only</option>
                    <option value="none">Disable Printing</option>
                  </select>
                </label>

                <label className="space-y-1.5 text-sm">
                  <span className="text-slate-400 text-xs font-medium">Modification Permission</span>
                  <select
                    value={modifyPerm}
                    onChange={(e) => setModifyPerm(e.target.value as PdfModifyPermission)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#070d22] px-3 text-sm text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                  >
                    <option value="none">Block All Edits</option>
                    <option value="form">Form Filling Only</option>
                    <option value="annotate">Comments & Forms</option>
                    <option value="assembly">Page Assembly</option>
                    <option value="all">Allow All Edits</option>
                  </select>
                </label>
              </div>

              <div className="flex flex-wrap gap-4 pt-1 text-sm text-slate-300">
                <label className="inline-flex items-center gap-2 min-h-[40px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowExtract}
                    onChange={(e) => setAllowExtract(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#00E5FF]"
                  />
                  <span>Allow Text & Image Copy</span>
                </label>
                <label className="inline-flex items-center gap-2 min-h-[40px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowAnnotate}
                    onChange={(e) => setAllowAnnotate(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#00E5FF]"
                  />
                  <span>Allow Annotations</span>
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
                <span className="text-xs text-slate-400">
                  ISO 32000-2 AES-256 · Local bundled QPDF WASM · 0 network calls
                </span>
                <ActionButton
                  variant="primary"
                  size="lg"
                  loading={busy}
                  loadingLabel="Encrypting AES-256..."
                  disabled={!primaryFile}
                  icon={<Lock className="w-4 h-4" />}
                  onClick={() => void handleEncrypt()}
                >
                  Encrypt PDF (AES-256)
                </ActionButton>
              </div>
            </div>
          )}

          {secMode === 'decrypt' && (
            <div className="space-y-4 rounded-xl border border-slate-800 bg-[#050816]/70 p-4">
              <p className="text-xs text-slate-400">
                Authorized unlock only: enter the known PDF password (e.g., bank statement or Aadhaar
                e-KYC password) to produce a permanently unlocked local copy. PocketPDF never cracks passwords.
              </p>
              <label className="block space-y-1.5 text-sm">
                <span className="text-slate-300 font-medium">Authorized PDF Password</span>
                <div className="relative">
                  <input
                    type={showPasswords ? 'text' : 'password'}
                    value={decryptPassword}
                    onChange={(e) => setDecryptPassword(e.target.value)}
                    placeholder="Enter document password..."
                    autoComplete="off"
                    className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#070d22] pl-3.5 pr-11 text-sm text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPasswords((p) => !p)}
                    aria-label={showPasswords ? 'Hide password' : 'Show password'}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-400 hover:text-slate-100"
                  >
                    {showPasswords ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </label>
              <div className="flex justify-end pt-1">
                <ActionButton
                  variant="emerald"
                  size="lg"
                  loading={busy}
                  loadingLabel="Unlocking Locally..."
                  disabled={!primaryFile}
                  icon={<Unlock className="w-4 h-4" />}
                  onClick={() => void handleDecrypt()}
                >
                  Unlock PDF Locally
                </ActionButton>
              </div>
            </div>
          )}

          {secMode === 'inspect' && (
            <div className="space-y-4 rounded-xl border border-slate-800 bg-[#050816]/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-slate-300">
                  Inspect real encryption cipher (AES-256 / AES-128 / RC4), revision level, and
                  enforced permission flags.
                </p>
                <ActionButton
                  variant="secondary"
                  size="md"
                  loading={busy}
                  loadingLabel="Inspecting..."
                  disabled={!primaryFile}
                  icon={<KeyRound className="w-4 h-4 text-[#00E5FF]" />}
                  onClick={() => void handleInspectEncryption()}
                >
                  Run Encryption Audit
                </ActionButton>
              </div>

              {encReport && (
                <div className="rounded-xl border border-slate-800 bg-[#070d22] p-4 space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge tone={encReport.isEncrypted ? 'cyan' : 'emerald'}>
                      {encReport.cipher}
                    </StatusBadge>
                    {encReport.revision !== null && (
                      <StatusBadge tone="neutral">Revision R={encReport.revision}</StatusBadge>
                    )}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <div className="rounded-lg border border-slate-800 p-2.5">
                      <span className="text-slate-400 block">Print</span>
                      <span className="font-mono text-slate-100">
                        {encReport.canPrint ? 'Allowed' : 'Blocked'}
                      </span>
                    </div>
                    <div className="rounded-lg border border-slate-800 p-2.5">
                      <span className="text-slate-400 block">Modify</span>
                      <span className="font-mono text-slate-100">
                        {encReport.canModify ? 'Allowed' : 'Blocked'}
                      </span>
                    </div>
                    <div className="rounded-lg border border-slate-800 p-2.5">
                      <span className="text-slate-400 block">Text Copy</span>
                      <span className="font-mono text-slate-100">
                        {encReport.canExtract ? 'Allowed' : 'Blocked'}
                      </span>
                    </div>
                    <div className="rounded-lg border border-slate-800 p-2.5">
                      <span className="text-slate-400 block">Annotate</span>
                      <span className="font-mono text-slate-100">
                        {encReport.canAnnotate ? 'Allowed' : 'Blocked'}
                      </span>
                    </div>
                  </div>
                  <pre className="text-[11px] font-mono text-slate-400 whitespace-pre-wrap break-words bg-[#050816] rounded-lg p-3 border border-slate-800/80 max-h-40 overflow-y-auto">
                    {encReport.rawSummary}
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 2. Threat Scan, XMP & Deep Scrub */}
      {activeToolId === 'threatSanitizer' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <ActionButton
                variant="secondary"
                size="md"
                loading={busy}
                icon={<ScanEye className="w-4 h-4 text-[#00E5FF]" />}
                disabled={!primaryFile}
                onClick={() => void handleRunThreatScan()}
              >
                Scan Threats & XMP
              </ActionButton>
              <ActionButton
                variant="primary"
                size="md"
                loading={busy}
                loadingLabel="Deep Sanitizing..."
                disabled={!primaryFile}
                icon={<ShieldCheck className="w-4 h-4" />}
                onClick={() => void handleDeepSanitize()}
              >
                Deep Sanitize & Flatten
              </ActionButton>
            </div>
            <ActionButton
              variant="ghost"
              size="sm"
              loading={busy}
              icon={<Sparkles className="w-3.5 h-3.5 text-violet-400" />}
              onClick={() => void loadDemoThreatFixture()}
            >
              Load Demo Threat + XMP PDF
            </ActionButton>
          </div>

          {threatReport && (
            <div className="space-y-4 rounded-xl border border-slate-800 bg-[#050816]/80 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge
                    tone={
                      threatReport.riskLevel === 'high'
                        ? 'danger'
                        : threatReport.riskLevel === 'medium'
                          ? 'amber'
                          : 'emerald'
                    }
                    icon={
                      threatReport.riskLevel === 'clean' ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <ShieldAlert className="w-3.5 h-3.5" />
                      )
                    }
                  >
                    Risk: {threatReport.riskLevel.toUpperCase()}
                  </StatusBadge>
                  <StatusBadge tone="neutral">
                    {threatReport.eofMarkerCount} %%EOF Revision{threatReport.eofMarkerCount === 1 ? '' : 's'}
                  </StatusBadge>
                  <StatusBadge tone={threatReport.xmpStreams.length > 0 ? 'amber' : 'emerald'}>
                    {threatReport.xmpStreams.length} XMP Stream{threatReport.xmpStreams.length === 1 ? '' : 's'}
                  </StatusBadge>
                </div>
                <span className="text-xs font-mono text-slate-400">
                  External URIs: {threatReport.externalUriCount}
                </span>
              </div>

              {threatReport.findings.length === 0 ? (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200 flex items-center gap-2.5">
                  <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" aria-hidden="true" />
                  <span>
                    Zero active JavaScript, auto-execution hooks, hidden XMP streams, or shadow
                    revisions detected.
                  </span>
                </div>
              ) : (
                <ul className="space-y-2">
                  {threatReport.findings.map((finding) => (
                    <li
                      key={finding.id}
                      className={`rounded-xl border px-3.5 py-3 text-sm flex items-start gap-3 ${
                        finding.severity === 'high'
                          ? 'border-rose-500/40 bg-rose-950/30 text-rose-100'
                          : finding.severity === 'medium'
                            ? 'border-amber-500/35 bg-amber-950/25 text-amber-100'
                            : 'border-slate-700 bg-slate-900/50 text-slate-200'
                      }`}
                    >
                      <AlertTriangle
                        className={`w-4 h-4 shrink-0 mt-0.5 ${
                          finding.severity === 'high'
                            ? 'text-rose-400'
                            : finding.severity === 'medium'
                              ? 'text-amber-400'
                              : 'text-[#00E5FF]'
                        }`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold">{finding.title}</span>
                          {finding.obfuscated && (
                            <StatusBadge tone="danger">Hex-Obfuscated</StatusBadge>
                          )}
                        </div>
                        <p className="text-xs opacity-85">{finding.detail}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}

              {threatReport.xmpStreams.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-slate-800/80">
                  <p className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                    Hidden XMP XML Metadata Packets
                  </p>
                  {threatReport.xmpStreams.map((stream) => (
                    <div
                      key={stream.objectRef}
                      className="rounded-xl border border-slate-800 bg-[#070d22] p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between text-xs font-mono text-slate-400">
                        <span>Object {stream.objectRef}</span>
                        <span>{formatBytes(stream.byteLength)}</span>
                      </div>
                      {Object.keys(stream.fields).length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                          {Object.entries(stream.fields).map(([k, v]) => (
                            <div key={k} className="rounded-lg bg-[#050816] px-2.5 py-1.5 border border-slate-800/80">
                              <span className="text-slate-400">{k}: </span>
                              <span className="font-mono text-amber-200 break-all">{v}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 3. Image Extract & EXIF Audit */}
      {activeToolId === 'imageExtractor' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <ActionButton
                variant="secondary"
                size="md"
                loading={busy}
                disabled={!primaryFile}
                icon={<ScanEye className="w-4 h-4 text-[#00E5FF]" />}
                onClick={() => void handleRunImageAudit()}
              >
                Scan Images & EXIF
              </ActionButton>
              <ActionButton
                variant="primary"
                size="md"
                loading={busy}
                loadingLabel="Stripping EXIF..."
                disabled={!primaryFile}
                icon={<ShieldCheck className="w-4 h-4" />}
                onClick={() => void handleStripImageExif()}
              >
                Lossless Strip EXIF & GPS
              </ActionButton>
            </div>
            <ActionButton
              variant="ghost"
              size="sm"
              loading={busy}
              icon={<Sparkles className="w-3.5 h-3.5 text-violet-400" />}
              onClick={() => void loadDemoExifDupFixture()}
            >
              Load Demo EXIF + Dup PDF
            </ActionButton>
          </div>

          {imageReport && (
            <div className="space-y-4 rounded-xl border border-slate-800 bg-[#050816]/80 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge tone="cyan">
                    {imageReport.totalImages} Image{imageReport.totalImages === 1 ? '' : 's'} Found
                  </StatusBadge>
                  <StatusBadge tone={imageReport.imagesWithExif > 0 ? 'amber' : 'emerald'}>
                    {imageReport.imagesWithExif} With EXIF/XMP
                  </StatusBadge>
                  {imageReport.imagesWithGps > 0 && (
                    <StatusBadge tone="danger" icon={<FileWarning className="w-3.5 h-3.5" />}>
                      {imageReport.imagesWithGps} GPS Location Tag{imageReport.imagesWithGps === 1 ? '' : 's'}
                    </StatusBadge>
                  )}
                </div>

                {imageReport.zipBytes && (
                  <ActionButton
                    variant="emerald"
                    size="sm"
                    icon={<FileArchive className="w-4 h-4" />}
                    onClick={() =>
                      triggerFileDownload(
                        imageReport.zipBytes!,
                        `${(primaryFile?.name ?? 'pdf').replace(/\.pdf$/i, '')}-images.zip`,
                        'application/zip'
                      )
                    }
                  >
                    Download ZIP ({imageReport.extractableCount})
                  </ActionButton>
                )}
              </div>

              {imageReport.images.length === 0 ? (
                <p className="text-sm text-slate-400">
                  No embedded raster image XObjects found in this PDF.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#070d22]">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400">
                        <th className="py-2.5 px-3 font-medium">Asset</th>
                        <th className="py-2.5 px-3 font-medium">Dimensions</th>
                        <th className="py-2.5 px-3 font-medium">Size</th>
                        <th className="py-2.5 px-3 font-medium">EXIF / GPS Audit</th>
                        <th className="py-2.5 px-3 font-medium text-right">Save</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {imageReport.images.map((img) => (
                        <tr key={img.id}>
                          <td className="py-2.5 px-3 font-mono text-slate-200">{img.filename}</td>
                          <td className="py-2.5 px-3 font-mono text-slate-300">
                            {img.width}×{img.height}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-300">
                            {formatBytes(img.byteLength)}
                          </td>
                          <td className="py-2.5 px-3">
                            {img.exif?.hasExifApp1 || img.exif?.hasXmpApp1 ? (
                              <div className="flex flex-wrap items-center gap-1.5">
                                {img.exif.hasGpsIfd && <StatusBadge tone="danger">GPS IFD</StatusBadge>}
                                {(img.exif.cameraMake || img.exif.cameraModel) && (
                                  <span className="font-mono text-amber-200">
                                    {[img.exif.cameraMake, img.exif.cameraModel]
                                      .filter(Boolean)
                                      .join(' ')}
                                  </span>
                                )}
                                {!img.exif.cameraMake && !img.exif.cameraModel && (
                                  <StatusBadge tone="amber">EXIF/XMP Present</StatusBadge>
                                )}
                              </div>
                            ) : (
                              <span className="text-emerald-400">Clean</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            {(img.format === 'jpeg' || img.format === 'png') && (
                              <button
                                type="button"
                                onClick={() =>
                                  triggerFileDownload(
                                    img.bytes,
                                    img.filename,
                                    img.format === 'jpeg' ? 'image/jpeg' : 'image/png'
                                  )
                                }
                                aria-label={`Download ${img.filename}`}
                                className="inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-lg text-[#00E5FF] hover:bg-[#00E5FF]/10"
                              >
                                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Save</span>
                              </button>
                            )}
                          </td>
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

      {/* 4. Size Breakdown, SHA-256 Dedup & QPDF Repair / Linearize */}
      {activeToolId === 'smartOptimizer' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <ActionButton
                variant="secondary"
                size="md"
                loading={busy}
                disabled={!primaryFile}
                icon={<BarChart3 className="w-4 h-4 text-[#00E5FF]" />}
                onClick={() => void handleAnalyzeSize()}
              >
                Analyze Size Breakdown
              </ActionButton>
              <ActionButton
                variant="primary"
                size="md"
                loading={busy}
                loadingLabel="Deduplicating..."
                disabled={!primaryFile}
                icon={<Sparkles className="w-4 h-4" />}
                onClick={() => void handleDeduplicate()}
              >
                Deduplicate Images (SHA-256)
              </ActionButton>
            </div>
            <ActionButton
              variant="ghost"
              size="sm"
              loading={busy}
              icon={<Sparkles className="w-3.5 h-3.5 text-violet-400" />}
              onClick={() => void loadDemoExifDupFixture()}
            >
              Load Demo EXIF + Dup PDF
            </ActionButton>
          </div>

          {/* QPDF Linearize / Repair / PDF 1.4 Subpanel */}
          <div className="rounded-xl border border-slate-800 bg-[#050816]/75 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-2">
              <p className="text-sm font-semibold text-slate-100">
                QPDF Structural Repair, Fast Web View & Legacy Compatibility
              </p>
              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
                <label className="inline-flex items-center gap-2 min-h-[36px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={optLinearize}
                    onChange={(e) => setOptLinearize(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#00E5FF]"
                  />
                  <span>Linearize (Fast Web View)</span>
                </label>
                <label className="inline-flex items-center gap-2 min-h-[36px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={optPdf14}
                    onChange={(e) => setOptPdf14(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#00E5FF]"
                  />
                  <span>Force PDF 1.4 (Legacy Govt Portals)</span>
                </label>
              </div>
            </div>
            <ActionButton
              variant="emerald"
              size="md"
              loading={busy}
              loadingLabel="Repairing via QPDF..."
              disabled={!primaryFile}
              icon={<Wrench className="w-4 h-4" />}
              onClick={() => void handleRepairLinearize()}
            >
              Repair & Optimize
            </ActionButton>
          </div>

          {sizeReport && (
            <div className="space-y-4 rounded-xl border border-slate-800 bg-[#050816]/80 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-400">
                <span>
                  Total Size:{' '}
                  <strong className="text-slate-100">{formatBytes(sizeReport.totalBytes)}</strong> (
                  {sizeReport.totalBytes.toLocaleString()} bytes)
                </span>
                <span>
                  {sizeReport.pageCount} pages · {sizeReport.totalIndirectObjects} objects
                </span>
              </div>

              {/* Stacked Proportional Bar */}
              <div className="h-3.5 w-full rounded-full bg-slate-900 overflow-hidden flex border border-slate-800">
                {sizeReport.buckets
                  .filter((b) => b.bytes > 0)
                  .map((b) => (
                    <div
                      key={b.key}
                      style={{ width: `${Math.max(1.5, b.percent)}%` }}
                      title={`${b.label}: ${formatBytes(b.bytes)} (${b.percent}%)`}
                      className={`${BUCKET_COLORS[b.key] ?? 'bg-slate-500'} h-full`}
                    />
                  ))}
              </div>

              {/* Bucket Breakdown Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {sizeReport.buckets.map((bucket) => (
                  <div
                    key={bucket.key}
                    className="rounded-xl border border-slate-800 bg-[#070d22] px-3 py-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`h-2.5 w-2.5 rounded-full shrink-0 ${BUCKET_COLORS[bucket.key] ?? 'bg-slate-500'}`}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-200 truncate">{bucket.label}</p>
                        <p className="text-[11px] font-mono text-slate-500">
                          {bucket.objectCount} obj{bucket.objectCount === 1 ? '' : 's'}
                        </p>
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums shrink-0">
                      <p className="text-xs font-semibold text-slate-100">
                        {formatBytes(bucket.bytes)}
                      </p>
                      <p className="text-[11px] text-slate-400">{bucket.percent}%</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 5. Unicode Custom Font Stamp (@pdf-lib/fontkit) */}
      {activeToolId === 'unicodeStamp' && (
        <div className="space-y-4 rounded-xl border border-slate-800 bg-[#050816]/75 p-4">
          <input
            ref={fontInputRef}
            type="file"
            accept=".ttf,.otf,font/ttf,font/otf"
            className="sr-only"
            aria-label="Upload custom TrueType or OpenType font file"
            onChange={(e) => {
              void handleFontFileChange(e.target.files?.[0] ?? null);
              e.target.value = '';
            }}
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-sm font-medium text-slate-100">
                Custom Unicode Font (.ttf / .otf)
              </p>
              <p className="text-xs text-slate-400">
                Supports Devanagari (Hindi / Marathi), Tamil, Bengali, Arabic, CJK, and any local
                TTF/OTF font with automatic subsetting.
              </p>
            </div>
            <ActionButton
              variant="secondary"
              size="md"
              icon={<Upload className="w-4 h-4 text-[#00E5FF]" />}
              onClick={() => fontInputRef.current?.click()}
            >
              {fontFileName ? `Font: ${fontFileName}` : 'Select .TTF / .OTF Font'}
            </ActionButton>
          </div>

          <label className="block space-y-1.5 text-sm">
            <span className="text-slate-300 font-medium">Unicode Stamp Text</span>
            <input
              type="text"
              value={unicodeText}
              onChange={(e) => setUnicodeText(e.target.value)}
              placeholder="Enter Hindi, Marathi, Tamil, Japanese, or custom Unicode text..."
              className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#070d22] px-3.5 text-sm text-slate-100 focus:border-[#00E5FF] focus:outline-none"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1.5 text-sm">
              <span className="text-xs text-slate-400 font-medium">Placement</span>
              <select
                value={unicodePosition}
                onChange={(e) => setUnicodePosition(e.target.value as UnicodeStampPosition)}
                className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#070d22] px-3 text-sm text-slate-100 focus:border-[#00E5FF] focus:outline-none"
              >
                <option value="top-left">Top Left</option>
                <option value="top-center">Top Center</option>
                <option value="top-right">Top Right</option>
                <option value="center">Center</option>
                <option value="bottom-left">Bottom Left</option>
                <option value="bottom-center">Bottom Center</option>
                <option value="bottom-right">Bottom Right</option>
              </select>
            </label>

            <label className="space-y-1.5 text-sm">
              <span className="text-xs text-slate-400 font-medium">
                Font Size ({unicodeFontSize} pt)
              </span>
              <input
                type="range"
                min={10}
                max={48}
                value={unicodeFontSize}
                onChange={(e) => setUnicodeFontSize(Number(e.target.value))}
                className="w-full min-h-[44px] accent-[#00E5FF]"
              />
            </label>

            <label className="space-y-1.5 text-sm">
              <span className="text-xs text-slate-400 font-medium">
                Opacity ({Math.round(unicodeOpacity * 100)}%)
              </span>
              <input
                type="range"
                min={0.15}
                max={1}
                step={0.05}
                value={unicodeOpacity}
                onChange={(e) => setUnicodeOpacity(Number(e.target.value))}
                className="w-full min-h-[44px] accent-[#00E5FF]"
              />
            </label>
          </div>

          <div className="flex justify-end pt-2 border-t border-slate-800/80">
            <ActionButton
              variant="primary"
              size="lg"
              loading={busy}
              loadingLabel="Subsetting & Stamping..."
              disabled={!primaryFile}
              icon={<Languages className="w-4 h-4" />}
              onClick={() => void handleStampUnicode()}
            >
              Stamp Unicode Text
            </ActionButton>
          </div>
        </div>
      )}

      {/* Error Alert */}
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/45 bg-rose-950/35 px-4 py-3 text-sm text-rose-200 flex items-start gap-2.5"
        >
          <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Cryptographic Privacy Receipt Output */}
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
          extraNotes={output.extraNotes}
        />
      )}
    </div>
  );
};
