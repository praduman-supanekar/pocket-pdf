#!/usr/bin/env node
/**
 * PocketPDF CLI — 100% Offline PDF Swiss Army Knife for Termux ARM64 & Desktop Node.js
 * Zero uploads, zero Docker, zero Java. Powered by pdf-lib + node:crypto.
 */

import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';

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

function printHelp() {
  console.log(`PocketPDF CLI v1.0.0 — 100% Offline Zero-Upload PDF Toolkit (Termux ARM64 & Node.js)

Usage:
  node cli.mjs merge <out.pdf> <a.pdf> <b.pdf> [more.pdf...]
  node cli.mjs split <input.pdf> "<range>" <out.pdf>
  node cli.mjs rotate <input.pdf> <90|180|270> <out.pdf>
  node cli.mjs watermark <input.pdf> "<text>" <out.pdf>
  node cli.mjs scrub <input.pdf> <out.pdf>
  node cli.mjs optimize <input.pdf> <out.pdf>
  node cli.mjs inspect <input.pdf>
  node cli.mjs --help

Examples:
  node cli.mjs merge combined.pdf report.pdf appendix.pdf
  node cli.mjs split combined.pdf "1-2, 4" excerpt.pdf
  node cli.mjs rotate scan.pdf 90 fixed.pdf
  node cli.mjs watermark draft.pdf "CONFIDENTIAL" marked.pdf
  node cli.mjs scrub resume.pdf resume-clean.pdf
  node cli.mjs inspect resume-clean.pdf`);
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
      const totalIn = buffers.reduce((s, b) => s + b.byteLength, 0);
      const combined = new Uint8Array(totalIn);
      let off = 0;
      for (const b of buffers) {
        combined.set(b, off);
        off += b.byteLength;
      }
      console.log(`Merged ${inPaths.length} files (${merged.getPageCount()} pages) -> ${savedPath}`);
      printReceipt('merge', totalIn, outBytes.byteLength, sha256(combined), sha256(outBytes), performance.now() - t0);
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
