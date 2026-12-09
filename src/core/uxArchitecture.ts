import {
  FEATURE_CATEGORIES,
  FEATURE_REGISTRY,
  isFeatureRunnable,
  type FeatureCategoryId,
  type FeatureRegistryItem,
} from './featureRegistry';
import type { PipelineStep } from './pipeline';
import type { SessionReceiptEntry } from '../types/session';

export type DomainSuperGroupId =
  | 'essentials-pages'
  | 'editing-forms-sign'
  | 'convert-compress-scan'
  | 'security-privacy'
  | 'compare-intelligence'
  | 'print-layout-qr'
  | 'business-legal-study'
  | 'automation-dev';

export interface DomainSuperGroup {
  id: DomainSuperGroupId;
  name: string;
  shortName: string;
  description: string;
  iconKey: string;
  categoryIds: FeatureCategoryId[];
}

/**
 * Level-2 Domain Super-Groups organizing all 35 FeatureCategoryIds into 8 clean,
 * scannable top-level groups so the navigation stays effortless at 1,000+ tools.
 */
export const DOMAIN_SUPER_GROUPS: DomainSuperGroup[] = [
  {
    id: 'essentials-pages',
    name: 'Essentials & Pages',
    shortName: 'Essentials',
    description: 'Merge, split, rotate, reorder, organize, and read PDFs.',
    iconKey: 'Combine',
    categoryIds: ['pdf-essentials', 'page-management', 'document-organization', 'pdf-viewer'],
  },
  {
    id: 'editing-forms-sign',
    name: 'Edit, Forms & Sign',
    shortName: 'Edit & Sign',
    description: 'Watermarks, headers, interactive AcroForms, signatures, and review.',
    iconKey: 'PenTool',
    categoryIds: ['advanced-editing', 'pdf-forms', 'digital-signatures', 'annotation-review'],
  },
  {
    id: 'convert-compress-scan',
    name: 'Convert, Compress & Scan',
    shortName: 'Convert & Shrink',
    description: 'Shrink for portals, convert images or Markdown, and scan camera docs.',
    iconKey: 'Gauge',
    categoryIds: [
      'pdf-conversion',
      'pdf-compression',
      'document-scanning',
      'image-processing',
      'ocr-text',
    ],
  },
  {
    id: 'security-privacy',
    name: 'Security, Privacy & Forensics',
    shortName: 'Security',
    description: 'AES-256 encryption, metadata scrubbing, threat sanitization, and audits.',
    iconKey: 'ShieldAlert',
    categoryIds: ['pdf-security', 'password-encryption', 'metadata-forensics'],
  },
  {
    id: 'compare-intelligence',
    name: 'Compare & Data Intelligence',
    shortName: 'Compare & Data',
    description: 'Visual & text diffs, tables to CSV, regex redaction, and Unicode scripts.',
    iconKey: 'FileDiff',
    categoryIds: [
      'document-comparison',
      'table-data',
      'document-intelligence',
      'offline-ai',
      'language-translation',
    ],
  },
  {
    id: 'print-layout-qr',
    name: 'Print, Layout & Archival',
    shortName: 'Print & QR',
    description: 'Booklets, posters, QR verification badges, and PDF/A archival bundles.',
    iconKey: 'Grid3x3',
    categoryIds: ['printing-layout', 'barcode-qr', 'archival-pdfa'],
  },
  {
    id: 'business-legal-study',
    name: 'Business, Legal & Study',
    shortName: 'Work & Study',
    description: 'Bates numbering, ATS resumes, study stationery, accessibility, and utilities.',
    iconKey: 'Briefcase',
    categoryIds: [
      'business-office',
      'legal-tools',
      'academic-research',
      'accessibility',
      'productivity-utilities',
    ],
  },
  {
    id: 'automation-dev',
    name: 'Batch, Automation & Dev',
    shortName: 'Batch & Dev',
    description: 'Multi-step pipelines, ZIP batches, preflight validation, repair, and labs.',
    iconKey: 'Layers',
    categoryIds: [
      'batch-processing',
      'automation-workflows',
      'developer-tools',
      'pdf-validation',
      'pdf-repair',
      'experimental-tools',
    ],
  },
];

