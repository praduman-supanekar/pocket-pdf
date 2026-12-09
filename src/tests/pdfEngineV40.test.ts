import assert from 'node:assert/strict';
import test from 'node:test';
import { unzipSync } from 'fflate';
import { PDFArray, PDFDocument, PDFName } from 'pdf-lib';
import {
  addRealPdfAnnotations,
  applyEinkDyslexiaFilterToRgba,
  applyPrepressMarksAndGutter,
  applyWhiteoutAndTextBox,
  auditPdfAccessibility,
  buildOfflineDocxFromPages,
  cloneAcroFormSchemaToPdf,
  createSampleFormPdf,
  createSamplePdf,
  createStepAndRepeatSheet,
  exportAcroFormSchema,
  extractReverseOrOddEvenPages,
  fixPdfAccessibilityMetadata,
  generateTablePdfFromData,
  inspectPdf,
  parseCsvOrJsonTable,
  runAcroFormMailMergeToZip,
  stampVectorSealOnPdf,
} from '../core/pdfEngine';

test('V40-01. extractReverseOrOddEvenPages reverses and extracts odd/even/even-reverse sheets accurately', async () => {
  const demo = await createSamplePdf('brief', 4); // 4 pages
  const rev = await extractReverseOrOddEvenPages(demo, 'reverse');
  assert.equal(rev.outputPageCount, 4);
  assert.deepEqual(rev.selectedPages1Based, [4, 3, 2, 1]);

  const odd = await extractReverseOrOddEvenPages(demo, 'odd');
  assert.deepEqual(odd.selectedPages1Based, [1, 3]);
  assert.equal((await inspectPdf(odd.bytes)).pageCount, 2);

  const evenRev = await extractReverseOrOddEvenPages(demo, 'even-reverse');
  assert.deepEqual(evenRev.selectedPages1Based, [4, 2]);
  assert.equal((await inspectPdf(evenRev.bytes)).pageCount, 2);

  // Single-page PDF rejects even extraction clearly
  const onePageDoc = await PDFDocument.create();
  onePageDoc.addPage([300, 400]);
  const onePageBytes = await onePageDoc.save();
  await assert.rejects(() => extractReverseOrOddEvenPages(onePageBytes, 'even'), /at least 2 pages/i);
});

test('V40-02. stampVectorSealOnPdf stamps preset and custom vector seals across targeted pages', async () => {
  const demo = await createSamplePdf('brief', 4);
  const stamped = await stampVectorSealOnPdf(demo, {
    preset: 'APPROVED',
    subText: 'VERIFIED 2026',
    placement: 'top-right',
    pageRangeExpr: '1, 3',
  });
  assert.equal(stamped.stampedPages, 2);
  assert.equal(stamped.label, 'APPROVED');
  assert.equal((await inspectPdf(stamped.bytes)).pageCount, 4);

  const custom = await stampVectorSealOnPdf(demo, {
    preset: 'CUSTOM',
    customText: 'Paid Offline',
    placement: 'center',
  });
  assert.equal(custom.stampedPages, 4);
  assert.equal(custom.label, 'PAID OFFLINE');
});

test('V40-03. buildOfflineDocxFromPages generates a valid OOXML .docx archive with escaped XML & page breaks', async () => {
  const res = await buildOfflineDocxFromPages(
    [
      {
        pageNumber: 1,
        lines: [
          { text: 'Quarterly Audit & Tax Report', fontSize: 18 },
          { text: 'Total Revenue < Rs. 50,000 > Verified', fontSize: 11 },
        ],
      },
      {
        pageNumber: 2,
        lines: [{ text: 'Appendix Notes', fontSize: 14 }],
      },
    ],
    { title: 'Audit & Report', includePageBreaks: true }
  );

  assert.equal(res.pageCount, 2);
  assert.ok(res.wordCount >= 10);
  const unzipped = unzipSync(res.docxBytes);
  assert.ok(unzipped['[Content_Types].xml']);
  assert.ok(unzipped['_rels/.rels']);
  assert.ok(unzipped['word/document.xml']);
  assert.ok(unzipped['word/styles.xml']);

  const docXml = new TextDecoder().decode(unzipped['word/document.xml']);
  assert.ok(docXml.includes('Quarterly Audit &amp; Tax Report'));
  assert.ok(docXml.includes('&lt; Rs. 50,000 &gt;'));
  assert.ok(docXml.includes('<w:br w:type="page"/>'));
});

