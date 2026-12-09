import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFRawStream,
  PDFRef,
  PDFStream,
  StandardFonts,
  rgb,
} from 'pdf-lib';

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

function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace(/^#/, '').trim();
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    return [
      parseInt(clean.slice(0, 2), 16) / 255,
      parseInt(clean.slice(2, 4), 16) / 255,
      parseInt(clean.slice(4, 6), 16) / 255,
    ];
  }
  return [0.02, 0.71, 0.83];
}

function wrapWinAnsi(text: string, maxChars: number): string[] {
  const words = sanitizeWinAnsi(text).split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (next.length > maxChars && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = next;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* ============================================================================
 * PART 5 · TOOL 1: VECTOR SHAPES, ARROWS & CALLOUT ANNOTATOR
 * ========================================================================== */

export type VectorShapeKind = 'rectangle' | 'ellipse' | 'arrow' | 'callout';

export interface VectorShapeCalloutSpec {
  shape: VectorShapeKind;
  pageNumber: number; // 1-based
  x: number;
  y: number;
  width: number;
  height: number;
  strokeHex?: string;
  fillHex?: string;
  fillOpacity?: number;
  borderWidth?: number;
  label?: string;
}

export async function stampVectorShapeCalloutOnPdf(
  buffer: Uint8Array,
  spec: VectorShapeCalloutSpec
): Promise<{ bytes: Uint8Array; pageApplied: number; shape: VectorShapeKind }> {
  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  const total = doc.getPageCount();
  const pageIdx = Math.max(0, Math.min(total - 1, Math.floor(spec.pageNumber) - 1));
  const page = doc.getPage(pageIdx);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const [sr, sg, sb] = hexToRgbTuple(spec.strokeHex ?? '#00B8D4');
  const [fr, fg, fb] = hexToRgbTuple(spec.fillHex ?? '#00B8D4');
  const fillOpacity = Math.max(0, Math.min(0.95, spec.fillOpacity ?? 0.14));
  const borderWidth = Math.max(0.5, Math.min(10, spec.borderWidth ?? 2));
  const w = Math.max(24, spec.width);
  const h = Math.max(20, spec.height);

  if (spec.shape === 'rectangle' || spec.shape === 'callout') {
    page.drawRectangle({
      x: spec.x,
      y: spec.y,
      width: w,
      height: h,
      borderColor: rgb(sr, sg, sb),
      borderWidth,
      color: rgb(fr, fg, fb),
      opacity: fillOpacity,
    });
    if (spec.shape === 'callout') {
      // Draw crisp callout pointer stem downward-left from bottom edge
      page.drawLine({
        start: { x: spec.x + Math.min(28, w * 0.25), y: spec.y },
        end: { x: spec.x + Math.min(12, w * 0.1), y: Math.max(8, spec.y - 22) },
        thickness: borderWidth,
        color: rgb(sr, sg, sb),
      });
    }
    if (spec.label && spec.label.trim()) {
      const lines = wrapWinAnsi(spec.label.trim(), Math.max(12, Math.floor((w - 14) / 5.8)));
      let ty = spec.y + h - 16;
      for (const ln of lines.slice(0, 4)) {
        page.drawText(ln, {
          x: spec.x + 8,
          y: ty,
          size: 9.5,
          font: bold,
          color: rgb(0.08, 0.12, 0.2),
        });
        ty -= 12.5;
        if (ty < spec.y + 4) break;
      }
    }
  } else if (spec.shape === 'ellipse') {
    page.drawEllipse({
      x: spec.x + w / 2,
      y: spec.y + h / 2,
      xScale: w / 2,
      yScale: h / 2,
      borderColor: rgb(sr, sg, sb),
      borderWidth,
      color: rgb(fr, fg, fb),
      opacity: fillOpacity,
    });
    if (spec.label && spec.label.trim()) {
      page.drawText(sanitizeWinAnsi(spec.label.trim()).slice(0, 26), {
        x: spec.x + 12,
        y: spec.y + h / 2 - 4,
        size: 9.5,
        font: bold,
        color: rgb(0.08, 0.12, 0.2),
      });
    }
  } else if (spec.shape === 'arrow') {
    const startX = spec.x;
    const startY = spec.y;
    const endX = spec.x + w;
    const endY = spec.y + h;
    page.drawLine({
      start: { x: startX, y: startY },
      end: { x: endX, y: endY },
      thickness: borderWidth + 0.5,
      color: rgb(sr, sg, sb),
    });
    // Arrowhead wings
    const angle = Math.atan2(endY - startY, endX - startX);
    const headLen = 14;
    const wing1X = endX - headLen * Math.cos(angle - Math.PI / 6);
    const wing1Y = endY - headLen * Math.sin(angle - Math.PI / 6);
    const wing2X = endX - headLen * Math.cos(angle + Math.PI / 6);
    const wing2Y = endY - headLen * Math.sin(angle + Math.PI / 6);
    page.drawLine({
      start: { x: endX, y: endY },
      end: { x: wing1X, y: wing1Y },
      thickness: borderWidth + 0.5,
      color: rgb(sr, sg, sb),
    });
    page.drawLine({
      start: { x: endX, y: endY },
      end: { x: wing2X, y: wing2Y },
      thickness: borderWidth + 0.5,
      color: rgb(sr, sg, sb),
    });
    if (spec.label && spec.label.trim()) {
      page.drawText(sanitizeWinAnsi(spec.label.trim()).slice(0, 32), {
        x: (startX + endX) / 2 - 20,
        y: (startY + endY) / 2 + 8,
        size: 9.5,
        font: bold,
        color: rgb(sr, sg, sb),
      });
    }
  }

  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return { bytes, pageApplied: pageIdx + 1, shape: spec.shape };
}

/* ============================================================================
 * PART 5 · TOOL 2: IMAGE / LOGO OVERLAY & PICTURE STAMPER
 * ========================================================================== */

export interface ImageOverlayOptions {
  x: number;
  y: number;
  widthPt: number;
  opacity?: number;
  scope: 'all' | 'first' | 'last';
}

export async function stampImageOverlayOnPdf(
  pdfBuffer: Uint8Array,
  imageBytes: Uint8Array,
  mimeType: 'image/png' | 'image/jpeg',
  options: ImageOverlayOptions
): Promise<{ bytes: Uint8Array; pagesStamped: number }> {
  const doc = await PDFDocument.load(pdfBuffer, { updateMetadata: false });
  const embedded =
    mimeType === 'image/png'
      ? await doc.embedPng(imageBytes)
      : await doc.embedJpg(imageBytes);

  const aspect = embedded.height / Math.max(1, embedded.width);
  const drawW = Math.max(20, Math.min(520, options.widthPt || 120));
  const drawH = drawW * aspect;
  const opacity = Math.max(0.08, Math.min(1, options.opacity ?? 0.95));

  const pages = doc.getPages();
  const targetIndices =
    options.scope === 'first'
      ? [0]
      : options.scope === 'last'
        ? [pages.length - 1]
        : pages.map((_, idx) => idx);

  for (const idx of targetIndices) {
    const page = pages[idx];
    if (!page) continue;
    page.drawImage(embedded, {
      x: options.x,
      y: options.y,
      width: drawW,
      height: drawH,
      opacity,
    });
  }

  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return { bytes, pagesStamped: targetIndices.length };
}

/* ============================================================================
 * PART 5 · TOOL 3: OLED DARK-MODE NIGHT PDF INVERTER (PURE RGBA KERNEL)
 * ========================================================================== */

export type DarkModePalette = 'obsidian' | 'pure-black' | 'sepia-night';

export function applyDarkModeInvertToRgba(
  rgba: Uint8ClampedArray,
  mode: DarkModePalette = 'obsidian'
): void {
  const bg =
    mode === 'pure-black'
      ? [0, 0, 0]
      : mode === 'sepia-night'
        ? [24, 20, 16]
        : [11, 16, 30];
  const fg =
    mode === 'sepia-night'
      ? [236, 224, 204]
      : [232, 238, 248];

  for (let i = 0; i < rgba.length; i += 4) {
    const r = rgba[i];
    const g = rgba[i + 1];
    const b = rgba[i + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const chroma = maxC - minC;

    if (chroma < 24) {
      // Neutral text/paper: map white (255) -> bg, black (0) -> fg smoothly
      const t = 1 - (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      rgba[i] = Math.round(bg[0] + t * (fg[0] - bg[0]));
      rgba[i + 1] = Math.round(bg[1] + t * (fg[1] - bg[1]));
      rgba[i + 2] = Math.round(bg[2] + t * (fg[2] - bg[2]));
    } else {
      // Preserve hue readability on colored accents while dimming bright highlights
      const invLum = 1 - (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const scale = 0.55 + invLum * 0.45;
      rgba[i] = Math.min(255, Math.round(r * scale));
      rgba[i + 1] = Math.min(255, Math.round(g * scale));
      rgba[i + 2] = Math.min(255, Math.round(b * scale));
    }
    rgba[i + 3] = 255;
  }
}

/* ============================================================================
 * PART 5 · TOOL 4: PAGE BORDER & DECORATIVE FRAME BUILDER
 * ========================================================================== */

export type PageBorderStyle = 'single' | 'double' | 'certificate' | 'legal-rule';

export interface PageBorderOptions {
  style: PageBorderStyle;
  marginPt?: number;
  colorHex?: string;
  lineWidth?: number;
}

export async function applyPageBorderFrameToPdf(
  buffer: Uint8Array,
  options: PageBorderOptions
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  const [r, g, b] = hexToRgbTuple(options.colorHex ?? '#1E293B');
  const m = Math.max(10, Math.min(72, options.marginPt ?? 22));
  const lw = Math.max(0.5, Math.min(6, options.lineWidth ?? 1.5));

  for (const page of doc.getPages()) {
    const { width, height } = page.getSize();
    if (options.style === 'legal-rule') {
      // Classic double vertical pleading margin rule on left & single rule on right
      page.drawLine({
        start: { x: m + 20, y: m },
        end: { x: m + 20, y: height - m },
        thickness: lw,
        color: rgb(r, g, b),
      });
      page.drawLine({
        start: { x: m + 24, y: m },
        end: { x: m + 24, y: height - m },
        thickness: lw * 0.6,
        color: rgb(r, g, b),
      });
      page.drawLine({
        start: { x: width - m - 14, y: m },
        end: { x: width - m - 14, y: height - m },
        thickness: lw * 0.7,
        color: rgb(r, g, b),
      });
    } else {
      page.drawRectangle({
        x: m,
        y: m,
        width: width - m * 2,
        height: height - m * 2,
        borderColor: rgb(r, g, b),
        borderWidth: options.style === 'certificate' ? lw * 1.8 : lw,
      });

      if (options.style === 'double' || options.style === 'certificate') {
        const inset = options.style === 'certificate' ? 7 : 4.5;
        page.drawRectangle({
          x: m + inset,
          y: m + inset,
          width: width - (m + inset) * 2,
          height: height - (m + inset) * 2,
          borderColor: rgb(r, g, b),
          borderWidth: lw * 0.65,
        });
      }

      if (options.style === 'certificate') {
        // Ornamental corner squares
        const cSize = 10;
        const corners = [
          [m, m],
          [width - m - cSize, m],
          [m, height - m - cSize],
          [width - m - cSize, height - m - cSize],
        ];
        for (const [cx, cy] of corners) {
          page.drawRectangle({
            x: cx,
            y: cy,
            width: cSize,
            height: cSize,
            color: rgb(r, g, b),
          });
        }
      }
    }
  }

  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return { bytes, pageCount: doc.getPageCount() };
}

/* ============================================================================
 * PART 5 · TOOL 5: PAGE DUPLICATOR & SECTION DIVIDER INSERTER
 * ========================================================================== */

export interface PageDuplicatorOptions {
  mode: 'duplicate' | 'insert-divider';
  targetPage?: number; // 1-based page to clone
  repeatCount?: number; // total copies to place (2..20)
  insertBeforePage?: number; // 1-based insertion slot (or total+1 for end)
  dividerTitle?: string;
  dividerSubtitle?: string;
}

export async function duplicateOrInsertDividerPages(
  buffer: Uint8Array,
  options: PageDuplicatorOptions
): Promise<{ bytes: Uint8Array; beforePages: number; afterPages: number }> {
  const src = await PDFDocument.load(buffer, { updateMetadata: false });
  const beforePages = src.getPageCount();
  const out = await PDFDocument.create();

  if (options.mode === 'duplicate') {
    const targetIdx = Math.max(0, Math.min(beforePages - 1, Math.floor(options.targetPage ?? 1) - 1));
    const repeats = Math.max(2, Math.min(20, Math.floor(options.repeatCount ?? 2)));
    const plan: number[] = [];
    for (let i = 0; i < beforePages; i += 1) {
      if (i === targetIdx) {
        for (let r = 0; r < repeats; r += 1) plan.push(i);
      } else {
        plan.push(i);
      }
    }
    const copied = await out.copyPages(src, plan);
    copied.forEach((p) => out.addPage(p));
  } else {
    const insertIdx = Math.max(
      0,
      Math.min(beforePages, Math.floor(options.insertBeforePage ?? 1) - 1)
    );
    const bold = await out.embedFont(StandardFonts.HelveticaBold);
    const regular = await out.embedFont(StandardFonts.Helvetica);

    const refSize = src.getPage(Math.min(insertIdx, beforePages - 1)).getSize();
    const buildDividerPage = () => {
      const div = out.addPage([refSize.width, refSize.height]);
      div.drawRectangle({
        x: 0,
        y: 0,
        width: refSize.width,
        height: refSize.height,
        color: rgb(0.96, 0.98, 1),
      });
      div.drawRectangle({
        x: 42,
        y: refSize.height * 0.56,
        width: 84,
        height: 5,
        color: rgb(0.02, 0.62, 0.78),
      });
      const title = sanitizeWinAnsi((options.dividerTitle || 'SECTION DIVIDER').trim());
      div.drawText(title.slice(0, 48), {
        x: 42,
        y: refSize.height * 0.5,
        size: 24,
        font: bold,
        color: rgb(0.06, 0.1, 0.2),
      });
      if (options.dividerSubtitle && options.dividerSubtitle.trim()) {
        div.drawText(sanitizeWinAnsi(options.dividerSubtitle.trim()).slice(0, 74), {
          x: 42,
          y: refSize.height * 0.5 - 28,
          size: 12,
          font: regular,
          color: rgb(0.32, 0.4, 0.52),
        });
      }
    };

    const allCopied = await out.copyPages(src, src.getPageIndices());
    for (let i = 0; i < beforePages; i += 1) {
      if (i === insertIdx) buildDividerPage();
      out.addPage(allCopied[i]);
    }
    if (insertIdx === beforePages) buildDividerPage();
  }

  const bytes = await out.save({ useObjectStreams: true, addDefaultPage: false });
  return { bytes, beforePages, afterPages: out.getPageCount() };
}

/* ============================================================================
 * PART 5 · TOOL 6: SCALE-TO-FIT PRINTABLE MARGIN SHRINKER
 * ========================================================================== */

export async function shrinkPagesForSafePrintMargin(
  buffer: Uint8Array,
  options?: { marginPercent?: number; drawCutGuide?: boolean }
): Promise<{ bytes: Uint8Array; pageCount: number; scaleFactor: number }> {
  const src = await PDFDocument.load(buffer, { updateMetadata: false });
  const out = await PDFDocument.create();
  const pct = Math.max(3, Math.min(25, options?.marginPercent ?? 10));
  const scaleFactor = Number((1 - (pct * 2) / 100).toFixed(3));
  const total = src.getPageCount();

  for (let i = 0; i < total; i += 1) {
    const [embedded] = await out.embedPdf(src, [i]);
    const w = embedded.width;
    const h = embedded.height;
    const page = out.addPage([w, h]);
    const drawW = w * scaleFactor;
    const drawH = h * scaleFactor;
    const offsetX = (w - drawW) / 2;
    const offsetY = (h - drawH) / 2;

    page.drawPage(embedded, { x: offsetX, y: offsetY, width: drawW, height: drawH });
    if (options?.drawCutGuide) {
      page.drawRectangle({
        x: offsetX,
        y: offsetY,
        width: drawW,
        height: drawH,
        borderColor: rgb(0.76, 0.8, 0.86),
        borderWidth: 0.5,
      });
    }
  }

  const bytes = await out.save({ useObjectStreams: true, addDefaultPage: false });
  return { bytes, pageCount: total, scaleFactor };
}

/* ============================================================================
 * PART 5 · TOOL 7: 6-UP / 9-UP COMPACT HANDOUT GRID BUILDER
 * ========================================================================== */

export async function createCompactHandoutGridPdf(
  buffer: Uint8Array,
  options?: { grid?: '6-up' | '9-up'; landscape?: boolean; drawBorders?: boolean; showPageLabels?: boolean }
): Promise<{ bytes: Uint8Array; inputPages: number; outputSheets: number }> {
  const src = await PDFDocument.load(buffer, { updateMetadata: false });
  const out = await PDFDocument.create();
  const font = await out.embedFont(StandardFonts.Helvetica);

  const grid = options?.grid ?? '6-up';
  const landscape = options?.landscape ?? (grid === '6-up');
  const cols = grid === '9-up' ? 3 : landscape ? 3 : 2;
  const rows = grid === '9-up' ? 3 : landscape ? 2 : 3;
  const perSheet = cols * rows;

  const sheetW = landscape ? 841.89 : 595.28;
  const sheetH = landscape ? 595.28 : 841.89;
  const margin = 24;
  const gap = 12;
  const cellW = (sheetW - margin * 2 - gap * (cols - 1)) / cols;
  const cellH = (sheetH - margin * 2 - gap * (rows - 1)) / rows;

  const inputPages = src.getPageCount();
  const embeddedAll = await out.embedPdf(src, src.getPageIndices());

  for (let start = 0; start < inputPages; start += perSheet) {
    const sheet = out.addPage([sheetW, sheetH]);
    for (let slot = 0; slot < perSheet; slot += 1) {
      const idx = start + slot;
      if (idx >= inputPages) break;

      const col = slot % cols;
      const row = Math.floor(slot / cols);
      const cellX = margin + col * (cellW + gap);
      const cellY = sheetH - margin - (row + 1) * cellH - row * gap;

      const emb = embeddedAll[idx];
      const labelReserve = options?.showPageLabels ?? true ? 12 : 0;
      const fitScale = Math.min(
        (cellW - 6) / Math.max(1, emb.width),
        (cellH - labelReserve - 6) / Math.max(1, emb.height)
      );
      const drawW = emb.width * fitScale;
      const drawH = emb.height * fitScale;

      sheet.drawPage(emb, {
        x: cellX + (cellW - drawW) / 2,
        y: cellY + labelReserve + (cellH - labelReserve - drawH) / 2,
        width: drawW,
        height: drawH,
      });

      if (options?.drawBorders ?? true) {
        sheet.drawRectangle({
          x: cellX,
          y: cellY + labelReserve,
          width: cellW,
          height: cellH - labelReserve,
          borderColor: rgb(0.74, 0.79, 0.86),
          borderWidth: 0.6,
        });
      }

      if (options?.showPageLabels ?? true) {
        sheet.drawText(`Page ${idx + 1}`, {
          x: cellX + 4,
          y: cellY + 2,
          size: 7.5,
          font,
          color: rgb(0.35, 0.42, 0.52),
        });
      }
    }
  }

  const bytes = await out.save({ useObjectStreams: true, addDefaultPage: false });
  return { bytes, inputPages, outputSheets: out.getPageCount() };
}

/* ============================================================================
 * PART 5 · TOOL 8: FACING TWO-PAGE SPREAD STITCHER
 * ========================================================================== */

export async function stitchPagesIntoFacingSpreads(
  buffer: Uint8Array,
  options?: { keepCoverSingle?: boolean; gutterPt?: number; drawCenterFold?: boolean }
): Promise<{ bytes: Uint8Array; inputPages: number; spreadCount: number }> {
  const src = await PDFDocument.load(buffer, { updateMetadata: false });
  const out = await PDFDocument.create();
  const inputPages = src.getPageCount();
  const embedded = await out.embedPdf(src, src.getPageIndices());
  const gutter = Math.max(0, Math.min(48, options?.gutterPt ?? 0));

  let cursor = 0;
  if (options?.keepCoverSingle && inputPages > 0) {
    const cover = embedded[0];
    const p = out.addPage([cover.width, cover.height]);
    p.drawPage(cover, { x: 0, y: 0, width: cover.width, height: cover.height });
    cursor = 1;
  }

  while (cursor < inputPages) {
    const left = embedded[cursor];
    const right = cursor + 1 < inputPages ? embedded[cursor + 1] : null;

    if (!right) {
      const p = out.addPage([left.width, left.height]);
      p.drawPage(left, { x: 0, y: 0, width: left.width, height: left.height });
      break;
    }

    const spreadW = left.width + right.width + gutter;
    const spreadH = Math.max(left.height, right.height);
    const p = out.addPage([spreadW, spreadH]);
    p.drawPage(left, { x: 0, y: (spreadH - left.height) / 2, width: left.width, height: left.height });
    p.drawPage(right, {
      x: left.width + gutter,
      y: (spreadH - right.height) / 2,
      width: right.width,
      height: right.height,
    });

    if (options?.drawCenterFold ?? true) {
      const midX = left.width + gutter / 2;
      p.drawLine({
        start: { x: midX, y: 0 },
        end: { x: midX, y: spreadH },
        thickness: 0.5,
        color: rgb(0.75, 0.8, 0.86),
      });
    }
    cursor += 2;
  }

  const bytes = await out.save({ useObjectStreams: true, addDefaultPage: false });
  return { bytes, inputPages, spreadCount: out.getPageCount() };
}

/* ============================================================================
 * PART 5 · TOOL 9: HTML / RICH TEXT SNIPPET -> STYLED VECTOR PDF
 * ========================================================================== */

export interface HtmlRenderedBlock {
  kind: 'h1' | 'h2' | 'h3' | 'p' | 'li' | 'quote' | 'code' | 'hr';
  text: string;
}

export function parseHtmlSnippetToBlocks(html: string): HtmlRenderedBlock[] {
  const safe = html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '');

  const blocks: HtmlRenderedBlock[] = [];
  const tokenRe = /<(h1|h2|h3|p|li|blockquote|pre|code|hr)\b[^>]*>([\s\S]*?)<\/\1>|<hr\s*\/?>/gi;

  const decodeEntities = (s: string) =>
    s
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/\s+/g, ' ')
      .trim();

  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(safe)) !== null) {
    if (!m[1]) {
      blocks.push({ kind: 'hr', text: '' });
      continue;
    }
    const tag = m[1].toLowerCase();
    const text = decodeEntities(m[2] ?? '');
    if (!text) continue;
    if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'p' || tag === 'li') {
      blocks.push({ kind: tag, text });
    } else if (tag === 'blockquote') {
      blocks.push({ kind: 'quote', text });
    } else {
      blocks.push({ kind: 'code', text });
    }
  }

  if (blocks.length === 0) {
    const plain = decodeEntities(safe);
    if (plain) blocks.push({ kind: 'p', text: plain });
  }
  return blocks;
}

