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

/* ============================================================================
 * INTERNAL HELPERS (ZERO NEW DEPS · DETERMINISTIC OFFLINE)
 * ========================================================================== */

function sanitizeWinAnsi(input: string): string {
  return input
    .replace(/₹/g, 'Rs.')
    .replace(/[•·]/g, '-')
    .replace(/[—–]/g, '-')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/→/g, '->')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ');
}

function pdfValToStr(val: unknown): string {
  if (!val) return '';
  if (val instanceof PDFString || val instanceof PDFHexString) return val.decodeText();
  if (val instanceof PDFName) return val.decodeText();
  if (val instanceof PDFNumber) return String(val.asNumber());
  return '';
}

async function digestHex(bytes: Uint8Array, algo: 'SHA-256' | 'SHA-512' = 'SHA-256'): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) {
    const hash = await globalThis.crypto.subtle.digest(algo, copy.buffer);
    return Array.from(new Uint8Array(hash))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  const nodeCrypto = await import('node:crypto');
  return nodeCrypto
    .createHash(algo === 'SHA-512' ? 'sha512' : 'sha256')
    .update(copy)
    .digest('hex');
}

function wrapLines(text: string, maxWidth: number, measure: (s: string) => number): string[] {
  const words = sanitizeWinAnsi(text).split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let cur = words[0];
  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${cur} ${words[i]}`;
    if (measure(candidate) <= maxWidth) {
      cur = candidate;
    } else {
      lines.push(cur);
      cur = words[i];
    }
  }
  lines.push(cur);
  return lines;
}

/* ============================================================================
 * PART 8 · TOOL 1: MULTI-STEP CUSTOM OFFLINE PDF WORKFLOW MACRO RUNNER
 * ========================================================================== */

export type MacroWorkflowStepId =
  | 'strip-metadata'
  | 'rotate-90'
  | 'rotate-180'
  | 'reverse-pages'
  | 'add-watermark'
  | 'add-page-numbers'
  | 'add-bates'
  | 'safe-margin-shrink'
  | 'add-border'
  | 'optimize-repack';

export interface MacroWorkflowStepConfig {
  step: MacroWorkflowStepId;
  watermarkText?: string;
  batesPrefix?: string;
  marginPt?: number;
}

export interface MacroWorkflowStepTrace {
  step: MacroWorkflowStepId;
  durationMs: number;
  bytesAfter: number;
  sha256Short: string;
}

export async function runPdfMacroWorkflowChain(
  buffer: Uint8Array,
  steps: MacroWorkflowStepConfig[]
): Promise<{
  bytes: Uint8Array;
  pageCount: number;
  traces: MacroWorkflowStepTrace[];
}> {
  if (!steps || steps.length === 0) {
    throw new Error('Add at least one workflow step before running the macro chain.');
  }

  let currentBytes = buffer;
  const traces: MacroWorkflowStepTrace[] = [];

  for (const cfg of steps) {
    const t0 = performance.now();
    const doc = await PDFDocument.load(currentBytes, { updateMetadata: false });
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const regular = await doc.embedFont(StandardFonts.Helvetica);

    if (cfg.step === 'strip-metadata') {
      doc.setTitle('');
      doc.setAuthor('');
      doc.setSubject('');
      doc.setKeywords([]);
      doc.setCreator('');
      doc.setProducer('');
      doc.catalog.delete(PDFName.of('Metadata'));
    } else if (cfg.step === 'rotate-90' || cfg.step === 'rotate-180') {
      const delta = cfg.step === 'rotate-90' ? 90 : 180;
      for (const p of doc.getPages()) {
        p.setRotation(degrees((p.getRotation().angle + delta) % 360));
      }
    } else if (cfg.step === 'reverse-pages') {
      const reversed = await PDFDocument.create();
      const indices = Array.from({ length: doc.getPageCount() }, (_, i) => doc.getPageCount() - 1 - i);
      const copied = await reversed.copyPages(doc, indices);
      copied.forEach((cp) => reversed.addPage(cp));
      currentBytes = await reversed.save({ useObjectStreams: true, addDefaultPage: false });
      const hash = await digestHex(currentBytes, 'SHA-256');
      traces.push({
        step: cfg.step,
        durationMs: Number((performance.now() - t0).toFixed(1)),
        bytesAfter: currentBytes.byteLength,
        sha256Short: hash.slice(0, 12),
      });
      continue;
    } else if (cfg.step === 'add-watermark') {
      const label = sanitizeWinAnsi((cfg.watermarkText || 'CONFIDENTIAL').trim());
      for (const p of doc.getPages()) {
        const { width, height } = p.getSize();
        const sz = Math.max(24, Math.min(52, Math.round(width * 0.075)));
        const tw = bold.widthOfTextAtSize(label, sz);
        const rad = (45 * Math.PI) / 180;
        p.drawText(label, {
          x: width / 2 - (tw / 2) * Math.cos(rad),
          y: height / 2 - (tw / 2) * Math.sin(rad),
          size: sz,
          font: bold,
          color: rgb(0.22, 0.28, 0.38),
          opacity: 0.2,
          rotate: degrees(45),
        });
      }
    } else if (cfg.step === 'add-page-numbers') {
      const pages = doc.getPages();
      pages.forEach((p, idx) => {
        const { width } = p.getSize();
        const txt = `Page ${idx + 1} of ${pages.length}`;
        const tw = regular.widthOfTextAtSize(txt, 9.5);
        p.drawText(txt, {
          x: (width - tw) / 2,
          y: 18,
          size: 9.5,
          font: regular,
          color: rgb(0.32, 0.38, 0.48),
        });
      });
    } else if (cfg.step === 'add-bates') {
      const prefix = sanitizeWinAnsi((cfg.batesPrefix || 'DOC-').trim());
      doc.getPages().forEach((p, idx) => {
        const { width } = p.getSize();
        const stamp = `${prefix}${String(idx + 1).padStart(5, '0')}`;
        const sw = bold.widthOfTextAtSize(stamp, 9);
        p.drawRectangle({ x: width - sw - 30, y: 14, width: sw + 10, height: 14, color: rgb(1, 1, 1), opacity: 0.9 });
        p.drawText(stamp, { x: width - sw - 25, y: 18, size: 9, font: bold, color: rgb(0.1, 0.14, 0.22) });
      });
    } else if (cfg.step === 'safe-margin-shrink') {
      const m = Math.max(12, Math.min(72, cfg.marginPt ?? 28));
      const shrunk = await PDFDocument.create();
      const embedded = await shrunk.embedPages(doc.getPages());
      for (const emb of embedded) {
        const page = shrunk.addPage([emb.width, emb.height]);
        const scale = Math.min((emb.width - m * 2) / emb.width, (emb.height - m * 2) / emb.height);
        const drawW = emb.width * scale;
        const drawH = emb.height * scale;
        page.drawPage(emb, { x: (emb.width - drawW) / 2, y: (emb.height - drawH) / 2, width: drawW, height: drawH });
      }
      currentBytes = await shrunk.save({ useObjectStreams: true, addDefaultPage: false });
      const hash = await digestHex(currentBytes, 'SHA-256');
      traces.push({
        step: cfg.step,
        durationMs: Number((performance.now() - t0).toFixed(1)),
        bytesAfter: currentBytes.byteLength,
        sha256Short: hash.slice(0, 12),
      });
      continue;
    } else if (cfg.step === 'add-border') {
      for (const p of doc.getPages()) {
        const { width, height } = p.getSize();
        p.drawRectangle({
          x: 20,
          y: 20,
          width: Math.max(24, width - 40),
          height: Math.max(24, height - 40),
          borderColor: rgb(0.25, 0.35, 0.48),
          borderWidth: 1,
        });
      }
    }

    currentBytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
    const hash = await digestHex(currentBytes, 'SHA-256');
    traces.push({
      step: cfg.step,
      durationMs: Number((performance.now() - t0).toFixed(1)),
      bytesAfter: currentBytes.byteLength,
      sha256Short: hash.slice(0, 12),
    });
  }

  const finalDoc = await PDFDocument.load(currentBytes, { updateMetadata: false });
  return { bytes: currentBytes, pageCount: finalDoc.getPageCount(), traces };
}

/* ============================================================================
 * PART 8 · TOOL 2: MULTI-PDF MERGER WITH STYLED DIVIDER COVERS & /OUTLINES
 * ========================================================================== */

export interface FolderMergeSectionInfo {
  filename: string;
  dividerPageNumber: number;
  contentStartPage: number;
  pageCount: number;
  sha256Short: string;
}

export async function mergePdfsWithStyledDividersAndBookmarks(
  files: Array<{ name: string; bytes: Uint8Array }>,
  options?: { binderTitle?: string; includeDividers?: boolean; embedBookmarks?: boolean }
): Promise<{ bytes: Uint8Array; totalPages: number; sections: FolderMergeSectionInfo[] }> {
  if (!files || files.length < 2) {
    throw new Error('Load at least 2 PDF files to merge with divider covers.');
  }
  const includeDividers = options?.includeDividers ?? true;
  const embedBookmarks = options?.embedBookmarks ?? true;
  const binderTitle = sanitizeWinAnsi(options?.binderTitle || 'Compiled Document Binder');

  const out = await PDFDocument.create();
  const bold = await out.embedFont(StandardFonts.HelveticaBold);
  const regular = await out.embedFont(StandardFonts.Helvetica);
  const mono = await out.embedFont(StandardFonts.Courier);

  const sections: FolderMergeSectionInfo[] = [];
  const bookmarks: Array<{ title: string; pageNumber: number }> = [];

  for (let i = 0; i < files.length; i += 1) {
    const f = files[i];
    const src = await PDFDocument.load(f.bytes, { updateMetadata: false });
    const srcCount = src.getPageCount();
    const shaShort = (await digestHex(f.bytes, 'SHA-256')).slice(0, 16);
    const dividerPageNumber = out.getPageCount() + 1;

    if (includeDividers) {
      const divPage = out.addPage([595.28, 841.89]);
      divPage.drawRectangle({ x: 0, y: 0, width: 595.28, height: 841.89, color: rgb(0.97, 0.985, 1) });
      divPage.drawRectangle({ x: 0, y: 740, width: 595.28, height: 102, color: rgb(0.05, 0.09, 0.2) });
      divPage.drawText(binderTitle.slice(0, 62), {
        x: 48,
        y: 794,
        size: 12,
        font: bold,
        color: rgb(0.0, 0.85, 0.96),
      });
      divPage.drawText(`SECTION ${String(i + 1).padStart(2, '0')} OF ${String(files.length).padStart(2, '0')}`, {
        x: 48,
        y: 766,
        size: 10,
        font: mono,
        color: rgb(0.75, 0.84, 0.94),
      });
      divPage.drawText(sanitizeWinAnsi(f.name).slice(0, 48), {
        x: 48,
        y: 480,
        size: 22,
        font: bold,
        color: rgb(0.08, 0.12, 0.22),
      });
      divPage.drawLine({ start: { x: 48, y: 462 }, end: { x: 547, y: 462 }, thickness: 1.5, color: rgb(0.0, 0.72, 0.86) });
      divPage.drawText(`Included Pages: ${srcCount}`, {
        x: 48,
        y: 432,
        size: 11.5,
        font: regular,
        color: rgb(0.26, 0.32, 0.42),
      });
      divPage.drawText(`Source SHA-256: ${shaShort}...`, {
        x: 48,
        y: 410,
        size: 10,
        font: mono,
        color: rgb(0.38, 0.44, 0.54),
      });
    }

    const contentStartPage = out.getPageCount() + 1;
    const copied = await out.copyPages(src, src.getPageIndices());
    copied.forEach((cp) => out.addPage(cp));

    sections.push({
      filename: f.name,
      dividerPageNumber,
      contentStartPage,
      pageCount: srcCount,
      sha256Short: shaShort,
    });
    bookmarks.push({
      title: `${i + 1}. ${f.name.replace(/\.pdf$/i, '')}`,
      pageNumber: includeDividers ? dividerPageNumber : contentStartPage,
    });
  }

  out.setTitle(binderTitle);
  let bytes = await out.save({ useObjectStreams: true, addDefaultPage: false });
  if (embedBookmarks && bookmarks.length > 0) {
    const withBm = await setPdfBookmarks(bytes, bookmarks);
    bytes = withBm.bytes;
  }

  return { bytes, totalPages: out.getPageCount(), sections };
}

/* ============================================================================
 * PART 8 · TOOL 3: VECTOR PAGE THUMBNAIL INDEX & CONTACT SHEET BUILDER
 * ========================================================================== */

export async function generatePdfPageThumbnailIndexSheet(
  buffer: Uint8Array,
  options?: { cols?: 3 | 4; rows?: 4 | 5; sheetTitle?: string }
): Promise<{ bytes: Uint8Array; sourcePageCount: number; indexSheetPages: number }> {
  const src = await PDFDocument.load(buffer, { updateMetadata: false });
  const srcPages = src.getPages();
  const cols = options?.cols ?? 3;
  const rows = options?.rows ?? 4;
  const perSheet = cols * rows;
  const title = sanitizeWinAnsi(options?.sheetTitle || 'PDF Visual Page Thumbnail Index');

  const out = await PDFDocument.create();
  const bold = await out.embedFont(StandardFonts.HelveticaBold);
  const regular = await out.embedFont(StandardFonts.Helvetica);
  const embedded = await out.embedPages(srcPages);

  const pageW = 595.28;
  const pageH = 841.89;
  const margin = 28;
  const topReserved = 54;
  const gap = 12;
  const cellW = (pageW - margin * 2 - gap * (cols - 1)) / cols;
  const cellH = (pageH - margin - topReserved - gap * (rows - 1)) / rows;

  for (let start = 0; start < embedded.length; start += perSheet) {
    const sheet = out.addPage([pageW, pageH]);
    const sheetIdx = Math.floor(start / perSheet) + 1;
    const totalSheets = Math.ceil(embedded.length / perSheet);
    sheet.drawText(`${title} (Sheet ${sheetIdx}/${totalSheets})`, {
      x: margin,
      y: pageH - 34,
      size: 12,
      font: bold,
      color: rgb(0.08, 0.14, 0.24),
    });

    const slice = embedded.slice(start, start + perSheet);
    slice.forEach((emb, i) => {
      const r = Math.floor(i / cols);
      const c = i % cols;
      const bx = margin + c * (cellW + gap);
      const by = pageH - topReserved - (r + 1) * cellH - r * gap;

      sheet.drawRectangle({
        x: bx,
        y: by,
        width: cellW,
        height: cellH,
        color: rgb(0.985, 0.99, 1),
        borderColor: rgb(0.74, 0.8, 0.88),
        borderWidth: 0.7,
      });

      const labelH = 18;
      const pad = 6;
      const availW = cellW - pad * 2;
      const availH = cellH - labelH - pad * 2;
      const scale = Math.min(availW / emb.width, availH / emb.height);
      const drawW = emb.width * scale;
      const drawH = emb.height * scale;

      sheet.drawPage(emb, {
        x: bx + (cellW - drawW) / 2,
        y: by + labelH + (availH - drawH) / 2 + pad,
        width: drawW,
        height: drawH,
      });

      const pageNum = start + i + 1;
      const dimLabel = `P${pageNum} · ${Math.round(emb.width)}x${Math.round(emb.height)}pt`;
      sheet.drawText(dimLabel, {
        x: bx + 6,
        y: by + 5,
        size: 7.5,
        font: regular,
        color: rgb(0.28, 0.34, 0.44),
      });
    });
  }

  out.setTitle(title);
  const bytes = await out.save({ useObjectStreams: true, addDefaultPage: false });
  return { bytes, sourcePageCount: embedded.length, indexSheetPages: out.getPageCount() };
}

/* ============================================================================
 * PART 8 · TOOL 4: POSTER / BLUEPRINT WALL TILER WITH OVERLAP & CUT GUIDES
 * ========================================================================== */

export async function tilePdfPageAsWallPoster(
  buffer: Uint8Array,
  options: { pageNumber: number; cols: number; rows: number; overlapMm?: number; targetPaper?: 'A4' | 'Letter' }
): Promise<{ bytes: Uint8Array; tileCount: number; posterWidthMm: number; posterHeightMm: number }> {
  const src = await PDFDocument.load(buffer, { updateMetadata: false });
  const pIdx = Math.max(0, Math.min(src.getPageCount() - 1, Math.floor((options.pageNumber || 1) - 1)));
  const cols = Math.max(1, Math.min(5, Math.floor(options.cols || 2)));
  const rows = Math.max(1, Math.min(5, Math.floor(options.rows || 2)));
  const overlapPt = Math.max(0, Math.min(48, (options.overlapMm ?? 10) * (72 / 25.4)));
  const [tileW, tileH] = options.targetPaper === 'Letter' ? [612, 792] : [595.28, 841.89];

  const out = await PDFDocument.create();
  const mono = await out.embedFont(StandardFonts.CourierBold);
  const [embedded] = await out.embedPages([src.getPages()[pIdx]]);

  const innerW = tileW - overlapPt * 2;
  const innerH = tileH - overlapPt * 2;
  const totalCanvasW = innerW * cols;
  const totalCanvasH = innerH * rows;
  const scale = Math.min(totalCanvasW / embedded.width, totalCanvasH / embedded.height);
  const scaledW = embedded.width * scale;
  const scaledH = embedded.height * scale;
  const offsetX = (totalCanvasW - scaledW) / 2;
  const offsetY = (totalCanvasH - scaledH) / 2;

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const tilePage = out.addPage([tileW, tileH]);
      // Top-down row index r -> bottom-up PDF Y coordinate
      const originX = c * innerW - overlapPt;
      const originY = (rows - 1 - r) * innerH - overlapPt;

      tilePage.drawPage(embedded, {
        x: offsetX - originX,
        y: offsetY - originY,
        width: scaledW,
        height: scaledH,
      });

      // Dashed glue-overlap / trim rectangle
      if (overlapPt > 0) {
        tilePage.drawRectangle({
          x: overlapPt,
          y: overlapPt,
          width: innerW,
          height: innerH,
          borderColor: rgb(0.0, 0.65, 0.8),
          borderWidth: 0.6,
          borderDashArray: [4, 3],
        });
      }

      // Tile assembly tag
      const tag = `TILE R${r + 1}-C${c + 1} (${cols}x${rows} Poster)`;
      tilePage.drawRectangle({ x: 8, y: 8, width: 148, height: 14, color: rgb(1, 1, 1), opacity: 0.9 });
      tilePage.drawText(tag, { x: 12, y: 12, size: 7.5, font: mono, color: rgb(0.12, 0.18, 0.28) });
    }
  }

  out.setTitle(`Poster Tiled ${cols}x${rows} (Page ${pIdx + 1})`);
  const bytes = await out.save({ useObjectStreams: true, addDefaultPage: false });
  return {
    bytes,
    tileCount: cols * rows,
    posterWidthMm: Math.round((totalCanvasW / 72) * 25.4),
    posterHeightMm: Math.round((totalCanvasH / 72) * 25.4),
  };
}

/* ============================================================================
 * PART 8 · TOOL 5: CONTRACT REDLINE DIFF & AMENDMENT REPORT PDF
 * ========================================================================== */

export interface RedlineDiffEntry {
  kind: 'added' | 'removed' | 'unchanged';
  line: string;
}

export interface RedlineComparisonReport {
  addedCount: number;
  removedCount: number;
  unchangedCount: number;
  entries: RedlineDiffEntry[];
}

export function computeContractRedlineDiff(
  draftText: string,
  revisedText: string
): RedlineComparisonReport {
  const a = draftText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 300);
  const b = revisedText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 300);

  // Deterministic LCS dynamic programming
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      dp[i][j] = a[i] === b[j] ? 1 + dp[i + 1][j + 1] : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const entries: RedlineDiffEntry[] = [];
  let i = 0;
  let j = 0;
  let addedCount = 0;
  let removedCount = 0;
  let unchangedCount = 0;

  while (i < m && j < n) {
    if (a[i] === b[j]) {
      entries.push({ kind: 'unchanged', line: a[i] });
      unchangedCount += 1;
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      entries.push({ kind: 'removed', line: a[i] });
      removedCount += 1;
      i += 1;
    } else {
      entries.push({ kind: 'added', line: b[j] });
      addedCount += 1;
      j += 1;
    }
  }
  while (i < m) {
    entries.push({ kind: 'removed', line: a[i] });
    removedCount += 1;
    i += 1;
  }
  while (j < n) {
    entries.push({ kind: 'added', line: b[j] });
    addedCount += 1;
    j += 1;
  }

  return { addedCount, removedCount, unchangedCount, entries };
}

export async function generateContractRedlineReportPdf(
  report: RedlineComparisonReport,
  options?: { title?: string; draftLabel?: string; revisedLabel?: string }
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  let page = doc.addPage([595.28, 841.89]);
  let y = 788;

  page.drawRectangle({ x: 36, y: y - 16, width: 523.28, height: 46, color: rgb(0.06, 0.1, 0.2) });
  page.drawText(sanitizeWinAnsi(options?.title || 'Contract Redline Amendment Report').slice(0, 56), {
    x: 48,
    y: y + 10,
    size: 14,
    font: bold,
    color: rgb(1, 1, 1),
  });
  page.drawText(
    sanitizeWinAnsi(
      `${options?.draftLabel || 'Draft v1'} vs ${options?.revisedLabel || 'Revised v2'}  |  +${report.addedCount} Added  /  -${report.removedCount} Removed  /  ${report.unchangedCount} Unchanged`
    ).slice(0, 96),
    { x: 48, y: y - 8, size: 8.5, font: regular, color: rgb(0.75, 0.86, 0.96) }
  );
  y -= 42;

  for (const entry of report.entries) {
    const prefix = entry.kind === 'added' ? '[+ ADDED] ' : entry.kind === 'removed' ? '[- REMOVED] ' : '  ';
    const lines = wrapLines(`${prefix}${entry.line}`, 506, (s) => regular.widthOfTextAtSize(s, 9.5));
    const blockH = lines.length * 13 + 6;
    if (y - blockH < 44) {
      page = doc.addPage([595.28, 841.89]);
      y = 796;
    }

    if (entry.kind === 'added') {
      page.drawRectangle({ x: 36, y: y - blockH + 10, width: 523.28, height: blockH, color: rgb(0.9, 0.98, 0.93) });
    } else if (entry.kind === 'removed') {
      page.drawRectangle({ x: 36, y: y - blockH + 10, width: 523.28, height: blockH, color: rgb(0.99, 0.91, 0.92) });
    }

    const color =
      entry.kind === 'added'
        ? rgb(0.04, 0.45, 0.24)
        : entry.kind === 'removed'
          ? rgb(0.68, 0.12, 0.2)
          : rgb(0.24, 0.28, 0.36);

    for (const ln of lines) {
      page.drawText(ln, { x: 44, y, size: 9.5, font: entry.kind === 'unchanged' ? regular : bold, color });
      y -= 13;
    }
    y -= 6;
  }

  doc.setTitle('Contract Redline Amendment Report');
  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return { bytes, pageCount: doc.getPageCount() };
}

/* ============================================================================
 * PART 8 · TOOL 6: FORENSIC EVIDENCE ZIP BUNDLE + CHAIN-OF-CUSTODY PDF
 * ========================================================================== */

export interface EvidenceCustodyRecord {
  index: number;
  filename: string;
  bytes: number;
  pageCount: number;
  sha256: string;
  sha512Short: string;
}

export async function packageForensicEvidenceBundleZip(
  files: Array<{ name: string; bytes: Uint8Array }>,
  options?: { caseRef?: string; custodian?: string }
): Promise<{
  zipBytes: Uint8Array;
  affidavitPdfBytes: Uint8Array;
  records: EvidenceCustodyRecord[];
}> {
  if (!files || files.length === 0) {
    throw new Error('Load at least one PDF to create a Forensic Evidence Bundle.');
  }
  const caseRef = sanitizeWinAnsi(options?.caseRef || 'CASE-2026-AUDIT-01');
  const custodian = sanitizeWinAnsi(options?.custodian || 'PocketPDF Local Custodian');
  const timestamp = new Date().toISOString();

  const records: EvidenceCustodyRecord[] = [];
  const zipMap: Record<string, Uint8Array> = {};

  for (let i = 0; i < files.length; i += 1) {
    const f = files[i];
    const doc = await PDFDocument.load(f.bytes, { updateMetadata: false, ignoreEncryption: true });
    const sha256 = await digestHex(f.bytes, 'SHA-256');
    const sha512 = await digestHex(f.bytes, 'SHA-512');
    const cleanName = f.name.replace(/[^A-Za-z0-9._-]+/g, '_');
    zipMap[`evidence/${String(i + 1).padStart(2, '0')}_${cleanName}`] = f.bytes;
    records.push({
      index: i + 1,
      filename: f.name,
      bytes: f.bytes.byteLength,
      pageCount: doc.getPageCount(),
      sha256,
      sha512Short: sha512.slice(0, 32),
    });
  }

  // Generate Chain-of-Custody Affidavit PDF
  const pdf = await PDFDocument.create();
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const mono = await pdf.embedFont(StandardFonts.Courier);

  let page = pdf.addPage([595.28, 841.89]);
  page.drawRectangle({ x: 36, y: 760, width: 523.28, height: 50, color: rgb(0.05, 0.09, 0.2) });
  page.drawText('CHAIN-OF-CUSTODY DIGITAL EVIDENCE AFFIDAVIT', {
    x: 48,
    y: 788,
    size: 13.5,
    font: bold,
    color: rgb(0.0, 0.88, 0.96),
  });
  page.drawText(`Case Ref: ${caseRef}  |  Custodian: ${custodian}  |  UTC: ${timestamp}`, {
    x: 48,
    y: 770,
    size: 8.5,
    font: regular,
    color: rgb(0.8, 0.88, 0.96),
  });

  let y = 732;
  for (const r of records) {
    if (y < 90) {
      page = pdf.addPage([595.28, 841.89]);
      y = 790;
    }
    page.drawText(`Exhibit #${r.index}: ${sanitizeWinAnsi(r.filename).slice(0, 56)} (${r.pageCount}p · ${r.bytes} bytes)`, {
      x: 40,
      y,
      size: 10,
      font: bold,
      color: rgb(0.1, 0.14, 0.22),
    });
    page.drawText(`SHA-256: ${r.sha256}`, { x: 40, y: y - 14, size: 7.5, font: mono, color: rgb(0.24, 0.3, 0.4) });
    page.drawText(`SHA-512: ${r.sha512Short}...`, { x: 40, y: y - 26, size: 7.5, font: mono, color: rgb(0.36, 0.42, 0.52) });
    page.drawLine({ start: { x: 40, y: y - 34 }, end: { x: 555, y: y - 34 }, thickness: 0.4, color: rgb(0.84, 0.88, 0.94) });
    y -= 48;
  }

  pdf.setTitle(`Chain-of-Custody Affidavit - ${caseRef}`);
  const affidavitPdfBytes = await pdf.save({ useObjectStreams: true, addDefaultPage: false });
  zipMap['00_Chain-of-Custody-Affidavit.pdf'] = affidavitPdfBytes;
  zipMap['custody-manifest.json'] = new TextEncoder().encode(
    JSON.stringify({ caseRef, custodian, generatedAt: timestamp, totalFiles: records.length, records }, null, 2)
  );

  const zipBytes = zipSync(zipMap, { level: 6 });
  return { zipBytes, affidavitPdfBytes, records };
}

