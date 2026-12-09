import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import {
  computeVerhoeffCheckDigit,
  formatExtractedTextToMarkdown,
  isValidVerhoeff,
  verifyPostRedactionClean,
  type PostRedactionVerification,
  type SpatialTextPage,
} from './intelligence';
import { computeRgbaPixelDiff } from './pdfEngineV31';
import {
  analyzePageRgbaForBlankAndHash,
  applyGrayscalePrintFilterToRgba,
  computeBitHashHammingDistance,
  type GrayscalePrintMode,
} from './pdfEngineV32';
import { packFilesToZip, type ZipFileEntry } from './zipUtils';

export { packFilesToZip, type ZipFileEntry };

type PdfJsModule = typeof import('pdfjs-dist');
let cachedPdfJs: PdfJsModule | null = null;

/**
 * Lazily imports pdfjs-dist and binds the local Vite-bundled worker so it works 100% offline
 * in Airplane Mode and on GitHub Pages (base: './') with ZERO external CDN worker URLs.
 */
export async function loadPdfJs(): Promise<PdfJsModule> {
  if (cachedPdfJs) return cachedPdfJs;
  const pdfjsLib = await import('pdfjs-dist');
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url
  ).toString();
  cachedPdfJs = pdfjsLib;
  return pdfjsLib;
}

function cloneUint8Array(src: Uint8Array): Uint8Array {
  const copy = new Uint8Array(src.byteLength);
  copy.set(src);
  return copy;
}

export interface SpatialTextItem {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
}

export interface ExtractedPageDetail {
  pageNumber: number;
  width: number;
  height: number;
  text: string;
  items: SpatialTextItem[];
  lines: Array<{ text: string; fontSize: number }>;
}

export interface ExtractedPdfTextResult {
  pageCount: number;
  fullText: string;
  markdown: string;
  pages: ExtractedPageDetail[];
}

interface RawTextItemLike {
  str?: string;
  transform?: number[];
  width?: number;
  height?: number;
}

/**
 * Extracts spatial text, lines with font sizes, full plain text, and formatted Markdown
 * locally via lazy-loaded pdfjs-dist.
 */
export async function extractPdfSpatialText(buffer: Uint8Array): Promise<ExtractedPdfTextResult> {
  const pdfjsLib = await loadPdfJs();
  const loadingTask = pdfjsLib.getDocument({ data: cloneUint8Array(buffer) });
  const pdfDoc = await loadingTask.promise;

  try {
    const pages: ExtractedPageDetail[] = [];

    for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum += 1) {
      const page = await pdfDoc.getPage(pageNum);
      const viewport = page.getViewport({ scale: 1 });
      const textContent = await page.getTextContent();

      const items: SpatialTextItem[] = [];
      for (const raw of textContent.items as RawTextItemLike[]) {
        if (!raw || typeof raw.str !== 'string') continue;
        const str = raw.str;
        if (str.length === 0) continue;
        const tr = raw.transform ?? [12, 0, 0, 12, 0, 0];
        const fontSize = Math.max(6, Math.hypot(tr[0], tr[1]) || Math.abs(tr[3]) || 11);
        const height = Math.max(fontSize, raw.height || fontSize);
        const width = Math.max(1, raw.width || str.length * fontSize * 0.52);
        items.push({
          text: str,
          x: tr[4] ?? 0,
          y: tr[5] ?? 0,
          width,
          height,
          fontSize,
        });
      }

      // Group items into visual lines by baseline Y proximity
      const sorted = [...items].sort((a, b) => {
        if (Math.abs(b.y - a.y) > Math.max(a.fontSize, b.fontSize) * 0.45) {
          return b.y - a.y;
        }
        return a.x - b.x;
      });

      const groupedLines: Array<{ y: number; fontSize: number; parts: SpatialTextItem[] }> = [];
      for (const item of sorted) {
        const prev = groupedLines[groupedLines.length - 1];
        if (prev && Math.abs(prev.y - item.y) <= Math.max(prev.fontSize, item.fontSize) * 0.5) {
          prev.parts.push(item);
          prev.fontSize = Math.max(prev.fontSize, item.fontSize);
        } else {
          groupedLines.push({ y: item.y, fontSize: item.fontSize, parts: [item] });
        }
      }

      const lines = groupedLines
        .map((grp) => {
          grp.parts.sort((a, b) => a.x - b.x);
          let combined = '';
          let prevEnd = -1;
          for (const part of grp.parts) {
            if (prevEnd >= 0 && part.x - prevEnd > part.fontSize * 0.25 && !combined.endsWith(' ')) {
              combined += ' ';
            }
            combined += part.text;
            prevEnd = part.x + part.width;
          }
          return { text: combined.trim(), fontSize: Number(grp.fontSize.toFixed(1)) };
        })
        .filter((l) => l.text.length > 0);

      pages.push({
        pageNumber: pageNum,
        width: viewport.width,
        height: viewport.height,
        text: lines.map((l) => l.text).join('\n'),
        items,
        lines,
      });
    }

    const fullText = pages.map((p) => p.text).join('\n\n');
    const spatialPages: SpatialTextPage[] = pages.map((p) => ({
      pageNumber: p.pageNumber,
      lines: p.lines,
    }));
    const markdown = formatExtractedTextToMarkdown(spatialPages);

    return {
      pageCount: pdfDoc.numPages,
      fullText,
      markdown,
      pages,
    };
  } finally {
    await loadingTask.destroy();
  }
}

