import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Calculator,
  CheckCircle2,
  Download,
  FileSearch,
  Gavel,
  Highlighter,
  KeyRound,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  createDemoLegalContractPdf,
  scanAndHighlightClauseRisksInPdf,
} from '../core/browserPdfOps';
import {
  applyFormAutoCalculations,
  auditPdfForensicsTimeline,
  buildLegalExhibitBinderPdf,
  cleanRebuildLinearPdf,
  createDemoCalcFormPdf,
  createSamplePdf,
  inspectAcroFormFields,
  inspectPdf,
  signPdfWithWebCryptoEcdsa,
  verifyPdfWebCryptoSignature,
  type ClauseRiskHit,
  type CleanRebuildResult,
  type FormCalcOperation,
  type LegalExhibitEntryReport,
  type PadesSignResult,
  type PadesVerifyResult,
  type PdfForensicsTimelineReport,
} from '../core/pdfEngine';
import { createPrivacyReceipt, formatBytes, type PrivacyReceipt } from '../core/privacyProof';
import type { LoadedPdfFile, SessionReceiptEntry, ToastTone } from '../types/session';
import { triggerFileDownload, triggerPdfDownload } from '../utils/download';
import { PrivacyReceiptPanel } from './PrivacyReceiptPanel';
import type { ToolId } from './toolRegistry';
import { ActionButton } from './ui/ActionButton';

