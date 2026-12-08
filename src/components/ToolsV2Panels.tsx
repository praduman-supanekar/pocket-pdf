import React from 'react';
import { FileSpreadsheet } from 'lucide-react';
import {
  PAGE_SIZE_PRESETS,
  type AcroFormFieldInfo,
  type BatesPosition,
  type PageSizePreset,
} from '../core/pdfEngine';
import type { LoadedPdfFile } from '../types/session';
import { SignaturePad } from './SignaturePad';
import type { ToolId } from './toolRegistry';
import { ActionButton } from './ui/ActionButton';
import { StatusBadge } from './ui/StatusBadge';

export interface V2ToolState {
  // Headers & Footers
  headerLeft: string;
  setHeaderLeft: (v: string) => void;
  headerRight: string;
  setHeaderRight: (v: string) => void;
  footerLeft: string;
  setFooterLeft: (v: string) => void;
  footerRight: string;
  setFooterRight: (v: string) => void;
  hfFontSize: number;
  setHfFontSize: (v: number) => void;

  // Bates
  batesPrefix: string;
  setBatesPrefix: (v: string) => void;
  batesStart: number;
  setBatesStart: (v: number) => void;
  batesDigits: number;
  setBatesDigits: (v: number) => void;
  batesPosition: BatesPosition;
  setBatesPosition: (v: BatesPosition) => void;

  // Resize
  resizePreset: PageSizePreset;
  setResizePreset: (v: PageSizePreset) => void;

  // Crop
  cropTop: number;
  setCropTop: (v: number) => void;
  cropRight: number;
  setCropRight: (v: number) => void;
  cropBottom: number;
  setCropBottom: (v: number) => void;
  cropLeft: number;
  setCropLeft: (v: number) => void;

  // N-Up
  nUpCount: 2 | 4;
  setNUpCount: (v: 2 | 4) => void;

  // Interleave
  reverseBackStack: boolean;
  setReverseBackStack: (v: boolean) => void;

  // Split by size
  maxSizeKb: number;
  setMaxSizeKb: (v: number) => void;

  // Visual Signature
  signaturePng: Uint8Array | null;
  setSignaturePng: (v: Uint8Array | null) => void;
  sigPageIndex: number;
  setSigPageIndex: (v: number) => void;
  sigPlacement: 'bottom-right' | 'bottom-left' | 'bottom-center' | 'custom';
  setSigPlacement: (v: 'bottom-right' | 'bottom-left' | 'bottom-center' | 'custom') => void;
  sigWidth: number;
  setSigWidth: (v: number) => void;
  sigCustomX: number;
  setSigCustomX: (v: number) => void;
  sigCustomY: number;
  setSigCustomY: (v: number) => void;

  // AcroForm
  acroFields: AcroFormFieldInfo[];
  acroValues: Record<string, string | boolean>;
  setAcroValues: React.Dispatch<React.SetStateAction<Record<string, string | boolean>>>;
  acroFlatten: boolean;
  setAcroFlatten: (v: boolean) => void;
  acroLoading: boolean;
  onLoadDemoFormPdf: () => void;
}

interface ToolsV2PanelsProps {
  activeToolId: ToolId;
  files: LoadedPdfFile[];
  primaryFile: LoadedPdfFile | null;
  totalPages: number;
  state: V2ToolState;
}