/* ============================================================================
 * PART 8 · TOOL 7: BUSINESS PROPOSAL / SOW / EXECUTIVE BRIEF PDF BUILDER
 * ========================================================================== */

export interface BusinessProposalSpec {
  title: string;
  clientName: string;
  preparedBy: string;
  refId: string;
  executiveSummary: string;
  deliverables: Array<{ milestone: string; timeline: string; amount: string }>;
}

export async function buildBusinessProposalPdf(
  spec: BusinessProposalSpec
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  let page = doc.addPage([595.28, 841.89]);
  page.drawRectangle({ x: 0, y: 726, width: 595.28, height: 116, color: rgb(0.05, 0.1, 0.22) });
  page.drawText('BUSINESS PROPOSAL & STATEMENT OF WORK', {
    x: 44,
    y: 810,
    size: 9,
    font: bold,
    color: rgb(0.0, 0.86, 0.96),
  });
  page.drawText(sanitizeWinAnsi(spec.title || 'Project Proposal').slice(0, 52), {
    x: 44,
    y: 778,
    size: 20,
    font: bold,
    color: rgb(1, 1, 1),
  });
  page.drawText(
    sanitizeWinAnsi(`Client: ${spec.clientName}  |  Prepared by: ${spec.preparedBy}  |  Ref: ${spec.refId}`).slice(0, 96),
    { x: 44, y: 748, size: 9.5, font: regular, color: rgb(0.76, 0.84, 0.94) }
  );

  let y = 696;
  page.drawText('1. Executive Summary', { x: 44, y, size: 12.5, font: bold, color: rgb(0.08, 0.14, 0.24) });
  y -= 18;
  const sumLines = wrapLines(spec.executiveSummary || 'Project overview and delivery commitments.', 506, (s) =>
    regular.widthOfTextAtSize(s, 10)
  );
  for (const ln of sumLines) {
    page.drawText(ln, { x: 44, y, size: 10, font: regular, color: rgb(0.2, 0.24, 0.34) });
    y -= 15;
  }

  y -= 14;
  page.drawText('2. Deliverables, Milestones & Commercials', { x: 44, y, size: 12.5, font: bold, color: rgb(0.08, 0.14, 0.24) });
  y -= 20;

  page.drawRectangle({ x: 44, y: y - 5, width: 507, height: 20, color: rgb(0.92, 0.95, 0.98) });
  page.drawText('Milestone / Scope', { x: 52, y, size: 9, font: bold, color: rgb(0.14, 0.2, 0.3) });
  page.drawText('Timeline', { x: 350, y, size: 9, font: bold, color: rgb(0.14, 0.2, 0.3) });
  page.drawText('Fee / Budget', { x: 452, y, size: 9, font: bold, color: rgb(0.14, 0.2, 0.3) });
  y -= 24;

  for (const row of spec.deliverables) {
    if (y < 110) {
      page = doc.addPage([595.28, 841.89]);
      y = 786;
    }
    page.drawText(sanitizeWinAnsi(row.milestone).slice(0, 48), { x: 52, y, size: 9.5, font: regular, color: rgb(0.12, 0.16, 0.26) });
    page.drawText(sanitizeWinAnsi(row.timeline).slice(0, 16), { x: 350, y, size: 9.5, font: regular, color: rgb(0.28, 0.34, 0.44) });
    page.drawText(sanitizeWinAnsi(row.amount).slice(0, 16), { x: 452, y, size: 9.5, font: bold, color: rgb(0.04, 0.48, 0.36) });
    page.drawLine({ start: { x: 44, y: y - 7 }, end: { x: 551, y: y - 7 }, thickness: 0.4, color: rgb(0.86, 0.9, 0.94) });
    y -= 24;
  }

  y -= 24;
  if (y < 90) {
    page = doc.addPage([595.28, 841.89]);
    y = 740;
  }
  page.drawText('Authorized Acceptance', { x: 44, y, size: 11, font: bold, color: rgb(0.08, 0.14, 0.24) });
  page.drawLine({ start: { x: 44, y: y - 34 }, end: { x: 250, y: y - 34 }, thickness: 0.7, color: rgb(0.45, 0.5, 0.6) });
  page.drawLine({ start: { x: 320, y: y - 34 }, end: { x: 526, y: y - 34 }, thickness: 0.7, color: rgb(0.45, 0.5, 0.6) });
  page.drawText(`Client Signature (${sanitizeWinAnsi(spec.clientName).slice(0, 24)})`, { x: 44, y: y - 48, size: 8.5, font: regular, color: rgb(0.38, 0.44, 0.54) });
  page.drawText(`Provider Signature (${sanitizeWinAnsi(spec.preparedBy).slice(0, 24)})`, { x: 320, y: y - 48, size: 8.5, font: regular, color: rgb(0.38, 0.44, 0.54) });

  doc.setTitle(sanitizeWinAnsi(spec.title || 'Business Proposal'));
  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return { bytes, pageCount: doc.getPageCount() };
}

