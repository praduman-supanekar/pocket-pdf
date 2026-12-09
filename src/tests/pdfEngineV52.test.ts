import assert from 'node:assert/strict';
import test from 'node:test';
import { unzipSync } from 'fflate';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import {
  analyzePdfObjectSizeTreeMap,
  applyLogicalPageLabels,
  applyPdfViewerPreferences,
  auditEmbeddedImageResolutions,
  auditKeywordsAcrossPages,
  auditPdfColorSpacesAndTransparency,
  batchStampPdfsToZip,
  buildInteractiveChecklistAcroFormPdf,
  cleanAndReflowExtractedPdfText,
  createSamplePdf,
  detectHeadingsFromSpatialLines,
  formatUtilityQrPayload,
  generateDuplexFlashcardsPdf,
  generateUtilityQrCardOrSheetPdf,
  generateVectorStationeryPdf,
  inspectPdfBookmarks,
  inspectLogicalPageLabels,
  inspectPdfViewerPreferences,
  parseFlashcardPairs,
  stripHeaderFooterMargins,
  writeAutoDetectedBookmarksToPdf,
} from '../core/pdfEngine';
import {
  FEATURE_CATEGORIES,
  FEATURE_REGISTRY,
  isFeatureRunnable,
} from '../core/featureRegistry';
import { TOOLS, V52_TOOL_IDS } from '../components/toolRegistry';

// Minimal valid 1x1 red PNG for image resolution & color space preflight tests
const TINY_PNG_BYTES = Uint8Array.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
  0xde, 0x00, 0x00, 0x00, 0x0c, 0x49, 0x44, 0x41, 0x54, 0x08, 0xd7, 0x63, 0xf8, 0xcf, 0xc0, 0x00,
  0x00, 0x03, 0x01, 0x01, 0x00, 0x18, 0xdd, 0x8d, 0xb0, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e,
  0x44, 0xae, 0x42, 0x60, 0x82,
]);

test('V52-01: Logical /PageLabels Studio applies Roman, Decimal & Appendix prefix ranges and round-trips', async () => {
  const sample = await createSamplePdf('brief', 6);
  const applied = await applyLogicalPageLabels(sample, [
    { startPage: 1, style: 'none', prefix: 'Cover' },
    { startPage: 2, style: 'r', startNumber: 2 },
    { startPage: 4, style: 'D', startNumber: 1 },
    { startPage: 6, style: 'A', prefix: 'App-', startNumber: 1 },
  ]);
  assert.equal(applied.appliedRanges, 4);

  const inspected = await inspectLogicalPageLabels(applied.bytes);
  assert.equal(inspected.length, 4);
  assert.equal(inspected[0].prefix, 'Cover');
  assert.equal(inspected[1].style, 'r');
  assert.equal(inspected[1].startNumber, 2);
  assert.equal(inspected[2].startPage, 4);
  assert.equal(inspected[2].style, 'D');
  assert.equal(inspected[3].prefix, 'App-');
  assert.equal(inspected[3].style, 'A');
});

test('V52-02: PDF Viewer Preferences Studio writes & inspects /PageLayout, /PageMode, /Duplex & flags', async () => {
  const sample = await createSamplePdf('brief', 2);
  const { bytes } = await applyPdfViewerPreferences(sample, {
    pageLayout: 'TwoPageRight',
    pageMode: 'UseOutlines',
    direction: 'L2R',
    duplex: 'DuplexFlipLongEdge',
    displayDocTitle: true,
    fitWindow: true,
    centerWindow: false,
    hideToolbar: false,
    hideMenubar: true,
  });

  const inspected = await inspectPdfViewerPreferences(bytes);
  assert.equal(inspected.pageLayout, 'TwoPageRight');
  assert.equal(inspected.pageMode, 'UseOutlines');
  assert.equal(inspected.duplex, 'DuplexFlipLongEdge');
  assert.equal(inspected.displayDocTitle, true);
  assert.equal(inspected.fitWindow, true);
  assert.equal(inspected.hideMenubar, true);
});

