import {
  PDFArray,
  PDFBool,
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

function pdfStringToJs(val: unknown): string {
  if (val instanceof PDFString || val instanceof PDFHexString) {
    return val.decodeText();
  }
  if (val instanceof PDFName) {
    return val.decodeText();
  }
  if (val instanceof PDFNumber) {
    return String(val.asNumber());
  }
  return '';
}

function csvEscape(val: string | number): string {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest('SHA-256', copy.buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/* ============================================================================
 * PART 6 · TOOL 1: PDF PERMISSIONS, ENCRYPTION & RESTRICTION AUDITOR
 * ========================================================================== */

export interface PdfPermissionsAuditReport {
  isEncrypted: boolean;
  filter: string | null;
  versionV: number | null;
  revisionR: number | null;
  keyLengthBits: number | null;
  cipherSummary: string;
  encryptMetadata: boolean | null;
  rawPValue: number | null;
  permissions: {
    printLowRes: boolean;
    modifyContents: boolean;
    copyTextAndGraphics: boolean;
    addOrModifyAnnotations: boolean;
    fillFormFields: boolean;
    accessibilityExtract: boolean;
    assembleDocument: boolean;
    printHighRes: boolean;
  };
  securityGrade: 'Unencrypted' | 'Weak (RC4)' | 'Moderate (AES-128)' | 'Strong (AES-256)';
  recommendations: string[];
}

export async function inspectPdfPermissionsAndEncryption(
  buffer: Uint8Array
): Promise<PdfPermissionsAuditReport> {
  const doc = await PDFDocument.load(buffer, { updateMetadata: false, ignoreEncryption: true });
  const trailerEncrypt = doc.context.trailerInfo.Encrypt;
  const encryptDict = trailerEncrypt
    ? doc.context.lookupMaybe(trailerEncrypt, PDFDict)
    : undefined;

  if (!encryptDict) {
    return {
      isEncrypted: false,
      filter: null,
      versionV: null,
      revisionR: null,
      keyLengthBits: null,
      cipherSummary: 'None (Plaintext ISO 32000)',
      encryptMetadata: null,
      rawPValue: null,
      permissions: {
        printLowRes: true,
        modifyContents: true,
        copyTextAndGraphics: true,
        addOrModifyAnnotations: true,
        fillFormFields: true,
        accessibilityExtract: true,
        assembleDocument: true,
        printHighRes: true,
      },
      securityGrade: 'Unencrypted',
      recommendations: [
        'PDF is unencrypted. Use AES-256 Lock & Unlock before sharing confidential statements or legal packets.',
      ],
    };
  }

  const filter = pdfStringToJs(encryptDict.get(PDFName.of('Filter'))) || 'Standard';
  const vObj = encryptDict.get(PDFName.of('V'));
  const rObj = encryptDict.get(PDFName.of('R'));
  const lenObj = encryptDict.get(PDFName.of('Length'));
  const pObj = encryptDict.get(PDFName.of('P'));
  const encMetaObj = encryptDict.get(PDFName.of('EncryptMetadata'));

  const versionV = vObj instanceof PDFNumber ? vObj.asNumber() : null;
  const revisionR = rObj instanceof PDFNumber ? rObj.asNumber() : null;
  const rawPValue = pObj instanceof PDFNumber ? pObj.asNumber() : null;
  const keyLengthBits =
    lenObj instanceof PDFNumber
      ? lenObj.asNumber()
      : versionV === 5
        ? 256
        : versionV === 4
          ? 128
          : versionV === 1
            ? 40
            : 128;

  const encryptMetadata =
    encMetaObj instanceof PDFBool ? encMetaObj.asBoolean() : true;

  // ISO 32000 Table 22 permission bits (1-based bit positions: bit 3 = 1<<2, etc.)
  const p = rawPValue ?? -4;
  const hasBit = (bit1Based: number) => ((p >>> (bit1Based - 1)) & 1) === 1;

  const permissions = {
    printLowRes: hasBit(3),
    modifyContents: hasBit(4),
    copyTextAndGraphics: hasBit(5),
    addOrModifyAnnotations: hasBit(6),
    fillFormFields: hasBit(9),
    accessibilityExtract: hasBit(10),
    assembleDocument: hasBit(11),
    printHighRes: hasBit(12),
  };

  let securityGrade: PdfPermissionsAuditReport['securityGrade'] = 'Weak (RC4)';
  let cipherSummary = `RC4-${keyLengthBits}-bit (V=${versionV ?? '?'}, R=${revisionR ?? '?'})`;
  if ((versionV ?? 0) >= 5 || keyLengthBits >= 256) {
    securityGrade = 'Strong (AES-256)';
    cipherSummary = `ISO 32000-2 AES-256 (V=${versionV}, R=${revisionR ?? 6})`;
  } else if ((versionV ?? 0) === 4) {
    securityGrade = 'Moderate (AES-128)';
    cipherSummary = `AES-128 / RC4-128 (V=4, R=${revisionR ?? 4})`;
  }

  const recommendations: string[] = [];
  if (securityGrade === 'Weak (RC4)') {
    recommendations.push('Legacy RC4 encryption detected — re-encrypt using AES-256 Lock & Unlock.');
  }
  if (!permissions.accessibilityExtract) {
    recommendations.push('Accessibility text extraction bit is blocked; screen readers may struggle.');
  }
  if (securityGrade === 'Strong (AES-256)') {
    recommendations.push('Modern AES-256 encryption verified.');
  }

  return {
    isEncrypted: true,
    filter,
    versionV,
    revisionR,
    keyLengthBits,
    cipherSummary,
    encryptMetadata,
    rawPValue,
    permissions,
    securityGrade,
    recommendations,
  };
}

/* ============================================================================
 * PART 6 · TOOL 2: INVISIBLE FORENSIC FINGERPRINT EMBEDDER & DETECTOR
 * ========================================================================== */

export interface ForensicFingerprintPayload {
  recipientId: string;
  campaignTag: string;
  issuedAtIso: string;
  fingerprintHash: string;
  invisibleStreamEmbedded: boolean;
}

export async function embedInvisibleForensicFingerprint(
  buffer: Uint8Array,
  options: { recipientId: string; campaignTag?: string; includeInvisiblePageTag?: boolean }
): Promise<{ bytes: Uint8Array; payload: ForensicFingerprintPayload }> {
  const recipientId = options.recipientId.trim();
  if (!recipientId) {
    throw new Error('Enter a Recipient ID or Email to generate an invisible forensic fingerprint.');
  }
  const campaignTag = (options.campaignTag || 'POCKETPDF-CONFIDENTIAL').trim();
  const issuedAtIso = new Date().toISOString();
  const doc = await PDFDocument.load(buffer, { updateMetadata: false });

  const seed = new TextEncoder().encode(
    `${recipientId}|${campaignTag}|${issuedAtIso}|${buffer.byteLength}`
  );
  const fingerprintHash = (await sha256Hex(seed)).slice(0, 32);

  const encodedPayload = JSON.stringify({
    recipientId,
    campaignTag,
    issuedAtIso,
    fingerprintHash,
  });

  doc.catalog.set(
    PDFName.of('PocketPDF_ForensicFingerprint'),
    PDFString.of(encodedPayload)
  );
  // Also mirror compact trace token in Keywords if absent
  const existingKw = doc.getKeywords() ?? '';
  const tagToken = `PPDF-FP:${fingerprintHash.slice(0, 12)}`;
  if (!existingKw.includes(tagToken)) {
    doc.setKeywords(
      [...existingKw.split(/[,\s]+/).filter(Boolean), tagToken]
    );
  }

  const includeInvisiblePageTag = options.includeInvisiblePageTag ?? true;
  if (includeInvisiblePageTag && doc.getPageCount() > 0) {
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const pages = doc.getPages();
    const invisibleToken = sanitizeWinAnsi(`PPDF-TRACE:${fingerprintHash}:${recipientId}`);
    for (const page of pages) {
      page.drawText(invisibleToken.slice(0, 96), {
        x: 6,
        y: 4,
        size: 1.2,
        font,
        color: rgb(1, 1, 1),
        opacity: 0.01,
      });
    }
  }

  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return {
    bytes,
    payload: {
      recipientId,
      campaignTag,
      issuedAtIso,
      fingerprintHash,
      invisibleStreamEmbedded: includeInvisiblePageTag,
    },
  };
}

export async function detectInvisibleForensicFingerprint(
  buffer: Uint8Array
): Promise<{ found: boolean; payload: ForensicFingerprintPayload | null; keywordTrace: string | null }> {
  const doc = await PDFDocument.load(buffer, { updateMetadata: false, ignoreEncryption: true });
  const raw = doc.catalog.get(PDFName.of('PocketPDF_ForensicFingerprint'));
  const kw = doc.getKeywords() ?? '';
  const kwMatch = kw.match(/PPDF-FP:[0-9a-f]{12}/i);

  if (raw) {
    const decoded = pdfStringToJs(raw);
    try {
      const parsed = JSON.parse(decoded) as Partial<ForensicFingerprintPayload>;
      if (parsed.recipientId && parsed.fingerprintHash) {
        return {
          found: true,
          payload: {
            recipientId: parsed.recipientId,
            campaignTag: parsed.campaignTag ?? 'UNKNOWN',
            issuedAtIso: parsed.issuedAtIso ?? '',
            fingerprintHash: parsed.fingerprintHash,
            invisibleStreamEmbedded: true,
          },
          keywordTrace: kwMatch ? kwMatch[0] : null,
        };
      }
    } catch {
      // fall through
    }
  }

  return {
    found: Boolean(kwMatch),
    payload: null,
    keywordTrace: kwMatch ? kwMatch[0] : null,
  };
}

/* ============================================================================
 * PART 6 · TOOL 3: INTERACTIVE DIGITAL SIGNATURE PLACEHOLDER (/Sig) BUILDER
 * ========================================================================== */

export interface SignaturePlaceholderOptions {
  pageNumber: number; // 1-based
  fieldName: string;
  signerLabel: string;
  x: number;
  y: number;
  width: number;
  height: number;
  includeDateLine?: boolean;
}

export async function addSignaturePlaceholderField(
  buffer: Uint8Array,
  options: SignaturePlaceholderOptions
): Promise<{ bytes: Uint8Array; fieldName: string; pageApplied: number }> {
  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  const total = doc.getPageCount();
  const pageIdx = Math.max(0, Math.min(total - 1, Math.floor(options.pageNumber) - 1));
  const page = doc.getPage(pageIdx);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  const w = Math.max(120, Math.min(460, options.width || 220));
  const h = Math.max(44, Math.min(180, options.height || 68));
  const x = Math.max(18, options.x);
  const y = Math.max(18, options.y);
  const fieldName = (options.fieldName || 'Signature_1').trim().replace(/\s+/g, '_');
  const signerLabel = sanitizeWinAnsi((options.signerLabel || 'Authorized Signatory').trim());

  // Draw crisp visual placeholder frame & "SIGN HERE" cue
  page.drawRectangle({
    x,
    y,
    width: w,
    height: h,
    color: rgb(0.96, 0.99, 1),
    borderColor: rgb(0.02, 0.65, 0.8),
    borderWidth: 1.2,
    borderDashArray: [4, 3],
  });
  page.drawRectangle({
    x,
    y: y + h - 16,
    width: 68,
    height: 16,
    color: rgb(0.02, 0.65, 0.8),
  });
  page.drawText('SIGN HERE', {
    x: x + 8,
    y: y + h - 11.5,
    size: 7.5,
    font: bold,
    color: rgb(1, 1, 1),
  });
  page.drawLine({
    start: { x: x + 10, y: y + 18 },
    end: { x: x + w - 10, y: y + 18 },
    thickness: 0.7,
    color: rgb(0.45, 0.55, 0.68),
  });
  page.drawText(
    `${signerLabel}${options.includeDateLine ?? true ? '  |  Date: ____ / ____ / ______' : ''}`.slice(0, 56),
    {
      x: x + 10,
      y: y + 6,
      size: 7.5,
      font: regular,
      color: rgb(0.28, 0.35, 0.45),
    }
  );

  // Create genuine ISO 32000 /FT /Sig Widget Annotation + AcroForm /Fields entry
  const sigWidgetDict = doc.context.obj({
    Type: PDFName.of('Annot'),
    Subtype: PDFName.of('Widget'),
    FT: PDFName.of('Sig'),
    T: PDFString.of(fieldName),
    TU: PDFString.of(`Digital signature box for ${signerLabel}`),
    Rect: [x, y, x + w, y + h],
    F: 4, // Print flag
    P: page.ref,
  });
  const sigRef = doc.context.register(sigWidgetDict);

  let annots = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
  if (!annots) {
    annots = doc.context.obj([]);
    page.node.set(PDFName.of('Annots'), annots);
  }
  annots.push(sigRef);

  let acroForm = doc.catalog.lookupMaybe(PDFName.of('AcroForm'), PDFDict);
  if (!acroForm) {
    acroForm = doc.context.obj({
      Fields: [],
      SigFlags: 1, // SignaturesExist
    });
    doc.catalog.set(PDFName.of('AcroForm'), acroForm);
  }
  let fields = acroForm.lookupMaybe(PDFName.of('Fields'), PDFArray);
  if (!fields) {
    fields = doc.context.obj([]);
    acroForm.set(PDFName.of('Fields'), fields);
  }
  fields.push(sigRef);

  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return { bytes, fieldName, pageApplied: pageIdx + 1 };
}

/* ============================================================================
 * PART 6 · TOOL 4: ACROFORM FIELD INSPECTOR, BULK RENAMER & TOOLTIP EDITOR
 * ========================================================================== */

export interface DetailedAcroFormField {
  name: string;
  fieldType: string;
  tooltip: string;
  readOnly: boolean;
  required: boolean;
}

export interface BulkFieldRenameEdit {
  oldName: string;
  newName: string;
  tooltip?: string;
  readOnly?: boolean;
  required?: boolean;
}

export async function inspectDetailedAcroFormFields(
  buffer: Uint8Array
): Promise<DetailedAcroFormField[]> {
  const doc = await PDFDocument.load(buffer, { updateMetadata: false, ignoreEncryption: true });
  const form = doc.getForm();
  const fields = form.getFields();

  return fields.map((f) => {
    const dict = f.acroField.dict;
    const ft = pdfStringToJs(dict.get(PDFName.of('FT'))) || f.constructor.name;
    const tu = pdfStringToJs(dict.get(PDFName.of('TU')));
    return {
      name: f.getName(),
      fieldType: ft,
      tooltip: tu,
      readOnly: f.isReadOnly(),
      required: f.isRequired(),
    };
  });
}

export async function bulkUpdateAcroFormFields(
  buffer: Uint8Array,
  edits: BulkFieldRenameEdit[],
  options?: { globalPrefix?: string; markAllReadOnly?: boolean }
): Promise<{ bytes: Uint8Array; updatedCount: number }> {
  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  const form = doc.getForm();
  const editMap = new Map(edits.map((e) => [e.oldName, e]));
  const prefix = (options?.globalPrefix ?? '').trim();
  let updatedCount = 0;

  for (const field of form.getFields()) {
    const currentName = field.getName();
    const edit = editMap.get(currentName);
    const dict = field.acroField.dict;
    let changed = false;

    const targetBase = edit?.newName?.trim() || currentName;
    const finalName =
      prefix && !targetBase.startsWith(prefix) ? `${prefix}${targetBase}` : targetBase;

    if (finalName !== currentName) {
      dict.set(PDFName.of('T'), PDFString.of(finalName));
      changed = true;
    }
    if (edit?.tooltip !== undefined) {
      dict.set(PDFName.of('TU'), PDFString.of(edit.tooltip));
      changed = true;
    }
    if (options?.markAllReadOnly || edit?.readOnly === true) {
      field.enableReadOnly();
      changed = true;
    } else if (edit?.readOnly === false) {
      field.disableReadOnly();
      changed = true;
    }
    if (edit?.required === true) {
      field.enableRequired();
      changed = true;
    } else if (edit?.required === false) {
      field.disableRequired();
      changed = true;
    }
    if (changed) updatedCount += 1;
  }

  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return { bytes, updatedCount };
}

/* ============================================================================
 * PART 6 · TOOL 5: ANNOTATIONS & REVIEW COMMENTS REPORT EXPORTER
 * ========================================================================== */

export interface ExtractedAnnotationItem {
  pageNumber: number;
  subtype: string;
  author: string;
  contents: string;
  modifiedDate: string;
  rect: [number, number, number, number] | null;
}

export interface AnnotationsReportResult {
  totalAnnotations: number;
  bySubtype: Record<string, number>;
  items: ExtractedAnnotationItem[];
  markdown: string;
  csv: string;
}

export async function extractAnnotationsReviewReport(
  buffer: Uint8Array
): Promise<AnnotationsReportResult> {
  const doc = await PDFDocument.load(buffer, { updateMetadata: false, ignoreEncryption: true });
  const items: ExtractedAnnotationItem[] = [];
  const bySubtype: Record<string, number> = {};

  doc.getPages().forEach((page, pIdx) => {
    const annots = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
    if (!annots) return;
    for (let i = 0; i < annots.size(); i += 1) {
      const annotDict = doc.context.lookupMaybe(annots.get(i), PDFDict);
      if (!annotDict) continue;
      const subtype = pdfStringToJs(annotDict.get(PDFName.of('Subtype'))) || 'Unknown';
      if (subtype === 'Popup') continue;
      const author = pdfStringToJs(annotDict.get(PDFName.of('T'))) || 'Anonymous';
      const contents = pdfStringToJs(annotDict.get(PDFName.of('Contents'))).trim();
      const mod = pdfStringToJs(annotDict.get(PDFName.of('M')));
      const rectArr = annotDict.lookupMaybe(PDFName.of('Rect'), PDFArray);
      let rect: [number, number, number, number] | null = null;
      if (rectArr && rectArr.size() === 4) {
        const nums = [0, 1, 2, 3].map((k) => {
          const v = rectArr.get(k);
          return v instanceof PDFNumber ? Number(v.asNumber().toFixed(1)) : 0;
        });
        rect = [nums[0], nums[1], nums[2], nums[3]];
      }

      bySubtype[subtype] = (bySubtype[subtype] ?? 0) + 1;
      items.push({
        pageNumber: pIdx + 1,
        subtype,
        author,
        contents,
        modifiedDate: mod,
        rect,
      });
    }
  });

  const mdLines = [
    '# PDF Annotation & Review Notes Report',
    '',
    `- **Total Annotations:** ${items.length}`,
    '',
    ...items.map(
      (it, idx) =>
        `${idx + 1}. **Page ${it.pageNumber} · ${it.subtype}** (${it.author}): ${it.contents || '(No text note)'}`
    ),
  ];

  const csvLines = [
    'Page,Subtype,Author,Contents,ModifiedDate',
    ...items.map((it) =>
      [it.pageNumber, it.subtype, it.author, it.contents, it.modifiedDate].map(csvEscape).join(',')
    ),
  ];

  return {
    totalAnnotations: items.length,
    bySubtype,
    items,
    markdown: mdLines.join('\n'),
    csv: csvLines.join('\n'),
  };
}

export async function generateAnnotationsReportPdf(
  report: AnnotationsReportResult,
  sourceName = 'Document'
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  let page = doc.addPage([595.28, 841.89]);
  let y = 786;

  page.drawText('PDF REVIEW & ANNOTATION DIGEST', {
    x: 42,
    y,
    size: 16,
    font: bold,
    color: rgb(0.05, 0.12, 0.24),
  });
  y -= 20;
  page.drawText(
    sanitizeWinAnsi(`Source: ${sourceName}  |  Total Annotations: ${report.totalAnnotations}`),
    { x: 42, y, size: 10, font: regular, color: rgb(0.32, 0.4, 0.52) }
  );
  y -= 24;

  for (const [idx, it] of report.items.entries()) {
    if (y < 74) {
      page = doc.addPage([595.28, 841.89]);
      y = 786;
    }
    page.drawText(
      sanitizeWinAnsi(`${idx + 1}. Page ${it.pageNumber} [${it.subtype}] — ${it.author}`),
      { x: 42, y, size: 10.5, font: bold, color: rgb(0.08, 0.16, 0.28) }
    );
    y -= 14;
    const note = sanitizeWinAnsi(it.contents || '(Visual markup without text comment)').slice(0, 120);
    page.drawText(note, {
      x: 54,
      y,
      size: 9.5,
      font: regular,
      color: rgb(0.22, 0.28, 0.36),
    });
    y -= 18;
  }

  doc.setTitle(`Annotation Report - ${sanitizeWinAnsi(sourceName)}`);
  return doc.save({ useObjectStreams: true, addDefaultPage: false });
}

/* ============================================================================
 * PART 6 · TOOL 6: ANNOTATION & STAMP PERMANENT FLATTENER / BAKER
 * ========================================================================== */

export async function flattenAndBakeAnnotations(
  buffer: Uint8Array,
  options?: { keepLinks?: boolean; bakeTextBadges?: boolean }
): Promise<{ bytes: Uint8Array; flattenedCount: number; preservedLinks: number }> {
  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const keepLinks = options?.keepLinks ?? true;
  const bakeTextBadges = options?.bakeTextBadges ?? true;

  let flattenedCount = 0;
  let preservedLinks = 0;

  for (const page of doc.getPages()) {
    const annots = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
    if (!annots) continue;
    const kept: PDFRef[] = [];

    for (let i = 0; i < annots.size(); i += 1) {
      const rawEntry = annots.get(i);
      const annotDict = doc.context.lookupMaybe(rawEntry, PDFDict);
      if (!annotDict) continue;
      const subtype = pdfStringToJs(annotDict.get(PDFName.of('Subtype')));

      if (keepLinks && subtype === 'Link') {
        if (rawEntry instanceof PDFRef) kept.push(rawEntry);
        preservedLinks += 1;
        continue;
      }
      if (subtype === 'Widget') {
        if (rawEntry instanceof PDFRef) kept.push(rawEntry);
        continue;
      }

      // Bake visual representation onto static page canvas
      const rectArr = annotDict.lookupMaybe(PDFName.of('Rect'), PDFArray);
      if (rectArr && rectArr.size() === 4) {
        const nums = [0, 1, 2, 3].map((k) => {
          const v = rectArr.get(k);
          return v instanceof PDFNumber ? v.asNumber() : 0;
        });
        const x1 = Math.min(nums[0], nums[2]);
        const y1 = Math.min(nums[1], nums[3]);
        const w = Math.max(12, Math.abs(nums[2] - nums[0]));
        const h = Math.max(10, Math.abs(nums[3] - nums[1]));
        const note = pdfStringToJs(annotDict.get(PDFName.of('Contents'))).trim();

        if (subtype === 'Highlight') {
          page.drawRectangle({
            x: x1,
            y: y1,
            width: w,
            height: h,
            color: rgb(1, 0.92, 0.25),
            opacity: 0.34,
          });
        } else if (subtype === 'Underline') {
          page.drawLine({
            start: { x: x1, y: y1 + 1 },
            end: { x: x1 + w, y: y1 + 1 },
            thickness: 1.4,
            color: rgb(0.05, 0.65, 0.85),
          });
        } else if (subtype === 'StrikeOut') {
          page.drawLine({
            start: { x: x1, y: y1 + h / 2 },
            end: { x: x1 + w, y: y1 + h / 2 },
            thickness: 1.4,
            color: rgb(0.88, 0.16, 0.28),
          });
        } else if (bakeTextBadges && (subtype === 'Text' || subtype === 'FreeText')) {
          const label = sanitizeWinAnsi(note || 'Note').slice(0, 48);
          page.drawRectangle({
            x: x1,
            y: y1,
            width: Math.max(w, Math.min(220, label.length * 4.8 + 12)),
            height: Math.max(16, h),
            color: rgb(1, 0.97, 0.78),
            borderColor: rgb(0.82, 0.62, 0.12),
            borderWidth: 0.8,
          });
          page.drawText(label, {
            x: x1 + 4,
            y: y1 + 4,
            size: 7.5,
            font,
            color: rgb(0.18, 0.14, 0.04),
          });
        }
      }
      flattenedCount += 1;
    }

    if (kept.length > 0) {
      const nextArr = doc.context.obj([]);
      kept.forEach((r) => nextArr.push(r));
      page.node.set(PDFName.of('Annots'), nextArr);
    } else {
      page.node.delete(PDFName.of('Annots'));
    }
  }

  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return { bytes, flattenedCount, preservedLinks };
}

/* ============================================================================
 * PART 6 · TOOL 7: TWO-PDF STRUCTURAL & METADATA DIFF INSPECTOR
 * ========================================================================== */

export interface StructuralDiffEntry {
  field: string;
  valueA: string;
  valueB: string;
  changed: boolean;
}

export interface StructuralPdfDiffReport {
  totalDifferences: number;
  byteDelta: number;
  pageCountDelta: number;
  entries: StructuralDiffEntry[];
  markdown: string;
}

async function extractStructureSummary(buffer: Uint8Array) {
  const doc = await PDFDocument.load(buffer, { updateMetadata: false, ignoreEncryption: true });
  const headerStr = new TextDecoder('latin1').decode(buffer.slice(0, 16));
  const version = headerStr.match(/%PDF-(\d+\.\d+)/)?.[1] ?? 'Unknown';
  const pages = doc.getPages();
  const dims =
    pages.length > 0
      ? `${Math.round(pages[0].getWidth())}x${Math.round(pages[0].getHeight())} pt`
      : 'None';

  let annotCount = 0;
  const fontNames = new Set<string>();
  for (const p of pages) {
    const ann = p.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
    if (ann) annotCount += ann.size();
    const res = p.node.lookupMaybe(PDFName.of('Resources'), PDFDict);
    const fonts = res?.lookupMaybe(PDFName.of('Font'), PDFDict);
    if (fonts) {
      for (const [, v] of fonts.entries()) {
        const fd = doc.context.lookupMaybe(v, PDFDict);
        const bf = pdfStringToJs(fd?.get(PDFName.of('BaseFont')));
        if (bf) fontNames.add(bf);
      }
    }
  }

  let formFieldCount = 0;
  try {
    formFieldCount = doc.getForm().getFields().length;
  } catch {
    formFieldCount = 0;
  }

  return {
    bytes: buffer.byteLength,
    version,
    pageCount: pages.length,
    firstPageDims: dims,
    title: doc.getTitle() ?? '',
    author: doc.getAuthor() ?? '',
    creator: doc.getCreator() ?? '',
    producer: doc.getProducer() ?? '',
    formFieldCount,
    annotCount,
    fontCount: fontNames.size,
    encrypted: Boolean(doc.context.trailerInfo.Encrypt),
    hasOutlines: Boolean(doc.catalog.get(PDFName.of('Outlines'))),
  };
}

export async function compareTwoPdfsStructurally(
  bufferA: Uint8Array,
  bufferB: Uint8Array,
  nameA = 'Document A',
  nameB = 'Document B'
): Promise<StructuralPdfDiffReport> {
  const [a, b] = await Promise.all([
    extractStructureSummary(bufferA),
    extractStructureSummary(bufferB),
  ]);

  const rows: Array<[string, string, string]> = [
    ['PDF Version', a.version, b.version],
    ['File Size (bytes)', String(a.bytes), String(b.bytes)],
    ['Page Count', String(a.pageCount), String(b.pageCount)],
    ['Page 1 Geometry', a.firstPageDims, b.firstPageDims],
    ['Encrypted', a.encrypted ? 'Yes' : 'No', b.encrypted ? 'Yes' : 'No'],
    ['Title', a.title || '(none)', b.title || '(none)'],
    ['Author', a.author || '(none)', b.author || '(none)'],
    ['Creator', a.creator || '(none)', b.creator || '(none)'],
    ['Producer', a.producer || '(none)', b.producer || '(none)'],
    ['Form Fields', String(a.formFieldCount), String(b.formFieldCount)],
    ['Annotations', String(a.annotCount), String(b.annotCount)],
    ['Unique Fonts', String(a.fontCount), String(b.fontCount)],
    ['Bookmarks (/Outlines)', a.hasOutlines ? 'Present' : 'None', b.hasOutlines ? 'Present' : 'None'],
  ];

  const entries: StructuralDiffEntry[] = rows.map(([field, valueA, valueB]) => ({
    field,
    valueA,
    valueB,
    changed: valueA !== valueB,
  }));

  const totalDifferences = entries.filter((e) => e.changed).length;
  const md = [
    `# Structural PDF Diff: ${nameA} vs ${nameB}`,
    '',
    `| Property | ${nameA} | ${nameB} | Status |`,
    '| :--- | :--- | :--- | :--- |',
    ...entries.map(
      (e) => `| ${e.field} | ${e.valueA} | ${e.valueB} | ${e.changed ? 'CHANGED' : 'Same'} |`
    ),
  ].join('\n');

  return {
    totalDifferences,
    byteDelta: b.bytes - a.bytes,
    pageCountDelta: b.pageCount - a.pageCount,
    entries,
    markdown: md,
  };
}

/* ============================================================================
 * PART 6 · TOOL 8: FULL PDF INFO & CUSTOM KEY-VALUE METADATA STUDIO
 * ========================================================================== */

export interface FullCustomMetadataSpec {
  title: string;
  author: string;
  subject: string;
  keywords: string;
  creator: string;
  producer: string;
  customFields: Array<{ key: string; value: string }>;
}

const STANDARD_INFO_KEYS = new Set([
  'Title',
  'Author',
  'Subject',
  'Keywords',
  'Creator',
  'Producer',
  'CreationDate',
  'ModDate',
  'Trapped',
]);

export async function inspectFullCustomMetadata(
  buffer: Uint8Array
): Promise<FullCustomMetadataSpec> {
  const doc = await PDFDocument.load(buffer, { updateMetadata: false, ignoreEncryption: true });
  const customFields: Array<{ key: string; value: string }> = [];

  const infoRef = doc.context.trailerInfo.Info;
  const infoDict = infoRef ? doc.context.lookupMaybe(infoRef, PDFDict) : undefined;
  if (infoDict) {
    for (const [k, v] of infoDict.entries()) {
      const keyName = k.decodeText();
      if (!STANDARD_INFO_KEYS.has(keyName)) {
        customFields.push({ key: keyName, value: pdfStringToJs(v) });
      }
    }
  }

  return {
    title: doc.getTitle() ?? '',
    author: doc.getAuthor() ?? '',
    subject: doc.getSubject() ?? '',
    keywords: doc.getKeywords() ?? '',
    creator: doc.getCreator() ?? '',
    producer: doc.getProducer() ?? '',
    customFields,
  };
}

export async function updateFullCustomMetadata(
  buffer: Uint8Array,
  spec: FullCustomMetadataSpec
): Promise<{ bytes: Uint8Array; customCount: number }> {
  const doc = await PDFDocument.load(buffer, { updateMetadata: false });
  doc.setTitle(spec.title);
  doc.setAuthor(spec.author);
  doc.setSubject(spec.subject);
  doc.setKeywords(
    spec.keywords
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );
  doc.setCreator(spec.creator);
  doc.setProducer(spec.producer);

  const infoRef = doc.context.trailerInfo.Info;
  const infoDict = infoRef ? doc.context.lookupMaybe(infoRef, PDFDict) : undefined;
  let customCount = 0;
  if (infoDict) {
    // Remove old custom keys before writing fresh set
    for (const [k] of infoDict.entries()) {
      const name = k.decodeText();
      if (!STANDARD_INFO_KEYS.has(name)) {
        infoDict.delete(k);
      }
    }
    for (const item of spec.customFields) {
      const cleanKey = item.key.trim().replace(/[^A-Za-z0-9_.-]/g, '');
      if (!cleanKey || STANDARD_INFO_KEYS.has(cleanKey)) continue;
      infoDict.set(PDFName.of(cleanKey), PDFString.of(item.value.trim()));
      customCount += 1;
    }
  }

  const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
  return { bytes, customCount };
}

/* ============================================================================
 * PART 6 · TOOL 9: RAW PDF SYNTAX, XREF & HEX INSPECTOR
 * ========================================================================== */

export interface PdfSyntaxHexReport {
  headerVersion: string;
  hasBinaryMarker: boolean;
  fileBytes: number;
  eofMarkerCount: number;
  startXrefOffsets: number[];
  usesXRefStream: boolean;
  totalIndirectObjects: number;
  typeHistogram: Array<{ type: string; count: number }>;
  headerHexPreview: string;
  trailerAsciiPreview: string;
}

export async function inspectRawPdfSyntaxAndHex(
  buffer: Uint8Array
): Promise<PdfSyntaxHexReport> {
  const text = new TextDecoder('latin1').decode(buffer);
  const headerVersion = text.slice(0, 32).match(/%PDF-(\d+\.\d+)/)?.[1] ?? 'Unknown';
  const hasBinaryMarker = buffer.slice(8, 32).some((b) => b >= 128);
  const eofMarkerCount = (text.match(/%%EOF/g) ?? []).length;

  const startXrefOffsets: number[] = [];
  const sxRe = /startxref\s+(\d+)/g;
  let sxMatch: RegExpExecArray | null;
  while ((sxMatch = sxRe.exec(text)) !== null) {
    startXrefOffsets.push(Number(sxMatch[1]));
  }
  const usesXRefStream = /\/Type\s*\/XRef\b/.test(text);

  // Build indirect object type histogram via pdf-lib context
  const histogram = new Map<string, number>();
  let totalIndirectObjects = 0;
  try {
    const doc = await PDFDocument.load(buffer, { updateMetadata: false, ignoreEncryption: true });
    for (const [, obj] of doc.context.enumerateIndirectObjects()) {
      totalIndirectObjects += 1;
      let typeLabel = 'Other';
      if (obj instanceof PDFDict) {
        typeLabel = pdfStringToJs(obj.get(PDFName.of('Type'))) || 'Dictionary';
      } else if (obj instanceof PDFRawStream || obj instanceof PDFStream) {
        typeLabel =
          pdfStringToJs(obj.dict.get(PDFName.of('Subtype'))) ||
          pdfStringToJs(obj.dict.get(PDFName.of('Type'))) ||
          'Stream';
      } else if (obj instanceof PDFArray) {
        typeLabel = 'Array';
      }
      histogram.set(typeLabel, (histogram.get(typeLabel) ?? 0) + 1);
    }
  } catch {
    totalIndirectObjects = (text.match(/\b\d+\s+\d+\s+obj\b/g) ?? []).length;
  }

  const headSlice = buffer.slice(0, 64);
  const hexLines: string[] = [];
  for (let i = 0; i < headSlice.length; i += 16) {
    const chunk = headSlice.slice(i, i + 16);
    const hex = Array.from(chunk)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join(' ')
      .padEnd(47, ' ');
    const ascii = Array.from(chunk)
      .map((b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : '.'))
      .join('');
    hexLines.push(`${i.toString(16).padStart(4, '0')}: ${hex}  |${ascii}|`);
  }

  const trailerAsciiPreview = text.slice(Math.max(0, text.length - 360)).trim();
  const typeHistogram = Array.from(histogram.entries())
    .map(([type, count]) => ({ type, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 12);

  return {
    headerVersion,
    hasBinaryMarker,
    fileBytes: buffer.byteLength,
    eofMarkerCount,
    startXrefOffsets,
    usesXRefStream,
    totalIndirectObjects,
    typeHistogram,
    headerHexPreview: hexLines.join('\n'),
    trailerAsciiPreview,
  };
}

/* ============================================================================
 * PART 6 · TOOL 10: PDF/A, PDF/X & PDF/UA MULTI-STANDARD COMPLIANCE VALIDATOR
 * ========================================================================== */

export interface StandardCheckItem {
  id: string;
  standard: 'PDF/A-2b' | 'PDF/X-4' | 'PDF/UA-1';
  label: string;
  passed: boolean;
  detail: string;
}

export interface MultiStandardValidationReport {
  scores: {
    pdfaScore: number;
    pdfxScore: number;
    pdfuaScore: number;
  };
  checks: StandardCheckItem[];
}

export async function validatePdfMultiStandardCompliance(
  buffer: Uint8Array
): Promise<MultiStandardValidationReport> {
  const doc = await PDFDocument.load(buffer, { updateMetadata: false, ignoreEncryption: true });
  const rawText = new TextDecoder('latin1').decode(buffer);

  const isUnencrypted = !doc.context.trailerInfo.Encrypt;
  const hasNoJavaScript = !/\/JavaScript\b|\/JS\b/.test(rawText);
  const hasOutputIntent = Boolean(doc.catalog.get(PDFName.of('OutputIntents')));
  const hasPdfaXmp = /pdfaid:part/i.test(rawText);
  const hasLang = Boolean(doc.catalog.get(PDFName.of('Lang')));
  const hasTitle = Boolean((doc.getTitle() ?? '').trim());
  const hasMarkInfo = Boolean(doc.catalog.get(PDFName.of('MarkInfo')));
  const hasStructTree = Boolean(doc.catalog.get(PDFName.of('StructTreeRoot')));

  const pages = doc.getPages();
  const allHaveTrimOrMedia = pages.every(
    (p) => Boolean(p.node.get(PDFName.of('TrimBox')) || p.node.get(PDFName.of('CropBox')))
  );
  const hasBleedBox = pages.some((p) => Boolean(p.node.get(PDFName.of('BleedBox'))));

  const checks: StandardCheckItem[] = [
    // PDF/A-2b (4 checks)
    {
      id: 'pdfa-unencrypted',
      standard: 'PDF/A-2b',
      label: 'No Encryption Dictionary',
      passed: isUnencrypted,
      detail: isUnencrypted ? 'Unencrypted (required by ISO 19005)' : 'Encrypted PDFs fail PDF/A archival.',
    },
    {
      id: 'pdfa-nojs',
      standard: 'PDF/A-2b',
      label: 'No Embedded JavaScript Actions',
      passed: hasNoJavaScript,
      detail: hasNoJavaScript ? 'Zero /JavaScript triggers found' : 'Prohibited /JavaScript action detected.',
    },
    {
      id: 'pdfa-xmp',
      standard: 'PDF/A-2b',
      label: 'XMP pdfaid Identification Schema',
      passed: hasPdfaXmp,
      detail: hasPdfaXmp ? 'Found pdfaid:part XMP metadata' : 'Missing XMP pdfaid schema (use PDF/A-2b Converter).',
    },
    {
      id: 'pdfa-intent',
      standard: 'PDF/A-2b',
      label: 'Device-Independent /OutputIntents',
      passed: hasOutputIntent,
      detail: hasOutputIntent ? 'Catalog /OutputIntents present' : 'Missing ICC /OutputIntents profile.',
    },
    // PDF/X-4 (4 checks)
    {
      id: 'pdfx-unencrypted',
      standard: 'PDF/X-4',
      label: 'Print-Open (Unencrypted)',
      passed: isUnencrypted,
      detail: isUnencrypted ? 'Ready for commercial RIP workflows' : 'Encryption blocks print-shop RIP engines.',
    },
    {
      id: 'pdfx-intent',
      standard: 'PDF/X-4',
      label: 'CMYK / sRGB OutputIntent',
      passed: hasOutputIntent,
      detail: hasOutputIntent ? 'Color OutputIntent configured' : 'Add OutputIntent for color-accurate prepress.',
    },
    {
      id: 'pdfx-trimbox',
      standard: 'PDF/X-4',
      label: 'Explicit /TrimBox or /CropBox',
      passed: allHaveTrimOrMedia,
      detail: allHaveTrimOrMedia ? 'Explicit trim/crop geometry set' : 'Only default MediaBox defined.',
    },
    {
      id: 'pdfx-bleed',
      standard: 'PDF/X-4',
      label: 'Print /BleedBox Geometry',
      passed: hasBleedBox,
      detail: hasBleedBox ? 'BleedBox detected for edge-to-edge print' : 'No /BleedBox defined (add via Prepress tool).',
    },
    // PDF/UA-1 (4 checks)
    {
      id: 'pdfua-title',
      standard: 'PDF/UA-1',
      label: 'Document /Title Set',
      passed: hasTitle,
      detail: hasTitle ? `Title: "${doc.getTitle()}"` : 'Missing Document Title.',
    },
    {
      id: 'pdfua-lang',
      standard: 'PDF/UA-1',
      label: 'Primary BCP-47 /Lang Tag',
      passed: hasLang,
      detail: hasLang ? `Language tag present` : 'Missing /Lang tag (use PDF-UA Accessibility Fixer).',
    },
    {
      id: 'pdfua-markinfo',
      standard: 'PDF/UA-1',
      label: 'Catalog /MarkInfo Tagged Flag',
      passed: hasMarkInfo,
      detail: hasMarkInfo ? '/MarkInfo present' : 'Missing /MarkInfo tagged dictionary.',
    },
    {
      id: 'pdfua-struct',
      standard: 'PDF/UA-1',
      label: 'Logical /StructTreeRoot Hierarchy',
      passed: hasStructTree,
      detail: hasStructTree ? '/StructTreeRoot found' : 'No logical structure tree embedded.',
    },
  ];

  const calc = (std: StandardCheckItem['standard']) => {
    const group = checks.filter((c) => c.standard === std);
    const passed = group.filter((c) => c.passed).length;
    return Math.round((passed / Math.max(1, group.length)) * 100);
  };

  return {
    scores: {
      pdfaScore: calc('PDF/A-2b'),
      pdfxScore: calc('PDF/X-4'),
      pdfuaScore: calc('PDF/UA-1'),
    },
    checks,
  };
}

/* ============================================================================
 * PART 6 · TOOL 11: DAMAGED / MALFORMED PDF SALVAGE & XREF HEALER
 * ========================================================================== */

export interface PdfSalvageResult {
  bytes: Uint8Array;
  trimmedLeadingGarbageBytes: number;
  trimmedTrailingGarbageBytes: number;
  recoveredPages: number;
  skippedPages: number;
  log: string[];
}

export async function salvageDamagedPdfPages(buffer: Uint8Array): Promise<PdfSalvageResult> {
  const log: string[] = [];
  // 1. Locate %PDF- header if preceded by stray bytes/BOM
  const needle = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-
  let startOffset = -1;
  for (let i = 0; i <= Math.min(buffer.byteLength - 5, 4096); i += 1) {
    if (
      buffer[i] === needle[0] &&
      buffer[i + 1] === needle[1] &&
      buffer[i + 2] === needle[2] &&
      buffer[i + 3] === needle[3] &&
      buffer[i + 4] === needle[4]
    ) {
      startOffset = i;
      break;
    }
  }
  if (startOffset < 0) {
    throw new Error('Could not locate a valid %PDF- header inside the first 4 KB of this file.');
  }

  let trimmedLeadingGarbageBytes = 0;
  let working = buffer;
  if (startOffset > 0) {
    trimmedLeadingGarbageBytes = startOffset;
    working = working.slice(startOffset);
    log.push(`Trimmed ${startOffset} stray leading byte(s) before %PDF- header.`);
  }

  // 2. Trim trailing garbage after final %%EOF marker
  const eofNeedle = [0x25, 0x25, 0x45, 0x4f, 0x46]; // %%EOF
  let lastEofEnd = -1;
  for (let i = working.byteLength - 5; i >= 0; i -= 1) {
    if (
      working[i] === eofNeedle[0] &&
      working[i + 1] === eofNeedle[1] &&
      working[i + 2] === eofNeedle[2] &&
      working[i + 3] === eofNeedle[3] &&
      working[i + 4] === eofNeedle[4]
    ) {
      lastEofEnd = i + 5;
      break;
    }
  }
  let trimmedTrailingGarbageBytes = 0;
  if (lastEofEnd > 0 && lastEofEnd < working.byteLength - 2) {
    trimmedTrailingGarbageBytes = working.byteLength - lastEofEnd;
    working = working.slice(0, lastEofEnd);
    log.push(`Trimmed ${trimmedTrailingGarbageBytes} trailing corrupt byte(s) after %%EOF.`);
  }

  // 3. Load resiliently and copy each valid page individually into a pristine document
  const src = await PDFDocument.load(working, {
    updateMetadata: false,
    ignoreEncryption: true,
    throwOnInvalidObject: false,
  });

  const out = await PDFDocument.create();
  const total = src.getPageCount();
  let recoveredPages = 0;
  let skippedPages = 0;

  for (let i = 0; i < total; i += 1) {
    try {
      const [copied] = await out.copyPages(src, [i]);
      out.addPage(copied);
      recoveredPages += 1;
    } catch {
      skippedPages += 1;
      log.push(`Skipped unrecoverable corrupted page #${i + 1}.`);
    }
  }

  if (recoveredPages === 0) {
    throw new Error('No recoverable PDF pages were found inside the damaged stream.');
  }

  log.push(`Rebuilt clean ISO 32000 XRef & object stream table across ${recoveredPages} page(s).`);
  const bytes = await out.save({ useObjectStreams: true, addDefaultPage: false });

  return {
    bytes,
    trimmedLeadingGarbageBytes,
    trimmedTrailingGarbageBytes,
    recoveredPages,
    skippedPages,
    log,
  };
}

/* ============================================================================
 * PART 6 · TOOL 12: SCREEN-READER READING ORDER & ALT-TEXT STRUCTURE AUDITOR
 * ========================================================================== */

export interface SpatialReadingBlock {
  pageNumber: number;
  x: number;
  y: number;
  text: string;
}

export interface ReadingOrderAuditReport {
  totalPages: number;
  totalBlocks: number;
  multiColumnPages: number[];
  hasStructTreeRoot: boolean;
  hasLangTag: boolean;
  embeddedImageCount: number;
  altTagOccurrences: number;
  readinessScore: number;
  orderedTranscript: string;
}

export async function auditScreenReaderReadingOrder(
  buffer: Uint8Array,
  extractedPages: Array<{
    pageNumber: number;
    width: number;
    items: Array<{ x: number; y: number; text: string }>;
  }>
): Promise<ReadingOrderAuditReport> {
  const doc = await PDFDocument.load(buffer, { updateMetadata: false, ignoreEncryption: true });
  const rawText = new TextDecoder('latin1').decode(buffer);
  const hasStructTreeRoot = Boolean(doc.catalog.get(PDFName.of('StructTreeRoot')));
  const hasLangTag = Boolean(doc.catalog.get(PDFName.of('Lang')));
  const altTagOccurrences = (rawText.match(/\/Alt\s*\(/g) ?? []).length;

  let embeddedImageCount = 0;
  for (const p of doc.getPages()) {
    const res = p.node.lookupMaybe(PDFName.of('Resources'), PDFDict);
    const xObjs = res?.lookupMaybe(PDFName.of('XObject'), PDFDict);
    if (xObjs) {
      for (const [, val] of xObjs.entries()) {
        const obj = doc.context.lookup(val);
        if ((obj instanceof PDFRawStream || obj instanceof PDFStream) && obj.dict.get(PDFName.of('Subtype'))?.toString() === '/Image') {
          embeddedImageCount += 1;
        }
      }
    }
  }

  const multiColumnPages: number[] = [];
  const transcriptParts: string[] = [];
  let totalBlocks = 0;

  for (const page of extractedPages) {
    const midX = (page.width || 595) * 0.48;
    const leftItems = page.items.filter((it) => it.text.trim() && it.x < midX - 18);
    const rightItems = page.items.filter((it) => it.text.trim() && it.x >= midX + 18);
    const isTwoCol = leftItems.length >= 6 && rightItems.length >= 6;
    if (isTwoCol) multiColumnPages.push(page.pageNumber);

    const sortTopDown = (arr: typeof page.items) =>
      [...arr].sort((a, b) => (Math.abs(b.y - a.y) > 4 ? b.y - a.y : a.x - b.x));

    const ordered = isTwoCol
      ? [...sortTopDown(leftItems), ...sortTopDown(rightItems)]
      : sortTopDown(page.items.filter((it) => it.text.trim()));

    totalBlocks += ordered.length;
    transcriptParts.push(
      `=== Page ${page.pageNumber}${isTwoCol ? ' (2-Column Flow)' : ''} ===\n` +
        ordered.map((it) => it.text.trim()).join(' ')
    );
  }

  let score = 40;
  if (totalBlocks > 0) score += 20;
  if (hasLangTag) score += 15;
  if (hasStructTreeRoot) score += 15;
  if (embeddedImageCount === 0 || altTagOccurrences >= embeddedImageCount) score += 10;

  return {
    totalPages: extractedPages.length,
    totalBlocks,
    multiColumnPages,
    hasStructTreeRoot,
    hasLangTag,
    embeddedImageCount,
    altTagOccurrences,
    readinessScore: Math.min(100, score),
    orderedTranscript: transcriptParts.join('\n\n'),
  };
}

/* ============================================================================
 * PART 6 · TOOL 13: ACADEMIC DOI, arXiv, ISBN & REFERENCE CITATION HARVESTER
 * ========================================================================== */

export interface HarvestedCitation {
  kind: 'DOI' | 'arXiv' | 'ISBN' | 'Reference';
  identifier: string;
  rawText: string;
}

export interface CitationHarvestReport {
  dois: string[];
  arxivIds: string[];
  isbns: string[];
  references: string[];
  items: HarvestedCitation[];
  bibtex: string;
  ris: string;
}

export function extractAcademicCitationsFromText(fullText: string): CitationHarvestReport {
  const dois = Array.from(
    new Set(
      (fullText.match(/\b10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+\b/g) ?? []).map((s) =>
        s.replace(/[.,;)]+$/, '')
      )
    )
  );
  const arxivIds = Array.from(
    new Set(
      (fullText.match(/\barXiv:\s*\d{4}\.\d{4,5}(?:v\d+)?\b/gi) ?? []).map((s) =>
        s.replace(/\s+/g, '')
      )
    )
  );
  const isbns = Array.from(
    new Set(
      (fullText.match(/\bISBN(?:-1[03])?:?\s*(?:97[89][-\s]?)?\d{1,5}[-\s]?\d{1,7}[-\s]?\d{1,7}[-\s]?[\dX]\b/gi) ?? [])
        .map((s) => s.replace(/^ISBN(?:-1[03])?:?\s*/i, '').trim())
    )
  );

  // Harvest numbered bibliography lines like "[1] Smith et al. (2024)..."
  const references: string[] = [];
  const seenRef = new Set<string>();
  for (const line of fullText.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (/^\[\d{1,3}\]\s+\S.{18,}/.test(trimmed) && !seenRef.has(trimmed)) {
      seenRef.add(trimmed);
      references.push(trimmed);
    }
  }

  const items: HarvestedCitation[] = [
    ...dois.map((d) => ({ kind: 'DOI' as const, identifier: d, rawText: `https://doi.org/${d}` })),
    ...arxivIds.map((a) => ({ kind: 'arXiv' as const, identifier: a, rawText: a })),
    ...isbns.map((b) => ({ kind: 'ISBN' as const, identifier: b, rawText: `ISBN ${b}` })),
    ...references.map((r, i) => ({ kind: 'Reference' as const, identifier: `ref-${i + 1}`, rawText: r })),
  ];

  const bibtexEntries = items.map((it, idx) => {
    const key = `pocketpdf_ref_${idx + 1}`;
    if (it.kind === 'DOI') {
      return `@article{${key},\n  doi = {${it.identifier}},\n  url = {https://doi.org/${it.identifier}}\n}`;
    }
    if (it.kind === 'arXiv') {
      return `@misc{${key},\n  eprint = {${it.identifier.replace(/^arXiv:/i, '')}},\n  archivePrefix = {arXiv}\n}`;
    }
    if (it.kind === 'ISBN') {
      return `@book{${key},\n  isbn = {${it.identifier}}\n}`;
    }
    return `@misc{${key},\n  note = {${it.rawText.replace(/[{}]/g, '')}}\n}`;
  });

  const risEntries = items.map((it) => {
    const lines = ['TY  - GEN'];
    if (it.kind === 'DOI') lines.push(`DO  - ${it.identifier}`);
    else if (it.kind === 'ISBN') lines.push(`SN  - ${it.identifier}`);
    else lines.push(`N1  - ${it.rawText}`);
    lines.push('ER  -');
    return lines.join('\n');
  });

  return {
    dois,
    arxivIds,
    isbns,
    references,
    items,
    bibtex: bibtexEntries.join('\n\n'),
    ris: risEntries.join('\n\n'),
  };
}

/* ============================================================================
 * PART 6 · TOOL 14: OFFLINE INVOICE, GSTIN, TOTAL & RECEIPT DATA EXTRACTOR
 * ========================================================================== */

export interface ExtractedInvoiceData {
  invoiceNumber: string | null;
  invoiceDate: string | null;
  gstinNumbers: string[];
  panNumbers: string[];
  currencyAmounts: Array<{ label: string; raw: string; numericValue: number }>;
  detectedGrandTotal: string | null;
  csv: string;
}

export function extractInvoiceReceiptStructuredData(fullText: string): ExtractedInvoiceData {
  const invMatch = fullText.match(
    /(?:Invoice\s*(?:No\.?|Number|#)|Bill\s*No\.?|Receipt\s*#?)\s*[:#-]?\s*([A-Z0-9][A-Z0-9/_-]{2,24})/i
  );
  const dateMatch = fullText.match(
    /(?:Date|Dated|Invoice Date)\s*[:-]?\s*(\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4})/i
  );

  const gstinNumbers = Array.from(
    new Set(fullText.match(/\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b/g) ?? [])
  );
  const panNumbers = Array.from(
    new Set(fullText.match(/\b[A-Z]{5}\d{4}[A-Z]\b/g) ?? [])
  );

  const currencyAmounts: Array<{ label: string; raw: string; numericValue: number }> = [];
  const lines = fullText.split(/\r?\n/);
  const amtRe = /(?:Rs\.?|INR|USD|EUR|₹|\$|€)\s*([0-9][0-9,]*(?:\.\d{1,2})?)/gi;

  for (const line of lines) {
    const clean = line.trim();
    if (!clean) continue;
    let m: RegExpExecArray | null;
    amtRe.lastIndex = 0;
    while ((m = amtRe.exec(clean)) !== null) {
      const numericValue = Number(m[1].replace(/,/g, ''));
      if (Number.isFinite(numericValue)) {
        const label = clean.replace(m[0], '').replace(/[:|-]+$/, '').trim().slice(0, 48) || 'Amount';
        currencyAmounts.push({ label, raw: m[0].trim(), numericValue });
      }
    }
  }

  // Prefer explicit "Grand Total" / "Total Payable" line, else maximum currency value
  const totalHit =
    currencyAmounts.find((a) => /grand\s*total|total\s*payable|net\s*payable|amount\s*due/i.test(a.label)) ??
    currencyAmounts.reduce<(typeof currencyAmounts)[number] | null>(
      (best, cur) => (!best || cur.numericValue > best.numericValue ? cur : best),
      null
    );

  const csvRows = [
    'Field,Value',
    ['InvoiceNumber', invMatch?.[1] ?? ''].map(csvEscape).join(','),
    ['InvoiceDate', dateMatch?.[1] ?? ''].map(csvEscape).join(','),
    ['GSTINs', gstinNumbers.join('; ')].map(csvEscape).join(','),
    ['PANs', panNumbers.join('; ')].map(csvEscape).join(','),
    ['DetectedGrandTotal', totalHit?.raw ?? ''].map(csvEscape).join(','),
    ...currencyAmounts.map((a) => [a.label, a.raw].map(csvEscape).join(',')),
  ];

  return {
    invoiceNumber: invMatch?.[1] ?? null,
    invoiceDate: dateMatch?.[1] ?? null,
    gstinNumbers,
    panNumbers,
    currencyAmounts,
    detectedGrandTotal: totalHit?.raw ?? null,
    csv: csvRows.join('\n'),
  };
}
