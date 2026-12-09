import { zipSync } from 'fflate';
import {
  PDFArray,
  PDFBool,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFStream,
  PDFString,
  StandardFonts,
  degrees,
  rgb,
} from 'pdf-lib';
import { encodeQrMatrix } from './pdfEngineV33';
import { setPdfBookmarks } from './pdfEngineV31';

function sanitizeWinAnsi(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2192/g, '->')
    .replace(/\u20B9/g, 'Rs.')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ');
}

function pdfValToStr(val: unknown): string {
  if (val instanceof PDFString || val instanceof PDFHexString) return val.decodeText();
  if (val instanceof PDFName) return val.decodeText();
  if (val instanceof PDFNumber) return String(val.asNumber());
  return '';
}

function csvEscape(val: string | number): string {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function wrapLinesByWidth(
  text: string,
  maxWidth: number,
  measure: (s: string) => number
): string[] {
  const words = sanitizeWinAnsi(text).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (measure(candidate) <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

/* ============================================================================
 * PART 7 · TOOL 1: LOGICAL PDF /PageLabels ROMAN/ALPHA/PREFIX NUMBERING STUDIO
 * ========================================================================== */

export type V52PageLabelStyle = 'D' | 'r' | 'R' | 'a' | 'A' | 'none';

export interface PageLabelRangeRule {
  startPage: number; // 1-based physical page
  style: V52PageLabelStyle;
  prefix?: string;
  startNumber?: number; // default 1
}

export async function inspectLogicalPageLabels(
  buffer: Uint8Array
): Promise<PageLabelRangeRule[]> {
  const doc = await PDFDocument.load(buffer, { updateMetadata: false, ignoreEncryption: true });
  const plDict = doc.catalog.lookupMaybe(PDFName.of('PageLabels'), PDFDict);
  if (!plDict) return [];
  const nums = plDict.lookupMaybe(PDFName.of('Nums'), PDFArray);
  if (!nums) return [];

  const rules: PageLabelRangeRule[] = [];
  for (let i = 0; i + 1 < nums.size(); i += 2) {
    const idxObj = nums.get(i);
    const dictObj = doc.context.lookupMaybe(nums.get(i + 1), PDFDict);
    if (!(idxObj instanceof PDFNumber) || !dictObj) continue;
    const sName = pdfValToStr(dictObj.get(PDFName.of('S')));
    const style: V52PageLabelStyle =
      sName === 'D' || sName === 'r' || sName === 'R' || sName === 'a' || sName === 'A'
        ? sName
        : 'none';
    const prefix = pdfValToStr(dictObj.get(PDFName.of('P')));
    const stObj = dictObj.get(PDFName.of('St'));
    const startNumber = stObj instanceof PDFNumber ? stObj.asNumber() : 1;
    rules.push({
      startPage: idxObj.asNumber() + 1,
      style,
      prefix: prefix || undefined,
      startNumber,
    });
  }
  return rules.sort((a, b) => a.startPage - b.startPage);
}

export async function applyLogicalPageLabels(
  buffer: Uint8Array,
  ranges: PageLabelRangeRule[]
): Promise<{ bytes: Uint8Array; appliedRanges: number }> {
  if (!ranges || ranges.length === 0) {
    throw new Error('Provide at least one logical page label range.');
  }
  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  const totalPages = doc.getPageCount();

  // Normalize, deduplicate by startPage, and sort ascending
  const byStart = new Map<number, PageLabelRangeRule>();
  for (const r of ranges) {
    const p = Math.max(1, Math.min(totalPages, Math.floor(r.startPage)));
    byStart.set(p, {
      startPage: p,
      style: r.style,
      prefix: r.prefix?.trim() || undefined,
      startNumber: Math.max(1, Math.floor(r.startNumber ?? 1)),
    });
  }
  // ISO 32000 requires a range entry starting at page index 0 (physical page 1)
  if (!byStart.has(1)) {
    byStart.set(1, { startPage: 1, style: 'D', startNumber: 1 });
  }
  const sorted = Array.from(byStart.values()).sort((a, b) => a.startPage - b.startPage);

  const numsArr = doc.context.obj([]);
  for (const rule of sorted) {
    const labelDict = doc.context.obj({});
    if (rule.style !== 'none') {
      labelDict.set(PDFName.of('S'), PDFName.of(rule.style));
    }
    if (rule.prefix) {
      labelDict.set(PDFName.of('P'), PDFString.of(rule.prefix));
    }
    if (rule.startNumber && rule.startNumber > 1) {
      labelDict.set(PDFName.of('St'), PDFNumber.of(rule.startNumber));
    }
    numsArr.push(PDFNumber.of(rule.startPage - 1));
    numsArr.push(labelDict);
  }

  const pageLabelsDict = doc.context.obj({ Nums: numsArr });
  doc.catalog.set(PDFName.of('PageLabels'), pageLabelsDict);

  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return { bytes, appliedRanges: sorted.length };
}

/* ============================================================================
 * PART 7 · TOOL 2: PDF VIEWER PREFERENCES & OPEN-LAYOUT CONFIGURATOR
 * ========================================================================== */

export type PdfPageLayoutMode =
  | 'SinglePage'
  | 'OneColumn'
  | 'TwoColumnLeft'
  | 'TwoColumnRight'
  | 'TwoPageLeft'
  | 'TwoPageRight';

export type PdfPageModeOption = 'UseNone' | 'UseOutlines' | 'UseThumbs' | 'FullScreen';
export type PdfDuplexPrintOption = 'Simplex' | 'DuplexFlipShortEdge' | 'DuplexFlipLongEdge';

export interface ViewerPreferencesConfig {
  pageLayout: PdfPageLayoutMode;
  pageMode: PdfPageModeOption;
  direction: 'L2R' | 'R2L';
  duplex: PdfDuplexPrintOption;
  displayDocTitle: boolean;
  fitWindow: boolean;
  centerWindow: boolean;
  hideToolbar: boolean;
  hideMenubar: boolean;
}

export async function inspectPdfViewerPreferences(
  buffer: Uint8Array
): Promise<ViewerPreferencesConfig> {
  const doc = await PDFDocument.load(buffer, { updateMetadata: false, ignoreEncryption: true });
  const vp = doc.catalog.lookupMaybe(PDFName.of('ViewerPreferences'), PDFDict);
  const readBool = (key: string) => {
    const v = vp?.get(PDFName.of(key));
    return v instanceof PDFBool ? v.asBoolean() : false;
  };
  const layout = pdfValToStr(doc.catalog.get(PDFName.of('PageLayout'))) as PdfPageLayoutMode;
  const mode = pdfValToStr(doc.catalog.get(PDFName.of('PageMode'))) as PdfPageModeOption;
  const dir = pdfValToStr(vp?.get(PDFName.of('Direction'))) === 'R2L' ? 'R2L' : 'L2R';
  const dup = pdfValToStr(vp?.get(PDFName.of('Duplex'))) as PdfDuplexPrintOption;

  return {
    pageLayout: layout || 'OneColumn',
    pageMode: mode || 'UseNone',
    direction: dir,
    duplex:
      dup === 'DuplexFlipShortEdge' || dup === 'DuplexFlipLongEdge' ? dup : 'Simplex',
    displayDocTitle: readBool('DisplayDocTitle'),
    fitWindow: readBool('FitWindow'),
    centerWindow: readBool('CenterWindow'),
    hideToolbar: readBool('HideToolbar'),
    hideMenubar: readBool('HideMenubar'),
  };
}

export async function applyPdfViewerPreferences(
  buffer: Uint8Array,
  config: ViewerPreferencesConfig
): Promise<{ bytes: Uint8Array }> {
  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  doc.catalog.set(PDFName.of('PageLayout'), PDFName.of(config.pageLayout));
  doc.catalog.set(PDFName.of('PageMode'), PDFName.of(config.pageMode));

  const vp = doc.context.obj({
    Direction: PDFName.of(config.direction),
    Duplex: PDFName.of(config.duplex),
    DisplayDocTitle: config.displayDocTitle ? PDFBool.True : PDFBool.False,
    FitWindow: config.fitWindow ? PDFBool.True : PDFBool.False,
    CenterWindow: config.centerWindow ? PDFBool.True : PDFBool.False,
    HideToolbar: config.hideToolbar ? PDFBool.True : PDFBool.False,
    HideMenubar: config.hideMenubar ? PDFBool.True : PDFBool.False,
  });
  doc.catalog.set(PDFName.of('ViewerPreferences'), vp);

  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return { bytes };
}

/* ============================================================================
 * PART 7 · TOOL 3: MULTI-PDF BATCH WATERMARK & BATES ZIP STAMPER
 * ========================================================================== */

export interface BatchStampOptions {
  watermarkText?: string;
  watermarkOpacity?: number;
  enableBates?: boolean;
  batesPrefix?: string;
  batesStart?: number;
  batesDigits?: number;
}

export interface BatchStampManifestEntry {
  originalName: string;
  outputName: string;
  pageCount: number;
  batesRange: string | null;
  sha256: string;
  bytes: number;
}

export async function batchStampPdfsToZip(
  files: Array<{ name: string; bytes: Uint8Array }>,
  options: BatchStampOptions
): Promise<{ zipBytes: Uint8Array; entries: BatchStampManifestEntry[]; totalPages: number }> {
  if (!files || files.length === 0) {
    throw new Error('Load at least one PDF file to batch stamp.');
  }
  const wmText = sanitizeWinAnsi((options.watermarkText ?? '').trim());
  const enableBates = Boolean(options.enableBates);
  if (!wmText && !enableBates) {
    throw new Error('Enable watermark text or Bates numbering before running batch stamp.');
  }

  const opacity = Math.min(0.85, Math.max(0.06, options.watermarkOpacity ?? 0.2));
  const batesPrefix = sanitizeWinAnsi(options.batesPrefix ?? 'BATCH-');
  const batesDigits = Math.max(3, Math.min(8, Math.floor(options.batesDigits ?? 5)));
  let nextBates = Math.max(1, Math.floor(options.batesStart ?? 1));

  const zipMap: Record<string, Uint8Array> = {};
  const entries: BatchStampManifestEntry[] = [];
  let totalPages = 0;

  for (let i = 0; i < files.length; i += 1) {
    const file = files[i];
    const doc = await PDFDocument.load(file.bytes, { updateMetadata: false });
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const mono = await doc.embedFont(StandardFonts.CourierBold);
    const pages = doc.getPages();
    const fileStartBates = nextBates;

    for (const page of pages) {
      const { width, height } = page.getSize();
      if (wmText) {
        const fontSize = Math.max(24, Math.min(54, Math.round(width * 0.075)));
        const tw = bold.widthOfTextAtSize(wmText, fontSize);
        const rad = (45 * Math.PI) / 180;
        page.drawText(wmText, {
          x: width / 2 - (tw / 2) * Math.cos(rad),
          y: height / 2 - (tw / 2) * Math.sin(rad),
          size: fontSize,
          font: bold,
          color: rgb(0.18, 0.26, 0.36),
          opacity,
          rotate: degrees(45),
        });
      }
      if (enableBates) {
        const stamp = `${batesPrefix}${String(nextBates).padStart(batesDigits, '0')}`;
        const sw = mono.widthOfTextAtSize(stamp, 9.5);
        page.drawRectangle({
          x: width - sw - 34,
          y: 16,
          width: sw + 12,
          height: 15,
          color: rgb(1, 1, 1),
          opacity: 0.88,
        });
        page.drawText(stamp, {
          x: width - sw - 28,
          y: 20,
          size: 9.5,
          font: mono,
          color: rgb(0.12, 0.16, 0.25),
        });
        nextBates += 1;
      }
    }

    const outBytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
    const cleanBase = file.name.replace(/\.pdf$/i, '').replace(/[^A-Za-z0-9._-]+/g, '_');
    const outputName = `${String(i + 1).padStart(2, '0')}_${cleanBase}-stamped.pdf`;
    zipMap[outputName] = outBytes;
    const batesRange = enableBates
      ? `${batesPrefix}${String(fileStartBates).padStart(batesDigits, '0')} -> ${batesPrefix}${String(nextBates - 1).padStart(batesDigits, '0')}`
      : null;

    entries.push({
      originalName: file.name,
      outputName,
      pageCount: pages.length,
      batesRange,
      sha256: await sha256Hex(outBytes),
      bytes: outBytes.byteLength,
    });
    totalPages += pages.length;
  }

  const manifestJson = JSON.stringify(
    {
      generatedBy: 'PocketPDF Batch Watermark & Bates Stamper',
      generatedAt: new Date().toISOString(),
      watermarkText: wmText || null,
      totalFiles: entries.length,
      totalPages,
      entries,
    },
    null,
    2
  );
  zipMap['batch-stamp-manifest.json'] = new TextEncoder().encode(manifestJson);

  const zipBytes = zipSync(zipMap, { level: 6 });
  return { zipBytes, entries, totalPages };
}

/* ============================================================================
 * PART 7 · TOOL 4: RUNNING HEADER, FOOTER & MARGIN ARTIFACT STRIPPER
 * ========================================================================== */

export interface HeaderFooterStripOptions {
  topPt: number;
  bottomPt: number;
  leftPt: number;
  rightPt: number;
  mode: 'whiteout-mask' | 'cropbox-trim';
  skipFirstPage?: boolean;
}

export async function stripHeaderFooterMargins(
  buffer: Uint8Array,
  options: HeaderFooterStripOptions
): Promise<{ bytes: Uint8Array; pagesProcessed: number }> {
  const top = Math.max(0, Math.min(240, options.topPt || 0));
  const bottom = Math.max(0, Math.min(240, options.bottomPt || 0));
  const left = Math.max(0, Math.min(180, options.leftPt || 0));
  const right = Math.max(0, Math.min(180, options.rightPt || 0));
  if (top + bottom + left + right <= 0) {
    throw new Error('Specify at least one non-zero Top, Bottom, Left, or Right margin band to strip.');
  }

  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  const pages = doc.getPages();
  let pagesProcessed = 0;

  pages.forEach((page, idx) => {
    if (options.skipFirstPage && idx === 0) return;
    const { width, height } = page.getSize();
    if (options.mode === 'cropbox-trim') {
      const nextW = Math.max(72, width - left - right);
      const nextH = Math.max(72, height - top - bottom);
      page.setCropBox(left, bottom, nextW, nextH);
    } else {
      if (top > 0) {
        page.drawRectangle({ x: 0, y: height - top, width, height: top, color: rgb(1, 1, 1) });
      }
      if (bottom > 0) {
        page.drawRectangle({ x: 0, y: 0, width, height: bottom, color: rgb(1, 1, 1) });
      }
      if (left > 0) {
        page.drawRectangle({ x: 0, y: 0, width: left, height, color: rgb(1, 1, 1) });
      }
      if (right > 0) {
        page.drawRectangle({ x: width - right, y: 0, width: right, height, color: rgb(1, 1, 1) });
      }
    }
    pagesProcessed += 1;
  });

  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return { bytes, pagesProcessed };
}

/* ============================================================================
 * PART 7 · TOOL 5: VECTOR DOT-GRID, GRAPH, ISOMETRIC, MUSIC & CORNELL PAPER
 * ========================================================================== */

export type VectorStationeryKind =
  | 'dot-grid'
  | 'graph-mm'
  | 'isometric'
  | 'music-staff'
  | 'cornell-notes'
  | 'lined-ruled';

export interface StationeryPaperSpec {
  template: VectorStationeryKind;
  pageSize: 'A4' | 'Letter' | 'A5';
  pageCount: number;
  spacingMm: number; // 4..12mm
  titleHeader?: string;
}

const PAPER_DIMS_PT: Record<StationeryPaperSpec['pageSize'], [number, number]> = {
  A4: [595.28, 841.89],
  Letter: [612, 792],
  A5: [419.53, 595.28],
};

export async function generateVectorStationeryPdf(
  spec: StationeryPaperSpec
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const count = Math.max(1, Math.min(20, Math.floor(spec.pageCount || 1)));
  const spacingPt = Math.max(10, Math.min(36, (spec.spacingMm || 5) * (72 / 25.4)));
  const [w, h] = PAPER_DIMS_PT[spec.pageSize] ?? PAPER_DIMS_PT.A4;

  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const margin = 32;
  const topBound = spec.titleHeader?.trim() ? h - 54 : h - margin;

  for (let p = 0; p < count; p += 1) {
    const page = doc.addPage([w, h]);
    if (spec.titleHeader?.trim()) {
      page.drawText(sanitizeWinAnsi(spec.titleHeader.trim()), {
        x: margin,
        y: h - 34,
        size: 11,
        font: bold,
        color: rgb(0.22, 0.28, 0.36),
      });
      page.drawText(`Page ${p + 1} of ${count}`, {
        x: w - margin - 54,
        y: h - 34,
        size: 8.5,
        font,
        color: rgb(0.45, 0.5, 0.58),
      });
    }

    if (spec.template === 'dot-grid') {
      for (let y = margin; y <= topBound; y += spacingPt) {
        for (let x = margin; x <= w - margin; x += spacingPt) {
          page.drawCircle({ x, y, size: 0.9, color: rgb(0.55, 0.62, 0.72) });
        }
      }
    } else if (spec.template === 'graph-mm') {
      let colIdx = 0;
      for (let x = margin; x <= w - margin; x += spacingPt) {
        const major = colIdx % 5 === 0;
        page.drawLine({
          start: { x, y: margin },
          end: { x, y: topBound },
          thickness: major ? 0.65 : 0.3,
          color: major ? rgb(0.55, 0.68, 0.78) : rgb(0.78, 0.85, 0.92),
        });
        colIdx += 1;
      }
      let rowIdx = 0;
      for (let y = margin; y <= topBound; y += spacingPt) {
        const major = rowIdx % 5 === 0;
        page.drawLine({
          start: { x: margin, y },
          end: { x: w - margin, y },
          thickness: major ? 0.65 : 0.3,
          color: major ? rgb(0.55, 0.68, 0.78) : rgb(0.78, 0.85, 0.92),
        });
        rowIdx += 1;
      }
    } else if (spec.template === 'isometric') {
      const dx = spacingPt * 1.4;
      const slope = Math.tan(Math.PI / 6); // 30 deg
      const col = rgb(0.72, 0.8, 0.88);
      for (let x = margin; x <= w - margin; x += dx) {
        page.drawLine({ start: { x, y: margin }, end: { x, y: topBound }, thickness: 0.35, color: col });
      }
      const spanX = w - margin * 2;
      for (let y0 = margin - spanX * slope; y0 <= topBound + spanX * slope; y0 += dx * 2 * slope) {
        const yEndUp = y0 + spanX * slope;
        const yEndDn = y0 - spanX * slope;
        if (yEndUp >= margin && y0 <= topBound) {
          page.drawLine({
            start: { x: margin, y: Math.max(margin, y0) },
            end: { x: w - margin, y: Math.min(topBound, yEndUp) },
            thickness: 0.35,
            color: col,
          });
        }
        if (y0 >= margin && yEndDn <= topBound) {
          page.drawLine({
            start: { x: margin, y: Math.min(topBound, y0) },
            end: { x: w - margin, y: Math.max(margin, yEndDn) },
            thickness: 0.35,
            color: col,
          });
        }
      }
    } else if (spec.template === 'music-staff') {
      const staffGap = 6.5;
      const blockStep = 64;
      for (let y = topBound - 18; y >= margin + 32; y -= blockStep) {
        for (let s = 0; s < 5; s += 1) {
          page.drawLine({
            start: { x: margin, y: y - s * staffGap },
            end: { x: w - margin, y: y - s * staffGap },
            thickness: 0.55,
            color: rgb(0.2, 0.24, 0.32),
          });
        }
      }
    } else if (spec.template === 'cornell-notes') {
      const cueX = margin + (w - margin * 2) * 0.28;
      const summaryY = margin + 108;
      page.drawRectangle({
        x: margin,
        y: margin,
        width: w - margin * 2,
        height: topBound - margin,
        borderColor: rgb(0.42, 0.52, 0.64),
        borderWidth: 0.9,
      });
      page.drawLine({
        start: { x: cueX, y: summaryY },
        end: { x: cueX, y: topBound },
        thickness: 0.85,
        color: rgb(0.82, 0.32, 0.38),
      });
      page.drawLine({
        start: { x: margin, y: summaryY },
        end: { x: w - margin, y: summaryY },
        thickness: 0.85,
        color: rgb(0.42, 0.52, 0.64),
      });
      page.drawText('CUES / QUESTIONS', { x: margin + 6, y: topBound - 14, size: 7.5, font: bold, color: rgb(0.45, 0.52, 0.6) });
      page.drawText('NOTES', { x: cueX + 8, y: topBound - 14, size: 7.5, font: bold, color: rgb(0.45, 0.52, 0.6) });
      page.drawText('SUMMARY', { x: margin + 6, y: summaryY - 14, size: 7.5, font: bold, color: rgb(0.45, 0.52, 0.6) });
      const lineStep = Math.max(18, spacingPt * 1.4);
      for (let y = topBound - 28; y > summaryY + 8; y -= lineStep) {
        page.drawLine({
          start: { x: cueX + 4, y },
          end: { x: w - margin - 4, y },
          thickness: 0.35,
          color: rgb(0.76, 0.82, 0.9),
        });
      }
    } else {
      // Lined ruled paper with left red margin
      const lineStep = Math.max(18, spacingPt * 1.4);
      const redX = margin + 46;
      page.drawLine({
        start: { x: redX, y: margin },
        end: { x: redX, y: topBound },
        thickness: 0.75,
        color: rgb(0.86, 0.38, 0.42),
      });
      for (let y = topBound; y >= margin; y -= lineStep) {
        page.drawLine({
          start: { x: margin, y },
          end: { x: w - margin, y },
          thickness: 0.4,
          color: rgb(0.74, 0.82, 0.9),
        });
      }
    }
  }

  doc.setTitle(`PocketPDF Vector ${spec.template} (${spec.pageSize})`);
  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return { bytes, pageCount: count };
}

/* ============================================================================
 * PART 7 · TOOL 6: SMART DE-HYPHENATED PLAIN TEXT & PARAGRAPH REFLOWER
 * ========================================================================== */

export interface CleanedPlainTextResult {
  cleanedText: string;
  originalLineCount: number;
  paragraphCount: number;
  wordCount: number;
  dehyphenatedCount: number;
  removedRepeatedHeaders: number;
}

export function cleanAndReflowExtractedPdfText(
  pagesText: string[],
  options?: { dehyphenate?: boolean; stripRepeatedHeaders?: boolean; reflowParagraphs?: boolean }
): CleanedPlainTextResult {
  const dehyphenate = options?.dehyphenate ?? true;
  const stripHeaders = options?.stripRepeatedHeaders ?? true;
  const reflow = options?.reflowParagraphs ?? true;

  const pageLines = pagesText.map((t) =>
    t.split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim())
  );
  const originalLineCount = pageLines.reduce((sum, arr) => sum + arr.length, 0);

  // Identify running headers/footers repeated on >= 60% of pages (when >= 3 pages)
  const repeatedEdges = new Set<string>();
  if (stripHeaders && pageLines.length >= 3) {
    const freq = new Map<string, number>();
    for (const lines of pageLines) {
      const nonEmpty = lines.filter(Boolean);
      const candidates = [nonEmpty[0], nonEmpty[nonEmpty.length - 1]].filter(Boolean) as string[];
      for (const c of new Set(candidates)) {
        if (c.length >= 3 && c.length <= 90) {
          freq.set(c, (freq.get(c) ?? 0) + 1);
        }
      }
    }
    const threshold = Math.ceil(pageLines.length * 0.6);
    for (const [text, cnt] of freq.entries()) {
      if (cnt >= threshold) repeatedEdges.add(text);
    }
  }

  let removedRepeatedHeaders = 0;
  let dehyphenatedCount = 0;
  const paragraphs: string[] = [];

  for (const lines of pageLines) {
    const filtered: string[] = [];
    for (const ln of lines) {
      if (ln && repeatedEdges.has(ln)) {
        removedRepeatedHeaders += 1;
        continue;
      }
      filtered.push(ln);
    }

    if (!reflow) {
      paragraphs.push(filtered.join('\n').trim());
      continue;
    }

    let buf = '';
    for (const ln of filtered) {
      if (!ln) {
        if (buf.trim()) {
          paragraphs.push(buf.trim());
          buf = '';
        }
        continue;
      }
      if (!buf) {
        buf = ln;
      } else if (dehyphenate && /[A-Za-z]-$/.test(buf) && /^[a-z]/.test(ln)) {
        buf = buf.slice(0, -1) + ln;
        dehyphenatedCount += 1;
      } else if (/[.!?:]$/.test(buf) && /^[A-Z0-9\u2022\-*]/.test(ln)) {
        paragraphs.push(buf.trim());
        buf = ln;
      } else {
        buf = `${buf} ${ln}`;
      }
    }
    if (buf.trim()) paragraphs.push(buf.trim());
  }

  const cleanedText = paragraphs.filter(Boolean).join('\n\n');
  const wordCount = cleanedText.trim() ? cleanedText.trim().split(/\s+/).length : 0;

  return {
    cleanedText,
    originalLineCount,
    paragraphCount: paragraphs.filter(Boolean).length,
    wordCount,
    dehyphenatedCount,
    removedRepeatedHeaders,
  };
}

/* ============================================================================
 * PART 7 · TOOL 7: CUSTOM KEYWORD / PATTERN AUDIT & HIGHLIGHT REPORT BUILDER
 * ========================================================================== */

export interface KeywordAuditMatch {
  keyword: string;
  pageNumber: number;
  snippet: string;
}

export interface KeywordAuditReport {
  totalMatches: number;
  countsByKeyword: Record<string, number>;
  matches: KeywordAuditMatch[];
  csv: string;
}

export function auditKeywordsAcrossPages(
  pages: Array<{ pageNumber: number; text: string }>,
  patterns: string[],
  options?: { useRegex?: boolean; caseSensitive?: boolean }
): KeywordAuditReport {
  const cleanPatterns = patterns.map((p) => p.trim()).filter(Boolean);
  if (cleanPatterns.length === 0) {
    throw new Error('Enter at least one keyword or regex pattern to audit.');
  }

  const countsByKeyword: Record<string, number> = {};
  const matches: KeywordAuditMatch[] = [];
  const flags = options?.caseSensitive ? 'g' : 'gi';

  for (const pat of cleanPatterns) {
    countsByKeyword[pat] = 0;
    const regex = options?.useRegex
      ? new RegExp(pat, flags)
      : new RegExp(pat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags);

    for (const page of pages) {
      regex.lastIndex = 0;
      let m: RegExpExecArray | null;
      let guard = 0;
      while ((m = regex.exec(page.text)) !== null && guard < 200) {
        guard += 1;
        if (m[0].length === 0) {
          regex.lastIndex += 1;
          continue;
        }
        const start = Math.max(0, m.index - 36);
        const end = Math.min(page.text.length, m.index + m[0].length + 48);
        const snippet = page.text.slice(start, end).replace(/\s+/g, ' ').trim();
        countsByKeyword[pat] += 1;
        matches.push({ keyword: pat, pageNumber: page.pageNumber, snippet });
      }
    }
  }

  const csvLines = [
    'Keyword,Page,ContextSnippet',
    ...matches.map((m) => [m.keyword, m.pageNumber, m.snippet].map(csvEscape).join(',')),
  ];

  return {
    totalMatches: matches.length,
    countsByKeyword,
    matches,
    csv: csvLines.join('\n'),
  };
}

/* ============================================================================
 * PART 7 · TOOL 8: COLOR SPACE, TRANSPARENCY & VECTOR/RASTER CONTENT AUDITOR
 * ========================================================================== */

export interface ColorSpaceAuditReport {
  pageCount: number;
  detectedColorSpaces: string[];
  hasCmyk: boolean;
  hasRgb: boolean;
  hasSpotSeparation: boolean;
  hasTransparencyExtGState: boolean;
  imageXObjectCount: number;
  formXObjectCount: number;
  shadingCount: number;
  printVerdict: string;
}

export async function auditPdfColorSpacesAndTransparency(
  buffer: Uint8Array
): Promise<ColorSpaceAuditReport> {
  const doc = await PDFDocument.load(buffer, { updateMetadata: false, ignoreEncryption: true });
  const rawText = new TextDecoder('latin1').decode(buffer);
  const spaces = new Set<string>();
  let imageXObjectCount = 0;
  let formXObjectCount = 0;
  let shadingCount = 0;
  let hasTransparencyExtGState = false;

  if (/\/DeviceRGB\b|\brg\b|\bRG\b/.test(rawText)) spaces.add('DeviceRGB');
  if (/\/DeviceCMYK\b|\bk\b|\bK\b/.test(rawText)) spaces.add('DeviceCMYK');
  if (/\/DeviceGray\b/.test(rawText)) spaces.add('DeviceGray');
  if (/\/ICCBased\b/.test(rawText)) spaces.add('ICCBased');
  if (/\/Separation\b|\/DeviceN\b/.test(rawText)) spaces.add('Separation/Spot');

  for (const page of doc.getPages()) {
    const res = page.node.lookupMaybe(PDFName.of('Resources'), PDFDict);
    if (!res) continue;

    const csDict = res.lookupMaybe(PDFName.of('ColorSpace'), PDFDict);
    if (csDict) {
      for (const [, val] of csDict.entries()) {
        const resolved = doc.context.lookup(val);
        if (resolved instanceof PDFName) {
          spaces.add(resolved.decodeText());
        } else if (resolved instanceof PDFArray && resolved.size() > 0) {
          const first = pdfValToStr(resolved.get(0));
          if (first) spaces.add(first);
        }
      }
    }

    const xObjs = res.lookupMaybe(PDFName.of('XObject'), PDFDict);
    if (xObjs) {
      for (const [, val] of xObjs.entries()) {
        const obj = doc.context.lookup(val);
        if (obj instanceof PDFRawStream || obj instanceof PDFStream) {
          const st = pdfValToStr(obj.dict.get(PDFName.of('Subtype')));
          if (st === 'Image') {
            imageXObjectCount += 1;
            const ics = pdfValToStr(obj.dict.get(PDFName.of('ColorSpace')));
            if (ics) spaces.add(ics);
          } else if (st === 'Form') {
            formXObjectCount += 1;
          }
        }
      }
    }

    const extGs = res.lookupMaybe(PDFName.of('ExtGState'), PDFDict);
    if (extGs) {
      for (const [, val] of extGs.entries()) {
        const gs = doc.context.lookupMaybe(val, PDFDict);
        if (!gs) continue;
        const ca = gs.get(PDFName.of('ca'));
        const CA = gs.get(PDFName.of('CA'));
        if (
          (ca instanceof PDFNumber && ca.asNumber() < 0.999) ||
          (CA instanceof PDFNumber && CA.asNumber() < 0.999)
        ) {
          hasTransparencyExtGState = true;
        }
      }
    }

    const shadings = res.lookupMaybe(PDFName.of('Shading'), PDFDict);
    if (shadings) shadingCount += shadings.entries().length;
  }

  const detectedColorSpaces = Array.from(spaces).sort();
  const hasCmyk = detectedColorSpaces.some((s) => /CMYK/i.test(s));
  const hasRgb = detectedColorSpaces.some((s) => /RGB/i.test(s));
  const hasSpotSeparation = detectedColorSpaces.some((s) => /Separation|Spot|DeviceN/i.test(s));

  const printVerdict = hasCmyk
    ? hasTransparencyExtGState
      ? 'CMYK Present with Live Transparency (Use PDF/X-4 RIP)'
      : 'Press-Ready CMYK Profile Detected'
    : hasRgb
      ? 'Digital RGB Color Space (Convert to CMYK or Grayscale for Offset Print)'
      : 'Monochrome / Grayscale Vector Output';

  return {
    pageCount: doc.getPageCount(),
    detectedColorSpaces,
    hasCmyk,
    hasRgb,
    hasSpotSeparation,
    hasTransparencyExtGState,
    imageXObjectCount,
    formXObjectCount,
    shadingCount,
    printVerdict,
  };
}

/* ============================================================================
 * PART 7 · TOOL 9: EMBEDDED IMAGE PIXEL DIMENSIONS & PRINT DPI AUDITOR
 * ========================================================================== */

export interface EmbeddedImageResolutionItem {
  objectId: string;
  widthPx: number;
  heightPx: number;
  bitsPerComponent: number;
  colorSpace: string;
  filter: string;
  encodedBytes: number;
  estimatedDpiOnA4: number;
  printQualityFlag: 'Print-Ready (300+ DPI)' | 'Web / Office (150-299 DPI)' | 'Low-Res (<150 DPI)';
}

export async function auditEmbeddedImageResolutions(
  buffer: Uint8Array
): Promise<{ totalImages: number; totalImageBytes: number; images: EmbeddedImageResolutionItem[] }> {
  const doc = await PDFDocument.load(buffer, { updateMetadata: false, ignoreEncryption: true });
  const images: EmbeddedImageResolutionItem[] = [];
  let totalImageBytes = 0;

  for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream || obj instanceof PDFStream)) continue;
    const subtype = pdfValToStr(obj.dict.get(PDFName.of('Subtype')));
    if (subtype !== 'Image') continue;

    const wObj = obj.dict.get(PDFName.of('Width'));
    const hObj = obj.dict.get(PDFName.of('Height'));
    const bpcObj = obj.dict.get(PDFName.of('BitsPerComponent'));
    const widthPx = wObj instanceof PDFNumber ? wObj.asNumber() : 0;
    const heightPx = hObj instanceof PDFNumber ? hObj.asNumber() : 0;
    const bitsPerComponent = bpcObj instanceof PDFNumber ? bpcObj.asNumber() : 8;
    const csRaw = obj.dict.get(PDFName.of('ColorSpace'));
    let colorSpace = pdfValToStr(csRaw);
    if (!colorSpace && csRaw instanceof PDFArray && csRaw.size() > 0) {
      colorSpace = pdfValToStr(csRaw.get(0));
    }
    const fRaw = obj.dict.get(PDFName.of('Filter'));
    let filter = pdfValToStr(fRaw);
    if (!filter && fRaw instanceof PDFArray) {
      filter = Array.from({ length: fRaw.size() }, (_, k) => pdfValToStr(fRaw.get(k))).join('+');
    }

    const encodedBytes =
      obj instanceof PDFRawStream ? obj.contents.byteLength : obj.getContentsSize();
    totalImageBytes += encodedBytes;

    // Estimate effective DPI if placed full-width across standard A4 printable width (7.2 inches)
    const estimatedDpiOnA4 = widthPx > 0 ? Math.round(widthPx / 7.2) : 0;
    const printQualityFlag =
      estimatedDpiOnA4 >= 300
        ? 'Print-Ready (300+ DPI)'
        : estimatedDpiOnA4 >= 150
          ? 'Web / Office (150-299 DPI)'
          : 'Low-Res (<150 DPI)';

    images.push({
      objectId: ref.toString(),
      widthPx,
      heightPx,
      bitsPerComponent,
      colorSpace: colorSpace || 'Unknown',
      filter: filter || 'Uncompressed',
      encodedBytes,
      estimatedDpiOnA4,
      printQualityFlag,
    });
  }

  return {
    totalImages: images.length,
    totalImageBytes,
    images: images.sort((a, b) => b.encodedBytes - a.encodedBytes),
  };
}

