import { PDFDocument, PDFRef, StandardFonts, degrees, rgb } from 'pdf-lib';

export interface PdfMetadata {
  title: string | null;
  author: string | null;
  subject: string | null;
  creator: string | null;
  producer: string | null;
  keywords: string | null;
  creationDate: string | null;
  modificationDate: string | null;
}

export interface PdfInspection {
  pageCount: number;
  byteLength: number;
  metadata: PdfMetadata;
  pageDimensions: Array<{ width: number; height: number; rotation: number }>;
}

export interface WatermarkOptions {
  text: string;
  opacity?: number;
  fontSize?: number;
  angle?: number;
}

export type PageNumberPosition = 'bottom-center' | 'bottom-right' | 'top-right';

export interface PageNumberOptions {
  position?: PageNumberPosition;
  format?: 'page-of-total' | 'page-only' | 'dash-page';
  fontSize?: number;
  startAt?: number;
}

export interface ImageInput {
  bytes: Uint8Array;
  mimeType: 'image/png' | 'image/jpeg';
  name?: string;
}

export interface ScrubMetadataResult {
  bytes: Uint8Array;
  before: PdfMetadata;
  after: PdfMetadata;
  strippedFields: string[];
}

export interface OptimizePdfResult {
  bytes: Uint8Array;
  beforeBytes: number;
  afterBytes: number;
  savedBytes: number;
  savingsPercent: number;
}

function readMetadata(doc: PDFDocument): PdfMetadata {
  const creation = doc.getCreationDate();
  const modification = doc.getModificationDate();
  const normalize = (val: string | undefined): string | null => {
    if (val === undefined) return null;
    const trimmed = val.trim();
    return trimmed.length > 0 ? trimmed : null;
  };
  return {
    title: normalize(doc.getTitle()),
    author: normalize(doc.getAuthor()),
    subject: normalize(doc.getSubject()),
    creator: normalize(doc.getCreator()),
    producer: normalize(doc.getProducer()),
    keywords: normalize(doc.getKeywords()),
    creationDate: creation ? creation.toISOString() : null,
    modificationDate: modification ? modification.toISOString() : null,
  };
}

/**
 * Parses a human-friendly 1-based page range expression like "1-3, 5, 7-9"
 * into validated 0-based page indices preserving the requested order.
 */
export function parsePageRange(expr: string, totalPages: number): number[] {
  if (totalPages <= 0) {
    throw new Error('Document has no pages.');
  }
  const cleaned = expr.trim();
  if (!cleaned) {
    throw new Error('Page range expression cannot be empty (example: "1-3, 5").');
  }

  const indices: number[] = [];
  const tokens = cleaned
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);

  if (tokens.length === 0) {
    throw new Error('Page range expression cannot be empty.');
  }

  for (const token of tokens) {
    if (token.includes('-')) {
      const parts = token.split('-').map((p) => p.trim());
      if (parts.length !== 2 || !/^\d+$/.test(parts[0]) || !/^\d+$/.test(parts[1])) {
        throw new Error(`Invalid page range segment "${token}". Use format like "1-3".`);
      }
      const start = Number.parseInt(parts[0], 10);
      const end = Number.parseInt(parts[1], 10);
      if (start < 1 || end < 1 || start > totalPages || end > totalPages) {
        throw new Error(`Range "${token}" is out of bounds for a ${totalPages}-page document.`);
      }
      if (start <= end) {
        for (let p = start; p <= end; p += 1) {
          indices.push(p - 1);
        }
      } else {
        for (let p = start; p >= end; p -= 1) {
          indices.push(p - 1);
        }
      }
    } else {
      if (!/^\d+$/.test(token)) {
        throw new Error(`Invalid page number "${token}".`);
      }
      const pageNum = Number.parseInt(token, 10);
      if (pageNum < 1 || pageNum > totalPages) {
        throw new Error(`Page ${pageNum} is out of bounds (1–${totalPages}).`);
      }
      indices.push(pageNum - 1);
    }
  }

  if (indices.length === 0) {
    throw new Error('No pages matched the provided range.');
  }
  return indices;
}

/**
 * Inspects a PDF buffer locally without modifying it.
 */