const CATEGORY_TO_GROUP_MAP = new Map<FeatureCategoryId, DomainSuperGroup>();
for (const group of DOMAIN_SUPER_GROUPS) {
  for (const catId of group.categoryIds) {
    CATEGORY_TO_GROUP_MAP.set(catId, group);
  }
}

export function getDomainGroupForCategory(
  categoryId: FeatureCategoryId
): DomainSuperGroup | undefined {
  return CATEGORY_TO_GROUP_MAP.get(categoryId);
}

export function getDomainGroupCount(
  group: DomainSuperGroup,
  categoryCounts: Record<FeatureCategoryId, number>
): number {
  return group.categoryIds.reduce((sum, id) => sum + (categoryCounts[id] ?? 0), 0);
}

export interface PopularUserTask {
  id: string;
  intentTitle: string;
  subtitle: string;
  featureId: string;
  iconKey: string;
  audience: 'everyone' | 'privacy' | 'pro' | 'student';
}

/**
 * Plain-English user intents mapped strictly to real, runnable features in FEATURE_REGISTRY.
 */
export const POPULAR_USER_TASKS: PopularUserTask[] = [
  {
    id: 'task-shrink',
    intentTitle: 'Make PDF smaller',
    subtitle: 'Hit portal limits (200 KB / 2 MB) locally',
    featureId: 'targetCompress',
    iconKey: 'Gauge',
    audience: 'everyone',
  },
  {
    id: 'task-combine',
    intentTitle: 'Combine multiple PDFs',
    subtitle: 'Join files in your exact page order',
    featureId: 'merge',
    iconKey: 'Combine',
    audience: 'everyone',
  },
  {
    id: 'task-extract',
    intentTitle: 'Extract specific pages',
    subtitle: 'Pull ranges like 1-3, 5 into a clean PDF',
    featureId: 'split',
    iconKey: 'Scissors',
    audience: 'everyone',
  },
  {
    id: 'task-images',
    intentTitle: 'Convert images into PDF',
    subtitle: 'Turn PNG or JPG photos into an A4 PDF',
    featureId: 'imagesToPdf',
    iconKey: 'FileImage',
    audience: 'everyone',
  },
  {
    id: 'task-protect',
    intentTitle: 'Protect a PDF with password',
    subtitle: 'ISO AES-256 encryption & permission lock',
    featureId: 'pdfSecurity',
    iconKey: 'Lock',
    audience: 'privacy',
  },
  {
    id: 'task-redact',
    intentTitle: 'Remove confidential info',
    subtitle: 'True visual PII redaction & metadata scrub',
    featureId: 'piiRedactor',
    iconKey: 'ShieldAlert',
    audience: 'privacy',
  },
  {
    id: 'task-read',
    intentTitle: 'Read & search inside a PDF',
    subtitle: 'Fast offline viewer with zoom & text find',
    featureId: 'workspace-reader',
    iconKey: 'BookOpen',
    audience: 'student',
  },
  {
    id: 'task-compare',
    intentTitle: 'Compare two documents',
    subtitle: 'Spot visual or clause changes side-by-side',
    featureId: 'visualDiff',
    iconKey: 'FileDiff',
    audience: 'pro',
  },
  {
    id: 'task-numbers',
    intentTitle: 'Add page numbers',
    subtitle: 'Clean footers with Page X of Y formatting',
    featureId: 'pageNumbers',
    iconKey: 'Hash',
    audience: 'student',
  },
  {
    id: 'task-scan',
    intentTitle: 'Scan document photos',
    subtitle: 'Capture, crop & straighten camera pages',
    featureId: 'cameraDocScanner',
    iconKey: 'Camera',
    audience: 'everyone',
  },
];

