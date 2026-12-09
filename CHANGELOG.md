# Changelog

All notable changes to **PocketPDF** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [5.3.0] - 2026-12-09

### Added (Part 8 — Final 14 Lazy-Loaded Offline Workflows, Redline, Evidence, Proposal, ATS Resume, MoM, Fonts, PDF/UA & Bulk QR Tools → 156 Studio Tools / 162 Live Features · Category A → Category T Complete)
- **Dedicated On-Demand Lazy Chunk (`React.lazy` + `Suspense`)**: Isolated `ToolsV53Panels` into its own lazy-loaded Vite chunk (`V53_TOOL_IDS` exported from `toolRegistry.ts`) so mobile memory stays lean on Samsung Galaxy A17 5G / Termux ARM64.
- **Multi-Step Custom Offline PDF Workflow Macro Chain Runner (`runPdfMacroWorkflowChain`)**: Chains metadata scrub, watermarks, page numbers, Bates stamps, rotation, reversal, margin shrink, vector borders, and stream repack in one pass with per-step SHA-256 execution traces (zero-file ready).
- **Multi-PDF Merger with Styled Divider Covers & `/Outlines` Bookmarks (`mergePdfsWithStyledDividersAndBookmarks`)**: Compiles multi-PDF binders with vector section cover pages, source SHA-256 stamps, and clickable native `/Outlines` bookmarks (zero-file ready with 3 Demo PDFs).
- **Vector Page Thumbnail Index & Contact Sheet Builder (`generatePdfPageThumbnailIndexSheet`)**: Generates sharp 3×4 or 4×5 A4 contact sheets of embedded vector PDF page miniatures with exact page dimensions (zero-file ready).
- **Custom Poster / Blueprint Wall Tiler (`tilePdfPageAsWallPoster`)**: Splits any PDF page across an N×M A4 or US Letter wall-poster grid with dashed glue-overlap guides and tile assembly coordinates.
- **Contract Redline Diff & Amendment Report PDF (`computeContractRedlineDiff`, `generateContractRedlineReportPdf`, `extractTwoPdfsTextForRedline`)**: Deterministic LCS clause comparison for 2 PDFs or editable Draft vs Revised text, outputting a color-coded Legal Redline Amendment PDF (zero-file ready).
- **Forensic Evidence ZIP Bundle + Chain-of-Custody Affidavit PDF (`packageForensicEvidenceBundleZip`)**: Packages unmodified PDF exhibits with SHA-256 + SHA-512 hashes, `custody-manifest.json`, and a printable `00_Chain-of-Custody-Affidavit.pdf` (zero-file ready).
- **Structured Business Proposal, SOW & Executive Brief Builder (`buildBusinessProposalPdf`)**: Generates client-ready Proposals/SOWs with executive summary, milestone commercial tables, and dual acceptance signatures (zero-file ready).
- **ATS-Optimized Single-Column Vector Resume / CV Builder (`buildAtsOptimizedResumePdf`)**: Creates pure single-column selectable-text vector Resume PDFs engineered for 100% automated ATS parsing (zero-file ready).
- **Meeting Minutes (MoM) & Action-Item Tracker PDF (`buildMeetingMinutesPdf`)**: Builds structured MoM PDFs with owner/due-date tables and clickable ISO 32000 AcroForm checkboxes (zero-file ready).
- **Classification Ribbon, Banner & Corner Stamp Lab (`stampClassificationBannerAndBox`)**: Applies Top/Bottom security ribbons (Crimson, Amber, Cyan, Slate) and corner control badges across All, Cover, or Body pages.
- **Multi-PDF Batch Privacy Metadata Scrubber ZIP (`batchScrubMetadataToZip`)**: Wipes Title, Author, Subject, Keywords, Creator, Producer, and XMP streams across multiple PDFs into a clean ZIP + `scrub-audit-report.json` (zero-file ready).
- **Embedded Font Inventory, Subsets & `/ToUnicode` CMap Inspector (`inspectDetailedPdfFontInventory`)**: Audits indirect `/Type /Font` dictionaries, 6-letter subset prefixes, encodings, embedded stream sizes, and `/ToUnicode` CMap health.
- **PDF/UA Accessibility Quick-Fixer (`applyPdfUaAccessibilityQuickFix`)**: Remediates catalog `/Lang`, `/Title`, `/DisplayDocTitle`, `/MarkInfo /Marked true`, reading direction, and per-page `/Tabs /S` structure order.
- **Bulk CSV → Printable Multi-QR Inventory / Ticket Badge Sheet (`parseBulkQrCsvRows`, `generateBulkQrBadgeSheetPdf`)**: Converts CSV rows into cut-ready 2×5 A4 sheets of deterministic offline ISO QR badges (zero-file ready).
- **Tests & Offline Cache**: Added `src/tests/pdfEngineV53.test.ts` (**179/179 total passing `node:test` tests**) and upgraded Service Worker cache to `pocketpdf-offline-v18`.

## [5.2.0] - 2026-12-09

