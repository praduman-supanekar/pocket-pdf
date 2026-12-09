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
import {
  addRealPdfAnnotations,
  applyEinkDyslexiaFilterToRgba,
  buildOfflineDocxFromPages,
  type EinkDyslexiaMode,
  type OfflineDocxBuildResult,
  type PdfAnnotationSpec,
} from './pdfEngineV40';
import {
  embedClickableUriLinksOnPdf,
  extractUrlsAndEmailsFromText,
  packSmartRenamedBatchZip,
  warpPerspectiveRgba,
  type DetectedLinkRegion,
  type PerspectiveQuad,
  type SmartRenamedEntry,
  type SmartRenameInputDoc,
} from './pdfEngineV41';
import {
  analyzeDocumentReadability,
  extractPdfOutlinesTree,
  formatOutlinesToMarkdownAndCsv,
  scanPagesForClauseRisks,
  type ClauseRiskHit,
  type ExtractedOutlineNode,
  type ReadabilityStatsReport,
} from './pdfEngineV42';
import {
  applyGlossaryTranslation,
  applyOtsuBinarizeAndDenoiseRgba,
  classifyAndTagDocument,
  computeRgbaInkCoverage,
  embedDocumentClassificationTagsInPdf,
  searchAcrossIndexedDocuments,
  summarizeDocumentExtractive,
  type ClassificationResult,
  type ConcordanceHit,
  type ExtractiveSummaryResult,
  type GlossaryPair,
  type GlossaryTranslationResult,
  type InkCoverageMetrics,
} from './pdfEngineV43';
import {
  applyDarkModeInvertToRgba,
  applyOrderedBayerDitherRgba,
  buildStandaloneHtmlFromPages,
  estimateSkewAngleDegFromRgba,
  type DarkModePalette,
} from './pdfEngineV50';
import {
  auditScreenReaderReadingOrder,
  extractAcademicCitationsFromText,
  extractInvoiceReceiptStructuredData,
  type CitationHarvestReport,
  type ExtractedInvoiceData,
  type ReadingOrderAuditReport,
} from './pdfEngineV51';
import {
  auditKeywordsAcrossPages,
  cleanAndReflowExtractedPdfText,
  detectHeadingsFromSpatialLines,
  type CleanedPlainTextResult,
  type DetectedHeadingCandidate,
  type KeywordAuditReport,
} from './pdfEngineV52';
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

/**
 * Extracts structured lines from a PDF via pdfjs-dist and builds a real offline .docx (OOXML)
 * plus clean plain text with zero server uploads.
 */
export async function convertPdfToOfflineDocx(
  buffer: Uint8Array,
  options?: { title?: string; includePageBreaks?: boolean; includePageHeaders?: boolean }
): Promise<OfflineDocxBuildResult> {
  const extracted = await extractPdfSpatialText(buffer);
  return buildOfflineDocxFromPages(
    extracted.pages.map((p) => ({
      pageNumber: p.pageNumber,
      lines: p.lines,
      rawText: p.text,
    })),
    options
  );
}

export interface EinkDyslexiaPdfResult {
  bytes: Uint8Array;
  beforeBytes: number;
  afterBytes: number;
  pageCount: number;
  mode: EinkDyslexiaMode;
}

/**
 * Renders PDF pages locally and applies E-Ink crisp contrast or Dyslexia low-glare paper tinting
 * (warm cream, pastel blue, mint, or high-contrast dark ink).
 */
export async function convertPdfForEinkDyslexia(
  buffer: Uint8Array,
  options: { mode: EinkDyslexiaMode; scale?: number; quality?: number }
): Promise<EinkDyslexiaPdfResult> {
  const scale = Math.min(2.2, Math.max(1.0, options.scale ?? 1.55));
  const quality = Math.min(0.95, Math.max(0.5, options.quality ?? 0.86));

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
      applyEinkDyslexiaFilterToRgba(frame.data, options.mode);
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

/* ============================================================================
 * PART 2 (v4.1.0) BROWSER-SIDE CANVAS / PDFJS WRAPPERS (TOOLS 15, 19, 20, 22, 24)
 * ========================================================================== */

function loadBlobToHtmlImage(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode image file locally in browser.'));
    };
    img.src = url;
  });
}

export interface ModernImagesToPdfResult {
  bytes: Uint8Array;
  pageCount: number;
  convertedNames: string[];
}

/**
 * Tool 15: Converts WebP, SVG, BMP, GIF, PNG, or JPEG blobs into a cleanly fitted PDF locally
 * by decoding via Canvas 2D and embedding crisp JPEG/PNG frames in pdf-lib.
 */
export async function convertModernImagesToPdf(
  files: Array<{ name: string; blob: Blob }>,
  options?: { preset?: 'A4' | 'LETTER' | 'FIT'; quality?: number }
): Promise<ModernImagesToPdfResult> {
  if (!files || files.length === 0) {
    throw new Error('Select at least one WebP, SVG, BMP, GIF, PNG, or JPG image.');
  }
  const preset = options?.preset ?? 'A4';
  const quality = Math.min(0.96, Math.max(0.65, options?.quality ?? 0.92));
  const doc = await PDFDocument.create();
  const convertedNames: string[] = [];

  for (const item of files) {
    const img = await loadBlobToHtmlImage(item.blob);
    const naturalW = Math.max(1, img.naturalWidth || img.width || 800);
    const naturalH = Math.max(1, img.naturalHeight || img.height || 600);

    // Clamp extremely large mobile photos to 2200px max edge for low-RAM Android safety
    const maxEdge = 2200;
    const downScale = Math.min(1, maxEdge / Math.max(naturalW, naturalH));
    const drawW = Math.max(1, Math.round(naturalW * downScale));
    const drawH = Math.max(1, Math.round(naturalH * downScale));

    const canvas = document.createElement('canvas');
    canvas.width = drawW;
    canvas.height = drawH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context is unavailable.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, drawW, drawH);
    ctx.drawImage(img, 0, 0, drawW, drawH);

    const isSvg = item.name.toLowerCase().endsWith('.svg') || item.blob.type === 'image/svg+xml';
    const embedded = isSvg
      ? await doc.embedPng(await canvasToUint8Array(canvas, 'image/png'))
      : await doc.embedJpg(await canvasToUint8Array(canvas, 'image/jpeg', quality));

    if (preset === 'FIT') {
      const pageW = Math.min(841.89, Math.max(240, drawW * 0.75));
      const pageH = pageW * (drawH / drawW);
      const page = doc.addPage([pageW, pageH]);
      page.drawImage(embedded, { x: 0, y: 0, width: pageW, height: pageH });
    } else {
      const baseW = preset === 'LETTER' ? 612 : 595.28;
      const baseH = preset === 'LETTER' ? 792 : 841.89;
      const isLandscape = drawW > drawH;
      const pageW = isLandscape ? baseH : baseW;
      const pageH = isLandscape ? baseW : baseH;
      const margin = 28;
      const fitScale = Math.min((pageW - margin * 2) / drawW, (pageH - margin * 2) / drawH);
      const finalW = drawW * fitScale;
      const finalH = drawH * fitScale;
      const page = doc.addPage([pageW, pageH]);
      page.drawImage(embedded, {
        x: (pageW - finalW) / 2,
        y: (pageH - finalH) / 2,
        width: finalW,
        height: finalH,
      });
    }
    convertedNames.push(item.name);
  }

  doc.setTitle('Converted Image Portfolio');
  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return { bytes, pageCount: doc.getPageCount(), convertedNames };
}