export const SEARCH_SUGGESTION_QUERIES: string[] = [
  'Make PDF smaller',
  'Combine PDFs',
  'Remove hidden metadata',
  'Protect with password',
  'Compare two contracts',
  'Convert photo to PDF',
  'Add page numbers',
  'Extract table to CSV',
];

/**
 * Deterministic related-tool resolver for Individual Workspaces & Feature Detail modals.
 * Scores candidates by same category, same super-group, and overlapping tags/keywords.
 */
export function getRelatedFeatures(
  featureId: string,
  limit = 4,
  registry: FeatureRegistryItem[] = FEATURE_REGISTRY
): FeatureRegistryItem[] {
  const source = registry.find((item) => item.id === featureId);
  if (!source) return [];

  const sourceGroup = getDomainGroupForCategory(source.categoryId)?.id;
  const sourceTokens = new Set([
    ...source.tags.map((t) => t.toLowerCase()),
    ...source.keywords.map((k) => k.toLowerCase()),
  ]);

  const scored: Array<{ item: FeatureRegistryItem; score: number }> = [];

  for (const candidate of registry) {
    if (candidate.id === source.id) continue;
    if (!isFeatureRunnable(candidate)) continue;

    let score = 0;
    if (candidate.categoryId === source.categoryId) score += 60;
    else if (sourceGroup && getDomainGroupForCategory(candidate.categoryId)?.id === sourceGroup) {
      score += 24;
    }

    let overlap = 0;
    for (const kw of candidate.keywords) {
      if (sourceTokens.has(kw.toLowerCase())) overlap += 1;
    }
    for (const tag of candidate.tags) {
      if (tag !== 'local' && sourceTokens.has(tag.toLowerCase())) overlap += 1;
    }
    score += Math.min(overlap, 5) * 8;
    score += Math.round(candidate.popularRank / 12);

    if (score > 10) {
      scored.push({ item: candidate, score });
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.item.popularRank - a.item.popularRank;
  });

  return scored.slice(0, limit).map((entry) => entry.item);
}

export type ReceiptDateFilter = 'all' | 'last-hour' | 'today';

export interface ReceiptFilterOptions {
  query?: string;
  operation?: string;
  dateFilter?: ReceiptDateFilter;
  nowMs?: number;
}

export function getReceiptOperationOptions(receipts: SessionReceiptEntry[]): string[] {
  const ops = new Set<string>();
  for (const entry of receipts) {
    if (entry.receipt.operation) {
      ops.add(entry.receipt.operation);
    }
  }
  return Array.from(ops).sort((a, b) => a.localeCompare(b));
}

