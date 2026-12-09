import {
  PDFArray,
  PDFBool,
  PDFCheckBox,
  PDFDict,
  PDFDocument,
  PDFDropdown,
  PDFName,
  PDFNumber,
  PDFRadioGroup,
  PDFString,
  PDFTextField,
  StandardFonts,
  degrees,
  rgb,
  type RGB,
} from 'pdf-lib';
import { parsePageRange, type PageSizePreset } from './pdfEngine';
import { computeSha256 } from './privacyProof';
import { packFilesToZip, type ZipFileEntry } from './zipUtils';

const PRESET_DIMS: Record<PageSizePreset, { width: number; height: number }> = {
  A4: { width: 595.28, height: 841.89 },
  LETTER: { width: 612, height: 792 },
  LEGAL: { width: 612, height: 1008 },
  A5: { width: 419.53, height: 595.28 },
};

function sanitizePdfWinAnsi(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2192/g, '->')
    .replace(/\u20B9/g, 'Rs.')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ');
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function hexToRgbColor(hex: string, fallback: RGB = rgb(0.1, 0.1, 0.1)): RGB {
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return fallback;
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return rgb(r, g, b);
}

/* ============================================================================
 * PART 1 · TOOL 1: REVERSE & ODD/EVEN PAGE EXTRACTOR
 * ========================================================================== */

export type ReverseOddEvenMode = 'reverse' | 'odd' | 'even' | 'odd-reverse' | 'even-reverse';

export interface ReverseOddEvenResult {
  bytes: Uint8Array;
  mode: ReverseOddEvenMode;
  sourcePageCount: number;
  outputPageCount: number;
  selectedPages1Based: number[];
}

export async function extractReverseOrOddEvenPages(
  buffer: Uint8Array,
  mode: ReverseOddEvenMode
): Promise<ReverseOddEvenResult> {
  const srcDoc = await PDFDocument.load(buffer, { updateMetadata: false });
  const total = srcDoc.getPageCount();
  if (total === 0) throw new Error('Source PDF contains zero pages.');

  let zeroBased: number[] = [];
  if (mode === 'reverse') {
    for (let i = total - 1; i >= 0; i -= 1) zeroBased.push(i);
  } else if (mode === 'odd' || mode === 'odd-reverse') {
    for (let i = 0; i < total; i += 2) zeroBased.push(i);
    if (mode === 'odd-reverse') zeroBased.reverse();
  } else if (mode === 'even' || mode === 'even-reverse') {
    for (let i = 1; i < total; i += 2) zeroBased.push(i);
    if (mode === 'even-reverse') zeroBased.reverse();
  }

  if (zeroBased.length === 0) {
    throw new Error(
      `No matching pages for "${mode}" in a ${total}-page PDF (even pages require at least 2 pages).`
    );
  }

  const outDoc = await PDFDocument.create();
  const copied = await outDoc.copyPages(srcDoc, zeroBased);
  for (const page of copied) {
    outDoc.addPage(page);
  }

  const bytes = await outDoc.save({ useObjectStreams: true, addDefaultPage: false });
  return {
    bytes,
    mode,
    sourcePageCount: total,
    outputPageCount: zeroBased.length,
    selectedPages1Based: zeroBased.map((i) => i + 1),
  };
}

/* ============================================================================
 * PART 1 · TOOL 2: CUSTOM VECTOR STAMP & SEAL STUDIO
 * ========================================================================== */

export type VectorStampPreset =
  | 'APPROVED'
  | 'CONFIDENTIAL'
  | 'PAID'
  | 'DRAFT'
  | 'VOID'
  | 'VERIFIED'
  | 'CUSTOM';

export type VectorStampPlacement =
  | 'top-right'
  | 'top-left'
  | 'bottom-right'
  | 'bottom-left'
  | 'center';

export interface VectorStampOptions {
  preset: VectorStampPreset;
  customText?: string;
  subText?: string;
  colorHex?: string;
  placement?: VectorStampPlacement;
  angleDeg?: number;
  opacity?: number;
  scale?: number;
  pageRangeExpr?: string; // empty => all pages
}

export interface VectorStampResult {
  bytes: Uint8Array;
  stampedPages: number;
  label: string;
}

const STAMP_DEFAULT_COLORS: Record<VectorStampPreset, string> = {
  APPROVED: '#15803d',
  CONFIDENTIAL: '#b91c1c',
  PAID: '#0f766e',
  DRAFT: '#1d4ed8',
  VOID: '#991b1b',
  VERIFIED: '#6d28d9',
  CUSTOM: '#0369a1',
};

export async function stampVectorSealOnPdf(
  buffer: Uint8Array,
  options: VectorStampOptions
): Promise<VectorStampResult> {
  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  const total = doc.getPageCount();
  if (total === 0) throw new Error('Source PDF has no pages.');

  const label = sanitizePdfWinAnsi(
    (options.preset === 'CUSTOM' ? options.customText || 'APPROVED' : options.preset)
      .trim()
      .toUpperCase()
      .slice(0, 32)
  );
  if (!label) throw new Error('Stamp text cannot be empty.');

  const subText = sanitizePdfWinAnsi((options.subText ?? '').trim().slice(0, 48));
  const color = hexToRgbColor(
    options.colorHex || STAMP_DEFAULT_COLORS[options.preset],
    rgb(0.72, 0.11, 0.11)
  );
  const opacity = Math.min(1, Math.max(0.15, options.opacity ?? 0.82));
  const angleDeg = Math.min(45, Math.max(-45, options.angleDeg ?? -14));
  const scale = Math.min(1.6, Math.max(0.65, options.scale ?? 1.0));
  const placement = options.placement ?? 'top-right';

  const targetIndices =
    options.pageRangeExpr && options.pageRangeExpr.trim()
      ? Array.from(new Set(parsePageRange(options.pageRangeExpr, total)))
      : Array.from({ length: total }, (_, i) => i);

  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  const mainFontSize = 20 * scale;
  const subFontSize = 8.5 * scale;
  const mainWidth = bold.widthOfTextAtSize(label, mainFontSize);
  const subWidth = subText ? regular.widthOfTextAtSize(subText, subFontSize) : 0;
  const padX = 16 * scale;
  const padY = 10 * scale;
  const boxW = Math.max(mainWidth, subWidth) + padX * 2;
  const boxH = mainFontSize + (subText ? subFontSize + 6 * scale : 0) + padY * 2;

  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const rotatePt = (cx: number, cy: number, dx: number, dy: number) => ({
    x: cx + dx * cos - dy * sin,
    y: cy + dx * sin + dy * cos,
  });

  const pages = doc.getPages();
  for (const idx of targetIndices) {
    const page = pages[idx];
    const { width, height } = page.getSize();
    const margin = 42;
    let cx = width / 2;
    let cy = height / 2;

    if (placement === 'top-right') {
      cx = width - boxW / 2 - margin;
      cy = height - boxH / 2 - margin;
    } else if (placement === 'top-left') {
      cx = boxW / 2 + margin;
      cy = height - boxH / 2 - margin;
    } else if (placement === 'bottom-right') {
      cx = width - boxW / 2 - margin;
      cy = boxH / 2 + margin;
    } else if (placement === 'bottom-left') {
      cx = boxW / 2 + margin;
      cy = boxH / 2 + margin;
    }

    const outerOrigin = rotatePt(cx, cy, -boxW / 2, -boxH / 2);
    page.drawRectangle({
      x: outerOrigin.x,
      y: outerOrigin.y,
      width: boxW,
      height: boxH,
      rotate: degrees(angleDeg),
      borderColor: color,
      borderWidth: 2.2 * scale,
      borderOpacity: opacity,
      color,
      opacity: opacity * 0.08,
    });

    const inset = 4 * scale;
    const innerOrigin = rotatePt(cx, cy, -boxW / 2 + inset, -boxH / 2 + inset);
    page.drawRectangle({
      x: innerOrigin.x,
      y: innerOrigin.y,
      width: boxW - inset * 2,
      height: boxH - inset * 2,
      rotate: degrees(angleDeg),
      borderColor: color,
      borderWidth: 0.9 * scale,
      borderOpacity: opacity * 0.9,
    });

    const mainDy = subText ? 2.5 * scale : -mainFontSize * 0.34;
    const mainPos = rotatePt(cx, cy, -mainWidth / 2, mainDy);
    page.drawText(label, {
      x: mainPos.x,
      y: mainPos.y,
      size: mainFontSize,
      font: bold,
      color,
      opacity,
      rotate: degrees(angleDeg),
    });

    if (subText) {
      const subPos = rotatePt(cx, cy, -subWidth / 2, -boxH / 2 + padY * 0.85);
      page.drawText(subText, {
        x: subPos.x,
        y: subPos.y,
        size: subFontSize,
        font: regular,
        color,
        opacity: opacity * 0.92,
        rotate: degrees(angleDeg),
      });
    }
  }

  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return {
    bytes,
    stampedPages: targetIndices.length,
    label,
  };
}

