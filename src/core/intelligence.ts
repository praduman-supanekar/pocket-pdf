import type { PdfMetadata } from './pdfEngine';

// Verhoeff dihedral group multiplication table (D5)
const VERHOEFF_D: number[][] = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];

// Verhoeff permutation table
const VERHOEFF_P: number[][] = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];

const VERHOEFF_INV: number[] = [0, 4, 3, 2, 1, 5, 6, 7, 8, 9];

/**
 * Validates any numeric string using the Verhoeff checksum algorithm (used by UIDAI Aadhaar).
 */
export function isValidVerhoeff(numStr: string): boolean {
  const digits = numStr.replace(/\D/g, '');
  if (digits.length === 0) return false;
  let c = 0;
  const reversed = digits.split('').reverse();
  for (let i = 0; i < reversed.length; i += 1) {
    const digit = Number(reversed[i]);
    if (!Number.isInteger(digit) || digit < 0 || digit > 9) return false;
    c = VERHOEFF_D[c][VERHOEFF_P[i % 8][digit]];
  }
  return c === 0;
}

/**
 * Computes a valid Verhoeff check digit for an 11-digit base (helpful for deterministic demo fixtures).
 */
export function computeVerhoeffCheckDigit(baseDigits: string): string {
  const digits = baseDigits.replace(/\D/g, '');
  let c = 0;
  const reversed = digits.split('').reverse();
  for (let i = 0; i < reversed.length; i += 1) {
    c = VERHOEFF_D[c][VERHOEFF_P[(i + 1) % 8][Number(reversed[i])]];
  }
  return String(VERHOEFF_INV[c]);
}

/**
 * Validates a payment card number string using the Luhn mod-10 checksum algorithm.
 */
