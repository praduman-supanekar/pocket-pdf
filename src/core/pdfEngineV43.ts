import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFRef,
  PDFString,
  StandardFonts,
  degrees,
  rgb,
} from 'pdf-lib';
import { computeSha256 } from './privacyProof';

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

const STOPWORDS_V43 = new Set([
  'the','and','for','that','with','this','from','are','was','were','have','has','had','not','but',
  'you','your','all','can','will','one','our','out','use','any','into','more','than','then','also',
  'its','been','being','may','such','which','when','where','what','who','how','their','there','these',
  'those','about','over','under','between','each','other','some','only','very','upon','shall','would',
  'could','should','into','within','without','hereby','thereof','herein',
]);

/* ============================================================================
 * PART 4 · TOOL 37: OFFLINE EXTRACTIVE DOCUMENT SUMMARIZER & BRIEF BUILDER
 * ========================================================================== */

export interface ExtractiveSummaryResult {
  totalSentences: number;
  selectedSentences: Array<{ index: number; score: number; text: string }>;
  keyphrases: string[];
  compressionPercent: number;
  markdown: string;
}

/**
 * Deterministic TF-IDF + position-weighted extractive summarizer (100% offline, zero GPU/cloud).
 */
export function summarizeDocumentExtractive(
  fullText: string,
  maxSentences = 5
): ExtractiveSummaryResult {
  const cleaned = fullText.replace(/\s+/g, ' ').trim();
  if (!cleaned) {
    return {
      totalSentences: 0,
      selectedSentences: [],
      keyphrases: [],
      compressionPercent: 0,
      markdown: '# Executive Summary\n\n_No selectable text found in document._',
    };
  }

  const rawSentences = cleaned
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 20);

  const sentences = rawSentences.length > 0 ? rawSentences : [cleaned];
  const tf = new Map<string, number>();

  const tokenized = sentences.map((s) => {
    const words = (s.toLowerCase().match(/[a-z0-9]{3,}/g) ?? []).filter(
      (w) => !STOPWORDS_V43.has(w) && !/^\d+$/.test(w)
    );
    for (const w of words) tf.set(w, (tf.get(w) ?? 0) + 1);
    return words;
  });

  const maxFreq = Math.max(1, ...tf.values());
  const scored = sentences.map((text, idx) => {
    const words = tokenized[idx];
    const unique = new Set(words);
    let sum = 0;
    for (const w of unique) {
      sum += (tf.get(w) ?? 0) / maxFreq;
    }
    const density = unique.size > 0 ? sum / Math.sqrt(unique.size) : 0;
    const positionBoost = idx === 0 ? 1.25 : idx < 3 ? 1.1 : 1.0;
    const lengthFactor = text.length > 360 ? 0.85 : 1.0;
    return {
      index: idx,
      score: Number((density * positionBoost * lengthFactor).toFixed(3)),
      text,
    };
  });

  const limit = Math.max(1, Math.min(sentences.length, Math.floor(maxSentences)));
  const top = [...scored]
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .sort((a, b) => a.index - b.index);

  const keyphrases = Array.from(tf.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([w]) => w);

  const summaryChars = top.reduce((acc, s) => acc + s.text.length, 0);
  const compressionPercent =
    cleaned.length > 0 ? Number(Math.max(0, 100 - (summaryChars / cleaned.length) * 100).toFixed(1)) : 0;

  const mdLines = [
    '# Executive Summary (Offline Extractive Digest)',
    '',
    `**Key Topics:** ${keyphrases.join(', ') || 'General'}`,
    '',
    '## Key Takeaways',
    ...top.map((s) => `- ${s.text}`),
  ];

  return {
    totalSentences: sentences.length,
    selectedSentences: top,
    keyphrases,
    compressionPercent,
    markdown: mdLines.join('\n'),
  };
}

export async function generateExecutiveSummaryPdf(
  documentTitle: string,
  summary: ExtractiveSummaryResult
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  let page = doc.addPage([595.28, 841.89]);
  page.drawRectangle({ x: 40, y: 760, width: 515.28, height: 48, color: rgb(0.06, 0.1, 0.18) });
  page.drawText('OFFLINE EXECUTIVE SUMMARY BRIEF', {
    x: 52,
    y: 786,
    size: 13,
    font: bold,
    color: rgb(1, 1, 1),
  });
  page.drawText(sanitizeWinAnsi(`Source: ${documentTitle}`).slice(0, 74), {
    x: 52,
    y: 770,
    size: 9,
    font: regular,
    color: rgb(0.75, 0.86, 0.96),
  });

  let y = 730;
  page.drawText(
    sanitizeWinAnsi(`Key Topics: ${summary.keyphrases.join(' · ') || 'N/A'}`).slice(0, 88),
    { x: 40, y, size: 9.5, font: bold, color: rgb(0.05, 0.36, 0.5) }
  );
  y -= 24;

  for (let i = 0; i < summary.selectedSentences.length; i += 1) {
    const lines = wrapWinAnsi(`${i + 1}. ${summary.selectedSentences[i].text}`, 82);
    if (y - lines.length * 16 < 54) {
      page = doc.addPage([595.28, 841.89]);
      y = 790;
    }
    for (const ln of lines) {
      page.drawText(ln, { x: 44, y, size: 10.5, font: regular, color: rgb(0.12, 0.16, 0.24) });
      y -= 15.5;
    }
    y -= 8;
  }

  doc.setTitle(`Summary — ${documentTitle}`);
  return doc.save({ useObjectStreams: true, addDefaultPage: false });
}

