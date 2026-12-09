import assert from 'node:assert/strict';
import test from 'node:test';
import { PDFDocument } from 'pdf-lib';
import { TOOLS, V50_TOOL_IDS } from '../components/toolRegistry';
import {
  FEATURE_CATEGORIES,
  FEATURE_REGISTRY,
  isFeatureRunnable,
} from '../core/featureRegistry';
import {
  analyzePdfPageBloat,
  applyDarkModeInvertToRgba,
  applyOrderedBayerDitherRgba,
  applyPageBorderFrameToPdf,
  buildPhotoContactSheetPdf,
  buildStandaloneHtmlFromPages,
  convertHtmlSnippetToPdf,
  createCompactHandoutGridPdf,
  createSamplePdf,
  duplicateOrInsertDividerPages,
  estimateSkewAngleDegFromRgba,
  parseHtmlSnippetToBlocks,
  shrinkPagesForSafePrintMargin,
  stampImageOverlayOnPdf,
  stampVectorShapeCalloutOnPdf,
  stitchPagesIntoFacingSpreads,
} from '../core/pdfEngine';

// Valid minimal 1x1 cyan PNG (68 bytes) for offline unit testing without DOM Canvas
const TINY_PNG_BYTES = Uint8Array.from(
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    'base64'
  )
);

test('V50-01: Vector Shapes, Arrows & Callout Annotator stamps valid PDF geometry', async () => {
  const sample = await createSamplePdf('brief', 2);
  const beforeBloat = await analyzePdfPageBloat(sample);
  const calloutRes = await stampVectorShapeCalloutOnPdf(sample, {
    shape: 'callout',
    pageNumber: 1,
    x: 80,
    y: 480,
    width: 200,
    height: 70,
    strokeHex: '#00B8D4',
    fillHex: '#00B8D4',
    label: 'Verify Clause 4.2 before signing',
  });
  assert.equal(calloutRes.pageApplied, 1);
  assert.equal(calloutRes.shape, 'callout');

  const arrowRes = await stampVectorShapeCalloutOnPdf(calloutRes.bytes, {
    shape: 'arrow',
    pageNumber: 2,
    x: 100,
    y: 300,
    width: 140,
    height: 60,
    strokeHex: '#F43F5E',
    label: 'Sign Here',
  });
  assert.equal(arrowRes.pageApplied, 2);
  const outDoc = await PDFDocument.load(arrowRes.bytes);
  assert.equal(outDoc.getPageCount(), 2);
  const afterBloat = await analyzePdfPageBloat(arrowRes.bytes);
  assert.ok(afterBloat.pages[0].contentBytes > beforeBloat.pages[0].contentBytes);
  assert.ok(afterBloat.pages[1].contentBytes > beforeBloat.pages[1].contentBytes);
});

test('V50-02: Image / Logo Overlay Stamper embeds PNG onto selected pages', async () => {
  const sample = await createSamplePdf('brief', 3);
  const resAll = await stampImageOverlayOnPdf(sample, TINY_PNG_BYTES, 'image/png', {
    x: 420,
    y: 740,
    widthPt: 96,
    opacity: 0.9,
    scope: 'all',
  });
  assert.equal(resAll.pagesStamped, 3);
  const outDoc = await PDFDocument.load(resAll.bytes);
  assert.equal(outDoc.getPageCount(), 3);

  const resFirst = await stampImageOverlayOnPdf(sample, TINY_PNG_BYTES, 'image/png', {
    x: 40,
    y: 40,
    widthPt: 80,
    scope: 'first',
  });
  assert.equal(resFirst.pagesStamped, 1);
});

test('V50-03: OLED Dark-Mode Inverter maps white paper to dark bg and black ink to bright text', () => {
  // Pixel 0: pure white paper (255,255,255); Pixel 1: pure black text (0,0,0); Pixel 2: vivid cyan accent
  const rgba = new Uint8ClampedArray([
    255, 255, 255, 255,
    0, 0, 0, 255,
    0, 200, 255, 255,
  ]);
  applyDarkModeInvertToRgba(rgba, 'pure-black');
  assert.equal(rgba[0], 0);
  assert.equal(rgba[1], 0);
  assert.equal(rgba[2], 0);
  assert.ok(rgba[4] >= 220 && rgba[5] >= 220 && rgba[6] >= 220);
  // Colored accent retains blue/green dominance over red
  assert.ok(rgba[10] > rgba[8]);
});

test('V50-04: Page Border & Decorative Frame Builder applies certificate and legal-rule frames', async () => {
  const sample = await createSamplePdf('brief', 2);
  const beforeBloat = await analyzePdfPageBloat(sample);
  const certRes = await applyPageBorderFrameToPdf(sample, {
    style: 'certificate',
    marginPt: 24,
    colorHex: '#0F172A',
    lineWidth: 2,
  });
  assert.equal(certRes.pageCount, 2);
  const certBloat = await analyzePdfPageBloat(certRes.bytes);
  assert.ok(certBloat.pages[0].contentBytes > beforeBloat.pages[0].contentBytes);

  const legalRes = await applyPageBorderFrameToPdf(sample, {
    style: 'legal-rule',
    marginPt: 20,
    colorHex: '#334155',
  });
  assert.equal(legalRes.pageCount, 2);
  const legalBloat = await analyzePdfPageBloat(legalRes.bytes);
  assert.ok(legalBloat.pages[0].contentBytes > beforeBloat.pages[0].contentBytes);
});