export function isValidLuhn(numStr: string): boolean {
  const digits = numStr.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let digit = Number(digits[i]);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

export type PiiType =
  | 'aadhaar'
  | 'pan'
  | 'ifsc'
  | 'indian_mobile'
  | 'upi'
  | 'email'
  | 'credit_card';

export interface PiiFinding {
  type: PiiType;
  label: string;
  value: string;
  masked: string;
  severity: 'critical' | 'high' | 'medium';
  start: number;
  end: number;
}

export interface IndianPiiScanResult {
  findings: PiiFinding[];
  countsByType: Record<PiiType, number>;
  riskScore: number;
  riskLevel: 'Clean' | 'Low' | 'Moderate' | 'High' | 'Critical';
  maskedPreview: string;
}

const KNOWN_UPI_HANDLES = new Set([
  'okaxis',
  'okhdfcbank',
  'okicici',
  'oksbi',
  'ybl',
  'ibl',
  'axl',
  'paytm',
  'upi',
  'apl',
  'fbl',
  'icici',
  'sbi',
  'hdfcbank',
  'kotak',
  'barodampay',
  'cnrb',
  'idbi',
  'indus',
  'pnb',
  'unionbank',
  'jupiteraxis',
  'naviaxis',
  'pingpay',
  'waaxis',
  'wahdfcbank',
  'waicici',
  'wasbi',
  'airtel',
  'jio',
  'sliceaxis',
  'freecharge',
]);

function maskValue(type: PiiType, raw: string): string {
  const digits = raw.replace(/\D/g, '');
  switch (type) {
    case 'aadhaar': {
      const last4 = digits.slice(-4);
      return `XXXX XXXX ${last4}`;
    }
    case 'pan':
      return `${raw.slice(0, 2)}XXX${raw.slice(5, 9)}X`;
    case 'ifsc':
      return `${raw.slice(0, 4)}0XXXXXX`;
    case 'indian_mobile': {
      const last4 = digits.slice(-4);
      return `+91 XXXXXX${last4}`;
    }
    case 'upi': {
      const [user, handle] = raw.split('@');
      const visible = user.length > 2 ? user.slice(0, 2) : user.slice(0, 1);
      return `${visible}***@${handle ?? 'upi'}`;
    }
    case 'email': {
      const [local, domain] = raw.split('@');
      const visible = local.length > 2 ? local.slice(0, 2) : local.slice(0, 1);
      return `${visible}***@${domain ?? ''}`;
    }
    case 'credit_card': {
      const last4 = digits.slice(-4);
      return `XXXX XXXX XXXX ${last4}`;
    }
  }
}

/**
 * 1. Scan text for Indian & Financial PII with strict Verhoeff (Aadhaar) and Luhn (Card) validation.
 */
export function scanIndianPii(text: string): IndianPiiScanResult {
  const findings: PiiFinding[] = [];
  const occupiedRanges: Array<[number, number]> = [];

  const overlaps = (start: number, end: number) =>
    occupiedRanges.some(([a, b]) => start < b && end > a);

  const register = (finding: PiiFinding) => {
    if (overlaps(finding.start, finding.end)) return;
    occupiedRanges.push([finding.start, finding.end]);
    findings.push(finding);
  };

  // 1) Credit Cards (13-19 digits, Luhn validated) — check before Aadhaar/Mobile so 16-digit cards don't double-match
  const cardRe = /(?<!\d)(?:\d[ -]?){13,19}(?!\d)/g;
  for (const match of text.matchAll(cardRe)) {
    const raw = match[0].trim();
    const digits = raw.replace(/\D/g, '');
    if (digits.length >= 13 && digits.length <= 19 && isValidLuhn(digits)) {
      const start = (match.index ?? 0) + match[0].indexOf(raw);
      register({
        type: 'credit_card',
        label: 'Payment Card (Luhn Verified)',
        value: raw,
        masked: maskValue('credit_card', raw),
        severity: 'critical',
        start,
        end: start + raw.length,
      });
    }
  }

  // 2) Aadhaar Numbers (12 digits, starts with 2-9, UIDAI Verhoeff checksum validated)
  const aadhaarRe = /(?<!\d)([2-9]\d{3}[\s-]?\d{4}[\s-]?\d{4})(?!\d)/g;
  for (const match of text.matchAll(aadhaarRe)) {
    const raw = match[1];
    const digits = raw.replace(/\D/g, '');
    if (digits.length === 12 && isValidVerhoeff(digits)) {
      const start = match.index ?? 0;
      register({
        type: 'aadhaar',
        label: 'Aadhaar Number (Verhoeff Verified)',
        value: raw,
        masked: maskValue('aadhaar', raw),
        severity: 'critical',
        start,
        end: start + raw.length,
      });
    }
  }

  // 3) PAN Cards (e.g. ABCDE1234F)
  const panRe = /\b[A-Z]{5}[0-9]{4}[A-Z]\b/g;
  for (const match of text.matchAll(panRe)) {
    const raw = match[0];
    const start = match.index ?? 0;
    register({
      type: 'pan',
      label: 'PAN Card',
      value: raw,
      masked: maskValue('pan', raw),
      severity: 'critical',
      start,
      end: start + raw.length,
    });
  }

  // 4) IFSC Codes (4 letters + 0 + 6 alphanumeric)
  const ifscRe = /\b[A-Z]{4}0[A-Z0-9]{6}\b/g;
  for (const match of text.matchAll(ifscRe)) {
    const raw = match[0];
    const start = match.index ?? 0;
    register({
      type: 'ifsc',
      label: 'Bank IFSC Code',
      value: raw,
      masked: maskValue('ifsc', raw),
      severity: 'high',
      start,
      end: start + raw.length,
    });
  }

  // 5) Emails (must have TLD dot in domain)
  const emailRe = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
  for (const match of text.matchAll(emailRe)) {
    const raw = match[0];
    const start = match.index ?? 0;
    register({
      type: 'email',
      label: 'Email Address',
      value: raw,
      masked: maskValue('email', raw),
      severity: 'medium',
      start,
      end: start + raw.length,
    });
  }

  // 6) UPI IDs (handle without dot matching known PSP handles)
  const upiRe = /\b([a-zA-Z0-9._-]{2,})@([a-zA-Z]{2,20})\b/g;
  for (const match of text.matchAll(upiRe)) {
    const raw = match[0];
    const handle = match[2].toLowerCase();
    if (!KNOWN_UPI_HANDLES.has(handle)) continue;
    const start = match.index ?? 0;
    // Skip if followed by a dot (which means it was part of an email domain)
    if (text[start + raw.length] === '.') continue;
    register({
      type: 'upi',
      label: 'UPI ID',
      value: raw,
      masked: maskValue('upi', raw),
      severity: 'high',
      start,
      end: start + raw.length,
    });
  }

  // 7) Indian Mobile Numbers (+91 or 10-digit starting 6-9)
  const mobileRe = /(?<!\d)(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}(?!\d)/g;
  for (const match of text.matchAll(mobileRe)) {
    const raw = match[0];
    const start = match.index ?? 0;
    register({
      type: 'indian_mobile',
      label: 'Indian Mobile Number',
      value: raw,
      masked: maskValue('indian_mobile', raw),
      severity: 'high',
      start,
      end: start + raw.length,
    });
  }

  findings.sort((a, b) => a.start - b.start);

  const countsByType: Record<PiiType, number> = {
    aadhaar: 0,
    pan: 0,
    ifsc: 0,
    indian_mobile: 0,
    upi: 0,
    email: 0,
    credit_card: 0,
  };

  let rawRisk = 0;
  for (const f of findings) {
    countsByType[f.type] += 1;
    if (f.severity === 'critical') rawRisk += 30;
    else if (f.severity === 'high') rawRisk += 15;
    else rawRisk += 8;
  }
  const riskScore = Math.min(100, rawRisk);
  const riskLevel: IndianPiiScanResult['riskLevel'] =
    riskScore === 0
      ? 'Clean'
      : riskScore < 25
        ? 'Low'
        : riskScore < 50
          ? 'Moderate'
          : riskScore < 80
            ? 'High'
            : 'Critical';

  // Build masked preview replacing each detected span accurately from end to start
  let maskedPreview = text;
  const desc = [...findings].sort((a, b) => b.start - a.start);
  for (const item of desc) {
    maskedPreview =
      maskedPreview.slice(0, item.start) + item.masked + maskedPreview.slice(item.end);
  }

  return {
    findings,
    countsByType,
    riskScore,
    riskLevel,
    maskedPreview,
  };
}

export interface AtsCheckItem {
  id: string;
  label: string;
  passed: boolean;
  detail: string;
  weight: number;
}

export interface ResumeAtsReport {
  score: number;
  grade: 'Excellent' | 'Good' | 'Needs Work' | 'ATS Risk';
  isImageOnlyScan: boolean;
  selectableCharCount: number;
  wordCount: number;
  checks: AtsCheckItem[];
  recommendations: string[];
}

/**
 * 2. Analyze a resume PDF for ATS parsability, file size, metadata hygiene, and contact extractability.
 */
export function analyzeResumeAtsReadiness(params: {
  text: string;
  pageCount: number;
  byteSize: number;
  metadata?: Partial<PdfMetadata> | null;
}): ResumeAtsReport {
  const cleanedText = params.text.replace(/\s+/g, ' ').trim();
  const selectableCharCount = cleanedText.length;
  const wordCount = cleanedText ? cleanedText.split(/\s+/).length : 0;
  const charsPerPage = params.pageCount > 0 ? selectableCharCount / params.pageCount : 0;
  const isImageOnlyScan = selectableCharCount < 60 || charsPerPage < 40;

  const hasEmail = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/.test(cleanedText);
  const hasPhone = /(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{3}\)?[\s-]?)?\d{3}[\s-]?\d{4}/.test(cleanedText);
  const hasContact = hasEmail || hasPhone;

  const sectionKeywords = ['experience', 'education', 'skills', 'projects', 'summary', 'work'];
  const matchedSections = sectionKeywords.filter((kw) =>
    new RegExp(`\\b${kw}\\b`, 'i').test(cleanedText)
  );
  const hasStructuredSections = matchedSections.length >= 2;

  const maxRecommendedBytes = 2 * 1024 * 1024; // 2 MB
  const sizeOk = params.byteSize > 0 && params.byteSize <= maxRecommendedBytes;
  const pageCountOk = params.pageCount >= 1 && params.pageCount <= 3;

  const meta = params.metadata ?? {};
  const leakedMetaKeys = (
    ['author', 'creator', 'producer', 'keywords', 'subject'] as const
  ).filter((k) => {
    const v = meta[k];
    return typeof v === 'string' && v.trim().length > 0;
  });
  const metadataClean = leakedMetaKeys.length === 0;

  const checks: AtsCheckItem[] = [
    {
      id: 'selectable-text',
      label: 'Selectable Text Layer (Non-Scanned)',
      passed: !isImageOnlyScan,
      detail: isImageOnlyScan
        ? `Only ${selectableCharCount} selectable characters found (${Math.round(charsPerPage)}/page). Appears to be an image-only scan that ATS parsers cannot read.`
        : `${wordCount} selectable words extracted cleanly (${Math.round(charsPerPage)} chars/page).`,
      weight: 35,
    },
    {
      id: 'file-size',
      label: 'Portal File Size (≤ 2 MB)',
      passed: sizeOk,
      detail: sizeOk
        ? `${(params.byteSize / 1024).toFixed(1)} KB is safely under standard 2 MB ATS portal limits.`
        : `${(params.byteSize / (1024 * 1024)).toFixed(2)} MB exceeds the 2 MB limit on many job portals.`,
      weight: 15,
    },
    {
      id: 'contact-info',
      label: 'Extractable Contact Details',
      passed: hasContact,
      detail: hasContact
        ? `Detected ${[hasEmail ? 'email' : null, hasPhone ? 'phone' : null].filter(Boolean).join(' & ')} in selectable text.`
        : 'No selectable email or phone number detected. Avoid putting contact info inside images or vector icons.',
      weight: 20,
    },
    {
      id: 'sections',
      label: 'Standard ATS Section Headings',
      passed: hasStructuredSections,
      detail: hasStructuredSections
        ? `Detected standard headings: ${matchedSections.join(', ')}.`
        : 'Few standard resume headings (Experience, Education, Skills, Projects) were found.',
      weight: 15,
    },
    {
      id: 'page-length',
      label: 'Concise Page Length (1–3 Pages)',
      passed: pageCountOk,
      detail: pageCountOk
        ? `${params.pageCount} page${params.pageCount === 1 ? '' : 's'} — optimal length for recruiter & ATS screening.`
        : `${params.pageCount} pages — consider trimming to 1–2 pages for sharper ATS relevance.`,
      weight: 5,
    },
    {
      id: 'metadata-hygiene',
      label: 'Zero Hidden Metadata Leaks',
      passed: metadataClean,
      detail: metadataClean
        ? 'No hidden Author, Creator, Producer, or Keyword metadata detected.'
        : `Hidden metadata present (${leakedMetaKeys.join(', ')}). Run Scrub Metadata before submitting.`,
      weight: 10,
    },
  ];

  const score = checks.reduce((sum, c) => sum + (c.passed ? c.weight : 0), 0);
  const grade: ResumeAtsReport['grade'] =
    score >= 85 ? 'Excellent' : score >= 70 ? 'Good' : score >= 45 ? 'Needs Work' : 'ATS Risk';

  const recommendations: string[] = [];
  if (isImageOnlyScan) {
    recommendations.push(
      'Export your resume directly as a text-based PDF from Word, Google Docs, or LaTeX instead of scanning or screenshotting it.'
    );
  }
  if (!sizeOk) {
    recommendations.push(
      'Run PocketPDF Optimize or Target Size Compress (<500 KB) to keep attachments well under 2 MB.'
    );
  }
  if (!metadataClean) {
    recommendations.push(
      'Use PocketPDF Scrub Metadata to strip hidden author/software fingerprints before emailing recruiters.'
    );
  }
  if (!hasContact) {
    recommendations.push(
      'Place your email address and phone number as plain selectable text near the top of page 1.'
    );
  }
  if (!hasStructuredSections && !isImageOnlyScan) {
    recommendations.push(
      'Use standard section labels like Experience, Education, Projects, and Skills so ATS parsers categorize entries reliably.'
    );
  }

  return {
    score,
    grade,
    isImageOnlyScan,
    selectableCharCount,
    wordCount,
    checks,
    recommendations,
  };
}

