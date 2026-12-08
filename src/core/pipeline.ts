import {
  addPageNumbers,
  addWatermark,
  deletePages,
  inspectAndScrubMetadata,
  inspectPdf,
  mergePdfs,
  optimizePdf,
  reorderPages,
  rotatePdf,
  splitPdf,
  type PageNumberOptions,
  type WatermarkOptions,
} from './pdfEngine';
import { createPrivacyReceipt, type PrivacyReceipt } from './privacyProof';

export type PipelineStep =
  | { id: string; type: 'merge' }
  | { id: string; type: 'split'; pageRangeExpr: string }
  | { id: string; type: 'rotate'; degrees: 90 | 180 | 270; pageIndices?: number[] }
  | { id: string; type: 'deletePages'; pageIndices: number[] }
  | { id: string; type: 'reorderPages'; newOrder: number[] }
  | { id: string; type: 'watermark'; options: WatermarkOptions }
  | { id: string; type: 'pageNumbers'; options: PageNumberOptions }
  | { id: string; type: 'scrubMetadata' }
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
    description: 'Strip hidden author metadata, stamp page numbers, add a diagonal watermark, and optimize streams.',
    steps: [
      { id: 'scrub-1', type: 'scrubMetadata' },
      { id: 'num-1', type: 'pageNumbers', options: { position: 'bottom-center', format: 'page-of-total' } },
      { id: 'wm-1', type: 'watermark', options: { text: 'CONFIDENTIAL', opacity: 0.18, fontSize: 48, angle: 45 } },
      { id: 'opt-1', type: 'optimize' },
    ],
  },
  {
    id: 'resume-privacy-pack',
    name: 'Clean Resume Pack',
    description: 'Merge uploaded PDFs (if multiple), remove identifying metadata, and repack for email.',
    steps: [
      { id: 'merge-2', type: 'merge' },
      { id: 'scrub-2', type: 'scrubMetadata' },
      { id: 'opt-2', type: 'optimize' },
    ],
  },
  {
    id: 'executive-packet',
    name: 'Executive Review Packet',
    description: 'Merge inputs, add top-right numbering, mark as DRAFT, and optimize file size.',
    steps: [
      { id: 'merge-3', type: 'merge' },
      { id: 'num-3', type: 'pageNumbers', options: { position: 'top-right', format: 'page-of-total' } },
      { id: 'wm-3', type: 'watermark', options: { text: 'INTERNAL DRAFT', opacity: 0.16, fontSize: 44, angle: 40 } },
      { id: 'scrub-3', type: 'scrubMetadata' },
      { id: 'opt-3', type: 'optimize' },
    ],
  },
];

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
    case 'watermark':
      return `Watermark "${step.options.text}"`;
    case 'pageNumbers':
      return `Page Numbers (${step.options.position ?? 'bottom-center'})`;
    case 'scrubMetadata':
      return 'Scrub Metadata';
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
      case 'scrubMetadata': {
        const res = await inspectAndScrubMetadata(current);
        current = res.bytes;
        summary =
          res.strippedFields.length > 0
            ? `Stripped ${res.strippedFields.length} metadata field(s)`
            : 'Verified clean metadata';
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
