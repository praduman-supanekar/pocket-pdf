import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ClipboardCheck,
  Download,
  FileSearch,
  Link2,
  NotebookPen,
  RotateCw,
  ShieldCheck,
} from 'lucide-react';
import {
  classifyAndTagLoadedPdf,
  createDemoLegalContractPdf,
  searchAcrossLoadedPdfs,
} from '../core/browserPdfOps';
import {
  addReviewNotesMarginToPdf,
  buildSha256MerkleTree,
  createSamplePdf,
  embedInternalNavBarLinks,
  generateMerkleCertificatePdf,
  inspectPdf,
  normalizePdfOrientations,
  type ClassificationResult,
  type ConcordanceHit,
  type MerkleManifestResult,
  type TargetOrientation,
} from '../core/pdfEngine';
import { createPrivacyReceipt, formatBytes, type PrivacyReceipt } from '../core/privacyProof';
import type { LoadedPdfFile, SessionReceiptEntry, ToastTone } from '../types/session';
import { triggerFileDownload, triggerPdfDownload } from '../utils/download';
import { PrivacyReceiptPanel } from './PrivacyReceiptPanel';
import type { ToolId } from './toolRegistry';
import { ActionButton } from './ui/ActionButton';

interface ToolsV43LayoutAuditPanelsProps {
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

export const ToolsV43LayoutAuditPanels: React.FC<ToolsV43LayoutAuditPanelsProps> = ({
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

  // Tool 43: Internal /GoTo Nav Bar Builder
  const [includeFirstLast, setIncludeFirstLast] = useState(true);

  // Tool 44: Orientation Auto-Normalizer
  const [targetOrientation, setTargetOrientation] = useState<TargetOrientation>('portrait');

  // Tool 45: Review Notes Margin Expander
  const [marginSide, setMarginSide] = useState<'right' | 'bottom'>('right');
  const [marginPoints, setMarginPoints] = useState(160);
  const [marginHeading, setMarginHeading] = useState('REVIEW NOTES & ACTION ITEMS');
  const [marginRuled, setMarginRuled] = useState(true);

  // Tool 46: Multi-PDF Full-Text Search & Concordance
  const [searchQuery, setSearchQuery] = useState('privacy');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [searchResult, setSearchResult] = useState<{
    hits: ConcordanceHit[];
    csv: string;
    filesScanned: number;
    pagesScanned: number;
  } | null>(null);

  // Tool 47: SHA-256 Merkle Manifest & Certificate Packager
  const [merkleBatchTitle, setMerkleBatchTitle] = useState('PocketPDF Evidence Batch');
  const [merkleManifest, setMerkleManifest] = useState<MerkleManifestResult | null>(null);

  // Tool 48: Offline Document Auto-Classifier & Metadata Tagger
  const [extraTagsRaw, setExtraTagsRaw] = useState('verified-offline, vault-2026');
  const [embedTagsInPdf, setEmbedTagsInPdf] = useState(true);
  const [classificationResult, setClassificationResult] = useState<{
    classification: ClassificationResult;
    pageCount: number;
  } | null>(null);

  const baseName = primaryFile ? primaryFile.name.replace(/\.pdf$/i, '') : 'document';

  useEffect(() => {
    setError(null);
    setOutput(null);
    setSearchResult(null);
    setMerkleManifest(null);
    setClassificationResult(null);
  }, [activeToolId, primaryFile, files.length]);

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

  const loadTwoDemoDocs = async () => {
    setRunning(true);
    setError(null);
    try {
      const [brief, appendix] = await Promise.all([
        createSamplePdf('brief', 3),
        createSamplePdf('appendix', 2),
      ]);
      await onLoadCustomDemoPdfs([
        { name: 'PocketPDF-Security-Brief.pdf', bytes: brief, isDemo: true },
        { name: 'PocketPDF-Field-Appendix.pdf', bytes: appendix, isDemo: true },
      ]);
      onNotify('success', '2 Demo PDFs loaded locally', 'Ready for batch search or Merkle proof');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load demo PDFs.');
    } finally {
      setRunning(false);
    }
  };

  const loadDemoContract = async () => {
    setRunning(true);
    setError(null);
    try {
      const bytes = await createDemoLegalContractPdf();
      await onLoadCustomDemoPdfs([
        { name: 'PocketPDF-Demo-Agreement.pdf', bytes, isDemo: true },
      ]);
      onNotify('success', 'Demo Contract loaded locally', 'PocketPDF-Demo-Agreement.pdf');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load demo contract.');
    } finally {
      setRunning(false);
    }
  };

  // Tool 43 handler
  const handleRunNavBar = async () => {
    if (!primaryFile) {
      setError('Load a multi-page PDF (2+ pages) first.');
      return;
    }
    setRunning(true);
    setError(null);
    const start = performance.now();
    try {
      const res = await embedInternalNavBarLinks(primaryFile.bytes, { includeFirstLast });
      await commitPdfResult(
        'Internal /GoTo Navigation Bar',
        [primaryFile.bytes],
        res.bytes,
        `${baseName}-navlinks.pdf`,
        start,
        [
          `${res.linksCreated} interactive ISO 32000 /GoTo Link annotations embedded`,
          `Applied across ${res.pageCount} pages`,
        ]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to embed navigation links.');
    } finally {
      setRunning(false);
    }
  };

  // Tool 44 handler
  const handleRunOrientationNormalizer = async () => {
    if (!primaryFile) {
      setError('Load a PDF to normalize page orientations.');
      return;
    }
    setRunning(true);
    setError(null);
    const start = performance.now();
    try {
      const res = await normalizePdfOrientations(primaryFile.bytes, targetOrientation);
      await commitPdfResult(
        `Orientation Normalizer (${targetOrientation})`,
        [primaryFile.bytes],
        res.bytes,
        `${baseName}-${targetOrientation}.pdf`,
        start,
        [
          `Rotated ${res.pagesRotated} of ${res.totalPages} page(s) into uniform ${targetOrientation} orientation`,
        ]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Orientation normalization failed.');
    } finally {
      setRunning(false);
    }
  };

  // Tool 45 handler
  const handleRunReviewMargin = async () => {
    if (!primaryFile) {
      setError('Load a PDF to add a review notes gutter.');
      return;
    }
    setRunning(true);
    setError(null);
    const start = performance.now();
    try {
      const res = await addReviewNotesMarginToPdf(primaryFile.bytes, {
        side: marginSide,
        marginPoints,
        headingLabel: marginHeading,
        ruledLines: marginRuled,
      });
      await commitPdfResult(
        'Review Notes Margin Expander',
        [primaryFile.bytes],
        res.bytes,
        `${baseName}-notes-margin.pdf`,
        start,
        [
          `Expanded ${res.pageCount} page(s) with a ${res.addedPoints}pt ${marginSide} notes gutter`,
          marginRuled ? 'Ruled annotation lines included' : 'Clean unruled gutter',
        ]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add review notes margin.');
    } finally {
      setRunning(false);
    }
  };

  // Tool 46 handler
  const handleRunMultiSearch = async () => {
    if (files.length === 0) {
      setError('Load one or more PDFs or tap "Load 2 Demo PDFs" first.');
      return;
    }
    if (!searchQuery.trim()) {
      setError('Enter a keyword or phrase to search across documents.');
      return;
    }
    setRunning(true);
    setError(null);
    try {
      const res = await searchAcrossLoadedPdfs(
        files.map((f) => ({ name: f.name, bytes: f.bytes })),
        searchQuery,
        caseSensitive
      );
      setSearchResult(res);
      onNotify(
        'success',
        'Cross-PDF search complete',
        `${res.hits.length} match(es) across ${res.filesScanned} file(s)`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Multi-PDF search failed.');
    } finally {
      setRunning(false);
    }
  };

  // Tool 47 handler
  const handleRunMerklePackager = async () => {
    if (files.length === 0) {
      setError('Load one or more PDFs or tap "Load 2 Demo PDFs" first.');
      return;
    }
    setRunning(true);
    setError(null);
    const start = performance.now();
    try {
      const manifest = await buildSha256MerkleTree(
        files.map((f) => ({ filename: f.name, bytes: f.bytes }))
      );
      setMerkleManifest(manifest);
      const certBytes = await generateMerkleCertificatePdf(merkleBatchTitle, manifest);
      await commitPdfResult(
        'SHA-256 Merkle Tree Certificate',
        files.map((f) => f.bytes),
        certBytes,
        `merkle-certificate-${manifest.merkleRoot.slice(0, 10)}.pdf`,
        start,
        [
          `Merkle Root: ${manifest.merkleRoot}`,
          `${manifest.leaves.length} file leaf digest(s) · ${manifest.levels.length} tree level(s)`,
        ]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Merkle Tree generation failed.');
    } finally {
      setRunning(false);
    }
  };

  // Tool 48 handler
  const handleRunClassifier = async () => {
    if (!primaryFile) {
      setError('Load a PDF or tap "Load Demo Agreement PDF" first.');
      return;
    }
    setRunning(true);
    setError(null);
    const start = performance.now();
    try {
      const extraTags = extraTagsRaw
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const res = await classifyAndTagLoadedPdf(primaryFile.bytes, extraTags, embedTagsInPdf);
      setClassificationResult({
        classification: res.classification,
        pageCount: res.pageCount,
      });

      if (res.taggedBytes) {
        await commitPdfResult(
          'Document Auto-Classifier & Tagger',
          [primaryFile.bytes],
          res.taggedBytes,
          `${baseName}-tagged.pdf`,
          start,
          [
            `Category: ${res.classification.primaryCategory} (${res.classification.confidencePercent}% confidence)`,
            `Embedded tags: ${res.classification.suggestedTags.join(', ')}`,
          ]
        );
      } else {
        onNotify(
          'success',
          'Document classified offline',
          `${res.classification.primaryCategory} (${res.classification.confidencePercent}%)`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Document classification failed.');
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

      {/* TOOL 43: INTERNAL /GOTO NAVIGATION BAR BUILDER */}
      {activeToolId === 'internalLinkBuilder' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/5 p-3.5 text-xs text-slate-300">
            <div className="flex items-center gap-2 font-semibold text-cyan-200">
              <Link2 className="h-4 w-4 text-cyan-400" />
              Interactive Internal /GoTo Navigation Bar Builder
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
              Embeds clickable ISO 32000 <code className="font-mono text-cyan-200">/Subtype /Link</code> + <code className="font-mono text-cyan-200">/S /GoTo</code> footer navigation buttons
              (&lt;&lt; First, &lt; Prev, Next &gt;, Last &gt;&gt;) directly on every page
              so readers can jump effortlessly in any PDF viewer.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
            <label className="flex items-center gap-2 text-xs text-slate-200">
              <input
                type="checkbox"
                checked={includeFirstLast}
                onChange={(e) => setIncludeFirstLast(e.target.checked)}
                className="h-4 w-4 rounded border-slate-700 bg-slate-950 accent-cyan-400"
              />
              Include &lt;&lt; First and Last &gt;&gt; jump buttons alongside Prev / Next
            </label>

            <ActionButton
              variant="primary"
              onClick={() => void handleRunNavBar()}
              disabled={running || !primaryFile}
              icon={<Link2 className="h-4 w-4" />}
            >
              {running ? 'Embedding Links...' : 'Embed Internal Nav Bar'}
            </ActionButton>
          </div>
        </div>
      )}

      {/* TOOL 44: ORIENTATION AUTO-NORMALIZER */}
      {activeToolId === 'orientationNormalizer' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/5 p-3.5 text-xs text-slate-300">
            <div className="flex items-center gap-2 font-semibold text-cyan-200">
              <RotateCw className="h-4 w-4 text-cyan-400" />
              Page Orientation Auto-Normalizer (Portrait / Landscape)
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
              Detects every page&apos;s effective dimensions (accounting for existing <code className="font-mono text-cyan-200">/Rotate</code>
              {' '}angles) and selectively rotates mismatched pages so the entire deck shares one uniform
              orientation.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
            <div className="flex gap-2">
              {(['portrait', 'landscape'] as TargetOrientation[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setTargetOrientation(mode)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium capitalize transition ${
                    targetOrientation === mode
                      ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200'
                      : 'border-slate-700 bg-slate-950 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Force All {mode}
                </button>
              ))}
            </div>

            <ActionButton
              variant="primary"
              onClick={() => void handleRunOrientationNormalizer()}
              disabled={running || !primaryFile}
              icon={<RotateCw className="h-4 w-4" />}
            >
              {running ? 'Normalizing...' : `Normalize to ${targetOrientation}`}
            </ActionButton>
          </div>
        </div>
      )}

      {/* TOOL 45: REVIEW NOTES / CORNELL MARGIN EXPANDER */}
      {activeToolId === 'reviewNotesMarginAdder' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-violet-500/25 bg-violet-500/5 p-3.5 text-xs text-slate-300">
            <div className="flex items-center gap-2 font-semibold text-violet-200">
              <NotebookPen className="h-4 w-4 text-violet-400" />
              Review Notes &amp; Cornell Study Margin Expander
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
              Expands each PDF page&apos;s canvas on the right or bottom to create a clean ruled
              note-taking gutter for tablet stylus review, lecture study, or legal redline notes.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs">
              <span className="font-medium text-slate-300">Margin Position</span>
              <div className="mt-2 flex gap-2">
                {(['right', 'bottom'] as const).map((side) => (
                  <button
                    key={side}
                    type="button"
                    onClick={() => setMarginSide(side)}
                    className={`flex-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium capitalize ${
                      marginSide === side
                        ? 'border-violet-400/60 bg-violet-500/15 text-violet-200'
                        : 'border-slate-700 bg-slate-950 text-slate-400'
                    }`}
                  >
                    {side}
                  </button>
                ))}
              </div>
            </div>

            <label className="block rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs">
              <span className="font-medium text-slate-300">Gutter Size ({marginPoints} pt)</span>
              <input
                type="range"
                min={90}
                max={280}
                step={10}
                value={marginPoints}
                onChange={(e) => setMarginPoints(Number(e.target.value))}
                className="mt-2.5 w-full accent-violet-400"
              />
            </label>

            <label className="block rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs">
              <span className="font-medium text-slate-300">Notes Header Label</span>
              <input
                type="text"
                value={marginHeading}
                onChange={(e) => setMarginHeading(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3">
            <label className="flex items-center gap-2 text-xs text-slate-200">
              <input
                type="checkbox"
                checked={marginRuled}
                onChange={(e) => setMarginRuled(e.target.checked)}
                className="h-4 w-4 rounded border-slate-700 bg-slate-950 accent-violet-500"
              />
              Draw horizontal ruled note lines inside margin gutter
            </label>
            <ActionButton
              variant="primary"
              onClick={() => void handleRunReviewMargin()}
              disabled={running || !primaryFile}
              icon={<NotebookPen className="h-4 w-4" />}
            >
              {running ? 'Expanding Pages...' : 'Add Review Notes Margin'}
            </ActionButton>
          </div>
        </div>
      )}

      {/* TOOL 46: MULTI-PDF CROSS-DOCUMENT SEARCH & CONCORDANCE */}
      {activeToolId === 'multiPdfSearchIndexer' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/5 p-3.5 text-xs text-slate-300">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-cyan-200">
                <FileSearch className="h-4 w-4 text-cyan-400" />
                Multi-PDF Cross-Document Full-Text Search &amp; Concordance
              </div>
              {files.length < 2 && (
                <ActionButton
                  variant="secondary"
                  size="sm"
                  onClick={() => void loadTwoDemoDocs()}
                  disabled={running}
                >
                  Load 2 Demo PDFs
                </ActionButton>
              )}
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
              Indexes every loaded PDF locally ({files.length} file(s) currently loaded), locates
              exact page-level keyword hits with context snippets, and exports a Concordance CSV.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-800 bg-slate-900/60 p-3">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search keyword or phrase across all loaded PDFs..."
              className="min-w-[200px] flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-cyan-400/60 focus:outline-none"
            />
            <label className="flex items-center gap-1.5 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={caseSensitive}
                onChange={(e) => setCaseSensitive(e.target.checked)}
                className="h-4 w-4 rounded border-slate-700 bg-slate-950 accent-cyan-400"
              />
              Match case
            </label>
            <ActionButton
              variant="primary"
              onClick={() => void handleRunMultiSearch()}
              disabled={running || files.length === 0}
              icon={<FileSearch className="h-4 w-4" />}
            >
              {running ? 'Indexing...' : `Search ${files.length} PDF(s)`}
            </ActionButton>
          </div>

          {searchResult && (
            <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                <div className="text-xs font-semibold text-white">
                  {searchResult.hits.length} Hit(s) across {searchResult.filesScanned} file(s) (
                  {searchResult.pagesScanned} pages)
                </div>
                <ActionButton
                  variant="secondary"
                  size="sm"
                  icon={<Download className="h-3.5 w-3.5" />}
                  onClick={() =>
                    triggerFileDownload(
                      new TextEncoder().encode(searchResult.csv),
                      `pocketpdf-concordance-${Date.now()}.csv`,
                      'text/csv;charset=utf-8'
                    )
                  }
                >
                  Export Concordance CSV
                </ActionButton>
              </div>

              {searchResult.hits.length > 0 ? (
                <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                  {searchResult.hits.map((h, i) => (
                    <div
                      key={`${h.filename}-${h.pageNumber}-${i}`}
                      className="rounded-lg border border-slate-800 bg-slate-900/50 p-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between text-[11px] text-cyan-300">
                        <span className="font-semibold">{h.filename}</span>
                        <span className="font-mono">Page {h.pageNumber}</span>
                      </div>
                      <p className="mt-1 text-slate-300">{h.snippet}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400">
                  No matches found for &ldquo;{searchQuery}&rdquo; in loaded PDFs.
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* TOOL 47: SHA-256 MERKLE TREE MANIFEST & CERTIFICATE PACKAGER */}
      {activeToolId === 'merkleAuditPackager' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3.5 text-xs text-slate-300">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-emerald-200">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                Cryptographic SHA-256 Merkle Tree Manifest &amp; Certificate
              </div>
              {files.length < 2 && (
                <ActionButton
                  variant="secondary"
                  size="sm"
                  onClick={() => void loadTwoDemoDocs()}
                  disabled={running}
                >
                  Load 2 Demo PDFs
                </ActionButton>
              )}
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
              Computes individual WebCrypto SHA-256 hashes for every loaded file, builds a binary
              Merkle Root hash for tamper-evident chain-of-custody, and generates both a signed
              Certificate PDF and <code className="font-mono text-emerald-200">merkle-proof.json</code>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3">
            <input
              type="text"
              value={merkleBatchTitle}
              onChange={(e) => setMerkleBatchTitle(e.target.value)}
              placeholder="Audit batch title..."
              className="min-w-[200px] flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
            />
            <ActionButton
              variant="primary"
              onClick={() => void handleRunMerklePackager()}
              disabled={running || files.length === 0}
              icon={<ShieldCheck className="h-4 w-4" />}
            >
              {running ? 'Hashing Batch...' : `Build Merkle Proof (${files.length} files)`}
            </ActionButton>
          </div>

          {merkleManifest && (
            <div className="space-y-3 rounded-xl border border-emerald-500/30 bg-slate-950/80 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                  SHA-256 Merkle Root
                </span>
                <ActionButton
                  variant="secondary"
                  size="sm"
                  icon={<Download className="h-3.5 w-3.5" />}
                  onClick={() =>
                    triggerFileDownload(
                      new TextEncoder().encode(JSON.stringify(merkleManifest, null, 2)),
                      `merkle-proof-${merkleManifest.merkleRoot.slice(0, 10)}.json`,
                      'application/json'
                    )
                  }
                >
                  Download merkle-proof.json
                </ActionButton>
              </div>
              <div className="break-all rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 font-mono text-xs text-cyan-200">
                {merkleManifest.merkleRoot}
              </div>
              <div className="space-y-1.5 text-[11px]">
                {merkleManifest.leaves.map((leaf) => (
                  <div
                    key={leaf.index}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-slate-900/40 px-2.5 py-1.5"
                  >
                    <span className="font-medium text-slate-200">
                      #{leaf.index + 1} {leaf.filename}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">
                      {leaf.sha256.slice(0, 28)}...
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TOOL 48: OFFLINE DOCUMENT AUTO-CLASSIFIER & METADATA TAGGER */}
      {activeToolId === 'docRulesTaggerEngine' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-violet-500/25 bg-violet-500/5 p-3.5 text-xs text-slate-300">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-violet-200">
                <ClipboardCheck className="h-4 w-4 text-violet-400" />
                Offline Document Auto-Classifier &amp; PDF Metadata Tagger
              </div>
              {!primaryFile && (
                <ActionButton
                  variant="secondary"
                  size="sm"
                  onClick={() => void loadDemoContract()}
                  disabled={running}
                >
                  Load Demo Agreement PDF
                </ActionButton>
              )}
            </div>
            <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
              Classifies invoices, legal contracts, resumes, KYC/IDs, academic papers, and technical
              specs deterministically offline and embeds structured <code className="font-mono text-violet-200">/Subject</code>, <code className="font-mono text-violet-200">/Keywords</code>, and{' '}
              <code className="font-mono text-violet-200">/PocketPDF_Classification</code> metadata directly into the PDF.
            </p>
          </div>

          <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
            <label className="block text-xs">
              <span className="font-medium text-slate-300">
                Additional Custom Tags (comma-separated)
              </span>
              <input
                type="text"
                value={extraTagsRaw}
                onChange={(e) => setExtraTagsRaw(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-xs text-slate-200">
                <input
                  type="checkbox"
                  checked={embedTagsInPdf}
                  onChange={(e) => setEmbedTagsInPdf(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-700 bg-slate-950 accent-violet-500"
                />
                Write detected category &amp; tags into PDF <code className="font-mono text-violet-200">/Subject</code> &amp; <code className="font-mono text-violet-200">/Keywords</code>
              </label>

              <ActionButton
                variant="primary"
                onClick={() => void handleRunClassifier()}
                disabled={running || !primaryFile}
                icon={<ClipboardCheck className="h-4 w-4" />}
              >
                {running ? 'Classifying...' : 'Classify & Tag PDF'}
              </ActionButton>
            </div>
          </div>

          {classificationResult && (
            <div className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/70 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">
                    Detected Document Class
                  </div>
                  <div className="text-base font-bold text-white">
                    {classificationResult.classification.primaryCategory}
                  </div>
                </div>
                <div className="rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-1 font-mono text-sm font-bold text-emerald-300">
                  {classificationResult.classification.confidencePercent}% Confidence
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {classificationResult.classification.suggestedTags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-md border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 text-[11px] font-medium text-violet-200"
                  >
                    #{tag}
                  </span>
                ))}
              </div>

              {classificationResult.classification.matchedSignals.length > 0 && (
                <div className="text-[11px] text-slate-400">
                  Matched deterministic signals:{' '}
                  <span className="font-mono text-cyan-300">
                    {classificationResult.classification.matchedSignals.join(', ')}
                  </span>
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
          onChainIntoNextTool={() => void onChainOutput(output.bytes, output.filename)}
          extraNotes={output.notes}
        />
      )}
    </div>
  );
};
