#!/usr/bin/env node
/**
 * PocketPDF CLI v2.0.0 — 100% Offline PDF Swiss Army Knife for Termux ARM64 & Desktop Node.js
 * Zero uploads, zero Docker, zero Java. Powered by pdf-lib + node:crypto.
 */

import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';

const PAGE_SIZE_PRESETS = {
  A4: { width: 595.28, height: 841.89 },
  LETTER: { width: 612, height: 792 },
  LEGAL: { width: 612, height: 1008 },
  A5: { width: 419.53, height: 595.28 },
};

function sha256(bytes) {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

function formatBytes(bytes) {
  const abs = Math.abs(bytes);
  const sign = bytes < 0 ? '-' : '';
  if (abs < 1024) return `${sign}${abs} B`;
  if (abs < 1024 * 1024) return `${sign}${(abs / 1024).toFixed(1)} KB`;
  return `${sign}${(abs / (1024 * 1024)).toFixed(2)} MB`;
}

function hasDrawableContent(page) {
  try {
    return page.node.Contents() !== undefined;
  } catch {
    return false;
  }
}

function parsePageRange(expr, totalPages) {
  const cleaned = String(expr || '').trim();
  if (!cleaned) throw new Error('Page range cannot be empty (e.g. "1-2, 4").');
  const indices = [];
  for (const token of cleaned.split(',').map((t) => t.trim()).filter(Boolean)) {
    if (token.includes('-')) {
      const [a, b] = token.split('-').map((p) => p.trim());
      if (!/^\d+$/.test(a) || !/^\d+$/.test(b)) {
        throw new Error(`Invalid range "${token}".`);
      }
      const start = Number.parseInt(a, 10);
      const end = Number.parseInt(b, 10);
      if (start < 1 || end < 1 || start > totalPages || end > totalPages) {
        throw new Error(`Range "${token}" out of bounds (1-${totalPages}).`);
      }
      if (start <= end) {
        for (let p = start; p <= end; p += 1) indices.push(p - 1);
      } else {
        for (let p = start; p >= end; p -= 1) indices.push(p - 1);
      }
    } else {
      if (!/^\d+$/.test(token)) throw new Error(`Invalid page "${token}".`);
      const p = Number.parseInt(token, 10);
      if (p < 1 || p > totalPages) throw new Error(`Page ${p} out of bounds (1-${totalPages}).`);
      indices.push(p - 1);
    }
  }
  if (indices.length === 0) throw new Error('No pages selected.');
  return indices;
}

function readMeta(doc) {
  const clean = (v) => (v && v.trim().length > 0 ? v.trim() : null);
  const cDate = doc.getCreationDate();
  const mDate = doc.getModificationDate();
  return {
    title: clean(doc.getTitle()),
    author: clean(doc.getAuthor()),
    subject: clean(doc.getSubject()),
    creator: clean(doc.getCreator()),
    producer: clean(doc.getProducer()),
    keywords: clean(doc.getKeywords()),
    creationDate: cDate ? cDate.toISOString() : null,
    modificationDate: mDate ? mDate.toISOString() : null,
  };
}

function concatBuffers(buffers) {
  const total = buffers.reduce((s, b) => s + b.byteLength, 0);
  const combined = new Uint8Array(total);
  let off = 0;
  for (const b of buffers) {
    combined.set(b, off);
    off += b.byteLength;
  }
  return combined;
}

function printHelp() {
  console.log(`PocketPDF CLI v2.0.0 — 100% Offline Zero-Upload PDF Toolkit (Termux ARM64 & Node.js)

Usage:
  node cli.mjs merge <out.pdf> <a.pdf> <b.pdf> [more.pdf...]
  node cli.mjs toc-merge <out.pdf> <a.pdf> <b.pdf> [more.pdf...]
  node cli.mjs split <input.pdf> "<range>" <out.pdf>
  node cli.mjs split-size <input.pdf> <maxKB> <outDir>
  node cli.mjs split-spreads <input.pdf> <out.pdf>
  node cli.mjs interleave <front.pdf> <back.pdf> <out.pdf> [--reverse-back]
  node cli.mjs rotate <input.pdf> <90|180|270> <out.pdf>
  node cli.mjs watermark <input.pdf> "<text>" <out.pdf>
  node cli.mjs bates <input.pdf> <prefix> <startNum> <out.pdf>
  node cli.mjs resize <input.pdf> <A4|LETTER|LEGAL|A5> <out.pdf>
  node cli.mjs nup <input.pdf> <2|4> <out.pdf>
  node cli.mjs scrub <input.pdf> <out.pdf>
  node cli.mjs optimize <input.pdf> <out.pdf>
  node cli.mjs inspect <input.pdf>
  node cli.mjs --help

Examples:
  node cli.mjs toc-merge binder.pdf cover.pdf contract.pdf appendix.pdf
  node cli.mjs bates exhibits.pdf "EX-" 100 exhibits-bates.pdf
  node cli.mjs resize scan.pdf A4 scan-a4.pdf
  node cli.mjs nup slides.pdf 4 slides-4up.pdf
  node cli.mjs interleave fronts.pdf backs.pdf duplex.pdf --reverse-back
  node cli.mjs split-size large.pdf 200 ./portal-chunks
  node cli.mjs split-spreads book-scan.pdf book-mobile.pdf`);
}

function printReceipt(op, inputBytes, outputBytes, inputHash, outputHash, ms) {
  const delta = outputBytes - inputBytes;
  const pct = inputBytes > 0 ? ((delta / inputBytes) * 100).toFixed(2) : '0.00';
  console.log(`\n[PocketPDF Local Receipt — ${op}]`);
  console.log(`  Execution : 100% Local (0 network calls, ${ms.toFixed(1)} ms)`);
  console.log(`  Size      : ${formatBytes(inputBytes)} -> ${formatBytes(outputBytes)} (${delta >= 0 ? '+' : ''}${pct}%)`);
  console.log(`  In SHA256 : ${inputHash}`);
  console.log(`  Out SHA256: ${outputHash}`);
}

async function readPdfBytes(filePath) {
  const buf = await fs.readFile(path.resolve(filePath));
  return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
}

async function writePdfBytes(filePath, bytes) {
  const resolved = path.resolve(filePath);
  await fs.mkdir(path.dirname(resolved), { recursive: true });
  await fs.writeFile(resolved, bytes);
  return resolved;
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    printHelp();
    process.exit(0);
  }

  const [command, ...rest] = args;
  const t0 = performance.now();

  switch (command) {
    case 'merge': {
      if (rest.length < 3) {
        throw new Error('Usage: node cli.mjs merge <out.pdf> <a.pdf> <b.pdf> [more.pdf...]');
      }
      const [outPath, ...inPaths] = rest;
      const buffers = await Promise.all(inPaths.map(readPdfBytes));
      const merged = await PDFDocument.create();
      for (const buf of buffers) {
        const src = await PDFDocument.load(buf, { updateMetadata: false });
        const pages = await merged.copyPages(src, src.getPageIndices());
        for (const p of pages) merged.addPage(p);
      }
      const outBytes = await merged.save();
      const savedPath = await writePdfBytes(outPath, outBytes);
      const combined = concatBuffers(buffers);
      console.log(`Merged ${inPaths.length} files (${merged.getPageCount()} pages) -> ${savedPath}`);
      printReceipt('merge', combined.byteLength, outBytes.byteLength, sha256(combined), sha256(outBytes), performance.now() - t0);
      break;
    }

    case 'toc-merge': {
      if (rest.length < 3) {
        throw new Error('Usage: node cli.mjs toc-merge <out.pdf> <a.pdf> <b.pdf> [more.pdf...]');
      }
      const [outPath, ...inPaths] = rest;
      const buffers = await Promise.all(inPaths.map(readPdfBytes));
      const loaded = [];
      for (let i = 0; i < inPaths.length; i += 1) {
        const doc = await PDFDocument.load(buffers[i], { updateMetadata: false });
        const title = path.basename(inPaths[i]).replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim() || `Document ${i + 1}`;
        loaded.push({ title, doc, pageCount: doc.getPageCount() });
      }
      const entriesPerPage = 24;
      const tocPageCount = Math.max(1, Math.ceil(loaded.length / entriesPerPage));
      const entries = [];
      let runningPage = tocPageCount + 1;
      loaded.forEach((item, idx) => {
        entries.push({ index: idx + 1, title: item.title, startPage: runningPage, pageCount: item.pageCount });
        runningPage += item.pageCount;
      });
      const totalPages = runningPage - 1;
      const outDoc = await PDFDocument.create();
      const bold = await outDoc.embedFont(StandardFonts.HelveticaBold);
      const regular = await outDoc.embedFont(StandardFonts.Helvetica);
      const mono = await outDoc.embedFont(StandardFonts.Courier);
      const { width: pageW, height: pageH } = PAGE_SIZE_PRESETS.A4;
      const marginX = 48;

      for (let t = 0; t < tocPageCount; t += 1) {
        const tocPage = outDoc.addPage([pageW, pageH]);
        const slice = entries.slice(t * entriesPerPage, (t + 1) * entriesPerPage);
        tocPage.drawRectangle({ x: marginX, y: pageH - 54, width: pageW - marginX * 2, height: 3.5, color: rgb(0, 0.55, 0.72) });
        tocPage.drawText(tocPageCount > 1 ? `Table of Contents (${t + 1}/${tocPageCount})` : 'Table of Contents', {
          x: marginX,
          y: pageH - 92,
          size: 22,
          font: bold,
          color: rgb(0.06, 0.09, 0.16),
        });
        tocPage.drawText(`${loaded.length} merged documents · ${totalPages} total pages · PocketPDF CLI`, {
          x: marginX,
          y: pageH - 114,
          size: 10,
          font: regular,
          color: rgb(0.35, 0.42, 0.52),
        });
        let rowY = pageH - 168;
        for (const entry of slice) {
          const num = `${String(entry.index).padStart(2, '0')}.`;
          const pageLabel = `Page ${entry.startPage} (${entry.pageCount}p)`;
          const pw = mono.widthOfTextAtSize(pageLabel, 10);
          tocPage.drawText(num, { x: marginX, y: rowY, size: 11, font: mono, color: rgb(0, 0.48, 0.65) });
          tocPage.drawText(entry.title.slice(0, 54), { x: marginX + 28, y: rowY, size: 11.5, font: regular, color: rgb(0.1, 0.14, 0.22) });
          tocPage.drawText(pageLabel, { x: pageW - marginX - pw, y: rowY, size: 10, font: mono, color: rgb(0.18, 0.24, 0.34) });
          rowY -= 26;
        }
      }

      for (const item of loaded) {
        const pages = await outDoc.copyPages(item.doc, item.doc.getPageIndices());
        for (const p of pages) outDoc.addPage(p);
      }

      const outBytes = await outDoc.save();
      const savedPath = await writePdfBytes(outPath, outBytes);
      const combined = concatBuffers(buffers);
      console.log(`Merged ${inPaths.length} files with ${tocPageCount} TOC page(s) (${totalPages} total pages) -> ${savedPath}`);
      printReceipt('toc-merge', combined.byteLength, outBytes.byteLength, sha256(combined), sha256(outBytes), performance.now() - t0);
      break;
    }

    case 'split': {
      if (rest.length !== 3) {
        throw new Error('Usage: node cli.mjs split <input.pdf> "<range>" <out.pdf>');
      }
      const [inPath, rangeExpr, outPath] = rest;
      const inBytes = await readPdfBytes(inPath);
      const src = await PDFDocument.load(inBytes, { updateMetadata: false });
      const indices = parsePageRange(rangeExpr, src.getPageCount());
      const out = await PDFDocument.create();
      const pages = await out.copyPages(src, indices);
      for (const p of pages) out.addPage(p);
      const outBytes = await out.save();
      const savedPath = await writePdfBytes(outPath, outBytes);
      console.log(`Extracted ${indices.length} page(s) [${rangeExpr}] -> ${savedPath}`);
      printReceipt('split', inBytes.byteLength, outBytes.byteLength, sha256(inBytes), sha256(outBytes), performance.now() - t0);
      break;
    }

    case 'split-size': {
      if (rest.length !== 3) {
        throw new Error('Usage: node cli.mjs split-size <input.pdf> <maxKB> <outDir>');
      }
      const [inPath, maxKbRaw, outDir] = rest;
      const maxKb = Number(maxKbRaw);
      if (!Number.isFinite(maxKb) || maxKb < 2) {
        throw new Error('maxKB must be a number >= 2.');
      }
      const maxBytes = Math.round(maxKb * 1024);
      const inBytes = await readPdfBytes(inPath);
      const src = await PDFDocument.load(inBytes, { updateMetadata: false });
      const total = src.getPageCount();
      const baseName = path.basename(inPath).replace(/\.pdf$/i, '');

      const buildSubset = async (indices) => {
        const chunkDoc = await PDFDocument.create();
        const copied = await chunkDoc.copyPages(src, indices);
        for (const p of copied) chunkDoc.addPage(p);
        return chunkDoc.save({ useObjectStreams: true, addDefaultPage: false });
      };

      let cursor = 0;
      let part = 1;
      let totalOutBytes = 0;
      const resolvedDir = path.resolve(outDir);
      await fs.mkdir(resolvedDir, { recursive: true });

      while (cursor < total) {
        const currentIndices = [cursor];
        let currentBytes = await buildSubset(currentIndices);
        cursor += 1;

        while (cursor < total) {
          const nextIndices = [...currentIndices, cursor];
          const nextBytes = await buildSubset(nextIndices);
          if (nextBytes.byteLength <= maxBytes) {
            currentIndices.push(cursor);
            currentBytes = nextBytes;
            cursor += 1;
          } else {
            break;
          }
        }

        const outFile = path.join(resolvedDir, `${baseName}-part-${part}.pdf`);
        await fs.writeFile(outFile, currentBytes);
        totalOutBytes += currentBytes.byteLength;
        console.log(
          `  Part ${part}: pages ${currentIndices[0] + 1}-${currentIndices[currentIndices.length - 1] + 1} (${formatBytes(currentBytes.byteLength)}) -> ${outFile}`
        );
        part += 1;
      }

      console.log(`Split into ${part - 1} chunk(s) targeting <= ${maxKb} KB in ${resolvedDir} (${(performance.now() - t0).toFixed(1)} ms, total ${formatBytes(totalOutBytes)})`);
      break;
    }

    case 'split-spreads': {
      if (rest.length !== 2) {
        throw new Error('Usage: node cli.mjs split-spreads <input.pdf> <out.pdf>');
      }
      const [inPath, outPath] = rest;
      const inBytes = await readPdfBytes(inPath);
      const src = await PDFDocument.load(inBytes, { updateMetadata: false });
      const srcPages = src.getPages();
      const hasAnyWide = srcPages.some((p) => {
        const { width, height } = p.getSize();
        return width > height;
      });
      const outDoc = await PDFDocument.create();

      for (let i = 0; i < srcPages.length; i += 1) {
        const srcPage = srcPages[i];
        const { width, height } = srcPage.getSize();
        if (hasAnyWide && width <= height) {
          const [copied] = await outDoc.copyPages(src, [i]);
          outDoc.addPage(copied);
          continue;
        }
        const halfW = width / 2;
        if (!hasDrawableContent(srcPage)) {
          outDoc.addPage([halfW, height]);
          outDoc.addPage([halfW, height]);
          continue;
        }
        const left = await outDoc.embedPage(srcPage, { left: 0, right: halfW, bottom: 0, top: height });
        const leftPage = outDoc.addPage([halfW, height]);
        leftPage.drawPage(left, { x: 0, y: 0, width: halfW, height });

        const right = await outDoc.embedPage(srcPage, { left: halfW, right: width, bottom: 0, top: height });
        const rightPage = outDoc.addPage([halfW, height]);
        rightPage.drawPage(right, { x: 0, y: 0, width: halfW, height });
      }

      const outBytes = await outDoc.save();
      const savedPath = await writePdfBytes(outPath, outBytes);
      console.log(`Split spreads (${srcPages.length} -> ${outDoc.getPageCount()} pages) -> ${savedPath}`);
      printReceipt('split-spreads', inBytes.byteLength, outBytes.byteLength, sha256(inBytes), sha256(outBytes), performance.now() - t0);
      break;
    }

    case 'interleave': {
      const reverseBack = rest.includes('--reverse-back');
      const positional = rest.filter((a) => a !== '--reverse-back');
      if (positional.length !== 3) {
        throw new Error('Usage: node cli.mjs interleave <front.pdf> <back.pdf> <out.pdf> [--reverse-back]');
      }
      const [frontPath, backPath, outPath] = positional;
      const [frontBytes, backBytes] = await Promise.all([readPdfBytes(frontPath), readPdfBytes(backPath)]);
      const frontDoc = await PDFDocument.load(frontBytes, { updateMetadata: false });
      const backDoc = await PDFDocument.load(backBytes, { updateMetadata: false });
      const outDoc = await PDFDocument.create();

      const fIdx = frontDoc.getPageIndices();
      const bIdx = reverseBack ? [...backDoc.getPageIndices()].reverse() : backDoc.getPageIndices();
      const fPages = await outDoc.copyPages(frontDoc, fIdx);
      const bPages = await outDoc.copyPages(backDoc, bIdx);

      const maxLen = Math.max(fPages.length, bPages.length);
      for (let i = 0; i < maxLen; i += 1) {
        if (i < fPages.length) outDoc.addPage(fPages[i]);
        if (i < bPages.length) outDoc.addPage(bPages[i]);
      }

      const outBytes = await outDoc.save();
      const savedPath = await writePdfBytes(outPath, outBytes);
      const combined = concatBuffers([frontBytes, backBytes]);
      console.log(`Interleaved ${fPages.length}+${bPages.length} pages${reverseBack ? ' (back reversed)' : ''} -> ${savedPath}`);
      printReceipt('interleave', combined.byteLength, outBytes.byteLength, sha256(combined), sha256(outBytes), performance.now() - t0);
      break;
    }

    case 'bates': {
      if (rest.length !== 4) {
        throw new Error('Usage: node cli.mjs bates <input.pdf> <prefix> <startNum> <out.pdf>');
      }
      const [inPath, prefix, startRaw, outPath] = rest;
      const startNum = Math.max(0, Number.parseInt(startRaw, 10) || 1);
      const inBytes = await readPdfBytes(inPath);
      const doc = await PDFDocument.load(inBytes, { updateMetadata: false });
      const font = await doc.embedFont(StandardFonts.CourierBold);
      const fontSize = 10;
      const digits = 6;
      const marginX = 32;
      const marginY = 22;

      doc.getPages().forEach((page, idx) => {
        const stamp = `${prefix}${String(startNum + idx).padStart(digits, '0')}`;
        const { width } = page.getSize();
        const textW = font.widthOfTextAtSize(stamp, fontSize);
        const textH = font.heightAtSize(fontSize);
        const x = width - marginX - textW;
        const y = marginY;
        page.drawRectangle({
          x: x - 5,
          y: y - 3,
          width: textW + 10,
          height: textH + 6,
          color: rgb(0.97, 0.98, 0.99),
          borderColor: rgb(0.76, 0.81, 0.87),
          borderWidth: 0.6,
          opacity: 0.92,
        });
        page.drawText(stamp, { x, y, size: fontSize, font, color: rgb(0.08, 0.12, 0.2) });
      });

      const outBytes = await doc.save();
      const savedPath = await writePdfBytes(outPath, outBytes);
      console.log(`Stamped Bates IDs (${prefix}${String(startNum).padStart(digits, '0')}..) across ${doc.getPageCount()} pages -> ${savedPath}`);
      printReceipt('bates', inBytes.byteLength, outBytes.byteLength, sha256(inBytes), sha256(outBytes), performance.now() - t0);
      break;
    }

    case 'resize': {
      if (rest.length !== 3) {
        throw new Error('Usage: node cli.mjs resize <input.pdf> <A4|LETTER|LEGAL|A5> <out.pdf>');
      }
      const [inPath, presetRaw, outPath] = rest;
      const presetKey = presetRaw.toUpperCase();
      const target = PAGE_SIZE_PRESETS[presetKey];
      if (!target) {
        throw new Error(`Unsupported preset "${presetRaw}". Choose A4, LETTER, LEGAL, or A5.`);
      }
      const inBytes = await readPdfBytes(inPath);
      const src = await PDFDocument.load(inBytes, { updateMetadata: false });
      const outDoc = await PDFDocument.create();

      for (const srcPage of src.getPages()) {
        const { width: srcW, height: srcH } = srcPage.getSize();
        const outPage = outDoc.addPage([target.width, target.height]);
        if (srcW <= 0 || srcH <= 0 || !hasDrawableContent(srcPage)) continue;
        const embedded = await outDoc.embedPage(srcPage);
        const scale = Math.min(target.width / srcW, target.height / srcH);
        const drawW = srcW * scale;
        const drawH = srcH * scale;
        outPage.drawPage(embedded, {
          x: (target.width - drawW) / 2,
          y: (target.height - drawH) / 2,
          width: drawW,
          height: drawH,
        });
      }

      const outBytes = await outDoc.save();
      const savedPath = await writePdfBytes(outPath, outBytes);
      console.log(`Resized ${outDoc.getPageCount()} page(s) to ${presetKey} -> ${savedPath}`);
      printReceipt('resize', inBytes.byteLength, outBytes.byteLength, sha256(inBytes), sha256(outBytes), performance.now() - t0);
      break;
    }

    case 'nup': {
      if (rest.length !== 3) {
        throw new Error('Usage: node cli.mjs nup <input.pdf> <2|4> <out.pdf>');
      }
      const [inPath, countRaw, outPath] = rest;
      const pagesPerSheet = Number.parseInt(countRaw, 10);
      if (pagesPerSheet !== 2 && pagesPerSheet !== 4) {
        throw new Error('N-Up pagesPerSheet must be 2 or 4.');
      }
      const inBytes = await readPdfBytes(inPath);
      const src = await PDFDocument.load(inBytes, { updateMetadata: false });
      const srcPages = src.getPages();
      const outDoc = await PDFDocument.create();

      const sheetW = pagesPerSheet === 2 ? PAGE_SIZE_PRESETS.A4.height : PAGE_SIZE_PRESETS.A4.width;
      const sheetH = pagesPerSheet === 2 ? PAGE_SIZE_PRESETS.A4.width : PAGE_SIZE_PRESETS.A4.height;
      const cols = 2;
      const rows = pagesPerSheet === 2 ? 1 : 2;
      const margin = 24;
      const gutter = 16;
      const cellW = (sheetW - margin * 2 - gutter * (cols - 1)) / cols;
      const cellH = (sheetH - margin * 2 - gutter * (rows - 1)) / rows;

      for (let i = 0; i < srcPages.length; i += pagesPerSheet) {
        const sheet = outDoc.addPage([sheetW, sheetH]);
        const group = srcPages.slice(i, i + pagesPerSheet);
        for (let slot = 0; slot < group.length; slot += 1) {
          const srcPage = group[slot];
          const col = slot % cols;
          const rowFromTop = Math.floor(slot / cols);
          const cellX = margin + col * (cellW + gutter);
          const cellY = sheetH - margin - (rowFromTop + 1) * cellH - rowFromTop * gutter;
          sheet.drawRectangle({ x: cellX, y: cellY, width: cellW, height: cellH, borderColor: rgb(0.84, 0.87, 0.91), borderWidth: 0.6 });
          if (!hasDrawableContent(srcPage)) continue;
          const { width: srcW, height: srcH } = srcPage.getSize();
          if (srcW <= 0 || srcH <= 0) continue;
          const embedded = await outDoc.embedPage(srcPage);
          const scale = Math.min((cellW - 8) / srcW, (cellH - 8) / srcH);
          const drawW = srcW * scale;
          const drawH = srcH * scale;
          sheet.drawPage(embedded, {
            x: cellX + (cellW - drawW) / 2,
            y: cellY + (cellH - drawH) / 2,
            width: drawW,
            height: drawH,
          });
        }
      }

      const outBytes = await outDoc.save();
      const savedPath = await writePdfBytes(outPath, outBytes);
      console.log(`Created ${pagesPerSheet}-Up layout (${srcPages.length} pages -> ${outDoc.getPageCount()} sheets) -> ${savedPath}`);
      printReceipt('nup', inBytes.byteLength, outBytes.byteLength, sha256(inBytes), sha256(outBytes), performance.now() - t0);
      break;
    }

    case 'rotate': {
      if (rest.length !== 3) {
        throw new Error('Usage: node cli.mjs rotate <input.pdf> <90|180|270> <out.pdf>');
      }
      const [inPath, degRaw, outPath] = rest;
      const deg = Number.parseInt(degRaw, 10);
      if (![90, 180, 270].includes(deg)) {
        throw new Error('Degrees must be 90, 180, or 270.');
      }
      const inBytes = await readPdfBytes(inPath);
      const doc = await PDFDocument.load(inBytes, { updateMetadata: false });
      for (const page of doc.getPages()) {
        page.setRotation(degrees((page.getRotation().angle + deg) % 360));
      }
      const outBytes = await doc.save();
      const savedPath = await writePdfBytes(outPath, outBytes);
      console.log(`Rotated ${doc.getPageCount()} page(s) by ${deg}° -> ${savedPath}`);
      printReceipt('rotate', inBytes.byteLength, outBytes.byteLength, sha256(inBytes), sha256(outBytes), performance.now() - t0);
      break;
    }

    case 'watermark': {
      if (rest.length !== 3) {
        throw new Error('Usage: node cli.mjs watermark <input.pdf> "<text>" <out.pdf>');
      }
      const [inPath, text, outPath] = rest;
      if (!text.trim()) throw new Error('Watermark text cannot be empty.');
      const inBytes = await readPdfBytes(inPath);
      const doc = await PDFDocument.load(inBytes, { updateMetadata: false });
      const font = await doc.embedFont(StandardFonts.HelveticaBold);
      const fontSize = 48;
      const angle = 45;
      const radians = (angle * Math.PI) / 180;
      const textWidth = font.widthOfTextAtSize(text, fontSize);
      const textHeight = font.heightAtSize(fontSize);

      for (const page of doc.getPages()) {
        const { width, height } = page.getSize();
        const x = width / 2 - (textWidth / 2) * Math.cos(radians) + (textHeight / 2) * Math.sin(radians);
        const y = height / 2 - (textWidth / 2) * Math.sin(radians) - (textHeight / 2) * Math.cos(radians);
        page.drawText(text, {
          x,
          y,
          size: fontSize,
          font,
          color: rgb(0.15, 0.25, 0.35),
          opacity: 0.22,
          rotate: degrees(angle),
        });
      }
      const outBytes = await doc.save();
      const savedPath = await writePdfBytes(outPath, outBytes);
      console.log(`Watermarked ${doc.getPageCount()} page(s) with "${text}" -> ${savedPath}`);
      printReceipt('watermark', inBytes.byteLength, outBytes.byteLength, sha256(inBytes), sha256(outBytes), performance.now() - t0);
      break;
    }

    case 'scrub': {
      if (rest.length !== 2) {
        throw new Error('Usage: node cli.mjs scrub <input.pdf> <out.pdf>');
      }
      const [inPath, outPath] = rest;
      const inBytes = await readPdfBytes(inPath);
      const src = await PDFDocument.load(inBytes, { updateMetadata: false });
      const before = readMeta(src);
      const clean = await PDFDocument.create();
      const pages = await clean.copyPages(src, src.getPageIndices());
      for (const p of pages) clean.addPage(p);
      clean.setTitle('');
      clean.setAuthor('');
      clean.setSubject('');
      clean.setCreator('');
      clean.setProducer('');
      clean.setKeywords([]);
      const infoRef = clean.context.trailerInfo.Info;
      if (infoRef) {
        clean.context.delete(infoRef);
        delete clean.context.trailerInfo.Info;
      }
      const outBytes = await clean.save({ updateFieldAppearances: false, useObjectStreams: true });
      const savedPath = await writePdfBytes(outPath, outBytes);
      const stripped = Object.entries(before)
        .filter(([, v]) => v !== null)
        .map(([k]) => k);
      console.log(`Scrubbed ${stripped.length} metadata field(s) (${stripped.join(', ') || 'none found'}) -> ${savedPath}`);
      printReceipt('scrub', inBytes.byteLength, outBytes.byteLength, sha256(inBytes), sha256(outBytes), performance.now() - t0);
      break;
    }

    case 'optimize': {
      if (rest.length !== 2) {
        throw new Error('Usage: node cli.mjs optimize <input.pdf> <out.pdf>');
      }
      const [inPath, outPath] = rest;
      const inBytes = await readPdfBytes(inPath);
      const doc = await PDFDocument.load(inBytes, { updateMetadata: false });
      const outBytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
      const savedPath = await writePdfBytes(outPath, outBytes);
      console.log(`Optimized PDF with object streams -> ${savedPath}`);
      printReceipt('optimize', inBytes.byteLength, outBytes.byteLength, sha256(inBytes), sha256(outBytes), performance.now() - t0);
      break;
    }

    case 'inspect': {
      if (rest.length !== 1) {
        throw new Error('Usage: node cli.mjs inspect <input.pdf>');
      }
      const [inPath] = rest;
      const inBytes = await readPdfBytes(inPath);
      const doc = await PDFDocument.load(inBytes, { updateMetadata: false });
      const meta = readMeta(doc);
      console.log(`PocketPDF Inspection Report: ${path.basename(inPath)}`);
      console.log(`  Pages      : ${doc.getPageCount()}`);
      console.log(`  Size       : ${formatBytes(inBytes.byteLength)} (${inBytes.byteLength} bytes)`);
      console.log(`  SHA-256    : ${sha256(inBytes)}`);
      console.log('  Metadata   :');
      for (const [key, value] of Object.entries(meta)) {
        console.log(`    ${key.padEnd(17)}: ${value ?? '(empty)'}`);
      }
      break;
    }

    default:
      throw new Error(`Unknown command "${command}". Run "node cli.mjs --help" for usage.`);
  }
}

main().catch((err) => {
  console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