### Added (Part 7 — 14 Lazy-Loaded PageLabels, Viewer Prefs, Batch ZIP, Stationery, Text Reflow, Preflight, AcroForm, Bookmarks, QR & Study Tools → 142 Studio Tools / 148 Live Features)
- **Dedicated On-Demand Lazy Chunk (`React.lazy` + `Suspense`)**: Isolated `ToolsV52Panels` into its own lazy-loaded Vite chunk (`V52_TOOL_IDS` exported from `toolRegistry.ts`) to keep mobile memory lean on Galaxy A17 5G / Termux ARM64.
- **Logical `/PageLabels` Roman & Prefix Numbering Studio (`inspectLogicalPageLabels`, `applyLogicalPageLabels`)**: Writes ISO 32000 `/PageLabels` ranges (Cover, Roman `i, ii, iii`, Decimal `1, 2, 3`, Alpha `App-A`) without altering page content (zero-file ready with Demo 6-Page Report).
- **PDF Viewer Preferences, Layout & Open-Mode Studio (`inspectPdfViewerPreferences`, `applyPdfViewerPreferences`)**: Configures `/PageLayout` (Single, Continuous, Two-Page Book Spreads), `/PageMode` (Outlines, Thumbnails, FullScreen), `/Direction`, `/Duplex`, and `/DisplayDocTitle`.
- **Multi-PDF Batch Watermark & Bates ZIP Stamper (`batchStampPdfsToZip`)**: Stamps diagonal watermarks and continuous Bates IDs across multiple PDFs in one pass into an offline `fflate` ZIP + SHA-256 `batch-stamp-manifest.json` (zero-file ready with 2 Demo PDFs).
- **Running Header, Footer & Margin Artifact Stripper (`stripHeaderFooterMargins`)**: Removes or whiteouts running headers, footers, and edge artifacts across selected pages with optional cover-page skip.
- **Vector Stationery, Dot-Grid, Isometric & Music Paper (`generateVectorStationeryPdf`)**: Generates razor-sharp vector Dot Grid, Graph Paper, 30° Isometric CAD, 5-Line Music Staff, Cornell Notes, and Ruled notebooks offline (zero-file ready).
- **Smart PDF → De-Hyphenated Plain Text Reflower (`cleanAndReflowExtractedPdfText`, `extractCleanPlainTextFromLoadedPdf`)**: Repairs broken end-of-line hyphens, strips repeated running headers/footers, and reflows hard-wrapped PDF text into clean paragraphs.
- **Keyword & Pattern Highlight + Audit Report Builder (`auditKeywordsAcrossPages`, `auditAndHighlightKeywordsInLoadedPdf`)**: Scans custom keywords or regex patterns across every page, burns ISO `/Highlight` annotations, and exports a CSV audit report (zero-file ready with Demo Audit Brief).
- **PDF Color Space, Transparency & Vector/Raster Auditor (`auditPdfColorSpacesAndTransparency`)**: Audits `DeviceRGB`, `DeviceCMYK`, `DeviceGray`, Spot `/Separation`, `/ICCBased` profiles, and alpha `/ExtGState` transparency for print preflight.
- **Embedded Image Pixel & Print DPI Preflight Auditor (`auditEmbeddedImageResolutions`)**: Inspects every embedded Image XObject for native pixel dimensions, compression filter, bit depth, and estimated A4 print DPI.
- **Interactive Checklist, Survey & Sign-Off AcroForm Builder (`buildInteractiveChecklistAcroFormPdf`)**: Generates fillable ISO 32000 AcroForm checklists (`Done` or `Yes / No / N/A` matrices) with Inspector Name, Date, and Remarks sign-off fields (zero-file ready).
- **Auto-Heading Detector & ISO `/Outlines` Bookmark Writer (`detectHeadingsFromSpatialLines`, `detectHeadingsFromLoadedPdf`, `writeAutoDetectedBookmarksToPdf`)**: Auto-detects headings by font size across all pages and embeds native PDF `/Outlines` navigation bookmarks.
- **iCal Event, Asset Tag & Quick-Action QR Label Sheet (`formatUtilityQrPayload`, `generateUtilityQrCardOrSheetPdf`)**: Generates ISO/IEC 18004 vector QR display cards or 2×4 cut-ready label sheets for VEVENT Calendar invites, Asset Tags, SMS, and Email actions (zero-file ready).
- **PDF Internal Object Graph & Stream Size TreeMap (`analyzePdfObjectSizeTreeMap`)**: Profiles indirect objects and stream bytes across Images, Fonts, Page Content Streams, Metadata/XMP, Annotations/Forms, and Structure overhead.
- **Q&A Pair → Printable Duplex Study Flashcards PDF (`parseFlashcardPairs`, `generateDuplexFlashcardsPdf`)**: Converts `Term :: Definition` study decks into cut-ready 2×4 duplex flashcard sheets with horizontally mirrored answer backs (zero-file ready).
- **Tests & Offline Cache**: Added `src/tests/pdfEngineV52.test.ts` (**165/165 total passing `node:test` tests**) and upgraded Service Worker cache to `pocketpdf-offline-v17`.

## [5.1.0] - 2026-12-09

### Added (Part 6 — 14 Lazy-Loaded Security, Forms, Review, Forensics, Standards, Salvage, A11y & Domain Extraction Tools → 128 Studio Tools / 134 Live Features)
- **Dedicated On-Demand Lazy Chunk (`React.lazy` + `Suspense`)**: Isolated `ToolsV51Panels` into its own lazy-loaded Vite chunk so mobile RAM and initial parse stay lean on Galaxy A17 5G / Termux ARM64.
- **PDF Permissions, Encryption & Restriction Auditor (`inspectPdfPermissionsAndEncryption`)**: Audits `/Encrypt` dictionary, `/V` & `/R` cipher versions, and decodes ISO 32000 `/P` permission bitflags (Print, Copy, Modify, Annotate, Fill Forms, Accessibility) offline.
- **Invisible Forensic Fingerprint Embedder & Detector (`embedInvisibleForensicFingerprint`, `detectInvisibleForensicFingerprint`)**: Embeds or verifies zero-visibility recipient fingerprints and SHA-256 tamper digests inside the PDF Catalog.
- **Interactive Digital Signature Placeholder (`/FT /Sig`) Builder (`addSignaturePlaceholderField`)**: Places ISO 32000 `/FT /Sig` signature widgets with signer role, reason, and location onto any page.
- **AcroForm Field Inspector, Bulk Renamer & Tooltip Editor (`inspectDetailedAcroFormFields`, `bulkUpdateAcroFormFields`)**: Inspects AcroForm fields, applies bulk naming prefixes, edits `/T` names & `/TU` tooltips, and toggles Read-Only or Required flags (zero-file ready with Demo AcroForm).
- **PDF Comments, Highlights & Review Notes Report Exporter (`extractAnnotationsReviewReport`, `generateAnnotationsReportPdf`)**: Harvests `/Annots` highlights, sticky notes, authors, and timestamps into Markdown, CSV, JSON, or a printable Review Summary PDF.
- **Annotation & Stamp Permanent Flattener / Baker (`flattenAndBakeAnnotations`)**: Bakes interactive highlights, sticky notes, stamps, and markups permanently into static page graphics with optional clickable `/Link` preservation.
- **Two-PDF Structural & Metadata Diff Inspector (`compareTwoPdfsStructurally`)**: Compares two PDFs structurally across page counts, dimensions, rotations, metadata fields, AcroForm schemas, and `/Outlines` bookmarks (zero-file ready with 2 Demo PDFs).
- **Full PDF Info & Custom Key-Value Metadata Studio (`inspectFullCustomMetadata`, `updateFullCustomMetadata`)**: Edits standard `/Info` fields plus unlimited custom key-value Document Properties and inspects embedded XMP XML packets.
- **Raw PDF Header, Trailer, XRef & Stream Hex Inspector (`inspectRawPdfSyntaxAndHex`)**: Inspects `%PDF` headers, `%%EOF` trailer counts, `/XRef`/`/ObjStm` offsets, and displays a 256-byte Hex + ASCII dump.
- **PDF/A, PDF/X & PDF/UA Multi-Standard Compliance Validator (`validatePdfMultiStandardCompliance`)**: Scores ISO 19005 (PDF/A), ISO 15930 (PDF/X), and ISO 14289 (PDF/UA) compliance checks offline with weighted remediation reports.
- **Damaged / Malformed PDF Page Salvage & XRef Healer (`salvageDamagedPdfPages`)**: Strips prepended garbage bytes before `%PDF-`, ignores malformed encryption headers, and salvages reachable pages into a fresh PDF (zero-file ready with Demo Damaged Stream Repair).
- **Screen-Reader Reading Order & Alt-Text Structure Auditor (`auditScreenReaderReadingOrder`, `auditLoadedPdfReadingOrder`)**: Traces screen-reader text-stream flow, detects multi-column backward jumps, and audits `/StructTreeRoot` & `/Alt` tags.
- **Academic DOI, arXiv, ISBN & Reference Citation Harvester (`extractAcademicCitationsFromText`, `extractCitationsFromLoadedPdf`)**: Extracts DOIs, arXiv IDs, ISBNs, numbered references, and `(Author, Year)` citations into BibTeX (`.bib`) or CSV (zero-file ready with Demo Research PDF).
- **Offline Invoice, GSTIN, Total & Line-Item Data Extractor (`extractInvoiceReceiptStructuredData`, `extractInvoiceDataFromLoadedPdf`)**: Extracts Invoice IDs, Dates, Indian GSTINs, Subtotal/Tax/Grand Total amounts, and line items into accounting-ready JSON or CSV (zero-file ready with Demo GST Invoice).
- **Tests & Offline Cache**: Added `src/tests/pdfEngineV51.test.ts` (**151/151 total passing `node:test` tests**) and upgraded Service Worker cache to `pocketpdf-offline-v16`.

