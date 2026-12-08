import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, CheckCircle2, Layers, Play, Plus, Trash2 } from 'lucide-react';
import {
  getStepLabel,
  PIPELINE_RECIPES,
  runPipeline,
  type PipelineRecipe,
  type PipelineResult,
  type PipelineStep,
} from '../core/pipeline';
import { formatBytes } from '../core/privacyProof';
import { triggerPdfDownload } from '../utils/download';
import { FileDeck, type LoadedPdfFile } from './FileDeck';
import { PrivacyReceiptPanel } from './PrivacyReceiptPanel';

interface PipelineBuilderProps {
  files: LoadedPdfFile[];
  loadingDemo: boolean;
  onAddFiles: (files: FileList) => void;
  onLoadDemo: (addSecond?: boolean) => void;
  onRemoveFile: (id: string) => void;
  onMoveFile: (index: number, direction: -1 | 1) => void;
  onClearAll: () => void;
}

const ADDABLE_STEPS: Array<{ type: PipelineStep['type']; label: string }> = [
  { type: 'merge', label: 'Merge PDFs' },
  { type: 'split', label: 'Split Range' },
  { type: 'rotate', label: 'Rotate Pages' },
  { type: 'scrubMetadata', label: 'Scrub Metadata' },
  { type: 'pageNumbers', label: 'Page Numbers' },
  { type: 'watermark', label: 'Watermark' },
  { type: 'optimize', label: 'Optimize Streams' },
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
  onClearAll,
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
      setError('Load at least one PDF file (or click Load Demo PDF) to execute the pipeline.');
      return;
    }
    if (steps.length === 0) {
      setError('Add at least one step to your pipeline.');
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
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Pipeline execution failed.');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <p className="text-xs font-medium text-cyan-400">Atomic Multi-Step Automation</p>
        <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-slate-50">
          Batch Pipeline Recipes
        </h1>
        <p className="text-sm md:text-base text-slate-400 max-w-2xl">
          Chain multiple PDF operations into one deterministic offline pass with a single combined
          SHA-256 privacy proof.
        </p>
      </div>

      {/* Preset Recipes */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {PIPELINE_RECIPES.map((recipe) => {
          const isSelected = selectedRecipeName === recipe.name;
          return (
            <button
              key={recipe.id}
              type="button"
              onClick={() => applyRecipe(recipe)}
              className={`w-full min-w-0 overflow-hidden text-left rounded-xl border p-4 md:p-5 transition-colors flex flex-col justify-between gap-3 ${
                isSelected
                  ? 'border-cyan-500/60 bg-cyan-500/10'
                  : 'border-slate-800 bg-[#0b1229] hover:border-slate-700'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-slate-100">{recipe.name}</h2>
                  <span className="text-xs font-mono tabular-nums text-cyan-300 shrink-0">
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

      {/* File Input Deck */}
      <FileDeck
        files={files}
        multiFile={true}
        loadingDemo={loadingDemo}
        onAddFiles={onAddFiles}
        onLoadDemo={onLoadDemo}
        onRemoveFile={onRemoveFile}
        onMoveFile={onMoveFile}
        onClearAll={onClearAll}
      />

      {/* Pipeline Step Chain Editor */}
      <section
        aria-label="Pipeline Steps"
        className="rounded-xl border border-slate-800 bg-[#0b1229] p-5 md:p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              Active Chain: {selectedRecipeName}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Steps execute strictly in memory from top to bottom.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {ADDABLE_STEPS.map((item) => (
              <button
                key={item.type}
                type="button"
                onClick={() => addStep(item.type)}
                className="inline-flex items-center gap-1 min-h-[38px] px-2.5 py-1 rounded-lg border border-slate-700 bg-[#050816] text-xs font-medium text-slate-200 hover:border-cyan-500/60 hover:text-cyan-200 transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 text-cyan-400" aria-hidden="true" />
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {steps.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-800 p-6 text-center text-sm text-slate-400">
            No steps configured yet. Pick a preset recipe above or add steps to build a custom
            pipeline.
          </div>
        ) : (
          <ol className="space-y-2.5">
            {steps.map((step, index) => (
              <li
                key={step.id}
                className="rounded-lg border border-slate-800 bg-[#050816] p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3"
              >
                <div className="flex items-start md:items-center gap-3 min-w-0 flex-1">
                  <span className="font-mono text-xs text-cyan-400 tabular-nums pt-0.5 md:pt-0 shrink-0">
                    {String(index + 1).padStart(2, '0')}.
                  </span>

                  <div className="min-w-0 flex-1 space-y-2">
                    <p className="text-sm font-medium text-slate-100">{getStepLabel(step)}</p>

                    {step.type === 'watermark' && (
                      <div className="flex flex-wrap items-center gap-2">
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
                          className="min-h-[38px] w-full sm:w-56 rounded-md border border-slate-700 bg-[#0b1229] px-3 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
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
                        className="min-h-[38px] w-40 rounded-md border border-slate-700 bg-[#0b1229] px-3 text-xs font-mono text-slate-100 focus:border-cyan-400 focus:outline-none"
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
                            className={`min-h-[34px] px-2.5 rounded text-xs font-mono ${
                              step.degrees === deg
                                ? 'bg-cyan-500 text-slate-950 font-semibold'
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
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-100 disabled:opacity-30"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={index === steps.length - 1}
                    onClick={() => moveStep(index, 1)}
                    aria-label={`Move step ${index + 1} down`}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-100 disabled:opacity-30"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeStep(step.id)}
                    aria-label={`Remove step ${index + 1}`}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-400"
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
            className="rounded-lg border border-rose-500/40 bg-rose-950/30 px-4 py-3 text-sm text-rose-200"
          >
            {error}
          </div>
        )}

        <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Layers className="w-4 h-4 text-cyan-400" aria-hidden="true" />
            <span className="font-mono tabular-nums">{steps.length} steps queued</span>
          </div>
          <button
            type="button"
            disabled={running}
            onClick={handleRunPipeline}
            className="inline-flex items-center justify-center gap-2 min-h-[46px] px-6 py-2.5 rounded-lg bg-cyan-500 text-slate-950 font-semibold text-sm hover:bg-cyan-400 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <Play className="w-4 h-4 fill-current" aria-hidden="true" />
            {running ? 'Running Pipeline...' : 'Run Batch Pipeline'}
          </button>
        </div>
      </section>

      {/* Step Execution Breakdown + Receipt */}
      {result && (
        <div ref={resultRef} className="space-y-4">
          <section
            aria-label="Pipeline Execution Log"
            className="rounded-xl border border-slate-800 bg-[#0b1229] p-5"
          >
            <h3 className="text-sm font-semibold text-slate-100 mb-3">Step-by-Step Execution</h3>
            <div className="divide-y divide-slate-800/70">
              {result.stepLogs.map((log, i) => (
                <div
                  key={`${log.id}-${i}`}
                  className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                >
                  <div className="flex items-center gap-2 text-slate-200">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                    <span className="font-medium">{log.label}</span>
                    <span className="text-slate-500">—</span>
                    <span className="text-slate-400">{log.summary}</span>
                  </div>
                  <div className="font-mono tabular-nums text-slate-400 pl-6 sm:pl-0 shrink-0">
                    {log.durationMs.toFixed(1)} ms · {formatBytes(log.bytesAfter)}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <PrivacyReceiptPanel
            receipt={result.receipt}
            outputFilename="pocketpdf-pipeline-output.pdf"
            onDownload={() => triggerPdfDownload(result.bytes, 'pocketpdf-pipeline-output.pdf')}
          />
        </div>
      )}
    </div>
  );
};
