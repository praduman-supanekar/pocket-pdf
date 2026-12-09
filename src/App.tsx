/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { CommandPalette } from './components/CommandPalette';
import { LayoutShell } from './components/LayoutShell';
import { ToolsWorkbench } from './components/ToolsWorkbench';
import { TOOLS, type ToolId } from './components/toolRegistry';
import { ConfirmDialog } from './components/ui/ConfirmDialog';
import { ToastStack } from './components/ui/ToastStack';
import { verifyMagicBytes } from './core/forensicsV3';
import {
  getFeatureById,
  type FeatureCategoryId,
  type FeatureRegistryItem,
} from './core/featureRegistry';
import { createSamplePdf, inspectPdf, type PdfInspection } from './core/pdfEngine';
import { computeSha256 } from './core/privacyProof';
import type { DomainSuperGroupId } from './core/uxArchitecture';
import { usePersonalization } from './hooks/usePersonalization';
import type {
  LoadedPdfFile,
  NavSection,
  SessionReceiptEntry,
  ToastMessage,
  ToastTone,
} from './types/session';

// Lazy-loaded heavy secondary workspaces to keep Android startup memory minimal
const FeatureCenterView = lazy(() =>
  import('./components/FeatureCenterView').then((m) => ({ default: m.FeatureCenterView }))
);
const PdfViewer = lazy(() =>
  import('./components/PdfViewer').then((m) => ({ default: m.PdfViewer }))
);
const PipelineBuilder = lazy(() =>
  import('./components/PipelineBuilder').then((m) => ({ default: m.PipelineBuilder }))
);
const PrivacyReceiptsView = lazy(() =>
  import('./components/PrivacyReceiptsView').then((m) => ({ default: m.PrivacyReceiptsView }))
);
const MetadataInspectorView = lazy(() =>
  import('./components/MetadataInspectorView').then((m) => ({ default: m.MetadataInspectorView }))
);

const SectionLoader = () => (
  <div
    role="status"
    className="rounded-2xl border border-slate-800/80 bg-[#0b1229]/75 p-8 text-center text-sm text-slate-400"
  >
    Loading workspace locally…
  </div>
);

const EMPTY_LOCKED_INSPECTION = (byteLength: number): PdfInspection => ({
  pageCount: 0,
  byteLength,
  metadata: {
    title: null,
    author: null,
    subject: null,
    creator: null,
    producer: null,
    keywords: null,
    creationDate: null,
    modificationDate: null,
  },
  pageDimensions: [],
});

