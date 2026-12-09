import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument, PDFName } from 'pdf-lib';
import { unzipSync } from 'fflate';
import { createSamplePdf, inspectPdf } from '../core/pdfEngine';
import {
  analyzeDocumentReadability,
  applyAntiLeakTiledWatermark,
  applyCadRulerAndScaleGrid,
  applyFormAutoCalculations,
  auditPdfForensicsTimeline,
  buildLegalExhibitBinderPdf,
  buildParallelSideBySidePdf,
  cleanRebuildLinearPdf,
  createDemoCalcFormPdf,
  extractPdfOutlinesTree,
  formatOutlinesToMarkdownAndCsv,
  scanPagesForClauseRisks,
  signPdfWithWebCryptoEcdsa,
  splitPdfIntoZipChunks,
  verifyPdfWebCryptoSignature,
} from '../core/pdfEngineV42';
import { FEATURE_REGISTRY, getFeatureById } from '../core/featureRegistry';

test('V42-01: Cryptographic ECDSA P-256 / PAdES Sign, Verify & Tamper Detection + Roadmap Promotion', async () => {
  const sample = await createSamplePdf('brief', 2);
  const signed = await signPdfWithWebCryptoEcdsa(sample, {
    signerName: 'Praduman Supanekar',
    signerEmail: 'praduman@pocketpdf.local',
    reason: 'Release Verification',
    location: 'Pune, IN',
    pageNumber: 2,
  });

  assert.equal(signed.certificate.algorithm, 'ECDSA-P256-SHA256');
  assert.ok(signed.certificate.signatureB64.length > 40);

  const verified = await verifyPdfWebCryptoSignature(signed.bytes);
  assert.equal(verified.hasSignature, true);
  assert.equal(verified.cryptographicallyValid, true);
  assert.equal(verified.contentIntact, true);
  assert.equal(verified.signerName, 'Praduman Supanekar');

  // Tamper test: append a new blank page to the signed PDF and re-verify
  const tamperedDoc = await PDFDocument.load(signed.bytes, { updateMetadata: false });
  tamperedDoc.addPage([595.28, 841.89]);
  const tamperedBytes = await tamperedDoc.save({ useObjectStreams: false });
  const tamperedVerify = await verifyPdfWebCryptoSignature(tamperedBytes);
  assert.equal(tamperedVerify.hasSignature, true);
  assert.equal(tamperedVerify.contentIntact, false);
  assert.equal(tamperedVerify.cryptographicallyValid, false);
  assert.match(tamperedVerify.summary, /TAMPER ALERT/i);

  // Confirm Feature Center promoted roadmap-x509-pades -> AVAILABLE padesCryptoSigner
  const promoted = getFeatureById('padesCryptoSigner');
  assert.ok(promoted);
  assert.equal(promoted.status, 'AVAILABLE');
  assert.equal(FEATURE_REGISTRY.some((f) => f.id === 'roadmap-x509-pades'), false);
});

test('V42-02: Interactive PDF Form Auto-Calculation Engine computes SUM and embeds /AA /C AFSimple_Calculate', async () => {
  const demoForm = await createDemoCalcFormPdf();
  const res = await applyFormAutoCalculations(demoForm, [
    {
      targetFieldName: 'total_claim',
      sourceFieldNames: ['travel_cost', 'hotel_cost', 'meal_cost'],
      operation: 'SUM',
    },
  ]);

  assert.equal(res.rulesInjected, 1);
  assert.equal(res.computedValues.total_claim, 9500);

  const reloaded = await PDFDocument.load(res.bytes, { updateMetadata: false });
  const totalField = reloaded.getForm().getTextField('total_claim');
  assert.equal(totalField.getText(), '9500.00');
  const aa = totalField.acroField.dict.get(PDFName.of('AA'));
  assert.ok(aa, 'Expected /AA calculation action dictionary on target AcroForm field');
});

test('V42-03: Legal Court Exhibit Index & Bates Binder generates cover index, Bates & /Outlines', async () => {
  const ex1 = await createSamplePdf('brief', 2);
  const ex2 = await createSamplePdf('appendix', 3);

  const binder = await buildLegalExhibitBinderPdf(
    [
      { label: 'Exhibit A', title: 'Security Architecture Brief', bytes: ex1 },
      { label: 'Exhibit B', title: 'Field Compliance Appendix', bytes: ex2 },
    ],
    {
      caseTitle: 'Acme v. Meridian',
      caseNumber: 'COMS-2026-009',
      courtOrAuthority: 'Commercial High Court',
      batesPrefix: 'EXH-',
      batesStart: 10,
    }
  );

  // 1 Cover Index + 2 + 3 = 6 total pages
  assert.equal(binder.totalPages, 6);
  assert.equal(binder.entries.length, 2);
  assert.equal(binder.entries[0].batesStart, 'EXH-000010');
  assert.equal(binder.entries[0].batesEnd, 'EXH-000011');
  assert.equal(binder.entries[1].batesStart, 'EXH-000012');
  assert.equal(binder.entries[1].batesEnd, 'EXH-000014');

  const outlines = await extractPdfOutlinesTree(binder.bytes);
  assert.equal(outlines.length, 2);
  assert.equal(outlines[0].pageNumber, 2);
  assert.equal(outlines[1].pageNumber, 4);
});