export const ToolsV2Panels: React.FC<ToolsV2PanelsProps> = ({
  activeToolId,
  files,
  primaryFile,
  totalPages,
  state,
}) => {
  if (activeToolId === 'headersFooters') {
    return (
      <div className="space-y-4">
        <p className="text-xs text-slate-400">
          Optional dynamic tokens:{' '}
          <span className="font-mono text-cyan-300">{'{page}'}</span> and{' '}
          <span className="font-mono text-cyan-300">{'{total}'}</span>.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="hf-hl" className="block text-sm font-medium text-slate-200">
              Header Left
            </label>
            <input
              id="hf-hl"
              type="text"
              value={state.headerLeft}
              onChange={(e) => state.setHeaderLeft(e.target.value)}
              placeholder="e.g. CONFIDENTIAL BRIEF"
              className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3.5 py-2 text-sm text-slate-100 focus:border-[#00E5FF] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="hf-hr" className="block text-sm font-medium text-slate-200">
              Header Right
            </label>
            <input
              id="hf-hr"
              type="text"
              value={state.headerRight}
              onChange={(e) => state.setHeaderRight(e.target.value)}
              placeholder="e.g. Page {page} of {total}"
              className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3.5 py-2 text-sm text-slate-100 focus:border-[#00E5FF] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="hf-fl" className="block text-sm font-medium text-slate-200">
              Footer Left
            </label>
            <input
              id="hf-fl"
              type="text"
              value={state.footerLeft}
              onChange={(e) => state.setFooterLeft(e.target.value)}
              placeholder="e.g. Processed Locally via PocketPDF"
              className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3.5 py-2 text-sm text-slate-100 focus:border-[#00E5FF] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="hf-fr" className="block text-sm font-medium text-slate-200">
              Footer Right
            </label>
            <input
              id="hf-fr"
              type="text"
              value={state.footerRight}
              onChange={(e) => state.setFooterRight(e.target.value)}
              placeholder="e.g. {page} / {total}"
              className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3.5 py-2 text-sm text-slate-100 focus:border-[#00E5FF] focus:outline-none"
            />
          </div>
        </div>
        <div className="max-w-xs">
          <div className="flex items-center justify-between text-sm">
            <label htmlFor="hf-size" className="font-medium text-slate-200">
              Font Size
            </label>
            <span className="font-mono tabular-nums text-[#00E5FF]">{state.hfFontSize} pt</span>
          </div>
          <input
            id="hf-size"
            type="range"
            min={8}
            max={18}
            value={state.hfFontSize}
            onChange={(e) => state.setHfFontSize(Number(e.target.value))}
            className="mt-2 w-full accent-[#00E5FF]"
          />
        </div>
      </div>
    );
  }

  if (activeToolId === 'batesNumbering') {
    const previewStamp = `${state.batesPrefix}${String(state.batesStart).padStart(state.batesDigits, '0')}`;
    const positions: Array<{ id: BatesPosition; label: string }> = [
      { id: 'bottom-right', label: 'Bottom Right' },
      { id: 'bottom-left', label: 'Bottom Left' },
      { id: 'bottom-center', label: 'Bottom Center' },
      { id: 'top-right', label: 'Top Right' },
      { id: 'top-left', label: 'Top Left' },
    ];
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#050816]/80 px-4 py-2.5">
          <span className="text-xs text-slate-400">First Page Bates Stamp Preview</span>
          <StatusBadge tone="cyan" className="font-mono">
            {previewStamp}
          </StatusBadge>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="bates-prefix" className="block text-sm font-medium text-slate-200">
              Prefix
            </label>
            <input
              id="bates-prefix"
              type="text"
              value={state.batesPrefix}
              onChange={(e) => state.setBatesPrefix(e.target.value)}
              placeholder="EXHIBIT-"
              className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3.5 py-2 text-sm font-mono text-slate-100 focus:border-[#00E5FF] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="bates-start" className="block text-sm font-medium text-slate-200">
              Start Number
            </label>
            <input
              id="bates-start"
              type="number"
              min={0}
              max={9999999}
              value={state.batesStart}
              onChange={(e) => state.setBatesStart(Math.max(0, Number(e.target.value) || 0))}
              className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3.5 py-2 text-sm font-mono text-slate-100 focus:border-[#00E5FF] focus:outline-none"
            />
          </div>
          <div>
            <span className="block text-sm font-medium text-slate-200 mb-1.5">Zero-Pad Digits</span>
            <div className="inline-flex rounded-xl border border-slate-800 bg-[#050816] p-1 gap-1">
              {[4, 6, 8].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => state.setBatesDigits(d)}
                  className={`min-h-[40px] px-3.5 rounded-lg text-sm font-mono font-medium transition-colors ${
                    state.batesDigits === d
                      ? 'bg-[#00E5FF] text-[#050816] font-semibold'
                      : 'text-slate-300 hover:text-slate-100'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div>
          <span className="block text-sm font-medium text-slate-200 mb-2">Stamp Position</span>
          <div className="flex flex-wrap gap-2">
            {positions.map((pos) => (
              <button
                key={pos.id}
                type="button"
                onClick={() => state.setBatesPosition(pos.id)}
                className={`min-h-[44px] px-3.5 rounded-xl border text-xs sm:text-sm font-medium transition-colors ${
                  state.batesPosition === pos.id
                    ? 'border-[#00E5FF] bg-[#00E5FF] text-[#050816] font-semibold'
                    : 'border-slate-700 bg-[#050816] text-slate-300 hover:border-slate-600'
                }`}
              >
                {pos.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (activeToolId === 'resizePages') {
    const presets: PageSizePreset[] = ['A4', 'LETTER', 'LEGAL', 'A5'];
    return (
      <div className="space-y-3">
        <span className="block text-sm font-medium text-slate-200">Target Page Preset</span>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {presets.map((preset) => {
            const info = PAGE_SIZE_PRESETS[preset];
            const active = state.resizePreset === preset;
            return (
              <button
                key={preset}
                type="button"
                onClick={() => state.setResizePreset(preset)}
                className={`min-h-[56px] rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                  active
                    ? 'border-[#00E5FF] bg-[#00E5FF]/15 text-[#00E5FF]'
                    : 'border-slate-700 bg-[#050816] text-slate-200 hover:border-slate-600'
                }`}
              >
                <div className="text-sm font-bold">{preset}</div>
                <div className="text-xs text-slate-400 font-mono">{info.label}</div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (activeToolId === 'cropPages') {
    const applyUniform = (pt: number) => {
      state.setCropTop(pt);
      state.setCropRight(pt);
      state.setCropBottom(pt);
      state.setCropLeft(pt);
    };
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-400">Quick uniform trim:</span>
          {[18, 36, 54, 72].map((pt) => (
            <button
              key={pt}
              type="button"
              onClick={() => applyUniform(pt)}
              className="min-h-[40px] px-3 rounded-xl border border-slate-700 bg-[#050816] text-xs font-mono text-slate-200 hover:border-[#00E5FF]/60 hover:text-[#00E5FF]"
            >
              {pt} pt
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { id: 'crop-top', label: 'Top (pt)', val: state.cropTop, set: state.setCropTop },
            { id: 'crop-right', label: 'Right (pt)', val: state.cropRight, set: state.setCropRight },
            { id: 'crop-bottom', label: 'Bottom (pt)', val: state.cropBottom, set: state.setCropBottom },
            { id: 'crop-left', label: 'Left (pt)', val: state.cropLeft, set: state.setCropLeft },
          ].map((item) => (
            <div key={item.id}>
              <label htmlFor={item.id} className="block text-xs font-medium text-slate-300">
                {item.label}
              </label>
              <input
                id={item.id}
                type="number"
                min={0}
                max={300}
                value={item.val}
                onChange={(e) => item.set(Math.max(0, Number(e.target.value) || 0))}
                className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm font-mono text-slate-100 focus:border-[#00E5FF] focus:outline-none"
              />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (activeToolId === 'nUpLayout') {
    const sheetsOut = Math.ceil(totalPages / state.nUpCount);
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {([2, 4] as const).map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => state.setNUpCount(n)}
              className={`min-h-[64px] rounded-xl border p-4 text-left transition-colors ${
                state.nUpCount === n
                  ? 'border-[#00E5FF] bg-[#00E5FF]/15 text-[#00E5FF]'
                  : 'border-slate-700 bg-[#050816] text-slate-200 hover:border-slate-600'
              }`}
            >
              <div className="text-sm font-bold">
                {n}-Up Handout ({n === 2 ? 'A4 Landscape · 2×1' : 'A4 Portrait · 2×2'})
              </div>
              <p className="mt-1 text-xs text-slate-400">
                {n === 2
                  ? 'Two side-by-side slides per wide sheet for comfortable reading.'
                  : 'Four compact slides per sheet to save 75% paper when printing.'}
              </p>
            </button>
          ))}
        </div>
        {totalPages > 0 && (
          <p className="text-xs font-mono text-slate-400">
            {totalPages} source pages → {sheetsOut} output {sheetsOut === 1 ? 'sheet' : 'sheets'}.
          </p>
        )}
      </div>
    );
  }

  if (activeToolId === 'booklet') {
    const padded = Math.max(4, Math.ceil(totalPages / 4) * 4);
    const sheets = padded / 2;
    return (
      <div className="space-y-2 text-sm text-slate-300">
        <p>
          Saddle-stitch imposition pads your document to a multiple of 4 pages and pairs outer/inner
          pages onto landscape A4 sheets ready for double-sided folding.
        </p>
        {totalPages > 0 && (
          <div className="rounded-xl border border-slate-800 bg-[#050816]/80 px-4 py-3 text-xs font-mono text-slate-300">
            {totalPages} source pages → padded to {padded} pages ({padded - totalPages} blank pad) →{' '}
            <span className="text-[#00E5FF]">{sheets} landscape A4 sheets</span>.
          </div>
        )}
      </div>
    );
  }

  if (activeToolId === 'interleave') {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-slate-800 bg-[#050816]/80 p-3.5 text-sm text-slate-300 space-y-1">
          <p>
            <strong className="text-slate-100">Front stack:</strong>{' '}
            {files[0] ? `${files[0].name} (${files[0].inspection.pageCount} pages)` : 'Not loaded'}
          </p>
          <p>
            <strong className="text-slate-100">Back stack:</strong>{' '}
            {files[1] ? `${files[1].name} (${files[1].inspection.pageCount} pages)` : 'Load 2nd PDF'}
          </p>
        </div>

        <label className="flex items-center gap-3 min-h-[44px] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={state.reverseBackStack}
            onChange={(e) => state.setReverseBackStack(e.target.checked)}
            className="w-5 h-5 rounded accent-[#00E5FF]"
          />
          <span className="text-sm text-slate-200">
            Reverse back stack order (ideal for single-sided ADF scanners scanned face-down)
          </span>
        </label>

        {files.length < 2 && (
          <p className="text-xs text-amber-300">
            Load 2 PDFs (or tap &ldquo;Add 2nd Demo PDF&rdquo; above) to interleave front and back stacks.
          </p>
        )}
      </div>
    );
  }

  if (activeToolId === 'splitBySize') {
    const presets = [
      { label: '12 KB (Demo Test)', kb: 12 },
      { label: '200 KB (Govt Portal)', kb: 200 },
      { label: '500 KB', kb: 500 },
      { label: '1 MB', kb: 1024 },
      { label: '2 MB', kb: 2048 },
    ];
    return (
      <div className="space-y-4">
        <div>
          <label htmlFor="split-max-kb" className="block text-sm font-medium text-slate-200">
            Maximum Chunk Size (KB)
          </label>
          <input
            id="split-max-kb"
            type="number"
            min={2}
            max={102400}
            value={state.maxSizeKb}
            onChange={(e) => state.setMaxSizeKb(Math.max(2, Number(e.target.value) || 2))}
            className="mt-1.5 w-full sm:max-w-xs min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3.5 py-2 text-sm font-mono text-slate-100 focus:border-[#00E5FF] focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {presets.map((p) => (
            <button
              key={p.kb}
              type="button"
              onClick={() => state.setMaxSizeKb(p.kb)}
              className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-medium transition-colors ${
                state.maxSizeKb === p.kb
                  ? 'border-[#00E5FF] bg-[#00E5FF]/15 text-[#00E5FF]'
                  : 'border-slate-700 bg-[#050816] text-slate-300 hover:border-slate-600'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (activeToolId === 'splitSpreads') {
    const wideCount =
      primaryFile?.inspection.pageDimensions.filter((d) => d.width > d.height).length ?? 0;
    return (
      <div className="space-y-2.5 text-sm text-slate-300">
        <p>
          Slices dual-page scans vertically down the exact center line into clean left and right
          single pages optimized for portrait phone reading.
        </p>
        {primaryFile && (
          <div className="rounded-xl border border-slate-800 bg-[#050816]/80 px-4 py-3 text-xs font-mono text-slate-300">
            Detected{' '}
            <span className="text-[#00E5FF]">
              {wideCount} wide spread{wideCount === 1 ? '' : 's'}
            </span>{' '}
            out of {totalPages} pages.{' '}
            {wideCount === 0 &&
              'Since all pages are currently portrait, every page will be sliced cleanly into left/right halves.'}
          </div>
        )}
      </div>
    );
  }

  if (activeToolId === 'visualSign') {
    const placements = [
      { id: 'bottom-right', label: 'Bottom Right' },
      { id: 'bottom-left', label: 'Bottom Left' },
      { id: 'bottom-center', label: 'Bottom Center' },
      { id: 'custom', label: 'Custom X/Y' },
    ] as const;

    return (
      <div className="space-y-5">
        <SignaturePad savedPngBytes={state.signaturePng} onSavePng={state.setSignaturePng} />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-800/80">
          <div>
            <label htmlFor="sig-page" className="block text-sm font-medium text-slate-200">
              Target Page (1–{Math.max(1, totalPages)})
            </label>
            <input
              id="sig-page"
              type="number"
              min={1}
              max={Math.max(1, totalPages)}
              value={state.sigPageIndex + 1}
              onChange={(e) => {
                const raw = Number(e.target.value) || 1;
                state.setSigPageIndex(Math.min(Math.max(0, raw - 1), Math.max(0, totalPages - 1)));
              }}
              className="mt-1.5 w-32 min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm font-mono text-slate-100 focus:border-[#00E5FF] focus:outline-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-sm">
              <label htmlFor="sig-width" className="font-medium text-slate-200">
                Stamp Width
              </label>
              <span className="font-mono tabular-nums text-[#00E5FF]">{state.sigWidth} pt</span>
            </div>
            <input
              id="sig-width"
              type="range"
              min={80}
              max={260}
              step={10}
              value={state.sigWidth}
              onChange={(e) => state.setSigWidth(Number(e.target.value))}
              className="mt-2.5 w-full accent-[#00E5FF]"
            />
          </div>

          <div className="sm:col-span-2">
            <span className="block text-sm font-medium text-slate-200 mb-2">Placement</span>
            <div className="flex flex-wrap gap-2">
              {placements.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => state.setSigPlacement(p.id)}
                  className={`min-h-[44px] px-3.5 rounded-xl border text-xs sm:text-sm font-medium transition-colors ${
                    state.sigPlacement === p.id
                      ? 'border-[#00E5FF] bg-[#00E5FF] text-[#050816] font-semibold'
                      : 'border-slate-700 bg-[#050816] text-slate-300 hover:border-slate-600'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {state.sigPlacement === 'custom' && (
            <>
              <div>
                <label htmlFor="sig-x" className="block text-xs font-medium text-slate-300">
                  X Offset (pt from left)
                </label>
                <input
                  id="sig-x"
                  type="number"
                  min={0}
                  max={800}
                  value={state.sigCustomX}
                  onChange={(e) => state.setSigCustomX(Math.max(0, Number(e.target.value) || 0))}
                  className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm font-mono text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="sig-y" className="block text-xs font-medium text-slate-300">
                  Y Offset (pt from bottom)
                </label>
                <input
                  id="sig-y"
                  type="number"
                  min={0}
                  max={1000}
                  value={state.sigCustomY}
                  onChange={(e) => state.setSigCustomY(Math.max(0, Number(e.target.value) || 0))}
                  className="mt-1.5 w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm font-mono text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                />
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  if (activeToolId === 'acroForm') {
    return (
      <div className="space-y-4">
        {state.acroLoading ? (
          <p className="text-sm text-slate-400">Scanning PDF for interactive AcroForm fields…</p>
        ) : state.acroFields.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-[#050816]/85 p-4 space-y-3">
            <p className="text-sm text-slate-300">
              No interactive AcroForm fields were detected in{' '}
              <span className="font-mono text-slate-100">{primaryFile?.name ?? 'this PDF'}</span>.
            </p>
            <ActionButton
              variant="secondary"
              size="md"
              icon={<FileSpreadsheet className="w-4 h-4 text-[#00E5FF]" />}
              onClick={state.onLoadDemoFormPdf}
            >
              Load Demo Fillable Form PDF (1-Tap Test)
            </ActionButton>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <StatusBadge tone="emerald">
                {state.acroFields.length} Interactive AcroForm Fields Detected
              </StatusBadge>
              <ActionButton
                variant="ghost"
                size="sm"
                onClick={state.onLoadDemoFormPdf}
              >
                Load Demo Form PDF
              </ActionButton>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {state.acroFields.map((field) => {
                const val = state.acroValues[field.name];
                if (field.type === 'checkbox') {
                  return (
                    <label
                      key={field.name}
                      className="flex items-center gap-3 min-h-[48px] rounded-xl border border-slate-800 bg-[#050816]/85 px-3.5 py-2 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(val)}
                        onChange={(e) =>
                          state.setAcroValues((prev) => ({
                            ...prev,
                            [field.name]: e.target.checked,
                          }))
                        }
                        className="w-5 h-5 rounded accent-[#00E5FF]"
                      />
                      <span className="text-sm font-mono text-slate-200 break-all">
                        {field.name}
                      </span>
                    </label>
                  );
                }

                if (field.type === 'dropdown' || field.type === 'radio') {
                  return (
                    <div key={field.name}>
                      <label
                        htmlFor={`acro-${field.name}`}
                        className="block text-xs font-mono text-slate-300 mb-1"
                      >
                        {field.name}
                      </label>
                      <select
                        id={`acro-${field.name}`}
                        value={String(val ?? '')}
                        onChange={(e) =>
                          state.setAcroValues((prev) => ({
                            ...prev,
                            [field.name]: e.target.value,
                          }))
                        }
                        className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                      >
                        {(field.options ?? []).map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                }

                return (
                  <div key={field.name}>
                    <label
                      htmlFor={`acro-${field.name}`}
                      className="block text-xs font-mono text-slate-300 mb-1"
                    >
                      {field.name}
                    </label>
                    <input
                      id={`acro-${field.name}`}
                      type="text"
                      value={String(val ?? '')}
                      onChange={(e) =>
                        state.setAcroValues((prev) => ({
                          ...prev,
                          [field.name]: e.target.value,
                        }))
                      }
                      placeholder={`Enter ${field.name}`}
                      className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3.5 py-2 text-sm text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                    />
                  </div>
                );
              })}
            </div>

            <label className="flex items-center gap-3 min-h-[44px] cursor-pointer select-none pt-1">
              <input
                type="checkbox"
                checked={state.acroFlatten}
                onChange={(e) => state.setAcroFlatten(e.target.checked)}
                className="w-5 h-5 rounded accent-[#00E5FF]"
              />
              <span className="text-sm text-slate-200">
                Flatten form permanently (locks filled text & checkboxes into static PDF content)
              </span>
            </label>
          </div>
        )}
      </div>
    );
  }

  if (activeToolId === 'autoTocMerge') {
    const tocPages = Math.max(1, Math.ceil(files.length / 24));
    let runningStart = tocPages + 1;
    const previewRows = files.map((f, i) => {
      const startPage = runningStart;
      runningStart += f.inspection.pageCount;
      return {
        index: i + 1,
        title: f.name.replace(/\.pdf$/i, ''),
        startPage,
        pageCount: f.inspection.pageCount,
      };
    });

    return (
      <div className="space-y-3">
        <p className="text-sm text-slate-300">
          Prepends an executive A4 Table of Contents page listing every queued document and its
          exact starting page number.
        </p>
        {files.length < 2 ? (
          <p className="text-xs text-amber-300">
            Load at least 2 PDF files (or tap &ldquo;Add 2nd Demo PDF&rdquo; above) to generate an
            Auto-TOC Merge.
          </p>
        ) : (
          <div className="rounded-xl border border-slate-800 bg-[#050816]/85 divide-y divide-slate-800/80">
            {previewRows.map((row) => (
              <div
                key={row.index}
                className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs sm:text-sm"
              >
                <span className="text-slate-200 truncate">
                  <span className="font-mono text-[#00E5FF] mr-2">
                    {String(row.index).padStart(2, '0')}.
                  </span>
                  {row.title}
                </span>
                <span className="font-mono tabular-nums text-slate-400 shrink-0">
                  Page {row.startPage} ({row.pageCount}p)
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return null;
};
