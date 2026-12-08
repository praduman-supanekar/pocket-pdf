# Changelog

All notable changes to **PocketPDF** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-12-08

### Added
- **Core PDF Engine (`src/core/pdfEngine.ts`)**: 10 real, 100% offline `pdf-lib` tools — Merge, Split by page range, Rotate (all/selected pages), Delete pages, Reorder pages, Diagonal Watermark, Page Numbers, Images-to-PDF (PNG/JPEG), Metadata Inspector & Privacy Scrub, and Object-Stream Optimization.
- **Batch Pipeline Recipes (`src/core/pipeline.ts`)**: Atomic multi-step chaining with preset recipes (*Share-Ready Contract*, *Clean Resume Pack*, *Executive Review Packet*) and a custom step builder.
- **Zero-Upload Privacy Receipt (`src/core/privacyProof.ts`)**: Deterministic Input/Output SHA-256 hashes (Web Crypto API / `node:crypto`), execution latency (ms), and exact size delta reporting.
- **Built-in Demo Fixtures**: 1-click *Load Demo PDF* and *Load Sample PNGs* generators for instant offline testing.
- **Installable Offline PWA**: Compliant `public/manifest.json`, offline-first `public/sw.js`, PNG + maskable icon set, and in-app install prompt.
- **Termux ARM64 CLI (`cli.mjs`)**: Standalone Node.js CLI supporting `merge`, `split`, `rotate`, `watermark`, `scrub`, `optimize`, `inspect`, and `--help`.
- **Benchmark & Automated Test Suite**: `npm run bench` (RSS MB, V8 heap MB, ms latency) and 10 `node:test` automated unit tests (`npm test`) verified via GitHub Actions CI.