test('V42-04: Clause & Keyword Risk Scanner detects Indemnity, Auto-Renewal, Non-Compete & custom terms', () => {
  const hits = scanPagesForClauseRisks(
    [
      {
        pageNumber: 1,
        text: [
          'Vendor agrees to indemnify and hold harmless Client.',
          'Contract shall auto-renew after a 24-month lock-in period.',
          'Arbitration shall occur under governing law of India.',
        ].join('\n'),
      },
      {
        pageNumber: 2,
        text: 'A strict non-compete and liquidated damages penalty of Rs 500000 applies.',
      },
    ],
    ['penalty']
  );

  const ids = new Set(hits.map((h) => h.ruleId));
  assert.ok(ids.has('indemnity'));
  assert.ok(ids.has('auto-renewal'));
  assert.ok(ids.has('arbitration'));
  assert.ok(ids.has('non-compete'));
  assert.ok(ids.has('liability'));
  assert.ok(ids.has('custom-0'));
});

test('V42-05: Deep PDF Forensics & Tamper Timeline Auditor catches multiple %%EOF, /JavaScript & timestamp paradox', async () => {
  const doc = await PDFDocument.create();
  doc.addPage([595.28, 841.89]);
  doc.setCreator('Microsoft Word');
  doc.setProducer('Unknown PDF Editor');
  // Deliberate timestamp paradox: Modification date BEFORE Creation date
  doc.setCreationDate(new Date('2026-06-15T10:00:00.000Z'));
  doc.setModificationDate(new Date('2025-01-10T10:00:00.000Z'));
  const baseBytes = await doc.save({ useObjectStreams: false });

  // Append synthetic incremental trailer + /JavaScript marker to simulate post-export tampering
  const extra = new TextEncoder().encode('\n% shadow revision /JavaScript /OpenAction\n%%EOF\n');
  const combined = new Uint8Array(baseBytes.byteLength + extra.byteLength);
  combined.set(baseBytes, 0);
  combined.set(extra, baseBytes.byteLength);

  const report = await auditPdfForensicsTimeline(combined);
  assert.equal(report.eofRevisionCount, 2);
  assert.equal(report.hasJavaScript, true);
  assert.equal(report.hasOpenAction, true);
  assert.ok(report.trustScore < 50, `Expected low trust score, got ${report.trustScore}`);
  assert.ok(report.findings.some((f) => f.category === 'Timestamp Paradox'));
  assert.ok(report.findings.some((f) => f.category === 'Toolchain Divergence'));
});

test('V42-06: Incremental Save Cleaner & Clean Rebuild collapses shadow %%EOF revisions to 1', async () => {
  const sample = await createSamplePdf('brief', 2);
  const shadow = new TextEncoder().encode('\n% orphan incremental trailer\n%%EOF\n');
  const bloated = new Uint8Array(sample.byteLength + shadow.byteLength);
  bloated.set(sample, 0);
  bloated.set(shadow, sample.byteLength);

  const cleaned = await cleanRebuildLinearPdf(bloated);
  assert.equal(cleaned.beforeRevisions, 2);
  assert.equal(cleaned.afterRevisions, 1);
  const info = await inspectPdf(cleaned.bytes);
  assert.equal(info.pageCount, 2);
});

test('V42-07: CAD Measurement Ruler & Scale Grid Overlay calibrates A4 mm dimensions', async () => {
  const sample = await createSamplePdf('brief', 2);
  const res = await applyCadRulerAndScaleGrid(sample, {
    unit: 'mm',
    gridSpacingUnits: 10,
    scaleLabel: '1:50',
    showGridLines: true,
    showDimensionCallout: true,
  });

  assert.equal(res.pagesAnnotated, 2);
  assert.match(res.pageSizeLabel, /210\.0 × 297\.0 mm/);
  const info = await inspectPdf(res.bytes);
  assert.equal(info.pageCount, 2);
});