## [5.0.0] - 2026-12-09

### Added (Part 5 — 14 Lazy-Loaded Editing, Layout, Conversion, Compression & Scan Tools → 114 Studio Tools / 120 Live Features)
- **True On-Demand Code-Splitting (`React.lazy` + `Suspense`)**: Isolated `ToolsV50Panels` into a dedicated lazy-loaded Vite chunk so initial JS parse and RAM footprint stay lightweight on low-memory Android devices (Galaxy A17 5G / Termux ARM64).
- **Vector Shapes, Arrows & Callout Annotator (`stampVectorShapeCalloutOnPdf`)**: Draw crisp vector rectangles, ellipses, directional arrows with wings, and labeled callout boxes directly onto any PDF page.
- **Image / Logo Overlay & Picture Stamper (`stampImageOverlayOnPdf`)**: Stamp PNG or JPEG logos, seals, or pictures onto any corner or custom coordinates across all, first, or last pages (with 1-tap Demo Logo PNG).
- **OLED Dark-Mode Night PDF Inverter (`applyDarkModeInvertToRgba`, `convertPdfToDarkMode`)**: Invert bright white PDF pages into OLED Pitch Black, Obsidian Slate, or Warm Amber Night themes while preserving colored accents.
- **Page Border & Decorative Frame Builder (`applyPageBorderFrameToPdf`)**: Apply Classic Single, Double Formal, Ornamental Certificate, or Legal Pleading Margin Rule vector frames around PDF pages.
- **Page Duplicator & Section Divider Inserter (`duplicateOrInsertDividerPages`)**: Clone any page N times or insert clean typographic Section Divider cover pages before any chosen page slot.
- **Scale-to-Fit Printable Margin Shrinker (`shrinkPagesForSafePrintMargin`)**: Uniformly scale edge-to-edge PDF content into a centered safe-print margin zone with optional cut guide so printers never clip edges.
- **6-Up / 9-Up Compact Handout Grid Builder (`createCompactHandoutGridPdf`)**: Impose 6 or 9 slide pages per A4 Portrait or Landscape sheet with borders and page labels for compact study handouts.
- **Facing Two-Page Spread Stitcher (`stitchPagesIntoFacingSpreads`)**: Stitch consecutive single pages side-by-side into wide magazine/book spreads with optional solo cover page and center fold rule.
- **HTML / Rich Text Snippet → Styled Vector PDF (`parseHtmlSnippetToBlocks`, `convertHtmlSnippetToPdf`)**: Parse offline HTML headings, paragraphs, lists, blockquotes, horizontal rules, and code blocks into a paginated vector PDF (zero-file ready).
- **PDF → Clean Standalone HTML Webpage Exporter (`buildStandaloneHtmlFromPages`, `convertPdfToStandaloneHtml`)**: Export any PDF into a single self-contained, responsive HTML5 webpage with embedded Obsidian or Light CSS and page navigation.
- **Multi-Photo Album & Contact Sheet Grid PDF (`buildPhotoContactSheetPdf`)**: Arrange multiple PNG/JPEG photos into 2×2, 2×3, or 3×3 contact sheet PDFs with aspect-fit framing and filename captions (zero-file ready with 4 Demo Photos).
- **Page-by-Page Size & Content Stream Bloat Analyzer (`analyzePdfPageBloat`)**: Profile raw content-stream bytes, embedded image XObject bytes, image counts, and font counts per page to pinpoint heavy bloat pages.
- **Monochrome Halftone / Bayer Dithered Archival PDF (`applyOrderedBayerDitherRgba`, `convertPdfToMonochromeDithered`)**: Apply ordered 4×4 Bayer matrix dithering for compact pure 1-bit monochrome archival PDFs.
- **Scanned Page Auto-Deskew Angle Detector & Straightener (`estimateSkewAngleDegFromRgba`, `autoDeskewPdfPages`)**: Estimate crooked scan tilt (−8° to +8°) via horizontal projection-profile variance and automatically rotate pages upright.
- **Tests & Offline Cache**: Added `src/tests/pdfEngineV50.test.ts` (**137/137 total passing `node:test` tests**) and upgraded Service Worker cache to `pocketpdf-offline-v15`.

## [4.3.0] - 2026-12-09