/* ============================================================================
 * PART 8 · TOOL 8: ATS-OPTIMIZED SINGLE-COLUMN VECTOR RESUME / CV BUILDER
 * ========================================================================== */

export interface AtsResumeSpec {
  fullName: string;
  headline: string;
  contactLine: string;
  summary: string;
  skills: string;
  experienceLines: string[];
  educationLines: string[];
}

export async function buildAtsOptimizedResumePdf(
  spec: AtsResumeSpec
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  let page = doc.addPage([595.28, 841.89]);
  let y = 794;
  const left = 44;
  const maxW = 507;

  const ensureSpace = (needed: number) => {
    if (y - needed < 44) {
      page = doc.addPage([595.28, 841.89]);
      y = 794;
    }
  };

  page.drawText(sanitizeWinAnsi(spec.fullName || 'Candidate Name').toUpperCase(), {
    x: left,
    y,
    size: 18,
    font: bold,
    color: rgb(0.06, 0.09, 0.16),
  });
  y -= 18;
  page.drawText(sanitizeWinAnsi(spec.headline || 'Software Engineer'), {
    x: left,
    y,
    size: 11,
    font: bold,
    color: rgb(0.05, 0.46, 0.62),
  });
  y -= 15;
  page.drawText(sanitizeWinAnsi(spec.contactLine || 'email@example.com | +91-9800000000 | Pune, IN'), {
    x: left,
    y,
    size: 9,
    font: regular,
    color: rgb(0.32, 0.38, 0.48),
  });
  y -= 12;
  page.drawLine({ start: { x: left, y }, end: { x: left + maxW, y }, thickness: 1, color: rgb(0.12, 0.18, 0.28) });
  y -= 20;

  const drawSection = (heading: string, lines: string[], bulleted = false) => {
    if (lines.length === 0) return;
    ensureSpace(36);
    page.drawText(heading.toUpperCase(), { x: left, y, size: 10.5, font: bold, color: rgb(0.08, 0.14, 0.24) });
    y -= 6;
    page.drawLine({ start: { x: left, y }, end: { x: left + maxW, y }, thickness: 0.5, color: rgb(0.75, 0.8, 0.88) });
    y -= 14;

    for (const raw of lines) {
      const text = bulleted && !raw.startsWith('-') ? `- ${raw}` : raw;
      const wrapped = wrapLines(text, maxW, (s) => regular.widthOfTextAtSize(s, 9.5));
      for (const ln of wrapped) {
        ensureSpace(16);
        const isRoleHeading = !bulleted && ln.includes('|');
        page.drawText(ln, {
          x: left,
          y,
          size: 9.5,
          font: isRoleHeading ? bold : regular,
          color: rgb(0.16, 0.2, 0.28),
        });
        y -= 14;
      }
      y -= 3;
    }
    y -= 8;
  };

  drawSection('Professional Summary', [spec.summary].filter(Boolean));
  drawSection('Core Technical Skills', [spec.skills].filter(Boolean));
  drawSection('Experience & Achievements', spec.experienceLines.filter(Boolean), true);
  drawSection('Education & Certifications', spec.educationLines.filter(Boolean));

  doc.setTitle(`${sanitizeWinAnsi(spec.fullName || 'Candidate')} - ATS Resume`);
  doc.setSubject('ATS-Optimized Single-Column Vector Resume');
  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return { bytes, pageCount: doc.getPageCount() };
}

