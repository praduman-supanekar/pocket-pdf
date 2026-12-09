import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream, PDFRef, PDFStream } from 'pdf-lib';
import { computeSha256 } from './privacyProof';

export interface SizeBreakdownBucket {
  key: 'images' | 'fonts' | 'contentStreams' | 'metadataXmp' | 'attachments' | 'structureOverhead';
  label: string;
  bytes: number;
  percent: number;
  objectCount: number;
}

export interface PdfSizeBreakdown {
  totalBytes: number;
  pageCount: number;
  totalIndirectObjects: number;
  buckets: SizeBreakdownBucket[];
  topObjects: Array<{
    objectRef: string;
    category: string;
    bytes: number;
    detail: string;
  }>;
}

export interface DeduplicateXObjectsResult {
  bytes: Uint8Array;
  totalImagesFound: number;
  uniqueImagesKept: number;
  duplicatesRemoved: number;
  inputBytes: number;
  outputBytes: number;
  savedBytes: number;
}

/**
 * Computes an exact, real byte-level breakdown of a PDF across Images, Fonts,
 * Content Streams, XMP/Metadata, Attachments, and Structural Overhead.
 */
export async function analyzePdfSizeBreakdown(bytes: Uint8Array): Promise<PdfSizeBreakdown> {
  const pdfDoc = await PDFDocument.load(bytes, {
    ignoreEncryption: true,
    updateMetadata: false,
  });

  const totals = {
    images: { bytes: 0, count: 0 },
    fonts: { bytes: 0, count: 0 },
    contentStreams: { bytes: 0, count: 0 },
    metadataXmp: { bytes: 0, count: 0 },
    attachments: { bytes: 0, count: 0 },
  };

  // Track which indirect refs are referenced as page /Contents
  const contentRefs = new Set<string>();
  for (const page of pdfDoc.getPages()) {
    const contents = page.node.get(PDFName.of('Contents'));
    if (contents instanceof PDFRef) {
      contentRefs.add(contents.toString());
    } else if (contents instanceof PDFArray) {
      for (const item of contents.asArray()) {
        if (item instanceof PDFRef) contentRefs.add(item.toString());
      }
    }
  }

  // Track font stream refs from /FontDescriptor dicts
  const fontStreamRefs = new Set<string>();
  for (const [, obj] of pdfDoc.context.enumerateIndirectObjects()) {
    if (obj instanceof PDFDict) {
      for (const fk of ['FontFile', 'FontFile2', 'FontFile3']) {
        const ref = obj.get(PDFName.of(fk));
        if (ref instanceof PDFRef) fontStreamRefs.add(ref.toString());
      }
    }
  }

  const topObjects: PdfSizeBreakdown['topObjects'] = [];
  let totalIndirectObjects = 0;

  for (const [ref, obj] of pdfDoc.context.enumerateIndirectObjects()) {
    totalIndirectObjects += 1;
    if (!(obj instanceof PDFRawStream) && !(obj instanceof PDFStream)) continue;

    const rawBytes = obj instanceof PDFRawStream ? obj.contents : obj.getContents();
    const len = rawBytes.byteLength;
    const dict = obj.dict;
    const typeVal = dict.get(PDFName.of('Type'))?.toString() ?? '';
    const subtypeVal = dict.get(PDFName.of('Subtype'))?.toString() ?? '';
    const filterVal = dict.get(PDFName.of('Filter'))?.toString() ?? 'Raw';
    const refStr = ref.toString();

    if (subtypeVal === '/Image') {
      totals.images.bytes += len;
      totals.images.count += 1;
      const w = dict.get(PDFName.of('Width'))?.toString() ?? '?';
      const h = dict.get(PDFName.of('Height'))?.toString() ?? '?';
      topObjects.push({
        objectRef: refStr,
        category: 'Image',
        bytes: len,
        detail: `${w}×${h} (${filterVal})`,
      });
    } else if (
      fontStreamRefs.has(refStr) ||
      typeVal === '/Font' ||
      subtypeVal === '/Type1C' ||
      subtypeVal === '/CIDFontType0C' ||
      subtypeVal === '/OpenType'
    ) {
      totals.fonts.bytes += len;
      totals.fonts.count += 1;
      topObjects.push({
        objectRef: refStr,
        category: 'Font',
        bytes: len,
        detail: subtypeVal || 'Embedded Font Program',
      });
    } else if (typeVal === '/Metadata' || subtypeVal === '/XML') {
      totals.metadataXmp.bytes += len;
      totals.metadataXmp.count += 1;
      topObjects.push({
        objectRef: refStr,
        category: 'XMP Metadata',
        bytes: len,
        detail: 'XMP XML Packet',
      });
    } else if (typeVal === '/EmbeddedFile') {
      totals.attachments.bytes += len;
      totals.attachments.count += 1;
      topObjects.push({
        objectRef: refStr,
        category: 'Attachment',
        bytes: len,
        detail: subtypeVal || 'Embedded File Stream',
      });
    } else if (contentRefs.has(refStr) || subtypeVal === '/Form') {
      totals.contentStreams.bytes += len;
      totals.contentStreams.count += 1;
      topObjects.push({
        objectRef: refStr,
        category: subtypeVal === '/Form' ? 'Form XObject' : 'Page Content',
        bytes: len,
        detail: filterVal,
      });
    }
  }

  const accountedBytes =
    totals.images.bytes +
    totals.fonts.bytes +
    totals.contentStreams.bytes +
    totals.metadataXmp.bytes +
    totals.attachments.bytes;

  const structureBytes = Math.max(0, bytes.byteLength - accountedBytes);
  const denom = Math.max(1, bytes.byteLength);

  const buckets: SizeBreakdownBucket[] = [
    {
      key: 'images',
      label: 'Embedded Images',
      bytes: totals.images.bytes,
      percent: Math.round((totals.images.bytes / denom) * 1000) / 10,
      objectCount: totals.images.count,
    },
    {
      key: 'fonts',
      label: 'Embedded Fonts',
      bytes: totals.fonts.bytes,
      percent: Math.round((totals.fonts.bytes / denom) * 1000) / 10,
      objectCount: totals.fonts.count,
    },
    {
      key: 'contentStreams',
      label: 'Page & Form Streams',
      bytes: totals.contentStreams.bytes,
      percent: Math.round((totals.contentStreams.bytes / denom) * 1000) / 10,
      objectCount: totals.contentStreams.count,
    },
    {
      key: 'metadataXmp',
      label: 'XMP & XML Metadata',
      bytes: totals.metadataXmp.bytes,
      percent: Math.round((totals.metadataXmp.bytes / denom) * 1000) / 10,
      objectCount: totals.metadataXmp.count,
    },
    {
      key: 'attachments',
      label: 'Embedded Attachments',
      bytes: totals.attachments.bytes,
      percent: Math.round((totals.attachments.bytes / denom) * 1000) / 10,
      objectCount: totals.attachments.count,
    },
    {
      key: 'structureOverhead',
      label: 'PDF Structure & XRef',
      bytes: structureBytes,
      percent: Math.round((structureBytes / denom) * 1000) / 10,
      objectCount: Math.max(
        0,
        totalIndirectObjects -
          totals.images.count -
          totals.fonts.count -
          totals.contentStreams.count -
          totals.metadataXmp.count -
          totals.attachments.count
      ),
    },
  ];

  topObjects.sort((a, b) => b.bytes - a.bytes);

  return {
    totalBytes: bytes.byteLength,
    pageCount: pdfDoc.getPageCount(),
    totalIndirectObjects,
    buckets,
    topObjects: topObjects.slice(0, 8),
  };
}