### Added (Part 4 — Final 12 Offline Intelligence, OCR-Prep, Preflight, Layout & Chain-of-Custody Tools → 100 Studio Tools / 106 Live Features Milestone!)
- **Offline Extractive Summarizer & Executive Brief Builder (`summarizeDocumentExtractive`, `generateExecutiveSummaryPdf`, `summarizePdfExtractive`)**: Deterministic TF-IDF + position sentence scoring condenses long PDFs offline into key takeaways, Markdown digests, and formatted Executive Brief PDFs.
- **Offline Bilingual Glossary & Phrase Mapper (`BUILTIN_BILINGUAL_GLOSSARY`, `applyGlossaryTranslation`, `generateGlossaryReferencePdf`, `translatePdfWithGlossary`)**: Maps built-in English ↔ Marathi/Hindi Latin legal, finance, and office terminology plus user-defined `Source=Target` pairs into annotated `.txt` and Bilingual Reference PDFs.
- **Scanned PDF OCR-Prep & Adaptive Otsu Binarizer (`computeOtsuThreshold`, `applyOtsuBinarizeAndDenoiseRgba`, `preprocessPdfForOcr`)**: Computes per-page optimal Otsu luminance thresholds to erase grey scanner shadows and produce crisp monochrome OCR-ready PDFs.
- **PDF Font & Encoding Compatibility Auditor (`auditPdfFontsAndEncodings`)**: Inspects `/Resources /Font` dictionaries across all pages to audit embedded Type0/TrueType streams, Standard-14 safety, and overall Print-Safe Score with JSON export.
- **Print CMYK Ink Coverage & TAC Estimator (`computeRgbaInkCoverage`, `analyzePdfInkCoverage`)**: Estimates per-page and document-average Cyan, Magenta, Yellow, and Black ink percentages and flags offset-print TAC (> 300%) warnings.
- **PDF Presentation Deck Transitions & Kiosk Mode Builder (`applyPresentationDeckSettings`)**: Writes ISO 32000 `/Trans` slide transitions (`Fade`, `Dissolve`, `Wipe`, `Split`, `Blinds`, `Push`, `Uncover`), optional kiosk `/Dur` auto-advance timers, and `/PageMode /FullScreen`.
- **Interactive Internal `/GoTo` Navigation Bar Builder (`embedInternalNavBarLinks`)**: Stamps clickable ISO 32000 `/Subtype /Link` + `/S /GoTo` footer navigation buttons (`<< First`, `< Prev`, `Next >`, `Last >>`) across every page.
- **Page Orientation Auto-Normalizer (`normalizePdfOrientations`)**: Inspects effective width/height accounting for `/Rotate` metadata and selectively rotates mismatched pages into uniform Portrait or Landscape.
- **Review Notes & Cornell Margin Expander (`addReviewNotesMarginToPdf`)**: Extends every page with a clean shaded, ruled Right or Bottom gutter ideal for stylus annotations, study notes, and legal redlines.
- **Multi-PDF Cross-Document Full-Text Search & Concordance Indexer (`searchAcrossIndexedDocuments`, `searchAcrossLoadedPdfs`)**: Full-text search across multiple loaded PDFs with page-level context snippets and Concordance CSV export.
- **Cryptographic SHA-256 Merkle Tree Manifest & Certificate (`buildSha256MerkleTree`, `generateMerkleCertificatePdf`)**: Computes WebCrypto SHA-256 leaf digests and a tamper-evident binary Merkle Root across document batches, outputting a Chain-of-Custody Certificate PDF and `merkle-proof.json`.
- **Offline Document Auto-Classifier & Metadata Tagger (`classifyAndTagDocument`, `embedDocumentClassificationTagsInPdf`, `classifyAndTagLoadedPdf`)**: Deterministically classifies invoices, legal agreements, resumes, KYC, academic papers, and technical docs offline and writes `/Subject`, `/Keywords`, and `/PocketPDF_Classification` metadata into the PDF.
- **Tests & Offline Cache**: Added `src/tests/pdfEngineV43.test.ts` (**123/123 total passing `node:test` tests**) and upgraded Service Worker cache to `pocketpdf-offline-v14`.

## [4.2.0] - 2026-12-09

### Added (Part 3 — Security, Legal/Business Trust, Forensics, Interactive Editing & Automation: +12 Offline Tools → 88 Studio Tools / 94 Live Features)
- **Cryptographic ECDSA / PAdES Signer & Verifier (`signPdfWithWebCryptoEcdsa`, `verifyPdfWebCryptoSignature`)**: **Promoted from Roadmap (`COMING_SOON`) → `AVAILABLE`!** Generates local Web Crypto ECDSA P-256 + SHA-256 signatures with visual cryptographic seal badges, ISO `/Sig` metadata, Catalog JSON certificate embedding, downloadable JWK keypairs, and offline tamper detection.
- **Interactive PDF Form Auto-Calculation Engine (`createDemoCalcFormPdf`, `applyFormAutoCalculations`)**: Evaluates `SUM`, `AVG`, `PRD`, `MIN`, or `MAX` across AcroForm fields, populates result values immediately, and attaches ISO 32000 `/AA /C` `AFSimple_Calculate` JavaScript actions.
- **Legal Court Exhibit Index & Bates-Stamped Bundle Builder (`buildLegalExhibitBinderPdf`)**: Compiles multiple exhibit PDFs into a formal Court Exhibit Binder with SHA-256 Chain-of-Custody cover index, continuous Bates stamps, and native ISO `/Outlines` bookmarks.
- **Clause & Keyword Risk Highlighter (`scanPagesForClauseRisks`, `scanAndHighlightClauseRisksInPdf`, `createDemoLegalContractPdf`)**: Scans legal contracts offline for Indemnity, Auto-Renewal/Lock-In, Limitation of Liability, Termination, Arbitration, Non-Compete, and custom keywords, optionally burning genuine ISO `/Highlight` annotations.
- **Deep PDF Forensics & Tamper Timeline Auditor (`auditPdfForensicsTimeline`)**: Audits raw `%%EOF` incremental revision counts, `/JavaScript` and `/OpenAction` triggers, Modification-before-Creation timestamp paradoxes, toolchain divergence, and outbound `/URI` links with a 0–100 Trust Score and JSON export.
- **Incremental Save Cleaner & Clean Rebuild (`cleanRebuildLinearPdf`)**: Rebuilds strictly reachable pages into a fresh compressed-object-stream PDF, stripping orphaned objects and shadow incremental `%%EOF` saves.
- **CAD Measurement Ruler & Scale Grid Overlay (`applyCadRulerAndScaleGrid`)**: Overlays print-calibrated millimeter (`72/25.4 pt`) or inch (`72 pt`) edge rulers, translucent scale grids, and dimension callout badges.
- **Anti-Leak Tiled Forensic Watermark Deterrent (`applyAntiLeakTiledWatermark`)**: Tiles diagonal brick-offset recipient watermarks across every page and embeds a SHA-256 `PocketPDF_ForensicTrace` Catalog tag.
- **PDF Table of Contents (TOC) & Outline Extractor (`extractPdfOutlinesTree`, `extractPdfTocWithFallback`, `formatOutlinesToMarkdownAndCsv`)**: Walks embedded ISO `/Outlines` hierarchies (falling back to spatial heading font-size detection) and exports Markdown, CSV, and JSON.
- **Reading Time, Word Frequency & Readability Analyzer (`analyzeDocumentReadability`, `analyzePdfReadabilityStats`)**: Computes word/sentence counts, Flesch Reading Ease, Flesch-Kincaid Grade Level, silent reading & speaking durations, and Top 15 keywords offline.
- **Offline Bilingual Parallel Side-by-Side Document Builder (`buildParallelSideBySidePdf`)**: Pairs two PDFs into synchronized A4 Landscape side-by-side spreads with labeled headers and center divider.
- **Batch Split by Bookmarks or Every N Pages ZIP (`splitPdfIntoZipChunks`)**: Splits multi-page PDFs by top-level `/Outlines` bookmarks or every `N` pages into an offline ZIP archive with `split-manifest.json`.
- **Tests & Offline Cache**: Added `src/tests/pdfEngineV42.test.ts` (**111/111 total passing `node:test` tests**) and upgraded Service Worker cache to `pocketpdf-offline-v13`.