export async function convertHtmlSnippetToPdf(
  html: string,
  options?: { title?: string }
): Promise<{ bytes: Uint8Array; pageCount: number; blockCount: number }> {
  const blocks = parseHtmlSnippetToBlocks(html);
  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const mono = await doc.embedFont(StandardFonts.Courier);

  let page = doc.addPage([595.28, 841.89]);
  let y = 786;

  const ensureSpace = (needed: number) => {
    if (y - needed < 50) {
      page = doc.addPage([595.28, 841.89]);
      y = 786;
    }
  };

  for (const blk of blocks) {
    if (blk.kind === 'hr') {
      ensureSpace(18);
      page.drawLine({
        start: { x: 46, y },
        end: { x: 549, y },
        thickness: 0.8,
        color: rgb(0.72, 0.78, 0.86),
      });
      y -= 16;
      continue;
    }

    const size =
      blk.kind === 'h1' ? 19 : blk.kind === 'h2' ? 15 : blk.kind === 'h3' ? 12.5 : blk.kind === 'code' ? 9.5 : 11;
    const font = blk.kind === 'h1' || blk.kind === 'h2' || blk.kind === 'h3' ? bold : blk.kind === 'code' ? mono : regular;
    const prefix = blk.kind === 'li' ? '• ' : '';
    const maxChars = blk.kind === 'h1' ? 46 : blk.kind === 'h2' ? 58 : blk.kind === 'code' ? 76 : 78;
    const lines = wrapWinAnsi(`${prefix}${blk.text}`, maxChars);
    const lineH = size * 1.42;

    ensureSpace(lines.length * lineH + 10);

    if (blk.kind === 'quote' || blk.kind === 'code') {
      page.drawRectangle({
        x: 44,
        y: y - lines.length * lineH + 6,
        width: 505,
        height: lines.length * lineH + 8,
        color: blk.kind === 'code' ? rgb(0.95, 0.96, 0.98) : rgb(0.94, 0.98, 1),
      });
    }

    for (const ln of lines) {
      page.drawText(ln, {
        x: blk.kind === 'li' ? 58 : blk.kind === 'quote' || blk.kind === 'code' ? 54 : 46,
        y,
        size,
        font,
        color: blk.kind === 'h1' ? rgb(0.04, 0.12, 0.24) : rgb(0.14, 0.19, 0.28),
      });
      y -= lineH;
    }
    y -= blk.kind === 'h1' ? 10 : 6;
  }

  doc.setTitle(sanitizeWinAnsi(options?.title || 'HTML Snippet PDF'));
  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return { bytes, pageCount: doc.getPageCount(), blockCount: blocks.length };
}

