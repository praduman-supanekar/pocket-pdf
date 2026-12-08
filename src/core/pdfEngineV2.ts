import {
  PDFCheckBox,
  PDFDocument,
  PDFDropdown,
  PDFPage,
  PDFRadioGroup,
  PDFTextField,
  StandardFonts,
  rgb,
} from 'pdf-lib';

export interface HeadersFootersOptions {
  headerLeft?: string;
  headerRight?: string;
  footerLeft?: string;
  footerRight?: string;
  fontSize?: number;
}

export type BatesPosition =
  | 'bottom-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'top-right'
  | 'top-left';

export interface BatesNumberingOptions {
  prefix?: string;
  startNumber?: number;
  digits?: number;
  position?: BatesPosition;
  fontSize?: number;
}

export type PageSizePreset = 'A4' | 'LETTER' | 'LEGAL' | 'A5';

export const PAGE_SIZE_PRESETS: Record<PageSizePreset, { width: number; height: number; label: string }> = {
  A4: { width: 595.28, height: 841.89, label: 'A4 (210 × 297 mm)' },
  LETTER: { width: 612, height: 792, label: 'US Letter (8.5 × 11 in)' },
  LEGAL: { width: 612, height: 1008, label: 'US Legal (8.5 × 14 in)' },
  A5: { width: 419.53, height: 595.28, label: 'A5 (148 × 210 mm)' },
};