/* ============================================================================
 * PART 4 · TOOL 38: OFFLINE BILINGUAL GLOSSARY & PHRASE REPLACER
 * ========================================================================== */

export interface GlossaryPair {
  source: string;
  target: string;
  domain: string;
}

export const BUILTIN_BILINGUAL_GLOSSARY: GlossaryPair[] = [
  { source: 'Agreement', target: 'Karar (Agreement)', domain: 'Legal' },
  { source: 'Confidential', target: 'Gopaniya (Confidential)', domain: 'Legal' },
  { source: 'Indemnity', target: 'Nuksan Bharpai (Indemnity)', domain: 'Legal' },
  { source: 'Arbitration', target: 'Lavad Nirnay (Arbitration)', domain: 'Legal' },
  { source: 'Jurisdiction', target: 'Nyayakshetra (Jurisdiction)', domain: 'Legal' },
  { source: 'Invoice', target: 'Bijak / Bill (Invoice)', domain: 'Finance' },
  { source: 'Tax', target: 'Kar (Tax)', domain: 'Finance' },
  { source: 'Receipt', target: 'Pavati (Receipt)', domain: 'Finance' },
  { source: 'Audit', target: 'Lekhaparikshan (Audit)', domain: 'Finance' },
  { source: 'Privacy', target: 'Gopaniyata (Privacy)', domain: 'Security' },
  { source: 'Signature', target: 'Svakshari (Signature)', domain: 'Legal' },
  { source: 'Certificate', target: 'Pramanpatra (Certificate)', domain: 'Office' },
];

export interface GlossaryTranslationResult {
  annotatedText: string;
  replacementsApplied: number;
  matchedTerms: Array<{ source: string; target: string; count: number }>;
}

export function applyGlossaryTranslation(
  text: string,
  customPairs: GlossaryPair[] = [],
  includeBuiltin = true
): GlossaryTranslationResult {
  const pairs = [...(includeBuiltin ? BUILTIN_BILINGUAL_GLOSSARY : []), ...customPairs].filter(
    (p) => p.source.trim() && p.target.trim()
  );

  let annotatedText = text;
  let replacementsApplied = 0;
  const matchedTerms: Array<{ source: string; target: string; count: number }> = [];

  for (const pair of pairs) {
    const escaped = pair.source.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`\\b${escaped}\\b`, 'gi');
    const matches = annotatedText.match(re);
    if (matches && matches.length > 0) {
      annotatedText = annotatedText.replace(re, `${pair.target.trim()}`);
      replacementsApplied += matches.length;
      matchedTerms.push({ source: pair.source.trim(), target: pair.target.trim(), count: matches.length });
    }
  }

  return { annotatedText, replacementsApplied, matchedTerms };
}

export async function generateGlossaryReferencePdf(
  documentTitle: string,
  result: GlossaryTranslationResult
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  const page = doc.addPage([595.28, 841.89]);
  page.drawRectangle({ x: 40, y: 760, width: 515.28, height: 48, color: rgb(0.1, 0.14, 0.28) });
  page.drawText('OFFLINE BILINGUAL GLOSSARY & TERMINOLOGY SHEET', {
    x: 52,
    y: 786,
    size: 13,
    font: bold,
    color: rgb(1, 1, 1),
  });
  page.drawText(sanitizeWinAnsi(`Document: ${documentTitle}  |  Replacements: ${result.replacementsApplied}`), {
    x: 52,
    y: 770,
    size: 9,
    font: regular,
    color: rgb(0.76, 0.85, 0.96),
  });

  let y = 728;
  page.drawText('Source Term', { x: 44, y, size: 10, font: bold, color: rgb(0.08, 0.12, 0.2) });
  page.drawText('Translated / Glossary Equivalent', { x: 210, y, size: 10, font: bold, color: rgb(0.08, 0.12, 0.2) });
  page.drawText('Hits', { x: 510, y, size: 10, font: bold, color: rgb(0.08, 0.12, 0.2) });
  y -= 10;
  page.drawLine({ start: { x: 40, y }, end: { x: 555, y }, thickness: 0.8, color: rgb(0.6, 0.68, 0.78) });
  y -= 18;

  for (const m of result.matchedTerms.slice(0, 32)) {
    page.drawText(sanitizeWinAnsi(m.source).slice(0, 26), { x: 44, y, size: 9.5, font: bold, color: rgb(0.1, 0.15, 0.22) });
    page.drawText(sanitizeWinAnsi(m.target).slice(0, 46), { x: 210, y, size: 9.5, font: regular, color: rgb(0.18, 0.24, 0.34) });
    page.drawText(String(m.count), { x: 514, y, size: 9.5, font: bold, color: rgb(0.04, 0.45, 0.56) });
    y -= 20;
    if (y < 60) break;
  }

  doc.setTitle(`Bilingual Glossary — ${documentTitle}`);
  return doc.save({ useObjectStreams: true, addDefaultPage: false });
}

