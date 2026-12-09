import {
  addBatesNumbering,
  addHeadersAndFooters,
  addPageNumbers,
  addWatermark,
  deletePages,
  inspectAndScrubMetadata,
  inspectPdf,
  mergePdfs,
  optimizePdf,
  reorderPages,
  resizePages,
  rotatePdf,
  splitPdf,
  type BatesNumberingOptions,
  type HeadersFootersOptions,
  type PageNumberOptions,
  type PageSizePreset,
  type WatermarkOptions,
} from './pdfEngine';
import { sanitizePdfDeep } from './forensicsV3';
import { deduplicatePdfXObjects } from './optimizerV3';
import { createPrivacyReceipt, type PrivacyReceipt } from './privacyProof';

export type PipelineStep =
  | { id: string; type: 'merge' }
  | { id: string; type: 'split'; pageRangeExpr: string }
  | { id: string; type: 'rotate'; degrees: 90 | 180 | 270; pageIndices?: number[] }
  | { id: string; type: 'deletePages'; pageIndices: number[] }
  | { id: string; type: 'reorderPages'; newOrder: number[] }
  | { id: string; type: 'resize'; preset: PageSizePreset }
  | { id: string; type: 'watermark'; options: WatermarkOptions }
  | { id: string; type: 'pageNumbers'; options: PageNumberOptions }
  | { id: string; type: 'headersFooters'; options: HeadersFootersOptions }
  | { id: string; type: 'bates'; options: BatesNumberingOptions }
  | { id: string; type: 'scrubMetadata' }
  | { id: string; type: 'deepScrub' }
  | { id: string; type: 'dedupImages' }
  | { id: string; type: 'optimize' };

export interface PipelineStepLog {
  id: string;
  type: PipelineStep['type'];
  label: string;
  durationMs: number;
  bytesAfter: number;
  summary: string;
}

export interface PipelineResult {
  bytes: Uint8Array;
  stepLogs: PipelineStepLog[];
  receipt: PrivacyReceipt;
}

export interface PipelineRecipe {
  id: string;
  name: string;
  description: string;
  requiresMultipleFiles?: boolean;
  steps: PipelineStep[];
}

export const PIPELINE_RECIPES: PipelineRecipe[] = [
  {
    id: 'share-ready-contract',
    name: 'Share-Ready Contract',
    description: 'Deep-scrub threats & XMP metadata, stamp page numbers, add a diagonal watermark, and optimize streams.',
    steps: [
      { id: 'deep-1', type: 'deepScrub' },
      { id: 'num-1', type: 'pageNumbers', options: { position: 'bottom-center', format: 'page-of-total' } },
      { id: 'wm-1', type: 'watermark', options: { text: 'CONFIDENTIAL', opacity: 0.18, fontSize: 48, angle: 45 } },
      { id: 'opt-1', type: 'optimize' },
    ],
  },
  {
    id: 'portal-submission-pack',
    name: 'Portal Submission Pack',
    description: 'Merge inputs, standardize pages to A4, deduplicate images, deep-scrub XMP/Info metadata, and repack.',
    steps: [
      { id: 'merge-2', type: 'merge' },
      { id: 'resize-2', type: 'resize', preset: 'A4' },
      { id: 'dedup-2', type: 'dedupImages' },
      { id: 'deep-2', type: 'deepScrub' },
      { id: 'opt-2', type: 'optimize' },
    ],
  },
  {
    id: 'legal-audit-packet',
    name: 'Legal Bates Audit Pack',
    description: 'Merge exhibits, stamp sequential Bates IDs, deep-scrub hidden history, and optimize cleanly.',
    steps: [
      { id: 'merge-3', type: 'merge' },
      { id: 'bates-3', type: 'bates', options: { prefix: 'EXHIBIT-', startNumber: 1, digits: 6, position: 'bottom-right' } },
      { id: 'deep-3', type: 'deepScrub' },
      { id: 'opt-3', type: 'optimize' },
    ],
  },
];

