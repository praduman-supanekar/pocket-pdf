import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFArray, PDFDict, PDFDocument, PDFName, StandardFonts } from 'pdf-lib';
import { createSamplePdf } from '../core/pdfEngine';
import {
  addReviewNotesMarginToPdf,
  applyGlossaryTranslation,
  applyOtsuBinarizeAndDenoiseRgba,
  applyPresentationDeckSettings,
  auditPdfFontsAndEncodings,
  buildSha256MerkleTree,
  classifyAndTagDocument,
  computeOtsuThreshold,
  computeRgbaInkCoverage,
  embedDocumentClassificationTagsInPdf,
  embedInternalNavBarLinks,
  generateExecutiveSummaryPdf,
  generateGlossaryReferencePdf,
  generateMerkleCertificatePdf,
  normalizePdfOrientations,
  searchAcrossIndexedDocuments,
  summarizeDocumentExtractive,
} from '../core/pdfEngineV43';
import { FEATURE_CATEGORIES, FEATURE_REGISTRY, isFeatureRunnable } from '../core/featureRegistry';
import { TOOLS } from '../components/toolRegistry';

test('V43-01: Offline Extractive Document Summarizer & Executive Brief PDF', async () => {
  const sampleText = [
    'PocketPDF executes every PDF transformation strictly offline inside local device RAM.',
    'Zero documents are ever transmitted to external servers or third-party cloud APIs.',
    'Cryptographic SHA-256 privacy receipts verify input and output byte integrity deterministically.',
    'Lawyers and auditors rely on offline Bates stamping, redaction, and Merkle manifests.',
    'This minor filler sentence mentions weather and coffee briefly without much context.',
    'Offline privacy compliance prevents accidental leakage of Aadhaar, PAN, and contract records.',
  ].join(' ');

  const summary = summarizeDocumentExtractive(sampleText, 3);
  assert.equal(summary.totalSentences, 6);
  assert.equal(summary.selectedSentences.length, 3);
  assert.ok(summary.keyphrases.length > 0);
  assert.ok(summary.compressionPercent > 15);
  assert.ok(summary.markdown.includes('# Executive Summary'));

  const briefPdf = await generateExecutiveSummaryPdf('PrivacySpec.pdf', summary);
  const loaded = await PDFDocument.load(briefPdf);
  assert.ok(loaded.getPageCount() >= 1);
  assert.ok((loaded.getTitle() ?? '').includes('PrivacySpec.pdf'));
});

test('V43-02: Offline Bilingual Glossary Mapper & Reference Sheet PDF', async () => {
  const text = 'This confidential Agreement includes Indemnity and Invoice Tax terms for Audit.';
  const res = applyGlossaryTranslation(
    text,
    [{ source: 'Deliverables', target: 'Karyapurti (Deliverables)', domain: 'Custom' }],
    true
  );

  assert.ok(res.replacementsApplied >= 5);
  assert.ok(res.annotatedText.includes('Karar (Agreement)'));
  assert.ok(res.annotatedText.includes('Gopaniya (Confidential)'));
  assert.ok(res.matchedTerms.some((m) => m.source === 'Invoice'));

  const pdfBytes = await generateGlossaryReferencePdf('Agreement.pdf', res);
  const doc = await PDFDocument.load(pdfBytes);
  assert.equal(doc.getPageCount(), 1);
});

test('V43-03: Adaptive Otsu Thresholding & OCR-Prep RGBA Binarizer', () => {
  // Construct synthetic 20-pixel bimodal buffer: 5 dark ink pixels (lum ~25), 15 light paper pixels (lum ~220)
  const rgba = new Uint8ClampedArray(20 * 4);
  for (let i = 0; i < 20; i += 1) {
    const val = i < 5 ? 25 : 220;
    rgba[i * 4] = val;
    rgba[i * 4 + 1] = val;
    rgba[i * 4 + 2] = val;
    rgba[i * 4 + 3] = 255;
  }

  const threshold = computeOtsuThreshold(rgba);
  assert.ok(threshold >= 25 && threshold <= 220, `Expected bimodal threshold, got ${threshold}`);

  const stats = applyOtsuBinarizeAndDenoiseRgba(rgba, { biasOffset: 0, softGray: false });
  assert.equal(stats.foregroundPercent, 25);
  assert.equal(rgba[0], 0); // dark ink -> pure black
  assert.equal(rgba[19 * 4], 255); // paper -> pure white
});