/* ============================================================================
 * PART 7 · TOOL 10: INTERACTIVE CHECKLIST & AUDIT SIGN-OFF ACROFORM BUILDER
 * ========================================================================== */

export interface ChecklistFormSpec {
  title: string;
  subtitle?: string;
  items: string[];
  mode: 'single-checkbox' | 'yes-no-na';
  includeSignOffBlock?: boolean;
}

export async function buildInteractiveChecklistAcroFormPdf(
  spec: ChecklistFormSpec
): Promise<{ bytes: Uint8Array; fieldCount: number; pageCount: number }> {
  const cleanItems = spec.items.map((s) => sanitizeWinAnsi(s.trim())).filter(Boolean);
  if (cleanItems.length === 0) {
    throw new Error('Provide at least one checklist item line.');
  }

  const doc = await PDFDocument.create();
  const form = doc.getForm();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  let page = doc.addPage([595.28, 841.89]);
  let y = 786;

  page.drawRectangle({ x: 36, y: y - 14, width: 523.28, height: 42, color: rgb(0.06, 0.11, 0.22) });
  page.drawText(sanitizeWinAnsi(spec.title || 'Interactive Audit Checklist').slice(0, 64), {
    x: 48,
    y: y + 8,
    size: 14,
    font: bold,
    color: rgb(1, 1, 1),
  });
  page.drawText(
    sanitizeWinAnsi(spec.subtitle || 'Interactive Offline AcroForm · Fillable in Any PDF Viewer').slice(0, 88),
    { x: 48, y: y - 7, size: 8.5, font: regular, color: rgb(0.72, 0.85, 0.96) }
  );
  y -= 44;

  // Column header
  page.drawText('#  Checklist Item', { x: 42, y, size: 9, font: bold, color: rgb(0.25, 0.32, 0.42) });
  if (spec.mode === 'yes-no-na') {
    page.drawText('YES', { x: 424, y, size: 8.5, font: bold, color: rgb(0.08, 0.55, 0.34) });
    page.drawText('NO', { x: 468, y, size: 8.5, font: bold, color: rgb(0.75, 0.2, 0.28) });
    page.drawText('N/A', { x: 510, y, size: 8.5, font: bold, color: rgb(0.4, 0.45, 0.55) });
  } else {
    page.drawText('DONE', { x: 492, y, size: 8.5, font: bold, color: rgb(0.05, 0.52, 0.68) });
  }
  y -= 10;
  page.drawLine({ start: { x: 36, y }, end: { x: 559, y }, thickness: 0.8, color: rgb(0.75, 0.8, 0.88) });
  y -= 24;

  let fieldCount = 0;

  for (const [idx, item] of cleanItems.entries()) {
    if (y < 118) {
      page = doc.addPage([595.28, 841.89]);
      y = 786;
    }
    page.drawText(`${idx + 1}. ${item.slice(0, 68)}`, {
      x: 42,
      y: y + 3,
      size: 10,
      font: regular,
      color: rgb(0.1, 0.14, 0.22),
    });

    if (spec.mode === 'yes-no-na') {
      const opts = [
        { suffix: 'yes', x: 426 },
        { suffix: 'no', x: 468 },
        { suffix: 'na', x: 512 },
      ];
      for (const o of opts) {
        const cb = form.createCheckBox(`item_${idx + 1}_${o.suffix}`);
        cb.addToPage(page, { x: o.x, y: y - 1, width: 14, height: 14 });
        fieldCount += 1;
      }
    } else {
      const cb = form.createCheckBox(`item_${idx + 1}_done`);
      cb.addToPage(page, { x: 498, y: y - 1, width: 15, height: 15 });
      fieldCount += 1;
    }

    page.drawLine({
      start: { x: 36, y: y - 8 },
      end: { x: 559, y: y - 8 },
      thickness: 0.35,
      color: rgb(0.86, 0.89, 0.94),
    });
    y -= 28;
  }

  if (spec.includeSignOffBlock ?? true) {
    if (y < 110) {
      page = doc.addPage([595.28, 841.89]);
      y = 760;
    }
    y -= 10;
    page.drawText('Auditor / Inspector Name:', { x: 42, y, size: 9.5, font: bold, color: rgb(0.15, 0.2, 0.3) });
    const nameField = form.createTextField('signoff_inspector_name');
    nameField.addToPage(page, { x: 185, y: y - 5, width: 175, height: 20 });
    fieldCount += 1;

    page.drawText('Date:', { x: 374, y, size: 9.5, font: bold, color: rgb(0.15, 0.2, 0.3) });
    const dateField = form.createTextField('signoff_date');
    dateField.addToPage(page, { x: 408, y: y - 5, width: 142, height: 20 });
    fieldCount += 1;

    y -= 34;
    page.drawText('Remarks / Notes:', { x: 42, y, size: 9.5, font: bold, color: rgb(0.15, 0.2, 0.3) });
    const notesField = form.createTextField('signoff_remarks');
    notesField.addToPage(page, { x: 185, y: y - 24, width: 365, height: 38 });
    fieldCount += 1;
  }

  doc.setTitle(sanitizeWinAnsi(spec.title || 'Interactive Checklist'));
  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return { bytes, fieldCount, pageCount: doc.getPageCount() };
}