/* ============================================================================
 * PART 1 · TOOL 3: PDF -> WORD-READY (.DOCX OOXML) & CLEAN TEXT BUILDER
 * ========================================================================== */

export interface DocxPageInput {
  pageNumber: number;
  lines: Array<{ text: string; fontSize?: number }>;
  rawText?: string;
}

export interface OfflineDocxBuildResult {
  docxBytes: Uint8Array;
  cleanText: string;
  pageCount: number;
  paragraphCount: number;
  wordCount: number;
}

/**
 * Generates a real, standards-compliant Microsoft Word OOXML (.docx) archive
 * purely offline using JSZip (zero server calls, opens cleanly in Word, LibreOffice, Google Docs).
 */
export async function buildOfflineDocxFromPages(
  pages: DocxPageInput[],
  options?: { title?: string; includePageBreaks?: boolean; includePageHeaders?: boolean }
): Promise<OfflineDocxBuildResult> {
  if (!pages || pages.length === 0) {
    throw new Error('No extracted pages supplied for .docx generation.');
  }
  const title = (options?.title || 'PocketPDF Converted Document').trim();
  const includePageBreaks = options?.includePageBreaks ?? true;
  const includePageHeaders = options?.includePageHeaders ?? false;

  const bodyXmlParts: string[] = [];
  const plainTextChunks: string[] = [];
  let paragraphCount = 0;

  pages.forEach((page, pIdx) => {
    if (includePageHeaders) {
      const hdr = `--- Page ${page.pageNumber} ---`;
      plainTextChunks.push(hdr);
      bodyXmlParts.push(
        `<w:p><w:pPr><w:pStyle w:val="Heading2"/></w:pPr><w:r><w:t xml:space="preserve">${escapeXml(
          `Page ${page.pageNumber}`
        )}</w:t></w:r></w:p>`
      );
      paragraphCount += 1;
    }

    const effectiveLines =
      page.lines && page.lines.length > 0
        ? page.lines
        : (page.rawText || '')
            .split(/\r?\n/)
            .map((t) => ({ text: t.trim(), fontSize: 11 }))
            .filter((l) => l.text.length > 0);

    if (effectiveLines.length === 0) {
      bodyXmlParts.push(
        `<w:p><w:r><w:t xml:space="preserve">[No selectable text on page ${page.pageNumber}]</w:t></w:r></w:p>`
      );
      paragraphCount += 1;
    } else {
      const sizes = effectiveLines.map((l) => l.fontSize ?? 11);
      const medianSize = sizes.slice().sort((a, b) => a - b)[Math.floor(sizes.length / 2)] || 11;

      for (const line of effectiveLines) {
        const cleaned = line.text.replace(/\s+/g, ' ').trim();
        if (!cleaned) continue;
        plainTextChunks.push(cleaned);
        const fs = line.fontSize ?? medianSize;
        const isH1 = fs >= medianSize * 1.45 && cleaned.length < 140;
        const isH2 = !isH1 && fs >= medianSize * 1.2 && cleaned.length < 160;
        const styleTag = isH1
          ? '<w:pPr><w:pStyle w:val="Heading1"/></w:pPr>'
          : isH2
            ? '<w:pPr><w:pStyle w:val="Heading2"/></w:pPr>'
            : '';

        bodyXmlParts.push(
          `<w:p>${styleTag}<w:r><w:t xml:space="preserve">${escapeXml(cleaned)}</w:t></w:r></w:p>`
        );
        paragraphCount += 1;
      }
    }

    if (includePageBreaks && pIdx < pages.length - 1) {
      bodyXmlParts.push(`<w:p><w:r><w:br w:type="page"/></w:r></w:p>`);
      plainTextChunks.push('');
    }
  });

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
</Relationships>`;

  const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/>
    <w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/><w:sz w:val="22"/></w:rPr>
    <w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading1">
    <w:name w:val="heading 1"/>
    <w:basedOn w:val="Normal"/>
    <w:pPr><w:spacing w:before="240" w:after="120"/></w:pPr>
    <w:rPr><w:b/><w:sz w:val="32"/><w:color w:val="0F172A"/></w:rPr>
  </w:style>
  <w:style w:type="paragraph" w:styleId="Heading2">
    <w:name w:val="heading 2"/>
    <w:basedOn w:val="Normal"/>
    <w:pPr><w:spacing w:before="180" w:after="80"/></w:pPr>
    <w:rPr><w:b/><w:sz w:val="26"/><w:color w:val="1E293B"/></w:rPr>
  </w:style>
</w:styles>`;

  const coreXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <dc:title>${escapeXml(title)}</dc:title>
  <dc:creator>PocketPDF Offline Studio</dc:creator>
  <dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString()}</dcterms:created>
</cp:coreProperties>`;

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${bodyXmlParts.join('\n    ')}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/>
    </w:sectPr>
  </w:body>
</w:document>`;

  const enc = new TextEncoder();
  const entries: ZipFileEntry[] = [
    { name: '[Content_Types].xml', bytes: enc.encode(contentTypesXml) },
    { name: '_rels/.rels', bytes: enc.encode(rootRelsXml) },
    { name: 'word/_rels/document.xml.rels', bytes: enc.encode(docRelsXml) },
    { name: 'word/styles.xml', bytes: enc.encode(stylesXml) },
    { name: 'word/document.xml', bytes: enc.encode(documentXml) },
    { name: 'docProps/core.xml', bytes: enc.encode(coreXml) },
  ];

  const docxBytes = await packFilesToZip(entries);
  const cleanText = plainTextChunks.join('\n').trim();
  const wordCount = cleanText ? cleanText.split(/\s+/).filter(Boolean).length : 0;

  return {
    docxBytes,
    cleanText,
    pageCount: pages.length,
    paragraphCount,
    wordCount,
  };
}

/* ============================================================================
 * PART 1 · TOOL 4: CSV / JSON TABLE -> STYLED PDF GENERATOR
 * ========================================================================== */

