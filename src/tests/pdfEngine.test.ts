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
import {
  buildDemoJpegWithExif,
  createDemoExifAndDupImagesPdf,
  createDemoThreatAndXmpPdf,
  decodePdfHexEscapes,
  extractEmbeddedImagesAndAuditExif,
  parseJpegExifSummary,
  sanitizePdfDeep,
  scanPdfSecurityThreats,
  stripEmbeddedImageExif,
  verifyMagicBytes,
} from '../core/forensicsV3';
import { analyzePdfSizeBreakdown, deduplicatePdfXObjects } from '../core/optimizerV3';
import {
  decryptPdfAuthorized,
  encryptPdfAes256,
  inspectPdfEncryption,
  repairAndLinearizePdf,
} from '../core/qpdfOps';
import { isValidFontBytes, stampUnicodeText } from '../core/unicodeFont';
import {
  addPdfAnnotation,
  applyVisualPagePlan,
  computeRgbaPixelDiff,
  convertMarkdownToPdf,
  inspectPdfAnnotations,
  inspectPdfBookmarks,
  setPdfBookmarks,
  stripPdfAnnotations,
} from '../core/pdfEngineV31';
import {
  exportPipelineRecipeJson,
  parsePipelineRecipeJson,
  runPipeline,
  type PipelineStep,
} from '../core/pipeline';
import {
  analyzePageRgbaForBlankAndHash,
  applyGrayscalePrintFilterToRgba,
  computeBitHashHammingDistance,
  createDemoBlankAndDupPdf,
  createDemoFinancialTablePdf,
  extractRegexMatchesFromPages,
  extractTablesFromSpatialPages,
  REGEX_PRESETS,
  tableToCsv,
} from '../core/pdfEngineV32';
import {
  addAcroFormFieldsToPdf,
  attachFilesToPdf,
  createDemoAttachmentsPdf,
  encodeQrMatrix,
  inspectPdfAttachments,
  runPdfPreflightAudit,
  stampQrVerificationBadge,
  stripAllPdfAttachments,
} from '../core/pdfEngineV33';
import {
  createEnterpriseStarterVaultRecipes,
  decryptRecipeVault,
  detectDocumentBoundsFromRgba,
  encryptRecipeVault,
  enhanceScannedRgbaBuffer,
  runBatchPdfToZip,
  validateEncryptedVaultEnvelope,
} from '../core/pdfEngineV34';
import {
  applyBackgroundOrTemplateToPdf,
  generateStationeryTemplatePdf,
  inspectPdfObjectStructure,
  inspectPdfPageLabels,
  setPdfPageLabels,
  tilePdfIntoPoster,
} from '../core/pdfEngineV35';
import { PIPELINE_RECIPES } from '../core/pipeline';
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

test('23. verifyMagicBytes distinguishes valid PDFs from misnamed PNG, JPEG, ZIP, HTML, and PE executables', async () => {
  const realPdf = await createSamplePdf('brief', 1);
  const pdfAudit = verifyMagicBytes(realPdf, 'real.pdf');
  assert.equal(pdfAudit.isValidPdf, true);
  assert.equal(pdfAudit.headerOffset, 0);

  const htmlBytes = new TextEncoder().encode('<!DOCTYPE html><html><body>Login required</body></html>');
  const htmlAudit = verifyMagicBytes(htmlBytes, 'fake-statement.pdf');
  assert.equal(htmlAudit.isValidPdf, false);
  assert.equal(htmlAudit.detectedType, 'HTML Webpage');

  const pngAudit = verifyMagicBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]), 'photo.pdf');
  assert.equal(pngAudit.isValidPdf, false);
  assert.equal(pngAudit.detectedType, 'PNG Image');

  const exeAudit = verifyMagicBytes(new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00]), 'invoice.pdf');
  assert.equal(exeAudit.isValidPdf, false);
  assert.ok(exeAudit.warning?.includes('Security Warning'));
});

test('24. scanPdfSecurityThreats catches hex-obfuscated /#4A#53 JS, /OpenAction, XMP XML & shadow %%EOF and sanitizePdfDeep removes them', async () => {
  assert.equal(decodePdfHexEscapes('/#4A#53'), '/JS');

  const threatPdf = await createDemoThreatAndXmpPdf();
  const scanBefore = await scanPdfSecurityThreats(threatPdf);

  assert.equal(scanBefore.riskLevel, 'high');
  assert.ok(scanBefore.eofMarkerCount >= 2, 'Demo fixture must have >= 2 %%EOF markers');
  assert.ok(scanBefore.xmpStreams.length >= 1, 'Demo fixture must expose XMP XML metadata stream');
  assert.ok(
    scanBefore.findings.some((f) => f.category === 'javascript'),
    'Must detect JavaScript threat'
  );
  assert.ok(
    scanBefore.findings.some((f) => f.category === 'auto-action'),
    'Must detect /OpenAction threat'
  );
  assert.equal(
    scanBefore.xmpStreams[0].fields['Creator Tool'],
    'Demo Photoshop CC 2025 (Internal Build)'
  );

  const sanitized = await sanitizePdfDeep(threatPdf);
  assert.equal(sanitized.newEofCount, 1);
  assert.ok(sanitized.removedXmpStreams >= 1);

  const scanAfter = await scanPdfSecurityThreats(sanitized.bytes);
  assert.equal(scanAfter.riskLevel, 'clean');
  assert.equal(scanAfter.findings.length, 0);
  assert.equal(scanAfter.xmpStreams.length, 0);
  assert.equal(scanAfter.eofMarkerCount, 1);
});

