import assert from 'node:assert/strict';
import test from 'node:test';
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRef, PDFString } from 'pdf-lib';
import { unzipSync } from 'fflate';
import {
  buildAcademicCoverAndBibPdf,
  buildQrBadgePayload,
  computeEan13CheckDigit,
  convertPdfToArchivalPdfA2b,
  createDemoLayeredPdf,
  createSamplePdf,
  embedClickableUriLinksOnPdf,
  encodeLinearBarcode,
  extractSmartFilenameTokens,
  extractUrlsAndEmailsFromText,
  generateCertificatePdf,
  generateGstInvoicePdf,
  generatePrintableQrBadgePdf,
  generateRentReceiptPdf,
  inspectPdf,
  inspectPdfLayers,
  packSmartRenamedBatchZip,
  scrubStandardWatermarksFromPdf,
  stampBarcodeOnPdf,
  updateOrFlattenPdfLayers,
  warpPerspectiveRgba,
} from '../core/pdfEngine';
import { FEATURE_REGISTRY, isFeatureRunnable } from '../core/featureRegistry';
import { queryFeatures } from '../core/featureDiscovery';

test('V41-01. Code-128B & EAN-13 linear barcode encoding + PDF stamping', async () => {
  const check = computeEan13CheckDigit('890123456789');
  assert.ok(check >= 0 && check <= 9);

  const ean = encodeLinearBarcode('890123456789', 'ean13');
  assert.equal(ean.humanText, `890123456789${check}`);
  assert.equal(ean.modules.length, 95);

  const c128 = encodeLinearBarcode('PKT-2026-84920', 'code128');
  assert.equal(c128.symbology, 'code128');
  assert.ok(c128.modules.length > 100);

  // Standalone 4x2 shipping label
  const standalone = await stampBarcodeOnPdf(null, {
    value: 'PKT-2026-84920',
    symbology: 'code128',
    label: 'DISPATCH',
  });
  const info1 = await inspectPdf(standalone.bytes);
  assert.equal(info1.pageCount, 1);
  assert.equal(standalone.stampedPages, 1);

  // Stamped on all pages of existing PDF
  const sample = await createSamplePdf('brief', 2);
  const stamped = await stampBarcodeOnPdf(sample, {
    value: '890123456789',
    symbology: 'ean13',
    placement: 'bottom-right',
    pageScope: 'all',
  });
  const info2 = await inspectPdf(stamped.bytes);
  assert.equal(info2.pageCount, 2);
  assert.equal(stamped.stampedPages, 2);
});

test('V41-02. Printable UPI / Wi-Fi / vCard QR Badge Maker generates vector A5 PDFs', async () => {
  const upiSpec = buildQrBadgePayload({
    kind: 'upi',
    upiId: 'studio@okaxis',
    payeeName: 'PocketPDF Studio',
    amountInr: '499',
  });
  assert.ok(upiSpec.payload.startsWith('upi://pay?'));
  assert.ok(upiSpec.payload.includes('am=499.00'));

  const wifiSpec = buildQrBadgePayload({
    kind: 'wifi',
    wifiSsid: 'VaultGuest',
    wifiPassword: 'Secret',
    wifiSecurity: 'WPA',
  });
  assert.equal(wifiSpec.payload, 'WIFI:T:WPA;S:VaultGuest;P:Secret;;');

  const vcardSpec = buildQrBadgePayload({
    kind: 'vcard',
    contactName: 'Aarav',
    contactPhone: '+919876543210',
    contactEmail: 'a@b.co',
  });
  assert.ok(vcardSpec.payload.includes('BEGIN:VCARD') && vcardSpec.payload.includes('END:VCARD'));

  const upiPdf = await generatePrintableQrBadgePdf({
    kind: 'upi',
    upiId: 'studio@okaxis',
    payeeName: 'PocketPDF Studio',
  });
  const info = await inspectPdf(upiPdf.bytes);
  assert.equal(info.pageCount, 1);
  assert.ok(upiPdf.qrVersion >= 1 && upiPdf.qrVersion <= 6);
});