/* ============================================================================
 * PART 7 · TOOL 11: AUTO-HEADING DETECTOR & /Outlines BOOKMARK WRITER
 * ========================================================================== */

export interface DetectedHeadingCandidate {
  title: string;
  pageNumber: number; // 1-based
  fontSize: number;
}

export function detectHeadingsFromSpatialLines(
  pages: Array<{ pageNumber: number; lines: Array<{ text: string; fontSize: number }> }>,
  minFontSizePt = 13.5
): DetectedHeadingCandidate[] {
  const found: DetectedHeadingCandidate[] = [];
  const seen = new Set<string>();
  for (const page of pages) {
    for (const line of page.lines) {
      const clean = line.text.trim();
      if (line.fontSize >= minFontSizePt && clean.length >= 3 && clean.length <= 120) {
        const key = `${page.pageNumber}:${clean.toLowerCase()}`;
        if (seen.has(key)) continue;
        seen.add(key);
        found.push({
          title: clean,
          pageNumber: page.pageNumber,
          fontSize: Number(line.fontSize.toFixed(1)),
        });
      }
    }
  }
  return found;
}

export async function writeAutoDetectedBookmarksToPdf(
  buffer: Uint8Array,
  candidates: Array<{ title: string; pageNumber: number }>
): Promise<{ bytes: Uint8Array; bookmarkCount: number }> {
  const valid = candidates
    .map((c) => ({ title: c.title.trim(), pageNumber: Math.max(1, Math.floor(c.pageNumber)) }))
    .filter((c) => c.title.length > 0);
  if (valid.length === 0) {
    throw new Error('Provide at least one bookmark heading to embed.');
  }
  const res = await setPdfBookmarks(buffer, valid);
  return { bytes: res.bytes, bookmarkCount: res.bookmarkCount };
}

