import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  PDFStream,
  PDFString,
  StandardFonts,
  rgb,
} from 'pdf-lib';
import type { PageSizePreset } from './pdfEngine';

const PRESET_DIMS: Record<PageSizePreset, { width: number; height: number }> = {
  A4: { width: 595.28, height: 841.89 },
  LETTER: { width: 612, height: 792 },
  LEGAL: { width: 612, height: 1008 },
  A5: { width: 419.53, height: 595.28 },
};

/* ============================================================================
 * TOOL 50: POSTER TILING & MULTI-PAGE BANNER SPLITTER
 * ========================================================================== */

export type PosterGridPreset = '2x2' | '3x3' | '2x1' | '1x2';

export interface PosterTileOptions {
  cols: number;
  rows: number;
  pageNumber?: number; // 1-based; defaults to 1
  targetPreset?: PageSizePreset;
  overlapPt?: number;
  drawCutMarks?: boolean;
  drawTileLabels?: boolean;
}

export interface PosterTileResult {
  bytes: Uint8Array;
  sourcePageNumber: number;
  cols: number;
  rows: number;
  totalTiles: number;
  tileWidthPt: number;
  tileHeightPt: number;
}

/**
 * Vector-splits a PDF page into an exact cols x rows grid of printable sheets
 * with optional overlap margins, corner crop marks, and row/col assembly labels.
 */