async function parsePdfBytesSafely(
  bytes: Uint8Array,
  name: string,
  isDemo = false
): Promise<{ ok: true; file: LoadedPdfFile } | { ok: false; reason: string }> {
  const magic = verifyMagicBytes(bytes, name);
  if (!magic.isValidPdf) {
    return { ok: false, reason: magic.warning ?? `"${name}" is not a valid PDF document.` };
  }

  const sha256 = await computeSha256(bytes);
  try {
    const inspection = await inspectPdf(bytes);
    return {
      ok: true,
      file: {
        id: `${name}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name,
        bytes,
        sha256,
        inspection,
        isDemo,
        isEncrypted: false,
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    const hasEncryptDict = /\/Encrypt\b/.test(
      new TextDecoder('latin1').decode(bytes.subarray(0, Math.min(bytes.byteLength, 262144)))
    );
    if (/encrypt/i.test(msg) || hasEncryptDict) {
      return {
        ok: true,
        file: {
          id: `${name}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name,
          bytes,
          sha256,
          inspection: EMPTY_LOCKED_INSPECTION(bytes.byteLength),
          isDemo,
          isEncrypted: true,
        },
      };
    }
    return {
      ok: false,
      reason: `"${name}" has damaged PDF structure. Try repairing it in "Size Breakdown, Dedup & Repair" or verify the file.`,
    };
  }
}

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSection>('studio');
  const [studioMode, setStudioMode] = useState<'home' | 'tool'>('home');
  const [requestedToolId, setRequestedToolId] = useState<ToolId | null>(null);
  const [requestedCategoryId, setRequestedCategoryId] = useState<FeatureCategoryId | null>(null);
  const [requestedDomainGroupId, setRequestedDomainGroupId] = useState<DomainSuperGroupId | null>(
    null
  );
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [files, setFiles] = useState<LoadedPdfFile[]>([]);
  const [sessionReceipts, setSessionReceipts] = useState<SessionReceiptEntry[]>([]);
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [confirmClearFilesOpen, setConfirmClearFilesOpen] = useState(false);
  const [confirmPanicWipeOpen, setConfirmPanicWipeOpen] = useState(false);

  const {
    state: personalization,
    toggleFavorite,
    togglePinned,
    recordUsage,
    recordSearch,
    clearSearchHistory,
    savePipelineTemplate,
    deletePipelineTemplate,
    updatePreferences,
    createCollection,
    toggleInCollection,
    removeCollection,
  } = usePersonalization();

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

  // Global Ctrl+K / Cmd+K shortcut for Universal Command Palette
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Honor Android Home-Screen Shortcut deep links (?tool=piiRedactor / ?view=features / ?feature=...)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const viewParam = params.get('view') as NavSection | null;
    const toolParam = params.get('tool') as ToolId | null;
    const featureParam = params.get('feature');

    if (
      viewParam &&
      ['studio', 'features', 'reader', 'pipeline', 'receipts', 'metadata'].includes(viewParam)
    ) {
      setActiveSection(viewParam);
    }
    if (toolParam && TOOLS.some((t) => t.id === toolParam)) {
      setActiveSection('studio');
      setRequestedToolId(toolParam);
    }
    if (featureParam) {
      const feat = getFeatureById(featureParam);
      if (feat?.launchTarget.kind === 'tool') {
        setActiveSection('studio');
        setRequestedToolId(feat.launchTarget.toolId);
      } else if (feat?.launchTarget.kind === 'view') {
        setActiveSection(feat.launchTarget.section);
      }
    }
  }, []);

  const ingestFileArray = useCallback(
    async (incoming: File[]) => {
      const loaded: LoadedPdfFile[] = [];
      let encryptedCount = 0;

      for (const file of incoming) {
        try {
          const buffer = await file.arrayBuffer();
          const bytes = new Uint8Array(buffer);
          const parsed = await parsePdfBytesSafely(bytes, file.name, false);
          if (parsed.ok) {
            loaded.push(parsed.file);
            if (parsed.file.isEncrypted) encryptedCount += 1;
          } else {
            notify('error', 'Invalid or Unreadable File', parsed.reason);
          }
        } catch {
          notify('error', 'Read Error', `Unable to read "${file.name}" from local storage.`);
        }
      }

      if (loaded.length > 0) {
        setFiles((prev) => [...prev, ...loaded]);
        if (encryptedCount > 0) {
          setActiveSection('studio');
          setRequestedToolId('pdfSecurity');
          notify(
            'info',
            'Encrypted PDF Loaded Locally',
            'Routed to AES-256 Lock & Unlock — enter your authorized password to unlock.'
          );
        } else {
          notify(
            'success',
            loaded.length === 1 ? 'PDF Loaded Locally' : `${loaded.length} PDFs Loaded Locally`,
            'Magic-byte verified & SHA-256 hashed in memory · 0 bytes uploaded.'
          );
        }
      }
    },
    [notify]
  );

  const handleAddFiles = useCallback(
    async (fileList: FileList) => {
      await ingestFileArray(Array.from(fileList));
    },
    [ingestFileArray]
  );

  // OS File Handler API (launchQueue) when user taps "Open with PocketPDF"
  useEffect(() => {
    const win = window as unknown as {
      launchQueue?: {
        setConsumer: (
          cb: (params: { files?: Array<{ getFile: () => Promise<File> }> }) => void
        ) => void;
      };
    };
    if (!win.launchQueue?.setConsumer) return;
    win.launchQueue.setConsumer((launchParams) => {
      if (!launchParams.files || launchParams.files.length === 0) return;
      void (async () => {
        const openedFiles: File[] = [];
        for (const handle of launchParams.files!) {
          try {
            openedFiles.push(await handle.getFile());
          } catch {
            // Skip unreadable handle
          }
        }
        if (openedFiles.length > 0) {
          await ingestFileArray(openedFiles);
        }
      })();
    });
  }, [ingestFileArray]);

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
          const parsed = await parsePdfBytesSafely(bytes, name, false);
          if (parsed.ok) {
            imported.push(parsed.file);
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
          isEncrypted: false,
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
        const parsed = await parsePdfBytesSafely(item.bytes, item.name, item.isDemo);
        if (parsed.ok) {
          prepared.push(parsed.file);
        }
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
    setFiles((prev) => {
      const target = prev.find((f) => f.id === id);
      if (target) target.bytes.fill(0);
      return prev.filter((f) => f.id !== id);
    });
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
      const parsed = await parsePdfBytesSafely(bytes, name, false);
      if (!parsed.ok) {
        notify('error', 'Cannot Chain Output', parsed.reason);
        return;
      }
      setFiles([parsed.file]);
      if (parsed.file.isEncrypted) {
        setActiveSection('studio');
        setRequestedToolId('pdfSecurity');
        notify(
          'info',
          'Encrypted Output Chained as Active Input',
          `"${name}" is loaded in AES-256 Lock & Unlock ready for authorized decryption.`
        );
      } else {
        notify(
          'info',
          'Output Chained as Active Input',
          `"${name}" is ready for your next local operation.`
        );
      }
    },
    [notify]
  );

  const handleRecordReceipt = useCallback((entry: SessionReceiptEntry) => {
    setSessionReceipts((prev) => [entry, ...prev]);
  }, []);

  const confirmClearFiles = () => {
    for (const f of files) f.bytes.fill(0);
    setFiles([]);
    setConfirmClearFilesOpen(false);
    notify(
      'info',
      'Session Files Cleared',
      'Removed loaded PDFs and overwrote active app buffers. Original device files are untouched.'
    );
  };

  const handleClearReceiptsDirect = () => {
    for (const r of sessionReceipts) r.bytes.fill(0);
    setSessionReceipts([]);
    notify(
      'info',
      'Session Receipts Cleared',
      'Removed recorded integrity receipts from this session.'
    );
  };

  // Vault Session Wipe: overwrite active app TypedArray buffers, clear session state & Share Inbox cache
  const confirmPanicWipe = async () => {
    const fileCount = files.length;
    const receiptCount = sessionReceipts.length;
    for (const f of files) {
      f.bytes.fill(0);
    }
    for (const r of sessionReceipts) {
      r.bytes.fill(0);
    }
    setFiles([]);
    setSessionReceipts([]);
    setStudioMode('home');
    setConfirmPanicWipeOpen(false);

    if (typeof window !== 'undefined' && 'caches' in window) {
      try {
        await caches.delete('pocketpdf-share-inbox');
      } catch {
        // Cache Storage unavailable
      }
    }

    notify(
      'success',
      'Session Cleared',
      fileCount > 0 || receiptCount > 0
        ? `Cleared ${fileCount} PDF(s) and ${receiptCount} receipt(s) and overwrote active app buffers (original device files untouched).`
        : 'Cleared active session state and Share Inbox cache cleanly.'
    );
  };

  const handleSelectSection = useCallback(
    (section: NavSection) => {
      if (section === 'studio' && activeSection === 'studio') {
        setStudioMode('home');
      }
      setActiveSection(section);
    },
    [activeSection]
  );

  const handleBrowseDomainGroup = useCallback((groupId: DomainSuperGroupId) => {
    setRequestedDomainGroupId(groupId);
    setActiveSection('features');
  }, []);

  const handleLaunchFeature = useCallback(
    (item: FeatureRegistryItem) => {
      if (item.launchTarget.kind === 'tool') {
        setActiveSection('studio');
        setStudioMode('tool');
        setRequestedToolId(item.launchTarget.toolId);
        recordUsage(item.id, item.name);
      } else if (item.launchTarget.kind === 'view') {
        setActiveSection(item.launchTarget.section);
        recordUsage(item.id, item.name);
      }
    },
    [recordUsage]
  );

  const loadedTotalBytes = files.reduce((sum, f) => sum + f.bytes.byteLength, 0);

  return (
    <>
      <LayoutShell
        activeSection={activeSection}
        onSelectSection={handleSelectSection}
        onOpenCommandPalette={() => setCommandPaletteOpen(true)}
        loadedFileCount={files.length}
        loadedTotalBytes={loadedTotalBytes}
        receiptCount={sessionReceipts.length}
        preferences={personalization.preferences}
        onUpdatePreferences={updatePreferences}
        onRequestPanicWipe={() => setConfirmPanicWipeOpen(true)}
      >
        {activeSection === 'studio' && (
          <ToolsWorkbench
            files={files}
            studioMode={studioMode}
            onSetStudioMode={setStudioMode}
            personalization={personalization}
            requestedToolId={requestedToolId}
            onClearRequestedTool={() => setRequestedToolId(null)}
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
            onOpenFeatureCenter={() => setActiveSection('features')}
            onOpenCommandPalette={() => setCommandPaletteOpen(true)}
            onOpenPipeline={() => setActiveSection('pipeline')}
            onBrowseDomainGroup={handleBrowseDomainGroup}
            onLaunchFeature={handleLaunchFeature}
            onRecordFeatureUsage={recordUsage}
            favoriteIds={personalization.favorites}
            onToggleFavorite={toggleFavorite}
          />
        )}

        <Suspense fallback={<SectionLoader />}>
          {activeSection === 'features' && (
            <FeatureCenterView
              personalization={personalization}
              requestedCategoryId={requestedCategoryId}
              onClearRequestedCategory={() => setRequestedCategoryId(null)}
              requestedDomainGroupId={requestedDomainGroupId}
              onClearRequestedDomainGroup={() => setRequestedDomainGroupId(null)}
              onToggleFavorite={toggleFavorite}
              onTogglePinned={togglePinned}
              onCreateCollection={createCollection}
              onToggleInCollection={toggleInCollection}
              onRemoveCollection={removeCollection}
              onLaunchFeature={handleLaunchFeature}
              onOpenCommandPalette={() => setCommandPaletteOpen(true)}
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
              savedTemplates={personalization.savedPipelines}
              onSaveTemplate={savePipelineTemplate}
              onDeleteTemplate={deletePipelineTemplate}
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
              onGoToStudio={() => {
                setActiveSection('studio');
                setStudioMode('home');
              }}
              onChainOutput={handleChainOutput}
              onClearReceipts={handleClearReceiptsDirect}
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
        </Suspense>
      </LayoutShell>

      <CommandPalette
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        personalization={personalization}
        onLaunchFeature={handleLaunchFeature}
        onOpenFeatureCenter={() => setActiveSection('features')}
        onLoadDemo={() => void handleLoadDemo(false)}
        onRequestPanicWipe={() => setConfirmPanicWipeOpen(true)}
        onRecordSearch={recordSearch}
        onClearSearchHistory={clearSearchHistory}
        hasLoadedFiles={files.length > 0 || sessionReceipts.length > 0}
      />

      <ToastStack toasts={toasts} onDismiss={dismissToast} />

      <ConfirmDialog
        open={confirmClearFilesOpen}
        title="Clear Active Session Files?"
        description="Remove all loaded PDFs from this session and overwrite PocketPDF's active byte buffers."
        details={[
          `Clears ${files.length} loaded PDF file(s) from the active workspace`,
          'Overwrites active Uint8Array buffers before releasing references',
          'Your original PDF files on device storage remain completely untouched',
        ]}
        confirmLabel="Clear Session Files"
        cancelLabel="Cancel"
        destructive={true}
        onCancel={() => setConfirmClearFilesOpen(false)}
        onConfirm={confirmClearFiles}
      />

      <ConfirmDialog
        open={confirmPanicWipeOpen}
        title="Clear Session & Overwrite Active Buffers?"
        description="Immediately clears all loaded PDFs, integrity receipts, and Share Inbox cache from this PocketPDF session."
        details={[
          `Removes ${files.length} loaded PDF document(s) and ${sessionReceipts.length} session receipt(s)`,
          'Overwrites PocketPDF active Uint8Array buffers with zeros before releasing references',
          'Clears the pocketpdf-share-inbox cache if present',
          'Does NOT modify or delete your original files stored on your device',
        ]}
        honestNote="Browser security note: JavaScript overwrites PocketPDF's active typed-array buffers, but cannot guarantee physical RAM zeroization of JavaScript garbage-collector copies, browser-managed caches, or OS swap memory. Close the browser tab/app for maximum isolation."
        confirmLabel="Clear Session Now"
        cancelLabel="Cancel"
        destructive={true}
        onCancel={() => setConfirmPanicWipeOpen(false)}
        onConfirm={() => void confirmPanicWipe()}
      />
    </>
  );
}
