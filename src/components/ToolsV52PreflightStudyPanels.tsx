import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  BookOpen,
  Bookmark,
  ClipboardCheck,
  Contrast,
  Download,
  ImageDown,
  QrCode,
} from 'lucide-react';
import { detectHeadingsFromLoadedPdf } from '../core/browserPdfOps';
import {
  analyzePdfObjectSizeTreeMap,
  auditEmbeddedImageResolutions,
  auditPdfColorSpacesAndTransparency,
  buildInteractiveChecklistAcroFormPdf,
  formatUtilityQrPayload,
  generateDuplexFlashcardsPdf,
  generateUtilityQrCardOrSheetPdf,
  inspectPdf,
  parseFlashcardPairs,
  writeAutoDetectedBookmarksToPdf,
  type ColorSpaceAuditReport,
  type DetectedHeadingCandidate,
  type EmbeddedImageResolutionItem,
  type PdfObjectSizeBreakdownReport,
  type UtilityQrPayloadKind,
} from '../core/pdfEngine';
import { createPrivacyReceipt, formatBytes, type PrivacyReceipt } from '../core/privacyProof';
import { triggerFileDownload, triggerPdfDownload } from '../utils/download';
import { PrivacyReceiptPanel } from './PrivacyReceiptPanel';
import type { ToolsV52PanelProps } from './ToolsV52LayoutTextPanels';
import { ActionButton } from './ui/ActionButton';

interface LocalOut {
  bytes: Uint8Array;
  filename: string;
  receipt: PrivacyReceipt;
  notes?: string[];
}

const DEFAULT_CHECKLIST_ITEMS = [
  'Verify zero-upload local execution in airplane mode',
  'Audit document metadata & hidden XMP properties',
  'Confirm all fonts are embedded or Standard-14 safe',
  'Validate page orientation and safe print margins',
  'Sign off final SHA-256 chain-of-custody receipt',
].join('\n');

const DEFAULT_FLASHCARD_TEXT = [
  'What is ISO 32000-2? :: The international open standard for PDF 2.0 document structure.',
  'What does /PageLabels control? :: Logical viewer page numbering such as i, ii, iii and A-1.',
  'What is PDF/A-2b designed for? :: Long-term archival preservation with embedded resources and no JavaScript.',
  'Why mirror back pages for duplex flashcards? :: So flipping on the long edge aligns Question #1 directly over Answer #1.',
  'What is a /FT /Sig widget? :: An ISO 32000 interactive digital signature placeholder field.',
  'What does Otsu thresholding compute? :: Optimal monochrome binarization threshold separating scanner paper from ink.',
].join('\n');

