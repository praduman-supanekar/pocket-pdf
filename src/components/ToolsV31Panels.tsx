import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bookmark,
  Copy,
  Download,
  ExternalLink,
  FilePlus2,
  FileText,
  Layers,
  MessageSquarePlus,
  Plus,
  RefreshCw,
  RotateCw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  createDemoPiiInvoicePdf,
  renderPdfThumbnails,
  renderVisualPdfPageDiff,
  type RenderedPageThumbnail,
  type VisualPageDiffResult,
} from '../core/browserPdfOps';
import { inspectPdf, type PageSizePreset } from '../core/pdfEngine';
import {
  addPdfAnnotation,
  applyVisualPagePlan,
  convertMarkdownToPdf,
  inspectPdfAnnotations,
  inspectPdfBookmarks,
  setPdfBookmarks,
  stripPdfAnnotations,
  type PdfAnnotationsReport,
  type PdfBookmarkEntry,
  type VisualPagePlanItem,
} from '../core/pdfEngineV31';
import { createPrivacyReceipt, formatBytes, type PrivacyReceipt } from '../core/privacyProof';
import type { LoadedPdfFile, SessionReceiptEntry, ToastTone } from '../types/session';
import { triggerFileDownload, triggerPdfDownload } from '../utils/download';
import { PrivacyReceiptPanel } from './PrivacyReceiptPanel';
import type { ToolId } from './toolRegistry';
import { ActionButton } from './ui/ActionButton';
import { StatusBadge } from './ui/StatusBadge';

export const V31_TOOL_IDS: ToolId[] = [
  'visualOrganizer',
  'bookmarksEditor',
  'annotationsLab',
  'markdownToPdf',
  'visualDiff',
];