export async function tilePdfIntoPoster(
  buffer: Uint8Array,
  options: PosterTileOptions
): Promise<PosterTileResult> {
  const cols = Math.floor(options.cols);
  const rows = Math.floor(options.rows);
  if (cols < 1 || cols > 5 || rows < 1 || rows > 5 || cols * rows < 2) {
    throw new Error('Poster grid must be between 1×2 and 5×5 (at least 2 tiles).');
  }

  const srcDoc = await PDFDocument.load(buffer, { updateMetadata: false });
  const totalSrcPages = srcDoc.getPageCount();
  const pageNumber = Math.floor(options.pageNumber ?? 1);
  if (pageNumber < 1 || pageNumber > totalSrcPages) {
    throw new Error(`Page ${pageNumber} is out of bounds (document has ${totalSrcPages} page(s)).`);
  }

  const srcPage = srcDoc.getPage(pageNumber - 1);
  const { width: srcW, height: srcH } = srcPage.getSize();

  const preset = options.targetPreset ?? 'A4';
  const target = PRESET_DIMS[preset];
  const overlapPt = Math.min(48, Math.max(0, Math.round(options.overlapPt ?? 16)));
  const outerMargin = 24;
  const drawCutMarks = options.drawCutMarks !== false;
  const drawTileLabels = options.drawTileLabels !== false;

  // Compute uniform scale so the entire source page fills the assembled cols x rows inner canvas
  const usableTileW = target.width - outerMargin * 2 - overlapPt;
  const usableTileH = target.height - outerMargin * 2 - overlapPt;
  const assembledW = usableTileW * cols;
  const assembledH = usableTileH * rows;
  const scale = Math.min(assembledW / srcW, assembledH / srcH);
  const scaledSrcW = srcW * scale;
  const scaledSrcH = srcH * scale;

  // Center the scaled artwork inside the assembled poster grid
  const offsetX = (assembledW - scaledSrcW) / 2;
  const offsetY = (assembledH - scaledSrcH) / 2;

  const outDoc = await PDFDocument.create();
  const labelFont = await outDoc.embedFont(StandardFonts.Helvetica);

  const sliceSrcW = (usableTileW + overlapPt) / scale;
  const sliceSrcH = (usableTileH + overlapPt) / scale;

  for (let r = 0; r < rows; r += 1) {
    // Row 0 is TOP of the poster; PDF Y=0 is bottom
    const rowFromBottom = rows - 1 - r;
    for (let c = 0; c < cols; c += 1) {
      const tilePage = outDoc.addPage([target.width, target.height]);

      // Region of assembled poster covered by this tile
      const tileAssembledLeft = c * usableTileW - overlapPt / 2;
      const tileAssembledBottom = rowFromBottom * usableTileH - overlapPt / 2;

      // Convert into source page coordinates, clamped to source page bounds
      const clipLeft = Math.max(0, (tileAssembledLeft - offsetX) / scale);
      const clipBottom = Math.max(0, (tileAssembledBottom - offsetY) / scale);
      const clipRight = Math.min(srcW, clipLeft + sliceSrcW);
      const clipTop = Math.min(srcH, clipBottom + sliceSrcH);

      if (clipRight > clipLeft + 0.5 && clipTop > clipBottom + 0.5) {
        const embeddedSlice = await outDoc.embedPage(srcPage, {
          left: clipLeft,
          bottom: clipBottom,
          right: clipRight,
          top: clipTop,
        });

        const drawX = outerMargin + (clipLeft * scale + offsetX - tileAssembledLeft);
        const drawY = outerMargin + (clipBottom * scale + offsetY - tileAssembledBottom);

        tilePage.drawPage(embeddedSlice, {
          x: drawX,
          y: drawY,
          xScale: scale,
          yScale: scale,
        });
      }

      if (drawCutMarks) {
        const markLen = 12;
        const leftX = outerMargin;
        const rightX = target.width - outerMargin;
        const bottomY = outerMargin;
        const topY = target.height - outerMargin;
        const guideColor = rgb(0.45, 0.52, 0.62);

        // Dashed printable boundary box
        tilePage.drawRectangle({
          x: leftX,
          y: bottomY,
          width: rightX - leftX,
          height: topY - bottomY,
          borderColor: guideColor,
          borderWidth: 0.6,
          borderDashArray: [4, 4],
          opacity: 0.65,
        });

        // 4 corner registration ticks
        const corners: Array<[number, number, number, number]> = [
          [leftX - markLen, bottomY, leftX - 2, bottomY],
          [leftX, bottomY - markLen, leftX, bottomY - 2],
          [rightX + 2, bottomY, rightX + markLen, bottomY],
          [rightX, bottomY - markLen, rightX, bottomY - 2],
          [leftX - markLen, topY, leftX - 2, topY],
          [leftX, topY + 2, leftX, topY + markLen],
          [rightX + 2, topY, rightX + markLen, topY],
          [rightX, topY + 2, rightX, topY + markLen],
        ];
        for (const [x1, y1, x2, y2] of corners) {
          tilePage.drawLine({
            start: { x: x1, y: y1 },
            end: { x: x2, y: y2 },
            thickness: 0.75,
            color: rgb(0.25, 0.32, 0.42),
          });
        }
      }

      if (drawTileLabels) {
        const tileIndex = r * cols + c + 1;
        const caption = `Tile ${tileIndex}/${cols * rows} · Row ${r + 1}, Col ${c + 1} · Overlap ${overlapPt}pt`;
        tilePage.drawText(caption, {
          x: outerMargin,
          y: 8,
          size: 8,
          font: labelFont,
          color: rgb(0.35, 0.42, 0.52),
        });
      }
    }
  }

  const outBytes = await outDoc.save({ useObjectStreams: true });
  return {
    bytes: outBytes,
    sourcePageNumber: pageNumber,
    cols,
    rows,
    totalTiles: cols * rows,
    tileWidthPt: target.width,
    tileHeightPt: target.height,
  };
}

/* ============================================================================
 * TOOL 51: PAGE BACKGROUND, COLOR TINT & PRINTABLE STATIONERY TEMPLATES
 * ========================================================================== */

export type StationeryTemplateKind =
  | 'solid-tint'
  | 'lined'
  | 'graph-grid'
  | 'dot-grid'
  | 'cornell'
  | 'formal-border';

export type PaperTintPreset = 'white' | 'warm-sepia' | 'soft-cream' | 'blueprint-ice' | 'mint-ledger';

const PAPER_TINTS: Record<PaperTintPreset, [number, number, number]> = {
  white: [1, 1, 1],
  'warm-sepia': [0.976, 0.945, 0.886],
  'soft-cream': [0.992, 0.98, 0.945],
  'blueprint-ice': [0.935, 0.968, 0.996],
  'mint-ledger': [0.942, 0.984, 0.955],
};

