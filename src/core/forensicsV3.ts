import { deflateSync, unzlibSync, zipSync } from 'fflate';
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  PDFStream,
  StandardFonts,
  rgb,
} from 'pdf-lib';

export interface MagicByteAudit {
  isValidPdf: boolean;
  detectedType: string;
  pdfVersion: string | null;
  headerOffset: number;
  warning: string | null;
}

export interface ThreatFinding {
  id: string;
  severity: 'high' | 'medium' | 'info';
  category:
    | 'javascript'
    | 'auto-action'
    | 'external-launch'
    | 'embedded-file'
    | 'shadow-revision'
    | 'xmp-metadata'
    | 'encryption';
  title: string;
  detail: string;
  obfuscated?: boolean;
}

export interface XmpMetadataRecord {
  objectRef: string;
  byteLength: number;
  fields: Record<string, string>;
  rawExcerpt: string;
}

export interface PdfThreatScanReport {
  riskLevel: 'clean' | 'low' | 'medium' | 'high';
  isEncrypted: boolean;
  eofMarkerCount: number;
  externalUriCount: number;
  xmpStreams: XmpMetadataRecord[];
  findings: ThreatFinding[];
}

export interface DeepSanitizeResult {
  bytes: Uint8Array;
  removedThreats: string[];
  removedXmpStreams: number;
  previousEofCount: number;
  newEofCount: number;
}

export interface ExifTagSummary {
  hasExifApp1: boolean;
  hasGpsIfd: boolean;
  hasXmpApp1: boolean;
  hasIptcApp13: boolean;
  cameraMake: string | null;
  cameraModel: string | null;
  software: string | null;
  dateTime: string | null;
  strippedCandidateBytes: number;
}

export interface ExtractedImageItem {
  id: string;
  filename: string;
  objectRef: string;
  format: 'jpeg' | 'png' | 'raw';
  width: number;
  height: number;
  colorSpace: string;
  filter: string;
  byteLength: number;
  bytes: Uint8Array;
  exif: ExifTagSummary | null;
}

export interface ImageExifAuditReport {
  totalImages: number;
  extractableCount: number;
  imagesWithExif: number;
  imagesWithGps: number;
  totalImageBytes: number;
  images: ExtractedImageItem[];
  zipBytes: Uint8Array | null;
}

export interface StripImageExifResult {
  bytes: Uint8Array;
  jpegsScanned: number;
  jpegsStripped: number;
  segmentsRemoved: number;
  exifBytesRemoved: number;
}

// ---------------------------------------------------------------------------
// 1. Magic-Byte File Verification (PPDF-523)
// ---------------------------------------------------------------------------

export function verifyMagicBytes(bytes: Uint8Array, filename = ''): MagicByteAudit {
  if (bytes.byteLength < 4) {
    return {
      isValidPdf: false,
      detectedType: 'Empty / Truncated File',
      pdfVersion: null,
      headerOffset: -1,
      warning: 'File is smaller than 4 bytes and cannot be a valid PDF.',
    };
  }

  // Per PDF 1.7 / 2.0 spec, %PDF- header may appear anywhere in the first 1024 bytes
  const scanLimit = Math.min(bytes.byteLength, 1024);
  let headerOffset = -1;
  for (let i = 0; i <= scanLimit - 5; i++) {
    if (
      bytes[i] === 0x25 && // %
      bytes[i + 1] === 0x50 && // P
      bytes[i + 2] === 0x44 && // D
      bytes[i + 3] === 0x46 && // F
      bytes[i + 4] === 0x2d // -
    ) {
      headerOffset = i;
      break;
    }
  }

  if (headerOffset !== -1) {
    const verBytes = bytes.subarray(headerOffset + 5, Math.min(bytes.byteLength, headerOffset + 8));
    const versionStr = Array.from(verBytes)
      .map((b) => String.fromCharCode(b))
      .join('')
      .trim();
    const validVersion = /^\d\.\d$/.test(versionStr) ? versionStr : null;
    return {
      isValidPdf: true,
      detectedType: 'PDF Document',
      pdfVersion: validVersion,
      headerOffset,
      warning:
        headerOffset > 0
          ? `PDF header starts at byte offset ${headerOffset} (leading junk bytes detected).`
          : null,
    };
  }

  // Detect common misnamed file types
  const b0 = bytes[0];
  const b1 = bytes[1];
  const b2 = bytes[2];
  const b3 = bytes[3];

  if (b0 === 0x89 && b1 === 0x50 && b2 === 0x4e && b3 === 0x47) {
    return {
      isValidPdf: false,
      detectedType: 'PNG Image',
      pdfVersion: null,
      headerOffset: -1,
      warning: `"${filename || 'File'}" is a PNG image, not a PDF. Use the "Images to PDF" tool to convert it.`,
    };
  }
  if (b0 === 0xff && b1 === 0xd8 && b2 === 0xff) {
    return {
      isValidPdf: false,
      detectedType: 'JPEG Image',
      pdfVersion: null,
      headerOffset: -1,
      warning: `"${filename || 'File'}" is a JPEG image, not a PDF. Use the "Images to PDF" tool to convert it.`,
    };
  }
  if (
    bytes.byteLength >= 12 &&
    b0 === 0x52 &&
    b1 === 0x49 &&
    b2 === 0x46 &&
    b3 === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return {
      isValidPdf: false,
      detectedType: 'WebP Image',
      pdfVersion: null,
      headerOffset: -1,
      warning: `"${filename || 'File'}" is a WebP image, not a PDF.`,
    };
  }
  if (b0 === 0x50 && b1 === 0x4b && (b2 === 0x03 || b2 === 0x05 || b2 === 0x07)) {
    return {
      isValidPdf: false,
      detectedType: 'ZIP / Office OpenXML Archive',
      pdfVersion: null,
      headerOffset: -1,
      warning: `"${filename || 'File'}" is a ZIP/DOCX/XLSX archive, not a PDF document.`,
    };
  }
  if (b0 === 0x4d && b1 === 0x5a) {
    return {
      isValidPdf: false,
      detectedType: 'Windows Executable (PE/MZ)',
      pdfVersion: null,
      headerOffset: -1,
      warning: `Security Warning: "${filename || 'File'}" has a Windows executable (MZ) header, not a PDF!`,
    };
  }
  if (b0 === 0x7f && b1 === 0x45 && b2 === 0x4c && b3 === 0x46) {
    return {
      isValidPdf: false,
      detectedType: 'Linux Executable (ELF)',
      pdfVersion: null,
      headerOffset: -1,
      warning: `Security Warning: "${filename || 'File'}" is an ELF binary executable, not a PDF!`,
    };
  }

  const headAscii = bytesToLatin1(bytes.subarray(0, Math.min(bytes.byteLength, 256)))
    .trimStart()
    .toLowerCase();
  if (headAscii.startsWith('<!doctype html') || headAscii.startsWith('<html')) {
    return {
      isValidPdf: false,
      detectedType: 'HTML Webpage',
      pdfVersion: null,
      headerOffset: -1,
      warning: `"${filename || 'File'}" is an HTML webpage (likely a portal login/error page saved as .pdf), not a real PDF.`,
    };
  }

  return {
    isValidPdf: false,
    detectedType: 'Unknown Binary Format',
    pdfVersion: null,
    headerOffset: -1,
    warning: `"${filename || 'File'}" does not contain a valid %PDF- file signature.`,
  };
}