export interface NormalizedQuad {
  topLeft: { x: number; y: number };
  topRight: { x: number; y: number };
  bottomRight: { x: number; y: number };
  bottomLeft: { x: number; y: number };
}

export interface PerspectiveDewarpResult {
  bytes: Uint8Array;
  previewDataUrl: string;
  outWidth: number;
  outHeight: number;
}

/**
 * Tool 19: Rectifies a skewed document photo using 4 normalized corner coordinates (0..1),
 * executes warpPerspectiveRgba(), optionally enhances document contrast, and wraps into A4 PDF.
 */
export async function dewarpImageFileToPdf(
  blob: Blob,
  quadNorm: NormalizedQuad,
  options?: { enhanceScanContrast?: boolean; outputWidth?: number; outputHeight?: number }
): Promise<PerspectiveDewarpResult> {
  const img = await loadBlobToHtmlImage(blob);
  const srcW = Math.min(1400, Math.max(4, img.naturalWidth || img.width || 800));
  const aspect = (img.naturalHeight || img.height || 1000) / Math.max(1, img.naturalWidth || img.width || 800);
  const srcH = Math.max(4, Math.round(srcW * aspect));

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = srcW;
  srcCanvas.height = srcH;
  const srcCtx = srcCanvas.getContext('2d', { willReadFrequently: true });
  if (!srcCtx) throw new Error('Canvas 2D context is unavailable.');
  srcCtx.fillStyle = '#ffffff';
  srcCtx.fillRect(0, 0, srcW, srcH);
  srcCtx.drawImage(img, 0, 0, srcW, srcH);
  const srcRgba = srcCtx.getImageData(0, 0, srcW, srcH).data;

  const quadPx: PerspectiveQuad = {
    topLeft: { x: quadNorm.topLeft.x * (srcW - 1), y: quadNorm.topLeft.y * (srcH - 1) },
    topRight: { x: quadNorm.topRight.x * (srcW - 1), y: quadNorm.topRight.y * (srcH - 1) },
    bottomRight: { x: quadNorm.bottomRight.x * (srcW - 1), y: quadNorm.bottomRight.y * (srcH - 1) },
    bottomLeft: { x: quadNorm.bottomLeft.x * (srcW - 1), y: quadNorm.bottomLeft.y * (srcH - 1) },
  };

  const outWidth = Math.min(1200, Math.max(320, options?.outputWidth ?? 840));
  const outHeight = Math.min(1700, Math.max(320, options?.outputHeight ?? 1188));
  const warped = warpPerspectiveRgba(srcRgba, srcW, srcH, quadPx, outWidth, outHeight);

  if (options?.enhanceScanContrast) {
    for (let i = 0; i < warped.length; i += 4) {
      for (let c = 0; c < 3; c += 1) {
        const v = warped[i + c];
        const stretched = Math.round(((v - 26) / 206) * 255);
        warped[i + c] = Math.max(0, Math.min(255, stretched));
      }
    }
  }

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outWidth;
  outCanvas.height = outHeight;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) throw new Error('Canvas 2D context is unavailable.');
  const outImg = outCtx.createImageData(outWidth, outHeight);
  outImg.data.set(warped);
  outCtx.putImageData(outImg, 0, 0);

  const previewDataUrl = outCanvas.toDataURL('image/jpeg', 0.88);
  const jpgBytes = await canvasToUint8Array(outCanvas, 'image/jpeg', 0.9);

  const doc = await PDFDocument.create();
  const embedded = await doc.embedJpg(jpgBytes);
  const page = doc.addPage([595.28, 841.89]);
  page.drawImage(embedded, { x: 18, y: 18, width: 559.28, height: 805.89 });
  doc.setTitle('Dewarped Camera Scan');
  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });

  return { bytes, previewDataUrl, outWidth, outHeight };
}

export interface DpiDownsampleResult {
  bytes: Uint8Array;
  beforeBytes: number;
  afterBytes: number;
  savedBytes: number;
  savingsPercent: number;
  pageCount: number;
  targetDpi: number;
}

/**
 * Tool 20: Selective Image DPI Downsampler (72 / 96 / 120 / 150 DPI) with optional RGB->Gray
 * conversion for strict mobile/portal size budgets.
 */
