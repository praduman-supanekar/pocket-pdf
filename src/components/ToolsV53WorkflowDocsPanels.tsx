import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Combine,
  Download,
  FileDiff,
  FilePlus2,
  Layers,
  LayoutGrid,
  Maximize2,
  Plus,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { createDemoPiiInvoicePdf, extractTwoPdfsTextForRedline } from '../core/browserPdfOps';
import {
  buildBusinessProposalPdf,
  computeContractRedlineDiff,
  createSamplePdf,
  generateContractRedlineReportPdf,
  generatePdfPageThumbnailIndexSheet,
  mergePdfsWithStyledDividersAndBookmarks,
  packageForensicEvidenceBundleZip,
  runPdfMacroWorkflowChain,
  tilePdfPageAsWallPoster,
  type EvidenceCustodyRecord,
  type FolderMergeSectionInfo,
  type MacroWorkflowStepConfig,
  type MacroWorkflowStepId,
  type MacroWorkflowStepTrace,
  type RedlineComparisonReport,
} from '../core/pdfEngine';
import { createPrivacyReceipt, formatBytes, type PrivacyReceipt } from '../core/privacyProof';
import type { LoadedPdfFile, SessionReceiptEntry, ToastTone } from '../types/session';
import { triggerFileDownload, triggerPdfDownload } from '../utils/download';
import { PrivacyReceiptPanel } from './PrivacyReceiptPanel';
import type { ToolId } from './toolRegistry';
import { ActionButton } from './ui/ActionButton';

export interface ToolsV53PanelProps {
  activeToolId: ToolId;
  files: LoadedPdfFile[];
  primaryFile: LoadedPdfFile | null;
  onLoadCustomDemoPdfs: (items: Array<{ name: string; bytes: Uint8Array; isDemo: boolean }>) => Promise<void>;
  onChainOutput: (bytes: Uint8Array, name: string) => Promise<void>;
  onRecordReceipt: (entry: SessionReceiptEntry) => void;
  onNotify: (tone: ToastTone, title: string, detail?: string) => void;
}

interface LocalOut {
  bytes: Uint8Array;
  filename: string;
  receipt: PrivacyReceipt;
  notes?: string[];
}

const MACRO_STEP_LABELS: Record<MacroWorkflowStepId, string> = {
  'strip-metadata': 'Strip Privacy Metadata & XMP',
  'add-watermark': 'Diagonal Text Watermark',
  'add-page-numbers': 'Centered Page Numbers',
  'add-bates': 'Sequential Bates Stamp',
  'safe-margin-shrink': 'Safe Print Margin Shrink',
  'add-border': 'Clean Vector Page Border',
  'rotate-90': 'Rotate All Pages 90° CW',
  'rotate-180': 'Rotate All Pages 180°',
  'reverse-pages': 'Reverse Page Order',
  'optimize-repack': 'Repack Object Streams',
};

const ALL_MACRO_STEPS: MacroWorkflowStepId[] = [
  'strip-metadata',
  'add-watermark',
  'add-page-numbers',
  'add-bates',
  'safe-margin-shrink',
  'add-border',
  'rotate-90',
  'rotate-180',
  'reverse-pages',
  'optimize-repack',
];

const DEFAULT_DRAFT_CONTRACT = `1. Scope of Services: Vendor shall deliver the Offline Vault Mobile App within 45 calendar days.
2. Commercial Fee: Total fixed fee is Rs. 1,20,000 payable Net 30 days after final UAT sign-off.
3. Confidentiality: Both parties shall protect confidential specifications for 2 years.
4. Termination: Either party may terminate with 15 days written notice.
5. Jurisdiction: Governed by the laws of Maharashtra, India.`;

const DEFAULT_REVISED_CONTRACT = `1. Scope of Services: Vendor shall deliver the Offline Vault Mobile App and PWA Bundle within 30 calendar days.
2. Commercial Fee: Total fixed fee is Rs. 1,45,000 payable Net 15 days after milestone acceptance.
3. Confidentiality: Both parties shall protect confidential specifications for 5 years.
4. Data Privacy: All document processing must execute 100% locally with zero cloud uploads.
5. Termination: Either party may terminate with 30 days written notice.
6. Jurisdiction: Governed by the laws of Maharashtra, India.`;