test('V52-03: Multi-PDF Batch Watermark & Bates ZIP Stamper packs stamped PDFs + SHA-256 manifest', async () => {
  const a = await createSamplePdf('brief', 2);
  const b = await createSamplePdf('appendix', 3);

  const res = await batchStampPdfsToZip(
    [
      { name: 'Contract-A.pdf', bytes: a },
      { name: 'Receipt-B.pdf', bytes: b },
    ],
    {
      watermarkText: 'CONFIDENTIAL',
      watermarkOpacity: 0.2,
      enableBates: true,
      batesPrefix: 'EXH-',
      batesStart: 10,
      batesDigits: 4,
    }
  );

  assert.equal(res.totalPages, 5);
  assert.equal(res.entries.length, 2);
  assert.equal(res.entries[0].batesRange, 'EXH-0010 -> EXH-0011');
  assert.equal(res.entries[1].batesRange, 'EXH-0012 -> EXH-0014');

  const unzipped = unzipSync(res.zipBytes);
  assert.ok(unzipped['batch-stamp-manifest.json']);
  assert.equal(Object.keys(unzipped).length, 3);
});

test('V52-04: Running Header, Footer & Margin Artifact Stripper trims CropBox and whiteouts cleanly', async () => {
  const sample = await createSamplePdf('brief', 3);

  const cropped = await stripHeaderFooterMargins(sample, {
    topPt: 40,
    bottomPt: 36,
    leftPt: 18,
    rightPt: 18,
    mode: 'cropbox-trim',
    skipFirstPage: true,
  });
  assert.equal(cropped.pagesProcessed, 2);

  const doc = await PDFDocument.load(cropped.bytes);
  const p0 = doc.getPage(0).getCropBox();
  const p1 = doc.getPage(1).getCropBox();
  assert.ok(p1.height < p0.height, 'Expected Page 2 CropBox height to be trimmed relative to skipped Page 1');

  const masked = await stripHeaderFooterMargins(sample, {
    topPt: 32,
    bottomPt: 32,
    leftPt: 0,
    rightPt: 0,
    mode: 'whiteout-mask',
  });
  assert.equal(masked.pagesProcessed, 3);
});

test('V52-05: Vector Stationery Generator builds Dot-Grid, Isometric, Music Staff & Cornell PDFs', async () => {
  const templates = ['dot-grid', 'graph-mm', 'isometric', 'music-staff', 'cornell-notes', 'lined-ruled'] as const;
  for (const template of templates) {
    const out = await generateVectorStationeryPdf({
      template,
      pageSize: 'A4',
      pageCount: 2,
      spacingMm: 5,
      titleHeader: `PocketPDF ${template}`,
    });
    assert.equal(out.pageCount, 2);
    assert.ok(out.bytes.byteLength > 500);
    const loaded = await PDFDocument.load(out.bytes);
    assert.equal(loaded.getPageCount(), 2);
  }
});

test('V52-06: Smart PDF Plain-Text Reflower de-hyphenates words and strips repeated running headers', () => {
  const pages = [
    'POCKETPDF CONFIDENTIAL HEADER\nThis is a multi-line para-\ngraph that wraps cleanly.\nPage Footer',
    'POCKETPDF CONFIDENTIAL HEADER\nAnother sentence with docu-\nmentation reflowed smoothly.\nPage Footer',
    'POCKETPDF CONFIDENTIAL HEADER\nFinal section text.\nPage Footer',
  ];
  const res = cleanAndReflowExtractedPdfText(pages, {
    dehyphenate: true,
    stripRepeatedHeaders: true,
    reflowParagraphs: true,
  });

  assert.equal(res.dehyphenatedCount, 2);
  assert.ok(res.cleanedText.includes('paragraph'));
  assert.ok(res.cleanedText.includes('documentation'));
  assert.ok(res.removedRepeatedHeaders >= 6);
  assert.ok(!res.cleanedText.includes('POCKETPDF CONFIDENTIAL HEADER'));
});