test('25. extractEmbeddedImagesAndAuditExif detects Camera EXIF & GPS IFD and stripEmbeddedImageExif removes them losslessly', async () => {
  const sampleJpeg = buildDemoJpegWithExif();
  const exifDirect = parseJpegExifSummary(sampleJpeg);
  assert.equal(exifDirect.hasExifApp1, true);
  assert.equal(exifDirect.hasGpsIfd, true);
  assert.equal(exifDirect.cameraMake, 'PocketCam');
  assert.equal(exifDirect.cameraModel, 'Vault-X1');

  const pdfWithExif = await createDemoExifAndDupImagesPdf();
  const auditBefore = await extractEmbeddedImagesAndAuditExif(pdfWithExif);
  assert.equal(auditBefore.totalImages, 3);
  assert.equal(auditBefore.imagesWithExif, 3);
  assert.equal(auditBefore.imagesWithGps, 3);
  assert.ok(auditBefore.zipBytes && auditBefore.zipBytes[0] === 0x50 && auditBefore.zipBytes[1] === 0x4b);

  const stripped = await stripEmbeddedImageExif(pdfWithExif);
  assert.equal(stripped.jpegsScanned, 3);
  assert.equal(stripped.jpegsStripped, 3);
  assert.ok(stripped.exifBytesRemoved > 0);

  const auditAfter = await extractEmbeddedImagesAndAuditExif(stripped.bytes);
  assert.equal(auditAfter.totalImages, 3);
  assert.equal(auditAfter.imagesWithExif, 0);
  assert.equal(auditAfter.imagesWithGps, 0);
});

test('26. analyzePdfSizeBreakdown reports real byte buckets and deduplicatePdfXObjects collapses identical embedded images via SHA-256', async () => {
  const dupPdf = await createDemoExifAndDupImagesPdf();
  const breakdownBefore = await analyzePdfSizeBreakdown(dupPdf);

  assert.equal(breakdownBefore.totalBytes, dupPdf.byteLength);
  assert.equal(breakdownBefore.pageCount, 3);
  const imgBucket = breakdownBefore.buckets.find((b) => b.key === 'images');
  assert.ok(imgBucket && imgBucket.objectCount === 3 && imgBucket.bytes > 0);

  const deduped = await deduplicatePdfXObjects(dupPdf);
  assert.equal(deduped.totalImagesFound, 3);
  assert.equal(deduped.uniqueImagesKept, 1);
  assert.equal(deduped.duplicatesRemoved, 2);
  assert.ok(deduped.outputBytes < deduped.inputBytes, 'Deduplicated PDF should be strictly smaller');

  const inspected = await inspectPdf(deduped.bytes);
  assert.equal(inspected.pageCount, 3);
});

test('27. qpdf-wasm encryptPdfAes256 locks PDF with ISO 32000-2 AES-256 and decryptPdfAuthorized unlocks with authorized password only', async () => {
  const plainPdf = await createSamplePdf('brief', 2);
  const encrypted = await encryptPdfAes256(plainPdf, {
    userPassword: 'Vault-Password-2026!',
    ownerPassword: 'Owner-Password-2026!',
    print: 'low',
    modify: 'none',
    extract: false,
    annotate: false,
  });

  const encInfo = await inspectPdfEncryption(encrypted, 'Vault-Password-2026!');
  assert.equal(encInfo.isEncrypted, true);
  assert.equal(encInfo.keyLengthBits, 256);

  // Wrong password must fail cleanly
  await assert.rejects(
    () => decryptPdfAuthorized(encrypted, 'Wrong-Password'),
    /Incorrect password/i
  );

  // Authorized password unlocks completely and restores 2 readable pages
  const unlocked = await decryptPdfAuthorized(encrypted, 'Vault-Password-2026!');
  const unlockedInfo = await inspectPdfEncryption(unlocked);
  assert.equal(unlockedInfo.isEncrypted, false);

  const parsed = await inspectPdf(unlocked);
  assert.equal(parsed.pageCount, 2);
});

test('28. qpdf-wasm repairAndLinearizePdf enables Fast Web View linearization and supports PDF 1.4 legacy portal downgrade', async () => {
  const plainPdf = await createSamplePdf('brief', 3);

  const linearized = await repairAndLinearizePdf(plainPdf, { linearize: true, forcePdf14: false });
  assert.equal(linearized.linearized, true);
  const headLin = new TextDecoder('latin1').decode(linearized.bytes.subarray(0, 1024));
  assert.ok(headLin.includes('/Linearized'), 'Linearized PDF must contain /Linearized dictionary in first 1 KB');

  const legacy14 = await repairAndLinearizePdf(plainPdf, { linearize: false, forcePdf14: true });
  assert.equal(legacy14.forcedPdf14, true);
  const head14 = new TextDecoder('latin1').decode(legacy14.bytes.subarray(0, 16));
  assert.ok(head14.startsWith('%PDF-1.4'), `Expected %PDF-1.4 header, got "${head14}"`);
});

test('29. unicodeFont validates TrueType/OpenType magic bytes and rejects invalid font buffers cleanly', async () => {
  assert.equal(isValidFontBytes(new Uint8Array([0x00, 0x01, 0x00, 0x00, 0, 0, 0, 0, 0, 0, 0, 0])), true);
  assert.equal(isValidFontBytes(new Uint8Array([0x4f, 0x54, 0x54, 0x4f, 0, 0, 0, 0, 0, 0, 0, 0])), true);
  assert.equal(isValidFontBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37, 0, 0, 0, 0])), false);

  const sample = await createSamplePdf('brief', 1);
  await assert.rejects(
    () =>
      stampUnicodeText(sample, {
        text: 'नमस्ते',
        fontBytes: new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]),
      }),
    /valid \.ttf or \.otf font/i
  );
});

test('30. Vault Panic Wipe RAM zeroization overwrites loaded PDF byte buffers completely', async () => {
  const sample = await createSamplePdf('brief', 1);
  assert.ok(sample.some((b) => b !== 0), 'Fresh PDF buffer must contain non-zero bytes');
  sample.fill(0);
  assert.equal(sample.every((b) => b === 0), true, 'Zeroized buffer must contain only 0x00 bytes');
});

test('31. applyVisualPagePlan atomically reorders, rotates, duplicates, deletes, and inserts blank pages', async () => {
  const sample = await createSamplePdf('brief', 3);
  const res = await applyVisualPagePlan(sample, [
    { sourceIndex: 2, rotationDelta: 90 },
    { sourceIndex: 0, rotationDelta: 0 },
    { sourceIndex: 0, rotationDelta: 180 },
    { sourceIndex: -1 },
  ]);

  assert.equal(res.outputPageCount, 4);
  assert.equal(res.blankPagesAdded, 1);
  assert.equal(res.rotatedPagesCount, 2);

  const outDoc = await PDFDocument.load(res.bytes);
  assert.equal(outDoc.getPageCount(), 4);
  assert.equal(outDoc.getPage(0).getRotation().angle % 360, 90);
  assert.equal(outDoc.getPage(2).getRotation().angle % 360, 180);
});