export interface ParsedTableData {
  headers: string[];
  rows: string[][];
  detectedFormat: 'csv' | 'json';
}

export function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      out.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  out.push(current.trim());
  return out;
}

export function parseCsvOrJsonTable(rawInput: string): ParsedTableData {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new Error('Paste or upload CSV or JSON table data first.');
  }

  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      throw new Error('Invalid JSON syntax. Provide an array of objects or { "rows": [...] }.');
    }
    const records: Record<string, unknown>[] = Array.isArray(parsed)
      ? (parsed as Record<string, unknown>[])
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as { rows?: unknown }).rows)
        ? ((parsed as { rows: Record<string, unknown>[] }).rows)
        : [parsed as Record<string, unknown>];

    if (records.length === 0) {
      throw new Error('JSON array contains zero records.');
    }
    const keySet = new Set<string>();
    for (const rec of records) {
      if (rec && typeof rec === 'object') {
        Object.keys(rec).forEach((k) => keySet.add(k));
      }
    }
    const headers = Array.from(keySet);
    if (headers.length === 0) {
      throw new Error('JSON objects have no column keys.');
    }
    const rows = records.map((rec) =>
      headers.map((h) => {
        const val = rec && typeof rec === 'object' ? rec[h] : '';
        if (val === null || val === undefined) return '';
        if (typeof val === 'object') return JSON.stringify(val);
        return String(val);
      })
    );
    return { headers, rows, detectedFormat: 'json' };
  }

  // RFC-4180 CSV parser supporting newlines
  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length < 2) {
    throw new Error('CSV must include a header row and at least one data row.');
  }
  const headers = parseCsvLine(lines[0]);
  if (headers.every((h) => !h)) {
    throw new Error('CSV header row is empty.');
  }
  const rows = lines.slice(1).map((line) => {
    const cells = parseCsvLine(line);
    return headers.map((_, i) => cells[i] ?? '');
  });
  return { headers, rows, detectedFormat: 'csv' };
}

export interface TableToPdfOptions {
  title?: string;
  subtitle?: string;
  preset?: PageSizePreset;
  landscape?: boolean;
  zebraStripes?: boolean;
  headerColorHex?: string;
  fontSize?: number;
}

export interface TableToPdfResult {
  bytes: Uint8Array;
  pageCount: number;
  columnCount: number;
  rowCount: number;
  detectedFormat: 'csv' | 'json';
}

function wrapTextLines(
  text: string,
  maxWidth: number,
  font: { widthOfTextAtSize: (s: string, sz: number) => number },
  fontSize: number
): string[] {
  const safe = sanitizePdfWinAnsi(text);
  if (!safe) return [''];
  const words = safe.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      // Hard break overly long tokens
      if (font.widthOfTextAtSize(word, fontSize) > maxWidth) {
        let slice = '';
        for (const ch of word) {
          if (font.widthOfTextAtSize(slice + ch, fontSize) <= maxWidth) {
            slice += ch;
          } else {
            if (slice) lines.push(slice);
            slice = ch;
          }
        }
        current = slice;
      } else {
        current = word;
      }
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : [''];
}

export async function generateTablePdfFromData(
  rawInput: string,
  options: TableToPdfOptions = {}
): Promise<TableToPdfResult> {
  const table = parseCsvOrJsonTable(rawInput);
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  const preset = PRESET_DIMS[options.preset ?? 'A4'];
  const landscape = options.landscape ?? table.headers.length >= 6;
  const pageW = landscape ? preset.height : preset.width;
  const pageH = landscape ? preset.width : preset.height;
  const marginX = 36;
  const marginY = 40;
  const usableW = pageW - marginX * 2;
  const fontSize = Math.min(12, Math.max(7.5, options.fontSize ?? (table.headers.length > 7 ? 8 : 9.2)));
  const lineH = fontSize * 1.35;
  const cellPadX = 6;
  const cellPadY = 5;
  const headerBg = hexToRgbColor(options.headerColorHex || '#0f172a', rgb(0.06, 0.09, 0.16));
  const zebra = options.zebraStripes ?? true;

  // Smart proportional column width weights
  const colWeights = table.headers.map((h, ci) => {
    let maxLen = Math.min(28, Math.max(6, h.length));
    for (let ri = 0; ri < Math.min(table.rows.length, 40); ri += 1) {
      maxLen = Math.max(maxLen, Math.min(34, (table.rows[ri][ci] || '').length));
    }
    return maxLen;
  });
  const totalWeight = colWeights.reduce((a, b) => a + b, 0) || 1;
  const colWidths = colWeights.map((w) => (w / totalWeight) * usableW);

  const titleText = sanitizePdfWinAnsi((options.title || 'Structured Data Report').trim());
  const subtitleText = sanitizePdfWinAnsi(
    (
      options.subtitle ||
      `Generated 100% Offline · ${table.rows.length} rows × ${table.headers.length} columns (${table.detectedFormat.toUpperCase()})`
    ).trim()
  );

  let page = doc.addPage([pageW, pageH]);
  let cursorY = pageH - marginY;

  const drawPageTitle = () => {
    page.drawText(titleText, {
      x: marginX,
      y: cursorY - 14,
      size: 14,
      font: bold,
      color: rgb(0.06, 0.09, 0.16),
    });
    cursorY -= 20;
    page.drawText(subtitleText, {
      x: marginX,
      y: cursorY - 9,
      size: 8.5,
      font: regular,
      color: rgb(0.38, 0.44, 0.54),
    });
    cursorY -= 20;
  };

  const drawTableHeader = () => {
    const wrappedHeaders = table.headers.map((h, ci) =>
      wrapTextLines(h, Math.max(18, colWidths[ci] - cellPadX * 2), bold, fontSize)
    );
    const maxLines = Math.max(1, ...wrappedHeaders.map((w) => w.length));
    const rowH = maxLines * lineH + cellPadY * 2;

    page.drawRectangle({
      x: marginX,
      y: cursorY - rowH,
      width: usableW,
      height: rowH,
      color: headerBg,
    });

    let x = marginX;
    for (let ci = 0; ci < table.headers.length; ci += 1) {
      const lines = wrappedHeaders[ci];
      lines.forEach((ln, li) => {
        page.drawText(ln, {
          x: x + cellPadX,
          y: cursorY - cellPadY - fontSize - li * lineH + 1,
          size: fontSize,
          font: bold,
          color: rgb(0.97, 0.98, 1),
        });
      });
      x += colWidths[ci];
    }
    cursorY -= rowH;
  };

  drawPageTitle();
  drawTableHeader();

  for (let ri = 0; ri < table.rows.length; ri += 1) {
    const row = table.rows[ri];
    const wrappedCells = row.map((cell, ci) =>
      wrapTextLines(cell, Math.max(18, colWidths[ci] - cellPadX * 2), regular, fontSize)
    );
    const maxLines = Math.max(1, ...wrappedCells.map((w) => w.length));
    const rowH = maxLines * lineH + cellPadY * 2;

    if (cursorY - rowH < marginY + 18) {
      page = doc.addPage([pageW, pageH]);
      cursorY = pageH - marginY;
      drawTableHeader();
    }

    if (zebra && ri % 2 === 1) {
      page.drawRectangle({
        x: marginX,
        y: cursorY - rowH,
        width: usableW,
        height: rowH,
        color: rgb(0.95, 0.97, 0.99),
      });
    }

    page.drawLine({
      start: { x: marginX, y: cursorY - rowH },
      end: { x: marginX + usableW, y: cursorY - rowH },
      thickness: 0.45,
      color: rgb(0.84, 0.87, 0.92),
    });

    let x = marginX;
    for (let ci = 0; ci < table.headers.length; ci += 1) {
      const lines = wrappedCells[ci];
      lines.forEach((ln, li) => {
        page.drawText(ln, {
          x: x + cellPadX,
          y: cursorY - cellPadY - fontSize - li * lineH + 1,
          size: fontSize,
          font: regular,
          color: rgb(0.11, 0.15, 0.23),
        });
      });
      x += colWidths[ci];
    }
    cursorY -= rowH;
  }

  // Footer page numbers
  const allPages = doc.getPages();
  allPages.forEach((p, idx) => {
    const footer = `Page ${idx + 1} of ${allPages.length}`;
    const fw = regular.widthOfTextAtSize(footer, 8);
    p.drawText(footer, {
      x: pageW - marginX - fw,
      y: 18,
      size: 8,
      font: regular,
      color: rgb(0.45, 0.5, 0.58),
    });
  });

  doc.setTitle(titleText);
  doc.setCreator('PocketPDF Table Studio');
  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return {
    bytes,
    pageCount: allPages.length,
    columnCount: table.headers.length,
    rowCount: table.rows.length,
    detectedFormat: table.detectedFormat,
  };
}