export interface DiffLine {
  type: 'unchanged' | 'added' | 'removed';
  text: string;
  lineA?: number;
  lineB?: number;
}

export interface NumericChange {
  removedAmount: string;
  addedAmount: string;
  lineContextRemoved: string;
  lineContextAdded: string;
}

export interface PdfTextDiffResult {
  lines: DiffLine[];
  addedCount: number;
  removedCount: number;
  unchangedCount: number;
  similarityPercent: number;
  numericChanges: NumericChange[];
}

const AMOUNT_PATTERN =
  /(?:(?:₹|Rs\.?|\$|€|£)\s?\d[\d,]*(?:\.\d+)?|\b\d[\d,]*(?:\.\d+)?\s?%|\b\d[\d,]*(?:\.\d+)?\s?(?:INR|USD|EUR|GBP|Lakhs?|Crores?)\b|\b\d{1,3}(?:,\d{2,3})+(?:\.\d+)?\b|\b\d+\.\d+\b)/gi;

function extractAmounts(line: string): string[] {
  return Array.from(line.matchAll(AMOUNT_PATTERN), (m) => m[0].trim());
}

/**
 * 3. Compute line-by-line diff, similarity %, and altered currency/numeric amounts between two PDF text extractions.
 */
export function computePdfTextDiff(textA: string, textB: string): PdfTextDiffResult {
  const splitClean = (raw: string) =>
    raw
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((l) => l.trimEnd())
      .filter((l, idx, arr) => l.length > 0 || (idx > 0 && idx < arr.length - 1));

  const a = splitClean(textA);
  const b = splitClean(textB);
  const m = a.length;
  const n = b.length;

  // Compute LCS DP table for accurate minimal diff
  const dp: Uint32Array[] = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));
  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
  }

  const lines: DiffLine[] = [];
  let i = 0;
  let j = 0;
  let addedCount = 0;
  let removedCount = 0;
  let unchangedCount = 0;

  while (i < m && j < n) {
    if (a[i] === b[j]) {
      lines.push({ type: 'unchanged', text: a[i], lineA: i + 1, lineB: j + 1 });
      unchangedCount += 1;
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      lines.push({ type: 'removed', text: a[i], lineA: i + 1 });
      removedCount += 1;
      i += 1;
    } else {
      lines.push({ type: 'added', text: b[j], lineB: j + 1 });
      addedCount += 1;
      j += 1;
    }
  }
  while (i < m) {
    lines.push({ type: 'removed', text: a[i], lineA: i + 1 });
    removedCount += 1;
    i += 1;
  }
  while (j < n) {
    lines.push({ type: 'added', text: b[j], lineB: j + 1 });
    addedCount += 1;
    j += 1;
  }

  const totalBasis = Math.max(1, unchangedCount * 2 + addedCount + removedCount);
  const similarityPercent =
    m === 0 && n === 0 ? 100 : Number((((unchangedCount * 2) / totalBasis) * 100).toFixed(1));

  // Detect altered currency/numeric amounts across adjacent removed/added hunks
  const numericChanges: NumericChange[] = [];
  let idx = 0;
  while (idx < lines.length) {
    if (lines[idx].type !== 'removed') {
      idx += 1;
      continue;
    }
    const removedHunk: DiffLine[] = [];
    while (idx < lines.length && lines[idx].type === 'removed') {
      removedHunk.push(lines[idx]);
      idx += 1;
    }
    const addedHunk: DiffLine[] = [];
    while (idx < lines.length && lines[idx].type === 'added') {
      addedHunk.push(lines[idx]);
      idx += 1;
    }

    const pairCount = Math.min(removedHunk.length, addedHunk.length);
    for (let k = 0; k < pairCount; k += 1) {
      const remAmounts = extractAmounts(removedHunk[k].text);
      const addAmounts = extractAmounts(addedHunk[k].text);
      const maxAmt = Math.min(remAmounts.length, addAmounts.length);
      for (let p = 0; p < maxAmt; p += 1) {
        if (remAmounts[p] !== addAmounts[p]) {
          numericChanges.push({
            removedAmount: remAmounts[p],
            addedAmount: addAmounts[p],
            lineContextRemoved: removedHunk[k].text,
            lineContextAdded: addedHunk[k].text,
          });
        }
      }
    }
  }

  return {
    lines,
    addedCount,
    removedCount,
    unchangedCount,
    similarityPercent,
    numericChanges,
  };
}

