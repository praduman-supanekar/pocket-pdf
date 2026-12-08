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
<img src="https://img.shields.io/badge/Release-v1.0.0-06b6d4?style=for-the-badge" alt="Release v1.0.0" />
<a href="./LICENSE">
  <img src="https://img.shields.io/badge/License-MIT-10b981?style=for-the-badge" alt="MIT License" />
</a>
<img src="https://img.shields.io/badge/Privacy-Zero%20Upload-10b981?style=for-the-badge" alt="Zero Upload" />
<img src="https://img.shields.io/badge/Runtime-Zero%20Docker-0b1229?style=for-the-badge&labelColor=050816" alt="Zero Docker" />
<img src="https://img.shields.io/badge/Tests-10%2F10%20Passing-10b981?style=for-the-badge" alt="Tests 10/10 Passing" />
<img src="https://img.shields.io/badge/Termux-ARM64%20Ready-06b6d4?style=for-the-badge" alt="Termux ARM64" />

<br /><br />

**PocketPDF** is a privacy-first, open-source PDF Swiss Army Knife inspired by Stirling-PDF — built in pure TypeScript &amp; `pdf-lib` to run **100% offline** in **Android Chrome PWA**, **Termux ARM64 CLI**, and **desktop browsers** with **zero server uploads**, **zero Docker**, and **₹0 hosting cost**.

</div>

<img src="./assets/divider.svg" alt="" width="100%" />

## Why PocketPDF

| Capability | **PocketPDF** | **Stirling-PDF (Java / Docker)** | **Online PDF Sites (iLovePDF / SmallPDF)** |
| :--- | :--- | :--- | :--- |
| **Privacy & Uploads** | **Zero uploads** — 100% on-device memory | Self-hosted server required | Uploaded to third-party cloud servers |
| **Android / Mobile Support** | **Native Installable PWA + Termux ARM64 CLI** | Heavy desktop/server web UI | Mobile web with ads &amp; paywalls |
| **RAM Footprint** | **~89 MB RSS / ~20 MB V8 Heap** (measured on ARM64) | JVM + container (~500 MB–1 GB+) | Remote server (requires active connection) |
| **Docker Requirement** | **None** (pure JS/TS `pdf-lib`) | Docker / Java 17+ required | None (cloud hosted) |
| **Offline / Airplane Mode** | **Full offline Service Worker + local CLI** | Requires running LAN/localhost container | Fails offline |
| **Cost** | **₹0** (MIT Open Source + Free GitHub Pages) | VPS / home server hardware &amp; electricity | Freemium caps &amp; paid subscriptions |

<img src="./assets/divider.svg" alt="" width="100%" />

## Feature Showcase

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>Merge PDFs</h3>
      <p>Combine two or more PDF documents in your exact custom sequence with interactive queue reordering.</p>
    </td>
    <td width="50%" valign="top">
      <h3>Split &amp; Extract</h3>
      <p>Extract precise page expressions such as <code>"1-3, 5, 7-9"</code> with strict bounds validation.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>Rotate Pages</h3>
      <p>Rotate all pages or specific page ranges clockwise by <code>90°</code>, <code>180°</code>, or <code>270°</code>.</p>
    </td>
    <td width="50%" valign="top">
      <h3>Delete Pages</h3>
      <p>Tap individual pages to strip unwanted sheets cleanly while guarding against empty output documents.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>Reorder Pages</h3>
      <p>Rearrange pages into any arbitrary sequence or reverse page order in one tap without re-encoding.</p>
    </td>
    <td width="50%" valign="top">
      <h3>Diagonal Watermark</h3>
      <p>Stamp translucent diagonal text watermarks across every page with configurable opacity, font size, and angle.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>Page Numbers</h3>
      <p>Stamp crisp typographic numbering (<code>1 / N</code>, <code>1</code>, or <code>- 1 -</code>) at bottom-center, bottom-right, or top-right.</p>
    </td>
    <td width="50%" valign="top">
      <h3>Images to PDF</h3>
      <p>Convert PNG and JPEG images into cleanly fitted portrait or landscape A4 pages, plus 1-click sample PNG fixtures.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>Inspect &amp; Scrub Metadata</h3>
      <p>Audit and completely strip hidden <code>Title</code>, <code>Author</code>, <code>Subject</code>, <code>Creator</code>, <code>Producer</code>, <code>Keywords</code>, and timestamps before sharing resumes or contracts.</p>
    </td>
    <td width="50%" valign="top">
      <h3>Optimize PDF</h3>
      <p>Repack internal cross-reference tables with <code>useObjectStreams: true</code> and report exact before/after byte savings.</p>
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
    A["Local File (PDF / PNG / JPG)"] --> B["Pure JS pdf-lib Engine"]
    B --> C["Batch Pipeline / Single Tool"]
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
| **Automated Test Suite (`npm test`)** | `10/10` passing |

<img src="./assets/divider.svg" alt="" width="100%" />

## Quick Start

### Android Chrome PWA (Install Offline)

1. Open the live app on Android Chrome: **[https://praduman-supanekar.github.io/pocket-pdf/](https://praduman-supanekar.github.io/pocket-pdf/)**
2. Tap the **Install Offline App** button (or Chrome menu → **Add to Home screen**).
3. Launch **PocketPDF** from your home screen — every tool works in airplane mode with zero network requests.
4. Tap **Load Demo PDF** to test all 10 tools and batch pipelines immediately without uploading your own file.

### Android Termux ARM64 CLI

```bash
pkg update && pkg install nodejs-lts git
git clone https://github.com/praduman-supanekar/pocket-pdf.git
cd pocket-pdf
npm install --no-audit --no-fund

# Run offline CLI commands directly on Android ARM64
node cli.mjs merge out.pdf a.pdf b.pdf
node cli.mjs split input.pdf "1-2" out.pdf
node cli.mjs rotate input.pdf 90 out.pdf
node cli.mjs watermark input.pdf "CONFIDENTIAL" out.pdf
node cli.mjs scrub input.pdf out.pdf
node cli.mjs inspect input.pdf
node cli.mjs --help
```

### Desktop Browser & Local Development

```bash
git clone https://github.com/praduman-supanekar/pocket-pdf.git
cd pocket-pdf
npm install --no-audit --no-fund

npm run dev     # Start local Vite dev server on http://localhost:3000
npm run lint    # Strict TypeScript check (tsc --noEmit)
npm test        # Run all 10 automated node:test PDF engine specs
npm run bench   # Measure local RSS, V8 heap, and latency
npm run build   # Build static offline PWA into dist/
```

<img src="./assets/divider.svg" alt="" width="100%" />

## Contributing & License

Contributions are welcome! Read [`CONTRIBUTING.md`](./CONTRIBUTING.md) and [`CHANGELOG.md`](./CHANGELOG.md) for guidelines and release history.

Released under the **[MIT License](./LICENSE)** — Copyright © 2026 **Praduman Supanekar**.