test('V42-08: Anti-Leak Tiled Forensic Watermark embeds brick tiles & Catalog trace fingerprint', async () => {
  const sample = await createSamplePdf('brief', 2);
  const res = await applyAntiLeakTiledWatermark(sample, {
    recipientLabel: 'CONFIDENTIAL — AUDIT TEAM',
    trackingId: 'TRK-9910',
  });

  assert.equal(res.fingerprintHex.length, 16);
  assert.ok(res.tilesPerPageAvg >= 8);

  const reloaded = await PDFDocument.load(res.bytes, { updateMetadata: false });
  const trace = reloaded.catalog.get(PDFName.of('PocketPDF_ForensicTrace'));
  assert.ok(trace, 'Expected PocketPDF_ForensicTrace entry in PDF Catalog');
});

test('V42-09: PDF TOC & Outline Extractor formats Markdown, CSV, and JSON cleanly', async () => {
  const ex1 = await createSamplePdf('brief', 1);
  const ex2 = await createSamplePdf('appendix', 1);
  const binder = await buildLegalExhibitBinderPdf(
    [
      { label: 'Chapter 1', title: 'Introduction', bytes: ex1 },
      { label: 'Chapter 2', title: 'Appendix "Notes"', bytes: ex2 },
    ],
    {
      caseTitle: 'Outline Test',
      caseNumber: 'TOC-1',
      courtOrAuthority: 'Test Suite',
      batesPrefix: 'T-',
    }
  );

  const nodes = await extractPdfOutlinesTree(binder.bytes);
  assert.equal(nodes.length, 2);
  const formatted = formatOutlinesToMarkdownAndCsv(nodes);
  assert.match(formatted.markdown, /Chapter 1: Introduction \(p\. 2\)/);
  assert.match(formatted.csv, /Level,Title,Page/);
  assert.match(formatted.csv, /""Notes""/);
});

test('V42-10: Readability Analyzer computes Flesch scores, reading minutes & top keywords', () => {
  const text =
    'Offline cryptography protects privacy. Local encryption keeps documents secure on Android devices. ' +
    'Zero uploads ensure confidential contracts remain private. Cryptography and encryption deliver privacy.';
  const stats = analyzeDocumentReadability(text);

  assert.ok(stats.wordCount >= 24);
  assert.equal(stats.sentenceCount, 4);
  assert.ok(stats.fleschReadingEase >= 0 && stats.fleschReadingEase <= 100);
  assert.ok(stats.fleschKincaidGrade >= 1);
  assert.ok(stats.topKeywords.some((k) => k.word === 'cryptography' && k.count === 2));
  assert.ok(stats.topKeywords.some((k) => k.word === 'privacy' && k.count === 2));
});

test('V42-11: Bilingual Parallel Side-by-Side Document Builder creates A4 Landscape spreads', async () => {
  const left = await createSamplePdf('brief', 2);
  const right = await createSamplePdf('appendix', 3);

  const res = await buildParallelSideBySidePdf(left, right, {
    leftHeader: 'English Original',
    rightHeader: 'Marathi Reference',
  });

  assert.equal(res.spreadCount, 3);
  const info = await inspectPdf(res.bytes);
  assert.equal(info.pageCount, 3);
  assert.ok(info.pageDimensions[0].width > info.pageDimensions[0].height, 'Expected A4 Landscape spreads');
});

test('V42-12: Smart Chunk Splitter ZIP splits both Every-N-Pages and by /Outlines Bookmarks', async () => {
  const fourPager = await createSamplePdf('brief', 4);
  const everyNRes = await splitPdfIntoZipChunks(fourPager, {
    mode: 'every-n',
    everyN: 2,
    baseName: 'QuarterlyReport',
  });
  assert.equal(everyNRes.chunks.length, 2);
  const unpackedN = unzipSync(everyNRes.zipBytes);
  assert.ok(unpackedN['split-manifest.json']);
  assert.equal(Object.keys(unpackedN).length, 3);

  // Build bookmarked binder and split by /Outlines bookmarks
  const ex1 = await createSamplePdf('brief', 2);
  const ex2 = await createSamplePdf('appendix', 2);
  const binder = await buildLegalExhibitBinderPdf(
    [
      { label: 'Exhibit A', title: 'Audit', bytes: ex1 },
      { label: 'Exhibit B', title: 'Checklist', bytes: ex2 },
    ],
    {
      caseTitle: 'Bookmark Split Test',
      caseNumber: 'BM-1',
      courtOrAuthority: 'Test',
      batesPrefix: 'B-',
    }
  );
  const bmRes = await splitPdfIntoZipChunks(binder.bytes, {
    mode: 'bookmarks',
    baseName: 'Binder',
  });
  assert.equal(bmRes.chunks.length, 2);
  assert.equal(bmRes.chunks[0].pageCount, 2);
  assert.equal(bmRes.chunks[1].pageCount, 2);
});