export async function inspectPdf(buffer: Uint8Array): Promise<PdfInspection> {
  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  const pages = doc.getPages();
  return {
    pageCount: pages.length,
    byteLength: buffer.byteLength,
    metadata: readMetadata(doc),
    pageDimensions: pages.map((page) => {
      const { width, height } = page.getSize();
      return {
        width: Math.round(width),
        height: Math.round(height),
        rotation: page.getRotation().angle,
      };
    }),
  };
}

/**
 * 1. Merge multiple PDFs in user-defined order.
 */
export async function mergePdfs(buffers: Uint8Array[]): Promise<Uint8Array> {
  if (!buffers || buffers.length < 2) {
    throw new Error('Provide at least two PDF files to merge.');
  }
  const merged = await PDFDocument.create();
  for (const buf of buffers) {
    const src = await PDFDocument.load(buf, { updateMetadata: false });
    const copiedPages = await merged.copyPages(src, src.getPageIndices());
    for (const page of copiedPages) {
      merged.addPage(page);
    }
  }
  return merged.save();
}

/**
 * 2. Extract/split exact page ranges (e.g. "1-3, 5, 7-9").
 */
export async function splitPdf(buffer: Uint8Array, pageRangeExpr: string): Promise<Uint8Array> {
  const src = await PDFDocument.load(buffer, { updateMetadata: false });
  const indices = parsePageRange(pageRangeExpr, src.getPageCount());
  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, indices);
  for (const page of copied) {
    out.addPage(page);
  }
  return out.save();
}

/**
 * 3. Rotate all or selected pages by 90, 180, or 270 degrees clockwise.
 */
export async function rotatePdf(
  buffer: Uint8Array,
  rotationDegrees: 90 | 180 | 270,
  pageIndices?: number[]
): Promise<Uint8Array> {
  if (![90, 180, 270].includes(rotationDegrees)) {
    throw new Error('Rotation angle must be 90, 180, or 270 degrees.');
  }
  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  const total = doc.getPageCount();
  const targets =
    pageIndices && pageIndices.length > 0
      ? pageIndices
      : doc.getPageIndices();

  for (const idx of targets) {
    if (!Number.isInteger(idx) || idx < 0 || idx >= total) {
      throw new Error(`Page index ${idx + 1} is out of bounds (1–${total}).`);
    }
    const page = doc.getPage(idx);
    const current = page.getRotation().angle;
    page.setRotation(degrees((current + rotationDegrees) % 360));
  }
  return doc.save();
}

/**
 * 4. Remove unwanted pages cleanly by 0-based page indices.
 */
export async function deletePages(buffer: Uint8Array, pageIndices: number[]): Promise<Uint8Array> {
  if (!pageIndices || pageIndices.length === 0) {
    throw new Error('Select at least one page to delete.');
  }
  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  const total = doc.getPageCount();
  const uniqueDescending = Array.from(new Set(pageIndices)).sort((a, b) => b - a);

  for (const idx of uniqueDescending) {
    if (!Number.isInteger(idx) || idx < 0 || idx >= total) {
      throw new Error(`Page ${idx + 1} is out of bounds (1–${total}).`);
    }
  }
  if (uniqueDescending.length >= total) {
    throw new Error('Cannot delete every page in the document; at least one page must remain.');
  }
  for (const idx of uniqueDescending) {
    doc.removePage(idx);
  }
  return doc.save();
}

/**
 * 5. Reorder pages arbitrarily using 0-based page indices.
 */
export async function reorderPages(buffer: Uint8Array, newOrder: number[]): Promise<Uint8Array> {
  const src = await PDFDocument.load(buffer, { updateMetadata: false });
  const total = src.getPageCount();
  if (!newOrder || newOrder.length === 0) {
    throw new Error('Provide a non-empty page order.');
  }
  for (const idx of newOrder) {
    if (!Number.isInteger(idx) || idx < 0 || idx >= total) {
      throw new Error(`Page ${idx + 1} is out of bounds (1–${total}).`);
    }
  }
  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, newOrder);
  for (const page of copied) {
    out.addPage(page);
  }
  return out.save();
}

/**
 * 6. Stamp diagonal translucent text watermark across all pages.
 */