test('V41-03. Structured GST Tax Invoice computes CGST/SGST/IGST & builds valid A4 PDF', async () => {
  const res = await generateGstInvoicePdf({
    invoiceNumber: 'INV-2026-0412',
    invoiceDate: '2026-12-09',
    sellerName: 'Sahyadri Digital Systems',
    sellerGstin: '27AABCS1429B1ZB',
    sellerAddress: 'Pune, MH',
    buyerName: 'Konkan Logistics',
    buyerAddress: 'Ratnagiri, MH',
    items: [
      { description: 'License', qty: 2, unitPrice: 5000, gstRatePercent: 18 },
      { description: 'Audit', qty: 1, unitPrice: 2000, gstRatePercent: 12 },
    ],
  });
  assert.equal(res.subtotal, 12000);
  assert.equal(res.taxTotal, 2040);
  assert.equal(res.grandTotal, 14040);

  const info = await inspectPdf(res.bytes);
  assert.equal(info.pageCount, 1);
  assert.equal(info.metadata.title, 'GST Invoice INV-2026-0412');
});

test('V41-04. HRA Rent Receipt & Landscape Certificate PDF Builders', async () => {
  const rentBytes = await generateRentReceiptPdf({
    receiptNumber: 'HRA-2026-12',
    date: '2026-12-01',
    tenantName: 'Rohan Kulkarni',
    landlordName: 'Suresh Patil',
    landlordPan: 'ABCPP4321K',
    propertyAddress: 'Pune 411005',
    periodLabel: 'December 2026',
    amountInr: 18500,
    paymentMode: 'UPI',
  });
  const rentInfo = await inspectPdf(rentBytes);
  assert.equal(rentInfo.pageCount, 1);

  const certBytes = await generateCertificatePdf({
    title: 'Certificate of Excellence',
    recipientName: 'Priya Joshi',
    reasonLine: 'For privacy-first local PDF engineering.',
    issuerName: 'Dr. Vikram Gokhale',
    issuerTitle: 'Director',
    issueDate: '2026-12-09',
    certificateId: 'CERT-881',
  });
  const certInfo = await inspectPdf(certBytes);
  assert.equal(certInfo.pageCount, 1);
  assert.ok(certInfo.pageDimensions[0].width > certInfo.pageDimensions[0].height);
});

test('V41-05. Academic Cover Sheet, Abstract & Bibliography wraps existing body PDF', async () => {
  const body = await createSamplePdf('brief', 2);
  const res = await buildAcademicCoverAndBibPdf(body, {
    style: 'IEEE',
    paperTitle: 'Zero-Upload Local PDF Architecture',
    authors: 'P. Supanekar',
    institution: 'Computer Engineering',
    date: '2026',
    abstractText: 'Local deterministic execution without cloud dependencies.',
    keywords: 'PDF, Offline, Cryptography',
    citationsRaw: 'ISO 32000-2:2020\nISO 19005-2:2011',
  });
  assert.equal(res.citationCount, 2);
  assert.equal(res.totalPages, 4); // 1 cover + 2 body + 1 references
  const info = await inspectPdf(res.bytes);
  assert.equal(info.pageCount, 4);
});

test('V41-06. PDF Layers (/OCG) Inspector, visibility updater, and Flattener', async () => {
  const demo = await createDemoLayeredPdf();
  const inspected = await inspectPdfLayers(demo);
  assert.equal(inspected.hasOcProperties, true);
  assert.equal(inspected.layers.length, 3);
  assert.equal(inspected.layers[2].visibleByDefault, false);

  // Toggle layer 3 ON and layer 2 OFF
  const updated = await updateOrFlattenPdfLayers(demo, {
    visibilityMap: {
      [inspected.layers[0].refTag]: true,
      [inspected.layers[1].refTag]: false,
      [inspected.layers[2].refTag]: true,
    },
  });
  const recheck = await inspectPdfLayers(updated.bytes);
  assert.equal(recheck.layers[1].visibleByDefault, false);
  assert.equal(recheck.layers[2].visibleByDefault, true);

  // Flatten all layers
  const flattened = await updateOrFlattenPdfLayers(demo, { flattenAll: true });
  assert.equal(flattened.remainingLayers, 0);
  const afterFlat = await inspectPdfLayers(flattened.bytes);
  assert.equal(afterFlat.hasOcProperties, false);
  assert.equal(afterFlat.layers.length, 0);
});

