import {
  addBatesNumbering,
  addPageNumbers,
  addWatermark,
  createSamplePdf,
  inspectAndScrubMetadata,
  inspectPdf,
  optimizePdf,
  resizePages,
  rotatePdf,
  type PageSizePreset,
} from './pdfEngine';
import { sanitizePdfDeep } from './forensicsV3';
import { stampQrVerificationBadge } from './pdfEngineV33';
import { computeSha256 } from './privacyProof';
import { packFilesToZip, type ZipFileEntry } from './zipUtils';
import type { PipelineRecipe, PipelineStep } from './pipeline';

/* ============================================================================
 * TOOL 47: MULTI-PDF BATCH ZIP PROCESSOR
 * ========================================================================== */

export type BatchZipOperation =
  | 'deepScrub'
  | 'scrubMetadata'
  | 'watermark'
  | 'pageNumbers'
  | 'bates'
  | 'resize'
  | 'rotate'
  | 'qrVerify'
  | 'optimize';

export interface BatchZipInputFile {
  name: string;
  bytes: Uint8Array;
}

export interface BatchZipOptions {
  operation: BatchZipOperation;
  filenameSuffix?: string;
  watermarkText?: string;
  watermarkOpacity?: number;
  batesPrefix?: string;
  batesStart?: number;
  batesDigits?: number;
  continuousBates?: boolean;
  resizePreset?: PageSizePreset;
  rotateDegrees?: 90 | 180 | 270;
  qrLabel?: string;
  includeManifest?: boolean;
}

export interface BatchZipFileReport {
  index: number;
  sourceName: string;
  outputName: string;
  pageCount: number;
  inputBytes: number;
  outputBytes: number;
  inputSha256: string;
  outputSha256: string;
  durationMs: number;
  note: string;
}

export interface BatchZipResult {
  zipBytes: Uint8Array;
  zipFilename: string;
  operation: BatchZipOperation;
  totalFiles: number;
  totalPages: number;
  totalInputBytes: number;
  totalOutputBytes: number;
  totalDurationMs: number;
  manifestJson: string;
  items: BatchZipFileReport[];
  processedFiles: Array<{ name: string; bytes: Uint8Array }>;
}

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

