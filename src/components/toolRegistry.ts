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
  | 'docRulesTaggerEngine'
  | 'vectorShapeCallout'
  | 'imageOverlayStamper'
  | 'darkModeInverter'
  | 'pageBorderFrame'
  | 'pageDuplicatorDivider'
  | 'safePrintMarginShrinker'
  | 'compactHandoutGrid'
  | 'facingSpreadStitcher'
  | 'htmlSnippetToPdf'
  | 'pdfToStandaloneHtml'
  | 'photoContactSheetPdf'
  | 'pageSizeBloatAnalyzer'
  | 'monochromeDitherArchiver'
  | 'autoDeskewStraightener'
  | 'permissionLockInspector'
  | 'steganographyTextWatermark'
  | 'signatureFieldPlacer'
  | 'formFieldRenamerBulk'
  | 'annotationSummaryExporter'
  | 'annotationFlattenerBaker'
  | 'structuralSchemaDiff'
  | 'deepXmpCustomMetaEditor'
  | 'pdfSyntaxHexInspector'
  | 'pdfStandardsComplianceChecker'
  | 'corruptPdfSalvageRebuilder'
  | 'readingOrderTextAuditor'
  | 'citationFootnoteExtractor'
  | 'invoiceReceiptFieldExtractor'
  | 'pageLabelNumberingStudio'
  | 'viewerPreferencesStudio'
  | 'batchWatermarkStamperZip'
  | 'headerFooterCropStripper'
  | 'vectorLineGridNotebook'
  | 'pdfToPlainTextCleaner'
  | 'keywordRegexRedactionAudit'
  | 'colorSpaceChannelInspector'
  | 'imageResolutionAuditLab'
  | 'formCheckboxRadioMatrix'
  | 'bookmarkOutlineAutoBuilder'
  | 'qrContactEventPdfCard'
  | 'pdfObjectSizeTreeMap'
  | 'studyFlashcardsPdfBuilder'
  | 'pdfMacroWorkflowRunner'
  | 'batchPdfMergerCoverDivider'
  | 'pdfPageGridThumbnailSheet'
  | 'pdfPosterBannerBlueprint'
  | 'legalRedlineClauseComparer'
  | 'pdfDigitalEvidencePackager'
  | 'businessProposalBriefBuilder'
  | 'resumeStructuredPdfBuilder'
  | 'meetingMinutesActionPdf'
  | 'pdfTextWatermarkPatternLab'
  | 'pdfMetadataBatchScrubberZip'
  | 'pdfFontSubsetTextExtractor'
  | 'pdfAccessibilityTagAuditFix'
  | 'offlineQrBatchCsvSheet';

export const V50_TOOL_IDS: ToolId[] = [
  'vectorShapeCallout',
  'imageOverlayStamper',
  'darkModeInverter',
  'pageBorderFrame',
  'pageDuplicatorDivider',
  'safePrintMarginShrinker',
  'compactHandoutGrid',
  'facingSpreadStitcher',
  'htmlSnippetToPdf',
  'pdfToStandaloneHtml',
  'photoContactSheetPdf',
  'pageSizeBloatAnalyzer',
  'monochromeDitherArchiver',
  'autoDeskewStraightener',
];

export const V51_TOOL_IDS: ToolId[] = [
  'permissionLockInspector',
  'steganographyTextWatermark',
  'signatureFieldPlacer',
  'formFieldRenamerBulk',
  'annotationSummaryExporter',
  'annotationFlattenerBaker',
  'structuralSchemaDiff',
  'deepXmpCustomMetaEditor',
  'pdfSyntaxHexInspector',
  'pdfStandardsComplianceChecker',
  'corruptPdfSalvageRebuilder',
  'readingOrderTextAuditor',
  'citationFootnoteExtractor',
  'invoiceReceiptFieldExtractor',
];

export const V52_TOOL_IDS: ToolId[] = [
  'pageLabelNumberingStudio',
  'viewerPreferencesStudio',
  'batchWatermarkStamperZip',
  'headerFooterCropStripper',
  'vectorLineGridNotebook',
  'pdfToPlainTextCleaner',
  'keywordRegexRedactionAudit',
  'colorSpaceChannelInspector',
  'imageResolutionAuditLab',
  'formCheckboxRadioMatrix',
  'bookmarkOutlineAutoBuilder',
  'qrContactEventPdfCard',
  'pdfObjectSizeTreeMap',
  'studyFlashcardsPdfBuilder',
];

