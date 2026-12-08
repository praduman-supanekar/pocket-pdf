import React from 'react';
import {
  ArrowLeft,
  BookOpen,
  Combine,
  Crop,
  Eraser,
  FileImage,
  FileSpreadsheet,
  FileText,
  Grid2x2,
  Hash,
  HardDriveDownload,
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
  Columns2,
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
  | 'watermark'
  | 'pageNumbers'
  | 'headersFooters'
  | 'batesNumbering'
  | 'visualSign'
  | 'imagesToPdf'
  | 'acroForm'
  | 'resizePages'
  | 'cropPages'
  | 'nUpLayout'
  | 'booklet'
  | 'scrubMetadata'
  | 'optimize';

export type ToolCategoryId = 'all' | 'organize' | 'edit' | 'forms';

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
  icon: React.ComponentType<{ className?: string }>;
}

export const TOOL_CATEGORIES: ToolCategoryDef[] = [
  { id: 'all', label: 'All (22)' },
  { id: 'organize', label: 'Organize & Pages' },
  { id: 'edit', label: 'Edit & Sign' },
  { id: 'forms', label: 'Forms & Presets' },
];

export const TOOLS: ToolDefinition[] = [
  // Organize & Pages (9)
  {
    id: 'merge',
    name: 'Merge PDFs',
    pillLabel: 'Merge',
    category: 'organize',
    categoryLabel: 'Organize & Pages',
    description: 'Combine multiple PDF documents in your exact chosen order.',
    multiFile: true,
    icon: Combine,
  },
  {
    id: 'autoTocMerge',
    name: 'Auto-TOC Merge',
    pillLabel: 'Auto-TOC Merge',
    category: 'organize',
    categoryLabel: 'Organize & Pages',
    description:
      'Merge multiple PDFs and prepend a generated Table of Contents page listing each title and starting page.',
    multiFile: true,
    icon: FileText,
  },
  {
    id: 'split',
    name: 'Split & Extract',
    pillLabel: 'Split',
    category: 'organize',
    categoryLabel: 'Organize & Pages',
    description: 'Extract exact page ranges such as "1-3, 5, 7-9" into a new PDF.',
    icon: Scissors,
  },
  {
    id: 'splitBySize',
    name: 'Split by Max Size',
    pillLabel: 'Split by Size',
    category: 'organize',
    categoryLabel: 'Organize & Pages',
    description:
      'Split large PDFs into sequential chunks strictly under a target byte limit (e.g. 200 KB or 2 MB for upload portals).',
    icon: HardDriveDownload,
  },
  {
    id: 'splitSpreads',
    name: 'Split Book Spreads',
    pillLabel: 'Split Spreads',
    category: 'organize',
    categoryLabel: 'Organize & Pages',
    description:
      'Slice wide dual-page book spreads vertically down the center into mobile-readable single pages.',
    icon: Columns2,
  },
  {
    id: 'interleave',
    name: 'Interleave Scanner Stacks',
    pillLabel: 'Interleave',
    category: 'organize',
    categoryLabel: 'Organize & Pages',
    description:
      'Alternate front-side and back-side PDF stacks into proper reading order (supports reversed back stacks).',
    multiFile: true,
    icon: Layers,
  },
  {
    id: 'rotate',
    name: 'Rotate Pages',
    pillLabel: 'Rotate',
    category: 'organize',
    categoryLabel: 'Organize & Pages',
    description: 'Rotate all or selected pages clockwise by 90°, 180°, or 270°.',
    icon: RotateCw,
  },
  {
    id: 'delete',
    name: 'Delete Pages',
    pillLabel: 'Delete',
    category: 'organize',
    categoryLabel: 'Organize & Pages',
    description: 'Select unwanted pages to remove cleanly from your PDF.',
    icon: Eraser,
  },
  {
    id: 'reorder',
    name: 'Reorder Pages',
    pillLabel: 'Reorder',
    category: 'organize',
    categoryLabel: 'Organize & Pages',
    description: 'Rearrange page sequence arbitrarily without re-encoding content.',
    icon: ArrowLeft,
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
    id: 'imagesToPdf',
    name: 'Images to PDF',
    pillLabel: 'Images → PDF',
    category: 'edit',
    categoryLabel: 'Edit & Sign',
    description: 'Convert PNG or JPEG images into a cleanly fitted multi-page A4 PDF.',
    icon: FileImage,
  },

  // Forms & Presets (7)
  {
    id: 'acroForm',
    name: 'AcroForm Inspector & Filler',
    pillLabel: 'AcroForm Fill',
    category: 'forms',
    categoryLabel: 'Forms & Presets',
    description:
      'Inspect interactive PDF text and checkbox fields, fill values locally, and optionally flatten permanently.',
    icon: FileSpreadsheet,
  },
  {
    id: 'resizePages',
    name: 'Resize Pages',
    pillLabel: 'Resize',
    category: 'forms',
    categoryLabel: 'Forms & Presets',
    description: 'Standardize all pages to A4, US Letter, US Legal, or A5 with centered scaling.',
    icon: Maximize2,
  },
  {
    id: 'cropPages',
    name: 'Crop Margins',
    pillLabel: 'Crop',
    category: 'forms',
    categoryLabel: 'Forms & Presets',
    description: 'Trim top, right, bottom, and left page margins cleanly in PDF points (72 pt = 1 in).',
    icon: Crop,
  },
  {
    id: 'nUpLayout',
    name: 'N-Up Slide Sheets',
    pillLabel: 'N-Up (2/4)',
    category: 'forms',
    categoryLabel: 'Forms & Presets',
    description: 'Tile 2 or 4 pages per A4 sheet for compact lecture slide and handout printing.',
    icon: Grid2x2,
  },
  {
    id: 'booklet',
    name: 'Booklet Imposition',
    pillLabel: 'Booklet',
    category: 'forms',
    categoryLabel: 'Forms & Presets',
    description:
      'Pad to a multiple of 4 and pair pages onto landscape A4 sheets ready for saddle-stitch folding.',
    icon: BookOpen,
  },
  {
    id: 'scrubMetadata',
    name: 'Scrub Metadata',
    pillLabel: 'Scrub Metadata',
    category: 'forms',
    categoryLabel: 'Forms & Presets',
    description:
      'Audit and completely strip hidden Title, Author, Creator, Keywords, and timestamps.',
    icon: ShieldAlert,
  },
  {
    id: 'optimize',
    name: 'Optimize PDF',
    pillLabel: 'Optimize',
    category: 'forms',
    categoryLabel: 'Forms & Presets',
    description:
      'Repack PDF structures with compressed object streams and report exact byte savings.',
    icon: Minimize2,
  },
];