/**
 * Renders a single 1-based PDF page cleanly to an HTMLCanvasElement via lazy pdfjs-dist.
 */
export async function renderPdfPageToCanvas(
  buffer: Uint8Array,
  pageNumber: number,
  canvas: HTMLCanvasElement,
  scale = 1.4
): Promise<{ width: number; height: number; pageCount: number }> {
  const pdfjsLib = await loadPdfJs();
  const loadingTask = pdfjsLib.getDocument({ data: cloneUint8Array(buffer) });
  const pdfDoc = await loadingTask.promise;

  try {
    const safePage = Math.min(Math.max(1, Math.floor(pageNumber)), pdfDoc.numPages);
    const page = await pdfDoc.getPage(safePage);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssViewport = page.getViewport({ scale });
    const renderViewport = page.getViewport({ scale: scale * dpr });

    canvas.width = Math.max(1, Math.floor(renderViewport.width));
    canvas.height = Math.max(1, Math.floor(renderViewport.height));
    canvas.style.width = `${Math.floor(cssViewport.width)}px`;
    canvas.style.height = `${Math.floor(cssViewport.height)}px`;

    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context is unavailable.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    await page.render({ canvas, viewport: renderViewport }).promise;

    return {
      width: Math.floor(cssViewport.width),
      height: Math.floor(cssViewport.height),
      pageCount: pdfDoc.numPages,
    };
  } finally {
    await loadingTask.destroy();
  }
}

export type ImageExportFormat = 'png' | 'jpeg' | 'webp';

export interface ExportImagesZipOptions {
  format: ImageExportFormat;
  scale?: number;
  quality?: number;
  baseName?: string;
}

export interface ExportImagesZipResult {
  zipBytes: Uint8Array;
  zipFilename: string;
  images: Array<{ name: string; bytes: Uint8Array; mimeType: string; pageNumber: number }>;
  pageCount: number;
}

async function canvasToUint8Array(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number
): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, mimeType, quality)
  );
  if (blob) {
    const buf = await blob.arrayBuffer();
    return new Uint8Array(buf);
  }
  const dataUrl = canvas.toDataURL(mimeType, quality);
  const b64 = dataUrl.split(',')[1] ?? '';
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

/**
 * Renders every PDF page to PNG, JPEG, or WebP via lazy pdfjs-dist and packs all pages into
 * an offline fflate ZIP archive.
 */
export async function exportPdfToImagesZip(
  buffer: Uint8Array,
  options: ExportImagesZipOptions
): Promise<ExportImagesZipResult> {
  const format = options.format;
  const mimeType =
    format === 'png' ? 'image/png' : format === 'webp' ? 'image/webp' : 'image/jpeg';
  const ext = format === 'jpeg' ? 'jpg' : format;
  const scale = Math.min(3, Math.max(0.75, options.scale ?? 1.75));
  const quality = Math.min(0.98, Math.max(0.4, options.quality ?? 0.9));
  const baseName = (options.baseName ?? 'pocketpdf-pages').replace(/\.pdf$/i, '');

  const pdfjsLib = await loadPdfJs();
  const loadingTask = pdfjsLib.getDocument({ data: cloneUint8Array(buffer) });
  const pdfDoc = await loadingTask.promise;

  try {
    const images: ExportImagesZipResult['images'] = [];
    const canvas = document.createElement('canvas');

    for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum += 1) {
      const page = await pdfDoc.getPage(pageNum);
      const viewport = page.getViewport({ scale });
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));

      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context is unavailable.');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({ canvas, viewport }).promise;
      const imgBytes = await canvasToUint8Array(
        canvas,
        mimeType,
        format === 'png' ? undefined : quality
      );
      const padded = String(pageNum).padStart(String(pdfDoc.numPages).length, '0');
      images.push({
        name: `${baseName}-page-${padded}.${ext}`,
        bytes: imgBytes,
        mimeType,
        pageNumber: pageNum,
      });
    }

    const zipBytes = packFilesToZip(
      images.map((img) => ({ name: img.name, bytes: img.bytes })),
      6
    );

    return {
      zipBytes,
      zipFilename: `${baseName}-${ext}-pages.zip`,
      images,
      pageCount: pdfDoc.numPages,
    };
  } finally {
    await loadingTask.destroy();
  }
}