test('V40-04. parseCsvOrJsonTable and generateTablePdfFromData parse RFC-4180 CSV & JSON into paginated PDFs', async () => {
  const csv = `Name,City,Amount\n"Kulkarni, Aarav",Pune,12500\nMeera,Mumbai,18900`;
  const parsedCsv = parseCsvOrJsonTable(csv);
  assert.equal(parsedCsv.detectedFormat, 'csv');
  assert.deepEqual(parsedCsv.headers, ['Name', 'City', 'Amount']);
  assert.equal(parsedCsv.rows[0][0], 'Kulkarni, Aarav');

  const pdfCsv = await generateTablePdfFromData(csv, { title: 'Ledger', zebraStripes: true });
  assert.equal(pdfCsv.rowCount, 2);
  assert.equal(pdfCsv.columnCount, 3);
  assert.equal((await inspectPdf(pdfCsv.bytes)).pageCount, 1);

  // Many JSON rows auto-paginate across multiple pages
  const manyRows = Array.from({ length: 65 }, (_, i) => ({
    ID: `ROW-${i + 1}`,
    Item: `Offline Component #${i + 1}`,
    Price: `${(i + 1) * 100}`,
  }));
  const pdfJson = await generateTablePdfFromData(JSON.stringify(manyRows), { preset: 'A5' });
  assert.equal(pdfJson.detectedFormat, 'json');
  assert.ok(pdfJson.pageCount >= 2, 'Expected multi-page pagination for 65 rows on A5');
});

test('V40-05. addRealPdfAnnotations embeds authentic ISO 32000 /Annots (/Highlight, /Underline, /StrikeOut, /Text)', async () => {
  const demo = await createSamplePdf('brief', 4);
  const res = await addRealPdfAnnotations(demo, [
    { subtype: 'Highlight', pageNumber: 1, x: 50, y: 500, width: 200, height: 18, contents: 'Check total' },
    { subtype: 'Underline', pageNumber: 1, x: 50, y: 460, width: 160, height: 14, contents: 'Verify date' },
    { subtype: 'StrikeOut', pageNumber: 2, x: 60, y: 400, width: 140, height: 14, contents: 'Deprecated' },
    { subtype: 'Text', pageNumber: 2, x: 400, y: 700, width: 24, height: 24, contents: 'Sticky comment' },
  ]);

  assert.equal(res.addedCount, 4);
  assert.deepEqual(res.pagesTouched, [1, 2]);

  const reloaded = await PDFDocument.load(res.bytes);
  const p1Annots = reloaded.getPages()[0].node.lookupMaybe(PDFName.of('Annots'), PDFArray);
  const p2Annots = reloaded.getPages()[1].node.lookupMaybe(PDFName.of('Annots'), PDFArray);
  assert.ok(p1Annots && p1Annots.size() >= 2);
  assert.ok(p2Annots && p2Annots.size() >= 2);
});

test('V40-06. applyWhiteoutAndTextBox applies opaque patches and validates bounds cleanly', async () => {
  const demo = await createSamplePdf('brief', 4);
  const res = await applyWhiteoutAndTextBox(demo, [
    {
      pageNumber: 1,
      x: 60,
      y: 480,
      width: 260,
      height: 24,
      fillHex: '#ffffff',
      replacementText: 'Corrected Amount: Rs. 24,000',
      fontSize: 11,
      bold: true,
    },
  ]);
  assert.equal(res.patchesApplied, 1);
  assert.equal((await inspectPdf(res.bytes)).pageCount, 4);

  await assert.rejects(
    () =>
      applyWhiteoutAndTextBox(demo, [
        { pageNumber: 9, x: 10, y: 10, width: 100, height: 20 },
      ]),
    /out of bounds/i
  );
});

test('V40-07. createStepAndRepeatSheet imposes 2x4 (8-up) and 4x5 (20-up) sheets cleanly', async () => {
  const demo = await createSamplePdf('brief', 4);
  const cards = await createStepAndRepeatSheet(demo, {
    sourcePageNumber: 1,
    cols: 2,
    rows: 4,
    targetPreset: 'A4',
    drawCutGuides: true,
  });
  assert.equal(cards.copiesPerSheet, 8);
  assert.equal((await inspectPdf(cards.bytes)).pageCount, 1);

  const labels = await createStepAndRepeatSheet(demo, {
    sourcePageNumber: 1,
    cols: 4,
    rows: 5,
    targetPreset: 'LETTER',
  });
  assert.equal(labels.copiesPerSheet, 20);
  assert.equal(labels.sheetWidthPt, 612);
});

test('V40-08. applyPrepressMarksAndGutter expands pages with bleed, gutter, and TrimBox/BleedBox', async () => {
  const demo = await createSamplePdf('brief', 4);
  const origDim = (await inspectPdf(demo)).pageDimensions[0];
  const res = await applyPrepressMarksAndGutter(demo, {
    bleedPt: 18,
    gutterPt: 24,
    duplexMirror: true,
    drawTrimMarks: true,
    drawRegistrationMarks: true,
  });
  assert.equal(res.pageCount, 4);
  const newDim = (await inspectPdf(res.bytes)).pageDimensions[0];
  assert.ok(newDim.width > origDim.width + 40);
  assert.ok(newDim.height > origDim.height + 30);

  const reloaded = await PDFDocument.load(res.bytes);
  const p0 = reloaded.getPages()[0];
  const trim = p0.getTrimBox();
  assert.ok(Math.abs(trim.width - origDim.width) < 1);
});