function sanitizeBaseName(name: string, fallbackIndex: number): string {
  const cleaned = name
    .replace(/\.pdf$/i, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || `document-${fallbackIndex + 1}`;
}

export async function runBatchPdfToZip(
  inputs: BatchZipInputFile[],
  options: BatchZipOptions
): Promise<BatchZipResult> {
  if (!inputs || inputs.length === 0) {
    throw new Error('Provide at least one PDF file for Batch ZIP processing.');
  }

  const batchStart = nowMs();
  const suffix = (options.filenameSuffix ?? options.operation).replace(/[^a-zA-Z0-9_-]+/g, '') || 'processed';
  const items: BatchZipFileReport[] = [];
  const processedFiles: Array<{ name: string; bytes: Uint8Array }> = [];
  const zipEntries: ZipFileEntry[] = [];

  let batesCursor = Math.max(1, Math.floor(options.batesStart ?? 1));
  const batesPrefix = options.batesPrefix ?? 'EXHIBIT-';
  const batesDigits = Math.min(10, Math.max(3, Math.floor(options.batesDigits ?? 6)));

  for (let i = 0; i < inputs.length; i += 1) {
    const file = inputs[i];
    const fileStart = nowMs();
    const inputInfo = await inspectPdf(file.bytes);
    const inputSha256 = await computeSha256(file.bytes);

    let outBytes: Uint8Array;
    let note = '';

    switch (options.operation) {
      case 'deepScrub': {
        const res = await sanitizePdfDeep(file.bytes);
        outBytes = res.bytes;
        note = `Deep-scrubbed (${res.removedThreats.length} threat(s), ${res.removedXmpStreams} XMP stream(s))`;
        break;
      }
      case 'scrubMetadata': {
        const res = await inspectAndScrubMetadata(file.bytes);
        outBytes = res.bytes;
        note =
          res.strippedFields.length > 0
            ? `Stripped ${res.strippedFields.length} /Info metadata field(s)`
            : 'Metadata already clean';
        break;
      }
      case 'watermark': {
        const text = (options.watermarkText ?? 'CONFIDENTIAL').trim() || 'CONFIDENTIAL';
        outBytes = await addWatermark(file.bytes, {
          text,
          opacity: options.watermarkOpacity ?? 0.2,
          fontSize: 46,
          angle: 45,
        });
        note = `Stamped diagonal watermark "${text}"`;
        break;
      }
      case 'pageNumbers': {
        outBytes = await addPageNumbers(file.bytes, {
          position: 'bottom-center',
          format: 'page-of-total',
        });
        note = `Stamped page numbers across ${inputInfo.pageCount} page(s)`;
        break;
      }
      case 'bates': {
        const startHere = options.continuousBates ? batesCursor : Math.max(1, Math.floor(options.batesStart ?? 1));
        outBytes = await addBatesNumbering(file.bytes, {
          prefix: batesPrefix,
          startNumber: startHere,
          digits: batesDigits,
          position: 'bottom-right',
        });
        const firstId = `${batesPrefix}${String(startHere).padStart(batesDigits, '0')}`;
        const lastId = `${batesPrefix}${String(startHere + inputInfo.pageCount - 1).padStart(batesDigits, '0')}`;
        note = `Bates ${firstId} → ${lastId}`;
        if (options.continuousBates) {
          batesCursor += inputInfo.pageCount;
        }
        break;
      }
      case 'resize': {
        const preset = options.resizePreset ?? 'A4';
        outBytes = await resizePages(file.bytes, preset);
        note = `Standardized all ${inputInfo.pageCount} page(s) to ${preset}`;
        break;
      }
      case 'rotate': {
        const deg = options.rotateDegrees ?? 90;
        outBytes = await rotatePdf(file.bytes, deg);
        note = `Rotated all ${inputInfo.pageCount} page(s) by ${deg}° CW`;
        break;
      }
      case 'qrVerify': {
        const res = await stampQrVerificationBadge(file.bytes, {
          title: options.qrLabel?.trim() || 'SHA-256 VERIFIED',
          position: 'bottom-right',
          pageScope: 'first',
          qrSizePt: 72,
        });
        outBytes = res.bytes;
        note = `Stamped QR seal (${res.payload.slice(0, 26)}...)`;
        break;
      }
      case 'optimize': {
        const res = await optimizePdf(file.bytes);
        outBytes = res.bytes;
        note = `Repacked streams (${res.savingsPercent >= 0 ? `-${res.savingsPercent}%` : `+${Math.abs(res.savingsPercent)}%`})`;
        break;
      }
    }

    const outputSha256 = await computeSha256(outBytes);
    const durationMs = Number((nowMs() - fileStart).toFixed(2));
    const base = sanitizeBaseName(file.name, i);
    const outputName = `${String(i + 1).padStart(2, '0')}-${base}-${suffix}.pdf`;

    processedFiles.push({ name: outputName, bytes: outBytes });
    zipEntries.push({ name: outputName, bytes: outBytes });
    items.push({
      index: i + 1,
      sourceName: file.name,
      outputName,
      pageCount: inputInfo.pageCount,
      inputBytes: file.bytes.byteLength,
      outputBytes: outBytes.byteLength,
      inputSha256,
      outputSha256,
      durationMs,
      note,
    });
  }

  const totalInputBytes = items.reduce((s, it) => s + it.inputBytes, 0);
  const totalOutputBytes = items.reduce((s, it) => s + it.outputBytes, 0);
  const totalPages = items.reduce((s, it) => s + it.pageCount, 0);
  const totalDurationMs = Number((nowMs() - batchStart).toFixed(2));

  const manifestPayload = {
    schema: 'pocketpdf-batch-manifest/v1',
    generatedAt: new Date().toISOString(),
    zeroUploadVerified: true,
    operation: options.operation,
    totalFiles: items.length,
    totalPages,
    totalInputBytes,
    totalOutputBytes,
    totalDurationMs,
    items,
  };
  const manifestJson = JSON.stringify(manifestPayload, null, 2);

  if (options.includeManifest !== false) {
    zipEntries.push({
      name: 'batch-manifest-sha256.json',
      bytes: new TextEncoder().encode(manifestJson),
    });
  }

  const zipBytes = packFilesToZip(zipEntries, 6);
  const zipFilename = `pocketpdf-batch-${suffix}-${items.length}files.zip`;

  return {
    zipBytes,
    zipFilename,
    operation: options.operation,
    totalFiles: items.length,
    totalPages,
    totalInputBytes,
    totalOutputBytes,
    totalDurationMs,
    manifestJson,
    items,
    processedFiles,
  };
}

export async function createDemoBatchPdfBundle(): Promise<Array<{ name: string; bytes: Uint8Array; isDemo: boolean }>> {
  const [b1, b2, b3] = await Promise.all([
    createSamplePdf('brief', 2),
    createSamplePdf('appendix', 2),
    createSamplePdf('brief', 2),
  ]);
  return [
    { name: 'Exhibit-A-Contract.pdf', bytes: b1, isDemo: true },
    { name: 'Exhibit-B-Invoice.pdf', bytes: b2, isDemo: true },
    { name: 'Exhibit-C-Compliance.pdf', bytes: b3, isDemo: true },
  ];
}

/* ============================================================================
 * TOOL 48: CAMERA DOCUMENT SCANNER (PURE-TS RGBA AUTO-CROP & ENHANCEMENT)
 * ========================================================================== */

export type ScanFilterMode = 'magic-color' | 'doc-bw' | 'grayscale-clean' | 'original';

export interface DocumentCropBounds {
  x: number;
  y: number;
  width: number;
  height: number;
  wasCropped: boolean;
}

export interface EnhancedScanResult {
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
  cropBounds: DocumentCropBounds;
  otsuThreshold?: number;
}

/**
 * Pure-TS document edge detector that locates a bright paper sheet resting on
 * a darker desk/table background by analyzing row/column bright-pixel coverage.
 * Returns safe full-frame bounds if the image is already a full-bleed page.
 */
export function detectDocumentBoundsFromRgba(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number
): DocumentCropBounds {
  if (width < 16 || height < 16) {
    return { x: 0, y: 0, width, height, wasCropped: false };
  }

  const lum = new Uint8Array(width * height);
  let sumLum = 0;
  for (let i = 0, p = 0; i < width * height; i += 1, p += 4) {
    const l = Math.round(0.2126 * rgba[p] + 0.7152 * rgba[p + 1] + 0.0722 * rgba[p + 2]);
    lum[i] = l;
    sumLum += l;
  }

  // Estimate border luminance from the outer 4% perimeter
  const borderPadX = Math.max(2, Math.floor(width * 0.04));
  const borderPadY = Math.max(2, Math.floor(height * 0.04));
  let borderSum = 0;
  let borderCount = 0;
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      if (x < borderPadX || x >= width - borderPadX || y < borderPadY || y >= height - borderPadY) {
        borderSum += lum[y * width + x];
        borderCount += 1;
      }
    }
  }
  const avgBorderLum = borderCount > 0 ? borderSum / borderCount : 255;
  const avgGlobalLum = sumLum / (width * height);

  // If the outer perimeter is already bright (>= 175) or brighter than center, skip cropping
  if (avgBorderLum >= 175 || avgBorderLum >= avgGlobalLum + 8) {
    return { x: 0, y: 0, width, height, wasCropped: false };
  }

  const brightThresh = Math.min(205, Math.max(115, Math.round((avgBorderLum + 235) / 2)));

  const rowBrightRatio = (y: number): number => {
    let bright = 0;
    for (let x = 0; x < width; x += 1) {
      if (lum[y * width + x] >= brightThresh) bright += 1;
    }
    return bright / width;
  };

  const colBrightRatio = (x: number, y0: number, y1: number): number => {
    let bright = 0;
    const span = Math.max(1, y1 - y0);
    for (let y = y0; y < y1; y += 1) {
      if (lum[y * width + x] >= brightThresh) bright += 1;
    }
    return bright / span;
  };

  let top = 0;
  while (top < height - 1 && rowBrightRatio(top) < 0.25) top += 1;
  let bottom = height - 1;
  while (bottom > top && rowBrightRatio(bottom) < 0.25) bottom -= 1;

  let left = 0;
  while (left < width - 1 && colBrightRatio(left, top, bottom + 1) < 0.25) left += 1;
  let right = width - 1;
  while (right > left && colBrightRatio(right, top, bottom + 1) < 0.25) right -= 1;

  const cropW = right - left + 1;
  const cropH = bottom - top + 1;

  // Guard against over-aggressive cropping (must retain >= 30% of width & height and trim >= 4% total area)
  const areaRatio = (cropW * cropH) / (width * height);
  if (cropW < width * 0.3 || cropH < height * 0.3 || areaRatio > 0.96) {
    return { x: 0, y: 0, width, height, wasCropped: false };
  }

  return {
    x: left,
    y: top,
    width: cropW,
    height: cropH,
    wasCropped: true,
  };
}