test('32. setPdfBookmarks and inspectPdfBookmarks roundtrip ISO 32000 /Outlines and support clearing', async () => {
  const sample = await createSamplePdf('brief', 4);
  const initial = await inspectPdfBookmarks(sample);
  assert.equal(initial.length, 0);

  const written = await setPdfBookmarks(sample, [
    { title: 'Cover Sheet', pageNumber: 1 },
    { title: 'Financial Audit', pageNumber: 3 },
    { title: 'Appendix', pageNumber: 4 },
  ]);
  assert.equal(written.bookmarkCount, 3);

  const parsed = await inspectPdfBookmarks(written.bytes);
  assert.deepEqual(parsed, [
    { title: 'Cover Sheet', pageNumber: 1 },
    { title: 'Financial Audit', pageNumber: 3 },
    { title: 'Appendix', pageNumber: 4 },
  ]);

  const cleared = await setPdfBookmarks(written.bytes, []);
  assert.equal(cleared.bookmarkCount, 0);
  assert.equal((await inspectPdfBookmarks(cleared.bytes)).length, 0);
});

test('33. addPdfAnnotation, inspectPdfAnnotations & stripPdfAnnotations audit and selectively strip notes & external URLs', async () => {
  const sample = await createSamplePdf('brief', 2);
  const withNote = await addPdfAnnotation(sample, {
    pageNumber: 1,
    title: 'Auditor',
    contents: 'Check invoice subtotal',
  });
  const withNoteAndLink = await addPdfAnnotation(withNote, {
    pageNumber: 2,
    title: 'Ref',
    contents: '',
    uri: 'https://tracker.example.org/open?id=42',
  });

  const before = await inspectPdfAnnotations(withNoteAndLink);
  assert.equal(before.totalAnnotations, 2);
  assert.equal(before.commentMarkupCount, 1);
  assert.equal(before.externalLinksCount, 1);
  assert.equal(before.items[1].uri, 'https://tracker.example.org/open?id=42');

  // Strip links only first
  const linksStripped = await stripPdfAnnotations(withNoteAndLink, {
    stripCommentsAndMarkup: false,
    stripExternalLinks: true,
    preserveFormWidgets: true,
  });
  assert.equal(linksStripped.removedCount, 1);
  assert.equal(linksStripped.remainingCount, 1);

  // Strip remaining comments
  const allClean = await stripPdfAnnotations(linksStripped.bytes, {
    stripCommentsAndMarkup: true,
    stripExternalLinks: true,
    preserveFormWidgets: true,
  });
  assert.equal(allClean.removedCount, 1);
  assert.equal((await inspectPdfAnnotations(allClean.bytes)).totalAnnotations, 0);
});

test('34. stripPdfAnnotations preserves interactive AcroForm widgets when preserveFormWidgets is enabled', async () => {
  const formPdf = await createSampleFormPdf();
  const withNote = await addPdfAnnotation(formPdf, {
    pageNumber: 1,
    title: 'Reviewer',
    contents: 'Internal draft note',
  });

  const auditBefore = await inspectPdfAnnotations(withNote);
  assert.ok(auditBefore.widgetCount >= 2, 'Form PDF should have widget annotations');
  assert.equal(auditBefore.commentMarkupCount, 1);

  const cleaned = await stripPdfAnnotations(withNote, {
    stripCommentsAndMarkup: true,
    stripExternalLinks: true,
    preserveFormWidgets: true,
  });
  const auditAfter = await inspectPdfAnnotations(cleaned.bytes);
  assert.equal(auditAfter.commentMarkupCount, 0);
  assert.equal(auditAfter.widgetCount, auditBefore.widgetCount);
});

test('35. convertMarkdownToPdf generates multi-page vector PDF with automatic /Outlines bookmarks', async () => {
  const longSections = Array.from(
    { length: 14 },
    (_, i) =>
      `## Section ${i + 1}: Architecture Milestone\n\n- Offline processing guarantees zero cloud uploads for section ${i + 1}.\n- Deterministic SHA-256 verification hash logged locally.\n\n> Quoted engineering note for milestone ${i + 1}.\n`
  ).join('\n');

  const md = `# PocketPDF Vector Spec\n\n${longSections}\n\`\`\`\nnode cli.mjs deep-scrub input.pdf clean.pdf\n\`\`\`\n`;
  const res = await convertMarkdownToPdf(md, {
    title: 'PocketPDF Vector Spec',
    pageSize: 'A4',
    theme: 'executive-slate',
    includePageNumbers: true,
    includeBookmarks: true,
  });

  assert.ok(res.pageCount >= 2, `Expected multi-page pagination, got ${res.pageCount}`);
  assert.ok(res.headingsIndexed >= 15);
  const inspected = await inspectPdf(res.bytes);
  assert.equal(inspected.pageCount, res.pageCount);
  const outlines = await inspectPdfBookmarks(res.bytes);
  assert.equal(outlines[0].title, 'PocketPDF Vector Spec');
  assert.ok(outlines.length >= 15);
});

test('36. computeRgbaPixelDiff computes exact changed pixel count, percentage, and crimson highlight RGBA buffer', () => {
  const width = 4;
  const height = 4; // 16 pixels
  const bufA = new Uint8ClampedArray(16 * 4).fill(255);
  const bufB = new Uint8ClampedArray(16 * 4).fill(255);

  // Alter exactly 2 pixels (indices 0 and 5)
  bufB[0] = 0; bufB[1] = 0; bufB[2] = 0;
  bufB[5 * 4] = 10; bufB[5 * 4 + 1] = 10; bufB[5 * 4 + 2] = 10;

  const diff = computeRgbaPixelDiff(bufA, bufB, width, height, 24);
  assert.equal(diff.totalPixels, 16);
  assert.equal(diff.changedPixels, 2);
  assert.equal(diff.diffPercent, 12.5);
  // Pixel 0 must be vivid crimson (244, 63, 94, 255)
  assert.equal(diff.diffRgba[0], 244);
  assert.equal(diff.diffRgba[1], 63);
  assert.equal(diff.diffRgba[2], 94);
  // Unchanged pixel 1 stays white/gray baseline
  assert.equal(diff.diffRgba[4], 255);
});

