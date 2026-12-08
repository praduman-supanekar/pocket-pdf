import assert from 'node:assert/strict';
import test from 'node:test';
import zlib from 'node:zlib';
import { PDFDocument } from 'pdf-lib';
import {
  addBatesNumbering,
  addHeadersAndFooters,
  addPageNumbers,
  addWatermark,
  createBookletImposition,
  createNUpLayout,
  createSampleFormPdf,
  createSamplePdf,
  cropPages,
  deletePages,
  imagesToPdf,
  inspectAcroFormFields,
  inspectAndFillAcroForm,
  inspectAndScrubMetadata,
  inspectPdf,
  interleavePdfs,
  mergePdfs,
  mergeWithAutoToc,
  optimizePdf,
  parsePageRange,
  reorderPages,
  resizePages,
  rotatePdf,
  splitBookSpreads,
  splitByMaxSize,
  splitPdf,
  stampVisualSignature,
} from '../core/pdfEngine';
import {
  analyzeResumeAtsReadiness,
  computePdfTextDiff,
  computeVerhoeffCheckDigit,
  formatExtractedTextToMarkdown,
  isValidLuhn,
  isValidVerhoeff,
  scanIndianPii,
  verifyPostRedactionClean,
} from '../core/intelligence';
import { runPipeline, type PipelineStep } from '../core/pipeline';
import { computeSha256, createPrivacyReceipt } from '../core/privacyProof';
import { packFilesToZip, unpackZipBuffer } from '../core/zipUtils';

/**
 * Programmatically builds a valid RGBA PNG buffer in memory for testing imagesToPdf.
 */