/* ============================================================================
 * PART 4 · TOOL 39: OCR-PREP ADAPTIVE OTSU BINARIZATION & DENOISE ENGINE
 * ========================================================================== */

/**
 * Computes optimal Otsu binary threshold (0..255) from RGBA grayscale luminance histogram.
 */
export function computeOtsuThreshold(rgba: Uint8ClampedArray): number {
  const hist = new Uint32Array(256);
  const totalPixels = Math.floor(rgba.length / 4);
  if (totalPixels === 0) return 128;

  for (let i = 0; i < rgba.length; i += 4) {
    const lum = Math.round(0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]);
    hist[lum] += 1;
  }

  let sum = 0;
  for (let t = 0; t < 256; t += 1) sum += t * hist[t];

  let sumB = 0;
  let wB = 0;
  let maxVar = -1;
  let bestStart = 128;
  let bestEnd = 128;

  for (let t = 0; t < 256; t += 1) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = totalPixels - wB;
    if (wF === 0) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const betweenVar = wB * wF * (mB - mF) * (mB - mF);
    if (betweenVar > maxVar + 1e-6) {
      maxVar = betweenVar;
      bestStart = t;
      bestEnd = t;
    } else if (Math.abs(betweenVar - maxVar) <= 1e-6) {
      bestEnd = t;
    }
  }
  return Math.round((bestStart + bestEnd) / 2);
}

export function applyOtsuBinarizeAndDenoiseRgba(
  rgba: Uint8ClampedArray,
  options?: { biasOffset?: number; softGray?: boolean }
): { thresholdUsed: number; foregroundPercent: number } {
  const baseT = computeOtsuThreshold(rgba);
  const threshold = Math.max(20, Math.min(240, baseT + (options?.biasOffset ?? 0)));
  const softGray = Boolean(options?.softGray);
  let fg = 0;
  const total = Math.max(1, Math.floor(rgba.length / 4));

  for (let i = 0; i < rgba.length; i += 4) {
    const lum = Math.round(0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2]);
    let v: number;
    if (lum <= threshold) {
      fg += 1;
      v = softGray ? Math.max(0, Math.round(lum * 0.4)) : 0;
    } else {
      v = 255;
    }
    rgba[i] = v;
    rgba[i + 1] = v;
    rgba[i + 2] = v;
    rgba[i + 3] = 255;
  }

  return {
    thresholdUsed: threshold,
    foregroundPercent: Number(((fg / total) * 100).toFixed(2)),
  };
}

/* ============================================================================
 * PART 4 · TOOL 40: PDF FONT & ENCODING COMPATIBILITY AUDITOR
 * ========================================================================== */

export interface AuditedFontEntry {
  baseFont: string;
  subtype: string;
  encoding: string;
  isSubset: boolean;
  isEmbedded: boolean;
  isStandard14: boolean;
  pagesUsed: number[];
}

export interface FontAuditReport {
  totalFonts: number;
  embeddedCount: number;
  standard14Count: number;
  nonEmbeddedNonStandardCount: number;
  printSafeScore: number;
  fonts: AuditedFontEntry[];
}

const STANDARD_14_SET = new Set([
  'Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique', 'Helvetica-BoldOblique',
  'Times-Roman', 'Times-Bold', 'Times-Italic', 'Times-BoldItalic',
  'Courier', 'Courier-Bold', 'Courier-Oblique', 'Courier-BoldOblique',
  'Symbol', 'ZapfDingbats',
]);

