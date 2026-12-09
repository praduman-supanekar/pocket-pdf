import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

// ============================================================================
// 1. Spatial PDF Table -> CSV / JSON Extractor
// ============================================================================

export interface TableSpatialCellInput {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
}

export interface ExtractedTable {
  pageNumber: number;
  tableIndex: number;
  columnCount: number;
  rowCount: number;
  headers: string[];
  rows: string[][];
}

/**
 * Reconstructs structured tables from spatial PDF text items (from pdfjs-dist)
 * by grouping visual rows on Y-baseline proximity and clustering X column anchors.
 */
export function extractTablesFromSpatialPages(
  pages: Array<{ pageNumber: number; items: TableSpatialCellInput[] }>
): ExtractedTable[] {
  const tables: ExtractedTable[] = [];

  for (const page of pages) {
    const cleanItems = page.items
      .filter((it) => it.text && it.text.trim().length > 0)
      .sort((a, b) => {
        if (Math.abs(b.y - a.y) > Math.max(a.fontSize, b.fontSize) * 0.45) {
          return b.y - a.y;
        }
        return a.x - b.x;
      });

    if (cleanItems.length < 4) continue;

    // 1. Group items into horizontal rows by baseline Y
    const rawRows: Array<{ y: number; fontSize: number; cells: TableSpatialCellInput[] }> = [];
    for (const item of cleanItems) {
      const prev = rawRows[rawRows.length - 1];
      if (prev && Math.abs(prev.y - item.y) <= Math.max(prev.fontSize, item.fontSize) * 0.55) {
        prev.cells.push(item);
        prev.fontSize = Math.max(prev.fontSize, item.fontSize);
      } else {
        rawRows.push({ y: item.y, fontSize: item.fontSize, cells: [item] });
      }
    }

    // 2. Merge adjacent tokens within the same cell (small horizontal gap <= 1.15 * fontSize)
    const segmentedRows = rawRows.map((row) => {
      const sorted = [...row.cells].sort((a, b) => a.x - b.x);
      const merged: Array<{ x: number; endX: number; text: string }> = [];
      for (const token of sorted) {
        const last = merged[merged.length - 1];
        const gap = last ? token.x - last.endX : Infinity;
        if (last && gap <= Math.max(10, token.fontSize * 1.15)) {
          const sep = gap > token.fontSize * 0.18 && !last.text.endsWith(' ') ? ' ' : '';
          last.text = `${last.text}${sep}${token.text.trim()}`;
          last.endX = Math.max(last.endX, token.x + token.width);
        } else {
          merged.push({
            x: token.x,
            endX: token.x + token.width,
            text: token.text.trim(),
          });
        }
      }
      return { y: row.y, cells: merged };
    });

    // 3. Identify contiguous runs of multi-column rows (>= 2 cells) as candidate tables
    let run: typeof segmentedRows = [];
    let tableCounter = 0;

    const flushRun = () => {
      if (run.length < 2) {
        run = [];
        return;
      }

      // Cluster column X anchors across all cells in this run
      const allXs = run
        .flatMap((r) => r.cells.map((c) => c.x))
        .sort((a, b) => a - b);

      const anchors: number[] = [];
      for (const x of allXs) {
        const lastAnchor = anchors[anchors.length - 1];
        if (lastAnchor === undefined || x - lastAnchor > 26) {
          anchors.push(x);
        }
      }

      if (anchors.length < 2) {
        run = [];
        return;
      }

      const matrix = run.map((r) => {
        const cols = Array.from({ length: anchors.length }, () => '');
        for (const cell of r.cells) {
          let bestCol = 0;
          let bestDist = Infinity;
          for (let c = 0; c < anchors.length; c += 1) {
            const dist = Math.abs(cell.x - anchors[c]);
            if (dist < bestDist) {
              bestDist = dist;
              bestCol = c;
            }
          }
          cols[bestCol] = cols[bestCol] ? `${cols[bestCol]} ${cell.text}` : cell.text;
        }
        return cols;
      });

      // Prune completely empty columns
      const activeColIndices = anchors
        .map((_, idx) => idx)
        .filter((idx) => matrix.some((row) => row[idx].trim().length > 0));

      if (activeColIndices.length >= 2) {
        const compact = matrix.map((row) => activeColIndices.map((idx) => row[idx].trim()));
        const [headers, ...bodyRows] = compact;
        if (bodyRows.length >= 1) {
          tableCounter += 1;
          tables.push({
            pageNumber: page.pageNumber,
            tableIndex: tableCounter,
            columnCount: headers.length,
            rowCount: bodyRows.length,
            headers,
            rows: bodyRows,
          });
        }
      }
      run = [];
    };

    for (const row of segmentedRows) {
      if (row.cells.length >= 2) {
        run.push(row);
      } else {
        flushRun();
      }
    }
    flushRun();
  }

  return tables;
}

