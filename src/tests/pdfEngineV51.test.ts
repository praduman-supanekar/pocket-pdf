import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument, PDFName, PDFNumber, StandardFonts, rgb } from 'pdf-lib';
import {
  addRealPdfAnnotations,
  addSignaturePlaceholderField,
  auditScreenReaderReadingOrder,
  bulkUpdateAcroFormFields,
  compareTwoPdfsStructurally,
  convertPdfToArchivalPdfA2b,
  createSampleFormPdf,
  createSamplePdf,
  detectInvisibleForensicFingerprint,
  embedInvisibleForensicFingerprint,
  extractAcademicCitationsFromText,
  extractAnnotationsReviewReport,
  extractInvoiceReceiptStructuredData,
  flattenAndBakeAnnotations,
  generateAnnotationsReportPdf,
  inspectDetailedAcroFormFields,
  inspectFullCustomMetadata,
  inspectPdfPermissionsAndEncryption,
  inspectRawPdfSyntaxAndHex,
  salvageDamagedPdfPages,
  updateFullCustomMetadata,
  validatePdfMultiStandardCompliance,
} from '../core/pdfEngine';
import { TOOLS, V51_TOOL_IDS } from '../components/toolRegistry';
import {
  FEATURE_CATEGORIES,
  FEATURE_REGISTRY,
  isFeatureRunnable,
} from '../core/featureRegistry';

test('V51-01: PDF Permissions, Encryption & Restriction Auditor detects clean & /Encrypt /P bitflags', async () => {
  const sample = await createSamplePdf('brief', 2);
  const cleanAudit = await inspectPdfPermissionsAndEncryption(sample);
  assert.equal(cleanAudit.isEncrypted, false);
  assert.equal(cleanAudit.securityGrade, 'Unencrypted');
  assert.equal(cleanAudit.permissions.printLowRes, true);
  assert.equal(cleanAudit.permissions.copyTextAndGraphics, true);

  // Inject an ISO /Encrypt dictionary into a PDF trailer to verify AES-256 /P bitmask decoding
  const encDoc = await PDFDocument.load(sample, { updateMetadata: false });
  const encryptDict = encDoc.context.obj({
    Filter: PDFName.of('Standard'),
    V: PDFNumber.of(5),
    R: PDFNumber.of(6),
    Length: PDFNumber.of(256),
    P: PDFNumber.of(-3904), // All user perms restricted
  });
  const encRef = encDoc.context.register(encryptDict);
  encDoc.context.trailerInfo.Encrypt = encRef;
  const encBytes = await encDoc.save({ useObjectStreams: false });

  const encAudit = await inspectPdfPermissionsAndEncryption(encBytes);
  assert.equal(encAudit.isEncrypted, true);
  assert.equal(encAudit.versionV, 5);
  assert.equal(encAudit.revisionR, 6);
  assert.equal(encAudit.securityGrade, 'Strong (AES-256)');
  assert.equal(encAudit.permissions.printLowRes, false);
  assert.equal(encAudit.permissions.copyTextAndGraphics, false);
  assert.equal(encAudit.permissions.modifyContents, false);
});

test('V51-02: Invisible Forensic Fingerprint Embedder & Detector round-trips SHA-256 Catalog trace', async () => {
  const sample = await createSamplePdf('brief', 2);
  const embedded = await embedInvisibleForensicFingerprint(sample, {
    recipientId: 'auditor@sahyadri.in',
    campaignTag: 'BOARD-Q4-2026',
    includeInvisiblePageTag: true,
  });
  assert.equal(embedded.payload.fingerprintHash.length, 32);

  const detected = await detectInvisibleForensicFingerprint(embedded.bytes);
  assert.equal(detected.found, true);
  assert.equal(detected.payload?.recipientId, 'auditor@sahyadri.in');
  assert.equal(detected.payload?.campaignTag, 'BOARD-Q4-2026');
  assert.equal(detected.payload?.fingerprintHash, embedded.payload.fingerprintHash);
  assert.ok(detected.keywordTrace?.startsWith('PPDF-FP:'));
});

