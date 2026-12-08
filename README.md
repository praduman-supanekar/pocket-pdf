<div align="center">

<img src="./assets/hero-banner.svg" alt="PocketPDF — 100% Offline Zero-Upload PDF Swiss Army Knife" width="100%" />

<br />

<a href="https://praduman-supanekar.github.io/pocket-pdf/">
  <img src="https://img.shields.io/badge/%F0%9F%9A%80%20Try%20Live%20Offline%20PWA-06b6d4?style=for-the-badge&logo=pwa&logoColor=050816" alt="Try Live Offline PWA" height="38" />
</a>

<br /><br />

<a href="https://github.com/praduman-supanekar/pocket-pdf/actions/workflows/ci.yml">
  <img src="https://github.com/praduman-supanekar/pocket-pdf/actions/workflows/ci.yml/badge.svg" alt="CI Status" />
</a>
<img src="https://img.shields.io/badge/Release-v2.0.0-06b6d4?style=for-the-badge" alt="Release v2.0.0" />
<img src="https://img.shields.io/badge/Tools-22%20Offline%20Tools-8b5cf6?style=for-the-badge" alt="22 Offline Tools" />
<a href="./LICENSE">
  <img src="https://img.shields.io/badge/License-MIT-10b981?style=for-the-badge" alt="MIT License" />
</a>
<img src="https://img.shields.io/badge/Privacy-Zero%20Upload-10b981?style=for-the-badge" alt="Zero Upload" />
<img src="https://img.shields.io/badge/Runtime-Zero%20Docker-0b1229?style=for-the-badge&labelColor=050816" alt="Zero Docker" />
<img src="https://img.shields.io/badge/Tests-16%2F16%20Passing-10b981?style=for-the-badge" alt="Tests 16/16 Passing" />
<img src="https://img.shields.io/badge/Termux-ARM64%20Ready-06b6d4?style=for-the-badge" alt="Termux ARM64" />

<br /><br />

**PocketPDF v2.0.0** is a privacy-first, open-source **22-tool PDF Swiss Army Knife** inspired by Stirling-PDF — built in pure TypeScript &amp; `pdf-lib` to run **100% offline** in **Android Chrome PWA (with Web Share Target)**, **Termux ARM64 CLI**, and **desktop browsers** with **zero server uploads**, **zero Docker**, and **₹0 hosting cost**.

</div>

<img src="./assets/divider.svg" alt="" width="100%" />

## Why PocketPDF

| Capability | **PocketPDF v2.0.0** | **Stirling-PDF (Java / Docker)** | **Online PDF Sites (iLovePDF / SmallPDF)** |
| :--- | :--- | :--- | :--- |
| **Privacy & Uploads** | **Zero uploads** — 100% on-device memory | Self-hosted server required | Uploaded to third-party cloud servers |
| **Android / Mobile Support** | **Installable PWA + Android Share Target + Termux ARM64 CLI** | Heavy desktop/server web UI | Mobile web with ads &amp; paywalls |
| **RAM Footprint** | **~89 MB RSS / ~20 MB V8 Heap** (measured on ARM64) | JVM + container (~500 MB–1 GB+) | Remote server (requires active connection) |
| **Docker Requirement** | **None** (pure JS/TS `pdf-lib`) | Docker / Java 17+ required | None (cloud hosted) |
| **Offline / Airplane Mode** | **Full offline Service Worker + local CLI** | Requires running LAN/localhost container | Fails offline |
| **Cost** | **₹0** (MIT Open Source + Free GitHub Pages) | VPS / home server hardware &amp; electricity | Freemium caps &amp; paid subscriptions |

<img src="./assets/divider.svg" alt="" width="100%" />