test('V50-05: Page Duplicator & Section Divider Inserter clones pages and inserts dividers', async () => {
  const sample = await createSamplePdf('brief', 2);
  const dupRes = await duplicateOrInsertDividerPages(sample, {
    mode: 'duplicate',
    targetPage: 1,
    repeatCount: 3,
  });
  assert.equal(dupRes.beforePages, 2);
  assert.equal(dupRes.afterPages, 4);

  const divRes = await duplicateOrInsertDividerPages(sample, {
    mode: 'insert-divider',
    insertBeforePage: 2,
    dividerTitle: 'SECTION II — FINANCIAL EXHIBITS',
    dividerSubtitle: 'Confidential Offline Audit Packet',
  });
  assert.equal(divRes.beforePages, 2);
  assert.equal(divRes.afterPages, 3);
  const loaded = await PDFDocument.load(divRes.bytes);
  assert.equal(loaded.getPageCount(), 3);
});

test('V50-06: Scale-to-Fit Printable Margin Shrinker preserves page dimensions and computes scale', async () => {
  const sample = await createSamplePdf('brief', 2);
  const srcDoc = await PDFDocument.load(sample);
  const origSize = srcDoc.getPage(0).getSize();

  const shrunk = await shrinkPagesForSafePrintMargin(sample, {
    marginPercent: 10,
    drawCutGuide: true,
  });
  assert.equal(shrunk.pageCount, 2);
  assert.equal(shrunk.scaleFactor, 0.8);

  const outDoc = await PDFDocument.load(shrunk.bytes);
  assert.equal(outDoc.getPageCount(), 2);
  const newSize = outDoc.getPage(0).getSize();
  assert.ok(Math.abs(newSize.width - origSize.width) < 0.5);
  assert.ok(Math.abs(newSize.height - origSize.height) < 0.5);
});

test('V50-07: 6-Up / 9-Up Compact Handout Grid Builder imposes pages onto minimal sheets', async () => {
  const sample = await createSamplePdf('brief', 7);
  const sixUp = await createCompactHandoutGridPdf(sample, {
    grid: '6-up',
    landscape: true,
    drawBorders: true,
    showPageLabels: true,
  });
  assert.equal(sixUp.inputPages, 7);
  assert.equal(sixUp.outputSheets, 2);

  const nineUp = await createCompactHandoutGridPdf(sample, {
    grid: '9-up',
    landscape: false,
  });
  assert.equal(nineUp.outputSheets, 1);
  const loaded = await PDFDocument.load(nineUp.bytes);
  assert.equal(loaded.getPageCount(), 1);
});

test('V50-08: Facing Two-Page Spread Stitcher pairs pages with optional solo cover', async () => {
  const sample = await createSamplePdf('brief', 5);
  const withCover = await stitchPagesIntoFacingSpreads(sample, {
    keepCoverSingle: true,
    gutterPt: 8,
    drawCenterFold: true,
  });
  // Page 1 solo, (2+3), (4+5) => 3 output sheets
  assert.equal(withCover.inputPages, 5);
  assert.equal(withCover.spreadCount, 3);
  const loaded = await PDFDocument.load(withCover.bytes);
  const coverW = loaded.getPage(0).getWidth();
  const spreadW = loaded.getPage(1).getWidth();
  assert.ok(spreadW > coverW * 1.9);
});

test('V50-09: HTML Snippet Parser & Styled Vector PDF Converter strips scripts and paginates', async () => {
  const html = `
    <script>alert('xss')</script>
    <h1>PocketPDF Quarterly Audit</h1>
    <p>Deterministic offline rendering with &amp; entity decoding.</p>
    <ul><li>Zero cloud uploads</li><li>AES-256 local encryption</li></ul>
    <blockquote>Privacy is a structural guarantee.</blockquote>
    <pre>sha256: e3b0c44298fc1c149afbf4c8996fb924</pre>
    <hr />
  `;
  const blocks = parseHtmlSnippetToBlocks(html);
  assert.ok(blocks.length >= 6);
  assert.ok(!blocks.some((b) => b.text.includes('alert')));
  assert.equal(blocks[0].kind, 'h1');

  const pdfRes = await convertHtmlSnippetToPdf(html, { title: 'Audit Brief' });
  assert.ok(pdfRes.pageCount >= 1);
  assert.equal(pdfRes.blockCount, blocks.length);
  const loaded = await PDFDocument.load(pdfRes.bytes);
  assert.equal(loaded.getTitle(), 'Audit Brief');
});

