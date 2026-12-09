import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Contrast,
  Download,
  FileText,
  Languages,
  ScanEye,
  SlidersHorizontal,
  Sparkles,
  Type,
} from 'lucide-react';
import {
  analyzePdfInkCoverage,
  createDemoLegalContractPdf,
  preprocessPdfForOcr,
  summarizePdfExtractive,
  translatePdfWithGlossary,
  type OcrPrepPdfResult,
  type PdfInkCoverageReport,
} from '../core/browserPdfOps';
import {
  applyPresentationDeckSettings,
  auditPdfFontsAndEncodings,
  BUILTIN_BILINGUAL_GLOSSARY,
  createSamplePdf,
  generateExecutiveSummaryPdf,
  generateGlossaryReferencePdf,
  inspectPdf,
  type ExtractiveSummaryResult,
  type FontAuditReport,
  type GlossaryPair,
  type GlossaryTranslationResult,
  type SlideTransitionStyle,
} from '../core/pdfEngine';
import { createPrivacyReceipt, formatBytes, type PrivacyReceipt } from '../core/privacyProof';
import type { LoadedPdfFile, SessionReceiptEntry, ToastTone } from '../types/session';
import { triggerFileDownload, triggerPdfDownload } from '../utils/download';
import { PrivacyReceiptPanel } from './PrivacyReceiptPanel';
import type { ToolId } from './toolRegistry';
import { ActionButton } from './ui/ActionButton';