## All 22 Offline PDF Tools

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>Organize &amp; Pages (9 Tools)</h3>
      <ul>
        <li><strong>Merge PDFs</strong> — Combine multiple PDFs in custom sequence.</li>
        <li><strong>Auto-TOC Merge</strong> — Merge PDFs and prepend a generated Table of Contents page listing every file title &amp; starting page.</li>
        <li><strong>Split &amp; Extract</strong> — Extract exact page ranges (<code>"1-3, 5, 7-9"</code>).</li>
        <li><strong>Split by Max Size</strong> — Split large PDFs into chunks strictly under a byte cap (e.g. 200 KB / 2 MB for govt portals).</li>
        <li><strong>Split Book Spreads</strong> — Slice wide dual-page spreads vertically down the center into mobile-readable single pages.</li>
        <li><strong>Interleave Scanner Stacks</strong> — Combine front/back duplex scan stacks (supports reversed back stacks).</li>
        <li><strong>Rotate Pages</strong> — Rotate all or selected pages by <code>90°</code>, <code>180°</code>, or <code>270°</code>.</li>
        <li><strong>Delete Pages</strong> — Strip unwanted pages cleanly with safe guards.</li>
        <li><strong>Reorder Pages</strong> — Rearrange or reverse page order arbitrarily.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>Edit, Sign, Forms &amp; Presets (13 Tools)</h3>
      <ul>
        <li><strong>Diagonal Watermark</strong> — Translucent diagonal text across pages.</li>
        <li><strong>Visual Signature Stamp</strong> — Touch-friendly Canvas Signature Pad (explicitly labeled <em>Visual Signature — Non-Cryptographic</em>).</li>
        <li><strong>Page Numbers</strong> — Typographic numbering (<code>1 / N</code>, <code>1</code>, <code>- 1 -</code>).</li>
        <li><strong>Headers &amp; Footers</strong> — Left/right custom headers &amp; footers with <code>{page}</code> / <code>{total}</code> tokens.</li>
        <li><strong>Bates Numbering</strong> — Sequential padded legal/audit IDs (<code>EXHIBIT-000001</code>).</li>
        <li><strong>Images to PDF</strong> — Auto-oriented PNG/JPEG to A4 PDF conversion.</li>
        <li><strong>AcroForm Inspector &amp; Filler</strong> — Read &amp; fill interactive text/checkbox forms with optional permanent flattening.</li>
        <li><strong>Resize Pages</strong> — Standardize to <code>A4</code>, <code>LETTER</code>, <code>LEGAL</code>, or <code>A5</code>.</li>
        <li><strong>Crop Margins</strong> — Trim <code>CropBox</code> margins in PDF points.</li>
        <li><strong>N-Up Slide Sheets</strong> — 2-Up and 4-Up A4 lecture handouts.</li>
        <li><strong>Booklet Imposition</strong> — Pad to multiple of 4 for saddle-stitch folding.</li>
        <li><strong>Scrub Metadata</strong> — Strip Title, Author, Creator, Producer, Keywords &amp; timestamps.</li>
        <li><strong>Optimize PDF</strong> — Compressed object-stream repacking with exact byte delta.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>Batch Pipeline Recipes</h3>
      <p>Chain multiple operations atomically in one tap (e.g. <em>Merge → Scrub Metadata → Page Numbers → Watermark → Optimize</em>) with step-by-step latency logs.</p>
    </td>
    <td width="50%" valign="top">
      <h3>SHA-256 Privacy Proof Receipt</h3>
      <p>Computes deterministic Input &amp; Output SHA-256 digests via Web Crypto / <code>node:crypto</code>, exact byte delta, and local latency proving <strong>0 bytes uploaded</strong>.</p>
    </td>
  </tr>
</table>

<img src="./assets/divider.svg" alt="" width="100%" />

## Architecture Flowchart

```mermaid
flowchart LR
    A["Local File / Android Share Sheet"] --> B["Pure JS pdf-lib Engine (22 Tools)"]
    B --> C["Batch Pipeline / Single Tool / Canvas Sign"]
    C --> D["WebCrypto / node:crypto SHA-256 Receipt"]
    D --> E["Local Download · 0 Bytes Uploaded"]
```