test('V52-07: Keyword & Pattern Audit Builder matches terms, counts hits & emits CSV log', () => {
  const report = auditKeywordsAcrossPages(
    [
      { pageNumber: 1, text: 'Indemnity clause applies under confidential NDA terms.' },
      { pageNumber: 2, text: 'Confidential schedule with GSTIN 27AAACP1234F1Z5 and indemnity cap.' },
    ],
    ['confidential', 'indemnity'],
    { useRegex: false, caseSensitive: false }
  );

  assert.equal(report.totalMatches, 4);
  assert.equal(report.countsByKeyword.confidential, 2);
  assert.equal(report.countsByKeyword.indemnity, 2);
  assert.ok(report.csv.startsWith('Keyword,Page,ContextSnippet'));
  assert.ok(report.csv.includes('27AAACP1234F1Z5'));
});

test('V52-08: Color Space, Transparency & Vector/Raster Auditor detects RGB, Image XObjects & transparency', async () => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([400, 400]);
  const png = await doc.embedPng(TINY_PNG_BYTES);
  page.drawImage(png, { x: 20, y: 20, width: 100, height: 100 });
  page.drawRectangle({ x: 10, y: 10, width: 80, height: 40, color: rgb(0.1, 0.4, 0.8), opacity: 0.45 });
  const bytes = await doc.save();

  const audit = await auditPdfColorSpacesAndTransparency(bytes);
  assert.equal(audit.pageCount, 1);
  assert.equal(audit.hasRgb, true);
  assert.equal(audit.hasTransparencyExtGState, true);
  assert.equal(audit.imageXObjectCount, 1);
  assert.ok(audit.printVerdict.includes('RGB'));
});

test('V52-09: Embedded Image Pixel & Print DPI Auditor inspects dimensions, filter & quality flag', async () => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  const png = await doc.embedPng(TINY_PNG_BYTES);
  page.drawImage(png, { x: 40, y: 40, width: 200, height: 200 });
  const bytes = await doc.save();

  const audit = await auditEmbeddedImageResolutions(bytes);
  assert.equal(audit.totalImages, 1);
  assert.equal(audit.images[0].widthPx, 1);
  assert.equal(audit.images[0].heightPx, 1);
  assert.equal(audit.images[0].printQualityFlag, 'Low-Res (<150 DPI)');
  assert.ok(audit.totalImageBytes > 0);
});

test('V52-10: Interactive Checklist & Sign-Off AcroForm Builder creates clickable checkboxes & fields', async () => {
  const res = await buildInteractiveChecklistAcroFormPdf({
    title: 'Pre-Release Security Checklist',
    items: ['Verify zero cloud calls', 'Confirm SHA-256 receipts', 'Check mobile viewport'],
    mode: 'yes-no-na',
    includeSignOffBlock: true,
  });

  // 3 items * 3 checkboxes + 3 signoff text fields = 12 fields
  assert.equal(res.fieldCount, 12);
  assert.equal(res.pageCount, 1);
  const loaded = await PDFDocument.load(res.bytes);
  assert.equal(loaded.getForm().getFields().length, 12);
});

test('V52-11: Auto-Heading Detector & ISO /Outlines Bookmark Writer detects headings and embeds /Outlines', async () => {
  const candidates = detectHeadingsFromSpatialLines(
    [
      {
        pageNumber: 1,
        lines: [
          { text: '1. Executive Overview', fontSize: 18 },
          { text: 'Regular body text line here.', fontSize: 10.5 },
        ],
      },
      {
        pageNumber: 2,
        lines: [
          { text: '2. Architecture & Privacy Proof', fontSize: 15.5 },
          { text: 'More body copy.', fontSize: 10.5 },
        ],
      },
    ],
    13.5
  );
  assert.equal(candidates.length, 2);

  const sample = await createSamplePdf('brief', 2);
  const written = await writeAutoDetectedBookmarksToPdf(sample, candidates);
  assert.equal(written.bookmarkCount, 2);

  const bookmarks = await inspectPdfBookmarks(written.bytes);
  assert.equal(bookmarks.length, 2);
  assert.equal(bookmarks[0].title, '1. Executive Overview');
  assert.equal(bookmarks[1].pageNumber, 2);
});