/**
 * Serializes an ExtractedTable into RFC-4180 compliant CSV.
 */
export function tableToCsv(table: ExtractedTable): string {
  const escapeCell = (val: string) => {
    const clean = val.replace(/\r?\n/g, ' ');
    if (/[",]/.test(clean)) {
      return `"${clean.replace(/"/g, '""')}"`;
    }
    return clean;
  };
  const allRows = [table.headers, ...table.rows];
  return allRows.map((row) => row.map(escapeCell).join(',')).join('\n');
}

/**
 * Generates a realistic 1-page offline Demo Financial Ledger PDF with two crisp tables
 * so users can 1-tap test PDF Table -> CSV / JSON extraction offline.
 */
export async function createDemoFinancialTablePdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle('Demo Quarterly Expense & Bank Ledger');
  doc.setAuthor('PocketPDF Demo Fixture');
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  const page = doc.addPage([595.28, 841.89]);
  page.drawRectangle({ x: 44, y: 782, width: 507, height: 3.5, color: rgb(0.02, 0.71, 0.83) });
  page.drawText('QUARTERLY EXPENSE & BANK LEDGER (DEMO)', {
    x: 44,
    y: 754,
    size: 16,
    font: bold,
    color: rgb(0.06, 0.09, 0.16),
  });
  page.drawText('Generated locally offline to verify spatial table extraction to CSV and JSON.', {
    x: 44,
    y: 734,
    size: 10,
    font: regular,
    color: rgb(0.35, 0.42, 0.52),
  });

  const colXs = [44, 134, 304, 412, 492];
  const rows = [
    ['Date', 'Description', 'Category', 'Ref ID', 'Amount (INR)'],
    ['2026-04-02', 'Cloud Backup Storage', 'Infrastructure', 'TXN-8801', 'Rs. 1,450.00'],
    ['2026-04-07', 'Hardware SSD Upgrade', 'Equipment', 'TXN-8809', 'Rs. 6,800.00'],
    ['2026-04-12', 'Domain Renewal (.org)', 'Operations', 'TXN-8814', 'Rs. 1,120.00'],
    ['2026-04-18', 'Fiber Broadband Bill', 'Utilities', 'TXN-8827', 'Rs. 999.00'],
    ['2026-04-25', 'Security Audit Filing', 'Compliance', 'TXN-8841', 'Rs. 12,500.00'],
  ];

  let y = 692;
  rows.forEach((row, rIdx) => {
    if (rIdx === 0) {
      page.drawRectangle({ x: 40, y: y - 5, width: 515, height: 22, color: rgb(0.92, 0.95, 0.98) });
    }
    row.forEach((cell, cIdx) => {
      page.drawText(cell, {
        x: colXs[cIdx],
        y,
        size: rIdx === 0 ? 10.5 : 10,
        font: rIdx === 0 ? bold : regular,
        color: rIdx === 0 ? rgb(0.05, 0.09, 0.17) : rgb(0.18, 0.23, 0.31),
      });
    });
    y -= 26;
  });

  page.drawText('Department Budget Summary', {
    x: 44,
    y: 500,
    size: 13,
    font: bold,
    color: rgb(0.06, 0.09, 0.16),
  });

  const sumCols = [44, 210, 350, 470];
  const sumRows = [
    ['Department', 'Allocated', 'Spent', 'Status'],
    ['Engineering', 'Rs. 50,000', 'Rs. 21,869', 'On Track'],
    ['Security', 'Rs. 25,000', 'Rs. 12,500', 'Verified'],
    ['Operations', 'Rs. 15,000', 'Rs. 2,119', 'Under Budget'],
  ];
  let sy = 468;
  sumRows.forEach((row, rIdx) => {
    row.forEach((cell, cIdx) => {
      page.drawText(cell, {
        x: sumCols[cIdx],
        y: sy,
        size: 10,
        font: rIdx === 0 ? bold : regular,
        color: rgb(0.1, 0.14, 0.22),
      });
    });
    sy -= 24;
  });

  return doc.save();
}