interface ToolsV31PanelsProps {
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

interface PdfResultBundle {
  bytes: Uint8Array;
  filename: string;
  receipt: PrivacyReceipt;
  extraNotes?: string[];
}

interface OrganizerCardItem {
  uid: string;
  sourceIndex: number; // -1 for blank page
  rotationDelta: 0 | 90 | 180 | 270;
}

const MD_TEMPLATES: Record<'spec' | 'resume' | 'notes', { title: string; body: string }> = {
  spec: {
    title: 'PocketPDF Zero-Upload Architecture Brief',
    body: `# PocketPDF Zero-Upload Architecture Brief

## 1. Executive Summary
PocketPDF processes every document strictly inside local browser RAM or Termux ARM64 without transmitting bytes to external servers.

> Privacy Guarantee: Zero cloud uploads, zero telemetry pixels, and SHA-256 verification receipts on every pass.

## 2. Core Capabilities
- Visual Page Organizer with live thumbnail reordering and rotation
- Real AES-256 encryption and structural linearization via bundled QPDF WASM
- Deterministic Indian PII detection using Verhoeff and Luhn checksums
- Portable JSON batch pipelines shared between Browser PWA and Termux CLI

## 3. Sample CLI Command
\`\`\`
node cli.mjs deep-scrub contract.pdf clean-contract.pdf
node cli.mjs encrypt clean-contract.pdf "VaultPass2026" sealed.pdf
\`\`\`

---

## 4. Verification Checklist
1. Confirm Service Worker caches all offline assets and WASM binaries.
2. Verify SHA-256 input/output digests match the session ledger.
3. Run Vault Panic Wipe after handling sensitive KYC documents.`,
  },
  resume: {
    title: 'Aarav Sharma - Systems Engineer Resume',
    body: `# Aarav Sharma
Systems & Privacy Software Engineer | Bengaluru, India | aarav.sharma@example.com

## Experience
### Senior Frontend Systems Engineer - LocalFirst Labs (2023 - Present)
- Architected an offline-first document engine processing 100% of PDF mutations inside client memory.
- Reduced median bundle size by 42% using dynamic WASM chunk loading and tree-shaken ES modules.
- Built deterministic unit test suites achieving 100% pass rates across Node 22 CI and Termux ARM64.

### Software Engineer - FinTech Core (2020 - 2023)
- Implemented automated PDF invoice auditing and Verhoeff/Luhn compliance validators.
- Standardized multi-page financial statements onto A4 print pipelines with zero third-party cloud APIs.

## Education
- B.Tech in Computer Science & Engineering

## Technical Skills
- Languages: TypeScript, JavaScript, Rust, Bash
- Platforms: React 19, Vite, WebAssembly, Progressive Web Apps, Linux / Termux`,
  },
  notes: {
    title: 'Security & Release Sign-Off Notes',
    body: `# Security & Release Sign-Off Notes

## Agenda
1. Review offline Airplane Mode compatibility on Android Chrome PWA.
2. Audit PDF metadata scrubbing and XMP XML removal results.
3. Confirm Visual Diff catches single-digit invoice alterations.

## Key Decisions
- All WASM and PDF.js workers must resolve locally via relative base paths.
- Keep zero external CDN calls so air-gapped workflows remain functional.

> Action Item: Export the Legal Bates Audit Pack recipe JSON for Termux automation.`,
  },
};

export const ToolsV31Panels: React.FC<ToolsV31PanelsProps> = ({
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
  const [pdfResult, setPdfResult] = useState<PdfResultBundle | null>(null);

  // 1. Visual Page Organizer state
  const [thumbs, setThumbs] = useState<RenderedPageThumbnail[]>([]);
  const [thumbsLoading, setThumbsLoading] = useState(false);
  const [thumbsTruncated, setThumbsTruncated] = useState(false);
  const [planItems, setPlanItems] = useState<OrganizerCardItem[]>([]);

  // 2. Bookmarks Editor state
  const [bookmarks, setBookmarks] = useState<PdfBookmarkEntry[]>([]);
  const [bookmarksLoading, setBookmarksLoading] = useState(false);
  const [newBmTitle, setNewBmTitle] = useState('');
  const [newBmPage, setNewBmPage] = useState(1);

  // 3. Annotations & Links Lab state
  const [annotReport, setAnnotReport] = useState<PdfAnnotationsReport | null>(null);
  const [annotLoading, setAnnotLoading] = useState(false);
  const [stripComments, setStripComments] = useState(true);
  const [stripLinks, setStripLinks] = useState(true);
  const [preserveWidgets, setPreserveWidgets] = useState(true);
  const [notePage, setNotePage] = useState(1);
  const [noteAuthor, setNoteAuthor] = useState('Reviewer');
  const [noteText, setNoteText] = useState('Verified offline via PocketPDF.');
  const [noteUri, setNoteUri] = useState('');

  // 4. Markdown -> PDF Studio state
  const [mdTitle, setMdTitle] = useState(MD_TEMPLATES.spec.title);
  const [mdText, setMdText] = useState(MD_TEMPLATES.spec.body);
  const [mdSize, setMdSize] = useState<PageSizePreset>('A4');
  const [mdTheme, setMdTheme] = useState<'clean-light' | 'executive-slate'>('clean-light');
  const [mdPageNums, setMdPageNums] = useState(true);
  const [mdBookmarks, setMdBookmarks] = useState(true);

  // 5. Visual Pixel Diff state
  const [diffPage, setDiffPage] = useState(1);
  const [diffResult, setDiffResult] = useState<VisualPageDiffResult | null>(null);
  const [diffViewMode, setDiffViewMode] = useState<'heatmap' | 'side-by-side'>('heatmap');

  const baseName = primaryFile ? primaryFile.name.replace(/\.pdf$/i, '') : 'pocketpdf-document';
  const totalPages = primaryFile?.inspection.pageCount ?? 0;

  // Reset transient results on tool/file switch
  useEffect(() => {
    setError(null);
    setPdfResult(null);
    setDiffResult(null);
    setDiffPage(1);
  }, [activeToolId, primaryFile?.id]);

  // Auto-render thumbnails when Visual Organizer is active
  useEffect(() => {
    if (activeToolId !== 'visualOrganizer' || !primaryFile || primaryFile.isEncrypted) {
      return;
    }
    let cancelled = false;
    setThumbsLoading(true);
    setError(null);
    renderPdfThumbnails(primaryFile.bytes, 220, 48)
      .then((res) => {
        if (cancelled) return;
        setThumbs(res.thumbnails);
        setThumbsTruncated(res.truncated);
        setPlanItems(
          Array.from({ length: res.totalPages }, (_, i) => ({
            uid: `orig-${i}-${Date.now()}`,
            sourceIndex: i,
            rotationDelta: 0,
          }))
        );
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to render page thumbnails.');
        }
      })
      .finally(() => {
        if (!cancelled) setThumbsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeToolId, primaryFile]);

  // Auto-inspect bookmarks when Bookmarks Editor is active
  useEffect(() => {
    if (activeToolId !== 'bookmarksEditor' || !primaryFile || primaryFile.isEncrypted) {
      return;
    }
    let cancelled = false;
    setBookmarksLoading(true);
    inspectPdfBookmarks(primaryFile.bytes)
      .then((list) => {
        if (!cancelled) setBookmarks(list);
      })
      .catch(() => {
        if (!cancelled) setBookmarks([]);
      })
      .finally(() => {
        if (!cancelled) setBookmarksLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeToolId, primaryFile]);

  // Auto-inspect annotations when Annotations Lab is active
  useEffect(() => {
    if (activeToolId !== 'annotationsLab' || !primaryFile || primaryFile.isEncrypted) {
      return;
    }
    let cancelled = false;
    setAnnotLoading(true);
    inspectPdfAnnotations(primaryFile.bytes)
      .then((rep) => {
        if (!cancelled) setAnnotReport(rep);
      })
      .catch(() => {
        if (!cancelled) setAnnotReport(null);
      })
      .finally(() => {
        if (!cancelled) setAnnotLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeToolId, primaryFile]);

  const thumbBySourceIndex = useMemo(() => {
    const map = new Map<number, RenderedPageThumbnail>();
    for (const t of thumbs) map.set(t.pageIndex, t);
    return map;
  }, [thumbs]);

  const mdStats = useMemo(() => {
    const words = mdText.trim() ? mdText.trim().split(/\s+/).length : 0;
    const headings = (mdText.match(/^#{1,3}\s+/gm) ?? []).length;
    return { words, headings };
  }, [mdText]);

  const recordPdfSuccess = async (params: {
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
      id: `v31-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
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

  // --- Handlers: Visual Page Organizer ---
  const movePlanCard = (idx: number, dir: -1 | 1) => {
    setPlanItems((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const rotatePlanCard = (idx: number) => {
    setPlanItems((prev) =>
      prev.map((item, i) =>
        i === idx
          ? {
              ...item,
              rotationDelta: (((item.rotationDelta + 90) % 360) as 0 | 90 | 180 | 270),
            }
          : item
      )
    );
  };

  const duplicatePlanCard = (idx: number) => {
    setPlanItems((prev) => {
      const target = prev[idx];
      if (!target) return prev;
      const clone: OrganizerCardItem = {
        ...target,
        uid: `dup-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      };
      const copy = [...prev];
      copy.splice(idx + 1, 0, clone);
      return copy;
    });
  };

  const removePlanCard = (idx: number) => {
    setPlanItems((prev) => {
      if (prev.length <= 1) {
        onNotify('error', 'Minimum 1 Page', 'At least one page must remain in the document.');
        return prev;
      }
      return prev.filter((_, i) => i !== idx);
    });
  };

  const addBlankPage = () => {
    setPlanItems((prev) => [
      ...prev,
      {
        uid: `blank-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        sourceIndex: -1,
        rotationDelta: 0,
      },
    ]);
  };

  const resetOrganizerPlan = () => {
    if (!primaryFile) return;
    setPlanItems(
      Array.from({ length: primaryFile.inspection.pageCount }, (_, i) => ({
        uid: `reset-${i}-${Date.now()}`,
        sourceIndex: i,
        rotationDelta: 0,
      }))
    );
  };

  const handleApplyVisualPlan = async () => {
    if (!primaryFile) return;
    setBusy(true);
    setError(null);
    const t0 = performance.now();
    try {
      const plan: VisualPagePlanItem[] = planItems.map((p) => ({
        sourceIndex: p.sourceIndex,
        rotationDelta: p.rotationDelta,
      }));
      const res = await applyVisualPagePlan(primaryFile.bytes, plan);
      await recordPdfSuccess({
        operation: 'Visual Page Organizer',
        inputBuffers: [primaryFile.bytes],
        outputBytes: res.bytes,
        filename: `${baseName}-organized.pdf`,
        durationMs: performance.now() - t0,
        inputPageCount: primaryFile.inspection.pageCount,
        extraNotes: [
          `Built ${res.outputPageCount} page(s) in one atomic pass (${res.rotatedPagesCount} rotated, ${res.blankPagesAdded} blank inserted).`,
        ],
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to apply page plan.';
      setError(msg);
      onNotify('error', 'Organizer Failed', msg);
    } finally {
      setBusy(false);
    }
  };

  // --- Handlers: Bookmarks & Outlines ---
  const handleAddBookmark = () => {
    const title = newBmTitle.trim();
    if (!title) {
      setError('Enter a bookmark title before adding.');
      return;
    }
    setError(null);
    const clampedPage = Math.min(Math.max(1, Math.floor(newBmPage || 1)), Math.max(1, totalPages));
    setBookmarks((prev) => [...prev, { title, pageNumber: clampedPage }]);
    setNewBmTitle('');
    setNewBmPage(Math.min(clampedPage + 1, Math.max(1, totalPages)));
  };

  const handleAutoPopulateBookmarks = () => {
    if (!primaryFile) return;
    const count = Math.min(primaryFile.inspection.pageCount, 30);
    setBookmarks(
      Array.from({ length: count }, (_, i) => ({
        title: i === 0 ? 'Cover / Section 1' : `Section ${i + 1} (Page ${i + 1})`,
        pageNumber: i + 1,
      }))
    );
    setError(null);
  };

  const handleSaveBookmarks = async () => {
    if (!primaryFile) return;
    setBusy(true);
    setError(null);
    const t0 = performance.now();
    try {
      const res = await setPdfBookmarks(primaryFile.bytes, bookmarks);
      await recordPdfSuccess({
        operation: 'PDF Bookmarks & Outlines',
        inputBuffers: [primaryFile.bytes],
        outputBytes: res.bytes,
        filename: `${baseName}-bookmarked.pdf`,
        durationMs: performance.now() - t0,
        inputPageCount: primaryFile.inspection.pageCount,
        extraNotes: [
          res.bookmarkCount > 0
            ? `Embedded ${res.bookmarkCount} ISO 32000 /Outlines bookmark(s) with PageMode /UseOutlines.`
            : 'Cleared all existing /Outlines bookmarks from catalog.',
        ],
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to write bookmarks.';
      setError(msg);
      onNotify('error', 'Bookmarks Failed', msg);
    } finally {
      setBusy(false);
    }
  };

  // --- Handlers: Annotations & Links Lab ---
  const handleAddAnnotation = async () => {
    if (!primaryFile) return;
    if (!noteUri.trim() && !noteText.trim()) {
      setError('Provide note text or an external URI to add.');
      return;
    }
    setBusy(true);
    setError(null);
    const t0 = performance.now();
    try {
      const outBytes = await addPdfAnnotation(primaryFile.bytes, {
        pageNumber: notePage,
        title: noteAuthor || 'Reviewer',
        contents: noteText,
        uri: noteUri.trim() || undefined,
      });
      const updatedReport = await inspectPdfAnnotations(outBytes);
      setAnnotReport(updatedReport);
      await recordPdfSuccess({
        operation: noteUri.trim() ? 'Add Hyperlink Annotation' : 'Add Sticky Note Annotation',
        inputBuffers: [primaryFile.bytes],
        outputBytes: outBytes,
        filename: `${baseName}-annotated.pdf`,
        durationMs: performance.now() - t0,
        inputPageCount: primaryFile.inspection.pageCount,
        extraNotes: [
          `Added ${noteUri.trim() ? `external link (${noteUri.trim()})` : `sticky note by ${noteAuthor || 'Reviewer'}`} onto page ${notePage}.`,
        ],
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to add annotation.';
      setError(msg);
      onNotify('error', 'Annotation Failed', msg);
    } finally {
      setBusy(false);
    }
  };

  const handleStripAnnotations = async () => {
    if (!primaryFile) return;
    setBusy(true);
    setError(null);
    const t0 = performance.now();
    try {
      const res = await stripPdfAnnotations(primaryFile.bytes, {
        stripCommentsAndMarkup: stripComments,
        stripExternalLinks: stripLinks,
        preserveFormWidgets: preserveWidgets,
      });
      const updatedReport = await inspectPdfAnnotations(res.bytes);
      setAnnotReport(updatedReport);
      await recordPdfSuccess({
        operation: 'Strip Annotations & Links',
        inputBuffers: [primaryFile.bytes],
        outputBytes: res.bytes,
        filename: `${baseName}-clean-annots.pdf`,
        durationMs: performance.now() - t0,
        inputPageCount: primaryFile.inspection.pageCount,
        extraNotes: [
          `Removed ${res.removedCount} annotation(s); ${res.remainingCount} preserved.`,
        ],
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to strip annotations.';
      setError(msg);
      onNotify('error', 'Strip Failed', msg);
    } finally {
      setBusy(false);
    }
  };

  // --- Handlers: Markdown -> Styled PDF ---
  const handleBuildMarkdownPdf = async () => {
    setBusy(true);
    setError(null);
    const t0 = performance.now();
    try {
      const res = await convertMarkdownToPdf(mdText, {
        title: mdTitle,
        pageSize: mdSize,
        theme: mdTheme,
        includePageNumbers: mdPageNums,
        includeBookmarks: mdBookmarks,
      });
      const slug =
        mdTitle
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || 'markdown-document';
      const srcBytes = new TextEncoder().encode(mdText);
      await recordPdfSuccess({
        operation: 'Markdown → Styled PDF',
        inputBuffers: [srcBytes],
        outputBytes: res.bytes,
        filename: `${slug}.pdf`,
        durationMs: performance.now() - t0,
        inputPageCount: 1,
        extraNotes: [
          `Generated ${res.pageCount} vector ${mdSize} page(s) (${mdTheme === 'executive-slate' ? 'Executive Slate' : 'Clean Light'}) with ${res.headingsIndexed} outline bookmark(s).`,
        ],
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to generate PDF from Markdown.';
      setError(msg);
      onNotify('error', 'Markdown PDF Failed', msg);
    } finally {
      setBusy(false);
    }
  };

  // --- Handlers: Side-by-Side Visual Pixel Diff ---
  const handleLoadVisualDiffDemos = async () => {
    setBusy(true);
    setError(null);
    try {
      const [v1, v2] = await Promise.all([
        createDemoPiiInvoicePdf('v1'),
        createDemoPiiInvoicePdf('v2'),
      ]);
      await onLoadCustomDemoPdfs([
        { name: 'Demo-Invoice-V1.pdf', bytes: v1, isDemo: true },
        { name: 'Demo-Invoice-V2-Revised.pdf', bytes: v2, isDemo: true },
      ]);
      onNotify('success', 'Demo Pair Loaded', 'Loaded V1 and V2 Revised Invoices for Visual Diff.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate demo PDFs.');
    } finally {
      setBusy(false);
    }
  };

  const handleRunVisualDiff = async (targetPage = diffPage) => {
    if (files.length < 2) {
      setError('Load 2 PDF documents in the Active File Deck (or load Demo V1 & V2 Invoices).');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await renderVisualPdfPageDiff(files[0].bytes, files[1].bytes, targetPage, 1.25);
      setDiffResult(res);
      setDiffPage(res.pageNumber);
      onNotify(
        'info',
        `Visual Diff Ready (Page ${res.pageNumber})`,
        `${res.changedPixels.toLocaleString()} pixel(s) changed (${res.diffPercent}%).`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Visual diff failed.';
      setError(msg);
      onNotify('error', 'Visual Diff Error', msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/45 bg-rose-950/35 px-4 py-3 text-sm text-rose-200 flex items-start gap-2.5"
        >
          <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* =================================================================== */}
      {/* 1. VISUAL PAGE ORGANIZER                                            */}
      {/* =================================================================== */}
      {activeToolId === 'visualOrganizer' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#050816]/80 px-4 py-3">
            <div className="text-xs text-slate-300 font-mono tabular-nums">
              {planItems.length} planned page{planItems.length === 1 ? '' : 's'} · Source:{' '}
              {totalPages}p
              {thumbsTruncated ? ' (previews capped at first 48 pages)' : ''}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <ActionButton
                variant="secondary"
                size="sm"
                icon={<FilePlus2 className="w-4 h-4 text-[#00E5FF]" />}
                onClick={addBlankPage}
              >
                Insert Blank Page
              </ActionButton>
              <ActionButton
                variant="secondary"
                size="sm"
                icon={<RefreshCw className="w-4 h-4 text-slate-300" />}
                onClick={resetOrganizerPlan}
              >
                Reset Order
              </ActionButton>
            </div>
          </div>

          {thumbsLoading ? (
            <div className="rounded-xl border border-slate-800 bg-[#050816]/70 p-6 text-center text-sm text-slate-400">
              Rendering local page thumbnails via offline PDF.js...
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {planItems.map((item, idx) => {
                const thumb =
                  item.sourceIndex >= 0 ? thumbBySourceIndex.get(item.sourceIndex) : undefined;
                return (
                  <div
                    key={item.uid}
                    className="rounded-xl border border-slate-800 bg-[#050816]/90 p-2.5 flex flex-col justify-between gap-2.5"
                  >
                    <div className="flex items-center justify-between gap-1 text-xs font-mono tabular-nums">
                      <span className="font-semibold text-[#00E5FF]">#{idx + 1}</span>
                      <span className="text-slate-400 truncate">
                        {item.sourceIndex === -1
                          ? 'Blank'
                          : `Src P${item.sourceIndex + 1}${
                              item.rotationDelta ? ` · +${item.rotationDelta}°` : ''
                            }`}
                      </span>
                    </div>

                    <div className="aspect-[3/4] rounded-lg bg-slate-950 border border-slate-800/80 overflow-hidden flex items-center justify-center p-1.5">
                      {item.sourceIndex === -1 ? (
                        <div className="text-center text-xs text-slate-500">
                          <FilePlus2 className="w-6 h-6 mx-auto mb-1 text-slate-600" />
                          Blank Page
                        </div>
                      ) : thumb ? (
                        <img
                          src={thumb.dataUrl}
                          alt={`Page ${item.sourceIndex + 1} thumbnail`}
                          className="max-h-full max-w-full object-contain rounded transition-transform duration-150"
                          style={{ transform: `rotate(${item.rotationDelta}deg)` }}
                        />
                      ) : (
                        <span className="text-xs font-mono text-slate-500">
                          Page {item.sourceIndex + 1}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-5 gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => movePlanCard(idx, -1)}
                        aria-label={`Move page slot ${idx + 1} left`}
                        title="Move left"
                        className="min-h-[40px] flex items-center justify-center rounded-lg border border-slate-800 bg-[#0b1229] text-slate-300 hover:text-[#00E5FF] disabled:opacity-30"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === planItems.length - 1}
                        onClick={() => movePlanCard(idx, 1)}
                        aria-label={`Move page slot ${idx + 1} right`}
                        title="Move right"
                        className="min-h-[40px] flex items-center justify-center rounded-lg border border-slate-800 bg-[#0b1229] text-slate-300 hover:text-[#00E5FF] disabled:opacity-30"
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={item.sourceIndex === -1}
                        onClick={() => rotatePlanCard(idx)}
                        aria-label={`Rotate page slot ${idx + 1} by 90 degrees`}
                        title="Rotate +90°"
                        className="min-h-[40px] flex items-center justify-center rounded-lg border border-slate-800 bg-[#0b1229] text-slate-300 hover:text-[#00E5FF] disabled:opacity-30"
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => duplicatePlanCard(idx)}
                        aria-label={`Duplicate page slot ${idx + 1}`}
                        title="Duplicate"
                        className="min-h-[40px] flex items-center justify-center rounded-lg border border-slate-800 bg-[#0b1229] text-slate-300 hover:text-emerald-400"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removePlanCard(idx)}
                        aria-label={`Remove page slot ${idx + 1}`}
                        title="Remove"
                        className="min-h-[40px] flex items-center justify-center rounded-lg border border-slate-800 bg-[#0b1229] text-slate-400 hover:text-rose-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="pt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80">
            <span className="text-xs text-slate-400">
              Atomic single-pass rebuild · Preserves vector sharpness
            </span>
            <ActionButton
              variant="primary"
              size="lg"
              loading={busy}
              loadingLabel="Building Organized PDF..."
              icon={<Layers className="w-4 h-4" />}
              onClick={handleApplyVisualPlan}
              disabled={planItems.length === 0 || !primaryFile}
            >
              Build Organized PDF ({planItems.length}p)
            </ActionButton>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* 2. ISO 32000 BOOKMARKS & OUTLINES EDITOR                            */}
      {/* =================================================================== */}
      {activeToolId === 'bookmarksEditor' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end rounded-xl border border-slate-800 bg-[#050816]/80 p-4">
            <div className="sm:col-span-7">
              <label htmlFor="bm-title" className="block text-xs font-medium text-slate-300 mb-1.5">
                Bookmark / Chapter Title
              </label>
              <input
                id="bm-title"
                type="text"
                value={newBmTitle}
                onChange={(e) => setNewBmTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddBookmark();
                  }
                }}
                placeholder="e.g. Chapter 1: Executive Summary"
                className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#0b1229] px-3.5 text-sm text-slate-100 focus:border-[#00E5FF] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="bm-page" className="block text-xs font-medium text-slate-300 mb-1.5">
                Target Page
              </label>
              <input
                id="bm-page"
                type="number"
                min={1}
                max={Math.max(1, totalPages)}
                value={newBmPage}
                onChange={(e) => setNewBmPage(Number(e.target.value) || 1)}
                className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#0b1229] px-3 text-sm font-mono tabular-nums text-slate-100 focus:border-[#00E5FF] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-3">
              <ActionButton
                variant="secondary"
                size="md"
                className="w-full"
                icon={<Plus className="w-4 h-4 text-[#00E5FF]" />}
                onClick={handleAddBookmark}
              >
                Add Entry
              </ActionButton>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-mono tabular-nums text-slate-400">
              {bookmarksLoading
                ? 'Inspecting existing /Outlines...'
                : `${bookmarks.length} bookmark${bookmarks.length === 1 ? '' : 's'} queued`}
            </span>
            <div className="flex flex-wrap gap-2">
              <ActionButton
                variant="secondary"
                size="sm"
                icon={<Sparkles className="w-3.5 h-3.5 text-[#00E5FF]" />}
                onClick={handleAutoPopulateBookmarks}
              >
                Auto-Populate Per Page
              </ActionButton>
              {bookmarks.length > 0 && (
                <button
                  type="button"
                  onClick={() => setBookmarks([])}
                  className="min-h-[40px] px-3 rounded-xl border border-slate-800 text-xs text-slate-400 hover:text-rose-400"
                >
                  Clear All
                </button>
              )}
            </div>
          </div>

          {bookmarks.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 p-5 text-center text-sm text-slate-400">
              No bookmarks found in this PDF. Add chapters above or tap &ldquo;Auto-Populate Per
              Page&rdquo;.
            </div>
          ) : (
            <ol className="divide-y divide-slate-800/80 rounded-xl border border-slate-800 bg-[#050816]/80">
              {bookmarks.map((bm, idx) => (
                <li
                  key={`${bm.title}-${idx}`}
                  className="px-3.5 py-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <span className="font-mono text-xs text-[#00E5FF] tabular-nums">
                      {String(idx + 1).padStart(2, '0')}.
                    </span>
                    <input
                      type="text"
                      aria-label={`Bookmark ${idx + 1} title`}
                      value={bm.title}
                      onChange={(e) =>
                        setBookmarks((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, title: e.target.value } : item
                          )
                        )
                      }
                      className="min-h-[40px] flex-1 min-w-[140px] rounded-lg border border-slate-800 bg-[#0b1229] px-2.5 text-sm text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                    />
                    <span className="text-xs font-mono tabular-nums text-slate-400 shrink-0">
                      Page {bm.pageNumber}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() =>
                        setBookmarks((prev) => {
                          const c = [...prev];
                          [c[idx - 1], c[idx]] = [c[idx], c[idx - 1]];
                          return c;
                        })
                      }
                      aria-label={`Move bookmark ${idx + 1} up`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-100 disabled:opacity-30"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === bookmarks.length - 1}
                      onClick={() =>
                        setBookmarks((prev) => {
                          const c = [...prev];
                          [c[idx + 1], c[idx]] = [c[idx], c[idx + 1]];
                          return c;
                        })
                      }
                      aria-label={`Move bookmark ${idx + 1} down`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-100 disabled:opacity-30"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setBookmarks((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label={`Remove bookmark ${idx + 1}`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-400"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ol>
          )}

          <div className="pt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80">
            <span className="text-xs text-slate-400">
              Writes ISO 32000 <span className="font-mono">/Outlines</span> recognized by Chrome,
              Acrobat &amp; Android readers
            </span>
            <ActionButton
              variant="primary"
              size="lg"
              loading={busy}
              loadingLabel="Writing Outlines..."
              icon={<Bookmark className="w-4 h-4" />}
              onClick={handleSaveBookmarks}
              disabled={!primaryFile}
            >
              Save PDF Bookmarks
            </ActionButton>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* 3. ANNOTATIONS, COMMENTS & HYPERLINK LAB                            */}
      {/* =================================================================== */}
      {activeToolId === 'annotationsLab' && (
        <div className="space-y-5">
          {/* Live Audit Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl border border-slate-800 bg-[#050816]/80 p-3.5">
              <p className="text-xs text-slate-400">Total Annotations</p>
              <p className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-100">
                {annotLoading ? '…' : (annotReport?.totalAnnotations ?? 0)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#050816]/80 p-3.5">
              <p className="text-xs text-slate-400">Comments &amp; Markups</p>
              <p className="mt-1 text-xl font-bold font-mono tabular-nums text-[#00E5FF]">
                {annotLoading ? '…' : (annotReport?.commentMarkupCount ?? 0)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#050816]/80 p-3.5">
              <p className="text-xs text-slate-400">External URL Links</p>
              <p className="mt-1 text-xl font-bold font-mono tabular-nums text-amber-300">
                {annotLoading ? '…' : (annotReport?.externalLinksCount ?? 0)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-[#050816]/80 p-3.5">
              <p className="text-xs text-slate-400">Form Widgets</p>
              <p className="mt-1 text-xl font-bold font-mono tabular-nums text-emerald-400">
                {annotLoading ? '…' : (annotReport?.widgetCount ?? 0)}
              </p>
            </div>
          </div>

          {annotReport && annotReport.items.length > 0 && (
            <div className="rounded-xl border border-slate-800 bg-[#050816]/80 divide-y divide-slate-800/80 max-h-56 overflow-y-auto">
              {annotReport.items.map((item, idx) => (
                <div
                  key={`${item.pageNumber}-${item.subtype}-${idx}`}
                  className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono text-[#00E5FF] shrink-0">P{item.pageNumber}</span>
                    <span className="font-semibold text-slate-200">{item.subtype}</span>
                    {item.author && <span className="text-slate-400">by {item.author}</span>}
                    {item.contents && (
                      <span className="text-slate-300 truncate max-w-xs">
                        &ldquo;{item.contents}&rdquo;
                      </span>
                    )}
                    {item.uri && (
                      <span className="inline-flex items-center gap-1 font-mono text-amber-300 truncate max-w-xs">
                        <ExternalLink className="w-3 h-3 shrink-0" />
                        {item.uri}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Two Clean Action Sections: Strip vs Add */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-800 bg-[#050816]/80 p-4 space-y-3">
              <h3 className="text-sm font-semibold text-slate-100">
                Strip Hidden Comments &amp; Tracking Links
              </h3>
              <label className="flex items-center gap-2.5 text-sm text-slate-300 cursor-pointer min-h-[36px]">
                <input
                  type="checkbox"
                  checked={stripComments}
                  onChange={(e) => setStripComments(e.target.checked)}
                  className="w-4 h-4 accent-[#00E5FF]"
                />
                Remove Sticky Notes, Highlights &amp; Reviewer Comments
              </label>
              <label className="flex items-center gap-2.5 text-sm text-slate-300 cursor-pointer min-h-[36px]">
                <input
                  type="checkbox"
                  checked={stripLinks}
                  onChange={(e) => setStripLinks(e.target.checked)}
                  className="w-4 h-4 accent-[#00E5FF]"
                />
                Remove External URL Hyperlinks (/URI)
              </label>
              <label className="flex items-center gap-2.5 text-sm text-slate-300 cursor-pointer min-h-[36px]">
                <input
                  type="checkbox"
                  checked={preserveWidgets}
                  onChange={(e) => setPreserveWidgets(e.target.checked)}
                  className="w-4 h-4 accent-[#00E5FF]"
                />
                Preserve Fillable AcroForm Widgets
              </label>
              <ActionButton
                variant="primary"
                size="md"
                loading={busy}
                icon={<ShieldCheck className="w-4 h-4" />}
                onClick={handleStripAnnotations}
                disabled={!primaryFile}
              >
                Sanitize Selected Annotations
              </ActionButton>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#050816]/80 p-4 space-y-3">
              <h3 className="text-sm font-semibold text-slate-100">
                Add Sticky Note or External Link
              </h3>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="annot-page" className="block text-xs text-slate-400 mb-1">
                    Page
                  </label>
                  <input
                    id="annot-page"
                    type="number"
                    min={1}
                    max={Math.max(1, totalPages)}
                    value={notePage}
                    onChange={(e) => setNotePage(Number(e.target.value) || 1)}
                    className="w-full min-h-[40px] rounded-lg border border-slate-700 bg-[#0b1229] px-3 text-sm font-mono text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="annot-author" className="block text-xs text-slate-400 mb-1">
                    Author Label
                  </label>
                  <input
                    id="annot-author"
                    type="text"
                    value={noteAuthor}
                    onChange={(e) => setNoteAuthor(e.target.value)}
                    className="w-full min-h-[40px] rounded-lg border border-slate-700 bg-[#0b1229] px-3 text-sm text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="annot-body" className="block text-xs text-slate-400 mb-1">
                  Note Message
                </label>
                <input
                  id="annot-body"
                  type="text"
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  className="w-full min-h-[40px] rounded-lg border border-slate-700 bg-[#0b1229] px-3 text-sm text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="annot-uri" className="block text-xs text-slate-400 mb-1">
                  Optional External URI (leave empty for Sticky Note)
                </label>
                <input
                  id="annot-uri"
                  type="url"
                  value={noteUri}
                  onChange={(e) => setNoteUri(e.target.value)}
                  placeholder="https://example.com"
                  className="w-full min-h-[40px] rounded-lg border border-slate-700 bg-[#0b1229] px-3 text-sm font-mono text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                />
              </div>
              <ActionButton
                variant="secondary"
                size="md"
                loading={busy}
                icon={<MessageSquarePlus className="w-4 h-4 text-[#00E5FF]" />}
                onClick={handleAddAnnotation}
                disabled={!primaryFile}
              >
                Stamp Annotation onto Page {notePage}
              </ActionButton>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* 4. OFFLINE MARKDOWN -> STYLED VECTOR PDF STUDIO                     */}
      {/* =================================================================== */}
      {activeToolId === 'markdownToPdf' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-slate-400">
              1-Tap Offline Templates · Generates crisp multi-page vector PDF without browser print
            </span>
            <div className="flex flex-wrap gap-2">
              <ActionButton
                variant="secondary"
                size="sm"
                onClick={() => {
                  setMdTitle(MD_TEMPLATES.spec.title);
                  setMdText(MD_TEMPLATES.spec.body);
                }}
              >
                Tech Spec
              </ActionButton>
              <ActionButton
                variant="secondary"
                size="sm"
                onClick={() => {
                  setMdTitle(MD_TEMPLATES.resume.title);
                  setMdText(MD_TEMPLATES.resume.body);
                }}
              >
                Clean Resume
              </ActionButton>
              <ActionButton
                variant="secondary"
                size="sm"
                onClick={() => {
                  setMdTitle(MD_TEMPLATES.notes.title);
                  setMdText(MD_TEMPLATES.notes.body);
                }}
              >
                Meeting Notes
              </ActionButton>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="md:col-span-1">
              <label htmlFor="md-title" className="block text-xs font-medium text-slate-300 mb-1.5">
                Document Title
              </label>
              <input
                id="md-title"
                type="text"
                value={mdTitle}
                onChange={(e) => setMdTitle(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3.5 text-sm text-slate-100 focus:border-[#00E5FF] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="md-size" className="block text-xs font-medium text-slate-300 mb-1.5">
                Page Preset
              </label>
              <select
                id="md-size"
                value={mdSize}
                onChange={(e) => setMdSize(e.target.value as PageSizePreset)}
                className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3.5 text-sm text-slate-100 focus:border-[#00E5FF] focus:outline-none"
              >
                <option value="A4">A4 (210 × 297 mm)</option>
                <option value="LETTER">US Letter (8.5 × 11 in)</option>
                <option value="A5">A5 (Mobile / Booklet)</option>
                <option value="LEGAL">US Legal</option>
              </select>
            </div>

            <div>
              <label htmlFor="md-theme" className="block text-xs font-medium text-slate-300 mb-1.5">
                PDF Paper Style
              </label>
              <select
                id="md-theme"
                value={mdTheme}
                onChange={(e) =>
                  setMdTheme(e.target.value as 'clean-light' | 'executive-slate')
                }
                className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3.5 text-sm text-slate-100 focus:border-[#00E5FF] focus:outline-none"
              >
                <option value="clean-light">Clean White Document</option>
                <option value="executive-slate">Executive Tinted Slate</option>
              </select>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="md-editor" className="text-xs font-medium text-slate-300">
                Markdown Source (# Headings, - Lists, &gt; Quotes, ``` Code Blocks, --- Dividers)
              </label>
              <span className="text-xs font-mono tabular-nums text-slate-400">
                {mdStats.words} words · {mdStats.headings} headings
              </span>
            </div>
            <textarea
              id="md-editor"
              rows={11}
              value={mdText}
              onChange={(e) => setMdText(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-[#050816] p-3.5 text-sm font-mono text-slate-100 leading-relaxed focus:border-[#00E5FF] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <label className="flex items-center gap-2 text-sm text-slate-300 cursor-pointer min-h-[36px]">
              <input
                type="checkbox"
                checked={mdPageNums}
                onChange={(e) => setMdPageNums(e.target.checked)}
                className="w-4 h-4 accent-[#00E5FF]"
              />
              Add Footer Page Numbers
            </label>
            <label className="flex items-center gap-2 text-sm text-slate-300 cursor-pointer min-h-[36px]">
              <input
                type="checkbox"
                checked={mdBookmarks}
                onChange={(e) => setMdBookmarks(e.target.checked)}
                className="w-4 h-4 accent-[#00E5FF]"
              />
              Auto-Generate PDF Bookmarks from Headings
            </label>
          </div>

          <div className="pt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80">
            <span className="text-xs text-slate-400">
              100% vector text · Selectable &amp; ATS-ready
            </span>
            <ActionButton
              variant="primary"
              size="lg"
              loading={busy}
              loadingLabel="Generating Vector PDF..."
              icon={<FileText className="w-4 h-4" />}
              onClick={handleBuildMarkdownPdf}
            >
              Generate Styled PDF
            </ActionButton>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* 5. SIDE-BY-SIDE VISUAL PIXEL DIFF                                   */}
      {/* =================================================================== */}
      {activeToolId === 'visualDiff' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#050816]/80 px-4 py-3">
            <div className="text-xs text-slate-300">
              {files.length >= 2 ? (
                <span>
                  Comparing <strong className="text-slate-100">{files[0].name}</strong> vs{' '}
                  <strong className="text-[#00E5FF]">{files[1].name}</strong>
                </span>
              ) : (
                <span>Load 2 PDFs in the Active File Deck or load our V1 &amp; V2 Invoice Demo.</span>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <ActionButton
                variant="secondary"
                size="sm"
                loading={busy}
                onClick={handleLoadVisualDiffDemos}
              >
                Load V1 &amp; V2 Demo Invoices
              </ActionButton>
              <ActionButton
                variant="primary"
                size="sm"
                loading={busy}
                loadingLabel="Comparing Pixels..."
                onClick={() => void handleRunVisualDiff(diffPage)}
                disabled={files.length < 2}
              >
                Compare Page {diffPage} Visually
              </ActionButton>
            </div>
          </div>

          {diffResult && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#050816]/90 px-4 py-3">
                <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums">
                  <StatusBadge tone={diffResult.changedPixels > 0 ? 'amber' : 'emerald'}>
                    {diffResult.changedPixels > 0
                      ? `${diffResult.diffPercent}% Pixels Changed`
                      : 'Identical Pixels (0%)'}
                  </StatusBadge>
                  <span className="text-slate-300">
                    {diffResult.changedPixels.toLocaleString()} /{' '}
                    {diffResult.totalPixels.toLocaleString()} px
                  </span>
                  <span className="text-slate-400">
                    Page {diffResult.pageNumber} of {Math.max(diffResult.pagesA, diffResult.pagesB)}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-lg border border-slate-800 bg-[#0b1229] p-0.5">
                    <button
                      type="button"
                      onClick={() => setDiffViewMode('heatmap')}
                      className={`min-h-[36px] px-3 rounded-md text-xs font-medium ${
                        diffViewMode === 'heatmap'
                          ? 'bg-[#00E5FF] text-[#050816] font-semibold'
                          : 'text-slate-300'
                      }`}
                    >
                      Diff Heatmap
                    </button>
                    <button
                      type="button"
                      onClick={() => setDiffViewMode('side-by-side')}
                      className={`min-h-[36px] px-3 rounded-md text-xs font-medium ${
                        diffViewMode === 'side-by-side'
                          ? 'bg-[#00E5FF] text-[#050816] font-semibold'
                          : 'text-slate-300'
                      }`}
                    >
                      Side-by-Side
                    </button>
                  </div>

                  {Math.max(diffResult.pagesA, diffResult.pagesB) > 1 && (
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        disabled={diffResult.pageNumber <= 1 || busy}
                        onClick={() => void handleRunVisualDiff(diffResult.pageNumber - 1)}
                        aria-label="Previous comparison page"
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-slate-700 text-slate-200 disabled:opacity-30"
                      >
                        <ArrowLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={
                          diffResult.pageNumber >= Math.max(diffResult.pagesA, diffResult.pagesB) ||
                          busy
                        }
                        onClick={() => void handleRunVisualDiff(diffResult.pageNumber + 1)}
                        aria-label="Next comparison page"
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-slate-700 text-slate-200 disabled:opacity-30"
                      >
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}

                  <ActionButton
                    variant="secondary"
                    size="sm"
                    icon={<Download className="w-3.5 h-3.5 text-[#00E5FF]" />}
                    onClick={() =>
                      triggerFileDownload(
                        diffResult.diffPngBytes,
                        `visual-diff-page-${diffResult.pageNumber}.png`,
                        'image/png'
                      )
                    }
                  >
                    Save Diff PNG ({formatBytes(diffResult.diffPngBytes.byteLength)})
                  </ActionButton>
                </div>
              </div>

              {diffViewMode === 'heatmap' ? (
                <div className="rounded-xl border border-slate-800 bg-slate-950 p-3 flex flex-col items-center gap-2">
                  <p className="text-xs text-slate-400">
                    Crimson highlights pinpoint every altered digit, stroke, logo, or layout shift.
                  </p>
                  <img
                    src={diffResult.diffDataUrl}
                    alt={`Visual pixel diff heatmap for page ${diffResult.pageNumber}`}
                    className="max-w-full max-h-[640px] rounded-lg border border-slate-800 object-contain"
                  />
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="rounded-xl border border-slate-800 bg-slate-950 p-3 space-y-2">
                    <p className="text-xs font-mono text-slate-300 truncate">
                      A: {files[0]?.name ?? 'Document A'}
                    </p>
                    <img
                      src={diffResult.dataUrlA}
                      alt="Document A page preview"
                      className="w-full rounded-lg border border-slate-800 object-contain"
                    />
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-950 p-3 space-y-2">
                    <p className="text-xs font-mono text-[#00E5FF] truncate">
                      B: {files[1]?.name ?? 'Document B'}
                    </p>
                    <img
                      src={diffResult.dataUrlB}
                      alt="Document B page preview"
                      className="w-full rounded-lg border border-slate-800 object-contain"
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Shared Cryptographic Privacy Receipt Output */}
      {pdfResult && (
        <PrivacyReceiptPanel
          receipt={pdfResult.receipt}
          outputFilename={pdfResult.filename}
          outputBytes={pdfResult.bytes}
          extraNotes={pdfResult.extraNotes}
          onDownload={() => triggerPdfDownload(pdfResult.bytes, pdfResult.filename)}
          onChainIntoNextTool={async () => {
            await onChainOutput(pdfResult.bytes, pdfResult.filename);
            setPdfResult(null);
          }}
        />
      )}
    </div>
  );
};