function drawTemplatePatternOnPage(
  page: ReturnType<PDFDocument['addPage']>,
  template: StationeryTemplateKind,
  tint: PaperTintPreset,
  spacingPt: number,
  drawBorder: boolean
): void {
  const { width, height } = page.getSize();
  const [tr, tg, tb] = PAPER_TINTS[tint] ?? PAPER_TINTS.white;

  // 1. Background paper tint fill
  if (tint !== 'white') {
    page.drawRectangle({
      x: 0,
      y: 0,
      width,
      height,
      color: rgb(tr, tg, tb),
    });
  }

  const step = Math.min(40, Math.max(12, Math.round(spacingPt || 22)));
  const lineCol = rgb(0.76, 0.81, 0.88);
  const accentCol = rgb(0.84, 0.45, 0.48);
  const margin = 42;

  if (template === 'lined') {
    for (let y = height - 76; y >= margin; y -= step) {
      page.drawLine({
        start: { x: margin, y },
        end: { x: width - margin, y },
        thickness: 0.65,
        color: lineCol,
      });
    }
    // Left vertical margin rule
    page.drawLine({
      start: { x: margin + 32, y: margin },
      end: { x: margin + 32, y: height - margin },
      thickness: 0.8,
      color: accentCol,
      opacity: 0.65,
    });
  } else if (template === 'graph-grid') {
    for (let x = margin; x <= width - margin; x += step) {
      const major = Math.round((x - margin) / step) % 5 === 0;
      page.drawLine({
        start: { x, y: margin },
        end: { x, y: height - margin },
        thickness: major ? 0.75 : 0.4,
        color: major ? rgb(0.64, 0.72, 0.82) : lineCol,
      });
    }
    for (let y = margin; y <= height - margin; y += step) {
      const major = Math.round((y - margin) / step) % 5 === 0;
      page.drawLine({
        start: { x: margin, y },
        end: { x: width - margin, y },
        thickness: major ? 0.75 : 0.4,
        color: major ? rgb(0.64, 0.72, 0.82) : lineCol,
      });
    }
  } else if (template === 'dot-grid') {
    const dotCol = rgb(0.58, 0.64, 0.74);
    for (let y = margin; y <= height - margin; y += step) {
      for (let x = margin; x <= width - margin; x += step) {
        page.drawCircle({
          x,
          y,
          size: 0.9,
          color: dotCol,
        });
      }
    }
  } else if (template === 'cornell') {
    const headerY = height - 86;
    const summaryY = 128;
    const cueX = Math.round(width * 0.31);
    const frameCol = rgb(0.32, 0.42, 0.56);

    // Outer frame & section dividers
    page.drawRectangle({
      x: margin,
      y: margin,
      width: width - margin * 2,
      height: height - margin * 2,
      borderColor: frameCol,
      borderWidth: 1,
    });
    page.drawLine({ start: { x: margin, y: headerY }, end: { x: width - margin, y: headerY }, thickness: 1, color: frameCol });
    page.drawLine({ start: { x: margin, y: summaryY }, end: { x: width - margin, y: summaryY }, thickness: 1, color: frameCol });
    page.drawLine({ start: { x: cueX, y: summaryY }, end: { x: cueX, y: headerY }, thickness: 1, color: frameCol });

    // Notes area horizontal guide lines
    for (let y = headerY - step; y > summaryY + 6; y -= step) {
      page.drawLine({
        start: { x: cueX + 8, y },
        end: { x: width - margin - 8, y },
        thickness: 0.5,
        color: lineCol,
      });
    }
  } else if (template === 'formal-border' || drawBorder) {
    page.drawRectangle({
      x: 24,
      y: 24,
      width: width - 48,
      height: height - 48,
      borderColor: rgb(0.18, 0.28, 0.44),
      borderWidth: 1.5,
    });
    page.drawRectangle({
      x: 30,
      y: 30,
      width: width - 60,
      height: height - 60,
      borderColor: rgb(0.45, 0.55, 0.7),
      borderWidth: 0.6,
    });
  }

  if (drawBorder && template !== 'formal-border') {
    page.drawRectangle({
      x: 24,
      y: 24,
      width: width - 48,
      height: height - 48,
      borderColor: rgb(0.22, 0.32, 0.48),
      borderWidth: 1.1,
    });
  }
}

export interface PageTemplateOptions {
  template: StationeryTemplateKind;
  tint: PaperTintPreset;
  spacingPt?: number;
  drawBorder?: boolean;
}