// ============================================================================
// 2. Blank & Duplicate Page Perceptual Detector
// ============================================================================

export interface BlankPageAnalysis {
  inkRatio: number; // 0..1 fraction of pixels darker than light-paper threshold
  isBlank: boolean;
  perceptualHash: string; // 64-char hex/bitstring representing 16x16 mean-thresholded fingerprint
}

/**
 * Computes non-white ink pixel ratio (for blank-page detection) and a 16x16 perceptual
 * average hash (for duplicate scanned page detection) directly from RGBA pixel bytes.
 */
export function analyzePageRgbaForBlankAndHash(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  blankInkThreshold = 0.0035
): BlankPageAnalysis {
  const totalPixels = Math.max(1, width * height);
  let inkPixels = 0;

  // 16x16 grid buckets for perceptual hash
  const grid = 16;
  const bucketSum = new Float64Array(grid * grid);
  const bucketCount = new Uint32Array(grid * grid);

  for (let y = 0; y < height; y += 1) {
    const gy = Math.min(grid - 1, Math.floor((y / height) * grid));
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 4;
      const r = rgba[idx] ?? 255;
      const g = rgba[idx + 1] ?? 255;
      const b = rgba[idx + 2] ?? 255;
      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;

      // Anything noticeably darker than scanner paper white counts as ink
      if (luma < 238) {
        inkPixels += 1;
      }

      const gx = Math.min(grid - 1, Math.floor((x / width) * grid));
      const bIdx = gy * grid + gx;
      bucketSum[bIdx] += luma;
      bucketCount[bIdx] += 1;
    }
  }

  const means = new Float64Array(grid * grid);
  let totalMean = 0;
  for (let i = 0; i < grid * grid; i += 1) {
    means[i] = bucketCount[i] > 0 ? bucketSum[i] / bucketCount[i] : 255;
    totalMean += means[i];
  }
  const avg = totalMean / (grid * grid);

  let bits = '';
  for (let i = 0; i < grid * grid; i += 1) {
    bits += means[i] < avg - 1.5 ? '1' : '0';
  }

  const inkRatio = Number((inkPixels / totalPixels).toFixed(5));
  return {
    inkRatio,
    isBlank: inkRatio <= blankInkThreshold,
    perceptualHash: bits,
  };
}

export function computeBitHashHammingDistance(hashA: string, hashB: string): number {
  const len = Math.min(hashA.length, hashB.length);
  let dist = Math.abs(hashA.length - hashB.length);
  for (let i = 0; i < len; i += 1) {
    if (hashA[i] !== hashB[i]) dist += 1;
  }
  return dist;
}

/**
 * Generates a 5-page Demo Messy Scanner PDF:
 * P1: Cover Contract, P2: Blank Sheet, P3: Terms & Conditions, P4: Exact Duplicate of P1, P5: Signature Sheet.
 */
