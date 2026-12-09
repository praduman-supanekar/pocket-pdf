import test from 'node:test';
import assert from 'node:assert/strict';
import { unzipSync } from 'fflate';
import { PDFBool, PDFDict, PDFDocument, PDFName, PDFString, StandardFonts } from 'pdf-lib';
import {
  applyPdfUaAccessibilityQuickFix,
  batchScrubMetadataToZip,
  buildAtsOptimizedResumePdf,
  buildBusinessProposalPdf,
  buildMeetingMinutesPdf,
  computeContractRedlineDiff,
  createSamplePdf,
  generateBulkQrBadgeSheetPdf,
  generateContractRedlineReportPdf,
  generatePdfPageThumbnailIndexSheet,
  inspectDetailedPdfFontInventory,
  inspectPdfBookmarks,
  mergePdfsWithStyledDividersAndBookmarks,
  packageForensicEvidenceBundleZip,
  parseBulkQrCsvRows,
  runPdfMacroWorkflowChain,
  stampClassificationBannerAndBox,
  tilePdfPageAsWallPoster,
} from '../core/pdfEngine';
import { TOOLS, V53_TOOL_IDS } from '../components/toolRegistry';
import { FEATURE_CATEGORIES, FEATURE_REGISTRY, isFeatureRunnable } from '../core/featureRegistry';

async function makeMultiPageTestPdf(pageCount = 4, title = 'Part8 Test Doc'): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(title);
  doc.setAuthor('PocketPDF QA');
  doc.setCreator('Test Harness');
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < pageCount; i += 1) {
    const page = doc.addPage([595.28, 841.89]);
    page.drawText(`${title} - Page ${i + 1}`, { x: 48, y: 780, size: 14, font });
  }
  return doc.save();
}

test('V53-01: Multi-Step Offline PDF Macro Workflow Chain executes steps & records SHA-256 traces', async () => {
  const src = await makeMultiPageTestPdf(3, 'Macro Input');
  const res = await runPdfMacroWorkflowChain(src, [
    { step: 'strip-metadata' },
    { step: 'add-watermark', watermarkText: 'INTERNAL' },
    { step: 'add-page-numbers' },
    { step: 'add-bates', batesPrefix: 'QA-' },
    { step: 'reverse-pages' },
    { step: 'safe-margin-shrink', marginPt: 24 },
    { step: 'optimize-repack' },
  ]);

  assert.equal(res.pageCount, 3);
  assert.equal(res.traces.length, 7);
  assert.ok(res.traces.every((t) => t.sha256Short.length === 12 && t.bytesAfter > 0));
  const outDoc = await PDFDocument.load(res.bytes);
  assert.equal(outDoc.getAuthor() ?? '', '');
  assert.equal(outDoc.getPageCount(), 3);
});

test('V53-02: Multi-PDF Merger with Styled Divider Covers & /Outlines Bookmarks compiles binder', async () => {
  const a = await makeMultiPageTestPdf(2, 'Alpha');
  const b = await makeMultiPageTestPdf(3, 'Beta');
  const res = await mergePdfsWithStyledDividersAndBookmarks(
    [
      { name: 'Alpha.pdf', bytes: a },
      { name: 'Beta.pdf', bytes: b },
    ],
    { binderTitle: 'Audit Binder', includeDividers: true, embedBookmarks: true }
  );

  // 2 divider pages + 2 + 3 content pages = 7 pages
  assert.equal(res.totalPages, 7);
  assert.equal(res.sections.length, 2);
  assert.equal(res.sections[0].dividerPageNumber, 1);
  assert.equal(res.sections[0].contentStartPage, 2);
  assert.equal(res.sections[1].dividerPageNumber, 4);
  assert.equal(res.sections[1].contentStartPage, 5);

  const bookmarks = await inspectPdfBookmarks(res.bytes);
  assert.equal(bookmarks.length, 2);
  assert.equal(bookmarks[0].pageNumber, 1);
  assert.equal(bookmarks[1].pageNumber, 4);
});

test('V53-03: Vector Page Thumbnail Index & Contact Sheet Builder grids 14 pages onto 2 sheets', async () => {
  const src = await makeMultiPageTestPdf(14, 'Long Spec');
  const res = await generatePdfPageThumbnailIndexSheet(src, { cols: 3, rows: 4, sheetTitle: 'Spec Index' });

  assert.equal(res.sourcePageCount, 14);
  assert.equal(res.indexSheetPages, 2); // 12 on sheet 1 + 2 on sheet 2
  const outDoc = await PDFDocument.load(res.bytes);
  assert.equal(outDoc.getPageCount(), 2);
});

