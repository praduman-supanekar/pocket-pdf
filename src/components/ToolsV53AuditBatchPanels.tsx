import React, { useEffect, useState } from 'react';
import {
  Accessibility,
  AlertCircle,
  ClipboardCheck,
  Download,
  Plus,
  QrCode,
  ShieldAlert,
  Stamp,
  Trash2,
  Type,
  UserCheck,
} from 'lucide-react';
import { createDemoPiiInvoicePdf } from '../core/browserPdfOps';
import {
  applyPdfUaAccessibilityQuickFix,
  batchScrubMetadataToZip,
  buildAtsOptimizedResumePdf,
  buildMeetingMinutesPdf,
  generateBulkQrBadgeSheetPdf,
  inspectDetailedPdfFontInventory,
  parseBulkQrCsvRows,
  stampClassificationBannerAndBox,
  type BatchScrubAuditEntry,
  type DetailedFontInventoryItem,
} from '../core/pdfEngine';
import { createPrivacyReceipt, formatBytes, type PrivacyReceipt } from '../core/privacyProof';
import { triggerFileDownload, triggerPdfDownload } from '../utils/download';
import { PrivacyReceiptPanel } from './PrivacyReceiptPanel';
import type { ToolsV53PanelProps } from './ToolsV53WorkflowDocsPanels';
import { ActionButton } from './ui/ActionButton';

interface LocalOut {
  bytes: Uint8Array;
  filename: string;
  receipt: PrivacyReceipt;
  notes?: string[];
}

const DEFAULT_QR_CSV = `Label, Subtitle, Payload
ASSET-001, MacBook Pro M3 Lab, https://vault.local/asset/001
ASSET-002, Galaxy A17 5G QA Unit, https://vault.local/asset/002
PASS-104, Keynote VIP Pass, TICKET-2026-VIP-104
PASS-105, Security Audit Desk, TICKET-2026-SEC-105
BOX-409, Archive Storage Rack B, INV-RACK-B-409
BOX-410, Legal Deeds Vault, INV-RACK-B-410`;