## [4.1.0] - 2026-12-09

### Added (Part 2 — Conversion, Barcodes, Image Optimization, PDF/A & Office/Academic: +12 Offline Tools → 76 Studio Tools / 82 Live Features)
- **Code-128 & EAN-13 Linear Barcode Stamper (`encodeLinearBarcode`, `stampBarcodeOnPdf`)**: Pure ISO/IEC 15417 Code-128B & EAN-13 (with auto check-digit) vector barcode generator for standalone 4×2" thermal shipping labels or stamped onto any PDF page.
- **UPI / Wi-Fi / Contact vCard Printable QR Badge Maker (`buildQrBadgePayload`, `generatePrintableQrBadgePdf`)**: Generates razor-sharp A5 printable vector QR standees for UPI Pay, Guest Wi-Fi auto-connect, and vCard contacts 100% offline.
- **WebP / SVG / BMP / GIF → PDF Converter (`convertModernImagesToPdf`)**: Decodes modern WebP, vector SVG, BMP, GIF, PNG, and JPEG files via local Canvas 2D and wraps them into A4, US Letter, or exact-fit PDFs (includes 1-tap Demo SVG Banner).
- **Structured GST Tax Invoice, HRA Rent Receipt & Certificate Builder (`generateGstInvoicePdf`, `generateRentReceiptPdf`, `generateCertificatePdf`)**: Ready-to-share Indian GST Invoices (CGST+SGST or IGST), HRA Rent Receipts with revenue stamp box, and landscape gold-bordered Certificates.
- **Academic Cover Sheet, Abstract & Citation Bibliography Builder (`buildAcademicCoverAndBibPdf`)**: Formats APA, IEEE, and MLA cover sheets, abstracts, and hanging-indent reference lists — standalone or wrapping an existing loaded body PDF.
- **PDF Layers (`/OCG` Optional Content) Inspector & Flattener (`createDemoLayeredPdf`, `inspectPdfLayers`, `updateOrFlattenPdfLayers`)**: Inspects ISO 32000 `/OCProperties`, toggles default ON/OFF layer visibility, or flattens & strips layer metadata cleanly.
- **4-Corner Perspective Camera Dewarp & Auto-Crop (`warpPerspectiveRgba`, `dewarpImageFileToPdf`)**: Inverse bilinear 4-corner perspective rectification with live quad overlay, scan contrast stretch, and A4 PDF export (includes 1-tap Skewed Demo Photo).
- **Selective Image DPI Downsampler (`downsamplePdfByDpi`)**: Downsamples heavy PDFs to exact 72, 96, 120, or 150 DPI with JPEG quality slider and optional RGB → Grayscale conversion.
- **ISO PDF/A-2b Strict Archival Converter (`convertPdfToArchivalPdfA2b`)**: **Promoted from Roadmap (`COMING_SOON`) → `AVAILABLE`!** Embeds ISO 19005-2 XMP `pdfaid:part=2` `pdfaid:conformance=B`, sets `GTS_PDFA1` sRGB `/OutputIntents` and `/MarkInfo`, and strips prohibited `/JavaScript`, `/AA`, and `/OpenAction` triggers.
- **Smart Content-Based Batch Renamer & CSV Indexer (`extractSmartFilenameTokens`, `packSmartRenamedBatchZip`, `runSmartBatchRenamePdfsToZip`)**: Auto-extracts Dates, Invoice/Ref IDs, and GSTINs across multiple PDFs to batch-rename and package into a ZIP with `index.csv` and `rename-manifest.json`.
- **Standard Watermark & Overlay Scrubber (`scrubStandardWatermarksFromPdf`)**: Strips standard `/Watermark` & `/Stamp` annotations and named watermark `/XObject` resources while leaving core vector text intact.
- **Auto-Hyperlink Detector (`extractUrlsAndEmailsFromText`, `embedClickableUriLinksOnPdf`, `autoLinkUrlsInPdf`)**: Scans spatial PDF text for URLs and email addresses and embeds clickable ISO 32000 `/URI` Link annotations with optional underline.
- **Tests & Offline Cache**: Added `src/tests/pdfEngineV41.test.ts` (**99/99 total passing `node:test` tests**) and upgraded Service Worker cache to `pocketpdf-offline-v12`.

## [4.0.0] - 2026-12-08

