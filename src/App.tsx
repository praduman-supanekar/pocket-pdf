/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { LayoutShell } from './components/LayoutShell';
import { MetadataInspectorView } from './components/MetadataInspectorView';
import { PdfViewer } from './components/PdfViewer';
import { PipelineBuilder } from './components/PipelineBuilder';
import { PrivacyReceiptsView } from './components/PrivacyReceiptsView';
import { ToolsWorkbench } from './components/ToolsWorkbench';
import { ConfirmDialog } from './components/ui/ConfirmDialog';
import { ToastStack } from './components/ui/ToastStack';
import { createSamplePdf, inspectPdf } from './core/pdfEngine';
import { computeSha256 } from './core/privacyProof';
import type {
  LoadedPdfFile,
  NavSection,
  SessionReceiptEntry,
  ToastMessage,
  ToastTone,
} from './types/session';

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSection>('studio');
  const [toolFilter, setToolFilter] = useState('');
  const [files, setFiles] = useState<LoadedPdfFile[]>([]);
  const [sessionReceipts, setSessionReceipts] = useState<SessionReceiptEntry[]>([]);
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [confirmClearFilesOpen, setConfirmClearFilesOpen] = useState(false);
  const [confirmClearReceiptsOpen, setConfirmClearReceiptsOpen] = useState(false);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback((tone: ToastTone, title: string, detail?: string) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, tone, title, detail }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const handleAddFiles = useCallback(
    async (fileList: FileList) => {
      const loaded: LoadedPdfFile[] = [];
      for (const file of Array.from(fileList)) {
        try {
          const buffer = await file.arrayBuffer();
          const bytes = new Uint8Array(buffer);
          const [inspection, sha256] = await Promise.all([inspectPdf(bytes), computeSha256(bytes)]);
          loaded.push({
            id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: file.name,
            bytes,
            sha256,
            inspection,
            isDemo: false,
          });
        } catch {
          notify(
            'error',
            'Unreadable PDF',
            `"${file.name}" could not be parsed. Ensure it is an unencrypted PDF.`
          );
        }
      }
      if (loaded.length > 0) {
        setFiles((prev) => [...prev, ...loaded]);
        notify(
          'success',
          loaded.length === 1 ? 'PDF Loaded Locally' : `${loaded.length} PDFs Loaded Locally`,
          'Computed SHA-256 digest in memory · 0 bytes uploaded.'
        );
      }
    },
    [notify]
  );

  // Receive PDFs shared into PocketPDF via Android Web Share Target
  useEffect(() => {
    if (typeof window === 'undefined' || !('caches' in window)) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('shared') !== '1') return;

    void (async () => {
      try {
        const inbox = await caches.open('pocketpdf-share-inbox');
        const manifestRes = await inbox.match('./__shared_manifest__');
        if (!manifestRes) return;
        const keys = (await manifestRes.json()) as string[];
        const imported: LoadedPdfFile[] = [];

        for (const key of keys) {
          const fileRes = await inbox.match(key);
          if (!fileRes) continue;
          const rawName = fileRes.headers.get('X-PocketPDF-Filename');
          const name = rawName ? decodeURIComponent(rawName) : 'shared-document.pdf';
          const bytes = new Uint8Array(await fileRes.arrayBuffer());
          try {
            const [inspection, sha256] = await Promise.all([
              inspectPdf(bytes),
              computeSha256(bytes),
            ]);
            imported.push({
              id: `shared-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              name,
              bytes,
              sha256,
              inspection,
              isDemo: false,
            });
          } catch {
            // Skip unreadable shared entries
          }
          await inbox.delete(key);
        }

        await inbox.delete('./__shared_manifest__');
        if (imported.length > 0) {
          setFiles((prev) => [...prev, ...imported]);
          notify(
            'success',
            `Received ${imported.length} Shared PDF${imported.length > 1 ? 's' : ''}`,
            'Imported directly via Android Share Sheet · 0 bytes uploaded.'
          );
        }
      } finally {
        params.delete('shared');
        const cleanQuery = params.toString();
        const nextUrl = `${window.location.pathname}${cleanQuery ? `?${cleanQuery}` : ''}${window.location.hash}`;
        window.history.replaceState({}, '', nextUrl);
      }
    })();
  }, [notify]);

  const handleLoadDemo = useCallback(
    async (addSecond = false) => {
      setLoadingDemo(true);
      try {
        const variant = addSecond ? 'appendix' : 'brief';
        const pageCount = addSecond ? 2 : 4;
        const bytes = await createSamplePdf(variant, pageCount);
        const [inspection, sha256] = await Promise.all([inspectPdf(bytes), computeSha256(bytes)]);
        const demoFile: LoadedPdfFile = {
          id: `demo-${variant}-${Date.now()}`,
          name: addSecond ? 'Demo-Appendix.pdf' : 'Demo-Audit-Brief.pdf',
          bytes,
          sha256,
          inspection,
          isDemo: true,
        };
        setFiles((prev) => (addSecond ? [...prev, demoFile] : [demoFile]));
        notify(
          'success',
          addSecond ? '2nd Demo PDF Added' : 'Demo PDF Loaded',
          `${inspection.pageCount} pages generated in local memory for 1-tap testing.`
        );
      } catch {
        notify('error', 'Demo Generation Failed', 'Unable to generate sample PDF in memory.');
      } finally {
        setLoadingDemo(false);
      }
    },
    [notify]
  );

  const handleLoadCustomDemoPdfs = useCallback(
    async (items: Array<{ name: string; bytes: Uint8Array; isDemo: boolean }>) => {
      const prepared: LoadedPdfFile[] = [];
      for (const item of items) {
        const [inspection, sha256] = await Promise.all([
          inspectPdf(item.bytes),
          computeSha256(item.bytes),
        ]);
        prepared.push({
          id: `demo-custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: item.name,
          bytes: item.bytes,
          sha256,
          inspection,
          isDemo: item.isDemo,
        });
      }
      if (prepared.length > 0) {
        setFiles(prepared);
        notify(
          'success',
          prepared.length === 1 ? 'Demo PDF Loaded' : `${prepared.length} Demo PDFs Loaded`,
          'Generated 100% locally in memory for instant offline testing.'
        );
      }
    },
    [notify]
  );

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

  const handleChainOutput = useCallback(
    async (bytes: Uint8Array, name: string) => {
      const [inspection, sha256] = await Promise.all([inspectPdf(bytes), computeSha256(bytes)]);
      setFiles([
        {
          id: `chained-${Date.now()}`,
          name,
          bytes,
          sha256,
          inspection,
          isDemo: false,
        },
      ]);
      notify(
        'info',
        'Output Chained as Active Input',
        `"${name}" is ready for your next local operation.`
      );
    },
    [notify]
  );

  const handleRecordReceipt = useCallback((entry: SessionReceiptEntry) => {
    setSessionReceipts((prev) => [entry, ...prev]);
  }, []);

  const confirmClearFiles = () => {
    setFiles([]);
    setConfirmClearFilesOpen(false);
    notify('info', 'Session Cleared', 'All in-memory documents were removed from the active deck.');
  };

  const confirmClearReceipts = () => {
    setSessionReceipts([]);
    setConfirmClearReceiptsOpen(false);
    notify('info', 'Receipt History Cleared', 'Session SHA-256 history was cleared from memory.');
  };

  return (
    <>
      <LayoutShell
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        toolFilter={toolFilter}
        onToolFilterChange={setToolFilter}
        receiptCount={sessionReceipts.length}
        loadedFileCount={files.length}
      >
        {activeSection === 'studio' && (
          <ToolsWorkbench
            files={files}
            toolFilter={toolFilter}
            loadingDemo={loadingDemo}
            onAddFiles={handleAddFiles}
            onLoadDemo={handleLoadDemo}
            onLoadCustomDemoPdfs={handleLoadCustomDemoPdfs}
            onRemoveFile={handleRemoveFile}
            onMoveFile={handleMoveFile}
            onRequestClearSession={() => setConfirmClearFilesOpen(true)}
            onChainOutput={handleChainOutput}
            onRecordReceipt={handleRecordReceipt}
            onNotify={notify}
          />
        )}

        {activeSection === 'reader' && (
          <PdfViewer
            files={files}
            loadingDemo={loadingDemo}
            onAddFiles={handleAddFiles}
            onLoadDemo={handleLoadDemo}
            onNotify={notify}
          />
        )}

        {activeSection === 'pipeline' && (
          <PipelineBuilder
            files={files}
            loadingDemo={loadingDemo}
            onAddFiles={handleAddFiles}
            onLoadDemo={handleLoadDemo}
            onRemoveFile={handleRemoveFile}
            onMoveFile={handleMoveFile}
            onRequestClearSession={() => setConfirmClearFilesOpen(true)}
            onChainOutput={handleChainOutput}
            onRecordReceipt={handleRecordReceipt}
            onNotify={notify}
          />
        )}

        {activeSection === 'receipts' && (
          <PrivacyReceiptsView
            receipts={sessionReceipts}
            onGoToStudio={() => setActiveSection('studio')}
            onChainOutput={handleChainOutput}
            onClearReceipts={() => setConfirmClearReceiptsOpen(true)}
          />
        )}

        {activeSection === 'metadata' && (
          <MetadataInspectorView
            files={files}
            loadingDemo={loadingDemo}
            onAddFiles={handleAddFiles}
            onLoadDemo={handleLoadDemo}
            onRemoveFile={handleRemoveFile}
            onMoveFile={handleMoveFile}
            onRequestClearSession={() => setConfirmClearFilesOpen(true)}
            onChainOutput={handleChainOutput}
            onRecordReceipt={handleRecordReceipt}
            onNotify={notify}
          />
        )}
      </LayoutShell>

      <ToastStack toasts={toasts} onDismiss={dismissToast} />

      <ConfirmDialog
        open={confirmClearFilesOpen}
        title="Clear Active Session Files?"
        description="This removes all loaded PDFs from browser memory. Your original files on disk remain completely untouched."
        confirmLabel="Clear Session"
        cancelLabel="Cancel"
        destructive={true}
        onCancel={() => setConfirmClearFilesOpen(false)}
        onConfirm={confirmClearFiles}
      />

      <ConfirmDialog
        open={confirmClearReceiptsOpen}
        title="Clear Privacy Receipt History?"
        description="This removes all recorded SHA-256 session receipts and cached output previews from memory."
        confirmLabel="Clear History"
        cancelLabel="Keep Receipts"
        destructive={true}
        onCancel={() => setConfirmClearReceiptsOpen(false)}
        onConfirm={confirmClearReceipts}
      />
    </>
  );
}
