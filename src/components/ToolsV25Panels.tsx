import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Download,
  EyeOff,
  FileCode2,
  FileDiff,
  Gauge,
  Images,
  Play,
  ShieldCheck,
  Sparkles,
  UserCheck,
  XCircle,
} from 'lucide-react';
import {
  compressPdfToTargetSize,
  createDemoPiiInvoicePdf,
  exportPdfToImagesZip,
  extractPdfSpatialText,
  trueRasterizedRedaction,
  type ExportImagesZipResult,
  type ExtractedPdfTextResult,
  type ImageExportFormat,
  type TargetCompressResult,
  type TrueRedactionResult,
} from '../core/browserPdfOps';
import {
  analyzeResumeAtsReadiness,
  computePdfTextDiff,
  scanIndianPii,
  type IndianPiiScanResult,
  type PdfTextDiffResult,
  type ResumeAtsReport,
} from '../core/intelligence';
import { inspectPdf } from '../core/pdfEngine';
import { createPrivacyReceipt, formatBytes, type PrivacyReceipt } from '../core/privacyProof';
import type { LoadedPdfFile, SessionReceiptEntry, ToastTone } from '../types/session';
import { triggerFileDownload, triggerPdfDownload } from '../utils/download';
import { PrivacyReceiptPanel } from './PrivacyReceiptPanel';
import type { ToolId } from './toolRegistry';
import { ActionButton } from './ui/ActionButton';
import { StatusBadge } from './ui/StatusBadge';

interface ToolsV25PanelsProps {
  activeToolId: ToolId;
  files: LoadedPdfFile[];
  primaryFile: LoadedPdfFile | null;
  onLoadCustomDemoPdfs: (items: Array<{ name: string; bytes: Uint8Array; isDemo: boolean }>) => Promise<void>;
  onChainOutput: (bytes: Uint8Array, name: string) => Promise<void>;
  onRecordReceipt: (entry: SessionReceiptEntry) => void;
  onNotify: (tone: ToastTone, title: string, detail?: string) => void;
}