export const V53_TOOL_IDS: ToolId[] = [
  'pdfMacroWorkflowRunner',
  'batchPdfMergerCoverDivider',
  'pdfPageGridThumbnailSheet',
  'pdfPosterBannerBlueprint',
  'legalRedlineClauseComparer',
  'pdfDigitalEvidencePackager',
  'businessProposalBriefBuilder',
  'resumeStructuredPdfBuilder',
  'meetingMinutesActionPdf',
  'pdfTextWatermarkPatternLab',
  'pdfMetadataBatchScrubberZip',
  'pdfFontSubsetTextExtractor',
  'pdfAccessibilityTagAuditFix',
  'offlineQrBatchCsvSheet',
];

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
  { id: 'all', label: 'All (156)' },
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
  // Part 5 (v5.0) — 14 Lazy-Loaded Editing, Layout, Conversion, Compression & Scan Tools (114 Tools Milestone)
  {
    id: 'vectorShapeCallout',
    name: 'Vector Shapes, Arrows & Callout Annotator',
    pillLabel: 'Shapes & Callouts',
    category: 'edit',
    categoryLabel: 'Edit & Sign',
    description:
      'Draw crisp vector rectangles, circles, directional arrows, and labeled callout boxes directly onto any PDF page.',
    keywords: ['shapes', 'arrow', 'rectangle', 'circle', 'callout', 'draw', 'box', 'vector', 'diagram'],
    selfManagedPanel: true,
    icon: PenTool,
  },
  {
    id: 'imageOverlayStamper',
    name: 'Image / Logo Overlay & Picture Stamper',
    pillLabel: 'Logo / Image Stamp',
    category: 'edit',
    categoryLabel: 'Edit & Sign',
    description:
      'Stamp a PNG or JPEG company logo, seal, or photo onto any corner or custom coordinate across selected PDF pages.',
    keywords: ['logo', 'image overlay', 'picture stamp', 'watermark logo', 'company seal', 'png', 'jpg', 'brand'],
    selfManagedPanel: true,
    icon: FileImage,
  },
  {
    id: 'darkModeInverter',
    name: 'OLED Dark-Mode Night PDF Inverter',
    pillLabel: 'Dark-Mode PDF',
    category: 'convert',
    categoryLabel: 'Convert',
    description:
      'Invert bright white PDF pages into OLED Pitch Black, Obsidian Slate, or Warm Amber Night themes for glare-free reading.',
    keywords: ['dark mode', 'night mode', 'invert', 'oled', 'black background', 'eye strain', 'amber'],
    selfManagedPanel: true,
    icon: Contrast,
  },
  {
    id: 'pageBorderFrame',
    name: 'Page Border & Decorative Frame Builder',
    pillLabel: 'Page Borders',
    category: 'edit',
    categoryLabel: 'Edit & Sign',
    description:
      'Add crisp Classic Single, Double Formal, Dashed Technical, or Corner Accent vector frames around PDF pages.',
    keywords: ['border', 'frame', 'decorative', 'certificate border', 'margin frame', 'double border'],
    selfManagedPanel: true,
    icon: Maximize2,
  },
  {
    id: 'pageDuplicatorDivider',
    name: 'Page Duplicator & Section Divider Inserter',
    pillLabel: 'Duplicate / Divider',
    category: 'pages',
    categoryLabel: 'Pages',
    description:
      'Duplicate a specific page N times or insert clean typographic Section Divider cover pages before any chosen page.',
    keywords: ['duplicate page', 'clone page', 'section divider', 'chapter cover', 'separator', 'insert divider'],
    selfManagedPanel: true,
    icon: FilePlus2,
  },
  {
    id: 'safePrintMarginShrinker',
    name: 'Scale-to-Fit Printable Margin Shrinker',
    pillLabel: 'Safe Print Margin',
    category: 'pages',
    categoryLabel: 'Pages',
    description:
      'Uniformly shrink edge-to-edge PDF content into a centered safe-print zone so office printers never clip borders.',
    keywords: ['safe margin', 'shrink to fit', 'print margin', 'unclipped', 'padding', 'scale down', 'printer'],
    selfManagedPanel: true,
    icon: Minimize2,
  },
  {
    id: 'compactHandoutGrid',
    name: '6-Up / 9-Up Compact Handout Grid Builder',
    pillLabel: '6-Up / 9-Up Grid',
    category: 'pages',
    categoryLabel: 'Pages',
    description:
      'Impose 6 or 9 slide pages onto a single A4 Portrait or Landscape sheet with clean borders for compact study handouts.',
    keywords: ['6-up', '9-up', 'handout', 'slides grid', 'multi-up', 'cheat sheet', 'study print', 'impose'],
    selfManagedPanel: true,
    icon: Grid3x3,
  },
  {
    id: 'facingSpreadStitcher',
    name: 'Facing Two-Page Spread Stitcher',
    pillLabel: 'Facing Spreads',
    category: 'pages',
    categoryLabel: 'Pages',
    description:
      'Stitch consecutive single pages into side-by-side two-page spreads (with optional cover-page solo mode and gutter).',
    keywords: ['facing pages', 'spread', 'two page spread', 'book spread', 'stitch pages', 'magazine'],
    selfManagedPanel: true,
    icon: Columns2,
  },
  {
    id: 'htmlSnippetToPdf',
    name: 'HTML / Rich Text Snippet → Styled Vector PDF',
    pillLabel: 'HTML → PDF',
    category: 'convert',
    categoryLabel: 'Convert',
    description:
      'Convert offline HTML headings, paragraphs, lists, quotes, and code blocks into a cleanly formatted multi-page vector PDF.',
    keywords: ['html to pdf', 'webpage to pdf', 'rich text', 'html snippet', 'convert html', 'document'],
    selfManagedPanel: true,
    icon: FileCode2,
  },
  {
    id: 'pdfToStandaloneHtml',
    name: 'PDF → Clean Standalone HTML Webpage Exporter',
    pillLabel: 'PDF → HTML',
    category: 'convert',
    categoryLabel: 'Convert',
    description:
      'Export any PDF into a single self-contained, responsive HTML5 file with embedded Dark or Light CSS and navigation.',
    keywords: ['pdf to html', 'webpage', 'export html', 'standalone html', 'responsive web', 'convert'],
    selfManagedPanel: true,
    icon: FileCode2,
  },
  {
    id: 'photoContactSheetPdf',
    name: 'Multi-Photo Album & Contact Sheet Grid PDF',
    pillLabel: 'Photo Contact Sheet',
    category: 'convert',
    categoryLabel: 'Convert',
    description:
      'Arrange multiple PNG/JPEG photos into a 2×2, 2×3, or 3×3 contact sheet PDF with aspect-fit framing and filename captions.',
    keywords: ['contact sheet', 'photo album', 'photo grid', 'gallery pdf', 'thumbnails', 'collage', 'images'],
    selfManagedPanel: true,
    icon: Images,
  },
  {
    id: 'pageSizeBloatAnalyzer',
    name: 'Page-by-Page Size & Content Stream Bloat Analyzer',
    pillLabel: 'Page Bloat Audit',
    category: 'privacy',
    categoryLabel: 'Privacy & ATS',
    description:
      'Profile raw content-stream bytes, embedded XObject images, and font references per page to pinpoint heavy bloat pages.',
    keywords: ['page size', 'bloat', 'heavy pages', 'compression audit', 'byte breakdown', 'xobject', 'streams'],
    selfManagedPanel: true,
    icon: Gauge,
  },
  {
    id: 'monochromeDitherArchiver',
    name: 'Monochrome Halftone / Bayer Dithered Archival PDF',
    pillLabel: 'Bayer 1-Bit Dither',
    category: 'convert',
    categoryLabel: 'Convert',
    description:
      'Apply ordered 4×4 Bayer dithering or crisp 1-bit monochrome halftone conversion for compact retro-print archival PDFs.',
    keywords: ['dither', 'bayer', 'halftone', '1-bit', 'monochrome', 'fax', 'newspaper', 'compress scan'],
    selfManagedPanel: true,
    icon: Contrast,
  },
  {
    id: 'autoDeskewStraightener',
    name: 'Scanned Page Auto-Deskew Angle Detector & Straightener',
    pillLabel: 'Auto-Deskew Scan',
    category: 'convert',
    categoryLabel: 'Convert',
    description:
      'Estimate crooked scan tilt (−8° to +8°) using horizontal projection-profile variance and straighten pages automatically.',
    keywords: ['deskew', 'auto deskew', 'straighten', 'crooked scan', 'tilt', 'skew angle', 'scanner fix'],
    selfManagedPanel: true,
    icon: Scan,
  },
  // Part 6 (v5.1) — 14 Lazy-Loaded Security, Forms, Review, Forensics, Standards, Salvage, A11y & Domain Extraction Tools (128 Tools Milestone)
  {
    id: 'permissionLockInspector',
    name: 'PDF Permissions, Encryption & Restriction Auditor',
    pillLabel: 'Permissions Audit',
    category: 'privacy',
    categoryLabel: 'Privacy & ATS',
    description:
      'Audit /Encrypt dictionary, /V & /R cipher versions, /P permission bitflags (Print, Copy, Modify, Annotate), and PDF version offline.',
    keywords: ['permissions', 'encryption', 'aes', 'rc4', 'print lock', 'copy lock', 'password audit', 'restrictions'],
    selfManagedPanel: true,
    icon: Lock,
  },
  {
    id: 'steganographyTextWatermark',
    name: 'Invisible Forensic Fingerprint Embedder & Detector',
    pillLabel: 'Forensic Stego ID',
    category: 'privacy',
    categoryLabel: 'Privacy & ATS',
    description:
      'Embed or extract a tamper-evident zero-visibility forensic recipient signature & SHA-256 fingerprint inside the PDF Catalog.',
    keywords: ['steganography', 'invisible watermark', 'forensic fingerprint', 'hidden id', 'leak trace', 'verify'],
    selfManagedPanel: true,
    icon: ShieldCheck,
  },
  {
    id: 'signatureFieldPlacer',
    name: 'Interactive Digital Signature Placeholder (/FT /Sig) Builder',
    pillLabel: 'Signature Field /Sig',
    category: 'edit',
    categoryLabel: 'Edit & Sign',
    description:
      'Place standards-compliant ISO 32000 /FT /Sig signature placeholder boxes with signer role, reason, and location onto any page.',
    keywords: ['signature field', 'sig placeholder', 'sign here', 'acroform sig', 'digital signature box', 'contract'],
    selfManagedPanel: true,
    icon: PenTool,
  },
  {
    id: 'formFieldRenamerBulk',
    name: 'AcroForm Field Inspector, Bulk Renamer & Tooltip Editor',
    pillLabel: 'Bulk Form Renamer',
    category: 'edit',
    categoryLabel: 'Edit & Sign',
    description:
      'Inspect all AcroForm fields, bulk-apply naming prefixes, rename /T identifiers, edit /TU hover tooltips, and toggle Read-Only or Required flags.',
    keywords: ['rename fields', 'acroform editor', 'tooltip', 'read only', 'required field', 'bulk prefix', 'forms'],
    selfManagedPanel: true,
    icon: FileSpreadsheet,
  },
  {
    id: 'annotationSummaryExporter',
    name: 'PDF Comments, Highlights & Review Notes Report Exporter',
    pillLabel: 'Export Review Notes',
    category: 'convert',
    categoryLabel: 'Convert',
    description:
      'Extract all ISO /Annots highlights, sticky notes, comments, authors, and timestamps into Markdown, CSV, JSON, or a formatted Review Report PDF.',
    keywords: ['annotations', 'comments export', 'review notes', 'highlights report', 'sticky notes', 'markdown', 'csv'],
    selfManagedPanel: true,
    icon: MessageSquareWarning,
  },
  {
    id: 'annotationFlattenerBaker',
    name: 'Annotation & Stamp Permanent Flattener / Baker',
    pillLabel: 'Flatten Annotations',
    category: 'edit',
    categoryLabel: 'Edit & Sign',
    description:
      'Permanently bake interactive highlights, sticky notes, stamps, and ink markups into static page graphics so reviewers cannot alter them.',
    keywords: ['flatten annotations', 'bake comments', 'lock markups', 'permanent highlights', 'strip annots'],
    selfManagedPanel: true,
    icon: Layers,
  },
  {
    id: 'structuralSchemaDiff',
    name: 'Two-PDF Structural & Metadata Diff Inspector',
    pillLabel: 'Structural PDF Diff',
    category: 'privacy',
    categoryLabel: 'Privacy & ATS',
    description:
      'Compare two PDFs structurally across page counts, dimensions, rotations, metadata fields, AcroForm schemas, and /Outlines bookmarks.',
    keywords: ['structural diff', 'compare pdf', 'metadata diff', 'page geometry diff', 'form diff', 'revision compare'],
    multiFile: true,
    selfManagedPanel: true,
    icon: FileDiff,
  },
  {
    id: 'deepXmpCustomMetaEditor',
    name: 'Full PDF Info & Custom Key-Value Metadata Studio',
    pillLabel: 'Custom Metadata Studio',
    category: 'privacy',
    categoryLabel: 'Privacy & ATS',
    description:
      'Edit standard /Info fields plus unlimited custom Document Properties (/Info key-value pairs) and inspect embedded XMP XML packets.',
    keywords: ['xmp', 'custom metadata', 'document properties', 'author', 'keywords', 'producer', 'info dict'],
    selfManagedPanel: true,
    icon: FileJson,
  },
  {
    id: 'pdfSyntaxHexInspector',
    name: 'Raw PDF Header, Trailer, XRef & Stream Hex Inspector',
    pillLabel: 'Syntax & Hex Lab',
    category: 'privacy',
    categoryLabel: 'Privacy & ATS',
    description:
      'Inspect raw %PDF header bytes, %%EOF trailer count, cross-reference offsets, indirect object counts, and a 256-byte ASCII + Hex viewer.',
    keywords: ['hex viewer', 'pdf syntax', 'xref', 'trailer', 'raw bytes', 'developer', 'pdf header', 'objects'],
    selfManagedPanel: true,
    icon: Braces,
  },
  {
    id: 'pdfStandardsComplianceChecker',
    name: 'PDF/A, PDF/X & PDF/UA Multi-Standard Compliance Validator',
    pillLabel: 'PDF/A·X·UA Validator',
    category: 'privacy',
    categoryLabel: 'Privacy & ATS',
    description:
      'Validate ISO 19005 (PDF/A), ISO 15930 (PDF/X Print), and ISO 14289 (PDF/UA Accessibility) compliance checks offline with weighted scores.',
    keywords: ['pdf/a', 'pdf/x', 'pdf/ua', 'compliance', 'iso validator', 'preflight', 'archival', 'print standard'],
    selfManagedPanel: true,
    icon: ClipboardCheck,
  },
  {
    id: 'corruptPdfSalvageRebuilder',
    name: 'Damaged / Malformed PDF Page Salvage & XRef Healer',
    pillLabel: 'Corrupt PDF Salvage',
    category: 'privacy',
    categoryLabel: 'Privacy & ATS',
    description:
      'Strip prepended garbage bytes before %PDF-, ignore broken encryption headers, and salvage reachable pages into a fresh, healthy PDF.',
    keywords: ['repair pdf', 'corrupt pdf', 'salvage pages', 'broken xref', 'fix damaged pdf', 'healer', 'recovery'],
    selfManagedPanel: true,
    icon: RefreshCw,
  },
  {
    id: 'readingOrderTextAuditor',
    name: 'Screen-Reader Reading Order & Alt-Text Structure Auditor',
    pillLabel: 'Reading Order Audit',
    category: 'privacy',
    categoryLabel: 'Privacy & ATS',
    description:
      'Trace exact screen-reader text-stream flow, detect multi-column jumps, check /StructTreeRoot & /Alt tags, and export a Flow Audit JSON.',
    keywords: ['reading order', 'screen reader', 'alt text', 'wcag', 'accessibility audit', 'multi-column', 'structtree'],
    selfManagedPanel: true,
    icon: Accessibility,
  },
  {
    id: 'citationFootnoteExtractor',
    name: 'Academic DOI, arXiv, ISBN & Reference Citation Harvester',
    pillLabel: 'DOI / BibTeX Harvester',
    category: 'convert',
    categoryLabel: 'Convert',
    description:
      'Harvest DOIs, arXiv IDs, ISBNs, numbered [1] references, and (Author, Year) citations from research papers and export BibTeX (.bib) or CSV.',
    keywords: ['doi', 'arxiv', 'isbn', 'bibtex', 'citations', 'references', 'academic', 'research paper', 'footnote'],
    selfManagedPanel: true,
    icon: GraduationCap,
  },
  {
    id: 'invoiceReceiptFieldExtractor',
    name: 'Offline Invoice, GSTIN, Total & Line-Item Data Extractor',
    pillLabel: 'Invoice & GST Extractor',
    category: 'convert',
    categoryLabel: 'Convert',
    description:
      'Extract Invoice IDs, Dates, Indian GSTINs, Subtotal/Tax/Grand Total amounts, and tabular line items into accounting-ready JSON or CSV.',
    keywords: ['invoice extractor', 'gstin', 'receipt parser', 'tax invoice', 'accounting csv', 'total amount', 'billing'],
    selfManagedPanel: true,
    icon: Receipt,
  },
  // Part 7 (v5.2.0) — 14 Lazy-Loaded Page Labels, Viewer Prefs, Batch ZIP, Stationery, Text Reflow, Preflight, AcroForm, QR & Study Tools (142 Total)
  {
    id: 'pageLabelNumberingStudio',
    name: 'Logical /PageLabels Roman & Prefix Numbering Studio',
    pillLabel: 'PageLabels Studio',
    category: 'pages',
    categoryLabel: 'Pages',
    description:
      'Write native ISO 32000 /PageLabels ranges (Roman i, ii, iii front matter, Decimal 1, 2, 3 body, Alpha A-1 appendices) without altering page art.',
    keywords: ['pagelabels', 'roman numerals', 'logical page numbers', 'front matter', 'appendix', 'numbering', 'iso 32000'],
    selfManagedPanel: true,
    icon: ListOrdered,
  },
  {
    id: 'viewerPreferencesStudio',
    name: 'PDF Viewer Preferences, Layout & Open-Mode Studio',
    pillLabel: 'Viewer Preferences',
    category: 'edit',
    categoryLabel: 'Edit & Sign',
    description:
      'Configure /PageLayout (Single, Two-Page Book Spread), /PageMode (Outlines, Thumbnails, FullScreen), /DisplayDocTitle, and /Duplex print flags.',
    keywords: ['viewer preferences', 'page layout', 'two page spread', 'open mode', 'thumbnails', 'outlines', 'duplex', 'print scaling'],
    selfManagedPanel: true,
    icon: Eye,
  },
  {
    id: 'batchWatermarkStamperZip',
    name: 'Multi-PDF Batch Watermark & Bates ZIP Stamper',
    pillLabel: 'Batch Stamp ZIP',
    category: 'pages',
    categoryLabel: 'Pages',
    description:
      'Stamp diagonal watermarks and continuous or per-file Bates IDs across multiple PDFs in one pass and export an offline ZIP + SHA-256 manifest.',
    keywords: ['batch watermark', 'batch bates', 'bulk stamp', 'zip archive', 'multi pdf', 'manifest', 'exhibit batch'],
    multiFile: true,
    selfManagedPanel: true,
    icon: FolderArchive,
  },
  {
    id: 'headerFooterCropStripper',
    name: 'Running Header, Footer & Margin Artifact Stripper',
    pillLabel: 'Header/Footer Strip',
    category: 'edit',
    categoryLabel: 'Edit & Sign',
    description:
      'Mask or trim repetitive running headers, footers, punch-hole margins, and watermark bands via opaque whiteout masks or clean CropBox trimming.',
    keywords: ['strip header', 'remove footer', 'margin crop', 'whiteout header', 'running header', 'artifact', 'trim edges'],
    selfManagedPanel: true,
    icon: Crop,
  },
  {
    id: 'vectorLineGridNotebook',
    name: 'Vector Stationery, Dot-Grid, Isometric & Music Paper',
    pillLabel: 'Vector Stationery',
    category: 'convert',
    categoryLabel: 'Convert',
    description:
      'Generate crisp printable vector Dot Grid, Graph Paper, Ruled College, Isometric 30° CAD, Music Staff, or Cornell Notes notebooks offline.',
    keywords: ['dot grid', 'graph paper', 'isometric', 'music staff', 'cornell notes', 'lined paper', 'stationery', 'printable notebook'],
    selfManagedPanel: true,
    icon: Grid3x3,
  },
  {
    id: 'pdfToPlainTextCleaner',
    name: 'Smart PDF → De-Hyphenated Plain Text Reflower',
    pillLabel: 'Clean TXT Reflow',
    category: 'convert',
    categoryLabel: 'Convert',
    description:
      'Extract PDF text locally, repair broken end-of-line hyphens, strip repeated headers/footers, and reflow hard-wrapped lines into clean paragraphs.',
    keywords: ['plain text', 'txt', 'dehyphenate', 'reflow', 'clean text', 'paragraphs', 'strip headers', 'extract text'],
    selfManagedPanel: true,
    icon: FileText,
  },
  {
    id: 'keywordRegexRedactionAudit',
    name: 'Keyword & Pattern Highlight + Audit Report Builder',
    pillLabel: 'Keyword Highlight',
    category: 'privacy',
    categoryLabel: 'Privacy & ATS',
    description:
      'Search custom keyword lists or regex patterns across every page, inspect exact line contexts, and burn ISO /Highlight annotations + CSV audit logs.',
    keywords: ['keyword search', 'highlight keywords', 'regex audit', 'compliance scan', 'context report', 'highlight pdf', 'csv audit'],
    selfManagedPanel: true,
    icon: Regex,
  },
  {
    id: 'colorSpaceChannelInspector',
    name: 'PDF Color Space, Transparency & Vector/Raster Auditor',
    pillLabel: 'Color Space Audit',
    category: 'privacy',
    categoryLabel: 'Privacy & ATS',
    description:
      'Audit DeviceRGB, DeviceCMYK, DeviceGray, Spot /Separation, /ICCBased profiles, alpha /SMask transparency groups, and vector vs raster page mix.',
    keywords: ['color space', 'cmyk', 'rgb', 'spot color', 'icc profile', 'transparency', 'smask', 'preflight', 'vector raster'],
    selfManagedPanel: true,
    icon: Contrast,
  },
  {
    id: 'imageResolutionAuditLab',
    name: 'Embedded Image Pixel & Print DPI Preflight Auditor',
    pillLabel: 'Image DPI Audit',
    category: 'privacy',
    categoryLabel: 'Privacy & ATS',
    description:
      'Inspect every embedded Image XObject for native pixel dimensions, compression filter (DCT/Flate/JPX), bit depth, and estimated print DPI.',
    keywords: ['image dpi', 'resolution audit', 'low res images', 'print preflight', 'pixel dimensions', 'xobject', 'dctdecode'],
    selfManagedPanel: true,
    icon: ImageDown,
  },
  {
    id: 'formCheckboxRadioMatrix',
    name: 'Interactive Checklist, Survey & Sign-Off AcroForm Builder',
    pillLabel: 'Checklist AcroForm',
    category: 'edit',
    categoryLabel: 'Edit & Sign',
    description:
      'Generate fillable ISO 32000 AcroForm audit checklists, onboarding sheets, or inspection matrices with interactive checkboxes, notes, and sign-off fields.',
    keywords: ['checklist pdf', 'fillable checklist', 'survey form', 'acroform', 'checkboxes', 'sign-off', 'inspection form'],
    selfManagedPanel: true,
    icon: ClipboardCheck,
  },
  {
    id: 'bookmarkOutlineAutoBuilder',
    name: 'Auto-Heading Detector & ISO /Outlines Bookmark Writer',
    pillLabel: 'Auto-Bookmarks',
    category: 'pages',
    categoryLabel: 'Pages',
    description:
      'Analyze font-size hierarchy across every page to auto-detect chapter & section headings, refine the tree, and write native PDF /Outlines bookmarks.',
    keywords: ['auto bookmarks', 'heading detector', 'outlines', 'table of contents', 'chapters', 'pdf navigation', 'outline builder'],
    selfManagedPanel: true,
    icon: Bookmark,
  },
  {
    id: 'qrContactEventPdfCard',
    name: 'iCal Event, Asset Tag & Quick-Action QR Label Sheet',
    pillLabel: 'Event & Asset QR',
    category: 'edit',
    categoryLabel: 'Edit & Sign',
    description:
      'Build printable ISO/IEC 18004 vector QR cards or 3×5 peel-and-stick label sheets for Calendar Events (VEVENT), Asset Tags, Email, SMS, or Geo Pins.',
    keywords: ['ical qr', 'event qr', 'asset tag', 'qr label sheet', 'mailto qr', 'sms qr', 'geo qr', 'inventory labels'],
    selfManagedPanel: true,
    icon: QrCode,
  },
  {
    id: 'pdfObjectSizeTreeMap',
    name: 'PDF Internal Object Graph & Stream Size TreeMap',
    pillLabel: 'Object Size Map',
    category: 'privacy',
    categoryLabel: 'Privacy & ATS',
    description:
      'Profile every indirect object and stream in a PDF across Images, Fonts, Content Streams, Metadata/XMP, and Annotations to pinpoint bloat.',
    keywords: ['object graph', 'treemap', 'stream size', 'pdf profiler', 'bloat inspector', 'indirect objects', 'developer'],
    selfManagedPanel: true,
    icon: BarChart3,
  },
  {
    id: 'studyFlashcardsPdfBuilder',
    name: 'Q&A Pair → Printable Duplex Study Flashcards PDF',
    pillLabel: 'Study Flashcards',
    category: 'convert',
    categoryLabel: 'Convert',
    description:
      'Turn Term :: Definition study pairs into cut-ready 2×4 printable duplex flashcard sheets with mirrored right-to-left backs for double-sided printing.',
    keywords: ['flashcards', 'study cards', 'duplex print', 'exam prep', 'qa cards', 'revision deck', 'printable cards'],
    selfManagedPanel: true,
    icon: BookOpen,
  },
  // Part 8 (v5.3.0) — Final 14 Offline Workflows, Redline, Evidence, Proposal, ATS Resume, MoM, Fonts, PDF/UA & Bulk QR Tools (156 Tools Milestone)
  {
    id: 'pdfMacroWorkflowRunner',
    name: 'Multi-Step Custom Offline PDF Workflow Macro Chain Runner',
    pillLabel: 'Macro Workflow',
    category: 'pages',
    categoryLabel: 'Pages',
    description:
      'Assemble and run reusable multi-step offline PDF pipelines (metadata scrub, watermark, Bates, rotate, shrink, border, repack) with per-step SHA-256 audit traces.',
    keywords: ['macro', 'workflow', 'pipeline', 'automation', 'chain steps', 'batch steps', 'offline macro'],
    selfManagedPanel: true,
    icon: Layers,
  },
  {
    id: 'batchPdfMergerCoverDivider',
    name: 'Multi-PDF Merger with Styled Divider Covers & /Outlines Bookmarks',
    pillLabel: 'Divider Binder Merge',
    category: 'pages',
    categoryLabel: 'Pages',
    description:
      'Combine multiple PDFs into a compiled binder with automatic vector section cover pages, source SHA-256 hashes, and clickable PDF /Outlines bookmarks.',
    keywords: ['folder merge', 'divider covers', 'binder', 'bookmarks merge', 'outlines', 'section cover', 'multi pdf'],
    multiFile: true,
    selfManagedPanel: true,
    icon: Combine,
  },
  {
    id: 'pdfPageGridThumbnailSheet',
    name: 'Vector Page Thumbnail Index & Contact Sheet Builder',
    pillLabel: 'Thumbnail Index',
    category: 'pages',
    categoryLabel: 'Pages',
    description:
      'Generate crisp printable A4 contact sheets showing 3×4 or 4×5 miniature vector page previews with page numbers and exact dimensions.',
    keywords: ['thumbnail index', 'contact sheet', 'page grid', 'overview sheet', 'visual index', 'miniature pages'],
    selfManagedPanel: true,
    icon: LayoutGrid,
  },
  {
    id: 'pdfPosterBannerBlueprint',
    name: 'Custom Poster / Blueprint Wall Tiler with Glue Overlap & Cut Guides',
    pillLabel: 'Wall Poster Tiler',
    category: 'pages',
    categoryLabel: 'Pages',
    description:
      'Enlarge and tile any PDF page across an N×M A4 or US Letter wall-poster grid with dashed glue-overlap margins and tile assembly tags.',
    keywords: ['poster', 'blueprint', 'wall tiler', 'banner', 'tile pages', 'glue overlap', 'large format print'],
    selfManagedPanel: true,
    icon: Maximize2,
  },
  {
    id: 'legalRedlineClauseComparer',
    name: 'Contract Redline Diff & Amendment Report PDF',
    pillLabel: 'Contract Redline',
    category: 'privacy',
    categoryLabel: 'Privacy & ATS',
    description:
      'Compare Draft v1 vs Revised v2 PDFs or contract text offline via deterministic LCS diffing and export a color-coded Legal Redline Amendment Report PDF.',
    keywords: ['redline', 'contract diff', 'amendment', 'clause compare', 'legal diff', 'draft vs revised'],
    multiFile: true,
    selfManagedPanel: true,
    icon: FileDiff,
  },
  {
    id: 'pdfDigitalEvidencePackager',
    name: 'Forensic Evidence ZIP Bundle + Chain-of-Custody Affidavit PDF',
    pillLabel: 'Evidence Packager',
    category: 'privacy',
    categoryLabel: 'Privacy & ATS',
    description:
      'Seal multiple PDF exhibits into a forensic ZIP with SHA-256 + SHA-512 hashes, JSON custody manifest, and a printable Chain-of-Custody Affidavit PDF.',
    keywords: ['forensic', 'evidence zip', 'chain of custody', 'affidavit', 'sha256', 'sha512', 'legal audit'],
    multiFile: true,
    selfManagedPanel: true,
    icon: ShieldCheck,
  },
  {
    id: 'businessProposalBriefBuilder',
    name: 'Structured Business Proposal, SOW & Executive Brief PDF Builder',
    pillLabel: 'Proposal & SOW',
    category: 'convert',
    categoryLabel: 'Convert',
    description:
      'Build clean client-ready Business Proposals and Statements of Work offline with executive summary, milestone fee tables, and dual signature lines.',
    keywords: ['business proposal', 'sow', 'statement of work', 'executive brief', 'client quote', 'deliverables'],
    selfManagedPanel: true,
    icon: FilePlus2,
  },
  {
    id: 'resumeStructuredPdfBuilder',
    name: 'ATS-Optimized Single-Column Vector Resume / CV Builder',
    pillLabel: 'ATS Resume Builder',
    category: 'convert',
    categoryLabel: 'Convert',
    description:
      'Create a crisp single-column selectable-text vector Resume / CV PDF engineered for 100% automated ATS parsing with zero table or image traps.',
    keywords: ['ats resume', 'cv builder', 'resume pdf', 'job application', 'single column resume', 'career'],
    selfManagedPanel: true,
    icon: UserCheck,
  },
  {
    id: 'meetingMinutesActionPdf',
    name: 'Meeting Minutes (MoM) & Action-Item Tracker PDF Builder',
    pillLabel: 'Meeting Minutes MoM',
    category: 'convert',
    categoryLabel: 'Convert',
    description:
      'Generate structured Meeting Minutes (MoM) PDFs with discussion notes, owner/due-date action tables, and interactive AcroForm completion checkboxes.',
    keywords: ['meeting minutes', 'mom', 'action items', 'meeting notes', 'tracker pdf', 'acroform checkboxes'],
    selfManagedPanel: true,
    icon: ClipboardCheck,
  },
  {
    id: 'pdfTextWatermarkPatternLab',
    name: 'Classification Ribbon, Banner & Corner Stamp Lab',
    pillLabel: 'Classification Ribbon',
    category: 'edit',
    categoryLabel: 'Edit & Sign',
    description:
      'Stamp high-contrast Top/Bottom classification ribbons (Crimson, Amber, Cyan, Slate) and corner document control badges across selected PDF pages.',
    keywords: ['classification', 'ribbon', 'banner', 'confidential header', 'restricted stamp', 'corner badge'],
    selfManagedPanel: true,
    icon: Stamp,
  },
  {
    id: 'pdfMetadataBatchScrubberZip',
    name: 'Multi-PDF Batch Privacy Metadata Scrubber & Clean ZIP Exporter',
    pillLabel: 'Batch Scrub ZIP',
    category: 'privacy',
    categoryLabel: 'Privacy & ATS',
    description:
      'Strip Title, Author, Subject, Keywords, Creator, Producer, and XMP streams across multiple PDFs in one offline pass and export a clean ZIP + JSON audit.',
    keywords: ['batch scrub', 'metadata cleaner zip', 'privacy batch', 'strip xmp', 'sanitize pdfs', 'remove author'],
    multiFile: true,
    selfManagedPanel: true,
    icon: ShieldAlert,
  },
  {
    id: 'pdfFontSubsetTextExtractor',
    name: 'Embedded Font Inventory, Subsets & /ToUnicode CMap Inspector',
    pillLabel: 'Font & CMap Audit',
    category: 'privacy',
    categoryLabel: 'Privacy & ATS',
    description:
      'Inspect low-level PDF /Type /Font dictionaries, 6-letter subset prefixes, encodings, embedded stream byte sizes, and /ToUnicode CMap copyability.',
    keywords: ['font inventory', 'font subset', 'tounicode', 'cmap', 'embedded fonts', 'developer audit', 'encoding'],
    selfManagedPanel: true,
    icon: Type,
  },
  {
    id: 'pdfAccessibilityTagAuditFix',
    name: 'PDF/UA Accessibility Quick-Fixer (/Lang, /Title, /Tabs /S)',
    pillLabel: 'PDF/UA Quick-Fix',
    category: 'privacy',
    categoryLabel: 'Privacy & ATS',
    description:
      'Remediate core PDF/UA accessibility catalog flags offline: /Lang BCP-47 tag, /Info /Title, /DisplayDocTitle, /MarkInfo /Marked true, and page /Tabs /S.',
    keywords: ['pdf/ua', 'accessibility', 'screen reader', 'lang tag', 'displaydoctitle', 'tabs structure', 'wcag'],
    selfManagedPanel: true,
    icon: Accessibility,
  },
  {
    id: 'offlineQrBatchCsvSheet',
    name: 'Bulk CSV → Printable Multi-QR Inventory / Ticket Badge Sheet PDF',
    pillLabel: 'Bulk CSV QR Sheet',
    category: 'edit',
    categoryLabel: 'Edit & Sign',
    description:
      'Convert CSV rows (Label, Subtitle, Payload) into printable 2×5 A4 sheets of deterministic offline ISO QR badges with dashed cut guides.',
    keywords: ['bulk qr', 'csv to qr', 'inventory badges', 'ticket sheet', 'qr batch', 'asset stickers', 'offline qr'],
    selfManagedPanel: true,
    icon: QrCode,
  },
];


