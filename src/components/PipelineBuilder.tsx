import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Layers,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  getStepLabel,
  PIPELINE_RECIPES,
  runPipeline,
  type PipelineRecipe,
  type PipelineResult,
  type PipelineStep,
} from '../core/pipeline';
import { formatBytes } from '../core/privacyProof';
import type { LoadedPdfFile, SessionReceiptEntry, ToastTone } from '../types/session';
import { triggerPdfDownload } from '../utils/download';
import { ActiveFileDeck } from './ActiveFileDeck';
import { HeroDropzone } from './HeroDropzone';
import { PrivacyReceiptPanel } from './PrivacyReceiptPanel';
import { ActionButton } from './ui/ActionButton';
import { GlassCard } from './ui/GlassCard';
import { StatusBadge } from './ui/StatusBadge';

interface PipelineBuilderProps {
  files: LoadedPdfFile[];
  loadingDemo: boolean;
  onAddFiles: (files: FileList) => void;
  onLoadDemo: (addSecond?: boolean) => void;
  onRemoveFile: (id: string) => void;
  onMoveFile: (index: number, direction: -1 | 1) => void;
  onRequestClearSession: () => void;
  onChainOutput: (bytes: Uint8Array, name: string) => Promise<void>;
  onRecordReceipt: (entry: SessionReceiptEntry) => void;
  onNotify: (tone: ToastTone, title: string, detail?: string) => void;
}

const ADDABLE_STEPS: Array<{ type: PipelineStep['type']; label: string }> = [
  { type: 'merge', label: 'Merge' },
  { type: 'split', label: 'Split Range' },
  { type: 'rotate', label: 'Rotate' },
  { type: 'scrubMetadata', label: 'Scrub Metadata' },
  { type: 'pageNumbers', label: 'Page Numbers' },
  { type: 'watermark', label: 'Watermark' },
  { type: 'optimize', label: 'Optimize' },
];