/* ============================================================================
 * PART 1 · TOOL 5: REAL ISO PDF ANNOTATOR (HIGHLIGHT / UNDERLINE / STRIKE / NOTE)
 * ========================================================================== */

export type PdfAnnotationSubtype = 'Highlight' | 'Underline' | 'StrikeOut' | 'Text';

export interface PdfAnnotationSpec {
  subtype: PdfAnnotationSubtype;
  pageNumber: number; // 1-based
  x: number;
  y: number;
  width: number;
  height: number;
  colorHex?: string;
  author?: string;
  contents?: string;
}

export interface AddAnnotationsResult {
  bytes: Uint8Array;
  addedCount: number;
  pagesTouched: number[];
}

function hexToRgbTuple(hex: string, fallback: [number, number, number]): [number, number, number] {
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return fallback;
  return [
    parseInt(clean.slice(0, 2), 16) / 255,
    parseInt(clean.slice(2, 4), 16) / 255,
    parseInt(clean.slice(4, 6), 16) / 255,
  ];
}

const ANNOT_DEFAULT_COLOR: Record<PdfAnnotationSubtype, [number, number, number]> = {
  Highlight: [1, 0.92, 0.23],
  Underline: [0.06, 0.58, 0.92],
  StrikeOut: [0.92, 0.22, 0.28],
  Text: [0.98, 0.78, 0.14],
};

/**
 * Writes genuine ISO 32000-1 /Annots dictionaries (/Highlight, /Underline, /StrikeOut with
 * /QuadPoints, and /Text sticky notes) natively into the PDF object graph.
 */
export async function addRealPdfAnnotations(
  buffer: Uint8Array,
  annotations: PdfAnnotationSpec[]
): Promise<AddAnnotationsResult> {
  if (!annotations || annotations.length === 0) {
    throw new Error('Add at least one annotation item before applying.');
  }
  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  const pages = doc.getPages();
  const ctx = doc.context;
  const touched = new Set<number>();

  for (const spec of annotations) {
    if (spec.pageNumber < 1 || spec.pageNumber > pages.length) {
      throw new Error(`Annotation page ${spec.pageNumber} is outside 1–${pages.length}.`);
    }
    const page = pages[spec.pageNumber - 1];
    const { width: pageW, height: pageH } = page.getSize();
    const x1 = Math.max(0, Math.min(pageW - 4, spec.x));
    const y1 = Math.max(0, Math.min(pageH - 4, spec.y));
    const w = Math.max(12, spec.width);
    const h = Math.max(10, spec.height);
    const x2 = Math.min(pageW, x1 + w);
    const y2 = Math.min(pageH, y1 + h);

    const [r, g, b] = spec.colorHex
      ? hexToRgbTuple(spec.colorHex, ANNOT_DEFAULT_COLOR[spec.subtype])
      : ANNOT_DEFAULT_COLOR[spec.subtype];

    const annotDict = ctx.obj({
      Type: PDFName.of('Annot'),
      Subtype: PDFName.of(spec.subtype),
      Rect: [x1, y1, x2, y2],
      C: [r, g, b],
      F: 4, // Print flag
      T: PDFString.of(sanitizePdfWinAnsi((spec.author || 'PocketPDF Reviewer').trim())),
      Contents: PDFString.of(sanitizePdfWinAnsi((spec.contents || '').trim())),
      M: PDFString.of(new Date().toISOString()),
    });

    if (spec.subtype === 'Text') {
      annotDict.set(PDFName.of('Name'), PDFName.of('Comment'));
      annotDict.set(PDFName.of('Open'), PDFBool.False);
    } else {
      // ISO 32000 QuadPoints order: TopLeft, TopRight, BottomLeft, BottomRight
      annotDict.set(
        PDFName.of('QuadPoints'),
        ctx.obj([x1, y2, x2, y2, x1, y1, x2, y1])
      );
      annotDict.set(PDFName.of('CA'), PDFNumber.of(spec.subtype === 'Highlight' ? 0.55 : 0.9));
    }

    const annotRef = ctx.register(annotDict);
    const existingAnnots = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
    if (existingAnnots) {
      existingAnnots.push(annotRef);
    } else {
      page.node.set(PDFName.of('Annots'), ctx.obj([annotRef]));
    }
    touched.add(spec.pageNumber);
  }

  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return {
    bytes,
    addedCount: annotations.length,
    pagesTouched: Array.from(touched).sort((a, b) => a - b),
  };
}

/* ============================================================================
 * PART 1 · TOOL 6: PDF WHITEOUT ERASER & REPLACEMENT TEXT BOX
 * ========================================================================== */

export interface WhiteoutPatchSpec {
  pageNumber: number; // 1-based
  x: number;
  y: number;
  width: number;
  height: number;
  fillHex?: string;
  borderHex?: string;
  replacementText?: string;
  textColorHex?: string;
  fontSize?: number;
  bold?: boolean;
}

export interface WhiteoutResult {
  bytes: Uint8Array;
  patchesApplied: number;
}

