import React from 'react';
import {
  ArrowLeft,
  BarChart3,
  Bookmark,
  BookOpen,
  Braces,
  Camera,
  ClipboardCheck,
  Columns2,
  Combine,
  Contrast,
  Crop,
  Eraser,
  EyeOff,
  FileCode2,
  FileDiff,
  FileImage,
  FileInput,
  FileMinus2,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  FolderArchive,
  Gauge,
  Grid2x2,
  Grid3x3,
  HardDriveDownload,
  Hash,
  ImageDown,
  Images,
  KeyRound,
  Languages,
  Layers,
  LayoutGrid,
  ListOrdered,
  Lock,
  Maximize2,
  MessageSquareWarning,
  Minimize2,
  NotebookPen,
  Paperclip,
  PenTool,
  QrCode,
  Regex,
  RotateCw,
  ScanEye,
  Scissors,
  ShieldAlert,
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
  | 'optimize';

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
  { id: 'all', label: 'All (52)' },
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
];
