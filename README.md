# PocketPDF

[![License: MIT](https://img.shields.io/badge/License-MIT-06b6d4.svg)](./LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-22%20%7C%2024%20ARM64-10b981.svg)](https://nodejs.org)
[![Zero Upload](https://img.shields.io/badge/Privacy-100%25%20Offline%20Zero--Upload-10b981.svg)](#zero-upload-privacy-receipt)
[![CI](https://img.shields.io/badge/CI-GitHub%20Actions-0b1229.svg)](./.github/workflows/ci.yml)

**PocketPDF** is a 100% offline, zero-upload, zero-Docker PDF Swiss Army Knife inspired by Stirling-PDF — engineered for **Android smartphones (installable PWA + Termux ARM64 CLI)** and **desktop browsers** at **₹0 server cost**.

Every single byte transformation runs locally in pure TypeScript/JavaScript using [`pdf-lib`](https://pdf-lib.js.org/) and Web Crypto / `node:crypto`. No Java, no Docker, no remote uploads, no paywalls.

---

## Architecture & Batch Pipeline Flow

```mermaid
flowchart LR
    A[Local PDF / PNG / JPG Inputs] --> B[In-Memory pdf-lib Engine]
    B --> C{Single Tool or Batch Pipeline}
    C --> D[Merge / Split / Rotate / Delete / Reorder]
    C --> E[Watermark / Page Numbers / Images-to-PDF]
    C --> F[Scrub Metadata & Object-Stream Optimize]
    D & E & F --> G[SHA-256 Privacy Receipt Generator]
    G --> H[Downloadable Local PDF + Cryptographic Proof]
```

---

## 10 Real Offline PDF Tools

| # | Tool | Description |
|---|---|---|
| 1 | **Merge PDFs** | Combine multiple PDFs in custom drag/reorder sequence. |
| 2 | **Split & Extract** | Extract exact page expressions (e.g. `"1-3, 5, 7-9"`). |
| 3 | **Rotate Pages** | Rotate all or selected pages by `90°`, `180°`, or `270°`. |
| 4 | **Delete Pages** | Tap pages to cleanly strip unwanted pages from a document. |
| 5 | **Reorder Pages** | Rearrange page sequence arbitrarily or reverse in one tap. |
| 6 | **Diagonal Watermark** | Stamp translucent diagonal text with custom opacity, size, and angle. |
| 7 | **Page Numbers** | Stamp formatted page numbers (`1 / N`, `1`, `- 1 -`) at footer or header. |
| 8 | **Images to PDF** | Convert PNG/JPEG photos into cleanly fitted portrait/landscape A4 pages. |
| 9 | **Inspect & Scrub Metadata** | Audit and strip hidden `Title`, `Author`, `Subject`, `Creator`, `Producer`, `Keywords`, and timestamps. |
| 10 | **Optimize PDF** | Repack PDF structures with `useObjectStreams: true` and report exact byte savings. |

### Built-In Differentiators
- **Batch Pipeline Recipes**: Chain multiple operations atomically in one tap (e.g. *Merge → Scrub Metadata → Page Numbers → Watermark → Optimize*).
- **Zero-Upload Privacy Receipt**: Computes deterministic Input & Output SHA-256 hashes, processing latency (ms), and exact size delta to prove 100% local execution.
- **1-Click Demo Fixtures**: Built-in *Load Demo PDF* and *Load Sample PNGs* generators let anyone test all 10 tools without searching for test files.

---

## Comparison: PocketPDF vs. Stirling-PDF & Cloud PDF Tools

| Capability | PocketPDF | Stirling-PDF (Docker) | Cloud PDF Websites |
|---|---|---|---|
| **File Privacy** | 100% On-Device (0 uploads) | Self-hosted server | Uploaded to 3rd-party servers |
| **Runtime Requirements** | Pure JS / Node / Browser | Docker + JVM (~500 MB+ RAM) | Internet + Browser |
| **Android Termux ARM64** | Native CLI (`cli.mjs`) + PWA | Heavy container workaround | Not supported |
| **Offline / Airplane Mode** | Full PWA Service Worker + CLI | Only on LAN/localhost server | Fails offline |
| **Cryptographic Proof** | Input/Output SHA-256 Receipt | Not built-in | None |
| **Cost** | **₹0** (MIT Open Source) | VPS / Home Server electricity | Subscriptions / file caps |

---

## Quick Start

### 1. Desktop & Installable Android PWA

```bash
npm install --no-audit --no-fund
npm run dev
```

Open `http://localhost:3000` (or deploy static `dist/` from `npm run build`), then tap **Install Offline App** / **Add to Home Screen** on Android Chrome or Safari to run offline anytime.

### 2. Termux ARM64 CLI (Android) & Node.js CLI

```bash
# On Android Termux (Node 22 or Node 24 ARM64)
pkg update && pkg install nodejs-lts git
npm install --no-audit --no-fund

# CLI Examples
node cli.mjs merge out.pdf a.pdf b.pdf
node cli.mjs split input.pdf "1-2" out.pdf
node cli.mjs rotate input.pdf 90 out.pdf
node cli.mjs watermark input.pdf "CONFIDENTIAL" out.pdf
node cli.mjs scrub input.pdf out.pdf
node cli.mjs inspect input.pdf
node cli.mjs --help
```

### 3. Tests, Type-Check & Local Benchmark

```bash
npm run lint   # TypeScript verification (tsc --noEmit)
npm test       # 10 automated node:test specs on real generated PDFs
npm run bench  # Real RSS (MB), V8 Heap (MB), and latency (ms) benchmark
```

---

## License

MIT © 2026 [Praduman Supanekar](./LICENSE)