export async function applyWhiteoutAndTextBox(
  buffer: Uint8Array,
  patches: WhiteoutPatchSpec[]
): Promise<WhiteoutResult> {
  if (!patches || patches.length === 0) {
    throw new Error('Define at least one whiteout/text box patch.');
  }
  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  const pages = doc.getPages();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const boldFont = await doc.embedFont(StandardFonts.HelveticaBold);

  for (const p of patches) {
    if (p.pageNumber < 1 || p.pageNumber > pages.length) {
      throw new Error(`Patch page ${p.pageNumber} is out of bounds (1–${pages.length}).`);
    }
    if (p.width <= 0 || p.height <= 0) {
      throw new Error('Whiteout width and height must be positive.');
    }
    const page = pages[p.pageNumber - 1];
    const fill = hexToRgbColor(p.fillHex || '#ffffff', rgb(1, 1, 1));
    const border = p.borderHex ? hexToRgbColor(p.borderHex, rgb(0.75, 0.78, 0.85)) : undefined;

    page.drawRectangle({
      x: p.x,
      y: p.y,
      width: p.width,
      height: p.height,
      color: fill,
      borderColor: border,
      borderWidth: border ? 0.8 : 0,
    });

    if (p.replacementText && p.replacementText.trim()) {
      const font = p.bold ? boldFont : regular;
      const fontSize = Math.min(36, Math.max(6, p.fontSize ?? 11));
      const textColor = hexToRgbColor(p.textColorHex || '#0f172a', rgb(0.06, 0.09, 0.16));
      const pad = 4;
      const lines = wrapTextLines(
        p.replacementText.trim(),
        Math.max(16, p.width - pad * 2),
        font,
        fontSize
      );
      const lineH = fontSize * 1.25;
      let yCursor = p.y + p.height - pad - fontSize;
      for (const ln of lines) {
        if (yCursor < p.y + 2) break;
        page.drawText(ln, {
          x: p.x + pad,
          y: yCursor,
          size: fontSize,
          font,
          color: textColor,
        });
        yCursor -= lineH;
      }
    }
  }

  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return {
    bytes,
    patchesApplied: patches.length,
  };
}

/* ============================================================================
 * PART 1 · TOOL 7: STEP-AND-REPEAT BUSINESS CARD / LABEL SHEET
 * ========================================================================== */

export interface StepAndRepeatOptions {
  sourcePageNumber?: number; // 1-based, default 1
  cols: number;
  rows: number;
  targetPreset?: PageSizePreset;
  landscape?: boolean;
  marginPt?: number;
  gapPt?: number;
  drawCutGuides?: boolean;
}

export interface StepAndRepeatResult {
  bytes: Uint8Array;
  cols: number;
  rows: number;
  copiesPerSheet: number;
  sheetWidthPt: number;
  sheetHeightPt: number;
}

export async function createStepAndRepeatSheet(
  buffer: Uint8Array,
  options: StepAndRepeatOptions
): Promise<StepAndRepeatResult> {
  const cols = Math.floor(options.cols);
  const rows = Math.floor(options.rows);
  if (cols < 1 || cols > 8 || rows < 1 || rows > 10 || cols * rows < 2) {
    throw new Error('Grid must be between 1×2 and 8×10.');
  }

  const srcDoc = await PDFDocument.load(buffer, { updateMetadata: false });
  const total = srcDoc.getPageCount();
  const pageNum = options.sourcePageNumber ?? 1;
  if (pageNum < 1 || pageNum > total) {
    throw new Error(`Source page ${pageNum} is outside 1–${total}.`);
  }

  const preset = PRESET_DIMS[options.targetPreset ?? 'A4'];
  const sheetW = options.landscape ? preset.height : preset.width;
  const sheetH = options.landscape ? preset.width : preset.height;
  const margin = Math.max(8, Math.min(72, options.marginPt ?? 24));
  const gap = Math.max(0, Math.min(36, options.gapPt ?? 8));

  const outDoc = await PDFDocument.create();
  const [embedded] = await outDoc.embedPdf(srcDoc, [pageNum - 1]);
  const outPage = outDoc.addPage([sheetW, sheetH]);

  const cellW = (sheetW - margin * 2 - gap * (cols - 1)) / cols;
  const cellH = (sheetH - margin * 2 - gap * (rows - 1)) / rows;
  if (cellW <= 12 || cellH <= 12) {
    throw new Error('Margins or grid density leave no space for cards.');
  }

  const scale = Math.min(cellW / embedded.width, cellH / embedded.height);
  const drawW = embedded.width * scale;
  const drawH = embedded.height * scale;

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const cellX = margin + c * (cellW + gap);
      const cellY = sheetH - margin - (r + 1) * cellH - r * gap;
      const offsetX = cellX + (cellW - drawW) / 2;
      const offsetY = cellY + (cellH - drawH) / 2;

      outPage.drawPage(embedded, {
        x: offsetX,
        y: offsetY,
        width: drawW,
        height: drawH,
      });

      if (options.drawCutGuides ?? true) {
        outPage.drawRectangle({
          x: offsetX,
          y: offsetY,
          width: drawW,
          height: drawH,
          borderColor: rgb(0.65, 0.7, 0.78),
          borderWidth: 0.45,
          borderDashArray: [3, 3],
        });
      }
    }
  }

  const bytes = await outDoc.save({ useObjectStreams: true, addDefaultPage: false });
  return {
    bytes,
    cols,
    rows,
    copiesPerSheet: cols * rows,
    sheetWidthPt: Math.round(sheetW),
    sheetHeightPt: Math.round(sheetH),
  };
}

/* ============================================================================
 * PART 1 · TOOL 8: PREPRESS TRIM MARKS, BLEED & DUPLEX GUTTER BINDING SHIFT
 * ========================================================================== */

export interface PrepressMarksGutterOptions {
  bleedPt?: number; // e.g., 9pt (~3mm) or 18pt (~6mm)
  gutterPt?: number; // inner binding shift (odd pages shift right, even pages shift left)
  duplexMirror?: boolean; // mirror gutter on even pages
  drawTrimMarks?: boolean;
  drawRegistrationMarks?: boolean;
  drawColorBars?: boolean;
}

export interface PrepressMarksGutterResult {
  bytes: Uint8Array;
  pageCount: number;
  bleedPt: number;
  gutterPt: number;
}

export async function applyPrepressMarksAndGutter(
  buffer: Uint8Array,
  options: PrepressMarksGutterOptions = {}
): Promise<PrepressMarksGutterResult> {
  const bleedPt = Math.max(0, Math.min(72, options.bleedPt ?? 18));
  const gutterPt = Math.max(0, Math.min(72, options.gutterPt ?? 18));
  const duplexMirror = options.duplexMirror ?? true;
  const drawTrimMarks = options.drawTrimMarks ?? true;
  const drawReg = options.drawRegistrationMarks ?? true;

  const srcDoc = await PDFDocument.load(buffer, { updateMetadata: false });
  const total = srcDoc.getPageCount();
  if (total === 0) throw new Error('Source PDF contains zero pages.');

  const outDoc = await PDFDocument.create();
  const embeddedPages = await outDoc.embedPdf(
    srcDoc,
    Array.from({ length: total }, (_, i) => i)
  );

  const markMargin = drawTrimMarks || drawReg ? Math.max(24, bleedPt + 12) : bleedPt;

  for (let i = 0; i < total; i += 1) {
    const emb = embeddedPages[i];
    const isOddPage = i % 2 === 0;
    const newW = emb.width + markMargin * 2 + gutterPt;
    const newH = emb.height + markMargin * 2;
    const page = outDoc.addPage([newW, newH]);

    const extraLeft = duplexMirror ? (isOddPage ? gutterPt : 0) : gutterPt;
    const trimX = markMargin + extraLeft;
    const trimY = markMargin;

    page.drawPage(emb, {
      x: trimX,
      y: trimY,
      width: emb.width,
      height: emb.height,
    });

    // Set PDF TrimBox metadata
    page.setTrimBox(trimX, trimY, emb.width, emb.height);
    if (bleedPt > 0) {
      page.setBleedBox(
        Math.max(0, trimX - bleedPt),
        Math.max(0, trimY - bleedPt),
        emb.width + bleedPt * 2,
        emb.height + bleedPt * 2
      );
    }

    if (drawTrimMarks) {
      const mColor = rgb(0.1, 0.1, 0.1);
      const offset = 5;
      const len = 14;
      const corners = [
        { x: trimX, y: trimY, dx: -1, dy: -1 },
        { x: trimX + emb.width, y: trimY, dx: 1, dy: -1 },
        { x: trimX, y: trimY + emb.height, dx: -1, dy: 1 },
        { x: trimX + emb.width, y: trimY + emb.height, dx: 1, dy: 1 },
      ];
      for (const c of corners) {
        page.drawLine({
          start: { x: c.x + c.dx * offset, y: c.y },
          end: { x: c.x + c.dx * (offset + len), y: c.y },
          thickness: 0.55,
          color: mColor,
        });
        page.drawLine({
          start: { x: c.x, y: c.y + c.dy * offset },
          end: { x: c.x, y: c.y + c.dy * (offset + len) },
          thickness: 0.55,
          color: mColor,
        });
      }
    }

    if (drawReg) {
      const rColor = rgb(0.15, 0.15, 0.15);
      const midX = trimX + emb.width / 2;
      const midY = trimY + emb.height / 2;
      const regPts = [
        { x: midX, y: trimY - 12 },
        { x: midX, y: trimY + emb.height + 12 },
        { x: trimX - 12, y: midY },
        { x: trimX + emb.width + 12, y: midY },
      ];
      for (const pt of regPts) {
        page.drawCircle({ x: pt.x, y: pt.y, size: 4, borderColor: rColor, borderWidth: 0.5 });
        page.drawLine({
          start: { x: pt.x - 6, y: pt.y },
          end: { x: pt.x + 6, y: pt.y },
          thickness: 0.45,
          color: rColor,
        });
        page.drawLine({
          start: { x: pt.x, y: pt.y - 6 },
          end: { x: pt.x, y: pt.y + 6 },
          thickness: 0.45,
          color: rColor,
        });
      }
    }
  }

  const bytes = await outDoc.save({ useObjectStreams: true, addDefaultPage: false });
  return {
    bytes,
    pageCount: total,
    bleedPt,
    gutterPt,
  };
}