/* ============================================================================
 * PART 7 · TOOL 12: PRINTABLE ICAL EVENT / ASSET TAG / QUICK-ACTION QR SHEET
 * ========================================================================== */

export type UtilityQrPayloadKind = 'ical-event' | 'asset-tag' | 'sms-action' | 'email-action';

export interface UtilityQrSheetInput {
  kind: UtilityQrPayloadKind;
  headline: string;
  subtitle: string;
  payload: string;
  repeatGrid: '1x1-card' | '2x4-labels';
}

export function formatUtilityQrPayload(params: {
  kind: UtilityQrPayloadKind;
  eventTitle?: string;
  eventDateYmd?: string;
  eventLocation?: string;
  assetCode?: string;
  assetOwner?: string;
  assetLocation?: string;
  phone?: string;
  message?: string;
  email?: string;
  subject?: string;
}): { headline: string; subtitle: string; payload: string } {
  if (params.kind === 'ical-event') {
    const dt = (params.eventDateYmd || '20261215').replace(/[^0-9]/g, '').slice(0, 8) || '20261215';
    const title = (params.eventTitle || 'Quarterly Review').trim();
    const loc = (params.eventLocation || 'Conference Room A').trim();
    const payload = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      `SUMMARY:${title}`,
      `DTSTART:${dt}T090000Z`,
      `DTEND:${dt}T100000Z`,
      `LOCATION:${loc}`,
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\n');
    return { headline: title, subtitle: `${dt} · ${loc}`, payload };
  }
  if (params.kind === 'asset-tag') {
    const code = (params.assetCode || 'AST-2026-0091').trim();
    const owner = (params.assetOwner || 'IT Operations').trim();
    const loc = (params.assetLocation || 'Pune Lab').trim();
    return {
      headline: code,
      subtitle: `${owner} · ${loc}`,
      payload: `ASSET|CODE=${code}|OWNER=${owner}|LOC=${loc}`,
    };
  }
  if (params.kind === 'sms-action') {
    const phone = (params.phone || '+919800000000').trim();
    const msg = (params.message || 'Hello from PocketPDF').trim();
    return {
      headline: `SMS ${phone}`,
      subtitle: msg.slice(0, 40),
      payload: `SMSTO:${phone}:${msg}`,
    };
  }
  const email = (params.email || 'desk@company.example').trim();
  const subject = (params.subject || 'Document Inquiry').trim();
  return {
    headline: email,
    subtitle: subject.slice(0, 40),
    payload: `mailto:${email}?subject=${encodeURIComponent(subject)}`,
  };
}