/* ============================================================================
 * PART 8 · TOOL 9: MEETING MINUTES (MoM) & ACTION-ITEM TRACKER PDF
 * ========================================================================== */

export interface MeetingMinutesSpec {
  meetingTitle: string;
  dateStr: string;
  attendees: string;
  notes: string;
  actions: Array<{ owner: string; task: string; due: string; status: string }>;
  interactiveCheckboxes?: boolean;
}

export async function buildMeetingMinutesPdf(
  spec: MeetingMinutesSpec
): Promise<{ bytes: Uint8Array; actionCount: number; pageCount: number }> {
  const doc = await PDFDocument.create();
  const form = doc.getForm();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  let page = doc.addPage([595.28, 841.89]);
  page.drawRectangle({ x: 36, y: 766, width: 523.28, height: 46, color: rgb(0.06, 0.11, 0.22) });
  page.drawText(sanitizeWinAnsi(spec.meetingTitle || 'Meeting Minutes (MoM)').slice(0, 56), {
    x: 48,
    y: 790,
    size: 14,
    font: bold,
    color: rgb(1, 1, 1),
  });
  page.drawText(sanitizeWinAnsi(`Date: ${spec.dateStr}  |  Attendees: ${spec.attendees}`).slice(0, 94), {
    x: 48,
    y: 773,
    size: 8.5,
    font: regular,
    color: rgb(0.75, 0.86, 0.96),
  });

  let y = 740;
  page.drawText('Key Decisions & Discussion Notes', { x: 40, y, size: 11, font: bold, color: rgb(0.1, 0.15, 0.25) });
  y -= 16;
  for (const ln of wrapLines(spec.notes || 'Summary of meeting decisions.', 514, (s) => regular.widthOfTextAtSize(s, 9.5))) {
    page.drawText(ln, { x: 40, y, size: 9.5, font: regular, color: rgb(0.2, 0.25, 0.34) });
    y -= 14;
  }

  y -= 14;
  page.drawText('Action Item Tracker', { x: 40, y, size: 11, font: bold, color: rgb(0.1, 0.15, 0.25) });
  y -= 18;
  page.drawRectangle({ x: 36, y: y - 4, width: 523.28, height: 18, color: rgb(0.92, 0.95, 0.98) });
  page.drawText('Done', { x: 42, y, size: 8.5, font: bold, color: rgb(0.14, 0.2, 0.3) });
  page.drawText('Owner', { x: 82, y, size: 8.5, font: bold, color: rgb(0.14, 0.2, 0.3) });
  page.drawText('Action Item', { x: 176, y, size: 8.5, font: bold, color: rgb(0.14, 0.2, 0.3) });
  page.drawText('Due', { x: 432, y, size: 8.5, font: bold, color: rgb(0.14, 0.2, 0.3) });
  page.drawText('Status', { x: 496, y, size: 8.5, font: bold, color: rgb(0.14, 0.2, 0.3) });
  y -= 24;

  const interactive = spec.interactiveCheckboxes ?? true;
  spec.actions.forEach((act, idx) => {
    if (y < 60) {
      page = doc.addPage([595.28, 841.89]);
      y = 786;
    }
    if (interactive) {
      const cb = form.createCheckBox(`action_${idx + 1}_done`);
      cb.addToPage(page, { x: 46, y: y - 2, width: 13, height: 13 });
      if (/done|closed|complete/i.test(act.status)) cb.check();
    }
    page.drawText(sanitizeWinAnsi(act.owner).slice(0, 15), { x: 82, y: y + 1, size: 9, font: bold, color: rgb(0.12, 0.18, 0.28) });
    page.drawText(sanitizeWinAnsi(act.task).slice(0, 46), { x: 176, y: y + 1, size: 9, font: regular, color: rgb(0.18, 0.22, 0.32) });
    page.drawText(sanitizeWinAnsi(act.due).slice(0, 11), { x: 432, y: y + 1, size: 8.5, font: regular, color: rgb(0.32, 0.38, 0.48) });
    page.drawText(sanitizeWinAnsi(act.status).slice(0, 10), { x: 496, y: y + 1, size: 8.5, font: bold, color: rgb(0.05, 0.48, 0.62) });
    page.drawLine({ start: { x: 36, y: y - 7 }, end: { x: 559, y: y - 7 }, thickness: 0.35, color: rgb(0.86, 0.9, 0.94) });
    y -= 25;
  });

  doc.setTitle(sanitizeWinAnsi(spec.meetingTitle || 'Meeting Minutes'));
  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return { bytes, actionCount: spec.actions.length, pageCount: doc.getPageCount() };
}