/**
 * Applies a vector background tint, stationery pattern, or formal double border
 * UNDERNEATH existing PDF page content so original text remains fully selectable and sharp.
 */
export async function applyBackgroundOrTemplateToPdf(
  buffer: Uint8Array,
  options: PageTemplateOptions
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const srcDoc = await PDFDocument.load(buffer, { updateMetadata: false });
  const outDoc = await PDFDocument.create();
  const srcPages = srcDoc.getPages();

  for (const srcPage of srcPages) {
    const { width, height } = srcPage.getSize();
    const outPage = outDoc.addPage([width, height]);
    drawTemplatePatternOnPage(
      outPage,
      options.template,
      options.tint,
      options.spacingPt ?? 22,
      Boolean(options.drawBorder)
    );
    const hasContent = srcPage.node.Contents() !== undefined;
    if (hasContent) {
      const embedded = await outDoc.embedPage(srcPage);
      outPage.drawPage(embedded, { x: 0, y: 0, width, height });
    }
  }

  const bytes = await outDoc.save({ useObjectStreams: true });
  return { bytes, pageCount: srcPages.length };
}

/**
 * Generates a brand-new multi-page printable stationery PDF completely offline
 * (Ruled Lined, Graph Grid, Dot Grid, Cornell Study Notes, or Formal Bordered Sheet).
 */
export async function generateStationeryTemplatePdf(options: {
  template: StationeryTemplateKind;
  tint: PaperTintPreset;
  preset: PageSizePreset;
  pageCount: number;
  spacingPt?: number;
  headerTitle?: string;
}): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const count = Math.min(30, Math.max(1, Math.floor(options.pageCount || 1)));
  const dims = PRESET_DIMS[options.preset ?? 'A4'];
  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  const cleanTitle = (options.headerTitle ?? '').replace(/[^\x20-\x7E]/g, '').trim();

  for (let i = 0; i < count; i += 1) {
    const page = doc.addPage([dims.width, dims.height]);
    drawTemplatePatternOnPage(
      page,
      options.template,
      options.tint,
      options.spacingPt ?? 22,
      options.template === 'formal-border'
    );

    if (cleanTitle) {
      page.drawText(cleanTitle, {
        x: 46,
        y: dims.height - 62,
        size: 12,
        font: bold,
        color: rgb(0.2, 0.28, 0.4),
      });
    }

    if (options.template === 'cornell') {
      page.drawText('TOPIC / DATE:', {
        x: 48,
        y: dims.height - 76,
        size: 8.5,
        font: bold,
        color: rgb(0.32, 0.42, 0.56),
      });
      page.drawText('CUES & QUESTIONS', {
        x: 48,
        y: dims.height - 102,
        size: 8,
        font: bold,
        color: rgb(0.38, 0.48, 0.62),
      });
      page.drawText('NOTES', {
        x: Math.round(dims.width * 0.31) + 10,
        y: dims.height - 102,
        size: 8,
        font: bold,
        color: rgb(0.38, 0.48, 0.62),
      });
      page.drawText('SUMMARY', {
        x: 48,
        y: 112,
        size: 8,
        font: bold,
        color: rgb(0.38, 0.48, 0.62),
      });
    }

    page.drawText(`Page ${i + 1} of ${count}`, {
      x: dims.width - 96,
      y: 22,
      size: 8,
      font: regular,
      color: rgb(0.42, 0.48, 0.58),
    });
  }

  doc.setTitle(cleanTitle || `PocketPDF ${options.template} Stationery`);
  const bytes = await doc.save({ useObjectStreams: true });
  return { bytes, pageCount: count };
}

/* ============================================================================
 * TOOL 52: PDF OBJECT STRUCTURE INSPECTOR & ISO 32000 /PageLabels EDITOR
 * ========================================================================== */

export interface PdfObjectSummaryItem {
  ref: string;
  category: 'Catalog' | 'Page' | 'Font' | 'Image' | 'Stream' | 'Annot' | 'Metadata' | 'Dictionary' | 'Other';
  typeName: string;
  subtypeName: string;
  streamBytes: number;
  keys: string[];
}