/* ============================================================================
 * PART 5 · TOOL 10: PDF -> CLEAN STANDALONE HTML WEBPAGE EXPORTER
 * ========================================================================== */

export function buildStandaloneHtmlFromPages(
  title: string,
  pages: Array<{ pageNumber: number; lines: Array<{ text: string; fontSize: number }> }>,
  options?: { theme?: 'light' | 'obsidian' }
): string {
  const isDark = (options?.theme ?? 'obsidian') === 'obsidian';
  const bg = isDark ? '#070b16' : '#f8fafc';
  const card = isDark ? '#0f172a' : '#ffffff';
  const fg = isDark ? '#e2e8f0' : '#0f172a';
  const muted = isDark ? '#94a3b8' : '#475569';
  const accent = isDark ? '#22d3ee' : '#0284c7';

  const navItems = pages
    .map((p) => `<a href="#page-${p.pageNumber}">Page ${p.pageNumber}</a>`)
    .join('');

  const sections = pages
    .map((p) => {
      const body = p.lines
        .map((ln) => {
          const esc = escapeHtml(ln.text);
          if (ln.fontSize >= 17) return `<h2>${esc}</h2>`;
          if (ln.fontSize >= 13.5) return `<h3>${esc}</h3>`;
          return `<p>${esc}</p>`;
        })
        .join('\n');
      return `<section id="page-${p.pageNumber}" class="page-card"><div class="page-tag">Page ${p.pageNumber}</div>${body || '<p class="muted">(No text layer on this page)</p>'}</section>`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escapeHtml(title)}</title>
<style>
  body { margin:0; font-family:system-ui,-apple-system,sans-serif; background:${bg}; color:${fg}; line-height:1.6; }
  header { padding:20px 24px; border-bottom:1px solid ${muted}33; display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:12px; }
  h1 { margin:0; font-size:1.25rem; }
  nav { display:flex; flex-wrap:wrap; gap:8px; }
  nav a { color:${accent}; text-decoration:none; font-size:.82rem; padding:4px 10px; border:1px solid ${accent}44; border-radius:999px; }
  main { max-width:860px; margin:24px auto; padding:0 16px 48px; display:flex; flex-direction:column; gap:18px; }
  .page-card { background:${card}; border:1px solid ${muted}28; border-radius:14px; padding:22px 24px; }
  .page-tag { font-size:.75rem; font-weight:700; color:${accent}; text-transform:uppercase; letter-spacing:.08em; margin-bottom:10px; }
  .muted { color:${muted}; font-style:italic; }
</style>
</head>
<body>
<header><h1>${escapeHtml(title)}</h1><nav>${navItems}</nav></header>
<main>${sections}</main>
</body>
</html>`;
}

/* ============================================================================
 * PART 5 · TOOL 11: MULTI-PHOTO ALBUM & CONTACT SHEET GRID PDF
 * ========================================================================== */

export interface ContactSheetPhotoInput {
  name: string;
  bytes: Uint8Array;
  mimeType: 'image/png' | 'image/jpeg';
}

export async function buildPhotoContactSheetPdf(
  photos: ContactSheetPhotoInput[],
  options?: { cols?: number; rows?: number; title?: string; showFilenames?: boolean }
): Promise<{ bytes: Uint8Array; pageCount: number; photoCount: number }> {
  if (!photos || photos.length === 0) {
    throw new Error('Provide at least one PNG or JPEG photo to build a contact sheet.');
  }
  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  const cols = Math.max(2, Math.min(4, Math.floor(options?.cols ?? 3)));
  const rows = Math.max(2, Math.min(4, Math.floor(options?.rows ?? 3)));
  const perPage = cols * rows;
  const pageW = 595.28;
  const pageH = 841.89;
  const margin = 28;
  const headerH = 34;
  const gap = 12;
  const cellW = (pageW - margin * 2 - gap * (cols - 1)) / cols;
  const cellH = (pageH - margin * 2 - headerH - gap * (rows - 1)) / rows;
  const title = sanitizeWinAnsi(options?.title || 'Photo Contact Sheet');

  for (let start = 0; start < photos.length; start += perPage) {
    const page = doc.addPage([pageW, pageH]);
    page.drawText(title.slice(0, 62), {
      x: margin,
      y: pageH - margin - 14,
      size: 13,
      font: bold,
      color: rgb(0.08, 0.13, 0.24),
    });

    for (let slot = 0; slot < perPage; slot += 1) {
      const item = photos[start + slot];
      if (!item) break;
      const col = slot % cols;
      const row = Math.floor(slot / cols);
      const cellX = margin + col * (cellW + gap);
      const cellY = pageH - margin - headerH - (row + 1) * cellH - row * gap;

      const embedded =
        item.mimeType === 'image/png'
          ? await doc.embedPng(item.bytes)
          : await doc.embedJpg(item.bytes);

      const captionH = options?.showFilenames ?? true ? 14 : 0;
      const fit = Math.min(
        (cellW - 8) / Math.max(1, embedded.width),
        (cellH - captionH - 8) / Math.max(1, embedded.height)
      );
      const drawW = embedded.width * fit;
      const drawH = embedded.height * fit;

      page.drawRectangle({
        x: cellX,
        y: cellY + captionH,
        width: cellW,
        height: cellH - captionH,
        color: rgb(0.97, 0.98, 0.99),
        borderColor: rgb(0.82, 0.86, 0.92),
        borderWidth: 0.6,
      });

      page.drawImage(embedded, {
        x: cellX + (cellW - drawW) / 2,
        y: cellY + captionH + (cellH - captionH - drawH) / 2,
        width: drawW,
        height: drawH,
      });

      if (options?.showFilenames ?? true) {
        page.drawText(sanitizeWinAnsi(item.name).slice(0, 22), {
          x: cellX + 2,
          y: cellY + 3,
          size: 7.5,
          font: regular,
          color: rgb(0.3, 0.36, 0.46),
        });
      }
    }
  }

  doc.setTitle(title);
  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return { bytes, pageCount: doc.getPageCount(), photoCount: photos.length };
}

/* ============================================================================
 * PART 5 · TOOL 12: PAGE-BY-PAGE SIZE & CONTENT STREAM BLOAT ANALYZER
 * ========================================================================== */

export interface PageBloatItem {
  pageNumber: number;
  contentBytes: number;
  imageXObjectBytes: number;
  totalEstimatedBytes: number;
  sharePercent: number;
  imageCount: number;
  fontCount: number;
}

export interface PdfBloatReport {
  fileBytes: number;
  totalPages: number;
  heaviestPage: number;
  pages: PageBloatItem[];
  recommendation: string;
}

function streamByteSize(obj: unknown): number {
  if (obj instanceof PDFRawStream) return obj.contents.byteLength;
  if (obj instanceof PDFStream) return obj.sizeInBytes();
  return 0;
}

export async function analyzePdfPageBloat(buffer: Uint8Array): Promise<PdfBloatReport> {
  const doc = await PDFDocument.load(buffer, { updateMetadata: false, ignoreEncryption: true });
  const pages = doc.getPages();
  const rawItems: Array<Omit<PageBloatItem, 'sharePercent'>> = [];

  pages.forEach((page, idx) => {
    let contentBytes = 0;
    const contents = page.node.get(PDFName.of('Contents'));
    if (contents instanceof PDFArray) {
      for (let i = 0; i < contents.size(); i += 1) {
        contentBytes += streamByteSize(doc.context.lookup(contents.get(i)));
      }
    } else if (contents) {
      contentBytes += streamByteSize(doc.context.lookup(contents));
    }

    let imageXObjectBytes = 0;
    let imageCount = 0;
    let fontCount = 0;
    const resources = page.node.lookupMaybe(PDFName.of('Resources'), PDFDict);
    const xObjects = resources?.lookupMaybe(PDFName.of('XObject'), PDFDict);
    if (xObjects) {
      const seenRefs = new Set<string>();
      for (const [, val] of xObjects.entries()) {
        const refKey = val instanceof PDFRef ? val.toString() : '';
        if (refKey && seenRefs.has(refKey)) continue;
        if (refKey) seenRefs.add(refKey);
        const obj = doc.context.lookup(val);
        if (obj instanceof PDFRawStream || obj instanceof PDFStream) {
          const subtype = obj.dict.get(PDFName.of('Subtype'));
          if (subtype?.toString() === '/Image') {
            imageCount += 1;
            imageXObjectBytes += streamByteSize(obj);
          }
        }
      }
    }
    const fonts = resources?.lookupMaybe(PDFName.of('Font'), PDFDict);
    if (fonts) fontCount = fonts.entries().length;

    rawItems.push({
      pageNumber: idx + 1,
      contentBytes,
      imageXObjectBytes,
      totalEstimatedBytes: contentBytes + imageXObjectBytes,
      imageCount,
      fontCount,
    });
  });

  const sumEst = Math.max(1, rawItems.reduce((a, b) => a + b.totalEstimatedBytes, 0));
  const items: PageBloatItem[] = rawItems.map((it) => ({
    ...it,
    sharePercent: Number(((it.totalEstimatedBytes / sumEst) * 100).toFixed(1)),
  }));

  const heaviest = items.reduce(
    (best, cur) => (cur.totalEstimatedBytes > best.totalEstimatedBytes ? cur : best),
    items[0] ?? { pageNumber: 1, totalEstimatedBytes: 0, imageCount: 0 }
  );
  const totalImgBytes = items.reduce((a, b) => a + b.imageXObjectBytes, 0);
  const recommendation =
    totalImgBytes > buffer.byteLength * 0.45
      ? 'Heavy raster images dominate file size — use Selective DPI Downsampler (96–120 DPI) or Target Size Compressor.'
      : 'Document is primarily vector/text — use PDF Object Stream Optimizer or Incremental Save Clean Rebuild.';

  return {
    fileBytes: buffer.byteLength,
    totalPages: pages.length,
    heaviestPage: heaviest.pageNumber,
    pages: items,
    recommendation,
  };
}

/* ============================================================================
 * PART 5 · TOOL 13: MONOCHROME ORDERED BAYER DITHERING (ARCHIVAL COMPACT)
 * ========================================================================== */

const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

export function applyOrderedBayerDitherRgba(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  options?: { contrastBoost?: number }
): { blackPixelPercent: number } {
  const boost = Math.max(0.8, Math.min(1.6, options?.contrastBoost ?? 1.1));
  let blackCount = 0;
  const total = Math.max(1, width * height);

  for (let y = 0; y < height; y += 1) {
    const row = BAYER_4X4[y & 3];
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 4;
      const rawLum = 0.299 * rgba[idx] + 0.587 * rgba[idx + 1] + 0.114 * rgba[idx + 2];
      const adjLum = Math.max(0, Math.min(255, (rawLum - 128) * boost + 128));
      const threshold = ((row[x & 3] + 0.5) / 16) * 255;
      const out = adjLum < threshold ? 0 : 255;
      if (out === 0) blackCount += 1;
      rgba[idx] = out;
      rgba[idx + 1] = out;
      rgba[idx + 2] = out;
      rgba[idx + 3] = 255;
    }
  }

  return { blackPixelPercent: Number(((blackCount / total) * 100).toFixed(2)) };
}

/* ============================================================================
 * PART 5 · TOOL 14: AUTO-DESKEW ANGLE DETECTOR (PROJECTION PROFILE SWEEP)
 * ========================================================================== */

/**
 * Estimates dominant text-line skew angle in degrees (-8..+8, 0.5° step) by maximizing
 * the variance of horizontal dark-pixel projection rows across candidate rotations.
 */
export function estimateSkewAngleDegFromRgba(
  rgba: Uint8ClampedArray,
  width: number,
  height: number
): number {
  if (width < 16 || height < 16) return 0;

  // Collect sampled dark foreground coordinates for fast mobile CPU sweep
  const stepX = Math.max(1, Math.floor(width / 180));
  const stepY = Math.max(1, Math.floor(height / 220));
  const pts: Array<[number, number]> = [];
  const cx = width / 2;
  const cy = height / 2;

  for (let y = 0; y < height; y += stepY) {
    for (let x = 0; x < width; x += stepX) {
      const i = (y * width + x) * 4;
      const lum = 0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2];
      if (lum < 150) {
        pts.push([x - cx, y - cy]);
      }
    }
  }

  if (pts.length < 24) return 0;

  let bestAngle = 0;
  let bestScore = -1;
  const binHeight = Math.max(2, stepY);
  const numBins = Math.ceil((height * 1.4) / binHeight) + 2;
  const offsetBin = Math.floor(numBins / 2);

  for (let deg = -8; deg <= 8; deg += 0.5) {
    const rad = (deg * Math.PI) / 180;
    const sinA = Math.sin(rad);
    const cosA = Math.cos(rad);
    const hist = new Uint32Array(numBins);

    for (let k = 0; k < pts.length; k += 1) {
      const [dx, dy] = pts[k];
      const ry = dx * sinA + dy * cosA;
      const bin = Math.round(ry / binHeight) + offsetBin;
      if (bin >= 0 && bin < numBins) hist[bin] += 1;
    }

    // Sum of squared row counts peaks sharply when text rows align horizontally
    let score = 0;
    for (let b = 0; b < numBins; b += 1) {
      score += hist[b] * hist[b];
    }
    if (score > bestScore) {
      bestScore = score;
      bestAngle = deg;
    }
  }

  return Number(bestAngle.toFixed(1));
}