/* ============================================================================
 * PART 8 · TOOL 10: CLASSIFICATION RIBBON, BANNER & CORNER STAMP LAB
 * ========================================================================== */

export async function stampClassificationBannerAndBox(
  buffer: Uint8Array,
  options: {
    bannerText: string;
    cornerMetaLine?: string;
    position: 'top' | 'bottom' | 'both';
    tone: 'crimson' | 'amber' | 'cyan' | 'slate';
    scope: 'all' | 'first' | 'except-first';
  }
): Promise<{ bytes: Uint8Array; pagesStamped: number }> {
  const banner = sanitizeWinAnsi((options.bannerText || 'CONFIDENTIAL - INTERNAL ONLY').trim());
  const meta = sanitizeWinAnsi((options.cornerMetaLine || '').trim());
  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  const palette = {
    crimson: { bg: rgb(0.76, 0.12, 0.22), fg: rgb(1, 1, 1) },
    amber: { bg: rgb(0.82, 0.48, 0.04), fg: rgb(1, 1, 1) },
    cyan: { bg: rgb(0.02, 0.48, 0.64), fg: rgb(1, 1, 1) },
    slate: { bg: rgb(0.14, 0.19, 0.29), fg: rgb(0.95, 0.97, 1) },
  }[options.tone];

  let pagesStamped = 0;
  doc.getPages().forEach((page, idx) => {
    if (options.scope === 'first' && idx !== 0) return;
    if (options.scope === 'except-first' && idx === 0) return;
    const { width, height } = page.getSize();
    const tw = bold.widthOfTextAtSize(banner, 9.5);

    const drawRibbon = (yPos: number) => {
      page.drawRectangle({ x: 0, y: yPos, width, height: 22, color: palette.bg, opacity: 0.92 });
      page.drawText(banner, {
        x: Math.max(12, (width - tw) / 2),
        y: yPos + 7,
        size: 9.5,
        font: bold,
        color: palette.fg,
      });
    };

    if (options.position === 'top' || options.position === 'both') drawRibbon(height - 22);
    if (options.position === 'bottom' || options.position === 'both') drawRibbon(0);

    if (meta) {
      const mw = regular.widthOfTextAtSize(meta, 8);
      const boxW = Math.min(width - 28, mw + 16);
      page.drawRectangle({
        x: width - boxW - 14,
        y: options.position === 'top' || options.position === 'both' ? height - 44 : height - 28,
        width: boxW,
        height: 16,
        color: rgb(0.98, 0.99, 1),
        borderColor: palette.bg,
        borderWidth: 0.7,
      });
      page.drawText(meta, {
        x: width - boxW - 6,
        y: options.position === 'top' || options.position === 'both' ? height - 39 : height - 23,
        size: 8,
        font: regular,
        color: rgb(0.12, 0.16, 0.24),
      });
    }
    pagesStamped += 1;
  });

  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return { bytes, pagesStamped };
}