export function filterSessionReceipts(
  receipts: SessionReceiptEntry[],
  options: ReceiptFilterOptions = {}
): SessionReceiptEntry[] {
  const q = (options.query ?? '').trim().toLowerCase();
  const op = (options.operation ?? 'all').trim();
  const dateFilter = options.dateFilter ?? 'all';
  const nowMs = options.nowMs ?? Date.now();

  return receipts.filter((entry) => {
    if (op && op !== 'all' && entry.receipt.operation !== op) {
      return false;
    }

    if (dateFilter !== 'all') {
      const ts = Date.parse(entry.receipt.executedAt);
      if (Number.isFinite(ts)) {
        const ageMs = nowMs - ts;
        if (dateFilter === 'last-hour' && ageMs > 60 * 60 * 1000) return false;
        if (dateFilter === 'today' && ageMs > 24 * 60 * 60 * 1000) return false;
      }
    }

    if (!q) return true;
    const haystack = [
      entry.filename,
      entry.receipt.operation,
      entry.receipt.inputSha256,
      entry.receipt.outputSha256,
      ...(entry.extraNotes ?? []),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function serializeReceiptAuditJson(entry: SessionReceiptEntry): string {
  return JSON.stringify(
    {
      schema: 'pocketpdf-integrity-receipt/v1',
      filename: entry.filename,
      operation: entry.receipt.operation,
      executedAt: entry.receipt.executedAt,
      durationMs: entry.receipt.durationMs,
      inputBytes: entry.receipt.inputBytes,
      outputBytes: entry.receipt.outputBytes,
      sizeDeltaBytes: entry.receipt.sizeDeltaBytes,
      sizeDeltaPercent: entry.receipt.sizeDeltaPercent,
      inputPageCount: entry.receipt.inputPageCount ?? null,
      outputPageCount: entry.receipt.outputPageCount ?? null,
      integrityDigests: {
        algorithm: 'SHA-256',
        inputSha256: entry.receipt.inputSha256,
        outputSha256: entry.receipt.outputSha256,
        scopeNote:
          'SHA-256 digests verify exact input/output byte integrity locally via Web Crypto. Processing runs client-side in your browser without PocketPDF upload APIs.',
      },
      notes: entry.extraNotes ?? [],
    },
    null,
    2
  );
}

export interface PipelineValidationIssue {
  level: 'error' | 'warning';
  stepIndex?: number;
  message: string;
}

export interface PipelineValidationResult {
  valid: boolean;
  issues: PipelineValidationIssue[];
}

export function validatePipelinePlan(
  steps: PipelineStep[],
  loadedFileCount: number
): PipelineValidationResult {
  const issues: PipelineValidationIssue[] = [];

  if (loadedFileCount === 0) {
    issues.push({
      level: 'error',
      message: 'Load at least one PDF document (or tap Load Demo PDF) before running.',
    });
  }

  if (steps.length === 0) {
    issues.push({
      level: 'error',
      message: 'Add at least one processing step to the pipeline.',
    });
  }

  steps.forEach((step, idx) => {
    if (step.type === 'merge' && loadedFileCount < 2 && loadedFileCount > 0) {
      issues.push({
        level: 'warning',
        stepIndex: idx,
        message: `Step ${idx + 1} (Merge): Only 1 PDF is loaded; it will pass through unchanged.`,
      });
    }
    if (step.type === 'split' && !step.pageRangeExpr.trim()) {
      issues.push({
        level: 'error',
        stepIndex: idx,
        message: `Step ${idx + 1} (Split Range): Enter a valid page range such as "1-2" or "1, 3".`,
      });
    }
    if (step.type === 'watermark' && !step.options.text.trim()) {
      issues.push({
        level: 'error',
        stepIndex: idx,
        message: `Step ${idx + 1} (Watermark): Watermark text cannot be empty.`,
      });
    }
    if (step.type === 'bates' && !(step.options.prefix ?? '').trim()) {
      issues.push({
        level: 'warning',
        stepIndex: idx,
        message: `Step ${idx + 1} (Bates IDs): Prefix is empty; pages will be stamped with numbers only.`,
      });
    }
  });

  const hasErrors = issues.some((i) => i.level === 'error');
  return { valid: !hasErrors, issues };
}

/**
 * Inspects real browser PerformanceResourceTiming entries (if available) to report
 * honestly whether any cross-origin resource requests occurred during this page session.
 */
export function inspectClientNetworkSession(): {
  externalRequestCount: number;
  sameOriginRequestCount: number;
  supported: boolean;
} {
  if (
    typeof window === 'undefined' ||
    typeof performance === 'undefined' ||
    typeof performance.getEntriesByType !== 'function'
  ) {
    return { externalRequestCount: 0, sameOriginRequestCount: 0, supported: false };
  }

  const origin = window.location.origin;
  const entries = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
  let externalRequestCount = 0;
  let sameOriginRequestCount = 0;

  for (const entry of entries) {
    try {
      const url = new URL(entry.name, origin);
      if (url.origin === origin) {
        sameOriginRequestCount += 1;
      } else if (url.protocol === 'http:' || url.protocol === 'https:') {
        externalRequestCount += 1;
      }
    } catch {
      // Ignore non-URL performance entries
    }
  }

  return { externalRequestCount, sameOriginRequestCount, supported: true };
}

export function getAllGroupedCategoryCount(): number {
  return FEATURE_CATEGORIES.length;
}