export interface RedactionCustomBox {
  pageIndex: number; // 0-based
  xRatio: number; // 0..1 from left
  yRatio: number; // 0..1 from top
  wRatio: number; // 0..1 width
  hRatio: number; // 0..1 height
}

export interface TrueRedactionOptions {
  termsToRedact: string[];
  maskAadhaarOnly?: boolean;
  pageIndices?: number[];
  customBoxes?: RedactionCustomBox[];
  scale?: number;
}

export interface TrueRedactionResult {
  bytes: Uint8Array;
  redactedPageNumbers: number[];
  boxesPainted: number;
  verification: PostRedactionVerification;
}

/**
 * True Rasterized Redaction & Masked Aadhaar Mode:
 * Renders affected pages to Canvas, permanently burns opaque black boxes over detected/selected
 * PII coordinates in pixels, rebuilds those pages inside pdf-lib (destroying the underlying vector
 * text layer so redacted text can NEVER be copy-pasted or extracted), and runs
 * verifyPostRedactionClean() on the final output PDF to prove 0 leaked terms remain.
 */
export async function trueRasterizedRedaction(
  buffer: Uint8Array,
  options: TrueRedactionOptions
): Promise<TrueRedactionResult> {
  const cleanTerms = Array.from(
    new Set(options.termsToRedact.map((t) => t.trim()).filter((t) => t.length > 0))
  );
  const customBoxes = options.customBoxes ?? [];
  const maskAadhaarOnly = Boolean(options.maskAadhaarOnly);

  if (cleanTerms.length === 0 && customBoxes.length === 0 && !maskAadhaarOnly) {
    throw new Error('Select at least one detected PII term, custom term, or Masked Aadhaar mode.');
  }

  const scale = Math.min(2.5, Math.max(1.5, options.scale ?? 2.0));
  const pdfjsLib = await loadPdfJs();
  const loadingTask = pdfjsLib.getDocument({ data: cloneUint8Array(buffer) });
  const pdfJsDoc = await loadingTask.promise;

  try {
    const srcPdfLib = await PDFDocument.load(buffer, { updateMetadata: false });
    const outPdfLib = await PDFDocument.create();
    const totalPages = pdfJsDoc.numPages;

    const explicitPages =
      options.pageIndices && options.pageIndices.length > 0
        ? new Set(options.pageIndices)
        : null;

    const redactedPageNumbers: number[] = [];
    let boxesPainted = 0;
    const verificationTerms: string[] = [...cleanTerms];

    const canvas = document.createElement('canvas');

    for (let pIdx = 0; pIdx < totalPages; pIdx += 1) {
      const pageNum = pIdx + 1;
      const pdfJsPage = await pdfJsDoc.getPage(pageNum);
      const viewport = pdfJsPage.getViewport({ scale });
      const textContent = await pdfJsPage.getTextContent();

      const pageAllowed = explicitPages === null || explicitPages.has(pIdx);
      const rectsToBlackout: Array<{ x: number; y: number; w: number; h: number }> = [];

      if (pageAllowed) {
        for (const raw of textContent.items as RawTextItemLike[]) {
          if (!raw || typeof raw.str !== 'string' || !raw.str.trim()) continue;
          const str = raw.str;
          const strLower = str.toLowerCase();
          const strCompact = strLower.replace(/[\s-]+/g, '');
          const tr = raw.transform ?? [12, 0, 0, 12, 0, 0];
          const pdfX = tr[4] ?? 0;
          const pdfY = tr[5] ?? 0;
          const fontSize = Math.max(6, Math.hypot(tr[0], tr[1]) || Math.abs(tr[3]) || 11);
          const itemH = Math.max(fontSize * 1.15, raw.height || fontSize * 1.15);
          const itemW = Math.max(8, raw.width || str.length * fontSize * 0.54);

          // Convert PDF bottom-left coordinates into scaled canvas top-left coordinates
          const toCanvasRect = (startCharRatio: number, endCharRatio: number) => {
            const subX = pdfX + itemW * startCharRatio;
            const subW = itemW * (endCharRatio - startCharRatio);
            const canvasX = subX * scale;
            const canvasY = viewport.height - (pdfY + itemH * 0.9) * scale;
            return {
              x: Math.max(0, canvasX - 3),
              y: Math.max(0, canvasY - 2),
              w: subW * scale + 6,
              h: itemH * scale + 5,
            };
          };

          // Masked Aadhaar Mode: cover ONLY first 8 digits, leaving last 4 visible!
          if (maskAadhaarOnly) {
            const aadhaarMatchRe = /(?<!\d)([2-9]\d{3}[\s-]?\d{4}[\s-]?\d{4})(?!\d)/g;
            for (const m of str.matchAll(aadhaarMatchRe)) {
              const rawAadhaar = m[1];
              const digits = rawAadhaar.replace(/\D/g, '');
              if (digits.length === 12 && isValidVerhoeff(digits)) {
                const startIdx = m.index ?? 0;
                const maskLen = Math.max(8, rawAadhaar.length - 4);
                rectsToBlackout.push(
                  toCanvasRect(startIdx / str.length, (startIdx + maskLen) / str.length)
                );
                // Verify the full unmasked Aadhaar number no longer survives in text stream
                verificationTerms.push(rawAadhaar);
              }
            }
          }

          // Match explicit / detected PII terms
          for (const term of cleanTerms) {
            const tLower = term.toLowerCase();
            const tCompact = tLower.replace(/[\s-]+/g, '');

            // If Masked Aadhaar Mode is active and this term IS a Verhoeff Aadhaar, mask first 8 digits only
            const termDigits = term.replace(/\D/g, '');
            const isAadhaarTerm =
              maskAadhaarOnly && termDigits.length === 12 && isValidVerhoeff(termDigits);

            const directPos = strLower.indexOf(tLower);
            if (directPos !== -1) {
              const endPos = isAadhaarTerm
                ? directPos + Math.max(8, term.length - 4)
                : directPos + term.length;
              rectsToBlackout.push(toCanvasRect(directPos / str.length, endPos / str.length));
            } else if (tCompact.length >= 4 && strCompact.includes(tCompact)) {
              rectsToBlackout.push(toCanvasRect(0, isAadhaarTerm ? 0.68 : 1));
            }
          }
        }

        // Add any user-specified normalized boxes on this page
        for (const box of customBoxes) {
          if (box.pageIndex === pIdx) {
            rectsToBlackout.push({
              x: box.xRatio * viewport.width,
              y: box.yRatio * viewport.height,
              w: box.wRatio * viewport.width,
              h: box.hRatio * viewport.height,
            });
          }
        }
      }

      if (rectsToBlackout.length === 0) {
        // Page has no redacted terms -> preserve original vector page cleanly
        const [copied] = await outPdfLib.copyPages(srcPdfLib, [pIdx]);
        outPdfLib.addPage(copied);
        continue;
      }

      // True rasterization: render full page to canvas, paint permanent opaque black boxes in pixels
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context is unavailable.');

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await pdfJsPage.render({ canvas, viewport }).promise;

      ctx.fillStyle = '#000000';
      for (const rect of rectsToBlackout) {
        ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
        boxesPainted += 1;
      }

      const rasterBytes = await canvasToUint8Array(canvas, 'image/jpeg', 0.92);
      const embeddedImg = await outPdfLib.embedJpg(rasterBytes);
      const origSize = srcPdfLib.getPage(pIdx).getSize();
      const newPage = outPdfLib.addPage([origSize.width, origSize.height]);
      newPage.drawImage(embeddedImg, {
        x: 0,
        y: 0,
        width: origSize.width,
        height: origSize.height,
      });
      redactedPageNumbers.push(pageNum);
    }

    const outBytes = await outPdfLib.save({ useObjectStreams: true });

    // Post-redaction forensic verification: extract text from the newly built PDF & prove 0 leaks!
    const postExtract = await extractPdfSpatialText(outBytes);
    const verification = verifyPostRedactionClean(postExtract.fullText, verificationTerms);

    return {
      bytes: outBytes,
      redactedPageNumbers,
      boxesPainted,
      verification,
    };
  } finally {
    await loadingTask.destroy();
  }
}