export async function addWatermark(
  buffer: Uint8Array,
  options: WatermarkOptions
): Promise<Uint8Array> {
  const text = options.text.trim();
  if (!text) {
    throw new Error('Watermark text cannot be empty.');
  }
  const opacity = Math.min(1, Math.max(0.05, options.opacity ?? 0.22));
  const fontSize = Math.min(140, Math.max(12, options.fontSize ?? 48));
  const angle = options.angle ?? 45;

  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const textWidth = font.widthOfTextAtSize(text, fontSize);
  const textHeight = font.heightAtSize(fontSize);
  const radians = (angle * Math.PI) / 180;

  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    const cx = width / 2;
    const cy = height / 2;
    const x = cx - (textWidth / 2) * Math.cos(radians) + (textHeight / 2) * Math.sin(radians);
    const y = cy - (textWidth / 2) * Math.sin(radians) - (textHeight / 2) * Math.cos(radians);

    page.drawText(text, {
      x,
      y,
      size: fontSize,
      font,
      color: rgb(0.15, 0.25, 0.35),
      opacity,
      rotate: degrees(angle),
    });
  }
  return doc.save();
}

/**
 * 7. Stamp clean page numbers across all pages.
 */
export async function addPageNumbers(
  buffer: Uint8Array,
  options: PageNumberOptions = {}
): Promise<Uint8Array> {
  const position = options.position ?? 'bottom-center';
  const format = options.format ?? 'page-of-total';
  const fontSize = Math.min(28, Math.max(8, options.fontSize ?? 11));
  const startAt = Math.max(1, Math.floor(options.startAt ?? 1));

  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();
  const total = pages.length;
  const marginX = 36;
  const marginY = 26;

  pages.forEach((page, idx) => {
    const num = startAt + idx;
    const endTotal = startAt + total - 1;
    let label = `${num} / ${endTotal}`;
    if (format === 'page-only') {
      label = `${num}`;
    } else if (format === 'dash-page') {
      label = `- ${num} -`;
    }

    const { width, height } = page.getSize();
    const textWidth = font.widthOfTextAtSize(label, fontSize);

    let x = (width - textWidth) / 2;
    let y = marginY;
    if (position === 'bottom-right') {
      x = width - textWidth - marginX;
      y = marginY;
    } else if (position === 'top-right') {
      x = width - textWidth - marginX;
      y = height - marginY - fontSize;
    }

    page.drawText(label, {
      x,
      y,
      size: fontSize,
      font,
      color: rgb(0.25, 0.28, 0.34),
    });
  });

  return doc.save();
}

/**
 * 8. Convert PNG/JPG images into a cleanly fitted multi-page A4 PDF.
 */
export async function imagesToPdf(images: ImageInput[]): Promise<Uint8Array> {
  if (!images || images.length === 0) {
    throw new Error('Provide at least one PNG or JPEG image.');
  }

  const doc = await PDFDocument.create();
  const a4Width = 595.28;
  const a4Height = 841.89;
  const padding = 32;

  for (const img of images) {
    const embedded =
      img.mimeType === 'image/png'
        ? await doc.embedPng(img.bytes)
        : await doc.embedJpg(img.bytes);

    const isLandscape = embedded.width > embedded.height;
    const pageWidth = isLandscape ? a4Height : a4Width;
    const pageHeight = isLandscape ? a4Width : a4Height;
    const page = doc.addPage([pageWidth, pageHeight]);

    const maxW = pageWidth - padding * 2;
    const maxH = pageHeight - padding * 2;
    const scale = Math.min(maxW / embedded.width, maxH / embedded.height, 1);
    const drawW = embedded.width * scale;
    const drawH = embedded.height * scale;

    page.drawImage(embedded, {
      x: (pageWidth - drawW) / 2,
      y: (pageHeight - drawH) / 2,
      width: drawW,
      height: drawH,
    });
  }

  return doc.save();
}

/**
 * 9. Read and completely strip hidden PDF metadata (Title, Author, Subject,
 * Creator, Producer, Keywords, timestamps) for privacy before sharing.
 */