export interface PdfFontInventoryItem {
  ref: string;
  baseFont: string;
  subtype: string;
  encoding: string;
  embedded: boolean;
}

export interface PdfObjectStructureReport {
  pdfVersion: string;
  totalBytes: number;
  pageCount: number;
  totalObjects: number;
  categoryCounts: Record<string, number>;
  fonts: PdfFontInventoryItem[];
  objects: PdfObjectSummaryItem[];
  pageLabels: PdfPageLabelRange[];
}

export type PageLabelStyle = 'D' | 'r' | 'R' | 'a' | 'A' | 'none';

export interface PdfPageLabelRange {
  startPage: number; // 1-based page index where this range begins
  style: PageLabelStyle;
  prefix: string;
  startNumber: number;
}

function pdfObjStr(val: unknown): string {
  if (!val) return '';
  if (val instanceof PDFString) return val.decodeText();
  if (val instanceof PDFName) return val.decodeText();
  return String(val).replace(/^\//, '');
}

/**
 * Reads ISO 32000 Catalog /PageLabels number tree into editable 1-based ranges.
 */
export async function inspectPdfPageLabels(buffer: Uint8Array): Promise<PdfPageLabelRange[]> {
  const doc = await PDFDocument.load(buffer, { ignoreEncryption: true, updateMetadata: false });
  const plDict = doc.catalog.lookup(PDFName.of('PageLabels'));
  if (!(plDict instanceof PDFDict)) return [];

  const nums = plDict.lookup(PDFName.of('Nums'));
  if (!(nums instanceof PDFArray)) return [];

  const ranges: PdfPageLabelRange[] = [];
  for (let i = 0; i + 1 < nums.size(); i += 2) {
    const idxObj = nums.get(i);
    const dictObj = doc.context.lookup(nums.get(i + 1));
    if (!(idxObj instanceof PDFNumber) || !(dictObj instanceof PDFDict)) continue;

    const rawStyle = pdfObjStr(dictObj.get(PDFName.of('S')));
    const style: PageLabelStyle =
      rawStyle === 'D' || rawStyle === 'r' || rawStyle === 'R' || rawStyle === 'a' || rawStyle === 'A'
        ? rawStyle
        : 'none';
    const prefix = pdfObjStr(dictObj.get(PDFName.of('P')));
    const stObj = dictObj.get(PDFName.of('St'));
    const startNumber = stObj instanceof PDFNumber ? stObj.asNumber() : 1;

    ranges.push({
      startPage: idxObj.asNumber() + 1,
      style,
      prefix,
      startNumber,
    });
  }

  return ranges.sort((a, b) => a.startPage - b.startPage);
}

/**
 * Writes standard ISO 32000-1 §12.4.2 /PageLabels into the PDF Catalog so readers
 * display Roman front-matter (i, ii) and custom prefixed numbering natively.
 */
export async function setPdfPageLabels(
  buffer: Uint8Array,
  ranges: PdfPageLabelRange[]
): Promise<{ bytes: Uint8Array; rangeCount: number }> {
  if (!ranges || ranges.length === 0) {
    throw new Error('Provide at least one Page Label range (starting at Page 1).');
  }

  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  const pageCount = doc.getPageCount();

  const sorted = [...ranges].sort((a, b) => a.startPage - b.startPage);
  if (sorted[0].startPage !== 1) {
    throw new Error('The first Page Label range must start at Page 1 (ISO 32000 requirement).');
  }

  const seenStarts = new Set<number>();
  const numsArray = PDFArray.withContext(doc.context);

  for (const r of sorted) {
    const startPage = Math.floor(r.startPage);
    if (startPage < 1 || startPage > pageCount) {
      throw new Error(`Label start page ${startPage} is out of bounds (1–${pageCount}).`);
    }
    if (seenStarts.has(startPage)) {
      throw new Error(`Duplicate label start page ${startPage}. Each range must begin on a unique page.`);
    }
    seenStarts.add(startPage);

    const entryDict = doc.context.obj({});
    entryDict.set(PDFName.of('Type'), PDFName.of('PageLabel'));
    if (r.style !== 'none') {
      entryDict.set(PDFName.of('S'), PDFName.of(r.style));
    }
    if (r.prefix && r.prefix.length > 0) {
      entryDict.set(PDFName.of('P'), PDFString.of(r.prefix));
    }
    const startNum = Math.max(1, Math.floor(r.startNumber || 1));
    if (startNum !== 1) {
      entryDict.set(PDFName.of('St'), PDFNumber.of(startNum));
    }

    numsArray.push(PDFNumber.of(startPage - 1));
    numsArray.push(entryDict);
  }

  const pageLabelsDict = doc.context.obj({});
  pageLabelsDict.set(PDFName.of('Nums'), numsArray);
  doc.catalog.set(PDFName.of('PageLabels'), pageLabelsDict);

  const bytes = await doc.save({ useObjectStreams: true });
  return { bytes, rangeCount: sorted.length };
}

/**
 * Inspects every indirect PDF object, font dictionary, stream size, and /PageLabels tree.
 */
export async function inspectPdfObjectStructure(
  buffer: Uint8Array
): Promise<PdfObjectStructureReport> {
  const headerSlice = new TextDecoder('latin1').decode(buffer.subarray(0, 32));
  const pdfVersion = headerSlice.match(/%PDF-(\d+\.\d+)/)?.[1] ?? 'Unknown';

  const doc = await PDFDocument.load(buffer, { ignoreEncryption: true, updateMetadata: false });
  const pageCount = doc.getPageCount();
  const categoryCounts: Record<string, number> = {};
  const fonts: PdfFontInventoryItem[] = [];
  const objects: PdfObjectSummaryItem[] = [];

  for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
    let category: PdfObjectSummaryItem['category'] = 'Other';
    let typeName = '';
    let subtypeName = '';
    let streamBytes = 0;
    let keys: string[] = [];

    const dict =
      obj instanceof PDFDict
        ? obj
        : obj instanceof PDFRawStream || obj instanceof PDFStream
          ? obj.dict
          : null;

    if (obj instanceof PDFRawStream) {
      streamBytes = obj.contents.byteLength;
    } else if (obj instanceof PDFStream) {
      streamBytes = obj.getContents().byteLength;
    }

    if (dict) {
      typeName = pdfObjStr(dict.get(PDFName.of('Type')));
      subtypeName = pdfObjStr(dict.get(PDFName.of('Subtype')));
      keys = Array.from(dict.keys()).map((k) => k.decodeText()).slice(0, 10);

      if (typeName === 'Catalog') category = 'Catalog';
      else if (typeName === 'Page' || typeName === 'Pages') category = 'Page';
      else if (typeName === 'Font' || typeName === 'FontDescriptor') category = 'Font';
      else if (subtypeName === 'Image') category = 'Image';
      else if (typeName === 'Annot') category = 'Annot';
      else if (typeName === 'Metadata' || subtypeName === 'XML') category = 'Metadata';
      else if (streamBytes > 0) category = 'Stream';
      else category = 'Dictionary';

      if (typeName === 'Font') {
        const baseFont = pdfObjStr(dict.get(PDFName.of('BaseFont'))) || '(Unnamed Font)';
        const encoding = pdfObjStr(dict.get(PDFName.of('Encoding'))) || 'Built-in';
        let embedded = false;
        const fdRef = dict.get(PDFName.of('FontDescriptor'));
        const fd = fdRef instanceof PDFRef ? doc.context.lookup(fdRef) : fdRef;
        if (fd instanceof PDFDict) {
          embedded =
            fd.has(PDFName.of('FontFile')) ||
            fd.has(PDFName.of('FontFile2')) ||
            fd.has(PDFName.of('FontFile3'));
        }
        fonts.push({
          ref: ref.toString(),
          baseFont,
          subtype: subtypeName || 'Unknown',
          encoding,
          embedded,
        });
      }
    }

    categoryCounts[category] = (categoryCounts[category] ?? 0) + 1;
    objects.push({
      ref: ref.toString(),
      category,
      typeName: typeName || '-',
      subtypeName: subtypeName || '-',
      streamBytes,
      keys,
    });
  }

  const pageLabels = await inspectPdfPageLabels(buffer);

  return {
    pdfVersion,
    totalBytes: buffer.byteLength,
    pageCount,
    totalObjects: objects.length,
    categoryCounts,
    fonts,
    objects,
    pageLabels,
  };
}