export const ToolsV25Panels: React.FC<ToolsV25PanelsProps> = ({
  activeToolId,
  files,
  primaryFile,
  onLoadCustomDemoPdfs,
  onChainOutput,
  onRecordReceipt,
  onNotify,
}) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 1) PDF -> Images ZIP state
  const [imgFormat, setImgFormat] = useState<ImageExportFormat>('png');
  const [imgScale, setImgScale] = useState(1.5);
  const [imgZipResult, setImgZipResult] = useState<ExportImagesZipResult | null>(null);

  // 2) PDF -> TXT & Markdown state
  const [extractedResult, setExtractedResult] = useState<ExtractedPdfTextResult | null>(null);
  const [extractTab, setExtractTab] = useState<'markdown' | 'txt'>('markdown');

  // 3) Target Size Compressor state
  const [targetKb, setTargetKb] = useState(200);
  const [compressResult, setCompressResult] = useState<{
    data: TargetCompressResult;
    receipt: PrivacyReceipt;
    filename: string;
  } | null>(null);

  // 4) Indian PII Scanner & True Rasterized Redactor state
  const [piiScan, setPiiScan] = useState<IndianPiiScanResult | null>(null);
  const [selectedTerms, setSelectedTerms] = useState<string[]>([]);
  const [customTermInput, setCustomTermInput] = useState('');
  const [maskAadhaarOnly, setMaskAadhaarOnly] = useState(true);
  const [redactionOutput, setRedactionOutput] = useState<{
    res: TrueRedactionResult;
    receipt: PrivacyReceipt;
    filename: string;
  } | null>(null);

  // 5) Resume ATS Readiness state
  const [atsReport, setAtsReport] = useState<ResumeAtsReport | null>(null);

  // 6) PDF Text & Amount Diff state
  const [diffResult, setDiffResult] = useState<PdfTextDiffResult | null>(null);

  // Reset tool-specific outputs cleanly when switching active file or tool
  useEffect(() => {
    setBusy(false);
    setError(null);
    setImgZipResult(null);
    setExtractedResult(null);
    setCompressResult(null);
    setPiiScan(null);
    setSelectedTerms([]);
    setRedactionOutput(null);
    setAtsReport(null);
    setDiffResult(null);
  }, [activeToolId, primaryFile?.id]);

  // Auto-scan PII when opening Indian PII & Redact with an active PDF
  useEffect(() => {
    if (activeToolId !== 'piiRedactor' || !primaryFile) return;
    let cancelled = false;
    setBusy(true);
    extractPdfSpatialText(primaryFile.bytes)
      .then((ext) => {
        if (cancelled) return;
        const scan = scanIndianPii(ext.fullText);
        setPiiScan(scan);
        setSelectedTerms(Array.from(new Set(scan.findings.map((f) => f.value))));
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to scan PDF text.');
        }
      })
      .finally(() => {
        if (!cancelled) setBusy(false);
      });
    return () => {
      cancelled = true;
      setBusy(false);
    };
  }, [activeToolId, primaryFile]);

  const baseName = primaryFile ? primaryFile.name.replace(/\.pdf$/i, '') : 'pocketpdf-document';

  const handleLoadDemoPiiSingle = async () => {
    setError(null);
    const bytes = await createDemoPiiInvoicePdf('v1');
    await onLoadCustomDemoPdfs([{ name: 'Demo-KYC-Invoice-V1.pdf', bytes, isDemo: true }]);
  };

  const handleLoadDemoDiffPair = async () => {
    setError(null);
    const [b1, b2] = await Promise.all([
      createDemoPiiInvoicePdf('v1'),
      createDemoPiiInvoicePdf('v2'),
    ]);
    await onLoadCustomDemoPdfs([
      { name: 'Demo-Invoice-V1.pdf', bytes: b1, isDemo: true },
      { name: 'Demo-Invoice-V2.pdf', bytes: b2, isDemo: true },
    ]);
  };

  // --- PANEL 1: PDF -> Images + fflate ZIP ---
  if (activeToolId === 'pdfToImages') {
    const runExport = async () => {
      if (!primaryFile) return;
      setBusy(true);
      setError(null);
      try {
        const res = await exportPdfToImagesZip(primaryFile.bytes, {
          format: imgFormat,
          scale: imgScale,
          quality: 0.9,
          baseName,
        });
        setImgZipResult(res);
        onNotify(
          'success',
          `Rendered ${res.pageCount} ${imgFormat.toUpperCase()} Page${res.pageCount === 1 ? '' : 's'}`,
          `Packed offline ZIP (${formatBytes(res.zipBytes.byteLength)}) · 0 bytes uploaded.`
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to render PDF images.');
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <span className="block text-sm font-medium text-slate-200 mb-2">Image Format</span>
            <div className="inline-flex rounded-xl border border-slate-800 bg-[#050816] p-1 gap-1">
              {(['png', 'jpeg', 'webp'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setImgFormat(fmt)}
                  className={`min-h-[44px] px-4 rounded-lg text-sm font-mono uppercase transition-colors ${
                    imgFormat === fmt
                      ? 'bg-[#00E5FF] text-[#050816] font-semibold'
                      : 'text-slate-300 hover:text-slate-100'
                  }`}
                >
                  {fmt}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-sm">
              <label htmlFor="img-dpi-scale" className="font-medium text-slate-200">
                Render Resolution
              </label>
              <span className="font-mono text-[#00E5FF]">
                {imgScale.toFixed(1)}× ({Math.round(imgScale * 72)} DPI)
              </span>
            </div>
            <input
              id="img-dpi-scale"
              type="range"
              min={1.0}
              max={2.5}
              step={0.25}
              value={imgScale}
              onChange={(e) => setImgScale(Number(e.target.value))}
              className="mt-2.5 w-full accent-[#00E5FF]"
            />
          </div>
        </div>

        {error && (
          <div role="alert" className="rounded-xl border border-rose-500/45 bg-rose-950/35 px-4 py-3 text-sm text-rose-200 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="pt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80">
          <span className="text-xs text-slate-400">
            Lazy <span className="font-mono">pdfjs-dist</span> + <span className="font-mono">fflate</span> ZIP
          </span>
          <ActionButton
            variant="primary"
            size="lg"
            loading={busy}
            loadingLabel="Rendering Pages..."
            icon={<Images className="w-4 h-4" />}
            onClick={() => void runExport()}
            disabled={!primaryFile}
          >
            Render &amp; Pack ZIP
          </ActionButton>
        </div>

        {imgZipResult && (
          <div className="rounded-2xl border border-emerald-500/35 bg-[#050816]/85 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <StatusBadge tone="emerald">
                  {imgZipResult.pageCount} Pages Packed Locally · 0 Bytes Uploaded
                </StatusBadge>
                <p className="mt-1 text-xs font-mono text-slate-400">
                  {imgZipResult.zipFilename} ({formatBytes(imgZipResult.zipBytes.byteLength)})
                </p>
              </div>
              <ActionButton
                variant="emerald"
                size="md"
                icon={<Download className="w-4 h-4" />}
                onClick={() =>
                  triggerFileDownload(
                    imgZipResult.zipBytes,
                    imgZipResult.zipFilename,
                    'application/zip'
                  )
                }
              >
                Download ZIP Archive
              </ActionButton>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              {imgZipResult.images.map((img) => (
                <button
                  key={img.name}
                  type="button"
                  onClick={() => triggerFileDownload(img.bytes, img.name, img.mimeType)}
                  className="min-h-[40px] px-3 rounded-xl border border-slate-700 bg-[#0b1229] text-xs font-mono text-slate-200 hover:border-[#00E5FF] hover:text-[#00E5FF] inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>
                    P{img.pageNumber} ({formatBytes(img.bytes.byteLength)})
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // --- PANEL 2: PDF -> TXT & Markdown ---
  if (activeToolId === 'pdfToMarkdown') {
    const runExtract = async () => {
      if (!primaryFile) return;
      setBusy(true);
      setError(null);
      try {
        const res = await extractPdfSpatialText(primaryFile.bytes);
        setExtractedResult(res);
        onNotify(
          'success',
          'Text & Markdown Extracted',
          `Parsed ${res.pageCount} page${res.pageCount === 1 ? '' : 's'} locally with automatic heading detection.`
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to extract PDF text.');
      } finally {
        setBusy(false);
      }
    };

    const activeText = extractedResult
      ? extractTab === 'markdown'
        ? extractedResult.markdown
        : extractedResult.fullText
      : '';

    return (
      <div className="space-y-4">
        <p className="text-sm text-slate-300">
          Extracts spatial text and font-size metadata locally via lazy{' '}
          <span className="font-mono text-[#00E5FF]">pdfjs-dist</span> to detect headings (
          <span className="font-mono"># / ##</span>) and bullet points cleanly.
        </p>

        {error && (
          <div role="alert" className="rounded-xl border border-rose-500/45 bg-rose-950/35 px-4 py-3 text-sm text-rose-200">
            {error}
          </div>
        )}

        <div className="pt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80">
          <span className="text-xs text-slate-400">100% offline spatial extraction</span>
          <ActionButton
            variant="primary"
            size="lg"
            loading={busy}
            loadingLabel="Extracting Text..."
            icon={<FileCode2 className="w-4 h-4" />}
            onClick={() => void runExtract()}
            disabled={!primaryFile}
          >
            Extract TXT &amp; Markdown
          </ActionButton>
        </div>

        {extractedResult && (
          <div className="rounded-2xl border border-slate-800 bg-[#050816]/90 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="inline-flex rounded-xl border border-slate-800 bg-[#0b1229] p-1 gap-1">
                <button
                  type="button"
                  onClick={() => setExtractTab('markdown')}
                  className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold ${
                    extractTab === 'markdown'
                      ? 'bg-[#00E5FF] text-[#050816]'
                      : 'text-slate-300 hover:text-slate-100'
                  }`}
                >
                  Markdown (.md)
                </button>
                <button
                  type="button"
                  onClick={() => setExtractTab('txt')}
                  className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold ${
                    extractTab === 'txt'
                      ? 'bg-[#00E5FF] text-[#050816]'
                      : 'text-slate-300 hover:text-slate-100'
                  }`}
                >
                  Plain Text (.txt)
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <ActionButton
                  variant="secondary"
                  size="sm"
                  icon={<Copy className="w-4 h-4" />}
                  onClick={() => {
                    void navigator.clipboard.writeText(activeText);
                    onNotify('info', 'Copied to Clipboard');
                  }}
                >
                  Copy
                </ActionButton>
                <ActionButton
                  variant="emerald"
                  size="sm"
                  icon={<Download className="w-4 h-4" />}
                  onClick={() =>
                    triggerFileDownload(
                      activeText,
                      `${baseName}.${extractTab === 'markdown' ? 'md' : 'txt'}`,
                      extractTab === 'markdown' ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8'
                    )
                  }
                >
                  Download .{extractTab === 'markdown' ? 'md' : 'txt'}
                </ActionButton>
              </div>
            </div>

            <pre className="max-h-72 overflow-y-auto rounded-xl border border-slate-800 bg-[#040713] p-3.5 text-xs font-mono text-slate-200 whitespace-pre-wrap break-words">
              {activeText || '(No selectable text found on these pages)'}
            </pre>
          </div>
        )}
      </div>
    );
  }

  // --- PANEL 3: Target File Size Compressor ---
  if (activeToolId === 'targetCompress') {
    const presets = [
      { label: '< 200 KB (UPSC / MPSC)', kb: 200 },
      { label: '< 500 KB (College Portal)', kb: 500 },
      { label: '< 1 MB', kb: 1024 },
      { label: '< 2 MB (Visa / Job Portal)', kb: 2048 },
    ];

    const runCompress = async () => {
      if (!primaryFile) return;
      setBusy(true);
      setError(null);
      const t0 = performance.now();
      try {
        const targetBytes = Math.round(targetKb * 1024);
        const data = await compressPdfToTargetSize(primaryFile.bytes, targetBytes);
        const outInfo = await inspectPdf(data.bytes);
        const receipt = await createPrivacyReceipt({
          operation: `Target Size Compress (≤ ${targetKb} KB)`,
          inputBuffers: [primaryFile.bytes],
          outputBuffer: data.bytes,
          durationMs: performance.now() - t0,
          inputPageCount: primaryFile.inspection.pageCount,
          outputPageCount: outInfo.pageCount,
        });
        const filename = `${baseName}-under-${targetKb}kb.pdf`;
        setCompressResult({ data, receipt, filename });
        onRecordReceipt({
          id: `receipt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          filename,
          bytes: data.bytes,
          receipt,
          extraNotes: [
            `Binary-searched scale ${data.usedScale}× & JPEG quality ${Math.round(data.usedQuality * 100)}%: ${formatBytes(data.beforeBytes)} → ${formatBytes(data.afterBytes)}.`,
          ],
        });
        onNotify(
          'success',
          data.hitTarget ? `Compressed Under ${targetKb} KB` : 'Closest Size Reached',
          `Final size: ${formatBytes(data.afterBytes)} · 0 bytes uploaded.`
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Compression failed.');
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {presets.map((p) => (
            <button
              key={p.kb}
              type="button"
              onClick={() => setTargetKb(p.kb)}
              className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-medium transition-colors ${
                targetKb === p.kb
                  ? 'border-[#00E5FF] bg-[#00E5FF]/15 text-[#00E5FF]'
                  : 'border-slate-700 bg-[#050816] text-slate-300 hover:border-slate-600'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="max-w-xs">
          <label htmlFor="compress-target-kb" className="block text-sm font-medium text-slate-200">
            Target Maximum Size (KB)
          </label>
          <input
            id="compress-target-kb"
            type="number"
            min={24}
            max={20480}
            value={targetKb}
            onChange={(e) => setTargetKb(Math.max(24, Number(e.target.value) || 24))}
            className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3.5 py-2 text-sm font-mono text-slate-100 focus:border-[#00E5FF] focus:outline-none"
          />
        </div>

        {error && (
          <div role="alert" className="rounded-xl border border-rose-500/45 bg-rose-950/35 px-4 py-3 text-sm text-rose-200">
            {error}
          </div>
        )}

        <div className="pt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80">
          <span className="text-xs text-slate-400">
            Binary-searches JPEG quality &amp; DPI scale locally
          </span>
          <ActionButton
            variant="primary"
            size="lg"
            loading={busy}
            loadingLabel="Compressing Locally..."
            icon={<Gauge className="w-4 h-4" />}
            onClick={() => void runCompress()}
            disabled={!primaryFile}
          >
            Compress Under {targetKb} KB
          </ActionButton>
        </div>

        {compressResult && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-800 bg-[#050816]/85 px-4 py-3 text-xs font-mono">
              <StatusBadge tone={compressResult.data.hitTarget ? 'emerald' : 'amber'}>
                {compressResult.data.hitTarget ? 'Target Size Met' : 'Minimum Reached'}
              </StatusBadge>
              <span className="text-slate-300">
                {formatBytes(compressResult.data.beforeBytes)} →{' '}
                <strong className="text-[#00E5FF]">
                  {formatBytes(compressResult.data.afterBytes)}
                </strong>{' '}
                (Scale {compressResult.data.usedScale}× · JPEG{' '}
                {Math.round(compressResult.data.usedQuality * 100)}%)
              </span>
            </div>
            <PrivacyReceiptPanel
              receipt={compressResult.receipt}
              outputFilename={compressResult.filename}
              onDownload={() =>
                triggerPdfDownload(compressResult.data.bytes, compressResult.filename)
              }
              onChainIntoNextTool={() =>
                onChainOutput(compressResult.data.bytes, compressResult.filename)
              }
            />
          </div>
        )}
      </div>
    );
  }

  // --- PANEL 4: Indian PII Scanner & True Rasterized Redaction ---
  if (activeToolId === 'piiRedactor') {
    const toggleTerm = (term: string) => {
      setSelectedTerms((prev) =>
        prev.includes(term) ? prev.filter((t) => t !== term) : [...prev, term]
      );
    };

    const runRedaction = async () => {
      if (!primaryFile) return;
      setBusy(true);
      setError(null);
      const t0 = performance.now();
      try {
        const extraTerms = customTermInput
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean);
        const allTerms = Array.from(new Set([...selectedTerms, ...extraTerms]));

        const res = await trueRasterizedRedaction(primaryFile.bytes, {
          termsToRedact: allTerms,
          maskAadhaarOnly,
          scale: 2.0,
        });

        const outInfo = await inspectPdf(res.bytes);
        const receipt = await createPrivacyReceipt({
          operation: maskAadhaarOnly
            ? 'True Rasterized Redaction (Masked Aadhaar)'
            : 'True Rasterized Redaction',
          inputBuffers: [primaryFile.bytes],
          outputBuffer: res.bytes,
          durationMs: performance.now() - t0,
          inputPageCount: primaryFile.inspection.pageCount,
          outputPageCount: outInfo.pageCount,
        });
        const filename = `${baseName}-redacted.pdf`;
        setRedactionOutput({ res, receipt, filename });
        onRecordReceipt({
          id: `receipt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          filename,
          bytes: res.bytes,
          receipt,
          extraNotes: [
            `Burned ${res.boxesPainted} opaque pixel redaction box(es) across ${res.redactedPageNumbers.length} page(s). Post-redaction text audit: ${res.verification.clean ? '0 leaked terms' : `${res.verification.leakedTerms.length} remaining`}.`,
          ],
        });
        onNotify(
          'success',
          res.verification.clean ? 'True Redaction Verified Clean' : 'Redaction Complete',
          `Post-redaction audit checked ${res.verification.checkedCount} term(s) · 0 bytes uploaded.`
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Redaction failed.');
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {piiScan && (
              <>
                <StatusBadge
                  tone={
                    piiScan.riskScore === 0
                      ? 'emerald'
                      : piiScan.riskScore >= 50
                        ? 'danger'
                        : 'amber'
                  }
                >
                  PII Risk: {piiScan.riskScore}/100 ({piiScan.riskLevel})
                </StatusBadge>
                <span className="text-xs font-mono text-slate-400">
                  {piiScan.findings.length} finding{piiScan.findings.length === 1 ? '' : 's'}
                </span>
              </>
            )}
          </div>

          <ActionButton
            variant="secondary"
            size="sm"
            icon={<Sparkles className="w-3.5 h-3.5 text-[#00E5FF]" />}
            onClick={() => void handleLoadDemoPiiSingle()}
          >
            Load Demo KYC / PII PDF
          </ActionButton>
        </div>

        {piiScan && piiScan.findings.length > 0 ? (
          <div className="rounded-xl border border-slate-800 bg-[#050816]/85 divide-y divide-slate-800/80">
            {piiScan.findings.map((f, idx) => {
              const checked = selectedTerms.includes(f.value);
              return (
                <label
                  key={`${f.type}-${f.start}-${idx}`}
                  className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 cursor-pointer hover:bg-slate-900/50"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleTerm(f.value)}
                      className="w-5 h-5 rounded accent-[#00E5FF] shrink-0"
                    />
                    <span className="min-w-0">
                      <span className="block text-xs font-semibold text-slate-200">{f.label}</span>
                      <span className="block text-xs font-mono text-amber-300 break-all">
                        Masked: {f.masked}
                      </span>
                    </span>
                  </span>
                  <StatusBadge tone={f.severity === 'critical' ? 'danger' : 'amber'}>
                    {f.type.toUpperCase()}
                  </StatusBadge>
                </label>
              );
            })}
          </div>
        ) : (
          !busy && (
            <div className="rounded-xl border border-slate-800 bg-[#050816]/80 px-4 py-3 text-sm text-slate-300">
              No Verhoeff-validated Aadhaar, PAN, IFSC, UPI, Mobile, Email, or Luhn Card numbers
              detected in this document. You can still type custom terms below or tap{' '}
              <strong className="text-[#00E5FF]">Load Demo KYC / PII PDF</strong> to test.
            </div>
          )
        )}

        <div>
          <label htmlFor="custom-redact-terms" className="block text-sm font-medium text-slate-200">
            Additional Custom Terms to Burn (comma-separated)
          </label>
          <input
            id="custom-redact-terms"
            type="text"
            value={customTermInput}
            onChange={(e) => setCustomTermInput(e.target.value)}
            placeholder="e.g. Salary, Account No, Confidential Client"
            className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3.5 py-2 text-sm text-slate-100 focus:border-[#00E5FF] focus:outline-none"
          />
        </div>

        <label className="flex items-center gap-3 min-h-[44px] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={maskAadhaarOnly}
            onChange={(e) => setMaskAadhaarOnly(e.target.checked)}
            className="w-5 h-5 rounded accent-[#00E5FF]"
          />
          <span className="text-sm text-slate-200">
            <strong>Masked Aadhaar Mode:</strong> Permanently blackout first 8 digits while keeping
            the last 4 digits visible (UIDAI compliant)
          </span>
        </label>

        {error && (
          <div role="alert" className="rounded-xl border border-rose-500/45 bg-rose-950/35 px-4 py-3 text-sm text-rose-200">
            {error}
          </div>
        )}

        <div className="pt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80">
          <span className="text-xs text-slate-400">
            Rasterizes redacted pages to pixels — destroys underlying PDF text stream
          </span>
          <ActionButton
            variant="danger"
            size="lg"
            loading={busy}
            loadingLabel="Rasterizing & Auditing..."
            icon={<EyeOff className="w-4 h-4" />}
            onClick={() => void runRedaction()}
            disabled={!primaryFile}
          >
            Burn True Redaction
          </ActionButton>
        </div>

        {redactionOutput && (
          <div className="space-y-3">
            <div
              className={`rounded-xl border px-4 py-3 text-sm flex items-start gap-2.5 ${
                redactionOutput.res.verification.clean
                  ? 'border-emerald-500/45 bg-emerald-500/10 text-emerald-200'
                  : 'border-amber-500/45 bg-amber-500/10 text-amber-200'
              }`}
            >
              <ShieldCheck className="w-5 h-5 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">
                  {redactionOutput.res.verification.clean
                    ? `Post-Redaction Proof Passed: 0 Leaked Matches Across Output PDF`
                    : `Post-Redaction Warning: ${redactionOutput.res.verification.leakedTerms.length} term(s) still found`}
                </p>
                <p className="text-xs opacity-90 mt-0.5">
                  Painted {redactionOutput.res.boxesPainted} opaque pixel redaction box(es) across{' '}
                  {redactionOutput.res.redactedPageNumbers.length} rasterized page(s). Checked{' '}
                  {redactionOutput.res.verification.checkedCount} redacted term(s).
                </p>
              </div>
            </div>

            <PrivacyReceiptPanel
              receipt={redactionOutput.receipt}
              outputFilename={redactionOutput.filename}
              onDownload={() =>
                triggerPdfDownload(redactionOutput.res.bytes, redactionOutput.filename)
              }
              onChainIntoNextTool={() =>
                onChainOutput(redactionOutput.res.bytes, redactionOutput.filename)
              }
            />
          </div>
        )}
      </div>
    );
  }

  // --- PANEL 5: Resume ATS Readiness ---
  if (activeToolId === 'resumeAts') {
    const runAts = async () => {
      if (!primaryFile) return;
      setBusy(true);
      setError(null);
      try {
        const ext = await extractPdfSpatialText(primaryFile.bytes);
        const report = analyzeResumeAtsReadiness({
          text: ext.fullText,
          pageCount: primaryFile.inspection.pageCount,
          byteSize: primaryFile.bytes.byteLength,
          metadata: primaryFile.inspection.metadata,
        });
        setAtsReport(report);
        onNotify(
          'success',
          `ATS Score: ${report.score}/100 (${report.grade})`,
          `Analyzed ${report.wordCount} selectable words locally.`
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to analyze resume PDF.');
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-slate-300">
            Audits selectable text density (flags image-only scans), portal size limits (≤ 2 MB),
            extractable contact info, and hidden metadata leaks.
          </p>
          <ActionButton
            variant="secondary"
            size="sm"
            icon={<Sparkles className="w-3.5 h-3.5 text-[#00E5FF]" />}
            onClick={() => void handleLoadDemoPiiSingle()}
          >
            Load Demo Resume/KYC PDF
          </ActionButton>
        </div>

        {error && (
          <div role="alert" className="rounded-xl border border-rose-500/45 bg-rose-950/35 px-4 py-3 text-sm text-rose-200">
            {error}
          </div>
        )}

        <div className="pt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80">
          <span className="text-xs text-slate-400">100% deterministic local ATS heuristic audit</span>
          <ActionButton
            variant="primary"
            size="lg"
            loading={busy}
            loadingLabel="Auditing Resume..."
            icon={<UserCheck className="w-4 h-4" />}
            onClick={() => void runAts()}
            disabled={!primaryFile}
          >
            Run Resume ATS Audit
          </ActionButton>
        </div>

        {atsReport && (
          <div className="rounded-2xl border border-slate-800 bg-[#050816]/90 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2.5">
                  <span className="text-3xl font-bold font-mono tabular-nums text-[#00E5FF]">
                    {atsReport.score}/100
                  </span>
                  <StatusBadge
                    tone={
                      atsReport.score >= 85
                        ? 'emerald'
                        : atsReport.score >= 70
                          ? 'cyan'
                          : atsReport.score >= 45
                            ? 'amber'
                            : 'danger'
                    }
                  >
                    {atsReport.grade}
                  </StatusBadge>
                </div>
                <p className="text-xs font-mono text-slate-400 mt-1">
                  {atsReport.wordCount} selectable words · {atsReport.selectableCharCount} chars
                </p>
              </div>
              {atsReport.isImageOnlyScan && (
                <StatusBadge tone="danger">Image-Only Scan Detected</StatusBadge>
              )}
            </div>

            <div className="divide-y divide-slate-800/80 rounded-xl border border-slate-800 bg-[#070d22]/80">
              {atsReport.checks.map((chk) => (
                <div key={chk.id} className="flex items-start gap-3 px-3.5 py-2.5">
                  {chk.passed ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-100">{chk.label}</p>
                    <p className="text-xs text-slate-400 mt-0.5">{chk.detail}</p>
                  </div>
                </div>
              ))}
            </div>

            {atsReport.recommendations.length > 0 && (
              <div className="space-y-1.5 text-xs text-amber-200">
                <p className="font-semibold text-amber-100">Actionable Improvements:</p>
                <ul className="list-disc pl-5 space-y-1">
                  {atsReport.recommendations.map((rec, i) => (
                    <li key={i}>{rec}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // --- PANEL 6: PDF Text & Amount Diff ---
  if (activeToolId === 'pdfTextDiff') {
    const runDiff = async () => {
      if (files.length < 2) {
        setError('Load 2 PDFs to compare, or tap "Load Demo V1 + V2 Invoices" above.');
        return;
      }
      setBusy(true);
      setError(null);
      try {
        const [extA, extB] = await Promise.all([
          extractPdfSpatialText(files[0].bytes),
          extractPdfSpatialText(files[1].bytes),
        ]);
        const res = computePdfTextDiff(extA.fullText, extB.fullText);
        setDiffResult(res);
        onNotify(
          'success',
          `Diff Complete (${res.similarityPercent}% Similar)`,
          `${res.numericChanges.length} altered currency/numeric amount(s) highlighted.`
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to compare PDFs.');
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-mono text-slate-300 space-y-0.5">
            <p>
              <strong>Doc A:</strong> {files[0]?.name ?? 'Not loaded'}
            </p>
            <p>
              <strong>Doc B:</strong> {files[1]?.name ?? 'Load 2nd PDF'}
            </p>
          </div>

          <ActionButton
            variant="secondary"
            size="sm"
            icon={<Sparkles className="w-3.5 h-3.5 text-[#00E5FF]" />}
            onClick={() => void handleLoadDemoDiffPair()}
          >
            Load Demo V1 + V2 Invoices
          </ActionButton>
        </div>

        {error && (
          <div role="alert" className="rounded-xl border border-rose-500/45 bg-rose-950/35 px-4 py-3 text-sm text-rose-200">
            {error}
          </div>
        )}

        <div className="pt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80">
          <span className="text-xs text-slate-400">
            Line-by-line LCS diff + currency/number alteration detector
          </span>
          <ActionButton
            variant="primary"
            size="lg"
            loading={busy}
            loadingLabel="Comparing PDFs..."
            icon={<Play className="w-4 h-4 fill-current" />}
            onClick={() => void runDiff()}
          >
            Compare PDF Text &amp; Amounts
          </ActionButton>
        </div>

        {diffResult && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge tone="cyan">
                Similarity: {diffResult.similarityPercent}%
              </StatusBadge>
              <StatusBadge tone="emerald">+{diffResult.addedCount} Added</StatusBadge>
              <StatusBadge tone="danger">-{diffResult.removedCount} Removed</StatusBadge>
              {diffResult.numericChanges.length > 0 && (
                <StatusBadge tone="amber" icon={<FileDiff className="w-3.5 h-3.5" />}>
                  {diffResult.numericChanges.length} Amount Change
                  {diffResult.numericChanges.length === 1 ? '' : 's'}
                </StatusBadge>
              )}
            </div>

            {diffResult.numericChanges.length > 0 && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 space-y-2">
                <p className="text-xs font-semibold text-amber-100">
                  Altered Currency &amp; Numeric Amounts Detected:
                </p>
                <div className="space-y-1.5">
                  {diffResult.numericChanges.map((chg, idx) => (
                    <div
                      key={idx}
                      className="flex flex-wrap items-center gap-2 text-xs font-mono"
                    >
                      <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-200 line-through">
                        {chg.removedAmount}
                      </span>
                      <span className="text-slate-400">→</span>
                      <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-200 font-semibold">
                        {chg.addedAmount}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-800 bg-[#040713] p-2 font-mono text-xs space-y-0.5">
              {diffResult.lines.map((line, idx) => (
                <div
                  key={idx}
                  className={`px-2.5 py-1 rounded ${
                    line.type === 'added'
                      ? 'bg-emerald-500/15 text-emerald-200'
                      : line.type === 'removed'
                        ? 'bg-rose-500/15 text-rose-200'
                        : 'text-slate-400'
                  }`}
                >
                  <span className="inline-block w-4 select-none opacity-70">
                    {line.type === 'added' ? '+' : line.type === 'removed' ? '-' : ' '}
                  </span>
                  <span className="break-words">{line.text}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  return null;
};