/* ============================================================================
 * PART 8 · TOOL 11: MULTI-PDF BATCH PRIVACY METADATA SCRUBBER ZIP
 * ========================================================================== */

export interface BatchScrubAuditEntry {
  filename: string;
  strippedFields: string[];
  hadXmpStream: boolean;
  beforeBytes: number;
  afterBytes: number;
  sha256After: string;
}

export async function batchScrubMetadataToZip(
  files: Array<{ name: string; bytes: Uint8Array }>
): Promise<{ zipBytes: Uint8Array; entries: BatchScrubAuditEntry[]; totalFieldsStripped: number }> {
  if (!files || files.length === 0) {
    throw new Error('Load at least one PDF to run Batch Privacy Metadata Scrub.');
  }

  const zipMap: Record<string, Uint8Array> = {};
  const entries: BatchScrubAuditEntry[] = [];
  let totalFieldsStripped = 0;

  for (let i = 0; i < files.length; i += 1) {
    const f = files[i];
    const doc = await PDFDocument.load(f.bytes, { updateMetadata: false });
    const stripped: string[] = [];
    if (doc.getTitle()) stripped.push('Title');
    if (doc.getAuthor()) stripped.push('Author');
    if (doc.getSubject()) stripped.push('Subject');
    if (doc.getKeywords()) stripped.push('Keywords');
    if (doc.getCreator()) stripped.push('Creator');
    if (doc.getProducer()) stripped.push('Producer');

    const hadXmpStream = Boolean(doc.catalog.get(PDFName.of('Metadata')));
    if (hadXmpStream) {
      doc.catalog.delete(PDFName.of('Metadata'));
      stripped.push('XMP_Metadata_Stream');
    }

    doc.setTitle('');
    doc.setAuthor('');
    doc.setSubject('');
    doc.setKeywords([]);
    doc.setCreator('');
    doc.setProducer('');

    const cleanBytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
    const cleanBase = f.name.replace(/\.pdf$/i, '').replace(/[^A-Za-z0-9._-]+/g, '_');
    zipMap[`${String(i + 1).padStart(2, '0')}_${cleanBase}-scrubbed.pdf`] = cleanBytes;

    totalFieldsStripped += stripped.length;
    entries.push({
      filename: f.name,
      strippedFields: stripped,
      hadXmpStream,
      beforeBytes: f.bytes.byteLength,
      afterBytes: cleanBytes.byteLength,
      sha256After: await digestHex(cleanBytes, 'SHA-256'),
    });
  }

  zipMap['scrub-audit-report.json'] = new TextEncoder().encode(
    JSON.stringify({ generatedAt: new Date().toISOString(), totalFiles: entries.length, totalFieldsStripped, entries }, null, 2)
  );
  const zipBytes = zipSync(zipMap, { level: 6 });
  return { zipBytes, entries, totalFieldsStripped };
}