test('V43-04: PDF Font & Encoding Compatibility Auditor', async () => {
  const doc = await PDFDocument.create();
  const helv = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const page = doc.addPage([595.28, 841.89]);
  page.drawText('Standard-14 Font Audit', { x: 40, y: 760, size: 14, font: bold });
  page.drawText('Body text line', { x: 40, y: 730, size: 11, font: helv });
  const bytes = await doc.save();

  const report = await auditPdfFontsAndEncodings(bytes);
  assert.ok(report.totalFonts >= 2);
  assert.equal(report.standard14Count, report.totalFonts);
  assert.equal(report.nonEmbeddedNonStandardCount, 0);
  assert.equal(report.printSafeScore, 100);
});

test('V43-05: Print CMYK Ink Coverage & TAC Estimator', () => {
  // Pure cyan pixels (R=0, G=255, B=255) -> C=100%, M=0, Y=0, K=0
  const cyanRgba = new Uint8ClampedArray([0, 255, 255, 255, 0, 255, 255, 255]);
  const cyanMetrics = computeRgbaInkCoverage(cyanRgba);
  assert.equal(cyanMetrics.cyanPercent, 100);
  assert.equal(cyanMetrics.magentaPercent, 0);
  assert.equal(cyanMetrics.yellowPercent, 0);
  assert.equal(cyanMetrics.blackPercent, 0);
  assert.equal(cyanMetrics.isGrayscaleOnly, false);

  // Pure white paper -> 0% ink, grayscale only
  const whiteRgba = new Uint8ClampedArray([255, 255, 255, 255, 255, 255, 255, 255]);
  const whiteMetrics = computeRgbaInkCoverage(whiteRgba);
  assert.equal(whiteMetrics.totalAreaCoveragePercent, 0);
  assert.equal(whiteMetrics.isGrayscaleOnly, true);
  assert.equal(whiteMetrics.exceedsPrintTacLimit, false);
});

test('V43-06: Presentation Deck Transitions (/Trans), Kiosk /Dur & /FullScreen', async () => {
  const sample = await createSamplePdf('brief', 3);
  const res = await applyPresentationDeckSettings(sample, {
    transitionStyle: 'Dissolve',
    transitionDurationSec: 1.2,
    autoAdvanceSec: 8,
    fullScreenOnOpen: true,
  });

  assert.equal(res.slidesConfigured, 3);
  const doc = await PDFDocument.load(res.bytes);
  const pageMode = doc.catalog.get(PDFName.of('PageMode'));
  assert.equal(pageMode?.toString(), '/FullScreen');

  const trans = doc.getPage(0).node.lookupMaybe(PDFName.of('Trans'), PDFDict);
  assert.ok(trans, 'Expected /Trans dictionary on slide page');
  assert.equal(trans.get(PDFName.of('S'))?.toString(), '/Dissolve');
  assert.equal(doc.getPage(0).node.get(PDFName.of('Dur'))?.toString(), '8');
});

test('V43-07: Interactive Internal /GoTo Navigation Bar Builder', async () => {
  const sample = await createSamplePdf('brief', 3);
  const res = await embedInternalNavBarLinks(sample, { includeFirstLast: true });

  // Page 1: First, Next, Last (3) | Page 2: First, Prev, Next, Last (4) | Page 3: First, Prev, Last (3) => 10 links
  assert.equal(res.pageCount, 3);
  assert.equal(res.linksCreated, 10);

  const doc = await PDFDocument.load(res.bytes);
  const annotsP2 = doc.getPage(1).node.lookupMaybe(PDFName.of('Annots'), PDFArray);
  assert.ok(annotsP2 && annotsP2.size() >= 4, 'Expected 4 /GoTo Link annotations on middle page');
});

test('V43-08: Page Orientation Auto-Normalizer (Portrait / Landscape)', async () => {
  const mixed = await PDFDocument.create();
  mixed.addPage([595.28, 841.89]); // Portrait
  mixed.addPage([841.89, 595.28]); // Landscape
  mixed.addPage([595.28, 841.89]); // Portrait
  const mixedBytes = await mixed.save();

  const allPortrait = await normalizePdfOrientations(mixedBytes, 'portrait');
  assert.equal(allPortrait.totalPages, 3);
  assert.equal(allPortrait.pagesRotated, 1);

  const reloaded = await PDFDocument.load(allPortrait.bytes);
  assert.equal(reloaded.getPage(1).getRotation().angle, 90);

  const allLandscape = await normalizePdfOrientations(mixedBytes, 'landscape');
  assert.equal(allLandscape.pagesRotated, 2);
});

