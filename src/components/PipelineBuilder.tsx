import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  CheckCircle2,
  CopyPlus,
  Download,
  GripVertical,
  Layers,
  Play,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import type { SavedPipelineTemplate } from '../core/personalization';
import {
  exportPipelineRecipeJson,
  getStepLabel,
  parsePipelineRecipeJson,
  PIPELINE_RECIPES,
  runPipeline,
  type PipelineRecipe,
  type PipelineResult,
  type PipelineStep,
} from '../core/pipeline';
import type { PageSizePreset } from '../core/pdfEngine';
import { formatBytes } from '../core/privacyProof';
import { validatePipelinePlan } from '../core/uxArchitecture';
import type { LoadedPdfFile, SessionReceiptEntry, ToastTone } from '../types/session';
import { triggerFileDownload, triggerPdfDownload } from '../utils/download';
import { ActiveFileDeck } from './ActiveFileDeck';
import { HeroDropzone } from './HeroDropzone';
import { PrivacyReceiptPanel } from './PrivacyReceiptPanel';
import { ActionButton } from './ui/ActionButton';
import { GlassCard } from './ui/GlassCard';

interface PipelineBuilderProps {
  files: LoadedPdfFile[];
  loadingDemo: boolean;
  savedTemplates?: SavedPipelineTemplate[];
  onSaveTemplate?: (name: string, steps: PipelineStep[]) => void;
  onDeleteTemplate?: (templateId: string) => void;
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
  { type: 'resize', label: 'Resize' },
  { type: 'bates', label: 'Bates IDs' },
  { type: 'headersFooters', label: 'Headers/Footers' },
  { type: 'pageNumbers', label: 'Page Numbers' },
  { type: 'watermark', label: 'Watermark' },
  { type: 'dedupImages', label: 'Dedup Images' },
  { type: 'deepScrub', label: 'Deep Scrub' },
  { type: 'scrubMetadata', label: 'Scrub Info' },
  { type: 'optimize', label: 'Optimize' },
];

