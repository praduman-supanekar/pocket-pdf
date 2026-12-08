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
<img src="https://img.shields.io/badge/Release-v2.5.0-06b6d4?style=for-the-badge" alt="Release v2.5.0" />
<img src="https://img.shields.io/badge/Tools-28%20Offline%20Tools-8b5cf6?style=for-the-badge" alt="28 Offline Tools" />
<a href="./LICENSE">
  <img src="https://img.shields.io/badge/License-MIT-10b981?style=for-the-badge" alt="MIT License" />
</a>
<img src="https://img.shields.io/badge/Privacy-Zero%20Upload-10b981?style=for-the-badge" alt="Zero Upload" />
<img src="https://img.shields.io/badge/Runtime-Zero%20Docker-0b1229?style=for-the-badge&labelColor=050816" alt="Zero Docker" />
<img src="https://img.shields.io/badge/Tests-22%2F22%20Passing-10b981?style=for-the-badge" alt="Tests 22/22 Passing" />
<img src="https://img.shields.io/badge/Termux-ARM64%20Ready-06b6d4?style=for-the-badge" alt="Termux ARM64" />

<br /><br />

**PocketPDF v2.5.0** is a privacy-first, open-source **28-tool Offline PDF Swiss Army Knife & Mobile PDF Reader** inspired by Stirling-PDF — powered by `pdf-lib`, lazy-loaded local-worker `pdfjs-dist`, and `fflate` to run **100% offline** in **Android Chrome PWA (with Web Share Target)**, **Termux ARM64 CLI**, and **desktop browsers** with **zero server uploads**, **zero external CDNs**, **zero Docker**, and **₹0 hosting cost**.

</div>

<img src="./assets/divider.svg" alt="" width="100%" />

## Why PocketPDF

| Capability | **PocketPDF v2.5.0** | **Stirling-PDF (Java / Docker)** | **Online PDF Sites (iLovePDF / SmallPDF)** |
| :--- | :--- | :--- | :--- |
| **Privacy & Uploads** | **Zero uploads** — 100% on-device memory + True Rasterized Redaction | Self-hosted server required | Uploaded to third-party cloud servers |
| **Android / Mobile Support** | **Installable PWA + Reader (Night/Sepia/TTS) + Share Target + Termux CLI** | Heavy desktop/server web UI | Mobile web with ads &amp; paywalls |
| **Indian Privacy & Portal Tools** | **Verhoeff Aadhaar Masking, PAN/UPI/IFSC Scanner, UPSC `<200 KB` Compress, Resume ATS** | Generic server tools | Cloud-dependent, paywalled |
| **Docker Requirement** | **None** (pure JS/TS `pdf-lib` + lazy local `pdfjs-dist` + `fflate`) | Docker / Java 17+ required | None (cloud hosted) |
| **Offline / Airplane Mode** | **Full offline Service Worker + bundled worker + local CLI** | Requires running LAN/localhost container | Fails offline |
| **Cost** | **₹0** (MIT Open Source + Free GitHub Pages) | VPS / home server hardware &amp; electricity | Freemium caps &amp; paid subscriptions |

<img src="./assets/divider.svg" alt="" width="100%" />