test('V40-09. runAcroFormMailMergeToZip batch-fills AcroForm rows into a ZIP with SHA-256 manifest', async () => {
  const formPdf = await createSampleFormPdf();
  const csv = `full_name,organization,reference_id,confirm_local_processing
Aarav Kulkarni,Sahyadri FinTech,REF-01,true
Meera Deshmukh,Deccan Legal,REF-02,false`;

  const res = await runAcroFormMailMergeToZip(formPdf, csv, {
    filenamePrefix: 'cert',
    filenameField: 'full_name',
    flatten: true,
  });
  assert.equal(res.totalGenerated, 2);
  assert.ok(res.matchedColumns.includes('full_name'));
  assert.ok(res.reports.every((r) => r.sha256.length === 64 && r.fieldsFilled === 4));

  const unzipped = unzipSync(res.zipBytes);
  assert.ok(unzipped['mail-merge-manifest.json']);
  assert.ok(unzipped[res.reports[0].filename]);
  assert.ok(unzipped[res.reports[1].filename]);
});

test('V40-10. exportAcroFormSchema and cloneAcroFormSchemaToPdf roundtrip interactive form layouts', async () => {
  const formPdf = await createSampleFormPdf();
  const schema = await exportAcroFormSchema(formPdf);
  assert.equal(schema.schemaVersion, 'pocketpdf.acroform.v1');
  assert.ok(schema.fields.length >= 3, 'Expected sample form fields to export');

  // Clone onto a blank PDF
  const blankDoc = await PDFDocument.create();
  blankDoc.addPage([595.28, 841.89]);
  const blankBytes = await blankDoc.save();

  const cloned = await cloneAcroFormSchemaToPdf(blankBytes, schema);
  assert.equal(cloned.clonedCount, schema.fields.length);
  assert.equal(cloned.skippedCount, 0);

  const reExport = await exportAcroFormSchema(cloned.bytes);
  assert.equal(reExport.fields.length, schema.fields.length);
});

test('V40-11. auditPdfAccessibility and fixPdfAccessibilityMetadata elevate score & write /Lang, /MarkInfo, /Tabs /S', async () => {
  const bareDoc = await PDFDocument.create();
  bareDoc.addPage([595.28, 841.89]);
  const bareBytes = await bareDoc.save();

  const before = await auditPdfAccessibility(bareBytes);
  assert.equal(before.languageTag, null);
  assert.equal(before.displayDocTitle, false);
  assert.equal(before.hasMarkInfo, false);

  const fixed = await fixPdfAccessibilityMetadata(bareBytes, {
    title: 'Accessible Annual Report',
    languageTag: 'mr-IN',
    setDisplayDocTitle: true,
    setMarkInfo: true,
    setPageTabOrder: true,
  });
  assert.ok(fixed.after.score > before.score);
  assert.equal(fixed.after.languageTag, 'mr-IN');
  assert.equal(fixed.after.documentTitle, 'Accessible Annual Report');
  assert.equal(fixed.after.displayDocTitle, true);
  assert.equal(fixed.after.hasMarkInfo, true);
  assert.equal(fixed.after.pagesWithTabOrderS, 1);
});

test('V40-12. applyEinkDyslexiaFilterToRgba transforms pure white and dark ink pixels cleanly across modes', () => {
  // 2 pixels: pure white background (255,255,255,255) and dark gray text (80,80,80,255)
  const creamBuf = new Uint8ClampedArray([255, 255, 255, 255, 80, 80, 80, 255]);
  applyEinkDyslexiaFilterToRgba(creamBuf, 'dyslexia-cream');
  assert.equal(creamBuf[0], 250);
  assert.equal(creamBuf[1], 243);
  assert.equal(creamBuf[2], 224);

  const einkBuf = new Uint8ClampedArray([235, 235, 235, 255, 90, 90, 90, 255]);
  applyEinkDyslexiaFilterToRgba(einkBuf, 'eink-crisp');
  // Light gray snapped to pure white; dark text deepened for E-Ink
  assert.equal(einkBuf[0], 255);
  assert.ok(einkBuf[4] < 60, `Expected darkened text pixel, got ${einkBuf[4]}`);

  const hcBuf = new Uint8ClampedArray([240, 240, 240, 255, 100, 100, 100, 255]);
  applyEinkDyslexiaFilterToRgba(hcBuf, 'high-contrast-dark-ink');
  assert.equal(hcBuf[0], 253);
  assert.ok(hcBuf[4] < 45);
});