export async function downsamplePdfByDpi(
  buffer: Uint8Array,
  options: { targetDpi: 72 | 96 | 120 | 150; grayscale?: boolean; quality?: number }
): Promise<DpiDownsampleResult> {
  const targetDpi = options.targetDpi;
  const scale = targetDpi / 72;
  const quality = Math.min(0.92, Math.max(0.38, options.quality ?? 0.72));
  const grayscale = Boolean(options.grayscale);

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
      if (grayscale) {
        const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
        applyGrayscalePrintFilterToRgba(frame.data, 'grayscale');
        ctx.putImageData(frame, 0, 0);
      }

      const jpgBytes = await canvasToUint8Array(canvas, 'image/jpeg', quality);
      const embedded = await outPdf.embedJpg(jpgBytes);
      const dim = origPages[i]?.getSize() ?? { width: 595.28, height: 841.89 };
      const outPage = outPdf.addPage([dim.width, dim.height]);
      outPage.drawImage(embedded, { x: 0, y: 0, width: dim.width, height: dim.height });
    }

    const outBytes = await outPdf.save({ useObjectStreams: true, addDefaultPage: false });
    const beforeBytes = buffer.byteLength;
    const afterBytes = outBytes.byteLength;
    const savedBytes = beforeBytes - afterBytes;
    const savingsPercent =
      beforeBytes > 0 ? Number(((savedBytes / beforeBytes) * 100).toFixed(1)) : 0;

    return {
      bytes: outBytes,
      beforeBytes,
      afterBytes,
      savedBytes,
      savingsPercent,
      pageCount: pdfJsDoc.numPages,
      targetDpi,
    };
  } finally {
    await loadingTask.destroy();
  }
}

/**
 * Tool 22: Extracts real text from every loaded PDF via pdfjs-dist, infers Date / Ref / GSTIN tokens,
 * and packages renamed PDFs + CSV/JSON index into a downloadable offline ZIP archive.
 */
export async function runSmartBatchRenamePdfsToZip(
  files: Array<{ name: string; bytes: Uint8Array; pageCount: number; titleMeta?: string | null }>,
  pattern: string
): Promise<{ zipBytes: Uint8Array; csvIndex: string; entries: SmartRenamedEntry[] }> {
  const docs: SmartRenameInputDoc[] = [];
  for (const f of files) {
    const extracted = await extractPdfSpatialText(f.bytes);
    docs.push({
      originalName: f.name,
      bytes: f.bytes,
      extractedText: extracted.fullText,
      pageCount: f.pageCount,
      titleMeta: f.titleMeta ?? null,
    });
  }
  return packSmartRenamedBatchZip(docs, pattern);
}

/**
 * Tool 24: Scans spatial PDF text items via pdfjs-dist, finds plain-text URLs and email addresses,
 * maps exact character bounding boxes, and embeds real ISO clickable /URI Link annotations.
 */
export async function autoLinkUrlsInPdf(
  buffer: Uint8Array,
  options?: { drawUnderlineBorder?: boolean }
): Promise<{ bytes: Uint8Array; linksAdded: number; detected: DetectedLinkRegion[] }> {
  const extracted = await extractPdfSpatialText(buffer);
  const detected: DetectedLinkRegion[] = [];

  for (const page of extracted.pages) {
    for (const item of page.items) {
      const found = extractUrlsAndEmailsFromText(item.text);
      if (found.length === 0) continue;
      for (const f of found) {
        const idx = item.text.indexOf(f.raw);
        const startRatio = idx >= 0 && item.text.length > 0 ? idx / item.text.length : 0;
        const lenRatio = item.text.length > 0 ? Math.min(1, f.raw.length / item.text.length) : 1;
        detected.push({
          pageNumber: page.pageNumber,
          uri: f.uri,
          displayText: f.raw,
          x: item.x + item.width * startRatio,
          y: Math.max(0, item.y - 2),
          width: Math.max(24, item.width * lenRatio),
          height: Math.max(12, item.height * 1.1),
        });
      }
    }
  }

  const res = await embedClickableUriLinksOnPdf(buffer, detected, options);
  return { bytes: res.bytes, linksAdded: res.linksAdded, detected };
}

/* ============================================================================
 * PART 3 (v4.2.0) BROWSER-SIDE PDFJS WRAPPERS (TOOLS 28, 33, 34)
 * ========================================================================== */

function rgbTupleToHex(tuple: [number, number, number]): string {
  return (
    '#' +
    tuple
      .map((c) => Math.max(0, Math.min(255, Math.round(c * 255))).toString(16).padStart(2, '0'))
      .join('')
  );
}

/**
 * Generates a realistic 2-page synthetic Master Services Agreement (MSA) PDF locally
 * containing Indemnity, Auto-Renewal, Limitation of Liability, Arbitration, and Non-Compete
 * clauses so users can 1-tap test Clause Risk Highlighter, Readability Stats, and Forensics.
 */
export async function createDemoLegalContractPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  doc.setTitle('Master Services Agreement — Demo Contract');
  doc.setAuthor('PocketPDF Legal Demo Generator');
  doc.setCreator('PocketPDF Offline Studio');
  doc.setProducer('PocketPDF Deterministic Generator');

  const p1 = doc.addPage([595.28, 841.89]);
  p1.drawRectangle({ x: 44, y: 774, width: 507, height: 4, color: rgb(0.49, 0.23, 0.93) });
  p1.drawText('MASTER SERVICES AGREEMENT (SYNTHETIC DEMO)', {
    x: 44,
    y: 744,
    size: 16,
    font: bold,
    color: rgb(0.06, 0.09, 0.16),
  });

  const p1Lines = [
    '1. Scope of Offline Consulting Services',
    'Vendor shall deliver local software architecture and compliance verification milestones.',
    '',
    '2. Term & Automatic Renewal',
    'This Agreement includes a 24-month lock-in period and shall auto-renew annually unless',
    'written cancellation notice is received 60 days prior to the renewal date.',
    '',
    '3. Indemnification & Hold Harmless',
    'Contractor agrees to indemnify and hold harmless Client against all third-party claims,',
    'intellectual property suits, and consequential damages arising out of deliverables.',
    '',
    '4. Limitation of Liability & Liquidated Damages',
    'Notwithstanding any limitation of liability, breach of confidentiality triggers liquidated',
    'damages of Rs. 5,00,000 and unlimited liability for gross negligence.',
  ];

  let y = 702;
  for (const ln of p1Lines) {
    if (!ln) {
      y -= 14;
      continue;
    }
    const isHdr = /^\d+\./.test(ln);
    p1.drawText(ln, {
      x: 44,
      y,
      size: isHdr ? 13 : 10.5,
      font: isHdr ? bold : regular,
      color: isHdr ? rgb(0.06, 0.09, 0.16) : rgb(0.18, 0.22, 0.3),
    });
    y -= isHdr ? 22 : 18;
  }

  const p2 = doc.addPage([595.28, 841.89]);
  p2.drawText('5. Non-Compete, Termination & Governing Law', {
    x: 44,
    y: 760,
    size: 14,
    font: bold,
    color: rgb(0.06, 0.09, 0.16),
  });
  const p2Lines = [
    'During the term and for 18 months thereafter, Vendor accepts a strict non-compete and',
    'non-solicitation obligation covering all enterprise banking clients.',
    '',
    'Client may terminate this Agreement without cause upon 15 days notice.',
    '',
    '6. Arbitration & Exclusive Jurisdiction',
    'All disputes shall be resolved by binding arbitration under Indian Arbitration Act with',
    'exclusive jurisdiction of courts in Mumbai under governing law of India.',
  ];
  let y2 = 724;
  for (const ln of p2Lines) {
    if (!ln) {
      y2 -= 14;
      continue;
    }
    const isHdr = /^\d+\./.test(ln);
    p2.drawText(ln, {
      x: 44,
      y: y2,
      size: isHdr ? 13 : 10.5,
      font: isHdr ? bold : regular,
      color: isHdr ? rgb(0.06, 0.09, 0.16) : rgb(0.18, 0.22, 0.3),
    });
    y2 -= isHdr ? 22 : 18;
  }

  return doc.save({ useObjectStreams: false });
}

