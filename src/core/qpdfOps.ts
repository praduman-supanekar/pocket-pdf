/**
 * Lazy-loaded QPDF WebAssembly engine (@neslinesli93/qpdf-wasm) for real:
 * - ISO 32000-2 AES-256 PDF encryption with granular permissions
 * - Authorized PDF decryption (user-supplied password only)
 * - Encryption metadata inspection
 * - Damaged PDF XRef repair, Fast Web View linearization, and PDF 1.4 legacy downgrade
 *
 * Works 100% offline in both Vite browser bundles (GitHub Pages base: './') and Node.js / Termux CLI
 * with ZERO external CDN fetches.
 */

export type PdfPrintPermission = 'full' | 'low' | 'none';
export type PdfModifyPermission = 'all' | 'annotate' | 'form' | 'assembly' | 'none';

export interface Aes256EncryptOptions {
  userPassword: string;
  ownerPassword?: string;
  print?: PdfPrintPermission;
  modify?: PdfModifyPermission;
  extract?: boolean;
  annotate?: boolean;
}

export interface PdfEncryptionInfo {
  isEncrypted: boolean;
  cipher: string;
  keyLengthBits: number | null;
  revision: number | null;
  canPrint: boolean;
  canModify: boolean;
  canExtract: boolean;
  canAnnotate: boolean;
  rawSummary: string;
}

export interface RepairLinearizeOptions {
  linearize?: boolean;
  forcePdf14?: boolean;
}

export interface RepairLinearizeResult {
  bytes: Uint8Array;
  linearized: boolean;
  forcedPdf14: boolean;
  warnings: string[];
}

interface QpdfRuntime {
  callMain: (args: string[]) => number;
  FS: {
    writeFile: (path: string, data: Uint8Array) => void;
    readFile: (path: string) => Uint8Array;
    unlink: (path: string) => void;
  };
}

let cachedWasmUrl: string | null = null;

function resolveLocalQpdfWasmUrl(): string {
  if (cachedWasmUrl) return cachedWasmUrl;
  if (typeof window !== 'undefined') {
    // Vite statically analyzes `new URL(..., import.meta.url)` and bundles qpdf.wasm locally under dist/assets/
    cachedWasmUrl = new URL('@neslinesli93/qpdf-wasm/dist/qpdf.wasm', import.meta.url).href;
  } else {
    // Node.js / Termux CLI / node:test
    cachedWasmUrl = new URL('../../node_modules/@neslinesli93/qpdf-wasm/dist/qpdf.wasm', import.meta.url).href;
  }
  return cachedWasmUrl;
}

async function createQpdfInstance(): Promise<QpdfRuntime> {
  const mod = (await import('@neslinesli93/qpdf-wasm')) as unknown as {
    default: unknown;
  };
  let factory = mod.default;
  if (factory && typeof factory !== 'function' && typeof (factory as { default?: unknown }).default === 'function') {
    factory = (factory as { default: unknown }).default;
  }
  if (typeof factory !== 'function') {
    throw new Error('Failed to load local QPDF WebAssembly module.');
  }

  const wasmUrl = resolveLocalQpdfWasmUrl();
  const instance = await (
    factory as (opts: { locateFile: () => string; noInitialRun: boolean }) => Promise<QpdfRuntime>
  )({
    locateFile: () => wasmUrl,
    noInitialRun: true,
  });

  return instance;
}

/**
 * Runs a single isolated QPDF invocation on a fresh Emscripten runtime while capturing
 * stdout/stderr cleanly so secrets never linger across invocations.
 */
