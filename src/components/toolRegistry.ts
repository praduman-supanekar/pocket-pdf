import React from 'react';
import {
  ArrowLeft,
  BookOpen,
  Columns2,
  Combine,
  Crop,
  Eraser,
  EyeOff,
  FileCode2,
  FileDiff,
  FileImage,
  FileSpreadsheet,
  FileText,
  Gauge,
  Grid2x2,
  HardDriveDownload,
  Hash,
  Images,
  Layers,
  ListOrdered,
  Maximize2,
  Minimize2,
  PenTool,
  RotateCw,
  Scissors,
  ShieldAlert,
  Stamp,
  Type,
  UserCheck,
} from 'lucide-react';

export type ToolId =
  | 'merge'
  | 'split'
  | 'rotate'
  | 'delete'
  | 'reorder'
  | 'interleave'
  | 'splitBySize'
  | 'splitSpreads'
  | 'autoTocMerge'
  | 'resizePages'
  | 'cropPages'
  | 'nUpLayout'
  | 'booklet'
  | 'watermark'
  | 'pageNumbers'
  | 'headersFooters'
  | 'batesNumbering'
  | 'visualSign'
  | 'acroForm'
  | 'imagesToPdf'
  | 'pdfToImages'
  | 'pdfToMarkdown'
  | 'targetCompress'
  | 'piiRedactor'
  | 'resumeAts'
  | 'pdfTextDiff'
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
  multiFile?: boolean;
  selfManagedPanel?: boolean;
  icon: React.ComponentType<{ className?: string }>;
}

export const TOOL_CATEGORIES: ToolCategoryDef[] = [
  { id: 'all', label: 'All (28)' },
  { id: 'pages', label: 'Pages' },
  { id: 'edit', label: 'Edit & Sign' },
  { id: 'convert', label: 'Convert' },
  { id: 'privacy', label: 'Privacy & ATS' },
];

export const TOOLS: ToolDefinition[] = [
  // Pages (13)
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

  // Convert (4)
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

  // Privacy & ATS (5)
  {
    id: 'piiRedactor',
    name: 'Indian PII & True Redact',
    pillLabel: 'PII & Redact',
    category: 'privacy',
    categoryLabel: 'Privacy & ATS',
    description:
      'Detect Verhoeff-validated Aadhaar, PAN, IFSC, UPI, Mobile, Email & Luhn Cards, then burn true rasterized redactions with 0-leak verification.',
    selfManagedPanel: true,
    icon: EyeOff,
  },
  {
    id: 'resumeAts',
    name: 'Resume ATS Readiness',
    pillLabel: 'Resume ATS',
    category: 'privacy',
    categoryLabel: 'Privacy & ATS',
    description:
      'Audit selectable text ratio (catches image-only scans), portal size limits, contact info, and metadata leaks (0–100 score).',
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
    multiFile: true,
    selfManagedPanel: true,
    icon: FileDiff,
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