test('V41-07. 4-Corner Perspective Warp RGBA rectifies corner colors deterministically', () => {
  // 4x4 RGBA image with distinct colors at 4 corners
  const src = new Uint8ClampedArray(4 * 4 * 4);
  const setPx = (x: number, y: number, r: number, g: number, b: number) => {
    const i = (y * 4 + x) * 4;
    src[i] = r;
    src[i + 1] = g;
    src[i + 2] = b;
    src[i + 3] = 255;
  };
  setPx(0, 0, 255, 0, 0); // TL red
  setPx(3, 0, 0, 255, 0); // TR green
  setPx(3, 3, 0, 0, 255); // BR blue
  setPx(0, 3, 255, 255, 0); // BL yellow

  const warped = warpPerspectiveRgba(
    src,
    4,
    4,
    {
      topLeft: { x: 0, y: 0 },
      topRight: { x: 3, y: 0 },
      bottomRight: { x: 3, y: 3 },
      bottomLeft: { x: 0, y: 3 },
    },
    6,
    6
  );
  assert.equal(warped.length, 6 * 6 * 4);
  assert.equal(warped[0], 255); // TL red preserved
  assert.equal(warped[5 * 4 + 1], 255); // TR green preserved
  assert.equal(warped[(5 * 6 + 5) * 4 + 2], 255); // BR blue preserved
});

test('V41-08. ISO PDF/A-2b Archival Converter embeds XMP pdfaid:part=2, OutputIntents & strips /OpenAction', async () => {
  const doc = await PDFDocument.create();
  doc.addPage([595, 842]);
  // Inject a prohibited /OpenAction script trigger to verify sanitization
  doc.catalog.set(
    PDFName.of('OpenAction'),
    doc.context.obj({ S: PDFName.of('JavaScript'), JS: PDFString.of('app.alert(1)') })
  );
  const unsafeBytes = await doc.save();

  const report = await convertPdfToArchivalPdfA2b(unsafeBytes, {
    title: 'Archival Contract 2026',
    author: 'Legal Vault',
    languageTag: 'en-IN',
  });

  assert.equal(report.conformance, 'PDF/A-2b');
  assert.ok(report.strippedThreats.some((s) => s.includes('OpenAction')));
  assert.ok(report.appliedStandards.length >= 3);

  const reloaded = await PDFDocument.load(report.bytes, { updateMetadata: false });
  assert.equal(reloaded.catalog.get(PDFName.of('OpenAction')), undefined);
  assert.ok(reloaded.catalog.get(PDFName.of('Metadata')));
  assert.ok(reloaded.catalog.get(PDFName.of('OutputIntents')));
  assert.ok(reloaded.catalog.get(PDFName.of('MarkInfo')));

  const rawText = new TextDecoder('latin1').decode(report.bytes);
  assert.ok(rawText.includes('<pdfaid:part>2</pdfaid:part>'));
  assert.ok(rawText.includes('<pdfaid:conformance>B</pdfaid:conformance>'));
  assert.ok(rawText.includes('GTS_PDFA1'));
});

test('V41-09. Smart Content Batch Renamer extracts Date/Ref/GSTIN and builds ZIP + CSV + JSON manifest', async () => {
  const tokens = extractSmartFilenameTokens(
    'Tax Invoice INV-2026-771 Date: 2026-11-24 GSTIN: 27AABCS1429B1ZB',
    'scan_1'
  );
  assert.equal(tokens.ref, 'INV-2026-771');
  assert.equal(tokens.date, '2026-11-24');
  assert.equal(tokens.gstin, '27AABCS1429B1ZB');

  const pdfA = await createSamplePdf('brief', 1);
  const pdfB = await createSamplePdf('appendix', 1);
  const packed = await packSmartRenamedBatchZip(
    [
      { originalName: 's1.pdf', bytes: pdfA, extractedText: 'INV-1001 2026-10-01', pageCount: 1 },
      { originalName: 's2.pdf', bytes: pdfB, extractedText: 'INV-1001 2026-10-01', pageCount: 1 },
    ],
    '{ref}_{date}'
  );

  assert.equal(packed.entries.length, 2);
  assert.equal(packed.entries[0].newName, 'INV-1001_2026-10-01.pdf');
  assert.equal(packed.entries[1].newName, 'INV-1001_2026-10-01_2.pdf'); // collision deduped

  const unzipped = unzipSync(packed.zipBytes);
  assert.ok(unzipped['INV-1001_2026-10-01.pdf']);
  assert.ok(unzipped['INV-1001_2026-10-01_2.pdf']);
  assert.ok(unzipped['index.csv']);
  assert.ok(unzipped['rename-manifest.json']);
});