interface ToolsV43IntelPrepPanelsProps {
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

const TRANSITION_STYLES: SlideTransitionStyle[] = [
  'Fade',
  'Dissolve',
  'Wipe',
  'Split',
  'Blinds',
  'Push',
  'Uncover',
];

function parseCustomGlossaryLines(raw: string): GlossaryPair[] {
  return raw
    .split(/\r?\n/)
    .map((ln) => ln.trim())
    .filter((ln) => ln.includes('='))
    .map((ln) => {
      const idx = ln.indexOf('=');
      return {
        source: ln.slice(0, idx).trim(),
        target: ln.slice(idx + 1).trim(),
        domain: 'Custom',
      };
    })
    .filter((p) => p.source.length > 0 && p.target.length > 0);
}

export const ToolsV43IntelPrepPanels: React.FC<ToolsV43IntelPrepPanelsProps> = ({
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

  // Tool 37: Extractive Summarizer
  const [maxSentences, setMaxSentences] = useState(5);
  const [summaryResult, setSummaryResult] = useState<
    (ExtractiveSummaryResult & { pageCount: number }) | null
  >(null);

  // Tool 38: Bilingual Glossary & Phrase Replacer
  const [includeBuiltinGlossary, setIncludeBuiltinGlossary] = useState(true);
  const [customGlossaryRaw, setCustomGlossaryRaw] = useState(
    'Deliverables=Karyapurti (Deliverables)\nLiability=Dayitva (Liability)'
  );
  const [glossaryResult, setGlossaryResult] = useState<
    (GlossaryTranslationResult & { pageCount: number }) | null
  >(null);

  // Tool 39: OCR-Prep Otsu Binarizer
  const [otsuBias, setOtsuBias] = useState(0);
  const [otsuSoftGray, setOtsuSoftGray] = useState(false);
  const [ocrPrepStats, setOcrPrepStats] = useState<OcrPrepPdfResult | null>(null);

  // Tool 40: Font & Encoding Auditor
  const [fontAudit, setFontAudit] = useState<FontAuditReport | null>(null);

  // Tool 41: Print CMYK Ink Coverage & TAC Estimator
  const [inkMaxPages, setInkMaxPages] = useState(12);
  const [inkReport, setInkReport] = useState<PdfInkCoverageReport | null>(null);

  // Tool 42: Presentation Deck Transitions & Kiosk Builder
  const [transitionStyle, setTransitionStyle] = useState<SlideTransitionStyle>('Fade');
  const [transitionDuration, setTransitionDuration] = useState(0.8);
  const [autoAdvanceSec, setAutoAdvanceSec] = useState(0);
  const [fullScreenOnOpen, setFullScreenOnOpen] = useState(true);

  const baseName = primaryFile ? primaryFile.name.replace(/\.pdf$/i, '') : 'document';

  useEffect(() => {
    setError(null);
    setOutput(null);
    setSummaryResult(null);
    setGlossaryResult(null);
    setOcrPrepStats(null);
    setFontAudit(null);
    setInkReport(null);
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
      extraNotes: notes,
    });
    onNotify('success', `${operation} complete`, `${filename} (${formatBytes(resultBytes.byteLength)})`);
  };

  const loadDemoPdf = async (kind: 'brief' | 'contract') => {
    setRunning(true);
    setError(null);
    try {
      const bytes =
        kind === 'contract'
          ? await createDemoLegalContractPdf()
          : await createSamplePdf('brief', 4);
      const name =
        kind === 'contract'
          ? 'PocketPDF-Demo-Agreement.pdf'
          : 'PocketPDF-Demo-Architecture-Brief.pdf';
      await onLoadCustomDemoPdfs([{ name, bytes, isDemo: true }]);
      onNotify('success', 'Demo PDF loaded locally', name);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create demo PDF.');
    } finally {
      setRunning(false);
    }
  };

  // Tool 37 handler
  const handleRunSummarizer = async () => {
    if (!primaryFile) {
      setError('Load a PDF or tap "Load Demo Brief PDF" first.');
      return;
    }
    setRunning(true);
    setError(null);
    try {
      const res = await summarizePdfExtractive(primaryFile.bytes, maxSentences);
      setSummaryResult(res);
      onNotify(
        'success',
        'Offline summary generated',
        `${res.selectedSentences.length} key sentences · ${res.compressionPercent}% condensed`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Extractive summarization failed.');
    } finally {
      setRunning(false);
    }
  };

  const handleExportSummaryPdf = async () => {
    if (!summaryResult || !primaryFile) return;
    setRunning(true);
    setError(null);
    const start = performance.now();
    try {
      const pdfBytes = await generateExecutiveSummaryPdf(primaryFile.name, summaryResult);
      await commitPdfResult(
        'Executive Summary Brief PDF',
        [primaryFile.bytes],
        pdfBytes,
        `${baseName}-executive-summary.pdf`,
        start,
        [
          `${summaryResult.selectedSentences.length} extractive sentences from ${summaryResult.totalSentences} total`,
          `Compression: ${summaryResult.compressionPercent}% shorter`,
        ]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to build Executive Summary PDF.');
    } finally {
      setRunning(false);
    }
  };

  // Tool 38 handler
  const handleRunGlossary = async () => {
    if (!primaryFile) {
      setError('Load a PDF or tap "Load Demo Agreement PDF" first.');
      return;
    }
    setRunning(true);
    setError(null);
    try {
      const customPairs = parseCustomGlossaryLines(customGlossaryRaw);
      const res = await translatePdfWithGlossary(
        primaryFile.bytes,
        customPairs,
        includeBuiltinGlossary
      );
      setGlossaryResult(res);
      onNotify(
        'success',
        'Bilingual glossary scan complete',
        `${res.replacementsApplied} term matches across ${res.matchedTerms.length} glossary entries`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Glossary scan failed.');
    } finally {
      setRunning(false);
    }
  };

  const handleExportGlossaryPdf = async () => {
    if (!glossaryResult || !primaryFile) return;
    setRunning(true);
    setError(null);
    const start = performance.now();
    try {
      const pdfBytes = await generateGlossaryReferencePdf(primaryFile.name, glossaryResult);
      await commitPdfResult(
        'Bilingual Glossary Reference Sheet',
        [primaryFile.bytes],
        pdfBytes,
        `${baseName}-bilingual-glossary.pdf`,
        start,
        [
          `${glossaryResult.matchedTerms.length} matched terms · ${glossaryResult.replacementsApplied} occurrences`,
          '100% offline deterministic terminology mapping',
        ]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to build Glossary Reference PDF.');
    } finally {
      setRunning(false);
    }
  };

  // Tool 39 handler
  const handleRunOcrPrep = async () => {
    if (!primaryFile) {
      setError('Load a scanned or normal PDF first.');
      return;
    }
    setRunning(true);
    setError(null);
    const start = performance.now();
    try {
      const res = await preprocessPdfForOcr(primaryFile.bytes, {
        biasOffset: otsuBias,
        softGray: otsuSoftGray,
        scale: 1.6,
      });
      setOcrPrepStats(res);
      await commitPdfResult(
        'OCR-Prep Otsu Binarization',
        [primaryFile.bytes],
        res.bytes,
        `${baseName}-ocr-ready.pdf`,
        start,
        [
          `Avg Otsu threshold: ${res.avgThreshold}/255 (bias ${otsuBias >= 0 ? `+${otsuBias}` : otsuBias})`,
          `Foreground text ink: ${res.avgForegroundPercent}% · Mode: ${otsuSoftGray ? 'Soft Gray' : 'Crisp 1-Bit B&W'}`,
        ]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OCR pre-processing failed.');
    } finally {
      setRunning(false);
    }
  };

  // Tool 40 handler
  const handleRunFontAudit = async () => {
    if (!primaryFile) {
      setError('Load a PDF to inspect its fonts and encodings.');
      return;
    }
    setRunning(true);
    setError(null);
    try {
      const report = await auditPdfFontsAndEncodings(primaryFile.bytes);
      setFontAudit(report);
      onNotify(
        'success',
        'Font & encoding audit complete',
        `${report.totalFonts} fonts detected · Print-safe score ${report.printSafeScore}/100`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Font audit failed.');
    } finally {
      setRunning(false);
    }
  };

  // Tool 41 handler
  const handleRunInkEstimator = async () => {
    if (!primaryFile) {
      setError('Load a PDF to estimate CMYK ink coverage.');
      return;
    }
    setRunning(true);
    setError(null);
    try {
      const report = await analyzePdfInkCoverage(primaryFile.bytes, { maxPages: inkMaxPages });
      setInkReport(report);
      onNotify(
        'success',
        'CMYK ink coverage analyzed',
        `Avg TAC ${report.average.totalAreaCoveragePercent}% across ${report.analyzedPages} page(s)`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ink coverage analysis failed.');
    } finally {
      setRunning(false);
    }
  };

  // Tool 42 handler
  const handleRunPresentationDeck = async () => {
    if (!primaryFile) {
      setError('Load a multi-page PDF to configure presentation transitions.');
      return;
    }
    setRunning(true);
    setError(null);
    const start = performance.now();
    try {
      const res = await applyPresentationDeckSettings(primaryFile.bytes, {
        transitionStyle,
        transitionDurationSec: transitionDuration,
        autoAdvanceSec: autoAdvanceSec > 0 ? autoAdvanceSec : undefined,
        fullScreenOnOpen,
      });
      await commitPdfResult(
        'Presentation Deck Builder',
        [primaryFile.bytes],
        res.bytes,
        `${baseName}-presentation.pdf`,
        start,
        [
          `${res.slidesConfigured} slide(s) configured with ISO 32000 /Trans /${transitionStyle} (${transitionDuration}s)`,
          autoAdvanceSec > 0
            ? `Kiosk auto-advance: every ${autoAdvanceSec}s`
            : 'Manual slide advance',
          fullScreenOnOpen ? 'Catalog /PageMode set to /FullScreen' : 'Standard window mode',
        ]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Presentation builder failed.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-4">
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {/* TOOL 37: EXTRACTIVE DOCUMENT SUMMARIZER & EXECUTIVE BRIEF */}
      {activeToolId === 'extractiveSummarizer' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/5 p-3.5 text-xs text-slate-300">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-cyan-200">
                <Sparkles className="h-4 w-4 text-cyan-400" />
                Offline TF-IDF Extractive Summarizer &amp; Executive Brief
              </div>
              {!primaryFile && (
                <ActionButton
                  variant="secondary"
                  size="sm"
                  onClick={() => void loadDemoPdf('brief')}
                  disabled={running}
                >
                  Load Demo Brief PDF
                </ActionButton>
              )}
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
              Scores sentences locally using term frequency density and document position weighting —
              zero cloud LLMs, zero uploads. Exports clean Markdown or an Executive Brief PDF.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs">
              <span className="font-medium text-slate-300">
                Summary Length ({maxSentences} key sentences)
              </span>
              <input
                type="range"
                min={2}
                max={10}
                value={maxSentences}
                onChange={(e) => setMaxSentences(Number(e.target.value))}
                className="mt-2 w-full accent-cyan-400"
              />
            </label>
            <div className="flex items-center justify-end gap-2 rounded-xl border border-slate-800 bg-slate-900/60 p-3">
              <ActionButton
                variant="primary"
                onClick={() => void handleRunSummarizer()}
                disabled={running || !primaryFile}
                icon={<Sparkles className="h-4 w-4" />}
              >
                {running ? 'Summarizing...' : 'Generate Offline Summary'}
              </ActionButton>
            </div>
          </div>

          {summaryResult && (
            <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <div>
                  <h4 className="text-sm font-semibold text-white">Executive Summary Digest</h4>
                  <p className="text-[11px] text-slate-400">
                    Selected {summaryResult.selectedSentences.length} of{' '}
                    {summaryResult.totalSentences} sentences across {summaryResult.pageCount}{' '}
                    page(s) · {summaryResult.compressionPercent}% shorter
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <ActionButton
                    variant="secondary"
                    size="sm"
                    icon={<Download className="h-3.5 w-3.5" />}
                    onClick={() =>
                      triggerFileDownload(
                        new TextEncoder().encode(summaryResult.markdown),
                        `${baseName}-summary.md`,
                        'text/markdown;charset=utf-8'
                      )
                    }
                  >
                    Export .MD
                  </ActionButton>
                  <ActionButton
                    variant="primary"
                    size="sm"
                    icon={<FileText className="h-3.5 w-3.5" />}
                    onClick={() => void handleExportSummaryPdf()}
                    disabled={running}
                  >
                    Build Brief PDF
                  </ActionButton>
                </div>
              </div>

              {summaryResult.keyphrases.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {summaryResult.keyphrases.map((kw) => (
                    <span
                      key={kw}
                      className="rounded-md border border-cyan-500/25 bg-cyan-500/10 px-2 py-0.5 text-[11px] font-medium text-cyan-200"
                    >
                      #{kw}
                    </span>
                  ))}
                </div>
              )}

              <ol className="space-y-2 text-xs leading-relaxed text-slate-200">
                {summaryResult.selectedSentences.map((s, idx) => (
                  <li
                    key={`${s.index}-${idx}`}
                    className="rounded-lg border border-slate-800/80 bg-slate-900/50 p-2.5"
                  >
                    <span className="mr-1.5 font-mono text-[10px] font-semibold text-cyan-400">
                      [{idx + 1} · score {s.score}]
                    </span>
                    {s.text}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      )}

      {/* TOOL 38: BILINGUAL GLOSSARY & PHRASE REPLACER */}
      {activeToolId === 'bilingualGlossaryTool' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-violet-500/25 bg-violet-500/5 p-3.5 text-xs text-slate-300">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-violet-200">
                <Languages className="h-4 w-4 text-violet-400" />
                Offline Bilingual Glossary &amp; Legal/Finance Phrase Mapper
              </div>
              {!primaryFile && (
                <ActionButton
                  variant="secondary"
                  size="sm"
                  onClick={() => void loadDemoPdf('contract')}
                  disabled={running}
                >
                  Load Demo Agreement PDF
                </ActionButton>
              )}
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
              Detects key legal, finance, and office terms offline ({BUILTIN_BILINGUAL_GLOSSARY.length}{' '}
              built-in English ↔ Marathi/Hindi Latin equivalents + your custom pairs) and builds a
              downloadable Bilingual Reference PDF &amp; annotated Markdown.
            </p>
          </div>

          <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
            <label className="flex items-center gap-2 text-xs text-slate-200">
              <input
                type="checkbox"
                checked={includeBuiltinGlossary}
                onChange={(e) => setIncludeBuiltinGlossary(e.target.checked)}
                className="h-4 w-4 rounded border-slate-700 bg-slate-950 accent-violet-500"
              />
              Include built-in Legal / Finance / Security glossary ({BUILTIN_BILINGUAL_GLOSSARY.length}{' '}
              entries)
            </label>

            <label className="block text-xs">
              <span className="font-medium text-slate-300">
                Custom Glossary Pairs (one per line: Source=Translated Equivalent)
              </span>
              <textarea
                rows={3}
                value={customGlossaryRaw}
                onChange={(e) => setCustomGlossaryRaw(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100 focus:border-violet-500/60 focus:outline-none"
              />
            </label>

            <ActionButton
              variant="primary"
              onClick={() => void handleRunGlossary()}
              disabled={running || !primaryFile}
              icon={<Languages className="h-4 w-4" />}
            >
              {running ? 'Mapping Terms...' : 'Run Offline Glossary Mapper'}
            </ActionButton>
          </div>

          {glossaryResult && (
            <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                <div>
                  <h4 className="text-sm font-semibold text-white">
                    {glossaryResult.replacementsApplied} Terminology Match(es) Found
                  </h4>
                  <p className="text-[11px] text-slate-400">
                    {glossaryResult.matchedTerms.length} unique glossary entries across{' '}
                    {glossaryResult.pageCount} page(s)
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <ActionButton
                    variant="secondary"
                    size="sm"
                    icon={<Download className="h-3.5 w-3.5" />}
                    onClick={() =>
                      triggerFileDownload(
                        new TextEncoder().encode(glossaryResult.annotatedText),
                        `${baseName}-glossary-annotated.txt`,
                        'text/plain;charset=utf-8'
                      )
                    }
                  >
                    Download Annotated .TXT
                  </ActionButton>
                  <ActionButton
                    variant="primary"
                    size="sm"
                    icon={<FileText className="h-3.5 w-3.5" />}
                    onClick={() => void handleExportGlossaryPdf()}
                    disabled={running}
                  >
                    Export Glossary PDF
                  </ActionButton>
                </div>
              </div>

              {glossaryResult.matchedTerms.length > 0 ? (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {glossaryResult.matchedTerms.map((item) => (
                    <div
                      key={item.source}
                      className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/50 px-3 py-2 text-xs"
                    >
                      <div>
                        <span className="font-semibold text-white">{item.source}</span>
                        <span className="mx-1.5 text-slate-500">→</span>
                        <span className="text-violet-300">{item.target}</span>
                      </div>
                      <span className="font-mono text-[11px] text-cyan-300">×{item.count}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400">
                  No glossary terms matched this PDF. Add custom Source=Target pairs above.
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* TOOL 39: SCANNED PDF OCR-PREP & ADAPTIVE OTSU BINARIZER */}
      {activeToolId === 'ocrPrepEnhancer' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/5 p-3.5 text-xs text-slate-300">
            <div className="flex items-center gap-2 font-semibold text-cyan-200">
              <ScanEye className="h-4 w-4 text-cyan-400" />
              Scanned PDF OCR-Readiness &amp; Adaptive Otsu Binarization
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
              Computes each page&apos;s optimal Otsu luminance threshold locally, removes grey paper
              shadows and background noise, and outputs a razor-sharp OCR-ready PDF.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs">
              <span className="font-medium text-slate-300">
                Otsu Threshold Bias ({otsuBias >= 0 ? `+${otsuBias}` : otsuBias})
              </span>
              <input
                type="range"
                min={-40}
                max={40}
                step={2}
                value={otsuBias}
                onChange={(e) => setOtsuBias(Number(e.target.value))}
                className="mt-2 w-full accent-cyan-400"
              />
              <span className="mt-1 block text-[10px] text-slate-500">
                Negative = lighter/cleaner background · Positive = darker faint ink
              </span>
            </label>

            <div className="flex flex-col justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/60 p-3">
              <label className="flex items-center gap-2 text-xs text-slate-200">
                <input
                  type="checkbox"
                  checked={otsuSoftGray}
                  onChange={(e) => setOtsuSoftGray(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-700 bg-slate-950 accent-cyan-400"
                />
                Soft-Gray anti-aliased text (instead of pure 1-bit B&amp;W)
              </label>
              <ActionButton
                variant="primary"
                onClick={() => void handleRunOcrPrep()}
                disabled={running || !primaryFile}
                icon={<ScanEye className="h-4 w-4" />}
              >
                {running ? 'Binarizing Pages...' : 'Clean & Binarize for OCR'}
              </ActionButton>
            </div>
          </div>

          {ocrPrepStats && (
            <div className="grid grid-cols-3 gap-2.5 rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-center text-xs">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Avg Otsu T</div>
                <div className="mt-0.5 font-mono text-sm font-semibold text-cyan-300">
                  {ocrPrepStats.avgThreshold}/255
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Text Ink %</div>
                <div className="mt-0.5 font-mono text-sm font-semibold text-white">
                  {ocrPrepStats.avgForegroundPercent}%
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Pages Cleaned</div>
                <div className="mt-0.5 font-mono text-sm font-semibold text-emerald-300">
                  {ocrPrepStats.pageCount}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TOOL 40: PDF FONT & ENCODING COMPATIBILITY AUDITOR */}
      {activeToolId === 'fontCompatibilityAuditor' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3.5 text-xs text-slate-300">
            <div className="flex items-center gap-2 font-semibold text-emerald-200">
              <Type className="h-4 w-4 text-emerald-400" />
              PDF Font &amp; Encoding Compatibility Auditor
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
              Inspects every page&apos;s <code className="font-mono text-emerald-200">/Resources /Font</code> dictionary locally to flag non-embedded,
              non-Standard-14 fonts that break printing or look garbled on other devices.
            </p>
          </div>

          <ActionButton
            variant="primary"
            onClick={() => void handleRunFontAudit()}
            disabled={running || !primaryFile}
            icon={<Type className="h-4 w-4" />}
          >
            {running ? 'Auditing Fonts...' : 'Audit Embedded Fonts & Encodings'}
          </ActionButton>

          {fontAudit && (
            <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/70 p-4">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-2.5 text-center">
                  <div className="text-[10px] uppercase text-slate-400">Print-Safe Score</div>
                  <div className="mt-0.5 font-mono text-base font-bold text-emerald-300">
                    {fontAudit.printSafeScore}/100
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-2.5 text-center">
                  <div className="text-[10px] uppercase text-slate-400">Total Fonts</div>
                  <div className="mt-0.5 font-mono text-base font-bold text-white">
                    {fontAudit.totalFonts}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-2.5 text-center">
                  <div className="text-[10px] uppercase text-slate-400">Embedded / Std-14</div>
                  <div className="mt-0.5 font-mono text-base font-bold text-cyan-300">
                    {fontAudit.embeddedCount} / {fontAudit.standard14Count}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-2.5 text-center">
                  <div className="text-[10px] uppercase text-slate-400">Missing Embed Risk</div>
                  <div
                    className={`mt-0.5 font-mono text-base font-bold ${
                      fontAudit.nonEmbeddedNonStandardCount > 0
                        ? 'text-amber-300'
                        : 'text-emerald-300'
                    }`}
                  >
                    {fontAudit.nonEmbeddedNonStandardCount}
                  </div>
                </div>
              </div>

              {fontAudit.fonts.length > 0 && (
                <div className="overflow-x-auto rounded-lg border border-slate-800">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-900/90 text-[10px] uppercase text-slate-400">
                      <tr>
                        <th className="px-3 py-2">BaseFont</th>
                        <th className="px-3 py-2">Subtype</th>
                        <th className="px-3 py-2">Encoding</th>
                        <th className="px-3 py-2">Status</th>
                        <th className="px-3 py-2">Pages</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {fontAudit.fonts.map((f) => (
                        <tr key={`${f.baseFont}-${f.subtype}-${f.encoding}`} className="text-slate-200">
                          <td className="px-3 py-2 font-mono text-[11px]">{f.baseFont}</td>
                          <td className="px-3 py-2">{f.subtype}</td>
                          <td className="px-3 py-2 text-slate-400">{f.encoding}</td>
                          <td className="px-3 py-2">
                            {f.isEmbedded ? (
                              <span className="text-emerald-300">Embedded</span>
                            ) : f.isStandard14 ? (
                              <span className="text-cyan-300">Standard-14</span>
                            ) : (
                              <span className="text-amber-300">Not Embedded</span>
                            )}
                          </td>
                          <td className="px-3 py-2 font-mono text-[11px] text-slate-400">
                            {f.pagesUsed.slice(0, 6).join(', ')}
                            {f.pagesUsed.length > 6 ? '...' : ''}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <ActionButton
                variant="secondary"
                size="sm"
                icon={<Download className="h-3.5 w-3.5" />}
                onClick={() =>
                  triggerFileDownload(
                    new TextEncoder().encode(JSON.stringify(fontAudit, null, 2)),
                    `${baseName}-font-audit.json`,
                    'application/json'
                  )
                }
              >
                Export Font Audit JSON
              </ActionButton>
            </div>
          )}
        </div>
      )}

      {/* TOOL 41: PRINT CMYK INK COVERAGE & TAC ESTIMATOR */}
      {activeToolId === 'inkCoverageEstimator' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/5 p-3.5 text-xs text-slate-300">
            <div className="flex items-center gap-2 font-semibold text-cyan-200">
              <Contrast className="h-4 w-4 text-cyan-400" />
              Print CMYK Ink Coverage &amp; Total Area Coverage (TAC) Estimator
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
              Estimates Cyan, Magenta, Yellow, and Black (CMYK) toner usage per page and flags
              offset-print TAC saturation limits (&gt; 300%) completely offline.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3">
            <label className="flex items-center gap-2 text-xs text-slate-300">
              Max pages to sample:
              <input
                type="number"
                min={1}
                max={40}
                value={inkMaxPages}
                onChange={(e) => setInkMaxPages(Math.max(1, Math.min(40, Number(e.target.value) || 1)))}
                className="w-16 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs text-white"
              />
            </label>
            <ActionButton
              variant="primary"
              onClick={() => void handleRunInkEstimator()}
              disabled={running || !primaryFile}
              icon={<Contrast className="h-4 w-4" />}
            >
              {running ? 'Sampling Pages...' : 'Estimate CMYK Ink Coverage'}
            </ActionButton>
          </div>

          {inkReport && (
            <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-white">
                  Document Average ({inkReport.analyzedPages}/{inkReport.totalPages} pages sampled)
                </div>
                <div className="flex items-center gap-2 text-xs">
                  {inkReport.average.isGrayscaleOnly ? (
                    <span className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-emerald-300">
                      Grayscale / K-Only Print Safe
                    </span>
                  ) : (
                    <span className="rounded-md border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-cyan-300">
                      Full Color CMYK
                    </span>
                  )}
                  {inkReport.anyPageExceedsTac && (
                    <span className="rounded-md border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-amber-300">
                      TAC Warning (&gt; 300% ink)
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                {[
                  { label: 'Cyan (C)', val: inkReport.average.cyanPercent, bar: 'bg-cyan-400' },
                  { label: 'Magenta (M)', val: inkReport.average.magentaPercent, bar: 'bg-fuchsia-400' },
                  { label: 'Yellow (Y)', val: inkReport.average.yellowPercent, bar: 'bg-amber-300' },
                  { label: 'Black (K)', val: inkReport.average.blackPercent, bar: 'bg-slate-200' },
                  {
                    label: 'Total TAC',
                    val: inkReport.average.totalAreaCoveragePercent,
                    bar: inkReport.average.exceedsPrintTacLimit ? 'bg-rose-400' : 'bg-emerald-400',
                  },
                ].map((ch) => (
                  <div key={ch.label} className="rounded-lg border border-slate-800 bg-slate-900/60 p-2.5">
                    <div className="text-[10px] text-slate-400">{ch.label}</div>
                    <div className="mt-0.5 font-mono text-sm font-bold text-white">{ch.val}%</div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className={`h-full ${ch.bar}`}
                        style={{ width: `${Math.min(100, ch.label === 'Total TAC' ? ch.val / 4 : ch.val)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TOOL 42: PRESENTATION DECK TRANSITIONS & KIOSK BUILDER */}
      {activeToolId === 'presentationDeckBuilder' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-violet-500/25 bg-violet-500/5 p-3.5 text-xs text-slate-300">
            <div className="flex items-center gap-2 font-semibold text-violet-200">
              <SlidersHorizontal className="h-4 w-4 text-violet-400" />
              PDF Presentation Deck Transitions &amp; Fullscreen Kiosk Builder
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
              Writes native ISO 32000 <code className="font-mono text-violet-200">/Trans</code> slide transitions, optional <code className="font-mono text-violet-200">/Dur</code> kiosk auto-advance
              timers, and <code className="font-mono text-violet-200">/PageMode /FullScreen</code> directly into the PDF catalog.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs">
              <span className="font-medium text-slate-300">Transition Effect</span>
              <select
                value={transitionStyle}
                onChange={(e) => setTransitionStyle(e.target.value as SlideTransitionStyle)}
                className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 text-xs text-white"
              >
                {TRANSITION_STYLES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </label>

            <label className="block rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs">
              <span className="font-medium text-slate-300">
                Transition Speed ({transitionDuration}s)
              </span>
              <input
                type="range"
                min={0.2}
                max={3.0}
                step={0.2}
                value={transitionDuration}
                onChange={(e) => setTransitionDuration(Number(e.target.value))}
                className="mt-2.5 w-full accent-violet-400"
              />
            </label>

            <label className="block rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs">
              <span className="font-medium text-slate-300">
                Kiosk Auto-Advance (sec, 0 = manual)
              </span>
              <input
                type="number"
                min={0}
                max={300}
                value={autoAdvanceSec}
                onChange={(e) => setAutoAdvanceSec(Math.max(0, Number(e.target.value) || 0))}
                className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-2 font-mono text-xs text-white"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3">
            <label className="flex items-center gap-2 text-xs text-slate-200">
              <input
                type="checkbox"
                checked={fullScreenOnOpen}
                onChange={(e) => setFullScreenOnOpen(e.target.checked)}
                className="h-4 w-4 rounded border-slate-700 bg-slate-950 accent-violet-500"
              />
              Open automatically in FullScreen Presentation Mode (<code className="font-mono text-violet-200">/PageMode /FullScreen</code>)
            </label>
            <ActionButton
              variant="primary"
              onClick={() => void handleRunPresentationDeck()}
              disabled={running || !primaryFile}
              icon={<CheckCircle2 className="h-4 w-4" />}
            >
              {running ? 'Applying Transitions...' : 'Build Presentation PDF'}
            </ActionButton>
          </div>
        </div>
      )}

      {output && (
        <PrivacyReceiptPanel
          receipt={output.receipt}
          outputFilename={output.filename}
          outputBytes={output.bytes}
          onDownload={() => triggerPdfDownload(output.bytes, output.filename)}
          onChainIntoNextTool={() => void onChainOutput(output.bytes, output.filename)}
          extraNotes={output.notes}
        />
      )}
    </div>
  );
};