### Added (Part 1 — Core Editing, Forms, Print Prepress & Accessibility: +12 Offline Tools → 64 Studio Tools / 70 Live Features)
- **Reverse & Odd/Even Page Extractor (`extractReverseOrOddEvenPages`)**: Reverse entire PDFs or extract Odd, Even, or Reversed-Even sheets for effortless manual duplex printing.
- **Custom Vector Stamp & Seal Studio (`stampVectorSealOnPdf`)**: Double-bordered vector rubber stamps (`APPROVED`, `CONFIDENTIAL`, `PAID`, `DRAFT`, `VOID`, `VERIFIED`, or `CUSTOM`) with custom timestamps, colors, angle, opacity, and page ranges.
- **PDF → Word-Ready (`.docx` OOXML) & Clean Text (`buildOfflineDocxFromPages`, `convertPdfToOfflineDocx`)**: Pure local OOXML Word document archive builder via `pdfjs-dist` + `JSZip` with zero uploads.
- **CSV / JSON Table → Styled PDF Generator (`parseCsvOrJsonTable`, `generateTablePdfFromData`)**: Auto-wrapped, zebra-striped, multi-page vector PDF tables from RFC-4180 CSV or JSON arrays (zero-file ready).
- **ISO Highlight, Underline, Strikeout & Sticky-Note Annotator (`addRealPdfAnnotations`)**: Embeds genuine ISO 32000 `/Annots` (`/Highlight`, `/Underline`, `/StrikeOut` with `/QuadPoints`, and `/Text` sticky comments).
- **PDF Whiteout Eraser & Replacement Text Box (`applyWhiteoutAndTextBox`)**: Opaque vector patch overlay with styled replacement text boxes.
- **Step-and-Repeat Business Card & Label Sheet (`createStepAndRepeatSheet`)**: Impose `2×4`, `3×3`, `4×5`, or custom grids on A4/Letter/Legal sheets with dashed cut guides.
- **Prepress Trim Marks, Bleed & Duplex Gutter (`applyPrepressMarksAndGutter`)**: Print-shop corner crop/trim marks, registration crosshairs, `/TrimBox` + `/BleedBox`, and mirrored duplex spine gutters.
- **AcroForm CSV/JSON Batch Mail-Merge Filler (`runAcroFormMailMergeToZip`)**: Bulk-fill interactive AcroForms from CSV/JSON rows into a single ZIP with SHA-256 manifest.
- **AcroForm Schema JSON Exporter & Cloner (`exportAcroFormSchema`, `cloneAcroFormSchemaToPdf`)**: Export form geometry to JSON and clone fields onto updated PDFs.
- **Accessibility (PDF-UA) Inspector & Fixer (`auditPdfAccessibility`, `fixPdfAccessibilityMetadata`)**: Audits & repairs `/Info Title`, `/Catalog /Lang` (BCP-47 including `en-IN`, `mr-IN`, `hi-IN`), `/DisplayDocTitle`, `/MarkInfo`, and `/Tabs /S`.
- **High-Contrast E-Ink & Dyslexia Reading Optimizer (`applyEinkDyslexiaFilterToRgba`, `convertPdfForEinkDyslexia`)**: Crisp E-Ink monochrome contrast boost and dyslexia-friendly warm cream, pastel blue, soft mint, and dark-ink low-glare reading profiles.
- **Tests & Offline Cache**: Added `src/tests/pdfEngineV40.test.ts` (**87/87 total passing `node:test` tests**) and upgraded Service Worker cache to `pocketpdf-offline-v11`.

## [3.6.0] - 2026-12-08

### Added
- **Intelligent Feature Discovery Center (`src/core/featureRegistry.ts`, `src/core/featureDiscovery.ts`, `src/components/FeatureCenterView.tsx`)**: Scalable architecture organized across **35 PDF domain categories** (`PDF Essentials`, `PDF Compression`, `Document Scanning`, `Legal Document Tools`, `Developer Tools`, `Printing & Layout`, etc.) with transparent `AVAILABLE`, `BETA`, `EXPERIMENTAL`, and `COMING_SOON` status governance.
- **Offline Global Smart Search & Intent Matching**: Zero-cloud Damerau-Levenshtein typo-tolerant search plus intent/synonym matching (`"make PDF smaller"`, `"remove personal information"`, `"extract tables"`, `"compare two documents"`, `"photo to document"`), multi-facet filtering (status, category, input/output format, collections), sorting, and Android-friendly paginated grids (`24` per page).
- **Local Personalization Store (`src/core/personalization.ts`, `src/hooks/usePersonalization.ts`)**: Local `localStorage` persistence for Favorites, Pinned tools, Recently Used history, Usage Counts, Continue Last Task quick-resume, and user-created Custom Collections/Kits without storing document bytes.
- **Navigation, Command Palette & Studio Integration (`LayoutShell.tsx`, `CommandPalette.tsx`, `ToolsWorkbench.tsx`, `App.tsx`)**: Dedicated `Feature Center` primary tab, clean 5-slot mobile bottom navigation with an accessible `More` drawer for Reader & Metadata Inspector, lazy-loaded secondary workspace chunks, upgraded typo-tolerant `Ctrl+K` Command Palette, and unified Studio help/format detail headers.
- **Automated Tests & Service Worker**: Added `src/tests/featureDiscovery.test.ts` (**75/75 total passing `node:test` tests**) and upgraded Service Worker cache to `pocketpdf-offline-v10`.

## [3.5.0] - 2026-12-08

### Added
- **Poster Tiling & Multi-Page Banner Splitter (`src/core/pdfEngineV35.ts`, `src/components/ToolsV35Panels.tsx`)**: Vector-splits any PDF page into a `2×2` (4 sheets), `3×3` (9 sheets), `2×1` wide banner, or `1×2` tall scroll of printable A4/Letter/A5 sheets with configurable glue overlap margins, dashed trim guides, corner registration marks, and Row/Col coordinates.
- **Page Backgrounds & Printable Stationery Templates (`applyBackgroundOrTemplateToPdf`, `generateStationeryTemplatePdf`)**: Apply warm paper tints or formal double borders underneath existing PDFs while preserving selectable text, or generate brand-new printable Ruled Lined, Graph Grid, Dot Grid, and Cornell Study Notes PDFs completely offline.
- **PDF Object & Font Structure Inspector + ISO 32000 `/PageLabels` Editor (`inspectPdfObjectStructure`, `setPdfPageLabels`, `inspectPdfPageLabels`)**: Enumerate raw indirect PDF objects and font tables with JSON export, and embed standard ISO 32000 logical page numbering (`i, ii, 1, 2…`, custom prefixes) into the Catalog `/PageLabels` number tree.
- **Termux CLI v3.5.0 (`cli.mjs`)**: Added `poster <input.pdf> <2x2|3x3|2x1|1x2> <out.pdf>`, `stationery <lined|grid|dot|cornell> <pages> <out.pdf>`, and `objects <input.pdf> [--json]`.
- **Mobile Polish, Service Worker & Test Suite**: Polished narrow-screen search placeholder spacing, upgraded offline cache to `pocketpdf-offline-v9`, and crossed the **52-tool milestone** with **70 passing `node:test` unit tests**.

