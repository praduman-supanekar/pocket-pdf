#!/usr/bin/env node
/**
 * PocketPDF CLI v3.5.0 — 100% Offline PDF Swiss Army Knife for Termux ARM64 & Desktop Node.js
 * Zero uploads, zero Docker, zero Java. Powered by pdf-lib + QPDF WASM + fflate + Web Crypto.
 */

import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import zlib from 'node:zlib';
import { zipSync } from 'fflate';
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFRawStream, PDFRef, PDFStream, StandardFonts, degrees, rgb } from 'pdf-lib';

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
  console.log(`PocketPDF CLI v3.5.0 — 100% Offline Zero-Upload PDF Toolkit (Termux ARM64 & Node.js)

Usage:
  node cli.mjs merge <out.pdf> <a.pdf> <b.pdf> [more.pdf...]
  node cli.mjs toc-merge <out.pdf> <a.pdf> <b.pdf> [more.pdf...]
  node cli.mjs batch-zip <scrub|watermark|bates|rotate|optimize> <out.zip> <a.pdf> [more.pdf...] [--text=CONFIDENTIAL] [--prefix=EX-] [--continuous] [--deg=90]
  node cli.mjs split <input.pdf> "<range>" <out.pdf>
  node cli.mjs split-size <input.pdf> <maxKB> <outDir>
  node cli.mjs split-spreads <input.pdf> <out.pdf>
  node cli.mjs interleave <front.pdf> <back.pdf> <out.pdf> [--reverse-back]
  node cli.mjs rotate <input.pdf> <90|180|270> <out.pdf>
  node cli.mjs watermark <input.pdf> "<text>" <out.pdf>
  node cli.mjs bates <input.pdf> <prefix> <startNum> <out.pdf>
  node cli.mjs resize <input.pdf> <A4|LETTER|LEGAL|A5> <out.pdf>
  node cli.mjs nup <input.pdf> <2|4> <out.pdf>
  node cli.mjs poster <input.pdf> <2x2|3x3|2x1|1x2> <out.pdf> [--overlap=16]
  node cli.mjs stationery <lined|grid|dot|cornell> <pages> <out.pdf> [--preset=A4]
  node cli.mjs md2pdf <input.md> <out.pdf>
  node cli.mjs strip-annots <input.pdf> <out.pdf>
  node cli.mjs clean-empty <input.pdf> <out.pdf>
  node cli.mjs regex-scan <input.pdf> "<pattern>" [--json]
  node cli.mjs attachments <input.pdf> [--json]
  node cli.mjs attach <input.pdf> <file> <out.pdf>
  node cli.mjs preflight <input.pdf> [--json]
  node cli.mjs objects <input.pdf> [--json]
  node cli.mjs scrub <input.pdf> <out.pdf>
  node cli.mjs deep-scrub <input.pdf> <out.pdf>
  node cli.mjs threat-scan <input.pdf> [--json]
  node cli.mjs size-audit <input.pdf> [--json]
  node cli.mjs dedup <input.pdf> <out.pdf>
  node cli.mjs encrypt <input.pdf> <password> <out.pdf>
  node cli.mjs decrypt <input.pdf> <password> <out.pdf>
  node cli.mjs repair <input.pdf> <out.pdf> [--linearize] [--pdf14]
  node cli.mjs optimize <input.pdf> <out.pdf>
  node cli.mjs inspect <input.pdf> [--json]
  node cli.mjs run <recipe.json> <input.pdf> <out.pdf>
  node cli.mjs vault-seal <passphrase> <in-recipe.json> <out.vault.json>
  node cli.mjs vault-open <passphrase> <in.vault.json> [out.json]
  node cli.mjs --help

Global Flags:
  --json    Emit machine-readable JSON for inspect / threat-scan / size-audit / regex-scan / attachments / preflight / objects`);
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

async function runQpdfCli(inputBytes, buildArgs) {
  const mod = await import('@neslinesli93/qpdf-wasm');
  const factory = typeof mod.default === 'function' ? mod.default : mod.default.default;
  const wasmUrl = new URL('./node_modules/@neslinesli93/qpdf-wasm/dist/qpdf.wasm', import.meta.url).href;
  const qpdf = await factory({ locateFile: () => wasmUrl, noInitialRun: true });
  const copy = new Uint8Array(inputBytes);
  const stderr = [];
  const origErr = console.error;
  try {
    qpdf.FS.writeFile('/in.pdf', copy);
    console.error = (...a) => stderr.push(a.map(String).join(' '));
    let code = 0;
    try {
      code = qpdf.callMain(buildArgs('/in.pdf', '/out.pdf'));
    } catch (e) {
      if (e && typeof e.status === 'number') code = e.status;
      else throw e;
    } finally {
      console.error = origErr;
    }
    if (code !== 0 && code !== 3) {
      throw new Error(stderr.join(' ').trim() || `QPDF exited with code ${code}`);
    }
    return new Uint8Array(qpdf.FS.readFile('/out.pdf'));
  } finally {
    copy.fill(0);
    try { qpdf.FS.unlink('/in.pdf'); } catch {}
    try { qpdf.FS.unlink('/out.pdf'); } catch {}
  }
}