test('V52-12: iCal Event, Asset Tag & Quick-Action QR Label Sheet formats payload & builds 2x4 sheet', async () => {
  const ical = formatUtilityQrPayload({
    kind: 'ical-event',
    eventTitle: 'PocketPDF Launch',
    eventDateYmd: '2026-12-20',
    eventLocation: 'Pune Studio',
  });
  assert.ok(ical.payload.includes('BEGIN:VCALENDAR'));
  assert.ok(ical.payload.includes('SUMMARY:PocketPDF Launch'));

  const asset = formatUtilityQrPayload({
    kind: 'asset-tag',
    assetCode: 'AST-9001',
    assetOwner: 'QA Lab',
    assetLocation: 'Rack B2',
  });
  assert.ok(asset.payload.includes('AST-9001'));

  const sheet = await generateUtilityQrCardOrSheetPdf({
    kind: 'asset-tag',
    headline: asset.headline,
    subtitle: asset.subtitle,
    payload: asset.payload,
    repeatGrid: '2x4-labels',
  });
  assert.equal(sheet.cardCount, 8);
  assert.ok(sheet.qrVersion >= 1);
  const loaded = await PDFDocument.load(sheet.bytes);
  assert.equal(loaded.getPageCount(), 1);
});

test('V52-13: PDF Internal Object Graph & Stream Size TreeMap categorizes objects & stream bytes', async () => {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const page = doc.addPage([595, 842]);
  page.drawText('TreeMap Profiler Payload', { x: 40, y: 760, size: 16, font });
  const png = await doc.embedPng(TINY_PNG_BYTES);
  page.drawImage(png, { x: 40, y: 600, width: 64, height: 64 });
  const bytes = await doc.save();

  const report = await analyzePdfObjectSizeTreeMap(bytes);
  assert.equal(report.fileBytes, bytes.byteLength);
  assert.ok(report.totalObjects >= 5);
  assert.equal(report.buckets.length, 6);
  const imgBucket = report.buckets.find((b) => b.category === 'Images');
  assert.ok(imgBucket && imgBucket.objectCount >= 1);
});

test('V52-14: Duplex Study Flashcards Builder parses Q::A pairs & verifies 142-Tool v5.2 Milestone', async () => {
  const raw = `
    # Study Set
    ISO 32000 :: International standard defining the PDF document format.
    AES-256-GCM | Authenticated symmetric encryption used in PocketPDF Vault.
    SHA-256 :: 256-bit cryptographic digest proving zero-tamper output integrity.
  `;
  const pairs = parseFlashcardPairs(raw);
  assert.equal(pairs.length, 3);

  const pdf = await generateDuplexFlashcardsPdf(pairs, {
    deckTitle: 'PDF Engineering Deck',
    mirrorBackForDuplex: true,
  });
  assert.equal(pdf.cardCount, 3);
  assert.equal(pdf.pageCount, 2); // 1 Front sheet + 1 Mirrored Back sheet

  const loaded = await PDFDocument.load(pdf.bytes);
  assert.equal(loaded.getPageCount(), 2);

  // Verify Part 7 (v5.2.0) Milestone Integrity: >= 142 Studio Tools / >= 148 Live Features / 35 Domains
  assert.equal(V52_TOOL_IDS.length, 14);
  assert.ok(TOOLS.length >= 142);
  assert.equal(FEATURE_CATEGORIES.length, 35);
  const liveFeatures = FEATURE_REGISTRY.filter(isFeatureRunnable);
  assert.ok(liveFeatures.length >= 148);
});