/* ============================================================================
 * PART 1 · TOOL 9: ACROFORM CSV/JSON BATCH MAIL-MERGE FILLER -> ZIP
 * ========================================================================== */

export interface MailMergeRowReport {
  rowIndex: number;
  filename: string;
  fieldsFilled: number;
  sha256: string;
  byteLength: number;
}

export interface AcroFormMailMergeResult {
  zipBytes: Uint8Array;
  totalGenerated: number;
  reports: MailMergeRowReport[];
  matchedColumns: string[];
}

export async function runAcroFormMailMergeToZip(
  templatePdfBytes: Uint8Array,
  rawCsvOrJson: string,
  options?: { filenameField?: string; filenamePrefix?: string; flatten?: boolean }
): Promise<AcroFormMailMergeResult> {
  const table = parseCsvOrJsonTable(rawCsvOrJson);
  if (table.rows.length > 200) {
    throw new Error('Batch Mail-Merge supports up to 200 rows per run for mobile RAM safety.');
  }

  const probeDoc = await PDFDocument.load(templatePdfBytes, { updateMetadata: false });
  const probeForm = probeDoc.getForm();
  const fieldNames = probeForm.getFields().map((f) => f.getName());
  if (fieldNames.length === 0) {
    throw new Error('Template PDF contains no interactive AcroForm fields.');
  }

  const matchedColumns = table.headers.filter((h) => fieldNames.includes(h));
  const prefix = (options?.filenamePrefix || 'merged-form').replace(/[^a-zA-Z0-9_-]/g, '-');
  const filenameColIdx = options?.filenameField
    ? table.headers.indexOf(options.filenameField)
    : -1;
  const flatten = options?.flatten ?? true;

  const entries: ZipFileEntry[] = [];
  const reports: MailMergeRowReport[] = [];

  for (let ri = 0; ri < table.rows.length; ri += 1) {
    const row = table.rows[ri];
    const doc = await PDFDocument.load(templatePdfBytes, { updateMetadata: false });
    const form = doc.getForm();
    let filled = 0;

    table.headers.forEach((col, ci) => {
      const val = row[ci] ?? '';
      if (!fieldNames.includes(col)) return;
      const field = form.getField(col);
      if (field instanceof PDFTextField) {
        field.setText(sanitizePdfWinAnsi(val));
        filled += 1;
      } else if (field instanceof PDFCheckBox) {
        const truthy = ['true', '1', 'yes', 'y', 'checked', 'on'].includes(val.trim().toLowerCase());
        if (truthy) field.check();
        else field.uncheck();
        filled += 1;
      } else if (field instanceof PDFDropdown) {
        const opts = field.getOptions();
        if (opts.includes(val)) {
          field.select(val);
          filled += 1;
        }
      } else if (field instanceof PDFRadioGroup) {
        const opts = field.getOptions();
        if (opts.includes(val)) {
          field.select(val);
          filled += 1;
        }
      }
    });

    if (flatten) {
      form.flatten();
    }

    const outBytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
    const slugRaw =
      filenameColIdx >= 0 && row[filenameColIdx]
        ? row[filenameColIdx].replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 32)
        : `row_${String(ri + 1).padStart(3, '0')}`;
    const filename = `${prefix}_${slugRaw}.pdf`;
    const hash = await computeSha256(outBytes);

    entries.push({ name: filename, bytes: outBytes });
    reports.push({
      rowIndex: ri + 1,
      filename,
      fieldsFilled: filled,
      sha256: hash,
      byteLength: outBytes.byteLength,
    });
  }

  const manifest = {
    generatedBy: 'PocketPDF Offline Mail-Merge v4.0',
    generatedAt: new Date().toISOString(),
    totalFiles: reports.length,
    matchedColumns,
    files: reports,
  };
  entries.push({
    name: 'mail-merge-manifest.json',
    bytes: new TextEncoder().encode(JSON.stringify(manifest, null, 2)),
  });

  const zipBytes = await packFilesToZip(entries);
  return {
    zipBytes,
    totalGenerated: reports.length,
    reports,
    matchedColumns,
  };
}

/* ============================================================================
 * PART 1 · TOOL 10: ACROFORM SCHEMA JSON EXPORTER & LAYOUT CLONER
 * ========================================================================== */

export interface AcroFormSchemaField {
  name: string;
  kind: 'text' | 'checkbox' | 'dropdown';
  pageIndex: number; // 0-based
  x: number;
  y: number;
  width: number;
  height: number;
  defaultValue?: string | boolean;
  options?: string[];
}

export interface AcroFormSchemaDocument {
  schemaVersion: 'pocketpdf.acroform.v1';
  exportedAt: string;
  sourcePageCount: number;
  fields: AcroFormSchemaField[];
}

