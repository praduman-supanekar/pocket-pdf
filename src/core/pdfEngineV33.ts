import { unzlibSync } from 'fflate';
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  PDFStream,
  PDFString,
  StandardFonts,
  rgb,
} from 'pdf-lib';
import { computeSha256 } from './privacyProof';
import { packFilesToZip } from './zipUtils';

// ============================================================================
// 1. PDF Attachments Vault (/EmbeddedFiles)
// ============================================================================

export interface PdfAttachmentInfo {
  name: string;
  mimeType: string;
  description: string;
  sizeBytes: number;
  sha256: string;
  bytes: Uint8Array;
}

export interface PdfAttachmentsInspection {
  count: number;
  totalBytes: number;
  items: PdfAttachmentInfo[];
  zipBytes: Uint8Array | null;
}

function decodePdfStringValue(val: unknown): string {
  if (val instanceof PDFString || val instanceof PDFHexString) {
    return val.decodeText();
  }
  if (val instanceof PDFName) {
    return val.decodeText();
  }
  return '';
}

function inflateIfFlate(stream: PDFRawStream | PDFStream): Uint8Array {
  const raw = stream instanceof PDFRawStream ? stream.contents : stream.getContents();
  const filter = stream.dict.get(PDFName.of('Filter'))?.toString() ?? '';
  if (filter.includes('FlateDecode')) {
    try {
      return unzlibSync(raw);
    } catch {
      return raw;
    }
  }
  return raw;
}

/**
 * Inspects and extracts all ISO 32000 /EmbeddedFiles attachments inside a PDF,
 * returning decoded file bytes, SHA-256 digests, and an optional ZIP archive.
 */