interface ToolsV42SecurityLegalPanelsProps {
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

export const ToolsV42SecurityLegalPanels: React.FC<ToolsV42SecurityLegalPanelsProps> = ({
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

  // Tool 25: Cryptographic ECDSA / PAdES Signer & Verifier
  const [padesMode, setPadesMode] = useState<'sign' | 'verify'>('sign');
  const [signerName, setSignerName] = useState('Praduman Supanekar');
  const [signerEmail, setSignerEmail] = useState('signer@pocketpdf.local');
  const [signReason, setSignReason] = useState('Document Integrity & Approval');
  const [signLocation, setSignLocation] = useState('Local Offline Device');
  const [signPage, setSignPage] = useState(1);
  const [signResult, setSignResult] = useState<PadesSignResult | null>(null);
  const [verifyResult, setVerifyResult] = useState<PadesVerifyResult | null>(null);

  // Tool 26: Interactive PDF Form Auto-Calculation Engine
  const [formFieldNames, setFormFieldNames] = useState<string[]>([]);
  const [calcOp, setCalcOp] = useState<FormCalcOperation>('SUM');
  const [calcSources, setCalcSources] = useState('travel_cost, hotel_cost, meal_cost');
  const [calcTarget, setCalcTarget] = useState('total_claim');
  const [calcComputed, setCalcComputed] = useState<Record<string, number> | null>(null);

  // Tool 27: Legal Court Exhibit Index & Bates Binder
  const [caseTitle, setCaseTitle] = useState('Acme Technologies Pvt. Ltd. v. Meridian Logistics');
  const [caseNumber, setCaseNumber] = useState('COMS-2026-0418');
  const [courtName, setCourtName] = useState('High Court Commercial Division');
  const [binderPrefix, setBinderPrefix] = useState('EXH-');
  const [binderStart, setBinderStart] = useState(1);
  const [binderEntries, setBinderEntries] = useState<LegalExhibitEntryReport[]>([]);

  // Tool 28: Clause & Keyword Risk Highlighter
  const [customClauseKeywords, setCustomClauseKeywords] = useState('confidentiality, renewal');
  const [burnHighlights, setBurnHighlights] = useState(true);
  const [clauseHits, setClauseHits] = useState<ClauseRiskHit[] | null>(null);
  const [highlightsBurned, setHighlightsBurned] = useState(0);

  // Tool 29: Deep PDF Forensics & Tamper Timeline Auditor
  const [forensicsReport, setForensicsReport] = useState<PdfForensicsTimelineReport | null>(null);

  // Tool 30: Incremental Save Cleaner & Clean Rebuild
  const [rebuildReport, setRebuildReport] = useState<CleanRebuildResult | null>(null);

  const baseName = primaryFile ? primaryFile.name.replace(/\.pdf$/i, '') : 'document';

  useEffect(() => {
    setError(null);
    setOutput(null);
    setSignResult(null);
    setVerifyResult(null);
    setCalcComputed(null);
    setBinderEntries([]);
    setClauseHits(null);
    setHighlightsBurned(0);
    setForensicsReport(null);
    setRebuildReport(null);

    if (activeToolId === 'padesCryptoSigner' && primaryFile) {
      setSignPage(primaryFile.inspection.pageCount);
    }

    if (activeToolId === 'formCalcEngine' && primaryFile) {
      inspectAcroFormFields(primaryFile.bytes)
        .then((fields) => {
          const textFields = fields.filter((f) => f.type === 'text').map((f) => f.name);
          setFormFieldNames(textFields);
          if (textFields.length >= 2) {
            setCalcSources(textFields.slice(0, -1).join(', '));
            setCalcTarget(textFields[textFields.length - 1]);
          }
        })
        .catch(() => setFormFieldNames([]));
    }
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
    });
  };

  /* -------------------- Tool 25: ECDSA / PAdES Signer & Verifier -------------------- */
  const handleRunPadesSign = async () => {
    if (!primaryFile) {
      setError('Load a PDF first to sign with ECDSA P-256.');
      return;
    }
    setRunning(true);
    setError(null);
    setOutput(null);
    setSignResult(null);
    const start = performance.now();
    try {
      const res = await signPdfWithWebCryptoEcdsa(primaryFile.bytes, {
        signerName,
        signerEmail,
        reason: signReason,
        location: signLocation,
        pageNumber: signPage,
      });
      setSignResult(res);
      await commitPdfResult(
        'ECDSA P-256 / PAdES Digital Sign',
        [primaryFile.bytes],
        res.bytes,
        `${baseName}-pades-signed.pdf`,
        start,
        [
          `Signed locally via Web Crypto ECDSA P-256 + SHA-256 (zero CA server upload)`,
          `Key Fingerprint: ${res.certificate.keyFingerprintSha256.slice(0, 16)}…`,
          `Visual cryptographic seal stamped on page ${signPage} + ISO /Sig & Catalog certificate embedded`,
        ]
      );
      onNotify('success', 'PDF Cryptographically Signed', `ECDSA P-256 seal embedded by ${signerName}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign PDF.');
    } finally {
      setRunning(false);
    }
  };

  const handleRunPadesVerify = async () => {
    if (!primaryFile) {
      setError('Load a signed PDF first to verify its ECDSA signature.');
      return;
    }
    setRunning(true);
    setError(null);
    setVerifyResult(null);
    try {
      const res = await verifyPdfWebCryptoSignature(primaryFile.bytes);
      setVerifyResult(res);
      onNotify(
        res.cryptographicallyValid && res.contentIntact ? 'success' : 'info',
        res.hasSignature
          ? res.cryptographicallyValid && res.contentIntact
            ? 'Signature Valid & Intact'
            : 'Signature Verification Alert'
          : 'No Signature Found',
        res.summary
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify PDF signature.');
    } finally {
      setRunning(false);
    }
  };

  /* -------------------- Tool 26: Interactive Form Auto-Calc -------------------- */
  const handleLoadDemoCalcForm = async () => {
    setRunning(true);
    setError(null);
    try {
      const bytes = await createDemoCalcFormPdf();
      await onLoadCustomDemoPdfs([{ name: 'demo-expense-claim-form.pdf', bytes, isDemo: true }]);
      onNotify('success', 'Loaded Demo Expense Claim Form', 'Ready to inject SUM auto-calculation');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create demo form.');
    } finally {
      setRunning(false);
    }
  };

  const handleApplyFormCalc = async () => {
    if (!primaryFile) {
      setError('Load an interactive AcroForm PDF (or click "Load Demo Expense Form").');
      return;
    }
    const sources = calcSources
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (sources.length === 0 || !calcTarget.trim()) {
      setError('Specify at least one source field name and one target field name.');
      return;
    }
    setRunning(true);
    setError(null);
    setOutput(null);
    const start = performance.now();
    try {
      const res = await applyFormAutoCalculations(primaryFile.bytes, [
        {
          targetFieldName: calcTarget.trim(),
          sourceFieldNames: sources,
          operation: calcOp,
        },
      ]);
      setCalcComputed(res.computedValues);
      const val = res.computedValues[calcTarget.trim()];
      await commitPdfResult(
        `AcroForm Auto-Calc (${calcOp})`,
        [primaryFile.bytes],
        res.bytes,
        `${baseName}-autocalc.pdf`,
        start,
        [
          `Evaluated ${calcOp}(${sources.join(', ')}) = ${val?.toFixed(2)} and populated "${calcTarget.trim()}"`,
          `Embedded ISO 32000 /AA /C AFSimple_Calculate JavaScript action for live Acrobat updates`,
        ]
      );
      onNotify('success', 'Form Auto-Calculation Applied', `${calcTarget.trim()} = ${val?.toFixed(2)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to apply form calculations.');
    } finally {
      setRunning(false);
    }
  };

  /* -------------------- Tool 27: Legal Exhibit Binder -------------------- */
  const handleLoadDemoExhibits = async () => {
    setRunning(true);
    setError(null);
    try {
      const exA = await createSamplePdf('brief', 2);
      const exB = await createSamplePdf('appendix', 2);
      await onLoadCustomDemoPdfs([
        { name: 'Vendor_Security_Audit.pdf', bytes: exA, isDemo: true },
        { name: 'Compliance_Checklist_Appendix.pdf', bytes: exB, isDemo: true },
      ]);
      onNotify('success', 'Loaded 2 Demo Exhibits', 'Ready to compile Bates-stamped Legal Exhibit Binder');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load demo exhibits.');
    } finally {
      setRunning(false);
    }
  };

  const handleCompileLegalBinder = async () => {
    if (files.length === 0) {
      setError('Load one or more PDF exhibits first (or click "Load 2 Demo Exhibits").');
      return;
    }
    setRunning(true);
    setError(null);
    setOutput(null);
    const start = performance.now();
    try {
      const exhibits = files.map((f, idx) => ({
        label: `Exhibit ${String.fromCharCode(65 + (idx % 26))}${idx >= 26 ? Math.floor(idx / 26) : ''}`,
        title: f.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' '),
        bytes: f.bytes,
      }));
      const res = await buildLegalExhibitBinderPdf(exhibits, {
        caseTitle,
        caseNumber,
        courtOrAuthority: courtName,
        batesPrefix: binderPrefix,
        batesStart: binderStart,
      });
      setBinderEntries(res.entries);
      const totalInputPages = files.reduce((acc, f) => acc + f.inspection.pageCount, 0);
      await commitPdfResult(
        'Legal Exhibit Index & Bates Binder',
        files.map((f) => f.bytes),
        res.bytes,
        `${caseNumber.replace(/[^a-zA-Z0-9_-]+/g, '_')}_Exhibit_Binder.pdf`,
        start,
        [
          `Compiled ${res.entries.length} exhibit(s) into ${res.totalPages} pages (including Court Cover Index)`,
          `Continuous Bates stamped (${res.entries[0]?.batesStart} – ${res.entries[res.entries.length - 1]?.batesEnd}) + ISO /Outlines bookmarks`,
        ],
        totalInputPages
      );
      onNotify('success', 'Legal Exhibit Binder Ready', `${res.totalPages} pages with Bates & Chain of Custody`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to build exhibit binder.');
    } finally {
      setRunning(false);
    }
  };

  /* -------------------- Tool 28: Clause & Keyword Risk Highlighter -------------------- */
  const handleLoadDemoContract = async () => {
    setRunning(true);
    setError(null);
    try {
      const bytes = await createDemoLegalContractPdf();
      await onLoadCustomDemoPdfs([{ name: 'Master_Services_Agreement_Demo.pdf', bytes, isDemo: true }]);
      onNotify('success', 'Loaded Demo MSA Contract', 'Contains Indemnity, Auto-Renewal, Liability & Non-Compete clauses');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate demo contract.');
    } finally {
      setRunning(false);
    }
  };

  const handleScanClauseRisks = async () => {
    if (!primaryFile) {
      setError('Load a contract PDF first (or click "Load Demo MSA Contract").');
      return;
    }
    setRunning(true);
    setError(null);
    setOutput(null);
    setClauseHits(null);
    const start = performance.now();
    try {
      const customList = customClauseKeywords
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean);
      const res = await scanAndHighlightClauseRisksInPdf(
        primaryFile.bytes,
        customList,
        burnHighlights
      );
      setClauseHits(res.hits);
      setHighlightsBurned(res.annotationsAdded);

      if (res.highlightedBytes) {
        await commitPdfResult(
          'Contract Clause Risk Highlight',
          [primaryFile.bytes],
          res.highlightedBytes,
          `${baseName}-risk-highlighted.pdf`,
          start,
          [
            `Detected ${res.hits.length} risk / keyword clause match(es) across ${res.pageCount} page(s)`,
            `Embedded ${res.annotationsAdded} genuine ISO 32000 /Highlight annotation(s) with reviewer comments`,
          ]
        );
      }
      onNotify(
        'success',
        'Clause Risk Scan Complete',
        `${res.hits.length} match(es) found${res.annotationsAdded > 0 ? ` · ${res.annotationsAdded} highlights burned` : ''}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Clause risk scan failed.');
    } finally {
      setRunning(false);
    }
  };

  /* -------------------- Tool 29: Deep PDF Forensics & Tamper Timeline -------------------- */
  const handleRunForensicsAudit = async () => {
    if (!primaryFile) {
      setError('Load a PDF first to audit its forensic timeline.');
      return;
    }
    setRunning(true);
    setError(null);
    try {
      const rep = await auditPdfForensicsTimeline(primaryFile.bytes);
      setForensicsReport(rep);
      onNotify('success', 'Forensics Audit Complete', `Trust Score: ${rep.trustScore}/100 · ${rep.eofRevisionCount} %%EOF revision(s)`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Forensics audit failed.');
    } finally {
      setRunning(false);
    }
  };

  /* -------------------- Tool 30: Incremental Save Cleaner & Clean Rebuild -------------------- */
  const handleRunCleanRebuild = async () => {
    if (!primaryFile) {
      setError('Load a PDF first to clean incremental revisions.');
      return;
    }
    setRunning(true);
    setError(null);
    setOutput(null);
    const start = performance.now();
    try {
      const res = await cleanRebuildLinearPdf(primaryFile.bytes);
      setRebuildReport(res);
      await commitPdfResult(
        'Incremental Save Cleaner & Clean Rebuild',
        [primaryFile.bytes],
        res.bytes,
        `${baseName}-clean-rebuild.pdf`,
        start,
        [
          `%%EOF revisions: ${res.beforeRevisions} → ${res.afterRevisions} (all shadow incremental saves stripped)`,
          `Indirect objects: ${res.beforeObjects} → ${res.afterObjects}`,
          `Size: ${formatBytes(res.beforeBytes)} → ${formatBytes(res.afterBytes)} (${res.savingsPercent >= 0 ? `-${res.savingsPercent}%` : `+${Math.abs(res.savingsPercent)}%`})`,
        ]
      );
      onNotify('success', 'Clean Rebuild Complete', `Revisions ${res.beforeRevisions} → ${res.afterRevisions}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Clean rebuild failed.');
    } finally {
      setRunning(false);
    }
  };

  const renderError = () =>
    error ? (
      <div
        role="alert"
        className="rounded-xl border border-rose-500/45 bg-rose-950/35 px-4 py-3 text-sm text-rose-200 flex items-start gap-2.5"
      >
        <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
        <span>{error}</span>
      </div>
    ) : null;

  const renderReceipt = () =>
    output ? (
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
    ) : null;

  /* ============================== RENDER VIEWS ============================== */

  if (activeToolId === 'padesCryptoSigner') {
    return (
      <div className="space-y-4">
        <div role="tablist" aria-label="PAdES signer mode" className="flex flex-wrap gap-2">
          <button
            type="button"
            role="tab"
            aria-selected={padesMode === 'sign'}
            onClick={() => setPadesMode('sign')}
            className={`min-h-[42px] px-4 rounded-xl text-xs font-semibold border transition-colors ${
              padesMode === 'sign'
                ? 'border-[#00E5FF] bg-[#00E5FF]/15 text-[#00E5FF]'
                : 'border-slate-700 bg-[#050816] text-slate-300 hover:border-slate-600'
            }`}
          >
            Sign PDF (ECDSA P-256)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={padesMode === 'verify'}
            onClick={() => setPadesMode('verify')}
            className={`min-h-[42px] px-4 rounded-xl text-xs font-semibold border transition-colors ${
              padesMode === 'verify'
                ? 'border-emerald-400 bg-emerald-500/15 text-emerald-300'
                : 'border-slate-700 bg-[#050816] text-slate-300 hover:border-slate-600'
            }`}
          >
            Verify Embedded Signature
          </button>
        </div>

        {padesMode === 'sign' ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-300">Signer Full Name</span>
                <input
                  type="text"
                  value={signerName}
                  onChange={(e) => setSignerName(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm text-slate-100"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-300">Signer Email (Optional)</span>
                <input
                  type="email"
                  value={signerEmail}
                  onChange={(e) => setSignerEmail(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm text-slate-100"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-slate-300">Signature Reason</span>
                <input
                  type="text"
                  value={signReason}
                  onChange={(e) => setSignReason(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm text-slate-100"
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-300">Location</span>
                  <input
                    type="text"
                    value={signLocation}
                    onChange={(e) => setSignLocation(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm text-slate-100"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-300">Seal Page #</span>
                  <input
                    type="number"
                    min={1}
                    max={primaryFile?.inspection.pageCount ?? 999}
                    value={signPage}
                    onChange={(e) => setSignPage(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm text-slate-100 font-mono"
                  />
                </label>
              </div>
            </div>

            {renderError()}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
              <span className="text-xs text-slate-400">
                Web Crypto API <span className="font-mono">ECDSA P-256 · SHA-256</span> (100% local keygen)
              </span>
              <ActionButton
                variant="primary"
                size="lg"
                loading={running}
                loadingLabel="Signing Locally..."
                icon={<ShieldCheck className="w-4 h-4" />}
                onClick={handleRunPadesSign}
              >
                Sign PDF Cryptographically
              </ActionButton>
            </div>

            {signResult && (
              <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/20 p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-emerald-300 text-sm font-semibold">
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    <span>ECDSA P-256 Certificate Embedded</span>
                  </div>
                  <ActionButton
                    variant="secondary"
                    size="sm"
                    icon={<KeyRound className="w-3.5 h-3.5" />}
                    onClick={() =>
                      triggerFileDownload(
                        new TextEncoder().encode(
                          JSON.stringify(
                            {
                              certificate: signResult.certificate,
                              publicKeyJwk: signResult.publicKeyJwk,
                              privateKeyJwk: signResult.privateKeyJwk,
                            },
                            null,
                            2
                          )
                        ),
                        `${baseName}-ecdsa-keypair.json`,
                        'application/json'
                      )
                    }
                  >
                    Export JWK Keypair
                  </ActionButton>
                </div>
                <p className="text-xs text-slate-300 font-mono break-all">
                  Fingerprint: {signResult.certificate.keyFingerprintSha256}
                </p>
                <p className="text-xs text-slate-400">
                  Tip: Click &ldquo;Chain Into Next Tool&rdquo; below, then switch to the &ldquo;Verify Embedded
                  Signature&rdquo; tab to cryptographically verify integrity offline.
                </p>
              </div>
            )}

            {renderReceipt()}
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm text-slate-300">
              Checks the active PDF for an embedded PocketPDF ECDSA P-256 / PAdES certificate and mathematically
              verifies both the elliptic-curve signature and post-signature page integrity.
            </p>
            {renderError()}
            <div className="flex justify-end">
              <ActionButton
                variant="primary"
                size="lg"
                loading={running}
                loadingLabel="Verifying Signature..."
                icon={<ShieldCheck className="w-4 h-4" />}
                onClick={handleRunPadesVerify}
              >
                Verify Embedded Signature
              </ActionButton>
            </div>
            {verifyResult && (
              <div
                className={`rounded-xl border p-4 space-y-2.5 ${
                  verifyResult.cryptographicallyValid && verifyResult.contentIntact
                    ? 'border-emerald-500/50 bg-emerald-950/25'
                    : verifyResult.hasSignature
                      ? 'border-rose-500/50 bg-rose-950/25'
                      : 'border-slate-700 bg-[#050816]/80'
                }`}
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                  {verifyResult.cryptographicallyValid && verifyResult.contentIntact ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-400" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="w-5 h-5 text-amber-400" aria-hidden="true" />
                  )}
                  <span>{verifyResult.summary}</span>
                </div>
                {verifyResult.hasSignature && (
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-300 pt-1">
                    <div>
                      <dt className="text-slate-500">Signer</dt>
                      <dd className="font-medium text-slate-100">
                        {verifyResult.signerName}
                        {verifyResult.signerEmail ? ` (${verifyResult.signerEmail})` : ''}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Signed UTC</dt>
                      <dd className="font-mono">{verifyResult.signedAtIso}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Reason / Location</dt>
                      <dd>
                        {verifyResult.reason} · {verifyResult.location}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Integrity & Math</dt>
                      <dd className="font-mono">
                        ECDSA: {verifyResult.cryptographicallyValid ? 'PASS' : 'FAIL'} · Content:{' '}
                        {verifyResult.contentIntact ? 'INTACT' : 'TAMPERED'}
                      </dd>
                    </div>
                  </dl>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  if (activeToolId === 'formCalcEngine') {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#050816]/70 p-3">
          <div className="text-xs text-slate-300">
            {formFieldNames.length > 0 ? (
              <span>
                Detected text fields:{' '}
                <span className="font-mono text-[#00E5FF]">{formFieldNames.join(', ')}</span>
              </span>
            ) : (
              <span>Need an interactive calculation form to test immediately?</span>
            )}
          </div>
          <ActionButton
            variant="secondary"
            size="sm"
            loading={running}
            icon={<Sparkles className="w-3.5 h-3.5 text-[#00E5FF]" />}
            onClick={handleLoadDemoCalcForm}
          >
            Load Demo Expense Form
          </ActionButton>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-300">Calculation Operation</span>
            <select
              value={calcOp}
              onChange={(e) => setCalcOp(e.target.value as FormCalcOperation)}
              className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm text-slate-100"
            >
              <option value="SUM">SUM (Total)</option>
              <option value="AVG">AVG (Average)</option>
              <option value="PRD">PRD (Product)</option>
              <option value="MIN">MIN (Minimum)</option>
              <option value="MAX">MAX (Maximum)</option>
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-300">Source Fields (comma-separated)</span>
            <input
              type="text"
              value={calcSources}
              onChange={(e) => setCalcSources(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm text-slate-100 font-mono"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-300">Target Result Field</span>
            <input
              type="text"
              value={calcTarget}
              onChange={(e) => setCalcTarget(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm text-slate-100 font-mono"
            />
          </label>
        </div>

        {renderError()}

        <div className="flex justify-end pt-2 border-t border-slate-800/80">
          <ActionButton
            variant="primary"
            size="lg"
            loading={running}
            loadingLabel="Computing & Injecting..."
            icon={<Calculator className="w-4 h-4" />}
            onClick={handleApplyFormCalc}
          >
            Compute & Embed Auto-Calc
          </ActionButton>
        </div>

        {calcComputed && (
          <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/20 p-3.5 text-sm text-emerald-200 font-mono">
            {Object.entries(calcComputed).map(([k, v]) => (
              <div key={k}>
                Computed {k} = <span className="font-bold text-emerald-300">{v.toFixed(2)}</span>
              </div>
            ))}
          </div>
        )}

        {renderReceipt()}
      </div>
    );
  }

  if (activeToolId === 'legalExhibitBinder') {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#050816]/70 p-3">
          <span className="text-xs text-slate-300">
            {files.length > 0
              ? `${files.length} exhibit PDF(s) queued in order (Exhibit A${files.length > 1 ? ` – Exhibit ${String.fromCharCode(64 + Math.min(26, files.length))}` : ''}).`
              : 'Load multiple PDFs above or load 2 ready-to-compile demo exhibits.'}
          </span>
          <ActionButton
            variant="secondary"
            size="sm"
            loading={running}
            icon={<Sparkles className="w-3.5 h-3.5 text-[#00E5FF]" />}
            onClick={handleLoadDemoExhibits}
          >
            Load 2 Demo Exhibits
          </ActionButton>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-300">Case / Matter Title</span>
            <input
              type="text"
              value={caseTitle}
              onChange={(e) => setCaseTitle(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm text-slate-100"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-300">Case / Docket Number</span>
            <input
              type="text"
              value={caseNumber}
              onChange={(e) => setCaseNumber(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm text-slate-100 font-mono"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-300">Court / Tribunal / Authority</span>
            <input
              type="text"
              value={courtName}
              onChange={(e) => setCourtName(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm text-slate-100"
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-300">Bates Prefix</span>
              <input
                type="text"
                value={binderPrefix}
                onChange={(e) => setBinderPrefix(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm text-slate-100 font-mono"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-300">Start #</span>
              <input
                type="number"
                min={1}
                value={binderStart}
                onChange={(e) => setBinderStart(Math.max(1, Number(e.target.value) || 1))}
                className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm text-slate-100 font-mono"
              />
            </label>
          </div>
        </div>

        {renderError()}

        <div className="flex justify-end pt-2 border-t border-slate-800/80">
          <ActionButton
            variant="primary"
            size="lg"
            loading={running}
            loadingLabel="Compiling Binder..."
            icon={<Gavel className="w-4 h-4" />}
            onClick={handleCompileLegalBinder}
          >
            Compile Legal Exhibit Binder
          </ActionButton>
        </div>

        {binderEntries.length > 0 && (
          <div className="rounded-xl border border-slate-800 bg-[#050816]/80 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 text-slate-400">
                <tr>
                  <th className="px-3 py-2">Exhibit</th>
                  <th className="px-3 py-2">Document</th>
                  <th className="px-3 py-2">Pages</th>
                  <th className="px-3 py-2">Bates Range</th>
                  <th className="px-3 py-2">SHA-256</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-slate-200">
                {binderEntries.map((e) => (
                  <tr key={e.exhibitLabel}>
                    <td className="px-3 py-2 font-semibold text-[#00E5FF]">{e.exhibitLabel}</td>
                    <td className="px-3 py-2">{e.title}</td>
                    <td className="px-3 py-2 font-mono">
                      {e.startPage}–{e.endPage}
                    </td>
                    <td className="px-3 py-2 font-mono">
                      {e.batesStart} → {e.batesEnd}
                    </td>
                    <td className="px-3 py-2 font-mono text-slate-400">{e.sourceSha256.slice(0, 12)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {renderReceipt()}
      </div>
    );
  }

  if (activeToolId === 'contractRiskHighlighter') {
    const highCount = clauseHits?.filter((h) => h.severity === 'high').length ?? 0;
    const medCount = clauseHits?.filter((h) => h.severity === 'medium').length ?? 0;
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#050816]/70 p-3">
          <span className="text-xs text-slate-300">
            Scans offline for Indemnity, Auto-Renewal, Limitation of Liability, Termination, Arbitration &amp;
            Non-Compete clauses.
          </span>
          <ActionButton
            variant="secondary"
            size="sm"
            loading={running}
            icon={<Sparkles className="w-3.5 h-3.5 text-[#00E5FF]" />}
            onClick={handleLoadDemoContract}
          >
            Load Demo MSA Contract
          </ActionButton>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-300">Extra Custom Keywords (comma-separated)</span>
            <input
              type="text"
              value={customClauseKeywords}
              onChange={(e) => setCustomClauseKeywords(e.target.value)}
              placeholder="e.g. penalty, exclusive, renewal"
              className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm text-slate-100"
            />
          </label>
          <label className="flex items-center gap-2.5 min-h-[44px] rounded-xl border border-slate-800 bg-[#050816]/70 px-3 cursor-pointer">
            <input
              type="checkbox"
              checked={burnHighlights}
              onChange={(e) => setBurnHighlights(e.target.checked)}
              className="w-4 h-4 accent-[#00E5FF]"
            />
            <span className="text-xs text-slate-200">Embed ISO /Highlight annotations into output PDF</span>
          </label>
        </div>

        {renderError()}

        <div className="flex justify-end pt-2 border-t border-slate-800/80">
          <ActionButton
            variant="primary"
            size="lg"
            loading={running}
            loadingLabel="Scanning Clauses..."
            icon={<Highlighter className="w-4 h-4" />}
            onClick={handleScanClauseRisks}
          >
            Scan &amp; Highlight Risk Clauses
          </ActionButton>
        </div>

        {clauseHits && (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl border border-rose-500/35 bg-rose-950/20 p-2.5">
                <div className="text-lg font-bold text-rose-300 font-mono">{highCount}</div>
                <div className="text-[11px] text-slate-400">High Risk</div>
              </div>
              <div className="rounded-xl border border-amber-500/35 bg-amber-950/20 p-2.5">
                <div className="text-lg font-bold text-amber-300 font-mono">{medCount}</div>
                <div className="text-[11px] text-slate-400">Medium / Notice</div>
              </div>
              <div className="rounded-xl border border-cyan-500/35 bg-cyan-950/20 p-2.5">
                <div className="text-lg font-bold text-[#00E5FF] font-mono">{highlightsBurned}</div>
                <div className="text-[11px] text-slate-400">ISO Highlights</div>
              </div>
            </div>

            {clauseHits.length === 0 ? (
              <p className="text-xs text-slate-400 rounded-xl border border-slate-800 bg-[#050816]/60 p-3">
                No matching legal risk clauses or custom keywords detected in this PDF.
              </p>
            ) : (
              <ul className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {clauseHits.map((hit, idx) => (
                  <li
                    key={`${hit.ruleId}-${hit.pageNumber}-${idx}`}
                    className="rounded-xl border border-slate-800 bg-[#050816]/85 p-3 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span
                        className={`font-semibold ${
                          hit.severity === 'high'
                            ? 'text-rose-300'
                            : hit.severity === 'medium'
                              ? 'text-amber-300'
                              : 'text-emerald-300'
                        }`}
                      >
                        [{hit.severity.toUpperCase()}] {hit.label}
                      </span>
                      <span className="font-mono text-slate-400">Page {hit.pageNumber}</span>
                    </div>
                    <p className="text-xs text-slate-300">{hit.excerpt}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {renderReceipt()}
      </div>
    );
  }

  if (activeToolId === 'forensicsTimelineLab') {
    return (
      <div className="space-y-4">
        <p className="text-sm text-slate-300">
          Inspects raw PDF byte trailers for hidden incremental <span className="font-mono">%%EOF</span>{' '}
          revisions, active <span className="font-mono">/JavaScript</span> or{' '}
          <span className="font-mono">/OpenAction</span> triggers, timestamp paradoxes, and toolchain
          divergence.
        </p>

        {renderError()}

        <div className="flex flex-wrap items-center justify-end gap-2">
          {forensicsReport && (
            <ActionButton
              variant="secondary"
              size="md"
              icon={<Download className="w-4 h-4" />}
              onClick={() =>
                triggerFileDownload(
                  new TextEncoder().encode(JSON.stringify(forensicsReport, null, 2)),
                  `${baseName}-forensics-audit.json`,
                  'application/json'
                )
              }
            >
              Export JSON Report
            </ActionButton>
          )}
          <ActionButton
            variant="primary"
            size="lg"
            loading={running}
            loadingLabel="Auditing Structure..."
            icon={<FileSearch className="w-4 h-4" />}
            onClick={handleRunForensicsAudit}
          >
            Run Deep Forensics Audit
          </ActionButton>
        </div>

        {forensicsReport && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="rounded-xl border border-slate-800 bg-[#050816]/85 p-3">
                <div className="text-[11px] text-slate-400">Trust Score</div>
                <div
                  className={`text-xl font-bold font-mono ${
                    forensicsReport.trustScore >= 80
                      ? 'text-emerald-400'
                      : forensicsReport.trustScore >= 50
                        ? 'text-amber-300'
                        : 'text-rose-400'
                  }`}
                >
                  {forensicsReport.trustScore} / 100
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#050816]/85 p-3">
                <div className="text-[11px] text-slate-400">%%EOF Revisions</div>
                <div className="text-xl font-bold font-mono text-slate-100">
                  {forensicsReport.eofRevisionCount}
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#050816]/85 p-3">
                <div className="text-[11px] text-slate-400">PDF Header</div>
                <div className="text-xl font-bold font-mono text-[#00E5FF]">
                  v{forensicsReport.pdfHeaderVersion}
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-[#050816]/85 p-3">
                <div className="text-[11px] text-slate-400">Outbound /URI</div>
                <div className="text-xl font-bold font-mono text-slate-100">
                  {forensicsReport.externalUriCount}
                </div>
              </div>
            </div>

            <ul className="space-y-2">
              {forensicsReport.findings.map((f, i) => (
                <li
                  key={`${f.category}-${i}`}
                  className={`rounded-xl border p-3 text-xs flex items-start gap-2.5 ${
                    f.severity === 'critical'
                      ? 'border-rose-500/45 bg-rose-950/25 text-rose-200'
                      : f.severity === 'warning'
                        ? 'border-amber-500/40 bg-amber-950/20 text-amber-200'
                        : 'border-emerald-500/35 bg-emerald-950/15 text-emerald-200'
                  }`}
                >
                  <span className="font-mono uppercase font-bold shrink-0">[{f.severity}]</span>
                  <div>
                    <p className="font-semibold text-slate-100">{f.category}</p>
                    <p className="text-slate-300 mt-0.5">{f.detail}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
  }

  // Tool 30: linearizeCleanRebuild
  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-300">
        Rebuilds only reachable pages into a fresh PDF object graph with compressed object streams, discarding
        orphaned indirect objects and hidden incremental <span className="font-mono">%%EOF</span> shadow
        revisions.
      </p>

      {renderError()}

      <div className="flex justify-end pt-2 border-t border-slate-800/80">
        <ActionButton
          variant="primary"
          size="lg"
          loading={running}
          loadingLabel="Rebuilding Clean PDF..."
          icon={<RefreshCw className="w-4 h-4" />}
          onClick={handleRunCleanRebuild}
        >
          Clean Rebuild &amp; Strip Revisions
        </ActionButton>
      </div>

      {rebuildReport && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          <div className="rounded-xl border border-slate-800 bg-[#050816]/85 p-3">
            <div className="text-slate-400">%%EOF Revisions</div>
            <div className="text-base font-bold font-mono text-emerald-400">
              {rebuildReport.beforeRevisions} → {rebuildReport.afterRevisions}
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#050816]/85 p-3">
            <div className="text-slate-400">Indirect Objects</div>
            <div className="text-base font-bold font-mono text-[#00E5FF]">
              {rebuildReport.beforeObjects} → {rebuildReport.afterObjects}
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#050816]/85 p-3">
            <div className="text-slate-400">File Size</div>
            <div className="text-base font-bold font-mono text-slate-100">
              {formatBytes(rebuildReport.beforeBytes)} → {formatBytes(rebuildReport.afterBytes)}
            </div>
          </div>
        </div>
      )}

      {renderReceipt()}
    </div>
  );
};