// ---------------------------------------------------------------------------
// 2. Threat Scanner, Hex-Escape Decoder & XMP Auditor (PPDF-092/094/096/286)
// ---------------------------------------------------------------------------

/**
 * Decodes PDF Name hex escapes (e.g. /#4A#53 -> /JS) so obfuscated keywords
 * cannot evade threat scanning.
 */
export function decodePdfHexEscapes(raw: string): string {
  return raw.replace(/#([0-9A-Fa-f]{2})/g, (_, hex: string) => {
    const code = parseInt(hex, 16);
    if (code >= 0x20 && code <= 0x7e) {
      return String.fromCharCode(code);
    }
    return `#${hex}`;
  });
}

function bytesToLatin1(bytes: Uint8Array): string {
  const CHUNK = 32768;
  const parts: string[] = [];
  for (let i = 0; i < bytes.byteLength; i += CHUNK) {
    const slice = bytes.subarray(i, Math.min(bytes.byteLength, i + CHUNK));
    let s = '';
    for (let j = 0; j < slice.length; j++) {
      s += String.fromCharCode(slice[j]);
    }
    parts.push(s);
  }
  return parts.join('');
}

function parseXmpXmlFields(xmlText: string): Record<string, string> {
  const fields: Record<string, string> = {};
  const patterns: Array<{ label: string; regex: RegExp }> = [
    { label: 'Creator Tool', regex: /<xmp:CreatorTool[^>]*>([^<]+)<\/xmp:CreatorTool>/i },
    { label: 'Producer', regex: /<pdf:Producer[^>]*>([^<]+)<\/pdf:Producer>/i },
    { label: 'Author / Creator', regex: /<dc:creator[\s\S]*?<rdf:li[^>]*>([^<]+)<\/rdf:li>/i },
    { label: 'Title', regex: /<dc:title[\s\S]*?<rdf:li[^>]*>([^<]+)<\/rdf:li>/i },
    { label: 'Description', regex: /<dc:description[\s\S]*?<rdf:li[^>]*>([^<]+)<\/rdf:li>/i },
    { label: 'Create Date', regex: /<xmp:CreateDate[^>]*>([^<]+)<\/xmp:CreateDate>/i },
    { label: 'Modify Date', regex: /<xmp:ModifyDate[^>]*>([^<]+)<\/xmp:ModifyDate>/i },
    { label: 'Document ID', regex: /<xmpMM:DocumentID[^>]*>([^<]+)<\/xmpMM:DocumentID>/i },
    { label: 'Instance ID', regex: /<xmpMM:InstanceID[^>]*>([^<]+)<\/xmpMM:InstanceID>/i },
    { label: 'Keywords', regex: /<pdf:Keywords[^>]*>([^<]+)<\/pdf:Keywords>/i },
  ];

  // Also capture attribute-style XMP (e.g., xmp:CreatorTool="Adobe Illustrator")
  const attrPatterns: Array<{ label: string; regex: RegExp }> = [
    { label: 'Creator Tool', regex: /xmp:CreatorTool\s*=\s*"([^"]+)"/i },
    { label: 'Producer', regex: /pdf:Producer\s*=\s*"([^"]+)"/i },
    { label: 'Document ID', regex: /xmpMM:DocumentID\s*=\s*"([^"]+)"/i },
    { label: 'Create Date', regex: /xmp:CreateDate\s*=\s*"([^"]+)"/i },
  ];

  for (const { label, regex } of patterns) {
    const match = xmlText.match(regex);
    if (match && match[1].trim()) {
      fields[label] = match[1].trim();
    }
  }
  for (const { label, regex } of attrPatterns) {
    if (!fields[label]) {
      const match = xmlText.match(regex);
      if (match && match[1].trim()) {
        fields[label] = match[1].trim();
      }
    }
  }
  return fields;
}

