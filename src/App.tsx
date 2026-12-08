/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useState } from 'react';
import { FilePlus2, Layers, Terminal, Wrench } from 'lucide-react';
import { CliPwaView } from './components/CliPwaView';
import { type LoadedPdfFile } from './components/FileDeck';
import { PipelineBuilder } from './components/PipelineBuilder';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { ToolsWorkbench } from './components/ToolsWorkbench';
import { createSamplePdf, inspectPdf } from './core/pdfEngine';

type AppTab = 'tools' | 'pipelines' | 'cli';

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('tools');
  const [files, setFiles] = useState<LoadedPdfFile[]>([]);
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handleAddFiles = useCallback(async (fileList: FileList) => {
    setUploadError(null);
    const loaded: LoadedPdfFile[] = [];
    for (const file of Array.from(fileList)) {
      try {
        const buffer = await file.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        const inspection = await inspectPdf(bytes);
        loaded.push({
          id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          bytes,
          inspection,
        });
      } catch {
        setUploadError(`"${file.name}" is not a readable, unencrypted PDF file.`);
      }
    }
    if (loaded.length > 0) {
      setFiles((prev) => [...prev, ...loaded]);
    }
  }, []);

  const handleLoadDemo = useCallback(async (addSecond = false) => {
    setUploadError(null);
    setLoadingDemo(true);
    try {
      const variant = addSecond ? 'appendix' : 'brief';
      const pageCount = addSecond ? 2 : 4;
      const bytes = await createSamplePdf(variant, pageCount);
      const inspection = await inspectPdf(bytes);
      const demoFile: LoadedPdfFile = {
        id: `demo-${variant}-${Date.now()}`,
        name: addSecond ? 'pocketpdf-appendix-demo.pdf' : 'pocketpdf-audit-demo.pdf',
        bytes,
        inspection,
      };
      setFiles((prev) => (addSecond ? [...prev, demoFile] : [demoFile]));
    } catch {
      setUploadError('Failed to generate sample PDF in memory.');
    } finally {
      setLoadingDemo(false);
    }
  }, []);

  const handleRemoveFile = useCallback((id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
  }, []);

  const handleMoveFile = useCallback((index: number, direction: -1 | 1) => {
    setFiles((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  }, []);

  const handleClearAll = useCallback(() => {
    setFiles([]);
    setUploadError(null);
  }, []);

  const handleReplaceWithOutput = useCallback(async (bytes: Uint8Array, name: string) => {
    const inspection = await inspectPdf(bytes);
    setFiles([
      {
        id: `chained-${Date.now()}`,
        name,
        bytes,
        inspection,
      },
    ]);
  }, []);

  return (
    <div className="min-h-screen bg-[#050816] text-slate-100 flex flex-col overflow-x-clip">
      {/* Desktop & Mobile Top Navigation Bar (Strict 3-Zone Contract on Desktop, <=52px compact on Mobile) */}
      <header className="sticky top-0 z-30 h-[52px] md:h-16 border-b border-slate-800/80 bg-[#050816]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4 md:gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('tools')}
            className="text-lg font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0 font-['Outfit'] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-400"
          >
            Pocket<span className="text-cyan-400">PDF</span>
          </button>

          {/* Zone 2: Clean single-line navigation links (Desktop) */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            <button
              type="button"
              onClick={() => setActiveTab('tools')}
              aria-current={activeTab === 'tools' ? 'page' : undefined}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                activeTab === 'tools'
                  ? 'border-cyan-400 text-slate-50'
                  : 'border-transparent text-slate-400 hover:text-slate-100'
              }`}
            >
              PDF Tools
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('pipelines')}
              aria-current={activeTab === 'pipelines' ? 'page' : undefined}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                activeTab === 'pipelines'
                  ? 'border-cyan-400 text-slate-50'
                  : 'border-transparent text-slate-400 hover:text-slate-100'
              }`}
            >
              Batch Pipelines
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('cli')}
              aria-current={activeTab === 'cli' ? 'page' : undefined}
              className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                activeTab === 'cli'
                  ? 'border-cyan-400 text-slate-50'
                  : 'border-transparent text-slate-400 hover:text-slate-100'
              }`}
            >
              Termux CLI
            </button>
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              disabled={loadingDemo}
              onClick={() => {
                void handleLoadDemo(false);
                if (activeTab === 'cli') setActiveTab('tools');
              }}
              className="inline-flex items-center gap-2 min-h-[38px] md:min-h-[40px] px-3.5 md:px-4 rounded-lg border border-cyan-500/45 bg-cyan-500/15 text-cyan-200 font-semibold text-xs md:text-sm hover:bg-cyan-500/25 hover:text-cyan-100 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <FilePlus2 className="w-4 h-4 text-cyan-400" aria-hidden="true" />
              <span>{loadingDemo ? 'Loading...' : 'Load Demo PDF'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 pt-5 md:pt-8 pb-24 md:pb-12">
        {/* Subtle inline workspace trust line + Install button when available */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800/70">
          <p className="text-xs text-slate-400">
            100% Offline PDF Engine
            <span className="mx-2 text-slate-600" aria-hidden="true">
              ·
            </span>
            Zero Uploads
            <span className="mx-2 text-slate-600" aria-hidden="true">
              ·
            </span>
            SHA-256 Local Privacy Proof
            <span className="mx-2 text-slate-600" aria-hidden="true">
              ·
            </span>
            MIT Open Source
          </p>
          <PWAInstallButton />
        </div>

        {uploadError && (
          <div
            role="alert"
            className="mb-5 rounded-lg border border-rose-500/40 bg-rose-950/30 px-4 py-3 text-sm text-rose-200"
          >
            {uploadError}
          </div>
        )}

        {activeTab === 'tools' && (
          <ToolsWorkbench
            files={files}
            loadingDemo={loadingDemo}
            onAddFiles={handleAddFiles}
            onLoadDemo={handleLoadDemo}
            onRemoveFile={handleRemoveFile}
            onMoveFile={handleMoveFile}
            onClearAll={handleClearAll}
            onReplaceWithOutput={handleReplaceWithOutput}
          />
        )}

        {activeTab === 'pipelines' && (
          <PipelineBuilder
            files={files}
            loadingDemo={loadingDemo}
            onAddFiles={handleAddFiles}
            onLoadDemo={handleLoadDemo}
            onRemoveFile={handleRemoveFile}
            onMoveFile={handleMoveFile}
            onClearAll={handleClearAll}
          />
        )}

        {activeTab === 'cli' && <CliPwaView />}
      </main>

      {/* Quiet Desktop Footer */}
      <footer className="hidden md:block border-t border-slate-800/70 py-5 px-6 text-xs text-slate-500">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          <span>PocketPDF · MIT License · Copyright © 2026 Praduman Supanekar</span>
          <span>Pure TypeScript &amp; pdf-lib · Runs offline in browser &amp; Termux ARM64</span>
        </div>
      </footer>

      {/* Mobile Fixed Bottom Tab Bar (height 60px; total sticky 52+60=112px <= 15% of 844px) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-[60px] bg-[#0b1229]/95 backdrop-blur-md border-t border-slate-800 grid grid-cols-3"
      >
        <button
          type="button"
          onClick={() => setActiveTab('tools')}
          aria-current={activeTab === 'tools' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
            activeTab === 'tools' ? 'text-cyan-400' : 'text-slate-400'
          }`}
        >
          <Wrench className="w-5 h-5" aria-hidden="true" />
          <span>Tools</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('pipelines')}
          aria-current={activeTab === 'pipelines' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
            activeTab === 'pipelines' ? 'text-cyan-400' : 'text-slate-400'
          }`}
        >
          <Layers className="w-5 h-5" aria-hidden="true" />
          <span>Pipelines</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('cli')}
          aria-current={activeTab === 'cli' ? 'page' : undefined}
          className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
            activeTab === 'cli' ? 'text-cyan-400' : 'text-slate-400'
          }`}
        >
          <Terminal className="w-5 h-5" aria-hidden="true" />
          <span>CLI &amp; PWA</span>
        </button>
      </nav>

      <OfflineIndicator />
    </div>
  );
}