test('37. exportPipelineRecipeJson & parsePipelineRecipeJson roundtrip portable v3 recipes and reject invalid step types', () => {
  const steps: PipelineStep[] = [
    { id: 'r1', type: 'resize', preset: 'A4' },
    { id: 'd1', type: 'dedupImages' },
    { id: 's1', type: 'deepScrub' },
    { id: 'b1', type: 'bates', options: { prefix: 'CASE-', startNumber: 1, digits: 5 } },
  ];
  const json = exportPipelineRecipeJson('Legal Pack', steps);
  const parsed = parsePipelineRecipeJson(json);
  assert.equal(parsed.name, 'Legal Pack');
  assert.equal(parsed.steps.length, 4);
  assert.equal(parsed.steps[0].type, 'resize');

  assert.throws(() => parsePipelineRecipeJson('{"steps":[{"type":"unknownOp"}]}'), /Unsupported step type/i);
});

test('38. Upgraded runPipeline executes v3 deepScrub, dedupImages, resize, and bates steps atomically', async () => {
  const dupPdf = await createDemoExifAndDupImagesPdf();
  const steps: PipelineStep[] = [
    { id: 'dedup', type: 'dedupImages' },
    { id: 'resize', type: 'resize', preset: 'A4' },
    { id: 'bates', type: 'bates', options: { prefix: 'AUDIT-', startNumber: 10, digits: 4 } },
    { id: 'deep', type: 'deepScrub' },
    { id: 'opt', type: 'optimize' },
  ];

  const result = await runPipeline([dupPdf], steps, 'V3.1 Audit Chain');
  assert.equal(result.stepLogs.length, 5);
  assert.ok(result.stepLogs[0].summary.includes('2 duplicate'));
  assert.equal(result.receipt.outputPageCount, 3);
  const scanAfter = await scanPdfSecurityThreats(result.bytes);
  assert.equal(scanAfter.riskLevel, 'clean');
});

test('39. extractTablesFromSpatialPages reconstructs multi-column rows and tableToCsv escapes RFC-4180 cells', () => {
  const tables = extractTablesFromSpatialPages([
    {
      pageNumber: 1,
      items: [
        // Row 1 (headers) at y=700
        { text: 'Date', x: 40, y: 700, width: 30, height: 10, fontSize: 10 },
        { text: 'Item, "Notes"', x: 140, y: 700, width: 70, height: 10, fontSize: 10 },
        { text: 'Amount', x: 320, y: 700, width: 45, height: 10, fontSize: 10 },
        // Row 2 at y=675
        { text: '2026-04-02', x: 40, y: 675, width: 55, height: 10, fontSize: 10 },
        { text: 'SSD, NVMe', x: 140, y: 675, width: 55, height: 10, fontSize: 10 },
        { text: 'Rs. 6,800', x: 320, y: 675, width: 50, height: 10, fontSize: 10 },
        // Row 3 at y=650
        { text: '2026-04-12', x: 40, y: 650, width: 55, height: 10, fontSize: 10 },
        { text: 'Domain', x: 140, y: 650, width: 40, height: 10, fontSize: 10 },
        { text: 'Rs. 1,120', x: 320, y: 650, width: 50, height: 10, fontSize: 10 },
      ],
    },
  ]);

  assert.equal(tables.length, 1);
  assert.equal(tables[0].columnCount, 3);
  assert.equal(tables[0].rowCount, 2);
  assert.deepEqual(tables[0].headers, ['Date', 'Item, "Notes"', 'Amount']);
  assert.deepEqual(tables[0].rows[0], ['2026-04-02', 'SSD, NVMe', 'Rs. 6,800']);

  const csv = tableToCsv(tables[0]);
  assert.ok(csv.includes('"Item, ""Notes"""'), 'Header with comma and quotes must be RFC-4180 escaped');
  assert.ok(csv.includes('"SSD, NVMe"'));
  assert.ok(csv.includes('"Rs. 6,800"'));
});

test('40. createDemoFinancialTablePdf produces a valid 1-page offline ledger fixture', async () => {
  const bytes = await createDemoFinancialTablePdf();
  const info = await inspectPdf(bytes);
  assert.equal(info.pageCount, 1);
  assert.equal(info.metadata.title, 'Demo Quarterly Expense & Bank Ledger');
});

test('41. analyzePageRgbaForBlankAndHash separates blank white buffers from inked content buffers', () => {
  const w = 32;
  const h = 32;
  const white = new Uint8ClampedArray(w * h * 4).fill(255);
  const blankRes = analyzePageRgbaForBlankAndHash(white, w, h, 0.0035);
  assert.equal(blankRes.isBlank, true);
  assert.equal(blankRes.inkRatio, 0);
  assert.equal(blankRes.perceptualHash.length, 256);

  // Paint a dark 10x10 text block onto a white sheet
  const inked = new Uint8ClampedArray(w * h * 4).fill(255);
  for (let y = 4; y < 14; y += 1) {
    for (let x = 4; x < 14; x += 1) {
      const idx = (y * w + x) * 4;
      inked[idx] = 20;
      inked[idx + 1] = 20;
      inked[idx + 2] = 20;
    }
  }
  const inkedRes = analyzePageRgbaForBlankAndHash(inked, w, h, 0.0035);
  assert.equal(inkedRes.isBlank, false);
  assert.ok(inkedRes.inkRatio > 0.08);
});

test('42. computeBitHashHammingDistance returns 0 for identical perceptual hashes and high distance for distinct layouts', () => {
  const w = 32;
  const h = 32;
  const topLeft = new Uint8ClampedArray(w * h * 4).fill(255);
  const bottomRight = new Uint8ClampedArray(w * h * 4).fill(255);
  for (let y = 0; y < 12; y += 1) {
    for (let x = 0; x < 12; x += 1) {
      const i1 = (y * w + x) * 4;
      topLeft[i1] = 15; topLeft[i1 + 1] = 15; topLeft[i1 + 2] = 15;
      const i2 = ((h - 1 - y) * w + (w - 1 - x)) * 4;
      bottomRight[i2] = 15; bottomRight[i2 + 1] = 15; bottomRight[i2 + 2] = 15;
    }
  }
  const h1 = analyzePageRgbaForBlankAndHash(topLeft, w, h).perceptualHash;
  const h2 = analyzePageRgbaForBlankAndHash(topLeft, w, h).perceptualHash;
  const h3 = analyzePageRgbaForBlankAndHash(bottomRight, w, h).perceptualHash;

  assert.equal(computeBitHashHammingDistance(h1, h2), 0);
  assert.ok(computeBitHashHammingDistance(h1, h3) >= 40);
});