export interface ClauseRiskHighlightResult {
  hits: ClauseRiskHit[];
  highlightedBytes: Uint8Array | null;
  annotationsAdded: number;
  pageCount: number;
}

/**
 * Tool 28: Extracts spatial text via pdfjs-dist, detects legal/contract risk clauses and custom
 * keywords locally, and optionally embeds genuine ISO 32000 /Highlight annotations over matched lines.
 */
export async function scanAndHighlightClauseRisksInPdf(
  buffer: Uint8Array,
  customKeywords: string[] = [],
  burnHighlights = true
): Promise<ClauseRiskHighlightResult> {
  const extracted = await extractPdfSpatialText(buffer);
  const hits = scanPagesForClauseRisks(
    extracted.pages.map((p) => ({ pageNumber: p.pageNumber, text: p.text })),
    customKeywords
  );

  if (!burnHighlights || hits.length === 0) {
    return {
      hits,
      highlightedBytes: null,
      annotationsAdded: 0,
      pageCount: extracted.pageCount,
    };
  }

  // Locate spatial bounding boxes on matching text items to place crisp ISO /Highlight annotations
  const specs: PdfAnnotationSpec[] = [];
  const usedKeys = new Set<string>();

  for (const hit of hits) {
    const pageDetail = extracted.pages.find((p) => p.pageNumber === hit.pageNumber);
    if (!pageDetail) continue;
    const needle = hit.matchedText.toLowerCase();

    let placed = false;
    for (const item of pageDetail.items) {
      if (item.text.toLowerCase().includes(needle)) {
        const key = `${hit.pageNumber}:${Math.round(item.x)}:${Math.round(item.y)}:${hit.ruleId}`;
        if (usedKeys.has(key)) continue;
        usedKeys.add(key);
        specs.push({
          subtype: 'Highlight',
          pageNumber: hit.pageNumber,
          x: Math.max(8, item.x - 2),
          y: Math.max(8, item.y - 2),
          width: Math.max(48, Math.min(pageDetail.width - item.x - 12, item.width + 8)),
          height: Math.max(12, item.height * 1.15),
          colorHex: rgbTupleToHex(hit.colorRgb),
          author: 'PocketPDF Clause Auditor',
          contents: `[${hit.severity.toUpperCase()}] ${hit.label}: ${hit.excerpt}`,
        });
        placed = true;
        break;
      }
    }

    // Fallback: match the first word of the excerpt if matchedText spanned multiple text runs
    if (!placed) {
      const token = hit.excerpt.split(/\s+/).find((w) => w.length >= 4)?.toLowerCase();
      if (token) {
        const item = pageDetail.items.find((it) => it.text.toLowerCase().includes(token));
        if (item) {
          const key = `${hit.pageNumber}:${Math.round(item.y)}:${hit.ruleId}`;
          if (!usedKeys.has(key)) {
            usedKeys.add(key);
            specs.push({
              subtype: 'Highlight',
              pageNumber: hit.pageNumber,
              x: Math.max(8, item.x - 2),
              y: Math.max(8, item.y - 2),
              width: Math.max(80, Math.min(pageDetail.width - item.x - 16, item.width + 64)),
              height: Math.max(12, item.height * 1.15),
              colorHex: rgbTupleToHex(hit.colorRgb),
              author: 'PocketPDF Clause Auditor',
              contents: `[${hit.severity.toUpperCase()}] ${hit.label}: ${hit.excerpt}`,
            });
          }
        }
      }
    }
  }

  if (specs.length === 0) {
    return {
      hits,
      highlightedBytes: null,
      annotationsAdded: 0,
      pageCount: extracted.pageCount,
    };
  }

  const annotated = await addRealPdfAnnotations(buffer, specs);
  return {
    hits,
    highlightedBytes: annotated.bytes,
    annotationsAdded: annotated.addedCount,
    pageCount: extracted.pageCount,
  };
}

export interface TocExtractionWithFallbackResult {
  nodes: ExtractedOutlineNode[];
  source: 'outlines' | 'headings';
  markdown: string;
  csv: string;
  json: string;
}

/**
 * Tool 33: Extracts embedded ISO 32000 /Outlines tree first; if none exist, falls back to
 * spatial font-size heading detection (>= 13.5 pt) via pdfjs-dist and formats to MD / CSV / JSON.
 */
