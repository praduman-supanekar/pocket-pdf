import React, { useEffect, useState } from 'react';
import {
  Accessibility,
  AlertCircle,
  CheckCircle2,
  CopyCheck,
  Download,
  Eye,
  FileJson,
  FolderArchive,
  Grid3x3,
  Ruler,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { convertPdfForEinkDyslexia } from '../core/browserPdfOps';
import {
  applyPrepressMarksAndGutter,
  auditPdfAccessibility,
  cloneAcroFormSchemaToPdf,
  createSampleFormPdf,
  createStepAndRepeatSheet,
  exportAcroFormSchema,
  fixPdfAccessibilityMetadata,
  inspectPdf,
  runAcroFormMailMergeToZip,
  type AccessibilityAuditReport,
  type AcroFormMailMergeResult,
  type EinkDyslexiaMode,
  type PageSizePreset,
} from '../core/pdfEngine';
import { createPrivacyReceipt, formatBytes, type PrivacyReceipt } from '../core/privacyProof';
import type { LoadedPdfFile, SessionReceiptEntry, ToastTone } from '../types/session';
import { triggerFileDownload, triggerPdfDownload } from '../utils/download';
import { PrivacyReceiptPanel } from './PrivacyReceiptPanel';
import type { ToolId } from './toolRegistry';
import { ActionButton } from './ui/ActionButton';

interface ToolsV40PrintFormsPanelsProps {
  activeToolId: ToolId;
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

const DEMO_MAIL_MERGE_CSV = `full_name,organization,reference_id,confirm_local_processing,include_audit_receipt
Aarav Kulkarni,Sahyadri FinTech,REF-2026-01,true,true
Meera Deshmukh,Deccan Legal LLP,REF-2026-02,true,true
Rohan Joshi,Konkan BioLabs,REF-2026-03,true,false`;

export const ToolsV40PrintFormsPanels: React.FC<ToolsV40PrintFormsPanelsProps> = ({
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

  // 7. Step-and-Repeat Business Card / Label Sheet
  const [srCols, setSrCols] = useState(2);
  const [srRows, setSrRows] = useState(4);
  const [srPreset, setSrPreset] = useState<PageSizePreset>('A4');
  const [srLandscape, setSrLandscape] = useState(false);
  const [srPageNum, setSrPageNum] = useState(1);
  const [srCutGuides, setSrCutGuides] = useState(true);

  // 8. Prepress Trim Marks, Bleed & Duplex Gutter
  const [bleedPt, setBleedPt] = useState(18);
  const [gutterPt, setGutterPt] = useState(18);
  const [duplexMirror, setDuplexMirror] = useState(true);
  const [trimMarks, setTrimMarks] = useState(true);
  const [regMarks, setRegMarks] = useState(true);

  // 9. AcroForm Batch Mail-Merge
  const [mergeCsv, setMergeCsv] = useState(DEMO_MAIL_MERGE_CSV);
  const [mergePrefix, setMergePrefix] = useState('filled-form');
  const [mergeNameField, setMergeNameField] = useState('full_name');
  const [mergeFlatten, setMergeFlatten] = useState(true);
  const [mergeResult, setMergeResult] = useState<AcroFormMailMergeResult | null>(null);

  // 10. AcroForm Schema Exporter & Cloner
  const [schemaJsonText, setSchemaJsonText] = useState('');

  // 11. Accessibility Inspector & Fixer
  const [a11yReport, setA11yReport] = useState<AccessibilityAuditReport | null>(null);
  const [a11yTitle, setA11yTitle] = useState('');
  const [a11yLang, setA11yLang] = useState('en-IN');
  const [a11yDisplayTitle, setA11yDisplayTitle] = useState(true);
  const [a11yMarkInfo, setA11yMarkInfo] = useState(true);
  const [a11yTabOrder, setA11yTabOrder] = useState(true);

  // 12. E-Ink & Dyslexia Reading Optimizer
  const [einkMode, setEinkMode] = useState<EinkDyslexiaMode>('dyslexia-cream');
  const [einkScale, setEinkScale] = useState(1.55);

  const baseName = primaryFile ? primaryFile.name.replace(/\.pdf$/i, '') : 'document';

  useEffect(() => {
    setError(null);
    setOutput(null);
    setMergeResult(null);
    if (activeToolId === 'accessibilityFixer' && primaryFile) {
      void auditPdfAccessibility(primaryFile.bytes)
        .then((rep) => {
          setA11yReport(rep);
          setA11yTitle(rep.documentTitle || baseName);
          if (rep.languageTag) setA11yLang(rep.languageTag);
        })
        .catch(() => setA11yReport(null));
    }
  }, [activeToolId, primaryFile, baseName]);

  const commitPdfResult = async (
    operation: string,
    inputBytes: Uint8Array,
    resultBytes: Uint8Array,
    filename: string,
    startTime: number,
    notes: string[]
  ) => {
    const outInfo = await inspectPdf(resultBytes);
    const receipt = await createPrivacyReceipt({
      operation,
      inputBuffers: [inputBytes],
      outputBuffer: resultBytes,
      inputPageCount: primaryFile?.inspection.pageCount ?? 0,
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
    onNotify('success', `${operation} Complete`, `${filename} generated 100% locally.`);
  };

  /* ---- Handlers ---- */

  const handleRunStepRepeat = async () => {
    if (!primaryFile) {
      setError('Load a PDF document first.');
      return;
    }
    setRunning(true);
    setError(null);
    setOutput(null);
    const t0 = performance.now();
    try {
      const res = await createStepAndRepeatSheet(primaryFile.bytes, {
        sourcePageNumber: srPageNum,
        cols: srCols,
        rows: srRows,
        targetPreset: srPreset,
        landscape: srLandscape,
        drawCutGuides: srCutGuides,
      });
      await commitPdfResult(
        'Step-and-Repeat Sheet',
        primaryFile.bytes,
        res.bytes,
        `${baseName}_${res.cols}x${res.rows}_sheet.pdf`,
        t0,
        [`Imposed ${res.copiesPerSheet} copies (${res.cols}×${res.rows}) on ${srPreset} sheet.`]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to build step-and-repeat sheet.');
    } finally {
      setRunning(false);
    }
  };

  const handleRunPrepress = async () => {
    if (!primaryFile) {
      setError('Load a PDF document first.');
      return;
    }
    setRunning(true);
    setError(null);
    setOutput(null);
    const t0 = performance.now();
    try {
      const res = await applyPrepressMarksAndGutter(primaryFile.bytes, {
        bleedPt,
        gutterPt,
        duplexMirror,
        drawTrimMarks: trimMarks,
        drawRegistrationMarks: regMarks,
      });
      await commitPdfResult(
        'Prepress Marks & Duplex Gutter',
        primaryFile.bytes,
        res.bytes,
        `${baseName}_prepress.pdf`,
        t0,
        [
          `Added ${res.bleedPt}pt bleed & ${res.gutterPt}pt ${duplexMirror ? 'mirrored duplex' : 'uniform'} gutter across ${res.pageCount} page(s).`,
        ]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to apply prepress marks.');
    } finally {
      setRunning(false);
    }
  };

  const handleLoadDemoAcroForm = async () => {
    const sampleBytes = await createSampleFormPdf();
    await onLoadCustomDemoPdfs([
      { name: 'pocketpdf-demo-acroform.pdf', bytes: sampleBytes, isDemo: true },
    ]);
    onNotify('success', 'Demo AcroForm Loaded', 'Ready for Mail-Merge or Schema Export.');
  };

  const handleRunMailMerge = async () => {
    setRunning(true);
    setError(null);
    setMergeResult(null);
    try {
      const templateBytes = primaryFile ? primaryFile.bytes : await createSampleFormPdf();
      const res = await runAcroFormMailMergeToZip(templateBytes, mergeCsv, {
        filenamePrefix: mergePrefix,
        filenameField: mergeNameField.trim() || undefined,
        flatten: mergeFlatten,
      });
      setMergeResult(res);
      onNotify(
        'success',
        'Batch Mail-Merge ZIP Ready',
        `Generated ${res.totalGenerated} filled PDF(s) + SHA-256 manifest locally.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Mail-merge failed.');
    } finally {
      setRunning(false);
    }
  };

  const handleExportSchema = async () => {
    if (!primaryFile) {
      setError('Load a PDF with AcroForm fields (or click "Load Demo AcroForm").');
      return;
    }
    setRunning(true);
    setError(null);
    try {
      const schema = await exportAcroFormSchema(primaryFile.bytes);
      setSchemaJsonText(JSON.stringify(schema, null, 2));
      onNotify(
        'success',
        'AcroForm Schema Exported',
        `Extracted ${schema.fields.length} interactive field definition(s) to JSON.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to export form schema.');
    } finally {
      setRunning(false);
    }
  };

  const handleCloneSchema = async () => {
    if (!primaryFile) {
      setError('Load a target PDF to receive the cloned AcroForm fields.');
      return;
    }
    if (!schemaJsonText.trim()) {
      setError('Export a schema or paste valid AcroForm JSON first.');
      return;
    }
    setRunning(true);
    setError(null);
    setOutput(null);
    const t0 = performance.now();
    try {
      const res = await cloneAcroFormSchemaToPdf(primaryFile.bytes, schemaJsonText);
      await commitPdfResult(
        'AcroForm Schema Cloner',
        primaryFile.bytes,
        res.bytes,
        `${baseName}_cloned_form.pdf`,
        t0,
        [
          `Cloned ${res.clonedCount} interactive field(s) onto target PDF (${res.skippedCount} skipped).`,
        ]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to clone AcroForm schema.');
    } finally {
      setRunning(false);
    }
  };

  const handleRunA11yFix = async () => {
    if (!primaryFile) {
      setError('Load a PDF document first.');
      return;
    }
    setRunning(true);
    setError(null);
    setOutput(null);
    const t0 = performance.now();
    try {
      const res = await fixPdfAccessibilityMetadata(primaryFile.bytes, {
        title: a11yTitle,
        languageTag: a11yLang,
        setDisplayDocTitle: a11yDisplayTitle,
        setMarkInfo: a11yMarkInfo,
        setPageTabOrder: a11yTabOrder,
      });
      setA11yReport(res.after);
      await commitPdfResult(
        'Accessibility (PDF-UA) Fixer',
        primaryFile.bytes,
        res.bytes,
        `${baseName}_accessible.pdf`,
        t0,
        [
          `Accessibility score improved: ${res.before.score}/100 → ${res.after.score}/100`,
          ...res.appliedFixes,
        ]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to apply accessibility fixes.');
    } finally {
      setRunning(false);
    }
  };

  const handleRunEinkDyslexia = async () => {
    if (!primaryFile) {
      setError('Load a PDF document first.');
      return;
    }
    setRunning(true);
    setError(null);
    setOutput(null);
    const t0 = performance.now();
    try {
      const res = await convertPdfForEinkDyslexia(primaryFile.bytes, {
        mode: einkMode,
        scale: einkScale,
      });
      await commitPdfResult(
        'E-Ink & Dyslexia Reading Optimizer',
        primaryFile.bytes,
        res.bytes,
        `${baseName}_${einkMode}.pdf`,
        t0,
        [`Converted ${res.pageCount} page(s) using "${einkMode}" profile locally.`]
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to optimize PDF for reading.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* 7. Step-and-Repeat Business Card / Label Sheet */}
      {activeToolId === 'stepAndRepeat' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {[
              { label: '2×4 Business Cards (8-Up)', c: 2, r: 4 },
              { label: '3×3 Stickers (9-Up)', c: 3, r: 3 },
              { label: '4×5 Address Labels (20-Up)', c: 4, r: 5 },
              { label: '2×5 Tickets (10-Up)', c: 2, r: 5 },
            ].map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setSrCols(p.c);
                  setSrRows(p.r);
                }}
                className={`min-h-[38px] px-3 rounded-xl border text-xs font-semibold transition-colors ${
                  srCols === p.c && srRows === p.r
                    ? 'border-[#00E5FF] bg-[#00E5FF]/15 text-[#00E5FF]'
                    : 'border-slate-800 bg-[#050816] text-slate-300 hover:border-slate-700'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <label className="space-y-1 text-slate-300">
              <span>Columns</span>
              <input
                type="number"
                min={1}
                max={8}
                value={srCols}
                onChange={(e) => setSrCols(Number(e.target.value) || 2)}
                className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm text-slate-100 font-mono"
              />
            </label>
            <label className="space-y-1 text-slate-300">
              <span>Rows</span>
              <input
                type="number"
                min={1}
                max={10}
                value={srRows}
                onChange={(e) => setSrRows(Number(e.target.value) || 4)}
                className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm text-slate-100 font-mono"
              />
            </label>
            <label className="space-y-1 text-slate-300">
              <span>Source Page #</span>
              <input
                type="number"
                min={1}
                max={primaryFile?.inspection.pageCount ?? 999}
                value={srPageNum}
                onChange={(e) => setSrPageNum(Number(e.target.value) || 1)}
                className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm text-slate-100 font-mono"
              />
            </label>
            <label className="space-y-1 text-slate-300">
              <span>Target Sheet</span>
              <select
                value={srPreset}
                onChange={(e) => setSrPreset(e.target.value as PageSizePreset)}
                className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm text-slate-100"
              >
                <option value="A4">A4</option>
                <option value="LETTER">US Letter</option>
                <option value="LEGAL">US Legal</option>
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={srCutGuides}
                onChange={(e) => setSrCutGuides(e.target.checked)}
                className="accent-[#00E5FF]"
              />
              <span>Draw dashed scissor cut guides</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={srLandscape}
                onChange={(e) => setSrLandscape(e.target.checked)}
                className="accent-[#00E5FF]"
              />
              <span>Landscape sheet</span>
            </label>
          </div>

          <div className="flex justify-end pt-2 border-t border-slate-800/80">
            <ActionButton
              variant="primary"
              size="lg"
              loading={running}
              icon={<Grid3x3 className="w-4 h-4" />}
              onClick={handleRunStepRepeat}
            >
              Generate {srCols * srRows}-Up Print Sheet
            </ActionButton>
          </div>
        </div>
      )}

      {/* 8. Prepress Trim Marks, Bleed & Duplex Gutter */}
      {activeToolId === 'prepressMarksGutter' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1 text-slate-300">
              <span>Bleed Expansion ({bleedPt} pt ≈ {(bleedPt * 0.353).toFixed(1)} mm)</span>
              <input
                type="range"
                min={0}
                max={36}
                step={3}
                value={bleedPt}
                onChange={(e) => setBleedPt(Number(e.target.value))}
                className="w-full accent-[#00E5FF]"
              />
            </label>
            <label className="space-y-1 text-slate-300">
              <span>Binding Gutter Shift ({gutterPt} pt ≈ {(gutterPt * 0.353).toFixed(1)} mm)</span>
              <input
                type="range"
                min={0}
                max={54}
                step={3}
                value={gutterPt}
                onChange={(e) => setGutterPt(Number(e.target.value))}
                className="w-full accent-[#00E5FF]"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={duplexMirror}
                onChange={(e) => setDuplexMirror(e.target.checked)}
                className="accent-[#00E5FF]"
              />
              <span>Mirror inner gutter for Duplex book binding (Odd right / Even left)</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={trimMarks}
                onChange={(e) => setTrimMarks(e.target.checked)}
                className="accent-[#00E5FF]"
              />
              <span>Corner Trim / Crop Marks</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={regMarks}
                onChange={(e) => setRegMarks(e.target.checked)}
                className="accent-[#00E5FF]"
              />
              <span>Registration Crosshairs</span>
            </label>
          </div>

          <div className="flex justify-end pt-2 border-t border-slate-800/80">
            <ActionButton
              variant="primary"
              size="lg"
              loading={running}
              icon={<Ruler className="w-4 h-4" />}
              onClick={handleRunPrepress}
            >
              Apply Prepress Marks & Gutter
            </ActionButton>
          </div>
        </div>
      )}

      {/* 9. AcroForm CSV/JSON Batch Mail-Merge Filler */}
      {activeToolId === 'acroFormMailMerge' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#050816]/80 px-3.5 py-2.5 text-xs text-slate-300">
            <span>
              {primaryFile
                ? `Active Template: ${primaryFile.name}`
                : 'No PDF loaded — will automatically use PocketPDF Demo AcroForm (or load your own).'}
            </span>
            <ActionButton
              variant="secondary"
              size="sm"
              icon={<Sparkles className="w-3.5 h-3.5" />}
              onClick={handleLoadDemoAcroForm}
            >
              Load Demo AcroForm
            </ActionButton>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <label className="space-y-1 text-slate-300">
              <span>Output Filename Prefix</span>
              <input
                type="text"
                value={mergePrefix}
                onChange={(e) => setMergePrefix(e.target.value)}
                className="w-full min-h-[40px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm text-slate-100"
              />
            </label>
            <label className="space-y-1 text-slate-300">
              <span>Column for Filename Slug</span>
              <input
                type="text"
                value={mergeNameField}
                onChange={(e) => setMergeNameField(e.target.value)}
                placeholder="FullName"
                className="w-full min-h-[40px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm text-slate-100"
              />
            </label>
            <div className="flex items-center pt-5">
              <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={mergeFlatten}
                  onChange={(e) => setMergeFlatten(e.target.checked)}
                  className="accent-[#00E5FF]"
                />
                <span>Flatten filled form fields</span>
              </label>
            </div>
          </div>

          <label className="block space-y-1 text-xs text-slate-300">
            <span>CSV or JSON Rows (Column headers must match PDF AcroForm field names)</span>
            <textarea
              rows={6}
              value={mergeCsv}
              onChange={(e) => setMergeCsv(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-[#050816] p-3 text-xs font-mono text-slate-100 focus:border-[#00E5FF] focus:outline-none"
            />
          </label>

          <div className="flex justify-end pt-2 border-t border-slate-800/80">
            <ActionButton
              variant="primary"
              size="lg"
              loading={running}
              icon={<FolderArchive className="w-4 h-4" />}
              onClick={handleRunMailMerge}
            >
              Run Batch Mail-Merge → ZIP
            </ActionButton>
          </div>

          {mergeResult && (
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/20 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-emerald-300">
                    {mergeResult.totalGenerated} Filled PDFs Packed ({formatBytes(mergeResult.zipBytes.byteLength)})
                  </p>
                  <p className="text-xs text-slate-300 font-mono">
                    Matched columns: {mergeResult.matchedColumns.join(', ') || 'None'}
                  </p>
                </div>
                <ActionButton
                  variant="primary"
                  size="sm"
                  icon={<Download className="w-4 h-4" />}
                  onClick={() =>
                    triggerFileDownload(
                      mergeResult.zipBytes,
                      `${mergePrefix}-batch.zip`,
                      'application/zip'
                    )
                  }
                >
                  Download Mail-Merge ZIP
                </ActionButton>
              </div>
              <ul className="divide-y divide-slate-800/80 text-xs font-mono text-slate-300">
                {mergeResult.reports.map((r) => (
                  <li key={r.filename} className="py-1.5 flex items-center justify-between gap-2">
                    <span className="truncate">{r.filename}</span>
                    <span className="text-slate-400 shrink-0">
                      {r.fieldsFilled} fields · {formatBytes(r.byteLength)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* 10. AcroForm Schema JSON Exporter & Layout Cloner */}
      {activeToolId === 'acroFormSchemaCloner' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <ActionButton
              variant="secondary"
              size="sm"
              icon={<Sparkles className="w-3.5 h-3.5" />}
              onClick={handleLoadDemoAcroForm}
            >
              Load Demo AcroForm
            </ActionButton>
            <ActionButton
              variant="secondary"
              size="sm"
              loading={running}
              icon={<FileJson className="w-3.5 h-3.5" />}
              onClick={handleExportSchema}
            >
              Export Active PDF Schema → JSON
            </ActionButton>
            {schemaJsonText.trim() && (
              <ActionButton
                variant="secondary"
                size="sm"
                icon={<Download className="w-3.5 h-3.5" />}
                onClick={() =>
                  triggerFileDownload(
                    new TextEncoder().encode(schemaJsonText),
                    `${baseName}-acroform-schema.json`,
                    'application/json'
                  )
                }
              >
                Download .json
              </ActionButton>
            )}
          </div>

          <label className="block space-y-1 text-xs text-slate-300">
            <span>AcroForm Field Schema JSON (Edit coordinates or paste onto a new target PDF)</span>
            <textarea
              rows={8}
              value={schemaJsonText}
              onChange={(e) => setSchemaJsonText(e.target.value)}
              placeholder='Click "Export Active PDF Schema" or paste pocketpdf.acroform.v1 JSON here...'
              className="w-full rounded-xl border border-slate-700 bg-[#050816] p-3 text-xs font-mono text-slate-100 focus:border-[#00E5FF] focus:outline-none"
            />
          </label>

          <div className="flex justify-end pt-2 border-t border-slate-800/80">
            <ActionButton
              variant="primary"
              size="lg"
              loading={running}
              icon={<CopyCheck className="w-4 h-4" />}
              onClick={handleCloneSchema}
            >
              Clone Schema Fields onto Active PDF
            </ActionButton>
          </div>
        </div>
      )}

      {/* 11. Accessibility (/StructTreeRoot / PDF-UA) Inspector & Fixer */}
      {activeToolId === 'accessibilityFixer' && (
        <div className="space-y-4">
          {a11yReport && (
            <div className="rounded-xl border border-slate-800 bg-[#050816]/85 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Accessibility className="w-5 h-5 text-[#00E5FF]" />
                  <span className="text-sm font-semibold text-slate-100">
                    PDF-UA Readiness Audit
                  </span>
                </div>
                <span
                  className={`font-mono font-bold tabular-nums text-base ${
                    a11yReport.score >= 80
                      ? 'text-emerald-400'
                      : a11yReport.score >= 50
                        ? 'text-amber-300'
                        : 'text-rose-400'
                  }`}
                >
                  {a11yReport.score} / 100
                </span>
              </div>
              <ul className="space-y-1.5 text-xs">
                {a11yReport.checks.map((chk) => (
                  <li
                    key={chk.id}
                    className="flex items-start justify-between gap-2 rounded-lg border border-slate-800/80 bg-[#0b1229]/60 px-3 py-2"
                  >
                    <div>
                      <p className="font-medium text-slate-200">{chk.label}</p>
                      <p className="text-slate-400">{chk.detail}</p>
                    </div>
                    <span
                      className={`font-mono uppercase text-[11px] shrink-0 ${
                        chk.status === 'pass'
                          ? 'text-emerald-400'
                          : chk.status === 'warn'
                            ? 'text-amber-300'
                            : 'text-rose-400'
                      }`}
                    >
                      {chk.status === 'pass' ? (
                        <CheckCircle2 className="w-4 h-4 inline" />
                      ) : (
                        chk.status
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="space-y-1 text-slate-300">
              <span>Accessible Document Title (/Info Title)</span>
              <input
                type="text"
                value={a11yTitle}
                onChange={(e) => setA11yTitle(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm text-slate-100"
              />
            </label>
            <label className="space-y-1 text-slate-300">
              <span>Document Language (/Catalog /Lang BCP-47)</span>
              <select
                value={a11yLang}
                onChange={(e) => setA11yLang(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm text-slate-100"
              >
                <option value="en-IN">en-IN (English — India)</option>
                <option value="en-US">en-US (English — US)</option>
                <option value="mr-IN">mr-IN (Marathi — मराठी)</option>
                <option value="hi-IN">hi-IN (Hindi — हिंदी)</option>
                <option value="ta-IN">ta-IN (Tamil — தமிழ்)</option>
                <option value="de-DE">de-DE (German)</option>
                <option value="fr-FR">fr-FR (French)</option>
              </select>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={a11yDisplayTitle}
                onChange={(e) => setA11yDisplayTitle(e.target.checked)}
                className="accent-[#00E5FF]"
              />
              <span>Enable /DisplayDocTitle</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={a11yMarkInfo}
                onChange={(e) => setA11yMarkInfo(e.target.checked)}
                className="accent-[#00E5FF]"
              />
              <span>Set /MarkInfo Marked</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={a11yTabOrder}
                onChange={(e) => setA11yTabOrder(e.target.checked)}
                className="accent-[#00E5FF]"
              />
              <span>Apply /Tabs /S structure reading order</span>
            </label>
          </div>

          <div className="flex justify-end pt-2 border-t border-slate-800/80">
            <ActionButton
              variant="primary"
              size="lg"
              loading={running}
              icon={<ShieldCheck className="w-4 h-4" />}
              onClick={handleRunA11yFix}
            >
              Apply Accessibility Fixes
            </ActionButton>
          </div>
        </div>
      )}

      {/* 12. High-Contrast E-Ink & Dyslexia Reading Optimizer */}
      {activeToolId === 'einkDyslexiaOptimizer' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {(
              [
                {
                  id: 'dyslexia-cream',
                  label: 'Dyslexia Warm Cream',
                  desc: 'Soft cream background reduces harsh white visual glare',
                  swatch: '#faf3e0',
                },
                {
                  id: 'dyslexia-pastel-blue',
                  label: 'Dyslexia Pastel Blue',
                  desc: 'Calming cool tint for extended reading sessions',
                  swatch: '#e8f3fc',
                },
                {
                  id: 'dyslexia-mint',
                  label: 'Dyslexia Soft Mint',
                  desc: 'Low-contrast green-tinted matte paper profile',
                  swatch: '#e9f8ee',
                },
                {
                  id: 'eink-crisp',
                  label: 'E-Ink Crisp Monochrome',
                  desc: 'Darkens faded text & whitens gray backgrounds for Kindle/Kobo',
                  swatch: '#ffffff',
                },
                {
                  id: 'high-contrast-dark-ink',
                  label: 'High-Contrast Dark Ink',
                  desc: 'Deep charcoal text on warm off-white for low-vision clarity',
                  swatch: '#fdfbf5',
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setEinkMode(opt.id)}
                className={`text-left rounded-xl border p-3.5 transition-colors flex items-start gap-3 ${
                  einkMode === opt.id
                    ? 'border-[#00E5FF] bg-[#00E5FF]/12 text-slate-50'
                    : 'border-slate-800 bg-[#050816]/80 text-slate-300 hover:border-slate-700'
                }`}
              >
                <span
                  className="w-6 h-6 rounded-md border border-slate-600 shrink-0 mt-0.5"
                  style={{ backgroundColor: opt.swatch }}
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm font-semibold">{opt.label}</p>
                  <p className="text-xs text-slate-400 mt-0.5">{opt.desc}</p>
                </div>
              </button>
            ))}
          </div>

          <label className="block space-y-1 text-xs text-slate-300 max-w-xs">
            <span>Render Clarity Scale ({einkScale.toFixed(2)}×)</span>
            <input
              type="range"
              min={1.1}
              max={2.1}
              step={0.15}
              value={einkScale}
              onChange={(e) => setEinkScale(Number(e.target.value))}
              className="w-full accent-[#00E5FF]"
            />
          </label>

          <div className="flex justify-end pt-2 border-t border-slate-800/80">
            <ActionButton
              variant="primary"
              size="lg"
              loading={running}
              icon={<Eye className="w-4 h-4" />}
              onClick={handleRunEinkDyslexia}
            >
              Optimize PDF for Reading
            </ActionButton>
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/45 bg-rose-950/35 px-4 py-3 text-sm text-rose-200 flex items-start gap-2.5"
        >
          <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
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