export async function createDemoBlankAndDupPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle('Demo Messy Scanner Stack (With Blank & Duplicate)');
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  const drawContractPage = (title: string, body: string) => {
    const p = doc.addPage([595.28, 841.89]);
    p.drawRectangle({ x: 48, y: 760, width: 499, height: 8, color: rgb(0.02, 0.65, 0.8) });
    p.drawText(title, { x: 48, y: 710, size: 20, font: bold, color: rgb(0.06, 0.1, 0.18) });
    p.drawText(body, { x: 48, y: 665, size: 12, font: regular, color: rgb(0.2, 0.25, 0.32) });
    p.drawRectangle({ x: 48, y: 500, width: 499, height: 110, borderColor: rgb(0.3, 0.4, 0.5), borderWidth: 1.5 });
    p.drawText('PocketPDF Scanner Test Fixture — Deterministic Vector Content', {
      x: 64,
      y: 550,
      size: 13,
      font: bold,
      color: rgb(0.1, 0.15, 0.25),
    });
  };

  // Page 1: Original Cover
  drawContractPage('SERVICE AGREEMENT — COVER SHEET', 'Client: Acme Logistics Pvt. Ltd. | Contract ID: AGR-2026-09');
  // Page 2: Completely Blank Scanner Back-Side
  doc.addPage([595.28, 841.89]);
  // Page 3: Unique Terms Page
  const p3 = doc.addPage([595.28, 841.89]);
  p3.drawText('SECTION 2: TERMS & DELIVERY SCHEDULE', {
    x: 48,
    y: 740,
    size: 17,
    font: bold,
    color: rgb(0.06, 0.1, 0.18),
  });
  for (let i = 0; i < 8; i += 1) {
    p3.drawText(`Clause 2.${i + 1}: All deliverables are verified locally with zero third-party transfers.`, {
      x: 48,
      y: 690 - i * 32,
      size: 11,
      font: regular,
      color: rgb(0.2, 0.25, 0.34),
    });
  }
  // Page 4: Duplicate of Page 1 (accidental scanner double-feed)
  drawContractPage('SERVICE AGREEMENT — COVER SHEET', 'Client: Acme Logistics Pvt. Ltd. | Contract ID: AGR-2026-09');
  // Page 5: Final Sign-Off Page
  const p5 = doc.addPage([595.28, 841.89]);
  p5.drawText('FINAL EXECUTION & SIGN-OFF', {
    x: 48,
    y: 720,
    size: 18,
    font: bold,
    color: rgb(0.06, 0.1, 0.18),
  });
  p5.drawRectangle({ x: 48, y: 200, width: 220, height: 1.5, color: rgb(0.1, 0.1, 0.1) });
  p5.drawText('Authorized Signatory', { x: 48, y: 180, size: 11, font: regular, color: rgb(0.25, 0.3, 0.38) });

  return doc.save();
}

// ============================================================================
// 3. Grayscale & Ink-Saver Print RGBA Pixel Processor
// ============================================================================

export type GrayscalePrintMode = 'grayscale' | 'ink-saver' | 'high-contrast-bw';

/**
 * Mutates an RGBA buffer in-place into crisp Grayscale, Ink-Saver (background whitened to pure #FFF),
 * or High-Contrast Monochrome B&W for low-cost printing and smaller file sizes.
 */
export function applyGrayscalePrintFilterToRgba(
  rgba: Uint8ClampedArray,
  mode: GrayscalePrintMode
): { pixelsProcessed: number; whitenedBackgroundPixels: number } {
  const pixelsProcessed = Math.floor(rgba.length / 4);
  let whitenedBackgroundPixels = 0;

  for (let i = 0; i < rgba.length; i += 4) {
    const r = rgba[i];
    const g = rgba[i + 1];
    const b = rgba[i + 2];
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;

    let out = luma;
    if (mode === 'ink-saver') {
      if (luma >= 205) {
        out = 255;
        whitenedBackgroundPixels += 1;
      } else {
        // Slightly lighten mid-tones to save ~30% toner while keeping dark text legible
        out = Math.min(255, Math.round(luma * 0.85 + 24));
      }
    } else if (mode === 'high-contrast-bw') {
      if (luma >= 182) {
        out = 255;
        whitenedBackgroundPixels += 1;
      } else {
        out = 0;
      }
    } else {
      out = Math.round(luma);
    }

    rgba[i] = out;
    rgba[i + 1] = out;
    rgba[i + 2] = out;
  }

  return { pixelsProcessed, whitenedBackgroundPixels };
}