export async function inspectAndScrubMetadata(buffer: Uint8Array): Promise<ScrubMetadataResult> {
  const src = await PDFDocument.load(buffer, { updateMetadata: false });
  const before = readMetadata(src);

  // Copy pages into a brand new clean PDFDocument so no lingering Info dict or XMP metadata survives.
  const clean = await PDFDocument.create();
  const copiedPages = await clean.copyPages(src, src.getPageIndices());
  for (const page of copiedPages) {
    clean.addPage(page);
  }

  clean.setTitle('');
  clean.setAuthor('');
  clean.setSubject('');
  clean.setCreator('');
  clean.setProducer('');
  clean.setKeywords([]);

  // Strip residual Date entries directly from the Info dictionary if present.
  const infoRef = clean.context.trailerInfo.Info;
  if (infoRef) {
    if (infoRef instanceof PDFRef) {
      clean.context.delete(infoRef);
    }
    delete clean.context.trailerInfo.Info;
  }

  const bytes = await clean.save({ updateFieldAppearances: false, useObjectStreams: true });
  const verified = await PDFDocument.load(bytes, { updateMetadata: false });
  const after = readMetadata(verified);

  const strippedFields: string[] = [];
  const keys: Array<keyof PdfMetadata> = [
    'title',
    'author',
    'subject',
    'creator',
    'producer',
    'keywords',
    'creationDate',
    'modificationDate',
  ];
  for (const key of keys) {
    if (before[key] !== null && after[key] === null) {
      strippedFields.push(key);
    }
  }

  return {
    bytes,
    before,
    after,
    strippedFields,
  };
}

/**
 * 10. Repack PDF with useObjectStreams: true and report exact before/after
 * byte sizes and savings percentage.
 */
export async function optimizePdf(buffer: Uint8Array): Promise<OptimizePdfResult> {
  const beforeBytes = buffer.byteLength;
  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  const bytes = await doc.save({
    useObjectStreams: true,
    addDefaultPage: false,
    objectsPerTick: 100,
  });
  const afterBytes = bytes.byteLength;
  const savedBytes = beforeBytes - afterBytes;
  const savingsPercent =
    beforeBytes > 0 ? Number(((savedBytes / beforeBytes) * 100).toFixed(2)) : 0;

  return {
    bytes,
    beforeBytes,
    afterBytes,
    savedBytes,
    savingsPercent,
  };
}

/**
 * Generates a realistic multi-page sample PDF locally with populated metadata
 * so visitors can test all 10 tools and pipelines in a single click.
 */