async function execQpdf(
  inputBytes: Uint8Array,
  buildArgs: (inputPath: string, outputPath: string) => string[],
  expectOutputFile = true
): Promise<{ exitCode: number; stdout: string[]; stderr: string[]; outputBytes: Uint8Array | null }> {
  const inPath = '/in.pdf';
  const outPath = '/out.pdf';
  const inputCopy = new Uint8Array(inputBytes);

  const stdout: string[] = [];
  const stderr: string[] = [];
  const origLog = console.log;
  const origErr = console.error;

  let exitCode = 0;
  let outputBytes: Uint8Array | null = null;
  let qpdf: QpdfRuntime | null = null;

  try {
    // Emscripten binds console.log/console.error during module instantiation
    console.log = (...items: unknown[]) => {
      stdout.push(items.map(String).join(' '));
    };
    console.error = (...items: unknown[]) => {
      stderr.push(items.map(String).join(' '));
    };

    qpdf = await createQpdfInstance();
    qpdf.FS.writeFile(inPath, inputCopy);
    const args = buildArgs(inPath, outPath);

    try {
      exitCode = qpdf.callMain(args);
    } catch (err: unknown) {
      if (err && typeof err === 'object' && 'status' in err && typeof (err as { status: unknown }).status === 'number') {
        exitCode = (err as { status: number }).status;
      } else {
        throw err;
      }
    }

    if (expectOutputFile) {
      try {
        const rawOut = qpdf.FS.readFile(outPath);
        outputBytes = new Uint8Array(rawOut);
      } catch {
        outputBytes = null;
      }
    }
  } finally {
    console.log = origLog;
    console.error = origErr;
    // Zeroize memory copy and clean virtual FS files
    inputCopy.fill(0);
    if (qpdf) {
      try {
        qpdf.FS.unlink(inPath);
      } catch {
        // ignore
      }
      try {
        qpdf.FS.unlink(outPath);
      } catch {
        // ignore
      }
    }
  }

  return { exitCode, stdout, stderr, outputBytes };
}

/**
 * Encrypts a PDF locally using real ISO 32000-2 AES-256 encryption and
 * configurable permission flags.
 */
export async function encryptPdfAes256(
  bytes: Uint8Array,
  options: Aes256EncryptOptions
): Promise<Uint8Array> {
  const userPw = options.userPassword ?? '';
  const ownerPw = options.ownerPassword && options.ownerPassword.length > 0 ? options.ownerPassword : userPw;

  if (!userPw && !ownerPw) {
    throw new Error('Provide a user password or owner password to encrypt this PDF.');
  }

  const print = options.print ?? 'full';
  const modify = options.modify ?? 'none';
  const extract = options.extract ?? false;
  const annotate = options.annotate ?? false;

  const { exitCode, stderr, outputBytes } = await execQpdf(
    bytes,
    (inPath, outPath) => [
      inPath,
      '--encrypt',
      userPw,
      ownerPw,
      '256',
      `--print=${print}`,
      `--modify=${modify}`,
      `--extract=${extract ? 'y' : 'n'}`,
      `--annotate=${annotate ? 'y' : 'n'}`,
      '--',
      outPath,
    ],
    true
  );

  // QPDF exit code 0 = success, 3 = succeeded with warnings
  if ((exitCode !== 0 && exitCode !== 3) || !outputBytes || outputBytes.byteLength === 0) {
    const detail = stderr.join(' ').trim();
    throw new Error(detail || `QPDF AES-256 encryption failed (exit code ${exitCode}).`);
  }
  return outputBytes;
}

/**
 * Removes password encryption from a PDF using an authorized user-provided password.
 * PocketPDF never attempts brute-force cracking.
 */
export async function decryptPdfAuthorized(
  bytes: Uint8Array,
  password: string
): Promise<Uint8Array> {
  const { exitCode, stderr, outputBytes } = await execQpdf(
    bytes,
    (inPath, outPath) => [`--password=${password}`, '--decrypt', inPath, outPath],
    true
  );

  if ((exitCode !== 0 && exitCode !== 3) || !outputBytes || outputBytes.byteLength === 0) {
    const detail = stderr.join(' ').trim();
    if (/invalid password/i.test(detail)) {
      throw new Error('Incorrect password — please enter the authorized PDF password.');
    }
    throw new Error(detail || `Unable to decrypt PDF (exit code ${exitCode}).`);
  }
  return outputBytes;
}