## [3.4.0] - 2026-12-08

### Added
- **Multi-PDF Batch ZIP Processor (`src/core/pdfEngineV34.ts`, `src/components/ToolsV34Panels.tsx`)**: Process N PDF files independently in one local pass (Continuous Bates across files, Watermark, Deep Scrub, Page Numbers, Resize, Rotate, QR SHA-256 Seal, Scrub Info, Optimize) and pack every output plus a cryptographic `batch-manifest-sha256.json` into a single `fflate` ZIP archive with a 1-tap 3-PDF demo bundle.
- **Camera Document Scanner → Clean PDF (`detectDocumentBoundsFromRgba`, `enhanceScannedRgbaBuffer`)**: Android-first offline document capture supporting rear camera `<input capture="environment">`, optional live WebRTC viewfinder, automatic dark-desk border cropping, 4 enhancement filters (`Magic Color`, `Doc B&W` Otsu binarization, `Grayscale Clean`, `Original`), per-page rotation/reordering, and 1-tap Demo Desk Scan fixtures.
- **Encrypted Local Recipe Vault (`encryptRecipeVault`, `decryptRecipeVault`)**: Real Web Crypto **PBKDF2-SHA256 (100,000 iterations) + AES-256-GCM** encrypted local storage for custom multi-step automation recipes with portable `.pocketpdf-vault.json` backup export/import, instant lock (RAM zeroization), and direct execution on active PDFs.
- **Termux CLI v3.4.0 (`cli.mjs`)**: Added `batch-zip <op> <out.zip> <in1.pdf> [more...]` (with `--prefix=`, `--continuous`, `--text=`, `--preset=`, `--deg=`), `vault-seal <passphrase> <in-recipe.json> <out.vault.json>`, and `vault-open <passphrase> <in.vault.json> [out.json]`.
- **Service Worker & Test Suite**: Upgraded offline cache to `pocketpdf-offline-v8` and expanded the automated suite from 54 to **62 passing `node:test` unit tests**.

## [3.3.0] - 2026-12-08

### Added
- **PDF Attachments Vault (`/EmbeddedFiles`) (`src/core/pdfEngineV33.ts`, `src/components/ToolsV33Panels.tsx`)**: Inspect hidden ISO 32000 `/EmbeddedFiles` payloads with SHA-256 digests, download attachments individually or packed into an `fflate` ZIP, embed arbitrary local supporting files into any PDF, or strip all attachments cleanly — includes a 1-tap Demo Compliance Dossier fixture.
- **Offline QR Code & SHA-256 Verification Stamp (`encodeQrMatrix`, `stampQrVerificationBadge`)**: Zero-dependency pure-TypeScript ISO/IEC 18004 Byte-Mode QR Code encoder (Versions 1–6, GF(256) Reed-Solomon EC Level M) drawing razor-sharp vector QR verification badges directly onto PDF pages with live SVG preview and automatic document SHA-256 integrity payloads.
- **Interactive AcroForm Field Builder (`addAcroFormFieldsToPdf`)**: Insert real interactive ISO 32000 text boxes, checkboxes, and dropdown menus onto any PDF with 1-tap KYC and Approval Block templates that chain straight into PocketPDF's AcroForm Filler & Flattener.
- **Print, Accessibility & Portal Preflight Auditor (`runPdfPreflightAudit`)**: Deterministic 0–100 compliance audit covering PDF version, uniform page geometry, font embedding descriptors, encryption/script portal gates, 2 MB upload limits, WCAG/PDF-UA accessibility tags (`/StructTreeRoot`, `/Lang`, `/Title`, `/Outlines`), and JSON report export.
- **Termux CLI v3.3.0 (`cli.mjs`)**: Added `attachments <input.pdf> [--json]`, `attach <input.pdf> <file> <out.pdf>`, and `preflight <input.pdf> [--json]`.
- **Service Worker & Test Suite**: Upgraded offline cache to `pocketpdf-offline-v7` and expanded the automated suite from 46 to **54 passing `node:test` unit tests**.

## [3.2.0] - 2026-12-08

### Added
- **PDF Table → CSV & JSON Extractor (`src/core/pdfEngineV32.ts`, `src/components/ToolsV32Panels.tsx`)**: Reconstructs multi-column tables from bank statements, ledgers, and invoices using spatial Y-row and X-column clustering on lazy `pdfjs-dist` text items, exporting RFC-4180 `.csv` and structured `.json` offline with a 1-tap Demo Financial Ledger PDF generator.
- **Blank & Duplicate Page Auto-Cleaner (`analyzePageRgbaForBlankAndHash`, `scanPdfBlankAndDuplicatePages`)**: Scans every page locally via ink-ratio thresholding and 16×16 perceptual hashing to auto-flag blank scanner sheets and duplicate double-fed pages with interactive thumbnail toggles, 1-click removal, SHA-256 Privacy Receipt, and a 5-page Demo Messy Scanner PDF fixture.
- **Grayscale & Ink-Saver Print Mode (`applyGrayscalePrintFilterToRgba`, `convertPdfToGrayscalePrint`)**: Converts color PDFs locally into Standard BT.709 Grayscale, Ink-Saver Toner Mode (whitening tinted backgrounds to pure `#FFF`), or High-Contrast Monochrome B&W while preserving original page dimensions.
- **Regex Extractor & Permanent Pattern Redactor (`extractRegexMatchesFromPages`, `REGEX_PRESETS`)**: Built-in presets (Indian GSTIN, Currency Amounts, Indian Mobile, Emails, Web URLs, Dates) + custom regex extraction to CSV/JSON with 1-tap permanent rasterized blackout redaction backed by automatic 0-leak `verifyPostRedactionClean()` verification.
- **Termux CLI v3.2.0 (`cli.mjs`)**: Added `clean-empty <input.pdf> <out.pdf>` and `regex-scan <input.pdf> "<pattern>" [--json]`.
- **Service Worker & Test Suite**: Upgraded offline cache to `pocketpdf-offline-v6` and expanded the automated suite from 38 to **46 passing `node:test` unit tests**.