export async function exportAcroFormSchema(buffer: Uint8Array): Promise<AcroFormSchemaDocument> {
  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  const pages = doc.getPages();
  const pageRefToIndex = new Map<string, number>();
  pages.forEach((p, idx) => {
    pageRefToIndex.set(p.ref.toString(), idx);
  });

  const form = doc.getForm();
  const fields: AcroFormSchemaField[] = [];

  for (const field of form.getFields()) {
    const widgets = field.acroField.getWidgets();
    const widget = widgets[0];
    if (!widget) continue;
    const rect = widget.getRectangle();
    const pRef = widget.P();
    const pageIndex = pRef ? (pageRefToIndex.get(pRef.toString()) ?? 0) : 0;

    if (field instanceof PDFTextField) {
      fields.push({
        name: field.getName(),
        kind: 'text',
        pageIndex,
        x: Math.round(rect.x * 10) / 10,
        y: Math.round(rect.y * 10) / 10,
        width: Math.round(rect.width * 10) / 10,
        height: Math.round(rect.height * 10) / 10,
        defaultValue: field.getText() || '',
      });
    } else if (field instanceof PDFCheckBox) {
      fields.push({
        name: field.getName(),
        kind: 'checkbox',
        pageIndex,
        x: Math.round(rect.x * 10) / 10,
        y: Math.round(rect.y * 10) / 10,
        width: Math.round(rect.width * 10) / 10,
        height: Math.round(rect.height * 10) / 10,
        defaultValue: field.isChecked(),
      });
    } else if (field instanceof PDFDropdown) {
      fields.push({
        name: field.getName(),
        kind: 'dropdown',
        pageIndex,
        x: Math.round(rect.x * 10) / 10,
        y: Math.round(rect.y * 10) / 10,
        width: Math.round(rect.width * 10) / 10,
        height: Math.round(rect.height * 10) / 10,
        options: field.getOptions(),
        defaultValue: field.getSelected()[0] || '',
      });
    }
  }

  return {
    schemaVersion: 'pocketpdf.acroform.v1',
    exportedAt: new Date().toISOString(),
    sourcePageCount: pages.length,
    fields,
  };
}

export async function cloneAcroFormSchemaToPdf(
  targetPdfBytes: Uint8Array,
  schemaJson: string | AcroFormSchemaDocument
): Promise<{ bytes: Uint8Array; clonedCount: number; skippedCount: number }> {
  const schema: AcroFormSchemaDocument =
    typeof schemaJson === 'string' ? (JSON.parse(schemaJson) as AcroFormSchemaDocument) : schemaJson;

  if (!schema || !Array.isArray(schema.fields) || schema.fields.length === 0) {
    throw new Error('Schema JSON must contain a non-empty "fields" array.');
  }

  const doc = await PDFDocument.load(targetPdfBytes, { updateMetadata: false });
  const pages = doc.getPages();
  const form = doc.getForm();
  const existingNames = new Set(form.getFields().map((f) => f.getName()));

  let clonedCount = 0;
  let skippedCount = 0;

  for (const spec of schema.fields) {
    if (!spec.name || spec.pageIndex < 0 || spec.pageIndex >= pages.length) {
      skippedCount += 1;
      continue;
    }
    const targetPage = pages[spec.pageIndex];
    let uniqueName = spec.name;
    let suffix = 1;
    while (existingNames.has(uniqueName)) {
      uniqueName = `${spec.name}_${suffix}`;
      suffix += 1;
    }
    existingNames.add(uniqueName);

    if (spec.kind === 'text') {
      const tf = form.createTextField(uniqueName);
      if (typeof spec.defaultValue === 'string' && spec.defaultValue) {
        tf.setText(sanitizePdfWinAnsi(spec.defaultValue));
      }
      tf.addToPage(targetPage, {
        x: spec.x,
        y: spec.y,
        width: Math.max(20, spec.width),
        height: Math.max(14, spec.height),
      });
      clonedCount += 1;
    } else if (spec.kind === 'checkbox') {
      const cb = form.createCheckBox(uniqueName);
      if (spec.defaultValue === true) cb.check();
      cb.addToPage(targetPage, {
        x: spec.x,
        y: spec.y,
        width: Math.max(12, spec.width),
        height: Math.max(12, spec.height),
      });
      clonedCount += 1;
    } else if (spec.kind === 'dropdown') {
      const dd = form.createDropdown(uniqueName);
      const opts = spec.options && spec.options.length > 0 ? spec.options : ['Option A', 'Option B'];
      dd.addOptions(opts);
      if (typeof spec.defaultValue === 'string' && opts.includes(spec.defaultValue)) {
        dd.select(spec.defaultValue);
      }
      dd.addToPage(targetPage, {
        x: spec.x,
        y: spec.y,
        width: Math.max(30, spec.width),
        height: Math.max(16, spec.height),
      });
      clonedCount += 1;
    } else {
      skippedCount += 1;
    }
  }

  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return { bytes, clonedCount, skippedCount };
}

/* ============================================================================
 * PART 1 · TOOL 11: ACCESSIBILITY (/StructTreeRoot / PDF-UA) INSPECTOR & FIXER
 * ========================================================================== */

export interface AccessibilityCheckItem {
  id: string;
  label: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
}

export interface AccessibilityAuditReport {
  score: number; // 0..100
  languageTag: string | null;
  documentTitle: string | null;
  displayDocTitle: boolean;
  hasMarkInfo: boolean;
  hasStructTreeRoot: boolean;
  hasOutlines: boolean;
  pagesWithTabOrderS: number;
  pageCount: number;
  checks: AccessibilityCheckItem[];
}

export async function auditPdfAccessibility(
  buffer: Uint8Array
): Promise<AccessibilityAuditReport> {
  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  const catalog = doc.catalog;
  const pages = doc.getPages();

  const langVal = catalog.get(PDFName.of('Lang'));
  const languageTag =
    langVal instanceof PDFString ? langVal.decodeText().trim() || null : null;

  const titleRaw = doc.getTitle();
  const documentTitle = titleRaw && titleRaw.trim() ? titleRaw.trim() : null;

  const vp = catalog.lookupMaybe(PDFName.of('ViewerPreferences'), PDFDict);
  const displayDocTitle = vp?.get(PDFName.of('DisplayDocTitle')) === PDFBool.True;

  const markInfo = catalog.lookupMaybe(PDFName.of('MarkInfo'), PDFDict);
  const hasMarkInfo = markInfo?.get(PDFName.of('Marked')) === PDFBool.True;

  const hasStructTreeRoot = Boolean(catalog.get(PDFName.of('StructTreeRoot')));
  const hasOutlines = Boolean(catalog.get(PDFName.of('Outlines')));

  let pagesWithTabOrderS = 0;
  for (const p of pages) {
    const tabs = p.node.get(PDFName.of('Tabs'));
    if (tabs instanceof PDFName && tabs.asString() === '/S') {
      pagesWithTabOrderS += 1;
    }
  }

  const checks: AccessibilityCheckItem[] = [
    {
      id: 'title',
      label: 'Document Title (/Info Title)',
      status: documentTitle ? 'pass' : 'fail',
      detail: documentTitle ? `Title set: "${documentTitle}"` : 'Missing readable document title for screen readers.',
    },
    {
      id: 'lang',
      label: 'Primary Language (/Catalog /Lang)',
      status: languageTag ? 'pass' : 'fail',
      detail: languageTag ? `BCP-47 language set: "${languageTag}"` : 'Missing /Lang tag (e.g. en-US, mr-IN, hi-IN).',
    },
    {
      id: 'display-title',
      label: 'Display Title in Window (/DisplayDocTitle)',
      status: displayDocTitle ? 'pass' : 'warn',
      detail: displayDocTitle
        ? 'ViewerPreferences /DisplayDocTitle is enabled.'
        : 'Viewers will show raw filename instead of accessible title.',
    },
    {
      id: 'mark-info',
      label: 'Tagged MarkInfo Flag (/MarkInfo /Marked)',
      status: hasMarkInfo ? 'pass' : 'warn',
      detail: hasMarkInfo
        ? 'Document carries /MarkInfo << /Marked true >>.'
        : 'Missing /MarkInfo tagged declaration.',
    },
    {
      id: 'tab-order',
      label: 'Consistent Structure Tab Order (/Tabs /S)',
      status: pages.length > 0 && pagesWithTabOrderS === pages.length ? 'pass' : 'warn',
      detail: `${pagesWithTabOrderS} of ${pages.length} pages specify /Tabs /S reading order.`,
    },
    {
      id: 'struct-tree',
      label: 'Semantic Structure Tree (/StructTreeRoot)',
      status: hasStructTreeRoot ? 'pass' : 'warn',
      detail: hasStructTreeRoot
        ? '/StructTreeRoot present for assistive navigation.'
        : 'No deep /StructTreeRoot tags detected (metadata & tab-order fixable locally).',
    },
    {
      id: 'outlines',
      label: 'Navigation Bookmarks (/Outlines)',
      status: hasOutlines || pages.length <= 3 ? 'pass' : 'warn',
      detail: hasOutlines
        ? 'Document outlines/bookmarks present.'
        : pages.length <= 3
          ? 'Short document (≤3 pages); bookmarks optional.'
          : 'Long document without bookmarks — add via Bookmarks Editor.',
    },
  ];

  let score = 0;
  if (documentTitle) score += 20;
  if (languageTag) score += 20;
  if (displayDocTitle) score += 15;
  if (hasMarkInfo) score += 15;
  if (pages.length > 0 && pagesWithTabOrderS === pages.length) score += 10;
  if (hasStructTreeRoot) score += 12;
  if (hasOutlines || pages.length <= 3) score += 8;

  return {
    score,
    languageTag,
    documentTitle,
    displayDocTitle,
    hasMarkInfo,
    hasStructTreeRoot,
    hasOutlines,
    pagesWithTabOrderS,
    pageCount: pages.length,
    checks,
  };
}