export async function extractPdfTocWithFallback(
  buffer: Uint8Array
): Promise<TocExtractionWithFallbackResult> {
  const embedded = await extractPdfOutlinesTree(buffer);
  if (embedded.length > 0) {
    return {
      nodes: embedded,
      source: 'outlines',
      ...formatOutlinesToMarkdownAndCsv(embedded),
    };
  }

  const extracted = await extractPdfSpatialText(buffer);
  const inferred: ExtractedOutlineNode[] = [];
  for (const page of extracted.pages) {
    for (const line of page.lines) {
      if (line.fontSize >= 13.5 && line.text.length >= 3 && line.text.length <= 140) {
        inferred.push({
          title: line.text,
          level: line.fontSize >= 17 ? 1 : 2,
          pageNumber: page.pageNumber,
        });
      }
    }
  }

  return {
    nodes: inferred,
    source: 'headings',
    ...formatOutlinesToMarkdownAndCsv(inferred),
  };
}

/**
 * Tool 34: Extracts full document text via pdfjs-dist and computes Flesch Reading Ease,
 * Flesch-Kincaid Grade Level, Reading/Speaking time, and Top 15 keywords locally.
 */
export async function analyzePdfReadabilityStats(
  buffer: Uint8Array
): Promise<ReadabilityStatsReport & { pageCount: number }> {
  const extracted = await extractPdfSpatialText(buffer);
  const stats = analyzeDocumentReadability(extracted.fullText);
  return {
    ...stats,
    pageCount: extracted.pageCount,
  };
}

/* ============================================================================
 * PART 4 (v4.3.0) BROWSER-SIDE WRAPPERS (TOOLS 37, 38, 39, 41, 46, 48)
 * ========================================================================== */

/**
 * Tool 37: Extracts text via pdfjs-dist and runs offline TF-IDF extractive summarization.
 */
export async function summarizePdfExtractive(
  buffer: Uint8Array,
  maxSentences = 5
): Promise<ExtractiveSummaryResult & { pageCount: number }> {
  const extracted = await extractPdfSpatialText(buffer);
  const summary = summarizeDocumentExtractive(extracted.fullText, maxSentences);
  return {
    ...summary,
    pageCount: extracted.pageCount,
  };
}

/**
 * Tool 38: Extracts text via pdfjs-dist and applies offline bilingual glossary term annotation/replacement.
 */
export async function translatePdfWithGlossary(
  buffer: Uint8Array,
  customPairs: GlossaryPair[] = [],
  includeBuiltin = true
): Promise<GlossaryTranslationResult & { pageCount: number }> {
  const extracted = await extractPdfSpatialText(buffer);
  const result = applyGlossaryTranslation(extracted.fullText, customPairs, includeBuiltin);
  return {
    ...result,
    pageCount: extracted.pageCount,
  };
}

export interface OcrPrepPdfResult {
  bytes: Uint8Array;
  pageCount: number;
  avgThreshold: number;
  avgForegroundPercent: number;
  beforeBytes: number;
  afterBytes: number;
}

/**
 * Tool 39: Renders every page to Canvas, applies Adaptive Otsu Binarization & denoise,
 * and rebuilds a crisp high-contrast scan PDF ready for external OCR engines or monochrome print.
 */
export async function preprocessPdfForOcr(
  buffer: Uint8Array,
  options?: { biasOffset?: number; softGray?: boolean; scale?: number }
): Promise<OcrPrepPdfResult> {
  const scale = Math.min(2.2, Math.max(1.1, options?.scale ?? 1.6));
  const pdfjsLib = await loadPdfJs();
  const loadingTask = pdfjsLib.getDocument({ data: cloneUint8Array(buffer) });
  const pdfJsDoc = await loadingTask.promise;

  try {
    const srcPdfLib = await PDFDocument.load(buffer, { updateMetadata: false });
    const outPdf = await PDFDocument.create();
    const origPages = srcPdfLib.getPages();
    const canvas = document.createElement('canvas');

    let thresholdSum = 0;
    let fgSum = 0;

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
      const stats = applyOtsuBinarizeAndDenoiseRgba(frame.data, {
        biasOffset: options?.biasOffset ?? 0,
        softGray: options?.softGray ?? false,
      });
      thresholdSum += stats.thresholdUsed;
      fgSum += stats.foregroundPercent;
      ctx.putImageData(frame, 0, 0);

      const pngBytes = await canvasToUint8Array(canvas, 'image/png');
      const embedded = await outPdf.embedPng(pngBytes);
      const dim = origPages[i]?.getSize() ?? { width: 595.28, height: 841.89 };
      const outPage = outPdf.addPage([dim.width, dim.height]);
      outPage.drawImage(embedded, { x: 0, y: 0, width: dim.width, height: dim.height });
    }

    const outBytes = await outPdf.save({ useObjectStreams: true, addDefaultPage: false });
    const n = Math.max(1, pdfJsDoc.numPages);
    return {
      bytes: outBytes,
      pageCount: pdfJsDoc.numPages,
      avgThreshold: Math.round(thresholdSum / n),
      avgForegroundPercent: Number((fgSum / n).toFixed(2)),
      beforeBytes: buffer.byteLength,
      afterBytes: outBytes.byteLength,
    };
  } finally {
    await loadingTask.destroy();
  }
}

export interface PageInkCoverageReport {
  pageNumber: number;
  metrics: InkCoverageMetrics;
}

export interface PdfInkCoverageReport {
  totalPages: number;
  analyzedPages: number;
  average: InkCoverageMetrics;
  pages: PageInkCoverageReport[];
  anyPageExceedsTac: boolean;
}

/**
 * Tool 41: Renders PDF pages locally and computes per-page and document-average CMYK ink coverage
 * and Total Area Coverage (TAC) print preflight warnings (> 300% ink limit).
 */