test('V51-03: Interactive Digital Signature Placeholder (/FT /Sig) Builder embeds ISO /Sig AcroForm widget', async () => {
  const sample = await createSamplePdf('brief', 2);
  const res = await addSignaturePlaceholderField(sample, {
    pageNumber: 2,
    fieldName: 'Authorized_Director_Sig',
    signerLabel: 'Managing Director',
    x: 340,
    y: 72,
    width: 210,
    height: 62,
    includeDateLine: true,
  });
  assert.equal(res.fieldName, 'Authorized_Director_Sig');
  assert.equal(res.pageApplied, 2);

  const loaded = await PDFDocument.load(res.bytes);
  const acroForm = loaded.catalog.lookup(PDFName.of('AcroForm'));
  assert.ok(acroForm, 'Catalog must contain /AcroForm after placing /FT /Sig');
});

test('V51-04: AcroForm Field Inspector, Bulk Renamer & Tooltip Editor renames /T, sets /TU & ReadOnly', async () => {
  const formBytes = await createSampleFormPdf();
  const initial = await inspectDetailedAcroFormFields(formBytes);
  assert.ok(initial.length >= 3, `Expected demo AcroForm fields, found ${initial.length}`);

  const updated = await bulkUpdateAcroFormFields(
    formBytes,
    [
      {
        oldName: initial[0].name,
        newName: initial[0].name,
        tooltip: 'Verified Applicant Field',
        readOnly: true,
        required: true,
      },
    ],
    { globalPrefix: 'kyc_' }
  );
  assert.ok(updated.updatedCount >= 1);

  const after = await inspectDetailedAcroFormFields(updated.bytes);
  assert.ok(after.every((f) => f.name.startsWith('kyc_')));
  assert.equal(after[0].tooltip, 'Verified Applicant Field');
  assert.equal(after[0].readOnly, true);
  assert.equal(after[0].required, true);
});

test('V51-05: Annotation Summary Exporter extracts ISO /Annots into Markdown, CSV & Report PDF', async () => {
  const sample = await createSamplePdf('brief', 2);
  const annotated = await addRealPdfAnnotations(sample, [
    {
      subtype: 'Text',
      pageNumber: 1,
      x: 80,
      y: 680,
      width: 24,
      height: 24,
      author: 'Legal Reviewer',
      contents: 'Confirm clause 4.2 indemnity cap before signing.',
      colorHex: '#f59e0b',
    },
    {
      subtype: 'Highlight',
      pageNumber: 2,
      x: 60,
      y: 620,
      width: 240,
      height: 18,
      author: 'Audit Team',
      contents: 'Key revenue figure verified.',
      colorHex: '#22d3ee',
    },
  ]);

  const report = await extractAnnotationsReviewReport(annotated.bytes);
  assert.equal(report.totalAnnotations, 2);
  assert.ok(report.markdown.includes('Legal Reviewer'));
  assert.ok(report.markdown.includes('Confirm clause 4.2 indemnity cap'));
  assert.ok(report.csv.includes('Audit Team'));

  const pdfReport = await generateAnnotationsReportPdf(report, 'MSA-Draft.pdf');
  const loaded = await PDFDocument.load(pdfReport);
  assert.ok(loaded.getPageCount() >= 1);
});

test('V51-06: Annotation & Stamp Permanent Flattener bakes markups into static page graphics', async () => {
  const sample = await createSamplePdf('brief', 1);
  const annotated = await addRealPdfAnnotations(sample, [
    {
      subtype: 'Highlight',
      pageNumber: 1,
      x: 50,
      y: 700,
      width: 200,
      height: 20,
      author: 'Reviewer',
      contents: 'Important highlight',
      colorHex: '#facc15',
    },
  ]);

  const beforeReport = await extractAnnotationsReviewReport(annotated.bytes);
  assert.equal(beforeReport.totalAnnotations, 1);

  const baked = await flattenAndBakeAnnotations(annotated.bytes, {
    keepLinks: true,
    bakeTextBadges: true,
  });
  assert.equal(baked.flattenedCount, 1);

  const afterReport = await extractAnnotationsReviewReport(baked.bytes);
  assert.equal(afterReport.totalAnnotations, 0);
});

test('V51-07: Two-PDF Structural & Metadata Diff Inspector reports page count & metadata diffs', async () => {
  const pdfA = await createSamplePdf('brief', 2);
  const pdfBBase = await createSamplePdf('brief', 3);
  const pdfB = await updateFullCustomMetadata(pdfBBase, {
    title: 'Revised Specification v2',
    author: 'Engineering QA',
    subject: 'Diff Check',
    keywords: 'v2',
    creator: 'PocketPDF',
    producer: 'PocketPDF v5.1',
    customFields: [{ key: 'Revision', value: '2.0' }],
  });

  const diff = await compareTwoPdfsStructurally(pdfA, pdfB.bytes, 'Draft-v1.pdf', 'Final-v2.pdf');
  assert.ok(diff.totalDifferences >= 2);
  assert.equal(diff.pageCountDelta, 1);
  assert.ok(diff.entries.some((d) => d.field === 'Title' && d.changed));
  assert.ok(diff.entries.some((d) => d.field === 'Page Count' && d.changed));
  assert.ok(diff.markdown.includes('Draft-v1.pdf'));
});