export async function inspectPdfAttachments(
  buffer: Uint8Array
): Promise<PdfAttachmentsInspection> {
  const doc = await PDFDocument.load(buffer, { ignoreEncryption: true, updateMetadata: false });
  const catalogNames = doc.catalog.lookup(PDFName.of('Names'));
  const items: PdfAttachmentInfo[] = [];

  if (catalogNames instanceof PDFDict) {
    const efTree = catalogNames.lookup(PDFName.of('EmbeddedFiles'));

    const collectFromNode = async (node: unknown) => {
      const dict = node instanceof PDFRef ? doc.context.lookup(node) : node;
      if (!(dict instanceof PDFDict)) return;

      const namesArr = dict.lookup(PDFName.of('Names'));
      if (namesArr instanceof PDFArray) {
        for (let i = 0; i + 1 < namesArr.size(); i += 2) {
          const keyName = decodePdfStringValue(namesArr.get(i));
          const fileSpec = doc.context.lookup(namesArr.get(i + 1));
          if (!(fileSpec instanceof PDFDict)) continue;

          const uf = decodePdfStringValue(fileSpec.lookup(PDFName.of('UF')));
          const f = decodePdfStringValue(fileSpec.lookup(PDFName.of('F')));
          const desc = decodePdfStringValue(fileSpec.lookup(PDFName.of('Desc')));
          const efDict = fileSpec.lookup(PDFName.of('EF'));
          if (!(efDict instanceof PDFDict)) continue;

          const efStreamObj =
            efDict.lookup(PDFName.of('UF')) ?? efDict.lookup(PDFName.of('F'));
          if (!(efStreamObj instanceof PDFRawStream || efStreamObj instanceof PDFStream)) {
            continue;
          }

          const fileBytes = inflateIfFlate(efStreamObj);
          const subtypeRaw = efStreamObj.dict.get(PDFName.of('Subtype'))?.toString() ?? '';
          const mimeType = subtypeRaw
            ? subtypeRaw.replace(/^\//, '').replace(/#2F/gi, '/')
            : 'application/octet-stream';
          const resolvedName = (uf || f || keyName || `attachment-${items.length + 1}.bin`).trim();
          const digest = await computeSha256(fileBytes);

          items.push({
            name: resolvedName,
            mimeType,
            description: desc,
            sizeBytes: fileBytes.byteLength,
            sha256: digest,
            bytes: fileBytes,
          });
        }
      }

      const kids = dict.lookup(PDFName.of('Kids'));
      if (kids instanceof PDFArray) {
        for (let k = 0; k < kids.size(); k += 1) {
          await collectFromNode(kids.get(k));
        }
      }
    };

    if (efTree) {
      await collectFromNode(efTree);
    }
  }

  const totalBytes = items.reduce((s, it) => s + it.sizeBytes, 0);
  const zipBytes =
    items.length > 0
      ? packFilesToZip(items.map((it) => ({ name: it.name, bytes: it.bytes })))
      : null;

  return {
    count: items.length,
    totalBytes,
    items,
    zipBytes,
  };
}

export interface AttachmentInput {
  name: string;
  bytes: Uint8Array;
  mimeType?: string;
  description?: string;
}

/**
 * Embeds one or more arbitrary local files into a PDF's ISO 32000 /EmbeddedFiles vault.
 */
export async function attachFilesToPdf(
  buffer: Uint8Array,
  files: AttachmentInput[]
): Promise<{ bytes: Uint8Array; attachedCount: number }> {
  if (files.length === 0) {
    throw new Error('Choose at least one file to attach.');
  }
  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  const now = new Date();
  for (const file of files) {
    const cleanName = file.name.trim() || 'attachment.bin';
    await doc.attach(file.bytes, cleanName, {
      mimeType: file.mimeType || 'application/octet-stream',
      description: file.description || `Attached locally via PocketPDF`,
      creationDate: now,
      modificationDate: now,
    });
  }
  const outBytes = await doc.save({ useObjectStreams: true });
  return { bytes: outBytes, attachedCount: files.length };
}

/**
 * Strips all /EmbeddedFiles attachments cleanly from the PDF catalog and rebuilds the document.
 */
export async function stripAllPdfAttachments(
  buffer: Uint8Array
): Promise<{ bytes: Uint8Array; removedCount: number }> {
  const before = await inspectPdfAttachments(buffer);
  const src = await PDFDocument.load(buffer, { updateMetadata: false });
  const clean = await PDFDocument.create();
  const copied = await clean.copyPages(src, src.getPageIndices());
  for (const p of copied) clean.addPage(p);

  const title = src.getTitle();
  if (title) clean.setTitle(title);

  const outBytes = await clean.save({ useObjectStreams: true });
  return { bytes: outBytes, removedCount: before.count };
}

/**
 * Generates an offline Demo PDF containing 2 embedded attachments (JSON + TXT)
 * so users can 1-tap test inspecting, downloading, ZIP exporting, and stripping attachments.
 */
export async function createDemoAttachmentsPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle('Demo Compliance Dossier with Embedded Attachments');
  doc.setAuthor('PocketPDF Demo Fixture');
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  const page = doc.addPage([595.28, 841.89]);
  page.drawRectangle({ x: 48, y: 774, width: 499, height: 4, color: rgb(0.02, 0.71, 0.83) });
  page.drawText('COMPLIANCE DOSSIER WITH EMBEDDED ATTACHMENTS', {
    x: 48,
    y: 742,
    size: 16,
    font: bold,
    color: rgb(0.06, 0.09, 0.16),
  });
  page.drawText(
    'This offline demo PDF carries 2 ISO 32000 /EmbeddedFiles payloads inside its catalog.',
    {
      x: 48,
      y: 716,
      size: 11,
      font: regular,
      color: rgb(0.25, 0.3, 0.4),
    }
  );
  page.drawText('1. audit-summary.json — Structured compliance manifest', {
    x: 60,
    y: 682,
    size: 11,
    font: regular,
    color: rgb(0.15, 0.2, 0.3),
  });
  page.drawText('2. compliance-notes.txt — Plain-text verification notes', {
    x: 60,
    y: 660,
    size: 11,
    font: regular,
    color: rgb(0.15, 0.2, 0.3),
  });

  const enc = new TextEncoder();
  await doc.attach(
    enc.encode(
      JSON.stringify(
        {
          dossierId: 'AUD-2026-042',
          mode: '100% Offline Local Vault',
          verified: true,
          generatedBy: 'PocketPDF v3.3.0',
        },
        null,
        2
      )
    ),
    'audit-summary.json',
    {
      mimeType: 'application/json',
      description: 'Structured JSON compliance manifest',
    }
  );
  await doc.attach(
    enc.encode('PocketPDF Attachments Vault Demo\nZero bytes uploaded to external servers.\n'),
    'compliance-notes.txt',
    {
      mimeType: 'text/plain',
      description: 'Auditor verification notes',
    }
  );

  return doc.save({ useObjectStreams: true });
}

// ============================================================================
// 2. Zero-Dependency ISO/IEC 18004 QR Code Matrix Encoder + Vector PDF Stamper
// ============================================================================