/**
 * Losslessly deduplicates identical embedded /Image XObjects across pages using
 * SHA-256 content-addressed hashing, rewriting resource references to a single
 * canonical object and deleting redundant duplicates.
 */
export async function deduplicatePdfXObjects(
  bytes: Uint8Array
): Promise<DeduplicateXObjectsResult> {
  const pdfDoc = await PDFDocument.load(bytes, { updateMetadata: false });
  const canonicalByKey = new Map<string, PDFRef>();
  const replaceMap = new Map<string, PDFRef>();
  const duplicateRefs: PDFRef[] = [];
  let totalImagesFound = 0;

  for (const [ref, obj] of pdfDoc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    const dict = obj.dict;
    if (dict.get(PDFName.of('Subtype'))?.toString() !== '/Image') continue;

    totalImagesFound += 1;
    const digest = await computeSha256(obj.contents);
    const width = dict.get(PDFName.of('Width'))?.toString() ?? '';
    const height = dict.get(PDFName.of('Height'))?.toString() ?? '';
    const cs = dict.get(PDFName.of('ColorSpace'))?.toString() ?? '';
    const filter = dict.get(PDFName.of('Filter'))?.toString() ?? '';
    const smask = dict.get(PDFName.of('SMask'))?.toString() ?? '';
    const key = `${digest}|${width}x${height}|${cs}|${filter}|${smask}`;

    const existing = canonicalByKey.get(key);
    if (existing) {
      replaceMap.set(ref.toString(), existing);
      duplicateRefs.push(ref);
    } else {
      canonicalByKey.set(key, ref);
    }
  }

  if (duplicateRefs.length > 0) {
    // Rewire every PDFDict referencing a duplicate image ref (e.g. /XObject resource tables)
    for (const [, obj] of pdfDoc.context.enumerateIndirectObjects()) {
      const targetDict =
        obj instanceof PDFDict
          ? obj
          : obj instanceof PDFRawStream || obj instanceof PDFStream
            ? obj.dict
            : null;
      if (!targetDict) continue;

      const rewriteDict = (d: PDFDict) => {
        for (const [k, v] of d.entries()) {
          if (v instanceof PDFRef) {
            const replacement = replaceMap.get(v.toString());
            if (replacement) {
              d.set(k, replacement);
            }
          } else if (v instanceof PDFDict) {
            rewriteDict(v);
          }
        }
      };
      rewriteDict(targetDict);
    }

    for (const dupRef of duplicateRefs) {
      pdfDoc.context.delete(dupRef);
    }
  }

  const outBytes = await pdfDoc.save({ useObjectStreams: true });
  return {
    bytes: outBytes,
    totalImagesFound,
    uniqueImagesKept: canonicalByKey.size,
    duplicatesRemoved: duplicateRefs.length,
    inputBytes: bytes.byteLength,
    outputBytes: outBytes.byteLength,
    savedBytes: bytes.byteLength - outBytes.byteLength,
  };
}