<img src="./assets/divider.svg" alt="" width="100%" />

## Verified Galaxy A17 5G ARM64 Benchmark

Measured locally on **Samsung Galaxy A17 5G** (`android/arm64`, Node `v24.17.0`) running `npm run bench` and `npm test`:

| Operation | Measured Latency | Notes |
| :--- | :---: | :--- |
| **Merge 24 pages** | `84.33 ms` | Multi-document in-memory assembly |
| **Watermark 24 pages** | `99.69 ms` | Translucent diagonal text across all pages |
| **Scrub Hidden Metadata (24 pages)** | `66.75 ms` | Full Info dictionary &amp; timestamp removal |
| **Optimize Object Streams** | `22.58 ms` | Repack with `useObjectStreams: true` |
| **Full Multi-Step Pipeline** | `702.64 ms` | End-to-end generation + merge + watermark + scrub + optimize |

| Runtime Metric | Measured Value |
| :--- | :---: |
| **Peak RSS Memory** | `88.97 MB` |
| **Peak V8 Heap** | `19.57 MB` |
| **Automated Test Suite (`npm test`)** | `16/16` passing |

<img src="./assets/divider.svg" alt="" width="100%" />

## Quick Start

### Android Chrome PWA (Install Offline &amp; Share Target)

1. Open the live app on Android Chrome: **[https://praduman-supanekar.github.io/pocket-pdf/](https://praduman-supanekar.github.io/pocket-pdf/)**
2. Tap **Install Offline App** (or Chrome menu → **Add to Home screen**).
3. Share any PDF directly from **WhatsApp, Gmail, or Files → PocketPDF** via Android Web Share Target — handled 100% locally by the Service Worker.
4. Tap **Load Demo PDF (1-Tap Test)** to explore all 22 tools immediately without uploading personal files.

### Android Termux ARM64 CLI

```bash
pkg update && pkg install nodejs-lts git
git clone https://github.com/praduman-supanekar/pocket-pdf.git
cd pocket-pdf
npm install --no-audit --no-fund

# Run offline v2.0.0 CLI commands directly on Android ARM64
node cli.mjs merge out.pdf a.pdf b.pdf
node cli.mjs toc-merge binder.pdf cover.pdf report.pdf appendix.pdf
node cli.mjs split input.pdf "1-2" out.pdf
node cli.mjs split-size large.pdf 200 ./portal-chunks
node cli.mjs split-spreads book-scan.pdf mobile-pages.pdf
node cli.mjs interleave fronts.pdf backs.pdf duplex.pdf --reverse-back
node cli.mjs bates exhibits.pdf "EX-" 100 exhibits-bates.pdf
node cli.mjs resize scan.pdf A4 scan-a4.pdf
node cli.mjs nup slides.pdf 4 slides-4up.pdf
node cli.mjs rotate input.pdf 90 out.pdf
node cli.mjs watermark input.pdf "CONFIDENTIAL" out.pdf
node cli.mjs scrub input.pdf out.pdf
node cli.mjs inspect input.pdf
node cli.mjs --help
```

### Desktop Browser &amp; Local Development

```bash
git clone https://github.com/praduman-supanekar/pocket-pdf.git
cd pocket-pdf
npm install --no-audit --no-fund

npm run dev     # Start local Vite dev server on http://localhost:3000
npm run lint    # Strict TypeScript check (tsc --noEmit)
npm test        # Run all 16 automated node:test PDF engine specs
npm run bench   # Measure local RSS, V8 heap, and latency
npm run build   # Build static offline PWA into dist/
```

<img src="./assets/divider.svg" alt="" width="100%" />

## Contributing &amp; License

Contributions are welcome! Read [`CONTRIBUTING.md`](./CONTRIBUTING.md) and [`CHANGELOG.md`](./CHANGELOG.md) for guidelines and release history.

Released under the **[MIT License](./LICENSE)** — Copyright © 2026 **Praduman Supanekar**.