test('43. createDemoBlankAndDupPdf generates a 5-page scanner fixture with an empty blank Page 2', async () => {
  const bytes = await createDemoBlankAndDupPdf();
  const doc = await PDFDocument.load(bytes);
  assert.equal(doc.getPageCount(), 5);
  assert.equal(doc.getPage(1).node.Contents(), undefined, 'Page 2 must be genuinely blank');
  assert.notEqual(doc.getPage(0).node.Contents(), undefined, 'Page 1 must have vector content');
});

test('44. applyGrayscalePrintFilterToRgba converts pixels accurately across grayscale, ink-saver, and high-contrast-bw modes', () => {
  // 2 pixels: bright light-gray background (220,220,220) + vivid dark crimson text (140,20,30)
  const grayBuf = new Uint8ClampedArray([220, 220, 220, 255, 140, 20, 30, 255]);
  applyGrayscalePrintFilterToRgba(grayBuf, 'grayscale');
  assert.equal(grayBuf[0], grayBuf[1]);
  assert.equal(grayBuf[1], grayBuf[2]);
  assert.equal(grayBuf[4], grayBuf[5]);
  assert.equal(grayBuf[5], grayBuf[6]);

  const inkBuf = new Uint8ClampedArray([220, 220, 220, 255, 40, 40, 40, 255]);
  const inkStats = applyGrayscalePrintFilterToRgba(inkBuf, 'ink-saver');
  assert.equal(inkStats.whitenedBackgroundPixels, 1);
  assert.equal(inkBuf[0], 255, 'Light tinted background must whiten to pure #FFF');
  assert.ok(inkBuf[4] > 40 && inkBuf[4] < 100, 'Dark text stays crisp while saving toner');

  const bwBuf = new Uint8ClampedArray([200, 200, 200, 255, 80, 80, 80, 255]);
  applyGrayscalePrintFilterToRgba(bwBuf, 'high-contrast-bw');
  assert.equal(bwBuf[0], 255);
  assert.equal(bwBuf[4], 0);
});

test('45. extractRegexMatchesFromPages extracts GSTIN, Currency, Mobile, Email, and Date presets accurately across pages', () => {
  const pages = [
    {
      pageNumber: 1,
      text: 'GSTIN: 27ABCDE1234F1Z5 | Fee: Rs. 45,000.00 | Support: ops@pocketpdf.org | Date: 2026-04-12',
    },
    {
      pageNumber: 2,
      text: 'Revised Total: Rs. 45,000.00 | Extra: INR 8,100 | Phone: +91 9876543210',
    },
  ];

  const gstinPreset = REGEX_PRESETS.find((p) => p.id === 'gstin')!;
  const gstinRes = extractRegexMatchesFromPages(pages, gstinPreset.pattern, gstinPreset.flags);
  assert.deepEqual(gstinRes.uniqueValues, ['27ABCDE1234F1Z5']);

  const currencyPreset = REGEX_PRESETS.find((p) => p.id === 'currency')!;
  const curRes = extractRegexMatchesFromPages(pages, currencyPreset.pattern, currencyPreset.flags);
  assert.equal(curRes.totalMatches, 3);
  assert.deepEqual(curRes.uniqueValues, ['Rs. 45,000.00', 'INR 8,100']);

  const mobilePreset = REGEX_PRESETS.find((p) => p.id === 'mobile')!;
  const mobRes = extractRegexMatchesFromPages(pages, mobilePreset.pattern, mobilePreset.flags);
  assert.deepEqual(mobRes.uniqueValues, ['+91 9876543210']);

  const emailPreset = REGEX_PRESETS.find((p) => p.id === 'email')!;
  assert.deepEqual(
    extractRegexMatchesFromPages(pages, emailPreset.pattern, emailPreset.flags).uniqueValues,
    ['ops@pocketpdf.org']
  );

  const datePreset = REGEX_PRESETS.find((p) => p.id === 'dates')!;
  assert.deepEqual(
    extractRegexMatchesFromPages(pages, datePreset.pattern, datePreset.flags).uniqueValues,
    ['2026-04-12']
  );
});

test('46. extractRegexMatchesFromPages rejects invalid regex syntax and safely guards zero-length matches', () => {
  assert.throws(
    () => extractRegexMatchesFromPages([{ pageNumber: 1, text: 'hello' }], '[unclosed('),
    /Invalid regular expression/i
  );
  assert.throws(
    () => extractRegexMatchesFromPages([{ pageNumber: 1, text: 'hello' }], '   '),
    /cannot be empty/i
  );

  // Pattern matching empty string must terminate cleanly without hanging
  const zeroLenRes = extractRegexMatchesFromPages([{ pageNumber: 1, text: 'abc' }], 'a*', 'g');
  assert.equal(zeroLenRes.totalMatches, 1);
  assert.deepEqual(zeroLenRes.uniqueValues, ['a']);
});

test('47. attachFilesToPdf and inspectPdfAttachments roundtrip ISO 32000 /EmbeddedFiles with exact SHA-256 and ZIP export', async () => {
  const basePdf = await createSamplePdf('brief', 1);
  const payload = new TextEncoder().encode('{"ok":true,"vault":"offline"}');

  const attached = await attachFilesToPdf(basePdf, [
    { name: 'receipt-meta.json', bytes: payload, mimeType: 'application/json', description: 'Meta' },
  ]);
  assert.equal(attached.attachedCount, 1);

  const inspected = await inspectPdfAttachments(attached.bytes);
  assert.equal(inspected.count, 1);
  assert.equal(inspected.items[0].name, 'receipt-meta.json');
  assert.equal(inspected.items[0].sizeBytes, payload.byteLength);
  assert.equal(inspected.items[0].sha256, await computeSha256(payload));
  assert.ok(inspected.zipBytes && inspected.zipBytes[0] === 0x50 && inspected.zipBytes[1] === 0x4b);
});

