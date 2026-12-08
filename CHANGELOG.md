# Changelog

All notable changes to **PocketPDF** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.0.0] - 2026-12-08

### Added
- **12 New Offline PDF Engine Tools (`src/core/pdfEngineV2.ts`)**: Expanded PocketPDF from 10 to **22 real, 100% local `pdf-lib` tools** with zero new npm dependencies:
  - **Headers & Footers** (`addHeadersAndFooters`) with `{page}` and `{total}` token interpolation.
  - **Bates Numbering** (`addBatesNumbering`) for sequential legal/audit IDs with padded digits and high-contrast backing.
  - **Resize Pages** (`resizePages`) supporting `A4`, `LETTER`, `LEGAL`, and `A5` proportional centering.
  - **Crop Margins** (`cropPages`) adjusting `CropBox` coordinates in PDF points.
  - **N-Up Slide Handouts** (`createNUpLayout`) for 2-Up and 4-Up A4 sheet tiling.
  - **Booklet Imposition** (`createBookletImposition`) padding to multiples of 4 for saddle-stitch folding.
  - **Interleave Scanner Stacks** (`interleavePdfs`) with optional reversed back-stack ordering for simplex ADF scanners.
  - **Split by Max Size** (`splitByMaxSize`) producing sequential portal-ready PDF chunks strictly under a byte limit (e.g. 200 KB / 2 MB).
  - **Split Book Spreads** (`splitBookSpreads`) slicing wide dual-page spreads vertically into mobile-readable single pages.
  - **Visual Signature Stamp** (`stampVisualSignature`) paired with a touch-friendly Canvas **Signature Pad** (`src/components/SignaturePad.tsx`, explicitly labeled *Visual Signature — Non-Cryptographic*).
  - **AcroForm Inspector & Filler** (`inspectAndFillAcroForm`) reading/filling text, checkbox, dropdown, and radio fields with optional permanent flattening + 1-tap Demo Form fixture.
  - **Auto-TOC Merge** (`mergeWithAutoToc`) merging documents and prepending an auto-generated Table of Contents page listing every file title and starting page.
- **Categorized 22-Tool Studio UI**: Added 4 clean category filter pills (`All (22)`, `Organize & Pages`, `Edit & Sign`, `Forms & Presets`) while preserving instant global search across all 22 tools.
- **Android Web Share Target**: Added `share_target` (`application/pdf`) to `public/manifest.json` and local Cache Storage ingestion in `public/sw.js` & `src/App.tsx` so Android users can share PDFs directly from WhatsApp/Gmail into PocketPDF.
- **Expanded Termux ARM64 CLI (`cli.mjs`)**: Added `bates`, `resize`, `nup`, `interleave`, `split-size`, `split-spreads`, and `toc-merge` commands.
- **Automated Test Suite**: Expanded from 10 to **16 passing `node:test` unit tests** covering all 22 tools.

## [1.0.0] - 2026-12-08

### Added
- **Core PDF Engine (`src/core/pdfEngine.ts`)**: 10 real, 100% offline `pdf-lib` tools — Merge, Split by page range, Rotate (all/selected pages), Delete pages, Reorder pages, Diagonal Watermark, Page Numbers, Images-to-PDF (PNG/JPEG), Metadata Inspector & Privacy Scrub, and Object-Stream Optimization.
- **Batch Pipeline Recipes (`src/core/pipeline.ts`)**: Atomic multi-step chaining with preset recipes (*Share-Ready Contract*, *Clean Resume Pack*, *Executive Review Packet*) and a custom step builder.
- **Zero-Upload Privacy Receipt (`src/core/privacyProof.ts`)**: Deterministic Input/Output SHA-256 hashes (Web Crypto API / `node:crypto`), execution latency (ms), and exact size delta reporting.
- **Built-in Demo Fixtures**: 1-click *Load Demo PDF* and *Load Sample PNGs* generators for instant offline testing.
- **Installable Offline PWA**: Compliant `public/manifest.json`, offline-first `public/sw.js`, PNG + maskable icon set, and in-app install prompt.
- **Termux ARM64 CLI (`cli.mjs`)**: Standalone Node.js CLI supporting `merge`, `split`, `rotate`, `watermark`, `scrub`, `optimize`, `inspect`, and `--help`.
- **Benchmark & Automated Test Suite**: `npm run bench` (RSS MB, V8 heap MB, ms latency) and 10 `node:test` automated unit tests (`npm test`) verified via GitHub Actions CI.
