import { unzipSync, zipSync } from 'fflate';

export interface ZipFileEntry {
  name: string;
  bytes: Uint8Array;
}

/**
 * Packs multiple binary files into a single standard ZIP archive 100% locally via fflate.
 * Works identically in Node.js (CLI / tests) and Browser (PWA).
 */
export function packFilesToZip(entries: ZipFileEntry[], compressionLevel: 0 | 1 | 6 | 9 = 6): Uint8Array {
  if (!entries || entries.length === 0) {
    throw new Error('Provide at least one file to pack into a ZIP archive.');
  }

  const archiveInput: Record<string, [Uint8Array, { level: 0 | 1 | 6 | 9 }]> = {};
  const usedNames = new Set<string>();

  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    let safeName = entry.name.replace(/^\/+/, '').trim() || `file-${i + 1}.bin`;
    if (usedNames.has(safeName)) {
      const dot = safeName.lastIndexOf('.');
      safeName =
        dot > 0
          ? `${safeName.slice(0, dot)}-${i + 1}${safeName.slice(dot)}`
          : `${safeName}-${i + 1}`;
    }
    usedNames.add(safeName);
    archiveInput[safeName] = [entry.bytes, { level: compressionLevel }];
  }

  return zipSync(archiveInput);
}

/**
 * Unpacks a ZIP buffer into a filename -> Uint8Array map (used for verification & tests).
 */
export function unpackZipBuffer(zipBytes: Uint8Array): Record<string, Uint8Array> {
  return unzipSync(zipBytes);
}