export interface TargetCompressResult {
  bytes: Uint8Array;
  beforeBytes: number;
  afterBytes: number;
  targetBytes: number;
  hitTarget: boolean;
  usedScale: number;
  usedQuality: number;
  savedBytes: number;
  savingsPercent: number;
}

/**
 * Target File Size Compressor (<200 KB, <500 KB, <1 MB, <2 MB):
 * Renders pages via lazy pdfjs-dist and binary-searches JPEG quality across DPI scales
 * to hit strict government/college portal file size limits locally.
 */
export async function compressPdfToTargetSize(
  buffer: Uint8Array,
  targetBytes: number
): Promise<TargetCompressResult> {
  if (!Number.isFinite(targetBytes) || targetBytes < 16 * 1024) {
    throw new Error('Target file size must be at least 16 KB.');
  }

  const beforeBytes = buffer.byteLength;
  const pdfjsLib = await loadPdfJs();
  const loadingTask = pdfjsLib.getDocument({ data: cloneUint8Array(buffer) });
  const pdfJsDoc = await loadingTask.promise;

  try {
    const numPages = pdfJsDoc.numPages;
    const srcPdfLib = await PDFDocument.load(buffer, { updateMetadata: false });
    const origDims = srcPdfLib.getPages().map((p) => p.getSize());

    // Helper: render all pages once at a given scale, then rebuild PDF at a given JPEG quality
    const renderPagesAtScale = async (scale: number): Promise<HTMLCanvasElement[]> => {
      const canvases: HTMLCanvasElement[] = [];
      for (let i = 1; i <= numPages; i += 1) {
        const page = await pdfJsDoc.getPage(i);
        const vp = page.getViewport({ scale });
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.floor(vp.width));
        c.height = Math.max(1, Math.floor(vp.height));
        const ctx = c.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D context is unavailable.');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, c.width, c.height);
        await page.render({ canvas: c, viewport: vp }).promise;
        canvases.push(c);
      }
      return canvases;
    };

    const buildPdfAtQuality = async (
      canvases: HTMLCanvasElement[],
      quality: number
    ): Promise<Uint8Array> => {
      const outDoc = await PDFDocument.create();
      for (let i = 0; i < canvases.length; i += 1) {
        const jpgBytes = await canvasToUint8Array(canvases[i], 'image/jpeg', quality);
        const embedded = await outDoc.embedJpg(jpgBytes);
        const dim = origDims[i] ?? { width: 595.28, height: 841.89 };
        const page = outDoc.addPage([dim.width, dim.height]);
        page.drawImage(embedded, { x: 0, y: 0, width: dim.width, height: dim.height });
      }
      return outDoc.save({ useObjectStreams: true, addDefaultPage: false });
    };

    const scales = [1.45, 1.15, 0.9, 0.72, 0.55];
    let bestBytes: Uint8Array | null = null;
    let bestScale = scales[scales.length - 1];
    let bestQuality = 0.2;
    let hitTarget = false;

    for (const scale of scales) {
      const canvases = await renderPagesAtScale(scale);

      // Quick probe at lowest quality for this scale; if even q=0.22 exceeds target, drop scale immediately
      const minProbe = await buildPdfAtQuality(canvases, 0.22);
      if (!bestBytes || minProbe.byteLength < bestBytes.byteLength) {
        bestBytes = minProbe;
        bestScale = scale;
        bestQuality = 0.22;
      }

      if (minProbe.byteLength > targetBytes) {
        continue;
      }

      // Binary search for the highest quality at this scale that stays strictly <= targetBytes
      let low = 0.22;
      let high = 0.88;
      let winningBytes = minProbe;
      let winningQ = 0.22;

      for (let step = 0; step < 5; step += 1) {
        const mid = Number(((low + high) / 2).toFixed(2));
        const candidate = await buildPdfAtQuality(canvases, mid);
        if (candidate.byteLength <= targetBytes) {
          winningBytes = candidate;
          winningQ = mid;
          low = mid;
        } else {
          high = mid;
        }
      }

      bestBytes = winningBytes;
      bestScale = scale;
      bestQuality = winningQ;
      hitTarget = true;
      break;
    }

    const finalBytes = bestBytes ?? buffer;
    const afterBytes = finalBytes.byteLength;
    const savedBytes = beforeBytes - afterBytes;
    const savingsPercent =
      beforeBytes > 0 ? Number(((savedBytes / beforeBytes) * 100).toFixed(1)) : 0;

    return {
      bytes: finalBytes,
      beforeBytes,
      afterBytes,
      targetBytes,
      hitTarget,
      usedScale: bestScale,
      usedQuality: bestQuality,
      savedBytes,
      savingsPercent,
    };
  } finally {
    await loadingTask.destroy();
  }
}