export interface PortablePipelineJson {
  schema: 'pocketpdf-recipe/v3';
  name: string;
  steps: PipelineStep[];
}

export function exportPipelineRecipeJson(name: string, steps: PipelineStep[]): string {
  const payload: PortablePipelineJson = {
    schema: 'pocketpdf-recipe/v3',
    name: name.trim() || 'Custom PocketPDF Recipe',
    steps,
  };
  return JSON.stringify(payload, null, 2);
}

const VALID_STEP_TYPES = new Set<PipelineStep['type']>([
  'merge',
  'split',
  'rotate',
  'deletePages',
  'reorderPages',
  'resize',
  'watermark',
  'pageNumbers',
  'headersFooters',
  'bates',
  'scrubMetadata',
  'deepScrub',
  'dedupImages',
  'optimize',
]);

export function parsePipelineRecipeJson(raw: string): { name: string; steps: PipelineStep[] } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('Invalid JSON recipe file.');
  }
  if (!parsed || typeof parsed !== 'object' || !Array.isArray((parsed as { steps?: unknown }).steps)) {
    throw new Error('Recipe JSON must include a "steps" array.');
  }
  const obj = parsed as { name?: unknown; steps: Array<Record<string, unknown>> };
  const steps: PipelineStep[] = [];
  for (let i = 0; i < obj.steps.length; i += 1) {
    const s = obj.steps[i];
    const type = String(s?.type ?? '') as PipelineStep['type'];
    if (!VALID_STEP_TYPES.has(type)) {
      throw new Error(`Unsupported step type "${type}" at index ${i}.`);
    }
    const id = typeof s.id === 'string' && s.id.trim() ? s.id : `${type}-imp-${i + 1}`;
    steps.push({ ...(s as unknown as PipelineStep), id });
  }
  if (steps.length === 0) {
    throw new Error('Recipe JSON contains zero steps.');
  }
  return {
    name: typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : 'Imported Recipe',
    steps,
  };
}