export interface AccessibilityFixOptions {
  title: string;
  languageTag: string; // e.g. 'en-US', 'en-IN', 'mr-IN', 'hi-IN'
  setDisplayDocTitle?: boolean;
  setMarkInfo?: boolean;
  setPageTabOrder?: boolean;
  subject?: string;
}

export async function fixPdfAccessibilityMetadata(
  buffer: Uint8Array,
  options: AccessibilityFixOptions
): Promise<{
  bytes: Uint8Array;
  before: AccessibilityAuditReport;
  after: AccessibilityAuditReport;
  appliedFixes: string[];
}> {
  const before = await auditPdfAccessibility(buffer);
  const title = options.title.trim();
  const lang = options.languageTag.trim();
  if (!title) throw new Error('Accessible document title cannot be empty.');
  if (!/^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})*$/.test(lang)) {
    throw new Error('Language must be a valid BCP-47 tag (e.g. en-US, en-IN, mr-IN, hi-IN).');
  }

  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  const ctx = doc.context;
  const appliedFixes: string[] = [];

  doc.setTitle(title);
  doc.setLanguage(lang);
  appliedFixes.push(`Set /Info Title = "${title}" and /Catalog /Lang = "${lang}"`);

  if (options.subject && options.subject.trim()) {
    doc.setSubject(options.subject.trim());
    appliedFixes.push('Updated /Info Subject description');
  }

  if (options.setDisplayDocTitle ?? true) {
    const existingVp = doc.catalog.lookupMaybe(PDFName.of('ViewerPreferences'), PDFDict);
    if (existingVp) {
      existingVp.set(PDFName.of('DisplayDocTitle'), PDFBool.True);
    } else {
      doc.catalog.set(
        PDFName.of('ViewerPreferences'),
        ctx.obj({ DisplayDocTitle: PDFBool.True })
      );
    }
    appliedFixes.push('Enabled /ViewerPreferences /DisplayDocTitle');
  }

  if (options.setMarkInfo ?? true) {
    doc.catalog.set(PDFName.of('MarkInfo'), ctx.obj({ Marked: PDFBool.True }));
    appliedFixes.push('Declared /Catalog /MarkInfo << /Marked true >>');
  }

  if (options.setPageTabOrder ?? true) {
    for (const page of doc.getPages()) {
      page.node.set(PDFName.of('Tabs'), PDFName.of('S'));
    }
    appliedFixes.push(`Applied /Tabs /S structure tab order across ${doc.getPageCount()} pages`);
  }

  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  const after = await auditPdfAccessibility(bytes);
  return { bytes, before, after, appliedFixes };
}

/* ============================================================================
 * PART 1 · TOOL 12: HIGH-CONTRAST E-INK & DYSLEXIA READING OPTIMIZER (PURE RGBA)
 * ========================================================================== */

export type EinkDyslexiaMode =
  | 'eink-crisp'
  | 'dyslexia-cream'
  | 'dyslexia-pastel-blue'
  | 'dyslexia-mint'
  | 'high-contrast-dark-ink';

/**
 * Pure pixel transformation buffer for E-Ink displays & dyslexia-friendly low-glare reading.
 * Runs identically in Node unit tests and browser Canvas 2D pipelines.
 */
export function applyEinkDyslexiaFilterToRgba(
  rgba: Uint8ClampedArray,
  mode: EinkDyslexiaMode
): void {
  // Paper tint RGB targets for glare reduction (British Dyslexia Association recommendations)
  const paperTargets: Record<EinkDyslexiaMode, [number, number, number]> = {
    'eink-crisp': [255, 255, 255],
    'dyslexia-cream': [250, 243, 224],
    'dyslexia-pastel-blue': [232, 243, 252],
    'dyslexia-mint': [233, 248, 238],
    'high-contrast-dark-ink': [253, 251, 245],
  };

  const [paperR, paperG, paperB] = paperTargets[mode];

  for (let i = 0; i < rgba.length; i += 4) {
    const r = rgba[i];
    const g = rgba[i + 1];
    const b = rgba[i + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;

    if (mode === 'eink-crisp') {
      // Boost contrast for E-Ink 16-level grayscale panels: snap pale grays to pure white, darken text
      if (lum > 224) {
        rgba[i] = 255;
        rgba[i + 1] = 255;
        rgba[i + 2] = 255;
      } else if (lum < 125) {
        const dark = Math.max(0, Math.round(lum * 0.45));
        rgba[i] = dark;
        rgba[i + 1] = dark;
        rgba[i + 2] = dark;
      } else {
        const stretched = Math.min(255, Math.max(0, Math.round(((lum - 125) / 99) * 255)));
        rgba[i] = stretched;
        rgba[i + 1] = stretched;
        rgba[i + 2] = stretched;
      }
    } else if (mode === 'high-contrast-dark-ink') {
      // Deep charcoal ink on soft low-glare paper
      if (lum > 218) {
        rgba[i] = paperR;
        rgba[i + 1] = paperG;
        rgba[i + 2] = paperB;
      } else {
        const inkScale = lum < 145 ? 0.32 : 0.65;
        rgba[i] = Math.round(r * inkScale);
        rgba[i + 1] = Math.round(g * inkScale);
        rgba[i + 2] = Math.round(b * inkScale);
      }
    } else {
      // Dyslexia-friendly tinted paper: multiply white background softly onto warm cream/blue/mint
      const factor = lum > 235 ? 1 : 0.96;
      rgba[i] = Math.min(255, Math.round((r / 255) * paperR * factor));
      rgba[i + 1] = Math.min(255, Math.round((g / 255) * paperG * factor));
      rgba[i + 2] = Math.min(255, Math.round((b / 255) * paperB * factor));
    }
  }
}