export interface QrMatrixResult {
  version: number;
  size: number;
  modules: boolean[][];
  payload: string;
}

// GF(256) tables with primitive polynomial 0x11d (x^8 + x^4 + x^3 + x^2 + 1)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
}

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(ecCount: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < ecCount; i += 1) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsComputeRemainder(data: Uint8Array, ecCount: number): Uint8Array {
  const gen = rsGeneratorPoly(ecCount);
  const rem = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i += 1) {
    const factor = data[i] ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecCount - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecCount; j += 1) {
        rem[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return rem;
}

// ISO/IEC 18004 EC Level M parameters for Versions 1..6
const QR_VERSION_M_SPECS: Array<{
  version: number;
  totalDataBytes: number;
  ecPerBlock: number;
  blocks: number;
  alignments: number[];
}> = [
  { version: 1, totalDataBytes: 16, ecPerBlock: 10, blocks: 1, alignments: [] },
  { version: 2, totalDataBytes: 28, ecPerBlock: 16, blocks: 1, alignments: [6, 18] },
  { version: 3, totalDataBytes: 44, ecPerBlock: 26, blocks: 1, alignments: [6, 22] },
  { version: 4, totalDataBytes: 64, ecPerBlock: 18, blocks: 2, alignments: [6, 26] },
  { version: 5, totalDataBytes: 86, ecPerBlock: 24, blocks: 2, alignments: [6, 30] },
  { version: 6, totalDataBytes: 108, ecPerBlock: 16, blocks: 4, alignments: [6, 34] },
];

function computeFormatBits(ecLevelBits: number, maskId: number): number {
  const data = (ecLevelBits << 3) | maskId;
  let rem = data << 10;
  for (let i = 4; i >= 0; i -= 1) {
    if ((rem >> (i + 10)) & 1) {
      rem ^= 0x537 << i;
    }
  }
  return ((data << 10) | rem) ^ 0x5412;
}

/**
 * Deterministically encodes UTF-8 text (up to 106 bytes) into a standard ISO/IEC 18004
 * EC-Level-M QR code matrix using real GF(256) Reed-Solomon error correction.
 */
export function encodeQrMatrix(input: string): QrMatrixResult {
  const clean = input.trim();
  if (!clean) {
    throw new Error('QR payload text cannot be empty.');
  }
  const utf8 = new TextEncoder().encode(clean);
  // Byte-mode overhead is 4-bit mode + 8-bit length + up to 4-bit terminator = 2 bytes
  const spec = QR_VERSION_M_SPECS.find((s) => utf8.length <= s.totalDataBytes - 2);
  if (!spec) {
    throw new Error('QR payload exceeds 106 bytes (Version 6-M limit). Shorten the text or URL.');
  }

  // 1. Build byte-mode data bitstream
  const bits: number[] = [];
  const pushBits = (val: number, count: number) => {
    for (let i = count - 1; i >= 0; i -= 1) {
      bits.push((val >> i) & 1);
    }
  };
  pushBits(0b0100, 4); // Byte mode indicator
  pushBits(utf8.length, 8);
  for (const b of utf8) pushBits(b, 8);

  const maxBits = spec.totalDataBytes * 8;
  const termLen = Math.min(4, maxBits - bits.length);
  pushBits(0, termLen);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataBytes = new Uint8Array(spec.totalDataBytes);
  let byteIdx = 0;
  for (let i = 0; i < bits.length; i += 8) {
    let val = 0;
    for (let j = 0; j < 8; j += 1) val = (val << 1) | bits[i + j];
    dataBytes[byteIdx++] = val;
  }
  const padCycle = [0xec, 0x11];
  let padIdx = 0;
  while (byteIdx < spec.totalDataBytes) {
    dataBytes[byteIdx++] = padCycle[padIdx % 2];
    padIdx += 1;
  }

  // 2. Split into RS blocks & interleave codewords
  const blockDataLen = Math.floor(spec.totalDataBytes / spec.blocks);
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  for (let b = 0; b < spec.blocks; b += 1) {
    const slice = dataBytes.subarray(b * blockDataLen, (b + 1) * blockDataLen);
    dataBlocks.push(slice);
    ecBlocks.push(rsComputeRemainder(slice, spec.ecPerBlock));
  }

  const codewords: number[] = [];
  for (let i = 0; i < blockDataLen; i += 1) {
    for (let b = 0; b < spec.blocks; b += 1) codewords.push(dataBlocks[b][i]);
  }
  for (let i = 0; i < spec.ecPerBlock; i += 1) {
    for (let b = 0; b < spec.blocks; b += 1) codewords.push(ecBlocks[b][i]);
  }

  // 3. Allocate matrix & place fixed function patterns
  const size = spec.version * 4 + 17;
  const modules: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  const isFunc: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const setFunc = (r: number, c: number, dark: boolean) => {
    if (r >= 0 && r < size && c >= 0 && c < size) {
      modules[r][c] = dark;
      isFunc[r][c] = true;
    }
  };

  // Finder patterns + white separators
  const drawFinder = (topR: number, leftC: number) => {
    for (let dr = -1; dr <= 7; dr += 1) {
      for (let dc = -1; dc <= 7; dc += 1) {
        const r = topR + dr;
        const c = leftC + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const dist = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
        const dark = dist !== 2 && dist !== 4;
        setFunc(r, c, dark);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i += 1) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  // Alignment patterns (Versions 2..6)
  if (spec.alignments.length > 0) {
    for (const ar of spec.alignments) {
      for (const ac of spec.alignments) {
        if (isFunc[ar][ac]) continue;
        for (let dr = -2; dr <= 2; dr += 1) {
          for (let dc = -2; dc <= 2; dc += 1) {
            const d = Math.max(Math.abs(dr), Math.abs(dc));
            setFunc(ar + dr, ac + dc, d !== 1);
          }
        }
      }
    }
  }

  // Reserve format info strips + mandatory dark module
  for (let i = 0; i <= 8; i += 1) {
    if (i !== 6) {
      isFunc[8][i] = true;
      isFunc[i][8] = true;
    }
  }
  for (let i = size - 8; i < size; i += 1) {
    isFunc[8][i] = true;
    isFunc[i][8] = true;
  }
  setFunc(size - 8, 8, true);

  // 4. Zigzag data placement with mask pattern 0 ((r + c) % 2 === 0)
  const maskId = 0;
  let bitCursor = 0;
  const totalBits = codewords.length * 8;
  let upward = true;

  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step += 1) {
      const r = upward ? size - 1 - step : step;
      for (let dx = 0; dx < 2; dx += 1) {
        const c = right - dx;
        if (isFunc[r][c]) continue;
        let bit = false;
        if (bitCursor < totalBits) {
          bit = ((codewords[bitCursor >> 3] >> (7 - (bitCursor & 7))) & 1) === 1;
          bitCursor += 1;
        }
        const masked = (r + c) % 2 === 0 ? !bit : bit;
        modules[r][c] = masked;
      }
    }
    upward = !upward;
  }

  // 5. Write BCH(15,5) format bits for EC Level M (0b00) + mask 0
  const fmt = computeFormatBits(0b00, maskId);
  for (let i = 0; i <= 5; i += 1) modules[8][i] = ((fmt >> i) & 1) === 1;
  modules[8][7] = ((fmt >> 6) & 1) === 1;
  modules[8][8] = ((fmt >> 7) & 1) === 1;
  modules[7][8] = ((fmt >> 8) & 1) === 1;
  for (let i = 9; i < 15; i += 1) modules[14 - i][8] = ((fmt >> i) & 1) === 1;

  for (let i = 0; i < 8; i += 1) modules[8][size - 1 - i] = ((fmt >> i) & 1) === 1;
  for (let i = 8; i < 15; i += 1) modules[size - 15 + i][8] = ((fmt >> i) & 1) === 1;

  return { version: spec.version, size, modules, payload: clean };
}

export type QrBadgePosition = 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';
export type QrBadgePageScope = 'first' | 'last' | 'all';

export interface StampQrBadgeOptions {
  payload?: string; // If omitted, auto-builds POCKETPDF|SHA256:<digest>
  title?: string;
  position?: QrBadgePosition;
  pageScope?: QrBadgePageScope;
  qrSizePt?: number;
}

export interface StampQrBadgeResult {
  bytes: Uint8Array;
  payload: string;
  sourceSha256: string;
  stampedPages: number[];
  qrVersion: number;
}

/**
 * Draws a crisp vector QR verification badge (ISO/IEC 18004 vector rectangles + SHA-256 label)
 * directly onto selected PDF pages with infinite zoom clarity and zero external dependencies.
 */
export async function stampQrVerificationBadge(
  buffer: Uint8Array,
  options: StampQrBadgeOptions = {}
): Promise<StampQrBadgeResult> {
  const sourceSha256 = await computeSha256(buffer);
  const payload =
    options.payload && options.payload.trim().length > 0
      ? options.payload.trim()
      : `POCKETPDF|SHA256:${sourceSha256.slice(0, 32)}`;
  const qr = encodeQrMatrix(payload);

  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const mono = await doc.embedFont(StandardFonts.Courier);
  const pages = doc.getPages();
  const total = pages.length;

  const scope: QrBadgePageScope = options.pageScope ?? 'first';
  const targetIndices =
    scope === 'all'
      ? pages.map((_, idx) => idx)
      : scope === 'last'
        ? [Math.max(0, total - 1)]
        : [0];

  const qrSize = Math.min(110, Math.max(52, options.qrSizePt ?? 68));
  const quietModules = 2;
  const modSize = qrSize / (qr.size + quietModules * 2);
  const pad = 8;
  const labelW = 136;
  const boxW = qrSize + labelW + pad * 3;
  const boxH = qrSize + pad * 2;
  const margin = 24;
  const pos: QrBadgePosition = options.position ?? 'bottom-right';
  const badgeTitle = (options.title?.trim() || 'LOCAL VERIFICATION SEAL').slice(0, 26);

  for (const idx of targetIndices) {
    const page = pages[idx];
    const { width, height } = page.getSize();
    const boxX =
      pos === 'bottom-left' || pos === 'top-left' ? margin : Math.max(margin, width - boxW - margin);
    const boxY =
      pos === 'top-left' || pos === 'top-right' ? Math.max(margin, height - boxH - margin) : margin;

    // Crisp card background & border
    page.drawRectangle({
      x: boxX,
      y: boxY,
      width: boxW,
      height: boxH,
      color: rgb(0.99, 0.995, 1),
      borderColor: rgb(0.08, 0.14, 0.25),
      borderWidth: 0.9,
      opacity: 0.96,
    });

    // Vector QR modules
    const qrOriginX = boxX + pad + quietModules * modSize;
    const qrTopY = boxY + boxH - pad - quietModules * modSize;
    for (let r = 0; r < qr.size; r += 1) {
      for (let c = 0; c < qr.size; c += 1) {
        if (!qr.modules[r][c]) continue;
        page.drawRectangle({
          x: qrOriginX + c * modSize,
          y: qrTopY - (r + 1) * modSize,
          width: modSize + 0.08,
          height: modSize + 0.08,
          color: rgb(0.03, 0.05, 0.1),
        });
      }
    }

    // Metadata text block beside QR
    const textX = boxX + pad * 2 + qrSize;
    page.drawText(badgeTitle, {
      x: textX,
      y: boxY + boxH - 19,
      size: 7.5,
      font: bold,
      color: rgb(0.04, 0.09, 0.18),
    });
    page.drawText(`SHA256: ${sourceSha256.slice(0, 16)}`, {
      x: textX,
      y: boxY + boxH - 33,
      size: 7,
      font: mono,
      color: rgb(0.2, 0.28, 0.38),
    });
    page.drawText(payload.slice(0, 22), {
      x: textX,
      y: boxY + boxH - 45,
      size: 6.5,
      font: mono,
      color: rgb(0.32, 0.4, 0.5),
    });
    page.drawText(`QR v${qr.version}-M · Offline Vector`, {
      x: textX,
      y: boxY + 11,
      size: 6.5,
      font: mono,
      color: rgb(0.02, 0.52, 0.65),
    });
  }

  const outBytes = await doc.save({ useObjectStreams: true });
  return {
    bytes: outBytes,
    payload,
    sourceSha256,
    stampedPages: targetIndices.map((i) => i + 1),
    qrVersion: qr.version,
  };
}

// ============================================================================
// 3. Interactive AcroForm Field Builder
// ============================================================================

export type AcroFormBuilderFieldType = 'text' | 'checkbox' | 'dropdown';

export interface AcroFormFieldSpec {
  name: string;
  label: string;
  type: AcroFormBuilderFieldType;
  pageNumber: number; // 1-based
  x: number;
  y: number;
  width: number;
  height: number;
  defaultValue?: string | boolean;
  options?: string[]; // for dropdown
}

export interface BuildAcroFormResult {
  bytes: Uint8Array;
  fieldsCreated: number;
  fieldNames: string[];
}

/**
 * Adds real interactive ISO 32000 AcroForm fields (Text inputs, Checkboxes, Dropdowns)
 * with clean vector labels directly onto an existing PDF.
 */
export async function addAcroFormFieldsToPdf(
  buffer: Uint8Array,
  specs: AcroFormFieldSpec[]
): Promise<BuildAcroFormResult> {
  if (specs.length === 0) {
    throw new Error('Add at least one form field before building the PDF.');
  }

  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  const form = doc.getForm();
  const labelFont = await doc.embedFont(StandardFonts.HelveticaBold);
  const pages = doc.getPages();
  const createdNames: string[] = [];
  const usedNames = new Set(form.getFields().map((f) => f.getName()));

  for (let i = 0; i < specs.length; i += 1) {
    const spec = specs[i];
    const pageIdx = Math.min(Math.max(0, Math.floor(spec.pageNumber) - 1), pages.length - 1);
    const page = pages[pageIdx];

    let uniqueName = (spec.name.trim() || `field_${i + 1}`).replace(/[^\w.-]/g, '_');
    let suffix = 2;
    while (usedNames.has(uniqueName)) {
      uniqueName = `${spec.name.trim().replace(/[^\w.-]/g, '_') || 'field'}_${suffix++}`;
    }
    usedNames.add(uniqueName);

    const x = Math.max(16, spec.x);
    const y = Math.max(16, spec.y);
    const width = Math.max(16, spec.width);
    const height = Math.max(14, spec.height);

    // Draw clean caption above or beside the field
    if (spec.label.trim()) {
      page.drawText(spec.label.trim().slice(0, 64), {
        x: spec.type === 'checkbox' ? x + width + 8 : x,
        y: spec.type === 'checkbox' ? y + 4 : y + height + 5,
        size: 9.5,
        font: labelFont,
        color: rgb(0.1, 0.15, 0.25),
      });
    }

    if (spec.type === 'checkbox') {
      const cb = form.createCheckBox(uniqueName);
      cb.addToPage(page, {
        x,
        y,
        width: Math.min(24, width),
        height: Math.min(24, height),
        borderWidth: 1,
        borderColor: rgb(0.25, 0.35, 0.48),
        backgroundColor: rgb(0.98, 0.99, 1),
      });
      if (spec.defaultValue === true) cb.check();
    } else if (spec.type === 'dropdown') {
      const dd = form.createDropdown(uniqueName);
      const opts = (spec.options ?? ['Approved', 'Pending Review', 'Needs Revision'])
        .map((o) => o.trim())
        .filter(Boolean);
      dd.addOptions(opts.length > 0 ? opts : ['Option 1', 'Option 2']);
      if (typeof spec.defaultValue === 'string' && opts.includes(spec.defaultValue)) {
        dd.select(spec.defaultValue);
      }
      dd.addToPage(page, {
        x,
        y,
        width,
        height,
        borderWidth: 1,
        borderColor: rgb(0.25, 0.35, 0.48),
        backgroundColor: rgb(0.98, 0.99, 1),
      });
    } else {
      const tf = form.createTextField(uniqueName);
      if (typeof spec.defaultValue === 'string' && spec.defaultValue.length > 0) {
        tf.setText(spec.defaultValue);
      }
      tf.addToPage(page, {
        x,
        y,
        width,
        height,
        borderWidth: 1,
        borderColor: rgb(0.25, 0.35, 0.48),
        backgroundColor: rgb(0.98, 0.99, 1),
      });
    }
    createdNames.push(uniqueName);
  }

  const outBytes = await doc.save({ useObjectStreams: true });
  return {
    bytes: outBytes,
    fieldsCreated: createdNames.length,
    fieldNames: createdNames,
  };
}

// ============================================================================
// 4. Print, Accessibility & Portal Preflight Auditor
// ============================================================================

export type PreflightSeverity = 'pass' | 'warn' | 'fail';

export interface PreflightCheckItem {
  id: string;
  category: 'Standard' | 'Print & Fonts' | 'Accessibility' | 'Portal Safety';
  label: string;
  severity: PreflightSeverity;
  detail: string;
}

export interface PdfPreflightReport {
  score: number; // 0..100
  pdfVersion: string;
  pageCount: number;
  fileSizeBytes: number;
  isEncrypted: boolean;
  isTaggedPdf: boolean;
  hasLanguageTag: boolean;
  hasOutlines: boolean;
  hasUniformPageSize: boolean;
  embeddedFontCount: number;
  unembeddedFontCount: number;
  formFieldCount: number;
  attachmentCount: number;
  checks: PreflightCheckItem[];
}

/**
 * Audits a PDF deterministically for print readiness, font embedding, uniform page sizes,
 * WCAG/PDF-UA accessibility tags (/StructTreeRoot, /Lang, /Title, /Outlines), and portal rules.
 */
export async function runPdfPreflightAudit(buffer: Uint8Array): Promise<PdfPreflightReport> {
  const head = new TextDecoder('latin1').decode(buffer.subarray(0, 32));
  const versionMatch = head.match(/%PDF-(\d+\.\d+)/);
  const pdfVersion = versionMatch ? versionMatch[1] : 'Unknown';

  const rawText = new TextDecoder('latin1').decode(buffer);
  const hasJsTrigger = /\/(JavaScript|JS|OpenAction|Launch)(?=[\s/<(\[])/.test(rawText);

  const doc = await PDFDocument.load(buffer, { ignoreEncryption: true, updateMetadata: false });
  const isEncrypted = doc.isEncrypted;
  const pages = doc.getPages();
  const pageCount = pages.length;

  // Page size uniformity
  const sizeKeys = new Set(
    pages.map((p) => {
      const { width, height } = p.getSize();
      return `${Math.round(width)}x${Math.round(height)}`;
    })
  );
  const hasUniformPageSize = sizeKeys.size <= 1;
  const firstDim = pages[0]?.getSize() ?? { width: 0, height: 0 };
  const firstMm = `${Math.round((firstDim.width / 72) * 25.4)}×${Math.round((firstDim.height / 72) * 25.4)} mm`;

  // Font embedding audit across indirect objects
  let embeddedFontCount = 0;
  let unembeddedFontCount = 0;
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFDict)) continue;
    const typeStr = obj.get(PDFName.of('Type'))?.toString() ?? '';
    if (typeStr === '/FontDescriptor') {
      const hasFile =
        obj.has(PDFName.of('FontFile')) ||
        obj.has(PDFName.of('FontFile2')) ||
        obj.has(PDFName.of('FontFile3'));
      if (hasFile) embeddedFontCount += 1;
      else unembeddedFontCount += 1;
    }
  }

  // Accessibility & structural tags
  const isTaggedPdf = doc.catalog.has(PDFName.of('StructTreeRoot'));
  const hasLanguageTag = doc.catalog.has(PDFName.of('Lang'));
  const hasOutlines = doc.catalog.has(PDFName.of('Outlines'));
  const hasTitle = Boolean(doc.getTitle()?.trim());

  let formFieldCount = 0;
  try {
    formFieldCount = doc.getForm().getFields().length;
  } catch {
    formFieldCount = 0;
  }

  const attachments = await inspectPdfAttachments(buffer);

  const checks: PreflightCheckItem[] = [];
  let score = 100;

  // 1. PDF Header Version
  const verNum = Number.parseFloat(pdfVersion);
  const legacyFriendly = Number.isFinite(verNum) && verNum >= 1.4 && verNum <= 1.7;
  checks.push({
    id: 'pdf-version',
    category: 'Standard',
    label: `PDF Specification v${pdfVersion}`,
    severity: legacyFriendly ? 'pass' : 'warn',
    detail: legacyFriendly
      ? 'Compatible with government upload portals, browsers, and print shops (PDF 1.4–1.7).'
      : `PDF v${pdfVersion} may require PDF 1.4 downgrade on legacy portals.`,
  });
  if (!legacyFriendly) score -= 5;

  // 2. Page Size Uniformity
  checks.push({
    id: 'page-geometry',
    category: 'Print & Fonts',
    label: hasUniformPageSize ? `Uniform Page Geometry (${firstMm})` : 'Mixed Page Dimensions',
    severity: hasUniformPageSize ? 'pass' : 'warn',
    detail: hasUniformPageSize
      ? `All ${pageCount} page(s) share consistent print dimensions (${firstMm}).`
      : `Detected ${sizeKeys.size} different page sizes (${Array.from(sizeKeys).slice(0, 4).join(', ')} pt). Run Resize Pages to standardize.`,
  });
  if (!hasUniformPageSize) score -= 10;

  // 3. Font Embedding
  checks.push({
    id: 'font-embedding',
    category: 'Print & Fonts',
    label:
      unembeddedFontCount === 0
        ? `Font Embedding Clean (${embeddedFontCount} embedded descriptors)`
        : `${unembeddedFontCount} Unembedded Font Descriptor(s)`,
    severity: unembeddedFontCount === 0 ? 'pass' : 'warn',
    detail:
      unembeddedFontCount === 0
        ? 'No missing external custom font descriptors detected (standard PDF base-14 or embedded subsets).'
        : 'Unembedded custom fonts may substitute glyphs at print shops.',
  });
  if (unembeddedFontCount > 0) score -= 12;

  // 4. Portal Security & Active Content
  checks.push({
    id: 'portal-security',
    category: 'Portal Safety',
    label:
      !isEncrypted && !hasJsTrigger
        ? 'No Encryption or Active Scripts'
        : isEncrypted
          ? 'Document Is Password-Encrypted'
          : 'Active Script / Auto-Action Detected',
    severity: !isEncrypted && !hasJsTrigger ? 'pass' : 'fail',
    detail:
      !isEncrypted && !hasJsTrigger
        ? 'Safe for automated portal ingestion without password prompts or script rejection.'
        : 'Encrypted PDFs or embedded /JavaScript triggers are rejected by most government and ATS portals.',
  });
  if (isEncrypted || hasJsTrigger) score -= 22;

  // 5. File Size Portal Gate
  const under2Mb = buffer.byteLength <= 2 * 1024 * 1024;
  checks.push({
    id: 'portal-size',
    category: 'Portal Safety',
    label: under2Mb ? 'Within Standard 2 MB Portal Limit' : 'Exceeds 2 MB Portal Size Limit',
    severity: under2Mb ? 'pass' : 'warn',
    detail: `Current size is ${(buffer.byteLength / 1024).toFixed(1)} KB (${
      buffer.byteLength <= 200 * 1024
        ? 'passes strict <200 KB UPSC/MPSC gate'
        : under2Mb
          ? 'passes <2 MB Visa/Job gate'
          : 'use Target Compress or Dedup before uploading'
    }).`,
  });
  if (!under2Mb) score -= 10;

  // 6. Accessibility (/StructTreeRoot, /Lang, /Title, /Outlines)
  const a11ySignals = [isTaggedPdf, hasLanguageTag, hasTitle, hasOutlines].filter(Boolean).length;
  checks.push({
    id: 'accessibility-structure',
    category: 'Accessibility',
    label:
      a11ySignals >= 3
        ? 'Strong Accessibility Metadata'
        : `Partial Accessibility Structure (${a11ySignals}/4 signals)`,
    severity: a11ySignals >= 3 ? 'pass' : 'warn',
    detail: `Tagged PDF (/StructTreeRoot): ${isTaggedPdf ? 'Yes' : 'No'} · Language (/Lang): ${
      hasLanguageTag ? 'Yes' : 'No'
    } · Document Title: ${hasTitle ? 'Yes' : 'No'} · Bookmarks (/Outlines): ${
      hasOutlines ? 'Yes' : 'No'
    }.`,
  });
  if (a11ySignals < 3) score -= 10;

  // 7. Forms & Embedded Attachments Notice
  const hasExtras = formFieldCount > 0 || attachments.count > 0;
  checks.push({
    id: 'forms-attachments',
    category: 'Portal Safety',
    label: hasExtras
      ? `Interactive Forms (${formFieldCount}) / Attachments (${attachments.count})`
      : 'Flat Document (0 Unflattened Forms, 0 Attachments)',
    severity: hasExtras ? 'warn' : 'pass',
    detail: hasExtras
      ? 'Flatten interactive AcroForm fields or strip embedded attachments before archival or print submission.'
      : 'No unflattened form widgets or hidden file attachments detected.',
  });
  if (hasExtras) score -= 5;

  return {
    score: Math.max(0, Math.min(100, score)),
    pdfVersion,
    pageCount,
    fileSizeBytes: buffer.byteLength,
    isEncrypted,
    isTaggedPdf,
    hasLanguageTag,
    hasOutlines,
    hasUniformPageSize,
    embeddedFontCount,
    unembeddedFontCount,
    formFieldCount,
    attachmentCount: attachments.count,
    checks,
  };
}
