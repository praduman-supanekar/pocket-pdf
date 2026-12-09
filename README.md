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
<img src="https://img.shields.io/badge/Release-v5.3.0-06b6d4?style=for-the-badge" alt="Release v5.3.0" />
<img src="https://img.shields.io/badge/Tools-156%20Offline%20Tools%20%C2%B7%2035%20Domains-8b5cf6?style=for-the-badge" alt="156 Offline Tools across 35 Domains" />
<a href="./LICENSE">
  <img src="https://img.shields.io/badge/License-MIT-10b981?style=for-the-badge" alt="MIT License" />
</a>
<img src="https://img.shields.io/badge/Privacy-Zero%20Upload-10b981?style=for-the-badge" alt="Zero Upload" />
<img src="https://img.shields.io/badge/Runtime-Zero%20Docker-0b1229?style=for-the-badge&labelColor=050816" alt="Zero Docker" />
<img src="https://img.shields.io/badge/Tests-179%2F179%20Passing-10b981?style=for-the-badge" alt="Tests 179/179 Passing" />
<img src="https://img.shields.io/badge/Termux-ARM64%20Ready-06b6d4?style=for-the-badge" alt="Termux ARM64" />

<br /><br />

**PocketPDF v5.3.0** is a privacy-first, open-source **156-Tool Offline PDF Productivity Platform, Mobile PDF Reader & Intelligent Feature Discovery Center** (completing the full **Category A → Category T** offline roadmap across **35 scalable domains** / **162 live features**) with true lazy-loaded tool chunks (`React.lazy`), offline intent/typo-tolerant search (`Ctrl+K`), multi-step PDF workflow macro chains, styled divider binder merges, vector thumbnail contact sheets, blueprint wall-poster tiling, deterministic LCS contract redline reports, forensic evidence ZIP + Chain-of-Custody affidavits, Business Proposal/SOW & ATS Resume builders, interactive Meeting Minutes (MoM) trackers, classification ribbons, batch metadata scrub ZIPs, font/CMap auditing, PDF/UA quick-fixing, and bulk CSV QR badge sheets — powered by `pdf-lib`, `@pdf-lib/fontkit`, lazy-loaded local-worker `pdfjs-dist`, bundled `@neslinesli93/qpdf-wasm` (real ISO 32000-2 AES-256), Web Crypto AES-256-GCM, and `fflate` to run **100% offline** in **Android Chrome PWA**, **Termux ARM64 CLI**, and **desktop browsers** with **zero server uploads**, **zero external CDNs**, **zero Docker**, and **₹0 hosting cost**.

</div>

<img src="./assets/divider.svg" alt="" width="100%" />

## Why PocketPDF

| Capability | **PocketPDF v3.5.0** | **Stirling-PDF (Java / Docker)** | **Online PDF Sites (iLovePDF / SmallPDF)** |
| :--- | :--- | :--- | :--- |
| **Privacy & Uploads** | **Zero uploads** — 100% on-device RAM + AES-256 + True Redaction + Encrypted Recipe Vault + Panic Wipe | Self-hosted server required | Uploaded to third-party cloud servers |
| **Android / Mobile Support** | **Installable PWA + Camera Doc Scanner + Reader + Share Target + Outbound Share + Shortcuts + Termux CLI** | Heavy desktop/server web UI | Mobile web with ads &amp; paywalls |
| **Security & Forensics** | **Real AES-256 Lock/Unlock, Vector QR/SHA-256 Seal, Preflight Audit, Object Inspector &amp; `/PageLabels`, Batch ZIP Manifest, Regex Redactor, Visual Pixel Diff, Obfuscated `/JS` &amp; XMP Scrub, EXIF/GPS Strip** | Server-side QPDF/Ghostscript | Cloud-dependent, paywalled |
| **Docker Requirement** | **None** (`pdf-lib` + `fontkit` + local `pdfjs-dist` + bundled `qpdf-wasm` + `fflate`) | Docker / Java 17+ required | None (cloud hosted) |
| **Offline / Airplane Mode** | **Full offline Service Worker + bundled worker &amp; `.wasm` + local CLI** | Requires running LAN/localhost container | Fails offline |
| **Cost** | **₹0** (MIT Open Source + Free GitHub Pages) | VPS / home server hardware &amp; electricity | Freemium caps &amp; paid subscriptions |

<img src="./assets/divider.svg" alt="" width="100%" />