export async function createSamplePdf(
  variant: 'brief' | 'appendix' = 'brief',
  pageCount = 4
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  if (variant === 'brief') {
    doc.setTitle('Q4 Security Architecture & Privacy Audit');
    doc.setAuthor('Praduman Supanekar (Internal Draft)');
    doc.setSubject('Confidential Engineering Specification');
    doc.setCreator('PocketPDF Workstation Studio');
    doc.setProducer('PocketPDF Deterministic Generator');
    doc.setKeywords(['confidential', 'architecture', 'internal-review', 'offline']);
    doc.setCreationDate(new Date('2026-01-15T09:30:00.000Z'));
    doc.setModificationDate(new Date('2026-02-20T14:45:00.000Z'));
  } else {
    doc.setTitle('Field Operations Appendix & Compliance Checklist');
    doc.setAuthor('Operations Team');
    doc.setSubject('Supplemental Reference Exhibits');
    doc.setCreator('PocketPDF Appendix Builder');
    doc.setProducer('PocketPDF Deterministic Generator');
    doc.setKeywords(['appendix', 'checklist', 'reference']);
  }

  const sections =
    variant === 'brief'
      ? [
          {
            heading: 'Executive Summary',
            body: [
              'This sample multi-page PDF is generated 100% locally in memory.',
              'It intentionally includes embedded author, creator, keyword, and timestamp',
              'metadata so you can verify PocketPDF inspection and privacy scrubbing.',
              'Try splitting pages 1-2, rotating page 2, stamping a diagonal watermark,',
              'or running a one-tap batch pipeline recipe.',
            ],
          },
          {
            heading: 'Zero-Upload Local Execution Model',
            body: [
              'Every byte transformation runs inside the browser JavaScript engine or',
              'Node.js runtime on Termux ARM64. No document leaves the device, and no',
              'Docker container, JVM, or remote server is ever contacted.',
              'Deterministic SHA-256 digests are computed before and after processing.',
            ],
          },
          {
            heading: 'Document Hygiene & Metadata Risks',
            body: [
              'Contracts, resumes, and financial statements frequently carry hidden',
              'software identifiers, usernames, revision timestamps, and keywords.',
              'Scrubbing the PDF Info dictionary and rebuilding clean object streams',
              'eliminates tracking fingerprints prior to external distribution.',
            ],
          },
          {
            heading: 'Mobile & Edge Optimization',
            body: [
              'Object stream repacking compacts cross-reference structures for smaller',
              'attachments on metered mobile networks. Combined with offline PWA caching,',
              'PocketPDF operates reliably in airplane mode and field environments.',
            ],
          },
        ]
      : [
          {
            heading: 'Exhibit A — Verification Checklist',
            body: [
              'Confirm input and output SHA-256 hashes differ after structural edits.',
              'Confirm metadata fields report empty after running Metadata Scrub.',
              'Confirm page order matches custom sequence after Reorder or Merge.',
            ],
          },
          {
            heading: 'Exhibit B — Termux ARM64 Notes',
            body: [
              'Run node cli.mjs inspect file.pdf to audit hidden metadata from Android.',
              'Chain merge, watermark, and scrub directly in shell automation scripts.',
            ],
          },
        ];

  const total = Math.max(1, pageCount);
  for (let i = 0; i < total; i += 1) {
    const page = doc.addPage([595.28, 841.89]);
    const item = sections[i % sections.length];

    // Subtle header bar
    page.drawRectangle({
      x: 48,
      y: 758,
      width: 499,
      height: 4,
      color: rgb(0.02, 0.71, 0.83),
    });

    page.drawText(variant === 'brief' ? 'POCKETPDF SAMPLE DOCUMENT' : 'POCKETPDF APPENDIX', {
      x: 48,
      y: 774,
      size: 10,
      font: bold,
      color: rgb(0.35, 0.42, 0.52),
    });

    page.drawText(`Section ${i + 1}: ${item.heading}`, {
      x: 48,
      y: 716,
      size: 20,
      font: bold,
      color: rgb(0.06, 0.09, 0.16),
    });

    let cursorY = 674;
    for (const line of item.body) {
      page.drawText(line, {
        x: 48,
        y: cursorY,
        size: 12,
        font: regular,
        color: rgb(0.2, 0.25, 0.33),
      });
      cursorY -= 22;
    }

    // Visual summary box so page looks structured if opened in a PDF viewer
    page.drawRectangle({
      x: 48,
      y: 440,
      width: 499,
      height: 110,
      borderColor: rgb(0.78, 0.84, 0.9),
      borderWidth: 1,
      color: rgb(0.96, 0.98, 1),
    });

    page.drawText(`Page Marker: ${i + 1} of ${total}`, {
      x: 68,
      y: 516,
      size: 13,
      font: bold,
      color: rgb(0.06, 0.09, 0.16),
    });

    page.drawText(
      `Document Variant: ${variant}  |  Size: A4 (595 x 842 pt)  |  Offline Demo Fixture`,
      {
        x: 68,
        y: 490,
        size: 10.5,
        font: regular,
        color: rgb(0.3, 0.36, 0.45),
      }
    );

    page.drawText(
      'Generated locally via pdf-lib with zero network calls for instant PocketPDF testing.',
      {
        x: 68,
        y: 466,
        size: 10.5,
        font: regular,
        color: rgb(0.3, 0.36, 0.45),
      }
    );
  }

  return doc.save({ useObjectStreams: false });
}

export * from './pdfEngineV2';
export * from './pdfEngineV31';
export * from './pdfEngineV32';
export * from './pdfEngineV33';
export * from './pdfEngineV34';
export * from './pdfEngineV35';
export * from './pdfEngineV40';
export * from './pdfEngineV41';
export * from './pdfEngineV42';
export * from './pdfEngineV43';
export * from './pdfEngineV50';
export * from './pdfEngineV51';
export * from './pdfEngineV52';
export * from './pdfEngineV53';