/**
 * Generates a realistic synthetic Demo PDF containing Verhoeff-valid test Aadhaar, PAN, IFSC,
 * UPI, Resume sections, and Invoice amounts so visitors can 1-tap test PII Redaction, Masked Aadhaar,
 * Resume ATS, Markdown export, and Text/Amount Diff offline.
 */
export async function createDemoPiiInvoicePdf(variant: 'v1' | 'v2' = 'v1'): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  // Synthetic 11-digit base + real Verhoeff check digit (guaranteed valid checksum, completely synthetic)
  const syntheticBase = '23456789012';
  const syntheticAadhaar = `${syntheticBase}${computeVerhoeffCheckDigit(syntheticBase)}`;
  const formattedAadhaar = `${syntheticAadhaar.slice(0, 4)} ${syntheticAadhaar.slice(4, 8)} ${syntheticAadhaar.slice(8, 12)}`;

  doc.setTitle(variant === 'v1' ? 'Demo KYC & Vendor Invoice v1' : 'Demo KYC & Vendor Invoice v2');
  doc.setAuthor('PocketPDF Demo Fixture');
  doc.setCreator('PocketPDF Local Synthetic Generator');

  const page = doc.addPage([595.28, 841.89]);

  page.drawRectangle({
    x: 48,
    y: 774,
    width: 499,
    height: 4,
    color: rgb(0.02, 0.71, 0.83),
  });

  page.drawText(
    variant === 'v1'
      ? 'SYNTHETIC DEMO KYC & CONSULTING INVOICE (V1)'
      : 'SYNTHETIC DEMO KYC & CONSULTING INVOICE (V2 REVISED)',
    {
      x: 48,
      y: 742,
      size: 16,
      font: bold,
      color: rgb(0.06, 0.09, 0.16),
    }
  );

  const lines = [
    'Applicant Name: Aarav Sharma (Demo Profile)',
    `Aadhaar Number: ${formattedAadhaar}`,
    'PAN Card: ABCDE1234F',
    'Bank IFSC: SBIN0001234',
    'UPI Handle: aarav.demo@okhdfcbank',
    'Mobile: +91 9876543210',
    'Email: aarav.sharma@example.com',
    '',
    'Experience & Consulting Deliverables',
    '- Security Architecture Audit & Zero-Upload PWA Delivery',
    variant === 'v1'
      ? 'Base Consulting Fee: Rs. 45,000.00'
      : 'Base Consulting Fee: Rs. 54,000.00',
    variant === 'v1' ? 'GST (18%): Rs. 8,100.00' : 'GST (18%): Rs. 9,720.00',
    variant === 'v1' ? 'Total Payable: Rs. 53,100.00' : 'Total Payable: Rs. 63,720.00',
    '',
    'Education & Skills',
    '- B.Tech Computer Science · TypeScript, Cryptography, Offline Systems',
    variant === 'v1'
      ? 'Payment Terms: Net 15 days from invoice date.'
      : 'Payment Terms: Net 7 days from revised invoice date.',
  ];

  let y = 696;
  for (const line of lines) {
    if (!line) {
      y -= 14;
      continue;
    }
    const isHeading = line.startsWith('Experience') || line.startsWith('Education');
    page.drawText(line, {
      x: 48,
      y,
      size: isHeading ? 14 : 11,
      font: isHeading ? bold : regular,
      color: isHeading ? rgb(0.06, 0.09, 0.16) : rgb(0.18, 0.23, 0.3),
    });
    y -= isHeading ? 24 : 20;
  }

  return doc.save();
}