test('V51-08: Full PDF Info & Custom Key-Value Metadata Studio persists custom /Info keys', async () => {
  const sample = await createSamplePdf('brief', 1);
  const updated = await updateFullCustomMetadata(sample, {
    title: 'Board Resolution 2026',
    author: 'Corporate Secretary',
    subject: 'Governance',
    keywords: 'board, compliance, offline',
    creator: 'PocketPDF Studio',
    producer: 'PocketPDF v5.1',
    customFields: [
      { key: 'CaseNumber', value: 'CR-2026-884' },
      { key: 'Classification', value: 'INTERNAL-ONLY' },
    ],
  });
  assert.equal(updated.customCount, 2);

  const inspected = await inspectFullCustomMetadata(updated.bytes);
  assert.equal(inspected.title, 'Board Resolution 2026');
  assert.equal(inspected.author, 'Corporate Secretary');
  assert.equal(
    inspected.customFields.find((e) => e.key === 'CaseNumber')?.value,
    'CR-2026-884'
  );
  assert.equal(
    inspected.customFields.find((e) => e.key === 'Classification')?.value,
    'INTERNAL-ONLY'
  );
});

test('V51-09: Raw PDF Header, Trailer, XRef & Stream Hex Inspector decodes header, EOF & hex preview', async () => {
  const sample = await createSamplePdf('brief', 2);
  const syntax = await inspectRawPdfSyntaxAndHex(sample);
  assert.ok(syntax.headerVersion.startsWith('1.'));
  assert.ok(syntax.eofMarkerCount >= 1);
  assert.equal(syntax.fileBytes, sample.byteLength);
  assert.ok(syntax.totalIndirectObjects > 0);
  assert.ok(syntax.headerHexPreview.includes('%PDF'));
  assert.ok(syntax.trailerAsciiPreview.includes('%%EOF'));
});

test('V51-10: Multi-Standard PDF/A, PDF/X & PDF/UA Validator scores PDF/A-2b higher after archival conversion', async () => {
  const sample = await createSamplePdf('brief', 1);
  const before = await validatePdfMultiStandardCompliance(sample);
  assert.equal(before.checks.length, 12);

  const archival = await convertPdfToArchivalPdfA2b(sample, {
    title: 'Archival Contract 2026',
    author: 'PocketPDF Legal',
  });
  const after = await validatePdfMultiStandardCompliance(archival.bytes);
  assert.ok(
    after.scores.pdfaScore >= before.scores.pdfaScore,
    `Expected PDF/A score to improve or hold (${before.scores.pdfaScore} -> ${after.scores.pdfaScore})`
  );
  assert.ok(
    after.scores.pdfaScore >= 75,
    `Expected PDF/A score >= 75 after conversion, got ${after.scores.pdfaScore}`
  );
});

test('V51-11: Damaged / Malformed PDF Page Salvage & XRef Healer strips prepended & trailing garbage', async () => {
  const clean = await createSamplePdf('brief', 2);
  const garbagePrefix = new TextEncoder().encode('CORRUPT-TRANSFER-HEADER-0000\r\nGARBAGE\n');
  const garbageSuffix = new TextEncoder().encode('\nTRAILING-GARBAGE-BYTES-99999');
  const damaged = new Uint8Array(
    garbagePrefix.byteLength + clean.byteLength + garbageSuffix.byteLength
  );
  damaged.set(garbagePrefix, 0);
  damaged.set(clean, garbagePrefix.byteLength);
  damaged.set(garbageSuffix, garbagePrefix.byteLength + clean.byteLength);

  const res = await salvageDamagedPdfPages(damaged);
  assert.equal(res.trimmedLeadingGarbageBytes, garbagePrefix.byteLength);
  assert.ok(res.trimmedTrailingGarbageBytes >= garbageSuffix.byteLength - 2);
  assert.equal(res.recoveredPages, 2);
  assert.equal(res.skippedPages, 0);

  const reloaded = await PDFDocument.load(res.bytes);
  assert.equal(reloaded.getPageCount(), 2);
});