// ============================================================================
// 4. Deterministic Regex Pattern Extractor & Redaction Term Builder
// ============================================================================

export interface RegexPreset {
  id: string;
  label: string;
  pattern: string;
  flags: string;
  description: string;
}

export const REGEX_PRESETS: RegexPreset[] = [
  {
    id: 'gstin',
    label: 'Indian GSTIN',
    pattern: '\\b\\d{2}[A-Z]{5}\\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\\b',
    flags: 'g',
    description: '15-character Indian Goods & Services Tax Identification Numbers',
  },
  {
    id: 'currency',
    label: 'Currency Amounts',
    pattern: '(?:Rs\\.?|INR|₹|\\$|€|£)\\s*\\d[\\d,]*(?:\\.\\d{1,2})?',
    flags: 'gi',
    description: 'Invoice totals, fees, and monetary values',
  },
  {
    id: 'mobile',
    label: 'Indian Mobile',
    pattern: '(?:\\+91[\\s-]?)?[6-9]\\d{9}\\b',
    flags: 'g',
    description: '10-digit Indian phone numbers with optional +91 prefix',
  },
  {
    id: 'email',
    label: 'Email Addresses',
    pattern: '[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}',
    flags: 'g',
    description: 'Contact and corporate email addresses',
  },
  {
    id: 'urls',
    label: 'Web URLs',
    pattern: 'https?:\\/\\/[^\\s)<>"\']+',
    flags: 'gi',
    description: 'HTTP and HTTPS links embedded in text',
  },
  {
    id: 'dates',
    label: 'Dates (YYYY-MM-DD / DD/MM/YYYY)',
    pattern: '\\b(?:\\d{4}-\\d{2}-\\d{2}|\\d{2}[/-]\\d{2}[/-]\\d{4})\\b',
    flags: 'g',
    description: 'Structured calendar dates across contracts and invoices',
  },
];

export interface RegexMatchEntry {
  value: string;
  pageNumber: number;
  count: number;
}

export interface RegexExtractionReport {
  pattern: string;
  flags: string;
  totalMatches: number;
  uniqueValues: string[];
  entries: RegexMatchEntry[];
}

/**
 * Executes a user or preset regular expression across per-page extracted text safely
 * (guards against empty patterns, invalid syntax, and zero-length infinite loops).
 */
export function extractRegexMatchesFromPages(
  pages: Array<{ pageNumber: number; text: string }>,
  pattern: string,
  flags = 'gi'
): RegexExtractionReport {
  const cleanPattern = pattern.trim();
  if (!cleanPattern) {
    throw new Error('Regular expression pattern cannot be empty.');
  }
  if (cleanPattern.length > 300) {
    throw new Error('Pattern length cannot exceed 300 characters.');
  }

  const safeFlags = Array.from(
    new Set(['g', ...flags.replace(/[^gimsu]/g, '').split('')])
  ).join('');

  let regex: RegExp;
  try {
    regex = new RegExp(cleanPattern, safeFlags);
  } catch (err) {
    throw new Error(
      `Invalid regular expression: ${err instanceof Error ? err.message : 'syntax error'}`
    );
  }

  const entryMap = new Map<string, RegexMatchEntry>();
  const uniqueSet = new Set<string>();
  let totalMatches = 0;

  for (const page of pages) {
    regex.lastIndex = 0;
    let m: RegExpExecArray | null;
    let guard = 0;
    while ((m = regex.exec(page.text)) !== null && guard < 2000) {
      guard += 1;
      const val = m[0].trim();
      if (val.length === 0) {
        regex.lastIndex += 1;
        continue;
      }
      totalMatches += 1;
      uniqueSet.add(val);
      const key = `${page.pageNumber}::${val}`;
      const existing = entryMap.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        entryMap.set(key, { value: val, pageNumber: page.pageNumber, count: 1 });
      }
    }
  }

  return {
    pattern: cleanPattern,
    flags: safeFlags,
    totalMatches,
    uniqueValues: Array.from(uniqueSet),
    entries: Array.from(entryMap.values()),
  };
}