export interface RenderedPageThumbnail {
  pageIndex: number; // 0-based
  pageNumber: number; // 1-based
  dataUrl: string;
  width: number;
  height: number;
}

/**
 * Renders crisp low-memory JPEG thumbnail data URLs for PDF pages locally via lazy pdfjs-dist.
 * Capped at maxPages (default 48) so low-RAM Android devices stay snappy.
 */
export async function renderPdfThumbnails(
  buffer: Uint8Array,
  maxWidth = 220,
  maxPages = 48
): Promise<{ thumbnails: RenderedPageThumbnail[]; totalPages: number; truncated: boolean }> {
  const pdfjsLib = await loadPdfJs();
  const loadingTask = pdfjsLib.getDocument({ data: cloneUint8Array(buffer) });
  const pdfDoc = await loadingTask.promise;

  try {
    const totalPages = pdfDoc.numPages;
    const renderCount = Math.min(totalPages, maxPages);
    const thumbnails: RenderedPageThumbnail[] = [];
    const canvas = document.createElement('canvas');

    for (let pageNum = 1; pageNum <= renderCount; pageNum += 1) {
      const page = await pdfDoc.getPage(pageNum);
      const baseVp = page.getViewport({ scale: 1 });
      const scale = Math.min(1.1, Math.max(0.2, maxWidth / Math.max(1, baseVp.width)));
      const vp = page.getViewport({ scale });

      canvas.width = Math.max(1, Math.floor(vp.width));
      canvas.height = Math.max(1, Math.floor(vp.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context is unavailable.');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({ canvas, viewport: vp }).promise;
      thumbnails.push({
        pageIndex: pageNum - 1,
        pageNumber: pageNum,
        dataUrl: canvas.toDataURL('image/jpeg', 0.82),
        width: canvas.width,
        height: canvas.height,
      });
    }

    return {
      thumbnails,
      totalPages,
      truncated: totalPages > renderCount,
    };
  } finally {
    await loadingTask.destroy();
  }
}

export interface VisualPageDiffResult {
  pageNumber: number;
  pagesA: number;
  pagesB: number;
  width: number;
  height: number;
  totalPixels: number;
  changedPixels: number;
  diffPercent: number;
  dataUrlA: string;
  dataUrlB: string;
  diffDataUrl: string;
  diffPngBytes: Uint8Array;
}

/**
 * Renders the specified 1-based page from two PDFs onto matching offscreen canvases,
 * computes a crimson pixel-difference heatmap via computeRgbaPixelDiff(), and returns
 * Side-by-Side previews plus a downloadable PNG visual diff proof.
 */
export async function renderVisualPdfPageDiff(
  bufferA: Uint8Array,
  bufferB: Uint8Array,
  pageNumber = 1,
  scale = 1.25
): Promise<VisualPageDiffResult> {
  const pdfjsLib = await loadPdfJs();
  const taskA = pdfjsLib.getDocument({ data: cloneUint8Array(bufferA) });
  const taskB = pdfjsLib.getDocument({ data: cloneUint8Array(bufferB) });

  try {
    const [docA, docB] = await Promise.all([taskA.promise, taskB.promise]);
    const pagesA = docA.numPages;
    const pagesB = docB.numPages;
    const maxPages = Math.max(pagesA, pagesB);
    const safePage = Math.min(Math.max(1, Math.floor(pageNumber)), maxPages);

    const pageA = safePage <= pagesA ? await docA.getPage(safePage) : null;
    const pageB = safePage <= pagesB ? await docB.getPage(safePage) : null;

    const vpA = pageA ? pageA.getViewport({ scale }) : null;
    const vpB = pageB ? pageB.getViewport({ scale }) : null;

    const width = Math.max(
      1,
      Math.floor(Math.max(vpA?.width ?? 0, vpB?.width ?? 0, 595 * scale))
    );
    const height = Math.max(
      1,
      Math.floor(Math.max(vpA?.height ?? 0, vpB?.height ?? 0, 842 * scale))
    );

    const renderOnto = async (
      page: Awaited<ReturnType<typeof docA.getPage>> | null,
      vp: ReturnType<Awaited<ReturnType<typeof docA.getPage>>['getViewport']> | null
    ) => {
      const c = document.createElement('canvas');
      c.width = width;
      c.height = height;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('Canvas 2D context is unavailable.');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      if (page && vp) {
        await page.render({ canvas: c, viewport: vp }).promise;
      }
      return {
        dataUrl: c.toDataURL('image/png'),
        imageData: ctx.getImageData(0, 0, width, height).data,
      };
    };

    const [renA, renB] = await Promise.all([renderOnto(pageA, vpA), renderOnto(pageB, vpB)]);
    const diff = computeRgbaPixelDiff(renA.imageData, renB.imageData, width, height, 24);

    const diffCanvas = document.createElement('canvas');
    diffCanvas.width = width;
    diffCanvas.height = height;
    const diffCtx = diffCanvas.getContext('2d');
    if (!diffCtx) throw new Error('Canvas 2D context is unavailable.');
    const imgData = diffCtx.createImageData(width, height);
    imgData.data.set(diff.diffRgba);
    diffCtx.putImageData(imgData, 0, 0);

    const diffDataUrl = diffCanvas.toDataURL('image/png');
    const diffPngBytes = await canvasToUint8Array(diffCanvas, 'image/png');

    return {
      pageNumber: safePage,
      pagesA,
      pagesB,
      width,
      height,
      totalPixels: diff.totalPixels,
      changedPixels: diff.changedPixels,
      diffPercent: diff.diffPercent,
      dataUrlA: renA.dataUrl,
      dataUrlB: renB.dataUrl,
      diffDataUrl,
      diffPngBytes,
    };
  } finally {
    await Promise.all([taskA.destroy(), taskB.destroy()]);
  }
}

export interface BlankDupPageFinding {
  pageIndex: number; // 0-based
  pageNumber: number; // 1-based
  inkPercent: number;
  isBlank: boolean;
  duplicateOfPage: number | null; // 1-based original page number
  hammingDistance: number | null;
  thumbnailUrl: string;
}

export interface BlankDupScanReport {
  totalPages: number;
  blankCount: number;
  duplicateCount: number;
  findings: BlankDupPageFinding[];
}

/**
 * Scans every PDF page locally via lazy pdfjs-dist to detect blank scanner pages
 * and exact/near-identical duplicate pages using ink-ratio and 16x16 perceptual hashing.
 */
export async function scanPdfBlankAndDuplicatePages(
  buffer: Uint8Array,
  options: { blankInkThreshold?: number; duplicateMaxHamming?: number } = {}
): Promise<BlankDupScanReport> {
  const blankThreshold = options.blankInkThreshold ?? 0.0035;
  const maxHamming = options.duplicateMaxHamming ?? 10;

  const pdfjsLib = await loadPdfJs();
  const loadingTask = pdfjsLib.getDocument({ data: cloneUint8Array(buffer) });
  const pdfDoc = await loadingTask.promise;

  try {
    const totalPages = pdfDoc.numPages;
    const findings: BlankDupPageFinding[] = [];
    const seenHashes: Array<{ pageNumber: number; hash: string; inkRatio: number }> = [];
    const canvas = document.createElement('canvas');

    let blankCount = 0;
    let duplicateCount = 0;

    for (let pageNum = 1; pageNum <= totalPages; pageNum += 1) {
      const page = await pdfDoc.getPage(pageNum);
      const baseVp = page.getViewport({ scale: 1 });
      const scale = Math.min(0.8, Math.max(0.18, 160 / Math.max(1, baseVp.width)));
      const vp = page.getViewport({ scale });

      canvas.width = Math.max(16, Math.floor(vp.width));
      canvas.height = Math.max(16, Math.floor(vp.height));
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('Canvas 2D context is unavailable.');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({ canvas, viewport: vp }).promise;
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      const analysis = analyzePageRgbaForBlankAndHash(
        imgData,
        canvas.width,
        canvas.height,
        blankThreshold
      );

      let duplicateOfPage: number | null = null;
      let matchedDist: number | null = null;

      if (analysis.isBlank) {
        blankCount += 1;
      } else {
        for (const prev of seenHashes) {
          const dist = computeBitHashHammingDistance(analysis.perceptualHash, prev.hash);
          const inkDiff = Math.abs(analysis.inkRatio - prev.inkRatio);
          if (dist <= maxHamming && inkDiff <= 0.025) {
            duplicateOfPage = prev.pageNumber;
            matchedDist = dist;
            duplicateCount += 1;
            break;
          }
        }
        if (duplicateOfPage === null) {
          seenHashes.push({
            pageNumber: pageNum,
            hash: analysis.perceptualHash,
            inkRatio: analysis.inkRatio,
          });
        }
      }

      findings.push({
        pageIndex: pageNum - 1,
        pageNumber: pageNum,
        inkPercent: Number((analysis.inkRatio * 100).toFixed(2)),
        isBlank: analysis.isBlank,
        duplicateOfPage,
        hammingDistance: matchedDist,
        thumbnailUrl: canvas.toDataURL('image/jpeg', 0.72),
      });
    }

    return {
      totalPages,
      blankCount,
      duplicateCount,
      findings,
    };
  } finally {
    await loadingTask.destroy();
  }
}

export interface GrayscalePrintPdfResult {
  bytes: Uint8Array;
  beforeBytes: number;
  afterBytes: number;
  pageCount: number;
  mode: GrayscalePrintMode;
}

/**
 * Converts a PDF locally into crisp Grayscale, Ink-Saver (background whitened), or High-Contrast B&W
 * for economical monochrome printing and reduced file size.
 */
export async function convertPdfToGrayscalePrint(
  buffer: Uint8Array,
  options: { mode: GrayscalePrintMode; scale?: number; quality?: number }
): Promise<GrayscalePrintPdfResult> {
  const scale = Math.min(2.2, Math.max(1.0, options.scale ?? 1.55));
  const quality = Math.min(0.95, Math.max(0.45, options.quality ?? 0.82));

  const pdfjsLib = await loadPdfJs();
  const loadingTask = pdfjsLib.getDocument({ data: cloneUint8Array(buffer) });
  const pdfJsDoc = await loadingTask.promise;

  try {
    const srcPdfLib = await PDFDocument.load(buffer, { updateMetadata: false });
    const outPdf = await PDFDocument.create();
    const origPages = srcPdfLib.getPages();
    const canvas = document.createElement('canvas');

    for (let i = 0; i < pdfJsDoc.numPages; i += 1) {
      const page = await pdfJsDoc.getPage(i + 1);
      const vp = page.getViewport({ scale });
      canvas.width = Math.max(1, Math.floor(vp.width));
      canvas.height = Math.max(1, Math.floor(vp.height));

      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('Canvas 2D context is unavailable.');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({ canvas, viewport: vp }).promise;
      const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
      applyGrayscalePrintFilterToRgba(frame.data, options.mode);
      ctx.putImageData(frame, 0, 0);

      const jpgBytes = await canvasToUint8Array(canvas, 'image/jpeg', quality);
      const embedded = await outPdf.embedJpg(jpgBytes);
      const dim = origPages[i]?.getSize() ?? { width: 595.28, height: 841.89 };
      const outPage = outPdf.addPage([dim.width, dim.height]);
      outPage.drawImage(embedded, { x: 0, y: 0, width: dim.width, height: dim.height });
    }

    const outBytes = await outPdf.save({ useObjectStreams: true, addDefaultPage: false });
    return {
      bytes: outBytes,
      beforeBytes: buffer.byteLength,
      afterBytes: outBytes.byteLength,
      pageCount: pdfJsDoc.numPages,
      mode: options.mode,
    };
  } finally {
    await loadingTask.destroy();
  }
}