function createTestPng(width: number, height: number): Uint8Array {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  function crc32(buf: Buffer): number {
    let crc = 0xffffffff;
    for (let i = 0; i < buf.length; i += 1) {
      crc ^= buf[i];
      for (let j = 0; j < 8; j += 1) {
        crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
      }
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function chunk(type: string, data: Buffer): Buffer {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, 'ascii');
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([len, typeBuf, data, crcBuf]);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const rawRows: Buffer[] = [];
  for (let y = 0; y < height; y += 1) {
    const row = Buffer.alloc(1 + width * 4);
    row[0] = 0; // filter none
    for (let x = 0; x < width; x += 1) {
      const idx = 1 + x * 4;
      row[idx] = 6;
      row[idx + 1] = 182;
      row[idx + 2] = 212;
      row[idx + 3] = 255;
    }
    rawRows.push(row);
  }

  const idat = zlib.deflateSync(Buffer.concat(rawRows));
  const full = Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', idat),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  return new Uint8Array(full.buffer, full.byteOffset, full.byteLength);
}

test('1. mergePdfs merges multiple PDFs in exact user-defined order', async () => {
  const pdfA = await createSamplePdf('brief', 3);
  const pdfB = await createSamplePdf('appendix', 2);
  const merged = await mergePdfs([pdfA, pdfB]);
  const info = await inspectPdf(merged);

  assert.equal(info.pageCount, 5);
  assert.ok(merged.byteLength > 0);
});

test('2. splitPdf extracts exact page ranges and validates invalid expressions', async () => {
  const sample = await createSamplePdf('brief', 6);
  assert.deepEqual(parsePageRange('1-2, 4, 6', 6), [0, 1, 3, 5]);

  const extracted = await splitPdf(sample, '1-2, 5');
  const info = await inspectPdf(extracted);
  assert.equal(info.pageCount, 3);

  await assert.rejects(() => splitPdf(sample, '1-99'), /out of bounds/i);
});

test('3. rotatePdf rotates all or selected pages cleanly by 90, 180, or 270 degrees', async () => {
  const sample = await createSamplePdf('brief', 3);
  const rotatedSelected = await rotatePdf(sample, 90, [1]);
  const infoSelected = await inspectPdf(rotatedSelected);

  assert.equal(infoSelected.pageDimensions[0].rotation, 0);
  assert.equal(infoSelected.pageDimensions[1].rotation, 90);
  assert.equal(infoSelected.pageDimensions[2].rotation, 0);

  const rotatedAll = await rotatePdf(rotatedSelected, 180);
  const infoAll = await inspectPdf(rotatedAll);
  assert.equal(infoAll.pageDimensions[0].rotation, 180);
  assert.equal(infoAll.pageDimensions[1].rotation, 270);
});

test('4. deletePages removes specified pages and guards against deleting all pages', async () => {
  const sample = await createSamplePdf('brief', 4);
  const trimmed = await deletePages(sample, [0, 2]);
  const info = await inspectPdf(trimmed);
  assert.equal(info.pageCount, 2);

  await assert.rejects(() => deletePages(sample, [0, 1, 2, 3]), /at least one page/i);
});

test('5. reorderPages reorders pages arbitrarily preserving dimensions', async () => {
  const doc = await PDFDocument.create();
  doc.addPage([300, 400]);
  doc.addPage([500, 600]);
  doc.addPage([700, 800]);
  const raw = await doc.save();

  const reordered = await reorderPages(raw, [2, 0, 1]);
  const info = await inspectPdf(reordered);

  assert.equal(info.pageCount, 3);
  assert.equal(info.pageDimensions[0].width, 700);
  assert.equal(info.pageDimensions[1].width, 300);
  assert.equal(info.pageDimensions[2].width, 500);
});

test('6. addWatermark stamps translucent diagonal text across all pages', async () => {
  const sample = await createSamplePdf('brief', 3);
  const baseline = (await optimizePdf(sample)).bytes;
  const marked = await addWatermark(baseline, {
    text: 'CONFIDENTIAL',
    opacity: 0.2,
    fontSize: 48,
    angle: 45,
  });

  const info = await inspectPdf(marked);
  assert.equal(info.pageCount, 3);
  assert.notEqual(await computeSha256(baseline), await computeSha256(marked));
  assert.ok(marked.byteLength > baseline.byteLength);
  await assert.rejects(() => addWatermark(baseline, { text: '   ' }), /cannot be empty/i);
});

test('7. addPageNumbers stamps formatted page numbers at requested positions', async () => {
  const sample = await createSamplePdf('brief', 4);
  const numbered = await addPageNumbers(sample, {
    position: 'bottom-right',
    format: 'page-of-total',
  });

  const info = await inspectPdf(numbered);
  assert.equal(info.pageCount, 4);
  assert.notEqual(await computeSha256(sample), await computeSha256(numbered));
});

test('8. imagesToPdf converts real PNG images into a cleanly fitted multi-page PDF', async () => {
  const pngA = createTestPng(64, 48); // landscape
  const pngB = createTestPng(48, 80); // portrait

  const pdfBytes = await imagesToPdf([
    { bytes: pngA, mimeType: 'image/png', name: 'landscape.png' },
    { bytes: pngB, mimeType: 'image/png', name: 'portrait.png' },
  ]);

  const info = await inspectPdf(pdfBytes);
  assert.equal(info.pageCount, 2);
  assert.ok(info.pageDimensions[0].width > info.pageDimensions[0].height);
  assert.ok(info.pageDimensions[1].height > info.pageDimensions[1].width);
});

test('9. inspectAndScrubMetadata strips all hidden metadata and optimizePdf repacks object streams', async () => {
  const sample = await createSamplePdf('brief', 4);
  const scrubRes = await inspectAndScrubMetadata(sample);

  assert.equal(scrubRes.before.title, 'Q4 Security Architecture & Privacy Audit');
  assert.ok(scrubRes.before.author?.includes('Praduman'));
  assert.equal(scrubRes.after.title, null);
  assert.equal(scrubRes.after.author, null);
  assert.equal(scrubRes.after.subject, null);
  assert.equal(scrubRes.after.creator, null);
  assert.equal(scrubRes.after.producer, null);
  assert.equal(scrubRes.after.keywords, null);
  assert.ok(scrubRes.strippedFields.length >= 6);

  const optRes = await optimizePdf(sample);
  assert.equal(optRes.beforeBytes, sample.byteLength);
  assert.equal(optRes.afterBytes, optRes.bytes.byteLength);
  assert.ok(optRes.afterBytes < optRes.beforeBytes, 'Object streams should reduce raw uncompressed sample size');
  assert.ok(optRes.savingsPercent > 0);
});

test('10. runPipeline executes multi-step recipes atomically with deterministic SHA-256 privacy proof', async () => {
  const pdfA = await createSamplePdf('brief', 3);
  const pdfB = await createSamplePdf('appendix', 2);

  const steps: PipelineStep[] = [
    { id: 's1', type: 'merge' },
    { id: 's2', type: 'scrubMetadata' },
    { id: 's3', type: 'pageNumbers', options: { position: 'bottom-center', format: 'page-of-total' } },
    { id: 's4', type: 'watermark', options: { text: 'VERIFIED LOCAL', opacity: 0.2, fontSize: 44, angle: 45 } },
    { id: 's5', type: 'optimize' },
  ];

  const result = await runPipeline([pdfA, pdfB], steps, 'End-to-End Privacy Pack');
  const outInfo = await inspectPdf(result.bytes);

  assert.equal(outInfo.pageCount, 5);
  assert.equal(result.stepLogs.length, 5);
  assert.equal(result.receipt.networkCalls, 0);
  assert.equal(result.receipt.inputPageCount, 5);
  assert.equal(result.receipt.outputPageCount, 5);
  assert.match(result.receipt.inputSha256, /^[0-9a-f]{64}$/);
  assert.match(result.receipt.outputSha256, /^[0-9a-f]{64}$/);
  assert.notEqual(result.receipt.inputSha256, result.receipt.outputSha256);

  const directReceipt = await createPrivacyReceipt({
    operation: 'Direct Check',
    inputBuffers: [pdfA, pdfB],
    outputBuffer: result.bytes,
    durationMs: 12.5,
  });
  assert.equal(directReceipt.inputSha256, result.receipt.inputSha256);
  assert.equal(directReceipt.outputSha256, result.receipt.outputSha256);
});

test('11. addHeadersAndFooters and addBatesNumbering stamp headers, footers, and sequential Bates IDs', async () => {
  const sample = await createSamplePdf('brief', 3);
  const baseline = (await optimizePdf(sample)).bytes;

  const withHf = await addHeadersAndFooters(baseline, {
    headerLeft: 'CONFIDENTIAL AUDIT',
    headerRight: 'Page {page} of {total}',
    footerLeft: 'PocketPDF Local',
    footerRight: '{page}/{total}',
    fontSize: 10,
  });
  const hfInfo = await inspectPdf(withHf);
  assert.equal(hfInfo.pageCount, 3);
  assert.notEqual(await computeSha256(baseline), await computeSha256(withHf));
  await assert.rejects(() => addHeadersAndFooters(baseline, {}), /at least one/i);

  const batesed = await addBatesNumbering(withHf, {
    prefix: 'EXH-',
    startNumber: 100,
    digits: 6,
    position: 'bottom-right',
  });
  const batesInfo = await inspectPdf(batesed);
  assert.equal(batesInfo.pageCount, 3);
  assert.notEqual(await computeSha256(withHf), await computeSha256(batesed));
  assert.ok(batesed.byteLength > withHf.byteLength);
});

test('12. resizePages standardizes page sizes and cropPages trims CropBox margins accurately', async () => {
  const sample = await createSamplePdf('brief', 2);

  const letterPdf = await resizePages(sample, 'LETTER');
  const letterInfo = await inspectPdf(letterPdf);
  assert.equal(letterInfo.pageCount, 2);
  assert.equal(letterInfo.pageDimensions[0].width, 612);
  assert.equal(letterInfo.pageDimensions[0].height, 792);

  const a5Pdf = await resizePages(sample, 'A5');
  const a5Info = await inspectPdf(a5Pdf);
  assert.equal(a5Info.pageDimensions[0].width, 420);
  assert.equal(a5Info.pageDimensions[0].height, 595);

  const cropped = await cropPages(letterPdf, { top: 40, right: 30, bottom: 40, left: 30 });
  const croppedDoc = await PDFDocument.load(cropped, { updateMetadata: false });
  const box = croppedDoc.getPage(0).getCropBox();
  assert.equal(Math.round(box.x), 30);
  assert.equal(Math.round(box.y), 40);
  assert.equal(Math.round(box.width), 612 - 60);
  assert.equal(Math.round(box.height), 792 - 80);

  await assert.rejects(
    () => cropPages(letterPdf, { top: 500, right: 0, bottom: 500, left: 0 }),
    /too large/i
  );
});

test('13. createNUpLayout, createBookletImposition, and interleavePdfs arrange pages deterministically', async () => {
  const sample5 = await createSamplePdf('brief', 5);

  const twoUp = await createNUpLayout(sample5, 2);
  const twoUpInfo = await inspectPdf(twoUp);
  assert.equal(twoUpInfo.pageCount, 3); // ceil(5 / 2)
  assert.ok(twoUpInfo.pageDimensions[0].width > twoUpInfo.pageDimensions[0].height);

  const fourUp = await createNUpLayout(sample5, 4);
  const fourUpInfo = await inspectPdf(fourUp);
  assert.equal(fourUpInfo.pageCount, 2); // ceil(5 / 4)
  assert.ok(fourUpInfo.pageDimensions[0].height > fourUpInfo.pageDimensions[0].width);

  const booklet = await createBookletImposition(sample5);
  const bookletInfo = await inspectPdf(booklet);
  // 5 pages padded to 8 -> 4 landscape A4 sheets
  assert.equal(bookletInfo.pageCount, 4);
  assert.ok(bookletInfo.pageDimensions[0].width > bookletInfo.pageDimensions[0].height);

  // Interleave test with distinct page widths to prove exact ordering with reverseBack
  const frontDoc = await PDFDocument.create();
  frontDoc.addPage([300, 500]); // Front 1
  frontDoc.addPage([320, 500]); // Front 2
  const backDoc = await PDFDocument.create();
  backDoc.addPage([420, 500]); // Back 2 (when reversed)
  backDoc.addPage([400, 500]); // Back 1 (when reversed)

  const interleaved = await interleavePdfs(await frontDoc.save(), await backDoc.save(), true);
  const interleavedInfo = await inspectPdf(interleaved);
  assert.equal(interleavedInfo.pageCount, 4);
  assert.deepEqual(
    interleavedInfo.pageDimensions.map((d) => d.width),
    [300, 400, 320, 420]
  );
});

test('14. splitByMaxSize honors byte ceilings and splitBookSpreads slices wide spreads into single pages', async () => {
  const largeSample = await createSamplePdf('brief', 10);
  const maxBytes = 6 * 1024; // 6 KB strict target per chunk
  const chunks = await splitByMaxSize(largeSample, maxBytes);

  assert.ok(chunks.length >= 2, '10-page PDF should split into multiple chunks under 6 KB');
  let totalPagesOut = 0;
  for (const chunk of chunks) {
    assert.ok(
      chunk.byteLength <= maxBytes,
      `Chunk ${chunk.index} (${chunk.byteLength} B) exceeded limit (${maxBytes} B)`
    );
    assert.equal(chunk.exceedsLimit, false);
    const info = await inspectPdf(chunk.bytes);
    assert.equal(info.pageCount, chunk.pageCount);
    totalPagesOut += info.pageCount;
  }
  assert.equal(totalPagesOut, 10);

  // Create a 2-page wide dual-page spread document (1200x800)
  const spreadDoc = await PDFDocument.create();
  const p1 = spreadDoc.addPage([1200, 800]);
  p1.drawText('LEFT HALF PAGE 1', { x: 80, y: 400, size: 18 });
  p1.drawText('RIGHT HALF PAGE 2', { x: 700, y: 400, size: 18 });
  const p2 = spreadDoc.addPage([1200, 800]);
  p2.drawText('LEFT HALF PAGE 3', { x: 80, y: 400, size: 18 });
  p2.drawText('RIGHT HALF PAGE 4', { x: 700, y: 400, size: 18 });
  const spreadBytes = await spreadDoc.save();

  const splitSingle = await splitBookSpreads(spreadBytes);
  const singleInfo = await inspectPdf(splitSingle);
  assert.equal(singleInfo.pageCount, 4);
  for (const dim of singleInfo.pageDimensions) {
    assert.equal(dim.width, 600);
    assert.equal(dim.height, 800);
  }
});

test('15. stampVisualSignature embeds PNG signatures and inspectAndFillAcroForm fills and flattens forms', async () => {
  const sample = await createSamplePdf('brief', 2);
  const sigPng = createTestPng(180, 60);

  const signed = await stampVisualSignature(sample, {
    signaturePngBytes: sigPng,
    pageIndex: 1,
    x: 360,
    y: 72,
    width: 160,
    height: 54,
  });
  const signedInfo = await inspectPdf(signed);
  assert.equal(signedInfo.pageCount, 2);
  assert.notEqual(await computeSha256(sample), await computeSha256(signed));

  // Real AcroForm inspection, filling, and permanent flattening
  const demoForm = await createSampleFormPdf();
  const fieldsBefore = await inspectAcroFormFields(demoForm);
  assert.ok(fieldsBefore.length >= 4);

  const filledUnflattened = await inspectAndFillAcroForm(
    demoForm,
    {
      full_name: 'Praduman Supanekar',
      organization: 'PocketPDF Open Source',
      confirm_local_processing: true,
    },
    false
  );
  assert.equal(filledUnflattened.filledCount, 3);
  assert.equal(filledUnflattened.flattened, false);

  const fieldsAfterFill = await inspectAcroFormFields(filledUnflattened.bytes);
  const nameField = fieldsAfterFill.find((f) => f.name === 'full_name');
  const checkField = fieldsAfterFill.find((f) => f.name === 'confirm_local_processing');
  assert.equal(nameField?.value, 'Praduman Supanekar');
  assert.equal(checkField?.value, true);

  const flattened = await inspectAndFillAcroForm(
    demoForm,
    {
      full_name: 'Praduman Supanekar',
      confirm_local_processing: true,
    },
    true
  );
  assert.equal(flattened.flattened, true);
  const fieldsAfterFlatten = await inspectAcroFormFields(flattened.bytes);
  assert.equal(fieldsAfterFlatten.length, 0, 'Flattened PDF should have zero remaining editable AcroForm fields');
});

test('16. mergeWithAutoToc merges multiple PDFs and prepends a Table of Contents page', async () => {
  const docA = await createSamplePdf('brief', 3);
  const docB = await createSamplePdf('appendix', 2);
  const docC = await createSamplePdf('brief', 1);

  const tocRes = await mergeWithAutoToc([
    { name: 'Executive-Summary.pdf', bytes: docA },
    { name: 'Compliance-Appendix.pdf', bytes: docB },
    { name: 'Signoff-Sheet.pdf', bytes: docC },
  ]);

  const info = await inspectPdf(tocRes.bytes);
  assert.equal(tocRes.tocPageCount, 1);
  assert.equal(tocRes.totalPageCount, 7); // 1 TOC + 3 + 2 + 1
  assert.equal(info.pageCount, 7);
  assert.equal(tocRes.entries.length, 3);
  assert.equal(tocRes.entries[0].startPage, 2);
  assert.equal(tocRes.entries[1].startPage, 5);
  assert.equal(tocRes.entries[2].startPage, 7);
});

test('17. scanIndianPii validates real Verhoeff Aadhaar checksums (rejecting fake 12-digit numbers), PAN, UPI, email, and Luhn cards', () => {
  const validBase = '23456789012';
  const validCheck = computeVerhoeffCheckDigit(validBase);
  const validAadhaar = `${validBase}${validCheck}`;
  const fakeCheck = String((Number(validCheck) + 1) % 10);
  const fakeAadhaar = `${validBase}${fakeCheck}`;

  assert.equal(isValidVerhoeff(validAadhaar), true);
  assert.equal(isValidVerhoeff(fakeAadhaar), false);
  assert.equal(isValidLuhn('4532015112830366'), true);
  assert.equal(isValidLuhn('4532015112830367'), false);

  const sampleText = [
    `Valid Aadhaar: ${validAadhaar.slice(0, 4)} ${validAadhaar.slice(4, 8)} ${validAadhaar.slice(8, 12)}`,
    `Fake Aadhaar: ${fakeAadhaar.slice(0, 4)} ${fakeAadhaar.slice(4, 8)} ${fakeAadhaar.slice(8, 12)}`,
    'PAN: ABCDE1234F',
    'IFSC: SBIN0001234',
    'UPI: vendor.pay@okhdfcbank',
    'Email: engineer@example.com',
    'Phone: +91 9876543210',
    'Card: 4532 0151 1283 0366',
    'Fake Card: 4532 0151 1283 0367',
  ].join('\n');

  const scan = scanIndianPii(sampleText);

  assert.equal(scan.countsByType.aadhaar, 1, 'Only Verhoeff-valid Aadhaar must match');
  assert.equal(scan.countsByType.pan, 1);
  assert.equal(scan.countsByType.ifsc, 1);
  assert.equal(scan.countsByType.upi, 1);
  assert.equal(scan.countsByType.email, 1);
  assert.equal(scan.countsByType.indian_mobile, 1);
  assert.equal(scan.countsByType.credit_card, 1, 'Only Luhn-valid card must match');
  assert.ok(scan.riskScore >= 80);
  assert.ok(scan.maskedPreview.includes(`XXXX XXXX ${validAadhaar.slice(-4)}`));
  assert.ok(!scan.maskedPreview.includes(validAadhaar.slice(0, 8)));
});

test('18. analyzeResumeAtsReadiness flags image-only scanned PDFs, oversized files, and hidden metadata accurately', () => {
  const scannedReport = analyzeResumeAtsReadiness({
    text: '   ',
    pageCount: 2,
    byteSize: 3.4 * 1024 * 1024, // 3.4 MB (oversized)
    metadata: { author: 'Scanner User', creator: 'Adobe Scan' },
  });

  assert.equal(scannedReport.isImageOnlyScan, true);
  assert.ok(scannedReport.score < 40);
  assert.equal(scannedReport.checks.find((c) => c.id === 'selectable-text')?.passed, false);
  assert.equal(scannedReport.checks.find((c) => c.id === 'file-size')?.passed, false);
  assert.equal(scannedReport.checks.find((c) => c.id === 'metadata-hygiene')?.passed, false);
  assert.ok(scannedReport.recommendations.length >= 3);

  const cleanResumeText = [
    'Praduman Supanekar | engineer@example.com | +91 9876543210',
    'Summary: Privacy-first systems engineer specializing in TypeScript and offline PWAs.',
    'Experience: Built PocketPDF pure-JS document engine serving mobile and Termux ARM64 users.',
    'Education: B.Tech Computer Science and Engineering.',
    'Skills: TypeScript, React, Node.js, Cryptography, WebAssembly, Offline PWA.',
    'Projects: Zero-upload PDF toolkit with deterministic SHA-256 verification receipts.',
  ].join('\n');

  const cleanReport = analyzeResumeAtsReadiness({
    text: cleanResumeText,
    pageCount: 1,
    byteSize: 180 * 1024,
    metadata: {},
  });

  assert.equal(cleanReport.isImageOnlyScan, false);
  assert.equal(cleanReport.score, 100);
  assert.equal(cleanReport.grade, 'Excellent');
});

test('19. computePdfTextDiff detects added/removed lines and highlights altered currency/number amounts', () => {
  const docA = [
    'Consulting Agreement — Clause 4',
    'Monthly Retainer: Rs. 45,000.00',
    'Applicable Tax Rate: 18%',
    'Notice Period: 30 days',
  ].join('\n');

  const docB = [
    'Consulting Agreement — Clause 4',
    'Monthly Retainer: Rs. 54,000.00',
    'Applicable Tax Rate: 28%',
    'Notice Period: 30 days',
    'Late Penalty Clause Added.',
  ].join('\n');

  const diff = computePdfTextDiff(docA, docB);

  assert.equal(diff.unchangedCount, 2);
  assert.equal(diff.removedCount, 2);
  assert.equal(diff.addedCount, 3);
  assert.ok(diff.similarityPercent > 0 && diff.similarityPercent < 100);
  assert.equal(diff.numericChanges.length, 2);
  assert.equal(diff.numericChanges[0].removedAmount, 'Rs. 45,000.00');
  assert.equal(diff.numericChanges[0].addedAmount, 'Rs. 54,000.00');
  assert.equal(diff.numericChanges[1].removedAmount, '18%');
  assert.equal(diff.numericChanges[1].addedAmount, '28%');
});

test('20. formatExtractedTextToMarkdown converts spatial lines with font sizes into clean Markdown headings', () => {
  const md = formatExtractedTextToMarkdown([
    {
      pageNumber: 1,
      lines: [
        { text: 'PocketPDF Security Whitepaper', fontSize: 22 },
        { text: 'Executive Overview', fontSize: 16 },
        { text: 'All processing runs locally inside device memory.', fontSize: 11 },
        { text: '• Zero network uploads during editing', fontSize: 11 },
        { text: '• Deterministic SHA-256 receipts', fontSize: 11 },
      ],
    },
    {
      pageNumber: 2,
      lines: [
        { text: 'Appendix A', fontSize: 16 },
        { text: 'Verified across Android Chrome and Termux ARM64.', fontSize: 11 },
      ],
    },
  ]);

  assert.ok(md.includes('# PocketPDF Security Whitepaper'));
  assert.ok(md.includes('## Executive Overview'));
  assert.ok(md.includes('- Zero network uploads during editing'));
  assert.ok(md.includes('---'));
  assert.ok(md.includes('## Appendix A'));
});

test('21. verifyPostRedactionClean proves 0 leaked strings after redaction and fails if any redacted term survives', () => {
  const cleanText = 'Verified client summary.\nAll sensitive IDs were rasterized and removed.';
  const cleanCheck = verifyPostRedactionClean(cleanText, ['ABCDE1234F', '2345 6789 0123']);
  assert.equal(cleanCheck.clean, true);
  assert.equal(cleanCheck.checkedCount, 2);
  assert.equal(cleanCheck.leakedTerms.length, 0);

  const leakyText = 'Client PAN is ABCDE1234F and hidden Aadhaar 2345-6789-0123 remains.';
  const leakyCheck = verifyPostRedactionClean(leakyText, ['ABCDE1234F', '2345 6789 0123']);
  assert.equal(leakyCheck.clean, false);
  assert.equal(leakyCheck.leakedTerms.length, 2);
});

test('22. fflate batch ZIP packaging packs multiple generated PDFs cleanly into a valid non-empty ZIP buffer', async () => {
  const pdf1 = await createSamplePdf('brief', 2);
  const pdf2 = await createSamplePdf('appendix', 1);

  const zipBytes = packFilesToZip([
    { name: 'brief.pdf', bytes: pdf1 },
    { name: 'appendix.pdf', bytes: pdf2 },
  ]);

  assert.ok(zipBytes.byteLength > 0);
  // Standard ZIP local file header magic bytes: PK\x03\x04
  assert.equal(zipBytes[0], 0x50);
  assert.equal(zipBytes[1], 0x4b);

  const unpacked = unpackZipBuffer(zipBytes);
  assert.deepEqual(Object.keys(unpacked).sort(), ['appendix.pdf', 'brief.pdf']);
  assert.equal(await computeSha256(unpacked['brief.pdf']), await computeSha256(pdf1));
  assert.equal(await computeSha256(unpacked['appendix.pdf']), await computeSha256(pdf2));
});