function nowMs(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

export function getStepLabel(step: PipelineStep): string {
  switch (step.type) {
    case 'merge':
      return 'Merge PDFs';
    case 'split':
      return `Split (${step.pageRangeExpr})`;
    case 'rotate':
      return `Rotate ${step.degrees}°`;
    case 'deletePages':
      return `Delete Pages (${step.pageIndices.map((i) => i + 1).join(', ')})`;
    case 'reorderPages':
      return `Reorder (${step.newOrder.map((i) => i + 1).join(', ')})`;
    case 'resize':
      return `Resize to ${step.preset}`;
    case 'watermark':
      return `Watermark "${step.options.text}"`;
    case 'pageNumbers':
      return `Page Numbers (${step.options.position ?? 'bottom-center'})`;
    case 'headersFooters':
      return 'Headers & Footers';
    case 'bates':
      return `Bates IDs (${step.options.prefix ?? 'DOC-'})`;
    case 'scrubMetadata':
      return 'Scrub Metadata';
    case 'deepScrub':
      return 'Deep Scrub (Threats & XMP)';
    case 'dedupImages':
      return 'Deduplicate Images (SHA-256)';
    case 'optimize':
      return 'Optimize Streams';
  }
}

/**
 * Executes a sequence of PDF operations atomically in memory and produces
 * per-step diagnostics plus a cryptographic Zero-Upload Privacy Receipt.
 */
export async function runPipeline(
  inputs: Uint8Array[],
  steps: PipelineStep[],
  recipeName = 'Batch Pipeline'
): Promise<PipelineResult> {
  if (!inputs || inputs.length === 0) {
    throw new Error('Provide at least one PDF file to run the pipeline.');
  }
  if (!steps || steps.length === 0) {
    throw new Error('Add at least one step to the pipeline.');
  }

  const totalStart = nowMs();
  let inputPageCount = 0;
  for (const buf of inputs) {
    const info = await inspectPdf(buf);
    inputPageCount += info.pageCount;
  }

  let current: Uint8Array = inputs[0];
  let mergedAlready = inputs.length === 1;
  const stepLogs: PipelineStepLog[] = [];

  for (const step of steps) {
    const stepStart = nowMs();
    let summary = '';

    switch (step.type) {
      case 'merge': {
        if (inputs.length > 1 && !mergedAlready) {
          current = await mergePdfs(inputs);
          mergedAlready = true;
          summary = `Merged ${inputs.length} PDF files`;
        } else {
          summary = 'Single input — pass-through';
        }
        break;
      }
      case 'split': {
        current = await splitPdf(current, step.pageRangeExpr);
        summary = `Extracted pages ${step.pageRangeExpr}`;
        break;
      }
      case 'rotate': {
        current = await rotatePdf(current, step.degrees, step.pageIndices);
        summary = `Rotated ${step.pageIndices?.length ? `${step.pageIndices.length} page(s)` : 'all pages'} by ${step.degrees}°`;
        break;
      }
      case 'deletePages': {
        current = await deletePages(current, step.pageIndices);
        summary = `Removed ${step.pageIndices.length} page(s)`;
        break;
      }
      case 'reorderPages': {
        current = await reorderPages(current, step.newOrder);
        summary = `Reordered ${step.newOrder.length} page(s)`;
        break;
      }
      case 'resize': {
        current = await resizePages(current, step.preset);
        summary = `Standardized pages to ${step.preset}`;
        break;
      }
      case 'watermark': {
        current = await addWatermark(current, step.options);
        summary = `Stamped "${step.options.text}"`;
        break;
      }
      case 'pageNumbers': {
        current = await addPageNumbers(current, step.options);
        summary = `Numbered pages (${step.options.position ?? 'bottom-center'})`;
        break;
      }
      case 'headersFooters': {
        current = await addHeadersAndFooters(current, step.options);
        summary = 'Stamped headers and footers';
        break;
      }
      case 'bates': {
        current = await addBatesNumbering(current, step.options);
        summary = `Stamped Bates IDs (${step.options.prefix ?? 'DOC-'})`;
        break;
      }
      case 'scrubMetadata': {
        const res = await inspectAndScrubMetadata(current);
        current = res.bytes;
        summary =
          res.strippedFields.length > 0
            ? `Stripped ${res.strippedFields.length} metadata field(s)`
            : 'Verified clean metadata';
        break;
      }
      case 'deepScrub': {
        const res = await sanitizePdfDeep(current);
        current = res.bytes;
        summary = `Deep-scrubbed (${res.removedThreats.length} threat(s), ${res.removedXmpStreams} XMP stream(s) neutralized)`;
        break;
      }
      case 'dedupImages': {
        const res = await deduplicatePdfXObjects(current);
        current = res.bytes;
        summary =
          res.duplicatesRemoved > 0
            ? `Collapsed ${res.duplicatesRemoved} duplicate image(s)`
            : 'No duplicate images found';
        break;
      }
      case 'optimize': {
        const res = await optimizePdf(current);
        current = res.bytes;
        summary = `Repacked (${res.savingsPercent >= 0 ? `-${res.savingsPercent}%` : `+${Math.abs(res.savingsPercent)}%`})`;
        break;
      }
    }

    const durationMs = Number((nowMs() - stepStart).toFixed(2));
    stepLogs.push({
      id: step.id,
      type: step.type,
      label: getStepLabel(step),
      durationMs,
      bytesAfter: current.byteLength,
      summary,
    });
  }

  const outputInfo = await inspectPdf(current);
  const totalDurationMs = nowMs() - totalStart;

  const receipt = await createPrivacyReceipt({
    operation: `${recipeName} (${steps.length} steps)`,
    inputBuffers: inputs,
    outputBuffer: current,
    durationMs: totalDurationMs,
    inputPageCount,
    outputPageCount: outputInfo.pageCount,
  });

  return {
    bytes: current,
    stepLogs,
    receipt,
  };
}