export async function generateUtilityQrCardOrSheetPdf(
  input: UtilityQrSheetInput
): Promise<{ bytes: Uint8Array; qrVersion: number; cardCount: number }> {
  const qr = encodeQrMatrix(input.payload);
  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  const page = doc.addPage([595.28, 841.89]);
  const cols = input.repeatGrid === '2x4-labels' ? 2 : 1;
  const rows = input.repeatGrid === '2x4-labels' ? 4 : 1;
  const margin = 32;
  const gap = 14;
  const cellW = (595.28 - margin * 2 - gap * (cols - 1)) / cols;
  const cellH = (841.89 - margin * 2 - gap * (rows - 1)) / rows;

  const drawQrInBox = (bx: number, by: number, bw: number, bh: number) => {
    page.drawRectangle({
      x: bx,
      y: by,
      width: bw,
      height: bh,
      color: rgb(0.99, 0.995, 1),
      borderColor: rgb(0.55, 0.65, 0.78),
      borderWidth: 0.9,
      borderDashArray: cols > 1 ? [3, 2] : undefined,
    });

    const qrSizePt = Math.min(bw * 0.48, bh * 0.68, 220);
    const modPt = qrSizePt / (qr.size + 4);
    const qx = cols === 1 ? bx + (bw - qrSizePt) / 2 : bx + 14;
    const qy = cols === 1 ? by + (bh - qrSizePt) / 2 + 12 : by + (bh - qrSizePt) / 2;

    for (let r = 0; r < qr.size; r += 1) {
      for (let c = 0; c < qr.size; c += 1) {
        if (qr.modules[r][c]) {
          page.drawRectangle({
            x: qx + (c + 2) * modPt,
            y: qy + (qr.size - 1 - r + 2) * modPt,
            width: modPt + 0.1,
            height: modPt + 0.1,
            color: rgb(0.05, 0.08, 0.16),
          });
        }
      }
    }

    const head = sanitizeWinAnsi(input.headline).slice(0, 32);
    const sub = sanitizeWinAnsi(input.subtitle).slice(0, 42);
    if (cols === 1) {
      const hw = bold.widthOfTextAtSize(head, 18);
      const sw = regular.widthOfTextAtSize(sub, 11);
      page.drawText(head, { x: bx + (bw - hw) / 2, y: by + bh - 56, size: 18, font: bold, color: rgb(0.06, 0.1, 0.2) });
      page.drawText(sub, { x: bx + (bw - sw) / 2, y: by + 64, size: 11, font: regular, color: rgb(0.3, 0.36, 0.46) });
    } else {
      const tx = qx + qrSizePt + 10;
      page.drawText(head.slice(0, 20), { x: tx, y: by + bh / 2 + 10, size: 10, font: bold, color: rgb(0.06, 0.1, 0.2) });
      page.drawText(sub.slice(0, 26), { x: tx, y: by + bh / 2 - 8, size: 8, font: regular, color: rgb(0.35, 0.42, 0.52) });
      page.drawText(input.kind.toUpperCase(), { x: tx, y: by + bh / 2 - 24, size: 7, font: bold, color: rgb(0.02, 0.58, 0.72) });
    }
  };

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const bx = margin + c * (cellW + gap);
      const by = 841.89 - margin - (r + 1) * cellH - r * gap;
      drawQrInBox(bx, by, cellW, cellH);
    }
  }

  doc.setTitle(`QR ${input.kind} - ${sanitizeWinAnsi(input.headline)}`);
  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return { bytes, qrVersion: qr.version, cardCount: cols * rows };
}