/**
 * Inspects real encryption cipher, key length, revision, and permission flags
 * using QPDF `--show-encryption`.
 */
export async function inspectPdfEncryption(
  bytes: Uint8Array,
  password = ''
): Promise<PdfEncryptionInfo> {
  const { stdout, stderr } = await execQpdf(
    bytes,
    (inPath) =>
      password
        ? [`--password=${password}`, '--show-encryption', inPath]
        : ['--show-encryption', inPath],
    false
  );

  const combined = [...stdout, ...stderr].join('\n').trim();
  const lower = combined.toLowerCase();

  if (lower.includes('file is not encrypted')) {
    return {
      isEncrypted: false,
      cipher: 'None (Unencrypted)',
      keyLengthBits: null,
      revision: null,
      canPrint: true,
      canModify: true,
      canExtract: true,
      canAnnotate: true,
      rawSummary: combined,
    };
  }

  const revMatch = combined.match(/R\s*=\s*(\d+)/i);
  const revision = revMatch ? parseInt(revMatch[1], 10) : null;

  let cipher = 'Encrypted';
  let keyLengthBits: number | null = null;
  if (/aes-?256|aesv3|r\s*=\s*6|r\s*=\s*5/i.test(combined)) {
    cipher = 'AES-256 (ISO 32000-2)';
    keyLengthBits = 256;
  } else if (/aes-?128|aesv2|r\s*=\s*4/i.test(combined)) {
    cipher = 'AES-128';
    keyLengthBits = 128;
  } else if (/rc4|r\s*=\s*3/i.test(combined)) {
    cipher = 'RC4-128 (Legacy)';
    keyLengthBits = 128;
  } else if (/r\s*=\s*2/i.test(combined)) {
    cipher = 'RC4-40 (Legacy)';
    keyLengthBits = 40;
  }

  const extractBool = (label: string, fallback: boolean): boolean => {
    const m = combined.match(new RegExp(`${label}:\\s*(allowed|not allowed|full|none|low)`, 'i'));
    if (!m) return fallback;
    return !/not allowed|none/i.test(m[1]);
  };

  return {
    isEncrypted: true,
    cipher,
    keyLengthBits,
    revision,
    canPrint: extractBool('print', true),
    canModify: extractBool('modify', false),
    canExtract: extractBool('extract for accessibility|extract', false),
    canAnnotate: extractBool('modify annotations|annotate', false),
    rawSummary: combined || 'Password-protected PDF (enter password to inspect full permission flags).',
  };
}

/**
 * Repairs damaged PDF cross-reference tables, garbage-collects unreferenced objects,
 * and optionally linearizes (Fast Web View) or downgrades to PDF 1.4 for legacy portals.
 */
export async function repairAndLinearizePdf(
  bytes: Uint8Array,
  options: RepairLinearizeOptions = {}
): Promise<RepairLinearizeResult> {
  const linearize = Boolean(options.linearize);
  const forcePdf14 = Boolean(options.forcePdf14);

  const { exitCode, stderr, outputBytes } = await execQpdf(
    bytes,
    (inPath, outPath) => {
      const args = [inPath];
      if (linearize) args.push('--linearize');
      if (forcePdf14) {
        args.push('--force-version=1.4', '--object-streams=disable');
      } else {
        args.push('--object-streams=generate');
      }
      args.push(outPath);
      return args;
    },
    true
  );

  if ((exitCode !== 0 && exitCode !== 3) || !outputBytes || outputBytes.byteLength === 0) {
    const detail = stderr.join(' ').trim();
    throw new Error(detail || `QPDF repair failed (exit code ${exitCode}).`);
  }

  return {
    bytes: outputBytes,
    linearized: linearize,
    forcedPdf14: forcePdf14,
    warnings: stderr.filter((line) => line.trim().length > 0),
  };
}
