# Contributing to PocketPDF

Thank you for helping improve **PocketPDF** — a 100% offline, zero-upload PDF toolkit built for Android PWAs, desktop browsers, and Termux ARM64 CLI.

## Guiding Principles

1. **100% Local Processing**: Every PDF or image transformation must execute strictly on-device using pure JS/TS (`pdf-lib`, Web Crypto / `node:crypto`). Never introduce server uploads, telemetry beacons, or external API calls.
2. **Lean Dependencies**: Keep `package.json` minimal so `npm install --no-audit --no-fund` succeeds cleanly on Node 22 (GitHub Actions CI) and Node 24 (Termux ARM64).
3. **Real Deterministic Tests**: Every new tool or pipeline step must include an automated `node:test` case operating on programmatically generated PDFs or PNGs in `src/tests/pdfEngine.test.ts`.
4. **Mobile-First Ergonomics**: Maintain `>= 44px` touch targets and zero horizontal overflow on 360px–420px Android viewports.

## Local Development

```bash
npm install --no-audit --no-fund
npm run dev      # Launch Vite dev server on port 3000
npm run lint     # TypeScript strict type-check (tsc --noEmit)
npm test         # Run all 10 automated PDF engine tests
npm run bench    # Run RSS memory, V8 heap, and latency benchmark
npm run build    # Verify production bundle
```

## Pull Request Checklist

- [ ] `npm run lint` passes with zero errors
- [ ] `npm test` passes (100% green)
- [ ] `node cli.mjs --help` and affected CLI commands work cleanly
- [ ] No external network requests added for PDF processing
- [ ] `CHANGELOG.md` updated under `[Unreleased]`