test('V41-10. Standard Watermark & Overlay Scrubber removes /Watermark, /Stamp & named watermark /XObjects', async () => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  const ctx = doc.context;

  const wmAnnot = ctx.register(ctx.obj({ Type: PDFName.of('Annot'), Subtype: PDFName.of('Watermark'), Rect: [0, 0, 100, 100] }));
  const stampAnnot = ctx.register(ctx.obj({ Type: PDFName.of('Annot'), Subtype: PDFName.of('Stamp'), Rect: [10, 10, 80, 40] }));
  const linkAnnot = ctx.register(ctx.obj({ Type: PDFName.of('Annot'), Subtype: PDFName.of('Link'), Rect: [20, 20, 90, 35] }));
  page.node.set(PDFName.of('Annots'), ctx.obj([wmAnnot, stampAnnot, linkAnnot]));

  const xObjDict = ctx.obj({ WatermarkOverlay1: ctx.obj({ Subtype: PDFName.of('Form') }), LogoMain: ctx.obj({ Subtype: PDFName.of('Form') }) });
  page.node.set(PDFName.of('Resources'), ctx.obj({ XObject: xObjDict }));

  const bytes = await doc.save();
  const scrubbed = await scrubStandardWatermarksFromPdf(bytes, {
    removeStampAnnots: true,
    removeNamedWatermarkXObjects: true,
  });

  assert.equal(scrubbed.removedWatermarkAnnots, 1);
  assert.equal(scrubbed.removedStampAnnots, 1);
  assert.equal(scrubbed.removedWatermarkXObjects, 1);
  assert.equal(scrubbed.pagesCleaned, 1);

  const afterDoc = await PDFDocument.load(scrubbed.bytes, { updateMetadata: false });
  const annots = afterDoc.getPage(0).node.lookupMaybe(PDFName.of('Annots'), PDFArray);
  assert.equal(annots?.size(), 1); // Only the Link annotation survived
});

test('V41-11. Auto-Hyperlink Detector extracts URLs & emails and embeds clickable ISO /URI annotations', async () => {
  const found = extractUrlsAndEmailsFromText(
    'Visit https://pocketpdf.local/docs or www.example.org and email security@pocketpdf.org.'
  );
  assert.equal(found.length, 3);
  assert.equal(found[0].uri, 'https://pocketpdf.local/docs');
  assert.equal(found[1].uri, 'https://www.example.org');
  assert.equal(found[2].uri, 'mailto:security@pocketpdf.org');

  const sample = await createSamplePdf('brief', 1);
  const linked = await embedClickableUriLinksOnPdf(sample, [
    { pageNumber: 1, uri: 'https://pocketpdf.local', displayText: 'https://pocketpdf.local', x: 48, y: 500, width: 140, height: 14 },
    { pageNumber: 1, uri: 'mailto:audit@example.com', displayText: 'audit@example.com', x: 48, y: 470, width: 120, height: 14 },
  ]);
  assert.equal(linked.linksAdded, 2);

  const reloaded = await PDFDocument.load(linked.bytes, { updateMetadata: false });
  const annots = reloaded.getPage(0).node.lookupMaybe(PDFName.of('Annots'), PDFArray);
  assert.equal(annots?.size(), 2);
  const firstRef = annots?.get(0);
  const firstDict = firstRef instanceof PDFRef ? reloaded.context.lookupMaybe(firstRef, PDFDict) : undefined;
  assert.equal(firstDict?.get(PDFName.of('Subtype'))?.toString(), '/Link');
});

test('V41-12. Feature Center promotes PDF/A-2b to AVAILABLE & intent search resolves Part 2 tools', () => {
  const pdfa = FEATURE_REGISTRY.find((f) => f.id === 'pdfaArchivalConverter');
  assert.ok(pdfa, 'Expected pdfaArchivalConverter in FEATURE_REGISTRY');
  assert.equal(pdfa.status, 'AVAILABLE');
  assert.equal(isFeatureRunnable(pdfa), true);

  const upiRes = queryFeatures(FEATURE_REGISTRY, { query: 'upi qr' }).slice(0, 3);
  assert.ok(upiRes.some((r) => r.item.id === 'qrBadgeMaker'));

  const gstRes = queryFeatures(FEATURE_REGISTRY, { query: 'gst invoice' }).slice(0, 3);
  assert.ok(gstRes.some((r) => r.item.id === 'officeDocBuilder'));

  const pdfaRes = queryFeatures(FEATURE_REGISTRY, { query: 'pdf/a archive' }).slice(0, 3);
  assert.ok(pdfaRes.some((r) => r.item.id === 'pdfaArchivalConverter'));
});