/* ============================================================================
 * PART 8 · TOOL 12: EMBEDDED FONT INVENTORY, SUBSETS & CMAP INSPECTOR
 * ========================================================================== */

export interface DetailedFontInventoryItem {
  objectId: string;
  baseFont: string;
  subtype: string;
  encoding: string;
  isSubset: boolean;
  hasToUnicodeCMap: boolean;
  embeddedStreamBytes: number;
}

export async function inspectDetailedPdfFontInventory(
  buffer: Uint8Array
): Promise<{ totalFonts: number; subsetCount: number; fonts: DetailedFontInventoryItem[] }> {
  const doc = await PDFDocument.load(buffer, { updateMetadata: false, ignoreEncryption: true });
  const fonts: DetailedFontInventoryItem[] = [];

  for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFDict)) continue;
    if (pdfValToStr(obj.get(PDFName.of('Type'))) !== 'Font') continue;

    const baseFont = pdfValToStr(obj.get(PDFName.of('BaseFont'))) || 'UnnamedFont';
    const subtype = pdfValToStr(obj.get(PDFName.of('Subtype'))) || 'Unknown';
    const encoding = pdfValToStr(obj.get(PDFName.of('Encoding'))) || 'Default';
    const isSubset = /^[A-Z]{6}\+/.test(baseFont);
    const hasToUnicodeCMap = Boolean(obj.get(PDFName.of('ToUnicode')));

    let embeddedStreamBytes = 0;
    const desc = doc.context.lookupMaybe(obj.get(PDFName.of('FontDescriptor')), PDFDict);
    if (desc) {
      for (const key of ['FontFile', 'FontFile2', 'FontFile3']) {
        const stream = doc.context.lookup(desc.get(PDFName.of(key)));
        if (stream instanceof PDFRawStream) embeddedStreamBytes += stream.contents.byteLength;
        else if (stream instanceof PDFStream) embeddedStreamBytes += stream.getContentsSize();
      }
    }

    fonts.push({
      objectId: ref.toString(),
      baseFont,
      subtype,
      encoding,
      isSubset,
      hasToUnicodeCMap,
      embeddedStreamBytes,
    });
  }

  return {
    totalFonts: fonts.length,
    subsetCount: fonts.filter((f) => f.isSubset).length,
    fonts,
  };
}