test('V53-04: Custom Poster / Blueprint Wall Tiler generates N×M tiles & accurate mm dimensions', async () => {
  const src = await makeMultiPageTestPdf(1, 'Blueprint');
  const res = await tilePdfPageAsWallPoster(src, {
    pageNumber: 1,
    cols: 3,
    rows: 2,
    overlapMm: 10,
    targetPaper: 'A4',
  });

  assert.equal(res.tileCount, 6);
  assert.ok(res.posterWidthMm > 500);
  assert.ok(res.posterHeightMm > 500);
  const outDoc = await PDFDocument.load(res.bytes);
  assert.equal(outDoc.getPageCount(), 6);
});

test('V53-05: Contract Redline Diff computes deterministic LCS diff & builds Amendment Report PDF', async () => {
  const draft = 'Clause 1: Payment Net 30.\nClause 2: Governing law Maharashtra.\nClause 3: Legacy fee Rs 100.';
  const revised = 'Clause 1: Payment Net 15.\nClause 2: Governing law Maharashtra.\nClause 4: Zero cloud uploads.';
  const report = computeContractRedlineDiff(draft, revised);

  assert.equal(report.unchangedCount, 1);
  assert.equal(report.removedCount, 2);
  assert.equal(report.addedCount, 2);

  const pdf = await generateContractRedlineReportPdf(report, {
    title: 'MSA Redline',
    draftLabel: 'v1.pdf',
    revisedLabel: 'v2.pdf',
  });
  assert.ok(pdf.pageCount >= 1);
  assert.ok(pdf.bytes.byteLength > 1000);
});

test('V53-06: Forensic Evidence ZIP Bundle creates archive with exhibits, Affidavit PDF & JSON manifest', async () => {
  const ex1 = await makeMultiPageTestPdf(2, 'Exhibit 1');
  const ex2 = await makeMultiPageTestPdf(1, 'Exhibit 2');
  const res = await packageForensicEvidenceBundleZip(
    [
      { name: 'exhibit-1.pdf', bytes: ex1 },
      { name: 'exhibit-2.pdf', bytes: ex2 },
    ],
    { caseRef: 'CASE-88', custodian: 'QA Officer' }
  );

  assert.equal(res.records.length, 2);
  assert.equal(res.records[0].sha256.length, 64);
  assert.equal(res.records[0].sha512Short.length, 32);

  const unzipped = unzipSync(res.zipBytes);
  const names = Object.keys(unzipped);
  assert.ok(names.includes('00_Chain-of-Custody-Affidavit.pdf'));
  assert.ok(names.includes('custody-manifest.json'));
  assert.ok(names.some((n) => n.startsWith('evidence/01_')));
});

test('V53-07: Business Proposal & SOW PDF Builder emits valid multi-section proposal PDF', async () => {
  const res = await buildBusinessProposalPdf({
    title: 'Offline PDF Security SOW',
    clientName: 'Acme India Ltd',
    preparedBy: 'PocketPDF Desk',
    refId: 'SOW-101',
    executiveSummary: 'Full air-gapped client-side PDF toolkit deployment with cryptographic receipts.',
    deliverables: [
      { milestone: 'Audit', timeline: 'Week 1', amount: 'Rs. 25,000' },
      { milestone: 'Rollout', timeline: 'Week 2', amount: 'Rs. 50,000' },
    ],
  });

  assert.ok(res.pageCount >= 1);
  const doc = await PDFDocument.load(res.bytes);
  assert.equal(doc.getTitle(), 'Offline PDF Security SOW');
});

test('V53-08: ATS-Optimized Single-Column Vector Resume Builder generates clean PDF resume', async () => {
  const res = await buildAtsOptimizedResumePdf({
    fullName: 'Aarav Deshmukh',
    headline: 'Senior Systems Engineer',
    contactLine: 'aarav@example.com | Pune, IN',
    summary: 'Builds deterministic zero-upload offline PWAs.',
    skills: 'TypeScript, React, WebCrypto, pdf-lib',
    experienceLines: ['Lead Engineer | PocketPDF (2023-2026)', 'Built 156 offline PDF tools.'],
    educationLines: ['B.E. Computer Engineering | SPPU'],
  });

  assert.ok(res.pageCount >= 1);
  const doc = await PDFDocument.load(res.bytes);
  assert.equal(doc.getTitle(), 'Aarav Deshmukh - ATS Resume');
});

test('V53-09: Meeting Minutes (MoM) & Action-Item Tracker embeds interactive AcroForm checkboxes', async () => {
  const res = await buildMeetingMinutesPdf({
    meetingTitle: 'Release Readiness MoM',
    dateStr: '2026-12-09',
    attendees: 'Aarav, Priya',
    notes: 'Approved v5.3.0 launch.',
    actions: [
      { owner: 'Aarav', task: 'Run 179 tests', due: '2026-12-09', status: 'Done' },
      { owner: 'Priya', task: 'Verify mobile PWA', due: '2026-12-10', status: 'Open' },
    ],
    interactiveCheckboxes: true,
  });

  assert.equal(res.actionCount, 2);
  const doc = await PDFDocument.load(res.bytes);
  assert.equal(doc.getForm().getFields().length, 2);
});