async function main() {
  const rawArgs = process.argv.slice(2);
  if (rawArgs.length === 0 || rawArgs.includes('--help') || rawArgs.includes('-h')) {
    printHelp();
    process.exit(0);
  }

  const jsonMode = rawArgs.includes('--json');
  const args = rawArgs.filter((a) => a !== '--json');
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
        throw new Error('Usage: node cli.mjs inspect <input.pdf> [--json]');
      }
      const [inPath] = rest;
      const inBytes = await readPdfBytes(inPath);
      const doc = await PDFDocument.load(inBytes, { updateMetadata: false });
      const meta = readMeta(doc);
      const report = {
        file: path.basename(inPath),
        pages: doc.getPageCount(),
        bytes: inBytes.byteLength,
        sha256: sha256(inBytes),
        metadata: meta,
      };
      if (jsonMode) {
        console.log(JSON.stringify(report, null, 2));
      } else {
        console.log(`PocketPDF Inspection Report: ${report.file}`);
        console.log(`  Pages      : ${report.pages}`);
        console.log(`  Size       : ${formatBytes(report.bytes)} (${report.bytes} bytes)`);
        console.log(`  SHA-256    : ${report.sha256}`);
        console.log('  Metadata   :');
        for (const [key, value] of Object.entries(meta)) {
          console.log(`    ${key.padEnd(17)}: ${value ?? '(empty)'}`);
        }
      }
      break;
    }

    case 'threat-scan': {
      if (rest.length !== 1) throw new Error('Usage: node cli.mjs threat-scan <input.pdf> [--json]');
      const inBytes = await readPdfBytes(rest[0]);
      const raw = Buffer.from(inBytes).toString('latin1');
      const decoded = raw.replace(/#([0-9A-Fa-f]{2})/g, (_, h) => {
        const c = parseInt(h, 16);
        return c >= 0x20 && c <= 0x7e ? String.fromCharCode(c) : `#${h}`;
      });
      const eofCount = (raw.match(/%%EOF/g) || []).length;
      const threats = [];
      if (/\/(JavaScript|JS)(?=[\s/<(\[])/.test(decoded)) threats.push('JavaScript (/JS)');
      if (/\/(OpenAction|AA)(?=[\s/<(\[])/.test(decoded)) threats.push('Auto-Action (/OpenAction|/AA)');
      if (/\/(Launch|SubmitForm|GoToR)(?=[\s/<(\[])/.test(decoded)) threats.push('External Launch/Form');
      if (/\/EmbeddedFiles(?=[\s/<(\[])/.test(decoded)) threats.push('EmbeddedFiles');
      if (/<x:xmpmeta/i.test(raw) || /\/Metadata\b/.test(decoded)) threats.push('XMP XML Metadata');
      if (eofCount > 1) threats.push(`${eofCount} Incremental %%EOF Revisions`);

      const out = { file: path.basename(rest[0]), sha256: sha256(inBytes), eofCount, threats, clean: threats.length === 0 };
      if (jsonMode) console.log(JSON.stringify(out, null, 2));
      else {
        console.log(`Threat Scan: ${out.file} (${out.clean ? 'CLEAN' : `${threats.length} FINDINGS`})`);
        for (const t of threats) console.log(`  - ${t}`);
      }
      break;
    }

    case 'deep-scrub': {
      if (rest.length !== 2) throw new Error('Usage: node cli.mjs deep-scrub <input.pdf> <out.pdf>');
      const inBytes = await readPdfBytes(rest[0]);
      const src = await PDFDocument.load(inBytes, { updateMetadata: false });
      const clean = await PDFDocument.create();
      const pages = await clean.copyPages(src, src.getPageIndices());
      for (const p of pages) {
        p.node.delete(PDFName.of('AA'));
        p.node.delete(PDFName.of('Metadata'));
        clean.addPage(p);
      }
      for (const k of ['OpenAction', 'AA', 'JavaScript', 'Metadata', 'Names']) {
        clean.catalog.delete(PDFName.of(k));
      }
      clean.setTitle(''); clean.setAuthor(''); clean.setSubject(''); clean.setKeywords([]); clean.setCreator(''); clean.setProducer('');
      const outBytes = await clean.save({ useObjectStreams: true, updateFieldAppearances: false });
      const savedPath = await writePdfBytes(rest[1], outBytes);
      console.log(`Deep-sanitized threats, XMP, /Info & shadow revisions -> ${savedPath}`);
      printReceipt('deep-scrub', inBytes.byteLength, outBytes.byteLength, sha256(inBytes), sha256(outBytes), performance.now() - t0);
      break;
    }

    case 'size-audit': {
      if (rest.length !== 1) throw new Error('Usage: node cli.mjs size-audit <input.pdf> [--json]');
      const inBytes = await readPdfBytes(rest[0]);
      const doc = await PDFDocument.load(inBytes, { ignoreEncryption: true, updateMetadata: false });
      let images = 0; let metadata = 0; let streams = 0; let objs = 0;
      for (const [, obj] of doc.context.enumerateIndirectObjects()) {
        objs += 1;
        if (obj instanceof PDFRawStream || obj instanceof PDFStream) {
          const len = obj instanceof PDFRawStream ? obj.contents.byteLength : obj.getContents().byteLength;
          const st = obj.dict.get(PDFName.of('Subtype'))?.toString() ?? '';
          const tp = obj.dict.get(PDFName.of('Type'))?.toString() ?? '';
          if (st === '/Image') images += len;
          else if (tp === '/Metadata' || st === '/XML') metadata += len;
          else streams += len;
        }
      }
      const structure = Math.max(0, inBytes.byteLength - images - metadata - streams);
      const report = { file: path.basename(rest[0]), totalBytes: inBytes.byteLength, objects: objs, images, metadata, streams, structure };
      if (jsonMode) console.log(JSON.stringify(report, null, 2));
      else {
        console.log(`Size Audit: ${report.file} (${formatBytes(report.totalBytes)}, ${objs} objects)`);
        console.log(`  Images    : ${formatBytes(images)}`);
        console.log(`  Streams   : ${formatBytes(streams)}`);
        console.log(`  Metadata  : ${formatBytes(metadata)}`);
        console.log(`  Structure : ${formatBytes(structure)}`);
      }
      break;
    }

    case 'dedup': {
      if (rest.length !== 2) throw new Error('Usage: node cli.mjs dedup <input.pdf> <out.pdf>');
      const inBytes = await readPdfBytes(rest[0]);
      const doc = await PDFDocument.load(inBytes, { updateMetadata: false });
      const seen = new Map();
      const replace = new Map();
      const toDel = [];
      for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
        if (!(obj instanceof PDFRawStream)) continue;
        if (obj.dict.get(PDFName.of('Subtype'))?.toString() !== '/Image') continue;
        const key = `${sha256(obj.contents)}|${obj.dict.get(PDFName.of('Width'))}|${obj.dict.get(PDFName.of('Height'))}`;
        if (seen.has(key)) { replace.set(ref.toString(), seen.get(key)); toDel.push(ref); }
        else seen.set(key, ref);
      }
      const rewire = (d) => {
        for (const [k, v] of d.entries()) {
          if (v instanceof PDFRef && replace.has(v.toString())) d.set(k, replace.get(v.toString()));
          else if (v instanceof PDFDict) rewire(v);
        }
      };
      for (const [, obj] of doc.context.enumerateIndirectObjects()) {
        if (obj instanceof PDFDict) rewire(obj);
        else if (obj instanceof PDFRawStream || obj instanceof PDFStream) rewire(obj.dict);
      }
      for (const r of toDel) doc.context.delete(r);
      const outBytes = await doc.save({ useObjectStreams: true });
      const savedPath = await writePdfBytes(rest[1], outBytes);
      console.log(`Deduplicated ${toDel.length} identical image XObject(s) -> ${savedPath}`);
      printReceipt('dedup', inBytes.byteLength, outBytes.byteLength, sha256(inBytes), sha256(outBytes), performance.now() - t0);
      break;
    }

    case 'encrypt': {
      if (rest.length !== 3) throw new Error('Usage: node cli.mjs encrypt <input.pdf> <password> <out.pdf>');
      const [inPath, pw, outPath] = rest;
      const inBytes = await readPdfBytes(inPath);
      const outBytes = await runQpdfCli(inBytes, (i, o) => [i, '--encrypt', pw, pw, '256', '--', o]);
      const savedPath = await writePdfBytes(outPath, outBytes);
      console.log(`Encrypted with AES-256 -> ${savedPath}`);
      printReceipt('encrypt-aes256', inBytes.byteLength, outBytes.byteLength, sha256(inBytes), sha256(outBytes), performance.now() - t0);
      break;
    }

    case 'decrypt': {
      if (rest.length !== 3) throw new Error('Usage: node cli.mjs decrypt <input.pdf> <password> <out.pdf>');
      const [inPath, pw, outPath] = rest;
      const inBytes = await readPdfBytes(inPath);
      const outBytes = await runQpdfCli(inBytes, (i, o) => [`--password=${pw}`, '--decrypt', i, o]);
      const savedPath = await writePdfBytes(outPath, outBytes);
      console.log(`Unlocked PDF locally -> ${savedPath}`);
      printReceipt('decrypt', inBytes.byteLength, outBytes.byteLength, sha256(inBytes), sha256(outBytes), performance.now() - t0);
      break;
    }

    case 'repair': {
      const linearize = rest.includes('--linearize');
      const pdf14 = rest.includes('--pdf14');
      const pos = rest.filter((a) => !a.startsWith('--'));
      if (pos.length !== 2) throw new Error('Usage: node cli.mjs repair <input.pdf> <out.pdf> [--linearize] [--pdf14]');
      const inBytes = await readPdfBytes(pos[0]);
      const outBytes = await runQpdfCli(inBytes, (i, o) => {
        const a = [i];
        if (linearize) a.push('--linearize');
        if (pdf14) a.push('--force-version=1.4', '--object-streams=disable');
        else a.push('--object-streams=generate');
        a.push(o);
        return a;
      });
      const savedPath = await writePdfBytes(pos[1], outBytes);
      console.log(`Repaired PDF${linearize ? ' (Linearized)' : ''}${pdf14 ? ' (PDF 1.4)' : ''} -> ${savedPath}`);
      printReceipt('repair', inBytes.byteLength, outBytes.byteLength, sha256(inBytes), sha256(outBytes), performance.now() - t0);
      break;
    }

    case 'md2pdf': {
      if (rest.length !== 2) throw new Error('Usage: node cli.mjs md2pdf <input.md> <out.pdf>');
      const [mdPath, outPath] = rest;
      const mdText = await fs.readFile(path.resolve(mdPath), 'utf8');
      const doc = await PDFDocument.create();
      const regular = await doc.embedFont(StandardFonts.Helvetica);
      const bold = await doc.embedFont(StandardFonts.HelveticaBold);
      const { width: pageW, height: pageH } = PAGE_SIZE_PRESETS.A4;
      const margin = 50;
      const maxW = pageW - margin * 2;
      let page = doc.addPage([pageW, pageH]);
      let y = pageH - 56;
      const clean = (s) => s.replace(/[^\x20-\x7E]/g, ' ').trim();
      for (const line of mdText.replace(/\r\n/g, '\n').split('\n')) {
        const t = line.trim();
        if (!t) { y -= 10; continue; }
        const hMatch = t.match(/^(#{1,3})\s+(.+)$/);
        const font = hMatch ? bold : regular;
        const size = hMatch ? (hMatch[1].length === 1 ? 18 : 14) : 11;
        const text = clean(hMatch ? hMatch[2] : t.replace(/^[-*]\s+/, '- '));
        const words = text.split(/\s+/);
        let cur = '';
        const wrapped = [];
        for (const w of words) {
          const cand = cur ? `${cur} ${w}` : w;
          if (font.widthOfTextAtSize(cand, size) <= maxW) cur = cand;
          else { if (cur) wrapped.push(cur); cur = w; }
        }
        if (cur) wrapped.push(cur);
        for (const wl of wrapped) {
          if (y - size - 6 < 48) { page = doc.addPage([pageW, pageH]); y = pageH - 56; }
          page.drawText(wl, { x: margin, y: y - size, size, font, color: rgb(0.1, 0.14, 0.22) });
          y -= size * 1.45;
        }
        y -= 3;
      }
      const outBytes = await doc.save({ useObjectStreams: true });
      const savedPath = await writePdfBytes(outPath, outBytes);
      const inBytes = Buffer.from(mdText, 'utf8');
      console.log(`Converted Markdown (${doc.getPageCount()} pages) -> ${savedPath}`);
      printReceipt('md2pdf', inBytes.byteLength, outBytes.byteLength, sha256(inBytes), sha256(outBytes), performance.now() - t0);
      break;
    }

    case 'strip-annots': {
      if (rest.length !== 2) throw new Error('Usage: node cli.mjs strip-annots <input.pdf> <out.pdf>');
      const inBytes = await readPdfBytes(rest[0]);
      const doc = await PDFDocument.load(inBytes, { updateMetadata: false });
      let removed = 0;
      for (const page of doc.getPages()) {
        const annots = page.node.lookup(PDFName.of('Annots'));
        if (!(annots instanceof PDFArray)) continue;
        const kept = [];
        for (let i = 0; i < annots.size(); i += 1) {
          const entry = annots.get(i);
          const obj = doc.context.lookup(entry);
          const st = obj instanceof PDFDict ? (obj.get(PDFName.of('Subtype'))?.toString() ?? '') : '';
          if (st === '/Widget') kept.push(entry);
          else removed += 1;
        }
        if (kept.length === 0) page.node.delete(PDFName.of('Annots'));
        else page.node.set(PDFName.of('Annots'), doc.context.obj(kept));
      }
      const outBytes = await doc.save({ useObjectStreams: true });
      const savedPath = await writePdfBytes(rest[1], outBytes);
      console.log(`Stripped ${removed} comment/link annotation(s) -> ${savedPath}`);
      printReceipt('strip-annots', inBytes.byteLength, outBytes.byteLength, sha256(inBytes), sha256(outBytes), performance.now() - t0);
      break;
    }

    case 'run': {
      if (rest.length !== 3) throw new Error('Usage: node cli.mjs run <recipe.json> <input.pdf> <out.pdf>');
      const [recipePath, inPath, outPath] = rest;
      const recipe = JSON.parse(await fs.readFile(path.resolve(recipePath), 'utf8'));
      if (!Array.isArray(recipe.steps)) throw new Error('Recipe JSON must contain a "steps" array.');
      let buf = await readPdfBytes(inPath);
      const origSize = buf.byteLength;
      const origHash = sha256(buf);
      for (const step of recipe.steps) {
        if (step.type === 'rotate') {
          const doc = await PDFDocument.load(buf, { updateMetadata: false });
          for (const p of doc.getPages()) p.setRotation(degrees((p.getRotation().angle + (step.degrees || 90)) % 360));
          buf = await doc.save();
        } else if (step.type === 'resize') {
          const target = PAGE_SIZE_PRESETS[String(step.preset || 'A4').toUpperCase()] || PAGE_SIZE_PRESETS.A4;
          const src = await PDFDocument.load(buf, { updateMetadata: false });
          const outDoc = await PDFDocument.create();
          for (const sp of src.getPages()) {
            const { width: w, height: h } = sp.getSize();
            const np = outDoc.addPage([target.width, target.height]);
            if (w > 0 && h > 0 && hasDrawableContent(sp)) {
              const emb = await outDoc.embedPage(sp);
              const sc = Math.min(target.width / w, target.height / h);
              np.drawPage(emb, { x: (target.width - w * sc) / 2, y: (target.height - h * sc) / 2, width: w * sc, height: h * sc });
            }
          }
          buf = await outDoc.save({ useObjectStreams: true });
        } else if (step.type === 'bates') {
          const doc = await PDFDocument.load(buf, { updateMetadata: false });
          const font = await doc.embedFont(StandardFonts.CourierBold);
          const prefix = step.options?.prefix ?? 'EXHIBIT-';
          const startNum = step.options?.startNumber ?? 1;
          const digits = step.options?.digits ?? 6;
          doc.getPages().forEach((p, idx) => {
            const stamp = `${prefix}${String(startNum + idx).padStart(digits, '0')}`;
            const { width } = p.getSize();
            const tw = font.widthOfTextAtSize(stamp, 10);
            p.drawText(stamp, { x: width - 32 - tw, y: 22, size: 10, font, color: rgb(0.08, 0.12, 0.2) });
          });
          buf = await doc.save();
        } else if (step.type === 'watermark') {
          const doc = await PDFDocument.load(buf, { updateMetadata: false });
          const font = await doc.embedFont(StandardFonts.HelveticaBold);
          const text = step.options?.text || 'CONFIDENTIAL';
          for (const p of doc.getPages()) {
            const { width, height } = p.getSize();
            p.drawText(text, { x: width * 0.22, y: height * 0.45, size: 42, font, color: rgb(0.2, 0.25, 0.35), opacity: 0.2, rotate: degrees(45) });
          }
          buf = await doc.save();
        } else if (step.type === 'scrub' || step.type === 'scrubMetadata' || step.type === 'deepScrub') {
          const src = await PDFDocument.load(buf, { updateMetadata: false });
          const clean = await PDFDocument.create();
          for (const p of await clean.copyPages(src, src.getPageIndices())) {
            if (step.type === 'deepScrub') {
              p.node.delete(PDFName.of('AA'));
              p.node.delete(PDFName.of('Metadata'));
            }
            clean.addPage(p);
          }
          if (step.type === 'deepScrub') {
            for (const k of ['OpenAction', 'AA', 'JavaScript', 'Metadata', 'Names']) clean.catalog.delete(PDFName.of(k));
          }
          clean.setTitle(''); clean.setAuthor(''); clean.setCreator(''); clean.setProducer('');
          buf = await clean.save({ useObjectStreams: true });
        } else if (step.type === 'dedupImages') {
          const doc = await PDFDocument.load(buf, { updateMetadata: false });
          const seen = new Map(); const rep = new Map(); const del = [];
          for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
            if (obj instanceof PDFRawStream && obj.dict.get(PDFName.of('Subtype'))?.toString() === '/Image') {
              const key = `${sha256(obj.contents)}|${obj.dict.get(PDFName.of('Width'))}|${obj.dict.get(PDFName.of('Height'))}`;
              if (seen.has(key)) { rep.set(ref.toString(), seen.get(key)); del.push(ref); } else seen.set(key, ref);
            }
          }
          const rw = (d) => { for (const [k, v] of d.entries()) { if (v instanceof PDFRef && rep.has(v.toString())) d.set(k, rep.get(v.toString())); else if (v instanceof PDFDict) rw(v); } };
          for (const [, obj] of doc.context.enumerateIndirectObjects()) { if (obj instanceof PDFDict) rw(obj); else if (obj instanceof PDFRawStream || obj instanceof PDFStream) rw(obj.dict); }
          for (const r of del) doc.context.delete(r);
          buf = await doc.save({ useObjectStreams: true });
        } else if (step.type === 'optimize') {
          const doc = await PDFDocument.load(buf, { updateMetadata: false });
          buf = await doc.save({ useObjectStreams: true });
        }
      }
      const savedPath = await writePdfBytes(outPath, buf);
      console.log(`Executed recipe (${recipe.steps.length} step(s)) -> ${savedPath}`);
      printReceipt('recipe-run', origSize, buf.byteLength, origHash, sha256(buf), performance.now() - t0);
      break;
    }

    case 'clean-empty': {
      if (rest.length !== 2) throw new Error('Usage: node cli.mjs clean-empty <input.pdf> <out.pdf>');
      const inBytes = await readPdfBytes(rest[0]);
      const src = await PDFDocument.load(inBytes, { updateMetadata: false });
      const pages = src.getPages();
      const keepIndices = [];
      for (let i = 0; i < pages.length; i += 1) {
        if (hasDrawableContent(pages[i])) keepIndices.push(i);
      }
      if (keepIndices.length === 0) keepIndices.push(0);
      const outDoc = await PDFDocument.create();
      const copied = await outDoc.copyPages(src, keepIndices);
      for (const p of copied) outDoc.addPage(p);
      const outBytes = await outDoc.save({ useObjectStreams: true });
      const savedPath = await writePdfBytes(rest[1], outBytes);
      const removed = pages.length - keepIndices.length;
      console.log(`Removed ${removed} empty page(s) (${pages.length} -> ${keepIndices.length} pages) -> ${savedPath}`);
      printReceipt('clean-empty', inBytes.byteLength, outBytes.byteLength, sha256(inBytes), sha256(outBytes), performance.now() - t0);
      break;
    }

    case 'regex-scan': {
      if (rest.length !== 2) throw new Error('Usage: node cli.mjs regex-scan <input.pdf> "<pattern>" [--json]');
      const [inPath, pattern] = rest;
      let rx;
      try {
        rx = new RegExp(pattern, 'gi');
      } catch (e) {
        throw new Error(`Invalid regex: ${e instanceof Error ? e.message : String(e)}`);
      }
      const inBytes = await readPdfBytes(inPath);
      const doc = await PDFDocument.load(inBytes, { ignoreEncryption: true, updateMetadata: false });
      const chunks = [];
      for (const [, obj] of doc.context.enumerateIndirectObjects()) {
        if (!(obj instanceof PDFRawStream)) continue;
        const subtype = obj.dict.get(PDFName.of('Subtype'))?.toString() ?? '';
        if (subtype === '/Image') continue;
        const filter = obj.dict.get(PDFName.of('Filter'))?.toString() ?? '';
        let decoded = obj.contents;
        if (filter.includes('FlateDecode')) {
          try {
            decoded = zlib.inflateSync(obj.contents);
          } catch {
            continue;
          }
        }
        const txt = Buffer.from(decoded).toString('latin1');
        // Extract literal PDF text strings (...) AND hex-encoded PDF text strings <...>
        const litMatches = txt.match(/\((?:\\.|[^\\)])*\)/g);
        if (litMatches) {
          chunks.push(litMatches.map((s) => s.slice(1, -1).replace(/\\([()\\])/g, '$1')).join(' '));
        }
        const hexMatches = txt.match(/<([0-9A-Fa-f]{4,})>/g);
        if (hexMatches) {
          const decodedHex = hexMatches
            .map((tok) => {
              const hex = tok.slice(1, -1);
              let out = '';
              for (let i = 0; i + 1 < hex.length; i += 2) {
                const code = parseInt(hex.slice(i, i + 2), 16);
                if (code >= 0x20 && code <= 0x7e) out += String.fromCharCode(code);
              }
              return out;
            })
            .filter(Boolean);
          if (decodedHex.length > 0) chunks.push(decodedHex.join(' '));
        }
      }
      const fullText = chunks.join('\n');
      const found = [];
      let m;
      let guard = 0;
      while ((m = rx.exec(fullText)) !== null && guard < 2000) {
        guard += 1;
        if (!m[0]) { rx.lastIndex += 1; continue; }
        found.push(m[0]);
      }
      const unique = Array.from(new Set(found));
      const report = {
        file: path.basename(inPath),
        pattern,
        totalMatches: found.length,
        uniqueMatches: unique,
      };
      if (jsonMode) {
        console.log(JSON.stringify(report, null, 2));
      } else {
        console.log(`Regex Scan: ${report.file} (${report.totalMatches} match(es), ${unique.length} unique)`);
        for (const u of unique) console.log(`  - ${u}`);
      }
      break;
    }

    case 'attachments': {
      if (rest.length !== 1) throw new Error('Usage: node cli.mjs attachments <input.pdf> [--json]');
      const inBytes = await readPdfBytes(rest[0]);
      const doc = await PDFDocument.load(inBytes, { ignoreEncryption: true, updateMetadata: false });
      const namesDict = doc.catalog.lookup(PDFName.of('Names'));
      const found = [];
      if (namesDict instanceof PDFDict) {
        const efTree = namesDict.lookup(PDFName.of('EmbeddedFiles'));
        const walk = (node) => {
          const d = node instanceof PDFRef ? doc.context.lookup(node) : node;
          if (!(d instanceof PDFDict)) return;
          const arr = d.lookup(PDFName.of('Names'));
          if (arr instanceof PDFArray) {
            for (let i = 0; i + 1 < arr.size(); i += 2) {
              const keyStr = arr.get(i)?.decodeText ? arr.get(i).decodeText() : String(arr.get(i));
              const fsDict = doc.context.lookup(arr.get(i + 1));
              let sizeBytes = 0;
              if (fsDict instanceof PDFDict) {
                const ef = fsDict.lookup(PDFName.of('EF'));
                if (ef instanceof PDFDict) {
                  const st = ef.lookup(PDFName.of('UF')) ?? ef.lookup(PDFName.of('F'));
                  if (st instanceof PDFRawStream) sizeBytes = st.contents.byteLength;
                }
              }
              found.push({ name: keyStr, rawStreamBytes: sizeBytes });
            }
          }
          const kids = d.lookup(PDFName.of('Kids'));
          if (kids instanceof PDFArray) {
            for (let k = 0; k < kids.size(); k += 1) walk(kids.get(k));
          }
        };
        if (efTree) walk(efTree);
      }
      const out = { file: path.basename(rest[0]), count: found.length, items: found };
      if (jsonMode) console.log(JSON.stringify(out, null, 2));
      else {
        console.log(`Attachments: ${out.file} (${out.count} embedded file(s))`);
        for (const it of found) console.log(`  - ${it.name} (${formatBytes(it.rawStreamBytes)})`);
      }
      break;
    }

    case 'attach': {
      if (rest.length !== 3) throw new Error('Usage: node cli.mjs attach <input.pdf> <file> <out.pdf>');
      const [inPath, attachPath, outPath] = rest;
      const inBytes = await readPdfBytes(inPath);
      const fileBuf = await fs.readFile(path.resolve(attachPath));
      const doc = await PDFDocument.load(inBytes, { updateMetadata: false });
      await doc.attach(fileBuf, path.basename(attachPath), { description: 'Attached via PocketPDF CLI' });
      const outBytes = await doc.save({ useObjectStreams: true });
      const savedPath = await writePdfBytes(outPath, outBytes);
      console.log(`Embedded "${path.basename(attachPath)}" (${formatBytes(fileBuf.byteLength)}) -> ${savedPath}`);
      printReceipt('attach', inBytes.byteLength, outBytes.byteLength, sha256(inBytes), sha256(outBytes), performance.now() - t0);
      break;
    }

    case 'preflight': {
      if (rest.length !== 1) throw new Error('Usage: node cli.mjs preflight <input.pdf> [--json]');
      const inBytes = await readPdfBytes(rest[0]);
      const head = Buffer.from(inBytes.subarray(0, 32)).toString('latin1');
      const ver = head.match(/%PDF-(\d+\.\d+)/)?.[1] ?? 'Unknown';
      const doc = await PDFDocument.load(inBytes, { ignoreEncryption: true, updateMetadata: false });
      const pages = doc.getPages();
      const dims = new Set(pages.map((p) => { const s = p.getSize(); return `${Math.round(s.width)}x${Math.round(s.height)}`; }));
      const report = {
        file: path.basename(rest[0]),
        pdfVersion: ver,
        pages: pages.length,
        bytes: inBytes.byteLength,
        encrypted: doc.isEncrypted,
        uniformPageSize: dims.size <= 1,
        taggedPdf: doc.catalog.has(PDFName.of('StructTreeRoot')),
        hasLang: doc.catalog.has(PDFName.of('Lang')),
        hasOutlines: doc.catalog.has(PDFName.of('Outlines')),
        under2MB: inBytes.byteLength <= 2 * 1024 * 1024,
      };
      if (jsonMode) console.log(JSON.stringify(report, null, 2));
      else {
        console.log(`Preflight Audit: ${report.file} (PDF v${ver}, ${report.pages}p, ${formatBytes(report.bytes)})`);
        console.log(`  Uniform Sizes : ${report.uniformPageSize ? 'PASS' : 'WARN (Mixed)'}`);
        console.log(`  Under 2 MB    : ${report.under2MB ? 'PASS' : 'WARN'}`);
        console.log(`  Tagged PDF    : ${report.taggedPdf ? 'Yes' : 'No'} | Outlines: ${report.hasOutlines ? 'Yes' : 'No'}`);
      }
      break;
    }

    case 'batch-zip': {
      const flags = rest.filter((a) => a.startsWith('--'));
      const pos = rest.filter((a) => !a.startsWith('--'));
      if (pos.length < 3) {
        throw new Error('Usage: node cli.mjs batch-zip <scrub|watermark|bates|rotate|optimize> <out.zip> <in1.pdf> [more.pdf...]');
      }
      const [op, outZip, ...inPaths] = pos;
      const flagVal = (prefix, fallback) => {
        const found = flags.find((f) => f.startsWith(prefix));
        return found ? found.slice(prefix.length) : fallback;
      };
      const wmText = flagVal('--text=', 'CONFIDENTIAL');
      const batesPrefix = flagVal('--prefix=', 'EX-');
      const continuous = flags.includes('--continuous');
      const rotDeg = Number(flagVal('--deg=', '90')) || 90;

      const archive = {};
      const manifestItems = [];
      let batesCursor = 1;
      let totalInBytes = 0;

      for (let idx = 0; idx < inPaths.length; idx += 1) {
        const inBytes = await readPdfBytes(inPaths[idx]);
        totalInBytes += inBytes.byteLength;
        const doc = await PDFDocument.load(inBytes, { updateMetadata: false });
        const pages = doc.getPages();

        if (op === 'scrub') {
          doc.setTitle(''); doc.setAuthor(''); doc.setSubject(''); doc.setKeywords([]); doc.setCreator(''); doc.setProducer('');
        } else if (op === 'watermark') {
          const font = await doc.embedFont(StandardFonts.HelveticaBold);
          for (const p of pages) {
            const { width, height } = p.getSize();
            const tw = font.widthOfTextAtSize(wmText, 46);
            p.drawText(wmText, {
              x: Math.max(24, (width - tw * 0.7) / 2),
              y: height / 2,
              size: 46,
              font,
              color: rgb(0.55, 0.58, 0.65),
              opacity: 0.2,
              rotate: degrees(45),
            });
          }
        } else if (op === 'bates') {
          const font = await doc.embedFont(StandardFonts.CourierBold);
          let cur = continuous ? batesCursor : 1;
          for (const p of pages) {
            const { width } = p.getSize();
            const tag = `${batesPrefix}${String(cur).padStart(6, '0')}`;
            p.drawText(tag, { x: Math.max(20, width - 130), y: 20, size: 10, font, color: rgb(0.1, 0.14, 0.22) });
            cur += 1;
          }
          if (continuous) batesCursor = cur;
        } else if (op === 'rotate') {
          for (const p of pages) p.setRotation(degrees((p.getRotation().angle + rotDeg) % 360));
        } else if (op !== 'optimize') {
          throw new Error(`Unsupported batch-zip op "${op}". Use scrub|watermark|bates|rotate|optimize.`);
        }

        const outBytes = await doc.save({ useObjectStreams: true });
        const base = path.basename(inPaths[idx], path.extname(inPaths[idx]));
        const outName = `${String(idx + 1).padStart(2, '0')}-${base}-${op}.pdf`;
        archive[outName] = [outBytes, { level: 6 }];
        manifestItems.push({
          index: idx + 1,
          sourceName: path.basename(inPaths[idx]),
          outputName: outName,
          pageCount: pages.length,
          inputBytes: inBytes.byteLength,
          outputBytes: outBytes.byteLength,
          inputSha256: sha256(inBytes),
          outputSha256: sha256(outBytes),
        });
      }

      const manifest = JSON.stringify({
        schema: 'pocketpdf-batch-manifest/v1',
        generatedAt: new Date().toISOString(),
        operation: op,
        totalFiles: manifestItems.length,
        items: manifestItems,
      }, null, 2);
      archive['batch-manifest-sha256.json'] = [new TextEncoder().encode(manifest), { level: 6 }];

      const zipBytes = zipSync(archive);
      const savedPath = await writePdfBytes(outZip, zipBytes);
      console.log(`Batch processed ${manifestItems.length} PDF(s) via "${op}" -> ${savedPath}`);
      printReceipt(`batch-zip:${op}`, totalInBytes, zipBytes.byteLength, 'multi-file', sha256(zipBytes), performance.now() - t0);
      break;
    }

    case 'vault-seal': {
      if (rest.length !== 3) throw new Error('Usage: node cli.mjs vault-seal <passphrase> <in-recipe.json> <out.vault.json>');
      const [passphrase, inRecipePath, outVaultPath] = rest;
      if (passphrase.trim().length < 4) throw new Error('Passphrase must be at least 4 characters.');
      const parsed = JSON.parse(await fs.readFile(path.resolve(inRecipePath), 'utf8'));
      const recipes = Array.isArray(parsed.recipes)
        ? parsed.recipes
        : [{ id: `cli-${Date.now()}`, name: parsed.name || 'CLI Recipe', description: 'Sealed via Termux CLI', updatedAt: new Date().toISOString(), steps: parsed.steps || [] }];
      const salt = crypto.randomBytes(16);
      const iv = crypto.randomBytes(12);
      const key = crypto.pbkdf2Sync(passphrase.trim(), salt, 100000, 32, 'sha256');
      const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
      const enc = Buffer.concat([cipher.update(JSON.stringify({ recipes }), 'utf8'), cipher.final()]);
      const tag = cipher.getAuthTag();
      const combined = Buffer.concat([enc, tag]);
      const envelope = {
        schema: 'pocketpdf-recipe-vault/v1',
        cipher: 'AES-256-GCM',
        kdf: 'PBKDF2-SHA256',
        iterations: 100000,
        saltB64: salt.toString('base64'),
        ivB64: iv.toString('base64'),
        ciphertextB64: combined.toString('base64'),
        recipeCount: recipes.length,
        updatedAt: new Date().toISOString(),
      };
      const outBytes = new TextEncoder().encode(JSON.stringify(envelope, null, 2));
      const savedPath = await writePdfBytes(outVaultPath, outBytes);
      console.log(`Sealed ${recipes.length} recipe(s) with PBKDF2-SHA256 + AES-256-GCM -> ${savedPath}`);
      break;
    }

    case 'vault-open': {
      if (rest.length < 2 || rest.length > 3) throw new Error('Usage: node cli.mjs vault-open <passphrase> <in.vault.json> [out.json]');
      const [passphrase, inVaultPath, outJsonPath] = rest;
      const env = JSON.parse(await fs.readFile(path.resolve(inVaultPath), 'utf8'));
      if (env.schema !== 'pocketpdf-recipe-vault/v1') throw new Error('Unsupported vault schema.');
      const salt = Buffer.from(env.saltB64, 'base64');
      const iv = Buffer.from(env.ivB64, 'base64');
      const combined = Buffer.from(env.ciphertextB64, 'base64');
      const ct = combined.subarray(0, combined.length - 16);
      const tag = combined.subarray(combined.length - 16);
      const key = crypto.pbkdf2Sync(passphrase.trim(), salt, env.iterations || 100000, 32, 'sha256');
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAuthTag(tag);
      let plain;
      try {
        plain = Buffer.concat([decipher.update(ct), decipher.final()]).toString('utf8');
      } catch {
        throw new Error('Incorrect vault passphrase or corrupted ciphertext (AES-GCM auth failed).');
      }
      if (outJsonPath) {
        const savedPath = await writePdfBytes(outJsonPath, new TextEncoder().encode(plain));
        console.log(`Decrypted recipe vault -> ${savedPath}`);
      } else {
        console.log(plain);
      }
      break;
    }

    case 'poster': {
      const flags = rest.filter((a) => a.startsWith('--'));
      const pos = rest.filter((a) => !a.startsWith('--'));
      if (pos.length !== 3) throw new Error('Usage: node cli.mjs poster <input.pdf> <2x2|3x3|2x1|1x2> <out.pdf> [--overlap=16]');
      const [inPath, gridSpec, outPath] = pos;
      const m = gridSpec.toLowerCase().match(/^([1-5])x([1-5])$/);
      if (!m) throw new Error('Grid must look like 2x2, 3x3, 2x1, or 1x2.');
      const cols = Number(m[1]);
      const rows = Number(m[2]);
      const overlapFlag = flags.find((f) => f.startsWith('--overlap='));
      const overlapPt = overlapFlag ? Math.min(48, Math.max(0, Number(overlapFlag.slice(10)) || 16)) : 16;

      const inBytes = await readPdfBytes(inPath);
      const srcDoc = await PDFDocument.load(inBytes, { updateMetadata: false });
      const srcPage = srcDoc.getPage(0);
      const { width: srcW, height: srcH } = srcPage.getSize();
      const target = PAGE_SIZE_PRESETS.A4;
      const outerMargin = 24;
      const usableW = target.width - outerMargin * 2 - overlapPt;
      const usableH = target.height - outerMargin * 2 - overlapPt;
      const scale = Math.min((usableW * cols) / srcW, (usableH * rows) / srcH);
      const offX = (usableW * cols - srcW * scale) / 2;
      const offY = (usableH * rows - srcH * scale) / 2;
      const sliceW = (usableW + overlapPt) / scale;
      const sliceH = (usableH + overlapPt) / scale;

      const outDoc = await PDFDocument.create();
      const font = await outDoc.embedFont(StandardFonts.Helvetica);
      for (let r = 0; r < rows; r += 1) {
        const rowFromBottom = rows - 1 - r;
        for (let c = 0; c < cols; c += 1) {
          const tile = outDoc.addPage([target.width, target.height]);
          const tL = c * usableW - overlapPt / 2;
          const tB = rowFromBottom * usableH - overlapPt / 2;
          const cl = Math.max(0, (tL - offX) / scale);
          const cb = Math.max(0, (tB - offY) / scale);
          const cr = Math.min(srcW, cl + sliceW);
          const ct = Math.min(srcH, cb + sliceH);
          if (cr > cl + 0.5 && ct > cb + 0.5) {
            const emb = await outDoc.embedPage(srcPage, { left: cl, bottom: cb, right: cr, top: ct });
            tile.drawPage(emb, { x: outerMargin + (cl * scale + offX - tL), y: outerMargin + (cb * scale + offY - tB), xScale: scale, yScale: scale });
          }
          tile.drawText(`Tile ${r * cols + c + 1}/${cols * rows} (Row ${r + 1}, Col ${c + 1})`, { x: outerMargin, y: 8, size: 8, font, color: rgb(0.35, 0.42, 0.52) });
        }
      }
      const outBytes = await outDoc.save({ useObjectStreams: true });
      const savedPath = await writePdfBytes(outPath, outBytes);
      console.log(`Tiled Page 1 into ${cols}x${rows} (${cols * rows} A4 sheets) -> ${savedPath}`);
      printReceipt('poster', inBytes.byteLength, outBytes.byteLength, sha256(inBytes), sha256(outBytes), performance.now() - t0);
      break;
    }

    case 'stationery': {
      const flags = rest.filter((a) => a.startsWith('--'));
      const pos = rest.filter((a) => !a.startsWith('--'));
      if (pos.length !== 3) throw new Error('Usage: node cli.mjs stationery <lined|grid|dot|cornell> <pages> <out.pdf> [--preset=A4]');
      const [kind, pagesArg, outPath] = pos;
      const count = Math.min(30, Math.max(1, Number(pagesArg) || 1));
      const presetFlag = flags.find((f) => f.startsWith('--preset='));
      const presetKey = (presetFlag ? presetFlag.slice(9).toUpperCase() : 'A4');
      const dims = PAGE_SIZE_PRESETS[presetKey] || PAGE_SIZE_PRESETS.A4;
      const doc = await PDFDocument.create();
      const font = await doc.embedFont(StandardFonts.Helvetica);
      const margin = 42;
      const step = 22;
      for (let i = 0; i < count; i += 1) {
        const page = doc.addPage([dims.width, dims.height]);
        if (kind === 'lined') {
          for (let y = dims.height - 76; y >= margin; y -= step) {
            page.drawLine({ start: { x: margin, y }, end: { x: dims.width - margin, y }, thickness: 0.65, color: rgb(0.76, 0.81, 0.88) });
          }
        } else if (kind === 'grid') {
          for (let x = margin; x <= dims.width - margin; x += step) {
            page.drawLine({ start: { x, y: margin }, end: { x, y: dims.height - margin }, thickness: 0.45, color: rgb(0.76, 0.81, 0.88) });
          }
          for (let y = margin; y <= dims.height - margin; y += step) {
            page.drawLine({ start: { x: margin, y }, end: { x: dims.width - margin, y }, thickness: 0.45, color: rgb(0.76, 0.81, 0.88) });
          }
        } else if (kind === 'dot') {
          for (let y = margin; y <= dims.height - margin; y += step) {
            for (let x = margin; x <= dims.width - margin; x += step) {
              page.drawCircle({ x, y, size: 0.9, color: rgb(0.58, 0.64, 0.74) });
            }
          }
        } else if (kind === 'cornell') {
          page.drawRectangle({ x: margin, y: margin, width: dims.width - margin * 2, height: dims.height - margin * 2, borderColor: rgb(0.32, 0.42, 0.56), borderWidth: 1 });
          page.drawLine({ start: { x: margin, y: dims.height - 86 }, end: { x: dims.width - margin, y: dims.height - 86 }, thickness: 1, color: rgb(0.32, 0.42, 0.56) });
          page.drawLine({ start: { x: margin, y: 128 }, end: { x: dims.width - margin, y: 128 }, thickness: 1, color: rgb(0.32, 0.42, 0.56) });
          page.drawLine({ start: { x: Math.round(dims.width * 0.31), y: 128 }, end: { x: Math.round(dims.width * 0.31), y: dims.height - 86 }, thickness: 1, color: rgb(0.32, 0.42, 0.56) });
        } else {
          throw new Error(`Unsupported stationery kind "${kind}". Use lined|grid|dot|cornell.`);
        }
        page.drawText(`Page ${i + 1} of ${count}`, { x: dims.width - 96, y: 22, size: 8, font, color: rgb(0.42, 0.48, 0.58) });
      }
      const outBytes = await doc.save({ useObjectStreams: true });
      const savedPath = await writePdfBytes(outPath, outBytes);
      console.log(`Generated ${count}-page ${presetKey} "${kind}" stationery PDF -> ${savedPath}`);
      printReceipt(`stationery:${kind}`, 0, outBytes.byteLength, 'generated', sha256(outBytes), performance.now() - t0);
      break;
    }

    case 'objects': {
      if (rest.length !== 1) throw new Error('Usage: node cli.mjs objects <input.pdf> [--json]');
      const inBytes = await readPdfBytes(rest[0]);
      const doc = await PDFDocument.load(inBytes, { ignoreEncryption: true, updateMetadata: false });
      const counts = {};
      const fonts = [];
      let total = 0;
      for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
        total += 1;
        const dict = obj instanceof PDFDict ? obj : (obj instanceof PDFRawStream || obj instanceof PDFStream) ? obj.dict : null;
        const tp = dict?.get(PDFName.of('Type'))?.toString()?.replace(/^\//, '') || 'Other';
        counts[tp] = (counts[tp] || 0) + 1;
        if (tp === 'Font') {
          fonts.push({
            ref: ref.toString(),
            baseFont: dict.get(PDFName.of('BaseFont'))?.toString()?.replace(/^\//, '') || 'Unnamed',
            subtype: dict.get(PDFName.of('Subtype'))?.toString()?.replace(/^\//, '') || 'Unknown',
          });
        }
      }
      const report = { file: path.basename(rest[0]), totalObjects: total, pages: doc.getPageCount(), typeCounts: counts, fonts };
      if (jsonMode) console.log(JSON.stringify(report, null, 2));
      else {
        console.log(`Object Structure: ${report.file} (${total} indirect objects, ${fonts.length} font(s))`);
        for (const [k, v] of Object.entries(counts)) console.log(`  ${k.padEnd(14)}: ${v}`);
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