## Feature Showcase (52 Offline Tools + Mobile Reader)

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>Pages &amp; Layout (18 Tools)</h3>
      <ul>
        <li><strong>Multi-PDF Batch ZIP Processor &amp; Poster Tiler</strong> — Process N PDFs into 1 ZIP + SHA-256 manifest, or vector-tile diagrams into `2×2` / `3×3` printable poster sheets with trim marks.</li>
        <li><strong>Visual Page Organizer</strong> — Live offline page thumbnails to reorder, rotate, duplicate, delete, and insert blank pages in one atomic rebuild.</li>
        <li><strong>Blank &amp; Duplicate Page Auto-Cleaner</strong> — Detects blank scanner sheets and double-fed duplicate pages locally via ink-ratio &amp; 16×16 perceptual hashing, then strips them cleanly.</li>
        <li><strong>Bookmarks &amp; Outlines Editor</strong> — Inspect, auto-populate, and write real ISO 32000 PDF <code>/Outlines</code> navigation bookmarks.</li>
        <li><strong>Merge, Auto-TOC Merge, Split &amp; Split by Max Size</strong> — Combine PDFs with generated TOCs, extract ranges, or chunk under strict byte limits (200 KB / 2 MB).</li>
        <li><strong>Split Book Spreads, Interleave, Resize, Crop, N-Up (2/4) &amp; Booklet</strong> — Complete student, scanner &amp; print imposition suite.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>Edit, Sign &amp; Convert (22 Tools)</h3>
      <ul>
        <li><strong>Camera Document Scanner + Backgrounds &amp; Stationery Templates</strong> — Mobile rear-camera auto-crop scanner plus printable Ruled, Graph Grid, Dot Grid, and Cornell Study Notes PDFs.</li>
        <li><strong>PDF Attachments Vault &amp; Offline Vector QR Stamp</strong> — Inspect/ZIP/embed/strip <code>/EmbeddedFiles</code> and stamp zero-dependency ISO 18004 vector QR + SHA-256 verification seals.</li>
        <li><strong>Interactive AcroForm Builder &amp; Filler</strong> — Add native text boxes, checkboxes, and dropdown menus to any PDF, fill values locally, and flatten permanently.</li>
        <li><strong>PDF Table → CSV &amp; JSON + Grayscale / Ink-Saver Print</strong> — Reconstruct financial ledger tables to RFC-4180 CSV/JSON and convert color PDFs for toner-saving monochrome print.</li>
        <li><strong>Markdown ↔ PDF, Annotations Lab &amp; Unicode Font Stamp</strong> — Two-way Markdown conversion, comment/link stripping, and Indic/CJK <code>.ttf</code>/<code>.otf</code> stamping.</li>
        <li><strong>Image Extract &amp; EXIF/GPS Audit, Size Breakdown, SHA-256 Dedup &amp; QPDF Repair</strong> — Lossless EXIF strip, duplicate image collapse, linearization &amp; PDF 1.4 downgrade.</li>
        <li><strong>Visual Sign, Bates IDs, Images ↔ PDF &amp; Target Size Compressor</strong> — Legal stamping, ZIP image export &amp; binary-search portal compression (<code>&lt;200 KB</code>–<code>2 MB</code>).</li>
      </ul>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>Security, Privacy &amp; Developer Tools (12 Tools)</h3>
      <ul>
        <li><strong>Object Structure Inspector &amp; ISO <code>/PageLabels</code> Editor</strong> — Enumerate indirect PDF objects &amp; font tables (JSON export) and set native Roman/Decimal logical page labels.</li>
        <li><strong>Encrypted Local Recipe Vault (AES-256-GCM)</strong> — Seal custom multi-step automation recipes locally with PBKDF2-SHA256 (100k) + AES-256-GCM and portable <code>.vault.json</code> backups compatible with Termux CLI.</li>
        <li><strong>AES-256 Lock &amp; Authorized Unlock</strong> — Real ISO 32000-2 AES-256 encryption with granular permissions and cipher inspection via bundled <code>qpdf-wasm</code>.</li>
        <li><strong>Print, Accessibility &amp; Portal Preflight Auditor</strong> — Audits PDF version, uniform geometry, font embedding, WCAG/PDF-UA tags &amp; portal gates (0–100 score + JSON export).</li>
        <li><strong>Regex Extractor &amp; Permanent Redactor</strong> — Extract GSTIN, currency amounts, phones, emails, dates, or custom regex to CSV/JSON — or permanently burn redactions with 0-leak proof.</li>
        <li><strong>Visual Pixel Diff &amp; PDF Text/Amount Diff</strong> — Compare two PDFs pixel-by-pixel with a crimson change heatmap and line-by-line currency diff.</li>
        <li><strong>Threat Scan, XMP &amp; Deep Scrub + Indian PII &amp; Resume ATS</strong> — Catches hex-obfuscated <code>/#4A#53</code> JS, shadow <code>%%EOF</code>, Verhoeff Aadhaar masking &amp; 0–100 ATS scoring.</li>
      </ul>
    </td>
    <td width="50%" valign="top">
      <h3>Vault UX, Portable Pipelines &amp; Privacy Proof</h3>
      <ul>
        <li><strong>Universal <code>Ctrl+K</code> Command Palette &amp; Vault Panic Wipe</strong> — Fuzzy-jump across all 46 tools and instantly zeroize loaded RAM buffers (<code>bytes.fill(0)</code>) + Share Inbox cache.</li>
        <li><strong>Offline Mobile PDF Reader</strong> — Smooth page navigation, Fit-to-Width zoom, <strong>Night Mode</strong>, <strong>Sepia Mode</strong>, text search, and <strong>Offline TTS</strong>.</li>
        <li><strong>Batch Pipeline &amp; CLI Recipes</strong> — Chain multiple operations in browser or via <code>node cli.mjs run recipe.json</code> with <code>--json</code> output.</li>
        <li><strong>SHA-256 Privacy Proof Receipt</strong> — Deterministic Input &amp; Output SHA-256 hashes + native Android Share proving <strong>0 bytes uploaded</strong>.</li>
      </ul>
    </td>
  </tr>
</table>

<img src="./assets/divider.svg" alt="" width="100%" />

## Architecture Flowchart

```mermaid
flowchart LR
    A["Local File / Share Sheet / LaunchQueue"] --> B["Magic-Byte Guard + pdf-lib + fontkit + pdfjs-dist + qpdf-wasm"]
    B --> C["33 Tools · AES-256 · Threat/XMP Scrub · EXIF · Dedup · PII"]
    C --> D["SHA-256 Privacy Receipt + RAM Zeroization"]
    D --> E["Local Download / Native Share · 0 Bytes Uploaded"]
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