test('V53-10: Classification Ribbon & Corner Stamp Lab stamps requested scope accurately', async () => {
  const src = await makeMultiPageTestPdf(3, 'Classified Memo');
  const res = await stampClassificationBannerAndBox(src, {
    bannerText: 'TOP SECRET - INTERNAL',
    cornerMetaLine: 'COPY #01',
    position: 'both',
    tone: 'crimson',
    scope: 'except-first',
  });

  assert.equal(res.pagesStamped, 2);
  const doc = await PDFDocument.load(res.bytes);
  assert.equal(doc.getPageCount(), 3);
});

test('V53-11: Multi-PDF Batch Privacy Metadata Scrubber ZIP strips fields & emits audit JSON', async () => {
  const a = await makeMultiPageTestPdf(1, 'Secret Title A');
  const b = await makeMultiPageTestPdf(1, 'Secret Title B');
  const res = await batchScrubMetadataToZip([
    { name: 'a.pdf', bytes: a },
    { name: 'b.pdf', bytes: b },
  ]);

  assert.equal(res.entries.length, 2);
  assert.ok(res.totalFieldsStripped >= 6);
  const unzipped = unzipSync(res.zipBytes);
  assert.ok(unzipped['scrub-audit-report.json']);
  const cleanA = await PDFDocument.load(unzipped['01_a-scrubbed.pdf']);
  assert.equal(cleanA.getTitle() ?? '', '');
  assert.equal(cleanA.getAuthor() ?? '', '');
});

test('V53-12: Embedded Font Inventory & /ToUnicode CMap Inspector detects embedded /Font dictionaries', async () => {
  const sample = await createSamplePdf('brief');
  const inv = await inspectDetailedPdfFontInventory(sample);

  assert.ok(inv.totalFonts >= 1);
  assert.ok(inv.fonts.some((f) => /Helvetica/i.test(f.baseFont)));
});

test('V53-13: PDF/UA Accessibility Quick-Fixer sets /Lang, /MarkInfo, /DisplayDocTitle & /Tabs /S', async () => {
  const src = await makeMultiPageTestPdf(2, 'Raw Doc');
  const res = await applyPdfUaAccessibilityQuickFix(src, {
    langCode: 'mr-IN',
    documentTitle: 'Accessible Marathi Report',
    direction: 'L2R',
  });

  assert.equal(res.pagesUpdated, 2);
  assert.equal(res.appliedFixes.length, 5);
  const loaded = await PDFDocument.load(res.bytes);
  assert.equal(loaded.getTitle(), 'Accessible Marathi Report');
  const lang = loaded.catalog.get(PDFName.of('Lang'));
  assert.ok(lang instanceof PDFString && lang.decodeText() === 'mr-IN');
  const markInfo = loaded.catalog.lookupMaybe(PDFName.of('MarkInfo'), PDFDict);
  assert.equal(markInfo?.get(PDFName.of('Marked')), PDFBool.True);
  const tabs = loaded.getPages()[0].node.get(PDFName.of('Tabs'));
  assert.equal(tabs?.toString(), '/S');
});

test('V53-14: Bulk CSV QR Badge Sheet generates cut-ready QR PDF & verifies Final 156-Tool v5.3 Milestone', async () => {
  const csv = `Label, Subtitle, Payload
ASSET-01, Lab Laptop, https://vault.local/01
ASSET-02, Galaxy A17, https://vault.local/02
TICKET-03, VIP Entry, VIP-2026-003`;
  const rows = parseBulkQrCsvRows(csv);
  assert.equal(rows.length, 3);

  const sheet = await generateBulkQrBadgeSheetPdf(rows, { sheetTitle: 'Inventory Badges' });
  assert.equal(sheet.badgeCount, 3);
  assert.equal(sheet.pageCount, 1);
  const loaded = await PDFDocument.load(sheet.bytes);
  assert.equal(loaded.getPageCount(), 1);

  // Verify Final Part 8 (v5.3.0) Milestone Integrity: 156 Studio Tools / 162 Live Features / 35 Domains
  assert.equal(V53_TOOL_IDS.length, 14);
  assert.equal(TOOLS.length, 156);
  assert.equal(FEATURE_CATEGORIES.length, 35);
  const liveFeatures = FEATURE_REGISTRY.filter(isFeatureRunnable);
  assert.equal(liveFeatures.length, 162);
});