export interface SpatialTextLine {
  text: string;
  fontSize: number;
}

export interface SpatialTextPage {
  pageNumber: number;
  lines: SpatialTextLine[];
}

/**
 * 4. Convert spatial PDF text lines (with font sizes) into clean structured Markdown (.md).
 */
export function formatExtractedTextToMarkdown(pages: SpatialTextPage[]): string {
  const allFontSizes: number[] = [];
  for (const page of pages) {
    for (const line of page.lines) {
      if (line.text.trim().length > 0 && line.fontSize > 0) {
        allFontSizes.push(line.fontSize);
      }
    }
  }

  // Median font size represents body text reliably even when headings or footnotes exist
  allFontSizes.sort((a, b) => a - b);
  const bodySize =
    allFontSizes.length > 0 ? allFontSizes[Math.floor(allFontSizes.length / 2)] : 11;

  const pageBlocks: string[] = [];

  for (const page of pages) {
    const outLines: string[] = [];
    for (const rawLine of page.lines) {
      const text = rawLine.text.replace(/\s+/g, ' ').trim();
      if (!text) continue;

      const ratio = bodySize > 0 ? rawLine.fontSize / bodySize : 1;
      const isBullet = /^[•▪◦●■\-–—*]\s+/.test(text);

      if (!isBullet && ratio >= 1.55 && text.length <= 120) {
        outLines.push(`# ${text}`);
      } else if (!isBullet && ratio >= 1.28 && text.length <= 120) {
        outLines.push(`## ${text}`);
      } else if (!isBullet && ratio >= 1.14 && text.length <= 100) {
        outLines.push(`### ${text}`);
      } else if (isBullet) {
        outLines.push(`- ${text.replace(/^[•▪◦●■\-–—*]\s+/, '')}`);
      } else {
        outLines.push(text);
      }
    }

    if (outLines.length > 0) {
      pageBlocks.push(outLines.join('\n\n'));
    }
  }

  return pageBlocks.join('\n\n---\n\n');
}