test('V50-10: PDF -> Standalone HTML Webpage Exporter escapes HTML and emits valid doc', () => {
  const html = buildStandaloneHtmlFromPages(
    'Q4 <Confidential> Report',
    [
      {
        pageNumber: 1,
        lines: [
          { text: 'Executive Overview', fontSize: 18 },
          { text: 'Revenue > $1M & costs < $400K', fontSize: 11 },
        ],
      },
      {
        pageNumber: 2,
        lines: [{ text: 'Appendix A', fontSize: 14 }],
      },
    ],
    { theme: 'obsidian' }
  );
  assert.ok(html.startsWith('<!doctype html>'));
  assert.ok(html.includes('Q4 &lt;Confidential&gt; Report'));
  assert.ok(html.includes('<h2>Executive Overview</h2>'));
  assert.ok(html.includes('Revenue &gt; $1M &amp; costs &lt; $400K'));
  assert.ok(html.includes('href="#page-2"'));
});

test('V50-11: Multi-Photo Contact Sheet Grid PDF paginates images into structured cells', async () => {
  const photos = Array.from({ length: 5 }, (_, idx) => ({
    name: `photo-0${idx + 1}.png`,
    bytes: TINY_PNG_BYTES,
    mimeType: 'image/png' as const,
  }));
  const res = await buildPhotoContactSheetPdf(photos, {
    cols: 2,
    rows: 2,
    title: 'Field Inspection Album',
    showFilenames: true,
  });
  assert.equal(res.photoCount, 5);
  assert.equal(res.pageCount, 2); // 4 per page + 1 on page 2
  const loaded = await PDFDocument.load(res.bytes);
  assert.equal(loaded.getPageCount(), 2);
});

test('V50-12: Page-by-Page Size & Content Stream Bloat Analyzer profiles pages and images', async () => {
  const sample = await createSamplePdf('brief', 2);
  // Stamp an image only on page 1 so page 1 has higher imageXObjectBytes
  const stamped = await stampImageOverlayOnPdf(sample, TINY_PNG_BYTES, 'image/png', {
    x: 40,
    y: 40,
    widthPt: 100,
    scope: 'first',
  });
  const report = await analyzePdfPageBloat(stamped.bytes);
  assert.equal(report.totalPages, 2);
  assert.equal(report.pages.length, 2);
  assert.equal(report.pages[0].imageCount, 1);
  assert.equal(report.pages[1].imageCount, 0);
  assert.ok(report.pages[0].contentBytes > 0);
  assert.ok(report.recommendation.length > 10);
});

test('V50-13: Ordered 4x4 Bayer Dithering outputs strictly pure 1-bit monochrome pixels', () => {
  const w = 16;
  const h = 16;
  const rgba = new Uint8ClampedArray(w * h * 4);
  // Mid-gray gradient (128)
  for (let i = 0; i < rgba.length; i += 4) {
    rgba[i] = 128;
    rgba[i + 1] = 128;
    rgba[i + 2] = 128;
    rgba[i + 3] = 255;
  }
  const res = applyOrderedBayerDitherRgba(rgba, w, h, { contrastBoost: 1.0 });
  assert.ok(res.blackPixelPercent > 35 && res.blackPixelPercent < 65);
  for (let i = 0; i < rgba.length; i += 4) {
    assert.ok(rgba[i] === 0 || rgba[i] === 255);
    assert.equal(rgba[i], rgba[i + 1]);
    assert.equal(rgba[i + 1], rgba[i + 2]);
  }
});

test('V50-14: Auto-Deskew Angle Detector estimates synthetic tilt & verifies 114-Tool v5.0 Milestone', () => {
  // Synthesize horizontal dark text stripes rotated by +3.5 degrees on white canvas
  const w = 240;
  const h = 240;
  const rgba = new Uint8ClampedArray(w * h * 4).fill(255);
  const tiltRad = (3.5 * Math.PI) / 180;
  const cx = w / 2;
  const cy = h / 2;

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const dx = x - cx;
      const dy = y - cy;
      // Rotate back to check if pixel lies on a horizontal text stripe every 24px
      const unrotY = -dx * Math.sin(tiltRad) + dy * Math.cos(tiltRad);
      const band = ((Math.round(unrotY + cy) % 24) + 24) % 24;
      if (band < 3 && Math.abs(dx) < 90 && Math.abs(dy) < 90) {
        const i = (y * w + x) * 4;
        rgba[i] = 15;
        rgba[i + 1] = 15;
        rgba[i + 2] = 15;
      }
    }
  }

  const detectedDeg = estimateSkewAngleDegFromRgba(rgba, w, h);
  // Projection sweep detects the corrective angle magnitude near 3.5°
  assert.ok(
    Math.abs(Math.abs(detectedDeg) - 3.5) <= 1.0,
    `Expected skew magnitude near 3.5 deg, got ${detectedDeg}`
  );

  // Verify Part 5 (v5.0.0) Milestone Integrity: >=114 Studio Tools / >=120 Live Features / 35 Domains
  assert.equal(V50_TOOL_IDS.length, 14);
  assert.ok(TOOLS.length >= 114, `Expected >= 114 Studio tools, got ${TOOLS.length}`);
  assert.equal(FEATURE_CATEGORIES.length, 35);
  const liveFeatures = FEATURE_REGISTRY.filter(isFeatureRunnable);
  assert.ok(liveFeatures.length >= 120, `Expected >= 120 live features, got ${liveFeatures.length}`);
});