export const ToolsV52PreflightStudyPanels: React.FC<ToolsV52PanelProps> = ({
  activeToolId,
  primaryFile,
  onChainOutput,
  onRecordReceipt,
  onNotify,
}) => {
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<LocalOut | null>(null);

  // Tool 8: Color Space & Transparency Audit
  const [colorReport, setColorReport] = useState<ColorSpaceAuditReport | null>(null);

  // Tool 9: Embedded Image DPI Audit
  const [imgAudit, setImgAudit] = useState<{
    totalImages: number;
    totalImageBytes: number;
    images: EmbeddedImageResolutionItem[];
  } | null>(null);

  // Tool 10: Interactive Checklist AcroForm Builder
  const [clTitle, setClTitle] = useState('Pre-Release Security & Print Sign-Off');
  const [clSubtitle, setClSubtitle] = useState('PocketPDF Offline Audit Checklist');
  const [clMode, setClMode] = useState<'yes-no-na' | 'single-checkbox'>('yes-no-na');
  const [clItemsText, setClItemsText] = useState(DEFAULT_CHECKLIST_ITEMS);
  const [clSignOff, setClSignOff] = useState(true);

  // Tool 11: Auto-Heading Bookmark Builder
  const [minHeadingPt, setMinHeadingPt] = useState(13.5);
  const [detectedHeadings, setDetectedHeadings] = useState<DetectedHeadingCandidate[]>([]);

  // Tool 12: iCal Event / Asset Tag / Quick-Action QR Sheet
  const [qrKind, setQrKind] = useState<UtilityQrPayloadKind>('ical-event');
  const [qrGrid, setQrGrid] = useState<'1x1-card' | '2x4-labels'>('2x4-labels');
  const [eventTitle, setEventTitle] = useState('Architecture Review Sync');
  const [eventDate, setEventDate] = useState('2026-12-18');
  const [eventLoc, setEventLoc] = useState('Pune HQ · Room 302');
  const [assetCode, setAssetCode] = useState('AST-PUNE-0428');
  const [assetOwner, setAssetOwner] = useState('Hardware Vault');
  const [assetLoc, setAssetLoc] = useState('Rack B-04');
  const [smsPhone, setSmsPhone] = useState('+919800000000');
  const [smsMsg, setSmsMsg] = useState('Confirming receipt of signed PDF.');
  const [emailAddr, setEmailAddr] = useState('compliance@sahyadri.example');
  const [emailSubj, setEmailSubj] = useState('Signed Document Verification');

  // Tool 13: Object Size TreeMap
  const [objReport, setObjReport] = useState<PdfObjectSizeBreakdownReport | null>(null);

  // Tool 14: Duplex Study Flashcards
  const [deckTitle, setDeckTitle] = useState('PDF Engineering Core Concepts');
  const [deckText, setDeckText] = useState(DEFAULT_FLASHCARD_TEXT);
  const [mirrorDuplex, setMirrorDuplex] = useState(true);

  useEffect(() => {
    setError(null);
    setOutput(null);
    setColorReport(null);
    setImgAudit(null);
    setDetectedHeadings([]);
    setObjReport(null);
  }, [activeToolId, primaryFile?.id]);

  const baseName = primaryFile ? primaryFile.name.replace(/\.pdf$/i, '') : 'document';

  const emitPdfOutput = async (
    operation: string,
    inputBuffers: Uint8Array[],
    inputPages: number,
    outBytes: Uint8Array,
    filename: string,
    startTime: number,
    notes?: string[]
  ) => {
    const outInfo = await inspectPdf(outBytes);
    const receipt = await createPrivacyReceipt({
      operation,
      inputBuffers,
      outputBuffer: outBytes,
      durationMs: performance.now() - startTime,
      inputPageCount: inputPages,
      outputPageCount: outInfo.pageCount,
    });
    setOutput({ bytes: outBytes, filename, receipt, notes });
    onRecordReceipt({
      id: `v52b-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      filename,
      bytes: outBytes,
      receipt,
      extraNotes: notes,
    });
    onNotify('success', `${operation} Complete`, `${filename} (${formatBytes(outBytes.byteLength)})`);
  };

  // Tool 8
  const handleAuditColorSpace = async () => {
    if (!primaryFile) {
      setError('Load a PDF document first.');
      return;
    }
    setRunning(true);
    setError(null);
    try {
      const rep = await auditPdfColorSpacesAndTransparency(primaryFile.bytes);
      setColorReport(rep);
      onNotify('success', 'Color Space Audit Done', rep.printVerdict);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Color space audit failed.');
    } finally {
      setRunning(false);
    }
  };

  // Tool 9
  const handleAuditImages = async () => {
    if (!primaryFile) {
      setError('Load a PDF document first.');
      return;
    }
    setRunning(true);
    setError(null);
    try {
      const rep = await auditEmbeddedImageResolutions(primaryFile.bytes);
      setImgAudit(rep);
      onNotify(
        'success',
        'Image Resolution Audit Complete',
        `Inspected ${rep.totalImages} embedded image stream(s).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image audit failed.');
    } finally {
      setRunning(false);
    }
  };

  // Tool 10
  const handleBuildChecklist = async () => {
    setRunning(true);
    setError(null);
    const t0 = performance.now();
    try {
      const items = clItemsText.split(/\r?\n/).filter((l) => l.trim());
      const res = await buildInteractiveChecklistAcroFormPdf({
        title: clTitle,
        subtitle: clSubtitle,
        items,
        mode: clMode,
        includeSignOffBlock: clSignOff,
      });
      await emitPdfOutput(
        'Interactive Checklist AcroForm',
        [new TextEncoder().encode(clItemsText)],
        0,
        res.bytes,
        'pocketpdf-interactive-checklist.pdf',
        t0,
        [`Created ${res.fieldCount} interactive AcroForm fields across ${res.pageCount} page(s).`]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checklist build failed.');
    } finally {
      setRunning(false);
    }
  };

  // Tool 11
  const handleDetectHeadings = async () => {
    if (!primaryFile) {
      setError('Load a PDF document first.');
      return;
    }
    setRunning(true);
    setError(null);
    try {
      const res = await detectHeadingsFromLoadedPdf(primaryFile.bytes, minHeadingPt);
      setDetectedHeadings(res.candidates);
      onNotify(
        'success',
        'Headings Scanned',
        `Detected ${res.candidates.length} heading(s) >= ${minHeadingPt} pt.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Heading scan failed.');
    } finally {
      setRunning(false);
    }
  };

  const handleEmbedBookmarks = async () => {
    if (!primaryFile) {
      setError('Load a PDF document first.');
      return;
    }
    setRunning(true);
    setError(null);
    const t0 = performance.now();
    try {
      const res = await writeAutoDetectedBookmarksToPdf(primaryFile.bytes, detectedHeadings);
      await emitPdfOutput(
        'Auto-Bookmark /Outlines Writer',
        [primaryFile.bytes],
        primaryFile.inspection.pageCount,
        res.bytes,
        `${baseName}-bookmarked.pdf`,
        t0,
        [`Embedded ${res.bookmarkCount} navigable ISO 32000 /Outlines bookmark(s).`]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Bookmark write failed.');
    } finally {
      setRunning(false);
    }
  };

  // Tool 12
  const handleGenerateQrSheet = async () => {
    setRunning(true);
    setError(null);
    const t0 = performance.now();
    try {
      const formatted = formatUtilityQrPayload({
        kind: qrKind,
        eventTitle,
        eventDateYmd: eventDate,
        eventLocation: eventLoc,
        assetCode,
        assetOwner,
        assetLocation: assetLoc,
        phone: smsPhone,
        message: smsMsg,
        email: emailAddr,
        subject: emailSubj,
      });
      const res = await generateUtilityQrCardOrSheetPdf({
        kind: qrKind,
        headline: formatted.headline,
        subtitle: formatted.subtitle,
        payload: formatted.payload,
        repeatGrid: qrGrid,
      });
      await emitPdfOutput(
        'Printable Utility QR Sheet',
        [new TextEncoder().encode(formatted.payload)],
        0,
        res.bytes,
        `pocketpdf-qr-${qrKind}-${qrGrid}.pdf`,
        t0,
        [`Generated ${res.cardCount} crisp vector QR card(s) (ISO QR Version ${res.qrVersion}).`]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'QR sheet generation failed.');
    } finally {
      setRunning(false);
    }
  };

  // Tool 13
  const handleAnalyzeObjSizes = async () => {
    if (!primaryFile) {
      setError('Load a PDF document first.');
      return;
    }
    setRunning(true);
    setError(null);
    try {
      const rep = await analyzePdfObjectSizeTreeMap(primaryFile.bytes);
      setObjReport(rep);
      onNotify('success', 'Object TreeMap Ready', `Categorized ${rep.totalObjects} PDF objects.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Object analysis failed.');
    } finally {
      setRunning(false);
    }
  };

  // Tool 14
  const handleGenerateFlashcards = async () => {
    setRunning(true);
    setError(null);
    const t0 = performance.now();
    try {
      const pairs = parseFlashcardPairs(deckText);
      const res = await generateDuplexFlashcardsPdf(pairs, {
        deckTitle,
        mirrorBackForDuplex: mirrorDuplex,
      });
      await emitPdfOutput(
        'Duplex Study Flashcards PDF',
        [new TextEncoder().encode(deckText)],
        0,
        res.bytes,
        'pocketpdf-study-flashcards.pdf',
        t0,
        [
          `Built ${res.cardCount} flashcards across ${res.pageCount} duplex-aligned sheet(s) (Front + ${
            mirrorDuplex ? 'Mirrored ' : ''
          }Back).`,
        ]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Flashcard generation failed.');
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

      {/* TOOL 8: COLOR SPACE & TRANSPARENCY AUDITOR */}
      {activeToolId === 'colorSpaceChannelInspector' && (
        <div className="space-y-4 text-xs">
          <ActionButton
            variant="primary"
            loading={running}
            onClick={() => void handleAuditColorSpace()}
            icon={<Contrast className="w-4 h-4" />}
          >
            Audit Color Spaces & Transparency
          </ActionButton>
          {colorReport && (
            <div className="rounded-xl border border-slate-800 bg-[#050816]/90 p-4 space-y-3">
              <p className="font-semibold text-cyan-300">{colorReport.printVerdict}</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono">
                <div className="rounded-lg border border-slate-800 p-2">
                  <p className="text-slate-400">Color Spaces</p>
                  <p className="text-slate-100">{colorReport.detectedColorSpaces.join(', ') || 'Default'}</p>
                </div>
                <div className="rounded-lg border border-slate-800 p-2">
                  <p className="text-slate-400">Transparency</p>
                  <p className={colorReport.hasTransparencyExtGState ? 'text-amber-300' : 'text-emerald-300'}>
                    {colorReport.hasTransparencyExtGState ? 'Live Alpha Present' : 'Opaque / Flat'}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-800 p-2">
                  <p className="text-slate-400">Image XObjects</p>
                  <p className="text-slate-100 font-bold">{colorReport.imageXObjectCount}</p>
                </div>
                <div className="rounded-lg border border-slate-800 p-2">
                  <p className="text-slate-400">Form / Shadings</p>
                  <p className="text-slate-100 font-bold">
                    {colorReport.formXObjectCount} / {colorReport.shadingCount}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TOOL 9: EMBEDDED IMAGE PIXEL DIMENSIONS & PRINT DPI AUDITOR */}
      {activeToolId === 'imageResolutionAuditLab' && (
        <div className="space-y-4 text-xs">
          <ActionButton
            variant="primary"
            loading={running}
            onClick={() => void handleAuditImages()}
            icon={<ImageDown className="w-4 h-4" />}
          >
            Inspect Embedded Image Pixels & DPI
          </ActionButton>
          {imgAudit && (
            <div className="rounded-xl border border-slate-800 bg-[#050816]/90 p-4 space-y-3">
              <p className="font-mono text-slate-300">
                Found <span className="text-cyan-300 font-bold">{imgAudit.totalImages}</span> embedded
                raster image stream(s) totaling{' '}
                <span className="text-slate-100 font-bold">{formatBytes(imgAudit.totalImageBytes)}</span>.
              </p>
              {imgAudit.images.length === 0 ? (
                <p className="text-emerald-300">
                  Pure vector PDF — zero embedded raster images (infinite print sharpness).
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse font-mono">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400">
                        <th className="py-1.5 pr-3">Obj</th>
                        <th className="py-1.5 pr-3">Pixels</th>
                        <th className="py-1.5 pr-3">Filter</th>
                        <th className="py-1.5 pr-3">Size</th>
                        <th className="py-1.5">Est. A4 DPI</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {imgAudit.images.map((im) => (
                        <tr key={im.objectId}>
                          <td className="py-1.5 pr-3 text-slate-400">{im.objectId}</td>
                          <td className="py-1.5 pr-3 text-slate-100">
                            {im.widthPx}×{im.heightPx} ({im.bitsPerComponent}b)
                          </td>
                          <td className="py-1.5 pr-3 text-slate-300">{im.filter}</td>
                          <td className="py-1.5 pr-3 text-slate-300">{formatBytes(im.encodedBytes)}</td>
                          <td className="py-1.5 text-cyan-300">
                            {im.estimatedDpiOnA4} DPI · {im.printQualityFlag}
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

      {/* TOOL 10: INTERACTIVE CHECKLIST & AUDIT SIGN-OFF ACROFORM BUILDER */}
      {activeToolId === 'formCheckboxRadioMatrix' && (
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-slate-300 font-medium">Checklist Title</span>
              <input
                type="text"
                value={clTitle}
                onChange={(e) => setClTitle(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-slate-100"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-300 font-medium">Checkbox Style</span>
              <select
                value={clMode}
                onChange={(e) => setClMode(e.target.value as 'yes-no-na' | 'single-checkbox')}
                className="w-full min-h-[40px] rounded-xl border border-slate-700 bg-[#050816] px-2.5 text-slate-100"
              >
                <option value="yes-no-na">Audit Matrix (YES / NO / N/A)</option>
                <option value="single-checkbox">Simple Task Checkbox (DONE)</option>
              </select>
            </label>
          </div>
          <label className="block space-y-1">
            <span className="text-slate-300 font-medium">Subtitle</span>
            <input
              type="text"
              value={clSubtitle}
              onChange={(e) => setClSubtitle(e.target.value)}
              className="w-full min-h-[38px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-slate-100"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-slate-300 font-medium">Checklist Items (one per line)</span>
            <textarea
              rows={5}
              value={clItemsText}
              onChange={(e) => setClItemsText(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-[#050816] p-3 font-mono text-slate-100"
            />
          </label>
          <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={clSignOff}
              onChange={(e) => setClSignOff(e.target.checked)}
              className="accent-[#00E5FF]"
            />
            <span>Include fillable Inspector Name, Date &amp; Remarks Sign-Off block</span>
          </label>
          <ActionButton
            variant="primary"
            loading={running}
            onClick={() => void handleBuildChecklist()}
            icon={<ClipboardCheck className="w-4 h-4" />}
          >
            Build Fillable Checklist PDF
          </ActionButton>
        </div>
      )}

      {/* TOOL 11: AUTO-HEADING DETECTOR & /Outlines BOOKMARK WRITER */}
      {activeToolId === 'bookmarkOutlineAutoBuilder' && (
        <div className="space-y-4 text-xs">
          <div className="flex flex-wrap items-end gap-3">
            <label className="space-y-1">
              <span className="text-slate-300 font-medium">Min Heading Font Size (pt)</span>
              <input
                type="number"
                min={9}
                max={36}
                step={0.5}
                value={minHeadingPt}
                onChange={(e) => setMinHeadingPt(Number(e.target.value) || 13.5)}
                className="w-32 min-h-[40px] rounded-xl border border-slate-700 bg-[#050816] px-3 font-mono text-slate-100"
              />
            </label>
            <ActionButton
              variant="secondary"
              loading={running}
              onClick={() => void handleDetectHeadings()}
              icon={<Bookmark className="w-4 h-4" />}
            >
              Scan PDF Headings
            </ActionButton>
            {detectedHeadings.length > 0 && (
              <ActionButton
                variant="primary"
                loading={running}
                onClick={() => void handleEmbedBookmarks()}
              >
                Write {detectedHeadings.length} /Outlines Bookmarks
              </ActionButton>
            )}
          </div>
          {detectedHeadings.length > 0 && (
            <div className="rounded-xl border border-slate-800 bg-[#050816]/90 p-3 space-y-1.5 max-h-56 overflow-y-auto">
              {detectedHeadings.map((h, i) => (
                <div key={i} className="flex items-center justify-between gap-2 font-mono">
                  <span className="text-slate-200 truncate">{h.title}</span>
                  <span className="text-cyan-300 shrink-0">
                    P{h.pageNumber} ({h.fontSize}pt)
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TOOL 12: PRINTABLE ICAL EVENT / ASSET TAG / QUICK-ACTION QR SHEET */}
      {activeToolId === 'qrContactEventPdfCard' && (
        <div className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-slate-300 font-medium">QR Utility Type</span>
              <select
                value={qrKind}
                onChange={(e) => setQrKind(e.target.value as UtilityQrPayloadKind)}
                className="w-full min-h-[40px] rounded-xl border border-slate-700 bg-[#050816] px-2.5 text-slate-100"
              >
                <option value="ical-event">Calendar Event (iCal VEVENT)</option>
                <option value="asset-tag">Equipment / Asset Inventory Tag</option>
                <option value="sms-action">Quick SMS Action QR</option>
                <option value="email-action">Quick Email (mailto:) QR</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-300 font-medium">Print Sheet Layout</span>
              <select
                value={qrGrid}
                onChange={(e) => setQrGrid(e.target.value as '1x1-card' | '2x4-labels')}
                className="w-full min-h-[40px] rounded-xl border border-slate-700 bg-[#050816] px-2.5 text-slate-100"
              >
                <option value="2x4-labels">2×4 Printable Sticker Labels (8 per A4)</option>
                <option value="1x1-card">1×1 Full-Page Counter Sign</option>
              </select>
            </label>
          </div>

          {qrKind === 'ical-event' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input value={eventTitle} onChange={(e) => setEventTitle(e.target.value)} placeholder="Event Title" className="min-h-[40px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-slate-100" />
              <input value={eventDate} onChange={(e) => setEventDate(e.target.value)} placeholder="YYYY-MM-DD" className="min-h-[40px] rounded-xl border border-slate-700 bg-[#050816] px-3 font-mono text-slate-100" />
              <input value={eventLoc} onChange={(e) => setEventLoc(e.target.value)} placeholder="Location" className="min-h-[40px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-slate-100" />
            </div>
          )}
          {qrKind === 'asset-tag' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input value={assetCode} onChange={(e) => setAssetCode(e.target.value)} placeholder="Asset Code" className="min-h-[40px] rounded-xl border border-slate-700 bg-[#050816] px-3 font-mono text-slate-100" />
              <input value={assetOwner} onChange={(e) => setAssetOwner(e.target.value)} placeholder="Department / Owner" className="min-h-[40px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-slate-100" />
              <input value={assetLoc} onChange={(e) => setAssetLoc(e.target.value)} placeholder="Rack / Office" className="min-h-[40px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-slate-100" />
            </div>
          )}
          {qrKind === 'sms-action' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input value={smsPhone} onChange={(e) => setSmsPhone(e.target.value)} placeholder="+91..." className="min-h-[40px] rounded-xl border border-slate-700 bg-[#050816] px-3 font-mono text-slate-100" />
              <input value={smsMsg} onChange={(e) => setSmsMsg(e.target.value)} placeholder="Pre-filled SMS" className="min-h-[40px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-slate-100" />
            </div>
          )}
          {qrKind === 'email-action' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input value={emailAddr} onChange={(e) => setEmailAddr(e.target.value)} placeholder="Email Address" className="min-h-[40px] rounded-xl border border-slate-700 bg-[#050816] px-3 font-mono text-slate-100" />
              <input value={emailSubj} onChange={(e) => setEmailSubj(e.target.value)} placeholder="Subject" className="min-h-[40px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-slate-100" />
            </div>
          )}

          <ActionButton
            variant="primary"
            loading={running}
            onClick={() => void handleGenerateQrSheet()}
            icon={<QrCode className="w-4 h-4" />}
          >
            Generate Printable Vector QR PDF
          </ActionButton>
        </div>
      )}

      {/* TOOL 13: PDF INTERNAL OBJECT GRAPH & STREAM SIZE TREEMAP */}
      {activeToolId === 'pdfObjectSizeTreeMap' && (
        <div className="space-y-4 text-xs">
          <div className="flex flex-wrap gap-2">
            <ActionButton
              variant="primary"
              loading={running}
              onClick={() => void handleAnalyzeObjSizes()}
              icon={<BarChart3 className="w-4 h-4" />}
            >
              Analyze Internal Object Size Breakdown
            </ActionButton>
            {objReport && (
              <ActionButton
                variant="secondary"
                icon={<Download className="w-4 h-4" />}
                onClick={() =>
                  triggerFileDownload(
                    new TextEncoder().encode(JSON.stringify(objReport, null, 2)),
                    `${baseName}-object-treemap.json`,
                    'application/json'
                  )
                }
              >
                Export JSON
              </ActionButton>
            )}
          </div>
          {objReport && (
            <div className="rounded-xl border border-slate-800 bg-[#050816]/90 p-4 space-y-3">
              <p className="font-mono text-slate-300">
                Total File: <span className="text-cyan-300 font-bold">{formatBytes(objReport.fileBytes)}</span> ·{' '}
                <span className="text-slate-100 font-bold">{objReport.totalObjects}</span> Indirect Objects
              </p>
              <div className="space-y-2.5">
                {objReport.buckets.map((b) => (
                  <div key={b.category} className="space-y-1">
                    <div className="flex justify-between font-mono text-slate-200">
                      <span>
                        {b.category} ({b.objectCount} obj)
                      </span>
                      <span className="text-cyan-300">
                        {formatBytes(b.bytes)} · {b.percent}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-[#00E5FF] rounded-full"
                        style={{ width: `${Math.max(2, Math.min(100, b.percent))}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TOOL 14: DUPLEX STUDY FLASHCARDS PDF BUILDER */}
      {activeToolId === 'studyFlashcardsPdfBuilder' && (
        <div className="space-y-4 text-xs">
          <label className="block space-y-1.5">
            <span className="block text-slate-300 font-medium">Flashcard Deck Title</span>
            <input
              type="text"
              value={deckTitle}
              onChange={(e) => setDeckTitle(e.target.value)}
              className="block w-full sm:max-w-md min-h-[40px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-slate-100"
            />
          </label>
          <label className="block space-y-1.5">
            <span className="block text-slate-300 font-medium">
              Study Cards — one per line using <code className="text-cyan-300">Question :: Answer</code>
            </span>
            <textarea
              rows={6}
              value={deckText}
              onChange={(e) => setDeckText(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-[#050816] p-3 font-mono text-slate-100"
            />
          </label>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={mirrorDuplex}
                onChange={(e) => setMirrorDuplex(e.target.checked)}
                className="accent-[#00E5FF]"
              />
              <span>Mirror Answer columns horizontally for double-sided (long-edge flip) duplex printing</span>
            </label>
            <ActionButton
              variant="primary"
              loading={running}
              onClick={() => void handleGenerateFlashcards()}
              icon={<BookOpen className="w-4 h-4" />}
            >
              Build Duplex Study Flashcards PDF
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