/* ============================================================================
 * PART 7 · TOOL 13: PDF INTERNAL OBJECT GRAPH & STREAM SIZE TREEMAP ANALYZER
 * ========================================================================== */

export interface ObjectSizeCategoryBucket {
  category: 'Images' | 'Fonts' | 'Page Content Streams' | 'Metadata & XMP' | 'Annotations & Forms' | 'Structure & Overhead';
  objectCount: number;
  bytes: number;
  percent: number;
}

export interface PdfObjectSizeBreakdownReport {
  fileBytes: number;
  totalObjects: number;
  buckets: ObjectSizeCategoryBucket[];
}

export async function analyzePdfObjectSizeTreeMap(
  buffer: Uint8Array
): Promise<PdfObjectSizeBreakdownReport> {
  const doc = await PDFDocument.load(buffer, { updateMetadata: false, ignoreEncryption: true });
  const map: Record<ObjectSizeCategoryBucket['category'], { objectCount: number; bytes: number }> = {
    Images: { objectCount: 0, bytes: 0 },
    Fonts: { objectCount: 0, bytes: 0 },
    'Page Content Streams': { objectCount: 0, bytes: 0 },
    'Metadata & XMP': { objectCount: 0, bytes: 0 },
    'Annotations & Forms': { objectCount: 0, bytes: 0 },
    'Structure & Overhead': { objectCount: 0, bytes: 0 },
  };

  let totalObjects = 0;
  let accountedBytes = 0;

  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    totalObjects += 1;
    let cat: ObjectSizeCategoryBucket['category'] = 'Structure & Overhead';
    let sz = 48;

    if (obj instanceof PDFRawStream || obj instanceof PDFStream) {
      sz = (obj instanceof PDFRawStream ? obj.contents.byteLength : obj.getContentsSize()) + 64;
      const type = pdfValToStr(obj.dict.get(PDFName.of('Type')));
      const subtype = pdfValToStr(obj.dict.get(PDFName.of('Subtype')));
      if (subtype === 'Image') cat = 'Images';
      else if (type === 'Metadata' || subtype === 'XML') cat = 'Metadata & XMP';
      else if (obj.dict.get(PDFName.of('Length1')) || /Font|CIDFont|Type1C/i.test(subtype)) {
        cat = 'Fonts';
      } else {
        cat = 'Page Content Streams';
      }
    } else if (obj instanceof PDFDict) {
      sz = obj.sizeInBytes();
      const type = pdfValToStr(obj.get(PDFName.of('Type')));
      if (type === 'Font' || type === 'FontDescriptor') cat = 'Fonts';
      else if (type === 'Annot' || obj.get(PDFName.of('FT'))) cat = 'Annotations & Forms';
      else if (type === 'Metadata') cat = 'Metadata & XMP';
    } else {
      sz = obj.sizeInBytes();
    }

    map[cat].objectCount += 1;
    map[cat].bytes += sz;
    accountedBytes += sz;
  }

  const denom = Math.max(1, accountedBytes);
  const buckets: ObjectSizeCategoryBucket[] = (
    Object.entries(map) as Array<[ObjectSizeCategoryBucket['category'], { objectCount: number; bytes: number }]>
  )
    .map(([category, v]) => ({
      category,
      objectCount: v.objectCount,
      bytes: v.bytes,
      percent: Number(((v.bytes / denom) * 100).toFixed(1)),
    }))
    .sort((a, b) => b.bytes - a.bytes);

  return {
    fileBytes: buffer.byteLength,
    totalObjects,
    buckets,
  };
}