function computeOtsuThreshold(lums: Uint8Array): number {
  const hist = new Uint32Array(256);
  for (let i = 0; i < lums.length; i += 1) hist[lums[i]] += 1;

  const total = lums.length;
  let sum = 0;
  for (let t = 0; t < 256; t += 1) sum += t * hist[t];

  let sumB = 0;
  let wB = 0;
  let maxVar = -1;
  let threshold = 155;

  for (let t = 0; t < 256; t += 1) {
    wB += hist[t];
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * hist[t];
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > maxVar) {
      maxVar = between;
      threshold = t;
    }
  }
  return Math.min(215, Math.max(85, threshold));
}

/**
 * Pure-TS document scanner image processor: optional desk-margin auto-crop +
 * Magic Color / Doc B&W (Otsu) / Grayscale Clean / Original filter.
 */
export function enhanceScannedRgbaBuffer(
  srcRgba: Uint8ClampedArray | Uint8Array,
  srcWidth: number,
  srcHeight: number,
  options: { filter: ScanFilterMode; autoCrop: boolean }
): EnhancedScanResult {
  const bounds = options.autoCrop
    ? detectDocumentBoundsFromRgba(srcRgba, srcWidth, srcHeight)
    : { x: 0, y: 0, width: srcWidth, height: srcHeight, wasCropped: false };

  const outW = bounds.width;
  const outH = bounds.height;
  const out = new Uint8ClampedArray(outW * outH * 4);

  // Extract cropped region first
  for (let y = 0; y < outH; y += 1) {
    const sy = bounds.y + y;
    for (let x = 0; x < outW; x += 1) {
      const sx = bounds.x + x;
      const sIdx = (sy * srcWidth + sx) * 4;
      const dIdx = (y * outW + x) * 4;
      out[dIdx] = srcRgba[sIdx];
      out[dIdx + 1] = srcRgba[sIdx + 1];
      out[dIdx + 2] = srcRgba[sIdx + 2];
      out[dIdx + 3] = 255;
    }
  }

  if (options.filter === 'original') {
    return { rgba: out, width: outW, height: outH, cropBounds: bounds };
  }

  const pixelCount = outW * outH;
  const lums = new Uint8Array(pixelCount);
  const hist = new Uint32Array(256);

  for (let i = 0, p = 0; i < pixelCount; i += 1, p += 4) {
    const l = Math.round(0.2126 * out[p] + 0.7152 * out[p + 1] + 0.0722 * out[p + 2]);
    lums[i] = l;
    hist[l] += 1;
  }

  // Estimate 5th percentile dark ink and 92nd percentile paper white
  let acc = 0;
  let blackPt = 20;
  let whitePt = 230;
  const p05 = Math.floor(pixelCount * 0.05);
  const p92 = Math.floor(pixelCount * 0.92);
  for (let v = 0; v < 256; v += 1) {
    acc += hist[v];
    if (acc >= p05 && blackPt === 20) blackPt = Math.min(110, v);
    if (acc >= p92) {
      whitePt = Math.max(150, v);
      break;
    }
  }
  const span = Math.max(30, whitePt - blackPt);

  if (options.filter === 'doc-bw') {
    const threshold = computeOtsuThreshold(lums);
    for (let i = 0, p = 0; i < pixelCount; i += 1, p += 4) {
      const v = lums[i] >= threshold ? 255 : 0;
      out[p] = v;
      out[p + 1] = v;
      out[p + 2] = v;
      out[p + 3] = 255;
    }
    return { rgba: out, width: outW, height: outH, cropBounds: bounds, otsuThreshold: threshold };
  }

  if (options.filter === 'grayscale-clean') {
    for (let i = 0, p = 0; i < pixelCount; i += 1, p += 4) {
      let norm = ((lums[i] - blackPt) * 255) / span;
      if (norm > 218) norm = 255; // Whiten light paper tint
      const clamped = Math.max(0, Math.min(255, Math.round(norm)));
      out[p] = clamped;
      out[p + 1] = clamped;
      out[p + 2] = clamped;
      out[p + 3] = 255;
    }
    return { rgba: out, width: outW, height: outH, cropBounds: bounds };
  }

  // 'magic-color': lift shadow paper background to crisp white while preserving ink & stamp saturation
  for (let i = 0, p = 0; i < pixelCount; i += 1, p += 4) {
    const r = out[p];
    const g = out[p + 1];
    const b = out[p + 2];
    const l = lums[i];
    const maxCh = Math.max(r, g, b);
    const minCh = Math.min(r, g, b);
    const sat = maxCh - minCh;

    // Neutral light pixels (paper) -> pure white
    if (l >= whitePt - 18 && sat < 28) {
      out[p] = 255;
      out[p + 1] = 255;
      out[p + 2] = 255;
      continue;
    }

    const scaleR = ((r - blackPt * 0.6) * 255) / Math.max(40, whitePt - blackPt * 0.6);
    const scaleG = ((g - blackPt * 0.6) * 255) / Math.max(40, whitePt - blackPt * 0.6);
    const scaleB = ((b - blackPt * 0.6) * 255) / Math.max(40, whitePt - blackPt * 0.6);

    out[p] = Math.max(0, Math.min(255, Math.round(scaleR)));
    out[p + 1] = Math.max(0, Math.min(255, Math.round(scaleG)));
    out[p + 2] = Math.max(0, Math.min(255, Math.round(scaleB)));
  }

  return { rgba: out, width: outW, height: outH, cropBounds: bounds };
}