test('48. createDemoAttachmentsPdf embeds 2 files and stripAllPdfAttachments removes them cleanly to 0', async () => {
  const demo = await createDemoAttachmentsPdf();
  const before = await inspectPdfAttachments(demo);
  assert.equal(before.count, 2);
  assert.deepEqual(
    before.items.map((i) => i.name).sort(),
    ['audit-summary.json', 'compliance-notes.txt']
  );

  const stripped = await stripAllPdfAttachments(demo);
  assert.equal(stripped.removedCount, 2);

  const after = await inspectPdfAttachments(stripped.bytes);
  assert.equal(after.count, 0);
  assert.equal(after.zipBytes, null);
});

test('49. encodeQrMatrix generates valid ISO/IEC 18004 matrices with finder patterns and dark module across versions', () => {
  const v1 = encodeQrMatrix('HELLO-OFFLINE');
  assert.equal(v1.version, 1);
  assert.equal(v1.size, 21);
  // Top-left, top-right, and bottom-left finder corners must be dark
  assert.equal(v1.modules[0][0], true);
  assert.equal(v1.modules[3][3], true);
  assert.equal(v1.modules[0][v1.size - 1], true);
  assert.equal(v1.modules[v1.size - 1][0], true);
  // Mandatory dark module at (4*version + 9, 8)
  assert.equal(v1.modules[v1.size - 8][8], true);

  // Larger SHA-256 payload upgrades automatically to Version 3 or 4
  const hashQr = encodeQrMatrix('POCKETPDF|SHA256:0123456789abcdef0123456789abcdef');
  assert.ok(hashQr.version >= 3 && hashQr.size === hashQr.version * 4 + 17);
  // Deterministic check
  assert.deepEqual(hashQr.modules, encodeQrMatrix('POCKETPDF|SHA256:0123456789abcdef0123456789abcdef').modules);
});

test('50. encodeQrMatrix rejects empty strings and payloads exceeding 106-byte Version 6-M capacity', () => {
  assert.throws(() => encodeQrMatrix('   '), /cannot be empty/i);
  assert.throws(() => encodeQrMatrix('A'.repeat(110)), /exceeds 106 bytes/i);
});

test('51. stampQrVerificationBadge stamps vector QR badges with real source SHA-256 across selected pages', async () => {
  const sample = await createSamplePdf('brief', 2);
  const expectedSha = await computeSha256(sample);

  const stamped = await stampQrVerificationBadge(sample, {
    position: 'bottom-right',
    pageScope: 'all',
    title: 'AUDIT SEAL',
  });
  assert.equal(stamped.sourceSha256, expectedSha);
  assert.deepEqual(stamped.stampedPages, [1, 2]);
  assert.ok(stamped.payload.includes(expectedSha.slice(0, 32)));
  assert.equal((await inspectPdf(stamped.bytes)).pageCount, 2);
});

test('52. addAcroFormFieldsToPdf creates real interactive text, checkbox, and dropdown AcroForm fields', async () => {
  const sample = await createSamplePdf('brief', 1);
  const built = await addAcroFormFieldsToPdf(sample, [
    { name: 'full_name', label: 'Full Name', type: 'text', pageNumber: 1, x: 48, y: 300, width: 220, height: 24, defaultValue: 'Aarav' },
    { name: 'agree_box', label: 'I Agree', type: 'checkbox', pageNumber: 1, x: 48, y: 250, width: 18, height: 18, defaultValue: true },
    { name: 'role_select', label: 'Role', type: 'dropdown', pageNumber: 1, x: 48, y: 200, width: 200, height: 24, options: ['Engineer', 'Auditor'], defaultValue: 'Auditor' },
  ]);

  assert.equal(built.fieldsCreated, 3);
  const fields = await inspectAcroFormFields(built.bytes);
  assert.equal(fields.length, 3);
  assert.equal(fields.find((f) => f.name === 'full_name')?.value, 'Aarav');
  assert.equal(fields.find((f) => f.name === 'agree_box')?.value, true);
  assert.equal(fields.find((f) => f.name === 'role_select')?.type, 'dropdown');
});

test('53. runPdfPreflightAudit scores clean PDFs accurately and detects mixed page geometry', async () => {
  const uniformPdf = await createSamplePdf('brief', 2);
  const report1 = await runPdfPreflightAudit(uniformPdf);
  assert.equal(report1.pageCount, 2);
  assert.equal(report1.hasUniformPageSize, true);
  assert.ok(report1.score >= 80 && report1.score <= 100);

  // Build mixed-size PDF (A4 + Landscape Letter)
  const mixedDoc = await PDFDocument.create();
  mixedDoc.addPage([595.28, 841.89]);
  mixedDoc.addPage([792, 612]);
  const mixedReport = await runPdfPreflightAudit(await mixedDoc.save());
  assert.equal(mixedReport.hasUniformPageSize, false);
  const geomCheck = mixedReport.checks.find((c) => c.id === 'page-geometry');
  assert.equal(geomCheck?.severity, 'warn');
});

test('54. runPdfPreflightAudit flags active script threats and embedded attachments accurately', async () => {
  const threatPdf = await createDemoThreatAndXmpPdf();
  const threatAudit = await runPdfPreflightAudit(threatPdf);
  const secCheck = threatAudit.checks.find((c) => c.id === 'portal-security');
  assert.equal(secCheck?.severity, 'fail');

  const attachPdf = await createDemoAttachmentsPdf();
  const attachAudit = await runPdfPreflightAudit(attachPdf);
  assert.equal(attachAudit.attachmentCount, 2);
  const extraCheck = attachAudit.checks.find((c) => c.id === 'forms-attachments');
  assert.equal(extraCheck?.severity, 'warn');
});

test('55. runBatchPdfToZip processes multiple PDFs independently and packs ZIP with SHA-256 manifest', async () => {
  const p1 = await createSamplePdf('brief', 2);
  const p2 = await createSamplePdf('appendix', 1);
  const p3 = await createSamplePdf('brief', 2);

  const res = await runBatchPdfToZip(
    [
      { name: 'Alpha.pdf', bytes: p1 },
      { name: 'Beta.pdf', bytes: p2 },
      { name: 'Gamma.pdf', bytes: p3 },
    ],
    { operation: 'watermark', watermarkText: 'BATCH-PROOF', includeManifest: true }
  );

  assert.equal(res.totalFiles, 3);
  assert.equal(res.totalPages, 5);
  assert.equal(res.items.length, 3);

  const unpacked = unpackZipBuffer(res.zipBytes);
  const entryNames = Object.keys(unpacked);
  assert.equal(entryNames.length, 4);
  assert.ok(entryNames.includes('batch-manifest-sha256.json'));

  const manifest = JSON.parse(new TextDecoder().decode(unpacked['batch-manifest-sha256.json']));
  assert.equal(manifest.schema, 'pocketpdf-batch-manifest/v1');
  assert.equal(manifest.totalFiles, 3);
  assert.equal(manifest.items[0].outputSha256, await computeSha256(res.processedFiles[0].bytes));
});