/* ============================================================================
 * PART 7 · TOOL 14: DUPLEX STUDY FLASHCARDS PDF BUILDER (Q :: A PAIRS)
 * ========================================================================== */

export interface FlashcardPair {
  question: string;
  answer: string;
}

export function parseFlashcardPairs(rawText: string): FlashcardPair[] {
  const pairs: FlashcardPair[] = [];
  for (const line of rawText.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const sep = trimmed.includes('::') ? '::' : trimmed.includes('|') ? '|' : null;
    if (!sep) continue;
    const idx = trimmed.indexOf(sep);
    const question = trimmed.slice(0, idx).trim();
    const answer = trimmed.slice(idx + sep.length).trim();
    if (question && answer) {
      pairs.push({ question, answer });
    }
  }
  return pairs;
}

export async function generateDuplexFlashcardsPdf(
  pairs: FlashcardPair[],
  options?: { deckTitle?: string; mirrorBackForDuplex?: boolean }
): Promise<{ bytes: Uint8Array; cardCount: number; pageCount: number }> {
  if (!pairs || pairs.length === 0) {
    throw new Error('Add at least one "Question :: Answer" flashcard pair.');
  }
  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  const deckTitle = sanitizeWinAnsi(options?.deckTitle || 'Offline Study Deck');
  const mirrorBack = options?.mirrorBackForDuplex ?? true;

  const pageW = 595.28;
  const pageH = 841.89;
  const margin = 28;
  const cols = 2;
  const rows = 4;
  const perSheet = cols * rows;
  const cellW = (pageW - margin * 2) / cols;
  const cellH = (pageH - margin * 2) / rows;

  for (let start = 0; start < pairs.length; start += perSheet) {
    const slice = pairs.slice(start, start + perSheet);

    // Front Sheet (Questions)
    const frontPage = doc.addPage([pageW, pageH]);
    for (let i = 0; i < perSheet; i += 1) {
      const r = Math.floor(i / cols);
      const c = i % cols;
      const x = margin + c * cellW;
      const y = pageH - margin - (r + 1) * cellH;
      frontPage.drawRectangle({
        x,
        y,
        width: cellW,
        height: cellH,
        borderColor: rgb(0.65, 0.72, 0.82),
        borderWidth: 0.75,
        borderDashArray: [4, 3],
      });
      const card = slice[i];
      if (!card) continue;
      frontPage.drawText(`Q${start + i + 1} · ${deckTitle.slice(0, 24)}`, {
        x: x + 12,
        y: y + cellH - 22,
        size: 8,
        font: bold,
        color: rgb(0.02, 0.56, 0.72),
      });
      const lines = wrapLinesByWidth(card.question, cellW - 24, (s) => bold.widthOfTextAtSize(s, 11)).slice(0, 6);
      let cy = y + cellH - 48;
      for (const ln of lines) {
        frontPage.drawText(ln, { x: x + 12, y: cy, size: 11, font: bold, color: rgb(0.08, 0.12, 0.22) });
        cy -= 16;
      }
    }

    // Back Sheet (Answers — horizontally mirrored columns when duplex flip-long-edge is enabled!)
    const backPage = doc.addPage([pageW, pageH]);
    for (let i = 0; i < perSheet; i += 1) {
      const r = Math.floor(i / cols);
      const origCol = i % cols;
      const col = mirrorBack ? cols - 1 - origCol : origCol;
      const x = margin + col * cellW;
      const y = pageH - margin - (r + 1) * cellH;
      backPage.drawRectangle({
        x,
        y,
        width: cellW,
        height: cellH,
        color: rgb(0.97, 0.985, 1),
        borderColor: rgb(0.65, 0.72, 0.82),
        borderWidth: 0.75,
        borderDashArray: [4, 3],
      });
      const card = slice[i];
      if (!card) continue;
      backPage.drawText(`ANSWER #${start + i + 1}`, {
        x: x + 12,
        y: y + cellH - 22,
        size: 8,
        font: bold,
        color: rgb(0.06, 0.55, 0.36),
      });
      const lines = wrapLinesByWidth(card.answer, cellW - 24, (s) => regular.widthOfTextAtSize(s, 10)).slice(0, 7);
      let cy = y + cellH - 46;
      for (const ln of lines) {
        backPage.drawText(ln, { x: x + 12, y: cy, size: 10, font: regular, color: rgb(0.16, 0.2, 0.28) });
        cy -= 14;
      }
    }
  }

  doc.setTitle(`${deckTitle} — Duplex Flashcards`);
  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return { bytes, cardCount: pairs.length, pageCount: doc.getPageCount() };
}