function createDefaultStep(type: PipelineStep['type']): PipelineStep {
  const id = `${type}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  switch (type) {
    case 'merge':
      return { id, type: 'merge' };
    case 'split':
      return { id, type: 'split', pageRangeExpr: '1-2' };
    case 'rotate':
      return { id, type: 'rotate', degrees: 90 };
    case 'deletePages':
      return { id, type: 'deletePages', pageIndices: [0] };
    case 'reorderPages':
      return { id, type: 'reorderPages', newOrder: [0] };
    case 'watermark':
      return {
        id,
        type: 'watermark',
        options: { text: 'CONFIDENTIAL', opacity: 0.2, fontSize: 46, angle: 45 },
      };
    case 'pageNumbers':
      return {
        id,
        type: 'pageNumbers',
        options: { position: 'bottom-center', format: 'page-of-total' },
      };
    case 'scrubMetadata':
      return { id, type: 'scrubMetadata' };
    case 'optimize':
      return { id, type: 'optimize' };
  }
}

export const PipelineBuilder: React.FC<PipelineBuilderProps> = ({
  files,
  loadingDemo,
  onAddFiles,
  onLoadDemo,
  onRemoveFile,
  onMoveFile,
  onRequestClearSession,
  onChainOutput,
  onRecordReceipt,
  onNotify,
}) => {
  const [selectedRecipeName, setSelectedRecipeName] = useState(PIPELINE_RECIPES[0].name);
  const [steps, setSteps] = useState<PipelineStep[]>(() =>
    PIPELINE_RECIPES[0].steps.map((s) => ({ ...s }))
  );
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PipelineResult | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (result && resultRef.current) {
      resultRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [result]);

  const applyRecipe = (recipe: PipelineRecipe) => {
    setSelectedRecipeName(recipe.name);
    setSteps(recipe.steps.map((s) => ({ ...s })));
    setResult(null);
    setError(null);
  };

  const addStep = (type: PipelineStep['type']) => {
    setSelectedRecipeName('Custom Pipeline');
    setSteps((prev) => [...prev, createDefaultStep(type)]);
    setResult(null);
  };

  const removeStep = (id: string) => {
    setSelectedRecipeName('Custom Pipeline');
    setSteps((prev) => prev.filter((s) => s.id !== id));
    setResult(null);
  };

  const moveStep = (index: number, dir: -1 | 1) => {
    setSteps((prev) => {
      const target = index + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const updateStep = (id: string, updater: (step: PipelineStep) => PipelineStep) => {
    setSteps((prev) => prev.map((s) => (s.id === id ? updater(s) : s)));
  };

  const handleRunPipeline = async () => {
    setError(null);
    setResult(null);
    if (files.length === 0) {
      const msg = 'Load at least one PDF document (or tap Load Demo PDF) to run the pipeline.';
      setError(msg);
      onNotify('error', 'No PDF Loaded', msg);
      return;
    }
    if (steps.length === 0) {
      const msg = 'Add at least one step to execute the pipeline.';
      setError(msg);
      onNotify('error', 'Empty Pipeline', msg);
      return;
    }

    setRunning(true);
    try {
      const res = await runPipeline(
        files.map((f) => f.bytes),
        steps,
        selectedRecipeName
      );
      setResult(res);
      const outName = 'pocketpdf-pipeline-output.pdf';
      onRecordReceipt({
        id: `pipeline-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        filename: outName,
        bytes: res.bytes,
        receipt: res.receipt,
        extraNotes: res.stepLogs.map(
          (l, idx) => `${idx + 1}. ${l.label} — ${l.summary} (${l.durationMs.toFixed(1)} ms)`
        ),
      });
      onNotify(
        'success',
        'Batch Pipeline Complete',
        `${res.stepLogs.length} steps finished in ${res.receipt.durationMs.toFixed(1)} ms.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Pipeline execution failed.';
      setError(msg);
      onNotify('error', 'Pipeline Error', msg);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6 min-w-0">
      <div className="space-y-2">
        <StatusBadge tone="violet" icon={<Layers className="w-3.5 h-3.5" />}>
          Atomic Multi-Step Execution
        </StatusBadge>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-50">
          Batch Pipeline Studio
        </h1>
        <p className="text-sm sm:text-base text-slate-400 max-w-2xl">
          Chain multiple PDF tools into one deterministic offline pass and receive a single
          cryptographic SHA-256 privacy receipt.
        </p>
      </div>

      {/* Preset Recipe Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {PIPELINE_RECIPES.map((recipe) => {
          const isSelected = selectedRecipeName === recipe.name;
          return (
            <button
              key={recipe.id}
              type="button"
              onClick={() => applyRecipe(recipe)}
              className={`w-full min-w-0 overflow-hidden text-left rounded-2xl border p-4 sm:p-5 transition-colors flex flex-col justify-between gap-3 ${
                isSelected
                  ? 'glass-card-elevated border-[#00E5FF]/55'
                  : 'glass-card border-slate-800/80 hover:border-slate-700'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-slate-100 truncate">{recipe.name}</h2>
                  <span className="text-xs font-mono tabular-nums text-[#00E5FF] shrink-0">
                    {recipe.steps.length} steps
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">
                  {recipe.description}
                </p>
              </div>
              <p className="text-xs text-slate-300 font-mono truncate">
                {recipe.steps.map((s) => s.type).join(' → ')}
              </p>
            </button>
          );
        })}
      </div>

      {/* File Deck or Dropzone */}
      {files.length === 0 ? (
        <HeroDropzone
          loadingDemo={loadingDemo}
          onAddFiles={onAddFiles}
          onLoadDemo={() => onLoadDemo(false)}
        />
      ) : (
        <ActiveFileDeck
          files={files}
          multiFile={true}
          loadingDemo={loadingDemo}
          onAddFiles={onAddFiles}
          onLoadDemo={onLoadDemo}
          onRemoveFile={onRemoveFile}
          onMoveFile={onMoveFile}
          onRequestClearSession={onRequestClearSession}
        />
      )}

      {/* Pipeline Step Chain */}
      <GlassCard role="region" aria-label="Pipeline Steps" className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              Active Chain: {selectedRecipeName}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Each step pipes output bytes directly to the next step in local RAM.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {ADDABLE_STEPS.map((item) => (
              <button
                key={item.type}
                type="button"
                onClick={() => addStep(item.type)}
                className="inline-flex items-center gap-1 min-h-[40px] px-3 rounded-xl border border-slate-700 bg-[#050816]/90 text-xs font-medium text-slate-200 hover:border-[#00E5FF]/60 hover:text-[#00E5FF] transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 text-[#00E5FF]" aria-hidden="true" />
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {steps.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-700 p-6 text-center text-sm text-slate-400">
            No steps queued. Select a preset recipe above or add steps to build a custom chain.
          </div>
        ) : (
          <ol className="space-y-2.5">
            {steps.map((step, index) => (
              <li
                key={step.id}
                className="rounded-xl border border-slate-800 bg-[#050816]/85 p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3"
              >
                <div className="flex items-start md:items-center gap-3 min-w-0 flex-1">
                  <span className="font-mono text-xs text-[#00E5FF] tabular-nums pt-0.5 md:pt-0 shrink-0">
                    {String(index + 1).padStart(2, '0')}.
                  </span>

                  <div className="min-w-0 flex-1 space-y-2">
                    <p className="text-sm font-medium text-slate-100">{getStepLabel(step)}</p>

                    {step.type === 'watermark' && (
                      <div>
                        <label className="sr-only" htmlFor={`step-wm-${step.id}`}>
                          Watermark text
                        </label>
                        <input
                          id={`step-wm-${step.id}`}
                          type="text"
                          value={step.options.text}
                          onChange={(e) =>
                            updateStep(step.id, (s) =>
                              s.type === 'watermark'
                                ? { ...s, options: { ...s.options, text: e.target.value } }
                                : s
                            )
                          }
                          className="min-h-[40px] w-full sm:w-60 rounded-lg border border-slate-700 bg-[#0b1229] px-3 text-xs text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                        />
                      </div>
                    )}

                    {step.type === 'split' && (
                      <input
                        type="text"
                        aria-label="Split page range"
                        value={step.pageRangeExpr}
                        onChange={(e) =>
                          updateStep(step.id, (s) =>
                            s.type === 'split' ? { ...s, pageRangeExpr: e.target.value } : s
                          )
                        }
                        className="min-h-[40px] w-44 rounded-lg border border-slate-700 bg-[#0b1229] px-3 text-xs font-mono text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                      />
                    )}

                    {step.type === 'rotate' && (
                      <div className="inline-flex gap-1">
                        {([90, 180, 270] as const).map((deg) => (
                          <button
                            key={deg}
                            type="button"
                            onClick={() =>
                              updateStep(step.id, (s) =>
                                s.type === 'rotate' ? { ...s, degrees: deg } : s
                              )
                            }
                            className={`min-h-[38px] px-3 rounded-lg text-xs font-mono ${
                              step.degrees === deg
                                ? 'bg-[#00E5FF] text-[#050816] font-semibold'
                                : 'border border-slate-700 text-slate-300'
                            }`}
                          >
                            {deg}°
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0 self-end md:self-center">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => moveStep(index, -1)}
                    aria-label={`Move step ${index + 1} up`}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-100 disabled:opacity-30"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={index === steps.length - 1}
                    onClick={() => moveStep(index, 1)}
                    aria-label={`Move step ${index + 1} down`}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-100 disabled:opacity-30"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeStep(step.id)}
                    aria-label={`Remove step ${index + 1}`}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-400"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </li>
            ))}
          </ol>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/45 bg-rose-950/35 px-4 py-3 text-sm text-rose-200 flex items-start gap-2.5"
          >
            <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <div className="pt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80">
          <span className="text-xs font-mono tabular-nums text-slate-400">
            {steps.length} {steps.length === 1 ? 'step' : 'steps'} queued
          </span>
          <ActionButton
            variant="primary"
            size="lg"
            loading={running}
            loadingLabel="Running Pipeline..."
            icon={<Play className="w-4 h-4 fill-current" />}
            onClick={handleRunPipeline}
          >
            Run Batch Pipeline
          </ActionButton>
        </div>
      </GlassCard>

      {/* Step Execution Breakdown + Receipt */}
      {result && (
        <div ref={resultRef} className="space-y-4">
          <GlassCard role="region" aria-label="Pipeline Execution Log" padding="sm">
            <h3 className="text-sm font-semibold text-slate-100 mb-3">Step-by-Step Execution</h3>
            <div className="divide-y divide-slate-800/75">
              {result.stepLogs.map((log, i) => (
                <div
                  key={`${log.id}-${i}`}
                  className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                >
                  <div className="flex items-center gap-2 text-slate-200 min-w-0">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                    <span className="font-medium">{log.label}</span>
                    <span className="text-slate-500">—</span>
                    <span className="text-slate-400 truncate">{log.summary}</span>
                  </div>
                  <div className="font-mono tabular-nums text-slate-400 pl-6 sm:pl-0 shrink-0">
                    {log.durationMs.toFixed(1)} ms · {formatBytes(log.bytesAfter)}
                  </div>
                </div>
              ))}
            </div>
          </GlassCard>

          <PrivacyReceiptPanel
            receipt={result.receipt}
            outputFilename="pocketpdf-pipeline-output.pdf"
            onDownload={() => triggerPdfDownload(result.bytes, 'pocketpdf-pipeline-output.pdf')}
            onChainIntoNextTool={async () => {
              await onChainOutput(result.bytes, 'pocketpdf-pipeline-output.pdf');
              setResult(null);
            }}
          />
        </div>
      )}
    </div>
  );
};
