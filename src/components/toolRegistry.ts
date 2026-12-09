import React from 'react';
import {
  Accessibility,
  ArrowLeft,
  ArrowUpDown,
  BarChart3,
  Barcode,
  Bookmark,
  BookOpen,
  Braces,
  Calculator,
  Camera,
  ClipboardCheck,
  Columns2,
  Combine,
  Contrast,
  CopyCheck,
  Crop,
  Eraser,
  Eye,
  EyeOff,
  FileArchive,
  FileCode2,
  FileDiff,
  FileImage,
  FileInput,
  FileJson,
  FileMinus2,
  FilePlus2,
  FileSearch,
  FileSpreadsheet,
  FileText,
  FolderArchive,
  FolderEdit,
  Gauge,
  Gavel,
  GraduationCap,
  Grid2x2,
  Grid3x3,
  HardDriveDownload,
  Hash,
  Highlighter,
  ImageDown,
  Images,
  KeyRound,
  Languages,
  Layers,
  LayoutGrid,
  Link2,
  ListOrdered,
  Lock,
  Maximize2,
  MessageSquareWarning,
  Minimize2,
  NotebookPen,
  Paperclip,
  PenTool,
  QrCode,
  Receipt,
  RefreshCw,
  Regex,
  RotateCw,
  Ruler,
  Scan,
  ScanEye,
  Scissors,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  SplitSquareHorizontal,
  Stamp,
  Table2,
  Type,
  UserCheck,
} from 'lucide-react';

export type ToolId =
  | 'merge'
  | 'batchZipProcessor'
  | 'split'
  | 'rotate'
  | 'delete'
  | 'reorder'
  | 'visualOrganizer'
  | 'blankDupCleaner'
  | 'bookmarksEditor'
  | 'interleave'
  | 'splitBySize'
  | 'splitSpreads'
  | 'autoTocMerge'
  | 'resizePages'
  | 'cropPages'
  | 'nUpLayout'
  | 'booklet'
  | 'posterTiler'
  | 'watermark'
  | 'pageNumbers'
  | 'headersFooters'
  | 'batesNumbering'
  | 'visualSign'
  | 'acroForm'
  | 'formBuilder'
  | 'attachmentsVault'
  | 'qrVerifyStamp'
  | 'pageCanvasTemplates'
  | 'annotationsLab'
  | 'unicodeStamp'
  | 'imagesToPdf'
  | 'cameraDocScanner'
  | 'markdownToPdf'
  | 'pdfToImages'
  | 'imageExtractor'
  | 'pdfToMarkdown'
  | 'tableExtractor'
  | 'grayscalePrint'
  | 'targetCompress'
  | 'smartOptimizer'
  | 'pdfSecurity'
  | 'recipeVault'
  | 'threatSanitizer'
  | 'preflightAuditor'
  | 'objectStructureLab'
  | 'piiRedactor'
  | 'regexStudio'
  | 'resumeAts'
  | 'pdfTextDiff'
  | 'visualDiff'
  | 'scrubMetadata'
  | 'optimize'
  | 'reverseOddEven'
  | 'vectorStampStudio'
  | 'pdfToDocx'
  | 'csvJsonToPdf'
  | 'realAnnotator'
  | 'whiteoutTextBox'
  | 'stepAndRepeat'
  | 'prepressMarksGutter'
  | 'acroFormMailMerge'
  | 'acroFormSchemaCloner'
  | 'accessibilityFixer'
  | 'einkDyslexiaOptimizer'
  | 'barcodeStamper'
  | 'qrBadgeMaker'
  | 'modernImageToPdf'
  | 'officeDocBuilder'
  | 'academicBuilder'
  | 'pdfLayersLab'
  | 'perspectiveDewarp'
  | 'selectiveDpiDownsampler'
  | 'pdfaArchivalConverter'
  | 'smartBatchRenamer'
  | 'watermarkScrubber'
  | 'autoHyperlinkDetector'
  | 'padesCryptoSigner'
  | 'formCalcEngine'
  | 'legalExhibitBinder'
  | 'contractRiskHighlighter'
  | 'forensicsTimelineLab'
  | 'linearizeCleanRebuild'
  | 'cadScaleGridOverlay'
  | 'antiLeakTiledWatermark'
  | 'tocOutlineExtractor'
  | 'readabilityStatsLab'
  | 'bilingualParallelBuilder'
  | 'smartChunkSplitterZip'
  | 'extractiveSummarizer'
  | 'bilingualGlossaryTool'
  | 'ocrPrepEnhancer'
  | 'fontCompatibilityAuditor'
  | 'inkCoverageEstimator'
  | 'presentationDeckBuilder'
  | 'internalLinkBuilder'
  | 'orientationNormalizer'
  | 'reviewNotesMarginAdder'
  | 'multiPdfSearchIndexer'
  | 'merkleAuditPackager'
  | 'docRulesTaggerEngine';

export type ToolCategoryId = 'all' | 'pages' | 'edit' | 'convert' | 'privacy';

export interface ToolCategoryDef {
  id: ToolCategoryId;
  label: string;
}

export interface ToolDefinition {
  id: ToolId;
  name: string;
  pillLabel: string;
  category: Exclude<ToolCategoryId, 'all'>;
  categoryLabel: string;
  description: string;
  keywords?: string[];
  multiFile?: boolean;
  selfManagedPanel?: boolean;
  icon: React.ComponentType<{ className?: string }>;
}

export const TOOL_CATEGORIES: ToolCategoryDef[] = [
  { id: 'all', label: 'All (100)' },
  { id: 'pages', label: 'Pages' },
  { id: 'edit', label: 'Edit & Sign' },
  { id: 'convert', label: 'Convert' },
  { id: 'privacy', label: 'Privacy & ATS' },
];