export async function analyzePdfInkCoverage(
  buffer: Uint8Array,
  options?: { maxPages?: number; scale?: number }
): Promise<PdfInkCoverageReport> {
  const maxPages = Math.max(1, Math.min(40, options?.maxPages ?? 20));
  const scale = Math.min(1.2, Math.max(0.4, options?.scale ?? 0.75));
  const pdfjsLib = await loadPdfJs();
  const loadingTask = pdfjsLib.getDocument({ data: cloneUint8Array(buffer) });
  const pdfJsDoc = await loadingTask.promise;

  try {
    const totalPages = pdfJsDoc.numPages;
    const count = Math.min(totalPages, maxPages);
    const canvas = document.createElement('canvas');
    const pages: PageInkCoverageReport[] = [];

    let sumC = 0;
    let sumM = 0;
    let sumY = 0;
    let sumK = 0;
    let allGray = true;
    let anyExceeds = false;

    for (let i = 1; i <= count; i += 1) {
      const page = await pdfJsDoc.getPage(i);
      const vp = page.getViewport({ scale });
      canvas.width = Math.max(16, Math.floor(vp.width));
      canvas.height = Math.max(16, Math.floor(vp.height));

      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) throw new Error('Canvas 2D context is unavailable.');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({ canvas, viewport: vp }).promise;
      const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const metrics = computeRgbaInkCoverage(frame.data);
      sumC += metrics.cyanPercent;
      sumM += metrics.magentaPercent;
      sumY += metrics.yellowPercent;
      sumK += metrics.blackPercent;
      if (!metrics.isGrayscaleOnly) allGray = false;
      if (metrics.exceedsPrintTacLimit) anyExceeds = true;
      pages.push({ pageNumber: i, metrics });
    }

    const n = Math.max(1, pages.length);
    const avgC = Number((sumC / n).toFixed(2));
    const avgM = Number((sumM / n).toFixed(2));
    const avgY = Number((sumY / n).toFixed(2));
    const avgK = Number((sumK / n).toFixed(2));
    const avgTac = Number((avgC + avgM + avgY + avgK).toFixed(2));

    return {
      totalPages,
      analyzedPages: pages.length,
      average: {
        cyanPercent: avgC,
        magentaPercent: avgM,
        yellowPercent: avgY,
        blackPercent: avgK,
        totalAreaCoveragePercent: avgTac,
        isGrayscaleOnly: allGray,
        exceedsPrintTacLimit: anyExceeds || avgTac > 280,
      },
      pages,
      anyPageExceedsTac: anyExceeds,
    };
  } finally {
    await loadingTask.destroy();
  }
}

/**
 * Tool 46: Extracts text across multiple loaded PDFs locally and builds a cross-document
 * full-text concordance search index & CSV report.
 */
export async function searchAcrossLoadedPdfs(
  files: Array<{ name: string; bytes: Uint8Array }>,
  query: string,
  caseSensitive = false
): Promise<{ hits: ConcordanceHit[]; csv: string; filesScanned: number; pagesScanned: number }> {
  const indexed = [];
  let pagesScanned = 0;

  for (const f of files) {
    const extracted = await extractPdfSpatialText(f.bytes);
    pagesScanned += extracted.pageCount;
    indexed.push({
      filename: f.name,
      pages: extracted.pages.map((p) => ({ pageNumber: p.pageNumber, text: p.text })),
    });
  }

  const res = searchAcrossIndexedDocuments(indexed, query, caseSensitive);
  return {
    ...res,
    filesScanned: files.length,
    pagesScanned,
  };
}

/**
 * Tool 48: Extracts text via pdfjs-dist, classifies document type & tags deterministically,
 * and optionally writes /Subject, /Keywords, and /PocketPDF_Classification directly into the PDF.
 */
export async function classifyAndTagLoadedPdf(
  buffer: Uint8Array,
  extraCustomTags: string[] = [],
  embedInPdf = false
): Promise<{
  classification: ClassificationResult;
  pageCount: number;
  taggedBytes: Uint8Array | null;
}> {
  const extracted = await extractPdfSpatialText(buffer);
  const classification = classifyAndTagDocument(extracted.fullText, extraCustomTags);
  const taggedBytes = embedInPdf
    ? await embedDocumentClassificationTagsInPdf(buffer, classification)
    : null;

  return {
    classification,
    pageCount: extracted.pageCount,
    taggedBytes,
  };
}

/* ============================================================================
 * PART 5 (v5.0.0) BROWSER-SIDE WRAPPERS (TOOLS 3, 10, 13, 14)
 * ========================================================================== */

/**
 * Part 5 Tool 3: Renders PDF pages locally and applies OLED Dark-Mode Night inversion.
 */
export async function convertPdfToDarkMode(
  buffer: Uint8Array,
  options?: { mode?: DarkModePalette; scale?: number; quality?: number }
): Promise<{ bytes: Uint8Array; pageCount: number; mode: DarkModePalette }> {
  const mode = options?.mode ?? 'obsidian';
  const scale = Math.min(2.0, Math.max(1.0, options?.scale ?? 1.45));
  const quality = Math.min(0.94, Math.max(0.55, options?.quality ?? 0.85));
  const pdfjsLib = await loadPdfJs();
  const loadingTask = pdfjsLib.getDocument({ data: cloneUint8Array(buffer) });
  const pdfJsDoc = await loadingTask.promise;

  try {
    const srcLib = await PDFDocument.load(buffer, { updateMetadata: false });
    const outPdf = await PDFDocument.create();
    const origPages = srcLib.getPages();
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
      applyDarkModeInvertToRgba(frame.data, mode);
      ctx.putImageData(frame, 0, 0);

      const jpgBytes = await canvasToUint8Array(canvas, 'image/jpeg', quality);
      const embedded = await outPdf.embedJpg(jpgBytes);
      const dim = origPages[i]?.getSize() ?? { width: 595.28, height: 841.89 };
      const p = outPdf.addPage([dim.width, dim.height]);
      p.drawImage(embedded, { x: 0, y: 0, width: dim.width, height: dim.height });
    }

    const bytes = await outPdf.save({ useObjectStreams: true, addDefaultPage: false });
    return { bytes, pageCount: pdfJsDoc.numPages, mode };
  } finally {
    await loadingTask.destroy();
  }
}

/**
 * Part 5 Tool 10: Extracts spatial text and produces a standalone single-file HTML webpage.
 */
export async function convertPdfToStandaloneHtml(
  buffer: Uint8Array,
  title: string,
  options?: { theme?: 'light' | 'obsidian' }
): Promise<{ html: string; pageCount: number }> {
  const extracted = await extractPdfSpatialText(buffer);
  const html = buildStandaloneHtmlFromPages(
    title,
    extracted.pages.map((p) => ({ pageNumber: p.pageNumber, lines: p.lines })),
    options
  );
  return { html, pageCount: extracted.pageCount };
}

