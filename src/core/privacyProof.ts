export interface PrivacyReceipt {
  operation: string;
  inputSha256: string;
  outputSha256: string;
  inputBytes: number;
  outputBytes: number;
  sizeDeltaBytes: number;
  sizeDeltaPercent: number;
  durationMs: number;
  inputPageCount?: number;
  outputPageCount?: number;
  executedAt: string;
  networkCalls: 0;
  executionMode: '100% Local (Zero-Upload)';
}

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

/**
 * Computes a deterministic SHA-256 hex digest using Web Crypto API
 * (available natively in modern browsers and Node 20+/22/24).
 */
export async function computeSha256(bytes: Uint8Array): Promise<string> {
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', copy.buffer);
    return bytesToHex(new Uint8Array(digest));
  }
  // Fallback for older Node environments without globalThis.crypto.subtle
  const nodeCrypto = await import('node:crypto');
  return nodeCrypto.createHash('sha256').update(bytes).digest('hex');
}

/**
 * Computes a combined deterministic SHA-256 across multiple input buffers
 * (e.g., when merging multiple PDFs or converting multiple images).
 */
export async function computeMultiSha256(buffers: Uint8Array[]): Promise<string> {
  if (buffers.length === 1) {
    return computeSha256(buffers[0]);
  }
  const totalLen = buffers.reduce((sum, b) => sum + b.byteLength, 0);
  const combined = new Uint8Array(totalLen);
  let offset = 0;
  for (const buf of buffers) {
    combined.set(buf, offset);
    offset += buf.byteLength;
  }
  return computeSha256(combined);
}

export interface CreateReceiptParams {
  operation: string;
  inputBuffers: Uint8Array[];
  outputBuffer: Uint8Array;
  durationMs: number;
  inputPageCount?: number;
  outputPageCount?: number;
}

export async function createPrivacyReceipt(
  params: CreateReceiptParams
): Promise<PrivacyReceipt> {
  const inputBytes = params.inputBuffers.reduce((acc, b) => acc + b.byteLength, 0);
  const outputBytes = params.outputBuffer.byteLength;
  const sizeDeltaBytes = outputBytes - inputBytes;
  const sizeDeltaPercent =
    inputBytes > 0 ? Number(((sizeDeltaBytes / inputBytes) * 100).toFixed(2)) : 0;

  const [inputSha256, outputSha256] = await Promise.all([
    computeMultiSha256(params.inputBuffers),
    computeSha256(params.outputBuffer),
  ]);

  return {
    operation: params.operation,
    inputSha256,
    outputSha256,
    inputBytes,
    outputBytes,
    sizeDeltaBytes,
    sizeDeltaPercent,
    durationMs: Number(params.durationMs.toFixed(2)),
    inputPageCount: params.inputPageCount,
    outputPageCount: params.outputPageCount,
    executedAt: new Date().toISOString(),
    networkCalls: 0,
    executionMode: '100% Local (Zero-Upload)',
  };
}

export function formatBytes(bytes: number): string {
  const abs = Math.abs(bytes);
  const sign = bytes < 0 ? '-' : '';
  if (abs < 1024) return `${sign}${abs} B`;
  if (abs < 1024 * 1024) return `${sign}${(abs / 1024).toFixed(1)} KB`;
  return `${sign}${(abs / (1024 * 1024)).toFixed(2)} MB`;
}