export const TOOLS: ToolDefinition[] = [
  // Pages
  {
    id: 'merge',
    name: 'Merge PDFs',
    pillLabel: 'Merge',
    category: 'pages',
    categoryLabel: 'Pages',
    description: 'Combine multiple PDF documents in your exact chosen order.',
    multiFile: true,
    icon: Combine,
  },
  {
    id: 'batchZipProcessor',
    name: 'Multi-PDF Batch ZIP Processor',
    pillLabel: 'Batch ZIP',
    category: 'pages',
    categoryLabel: 'Pages',
    description:
      'Process multiple PDFs independently (Continuous Bates, Watermark, Deep Scrub, QR Seal, Resize) and export 1 ZIP + SHA-256 manifest.',
    keywords: ['batch', 'bulk', 'zip', 'multi', 'folder', 'manifest', 'bates', 'automate'],
    multiFile: true,
    selfManagedPanel: true,
    icon: FolderArchive,
  },
  {
    id: 'autoTocMerge',
    name: 'Auto-TOC Merge',
    pillLabel: 'Auto-TOC Merge',
    category: 'pages',
    categoryLabel: 'Pages',
    description:
      'Merge multiple PDFs and prepend a generated Table of Contents page listing each title and starting page.',
    multiFile: true,
    icon: FileText,
  },
  {
    id: 'split',
    name: 'Split & Extract',
    pillLabel: 'Split',
    category: 'pages',
    categoryLabel: 'Pages',
    description: 'Extract exact page ranges such as "1-3, 5, 7-9" into a new PDF.',
    icon: Scissors,
  },
  {
    id: 'splitBySize',
    name: 'Split by Max Size',
    pillLabel: 'Split by Size',
    category: 'pages',
    categoryLabel: 'Pages',
    description:
      'Split large PDFs into sequential chunks strictly under a target byte limit (e.g. 200 KB or 2 MB for upload portals).',
    icon: HardDriveDownload,
  },
  {
    id: 'splitSpreads',
    name: 'Split Book Spreads',
    pillLabel: 'Split Spreads',
    category: 'pages',
    categoryLabel: 'Pages',
    description:
      'Slice wide dual-page book spreads vertically down the center into mobile-readable single pages.',
    icon: Columns2,
  },
  {
    id: 'interleave',
    name: 'Interleave Scanner Stacks',
    pillLabel: 'Interleave',
    category: 'pages',
    categoryLabel: 'Pages',
    description:
      'Alternate front-side and back-side PDF stacks into proper reading order (supports reversed back stacks).',
    multiFile: true,
    icon: Layers,
  },
  {
    id: 'rotate',
    name: 'Rotate Pages',
    pillLabel: 'Rotate',
    category: 'pages',
    categoryLabel: 'Pages',
    description: 'Rotate all or selected pages clockwise by 90°, 180°, or 270°.',
    icon: RotateCw,
  },
  {
    id: 'delete',
    name: 'Delete Pages',
    pillLabel: 'Delete',
    category: 'pages',
    categoryLabel: 'Pages',
    description: 'Select unwanted pages to remove cleanly from your PDF.',
    icon: Eraser,
  },
  {
    id: 'reorder',
    name: 'Reorder Pages',
    pillLabel: 'Reorder',
    category: 'pages',
    categoryLabel: 'Pages',
    description: 'Rearrange page sequence arbitrarily without re-encoding content.',
    icon: ArrowLeft,
  },
  {
    id: 'visualOrganizer',
    name: 'Visual Page Organizer',
    pillLabel: 'Visual Organizer',
    category: 'pages',
    categoryLabel: 'Pages',
    description:
      'Preview live page thumbnails to reorder, rotate, duplicate, insert blank pages, or remove pages in one atomic rebuild.',
    keywords: ['organizer', 'thumbnails', 'visual', 'arrange', 'duplicate', 'blank', 'reorder', 'pages'],
    selfManagedPanel: true,
    icon: LayoutGrid,
  },
  {
    id: 'blankDupCleaner',
    name: 'Blank & Duplicate Cleaner',
    pillLabel: 'Blank/Dup Clean',
    category: 'pages',
    categoryLabel: 'Pages',
    description:
      'Auto-detect blank scanner pages and duplicate double-fed sheets locally using ink-ratio and perceptual hashing, then strip them cleanly.',
    keywords: ['blank', 'empty', 'duplicate', 'dedup', 'scanner', 'clean', 'remove', 'pages'],
    selfManagedPanel: true,
    icon: FileMinus2,
  },
  {
    id: 'bookmarksEditor',
    name: 'Bookmarks & Outlines',
    pillLabel: 'Bookmarks',
    category: 'pages',
    categoryLabel: 'Pages',
    description:
      'Inspect, auto-populate, edit, and embed real ISO 32000 PDF /Outlines navigation bookmarks.',
    keywords: ['bookmarks', 'outlines', 'chapters', 'toc', 'index', 'navigation'],
    selfManagedPanel: true,
    icon: Bookmark,
  },
  {
    id: 'resizePages',
    name: 'Resize Pages',
    pillLabel: 'Resize',
    category: 'pages',
    categoryLabel: 'Pages',
    description: 'Standardize all pages to A4, US Letter, US Legal, or A5 with centered scaling.',
    icon: Maximize2,
  },
  {
    id: 'cropPages',
    name: 'Crop Margins',
    pillLabel: 'Crop',
    category: 'pages',
    categoryLabel: 'Pages',
    description: 'Trim top, right, bottom, and left page margins cleanly in PDF points (72 pt = 1 in).',
    icon: Crop,
  },
  {
    id: 'nUpLayout',
    name: 'N-Up Slide Sheets',
    pillLabel: 'N-Up (2/4)',
    category: 'pages',
    categoryLabel: 'Pages',
    description: 'Tile 2 or 4 pages per A4 sheet for compact lecture slide and handout printing.',
    icon: Grid2x2,
  },
  {
    id: 'booklet',
    name: 'Booklet Imposition',
    pillLabel: 'Booklet',
    category: 'pages',
    categoryLabel: 'Pages',
    description:
      'Pad to a multiple of 4 and pair pages onto landscape A4 sheets ready for saddle-stitch folding.',
    icon: BookOpen,
  },
  {
    id: 'posterTiler',
    name: 'Poster Tiling & Banner Splitter',
    pillLabel: 'Poster Tile',
    category: 'pages',
    categoryLabel: 'Pages',
    description:
      'Vector-split any PDF page into a 2×2, 3×3, or banner grid of printable sheets with glue overlap and trim marks.',
    keywords: ['poster', 'tile', 'tiling', 'banner', 'blueprint', 'wall', 'split', 'grid', 'print'],
    selfManagedPanel: true,
    icon: Grid3x3,
  },

  // Edit & Sign (6)
  {
    id: 'watermark',
    name: 'Diagonal Watermark',
    pillLabel: 'Watermark',
    category: 'edit',
    categoryLabel: 'Edit & Sign',
    description: 'Stamp a translucent diagonal text watermark across every page.',
    icon: Stamp,
  },
  {
    id: 'visualSign',
    name: 'Visual Signature Stamp',
    pillLabel: 'Visual Sign',
    category: 'edit',
    categoryLabel: 'Edit & Sign',
    description:
      'Draw on a touch-friendly pad and stamp a visual (non-cryptographic) PNG signature onto any page.',
    icon: PenTool,
  },
  {
    id: 'pageNumbers',
    name: 'Page Numbers',
    pillLabel: 'Page Numbers',
    category: 'edit',
    categoryLabel: 'Edit & Sign',
    description: 'Stamp clean typographic page numbers (1 / N) in footer or header.',
    icon: Hash,
  },
  {
    id: 'headersFooters',
    name: 'Headers & Footers',
    pillLabel: 'Headers & Footers',
    category: 'edit',
    categoryLabel: 'Edit & Sign',
    description:
      'Stamp custom left/right headers and footers across all pages (supports {page} and {total} tokens).',
    icon: Type,
  },
  {
    id: 'batesNumbering',
    name: 'Bates Numbering',
    pillLabel: 'Bates IDs',
    category: 'edit',
    categoryLabel: 'Edit & Sign',
    description:
      'Stamp sequential padded legal and audit Bates IDs (e.g. EXHIBIT-000001) with high-contrast backing.',
    icon: ListOrdered,
  },
  {
    id: 'acroForm',
    name: 'AcroForm Inspector & Filler',
    pillLabel: 'AcroForm Fill',
    category: 'edit',
    categoryLabel: 'Edit & Sign',
    description:
      'Inspect interactive PDF text and checkbox fields, fill values locally, and optionally flatten permanently.',
    icon: FileSpreadsheet,
  },
  {
    id: 'formBuilder',
    name: 'Interactive AcroForm Builder',
    pillLabel: 'Form Builder',
    category: 'edit',
    categoryLabel: 'Edit & Sign',
    description:
      'Add real interactive ISO 32000 text inputs, checkboxes, and dropdown menus directly onto any PDF offline.',
    keywords: ['form', 'acroform', 'builder', 'create', 'checkbox', 'dropdown', 'input', 'fillable'],
    selfManagedPanel: true,
    icon: FileInput,
  },
  {
    id: 'attachmentsVault',
    name: 'PDF Attachments Vault',
    pillLabel: 'Attachments',
    category: 'edit',
    categoryLabel: 'Edit & Sign',
    description:
      'Inspect, extract to ZIP, embed local supporting files into /EmbeddedFiles, or strip all hidden attachments.',
    keywords: ['attachments', 'embedded', 'files', 'bundle', 'extract', 'zip', 'strip', 'payload'],
    selfManagedPanel: true,
    icon: Paperclip,
  },
  {
    id: 'qrVerifyStamp',
    name: 'Offline QR & SHA-256 Stamp',
    pillLabel: 'QR Stamp',
    category: 'edit',
    categoryLabel: 'Edit & Sign',
    description:
      'Encode document SHA-256 integrity hashes or custom URLs into razor-sharp ISO/IEC 18004 vector QR badges.',
    keywords: ['qr', 'qrcode', 'barcode', 'verify', 'sha256', 'seal', 'stamp', 'badge'],
    selfManagedPanel: true,
    icon: QrCode,
  },
  {
    id: 'pageCanvasTemplates',
    name: 'Backgrounds & Stationery Templates',
    pillLabel: 'Templates & Bg',
    category: 'edit',
    categoryLabel: 'Edit & Sign',
    description:
      'Add paper tints or borders underneath existing PDFs, or generate printable Ruled, Graph Grid, Dot Grid, and Cornell Notes PDFs.',
    keywords: ['background', 'tint', 'border', 'stationery', 'template', 'lined', 'grid', 'dot', 'cornell', 'notebook'],
    selfManagedPanel: true,
    icon: NotebookPen,
  },
  {
    id: 'annotationsLab',
    name: 'Annotations & Links Lab',
    pillLabel: 'Annotations',
    category: 'edit',
    categoryLabel: 'Edit & Sign',
    description:
      'Audit comments, highlights, and external /URI tracking links, add sticky notes, or strip annotations cleanly.',
    keywords: ['annotations', 'comments', 'notes', 'links', 'hyperlinks', 'uri', 'strip', 'markup'],
    selfManagedPanel: true,
    icon: MessageSquareWarning,
  },
  {
    id: 'unicodeStamp',
    name: 'Unicode Custom Font Stamp',
    pillLabel: 'Unicode Font',
    category: 'edit',
    categoryLabel: 'Edit & Sign',
    description:
      'Embed any local .ttf/.otf font via fontkit to stamp Devanagari (Hindi/Marathi), Tamil, CJK, or custom Unicode text.',
    keywords: ['unicode', 'font', 'ttf', 'otf', 'hindi', 'marathi', 'devanagari', 'indic', 'cjk', 'fontkit'],
    selfManagedPanel: true,
    icon: Languages,
  },

  // Convert (6)
  {
    id: 'imagesToPdf',
    name: 'Images to PDF',
    pillLabel: 'Images → PDF',
    category: 'convert',
    categoryLabel: 'Convert',
    description: 'Convert PNG or JPEG images into a cleanly fitted multi-page A4 PDF.',
    icon: FileImage,
  },
  {
    id: 'cameraDocScanner',
    name: 'Camera Document Scanner',
    pillLabel: 'Camera Scan',
    category: 'convert',
    categoryLabel: 'Convert',
    description:
      'Capture paperwork with your phone camera, auto-crop dark desk borders, apply Magic Color or Doc B&W filters, and compile a clean PDF.',
    keywords: ['camera', 'scan', 'scanner', 'photo', 'capture', 'receipt', 'auto-crop', 'magic color', 'mobile'],
    selfManagedPanel: true,
    icon: Camera,
  },
  {
    id: 'markdownToPdf',
    name: 'Markdown → Styled PDF',
    pillLabel: 'Markdown → PDF',
    category: 'convert',
    categoryLabel: 'Convert',
    description:
      'Author or paste Markdown offline and generate a crisp, ATS-ready multi-page vector PDF with automatic bookmarks.',
    keywords: ['markdown', 'md', 'create', 'author', 'write', 'text', 'document', 'resume', 'spec', 'pdf'],
    selfManagedPanel: true,
    icon: FilePlus2,
  },
  {
    id: 'pdfToImages',
    name: 'PDF → Images & ZIP',
    pillLabel: 'PDF → Images ZIP',
    category: 'convert',
    categoryLabel: 'Convert',
    description:
      'Render PDF pages to PNG, JPEG, or WebP offline via lazy PDF.js and download all pages as an fflate ZIP.',
    selfManagedPanel: true,
    icon: Images,
  },
  {
    id: 'imageExtractor',
    name: 'Image Extract & EXIF Audit',
    pillLabel: 'Images & EXIF',
    category: 'convert',
    categoryLabel: 'Convert',
    description:
      'Losslessly extract embedded PDF images to ZIP, audit hidden JPEG camera/GPS EXIF tags, and strip EXIF without re-encoding.',
    keywords: ['extract', 'images', 'exif', 'gps', 'camera', 'photo', 'strip', 'zip', 'lossless'],
    selfManagedPanel: true,
    icon: ImageDown,
  },
  {
    id: 'pdfToMarkdown',
    name: 'PDF → TXT & Markdown',
    pillLabel: 'PDF → Markdown',
    category: 'convert',
    categoryLabel: 'Convert',
    description:
      'Extract spatial PDF text locally and convert font-scaled headings into clean Markdown (.md) or plain text (.txt).',
    selfManagedPanel: true,
    icon: FileCode2,
  },
  {
    id: 'tableExtractor',
    name: 'PDF Table → CSV & JSON',
    pillLabel: 'Table → CSV',
    category: 'convert',
    categoryLabel: 'Convert',
    description:
      'Reconstruct structured tables from invoices, bank statements, and reports locally via spatial clustering and export RFC-4180 CSV or JSON.',
    keywords: ['table', 'csv', 'json', 'excel', 'spreadsheet', 'bank', 'statement', 'extract', 'ledger'],
    selfManagedPanel: true,
    icon: Table2,
  },
  {
    id: 'grayscalePrint',
    name: 'Grayscale & Ink-Saver Print',
    pillLabel: 'Grayscale Print',
    category: 'convert',
    categoryLabel: 'Convert',
    description:
      'Convert color PDFs into BT.709 Grayscale, Ink-Saver (background whitened to #FFF), or High-Contrast B&W for economical printing.',
    keywords: ['grayscale', 'greyscale', 'black and white', 'bw', 'ink saver', 'toner', 'print', 'monochrome'],
    selfManagedPanel: true,
    icon: Contrast,
  },
  {
    id: 'targetCompress',
    name: 'Target Size Compressor',
    pillLabel: 'Target Compress',
    category: 'convert',
    categoryLabel: 'Convert',
    description:
      'Binary-search JPEG quality and DPI scale to hit strict portal limits (<200 KB, <500 KB, <1 MB, <2 MB).',
    selfManagedPanel: true,
    icon: Gauge,
  },
  {
    id: 'smartOptimizer',
    name: 'Size Breakdown, Dedup & Repair',
    pillLabel: 'Size & Repair',
    category: 'convert',
    categoryLabel: 'Convert',
    description:
      'Inspect real byte allocation across images/fonts/XMP, deduplicate identical images via SHA-256, and repair/linearize or downgrade to PDF 1.4 via QPDF.',
    keywords: ['size', 'breakdown', 'treemap', 'dedup', 'deduplicate', 'repair', 'linearize', 'fast web view', 'pdf 1.4', 'qpdf', 'fix'],
    selfManagedPanel: true,
    icon: BarChart3,
  },

  // Privacy & ATS (7)
  {
    id: 'pdfSecurity',
    name: 'AES-256 Lock & Unlock',
    pillLabel: 'AES-256 Lock',
    category: 'privacy',
    categoryLabel: 'Privacy & ATS',
    description:
      'Real ISO 32000-2 AES-256 encryption with print/edit/copy permissions, authorized password removal, and cipher inspection via bundled QPDF WASM.',
    keywords: ['lock', 'unlock', 'encrypt', 'decrypt', 'password', 'aes', 'aes256', 'permissions', 'qpdf', 'protect'],
    selfManagedPanel: true,
    icon: Lock,
  },
  {
    id: 'recipeVault',
    name: 'Encrypted Local Recipe Vault',
    pillLabel: 'Recipe Vault',
    category: 'privacy',
    categoryLabel: 'Privacy & ATS',
    description:
      'Encrypt custom multi-step automation recipes locally with PBKDF2-SHA256 + AES-256-GCM, export portable vault backups, and run offline.',
    keywords: ['vault', 'recipes', 'encrypted', 'aes-gcm', 'pbkdf2', 'passphrase', 'backup', 'pipeline', 'workflow'],
    selfManagedPanel: true,
    icon: KeyRound,
  },
  {
    id: 'threatSanitizer',
    name: 'Threat Scan, XMP & Deep Scrub',
    pillLabel: 'Threat & XMP',
    category: 'privacy',
    categoryLabel: 'Privacy & ATS',
    description:
      'Detect obfuscated /#4A#53 JavaScript, /OpenAction, /Launch, shadow %%EOF revisions, and hidden XMP XML streams, then deep-sanitize cleanly.',
    keywords: ['threat', 'malware', 'javascript', 'js', 'openaction', 'xmp', 'xml', 'eof', 'shadow', 'sanitize', 'scrub', 'security', 'forensics'],
    selfManagedPanel: true,
    icon: ScanEye,
  },
  {
    id: 'preflightAuditor',
    name: 'Print & Portal Preflight Audit',
    pillLabel: 'Preflight Audit',
    category: 'privacy',
    categoryLabel: 'Privacy & ATS',
    description:
      'Audit PDF version, uniform page geometry, font embedding, WCAG/PDF-UA accessibility tags, and portal upload compliance (0–100).',
    keywords: ['preflight', 'audit', 'print', 'fonts', 'accessibility', 'pdf/a', 'wcag', 'compliance', 'portal'],
    selfManagedPanel: true,
    icon: ClipboardCheck,
  },
  {
    id: 'objectStructureLab',
    name: 'Object Inspector & /PageLabels',
    pillLabel: 'Objects & Labels',
    category: 'privacy',
    categoryLabel: 'Privacy & ATS',
    description:
      'Inspect raw PDF indirect objects & font tables (JSON export), and edit ISO 32000 logical /PageLabels (i, ii, 1, 2…).',
    keywords: ['objects', 'xref', 'fonts', 'developer', 'structure', 'labels', 'pagelabels', 'roman', 'inspector'],
    selfManagedPanel: true,
    icon: Braces,
  },
  {
    id: 'piiRedactor',
    name: 'Indian PII & True Redact',
    pillLabel: 'PII & Redact',
    category: 'privacy',
    categoryLabel: 'Privacy & ATS',
    description:
      'Detect Verhoeff-validated Aadhaar, PAN, IFSC, UPI, Mobile, Email & Luhn Cards, then burn true rasterized redactions with 0-leak verification.',
    keywords: ['aadhaar', 'aadhar', 'pan', 'ifsc', 'upi', 'pii', 'redact', 'mask', 'credit card'],
    selfManagedPanel: true,
    icon: EyeOff,
  },
  {
    id: 'regexStudio',
    name: 'Regex Extractor & Redactor',
    pillLabel: 'Regex Studio',
    category: 'privacy',
    categoryLabel: 'Privacy & ATS',
    description:
      'Extract GSTIN, currency amounts, phones, emails, dates, or custom regex matches to CSV/JSON — or permanently burn redactions with 0-leak proof.',
    keywords: ['regex', 'regexp', 'pattern', 'gstin', 'currency', 'extract', 'redact', 'search', 'match'],
    selfManagedPanel: true,
    icon: Regex,
  },
  {
    id: 'resumeAts',
    name: 'Resume ATS Readiness',
    pillLabel: 'Resume ATS',
    category: 'privacy',
    categoryLabel: 'Privacy & ATS',
    description:
      'Audit selectable text ratio (catches image-only scans), portal size limits, contact info, and metadata leaks (0–100 score).',
    keywords: ['resume', 'cv', 'ats', 'job', 'score'],
    selfManagedPanel: true,
    icon: UserCheck,
  },
  {
    id: 'pdfTextDiff',
    name: 'PDF Text & Amount Diff',
    pillLabel: 'PDF Diff',
    category: 'privacy',
    categoryLabel: 'Privacy & ATS',
    description:
      'Compare two PDF documents line-by-line locally and highlight altered currency and numeric invoice amounts.',
    keywords: ['diff', 'compare', 'invoice', 'contract', 'changes'],
    multiFile: true,
    selfManagedPanel: true,
    icon: FileDiff,
  },
  {
    id: 'visualDiff',
    name: 'Visual Pixel Diff',
    pillLabel: 'Visual Diff',
    category: 'privacy',
    categoryLabel: 'Privacy & ATS',
    description:
      'Compare two PDF pages pixel-by-pixel with a crimson change heatmap to catch altered logos, forged signatures, or layout shifts.',
    keywords: ['visual', 'pixel', 'diff', 'compare', 'heatmap', 'overlay', 'side-by-side', 'forgery'],
    multiFile: true,
    selfManagedPanel: true,
    icon: SplitSquareHorizontal,
  },
  {
    id: 'scrubMetadata',
    name: 'Scrub Metadata',
    pillLabel: 'Scrub Metadata',
    category: 'privacy',
    categoryLabel: 'Privacy & ATS',
    description:
      'Audit and completely strip hidden Title, Author, Creator, Keywords, and timestamps.',
    icon: ShieldAlert,
  },
  {
    id: 'optimize',
    name: 'Optimize PDF',
    pillLabel: 'Optimize',
    category: 'privacy',
    categoryLabel: 'Privacy & ATS',
    description:
      'Repack PDF structures with compressed object streams and report exact byte savings.',
    icon: Minimize2,
  },
  // Part 1 (v4.0) — 12 Offline Core Editing, Forms, Prepress & Accessibility Tools
  {
    id: 'reverseOddEven',
    name: 'Reverse & Odd/Even Extractor',
    pillLabel: 'Reverse / Odd-Even',
    category: 'pages',
    categoryLabel: 'Pages',
    description:
      'Reverse page order or extract Odd / Even / Reversed-Even pages for effortless manual duplex printing.',
    keywords: ['reverse', 'odd', 'even', 'duplex', 'flip', 'order', 'pages'],
    selfManagedPanel: true,
    icon: ArrowUpDown,
  },
  {
    id: 'stepAndRepeat',
    name: 'Step-and-Repeat Label Sheet',
    pillLabel: 'Card / Label Sheet',
    category: 'pages',
    categoryLabel: 'Pages',
    description:
      'Impose one business card, ticket, or sticker page into a 2×4, 3×3, or 4×5 printable sheet with dashed cut guides.',
    keywords: ['step and repeat', 'business card', 'labels', 'stickers', 'tickets', 'multi-up', 'sheet'],
    selfManagedPanel: true,
    icon: Grid3x3,
  },
  {
    id: 'prepressMarksGutter',
    name: 'Prepress Trim Marks & Duplex Gutter',
    pillLabel: 'Prepress & Gutter',
    category: 'pages',
    categoryLabel: 'Pages',
    description:
      'Add print-shop corner trim marks, registration crosshairs, bleed boxes, and mirrored duplex book-binding gutters.',
    keywords: ['prepress', 'trim marks', 'crop marks', 'bleed', 'gutter', 'binding', 'duplex', 'print'],
    selfManagedPanel: true,
    icon: Ruler,
  },
  {
    id: 'vectorStampStudio',
    name: 'Vector Stamp & Seal Studio',
    pillLabel: 'Vector Stamps',
    category: 'edit',
    categoryLabel: 'Edit & Sign',
    description:
      'Apply crisp double-bordered vector rubber stamps (APPROVED, CONFIDENTIAL, PAID, DRAFT, VOID, or Custom) with timestamps.',
    keywords: ['stamp', 'seal', 'approved', 'paid', 'confidential', 'draft', 'void', 'rubber stamp'],
    selfManagedPanel: true,
    icon: Stamp,
  },
  {
    id: 'realAnnotator',
    name: 'ISO Highlight & Sticky-Note Annotator',
    pillLabel: 'Annotate PDF',
    category: 'edit',
    categoryLabel: 'Edit & Sign',
    description:
      'Embed genuine ISO 32000 /Highlight, /Underline, /StrikeOut (/QuadPoints) and /Text sticky-note annotations.',
    keywords: ['highlight', 'underline', 'strikeout', 'sticky note', 'comment', 'annotate', 'review'],
    selfManagedPanel: true,
    icon: Highlighter,
  },
  {
    id: 'whiteoutTextBox',
    name: 'Whiteout Eraser & Text Box',
    pillLabel: 'Whiteout & Text',
    category: 'edit',
    categoryLabel: 'Edit & Sign',
    description:
      'Mask typos or outdated figures with an opaque vector whiteout patch and place styled replacement text directly over it.',
    keywords: ['whiteout', 'eraser', 'cover', 'patch', 'replace text', 'textbox', 'edit'],
    selfManagedPanel: true,
    icon: Eraser,
  },
  {
    id: 'acroFormMailMerge',
    name: 'AcroForm CSV/JSON Batch Mail-Merge',
    pillLabel: 'Form Mail-Merge',
    category: 'edit',
    categoryLabel: 'Edit & Sign',
    description:
      'Bulk-fill an interactive AcroForm PDF from CSV/JSON rows and export every filled document + SHA-256 manifest in 1 ZIP.',
    keywords: ['mail merge', 'bulk fill', 'acroform', 'csv', 'batch forms', 'certificates', 'zip'],
    selfManagedPanel: true,
    icon: FolderArchive,
  },
  {
    id: 'acroFormSchemaCloner',
    name: 'AcroForm Schema JSON & Cloner',
    pillLabel: 'Form Schema Clone',
    category: 'edit',
    categoryLabel: 'Edit & Sign',
    description:
      'Export interactive form field coordinates/options to JSON and clone the entire AcroForm layout onto another PDF.',
    keywords: ['schema', 'clone form', 'acroform json', 'export fields', 'template form'],
    selfManagedPanel: true,
    icon: CopyCheck,
  },
  {
    id: 'pdfToDocx',
    name: 'PDF → Word (.docx) & Clean TXT',
    pillLabel: 'PDF → Word .docx',
    category: 'convert',
    categoryLabel: 'Convert',
    description:
      'Convert PDF documents into standards-compliant OOXML Microsoft Word (.docx) and clean plain text 100% offline.',
    keywords: ['word', 'docx', 'doc', 'ooxml', 'export word', 'convert to word', 'txt'],
    selfManagedPanel: true,
    icon: FileText,
  },
  {
    id: 'csvJsonToPdf',
    name: 'CSV / JSON Table → Styled PDF',
    pillLabel: 'CSV/JSON → PDF',
    category: 'convert',
    categoryLabel: 'Convert',
    description:
      'Turn CSV spreadsheets or JSON arrays into cleanly wrapped, zebra-striped, auto-paginated vector PDF tables.',
    keywords: ['csv to pdf', 'json to pdf', 'spreadsheet', 'table generator', 'report', 'excel'],
    selfManagedPanel: true,
    icon: FileSpreadsheet,
  },
  {
    id: 'accessibilityFixer',
    name: 'Accessibility (PDF-UA) Inspector & Fixer',
    pillLabel: 'PDF-UA A11y Fix',
    category: 'privacy',
    categoryLabel: 'Privacy & ATS',
    description:
      'Audit /Lang, /Info Title, /DisplayDocTitle, /MarkInfo, /Tabs /S & /StructTreeRoot readiness and fix metadata locally.',
    keywords: ['accessibility', 'pdf-ua', 'wcag', 'screen reader', 'lang', 'structtree', 'a11y'],
    selfManagedPanel: true,
    icon: Accessibility,
  },
  {
    id: 'einkDyslexiaOptimizer',
    name: 'E-Ink & Dyslexia Reading Optimizer',
    pillLabel: 'E-Ink / Dyslexia',
    category: 'privacy',
    categoryLabel: 'Privacy & ATS',
    description:
      'Boost contrast for Kindle/Kobo E-Ink screens or apply dyslexia-friendly warm cream, pastel blue, or soft mint paper tints.',
    keywords: ['e-ink', 'kindle', 'kobo', 'dyslexia', 'cream tint', 'high contrast', 'glare', 'reading'],
    selfManagedPanel: true,
    icon: Eye,
  },
  // Part 2 (v4.1) — 12 Offline Conversion, Barcodes, Image Optimization, PDF/A & Office/Academic Tools
  {
    id: 'barcodeStamper',
    name: 'Code-128 & EAN-13 Linear Barcode Stamper',
    pillLabel: 'Linear Barcodes',
    category: 'edit',
    categoryLabel: 'Edit & Sign',
    description:
      'Generate crisp ISO Code-128B or EAN-13 vector barcodes as standalone 4×2" shipping labels or stamped onto any PDF.',
    keywords: ['barcode', 'code128', 'ean13', 'shipping', 'label', 'sku', 'inventory', 'linear'],
    selfManagedPanel: true,
    icon: Barcode,
  },
  {
    id: 'qrBadgeMaker',
    name: 'UPI / Wi-Fi / vCard QR Badge Maker',
    pillLabel: 'UPI & Wi-Fi QR',
    category: 'edit',
    categoryLabel: 'Edit & Sign',
    description:
      'Generate printable A5 vector QR standees for UPI Pay, Guest Wi-Fi auto-connect, or vCard business contacts 100% offline.',
    keywords: ['upi', 'qr', 'wifi', 'vcard', 'contact', 'standee', 'payment', 'gpay', 'phonepe', 'badge'],
    selfManagedPanel: true,
    icon: QrCode,
  },
  {
    id: 'modernImageToPdf',
    name: 'WebP / SVG / BMP / GIF → PDF Converter',
    pillLabel: 'WebP/SVG → PDF',
    category: 'convert',
    categoryLabel: 'Convert',
    description:
      'Convert modern WebP, vector SVG, BMP, GIF, PNG, and JPEG images into cleanly fitted multi-page PDFs locally.',
    keywords: ['webp', 'svg', 'bmp', 'gif', 'image to pdf', 'vector', 'photo', 'convert'],
    selfManagedPanel: true,
    icon: FileImage,
  },
  {
    id: 'officeDocBuilder',
    name: 'GST Invoice, Rent Receipt & Certificate Builder',
    pillLabel: 'GST / Receipt / Cert',
    category: 'convert',
    categoryLabel: 'Convert',
    description:
      'Build ready-to-share Indian GST Tax Invoices (CGST/SGST/IGST), HRA Rent Receipts, and landscape Certificates offline.',
    keywords: ['gst', 'invoice', 'tax', 'billing', 'rent receipt', 'hra', 'certificate', 'award', 'business'],
    selfManagedPanel: true,
    icon: Receipt,
  },
  {
    id: 'academicBuilder',
    name: 'Academic Cover Sheet & Citation Builder',
    pillLabel: 'Academic / Bib',
    category: 'convert',
    categoryLabel: 'Convert',
    description:
      'Generate APA, IEEE, or MLA cover sheets, abstracts, and hanging-indent reference lists — standalone or wrapping your loaded PDF.',
    keywords: ['academic', 'research', 'apa', 'ieee', 'mla', 'citation', 'bibliography', 'cover sheet', 'abstract', 'thesis'],
    selfManagedPanel: true,
    icon: GraduationCap,
  },
  {
    id: 'pdfLayersLab',
    name: 'PDF Layers (/OCG) Inspector & Flattener',
    pillLabel: 'PDF Layers /OCG',
    category: 'pages',
    categoryLabel: 'Pages',
    description:
      'Inspect ISO 32000 Optional Content Groups (/OCG), toggle default ON/OFF visibility, or flatten and strip layer metadata.',
    keywords: ['layers', 'ocg', 'ocproperties', 'cad', 'blueprint', 'flatten layers', 'optional content'],
    selfManagedPanel: true,
    icon: Layers,
  },
  {
    id: 'perspectiveDewarp',
    name: '4-Corner Perspective Dewarp & Auto-Crop',
    pillLabel: 'Perspective Dewarp',
    category: 'convert',
    categoryLabel: 'Convert',
    description:
      'Rectify skewed camera photos of receipts or contracts using 4-corner inverse perspective warp and export an upright A4 PDF.',
    keywords: ['perspective', 'dewarp', 'skew', 'deskew', 'camera', 'quad', 'rectify', 'crop', 'scan'],
    selfManagedPanel: true,
    icon: Scan,
  },
  {
    id: 'selectiveDpiDownsampler',
    name: 'Selective Image DPI Downsampler (72–150 DPI)',
    pillLabel: 'DPI Downsampler',
    category: 'convert',
    categoryLabel: 'Convert',
    description:
      'Downsample heavy scanned PDFs to exact 72, 96, 120, or 150 DPI with optional RGB-to-Grayscale conversion and quality control.',
    keywords: ['dpi', 'downsample', '72 dpi', '96 dpi', '150 dpi', 'compress', 'shrink', 'grayscale', 'smaller'],
    selfManagedPanel: true,
    icon: SlidersHorizontal,
  },
  {
    id: 'pdfaArchivalConverter',
    name: 'ISO PDF/A-2b Strict Archival Converter',
    pillLabel: 'PDF/A-2b Archive',
    category: 'privacy',
    categoryLabel: 'Privacy & ATS',
    description:
      'Embed ISO 19005-2 XMP pdfaid:part=2 metadata, GTS_PDFA1 sRGB OutputIntents, /MarkInfo, and strip prohibited JavaScript actions.',
    keywords: ['pdfa', 'pdf/a', 'pdf/a-2b', 'archive', 'archival', 'iso 19005', 'compliance', 'long term'],
    selfManagedPanel: true,
    icon: FileArchive,
  },
  {
    id: 'smartBatchRenamer',
    name: 'Smart Content Batch Renamer & CSV Indexer',
    pillLabel: 'Batch Renamer',
    category: 'pages',
    categoryLabel: 'Pages',
    description:
      'Auto-extract Dates, Invoice/Ref IDs, and GSTINs from multiple PDFs to batch-rename files and export a ZIP + CSV/JSON index.',
    keywords: ['rename', 'batch rename', 'csv index', 'organize', 'auto rename', 'invoice', 'manifest', 'zip'],
    multiFile: true,
    selfManagedPanel: true,
    icon: FolderEdit,
  },
  {
    id: 'watermarkScrubber',
    name: 'Standard Watermark & Overlay Scrubber',
    pillLabel: 'Watermark Scrub',
    category: 'edit',
    categoryLabel: 'Edit & Sign',
    description:
      'Safely strip standard ISO /Watermark & /Stamp annotations and named watermark /XObject overlays while keeping vector text clean.',
    keywords: ['remove watermark', 'watermark scrub', 'clean overlay', 'remove stamp', 'draft', 'xobject'],
    selfManagedPanel: true,
    icon: Eraser,
  },
  {
    id: 'autoHyperlinkDetector',
    name: 'Auto-Hyperlink Detector (/URI Links)',
    pillLabel: 'Auto-Hyperlinks',
    category: 'edit',
    categoryLabel: 'Edit & Sign',
    description:
      'Scan PDF text for plain URLs and email addresses and embed real clickable ISO 32000 /URI Link annotations with optional underline.',
    keywords: ['hyperlink', 'links', 'clickable', 'url', 'email', 'mailto', 'uri', 'auto link'],
    selfManagedPanel: true,
    icon: Link2,
  },
  // Part 3 (v4.2) — 12 Offline Security, Legal/Business Trust, Forensics, Interactive Editing & Automation Tools
  {
    id: 'padesCryptoSigner',
    name: 'Cryptographic ECDSA / PAdES Signer & Verifier',
    pillLabel: 'PAdES ECDSA Sign',
    category: 'privacy',
    categoryLabel: 'Privacy & ATS',
    description:
      'Sign PDFs cryptographically via Web Crypto ECDSA P-256 + SHA-256 with tamper-evident seals, ISO /Sig metadata, and instant offline verification.',
    keywords: ['pades', 'ecdsa', 'digital signature', 'cryptographic sign', 'verify signature', 'x509', 'tamper', 'certificate'],
    selfManagedPanel: true,
    icon: ShieldCheck,
  },
  {
    id: 'formCalcEngine',
    name: 'Interactive PDF Form Auto-Calculation Engine',
    pillLabel: 'Form Auto-Calc',
    category: 'edit',
    categoryLabel: 'Edit & Sign',
    description:
      'Compute SUM, AVG, PRD, MIN, or MAX across numeric AcroForm fields and embed ISO 32000 /AA /C AFSimple_Calculate JavaScript actions.',
    keywords: ['form calculation', 'auto calc', 'sum', 'acroform math', 'expense form', 'afsimple_calculate', 'formula'],
    selfManagedPanel: true,
    icon: Calculator,
  },
  {
    id: 'legalExhibitBinder',
    name: 'Legal Court Exhibit Index & Bates Binder',
    pillLabel: 'Legal Exhibit Binder',
    category: 'pages',
    categoryLabel: 'Pages',
    description:
      'Compile multiple PDFs into a court-ready Exhibit Binder with SHA-256 Chain-of-Custody cover index, continuous Bates stamps, and /Outlines bookmarks.',
    keywords: ['legal', 'exhibit', 'court binder', 'bates', 'index', 'litigation', 'chain of custody', 'docket'],
    multiFile: true,
    selfManagedPanel: true,
    icon: Gavel,
  },
  {
    id: 'contractRiskHighlighter',
    name: 'Clause & Keyword Risk Highlighter',
    pillLabel: 'Clause Risk Scan',
    category: 'privacy',
    categoryLabel: 'Privacy & ATS',
    description:
      'Scan contracts offline for Indemnity, Auto-Renewal, Limitation of Liability, Non-Compete, and custom clauses, and burn ISO /Highlight annotations.',
    keywords: ['contract', 'clause', 'risk', 'indemnity', 'auto-renewal', 'liability', 'non-compete', 'legal review', 'highlight'],
    selfManagedPanel: true,
    icon: Highlighter,
  },
  {
    id: 'forensicsTimelineLab',
    name: 'Deep PDF Forensics & Tamper Timeline Auditor',
    pillLabel: 'Forensics Timeline',
    category: 'privacy',
    categoryLabel: 'Privacy & ATS',
    description:
      'Audit incremental %%EOF revisions, /JavaScript triggers, /OpenAction, timestamp paradoxes, and toolchain divergence with a 0–100 Trust Score.',
    keywords: ['forensics', 'tamper', 'timeline', 'eof', 'revisions', 'trust score', 'audit', 'javascript', 'openaction'],
    selfManagedPanel: true,
    icon: FileSearch,
  },
  {
    id: 'linearizeCleanRebuild',
    name: 'Incremental Save Cleaner & Clean Rebuild',
    pillLabel: 'Clean Rebuild',
    category: 'privacy',
    categoryLabel: 'Privacy & ATS',
    description:
      'Rebuild strictly reachable pages into a fresh PDF object graph with compressed object streams, stripping shadow %%EOF incremental saves and orphans.',
    keywords: ['clean rebuild', 'incremental save', 'strip revisions', 'eof', 'linearize', 'orphan objects', 'sanitize'],
    selfManagedPanel: true,
    icon: RefreshCw,
  },
  {
    id: 'cadScaleGridOverlay',
    name: 'CAD Measurement Ruler & Scale Grid Overlay',
    pillLabel: 'CAD Ruler & Grid',
    category: 'edit',
    categoryLabel: 'Edit & Sign',
    description:
      'Overlay calibrated mm or inch edge rulers, translucent architectural scale grids, and exact page dimension callout badges.',
    keywords: ['cad', 'ruler', 'scale grid', 'measurement', 'mm', 'inch', 'blueprint', 'engineering', 'dimensions'],
    selfManagedPanel: true,
    icon: Ruler,
  },
  {
    id: 'antiLeakTiledWatermark',
    name: 'Anti-Leak Tiled Forensic Watermark Deterrent',
    pillLabel: 'Anti-Leak Tiles',
    category: 'privacy',
    categoryLabel: 'Privacy & ATS',
    description:
      'Tile diagonal brick-offset recipient deterrent watermarks across every page and embed a SHA-256 forensic trace ID inside the PDF Catalog.',
    keywords: ['anti-leak', 'forensic watermark', 'tiled watermark', 'recipient tracking', 'deterrent', 'confidential', 'drm'],
    selfManagedPanel: true,
    icon: ShieldAlert,
  },
  {
    id: 'tocOutlineExtractor',
    name: 'PDF Table of Contents (TOC) & Outline Extractor',
    pillLabel: 'TOC Extractor',
    category: 'convert',
    categoryLabel: 'Convert',
    description:
      'Extract embedded ISO 32000 /Outlines bookmark hierarchies (or infer spatial headings) and export structured Markdown, CSV, or JSON.',
    keywords: ['toc', 'table of contents', 'outlines', 'bookmarks extract', 'headings', 'markdown', 'csv'],
    selfManagedPanel: true,
    icon: BookOpen,
  },
  {
    id: 'readabilityStatsLab',
    name: 'Reading Time, Word Frequency & Readability Analyzer',
    pillLabel: 'Readability Stats',
    category: 'convert',
    categoryLabel: 'Convert',
    description:
      'Compute word counts, Flesch Reading Ease, Flesch-Kincaid Grade Level, silent/speaking minutes, and Top 15 keywords completely offline.',
    keywords: ['readability', 'reading time', 'word count', 'flesch', 'grade level', 'keyword frequency', 'stats', 'analytics'],
    selfManagedPanel: true,
    icon: BarChart3,
  },
  {
    id: 'bilingualParallelBuilder',
    name: 'Offline Bilingual Parallel Side-by-Side Builder',
    pillLabel: 'Parallel Spreads',
    category: 'pages',
    categoryLabel: 'Pages',
    description:
      'Pair two PDFs (Original + Translation or Revision A + B) into synchronized A4 Landscape side-by-side spreads with labeled headers.',
    keywords: ['bilingual', 'parallel', 'side by side', 'translation', 'spread', 'dual column', 'compare print'],
    multiFile: true,
    selfManagedPanel: true,
    icon: Columns2,
  },
  {
    id: 'smartChunkSplitterZip',
    name: 'Batch Split by Bookmarks or Every N Pages (ZIP)',
    pillLabel: 'Split Bookmarks/N',
    category: 'pages',
    categoryLabel: 'Pages',
    description:
      'Split large PDFs automatically by top-level /Outlines bookmarks or every N pages into an offline ZIP archive with SHA-256 split-manifest.json.',
    keywords: ['split by bookmarks', 'split every n pages', 'batch split', 'chapters zip', 'chunk splitter', 'manifest'],
    selfManagedPanel: true,
    icon: Scissors,
  },
  // Part 4 (v4.3) — Final 12 Offline Intelligence, OCR-Prep, Preflight, Layout & Chain-of-Custody Tools (100 Tools Milestone)
  {
    id: 'extractiveSummarizer',
    name: 'Offline Extractive Summarizer & Executive Brief',
    pillLabel: 'Extractive Brief',
    category: 'convert',
    categoryLabel: 'Convert',
    description:
      'Condense long PDFs offline using deterministic TF-IDF + position sentence scoring and export Markdown or a clean Executive Brief PDF.',
    keywords: ['summary', 'summarize', 'executive brief', 'extractive', 'tldr', 'key takeaways', 'digest', 'offline ai'],
    selfManagedPanel: true,
    icon: Sparkles,
  },
  {
    id: 'bilingualGlossaryTool',
    name: 'Offline Bilingual Glossary & Phrase Mapper',
    pillLabel: 'Bilingual Glossary',
    category: 'convert',
    categoryLabel: 'Convert',
    description:
      'Annotate legal, financial, and office terms with offline English-to-Marathi/Hindi Latin or custom glossary equivalents and export a reference PDF.',
    keywords: ['glossary', 'bilingual', 'translate', 'marathi', 'hindi', 'terminology', 'phrase replacer', 'dictionary'],
    selfManagedPanel: true,
    icon: Languages,
  },
  {
    id: 'ocrPrepEnhancer',
    name: 'Scanned PDF OCR-Prep & Otsu Binarizer',
    pillLabel: 'OCR-Prep Otsu',
    category: 'convert',
    categoryLabel: 'Convert',
    description:
      'Apply per-page Adaptive Otsu Binarization to erase grey scanner shadows and produce crisp high-contrast B&W PDFs ready for OCR.',
    keywords: ['ocr prep', 'otsu', 'binarize', 'denoise', 'scan cleanup', 'black and white', 'threshold', 'shadow removal'],
    selfManagedPanel: true,
    icon: ScanEye,
  },
  {
    id: 'fontCompatibilityAuditor',
    name: 'PDF Font & Encoding Compatibility Auditor',
    pillLabel: 'Font Audit',
    category: 'privacy',
    categoryLabel: 'Privacy & ATS',
    description:
      'Inspect every page /Resources /Font dictionary to verify embedded Type0/TrueType fonts, Standard-14 compliance, and Print-Safe Score.',
    keywords: ['fonts', 'encoding', 'embedded fonts', 'subset', 'print safe', 'preflight', 'type0', 'truetype'],
    selfManagedPanel: true,
    icon: Type,
  },
  {
    id: 'inkCoverageEstimator',
    name: 'Print CMYK Ink Coverage & TAC Estimator',
    pillLabel: 'CMYK Ink & TAC',
    category: 'convert',
    categoryLabel: 'Convert',
    description:
      'Measure per-page Cyan, Magenta, Yellow, and Black toner percentages and flag offset-print Total Area Coverage (TAC > 300%) warnings.',
    keywords: ['cmyk', 'ink coverage', 'tac', 'toner', 'print cost', 'preflight', 'offset print', 'saturation'],
    selfManagedPanel: true,
    icon: Contrast,
  },
  {
    id: 'presentationDeckBuilder',
    name: 'PDF Presentation Deck Transitions & Kiosk Builder',
    pillLabel: 'Slide Transitions',
    category: 'edit',
    categoryLabel: 'Edit & Sign',
    description:
      'Embed ISO 32000 /Trans slide transitions (Fade, Dissolve, Wipe, Push), optional kiosk /Dur auto-advance, and /PageMode /FullScreen.',
    keywords: ['presentation', 'slides', 'transitions', 'kiosk', 'fullscreen', 'deck', 'fade', 'auto advance'],
    selfManagedPanel: true,
    icon: SlidersHorizontal,
  },
  {
    id: 'internalLinkBuilder',
    name: 'Interactive Internal /GoTo Navigation Bar Builder',
    pillLabel: 'Internal Nav Bar',
    category: 'edit',
    categoryLabel: 'Edit & Sign',
    description:
      'Stamp clickable ISO 32000 /GoTo footer navigation buttons (First, Prev, Next, Last) on every page for instant jump navigation.',
    keywords: ['goto', 'internal links', 'navigation bar', 'prev next', 'interactive pdf', 'jump links', 'buttons'],
    selfManagedPanel: true,
    icon: Link2,
  },
  {
    id: 'orientationNormalizer',
    name: 'Page Orientation Auto-Normalizer',
    pillLabel: 'Fix Orientation',
    category: 'pages',
    categoryLabel: 'Pages',
    description:
      'Detect effective page dimensions across mixed scans and selectively rotate mismatched pages into uniform Portrait or Landscape.',
    keywords: ['orientation', 'portrait', 'landscape', 'normalize', 'auto rotate', 'mixed pages', 'uniform'],
    selfManagedPanel: true,
    icon: RotateCw,
  },
  {
    id: 'reviewNotesMarginAdder',
    name: 'Review Notes & Cornell Margin Expander',
    pillLabel: 'Notes Margin',
    category: 'pages',
    categoryLabel: 'Pages',
    description:
      'Expand page width or height with a clean ruled Right or Bottom review gutter ideal for stylus annotations, study notes, and redlines.',
    keywords: ['notes margin', 'cornell notes', 'review gutter', 'margin expander', 'stylus', 'study', 'ruled lines'],
    selfManagedPanel: true,
    icon: NotebookPen,
  },
  {
    id: 'multiPdfSearchIndexer',
    name: 'Multi-PDF Cross-Document Search & Concordance',
    pillLabel: 'Multi-PDF Search',
    category: 'convert',
    categoryLabel: 'Convert',
    description:
      'Full-text search across multiple loaded PDFs simultaneously, inspect page-level context snippets, and export a Concordance CSV.',
    keywords: ['multi pdf search', 'cross document', 'concordance', 'full text search', 'keyword index', 'batch search', 'csv'],
    multiFile: true,
    selfManagedPanel: true,
    icon: FileSearch,
  },
  {
    id: 'merkleAuditPackager',
    name: 'SHA-256 Merkle Tree Manifest & Certificate',
    pillLabel: 'Merkle Audit Proof',
    category: 'privacy',
    categoryLabel: 'Privacy & ATS',
    description:
      'Hash a batch of documents into a tamper-evident binary SHA-256 Merkle Root, generating a Chain-of-Custody Certificate PDF and JSON proof.',
    keywords: ['merkle tree', 'merkle root', 'sha256', 'chain of custody', 'batch audit', 'evidence', 'certificate', 'integrity'],
    multiFile: true,
    selfManagedPanel: true,
    icon: ShieldCheck,
  },
  {
    id: 'docRulesTaggerEngine',
    name: 'Offline Document Auto-Classifier & Metadata Tagger',
    pillLabel: 'Auto-Classify & Tag',
    category: 'privacy',
    categoryLabel: 'Privacy & ATS',
    description:
      'Deterministically classify invoices, legal contracts, resumes, KYC, and papers offline and embed /Subject and /Keywords metadata tags.',
    keywords: ['classify', 'auto tag', 'document category', 'metadata tags', 'rules engine', 'organize', 'taxonomy'],
    selfManagedPanel: true,
    icon: ClipboardCheck,
  },
];

