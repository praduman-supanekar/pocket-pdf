/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useState } from 'react';
import { LayoutShell } from './components/LayoutShell';
import { MetadataInspectorView } from './components/MetadataInspectorView';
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
            onRemoveFile={handleRemoveFile}
            onMoveFile={handleMoveFile}
            onRequestClearSession={() => setConfirmClearFilesOpen(true)}
            onChainOutput={handleChainOutput}
            onRecordReceipt={handleRecordReceipt}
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