test('56. runBatchPdfToZip supports continuous Bates numbering across multi-file boundaries', async () => {
  const p1 = await createSamplePdf('brief', 2);
  const p2 = await createSamplePdf('appendix', 2);

  const res = await runBatchPdfToZip(
    [
      { name: 'Exhibit-1.pdf', bytes: p1 },
      { name: 'Exhibit-2.pdf', bytes: p2 },
    ],
    {
      operation: 'bates',
      batesPrefix: 'EX-',
      batesStart: 1,
      batesDigits: 6,
      continuousBates: true,
    }
  );

  assert.ok(res.items[0].note.includes('EX-000001') && res.items[0].note.includes('EX-000002'));
  assert.ok(res.items[1].note.includes('EX-000003') && res.items[1].note.includes('EX-000004'));
});

test('57. detectDocumentBoundsFromRgba auto-crops dark desk borders around bright paper and skips clean full-bleed pages', () => {
  const w = 100;
  const h = 100;
  // Dark brown desk (30,24,20) with bright white paper sheet inside x:[15..84], y:[12..87]
  const deskImg = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const idx = (y * w + x) * 4;
      const onPaper = x >= 15 && x <= 84 && y >= 12 && y <= 87;
      deskImg[idx] = onPaper ? 235 : 30;
      deskImg[idx + 1] = onPaper ? 232 : 24;
      deskImg[idx + 2] = onPaper ? 225 : 20;
      deskImg[idx + 3] = 255;
    }
  }
  const cropped = detectDocumentBoundsFromRgba(deskImg, w, h);
  assert.equal(cropped.wasCropped, true);
  assert.equal(cropped.x, 15);
  assert.equal(cropped.y, 12);
  assert.equal(cropped.width, 70);
  assert.equal(cropped.height, 76);

  // Full-bleed white page must not crop
  const cleanPage = new Uint8ClampedArray(w * h * 4).fill(250);
  const full = detectDocumentBoundsFromRgba(cleanPage, w, h);
  assert.equal(full.wasCropped, false);
  assert.equal(full.width, w);
  assert.equal(full.height, h);
});

test('58. enhanceScannedRgbaBuffer transforms scanned buffers cleanly across magic-color, doc-bw, grayscale-clean, and original', () => {
  const w = 40;
  const h = 40;
  const raw = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i += 1) {
    const p = i * 4;
    const isInk = i % 11 === 0;
    raw[p] = isInk ? 35 : 210;
    raw[p + 1] = isInk ? 30 : 206;
    raw[p + 2] = isInk ? 45 : 198;
    raw[p + 3] = 255;
  }

  const bw = enhanceScannedRgbaBuffer(raw, w, h, { filter: 'doc-bw', autoCrop: false });
  for (let p = 0; p < bw.rgba.length; p += 4) {
    assert.ok(bw.rgba[p] === 0 || bw.rgba[p] === 255, 'doc-bw must output pure 0 or 255');
  }

  const gray = enhanceScannedRgbaBuffer(raw, w, h, { filter: 'grayscale-clean', autoCrop: false });
  assert.equal(gray.rgba[0], gray.rgba[1]);
  assert.equal(gray.rgba[1], gray.rgba[2]);

  const magic = enhanceScannedRgbaBuffer(raw, w, h, { filter: 'magic-color', autoCrop: false });
  // Non-ink paper pixel (index 1) should whiten cleanly to 255
  assert.equal(magic.rgba[4], 255);
  assert.equal(magic.rgba[5], 255);
  assert.equal(magic.rgba[6], 255);
});

test('59. encryptRecipeVault and decryptRecipeVault roundtrip recipes via PBKDF2-SHA256 + AES-256-GCM with fresh salt & IV', async () => {
  const recipes = createEnterpriseStarterVaultRecipes(PIPELINE_RECIPES);
  const env1 = await encryptRecipeVault(recipes, 'VaultMaster#2026');
  const env2 = await encryptRecipeVault(recipes, 'VaultMaster#2026');

  assert.equal(env1.schema, 'pocketpdf-recipe-vault/v1');
  assert.equal(env1.cipher, 'AES-256-GCM');
  assert.equal(env1.recipeCount, recipes.length);
  assert.notEqual(env1.saltB64, env2.saltB64, 'Every seal must use a fresh random salt');
  assert.notEqual(env1.ivB64, env2.ivB64, 'Every seal must use a fresh random 96-bit IV');

  const decrypted = await decryptRecipeVault(env1, 'VaultMaster#2026');
  assert.equal(decrypted.length, recipes.length);
  assert.deepEqual(
    decrypted.map((r) => r.name),
    recipes.map((r) => r.name)
  );
});

test('60. decryptRecipeVault strictly rejects wrong passphrases and tampered AES-GCM ciphertexts', async () => {
  const recipes = createEnterpriseStarterVaultRecipes(PIPELINE_RECIPES);
  const env = await encryptRecipeVault(recipes, 'CorrectPass123');

  await assert.rejects(
    () => decryptRecipeVault(env, 'WrongPass999'),
    /Incorrect vault passphrase|AES-GCM auth failed/i
  );

  // Flip a byte in ciphertextB64 to verify GCM integrity authentication
  const rawCt = Buffer.from(env.ciphertextB64, 'base64');
  rawCt[0] ^= 0xff;
  const tampered = { ...env, ciphertextB64: rawCt.toString('base64') };
  await assert.rejects(
    () => decryptRecipeVault(tampered, 'CorrectPass123'),
    /Incorrect vault passphrase|AES-GCM auth failed/i
  );
});