test('V51-12: Screen-Reader Reading Order & Alt-Text Auditor detects 2-column reading flow', async () => {
  const sample = await createSamplePdf('brief', 1);
  const leftCol = Array.from({ length: 6 }, (_, i) => ({
    x: 50,
    y: 740 - i * 30,
    text: `Left Line ${i + 1}`,
  }));
  const rightCol = Array.from({ length: 6 }, (_, i) => ({
    x: 330,
    y: 740 - i * 30,
    text: `Right Line ${i + 1}`,
  }));

  const audit = await auditScreenReaderReadingOrder(sample, [
    {
      pageNumber: 1,
      width: 595,
      items: [...leftCol, ...rightCol],
    },
  ]);

  assert.equal(audit.totalBlocks, 12);
  assert.ok(audit.multiColumnPages.includes(1));
  assert.ok(audit.orderedTranscript.includes('2-Column Flow'));
  assert.ok(
    audit.orderedTranscript.indexOf('Left Line 6') <
      audit.orderedTranscript.indexOf('Right Line 1')
  );
  assert.ok(audit.readinessScore >= 0 && audit.readinessScore <= 100);
});

test('V51-13: Academic DOI, arXiv, ISBN & Reference Citation Harvester extracts IDs & generates BibTeX/RIS', () => {
  const text = `
    Offline PDF Engineering Study.
    Primary Identifier: DOI 10.1145/3544548.3581234 and arXiv:2405.12345v2.
    Textbook Reference: ISBN 978-0-13-110362-7.
    [1] Vaswani, A. et al. Attention Is All You Need. arXiv:1706.03762.
    [2] ISO 32000-2:2020 PDF Specification Document Management Standard.
  `;
  const result = extractAcademicCitationsFromText(text);
  assert.ok(result.dois.includes('10.1145/3544548.3581234'));
  assert.ok(result.arxivIds.some((id) => id.includes('2405.12345')));
  assert.ok(result.isbns.some((isbn) => isbn.includes('978-0-13-110362-7')));
  assert.ok(result.references.length >= 2);
  assert.ok(result.bibtex.includes('@article{'));
  assert.ok(result.ris.includes('DO  - 10.1145/3544548.3581234'));
});

test('V51-14: Offline Invoice/GSTIN Extractor parses structured fields & verifies 128-Tool v5.1 Milestone', async () => {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const page = doc.addPage([595, 842]);
  page.drawText('TAX INVOICE # INV-2026-0418 Date: 2026-12-09 GSTIN: 27AAACP1234F1Z5', {
    x: 40,
    y: 780,
    size: 11,
    font,
    color: rgb(0, 0, 0),
  });
  await doc.save();

  const invoiceText = `
    TAX INVOICE
    Invoice #: INV-2026-0418
    Date: 2026-12-09
    Seller GSTIN: 27AAACP1234F1Z5
    Buyer GSTIN: 27BBBCD5678G1Z2
    PAN: AAACP1234F
    Subtotal: Rs. 33,000.00
    CGST (9%): Rs. 2,970.00
    SGST (9%): Rs. 2,970.00
    Grand Total: Rs. 38,940.00
  `;
  const parsed = extractInvoiceReceiptStructuredData(invoiceText);
  assert.equal(parsed.invoiceNumber, 'INV-2026-0418');
  assert.equal(parsed.invoiceDate, '2026-12-09');
  assert.ok(parsed.gstinNumbers.includes('27AAACP1234F1Z5'));
  assert.ok(parsed.gstinNumbers.includes('27BBBCD5678G1Z2'));
  assert.ok(parsed.panNumbers.includes('AAACP1234F'));
  assert.ok(parsed.detectedGrandTotal?.includes('38,940.00'));
  assert.ok(parsed.currencyAmounts.length >= 4);
  assert.ok(parsed.csv.includes('INV-2026-0418'));

  // Verify Part 6 (v5.1.0) Milestone Integrity: >= 128 Studio Tools / >= 134 Live Features / 35 Domains
  assert.equal(V51_TOOL_IDS.length, 14);
  assert.ok(TOOLS.length >= 128, `Expected at least 128 tools, got ${TOOLS.length}`);
  assert.equal(FEATURE_CATEGORIES.length, 35);
  const liveFeatures = FEATURE_REGISTRY.filter(isFeatureRunnable);
  assert.ok(
    liveFeatures.length >= 134,
    `Expected at least 134 live features, got ${liveFeatures.length}`
  );
});