/**
 * Part 5 Tool 13: Renders PDF pages to monochrome ordered Bayer 4x4 halftoned B&W archival PDF.
 */
export async function convertPdfToMonochromeDithered(
  buffer: Uint8Array,
  options?: { scale?: number; contrastBoost?: number }
): Promise<{ bytes: Uint8Array; pageCount: number; avgBlackPercent: number }> {
  const scale = Math.min(2.0, Math.max(1.0, options?.scale ?? 1.45));
  const pdfjsLib = await loadPdfJs();
  const loadingTask = pdfjsLib.getDocument({ data: cloneUint8Array(buffer) });
  const pdfJsDoc = await loadingTask.promise;

  try {
    const srcLib = await PDFDocument.load(buffer, { updateMetadata: false });
    const outPdf = await PDFDocument.create();
    const origPages = srcLib.getPages();
    const canvas = document.createElement('canvas');
    let sumBlack = 0;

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
      const st = applyOrderedBayerDitherRgba(frame.data, canvas.width, canvas.height, {
        contrastBoost: options?.contrastBoost ?? 1.15,
      });
      sumBlack += st.blackPixelPercent;
      ctx.putImageData(frame, 0, 0);

      const pngBytes = await canvasToUint8Array(canvas, 'image/png');
      const embedded = await outPdf.embedPng(pngBytes);
      const dim = origPages[i]?.getSize() ?? { width: 595.28, height: 841.89 };
      const p = outPdf.addPage([dim.width, dim.height]);
      p.drawImage(embedded, { x: 0, y: 0, width: dim.width, height: dim.height });
    }

    const bytes = await outPdf.save({ useObjectStreams: true, addDefaultPage: false });
    return {
      bytes,
      pageCount: pdfJsDoc.numPages,
      avgBlackPercent: Number((sumBlack / Math.max(1, pdfJsDoc.numPages)).toFixed(2)),
    };
  } finally {
    await loadingTask.destroy();
  }
}

/**
 * Part 5 Tool 14: Detects per-page scan tilt angle (-8..+8 deg) via projection profile variance
 * and rotates each page upright onto a clean white canvas.
 */
export async function autoDeskewPdfPages(
  buffer: Uint8Array,
  options?: { scale?: number; manualOverrideDeg?: number | null }
): Promise<{
  bytes: Uint8Array;
  pageCount: number;
  detectedAngles: Array<{ pageNumber: number; angleDeg: number }>;
}> {
  const scale = Math.min(2.0, Math.max(1.1, options?.scale ?? 1.5));
  const pdfjsLib = await loadPdfJs();
  const loadingTask = pdfjsLib.getDocument({ data: cloneUint8Array(buffer) });
  const pdfJsDoc = await loadingTask.promise;

  try {
    const srcLib = await PDFDocument.load(buffer, { updateMetadata: false });
    const outPdf = await PDFDocument.create();
    const origPages = srcLib.getPages();
    const srcCanvas = document.createElement('canvas');
    const dstCanvas = document.createElement('canvas');
    const detectedAngles: Array<{ pageNumber: number; angleDeg: number }> = [];

    for (let i = 0; i < pdfJsDoc.numPages; i += 1) {
      const page = await pdfJsDoc.getPage(i + 1);
      const vp = page.getViewport({ scale });
      srcCanvas.width = Math.max(1, Math.floor(vp.width));
      srcCanvas.height = Math.max(1, Math.floor(vp.height));

      const sctx = srcCanvas.getContext('2d', { willReadFrequently: true });
      if (!sctx) throw new Error('Canvas 2D context is unavailable.');
      sctx.fillStyle = '#ffffff';
      sctx.fillRect(0, 0, srcCanvas.width, srcCanvas.height);
      await page.render({ canvas: srcCanvas, viewport: vp }).promise;

      const frame = sctx.getImageData(0, 0, srcCanvas.width, srcCanvas.height);
      const angleDeg =
        options?.manualOverrideDeg !== undefined && options.manualOverrideDeg !== null
          ? options.manualOverrideDeg
          : estimateSkewAngleDegFromRgba(frame.data, srcCanvas.width, srcCanvas.height);
      detectedAngles.push({ pageNumber: i + 1, angleDeg });

      dstCanvas.width = srcCanvas.width;
      dstCanvas.height = srcCanvas.height;
      const dctx = dstCanvas.getContext('2d');
      if (!dctx) throw new Error('Canvas 2D context is unavailable.');
      dctx.fillStyle = '#ffffff';
      dctx.fillRect(0, 0, dstCanvas.width, dstCanvas.height);
      dctx.save();
      dctx.translate(dstCanvas.width / 2, dstCanvas.height / 2);
      dctx.rotate((angleDeg * Math.PI) / 180);
      dctx.drawImage(srcCanvas, -srcCanvas.width / 2, -srcCanvas.height / 2);
      dctx.restore();

      const jpgBytes = await canvasToUint8Array(dstCanvas, 'image/jpeg', 0.9);
      const embedded = await outPdf.embedJpg(jpgBytes);
      const dim = origPages[i]?.getSize() ?? { width: 595.28, height: 841.89 };
      const p = outPdf.addPage([dim.width, dim.height]);
      p.drawImage(embedded, { x: 0, y: 0, width: dim.width, height: dim.height });
    }

    const bytes = await outPdf.save({ useObjectStreams: true, addDefaultPage: false });
    return { bytes, pageCount: pdfJsDoc.numPages, detectedAngles };
  } finally {
    await loadingTask.destroy();
  }
}

/* ============================================================================
 * PART 6 (v5.1.0) BROWSER-SIDE WRAPPERS (TOOLS 12, 13, 14)
 * ========================================================================== */

/**
 * Part 6 Tool 12: Extracts spatial text items via pdfjs-dist and audits screen-reader reading order
 * & alt-text structure offline.
 */