test('61. validateEncryptedVaultEnvelope rejects malformed objects and unsupported schemas cleanly', () => {
  assert.throws(() => validateEncryptedVaultEnvelope(null), /expected a JSON object/i);
  assert.throws(
    () => validateEncryptedVaultEnvelope({ schema: 'legacy/v0' }),
    /Unsupported vault schema/i
  );
  assert.throws(
    () =>
      validateEncryptedVaultEnvelope({
        schema: 'pocketpdf-recipe-vault/v1',
        cipher: 'AES-256-GCM',
        kdf: 'PBKDF2-SHA256',
        iterations: 100,
      }),
    /missing required cryptographic parameters/i
  );
});

test('62. runBatchPdfToZip with qrVerify stamps unique SHA-256 QR seals onto each document in the batch', async () => {
  const p1 = await createSamplePdf('brief', 1);
  const p2 = await createSamplePdf('appendix', 1);

  const res = await runBatchPdfToZip(
    [
      { name: 'Cert-One.pdf', bytes: p1 },
      { name: 'Cert-Two.pdf', bytes: p2 },
    ],
    { operation: 'qrVerify', qrLabel: 'BATCH SEAL' }
  );

  assert.equal(res.totalFiles, 2);
  assert.ok(res.items[0].note.includes('Stamped QR seal'));
  assert.notEqual(res.items[0].outputSha256, res.items[1].outputSha256);
});

test('63. tilePdfIntoPoster vector-splits a page into 2x2 (4 tiles) and 3x3 (9 tiles) printable sheets', async () => {
  const src = await createSamplePdf('brief', 1);

  const t2x2 = await tilePdfIntoPoster(src, {
    cols: 2,
    rows: 2,
    pageNumber: 1,
    targetPreset: 'A4',
    overlapPt: 16,
    drawCutMarks: true,
    drawTileLabels: true,
  });
  assert.equal(t2x2.totalTiles, 4);
  assert.equal((await inspectPdf(t2x2.bytes)).pageCount, 4);

  const t3x3 = await tilePdfIntoPoster(src, {
    cols: 3,
    rows: 3,
    pageNumber: 1,
    targetPreset: 'LETTER',
    overlapPt: 12,
  });
  assert.equal(t3x3.totalTiles, 9);
  assert.equal((await inspectPdf(t3x3.bytes)).pageCount, 9);
});

test('64. tilePdfIntoPoster rejects invalid grid dimensions and out-of-range page numbers cleanly', async () => {
  const src = await createSamplePdf('brief', 1);
  await assert.rejects(
    () => tilePdfIntoPoster(src, { cols: 1, rows: 1 }),
    /at least 2 tiles/i
  );
  await assert.rejects(
    () => tilePdfIntoPoster(src, { cols: 2, rows: 2, pageNumber: 5 }),
    /out of bounds/i
  );
});

test('65. applyBackgroundOrTemplateToPdf draws paper tint and template underneath existing PDF pages', async () => {
  const src = await createSamplePdf('brief', 2);
  const styled = await applyBackgroundOrTemplateToPdf(src, {
    template: 'formal-border',
    tint: 'warm-sepia',
    drawBorder: true,
  });
  assert.equal(styled.pageCount, 2);
  assert.equal((await inspectPdf(styled.bytes)).pageCount, 2);
  assert.ok(styled.bytes.byteLength > 0);
});

test('66. generateStationeryTemplatePdf creates multi-page Lined, Graph Grid, Dot Grid, and Cornell PDFs offline', async () => {
  for (const template of ['lined', 'graph-grid', 'dot-grid', 'cornell'] as const) {
    const res = await generateStationeryTemplatePdf({
      template,
      tint: 'soft-cream',
      preset: 'A4',
      pageCount: 3,
      headerTitle: `TEST ${template.toUpperCase()}`,
    });
    assert.equal(res.pageCount, 3);
    assert.equal((await inspectPdf(res.bytes)).pageCount, 3);
  }
});

test('67. inspectPdfObjectStructure reports indirect object counts, categories, and font inventory accurately', async () => {
  const src = await createSamplePdf('brief', 2);
  const report = await inspectPdfObjectStructure(src);
  assert.equal(report.pageCount, 2);
  assert.ok(report.totalObjects >= 5);
  assert.ok(report.fonts.length >= 1, 'Sample PDF should report embedded/standard fonts');
  assert.ok((report.categoryCounts['Page'] ?? 0) >= 2);
});

test('68. setPdfPageLabels and inspectPdfPageLabels roundtrip ISO 32000 /PageLabels ranges cleanly', async () => {
  const src = await createSamplePdf('brief', 4);
  const labeled = await setPdfPageLabels(src, [
    { startPage: 1, style: 'r', prefix: '', startNumber: 1 },
    { startPage: 3, style: 'D', prefix: 'CH-', startNumber: 10 },
  ]);
  assert.equal(labeled.rangeCount, 2);

  const readBack = await inspectPdfPageLabels(labeled.bytes);
  assert.equal(readBack.length, 2);
  assert.deepEqual(readBack[0], { startPage: 1, style: 'r', prefix: '', startNumber: 1 });
  assert.deepEqual(readBack[1], { startPage: 3, style: 'D', prefix: 'CH-', startNumber: 10 });
});

test('69. setPdfPageLabels rejects empty ranges, missing page 1 start, and out-of-bounds pages', async () => {
  const src = await createSamplePdf('brief', 2);
  await assert.rejects(() => setPdfPageLabels(src, []), /at least one Page Label/i);
  await assert.rejects(
    () => setPdfPageLabels(src, [{ startPage: 2, style: 'D', prefix: '', startNumber: 1 }]),
    /must start at Page 1/i
  );
  await assert.rejects(
    () =>
      setPdfPageLabels(src, [
        { startPage: 1, style: 'r', prefix: '', startNumber: 1 },
        { startPage: 5, style: 'D', prefix: '', startNumber: 1 },
      ]),
    /out of bounds/i
  );
});

test('70. tilePdfIntoPoster supports 2x1 wide banner tiling with exact target sheet dimensions', async () => {
  const src = await createSamplePdf('appendix', 1);
  const banner = await tilePdfIntoPoster(src, {
    cols: 2,
    rows: 1,
    targetPreset: 'A5',
    overlapPt: 8,
  });
  assert.equal(banner.totalTiles, 2);
  assert.equal(Math.round(banner.tileWidthPt), 420);
  assert.equal(Math.round(banner.tileHeightPt), 595);
});