/* ============================================================================
 * PART 8 · TOOL 13: PDF/UA ACCESSIBILITY QUICK-FIXER (/Lang, /Title, /Tabs /S)
 * ========================================================================== */

export async function applyPdfUaAccessibilityQuickFix(
  buffer: Uint8Array,
  options: { langCode: string; documentTitle: string; direction?: 'L2R' | 'R2L' }
): Promise<{
  bytes: Uint8Array;
  pagesUpdated: number;
  appliedFixes: string[];
}> {
  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  const lang = (options.langCode || 'en-US').trim();
  const title = sanitizeWinAnsi((options.documentTitle || doc.getTitle() || 'Accessible PDF Document').trim());
  const dir = options.direction ?? 'L2R';

  doc.setTitle(title);
  doc.catalog.set(PDFName.of('Lang'), PDFString.of(lang));
  doc.catalog.set(PDFName.of('MarkInfo'), doc.context.obj({ Marked: PDFBool.True }));

  const existingVp = doc.catalog.lookupMaybe(PDFName.of('ViewerPreferences'), PDFDict) ?? doc.context.obj({});
  existingVp.set(PDFName.of('DisplayDocTitle'), PDFBool.True);
  existingVp.set(PDFName.of('Direction'), PDFName.of(dir));
  doc.catalog.set(PDFName.of('ViewerPreferences'), existingVp);

  const pages = doc.getPages();
  for (const page of pages) {
    page.node.set(PDFName.of('Tabs'), PDFName.of('S'));
  }

  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return {
    bytes,
    pagesUpdated: pages.length,
    appliedFixes: [
      `Set Catalog /Lang = "${lang}"`,
      `Set /Info /Title = "${title}" & /DisplayDocTitle = true`,
      'Set /MarkInfo << /Marked true >>',
      `Set /ViewerPreferences /Direction = /${dir}`,
      `Set /Tabs /S (Structure Tab Order) on ${pages.length} page(s)`,
    ],
  };
}

/* ============================================================================
 * PART 8 · TOOL 14: BULK CSV -> PRINTABLE MULTI-QR INVENTORY / TICKET SHEET
 * ========================================================================== */

export interface BulkQrBadgeRow {
  label: string;
  subtitle: string;
  payload: string;
}

export function parseBulkQrCsvRows(csvText: string): BulkQrBadgeRow[] {
  const rows: BulkQrBadgeRow[] = [];
  for (const rawLine of csvText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const parts = line.split(',').map((p) => p.trim());
    if (parts.length < 2) continue;
    const [first, second, ...rest] = parts;
    if (/^label$/i.test(first) && /^subtitle$/i.test(second)) continue;
    const payload = rest.length > 0 ? rest.join(',').trim() : second;
    const subtitle = rest.length > 0 ? second : '';
    if (first && payload) {
      rows.push({ label: first, subtitle, payload });
    }
  }
  return rows;
}

export async function generateBulkQrBadgeSheetPdf(
  rows: BulkQrBadgeRow[],
  options?: { sheetTitle?: string }
): Promise<{ bytes: Uint8Array; badgeCount: number; pageCount: number }> {
  if (!rows || rows.length === 0) {
    throw new Error('Provide at least one "Label, Subtitle, Payload" CSV row.');
  }

  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  const pageW = 595.28;
  const pageH = 841.89;
  const margin = 26;
  const topH = 44;
  const cols = 2;
  const rowsPerPage = 5;
  const perPage = cols * rowsPerPage;
  const gap = 10;
  const cellW = (pageW - margin * 2 - gap * (cols - 1)) / cols;
  const cellH = (pageH - margin - topH - gap * (rowsPerPage - 1)) / rowsPerPage;
  const title = sanitizeWinAnsi(options?.sheetTitle || 'Bulk QR Inventory & Ticket Sheet');

  for (let start = 0; start < rows.length; start += perPage) {
    const page = doc.addPage([pageW, pageH]);
    page.drawText(`${title} (${start + 1}-${Math.min(rows.length, start + perPage)} of ${rows.length})`, {
      x: margin,
      y: pageH - 28,
      size: 11,
      font: bold,
      color: rgb(0.08, 0.14, 0.24),
    });

    const slice = rows.slice(start, start + perPage);
    slice.forEach((item, idx) => {
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      const bx = margin + c * (cellW + gap);
      const by = pageH - topH - (r + 1) * cellH - r * gap;

      page.drawRectangle({
        x: bx,
        y: by,
        width: cellW,
        height: cellH,
        color: rgb(0.99, 0.995, 1),
        borderColor: rgb(0.6, 0.68, 0.78),
        borderWidth: 0.75,
        borderDashArray: [3, 2],
      });

      const qr = encodeQrMatrix(item.payload);
      const qrSize = Math.min(cellH - 20, 108);
      const mod = qrSize / (qr.size + 4);
      const qx = bx + 10;
      const qy = by + (cellH - qrSize) / 2;

      for (let rr = 0; rr < qr.size; rr += 1) {
        for (let cc = 0; cc < qr.size; cc += 1) {
          if (qr.modules[rr][cc]) {
            page.drawRectangle({
              x: qx + (cc + 2) * mod,
              y: qy + (qr.size - 1 - rr + 2) * mod,
              width: mod + 0.1,
              height: mod + 0.1,
              color: rgb(0.05, 0.08, 0.16),
            });
          }
        }
      }

      const tx = qx + qrSize + 10;
      page.drawText(sanitizeWinAnsi(item.label).slice(0, 22), {
        x: tx,
        y: by + cellH / 2 + 12,
        size: 10,
        font: bold,
        color: rgb(0.06, 0.1, 0.2),
      });
      if (item.subtitle) {
        page.drawText(sanitizeWinAnsi(item.subtitle).slice(0, 26), {
          x: tx,
          y: by + cellH / 2 - 4,
          size: 8.5,
          font: regular,
          color: rgb(0.32, 0.38, 0.48),
        });
      }
      page.drawText(sanitizeWinAnsi(item.payload).slice(0, 28), {
        x: tx,
        y: by + cellH / 2 - 20,
        size: 7,
        font: regular,
        color: rgb(0.02, 0.54, 0.68),
      });
    });
  }

  doc.setTitle(title);
  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return { bytes, badgeCount: rows.length, pageCount: doc.getPageCount() };
}