export interface CropMargins {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface SplitBySizeChunk {
  index: number;
  pageRange: string;
  pageCount: number;
  byteLength: number;
  exceedsLimit: boolean;
  bytes: Uint8Array;
}

export interface VisualSignatureOptions {
  signaturePngBytes: Uint8Array;
  pageIndex: number;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
}

export interface AcroFormFieldInfo {
  name: string;
  type: 'text' | 'checkbox' | 'dropdown' | 'radio' | 'other';
  value: string | boolean | null;
  options?: string[];
}

export interface AcroFormFillResult {
  bytes: Uint8Array;
  fieldsFound: AcroFormFieldInfo[];
  filledCount: number;
  flattened: boolean;
}

export interface TocFileInput {
  name: string;
  bytes: Uint8Array;
}

export interface TocEntry {
  index: number;
  title: string;
  startPage: number;
  pageCount: number;
}

export interface AutoTocMergeResult {
  bytes: Uint8Array;
  entries: TocEntry[];
  tocPageCount: number;
  totalPageCount: number;
}

function hasDrawableContent(page: PDFPage): boolean {
  try {
    const contents = page.node.Contents();
    return contents !== undefined;
  } catch {
    return false;
  }
}

function interpolateTokens(template: string, pageNum: number, totalPages: number): string {
  return template
    .replace(/\{page\}/gi, String(pageNum))
    .replace(/\{total\}/gi, String(totalPages));
}

function formatDocumentTitle(filename: string): string {
  const withoutExt = filename.replace(/\.pdf$/i, '').trim();
  if (!withoutExt) return 'Untitled Document';
  return withoutExt.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * 11. Add custom headers and footers across all pages (supports {page} and {total} tokens).
 */
export async function addHeadersAndFooters(
  buffer: Uint8Array,
  options: HeadersFootersOptions
): Promise<Uint8Array> {
  const headerLeft = (options.headerLeft ?? '').trim();
  const headerRight = (options.headerRight ?? '').trim();
  const footerLeft = (options.footerLeft ?? '').trim();
  const footerRight = (options.footerRight ?? '').trim();

  if (!headerLeft && !headerRight && !footerLeft && !footerRight) {
    throw new Error('Provide at least one header or footer text field.');
  }

  const fontSize = Math.min(24, Math.max(7, options.fontSize ?? 10));
  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();
  const total = pages.length;
  const marginX = 36;
  const marginY = 24;
  const textColor = rgb(0.24, 0.29, 0.36);

  pages.forEach((page, idx) => {
    const pageNum = idx + 1;
    const { width, height } = page.getSize();
    const topY = height - marginY - fontSize;

    if (headerLeft) {
      const txt = interpolateTokens(headerLeft, pageNum, total);
      page.drawText(txt, { x: marginX, y: topY, size: fontSize, font, color: textColor });
    }
    if (headerRight) {
      const txt = interpolateTokens(headerRight, pageNum, total);
      const textW = font.widthOfTextAtSize(txt, fontSize);
      page.drawText(txt, {
        x: Math.max(marginX, width - marginX - textW),
        y: topY,
        size: fontSize,
        font,
        color: textColor,
      });
    }
    if (footerLeft) {
      const txt = interpolateTokens(footerLeft, pageNum, total);
      page.drawText(txt, { x: marginX, y: marginY, size: fontSize, font, color: textColor });
    }
    if (footerRight) {
      const txt = interpolateTokens(footerRight, pageNum, total);
      const textW = font.widthOfTextAtSize(txt, fontSize);
      page.drawText(txt, {
        x: Math.max(marginX, width - marginX - textW),
        y: marginY,
        size: fontSize,
        font,
        color: textColor,
      });
    }
  });

  return doc.save();
}

/**
 * 12. Stamp sequential Bates numbering (e.g. "CASE-000001") for legal & audit bundles.
 */
export async function addBatesNumbering(
  buffer: Uint8Array,
  options: BatesNumberingOptions = {}
): Promise<Uint8Array> {
  const prefix = (options.prefix ?? 'DOC-').trim();
  const startNumber = Math.max(0, Math.floor(options.startNumber ?? 1));
  const digits = Math.min(10, Math.max(1, Math.floor(options.digits ?? 6)));
  const position: BatesPosition = options.position ?? 'bottom-right';
  const fontSize = Math.min(20, Math.max(8, options.fontSize ?? 10));

  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  const font = await doc.embedFont(StandardFonts.CourierBold);
  const pages = doc.getPages();
  const marginX = 32;
  const marginY = 22;

  pages.forEach((page, idx) => {
    const seq = String(startNumber + idx).padStart(digits, '0');
    const stamp = `${prefix}${seq}`;
    const { width, height } = page.getSize();
    const textW = font.widthOfTextAtSize(stamp, fontSize);
    const textH = font.heightAtSize(fontSize);

    let x = width - marginX - textW;
    let y = marginY;

    switch (position) {
      case 'bottom-left':
        x = marginX;
        y = marginY;
        break;
      case 'bottom-center':
        x = (width - textW) / 2;
        y = marginY;
        break;
      case 'top-left':
        x = marginX;
        y = height - marginY - textH;
        break;
      case 'top-right':
        x = width - marginX - textW;
        y = height - marginY - textH;
        break;
      case 'bottom-right':
      default:
        x = width - marginX - textW;
        y = marginY;
        break;
    }

    // Subtle crisp backing box so Bates stamps remain legible over busy scans
    page.drawRectangle({
      x: x - 5,
      y: y - 3,
      width: textW + 10,
      height: textH + 6,
      color: rgb(0.97, 0.98, 0.99),
      borderColor: rgb(0.76, 0.81, 0.87),
      borderWidth: 0.6,
      opacity: 0.92,
    });

    page.drawText(stamp, {
      x,
      y,
      size: fontSize,
      font,
      color: rgb(0.08, 0.12, 0.2),
    });
  });

  return doc.save();
}

/**
 * 13. Standardize all pages to A4, LETTER, LEGAL, or A5, scaling & centering content proportionally.
 */
export async function resizePages(
  buffer: Uint8Array,
  preset: PageSizePreset
): Promise<Uint8Array> {
  const target = PAGE_SIZE_PRESETS[preset];
  if (!target) {
    throw new Error(`Unsupported page size preset "${String(preset)}". Use A4, LETTER, LEGAL, or A5.`);
  }

  const srcDoc = await PDFDocument.load(buffer, { updateMetadata: false });
  const outDoc = await PDFDocument.create();
  const srcPages = srcDoc.getPages();

  for (const srcPage of srcPages) {
    const { width: srcW, height: srcH } = srcPage.getSize();
    const outPage = outDoc.addPage([target.width, target.height]);

    if (srcW <= 0 || srcH <= 0 || !hasDrawableContent(srcPage)) {
      continue;
    }

    const embedded = await outDoc.embedPage(srcPage);
    const scale = Math.min(target.width / srcW, target.height / srcH);
    const drawW = srcW * scale;
    const drawH = srcH * scale;

    outPage.drawPage(embedded, {
      x: (target.width - drawW) / 2,
      y: (target.height - drawH) / 2,
      width: drawW,
      height: drawH,
    });
  }

  return outDoc.save();
}

/**
 * 14. Crop page margins in PDF points (72 pt = 1 inch) by updating each page's CropBox.
 */
export async function cropPages(buffer: Uint8Array, margins: CropMargins): Promise<Uint8Array> {
  const top = Number(margins.top) || 0;
  const right = Number(margins.right) || 0;
  const bottom = Number(margins.bottom) || 0;
  const left = Number(margins.left) || 0;

  if (top < 0 || right < 0 || bottom < 0 || left < 0) {
    throw new Error('Crop margins must be zero or positive numbers (in points).');
  }
  if (top === 0 && right === 0 && bottom === 0 && left === 0) {
    throw new Error('Specify at least one non-zero margin to crop.');
  }

  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  const pages = doc.getPages();

  pages.forEach((page, idx) => {
    const box = page.getCropBox();
    const newWidth = box.width - left - right;
    const newHeight = box.height - top - bottom;

    if (newWidth < 36 || newHeight < 36) {
      throw new Error(
        `Crop margins are too large for page ${idx + 1} (${Math.round(box.width)}×${Math.round(box.height)} pt).`
      );
    }

    page.setCropBox(box.x + left, box.y + bottom, newWidth, newHeight);
  });

  return doc.save();
}

/**
 * 15. Create a 2-Up or 4-Up slide handout layout on A4 sheets.
 */
export async function createNUpLayout(
  buffer: Uint8Array,
  pagesPerSheet: 2 | 4
): Promise<Uint8Array> {
  if (pagesPerSheet !== 2 && pagesPerSheet !== 4) {
    throw new Error('pagesPerSheet must be 2 or 4.');
  }

  const srcDoc = await PDFDocument.load(buffer, { updateMetadata: false });
  const srcPages = srcDoc.getPages();
  const outDoc = await PDFDocument.create();

  // 2-Up fits nicely side-by-side on A4 landscape; 4-Up fits 2x2 on A4 portrait
  const sheetW = pagesPerSheet === 2 ? PAGE_SIZE_PRESETS.A4.height : PAGE_SIZE_PRESETS.A4.width;
  const sheetH = pagesPerSheet === 2 ? PAGE_SIZE_PRESETS.A4.width : PAGE_SIZE_PRESETS.A4.height;
  const cols = 2;
  const rows = pagesPerSheet === 2 ? 1 : 2;
  const margin = 24;
  const gutter = 16;

  const cellW = (sheetW - margin * 2 - gutter * (cols - 1)) / cols;
  const cellH = (sheetH - margin * 2 - gutter * (rows - 1)) / rows;

  for (let i = 0; i < srcPages.length; i += pagesPerSheet) {
    const sheet = outDoc.addPage([sheetW, sheetH]);
    const group = srcPages.slice(i, i + pagesPerSheet);

    for (let slot = 0; slot < group.length; slot += 1) {
      const srcPage = group[slot];
      const col = slot % cols;
      const rowFromTop = Math.floor(slot / cols);
      const cellX = margin + col * (cellW + gutter);
      const cellY = sheetH - margin - (rowFromTop + 1) * cellH - rowFromTop * gutter;

      sheet.drawRectangle({
        x: cellX,
        y: cellY,
        width: cellW,
        height: cellH,
        borderColor: rgb(0.84, 0.87, 0.91),
        borderWidth: 0.6,
      });

      if (!hasDrawableContent(srcPage)) continue;

      const { width: srcW, height: srcH } = srcPage.getSize();
      if (srcW <= 0 || srcH <= 0) continue;

      const embedded = await outDoc.embedPage(srcPage);
      const pad = 4;
      const scale = Math.min((cellW - pad * 2) / srcW, (cellH - pad * 2) / srcH);
      const drawW = srcW * scale;
      const drawH = srcH * scale;

      sheet.drawPage(embedded, {
        x: cellX + (cellW - drawW) / 2,
        y: cellY + (cellH - drawH) / 2,
        width: drawW,
        height: drawH,
      });
    }
  }

  return outDoc.save();
}

/**
 * 16. Saddle-stitch booklet imposition: pads page count to multiple of 4 and pairs pages onto A4 landscape sheets.
 */
export async function createBookletImposition(buffer: Uint8Array): Promise<Uint8Array> {
  const srcDoc = await PDFDocument.load(buffer, { updateMetadata: false });
  const srcPages = srcDoc.getPages();
  const n = srcPages.length;
  if (n === 0) {
    throw new Error('Cannot impose an empty PDF.');
  }

  const padded = Math.max(4, Math.ceil(n / 4) * 4);
  const outDoc = await PDFDocument.create();

  const sheetW = PAGE_SIZE_PRESETS.A4.height; // 841.89
  const sheetH = PAGE_SIZE_PRESETS.A4.width; // 595.28
  const halfW = sheetW / 2;
  const pad = 14;

  // Build ordered [leftIndex, rightIndex] pairs for front & back of each physical folded sheet
  const sides: Array<[number, number]> = [];
  const physicalSheets = padded / 4;
  for (let s = 0; s < physicalSheets; s += 1) {
    const frontLeft = padded - 1 - 2 * s;
    const frontRight = 2 * s;
    const backLeft = 2 * s + 1;
    const backRight = padded - 2 - 2 * s;
    sides.push([frontLeft, frontRight]);
    sides.push([backLeft, backRight]);
  }

  const drawSlot = async (outPage: PDFPage, srcIndex: number, offsetX: number) => {
    if (srcIndex >= n) return; // Blank padding page
    const srcPage = srcPages[srcIndex];
    if (!hasDrawableContent(srcPage)) return;
    const { width: srcW, height: srcH } = srcPage.getSize();
    if (srcW <= 0 || srcH <= 0) return;

    const embedded = await outDoc.embedPage(srcPage);
    const scale = Math.min((halfW - pad * 2) / srcW, (sheetH - pad * 2) / srcH);
    const drawW = srcW * scale;
    const drawH = srcH * scale;

    outPage.drawPage(embedded, {
      x: offsetX + (halfW - drawW) / 2,
      y: (sheetH - drawH) / 2,
      width: drawW,
      height: drawH,
    });
  };

  for (const [leftIdx, rightIdx] of sides) {
    const sheet = outDoc.addPage([sheetW, sheetH]);
    // Faint center fold guide line
    sheet.drawLine({
      start: { x: halfW, y: 12 },
      end: { x: halfW, y: sheetH - 12 },
      thickness: 0.4,
      color: rgb(0.84, 0.87, 0.91),
    });

    await drawSlot(sheet, leftIdx, 0);
    await drawSlot(sheet, rightIdx, halfW);
  }

  return outDoc.save();
}

/**
 * 17. Interleave front-side and back-side scanner stacks (with optional reverse order for back pages).
 */
export async function interleavePdfs(
  frontBuffer: Uint8Array,
  backBuffer: Uint8Array,
  reverseBack = false
): Promise<Uint8Array> {
  const frontDoc = await PDFDocument.load(frontBuffer, { updateMetadata: false });
  const backDoc = await PDFDocument.load(backBuffer, { updateMetadata: false });
  const outDoc = await PDFDocument.create();

  const frontIndices = frontDoc.getPageIndices();
  const backIndices = reverseBack ? [...backDoc.getPageIndices()].reverse() : backDoc.getPageIndices();

  const copiedFront = await outDoc.copyPages(frontDoc, frontIndices);
  const copiedBack = await outDoc.copyPages(backDoc, backIndices);

  const maxLen = Math.max(copiedFront.length, copiedBack.length);
  for (let i = 0; i < maxLen; i += 1) {
    if (i < copiedFront.length) outDoc.addPage(copiedFront[i]);
    if (i < copiedBack.length) outDoc.addPage(copiedBack[i]);
  }

  return outDoc.save();
}

/**
 * 18. Split a PDF into multiple chunks strictly staying under a target byte limit (e.g., 200 KB / 2 MB for portals).
 */
export async function splitByMaxSize(
  buffer: Uint8Array,
  maxBytes: number
): Promise<SplitBySizeChunk[]> {
  if (!Number.isFinite(maxBytes) || maxBytes < 1024) {
    throw new Error('Target max size must be at least 1 KB (1024 bytes).');
  }

  const srcDoc = await PDFDocument.load(buffer, { updateMetadata: false });
  const totalPages = srcDoc.getPageCount();
  if (totalPages === 0) {
    throw new Error('Document has no pages to split.');
  }

  const buildSubset = async (indices: number[]): Promise<Uint8Array> => {
    const chunkDoc = await PDFDocument.create();
    const copied = await chunkDoc.copyPages(srcDoc, indices);
    for (const p of copied) chunkDoc.addPage(p);
    return chunkDoc.save({ useObjectStreams: true, addDefaultPage: false });
  };

  const chunks: SplitBySizeChunk[] = [];
  let cursor = 0;

  while (cursor < totalPages) {
    const currentIndices: number[] = [cursor];
    let currentBytes = await buildSubset(currentIndices);
    cursor += 1;

    while (cursor < totalPages) {
      const candidateIndices = [...currentIndices, cursor];
      const candidateBytes = await buildSubset(candidateIndices);
      if (candidateBytes.byteLength <= maxBytes) {
        currentIndices.push(cursor);
        currentBytes = candidateBytes;
        cursor += 1;
      } else {
        break;
      }
    }

    const firstPage = currentIndices[0] + 1;
    const lastPage = currentIndices[currentIndices.length - 1] + 1;
    const pageRange = firstPage === lastPage ? `${firstPage}` : `${firstPage}-${lastPage}`;

    chunks.push({
      index: chunks.length + 1,
      pageRange,
      pageCount: currentIndices.length,
      byteLength: currentBytes.byteLength,
      exceedsLimit: currentBytes.byteLength > maxBytes,
      bytes: currentBytes,
    });
  }

  return chunks;
}

/**
 * 19. Split dual-page book spreads vertically down the center into mobile-readable single pages.
 */
export async function splitBookSpreads(buffer: Uint8Array): Promise<Uint8Array> {
  const srcDoc = await PDFDocument.load(buffer, { updateMetadata: false });
  const srcPages = srcDoc.getPages();
  if (srcPages.length === 0) {
    throw new Error('Document has no pages to split.');
  }

  // If the document has wide spreads (width > height), split those and keep portrait covers intact.
  // If every page is portrait, split all pages vertically down the center so the action always produces split halves.
  const hasAnyWideSpread = srcPages.some((p) => {
    const { width, height } = p.getSize();
    return width > height;
  });

  const outDoc = await PDFDocument.create();

  for (let idx = 0; idx < srcPages.length; idx += 1) {
    const srcPage = srcPages[idx];
    const { width, height } = srcPage.getSize();
    const shouldSplit = !hasAnyWideSpread || width > height;

    if (!shouldSplit) {
      const [copied] = await outDoc.copyPages(srcDoc, [idx]);
      outDoc.addPage(copied);
      continue;
    }

    const halfW = width / 2;

    if (!hasDrawableContent(srcPage)) {
      outDoc.addPage([halfW, height]);
      outDoc.addPage([halfW, height]);
      continue;
    }

    const leftEmbedded = await outDoc.embedPage(srcPage, {
      left: 0,
      right: halfW,
      bottom: 0,
      top: height,
    });
    const leftPage = outDoc.addPage([halfW, height]);
    leftPage.drawPage(leftEmbedded, { x: 0, y: 0, width: halfW, height });

    const rightEmbedded = await outDoc.embedPage(srcPage, {
      left: halfW,
      right: width,
      bottom: 0,
      top: height,
    });
    const rightPage = outDoc.addPage([halfW, height]);
    rightPage.drawPage(rightEmbedded, { x: 0, y: 0, width: halfW, height });
  }

  return outDoc.save();
}

/**
 * 20. Stamp a visual (non-cryptographic) PNG signature onto a chosen page & coordinates.
 */
export async function stampVisualSignature(
  buffer: Uint8Array,
  options: VisualSignatureOptions
): Promise<Uint8Array> {
  if (!options.signaturePngBytes || options.signaturePngBytes.byteLength === 0) {
    throw new Error('Draw or capture a signature PNG first before stamping.');
  }

  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  const total = doc.getPageCount();
  const pageIndex = Math.floor(options.pageIndex);

  if (!Number.isInteger(pageIndex) || pageIndex < 0 || pageIndex >= total) {
    throw new Error(`Signature target page ${pageIndex + 1} is out of bounds (1–${total}).`);
  }

  const embeddedPng = await doc.embedPng(options.signaturePngBytes);
  const page = doc.getPage(pageIndex);
  const { width: pageW, height: pageH } = page.getSize();

  const aspect = embeddedPng.width > 0 && embeddedPng.height > 0 ? embeddedPng.width / embeddedPng.height : 2.5;
  const drawW = Math.min(pageW - 24, Math.max(36, options.width ?? 160));
  const drawH = Math.min(pageH - 24, Math.max(18, options.height ?? Math.round(drawW / aspect)));

  const defaultX = Math.max(24, pageW - drawW - 48);
  const defaultY = 56;
  const x = Math.min(Math.max(0, options.x ?? defaultX), Math.max(0, pageW - drawW));
  const y = Math.min(Math.max(0, options.y ?? defaultY), Math.max(0, pageH - drawH));

  page.drawImage(embeddedPng, {
    x,
    y,
    width: drawW,
    height: drawH,
  });

  return doc.save();
}

/**
 * Helper: Inspect existing AcroForm fields in a PDF without modifying it.
 */
export async function inspectAcroFormFields(buffer: Uint8Array): Promise<AcroFormFieldInfo[]> {
  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  let fields;
  try {
    fields = doc.getForm().getFields();
  } catch {
    return [];
  }

  return fields.map((field): AcroFormFieldInfo => {
    const name = field.getName();
    if (field instanceof PDFTextField) {
      return { name, type: 'text', value: field.getText() ?? '' };
    }
    if (field instanceof PDFCheckBox) {
      return { name, type: 'checkbox', value: field.isChecked() };
    }
    if (field instanceof PDFDropdown) {
      return {
        name,
        type: 'dropdown',
        value: field.getSelected()[0] ?? '',
        options: field.getOptions(),
      };
    }
    if (field instanceof PDFRadioGroup) {
      return {
        name,
        type: 'radio',
        value: field.getSelected() ?? '',
        options: field.getOptions(),
      };
    }
    return { name, type: 'other', value: null };
  });
}

/**
 * 21. Read existing AcroForm fields, fill text/checkbox/dropdown/radio values, and optionally flatten permanently.
 */
export async function inspectAndFillAcroForm(
  buffer: Uint8Array,
  fieldValues: Record<string, string | boolean>,
  flatten = false
): Promise<AcroFormFillResult> {
  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  const form = doc.getForm();
  const fields = form.getFields();

  if (fields.length === 0) {
    throw new Error(
      'This PDF does not contain interactive AcroForm fields. Load a fillable PDF form or tap "Load Demo Form PDF".'
    );
  }

  let filledCount = 0;

  for (const field of fields) {
    const name = field.getName();
    if (!(name in fieldValues)) continue;
    const rawVal = fieldValues[name];

    if (field instanceof PDFTextField) {
      field.setText(String(rawVal ?? ''));
      filledCount += 1;
    } else if (field instanceof PDFCheckBox) {
      if (Boolean(rawVal)) {
        field.check();
      } else {
        field.uncheck();
      }
      filledCount += 1;
    } else if (field instanceof PDFDropdown) {
      const strVal = String(rawVal ?? '');
      if (strVal && field.getOptions().includes(strVal)) {
        field.select(strVal);
        filledCount += 1;
      }
    } else if (field instanceof PDFRadioGroup) {
      const strVal = String(rawVal ?? '');
      if (strVal && field.getOptions().includes(strVal)) {
        field.select(strVal);
        filledCount += 1;
      }
    }
  }

  const fieldsSnapshot: AcroFormFieldInfo[] = fields.map((field): AcroFormFieldInfo => {
    const name = field.getName();
    if (field instanceof PDFTextField) {
      return { name, type: 'text', value: field.getText() ?? '' };
    }
    if (field instanceof PDFCheckBox) {
      return { name, type: 'checkbox', value: field.isChecked() };
    }
    if (field instanceof PDFDropdown) {
      return {
        name,
        type: 'dropdown',
        value: field.getSelected()[0] ?? '',
        options: field.getOptions(),
      };
    }
    if (field instanceof PDFRadioGroup) {
      return {
        name,
        type: 'radio',
        value: field.getSelected() ?? '',
        options: field.getOptions(),
      };
    }
    return { name, type: 'other', value: null };
  });

  if (flatten) {
    form.flatten();
  }

  const bytes = await doc.save();

  return {
    bytes,
    fieldsFound: fieldsSnapshot,
    filledCount,
    flattened: flatten,
  };
}

/**
 * 22. Merge multiple PDFs and prepend a clean, auto-generated Table of Contents page listing every file's title and starting page.
 */
export async function mergeWithAutoToc(files: TocFileInput[]): Promise<AutoTocMergeResult> {
  if (!files || files.length < 2) {
    throw new Error('Provide at least two PDF files to build an Auto-TOC merged document.');
  }

  const loadedDocs: Array<{ title: string; doc: PDFDocument; pageCount: number }> = [];
  for (const item of files) {
    const doc = await PDFDocument.load(item.bytes, { updateMetadata: false });
    loadedDocs.push({
      title: formatDocumentTitle(item.name),
      doc,
      pageCount: doc.getPageCount(),
    });
  }

  const entriesPerTocPage = 24;
  const tocPageCount = Math.max(1, Math.ceil(loadedDocs.length / entriesPerTocPage));

  const entries: TocEntry[] = [];
  let runningPage = tocPageCount + 1;
  for (let i = 0; i < loadedDocs.length; i += 1) {
    const item = loadedDocs[i];
    entries.push({
      index: i + 1,
      title: item.title,
      startPage: runningPage,
      pageCount: item.pageCount,
    });
    runningPage += item.pageCount;
  }

  const totalPageCount = runningPage - 1;
  const outDoc = await PDFDocument.create();
  const bold = await outDoc.embedFont(StandardFonts.HelveticaBold);
  const regular = await outDoc.embedFont(StandardFonts.Helvetica);
  const mono = await outDoc.embedFont(StandardFonts.Courier);

  const pageW = PAGE_SIZE_PRESETS.A4.width;
  const pageH = PAGE_SIZE_PRESETS.A4.height;
  const marginX = 48;

  for (let t = 0; t < tocPageCount; t += 1) {
    const tocPage = outDoc.addPage([pageW, pageH]);
    const slice = entries.slice(t * entriesPerTocPage, (t + 1) * entriesPerTocPage);

    // Top accent bar
    tocPage.drawRectangle({
      x: marginX,
      y: pageH - 54,
      width: pageW - marginX * 2,
      height: 3.5,
      color: rgb(0.0, 0.55, 0.72),
    });

    tocPage.drawText(
      tocPageCount > 1 ? `Table of Contents (${t + 1}/${tocPageCount})` : 'Table of Contents',
      {
        x: marginX,
        y: pageH - 92,
        size: 22,
        font: bold,
        color: rgb(0.06, 0.09, 0.16),
      }
    );

    tocPage.drawText(
      `${loadedDocs.length} merged documents · ${totalPageCount} total pages · Generated locally by PocketPDF`,
      {
        x: marginX,
        y: pageH - 114,
        size: 10,
        font: regular,
        color: rgb(0.35, 0.42, 0.52),
      }
    );

    // Column headers
    const headerY = pageH - 148;
    tocPage.drawText('DOCUMENT', {
      x: marginX,
      y: headerY,
      size: 9,
      font: bold,
      color: rgb(0.42, 0.48, 0.56),
    });
    const pageHdr = 'START PAGE';
    const pageHdrW = bold.widthOfTextAtSize(pageHdr, 9);
    tocPage.drawText(pageHdr, {
      x: pageW - marginX - pageHdrW,
      y: headerY,
      size: 9,
      font: bold,
      color: rgb(0.42, 0.48, 0.56),
    });

    tocPage.drawLine({
      start: { x: marginX, y: headerY - 8 },
      end: { x: pageW - marginX, y: headerY - 8 },
      thickness: 0.75,
      color: rgb(0.82, 0.86, 0.9),
    });

    let rowY = headerY - 30;
    for (const entry of slice) {
      const numLabel = `${String(entry.index).padStart(2, '0')}.`;
      const maxTitleChars = 54;
      const truncatedTitle =
        entry.title.length > maxTitleChars ? `${entry.title.slice(0, maxTitleChars - 1)}…` : entry.title;
      const pageLabel = `Page ${entry.startPage} (${entry.pageCount}p)`;
      const pageLabelW = mono.widthOfTextAtSize(pageLabel, 10);

      tocPage.drawText(numLabel, {
        x: marginX,
        y: rowY,
        size: 11,
        font: mono,
        color: rgb(0.0, 0.48, 0.65),
      });

      tocPage.drawText(truncatedTitle, {
        x: marginX + 28,
        y: rowY,
        size: 11.5,
        font: regular,
        color: rgb(0.1, 0.14, 0.22),
      });

      tocPage.drawText(pageLabel, {
        x: pageW - marginX - pageLabelW,
        y: rowY,
        size: 10,
        font: mono,
        color: rgb(0.18, 0.24, 0.34),
      });

      tocPage.drawLine({
        start: { x: marginX, y: rowY - 9 },
        end: { x: pageW - marginX, y: rowY - 9 },
        thickness: 0.4,
        color: rgb(0.9, 0.92, 0.95),
      });

      rowY -= 26;
    }
  }

  for (const item of loadedDocs) {
    const copied = await outDoc.copyPages(item.doc, item.doc.getPageIndices());
    for (const p of copied) {
      outDoc.addPage(p);
    }
  }

  const bytes = await outDoc.save();
  return {
    bytes,
    entries,
    tocPageCount,
    totalPageCount,
  };
}

/**
 * Generates a realistic fillable AcroForm demo PDF locally (text fields + checkboxes)
 * so users and automated tests can verify inspectAndFillAcroForm in 1 tap.
 */
export async function createSampleFormPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  doc.setTitle('PocketPDF Offline Intake Form (Demo)');
  const page = doc.addPage([595.28, 841.89]);
  const form = doc.getForm();

  page.drawRectangle({
    x: 48,
    y: 770,
    width: 499,
    height: 4,
    color: rgb(0.02, 0.71, 0.83),
  });

  page.drawText('OFFLINE PRIVACY CONSENT & INTAKE FORM (DEMO)', {
    x: 48,
    y: 742,
    size: 16,
    font: bold,
    color: rgb(0.06, 0.09, 0.16),
  });

  page.drawText('Fill these real AcroForm fields locally in PocketPDF and optionally flatten permanently.', {
    x: 48,
    y: 720,
    size: 10.5,
    font: regular,
    color: rgb(0.3, 0.36, 0.45),
  });

  page.drawText('Full Name:', { x: 48, y: 676, size: 11, font: bold, color: rgb(0.1, 0.14, 0.22) });
  const nameField = form.createTextField('full_name');
  nameField.setText('');
  nameField.addToPage(page, { x: 160, y: 666, width: 320, height: 26 });

  page.drawText('Organization:', { x: 48, y: 626, size: 11, font: bold, color: rgb(0.1, 0.14, 0.22) });
  const orgField = form.createTextField('organization');
  orgField.setText('');
  orgField.addToPage(page, { x: 160, y: 616, width: 320, height: 26 });

  page.drawText('Reference ID:', { x: 48, y: 576, size: 11, font: bold, color: rgb(0.1, 0.14, 0.22) });
  const refField = form.createTextField('reference_id');
  refField.setText('REF-2026');
  refField.addToPage(page, { x: 160, y: 566, width: 180, height: 26 });

  const agreeBox = form.createCheckBox('confirm_local_processing');
  agreeBox.addToPage(page, { x: 48, y: 514, width: 18, height: 18 });
  page.drawText('I confirm this document was processed 100% locally with zero uploads.', {
    x: 76,
    y: 518,
    size: 10.5,
    font: regular,
    color: rgb(0.15, 0.2, 0.28),
  });

  const expediteBox = form.createCheckBox('include_audit_receipt');
  expediteBox.check();
  expediteBox.addToPage(page, { x: 48, y: 480, width: 18, height: 18 });
  page.drawText('Attach SHA-256 Privacy Proof Receipt upon completion.', {
    x: 76,
    y: 484,
    size: 10.5,
    font: regular,
    color: rgb(0.15, 0.2, 0.28),
  });

  return doc.save();
}