test('V43-09: Review Notes / Cornell Margin Expander (Right & Bottom)', async () => {
  const sample = await createSamplePdf('brief', 2);
  const origDoc = await PDFDocument.load(sample);
  const origSize = origDoc.getPage(0).getSize();

  const rightExpanded = await addReviewNotesMarginToPdf(sample, {
    side: 'right',
    marginPoints: 180,
    headingLabel: 'LEGAL REDLINE NOTES',
    ruledLines: true,
  });
  const rightDoc = await PDFDocument.load(rightExpanded.bytes);
  assert.equal(rightDoc.getPageCount(), 2);
  assert.ok(Math.abs(rightDoc.getPage(0).getSize().width - (origSize.width + 180)) < 1);

  const bottomExpanded = await addReviewNotesMarginToPdf(sample, {
    side: 'bottom',
    marginPoints: 140,
    ruledLines: true,
  });
  const bottomDoc = await PDFDocument.load(bottomExpanded.bytes);
  assert.ok(Math.abs(bottomDoc.getPage(0).getSize().height - (origSize.height + 140)) < 1);
});

test('V43-10: Multi-PDF Cross-Document Full-Text Search & Concordance CSV', () => {
  const res = searchAcrossIndexedDocuments(
    [
      {
        filename: 'Contract-A.pdf',
        pages: [
          { pageNumber: 1, text: 'This agreement guarantees zero-upload offline privacy.' },
          { pageNumber: 2, text: 'Indemnity and arbitration clauses apply in Mumbai.' },
        ],
      },
      {
        filename: 'Audit-B.pdf',
        pages: [{ pageNumber: 1, text: 'Privacy verification passed with SHA-256 receipts.' }],
      },
    ],
    'privacy',
    false
  );

  assert.equal(res.hits.length, 2);
  assert.equal(res.hits[0].filename, 'Contract-A.pdf');
  assert.equal(res.hits[1].filename, 'Audit-B.pdf');
  assert.ok(res.csv.startsWith('Filename,Page,Match,Snippet'));
  assert.ok(res.csv.includes('"Contract-A.pdf",1'));
});

test('V43-11: Cryptographic SHA-256 Merkle Tree Manifest & Certificate PDF', async () => {
  const pdfA = await createSamplePdf('brief', 1);
  const pdfB = await createSamplePdf('appendix', 1);

  const manifest1 = await buildSha256MerkleTree([
    { filename: 'Brief.pdf', bytes: pdfA },
    { filename: 'Appendix.pdf', bytes: pdfB },
  ]);
  assert.equal(manifest1.leaves.length, 2);
  assert.equal(manifest1.levels.length, 2);
  assert.match(manifest1.merkleRoot, /^[0-9a-f]{64}$/);

  // Flip 1 byte in pdfB -> Merkle Root MUST change deterministically
  const mutatedB = new Uint8Array(pdfB);
  mutatedB[mutatedB.length - 1] ^= 0x01;
  const manifest2 = await buildSha256MerkleTree([
    { filename: 'Brief.pdf', bytes: pdfA },
    { filename: 'Appendix.pdf', bytes: mutatedB },
  ]);
  assert.notEqual(manifest1.merkleRoot, manifest2.merkleRoot);

  const certBytes = await generateMerkleCertificatePdf('Evidence Batch 2026', manifest1);
  const certDoc = await PDFDocument.load(certBytes);
  assert.equal(certDoc.getPageCount(), 1);
  const embeddedRoot = certDoc.catalog.get(PDFName.of('PocketPDF_MerkleRoot'))?.toString() ?? '';
  assert.ok(embeddedRoot.includes(manifest1.merkleRoot));
});

test('V43-12: Offline Document Auto-Classifier, Metadata Tagger & 100-Tool Milestone Integrity', async () => {
  const invoiceText = 'Tax Invoice #INV-2026 GSTIN 27ABCDE1234F1Z5 CGST 9% SGST 9% Subtotal Total Payable';
  const cls = classifyAndTagDocument(invoiceText, ['fy-2026']);
  assert.equal(cls.primaryCategory, 'Tax Invoice / Financial Bill');
  assert.ok(cls.confidencePercent >= 75);
  assert.ok(cls.suggestedTags.includes('invoice'));
  assert.ok(cls.suggestedTags.includes('fy-2026'));

  const sample = await createSamplePdf('brief', 1);
  const taggedBytes = await embedDocumentClassificationTagsInPdf(sample, cls);
  const taggedDoc = await PDFDocument.load(taggedBytes);
  assert.equal(taggedDoc.getSubject(), 'Tax Invoice / Financial Bill');
  assert.ok((taggedDoc.getKeywords() ?? '').includes('invoice'));

  // Verify the 100+ Studio Tools / 106+ Live Features across 35 Domains milestone!
  assert.ok(TOOLS.length >= 100);
  assert.equal(FEATURE_CATEGORIES.length, 35);
  const liveFeatures = FEATURE_REGISTRY.filter(isFeatureRunnable);
  assert.ok(liveFeatures.length >= 106);
});