export async function auditPdfFontsAndEncodings(buffer: Uint8Array): Promise<FontAuditReport> {
  const doc = await PDFDocument.load(buffer, { updateMetadata: false, ignoreEncryption: true });
  const fontMap = new Map<string, AuditedFontEntry>();

  doc.getPages().forEach((page, pIdx) => {
    const resources = page.node.lookupMaybe(PDFName.of('Resources'), PDFDict);
    const fontsDict = resources?.lookupMaybe(PDFName.of('Font'), PDFDict);
    if (!fontsDict) return;

    for (const [, val] of fontsDict.entries()) {
      const fDict = doc.context.lookupMaybe(val, PDFDict);
      if (!fDict) continue;

      const baseFontRaw = fDict.get(PDFName.of('BaseFont'));
      const baseFont =
        baseFontRaw instanceof PDFName ? baseFontRaw.decodeText().replace(/^\//, '') : 'UnknownFont';
      const subtypeRaw = fDict.get(PDFName.of('Subtype'));
      const subtype = subtypeRaw instanceof PDFName ? subtypeRaw.decodeText().replace(/^\//, '') : 'Unknown';
      const encRaw = fDict.get(PDFName.of('Encoding'));
      const encoding = encRaw instanceof PDFName ? encRaw.decodeText().replace(/^\//, '') : encRaw ? 'CustomDict' : 'Implicit';

      const isSubset = /^[A-Z]{6}\+/.test(baseFont);
      const cleanName = baseFont.replace(/^[A-Z]{6}\+/, '');
      const isStandard14 = STANDARD_14_SET.has(cleanName);

      // Check FontDescriptor for /FontFile, /FontFile2, /FontFile3 (or DescendantFonts for Type0)
      let isEmbedded = false;
      const fd = fDict.lookupMaybe(PDFName.of('FontDescriptor'), PDFDict);
      if (
        fd &&
        (fd.has(PDFName.of('FontFile')) ||
          fd.has(PDFName.of('FontFile2')) ||
          fd.has(PDFName.of('FontFile3')))
      ) {
        isEmbedded = true;
      }
      if (!isEmbedded && subtype === 'Type0') {
        const descArr = fDict.lookupMaybe(PDFName.of('DescendantFonts'), PDFArray);
        if (descArr && descArr.size() > 0) {
          const cidDict = doc.context.lookupMaybe(descArr.get(0), PDFDict);
          const cidFd = cidDict?.lookupMaybe(PDFName.of('FontDescriptor'), PDFDict);
          if (
            cidFd &&
            (cidFd.has(PDFName.of('FontFile')) ||
              cidFd.has(PDFName.of('FontFile2')) ||
              cidFd.has(PDFName.of('FontFile3')))
          ) {
            isEmbedded = true;
          }
        }
      }

      const key = `${baseFont}|${subtype}|${encoding}`;
      const existing = fontMap.get(key);
      if (existing) {
        if (!existing.pagesUsed.includes(pIdx + 1)) existing.pagesUsed.push(pIdx + 1);
      } else {
        fontMap.set(key, {
          baseFont,
          subtype,
          encoding,
          isSubset,
          isEmbedded,
          isStandard14,
          pagesUsed: [pIdx + 1],
        });
      }
    }
  });

  const fonts = Array.from(fontMap.values());
  const embeddedCount = fonts.filter((f) => f.isEmbedded).length;
  const standard14Count = fonts.filter((f) => f.isStandard14).length;
  const nonEmbeddedNonStandardCount = fonts.filter((f) => !f.isEmbedded && !f.isStandard14).length;
  const printSafeScore =
    fonts.length === 0
      ? 100
      : Math.max(0, Math.round(((fonts.length - nonEmbeddedNonStandardCount) / fonts.length) * 100));

  return {
    totalFonts: fonts.length,
    embeddedCount,
    standard14Count,
    nonEmbeddedNonStandardCount,
    printSafeScore,
    fonts,
  };
}

/* ============================================================================
 * PART 4 · TOOL 41: PRINT CMYK INK COVERAGE & TAC ESTIMATOR
 * ========================================================================== */

export interface InkCoverageMetrics {
  cyanPercent: number;
  magentaPercent: number;
  yellowPercent: number;
  blackPercent: number;
  totalAreaCoveragePercent: number; // max 400%, print limit warning > 300%
  isGrayscaleOnly: boolean;
  exceedsPrintTacLimit: boolean;
}

export function computeRgbaInkCoverage(rgba: Uint8ClampedArray): InkCoverageMetrics {
  const total = Math.floor(rgba.length / 4);
  if (total === 0) {
    return {
      cyanPercent: 0,
      magentaPercent: 0,
      yellowPercent: 0,
      blackPercent: 0,
      totalAreaCoveragePercent: 0,
      isGrayscaleOnly: true,
      exceedsPrintTacLimit: false,
    };
  }

  let sumC = 0;
  let sumM = 0;
  let sumY = 0;
  let sumK = 0;
  let colorPixels = 0;
  let tacOver300Pixels = 0;

  for (let i = 0; i < rgba.length; i += 4) {
    const r = rgba[i] / 255;
    const g = rgba[i + 1] / 255;
    const b = rgba[i + 2] / 255;
    if (Math.abs(rgba[i] - rgba[i + 1]) > 8 || Math.abs(rgba[i + 1] - rgba[i + 2]) > 8) {
      colorPixels += 1;
    }
    const k = 1 - Math.max(r, g, b);
    let c = 0;
    let m = 0;
    let y = 0;
    if (k < 0.999) {
      c = (1 - r - k) / (1 - k);
      m = (1 - g - k) / (1 - k);
      y = (1 - b - k) / (1 - k);
    }
    sumC += c;
    sumM += m;
    sumY += y;
    sumK += k;
    if ((c + m + y + k) * 100 > 300) {
      tacOver300Pixels += 1;
    }
  }

  const cyanPercent = Number(((sumC / total) * 100).toFixed(2));
  const magentaPercent = Number(((sumM / total) * 100).toFixed(2));
  const yellowPercent = Number(((sumY / total) * 100).toFixed(2));
  const blackPercent = Number(((sumK / total) * 100).toFixed(2));
  const totalAreaCoveragePercent = Number(
    (cyanPercent + magentaPercent + yellowPercent + blackPercent).toFixed(2)
  );

  return {
    cyanPercent,
    magentaPercent,
    yellowPercent,
    blackPercent,
    totalAreaCoveragePercent,
    isGrayscaleOnly: colorPixels / total < 0.002,
    exceedsPrintTacLimit: tacOver300Pixels / total > 0.05 || totalAreaCoveragePercent > 280,
  };
}

/* ============================================================================
 * PART 4 · TOOL 42: PRESENTATION DECK TRANSITIONS & KIOSK MODE BUILDER
 * ========================================================================== */

export type SlideTransitionStyle = 'Fade' | 'Dissolve' | 'Wipe' | 'Split' | 'Blinds' | 'Push' | 'Uncover';

export interface PresentationDeckOptions {
  transitionStyle: SlideTransitionStyle;
  transitionDurationSec: number; // e.g. 0.8
  autoAdvanceSec?: number; // optional kiosk auto-advance duration per slide
  fullScreenOnOpen?: boolean;
}

export async function applyPresentationDeckSettings(
  buffer: Uint8Array,
  options: PresentationDeckOptions
): Promise<{ bytes: Uint8Array; slidesConfigured: number }> {
  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  const transDur = Math.max(0.2, Math.min(5, options.transitionDurationSec || 0.8));
  const autoDur =
    options.autoAdvanceSec && options.autoAdvanceSec > 0
      ? Math.max(1, Math.min(300, options.autoAdvanceSec))
      : null;

  const pages = doc.getPages();
  for (const page of pages) {
    const transDict = doc.context.obj({
      Type: PDFName.of('Trans'),
      S: PDFName.of(options.transitionStyle),
      D: PDFNumber.of(transDur),
    });
    page.node.set(PDFName.of('Trans'), transDict);
    if (autoDur !== null) {
      page.node.set(PDFName.of('Dur'), PDFNumber.of(autoDur));
    }
  }

  if (options.fullScreenOnOpen ?? true) {
    doc.catalog.set(PDFName.of('PageMode'), PDFName.of('FullScreen'));
  }

  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return { bytes, slidesConfigured: pages.length };
}

/* ============================================================================
 * PART 4 · TOOL 43: INTERNAL CROSS-REFERENCE /GOTO NAVIGATION BAR BUILDER
 * ========================================================================== */

export async function embedInternalNavBarLinks(
  buffer: Uint8Array,
  options?: { includeFirstLast?: boolean; barLabel?: string }
): Promise<{ bytes: Uint8Array; linksCreated: number; pageCount: number }> {
  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const pages = doc.getPages();
  const total = pages.length;
  if (total < 2) {
    throw new Error('Provide a PDF with at least 2 pages to embed internal /GoTo navigation links.');
  }

  const ctx = doc.context;
  let linksCreated = 0;

  pages.forEach((page, idx) => {
    const { width } = page.getSize();
    const y = 10;
    const h = 16;

    const buttons: Array<{ label: string; targetIdx: number; x: number; w: number }> = [];
    if (options?.includeFirstLast ?? true) {
      buttons.push({ label: '<< First', targetIdx: 0, x: 24, w: 52 });
    }
    if (idx > 0) {
      buttons.push({ label: '< Prev', targetIdx: idx - 1, x: 82, w: 46 });
    }
    if (idx < total - 1) {
      buttons.push({ label: 'Next >', targetIdx: idx + 1, x: width - 134, w: 46 });
    }
    if (options?.includeFirstLast ?? true) {
      buttons.push({ label: 'Last >>', targetIdx: total - 1, x: width - 80, w: 54 });
    }

    let annots = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
    if (!annots) {
      annots = ctx.obj([]);
      page.node.set(PDFName.of('Annots'), annots);
    }

    for (const btn of buttons) {
      page.drawRectangle({
        x: btn.x,
        y,
        width: btn.w,
        height: h,
        color: rgb(0.94, 0.97, 1),
        borderColor: rgb(0.08, 0.45, 0.62),
        borderWidth: 0.6,
      });
      page.drawText(btn.label, {
        x: btn.x + 6,
        y: y + 5,
        size: 7.5,
        font: bold,
        color: rgb(0.06, 0.28, 0.44),
      });

      const targetRef = pages[btn.targetIdx].ref;
      const linkDict = ctx.obj({
        Type: PDFName.of('Annot'),
        Subtype: PDFName.of('Link'),
        Rect: [btn.x, y, btn.x + btn.w, y + h],
        Border: [0, 0, 0],
        A: {
          Type: PDFName.of('Action'),
          S: PDFName.of('GoTo'),
          D: [targetRef, PDFName.of('Fit')],
        },
      });
      annots.push(ctx.register(linkDict));
      linksCreated += 1;
    }
  });

  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return { bytes, linksCreated, pageCount: total };
}

/* ============================================================================
 * PART 4 · TOOL 44: PAGE ORIENTATION AUTO-NORMALIZER (PORTRAIT / LANDSCAPE)
 * ========================================================================== */

export type TargetOrientation = 'portrait' | 'landscape';

export async function normalizePdfOrientations(
  buffer: Uint8Array,
  target: TargetOrientation
): Promise<{ bytes: Uint8Array; pagesRotated: number; totalPages: number }> {
  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  const pages = doc.getPages();
  let pagesRotated = 0;

  for (const page of pages) {
    const { width, height } = page.getSize();
    const rot = ((page.getRotation().angle % 360) + 360) % 360;
    const isSwapped = rot === 90 || rot === 270;
    const effectiveW = isSwapped ? height : width;
    const effectiveH = isSwapped ? width : height;
    const currentlyLandscape = effectiveW > effectiveH;

    if (target === 'portrait' && currentlyLandscape) {
      page.setRotation(degrees((rot + 90) % 360));
      pagesRotated += 1;
    } else if (target === 'landscape' && !currentlyLandscape) {
      page.setRotation(degrees((rot + 90) % 360));
      pagesRotated += 1;
    }
  }

  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return { bytes, pagesRotated, totalPages: pages.length };
}

/* ============================================================================
 * PART 4 · TOOL 45: REVIEW NOTES / CORNELL MARGIN EXPANDER
 * ========================================================================== */

export interface NotesMarginOptions {
  side: 'right' | 'bottom';
  marginPoints?: number; // default 160
  headingLabel?: string;
  ruledLines?: boolean;
}

export async function addReviewNotesMarginToPdf(
  buffer: Uint8Array,
  options: NotesMarginOptions
): Promise<{ bytes: Uint8Array; pageCount: number; addedPoints: number }> {
  const src = await PDFDocument.load(buffer, { updateMetadata: false });
  const out = await PDFDocument.create();
  const bold = await out.embedFont(StandardFonts.HelveticaBold);
  const addedPoints = Math.max(80, Math.min(320, Math.round(options.marginPoints ?? 160)));
  const heading = sanitizeWinAnsi((options.headingLabel || 'REVIEW NOTES & ACTION ITEMS').trim());
  const ruled = options.ruledLines ?? true;

  const total = src.getPageCount();
  for (let i = 0; i < total; i += 1) {
    const [embedded] = await out.embedPdf(src, [i]);
    const origW = embedded.width;
    const origH = embedded.height;

    if (options.side === 'right') {
      const newW = origW + addedPoints;
      const page = out.addPage([newW, origH]);
      page.drawPage(embedded, { x: 0, y: 0, width: origW, height: origH });

      // Subtle shaded notes gutter on right
      page.drawRectangle({
        x: origW,
        y: 0,
        width: addedPoints,
        height: origH,
        color: rgb(0.985, 0.988, 0.996),
      });
      page.drawLine({
        start: { x: origW, y: 0 },
        end: { x: origW, y: origH },
        thickness: 0.9,
        color: rgb(0.72, 0.78, 0.86),
      });
      page.drawText(heading.slice(0, 28), {
        x: origW + 12,
        y: origH - 28,
        size: 8.5,
        font: bold,
        color: rgb(0.18, 0.25, 0.36),
      });

      if (ruled) {
        for (let y = origH - 52; y >= 28; y -= 22) {
          page.drawLine({
            start: { x: origW + 12, y },
            end: { x: newW - 12, y },
            thickness: 0.45,
            color: rgb(0.82, 0.86, 0.92),
          });
        }
      }
    } else {
      const newH = origH + addedPoints;
      const page = out.addPage([origW, newH]);
      page.drawPage(embedded, { x: 0, y: addedPoints, width: origW, height: origH });

      page.drawRectangle({
        x: 0,
        y: 0,
        width: origW,
        height: addedPoints,
        color: rgb(0.985, 0.988, 0.996),
      });
      page.drawLine({
        start: { x: 0, y: addedPoints },
        end: { x: origW, y: addedPoints },
        thickness: 0.9,
        color: rgb(0.72, 0.78, 0.86),
      });
      page.drawText(heading.slice(0, 56), {
        x: 24,
        y: addedPoints - 22,
        size: 8.5,
        font: bold,
        color: rgb(0.18, 0.25, 0.36),
      });

      if (ruled) {
        for (let y = addedPoints - 42; y >= 18; y -= 20) {
          page.drawLine({
            start: { x: 24, y },
            end: { x: origW - 24, y },
            thickness: 0.45,
            color: rgb(0.82, 0.86, 0.92),
          });
        }
      }
    }
  }

  out.setTitle('Document with Review Notes Margin');
  const bytes = await out.save({ useObjectStreams: true, addDefaultPage: false });
  return { bytes, pageCount: total, addedPoints };
}

/* ============================================================================
 * PART 4 · TOOL 46: MULTI-PDF CROSS-DOCUMENT SEARCH & CONCORDANCE INDEXER
 * ========================================================================== */

export interface IndexedPdfTextDoc {
  filename: string;
  pages: Array<{ pageNumber: number; text: string }>;
}

export interface ConcordanceHit {
  filename: string;
  pageNumber: number;
  matchText: string;
  snippet: string;
}

export function searchAcrossIndexedDocuments(
  docs: IndexedPdfTextDoc[],
  query: string,
  caseSensitive = false
): { hits: ConcordanceHit[]; csv: string } {
  const needle = query.trim();
  if (!needle) return { hits: [], csv: 'Filename,Page,Match,Snippet' };

  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(escaped, caseSensitive ? 'g' : 'gi');
  const hits: ConcordanceHit[] = [];

  for (const doc of docs) {
    for (const p of doc.pages) {
      const compact = p.text.replace(/\s+/g, ' ');
      let m: RegExpExecArray | null;
      re.lastIndex = 0;
      while ((m = re.exec(compact)) !== null) {
        const start = Math.max(0, m.index - 45);
        const end = Math.min(compact.length, m.index + m[0].length + 55);
        hits.push({
          filename: doc.filename,
          pageNumber: p.pageNumber,
          matchText: m[0],
          snippet: `${start > 0 ? '...' : ''}${compact.slice(start, end)}${end < compact.length ? '...' : ''}`,
        });
        if (hits.length >= 250) break;
      }
    }
  }

  const csvLines = [
    'Filename,Page,Match,Snippet',
    ...hits.map(
      (h) =>
        `"${h.filename.replace(/"/g, '""')}",${h.pageNumber},"${h.matchText.replace(/"/g, '""')}","${h.snippet.replace(/"/g, '""')}"`
    ),
  ];

  return { hits, csv: csvLines.join('\n') };
}

/* ============================================================================
 * PART 4 · TOOL 47: CRYPTOGRAPHIC SHA-256 MERKLE TREE MANIFEST & CERTIFICATE
 * ========================================================================== */

export interface MerkleLeafEntry {
  index: number;
  filename: string;
  byteLength: number;
  sha256: string;
}

export interface MerkleManifestResult {
  merkleRoot: string;
  generatedAtIso: string;
  leaves: MerkleLeafEntry[];
  levels: string[][];
}

export async function buildSha256MerkleTree(
  files: Array<{ filename: string; bytes: Uint8Array }>
): Promise<MerkleManifestResult> {
  if (!files || files.length === 0) {
    throw new Error('Provide at least one file to compute a SHA-256 Merkle Tree.');
  }

  const leaves: MerkleLeafEntry[] = [];
  for (let i = 0; i < files.length; i += 1) {
    const sha256 = await computeSha256(files[i].bytes);
    leaves.push({
      index: i,
      filename: files[i].filename,
      byteLength: files[i].bytes.byteLength,
      sha256,
    });
  }

  const enc = new TextEncoder();
  let current = leaves.map((l) => l.sha256);
  const levels: string[][] = [current];

  while (current.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < current.length; i += 2) {
      const left = current[i];
      const right = i + 1 < current.length ? current[i + 1] : current[i];
      const combined = await computeSha256(enc.encode(`${left}:${right}`));
      next.push(combined);
    }
    levels.push(next);
    current = next;
  }

  return {
    merkleRoot: current[0],
    generatedAtIso: new Date().toISOString(),
    leaves,
    levels,
  };
}

export async function generateMerkleCertificatePdf(
  batchTitle: string,
  manifest: MerkleManifestResult
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const mono = await doc.embedFont(StandardFonts.CourierBold);

  const page = doc.addPage([595.28, 841.89]);
  page.drawRectangle({ x: 36, y: 748, width: 523.28, height: 58, color: rgb(0.05, 0.09, 0.16) });
  page.drawText('SHA-256 MERKLE TREE CHAIN-OF-CUSTODY CERTIFICATE', {
    x: 48,
    y: 780,
    size: 13.5,
    font: bold,
    color: rgb(1, 1, 1),
  });
  page.drawText(sanitizeWinAnsi(`Batch: ${batchTitle}  |  UTC: ${manifest.generatedAtIso}`), {
    x: 48,
    y: 760,
    size: 8.5,
    font: regular,
    color: rgb(0.72, 0.88, 0.96),
  });

  // Merkle Root Highlight Box
  page.drawRectangle({
    x: 36,
    y: 682,
    width: 523.28,
    height: 48,
    color: rgb(0.94, 0.98, 1),
    borderColor: rgb(0.04, 0.5, 0.64),
    borderWidth: 1,
  });
  page.drawText('CRYPTOGRAPHIC MERKLE ROOT (SHA-256)', {
    x: 48,
    y: 713,
    size: 8.5,
    font: bold,
    color: rgb(0.04, 0.36, 0.48),
  });
  page.drawText(manifest.merkleRoot, {
    x: 48,
    y: 696,
    size: 9.2,
    font: mono,
    color: rgb(0.06, 0.1, 0.18),
  });

  let y = 650;
  page.drawText('Leaf #', { x: 40, y, size: 8.5, font: bold, color: rgb(0.15, 0.2, 0.3) });
  page.drawText('Document Filename', { x: 86, y, size: 8.5, font: bold, color: rgb(0.15, 0.2, 0.3) });
  page.drawText('SHA-256 Digest', { x: 326, y, size: 8.5, font: bold, color: rgb(0.15, 0.2, 0.3) });
  y -= 8;
  page.drawLine({ start: { x: 36, y }, end: { x: 559, y }, thickness: 0.7, color: rgb(0.7, 0.76, 0.84) });
  y -= 16;

  for (const leaf of manifest.leaves.slice(0, 26)) {
    page.drawText(`#${leaf.index + 1}`, { x: 40, y, size: 8.5, font: mono, color: rgb(0.2, 0.25, 0.35) });
    page.drawText(sanitizeWinAnsi(leaf.filename).slice(0, 38), { x: 86, y, size: 8.5, font: regular, color: rgb(0.1, 0.14, 0.22) });
    page.drawText(`${leaf.sha256.slice(0, 34)}...`, { x: 326, y, size: 7.5, font: mono, color: rgb(0.22, 0.3, 0.4) });
    y -= 20;
    if (y < 60) break;
  }

  doc.setTitle(`Merkle Certificate — ${batchTitle}`);
  doc.catalog.set(PDFName.of('PocketPDF_MerkleRoot'), PDFString.of(manifest.merkleRoot));
  return doc.save({ useObjectStreams: true, addDefaultPage: false });
}

/* ============================================================================
 * PART 4 · TOOL 48: OFFLINE DOCUMENT AUTO-CLASSIFIER & METADATA TAGGER
 * ========================================================================== */

export interface ClassificationResult {
  primaryCategory: string;
  confidencePercent: number;
  suggestedTags: string[];
  matchedSignals: string[];
  scores: Array<{ category: string; score: number }>;
}

const DOC_CLASS_RULES: Array<{ category: string; tags: string[]; patterns: RegExp[] }> = [
  {
    category: 'Tax Invoice / Financial Bill',
    tags: ['finance', 'invoice', 'tax', 'accounting'],
    patterns: [/\binvoice\b/i, /\bgst(?:in)?\b/i, /\bcgst|sgst|igst\b/i, /\btotal payable\b/i, /\bsubtotal\b/i],
  },
  {
    category: 'Legal Contract / Agreement',
    tags: ['legal', 'contract', 'compliance'],
    patterns: [/\bagreement\b/i, /\bindemnif/i, /\barbitration\b/i, /\bgoverning law\b/i, /\bconfidentiality\b/i],
  },
  {
    category: 'Resume / Curriculum Vitae',
    tags: ['hr', 'resume', 'career'],
    patterns: [/\bexperience\b/i, /\beducation\b/i, /\bskills\b/i, /\bcurriculum vitae|resume\b/i, /\bgithub|linkedin\b/i],
  },
  {
    category: 'Government KYC / Identity',
    tags: ['kyc', 'identity', 'sensitive-pii'],
    patterns: [/\baadhaar\b/i, /\bpan card\b/i, /\bifsc\b/i, /\bpassport\b/i, /\bapplicant\b/i],
  },
  {
    category: 'Academic / Research Paper',
    tags: ['academic', 'research', 'citation'],
    patterns: [/\babstract\b/i, /\breferences\b/i, /\bmethodology\b/i, /\bdoi:\b/i, /\bconclusion\b/i],
  },
  {
    category: 'Technical / Security Architecture',
    tags: ['engineering', 'security', 'architecture'],
    patterns: [/\barchitecture\b/i, /\bcryptograph/i, /\bsha-?256\b/i, /\bencryption\b/i, /\boffline\b/i],
  },
];

export function classifyAndTagDocument(
  text: string,
  extraCustomTags: string[] = []
): ClassificationResult {
  const scores: Array<{ category: string; score: number; signals: string[]; tags: string[] }> = [];

  for (const rule of DOC_CLASS_RULES) {
    const signals: string[] = [];
    for (const re of rule.patterns) {
      const m = text.match(re);
      if (m) signals.push(m[0]);
    }
    scores.push({
      category: rule.category,
      score: signals.length,
      signals,
      tags: rule.tags,
    });
  }

  scores.sort((a, b) => b.score - a.score);
  const top = scores[0];
  const totalHits = scores.reduce((acc, s) => acc + s.score, 0);

  const primaryCategory = top && top.score > 0 ? top.category : 'General Document';
  const confidencePercent =
    top && top.score > 0
      ? Math.min(99, Math.round(45 + (top.score / Math.max(1, totalHits)) * 45 + top.score * 3))
      : 35;

  const suggestedTags = Array.from(
    new Set([
      ...(top && top.score > 0 ? top.tags : ['general']),
      ...extraCustomTags.map((t) => t.trim().toLowerCase()).filter(Boolean),
    ])
  );

  return {
    primaryCategory,
    confidencePercent,
    suggestedTags,
    matchedSignals: top?.signals ?? [],
    scores: scores.map((s) => ({ category: s.category, score: s.score })),
  };
}

export async function embedDocumentClassificationTagsInPdf(
  buffer: Uint8Array,
  classification: ClassificationResult
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  doc.setSubject(sanitizeWinAnsi(classification.primaryCategory));
  doc.setKeywords(classification.suggestedTags.map((t) => sanitizeWinAnsi(t)));
  doc.catalog.set(
    PDFName.of('PocketPDF_Classification'),
    PDFString.of(
      JSON.stringify({
        category: classification.primaryCategory,
        confidence: classification.confidencePercent,
        tags: classification.suggestedTags,
      })
    )
  );
  return doc.save({ useObjectStreams: true, addDefaultPage: false });
}