export async function scanPdfSecurityThreats(bytes: Uint8Array): Promise<PdfThreatScanReport> {
  const rawLatin1 = bytesToLatin1(bytes);
  const decodedLatin1 = decodePdfHexEscapes(rawLatin1);

  const findings: ThreatFinding[] = [];
  const xmpStreams: XmpMetadataRecord[] = [];

  // Count %%EOF markers (incremental updates / shadow revisions)
  const eofMatches = rawLatin1.match(/%%EOF/g);
  const eofMarkerCount = eofMatches ? eofMatches.length : 0;

  // Detect encryption dictionary
  const isEncrypted = /\/Encrypt\b/.test(decodedLatin1);
  if (isEncrypted) {
    findings.push({
      id: 'encryption-dict',
      severity: 'info',
      category: 'encryption',
      title: 'PDF Encryption Dictionary Present',
      detail: 'File contains a /Encrypt dictionary (password or permissions protection active).',
    });
  }

  // Detect JavaScript (both plain and hex-obfuscated like /#4A#53)
  const plainJs = /\/(JavaScript|JS)(?=[\s/<(\[])/.test(rawLatin1);
  const decodedJs = /\/(JavaScript|JS)(?=[\s/<(\[])/.test(decodedLatin1);
  if (decodedJs) {
    const obfuscated = !plainJs && decodedJs;
    findings.push({
      id: 'active-js',
      severity: 'high',
      category: 'javascript',
      title: obfuscated ? 'Obfuscated PDF JavaScript Detected' : 'Embedded PDF JavaScript Detected',
      detail: obfuscated
        ? 'Found hex-escaped JavaScript token (e.g. /#4A#53) hidden inside PDF structure.'
        : 'Found /JS or /JavaScript action entries capable of executing scripts in PDF viewers.',
      obfuscated,
    });
  }

  // Detect /OpenAction & /AA (Additional Actions)
  const plainAuto = /\/(OpenAction|AA)(?=[\s/<(\[])/.test(rawLatin1);
  const decodedAuto = /\/(OpenAction|AA)(?=[\s/<(\[])/.test(decodedLatin1);
  if (decodedAuto) {
    const obfuscated = !plainAuto && decodedAuto;
    findings.push({
      id: 'auto-action',
      severity: 'high',
      category: 'auto-action',
      title: obfuscated
        ? 'Obfuscated Auto-Execution Hook (/OpenAction or /AA)'
        : 'Auto-Execution Trigger (/OpenAction or /AA)',
      detail:
        'PDF contains automatic action triggers that fire immediately when the document or page is opened.',
      obfuscated,
    });
  }

  // Detect /Launch, /SubmitForm, /GoToR, /RichMedia
  const launchMatch = decodedLatin1.match(/\/(Launch|SubmitForm|ImportData|GoToR|GoToE|RichMedia)(?=[\s/<(\[])/g);
  if (launchMatch && launchMatch.length > 0) {
    const unique = Array.from(new Set(launchMatch));
    findings.push({
      id: 'external-launch',
      severity: 'high',
      category: 'external-launch',
      title: `External Action Tokens (${unique.join(', ')})`,
      detail:
        'Document references external command launches, remote file jumps, or network form submissions.',
    });
  }

  // Detect /EmbeddedFiles
  if (/\/EmbeddedFiles(?=[\s/<(\[])/.test(decodedLatin1)) {
    findings.push({
      id: 'embedded-files',
      severity: 'medium',
      category: 'embedded-file',
      title: 'Hidden Embedded File Attachments (/EmbeddedFiles)',
      detail: 'PDF carries embedded file attachments that are not visible on rendered pages.',
    });
  }

  // Count external URI actions
  const uriMatches = decodedLatin1.match(/\/URI\s*\(/g);
  const externalUriCount = uriMatches ? uriMatches.length : 0;

  // Shadow revisions warning
  if (eofMarkerCount > 1) {
    findings.push({
      id: 'shadow-revisions',
      severity: 'medium',
      category: 'shadow-revision',
      title: `${eofMarkerCount} Incremental Revisions (%%EOF) Found`,
      detail:
        'Multiple %%EOF markers indicate incremental saves. Previously edited or deleted content may still exist in older byte slices.',
    });
  }

  // Inspect XMP XML streams via pdf-lib AST (if unencrypted) + raw packet scan fallback
  const seenXmpSignatures = new Set<string>();
  try {
    const pdfDoc = await PDFDocument.load(bytes, {
      ignoreEncryption: true,
      updateMetadata: false,
    });
    for (const [ref, obj] of pdfDoc.context.enumerateIndirectObjects()) {
      if (obj instanceof PDFRawStream || obj instanceof PDFStream) {
        const dict = obj.dict;
        const typeVal = dict.get(PDFName.of('Type'))?.toString();
        const subtypeVal = dict.get(PDFName.of('Subtype'))?.toString();
        if (typeVal === '/Metadata' || subtypeVal === '/XML') {
          let rawBytes: Uint8Array;
          if (obj instanceof PDFRawStream) {
            const filter = dict.get(PDFName.of('Filter'))?.toString() ?? '';
            if (filter.includes('FlateDecode')) {
              try {
                rawBytes = unzlibSync(obj.contents);
              } catch {
                rawBytes = obj.contents;
              }
            } else {
              rawBytes = obj.contents;
            }
          } else {
            rawBytes = obj.getContents();
          }
          const xmlText = new TextDecoder('utf-8', { fatal: false }).decode(rawBytes);
          const fields = parseXmpXmlFields(xmlText);
          const sig = `${ref.toString()}:${rawBytes.byteLength}`;
          seenXmpSignatures.add(sig);
          xmpStreams.push({
            objectRef: ref.toString(),
            byteLength: rawBytes.byteLength,
            fields,
            rawExcerpt: xmlText.trim().slice(0, 600),
          });
        }
      }
    }
  } catch {
    // Fallback to raw xpacket scan below if encrypted/malformed
  }

  if (xmpStreams.length === 0) {
    const xmpPacketRegex = /<x:xmpmeta[\s\S]*?<\/x:xmpmeta>/gi;
    let m: RegExpExecArray | null;
    let idx = 1;
    while ((m = xmpPacketRegex.exec(rawLatin1)) !== null) {
      const xmlText = m[0];
      xmpStreams.push({
        objectRef: `raw-xpacket-${idx++}`,
        byteLength: xmlText.length,
        fields: parseXmpXmlFields(xmlText),
        rawExcerpt: xmlText.slice(0, 600),
      });
    }
  }

  if (xmpStreams.length > 0) {
    const totalFields = xmpStreams.reduce((acc, s) => acc + Object.keys(s.fields).length, 0);
    findings.push({
      id: 'xmp-streams',
      severity: 'medium',
      category: 'xmp-metadata',
      title: `${xmpStreams.length} Hidden XMP XML Metadata Stream${xmpStreams.length > 1 ? 's' : ''}`,
      detail:
        totalFields > 0
          ? `Found ${totalFields} hidden XMP XML properties (creator tools, document IDs, edit history) that basic /Info scrubbers miss.`
          : 'Found embedded XMP XML metadata packet inside PDF structure.',
    });
  }

  const hasHigh = findings.some((f) => f.severity === 'high');
  const hasMedium = findings.some((f) => f.severity === 'medium');
  const riskLevel: PdfThreatScanReport['riskLevel'] = hasHigh
    ? 'high'
    : hasMedium
      ? 'medium'
      : findings.length > 0
        ? 'low'
        : 'clean';

  return {
    riskLevel,
    isEncrypted,
    eofMarkerCount,
    externalUriCount,
    xmpStreams,
    findings,
  };
}

export async function sanitizePdfDeep(bytes: Uint8Array): Promise<DeepSanitizeResult> {
  const beforeScan = await scanPdfSecurityThreats(bytes);
  const srcDoc = await PDFDocument.load(bytes, { updateMetadata: false });
  const removedThreats: string[] = [];
  let removedXmpStreams = 0;

  // Build a completely fresh document copying only pages so incremental %%EOF history
  // and orphaned root dictionaries (/OpenAction, /AA, /Names->JavaScript, /EmbeddedFiles, /Metadata)
  // are eliminated cleanly!
  const cleanDoc = await PDFDocument.create();
  const pageIndices = srcDoc.getPageIndices();
  const copiedPages = await cleanDoc.copyPages(srcDoc, pageIndices);
  for (const page of copiedPages) {
    // Strip page-level /AA (Additional Actions) & /Metadata
    if (page.node.has(PDFName.of('AA'))) {
      page.node.delete(PDFName.of('AA'));
      removedThreats.push('Removed page-level /AA auto-action trigger');
    }
    if (page.node.has(PDFName.of('Metadata'))) {
      page.node.delete(PDFName.of('Metadata'));
      removedXmpStreams += 1;
    }

    // Strip dangerous actions inside page /Annots
    const annotsObj = page.node.lookup(PDFName.of('Annots'));
    if (annotsObj instanceof PDFArray) {
      for (let i = 0; i < annotsObj.size(); i++) {
        const annot = annotsObj.lookup(i);
        if (annot instanceof PDFDict) {
          if (annot.has(PDFName.of('AA'))) {
            annot.delete(PDFName.of('AA'));
            removedThreats.push('Removed annotation /AA action');
          }
          const action = annot.lookup(PDFName.of('A'));
          if (action instanceof PDFDict) {
            const sVal = action.get(PDFName.of('S'))?.toString() ?? '';
            if (/JavaScript|JS|Launch|SubmitForm|ImportData|GoToR|GoToE/i.test(sVal)) {
              annot.delete(PDFName.of('A'));
              removedThreats.push(`Removed dangerous annotation action (${sVal})`);
            }
          }
        }
      }
    }
    cleanDoc.addPage(page);
  }

  // Strip catalog-level active entries on cleanDoc just in case
  const catalog = cleanDoc.catalog;
  for (const key of ['OpenAction', 'AA', 'JavaScript', 'Metadata', 'Names']) {
    if (catalog.has(PDFName.of(key))) {
      catalog.delete(PDFName.of(key));
      if (key === 'Metadata') removedXmpStreams += 1;
    }
  }

  // Walk all objects in cleanDoc and purge any remaining /Metadata XMP streams or /JS dictionaries
  const refsToDelete: PDFRef[] = [];
  for (const [ref, obj] of cleanDoc.context.enumerateIndirectObjects()) {
    if (obj instanceof PDFRawStream || obj instanceof PDFStream) {
      const dict = obj.dict;
      const typeVal = dict.get(PDFName.of('Type'))?.toString();
      const subtypeVal = dict.get(PDFName.of('Subtype'))?.toString();
      if (typeVal === '/Metadata' || subtypeVal === '/XML') {
        refsToDelete.push(ref);
        removedXmpStreams += 1;
      }
    } else if (obj instanceof PDFDict) {
      for (const badKey of ['JS', 'JavaScript', 'OpenAction', 'AA', 'Launch', 'SubmitForm', 'Metadata']) {
        if (obj.has(PDFName.of(badKey))) {
          obj.delete(PDFName.of(badKey));
          if (badKey === 'Metadata') removedXmpStreams += 1;
          else removedThreats.push(`Stripped /${badKey} dictionary entry`);
        }
      }
    }
  }
  for (const ref of refsToDelete) {
    cleanDoc.context.delete(ref);
  }

  // Completely blank /Info metadata fields
  cleanDoc.setTitle('');
  cleanDoc.setAuthor('');
  cleanDoc.setSubject('');
  cleanDoc.setKeywords([]);
  cleanDoc.setProducer('');
  cleanDoc.setCreator('');

  // Record threats that were eliminated by fresh catalog rebuild
  for (const finding of beforeScan.findings) {
    if (finding.category === 'javascript') {
      removedThreats.push('Eliminated embedded /JS /JavaScript payload');
    } else if (finding.category === 'auto-action') {
      removedThreats.push('Eliminated /OpenAction /AA auto-execution hook');
    } else if (finding.category === 'external-launch') {
      removedThreats.push('Eliminated external launch / form submission trigger');
    } else if (finding.category === 'embedded-file') {
      removedThreats.push('Eliminated hidden /EmbeddedFiles attachment table');
    } else if (finding.category === 'shadow-revision') {
      removedThreats.push(
        `Flattened ${beforeScan.eofMarkerCount} incremental %%EOF shadow revisions into 1 clean revision`
      );
    }
  }
  if (beforeScan.xmpStreams.length > removedXmpStreams) {
    removedXmpStreams = beforeScan.xmpStreams.length;
  }

  const outBytes = await cleanDoc.save({ useObjectStreams: true, updateFieldAppearances: false });
  const afterRaw = bytesToLatin1(outBytes);
  const newEofCount = (afterRaw.match(/%%EOF/g) ?? []).length;

  return {
    bytes: outBytes,
    removedThreats: Array.from(new Set(removedThreats)),
    removedXmpStreams,
    previousEofCount: beforeScan.eofMarkerCount,
    newEofCount,
  };
}

// ---------------------------------------------------------------------------
// 3. JPEG EXIF / GPS Parser, Lossless Stripper & Embedded Image Extractor
// ---------------------------------------------------------------------------

function readUint16(buf: Uint8Array, offset: number, littleEndian: boolean): number {
  if (offset + 2 > buf.byteLength) return 0;
  return littleEndian
    ? buf[offset] | (buf[offset + 1] << 8)
    : (buf[offset] << 8) | buf[offset + 1];
}

function readUint32(buf: Uint8Array, offset: number, littleEndian: boolean): number {
  if (offset + 4 > buf.byteLength) return 0;
  return littleEndian
    ? (buf[offset] | (buf[offset + 1] << 8) | (buf[offset + 2] << 16) | (buf[offset + 3] << 24)) >>> 0
    : ((buf[offset] << 24) | (buf[offset + 1] << 16) | (buf[offset + 2] << 8) | buf[offset + 3]) >>> 0;
}

function readAsciiString(buf: Uint8Array, offset: number, length: number): string | null {
  if (offset < 0 || offset >= buf.byteLength || length <= 0) return null;
  const end = Math.min(buf.byteLength, offset + length);
  let out = '';
  for (let i = offset; i < end; i++) {
    if (buf[i] === 0) break;
    if (buf[i] >= 0x20 && buf[i] <= 0x7e) {
      out += String.fromCharCode(buf[i]);
    }
  }
  const trimmed = out.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function parseJpegExifSummary(jpeg: Uint8Array): ExifTagSummary {
  const summary: ExifTagSummary = {
    hasExifApp1: false,
    hasGpsIfd: false,
    hasXmpApp1: false,
    hasIptcApp13: false,
    cameraMake: null,
    cameraModel: null,
    software: null,
    dateTime: null,
    strippedCandidateBytes: 0,
  };

  if (jpeg.byteLength < 4 || jpeg[0] !== 0xff || jpeg[1] !== 0xd8) {
    return summary;
  }

  let offset = 2;
  while (offset + 4 <= jpeg.byteLength) {
    if (jpeg[offset] !== 0xff) break;
    while (offset < jpeg.byteLength && jpeg[offset] === 0xff) offset++;
    if (offset >= jpeg.byteLength) break;
    const marker = jpeg[offset++];

    // SOS (Start of Scan) or EOI -> stop parsing headers
    if (marker === 0xda || marker === 0xd9) break;
    // Standalone markers
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;

    if (offset + 2 > jpeg.byteLength) break;
    const segLen = (jpeg[offset] << 8) | jpeg[offset + 1];
    if (segLen < 2 || offset + segLen > jpeg.byteLength) break;
    const payloadStart = offset + 2;
    const payloadLen = segLen - 2;

    if (marker === 0xe1) {
      // APP1: Check "Exif\0\0" or "http://ns.adobe.com/xap/1.0/\0"
      const payload = jpeg.subarray(payloadStart, payloadStart + payloadLen);
      const header6 = readAsciiString(payload, 0, 6);
      if (header6 === 'Exif') {
        summary.hasExifApp1 = true;
        summary.strippedCandidateBytes += segLen + 2;
        const tiffStart = 6;
        if (payload.byteLength >= tiffStart + 8) {
          const byteOrder = String.fromCharCode(payload[tiffStart], payload[tiffStart + 1]);
          const le = byteOrder === 'II';
          if (le || byteOrder === 'MM') {
            const ifd0Offset = readUint32(payload, tiffStart + 4, le);
            const ifd0Abs = tiffStart + ifd0Offset;
            if (ifd0Abs + 2 <= payload.byteLength) {
              const entryCount = readUint16(payload, ifd0Abs, le);
              for (let i = 0; i < entryCount; i++) {
                const entryPos = ifd0Abs + 2 + i * 12;
                if (entryPos + 12 > payload.byteLength) break;
                const tag = readUint16(payload, entryPos, le);
                const count = readUint32(payload, entryPos + 4, le);
                const valOffset = readUint32(payload, entryPos + 8, le);
                const strStart = count <= 4 ? entryPos + 8 : tiffStart + valOffset;

                if (tag === 0x010f) summary.cameraMake = readAsciiString(payload, strStart, count);
                else if (tag === 0x0110) summary.cameraModel = readAsciiString(payload, strStart, count);
                else if (tag === 0x0131) summary.software = readAsciiString(payload, strStart, count);
                else if (tag === 0x0132) summary.dateTime = readAsciiString(payload, strStart, count);
                else if (tag === 0x8825) summary.hasGpsIfd = true;
              }
            }
          }
        }
      } else {
        const xmpProbe = readAsciiString(payload, 0, Math.min(29, payloadLen));
        if (xmpProbe && xmpProbe.includes('ns.adobe.com/xap')) {
          summary.hasXmpApp1 = true;
          summary.strippedCandidateBytes += segLen + 2;
        }
      }
    } else if (marker === 0xed) {
      summary.hasIptcApp13 = true;
      summary.strippedCandidateBytes += segLen + 2;
    } else if (marker === 0xfe) {
      summary.strippedCandidateBytes += segLen + 2;
    }

    offset += segLen;
  }

  return summary;
}

export function stripJpegMetadataSegments(jpeg: Uint8Array): {
  bytes: Uint8Array;
  segmentsRemoved: number;
  bytesRemoved: number;
} {
  if (jpeg.byteLength < 4 || jpeg[0] !== 0xff || jpeg[1] !== 0xd8) {
    return { bytes: jpeg, segmentsRemoved: 0, bytesRemoved: 0 };
  }

  const keptChunks: Uint8Array[] = [jpeg.subarray(0, 2)];
  let offset = 2;
  let segmentsRemoved = 0;

  while (offset + 2 <= jpeg.byteLength) {
    const markerStart = offset;
    if (jpeg[offset] !== 0xff) {
      keptChunks.push(jpeg.subarray(offset));
      break;
    }
    while (offset < jpeg.byteLength && jpeg[offset] === 0xff) offset++;
    if (offset >= jpeg.byteLength) {
      keptChunks.push(jpeg.subarray(markerStart));
      break;
    }
    const marker = jpeg[offset++];

    if (marker === 0xda || marker === 0xd9) {
      // Keep SOS + all entropy-coded scan data untouched (100% lossless!)
      keptChunks.push(jpeg.subarray(markerStart));
      break;
    }

    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      keptChunks.push(jpeg.subarray(markerStart, offset));
      continue;
    }

    if (offset + 2 > jpeg.byteLength) {
      keptChunks.push(jpeg.subarray(markerStart));
      break;
    }
    const segLen = (jpeg[offset] << 8) | jpeg[offset + 1];
    const segEnd = offset + segLen;
    if (segLen < 2 || segEnd > jpeg.byteLength) {
      keptChunks.push(jpeg.subarray(markerStart));
      break;
    }

    // Strip APP1 (EXIF/XMP), APP13 (IPTC/Photoshop), and COM (0xFE)
    if (marker === 0xe1 || marker === 0xed || marker === 0xfe) {
      segmentsRemoved += 1;
    } else {
      keptChunks.push(jpeg.subarray(markerStart, segEnd));
    }
    offset = segEnd;
  }

  if (segmentsRemoved === 0) {
    return { bytes: jpeg, segmentsRemoved: 0, bytesRemoved: 0 };
  }

  const totalLen = keptChunks.reduce((sum, c) => sum + c.byteLength, 0);
  const result = new Uint8Array(totalLen);
  let pos = 0;
  for (const chunk of keptChunks) {
    result.set(chunk, pos);
    pos += chunk.byteLength;
  }
  return {
    bytes: result,
    segmentsRemoved,
    bytesRemoved: jpeg.byteLength - result.byteLength,
  };
}

// Pure-TS lossless PNG encoder for Flate-compressed RGB/Grayscale PDF images
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.byteLength; i++) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.byteLength);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.byteLength, false);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  const crc = crc32(out.subarray(4, 8 + data.byteLength));
  view.setUint32(8 + data.byteLength, crc, false);
  return out;
}

function encodeRawPixelsToPng(
  pixels: Uint8Array,
  width: number,
  height: number,
  channels: 1 | 3
): Uint8Array | null {
  const rowBytes = width * channels;
  if (pixels.byteLength < rowBytes * height) return null;

  const rawScanlines = new Uint8Array((rowBytes + 1) * height);
  for (let y = 0; y < height; y++) {
    rawScanlines[y * (rowBytes + 1)] = 0; // Filter type 0 (None)
    rawScanlines.set(
      pixels.subarray(y * rowBytes, (y + 1) * rowBytes),
      y * (rowBytes + 1) + 1
    );
  }

  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, width, false);
  ihdrView.setUint32(4, height, false);
  ihdr[8] = 8; // bit depth
  ihdr[9] = channels === 3 ? 2 : 0; // color type: 2=RGB, 0=Grayscale
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = deflateSync(rawScanlines, { level: 6 });
  // Wrap raw deflate in zlib header + adler32
  let s1 = 1;
  let s2 = 0;
  for (let i = 0; i < rawScanlines.length; i++) {
    s1 = (s1 + rawScanlines[i]) % 65521;
    s2 = (s2 + s1) % 65521;
  }
  const adler = ((s2 << 16) | s1) >>> 0;
  const zlibData = new Uint8Array(2 + compressed.byteLength + 4);
  zlibData[0] = 0x78;
  zlibData[1] = 0x9c;
  zlibData.set(compressed, 2);
  new DataView(zlibData.buffer).setUint32(2 + compressed.byteLength, adler, false);

  const sig = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const c1 = pngChunk('IHDR', ihdr);
  const c2 = pngChunk('IDAT', zlibData);
  const c3 = pngChunk('IEND', new Uint8Array(0));

  const png = new Uint8Array(sig.byteLength + c1.byteLength + c2.byteLength + c3.byteLength);
  let pos = 0;
  for (const part of [sig, c1, c2, c3]) {
    png.set(part, pos);
    pos += part.byteLength;
  }
  return png;
}

export async function extractEmbeddedImagesAndAuditExif(
  bytes: Uint8Array
): Promise<ImageExifAuditReport> {
  const pdfDoc = await PDFDocument.load(bytes, { updateMetadata: false });
  const images: ExtractedImageItem[] = [];
  const zipEntries: Record<string, Uint8Array> = {};

  let idx = 1;
  for (const [ref, obj] of pdfDoc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    const dict = obj.dict;
    const subtype = dict.get(PDFName.of('Subtype'))?.toString();
    if (subtype !== '/Image') continue;

    const widthObj = dict.lookup(PDFName.of('Width'));
    const heightObj = dict.lookup(PDFName.of('Height'));
    const bpcObj = dict.lookup(PDFName.of('BitsPerComponent'));
    const width = widthObj instanceof PDFNumber ? widthObj.asNumber() : 0;
    const height = heightObj instanceof PDFNumber ? heightObj.asNumber() : 0;
    const bpc = bpcObj instanceof PDFNumber ? bpcObj.asNumber() : 8;
    const filter = dict.get(PDFName.of('Filter'))?.toString() ?? 'None';
    const colorSpace = dict.get(PDFName.of('ColorSpace'))?.toString() ?? 'Unknown';
    const rawContents = obj.contents;

    let format: ExtractedImageItem['format'] = 'raw';
    let outBytes: Uint8Array = rawContents;
    let exif: ExifTagSummary | null = null;
    let ext = 'bin';

    if (filter.includes('DCTDecode')) {
      format = 'jpeg';
      ext = 'jpg';
      outBytes = new Uint8Array(rawContents);
      exif = parseJpegExifSummary(outBytes);
    } else if (filter.includes('FlateDecode') && bpc === 8 && width > 0 && height > 0) {
      const channels = colorSpace.includes('DeviceRGB')
        ? 3
        : colorSpace.includes('DeviceGray')
          ? 1
          : null;
      if (channels) {
        try {
          const decoded = unzlibSync(rawContents);
          const png = encodeRawPixelsToPng(decoded, width, height, channels);
          if (png) {
            format = 'png';
            ext = 'png';
            outBytes = png;
          }
        } catch {
          // Keep as raw fallback
        }
      }
    }

    const padded = String(idx).padStart(3, '0');
    const filename = `image-${padded}-${width}x${height}.${ext}`;
    if (format === 'jpeg' || format === 'png') {
      zipEntries[filename] = outBytes;
    }

    images.push({
      id: `img-${idx}-${ref.toString()}`,
      filename,
      objectRef: ref.toString(),
      format,
      width,
      height,
      colorSpace,
      filter,
      byteLength: outBytes.byteLength,
      bytes: outBytes,
      exif,
    });
    idx += 1;
  }

  const extractableCount = Object.keys(zipEntries).length;
  const zipBytes = extractableCount > 0 ? zipSync(zipEntries, { level: 0 }) : null;
  const imagesWithExif = images.filter(
    (img) => img.exif && (img.exif.hasExifApp1 || img.exif.hasXmpApp1 || img.exif.hasIptcApp13)
  ).length;
  const imagesWithGps = images.filter((img) => img.exif?.hasGpsIfd).length;
  const totalImageBytes = images.reduce((sum, img) => sum + img.byteLength, 0);

  return {
    totalImages: images.length,
    extractableCount,
    imagesWithExif,
    imagesWithGps,
    totalImageBytes,
    images,
    zipBytes,
  };
}

export async function stripEmbeddedImageExif(bytes: Uint8Array): Promise<StripImageExifResult> {
  const pdfDoc = await PDFDocument.load(bytes, { updateMetadata: false });
  let jpegsScanned = 0;
  let jpegsStripped = 0;
  let segmentsRemoved = 0;
  let exifBytesRemoved = 0;

  for (const [ref, obj] of pdfDoc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    const dict = obj.dict;
    const subtype = dict.get(PDFName.of('Subtype'))?.toString();
    const filter = dict.get(PDFName.of('Filter'))?.toString() ?? '';
    if (subtype !== '/Image' || !filter.includes('DCTDecode')) continue;

    jpegsScanned += 1;
    const stripped = stripJpegMetadataSegments(obj.contents);
    if (stripped.segmentsRemoved > 0) {
      jpegsStripped += 1;
      segmentsRemoved += stripped.segmentsRemoved;
      exifBytesRemoved += stripped.bytesRemoved;
      dict.set(PDFName.of('Length'), PDFNumber.of(stripped.bytes.byteLength));
      pdfDoc.context.assign(ref, PDFRawStream.of(dict, stripped.bytes));
    }
  }

  const outBytes = await pdfDoc.save({ useObjectStreams: true });
  return {
    bytes: outBytes,
    jpegsScanned,
    jpegsStripped,
    segmentsRemoved,
    exifBytesRemoved,
  };
}

// ---------------------------------------------------------------------------
// 4. Synthetic 1-Tap Offline Demo Fixtures for v3.0 Forensics & Dedup
// ---------------------------------------------------------------------------

/**
 * Generates a completely benign synthetic Demo PDF containing:
 * - Hex-escaped /#4A#53 (obfuscated /JS) marker + /OpenAction
 * - An XMP XML /Metadata stream with CreatorTool & Author
 * - Two incremental %%EOF markers (shadow revision)
 * Safe for 1-tap offline testing of Threat Scan & Deep Sanitizer.
 */
export async function createDemoThreatAndXmpPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle('Demo Security Audit Fixture');
  doc.setAuthor('PocketPDF Demo Generator');
  doc.setCreator('Demo-Creator-Suite 9.4');
  doc.setProducer('Demo-Producer-Engine');

  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const page = doc.addPage([595.28, 841.89]);
  page.drawText('PocketPDF v3.0 — Synthetic Security & XMP Demo PDF', {
    x: 48,
    y: 760,
    size: 16,
    font: bold,
    color: rgb(0.08, 0.14, 0.28),
  });
  page.drawText(
    'This safe offline fixture embeds benign demo markers (/OpenAction, obfuscated /#4A#53,',
    { x: 48, y: 726, size: 11, font, color: rgb(0.25, 0.3, 0.4) }
  );
  page.drawText(
    'an XMP XML metadata packet, and a second %%EOF shadow revision) to test Deep Sanitizer.',
    { x: 48, y: 710, size: 11, font, color: rgb(0.25, 0.3, 0.4) }
  );

  // Embed real XMP XML metadata stream attached to Catalog
  const xmpXml = `<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/">
  <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
    <rdf:Description xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:pdf="http://ns.adobe.com/pdf/1.3/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmpMM="http://ns.adobe.com/xap/1.0/mm/">
      <xmp:CreatorTool>Demo Photoshop CC 2025 (Internal Build)</xmp:CreatorTool>
      <pdf:Producer>Demo-XMP-Leak-Engine</pdf:Producer>
      <xmpMM:DocumentID>uuid:demo-99a8-4b7c-pocketpdf</xmpMM:DocumentID>
      <dc:creator><rdf:Seq><rdf:li>Demo Internal Auditor</rdf:li></rdf:Seq></dc:creator>
    </rdf:Description>
  </rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>`;
  const xmpBytes = new TextEncoder().encode(xmpXml);
  const xmpDict = doc.context.obj({
    Type: PDFName.of('Metadata'),
    Subtype: PDFName.of('XML'),
    Length: xmpBytes.byteLength,
  });
  const xmpRef = doc.context.register(PDFRawStream.of(xmpDict, xmpBytes));
  doc.catalog.set(PDFName.of('Metadata'), xmpRef);

  // Attach benign /OpenAction with hex-obfuscated /#4A#53 (decodes to /JS)
  const actionDict = doc.context.obj({
    Type: PDFName.of('Action'),
    S: PDFName.of('JavaScript'),
  });
  actionDict.set(PDFName.of('#4A#53'), doc.context.obj('(/* benign demo audit marker */)'));
  doc.catalog.set(PDFName.of('OpenAction'), doc.context.register(actionDict));

  const baseBytes = await doc.save({ useObjectStreams: false });

  // Append a harmless comment-only incremental shadow revision marker (second %%EOF)
  const shadowTail = new TextEncoder().encode('\n% Demo incremental shadow revision marker\n%%EOF\n');
  const combined = new Uint8Array(baseBytes.byteLength + shadowTail.byteLength);
  combined.set(baseBytes, 0);
  combined.set(shadowTail, baseBytes.byteLength);
  return combined;
}

/**
 * Constructs a valid tiny 8x8 JPEG with a real APP1 EXIF segment containing
 * Make ("PocketCam"), Model ("Vault-X1"), and a GPS IFD pointer (tag 0x8825).
 */
export function buildDemoJpegWithExif(): Uint8Array {
  // Valid minimal 1x1 baseline JPEG (SOI + APP0 + DQT + SOF0 + DHT + SOS + data + EOI)
  const base64Jpeg =
    '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
  const rawBin =
    typeof atob === 'function'
      ? Uint8Array.from(atob(base64Jpeg), (c) => c.charCodeAt(0))
      : new Uint8Array(Buffer.from(base64Jpeg, 'base64'));

  // Build valid little-endian TIFF EXIF APP1 payload with 3 IFD0 tags: Make, Model, GPS IFD
  const makeStr = 'PocketCam\0'; // 10 bytes
  const modelStr = 'Vault-X1\0'; // 9 bytes
  // Layout inside TIFF (starting at offset 0 of TIFF):
  // 0..7:   "II" (0x49 0x49), 0x002A, IFD0 offset = 8
  // 8..9:   entryCount = 3
  // 10..45: 3 entries * 12 bytes
  // 46..49: nextIFD = 0
  // 50..59: Make string ("PocketCam\0")
  // 60..68: Model string ("Vault-X1\0")
  // 70..75: Minimal GPS IFD (0 entries)
  const tiff = new Uint8Array(80);
  const view = new DataView(tiff.buffer);
  tiff[0] = 0x49; // I
  tiff[1] = 0x49; // I (little endian)
  view.setUint16(2, 42, true);
  view.setUint32(4, 8, true);
  view.setUint16(8, 3, true); // 3 entries

  // Entry 0: Make (0x010F), ASCII (2), count 10, offset 50
  view.setUint16(10, 0x010f, true);
  view.setUint16(12, 2, true);
  view.setUint32(14, makeStr.length, true);
  view.setUint32(18, 50, true);

  // Entry 1: Model (0x0110), ASCII (2), count 9, offset 60
  view.setUint16(22, 0x0110, true);
  view.setUint16(24, 2, true);
  view.setUint32(26, modelStr.length, true);
  view.setUint32(30, 60, true);

  // Entry 2: GPSInfoIFDPointer (0x8825), LONG (4), count 1, offset 70
  view.setUint16(34, 0x8825, true);
  view.setUint16(36, 4, true);
  view.setUint32(38, 1, true);
  view.setUint32(42, 70, true);

  view.setUint32(46, 0, true); // Next IFD = 0

  for (let i = 0; i < makeStr.length; i++) tiff[50 + i] = makeStr.charCodeAt(i);
  for (let i = 0; i < modelStr.length; i++) tiff[60 + i] = modelStr.charCodeAt(i);
  view.setUint16(70, 0, true);

  // APP1 segment: FF E1 <lenHi> <lenLo> "Exif\0\0" <tiff>
  const app1PayloadLen = 6 + tiff.byteLength;
  const app1SegLen = app1PayloadLen + 2;
  const app1 = new Uint8Array(2 + app1SegLen);
  app1[0] = 0xff;
  app1[1] = 0xe1;
  app1[2] = (app1SegLen >> 8) & 0xff;
  app1[3] = app1SegLen & 0xff;
  app1[4] = 0x45; // E
  app1[5] = 0x78; // x
  app1[6] = 0x69; // i
  app1[7] = 0x66; // f
  app1[8] = 0x00;
  app1[9] = 0x00;
  app1.set(tiff, 10);

  // Splice APP1 right after SOI (FF D8)
  const out = new Uint8Array(rawBin.byteLength + app1.byteLength);
  out.set(rawBin.subarray(0, 2), 0);
  out.set(app1, 2);
  out.set(rawBin.subarray(2), 2 + app1.byteLength);
  return out;
}

/**
 * Generates a 3-page Demo PDF containing the SAME EXIF/GPS-tagged JPEG embedded
 * 3 separate times as distinct XObjects (simulating merged PDFs with repeated logos)
 * so users & tests can test BOTH EXIF/GPS stripping AND SHA-256 XObject deduplication!
 */
export async function createDemoExifAndDupImagesPdf(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle('Demo EXIF & Duplicate Logos Fixture');
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const jpegBytes = buildDemoJpegWithExif();

  for (let p = 1; p <= 3; p++) {
    // Intentionally embed the identical JPEG fresh per page to simulate merged duplicate assets
    const embedded = await doc.embedJpg(jpegBytes);
    const page = doc.addPage([595.28, 841.89]);
    page.drawText(`Page ${p} — Demo Embedded JPEG (With EXIF + GPS + Duplicate XObject)`, {
      x: 44,
      y: 780,
      size: 13,
      font,
      color: rgb(0.1, 0.16, 0.3),
    });
    page.drawImage(embedded, { x: 44, y: 620, width: 120, height: 120 });
  }

  return doc.save({ useObjectStreams: false });
}