## [3.1.0] - 2026-12-08

### Added
- **Visual Page Organizer (`src/core/pdfEngineV31.ts`, `src/components/ToolsV31Panels.tsx`)**: Renders live local page thumbnails via lazy `pdfjs-dist` so users can visually reorder, rotate (`+90°`), duplicate, delete, and insert blank pages, rebuilding the PDF in one atomic vector-preserving pass (`applyVisualPagePlan`).
- **ISO 32000 Bookmarks & Outlines Editor (`inspectPdfBookmarks`, `setPdfBookmarks`)**: Inspects existing `/Outlines`, auto-populates chapter entries, and writes real ISO 32000 PDF outline trees (`PageMode /UseOutlines`) recognized by Chrome, Acrobat, and Android PDF readers.
- **Annotations, Comments & External Link Lab (`inspectPdfAnnotations`, `addPdfAnnotation`, `stripPdfAnnotations`)**: Audits Sticky Notes, Highlights, Form Widgets, and external `/URI` tracking links, lets users stamp new notes/links, or selectively strip hidden comments and tracking URLs while preserving fillable AcroForm widgets.
- **Offline Markdown → Styled Vector PDF Studio (`convertMarkdownToPdf`)**: Converts Markdown (`#` headings, bullets, numbered lists, quotes, fenced code blocks, dividers) into crisp multi-page A4/Letter/A5 vector PDFs with automatic pagination, footer page numbers, and generated `/Outlines` bookmarks — zero browser print dialogs, works identically offline and in Termux CLI (`node cli.mjs md2pdf`).
- **Side-by-Side Visual Pixel Diff (`renderVisualPdfPageDiff`, `computeRgbaPixelDiff`)**: Compares two PDFs pixel-by-pixel via Canvas + lazy `pdfjs-dist`, highlighting altered digits, forged signatures, logos, or layout shifts in a crimson heatmap with exact changed-pixel percentages and downloadable PNG proof.
- **Batch Pipeline Studio v3 & Portable JSON Recipes (`src/core/pipeline.ts`, `src/components/PipelineBuilder.tsx`)**: Added `deepScrub`, `dedupImages`, `resize`, `bates`, and `headersFooters` steps plus **Export JSON / Import JSON** recipe portability shared directly with Termux CLI (`node cli.mjs run <recipe.json>`).
- **Automated Test Suite**: Expanded from 30 to **38 passing `node:test` unit tests**.

## [3.0.0] - 2026-12-08

### Added
- **Real ISO 32000-2 AES-256 Encryption, Authorized Unlock, Repair & Linearization (`src/core/qpdfOps.ts`)**: Lazy-loaded local `@neslinesli93/qpdf-wasm` (ISC, zero sub-dependencies, bundled locally with zero external CDN fetches) providing:
  - **AES-256 Lock (`encryptPdfAes256`)** with granular Print, Modify, Text Copy, and Annotation permissions.
  - **Authorized Unlock (`decryptPdfAuthorized`)** & **Encryption Inspector (`inspectPdfEncryption`)** — encrypted PDFs now load seamlessly into the active deck and route directly to the unlock suite.
  - **Structural Repair, Fast Web View Linearization & PDF 1.4 Downgrade (`repairAndLinearizePdf`)** for damaged cross-reference tables and legacy government upload portals.
- **Deep Threat Scanner, XMP Auditor & Sanitizer (`src/core/forensicsV3.ts`)**:
  - **Magic-Byte Verification (`verifyMagicBytes`)** rejecting misnamed HTML/PNG/JPEG/ZIP/PE/ELF files before parsing.
  - **Obfuscated Threat Detection (`scanPdfSecurityThreats`)** decoding PDF `#XX` hex-escaped names (such as `/#4A#53`), flagging `/JS`, `/OpenAction`, `/AA`, `/Launch`, `/EmbeddedFiles`, incremental `%%EOF` shadow revisions, and full **XMP XML `/Metadata` packets**.
  - **Deep Sanitizer (`sanitizePdfDeep`)** eliminating active triggers, stripping both `/Info` and XMP XML streams, and flattening shadow `%%EOF` history into 1 clean revision.
- **Lossless Embedded Image Extractor & JPEG EXIF/GPS Audit (`extractEmbeddedImagesAndAuditExif`, `stripEmbeddedImageExif`)**: Extracts embedded JPEG/Flate-PNG assets directly to an `fflate` ZIP archive, audits hidden camera Make/Model and GPS IFD tags, and losslessly strips `APP1`/`APP13`/`COM` segments without re-encoding pixels.
- **Real Byte Size Breakdown & SHA-256 XObject Deduplicator (`src/core/optimizerV3.ts`)**: Computes exact byte distribution across Images, Fonts, Page Streams, XMP Metadata, Attachments, and Structure/XRef, and losslessly collapses identical duplicate embedded images across pages via SHA-256 content-addressing.
- **Unicode Custom Font Stamping (`src/core/unicodeFont.ts`)**: Integrates `@pdf-lib/fontkit` for offline `.ttf`/`.otf` font subsetting (Devanagari/Hindi/Marathi, Tamil, Arabic, CJK, and custom Unicode scripts).
- **Universal `Ctrl+K` Command Palette (`src/components/CommandPalette.tsx`) & 1-Tap Vault Panic Wipe**: Instant fuzzy search across all 33 tools and quick actions, plus RAM buffer zeroization (`bytes.fill(0)`) and Android Share Inbox cache purge.
- **Native Android PWA Upgrades**: Added outbound native file sharing (`navigator.share({ files })`), Android home-screen app `shortcuts`, OS `.pdf` `file_handlers` (`window.launchQueue`), extended `share_target`, and `pocketpdf-offline-v4` Service Worker caching for bundled `.wasm`.
- **Termux CLI v3.0.0 (`cli.mjs`)**: Added `--json` output mode, `threat-scan`, `deep-scrub`, `size-audit`, `dedup`, `encrypt`, `decrypt`, `repair`, and `run <recipe.json>`.
- **Automated Test Suite**: Expanded from 22 to **30 passing `node:test` unit tests**.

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