## Feature Showcase (28 Offline Tools + Mobile Reader)

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>Pages &amp; Layout (13 Tools)</h3>
      <ul>
        <li><strong>Merge &amp; Auto-TOC Merge</strong> — Combine PDFs or prepend an auto-generated Table of Contents page.</li>
        <li><strong>Split &amp; Extract / Split by Max Size</strong> — Extract page ranges or split under strict byte limits (200 KB / 2 MB).</li>
        <li><strong>Split Book Spreads &amp; Interleave</strong> — Slice dual-page spreads for phones or combine duplex scanner stacks.</li>
        <li><strong>Rotate, Delete &amp; Reorder</strong> — Fast non-destructive page manipulation.</li>
        <li><strong>Resize, Crop, N-Up (2/4) &amp; Booklet</strong> — Standardize to A4/Letter/Legal/A5, crop margins, tile slides, or impose saddle-stitch booklets.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>Edit, Sign &amp; Convert (10 Tools)</h3>
      <ul>
        <li><strong>Visual Signature Stamp</strong> — Touch-friendly Canvas Signature Pad (<em>Visual Signature — Non-Cryptographic</em>).</li>
        <li><strong>AcroForm Inspector &amp; Filler</strong> — Fill interactive text/checkbox forms and optionally flatten permanently.</li>
        <li><strong>Watermark, Page Numbers, Headers/Footers &amp; Bates IDs</strong> — Complete legal &amp; audit stamping suite.</li>
        <li><strong>Images → PDF &amp; PDF → Images ZIP</strong> — Convert PNG/JPEG/WebP both ways with offline <code>fflate</code> ZIP export.</li>
        <li><strong>PDF → TXT &amp; Markdown (.md)</strong> — Spatial text extraction with automatic heading detection.</li>
        <li><strong>Target Size Compressor</strong> — Binary-search JPEG quality &amp; DPI for <code>&lt;200 KB</code>, <code>&lt;500 KB</code>, <code>&lt;1 MB</code>, <code>&lt;2 MB</code> portals.</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>Privacy, Redaction &amp; Intelligence (5 Tools)</h3>
      <ul>
        <li><strong>Indian PII Scanner &amp; True Rasterized Redaction</strong> — Real <strong>Verhoeff</strong> Aadhaar validation + Masked Aadhaar Mode (blacks out first 8 digits), PAN, IFSC, UPI, Mobile, Email, and <strong>Luhn</strong> Card detection; rasterizes pixels to destroy text streams and proves <code>0</code> leaks post-redaction.</li>
        <li><strong>Resume ATS Readiness (0–100)</strong> — Detects image-only scanned resumes, portal file size limits, contact extractability, and metadata leaks.</li>
        <li><strong>PDF Text &amp; Amount Diff</strong> — Line-by-line diff highlighting altered invoice/contract currency amounts.</li>
        <li><strong>Metadata Inspector &amp; Scrub + Object-Stream Optimize</strong> — Strip hidden metadata fingerprints and repack structures.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>Mobile PDF Reader &amp; Privacy Proof</h3>
      <ul>
        <li><strong>Offline Mobile PDF Reader</strong> — Smooth page navigation, Fit-to-Width zoom, <strong>Night Mode</strong> (dark inversion), <strong>Sepia Mode</strong>, in-document text search, and <strong>Offline Text-to-Speech</strong>.</li>
        <li><strong>Batch Pipeline Recipes</strong> — Chain multiple operations atomically with step-by-step latency logs.</li>
        <li><strong>SHA-256 Privacy Proof Receipt</strong> — Deterministic Input &amp; Output SHA-256 hashes proving <strong>0 bytes uploaded</strong>.</li>
      </ul>
    </td>
  </tr>
</table>

<img src="./assets/divider.svg" alt="" width="100%" />

## Architecture Flowchart

```mermaid
flowchart LR
    A["Local File / Android Share Sheet"] --> B["pdf-lib + Lazy Local pdfjs-dist + fflate"]
    B --> C["28 Tools · Reader · PII Redaction · ATS · Diff"]
    C --> D["Post-Redaction Audit + SHA-256 Receipt"]
    D --> E["Local Download · 0 Bytes Uploaded"]
```

<img src="./assets/divider.svg" alt="" width="100%" />

## Quick Start

### Android Chrome PWA (Install Offline &amp; Share Target)

1. Open the live app on Android Chrome: **[https://praduman-supanekar.github.io/pocket-pdf/](https://praduman-supanekar.github.io/pocket-pdf/)**
2. Tap **Install Offline App** (or Chrome menu → **Add to Home screen**).
3. Share any PDF directly from **WhatsApp, Gmail, or Files → PocketPDF** via Android Web Share Target — handled 100% locally by the Service Worker.
4. Tap **Load Demo PDF (1-Tap Test)** or **Load Demo KYC / PII PDF** to test every tool offline without uploading personal files.

### Android Termux ARM64 CLI

```bash
pkg update && pkg install nodejs-lts git
git clone https://github.com/praduman-supanekar/pocket-pdf.git
cd pocket-pdf
npm install --no-audit --no-fund

node cli.mjs merge out.pdf a.pdf b.pdf
node cli.mjs toc-merge binder.pdf cover.pdf report.pdf appendix.pdf
node cli.mjs split input.pdf "1-2" out.pdf
node cli.mjs split-size large.pdf 200 ./portal-chunks
node cli.mjs split-spreads book-scan.pdf mobile-pages.pdf
node cli.mjs interleave fronts.pdf backs.pdf duplex.pdf --reverse-back
node cli.mjs bates exhibits.pdf "EX-" 100 exhibits-bates.pdf
node cli.mjs resize scan.pdf A4 scan-a4.pdf
node cli.mjs nup slides.pdf 4 slides-4up.pdf
node cli.mjs scrub input.pdf out.pdf
node cli.mjs inspect input.pdf
```

### Desktop Browser &amp; Local Development

```bash
git clone https://github.com/praduman-supanekar/pocket-pdf.git
cd pocket-pdf
npm install --no-audit --no-fund

npm run dev     # Start local Vite dev server on http://localhost:3000
npm run lint    # Strict TypeScript check (tsc --noEmit)
npm test        # Run all 22 automated node:test specs
npm run bench   # Measure local RSS, V8 heap, and latency
npm run build   # Build static offline PWA into dist/
```

<img src="./assets/divider.svg" alt="" width="100%" />

## Contributing &amp; License

Contributions are welcome! Read [`CONTRIBUTING.md`](./CONTRIBUTING.md) and [`CHANGELOG.md`](./CHANGELOG.md) for guidelines and release history.

Released under the **[MIT License](./LICENSE)** — Copyright © 2026 **Praduman Supanekar**.