export async function auditLoadedPdfReadingOrder(
  buffer: Uint8Array
): Promise<ReadingOrderAuditReport> {
  const extracted = await extractPdfSpatialText(buffer);
  return auditScreenReaderReadingOrder(
    buffer,
    extracted.pages.map((p) => ({
      pageNumber: p.pageNumber,
      width: p.width,
      items: p.items.map((it) => ({ x: it.x, y: it.y, text: it.text })),
    }))
  );
}

/**
 * Part 6 Tool 13: Extracts text via pdfjs-dist and harvests DOIs, arXiv IDs, ISBNs, and numbered
 * references into BibTeX (.bib) and RIS (.ris) offline.
 */
export async function extractCitationsFromLoadedPdf(
  buffer: Uint8Array
): Promise<CitationHarvestReport & { pageCount: number }> {
  const extracted = await extractPdfSpatialText(buffer);
  const report = extractAcademicCitationsFromText(extracted.fullText);
  return { ...report, pageCount: extracted.pageCount };
}

/**
 * Part 6 Tool 14: Extracts text via pdfjs-dist and harvests Invoice #, Date, GSTIN, PAN, and
 * currency totals into JSON and RFC-4180 CSV offline.
 */
export async function extractInvoiceDataFromLoadedPdf(
  buffer: Uint8Array
): Promise<ExtractedInvoiceData & { pageCount: number }> {
  const extracted = await extractPdfSpatialText(buffer);
  const data = extractInvoiceReceiptStructuredData(extracted.fullText);
  return { ...data, pageCount: extracted.pageCount };
}

/* ============================================================================
 * PART 7 (v5.2.0) BROWSER-SIDE WRAPPERS (TOOLS 6, 7, 11)
 * ========================================================================== */

/**
 * Part 7 Tool 6: Extracts per-page text via pdfjs-dist and runs smart de-hyphenation,
 * repeated header/footer removal, and paragraph reflow offline.
 */
export async function extractCleanPlainTextFromLoadedPdf(
  buffer: Uint8Array,
  options?: { dehyphenate?: boolean; stripRepeatedHeaders?: boolean; reflowParagraphs?: boolean }
): Promise<CleanedPlainTextResult & { pageCount: number }> {
  const extracted = await extractPdfSpatialText(buffer);
  const result = cleanAndReflowExtractedPdfText(
    extracted.pages.map((p) => p.text),
    options
  );
  return { ...result, pageCount: extracted.pageCount };
}

/**
 * Part 7 Tool 7: Audits custom keywords/regex across loaded PDF pages and optionally burns
 * ISO 32000 /Highlight annotations onto matching text bounding boxes.
 */
export async function auditAndHighlightKeywordsInLoadedPdf(
  buffer: Uint8Array,
  patterns: string[],
  options?: { useRegex?: boolean; caseSensitive?: boolean; burnHighlights?: boolean }
): Promise<{
  report: KeywordAuditReport;
  highlightedBytes: Uint8Array | null;
  highlightsAdded: number;
  pageCount: number;
}> {
  const extracted = await extractPdfSpatialText(buffer);
  const report = auditKeywordsAcrossPages(
    extracted.pages.map((p) => ({ pageNumber: p.pageNumber, text: p.text })),
    patterns,
    options
  );

  if (!options?.burnHighlights || report.totalMatches === 0) {
    return {
      report,
      highlightedBytes: null,
      highlightsAdded: 0,
      pageCount: extracted.pageCount,
    };
  }

  const flags = options?.caseSensitive ? '' : 'i';
  const compiled = patterns
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => ({
      raw: p,
      re: options?.useRegex
        ? new RegExp(p, flags)
        : new RegExp(p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags),
    }));

  const specs: PdfAnnotationSpec[] = [];
  const seen = new Set<string>();
  for (const page of extracted.pages) {
    for (const item of page.items) {
      for (const pat of compiled) {
        if (!pat.re.test(item.text)) continue;
        const key = `${page.pageNumber}:${Math.round(item.x)}:${Math.round(item.y)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        specs.push({
          subtype: 'Highlight',
          pageNumber: page.pageNumber,
          x: Math.max(8, item.x - 2),
          y: Math.max(8, item.y - 2),
          width: Math.max(42, Math.min(page.width - item.x - 10, item.width + 6)),
          height: Math.max(12, item.height * 1.15),
          colorHex: '#22d3ee',
          author: 'PocketPDF Keyword Auditor',
          contents: `Matched pattern: ${pat.raw}`,
        });
        break;
      }
    }
  }

  if (specs.length === 0) {
    return {
      report,
      highlightedBytes: null,
      highlightsAdded: 0,
      pageCount: extracted.pageCount,
    };
  }
  const annotated = await addRealPdfAnnotations(buffer, specs);
  return {
    report,
    highlightedBytes: annotated.bytes,
    highlightsAdded: annotated.addedCount,
    pageCount: extracted.pageCount,
  };
}

/**
 * Part 7 Tool 11: Scans spatial font sizes across loaded PDF pages to infer bookmark headings.
 */
export async function detectHeadingsFromLoadedPdf(
  buffer: Uint8Array,
  minFontSizePt = 13.5
): Promise<{ candidates: DetectedHeadingCandidate[]; pageCount: number }> {
  const extracted = await extractPdfSpatialText(buffer);
  const candidates = detectHeadingsFromSpatialLines(
    extracted.pages.map((p) => ({ pageNumber: p.pageNumber, lines: p.lines })),
    minFontSizePt
  );
  return { candidates, pageCount: extracted.pageCount };
}

/* ============================================================================
 * PART 8 (v5.3.0) BROWSER-SIDE WRAPPER (TOOL 5: CONTRACT REDLINE DIFF)
 * ========================================================================== */

/**
 * Part 8 Tool 5: Extracts plain text from Draft & Revised PDFs via pdfjs-dist so the
 * Contract Redline Diff engine can compare clauses and emit an Amendment Report PDF offline.
 */
export async function extractTwoPdfsTextForRedline(
  draftBytes: Uint8Array,
  revisedBytes: Uint8Array
): Promise<{ draftText: string; revisedText: string }> {
  const [a, b] = await Promise.all([
    extractPdfSpatialText(draftBytes),
    extractPdfSpatialText(revisedBytes),
  ]);
  return { draftText: a.fullText, revisedText: b.fullText };
}