/* ============================================================================
 * TOOL 49: ENCRYPTED LOCAL RECIPE VAULT (PBKDF2-SHA256 + AES-256-GCM)
 * ========================================================================== */

export interface StoredVaultRecipe {
  id: string;
  name: string;
  description: string;
  updatedAt: string;
  steps: PipelineStep[];
}

export interface EncryptedVaultEnvelope {
  schema: 'pocketpdf-recipe-vault/v1';
  cipher: 'AES-256-GCM';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  saltB64: string;
  ivB64: string;
  ciphertextB64: string;
  recipeCount: number;
  updatedAt: string;
}

const VAULT_PBKDF2_ITERATIONS = 100_000;

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function getSubtleCrypto(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Web Crypto AES-256-GCM is unavailable in this environment.');
  }
  return subtle;
}

async function deriveAes256Key(
  passphrase: string,
  salt: Uint8Array,
  iterations: number
): Promise<CryptoKey> {
  const subtle = getSubtleCrypto();
  const passBytes = new TextEncoder().encode(passphrase);
  const keyMaterial = await subtle.importKey('raw', passBytes, 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export function validateEncryptedVaultEnvelope(raw: unknown): EncryptedVaultEnvelope {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid vault file: expected a JSON object.');
  }
  const obj = raw as Partial<EncryptedVaultEnvelope>;
  if (obj.schema !== 'pocketpdf-recipe-vault/v1') {
    throw new Error(`Unsupported vault schema "${String(obj.schema ?? 'unknown')}".`);
  }
  if (obj.cipher !== 'AES-256-GCM' || obj.kdf !== 'PBKDF2-SHA256') {
    throw new Error('Unsupported vault encryption algorithm.');
  }
  if (
    typeof obj.iterations !== 'number' ||
    obj.iterations < 10_000 ||
    typeof obj.saltB64 !== 'string' ||
    typeof obj.ivB64 !== 'string' ||
    typeof obj.ciphertextB64 !== 'string'
  ) {
    throw new Error('Vault envelope is missing required cryptographic parameters.');
  }
  return obj as EncryptedVaultEnvelope;
}

/**
 * Encrypts an array of PocketPDF pipeline recipes locally using PBKDF2-SHA256
 * (100,000 iterations) + AES-256-GCM with fresh random salt & 96-bit IV.
 */
export async function encryptRecipeVault(
  recipes: StoredVaultRecipe[],
  passphrase: string
): Promise<EncryptedVaultEnvelope> {
  const cleanPass = passphrase.trim();
  if (cleanPass.length < 4) {
    throw new Error('Vault passphrase must be at least 4 characters long.');
  }
  const subtle = getSubtleCrypto();
  const salt = new Uint8Array(16);
  const iv = new Uint8Array(12);
  globalThis.crypto.getRandomValues(salt);
  globalThis.crypto.getRandomValues(iv);

  const key = await deriveAes256Key(cleanPass, salt, VAULT_PBKDF2_ITERATIONS);
  const plaintext = new TextEncoder().encode(JSON.stringify({ recipes }));
  const encryptedBuf = await subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext);

  return {
    schema: 'pocketpdf-recipe-vault/v1',
    cipher: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256',
    iterations: VAULT_PBKDF2_ITERATIONS,
    saltB64: bytesToBase64(salt),
    ivB64: bytesToBase64(iv),
    ciphertextB64: bytesToBase64(new Uint8Array(encryptedBuf)),
    recipeCount: recipes.length,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Authenticates and decrypts an AES-256-GCM recipe vault envelope.
 * Rejects wrong passphrases or tampered ciphertext deterministically.
 */
export async function decryptRecipeVault(
  envelopeInput: unknown,
  passphrase: string
): Promise<StoredVaultRecipe[]> {
  const envelope = validateEncryptedVaultEnvelope(envelopeInput);
  const cleanPass = passphrase.trim();
  if (!cleanPass) {
    throw new Error('Enter your vault passphrase to unlock recipes.');
  }

  const subtle = getSubtleCrypto();
  const salt = base64ToBytes(envelope.saltB64);
  const iv = base64ToBytes(envelope.ivB64);
  const ciphertext = base64ToBytes(envelope.ciphertextB64);

  const key = await deriveAes256Key(cleanPass, salt, envelope.iterations);

  let decryptedBuf: ArrayBuffer;
  try {
    decryptedBuf = await subtle.decrypt(
      { name: 'AES-GCM', iv: iv as BufferSource },
      key,
      ciphertext as BufferSource
    );
  } catch {
    throw new Error('Incorrect vault passphrase or corrupted ciphertext (AES-GCM auth failed).');
  }

  const decoded = JSON.parse(new TextDecoder().decode(new Uint8Array(decryptedBuf))) as {
    recipes?: StoredVaultRecipe[];
  };
  if (!decoded || !Array.isArray(decoded.recipes)) {
    throw new Error('Decrypted vault payload is malformed.');
  }
  return decoded.recipes;
}

export function createEnterpriseStarterVaultRecipes(
  builtinRecipes: PipelineRecipe[]
): StoredVaultRecipe[] {
  const now = new Date().toISOString();
  return builtinRecipes.map((r) => ({
    id: `vault-${r.id}`,
    name: r.name,
    description: r.description,
    updatedAt: now,
    steps: r.steps.map((s) => ({ ...s })),
  }));
}