export const ToolsV53WorkflowDocsPanels: React.FC<ToolsV53PanelProps> = ({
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
  const [output, setOutput] = useState<LocalOut | null>(null);

  // Tool 1: Macro Workflow Runner
  const [macroSteps, setMacroSteps] = useState<MacroWorkflowStepId[]>([
    'strip-metadata',
    'add-watermark',
    'add-page-numbers',
    'optimize-repack',
  ]);
  const [macroWatermark, setMacroWatermark] = useState('CONFIDENTIAL - REVIEW COPY');
  const [macroBatesPrefix, setMacroBatesPrefix] = useState('CASE-');
  const [macroMarginPt, setMacroMarginPt] = useState(28);
  const [macroTraces, setMacroTraces] = useState<MacroWorkflowStepTrace[]>([]);

  // Tool 2: Folder / Multi-PDF Merger with Styled Divider Covers
  const [binderTitle, setBinderTitle] = useState('Q4 Compliance & Board Binder');
  const [includeDividers, setIncludeDividers] = useState(true);
  const [embedBookmarks, setEmbedBookmarks] = useState(true);
  const [mergeSections, setMergeSections] = useState<FolderMergeSectionInfo[]>([]);

  // Tool 3: Page Thumbnail Index & Contact Sheet
  const [thumbCols, setThumbCols] = useState<3 | 4>(3);
  const [thumbRows, setThumbRows] = useState<4 | 5>(4);
  const [thumbTitle, setThumbTitle] = useState('Visual Page Thumbnail Contact Sheet');

  // Tool 4: Poster / Blueprint Wall Tiler
  const [posterPageNum, setPosterPageNum] = useState(1);
  const [posterCols, setPosterCols] = useState(2);
  const [posterRows, setPosterRows] = useState(2);
  const [posterOverlapMm, setPosterOverlapMm] = useState(10);
  const [posterPaper, setPosterPaper] = useState<'A4' | 'Letter'>('A4');
  const [posterDims, setPosterDims] = useState<{ w: number; h: number; tiles: number } | null>(null);

  // Tool 5: Contract Redline Clause Comparer
  const [redlineTitle, setRedlineTitle] = useState('Master Services Agreement — Redline Diff');
  const [draftText, setDraftText] = useState(DEFAULT_DRAFT_CONTRACT);
  const [revisedText, setRevisedText] = useState(DEFAULT_REVISED_CONTRACT);
  const [redlineReport, setRedlineReport] = useState<RedlineComparisonReport | null>(null);

  // Tool 6: Forensic Evidence ZIP Bundle + Chain-of-Custody PDF
  const [caseRef, setCaseRef] = useState('CASE-2026-FORENSIC-08');
  const [custodianName, setCustodianName] = useState('Aarav Deshmukh (Local Compliance Officer)');
  const [evidenceResult, setEvidenceResult] = useState<{
    zipBytes: Uint8Array;
    affidavitPdfBytes: Uint8Array;
    records: EvidenceCustodyRecord[];
  } | null>(null);

  // Tool 7: Business Proposal / SOW Builder
  const [propTitle, setPropTitle] = useState('Offline Document Security Modernization SOW');
  const [propClient, setPropClient] = useState('Sahyadri FinTech Pvt. Ltd.');
  const [propPreparedBy, setPropPreparedBy] = useState('PocketPDF Architecture Desk');
  const [propRefId, setPropRefId] = useState('SOW-2026-089');
  const [propSummary, setPropSummary] = useState(
    'This Statement of Work outlines an air-gapped, client-side PDF processing rollout designed for zero cloud data egress, instant cryptographic audit receipts, and full Android ARM64 PWA compatibility.'
  );
  const [propDeliverables, setPropDeliverables] = useState([
    { milestone: 'Phase 1: Zero-Upload Security Audit & Architecture', timeline: 'Week 1-2', amount: 'Rs. 45,000' },
    { milestone: 'Phase 2: Offline PWA Deployment & Policy Rules', timeline: 'Week 3-4', amount: 'Rs. 65,000' },
    { milestone: 'Phase 3: Staff Training & Cryptographic Handover', timeline: 'Week 5', amount: 'Rs. 25,000' },
  ]);

  useEffect(() => {
    setError(null);
    setOutput(null);
    setMacroTraces([]);
    setMergeSections([]);
    setPosterDims(null);
    setRedlineReport(null);
    setEvidenceResult(null);
  }, [activeToolId, primaryFile?.id]);

  const recordLocalPdf = async (
    toolLabel: string,
    outBytes: Uint8Array,
    filename: string,
    inputBuffers: Uint8Array[],
    outputPageCount: number,
    t0: number,
    notes: string[],
    inputPageCount?: number
  ) => {
    const receipt = await createPrivacyReceipt({
      operation: toolLabel,
      inputBuffers,
      outputBuffer: outBytes,
      durationMs: Math.max(1, Math.round(performance.now() - t0)),
      inputPageCount,
      outputPageCount,
    });
    setOutput({ bytes: outBytes, filename, receipt, notes });
    onRecordReceipt({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      filename,
      bytes: outBytes,
      receipt,
      extraNotes: notes,
    });
    onNotify('success', `${toolLabel} ready`, `${filename} (${formatBytes(outBytes.byteLength)})`);
  };

  const renderReceipt = () =>
    output ? (
      <PrivacyReceiptPanel
        receipt={output.receipt}
        outputFilename={output.filename}
        outputBytes={output.bytes}
        extraNotes={output.notes}
        onDownload={() => triggerPdfDownload(output.bytes, output.filename)}
        onChainIntoNextTool={() => void onChainOutput(output.bytes, output.filename)}
      />
    ) : null;

  const renderError = () =>
    error ? (
      <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-sm text-rose-200">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
        <span>{error}</span>
      </div>
    ) : null;

  /* ---------------- TOOL 1: MACRO WORKFLOW CHAIN RUNNER ---------------- */
  if (activeToolId === 'pdfMacroWorkflowRunner') {
    const toggleStep = (id: MacroWorkflowStepId) => {
      setMacroSteps((prev) => (prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]));
    };

    const moveStep = (index: number, dir: -1 | 1) => {
      setMacroSteps((prev) => {
        const next = [...prev];
        const target = index + dir;
        if (target < 0 || target >= next.length) return prev;
        [next[index], next[target]] = [next[target], next[index]];
        return next;
      });
    };

    const handleLoadDemo = async () => {
      try {
        setRunning(true);
        const demo = await createSamplePdf('brief');
        await onLoadCustomDemoPdfs([{ name: 'macro-demo-brief.pdf', bytes: demo, isDemo: true }]);
        onNotify('info', 'Demo PDF loaded', 'Ready to run multi-step macro chain offline.');
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to create demo PDF.');
      } finally {
        setRunning(false);
      }
    };

    const handleRunMacro = async () => {
      if (!primaryFile) {
        setError('Load a PDF or click "Load Demo PDF" first.');
        return;
      }
      if (macroSteps.length === 0) {
        setError('Select at least one macro step to execute.');
        return;
      }
      setRunning(true);
      setError(null);
      const t0 = performance.now();
      try {
        const configs: MacroWorkflowStepConfig[] = macroSteps.map((step) => ({
          step,
          watermarkText: macroWatermark,
          batesPrefix: macroBatesPrefix,
          marginPt: macroMarginPt,
        }));
        const res = await runPdfMacroWorkflowChain(primaryFile.bytes, configs);
        setMacroTraces(res.traces);
        const base = primaryFile.name.replace(/\.pdf$/i, '');
        await recordLocalPdf(
          'Macro Workflow Chain',
          res.bytes,
          `${base}-macro.pdf`,
          [primaryFile.bytes],
          res.pageCount,
          t0,
          [`Executed ${res.traces.length} sequential offline step(s)`, `Final output pages: ${res.pageCount}`],
          primaryFile.inspection.pageCount
        );
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Macro workflow execution failed.');
      } finally {
        setRunning(false);
      }
    };

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0d1424]/70 p-4">
          <div className="flex items-center gap-3">
            <Layers className="h-5 w-5 text-cyan-400" />
            <div>
              <h3 className="text-sm font-semibold text-white">Multi-Step Offline PDF Macro Runner</h3>
              <p className="text-xs text-slate-400">
                Chain metadata scrub, watermarks, Bates stamps, rotation &amp; repack in one deterministic pipeline.
              </p>
            </div>
          </div>
          {!primaryFile && (
            <ActionButton variant="secondary" size="sm" onClick={() => void handleLoadDemo()} disabled={running}>
              Load Demo PDF
            </ActionButton>
          )}
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2 rounded-xl border border-white/10 bg-[#0b1120] p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">1. Available Macro Steps</p>
            <div className="grid gap-1.5">
              {ALL_MACRO_STEPS.map((id) => {
                const active = macroSteps.includes(id);
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => toggleStep(id)}
                    className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs font-medium transition ${
                      active
                        ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-100'
                        : 'border-white/10 bg-white/[0.02] text-slate-300 hover:bg-white/[0.05]'
                    }`}
                  >
                    <span>{MACRO_STEP_LABELS[id]}</span>
                    <span className="font-mono text-[10px] uppercase">{active ? 'Added' : '+ Add'}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-4 rounded-xl border border-white/10 bg-[#0b1120] p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              2. Execution Pipeline ({macroSteps.length} Steps)
            </p>
            {macroSteps.length === 0 ? (
              <p className="text-xs text-slate-500">Pick steps on the left to assemble your pipeline.</p>
            ) : (
              <ol className="space-y-1.5">
                {macroSteps.map((st, idx) => (
                  <li
                    key={st}
                    className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#11192c] px-3 py-2 text-xs text-slate-200"
                  >
                    <span className="truncate">
                      <span className="mr-2 font-mono text-cyan-400">{idx + 1}.</span>
                      {MACRO_STEP_LABELS[st]}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Move ${MACRO_STEP_LABELS[st]} up`}
                        onClick={() => moveStep(idx, -1)}
                        className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Move ${MACRO_STEP_LABELS[st]} down`}
                        onClick={() => moveStep(idx, 1)}
                        className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${MACRO_STEP_LABELS[st]}`}
                        onClick={() => toggleStep(st)}
                        className="rounded p-1 text-rose-400 hover:bg-rose-500/15"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ol>
            )}

            <div className="grid gap-3 pt-2 sm:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="block text-xs text-slate-400">Watermark Text</span>
                <input
                  value={macroWatermark}
                  onChange={(e) => setMacroWatermark(e.target.value)}
                  className="w-full rounded-lg border border-white/10 bg-[#0d1424] px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                />
              </label>
              <label className="block space-y-1.5">
                <span className="block text-xs text-slate-400">Bates Prefix</span>
                <input
                  value={macroBatesPrefix}
                  onChange={(e) => setMacroBatesPrefix(e.target.value)}
                  className="w-full rounded-lg border border-white/10 bg-[#0d1424] px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none"
                />
              </label>
              <label className="block space-y-1.5 sm:col-span-2">
                <span className="block text-xs text-slate-400">Safe Margin Shrink (pt)</span>
                <input
                  type="number"
                  min={12}
                  max={72}
                  value={macroMarginPt}
                  onChange={(e) => setMacroMarginPt(Number(e.target.value) || 28)}
                  className="w-full rounded-lg border border-white/10 bg-[#0d1424] px-3 py-2 text-xs text-white focus:border-cyan-400 focus:outline-none sm:max-w-[160px]"
                />
              </label>
            </div>
          </div>
        </div>

        <ActionButton onClick={() => void handleRunMacro()} disabled={running}>
          {running ? 'Running Macro Pipeline...' : `Execute ${macroSteps.length}-Step Macro Chain`}
        </ActionButton>

        {macroTraces.length > 0 && (
          <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#0b1120] p-3">
            <p className="mb-2 text-xs font-semibold text-cyan-300">Pipeline Execution Audit Trace</p>
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="border-b border-white/10 text-[11px] text-slate-400">
                <tr>
                  <th className="py-1.5 pr-3">Step</th>
                  <th className="py-1.5 pr-3">Duration</th>
                  <th className="py-1.5 pr-3">Output Size</th>
                  <th className="py-1.5">SHA-256 (12)</th>
                </tr>
              </thead>
              <tbody>
                {macroTraces.map((tr, i) => (
                  <tr key={`${tr.step}-${i}`} className="border-b border-white/5">
                    <td className="py-1.5 pr-3 font-medium text-white">{MACRO_STEP_LABELS[tr.step]}</td>
                    <td className="py-1.5 pr-3 font-mono text-slate-400">{tr.durationMs} ms</td>
                    <td className="py-1.5 pr-3 font-mono">{formatBytes(tr.bytesAfter)}</td>
                    <td className="py-1.5 font-mono text-cyan-300">{tr.sha256Short}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {renderError()}
        {renderReceipt()}
      </div>
    );
  }

  /* ---------------- TOOL 2: MULTI-PDF MERGER WITH DIVIDER COVERS ---------------- */
  if (activeToolId === 'batchPdfMergerCoverDivider') {
    const handleLoadDemo3 = async () => {
      setRunning(true);
      setError(null);
      try {
        const [a, b, c] = await Promise.all([
          createSamplePdf('brief'),
          createSamplePdf('appendix'),
          createDemoPiiInvoicePdf('v1'),
        ]);
        await onLoadCustomDemoPdfs([
          { name: '01-Executive-Brief.pdf', bytes: a, isDemo: true },
          { name: '02-Technical-Appendix.pdf', bytes: b, isDemo: true },
          { name: '03-Vendor-Invoice.pdf', bytes: c, isDemo: true },
        ]);
        onNotify('info', 'Loaded 3 Demo PDFs', 'Ready to compile binder with divider covers & bookmarks.');
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load demo PDFs.');
      } finally {
        setRunning(false);
      }
    };

    const handleCompileBinder = async () => {
      if (files.length < 2) {
        setError('Load at least 2 PDFs or click "Load 3 Demo PDFs" first.');
        return;
      }
      setRunning(true);
      setError(null);
      const t0 = performance.now();
      try {
        const res = await mergePdfsWithStyledDividersAndBookmarks(
          files.map((f) => ({ name: f.name, bytes: f.bytes })),
          { binderTitle, includeDividers, embedBookmarks }
        );
        setMergeSections(res.sections);
        await recordLocalPdf(
          'Divider Binder Merger',
          res.bytes,
          'compiled-binder-with-dividers.pdf',
          files.map((f) => f.bytes),
          res.totalPages,
          t0,
          [
            `Merged ${files.length} files into ${res.totalPages} pages`,
            includeDividers ? 'Inserted styled section cover dividers with SHA-256 hashes' : 'No divider covers',
            embedBookmarks ? 'Embedded native PDF /Outlines navigation bookmarks' : 'No outlines embedded',
          ],
          files.reduce((acc, f) => acc + f.inspection.pageCount, 0)
        );
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to merge binder.');
      } finally {
        setRunning(false);
      }
    };

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0d1424]/70 p-4">
          <div className="flex items-center gap-3">
            <Combine className="h-5 w-5 text-cyan-400" />
            <div>
              <h3 className="text-sm font-semibold text-white">Multi-PDF Merger with Divider Covers &amp; Bookmarks</h3>
              <p className="text-xs text-slate-400">
                Compile {files.length} loaded PDF(s) with vector section cover pages, SHA-256 stamps, and /Outlines.
              </p>
            </div>
          </div>
          {files.length < 2 && (
            <ActionButton variant="secondary" size="sm" onClick={() => void handleLoadDemo3()} disabled={running}>
              Load 3 Demo PDFs
            </ActionButton>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block space-y-1.5 sm:col-span-2">
            <span className="block text-xs text-slate-400">Binder Cover Title</span>
            <input
              value={binderTitle}
              onChange={(e) => setBinderTitle(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#0d1424] px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none sm:max-w-md"
            />
          </label>
          <label className="flex items-center gap-2.5 text-xs text-slate-200">
            <input
              type="checkbox"
              checked={includeDividers}
              onChange={(e) => setIncludeDividers(e.target.checked)}
              className="h-4 w-4 rounded border-white/20 bg-[#0d1424] text-cyan-500"
            />
            Insert styled section divider page before each PDF
          </label>
          <label className="flex items-center gap-2.5 text-xs text-slate-200">
            <input
              type="checkbox"
              checked={embedBookmarks}
              onChange={(e) => setEmbedBookmarks(e.target.checked)}
              className="h-4 w-4 rounded border-white/20 bg-[#0d1424] text-cyan-500"
            />
            Embed clickable PDF /Outlines bookmarks per file
          </label>
        </div>

        <ActionButton onClick={() => void handleCompileBinder()} disabled={running}>
          {running ? 'Compiling Binder...' : `Compile Binder (${files.length} Files)`}
        </ActionButton>

        {mergeSections.length > 0 && (
          <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#0b1120] p-3">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="border-b border-white/10 text-[11px] text-slate-400">
                <tr>
                  <th className="py-1.5 pr-3">File</th>
                  <th className="py-1.5 pr-3">Divider Page</th>
                  <th className="py-1.5 pr-3">Content Starts</th>
                  <th className="py-1.5 pr-3">Pages</th>
                  <th className="py-1.5">SHA-256</th>
                </tr>
              </thead>
              <tbody>
                {mergeSections.map((s) => (
                  <tr key={`${s.filename}-${s.dividerPageNumber}`} className="border-b border-white/5">
                    <td className="py-1.5 pr-3 font-medium text-white">{s.filename}</td>
                    <td className="py-1.5 pr-3 font-mono">p.{s.dividerPageNumber}</td>
                    <td className="py-1.5 pr-3 font-mono">p.{s.contentStartPage}</td>
                    <td className="py-1.5 pr-3 font-mono">{s.pageCount}</td>
                    <td className="py-1.5 font-mono text-cyan-300">{s.sha256Short}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {renderError()}
        {renderReceipt()}
      </div>
    );
  }

  /* ---------------- TOOL 3: PAGE THUMBNAIL INDEX & CONTACT SHEET ---------------- */
  if (activeToolId === 'pdfPageGridThumbnailSheet') {
    const handleLoadDemo6 = async () => {
      setRunning(true);
      setError(null);
      try {
        const a = await createSamplePdf('brief');
        const b = await createSamplePdf('appendix');
        const merged = await mergePdfsWithStyledDividersAndBookmarks(
          [
            { name: 'Brief.pdf', bytes: a },
            { name: 'Appendix.pdf', bytes: b },
          ],
          { includeDividers: true, embedBookmarks: false }
        );
        await onLoadCustomDemoPdfs([{ name: 'demo-6page-report.pdf', bytes: merged.bytes, isDemo: true }]);
        onNotify('info', 'Loaded Demo Multi-Page PDF', 'Ready to generate vector thumbnail contact sheet.');
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to create demo PDF.');
      } finally {
        setRunning(false);
      }
    };

    const handleBuildContactSheet = async () => {
      if (!primaryFile) {
        setError('Load a PDF or click "Load Demo Multi-Page PDF" first.');
        return;
      }
      setRunning(true);
      setError(null);
      const t0 = performance.now();
      try {
        const res = await generatePdfPageThumbnailIndexSheet(primaryFile.bytes, {
          cols: thumbCols,
          rows: thumbRows,
          sheetTitle: thumbTitle,
        });
        const base = primaryFile.name.replace(/\.pdf$/i, '');
        await recordLocalPdf(
          'Page Thumbnail Index Sheet',
          res.bytes,
          `${base}-contact-sheet.pdf`,
          [primaryFile.bytes],
          res.indexSheetPages,
          t0,
          [
            `Indexed ${res.sourcePageCount} source page(s) onto ${res.indexSheetPages} contact sheet(s)`,
            `Grid layout: ${thumbCols} columns × ${thumbRows} rows (100% vector embedded XObjects)`,
          ],
          res.sourcePageCount
        );
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to generate thumbnail sheet.');
      } finally {
        setRunning(false);
      }
    };

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0d1424]/70 p-4">
          <div className="flex items-center gap-3">
            <LayoutGrid className="h-5 w-5 text-cyan-400" />
            <div>
              <h3 className="text-sm font-semibold text-white">Vector Page Thumbnail Index &amp; Contact Sheet</h3>
              <p className="text-xs text-slate-400">
                Creates sharp printable A4 index sheets displaying miniature vector previews with page dimensions.
              </p>
            </div>
          </div>
          {!primaryFile && (
            <ActionButton variant="secondary" size="sm" onClick={() => void handleLoadDemo6()} disabled={running}>
              Load Demo Multi-Page PDF
            </ActionButton>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block space-y-1.5 sm:col-span-3">
            <span className="block text-xs text-slate-400">Contact Sheet Header Title</span>
            <input
              value={thumbTitle}
              onChange={(e) => setThumbTitle(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#0d1424] px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none sm:max-w-md"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="block text-xs text-slate-400">Columns</span>
            <select
              value={thumbCols}
              onChange={(e) => setThumbCols(Number(e.target.value) as 3 | 4)}
              className="w-full rounded-lg border border-white/10 bg-[#0d1424] px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
            >
              <option value={3}>3 Columns</option>
              <option value={4}>4 Columns</option>
            </select>
          </label>
          <label className="block space-y-1.5">
            <span className="block text-xs text-slate-400">Rows</span>
            <select
              value={thumbRows}
              onChange={(e) => setThumbRows(Number(e.target.value) as 4 | 5)}
              className="w-full rounded-lg border border-white/10 bg-[#0d1424] px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none"
            >
              <option value={4}>4 Rows (up to {thumbCols * 4}/sheet)</option>
              <option value={5}>5 Rows (up to {thumbCols * 5}/sheet)</option>
            </select>
          </label>
        </div>

        <ActionButton onClick={() => void handleBuildContactSheet()} disabled={running}>
          {running ? 'Generating Index Sheet...' : 'Generate Vector Contact Sheet PDF'}
        </ActionButton>

        {renderError()}
        {renderReceipt()}
      </div>
    );
  }

  /* ---------------- TOOL 4: POSTER / BLUEPRINT WALL TILER ---------------- */
  if (activeToolId === 'pdfPosterBannerBlueprint') {
    const handleTilePoster = async () => {
      if (!primaryFile) {
        setError('Load a PDF file first.');
        return;
      }
      setRunning(true);
      setError(null);
      const t0 = performance.now();
      try {
        const res = await tilePdfPageAsWallPoster(primaryFile.bytes, {
          pageNumber: posterPageNum,
          cols: posterCols,
          rows: posterRows,
          overlapMm: posterOverlapMm,
          targetPaper: posterPaper,
        });
        setPosterDims({ w: res.posterWidthMm, h: res.posterHeightMm, tiles: res.tileCount });
        const base = primaryFile.name.replace(/\.pdf$/i, '');
        await recordLocalPdf(
          'Poster Wall Tiler',
          res.bytes,
          `${base}-poster-${posterCols}x${posterRows}.pdf`,
          [primaryFile.bytes],
          res.tileCount,
          t0,
          [
            `Generated ${res.tileCount} printable ${posterPaper} tiles (${posterCols}×${posterRows})`,
            `Assembled wall poster size: ${res.posterWidthMm} mm × ${res.posterHeightMm} mm (${posterOverlapMm} mm glue overlap)`,
          ],
          primaryFile.inspection.pageCount
        );
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Poster tiling failed.');
      } finally {
        setRunning(false);
      }
    };

    return (
      <div className="space-y-5">
        <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#0d1424]/70 p-4">
          <Maximize2 className="h-5 w-5 text-cyan-400" />
          <div>
            <h3 className="text-sm font-semibold text-white">Poster &amp; Blueprint Wall Tiler</h3>
            <p className="text-xs text-slate-400">
              Splits any single PDF page across a multi-sheet A4/Letter grid with dashed glue-overlap guides and tile coordinates.
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-5">
          <label className="block space-y-1.5">
            <span className="block text-xs text-slate-400">Page #</span>
            <input
              type="number"
              min={1}
              max={primaryFile?.inspection.pageCount || 999}
              value={posterPageNum}
              onChange={(e) => setPosterPageNum(Math.max(1, Number(e.target.value) || 1))}
              className="w-full rounded-lg border border-white/10 bg-[#0d1424] px-3 py-2 text-sm text-white"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="block text-xs text-slate-400">Columns (1–5)</span>
            <input
              type="number"
              min={1}
              max={5}
              value={posterCols}
              onChange={(e) => setPosterCols(Math.max(1, Math.min(5, Number(e.target.value) || 2)))}
              className="w-full rounded-lg border border-white/10 bg-[#0d1424] px-3 py-2 text-sm text-white"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="block text-xs text-slate-400">Rows (1–5)</span>
            <input
              type="number"
              min={1}
              max={5}
              value={posterRows}
              onChange={(e) => setPosterRows(Math.max(1, Math.min(5, Number(e.target.value) || 2)))}
              className="w-full rounded-lg border border-white/10 bg-[#0d1424] px-3 py-2 text-sm text-white"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="block text-xs text-slate-400">Overlap (mm)</span>
            <input
              type="number"
              min={0}
              max={20}
              value={posterOverlapMm}
              onChange={(e) => setPosterOverlapMm(Math.max(0, Math.min(20, Number(e.target.value) || 0)))}
              className="w-full rounded-lg border border-white/10 bg-[#0d1424] px-3 py-2 text-sm text-white"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="block text-xs text-slate-400">Paper Size</span>
            <select
              value={posterPaper}
              onChange={(e) => setPosterPaper(e.target.value as 'A4' | 'Letter')}
              className="w-full rounded-lg border border-white/10 bg-[#0d1424] px-3 py-2 text-sm text-white"
            >
              <option value="A4">A4</option>
              <option value="Letter">US Letter</option>
            </select>
          </label>
        </div>

        <ActionButton onClick={() => void handleTilePoster()} disabled={running || !primaryFile}>
          {running ? 'Tiling Poster...' : `Generate ${posterCols * posterRows}-Tile Poster PDF`}
        </ActionButton>

        {posterDims && (
          <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 px-4 py-3 text-xs text-cyan-200">
            Assembled Poster Footprint: <strong className="font-mono">{posterDims.w} mm × {posterDims.h} mm</strong> across{' '}
            <strong className="font-mono">{posterDims.tiles}</strong> tiles.
          </div>
        )}

        {renderError()}
        {renderReceipt()}
      </div>
    );
  }

  /* ---------------- TOOL 5: CONTRACT REDLINE CLAUSE COMPARER ---------------- */
  if (activeToolId === 'legalRedlineClauseComparer') {
    const handleExtractLoadedTwoPdfs = async () => {
      if (files.length < 2) {
        setError('Load 2 PDFs (Draft v1 & Revised v2) to extract text automatically, or edit the text boxes below.');
        return;
      }
      setRunning(true);
      setError(null);
      try {
        const res = await extractTwoPdfsTextForRedline(files[0].bytes, files[1].bytes);
        setDraftText(res.draftText || DEFAULT_DRAFT_CONTRACT);
        setRevisedText(res.revisedText || DEFAULT_REVISED_CONTRACT);
        onNotify('success', 'Extracted text from both PDFs', `${files[0].name} vs ${files[1].name}`);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'PDF text extraction failed.');
      } finally {
        setRunning(false);
      }
    };

    const handleRunRedline = async () => {
      setRunning(true);
      setError(null);
      const t0 = performance.now();
      try {
        const report = computeContractRedlineDiff(draftText, revisedText);
        setRedlineReport(report);
        const pdfRes = await generateContractRedlineReportPdf(report, {
          title: redlineTitle,
          draftLabel: files[0]?.name || 'Draft v1',
          revisedLabel: files[1]?.name || 'Revised v2',
        });
        await recordLocalPdf(
          'Contract Redline Report',
          pdfRes.bytes,
          'contract-redline-amendment-report.pdf',
          [new TextEncoder().encode(draftText + revisedText)],
          pdfRes.pageCount,
          t0,
          [
            `+${report.addedCount} added / -${report.removedCount} removed / ${report.unchangedCount} unchanged clauses`,
            'Deterministic LCS redline diff rendered locally',
          ]
        );
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Redline comparison failed.');
      } finally {
        setRunning(false);
      }
    };

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0d1424]/70 p-4">
          <div className="flex items-center gap-3">
            <FileDiff className="h-5 w-5 text-cyan-400" />
            <div>
              <h3 className="text-sm font-semibold text-white">Contract Redline Clause Comparer &amp; Amendment PDF</h3>
              <p className="text-xs text-slate-400">
                Compare two loaded PDFs or paste Draft vs Revised contract clauses to generate a color-coded Redline PDF.
              </p>
            </div>
          </div>
          {files.length >= 2 && (
            <ActionButton variant="secondary" size="sm" onClick={() => void handleExtractLoadedTwoPdfs()} disabled={running}>
              Pull Text from 2 Loaded PDFs
            </ActionButton>
          )}
        </div>

        <label className="block space-y-1.5">
          <span className="block text-xs text-slate-400">Amendment Report Title</span>
          <input
            value={redlineTitle}
            onChange={(e) => setRedlineTitle(e.target.value)}
            className="w-full rounded-lg border border-white/10 bg-[#0d1424] px-3 py-2 text-sm text-white sm:max-w-md"
          />
        </label>

        <div className="grid gap-4 md:grid-cols-2">
          <label className="block space-y-1.5">
            <span className="block text-xs text-slate-400">Draft v1 Clauses (Baseline)</span>
            <textarea
              rows={7}
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#0d1424] p-3 font-mono text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="block text-xs text-slate-400">Revised v2 Clauses (Counter-Draft)</span>
            <textarea
              rows={7}
              value={revisedText}
              onChange={(e) => setRevisedText(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#0d1424] p-3 font-mono text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
            />
          </label>
        </div>

        <ActionButton onClick={() => void handleRunRedline()} disabled={running}>
          {running ? 'Computing Redline Diff...' : 'Compare Clauses & Build Redline Report PDF'}
        </ActionButton>

        {redlineReport && (
          <div className="space-y-2 rounded-xl border border-white/10 bg-[#0b1120] p-4">
            <div className="flex flex-wrap gap-3 text-xs font-mono">
              <span className="text-emerald-400">+{redlineReport.addedCount} Added</span>
              <span className="text-rose-400">-{redlineReport.removedCount} Removed</span>
              <span className="text-slate-400">{redlineReport.unchangedCount} Unchanged</span>
            </div>
            <div className="max-h-56 space-y-1 overflow-y-auto font-mono text-xs">
              {redlineReport.entries.map((ent, idx) => (
                <div
                  key={idx}
                  className={`rounded px-2.5 py-1 ${
                    ent.kind === 'added'
                      ? 'bg-emerald-500/15 text-emerald-200'
                      : ent.kind === 'removed'
                        ? 'bg-rose-500/15 text-rose-200 line-through'
                        : 'text-slate-400'
                  }`}
                >
                  {ent.kind === 'added' ? '+ ' : ent.kind === 'removed' ? '- ' : '  '}
                  {ent.line}
                </div>
              ))}
            </div>
          </div>
        )}

        {renderError()}
        {renderReceipt()}
      </div>
    );
  }

  /* ---------------- TOOL 6: FORENSIC EVIDENCE PACKAGER ---------------- */
  if (activeToolId === 'pdfDigitalEvidencePackager') {
    const handleLoadDemoEvidence = async () => {
      setRunning(true);
      setError(null);
      try {
        const [a, b] = await Promise.all([createDemoPiiInvoicePdf('v1'), createDemoPiiInvoicePdf('v2')]);
        await onLoadCustomDemoPdfs([
          { name: 'Exhibit-A-Invoice-v1.pdf', bytes: a, isDemo: true },
          { name: 'Exhibit-B-Invoice-v2.pdf', bytes: b, isDemo: true },
        ]);
        onNotify('info', 'Loaded 2 Demo Evidence Exhibits', 'Ready to package Forensic ZIP + Chain-of-Custody PDF.');
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load demo exhibits.');
      } finally {
        setRunning(false);
      }
    };

    const handlePackageEvidence = async () => {
      if (files.length === 0) {
        setError('Load at least one PDF or click "Load 2 Demo Exhibits" first.');
        return;
      }
      setRunning(true);
      setError(null);
      try {
        const res = await packageForensicEvidenceBundleZip(
          files.map((f) => ({ name: f.name, bytes: f.bytes })),
          { caseRef, custodian: custodianName }
        );
        setEvidenceResult(res);
        onNotify(
          'success',
          'Forensic Evidence Bundle ready',
          `${res.records.length} exhibit(s) hashed (SHA-256 + SHA-512) & zipped offline.`
        );
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Evidence packaging failed.');
      } finally {
        setRunning(false);
      }
    };

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0d1424]/70 p-4">
          <div className="flex items-center gap-3">
            <ShieldCheck className="h-5 w-5 text-cyan-400" />
            <div>
              <h3 className="text-sm font-semibold text-white">Forensic Evidence ZIP Packager &amp; Custody Affidavit</h3>
              <p className="text-xs text-slate-400">
                Seals {files.length} PDF exhibit(s) with SHA-256 + SHA-512 digests, a vector Chain-of-Custody PDF, and JSON manifest.
              </p>
            </div>
          </div>
          {files.length === 0 && (
            <ActionButton variant="secondary" size="sm" onClick={() => void handleLoadDemoEvidence()} disabled={running}>
              Load 2 Demo Exhibits
            </ActionButton>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block space-y-1.5">
            <span className="block text-xs text-slate-400">Case / Audit Reference</span>
            <input
              value={caseRef}
              onChange={(e) => setCaseRef(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#0d1424] px-3 py-2 text-sm text-white"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="block text-xs text-slate-400">Custodian Name</span>
            <input
              value={custodianName}
              onChange={(e) => setCustodianName(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#0d1424] px-3 py-2 text-sm text-white"
            />
          </label>
        </div>

        <ActionButton onClick={() => void handlePackageEvidence()} disabled={running}>
          {running ? 'Sealing Evidence Bundle...' : `Seal Forensic Evidence ZIP (${files.length} File${files.length === 1 ? '' : 's'})`}
        </ActionButton>

        {evidenceResult && (
          <div className="space-y-4 rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4">
            <div className="flex flex-wrap gap-3">
              <ActionButton
                onClick={() =>
                  triggerFileDownload(
                    evidenceResult.zipBytes,
                    `${caseRef.replace(/[^A-Za-z0-9_-]+/g, '_')}-evidence-bundle.zip`,
                    'application/zip'
                  )
                }
              >
                <Download className="h-4 w-4" />
                Download Forensic Bundle ZIP ({formatBytes(evidenceResult.zipBytes.byteLength)})
              </ActionButton>
              <ActionButton
                variant="secondary"
                onClick={() => triggerPdfDownload(evidenceResult.affidavitPdfBytes, `${caseRef}-Custody-Affidavit.pdf`)}
              >
                Download Affidavit PDF Only
              </ActionButton>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="border-b border-white/10 text-[11px] text-slate-400">
                  <tr>
                    <th className="py-1.5 pr-3">Exhibit</th>
                    <th className="py-1.5 pr-3">Pages</th>
                    <th className="py-1.5">SHA-256 Digest</th>
                  </tr>
                </thead>
                <tbody>
                  {evidenceResult.records.map((r) => (
                    <tr key={r.index} className="border-b border-white/5">
                      <td className="py-1.5 pr-3 font-medium text-white">
                        #{r.index} {r.filename}
                      </td>
                      <td className="py-1.5 pr-3 font-mono">{r.pageCount}</td>
                      <td className="py-1.5 font-mono text-[11px] text-cyan-300">{r.sha256}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {renderError()}
      </div>
    );
  }

  /* ---------------- TOOL 7: BUSINESS PROPOSAL / SOW BUILDER ---------------- */
  const handleBuildProposal = async () => {
    setRunning(true);
    setError(null);
    const t0 = performance.now();
    try {
      const res = await buildBusinessProposalPdf({
        title: propTitle,
        clientName: propClient,
        preparedBy: propPreparedBy,
        refId: propRefId,
        executiveSummary: propSummary,
        deliverables: propDeliverables.filter((d) => d.milestone.trim()),
      });
      await recordLocalPdf(
        'Business Proposal & SOW Builder',
        res.bytes,
        `${propRefId.toLowerCase().replace(/[^a-z0-9_-]+/g, '-')}-proposal.pdf`,
        [new TextEncoder().encode(propSummary)],
        res.pageCount,
        t0,
        [`Client: ${propClient}`, `${propDeliverables.length} milestone deliverables + dual signature lines`]
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Proposal generation failed.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#0d1424]/70 p-4">
        <FilePlus2 className="h-5 w-5 text-cyan-400" />
        <div>
          <h3 className="text-sm font-semibold text-white">Business Proposal, SOW &amp; Executive Brief Builder</h3>
          <p className="text-xs text-slate-400">
            Zero-upload client-ready proposal PDF with deliverables table, commercials, and dual acceptance signatures.
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block space-y-1.5 sm:col-span-2">
          <span className="block text-xs text-slate-400">Proposal Title</span>
          <input
            value={propTitle}
            onChange={(e) => setPropTitle(e.target.value)}
            className="w-full rounded-lg border border-white/10 bg-[#0d1424] px-3 py-2 text-sm text-white"
          />
        </label>
        <label className="block space-y-1.5">
          <span className="block text-xs text-slate-400">Client Organization</span>
          <input
            value={propClient}
            onChange={(e) => setPropClient(e.target.value)}
            className="w-full rounded-lg border border-white/10 bg-[#0d1424] px-3 py-2 text-sm text-white"
          />
        </label>
        <label className="block space-y-1.5">
          <span className="block text-xs text-slate-400">Prepared By</span>
          <input
            value={propPreparedBy}
            onChange={(e) => setPropPreparedBy(e.target.value)}
            className="w-full rounded-lg border border-white/10 bg-[#0d1424] px-3 py-2 text-sm text-white"
          />
        </label>
        <label className="block space-y-1.5">
          <span className="block text-xs text-slate-400">Reference ID</span>
          <input
            value={propRefId}
            onChange={(e) => setPropRefId(e.target.value)}
            className="w-full rounded-lg border border-white/10 bg-[#0d1424] px-3 py-2 text-sm text-white"
          />
        </label>
        <label className="block space-y-1.5 sm:col-span-2">
          <span className="block text-xs text-slate-400">Executive Summary</span>
          <textarea
            rows={3}
            value={propSummary}
            onChange={(e) => setPropSummary(e.target.value)}
            className="w-full rounded-lg border border-white/10 bg-[#0d1424] p-3 text-xs text-slate-200"
          />
        </label>
      </div>

      <div className="space-y-2 rounded-xl border border-white/10 bg-[#0b1120] p-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-300">Deliverables &amp; Commercials</span>
          <button
            type="button"
            onClick={() => setPropDeliverables((p) => [...p, { milestone: 'New Deliverable', timeline: 'Week 6', amount: 'Rs. 15,000' }])}
            className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/30 bg-cyan-500/10 px-2.5 py-1 text-xs text-cyan-200 hover:bg-cyan-500/20"
          >
            <Plus className="h-3.5 w-3.5" /> Add Row
          </button>
        </div>
        {propDeliverables.map((row, idx) => (
          <div key={idx} className="grid gap-2 sm:grid-cols-12">
            <input
              aria-label={`Milestone ${idx + 1}`}
              value={row.milestone}
              onChange={(e) =>
                setPropDeliverables((prev) => prev.map((r, i) => (i === idx ? { ...r, milestone: e.target.value } : r)))
              }
              className="rounded-lg border border-white/10 bg-[#0d1424] px-2.5 py-1.5 text-xs text-white sm:col-span-6"
            />
            <input
              aria-label={`Timeline ${idx + 1}`}
              value={row.timeline}
              onChange={(e) =>
                setPropDeliverables((prev) => prev.map((r, i) => (i === idx ? { ...r, timeline: e.target.value } : r)))
              }
              className="rounded-lg border border-white/10 bg-[#0d1424] px-2.5 py-1.5 text-xs text-white sm:col-span-3"
            />
            <div className="flex items-center gap-1 sm:col-span-3">
              <input
                aria-label={`Amount ${idx + 1}`}
                value={row.amount}
                onChange={(e) =>
                  setPropDeliverables((prev) => prev.map((r, i) => (i === idx ? { ...r, amount: e.target.value } : r)))
                }
                className="w-full rounded-lg border border-white/10 bg-[#0d1424] px-2.5 py-1.5 text-xs text-white"
              />
              <button
                type="button"
                aria-label={`Remove deliverable ${idx + 1}`}
                onClick={() => setPropDeliverables((prev) => prev.filter((_, i) => i !== idx))}
                className="rounded p-1.5 text-rose-400 hover:bg-rose-500/15"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      <ActionButton onClick={() => void handleBuildProposal()} disabled={running}>
        {running ? 'Generating Proposal PDF...' : 'Build Business Proposal & SOW PDF'}
      </ActionButton>

      {renderError()}
      {renderReceipt()}
    </div>
  );
};
