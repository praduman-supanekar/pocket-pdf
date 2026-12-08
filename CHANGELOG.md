# Changelog

All notable changes to **PocketPDF** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.5.0] - 2026-12-08

### Added
- **Lazy-Loaded Offline `pdfjs-dist` + `fflate` Engine (`src/core/browserPdfOps.ts`, `src/core/zipUtils.ts`)**: Dynamic-imported `pdfjs-dist` using a local Vite-bundled worker (`pdf.worker.min.mjs`) with zero external CDN URLs so every viewer, conversion, compression, and redaction feature works 100% offline in Airplane Mode on GitHub Pages (`base: './'`).
- **Pure-TS Privacy & Intelligence Modules (`src/core/intelligence.ts`)**:
  - **Indian PII Scanner (`scanIndianPii`)**: Detects UIDAI **Verhoeff-validated Aadhaar numbers** (eliminating false 12-digit positives), PAN cards, Bank IFSC codes, Indian Mobile numbers, UPI IDs, Emails, and **Luhn-validated Payment Cards** with `XXXX XXXX 1234` masked previews and 0–100 risk scoring.
  - **Resume ATS Readiness Analyzer (`analyzeResumeAtsReadiness`)**: Audits selectable text density (flags image-only scanned PDFs), portal file size (`≤ 2 MB`), extractable contact info, standard section headings, and hidden metadata leaks (0–100 score + recommendations).
  - **PDF Text & Amount Diff (`computePdfTextDiff`)**: Line-by-line LCS diff with similarity percentage and automatic highlighting of altered currency/numeric amounts (`Rs.`, `₹`, `$`, `%`).
  - **Spatial Markdown Formatter (`formatExtractedTextToMarkdown`)**: Converts extracted spatial text with font-size ratios into structured `.md` headings and bullet lists.
  - **Post-Redaction Forensic Verifier (`verifyPostRedactionClean`)**: Proves `0` leaked matches of redacted terms survive in the output PDF text stream.
- **Mobile PDF Reader (`src/components/PdfViewer.tsx`)**: Added a dedicated `Reader` tab featuring page navigation, Fit-to-Width & manual zoom, **Night Mode** (dark inversion) & **Sepia Mode**, in-document text search, and **Offline Text-to-Speech (`window.speechSynthesis`)**.
- **True Rasterized Redaction & Masked Aadhaar Mode**: Renders redacted pages to Canvas, permanently burns opaque black boxes into pixels (destroying underlying PDF text streams), optionally preserves only the last 4 Aadhaar digits, and runs `verifyPostRedactionClean()` automatically.
- **PDF → PNG / JPEG / WebP + `fflate` ZIP Export** & **Target File Size Compressor (`<200 KB`, `<500 KB`, `<1 MB`, `<2 MB`)** binary-searching JPEG quality and DPI scale for Indian government/college portals.
- **5-Category Studio Layout**: Reorganized all 28 offline tools across `All (28)`, `Pages`, `Edit & Sign`, `Convert`, and `Privacy & ATS`.
- **Automated Test Suite**: Expanded from 16 to **22 passing `node:test` unit tests**.

## [2.0.0] - 2026-12-08

### Added
- **12 New Offline PDF Engine Tools (`src/core/pdfEngineV2.ts`)**: Headers & Footers, Bates Numbering, Resize Pages (`A4`/`LETTER`/`LEGAL`/`A5`), Crop Margins, N-Up Slide Handouts (2/4), Booklet Imposition, Interleave Scanner Stacks, Split by Max Size, Split Book Spreads, Touch-Friendly Visual Signature Pad (`src/components/SignaturePad.tsx`), AcroForm Inspector/Filler/Flattener, and Auto-TOC Merge.
- **Android Web Share Target**: Added `share_target` (`application/pdf`) to `public/manifest.json` and local Cache Storage ingestion in `public/sw.js` & `src/App.tsx`.
- **Expanded Termux ARM64 CLI (`cli.mjs`)**: Added `bates`, `resize`, `nup`, `interleave`, `split-size`, `split-spreads`, and `toc-merge`.

## [1.0.0] - 2026-12-08

### Added
- **Core PDF Engine (`src/core/pdfEngine.ts`)**: 10 real, 100% offline `pdf-lib` tools, Batch Pipeline Recipes, SHA-256 Privacy Proof Receipt, installable PWA, Termux ARM64 CLI, benchmark, and initial 10 automated tests.