export const ToolsV53AuditBatchPanels: React.FC<ToolsV53PanelProps> = ({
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

  // Tool 8: ATS Resume Builder
  const [resName, setResName] = useState('Aarav Deshmukh');
  const [resHeadline, setResHeadline] = useState('Senior Privacy-First Frontend & Systems Engineer');
  const [resContact, setResContact] = useState('aarav.deshmukh@example.com | +91-9876543210 | Pune, India | github.com/aarav-dev');
  const [resSummary, setResSummary] = useState(
    'Systems-focused engineer with 6+ years building zero-upload TypeScript PWAs, deterministic cryptographic document pipelines, and low-RAM mobile web tools.'
  );
  const [resSkills, setResSkills] = useState(
    'TypeScript, React 19, Vite, WebCrypto API, pdf-lib, PDF.js, Service Workers, Node.js, Tailwind CSS, Accessibility (PDF/UA)'
  );
  const [resExperience, setResExperience] = useState(
    `Lead Frontend Architect | PocketPDF Labs (2023 - Present)\nEngineered 150+ offline PDF tools with React.lazy code-splitting, cutting initial mobile bundle RAM by 62%.\nImplemented client-side SHA-256 verification receipts and Verhoeff-validated Aadhaar/PAN redaction.\nSoftware Engineer | Sahyadri Digital Systems (2020 - 2023)\nShipped offline-first field inspection PWA serving 40,000+ low-bandwidth Android devices.`
  );
  const [resEducation, setResEducation] = useState(
    `B.E. Computer Engineering | Savitribai Phule Pune University (2016 - 2020)\nCertified Web Security & Offline PWA Specialist (2024)`
  );

  // Tool 9: Meeting Minutes (MoM) & Action Tracker
  const [momTitle, setMomTitle] = useState('Weekly Release & Security Readiness Sync');
  const [momDate, setMomDate] = useState('2026-12-09');
  const [momAttendees, setMomAttendees] = useState('Aarav, Priya, Rohan, Sneha');
  const [momNotes, setMomNotes] = useState(
    'Confirmed 100% offline PWA compliance across Android Chrome and Termux builds. Approved final v5.3.0 launch after passing all 179 deterministic unit tests and mobile viewport audits.'
  );
  const [momInteractive, setMomInteractive] = useState(true);
  const [momActions, setMomActions] = useState([
    { owner: 'Aarav', task: 'Verify lazy chunk sizes & SW cache v18', due: '2026-12-09', status: 'Done' },
    { owner: 'Priya', task: 'Sign off PDF/UA accessibility tag compliance', due: '2026-12-10', status: 'In Progress' },
    { owner: 'Rohan', task: 'Archive release SHA-256 manifest offline', due: '2026-12-11', status: 'Open' },
  ]);

  // Tool 10: Classification Ribbon & Banner Lab
  const [bannerText, setBannerText] = useState('RESTRICTED // INTERNAL AUDIT ONLY');
  const [cornerMeta, setCornerMeta] = useState('DOC-ID: SEC-2026-08 | COPY 01');
  const [bannerPos, setBannerPos] = useState<'top' | 'bottom' | 'both'>('both');
  const [bannerTone, setBannerTone] = useState<'crimson' | 'amber' | 'cyan' | 'slate'>('crimson');
  const [bannerScope, setBannerScope] = useState<'all' | 'first' | 'except-first'>('all');

  // Tool 11: Multi-PDF Batch Metadata Scrubber ZIP
  const [batchScrubResult, setBatchScrubResult] = useState<{
    zipBytes: Uint8Array;
    entries: BatchScrubAuditEntry[];
    totalFieldsStripped: number;
  } | null>(null);

  // Tool 12: Font Inventory & CMap Inspector
  const [fontInventory, setFontInventory] = useState<{
    totalFonts: number;
    subsetCount: number;
    fonts: DetailedFontInventoryItem[];
  } | null>(null);

  // Tool 13: PDF/UA Accessibility Quick-Fixer
  const [uaLang, setUaLang] = useState('en-US');
  const [uaTitle, setUaTitle] = useState('');
  const [uaDir, setUaDir] = useState<'L2R' | 'R2L'>('L2R');
  const [uaFixes, setUaFixes] = useState<string[]>([]);

  // Tool 14: Bulk CSV QR Badge Sheet
  const [qrSheetTitle, setQrSheetTitle] = useState('PocketPDF Inventory & Event QR Badges');
  const [qrCsvText, setQrCsvText] = useState(DEFAULT_QR_CSV);

  useEffect(() => {
    setError(null);
    setOutput(null);
    setBatchScrubResult(null);
    setFontInventory(null);
    setUaFixes([]);
    if (primaryFile) {
      setUaTitle(primaryFile.name.replace(/\.pdf$/i, ''));
    }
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

  /* ---------------- TOOL 8: ATS-OPTIMIZED VECTOR RESUME BUILDER ---------------- */
  if (activeToolId === 'resumeStructuredPdfBuilder') {
    const handleBuildResume = async () => {
      setRunning(true);
      setError(null);
      const t0 = performance.now();
      try {
        const res = await buildAtsOptimizedResumePdf({
          fullName: resName,
          headline: resHeadline,
          contactLine: resContact,
          summary: resSummary,
          skills: resSkills,
          experienceLines: resExperience.split(/\r?\n/).map((l) => l.trim()).filter(Boolean),
          educationLines: resEducation.split(/\r?\n/).map((l) => l.trim()).filter(Boolean),
        });
        const slug = (resName || 'candidate').toLowerCase().replace(/[^a-z0-9]+/g, '-');
        await recordLocalPdf(
          'ATS Resume Builder',
          res.bytes,
          `${slug}-ats-resume.pdf`,
          [new TextEncoder().encode(resSummary + resExperience)],
          res.pageCount,
          t0,
          ['Single-column machine-parsable Helvetica vector layout', 'Zero graphics/tables traps for 100% ATS readability']
        );
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Resume generation failed.');
      } finally {
        setRunning(false);
      }
    };

    return (
      <div className="space-y-5">
        <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#0d1424]/70 p-4">
          <UserCheck className="h-5 w-5 text-cyan-400" />
          <div>
            <h3 className="text-sm font-semibold text-white">ATS-Optimized Single-Column Vector Resume Builder</h3>
            <p className="text-xs text-slate-400">
              Produces a crisp, clean, single-column selectable-text PDF resume engineered for automated ATS parsers.
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block space-y-1.5">
            <span className="block text-xs text-slate-400">Full Name</span>
            <input
              value={resName}
              onChange={(e) => setResName(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#0d1424] px-3 py-2 text-sm text-white"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="block text-xs text-slate-400">Role / Headline</span>
            <input
              value={resHeadline}
              onChange={(e) => setResHeadline(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#0d1424] px-3 py-2 text-sm text-white"
            />
          </label>
          <label className="block space-y-1.5 sm:col-span-2">
            <span className="block text-xs text-slate-400">Contact Line (Email | Phone | City | Portfolio)</span>
            <input
              value={resContact}
              onChange={(e) => setResContact(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#0d1424] px-3 py-2 text-sm text-white"
            />
          </label>
          <label className="block space-y-1.5 sm:col-span-2">
            <span className="block text-xs text-slate-400">Professional Summary</span>
            <textarea
              rows={2}
              value={resSummary}
              onChange={(e) => setResSummary(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#0d1424] p-3 text-xs text-slate-200"
            />
          </label>
          <label className="block space-y-1.5 sm:col-span-2">
            <span className="block text-xs text-slate-400">Core Technical Skills (Comma-Separated)</span>
            <input
              value={resSkills}
              onChange={(e) => setResSkills(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#0d1424] px-3 py-2 text-xs text-white"
            />
          </label>
          <label className="block space-y-1.5 sm:col-span-2">
            <span className="block text-xs text-slate-400">Experience &amp; Achievements (One item per line)</span>
            <textarea
              rows={5}
              value={resExperience}
              onChange={(e) => setResExperience(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#0d1424] p-3 font-mono text-xs text-slate-200"
            />
          </label>
          <label className="block space-y-1.5 sm:col-span-2">
            <span className="block text-xs text-slate-400">Education &amp; Certifications (One item per line)</span>
            <textarea
              rows={3}
              value={resEducation}
              onChange={(e) => setResEducation(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#0d1424] p-3 font-mono text-xs text-slate-200"
            />
          </label>
        </div>

        <ActionButton onClick={() => void handleBuildResume()} disabled={running}>
          {running ? 'Generating ATS Resume...' : 'Build ATS-Optimized Resume PDF'}
        </ActionButton>

        {renderError()}
        {renderReceipt()}
      </div>
    );
  }

  /* ---------------- TOOL 9: MEETING MINUTES (MoM) & ACTION TRACKER ---------------- */
  if (activeToolId === 'meetingMinutesActionPdf') {
    const handleBuildMom = async () => {
      setRunning(true);
      setError(null);
      const t0 = performance.now();
      try {
        const res = await buildMeetingMinutesPdf({
          meetingTitle: momTitle,
          dateStr: momDate,
          attendees: momAttendees,
          notes: momNotes,
          actions: momActions.filter((a) => a.task.trim()),
          interactiveCheckboxes: momInteractive,
        });
        await recordLocalPdf(
          'Meeting Minutes (MoM) Builder',
          res.bytes,
          `mom-${momDate || 'minutes'}.pdf`,
          [new TextEncoder().encode(momNotes)],
          res.pageCount,
          t0,
          [
            `${res.actionCount} tracked action item(s)`,
            momInteractive ? 'Embedded interactive PDF AcroForm checkboxes' : 'Static printable tracker',
          ]
        );
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Meeting Minutes PDF generation failed.');
      } finally {
        setRunning(false);
      }
    };

    return (
      <div className="space-y-5">
        <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#0d1424]/70 p-4">
          <ClipboardCheck className="h-5 w-5 text-cyan-400" />
          <div>
            <h3 className="text-sm font-semibold text-white">Meeting Minutes (MoM) &amp; Action-Item Tracker PDF</h3>
            <p className="text-xs text-slate-400">
              Generate structured MoM reports with clickable PDF checkboxes, owners, due dates, and decision summaries.
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block space-y-1.5 sm:col-span-2">
            <span className="block text-xs text-slate-400">Meeting Title</span>
            <input
              value={momTitle}
              onChange={(e) => setMomTitle(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#0d1424] px-3 py-2 text-sm text-white"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="block text-xs text-slate-400">Meeting Date</span>
            <input
              value={momDate}
              onChange={(e) => setMomDate(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#0d1424] px-3 py-2 text-sm text-white"
            />
          </label>
          <label className="block space-y-1.5 sm:col-span-3">
            <span className="block text-xs text-slate-400">Attendees</span>
            <input
              value={momAttendees}
              onChange={(e) => setMomAttendees(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#0d1424] px-3 py-2 text-sm text-white"
            />
          </label>
          <label className="block space-y-1.5 sm:col-span-3">
            <span className="block text-xs text-slate-400">Key Decisions &amp; Discussion Summary</span>
            <textarea
              rows={3}
              value={momNotes}
              onChange={(e) => setMomNotes(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#0d1424] p-3 text-xs text-slate-200"
            />
          </label>
        </div>

        <div className="space-y-2 rounded-xl border border-white/10 bg-[#0b1120] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-300">Action Items</span>
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={momInteractive}
                  onChange={(e) => setMomInteractive(e.target.checked)}
                  className="h-4 w-4 rounded border-white/20 bg-[#0d1424] text-cyan-500"
                />
                Interactive PDF Checkboxes
              </label>
              <button
                type="button"
                onClick={() =>
                  setMomActions((prev) => [...prev, { owner: 'Owner', task: 'Follow-up task', due: momDate, status: 'Open' }])
                }
                className="inline-flex items-center gap-1 rounded-lg border border-cyan-400/30 bg-cyan-500/10 px-2.5 py-1 text-xs text-cyan-200"
              >
                <Plus className="h-3.5 w-3.5" /> Add Action
              </button>
            </div>
          </div>

          {momActions.map((act, idx) => (
            <div key={idx} className="grid gap-2 sm:grid-cols-12">
              <input
                aria-label={`Owner ${idx + 1}`}
                value={act.owner}
                onChange={(e) =>
                  setMomActions((p) => p.map((a, i) => (i === idx ? { ...a, owner: e.target.value } : a)))
                }
                className="rounded-lg border border-white/10 bg-[#0d1424] px-2.5 py-1.5 text-xs text-white sm:col-span-2"
              />
              <input
                aria-label={`Task ${idx + 1}`}
                value={act.task}
                onChange={(e) =>
                  setMomActions((p) => p.map((a, i) => (i === idx ? { ...a, task: e.target.value } : a)))
                }
                className="rounded-lg border border-white/10 bg-[#0d1424] px-2.5 py-1.5 text-xs text-white sm:col-span-5"
              />
              <input
                aria-label={`Due ${idx + 1}`}
                value={act.due}
                onChange={(e) =>
                  setMomActions((p) => p.map((a, i) => (i === idx ? { ...a, due: e.target.value } : a)))
                }
                className="rounded-lg border border-white/10 bg-[#0d1424] px-2.5 py-1.5 text-xs text-white sm:col-span-2"
              />
              <div className="flex items-center gap-1 sm:col-span-3">
                <input
                  aria-label={`Status ${idx + 1}`}
                  value={act.status}
                  onChange={(e) =>
                    setMomActions((p) => p.map((a, i) => (i === idx ? { ...a, status: e.target.value } : a)))
                  }
                  className="w-full rounded-lg border border-white/10 bg-[#0d1424] px-2.5 py-1.5 text-xs text-white"
                />
                <button
                  type="button"
                  aria-label={`Remove action ${idx + 1}`}
                  onClick={() => setMomActions((p) => p.filter((_, i) => i !== idx))}
                  className="rounded p-1.5 text-rose-400 hover:bg-rose-500/15"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <ActionButton onClick={() => void handleBuildMom()} disabled={running}>
          {running ? 'Generating MoM PDF...' : 'Build Meeting Minutes (MoM) PDF'}
        </ActionButton>

        {renderError()}
        {renderReceipt()}
      </div>
    );
  }

  /* ---------------- TOOL 10: CLASSIFICATION RIBBON & BANNER LAB ---------------- */
  if (activeToolId === 'pdfTextWatermarkPatternLab') {
    const handleStampRibbon = async () => {
      if (!primaryFile) {
        setError('Load a PDF file first.');
        return;
      }
      setRunning(true);
      setError(null);
      const t0 = performance.now();
      try {
        const res = await stampClassificationBannerAndBox(primaryFile.bytes, {
          bannerText,
          cornerMetaLine: cornerMeta,
          position: bannerPos,
          tone: bannerTone,
          scope: bannerScope,
        });
        const base = primaryFile.name.replace(/\.pdf$/i, '');
        await recordLocalPdf(
          'Classification Ribbon Lab',
          res.bytes,
          `${base}-classified.pdf`,
          [primaryFile.bytes],
          primaryFile.inspection.pageCount,
          t0,
          [`Stamped ${res.pagesStamped} page(s) (${bannerPos} · ${bannerTone} · ${bannerScope})`],
          primaryFile.inspection.pageCount
        );
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Classification stamp failed.');
      } finally {
        setRunning(false);
      }
    };

    return (
      <div className="space-y-5">
        <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#0d1424]/70 p-4">
          <Stamp className="h-5 w-5 text-cyan-400" />
          <div>
            <h3 className="text-sm font-semibold text-white">Classification Ribbon, Banner &amp; Corner Stamp Lab</h3>
            <p className="text-xs text-slate-400">
              Apply full-width top/bottom security ribbons and corner control badges to all, first, or body pages.
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block space-y-1.5 sm:col-span-2">
            <span className="block text-xs text-slate-400">Banner Classification Text</span>
            <input
              value={bannerText}
              onChange={(e) => setBannerText(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#0d1424] px-3 py-2 text-sm text-white"
            />
          </label>
          <label className="block space-y-1.5 sm:col-span-2">
            <span className="block text-xs text-slate-400">Corner Control Metadata Box (Optional)</span>
            <input
              value={cornerMeta}
              onChange={(e) => setCornerMeta(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#0d1424] px-3 py-2 text-sm text-white sm:max-w-md"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="block text-xs text-slate-400">Ribbon Position</span>
            <select
              value={bannerPos}
              onChange={(e) => setBannerPos(e.target.value as 'top' | 'bottom' | 'both')}
              className="w-full rounded-lg border border-white/10 bg-[#0d1424] px-3 py-2 text-sm text-white"
            >
              <option value="both">Top &amp; Bottom</option>
              <option value="top">Top Only</option>
              <option value="bottom">Bottom Only</option>
            </select>
          </label>
          <label className="block space-y-1.5">
            <span className="block text-xs text-slate-400">Banner Color Tone</span>
            <select
              value={bannerTone}
              onChange={(e) => setBannerTone(e.target.value as 'crimson' | 'amber' | 'cyan' | 'slate')}
              className="w-full rounded-lg border border-white/10 bg-[#0d1424] px-3 py-2 text-sm text-white"
            >
              <option value="crimson">Crimson (Restricted)</option>
              <option value="amber">Amber (Internal Caution)</option>
              <option value="cyan">Cyan (Controlled Copy)</option>
              <option value="slate">Obsidian Slate (Draft)</option>
            </select>
          </label>
          <label className="block space-y-1.5 sm:col-span-2">
            <span className="block text-xs text-slate-400">Page Scope</span>
            <select
              value={bannerScope}
              onChange={(e) => setBannerScope(e.target.value as 'all' | 'first' | 'except-first')}
              className="w-full rounded-lg border border-white/10 bg-[#0d1424] px-3 py-2 text-sm text-white sm:max-w-xs"
            >
              <option value="all">All Pages</option>
              <option value="first">Cover Page Only (Page 1)</option>
              <option value="except-first">Body Pages Only (Skip Page 1)</option>
            </select>
          </label>
        </div>

        <ActionButton onClick={() => void handleStampRibbon()} disabled={running || !primaryFile}>
          {running ? 'Stamping Classification Ribbon...' : 'Apply Classification Banner & Corner Box'}
        </ActionButton>

        {renderError()}
        {renderReceipt()}
      </div>
    );
  }

  /* ---------------- TOOL 11: MULTI-PDF BATCH METADATA SCRUBBER ZIP ---------------- */
  if (activeToolId === 'pdfMetadataBatchScrubberZip') {
    const handleLoadDemo2Meta = async () => {
      setRunning(true);
      setError(null);
      try {
        const [a, b] = await Promise.all([createDemoPiiInvoicePdf('v1'), createDemoPiiInvoicePdf('v2')]);
        await onLoadCustomDemoPdfs([
          { name: 'Client-Draft-With-Metadata.pdf', bytes: a, isDemo: true },
          { name: 'Vendor-Invoice-With-Metadata.pdf', bytes: b, isDemo: true },
        ]);
        onNotify('info', 'Loaded 2 Demo PDFs with Metadata', 'Ready to scrub metadata & export clean ZIP.');
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to load demo PDFs.');
      } finally {
        setRunning(false);
      }
    };

    const handleBatchScrub = async () => {
      if (files.length === 0) {
        setError('Load one or more PDFs or click "Load 2 Demo PDFs" first.');
        return;
      }
      setRunning(true);
      setError(null);
      try {
        const res = await batchScrubMetadataToZip(files.map((f) => ({ name: f.name, bytes: f.bytes })));
        setBatchScrubResult(res);
        onNotify(
          'success',
          'Batch Privacy Scrub complete',
          `Stripped ${res.totalFieldsStripped} metadata field(s) across ${res.entries.length} PDF(s).`
        );
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Batch metadata scrub failed.');
      } finally {
        setRunning(false);
      }
    };

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#0d1424]/70 p-4">
          <div className="flex items-center gap-3">
            <ShieldAlert className="h-5 w-5 text-cyan-400" />
            <div>
              <h3 className="text-sm font-semibold text-white">Multi-PDF Batch Privacy Metadata Scrubber ZIP</h3>
              <p className="text-xs text-slate-400">
                Wipes Title, Author, Subject, Keywords, Creator, Producer &amp; XMP streams from {files.length} file(s) into one clean ZIP.
              </p>
            </div>
          </div>
          {files.length === 0 && (
            <ActionButton variant="secondary" size="sm" onClick={() => void handleLoadDemo2Meta()} disabled={running}>
              Load 2 Demo PDFs
            </ActionButton>
          )}
        </div>

        <ActionButton onClick={() => void handleBatchScrub()} disabled={running}>
          {running ? 'Scrubbing Metadata...' : `Scrub ${files.length} PDF(s) & Export Clean ZIP`}
        </ActionButton>

        {batchScrubResult && (
          <div className="space-y-4 rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-emerald-200">
                Stripped <strong>{batchScrubResult.totalFieldsStripped}</strong> hidden metadata fields across{' '}
                <strong>{batchScrubResult.entries.length}</strong> PDF(s).
              </p>
              <ActionButton
                onClick={() =>
                  triggerFileDownload(batchScrubResult.zipBytes, 'scrubbed-privacy-clean-pdfs.zip', 'application/zip')
                }
              >
                <Download className="h-4 w-4" />
                Download Clean ZIP ({formatBytes(batchScrubResult.zipBytes.byteLength)})
              </ActionButton>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="border-b border-white/10 text-[11px] text-slate-400">
                  <tr>
                    <th className="py-1.5 pr-3">File</th>
                    <th className="py-1.5 pr-3">Fields Stripped</th>
                    <th className="py-1.5 pr-3">Clean Size</th>
                    <th className="py-1.5">SHA-256 (16)</th>
                  </tr>
                </thead>
                <tbody>
                  {batchScrubResult.entries.map((ent) => (
                    <tr key={ent.filename} className="border-b border-white/5">
                      <td className="py-1.5 pr-3 font-medium text-white">{ent.filename}</td>
                      <td className="py-1.5 pr-3 text-amber-200">
                        {ent.strippedFields.length > 0 ? ent.strippedFields.join(', ') : 'Already clean'}
                      </td>
                      <td className="py-1.5 pr-3 font-mono">{formatBytes(ent.afterBytes)}</td>
                      <td className="py-1.5 font-mono text-cyan-300">{ent.sha256After.slice(0, 16)}</td>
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

  /* ---------------- TOOL 12: EMBEDDED FONT & CMAP INSPECTOR ---------------- */
  if (activeToolId === 'pdfFontSubsetTextExtractor') {
    const handleInspectFonts = async () => {
      if (!primaryFile) {
        setError('Load a PDF file first.');
        return;
      }
      setRunning(true);
      setError(null);
      try {
        const res = await inspectDetailedPdfFontInventory(primaryFile.bytes);
        setFontInventory(res);
        onNotify('success', 'Font inventory scanned', `Detected ${res.totalFonts} font object(s) (${res.subsetCount} subsetted).`);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Font inspection failed.');
      } finally {
        setRunning(false);
      }
    };

    return (
      <div className="space-y-5">
        <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#0d1424]/70 p-4">
          <Type className="h-5 w-5 text-cyan-400" />
          <div>
            <h3 className="text-sm font-semibold text-white">Embedded Font Inventory, Subsets &amp; /ToUnicode Inspector</h3>
            <p className="text-xs text-slate-400">
              Enumerates low-level PDF /Font dictionaries, subset prefixes, encodings, embedded stream sizes, and CMap health.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <ActionButton onClick={() => void handleInspectFonts()} disabled={running || !primaryFile}>
            {running ? 'Scanning Font Objects...' : 'Inspect Embedded Fonts & CMaps'}
          </ActionButton>
          {fontInventory && (
            <ActionButton
              variant="secondary"
              onClick={() =>
                triggerFileDownload(
                  new TextEncoder().encode(JSON.stringify(fontInventory, null, 2)),
                  `${(primaryFile?.name || 'document').replace(/\.pdf$/i, '')}-fonts.json`,
                  'application/json'
                )
              }
            >
              <Download className="h-4 w-4" /> Export Font Audit JSON
            </ActionButton>
          )}
        </div>

        {fontInventory && (
          <div className="space-y-3 rounded-xl border border-white/10 bg-[#0b1120] p-4">
            <div className="flex flex-wrap gap-4 text-xs">
              <span className="text-slate-300">
                Total Fonts: <strong className="font-mono text-white">{fontInventory.totalFonts}</strong>
              </span>
              <span className="text-slate-300">
                Subset Fonts: <strong className="font-mono text-cyan-300">{fontInventory.subsetCount}</strong>
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-300">
                <thead className="border-b border-white/10 text-[11px] text-slate-400">
                  <tr>
                    <th className="py-1.5 pr-3">Obj</th>
                    <th className="py-1.5 pr-3">BaseFont</th>
                    <th className="py-1.5 pr-3">Subtype</th>
                    <th className="py-1.5 pr-3">Encoding</th>
                    <th className="py-1.5 pr-3">Subset</th>
                    <th className="py-1.5 pr-3">/ToUnicode</th>
                    <th className="py-1.5">Stream</th>
                  </tr>
                </thead>
                <tbody>
                  {fontInventory.fonts.map((f) => (
                    <tr key={f.objectId} className="border-b border-white/5">
                      <td className="py-1.5 pr-3 font-mono text-slate-400">{f.objectId}</td>
                      <td className="py-1.5 pr-3 font-mono text-white">{f.baseFont}</td>
                      <td className="py-1.5 pr-3">{f.subtype}</td>
                      <td className="py-1.5 pr-3">{f.encoding}</td>
                      <td className="py-1.5 pr-3">{f.isSubset ? 'Yes' : 'No'}</td>
                      <td className="py-1.5 pr-3">{f.hasToUnicodeCMap ? 'Present' : 'Standard'}</td>
                      <td className="py-1.5 font-mono">{formatBytes(f.embeddedStreamBytes)}</td>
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

  /* ---------------- TOOL 13: PDF/UA ACCESSIBILITY QUICK-FIXER ---------------- */
  if (activeToolId === 'pdfAccessibilityTagAuditFix') {
    const handleApplyUaFix = async () => {
      if (!primaryFile) {
        setError('Load a PDF file first.');
        return;
      }
      setRunning(true);
      setError(null);
      const t0 = performance.now();
      try {
        const res = await applyPdfUaAccessibilityQuickFix(primaryFile.bytes, {
          langCode: uaLang,
          documentTitle: uaTitle || primaryFile.name.replace(/\.pdf$/i, ''),
          direction: uaDir,
        });
        setUaFixes(res.appliedFixes);
        const base = primaryFile.name.replace(/\.pdf$/i, '');
        await recordLocalPdf(
          'PDF/UA Accessibility Quick-Fixer',
          res.bytes,
          `${base}-accessible.pdf`,
          [primaryFile.bytes],
          res.pagesUpdated,
          t0,
          res.appliedFixes,
          primaryFile.inspection.pageCount
        );
      } catch (e) {
        setError(e instanceof Error ? e.message : 'PDF/UA fix failed.');
      } finally {
        setRunning(false);
      }
    };

    return (
      <div className="space-y-5">
        <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#0d1424]/70 p-4">
          <Accessibility className="h-5 w-5 text-cyan-400" />
          <div>
            <h3 className="text-sm font-semibold text-white">PDF/UA Accessibility Quick-Fixer</h3>
            <p className="text-xs text-slate-400">
              Injects catalog /Lang, /Title, /ViewerPreferences /DisplayDocTitle, /MarkInfo /Marked true, and per-page /Tabs /S structure order.
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block space-y-1.5">
            <span className="block text-xs text-slate-400">Document Language (BCP-47)</span>
            <input
              value={uaLang}
              onChange={(e) => setUaLang(e.target.value)}
              placeholder="en-US or mr-IN"
              className="w-full rounded-lg border border-white/10 bg-[#0d1424] px-3 py-2 text-sm text-white"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="block text-xs text-slate-400">Reading Direction</span>
            <select
              value={uaDir}
              onChange={(e) => setUaDir(e.target.value as 'L2R' | 'R2L')}
              className="w-full rounded-lg border border-white/10 bg-[#0d1424] px-3 py-2 text-sm text-white"
            >
              <option value="L2R">Left-to-Right (L2R)</option>
              <option value="R2L">Right-to-Left (R2L)</option>
            </select>
          </label>
          <label className="block space-y-1.5 sm:col-span-3">
            <span className="block text-xs text-slate-400">Accessible Document Title (/Info /Title)</span>
            <input
              value={uaTitle}
              onChange={(e) => setUaTitle(e.target.value)}
              placeholder="Annual Public Accessibility Report"
              className="w-full rounded-lg border border-white/10 bg-[#0d1424] px-3 py-2 text-sm text-white sm:max-w-md"
            />
          </label>
        </div>

        <ActionButton onClick={() => void handleApplyUaFix()} disabled={running || !primaryFile}>
          {running ? 'Applying PDF/UA Fixes...' : 'Apply PDF/UA Metadata & Tab Order Fixes'}
        </ActionButton>

        {uaFixes.length > 0 && (
          <ul className="space-y-1.5 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 text-xs text-emerald-200">
            {uaFixes.map((fx, i) => (
              <li key={i} className="font-mono">
                ✓ {fx}
              </li>
            ))}
          </ul>
        )}

        {renderError()}
        {renderReceipt()}
      </div>
    );
  }

  /* ---------------- TOOL 14: BULK CSV -> PRINTABLE MULTI-QR BADGE SHEET ---------------- */
  const parsedQrRows = parseBulkQrCsvRows(qrCsvText);

  const handleBuildQrSheet = async () => {
    if (parsedQrRows.length === 0) {
      setError('Enter at least one valid "Label, Subtitle, Payload" CSV line.');
      return;
    }
    setRunning(true);
    setError(null);
    const t0 = performance.now();
    try {
      const res = await generateBulkQrBadgeSheetPdf(parsedQrRows, { sheetTitle: qrSheetTitle });
      await recordLocalPdf(
        'Bulk CSV QR Badge Sheet',
        res.bytes,
        'bulk-qr-inventory-badges.pdf',
        [new TextEncoder().encode(qrCsvText)],
        res.pageCount,
        t0,
        [
          `Encoded ${res.badgeCount} deterministic offline ISO QR codes onto ${res.pageCount} A4 cut-guide sheet(s)`,
          '2×5 printable label layout with dashed trim lines',
        ]
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Bulk QR sheet generation failed.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#0d1424]/70 p-4">
        <QrCode className="h-5 w-5 text-cyan-400" />
        <div>
          <h3 className="text-sm font-semibold text-white">Bulk CSV → Printable Multi-QR Inventory / Ticket Badge Sheet</h3>
          <p className="text-xs text-slate-400">
            Paste CSV rows (Label, Subtitle, Payload) to generate vector A4 badge sheets with dashed cut guides — 100% offline.
          </p>
        </div>
      </div>

      <label className="block space-y-1.5">
        <span className="block text-xs text-slate-400">Sheet Header Title</span>
        <input
          value={qrSheetTitle}
          onChange={(e) => setQrSheetTitle(e.target.value)}
          className="w-full rounded-lg border border-white/10 bg-[#0d1424] px-3 py-2 text-sm text-white sm:max-w-md"
        />
      </label>

      <label className="block space-y-1.5">
        <span className="block text-xs text-slate-400">
          CSV Rows (Label, Subtitle, Payload) — Detected {parsedQrRows.length} badge(s)
        </span>
        <textarea
          rows={7}
          value={qrCsvText}
          onChange={(e) => setQrCsvText(e.target.value)}
          className="w-full rounded-lg border border-white/10 bg-[#0d1424] p-3 font-mono text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
        />
      </label>

      <ActionButton onClick={() => void handleBuildQrSheet()} disabled={running || parsedQrRows.length === 0}>
        {running ? 'Encoding QR Badge Sheet...' : `Generate ${parsedQrRows.length}-Badge Vector QR Sheet PDF`}
      </ActionButton>

      {renderError()}
      {renderReceipt()}
    </div>
  );
};