export interface PostRedactionVerification {
  clean: boolean;
  checkedCount: number;
  leakedTerms: Array<{ term: string; occurrences: number }>;
}

/**
 * 5. Verify 0 remaining matches of redacted terms exist in the output PDF text stream.
 */
export function verifyPostRedactionClean(
  extractedText: string,
  redactedTerms: string[]
): PostRedactionVerification {
  const normalizedText = extractedText.toLowerCase();
  const compactText = normalizedText.replace(/[\s-]+/g, '');
  const uniqueTerms = Array.from(
    new Set(redactedTerms.map((t) => t.trim()).filter((t) => t.length > 0))
  );

  const leakedTerms: Array<{ term: string; occurrences: number }> = [];

  for (const term of uniqueTerms) {
    const normTerm = term.toLowerCase();
    const compactTerm = normTerm.replace(/[\s-]+/g, '');

    let count = 0;
    let idx = normalizedText.indexOf(normTerm);
    while (idx !== -1) {
      count += 1;
      idx = normalizedText.indexOf(normTerm, idx + normTerm.length);
    }

    // Also verify spacing/hyphen-collapsed numeric/ID matches (e.g. Aadhaar/PAN/card digits)
    if (count === 0 && compactTerm.length >= 6) {
      let cIdx = compactText.indexOf(compactTerm);
      while (cIdx !== -1) {
        count += 1;
        cIdx = compactText.indexOf(compactTerm, cIdx + compactTerm.length);
      }
    }

    if (count > 0) {
      leakedTerms.push({ term, occurrences: count });
    }
  }

  return {
    clean: leakedTerms.length === 0,
    checkedCount: uniqueTerms.length,
    leakedTerms,
  };
}