function createStepId(type: PipelineStep['type']): string {
  return `${type}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function createDefaultStep(type: PipelineStep['type']): PipelineStep {
  const id = createStepId(type);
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
    case 'resize':
      return { id, type: 'resize', preset: 'A4' };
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
    case 'headersFooters':
      return {
        id,
        type: 'headersFooters',
        options: { headerLeft: 'POCKETPDF', footerRight: 'Page {page} of {total}' },
      };
    case 'bates':
      return {
        id,
        type: 'bates',
        options: { prefix: 'EXHIBIT-', startNumber: 1, digits: 6, position: 'bottom-right' },
      };
    case 'scrubMetadata':
      return { id, type: 'scrubMetadata' };
    case 'deepScrub':
      return { id, type: 'deepScrub' };
    case 'dedupImages':
      return { id, type: 'dedupImages' };
    case 'optimize':
      return { id, type: 'optimize' };
  }
}

function clonePipelineStep(step: PipelineStep): PipelineStep {
  const copy = JSON.parse(JSON.stringify(step)) as PipelineStep;
  copy.id = createStepId(step.type);
  return copy;
}

export const PipelineBuilder: React.FC<PipelineBuilderProps> = ({
  files,
  loadingDemo,
  savedTemplates = [],
  onSaveTemplate,
  onDeleteTemplate,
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
    PIPELINE_RECIPES[0].steps.map((s) => clonePipelineStep(s))
  );
  const [templateName, setTemplateName] = useState('');
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PipelineResult | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const recipeInputRef = useRef<HTMLInputElement>(null);

  const validation = useMemo(
    () => validatePipelinePlan(steps, files.length),
    [steps, files.length]
  );

  useEffect(() => {
    if (result && resultRef.current) {
      resultRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [result]);

  const handleExportRecipeJson = () => {
    const json = exportPipelineRecipeJson(selectedRecipeName, steps);
    const bytes = new TextEncoder().encode(json);
    const slug =
      selectedRecipeName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'recipe';
    triggerFileDownload(bytes, `${slug}.pocketpdf-recipe.json`, 'application/json');
    onNotify(
      'success',
      'Recipe JSON Exported',
      'Compatible with Termux CLI: node cli.mjs run <recipe.json> in.pdf out.pdf'
    );
  };

  const handleImportRecipeJson = async (file: File) => {
    try {
      const raw = await file.text();
      const parsed = parsePipelineRecipeJson(raw);
      setSelectedRecipeName(parsed.name);
      setSteps(parsed.steps.map((s) => clonePipelineStep(s)));
      setError(null);
      setResult(null);
      onNotify(
        'success',
        `Imported "${parsed.name}"`,
        `Loaded ${parsed.steps.length} pipeline step(s) locally.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to parse recipe JSON.';
      setError(msg);
      onNotify('error', 'Invalid Recipe JSON', msg);
    }
  };

  const applyRecipe = (recipe: Pick<PipelineRecipe, 'name' | 'steps'>) => {
    setSelectedRecipeName(recipe.name);
    setSteps(recipe.steps.map((s) => clonePipelineStep(s)));
    setResult(null);
    setError(null);
  };

  const addStep = (type: PipelineStep['type']) => {
    setSelectedRecipeName('Custom Pipeline');
    setSteps((prev) => [...prev, createDefaultStep(type)]);
    setResult(null);
  };

  const duplicateStep = (index: number) => {
    setSelectedRecipeName('Custom Pipeline');
    setSteps((prev) => {
      const copy = [...prev];
      copy.splice(index + 1, 0, clonePipelineStep(prev[index]));
      return copy;
    });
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

  const reorderByDrop = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0) return;
    setSteps((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(fromIdx, 1);
      copy.splice(toIdx, 0, moved);
      return copy;
    });
    setResult(null);
  };

  const updateStep = (id: string, updater: (step: PipelineStep) => PipelineStep) => {
    setSteps((prev) => prev.map((s) => (s.id === id ? updater(s) : s)));
  };

  const handleSaveCustomTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    const name = templateName.trim() || selectedRecipeName;
    if (!name || steps.length === 0 || !onSaveTemplate) return;
    onSaveTemplate(name, steps);
    setTemplateName('');
    setSelectedRecipeName(name);
    onNotify('success', 'Workflow Template Saved', `Saved "${name}" locally in this browser.`);
  };

  const handleRunPipeline = async () => {
    setError(null);
    setResult(null);
    if (!validation.valid) {
      const firstErr = validation.issues.find((i) => i.level === 'error');
      const msg = firstErr?.message ?? 'Fix pipeline validation issues before running.';
      setError(msg);
      onNotify('error', 'Pipeline Validation', msg);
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

  const stepStageComplete = [
    steps.length > 0,
    files.length > 0,
    validation.valid,
    Boolean(result),
  ];

  return (
    <div className="space-y-6 min-w-0">
      {/* Header + Clean Stage Overview */}
      <div className="space-y-4">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-violet-300 inline-flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Deterministic Multi-Step Execution · Local RAM</span>
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-50">
            Batch Pipeline Studio
          </h1>
          <p className="text-sm sm:text-base text-slate-400 max-w-2xl">
            Build reusable PDF automation workflows in clear stages — export any workflow to JSON
            for identical Termux CLI runs.
          </p>
        </div>

        {/* Clean 4-Stage Progress Indicator */}
        <ol
          aria-label="Pipeline stages"
          className="grid grid-cols-2 lg:grid-cols-4 gap-2 text-xs"
        >
          {[
            { num: '1', label: 'Select Workflow & PDFs', done: stepStageComplete[0] && stepStageComplete[1] },
            { num: '2', label: 'Add & Order Steps', done: stepStageComplete[0] },
            { num: '3', label: 'Validate & Run', done: stepStageComplete[2] },
            { num: '4', label: 'Review Output', done: stepStageComplete[3] },
          ].map((stage) => (
            <li
              key={stage.num}
              className={`rounded-xl border px-3 py-2.5 flex items-center gap-2.5 ${
                stage.done
                  ? 'border-emerald-500/35 bg-emerald-500/8 text-slate-100'
                  : 'border-slate-800 bg-[#0b1229]/70 text-slate-400'
              }`}
            >
              <span
                className={`flex h-6 w-6 items-center justify-center rounded-lg font-mono text-[11px] font-semibold shrink-0 ${
                  stage.done
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-[#050816] text-slate-400 border border-slate-700'
                }`}
              >
                {stage.num}
              </span>
              <span className="font-medium truncate">{stage.label}</span>
            </li>
          ))}
        </ol>
      </div>

      {/* STAGE 1: Select Preset or Saved Workflow + Load Input Files */}
      <section aria-label="Step 1: Select workflow and input documents" className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-100">
            Step 1 · Choose a Preset or Saved Template
          </h2>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {PIPELINE_RECIPES.length + savedTemplates.length} templates
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {PIPELINE_RECIPES.map((recipe) => {
            const isSelected = selectedRecipeName === recipe.name;
            return (
              <button
                key={recipe.id}
                type="button"
                onClick={() => applyRecipe(recipe)}
                className={`w-full min-w-0 overflow-hidden text-left rounded-2xl border p-4 transition-colors flex flex-col justify-between gap-2.5 ${
                  isSelected
                    ? 'glass-card-elevated border-[#00E5FF]/55'
                    : 'glass-card border-slate-800/80 hover:border-slate-700'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-100 truncate">{recipe.name}</h3>
                    <span className="text-xs font-mono tabular-nums text-[#00E5FF] shrink-0">
                      {recipe.steps.length} steps
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                    {recipe.description}
                  </p>
                </div>
                <p className="text-[11px] text-slate-300 font-mono truncate">
                  {recipe.steps.map((s) => s.type).join(' → ')}
                </p>
              </button>
            );
          })}
        </div>

        {/* User Saved Custom Templates */}
        {savedTemplates.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Saved Custom Workflows
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {savedTemplates.map((tpl) => (
                <div
                  key={tpl.id}
                  className="rounded-xl border border-slate-800 bg-[#0b1229]/75 p-3 flex items-center justify-between gap-2 min-w-0"
                >
                  <button
                    type="button"
                    onClick={() => applyRecipe({ name: tpl.name, steps: tpl.steps })}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="text-xs font-semibold text-slate-100 truncate hover:text-[#00E5FF]">
                      {tpl.name}
                    </p>
                    <p className="text-[11px] font-mono text-slate-400 truncate mt-0.5">
                      {tpl.steps.length} steps · {tpl.steps.map((s) => s.type).join(' → ')}
                    </p>
                  </button>
                  {onDeleteTemplate && (
                    <button
                      type="button"
                      onClick={() => onDeleteTemplate(tpl.id)}
                      aria-label={`Delete saved workflow ${tpl.name}`}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-400 shrink-0"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Input Documents */}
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
      </section>

      {/* STAGE 2 & 3: Add, Reorder, Duplicate & Configure Steps */}
      <GlassCard role="region" aria-label="Pipeline Steps" className="space-y-5">
        <input
          ref={recipeInputRef}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          aria-label="Import pipeline recipe JSON"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleImportRecipeJson(f);
            e.target.value = '';
          }}
        />

        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-100">
                Step 2 · Operations Chain ({selectedRecipeName})
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Drag steps to reorder, duplicate any operation, or configure parameters inline.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <ActionButton
                variant="secondary"
                size="sm"
                icon={<Upload className="w-3.5 h-3.5 text-[#00E5FF]" />}
                onClick={() => recipeInputRef.current?.click()}
              >
                Import JSON
              </ActionButton>
              <ActionButton
                variant="secondary"
                size="sm"
                icon={<Download className="w-3.5 h-3.5 text-emerald-400" />}
                onClick={handleExportRecipeJson}
                disabled={steps.length === 0}
              >
                Export JSON
              </ActionButton>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {ADDABLE_STEPS.map((item) => (
              <button
                key={item.type}
                type="button"
                onClick={() => addStep(item.type)}
                className="inline-flex items-center gap-1 min-h-[38px] px-3 rounded-xl border border-slate-700 bg-[#050816]/90 text-xs font-medium text-slate-200 hover:border-[#00E5FF]/60 hover:text-[#00E5FF] transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5 text-[#00E5FF]" aria-hidden="true" />
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* Ordered Draggable Step List */}
        {steps.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-700 p-6 text-center text-sm text-slate-400">
            No operations queued. Pick a preset above or tap any operation button to add a step.
          </div>
        ) : (
          <ol className="space-y-2.5">
            {steps.map((step, index) => (
              <li
                key={step.id}
                draggable
                onDragStart={() => setDragIndex(index)}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverIndex(index);
                }}
                onDragLeave={() => setDragOverIndex(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragIndex !== null) reorderByDrop(dragIndex, index);
                  setDragIndex(null);
                  setDragOverIndex(null);
                }}
                onDragEnd={() => {
                  setDragIndex(null);
                  setDragOverIndex(null);
                }}
                className={`rounded-xl border bg-[#050816]/85 p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 transition-colors ${
                  dragOverIndex === index
                    ? 'border-[#00E5FF] bg-[#00E5FF]/8'
                    : 'border-slate-800'
                }`}
              >
                <div className="flex items-start md:items-center gap-3 min-w-0 flex-1">
                  <span
                    className="hidden sm:flex items-center text-slate-600 cursor-grab active:cursor-grabbing shrink-0"
                    title="Drag to reorder"
                    aria-hidden="true"
                  >
                    <GripVertical className="w-4 h-4" />
                  </span>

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

                    {step.type === 'resize' && (
                      <div className="inline-flex flex-wrap gap-1">
                        {(['A4', 'LETTER', 'LEGAL', 'A5'] as PageSizePreset[]).map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() =>
                              updateStep(step.id, (s) =>
                                s.type === 'resize' ? { ...s, preset } : s
                              )
                            }
                            className={`min-h-[38px] px-3 rounded-lg text-xs font-mono ${
                              step.preset === preset
                                ? 'bg-[#00E5FF] text-[#050816] font-semibold'
                                : 'border border-slate-700 text-slate-300'
                            }`}
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                    )}

                    {step.type === 'bates' && (
                      <input
                        type="text"
                        aria-label="Bates ID prefix"
                        value={step.options.prefix ?? ''}
                        onChange={(e) =>
                          updateStep(step.id, (s) =>
                            s.type === 'bates'
                              ? { ...s, options: { ...s.options, prefix: e.target.value } }
                              : s
                          )
                        }
                        placeholder="EXHIBIT-"
                        className="min-h-[40px] w-48 rounded-lg border border-slate-700 bg-[#0b1229] px-3 text-xs font-mono text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                      />
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0 self-end md:self-center">
                  <button
                    type="button"
                    onClick={() => duplicateStep(index)}
                    aria-label={`Duplicate step ${index + 1}`}
                    title="Duplicate step"
                    className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl text-slate-400 hover:text-[#00E5FF]"
                  >
                    <CopyPlus className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => moveStep(index, -1)}
                    aria-label={`Move step ${index + 1} up`}
                    className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-100 disabled:opacity-30"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={index === steps.length - 1}
                    onClick={() => moveStep(index, 1)}
                    aria-label={`Move step ${index + 1} down`}
                    className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-100 disabled:opacity-30"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeStep(step.id)}
                    aria-label={`Remove step ${index + 1}`}
                    className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-400"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </li>
            ))}
          </ol>
        )}

        {/* Save Custom Workflow Template Inline Bar */}
        {onSaveTemplate && steps.length > 0 && (
          <form
            onSubmit={handleSaveCustomTemplate}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-3 border-t border-slate-800/80"
          >
            <input
              type="text"
              value={templateName}
              onChange={(e) => setTemplateName(e.target.value)}
              placeholder="Save this chain as a local template (e.g. Monthly Invoice Pack)..."
              aria-label="Template name"
              className="flex-1 min-h-[42px] rounded-xl border border-slate-700 bg-[#050816] px-3.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-[#00E5FF] focus:outline-none"
            />
            <ActionButton
              type="submit"
              variant="secondary"
              size="sm"
              icon={<BookmarkPlus className="w-3.5 h-3.5 text-[#00E5FF]" />}
            >
              Save Template
            </ActionButton>
          </form>
        )}

        {/* STAGE 3: Live Pipeline Validation Summary */}
        <div
          aria-label="Pipeline validation status"
          className={`rounded-xl border px-3.5 py-3 text-xs space-y-1.5 ${
            validation.valid
              ? 'border-emerald-500/30 bg-emerald-500/8 text-emerald-200'
              : 'border-amber-500/35 bg-amber-500/8 text-amber-100'
          }`}
        >
          <div className="flex items-center gap-2 font-semibold">
            {validation.valid ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                <span>
                  Step 3 · Validated ({steps.length} {steps.length === 1 ? 'step' : 'steps'} ready
                  for {files.length} {files.length === 1 ? 'PDF' : 'PDFs'})
                </span>
              </>
            ) : (
              <>
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
                <span>Step 3 · Pre-Run Validation Required</span>
              </>
            )}
          </div>
          {validation.issues.length > 0 && (
            <ul className="space-y-1 pl-6 list-disc text-slate-300">
              {validation.issues.map((issue, idx) => (
                <li key={idx}>{issue.message}</li>
              ))}
            </ul>
          )}
        </div>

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
            Input ({files.length} PDF) → {steps.length} operations → Verified PDF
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

      {/* STAGE 4: Step Execution Breakdown + Integrity Receipt */}
      {result && (
        <div ref={resultRef} className="space-y-4">
          <GlassCard role="region" aria-label="Pipeline Execution Log" padding="sm">
            <h3 className="text-sm font-semibold text-slate-100 mb-3">
              Step 4 · Execution Breakdown
            </h3>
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
            outputBytes={result.bytes}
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
