import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ChevronRight,
  Compass,
  FileImage,
  HelpCircle,
  Home,
  Play,
  Search,
  SlidersHorizontal,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  FEATURE_CATEGORY_MAP,
  getFeatureById,
  type FeatureRegistryItem,
} from '../core/featureRegistry';
import type { PersonalizationState } from '../core/personalization';
import {
  getDomainGroupForCategory,
  getRelatedFeatures,
  type DomainSuperGroupId,
} from '../core/uxArchitecture';
import {
  addBatesNumbering,
  addHeadersAndFooters,
  addPageNumbers,
  addWatermark,
  createBookletImposition,
  createNUpLayout,
  createSampleFormPdf,
  cropPages,
  deletePages,
  imagesToPdf,
  inspectAcroFormFields,
  inspectAndFillAcroForm,
  inspectAndScrubMetadata,
  inspectPdf,
  interleavePdfs,
  mergePdfs,
  mergeWithAutoToc,
  optimizePdf,
  parsePageRange,
  reorderPages,
  resizePages,
  rotatePdf,
  splitBookSpreads,
  splitByMaxSize,
  splitPdf,
  stampVisualSignature,
  type AcroFormFieldInfo,
  type BatesPosition,
  type ImageInput,
  type PageNumberPosition,
  type PageSizePreset,
  type PdfMetadata,
  type ScrubMetadataResult,
  type SplitBySizeChunk,
} from '../core/pdfEngine';
import { createPrivacyReceipt, formatBytes, type PrivacyReceipt } from '../core/privacyProof';
import type { LoadedPdfFile, SessionReceiptEntry, ToastTone } from '../types/session';
import { createDemoPngInputs, triggerPdfDownload } from '../utils/download';
import { ActiveFileDeck } from './ActiveFileDeck';
import { getFeatureIconComponent } from './featureIcons';
import { HeroDropzone } from './HeroDropzone';
import { HomeDashboard } from './HomeDashboard';
import { PrivacyReceiptPanel } from './PrivacyReceiptPanel';
import { SplitSizeResults } from './SplitSizeResults';
import { ToolsV2Panels } from './ToolsV2Panels';
import { ToolsV25Panels } from './ToolsV25Panels';
import { ToolsV3Panels, V3_TOOL_IDS } from './ToolsV3Panels';
import { ToolsV31Panels, V31_TOOL_IDS } from './ToolsV31Panels';
import { ToolsV32Panels, V32_TOOL_IDS } from './ToolsV32Panels';
import { ToolsV33Panels, V33_TOOL_IDS } from './ToolsV33Panels';
import { ToolsV34Panels, V34_TOOL_IDS } from './ToolsV34Panels';
import { ToolsV35Panels, V35_TOOL_IDS } from './ToolsV35Panels';
import { ToolsV40Panels, V40_TOOL_IDS } from './ToolsV40Panels';
import { ToolsV41Panels, V41_TOOL_IDS } from './ToolsV41Panels';
import { ToolsV42Panels, V42_TOOL_IDS } from './ToolsV42Panels';
import { ToolsV43Panels, V43_TOOL_IDS } from './ToolsV43Panels';
import {
  TOOLS,
  TOOL_CATEGORIES,
  V50_TOOL_IDS,
  V51_TOOL_IDS,
  V52_TOOL_IDS,
  V53_TOOL_IDS,
  type ToolCategoryId,
  type ToolId,
} from './toolRegistry';
import { ActionButton } from './ui/ActionButton';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { GlassCard } from './ui/GlassCard';
import { StatusBadge } from './ui/StatusBadge';

const ToolsV50Panels = React.lazy(() => import('./ToolsV50Panels'));
const ToolsV51Panels = React.lazy(() => import('./ToolsV51Panels'));
const ToolsV52Panels = React.lazy(() => import('./ToolsV52Panels'));
const ToolsV53Panels = React.lazy(() => import('./ToolsV53Panels'));

export { TOOLS, type ToolId } from './toolRegistry';

interface ToolsWorkbenchProps {
  files: LoadedPdfFile[];
  studioMode: 'home' | 'tool';
  onSetStudioMode: (mode: 'home' | 'tool') => void;
  personalization: PersonalizationState;
  requestedToolId?: ToolId | null;
  onClearRequestedTool?: () => void;
  loadingDemo: boolean;
  onAddFiles: (fileList: FileList) => void;
  onLoadDemo: (addSecond?: boolean) => void;
  onLoadCustomDemoPdfs: (items: Array<{ name: string; bytes: Uint8Array; isDemo: boolean }>) => Promise<void>;
  onRemoveFile: (id: string) => void;
  onMoveFile: (index: number, direction: -1 | 1) => void;
  onRequestClearSession: () => void;
  onChainOutput: (bytes: Uint8Array, name: string) => Promise<void>;
  onRecordReceipt: (entry: SessionReceiptEntry) => void;
  onNotify: (tone: ToastTone, title: string, detail?: string) => void;
  onOpenFeatureCenter?: () => void;
  onOpenCommandPalette?: () => void;
  onOpenPipeline?: () => void;
  onBrowseDomainGroup?: (groupId: DomainSuperGroupId) => void;
  onLaunchFeature?: (item: FeatureRegistryItem) => void;
  onRecordFeatureUsage?: (featureId: string, label: string) => void;
  favoriteIds?: string[];
  onToggleFavorite?: (featureId: string) => void;
}

interface ToolOutputState {
  bytes: Uint8Array;
  filename: string;
  receipt: PrivacyReceipt;
  extraNotes?: string[];
  scrubResult?: ScrubMetadataResult;
}

interface SplitSizeOutputState {
  baseName: string;
  maxBytes: number;
  durationMs: number;
  chunks: SplitBySizeChunk[];
}

const METADATA_LABELS: Array<{ key: keyof PdfMetadata; label: string }> = [
  { key: 'title', label: 'Title' },
  { key: 'author', label: 'Author' },
  { key: 'subject', label: 'Subject' },
  { key: 'creator', label: 'Creator App' },
  { key: 'producer', label: 'PDF Producer' },
  { key: 'keywords', label: 'Keywords' },
  { key: 'creationDate', label: 'Created At' },
  { key: 'modificationDate', label: 'Modified At' },
];

export const ToolsWorkbench: React.FC<ToolsWorkbenchProps> = ({
  files,
  studioMode,
  onSetStudioMode,
  personalization,
  requestedToolId,
  onClearRequestedTool,
  loadingDemo,
  onAddFiles,
  onLoadDemo,
  onLoadCustomDemoPdfs,
  onRemoveFile,
  onMoveFile,
  onRequestClearSession,
  onChainOutput,
  onRecordReceipt,
  onNotify,
  onOpenFeatureCenter,
  onOpenCommandPalette,
  onOpenPipeline,
  onBrowseDomainGroup,
  onLaunchFeature,
  onRecordFeatureUsage,
  favoriteIds = [],
  onToggleFavorite,
}) => {
  const [activeCategory, setActiveCategory] = useState<ToolCategoryId>('all');
  const [activeToolId, setActiveToolId] = useState<ToolId>('merge');
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [switcherQuery, setSwitcherQuery] = useState('');
  const [showHelpInfo, setShowHelpInfo] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<ToolOutputState | null>(null);
  const [splitSizeOutput, setSplitSizeOutput] = useState<SplitSizeOutputState | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  // V1 Tool states
  const [splitExpr, setSplitExpr] = useState('1-2');
  const [rotateDeg, setRotateDeg] = useState<90 | 180 | 270>(90);
  const [rotateScope, setRotateScope] = useState<'all' | 'range'>('all');
  const [rotateRangeExpr, setRotateRangeExpr] = useState('1');
  const [deleteSelected, setDeleteSelected] = useState<number[]>([]);
  const [pageOrder, setPageOrder] = useState<number[]>([]);
  const [wmText, setWmText] = useState('CONFIDENTIAL');
  const [wmOpacity, setWmOpacity] = useState(0.22);
  const [wmFontSize, setWmFontSize] = useState(48);
  const [wmAngle, setWmAngle] = useState(45);
  const [numPosition, setNumPosition] = useState<PageNumberPosition>('bottom-center');
  const [numFormat, setNumFormat] = useState<'page-of-total' | 'page-only' | 'dash-page'>(
    'page-of-total'
  );
  const [numFontSize, setNumFontSize] = useState(11);
  const [numStartAt, setNumStartAt] = useState(1);
  const [images, setImages] = useState<ImageInput[]>([]);

  // V2 Tool states
  const [headerLeft, setHeaderLeft] = useState('POCKETPDF CONFIDENTIAL');
  const [headerRight, setHeaderRight] = useState('Page {page} of {total}');
  const [footerLeft, setFooterLeft] = useState('Processed 100% Offline');
  const [footerRight, setFooterRight] = useState('');
  const [hfFontSize, setHfFontSize] = useState(10);

  const [batesPrefix, setBatesPrefix] = useState('EXHIBIT-');
  const [batesStart, setBatesStart] = useState(1);
  const [batesDigits, setBatesDigits] = useState(6);
  const [batesPosition, setBatesPosition] = useState<BatesPosition>('bottom-right');

  const [resizePreset, setResizePreset] = useState<PageSizePreset>('A4');

  const [cropTop, setCropTop] = useState(36);
  const [cropRight, setCropRight] = useState(36);
  const [cropBottom, setCropBottom] = useState(36);
  const [cropLeft, setCropLeft] = useState(36);

  const [nUpCount, setNUpCount] = useState<2 | 4>(2);
  const [reverseBackStack, setReverseBackStack] = useState(true);
  const [maxSizeKb, setMaxSizeKb] = useState(200);

  const [signaturePng, setSignaturePng] = useState<Uint8Array | null>(null);
  const [sigPageIndex, setSigPageIndex] = useState(0);
  const [sigPlacement, setSigPlacement] = useState<
    'bottom-right' | 'bottom-left' | 'bottom-center' | 'custom'
  >('bottom-right');
  const [sigWidth, setSigWidth] = useState(160);
  const [sigCustomX, setSigCustomX] = useState(360);
  const [sigCustomY, setSigCustomY] = useState(64);

  const [acroFields, setAcroFields] = useState<AcroFormFieldInfo[]>([]);
  const [acroValues, setAcroValues] = useState<Record<string, string | boolean>>({});
  const [acroFlatten, setAcroFlatten] = useState(false);
  const [acroLoading, setAcroLoading] = useState(false);

  const imgInputRef = useRef<HTMLInputElement>(null);
  const receiptRef = useRef<HTMLDivElement>(null);

  const primaryFile = files[0] ?? null;
  const totalPages = primaryFile?.inspection.pageCount ?? 0;

  const filteredTools = useMemo(() => {
    const q = switcherQuery.trim().toLowerCase();
    if (q) {
      return TOOLS.filter(
        (t) =>
          t.name.toLowerCase().includes(q) ||
          t.pillLabel.toLowerCase().includes(q) ||
          t.categoryLabel.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          (t.keywords ?? []).some((k) => k.toLowerCase().includes(q))
      );
    }
    if (activeCategory === 'all') return TOOLS;
    return TOOLS.filter((t) => t.category === activeCategory);
  }, [switcherQuery, activeCategory]);

  // Honor Command Palette / Android Shortcut / Feature Center / Encrypted PDF jump requests
  useEffect(() => {
    if (!requestedToolId) return;
    setActiveCategory('all');
    setActiveToolId(requestedToolId);
    onSetStudioMode('tool');
    setSwitcherOpen(false);
    setError(null);
    setOutput(null);
    setSplitSizeOutput(null);
    onClearRequestedTool?.();
  }, [requestedToolId, onClearRequestedTool, onSetStudioMode]);

  useEffect(() => {
    if ((output || splitSizeOutput) && receiptRef.current) {
      receiptRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [output, splitSizeOutput]);

  useEffect(() => {
    if (totalPages > 0) {
      setPageOrder(Array.from({ length: totalPages }, (_, i) => i));
      setDeleteSelected([]);
      setSplitExpr(totalPages >= 2 ? `1-${Math.min(2, totalPages)}` : '1');
      setSigPageIndex((prev) => Math.min(prev, totalPages - 1));
    } else {
      setPageOrder([]);
      setDeleteSelected([]);
      setSigPageIndex(0);
    }
  }, [primaryFile?.id, totalPages]);

  // Auto-inspect AcroForm fields when AcroForm tool is active and a PDF is loaded
  useEffect(() => {
    if (activeToolId !== 'acroForm' || !primaryFile) {
      return;
    }
    let cancelled = false;
    setAcroLoading(true);
    inspectAcroFormFields(primaryFile.bytes)
      .then((fields) => {
        if (cancelled) return;
        setAcroFields(fields);
        const initial: Record<string, string | boolean> = {};
        for (const f of fields) {
          if (f.type === 'checkbox') {
            initial[f.name] = Boolean(f.value);
          } else {
            initial[f.name] = String(f.value ?? '');
          }
        }
        setAcroValues(initial);
      })
      .catch(() => {
        if (!cancelled) {
          setAcroFields([]);
          setAcroValues({});
        }
      })
      .finally(() => {
        if (!cancelled) setAcroLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeToolId, primaryFile]);

  const activeTool = useMemo(
    () => TOOLS.find((t) => t.id === activeToolId) ?? TOOLS[0],
    [activeToolId]
  );

  const activeFeatureMeta = useMemo(
    () => getFeatureById(activeToolId),
    [activeToolId]
  );

  const activeDomainGroup = useMemo(() => {
    if (!activeFeatureMeta) return undefined;
    return getDomainGroupForCategory(activeFeatureMeta.categoryId);
  }, [activeFeatureMeta]);

  const activeCategoryMeta = useMemo(() => {
    if (!activeFeatureMeta) return undefined;
    return FEATURE_CATEGORY_MAP.get(activeFeatureMeta.categoryId);
  }, [activeFeatureMeta]);

  const relatedTools = useMemo(
    () => getRelatedFeatures(activeToolId, 4),
    [activeToolId]
  );

  const handleSelectTool = (toolId: ToolId) => {
    setActiveToolId(toolId);
    onSetStudioMode('tool');
    setSwitcherOpen(false);
    setShowHelpInfo(false);
    setError(null);
    setOutput(null);
    setSplitSizeOutput(null);
    const meta = TOOLS.find((t) => t.id === toolId);
    if (meta) {
      onRecordFeatureUsage?.(toolId, meta.name);
    }
  };

  const handleLoadDemoFormPdf = async () => {
    try {
      const formBytes = await createSampleFormPdf();
      await onChainOutput(formBytes, 'Demo-Fillable-Form.pdf');
      setError(null);
      setOutput(null);
    } catch {
      onNotify('error', 'Demo Form Failed', 'Unable to generate local demo AcroForm PDF.');
    }
  };

  const handleImageUpload = async (fileList: FileList) => {
    setError(null);
    const next: ImageInput[] = [];
    for (const file of Array.from(fileList)) {
      const mime =
        file.type === 'image/png' || file.name.toLowerCase().endsWith('.png')
          ? 'image/png'
          : file.type === 'image/jpeg' ||
              file.name.toLowerCase().endsWith('.jpg') ||
              file.name.toLowerCase().endsWith('.jpeg')
            ? 'image/jpeg'
            : null;
      if (!mime) {
        const msg = `Unsupported image "${file.name}". Please choose PNG or JPEG files.`;
        setError(msg);
        onNotify('error', 'Unsupported Image', msg);
        continue;
      }
      const buf = await file.arrayBuffer();
      next.push({
        bytes: new Uint8Array(buf),
        mimeType: mime,
        name: file.name,
      });
    }
    if (next.length > 0) {
      setImages((prev) => [...prev, ...next]);
      onNotify('info', `Added ${next.length} image${next.length > 1 ? 's' : ''}`);
    }
  };

  const handleLoadSampleImages = async () => {
    setError(null);
    const demoImgs = await createDemoPngInputs();
    setImages(demoImgs);
    onNotify('success', 'Demo PNGs Ready', 'Generated 2 local canvas PNGs (0 bytes uploaded).');
  };

  const moveImage = (index: number, dir: -1 | 1) => {
    setImages((prev) => {
      const target = index + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const toggleDeletePage = (idx: number) => {
    setDeleteSelected((prev) =>
      prev.includes(idx) ? prev.filter((p) => p !== idx) : [...prev, idx]
    );
  };

  const movePageOrder = (pos: number, dir: -1 | 1) => {
    setPageOrder((prev) => {
      const target = pos + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(pos, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const executeTool = async () => {
    setError(null);
    setOutput(null);
    setSplitSizeOutput(null);
    setRunning(true);
    const start = performance.now();

    try {
      const baseName = primaryFile
        ? primaryFile.name.replace(/\.pdf$/i, '')
        : 'pocketpdf-document';

      // Special multi-output branch for Split by Max Size
      if (activeToolId === 'splitBySize') {
        if (!primaryFile) throw new Error('Load a PDF document first.');
        const maxBytes = Math.round(maxSizeKb * 1024);
        const chunks = await splitByMaxSize(primaryFile.bytes, maxBytes);
        const durationMs = performance.now() - start;

        setSplitSizeOutput({
          baseName,
          maxBytes,
          durationMs,
          chunks,
        });

        // Record receipt for the first chunk in session ledger
        const firstChunk = chunks[0];
        if (firstChunk) {
          const receipt = await createPrivacyReceipt({
            operation: `Split by Max Size (${chunks.length} chunks ≤ ${formatBytes(maxBytes)})`,
            inputBuffers: [primaryFile.bytes],
            outputBuffer: firstChunk.bytes,
            durationMs,
            inputPageCount: primaryFile.inspection.pageCount,
            outputPageCount: firstChunk.pageCount,
          });
          onRecordReceipt({
            id: `receipt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            filename: `${baseName}-part-1.pdf`,
            bytes: firstChunk.bytes,
            receipt,
            extraNotes: [
              `Generated ${chunks.length} sequential chunk(s) targeting ≤ ${formatBytes(maxBytes)}.`,
            ],
          });
        }
        onNotify(
          'success',
          `Split into ${chunks.length} Chunk${chunks.length === 1 ? '' : 's'}`,
          `Processed locally in ${durationMs.toFixed(1)} ms · 0 bytes uploaded.`
        );
        return;
      }

      let resultBytes: Uint8Array;
      let filename = 'pocketpdf-output.pdf';
      let inputBuffers: Uint8Array[] = [];
      let inputPages: number | undefined;
      let extraNotes: string[] | undefined;
      let scrubResult: ScrubMetadataResult | undefined;

      switch (activeToolId) {
        case 'merge': {
          if (files.length < 2) {
            throw new Error(
              'Load at least 2 PDF files to merge. Tap "Add 2nd Demo PDF" above to test immediately.'
            );
          }
          inputBuffers = files.map((f) => f.bytes);
          inputPages = files.reduce((s, f) => s + f.inspection.pageCount, 0);
          resultBytes = await mergePdfs(inputBuffers);
          filename = `merged-${files.length}-files.pdf`;
          break;
        }
        case 'autoTocMerge': {
          if (files.length < 2) {
            throw new Error(
              'Load at least 2 PDF files to build an Auto-TOC Merge. Tap "Add 2nd Demo PDF" above.'
            );
          }
          inputBuffers = files.map((f) => f.bytes);
          inputPages = files.reduce((s, f) => s + f.inspection.pageCount, 0);
          const tocRes = await mergeWithAutoToc(
            files.map((f) => ({ name: f.name, bytes: f.bytes }))
          );
          resultBytes = tocRes.bytes;
          filename = `merged-with-toc-${files.length}-files.pdf`;
          extraNotes = [
            `Prepended ${tocRes.tocPageCount} Table of Contents page(s) indexing ${tocRes.entries.length} documents (${tocRes.totalPageCount} total pages).`,
          ];
          break;
        }
        case 'split': {
          if (!primaryFile) throw new Error('Load a PDF document first.');
          inputBuffers = [primaryFile.bytes];
          inputPages = primaryFile.inspection.pageCount;
          resultBytes = await splitPdf(primaryFile.bytes, splitExpr);
          filename = `${baseName}-split.pdf`;
          break;
        }
        case 'splitSpreads': {
          if (!primaryFile) throw new Error('Load a PDF document first.');
          inputBuffers = [primaryFile.bytes];
          inputPages = primaryFile.inspection.pageCount;
          resultBytes = await splitBookSpreads(primaryFile.bytes);
          filename = `${baseName}-single-pages.pdf`;
          break;
        }
        case 'interleave': {
          if (files.length < 2) {
            throw new Error(
              'Load 2 PDFs (Front stack + Back stack). Tap "Add 2nd Demo PDF" above to test.'
            );
          }
          inputBuffers = [files[0].bytes, files[1].bytes];
          inputPages = files[0].inspection.pageCount + files[1].inspection.pageCount;
          resultBytes = await interleavePdfs(files[0].bytes, files[1].bytes, reverseBackStack);
          filename = `interleaved-${baseName}.pdf`;
          extraNotes = [
            `Interleaved ${files[0].name} (${files[0].inspection.pageCount}p) with ${files[1].name} (${files[1].inspection.pageCount}p)${reverseBackStack ? ' (back stack reversed)' : ''}.`,
          ];
          break;
        }
        case 'rotate': {
          if (!primaryFile) throw new Error('Load a PDF document first.');
          inputBuffers = [primaryFile.bytes];
          inputPages = primaryFile.inspection.pageCount;
          const targetIndices =
            rotateScope === 'range'
              ? parsePageRange(rotateRangeExpr, primaryFile.inspection.pageCount)
              : undefined;
          resultBytes = await rotatePdf(primaryFile.bytes, rotateDeg, targetIndices);
          filename = `${baseName}-rotated-${rotateDeg}.pdf`;
          break;
        }
        case 'delete': {
          if (!primaryFile) throw new Error('Load a PDF document first.');
          inputBuffers = [primaryFile.bytes];
          inputPages = primaryFile.inspection.pageCount;
          resultBytes = await deletePages(primaryFile.bytes, deleteSelected);
          filename = `${baseName}-trimmed.pdf`;
          break;
        }
        case 'reorder': {
          if (!primaryFile) throw new Error('Load a PDF document first.');
          inputBuffers = [primaryFile.bytes];
          inputPages = primaryFile.inspection.pageCount;
          resultBytes = await reorderPages(primaryFile.bytes, pageOrder);
          filename = `${baseName}-reordered.pdf`;
          break;
        }
        case 'watermark': {
          if (!primaryFile) throw new Error('Load a PDF document first.');
          inputBuffers = [primaryFile.bytes];
          inputPages = primaryFile.inspection.pageCount;
          resultBytes = await addWatermark(primaryFile.bytes, {
            text: wmText,
            opacity: wmOpacity,
            fontSize: wmFontSize,
            angle: wmAngle,
          });
          filename = `${baseName}-watermarked.pdf`;
          break;
        }
        case 'visualSign': {
          if (!primaryFile) throw new Error('Load a PDF document first.');
          if (!signaturePng) {
            throw new Error(
              'Draw your signature in the pad and tap "Save Signature PNG" before stamping.'
            );
          }
          inputBuffers = [primaryFile.bytes];
          inputPages = primaryFile.inspection.pageCount;
          const pageDims = primaryFile.inspection.pageDimensions[sigPageIndex] ?? {
            width: 595,
            height: 842,
          };
          const drawH = Math.round((sigWidth / 560) * 180);
          let x: number | undefined;
          let y: number | undefined;
          if (sigPlacement === 'bottom-left') {
            x = 48;
            y = 56;
          } else if (sigPlacement === 'bottom-center') {
            x = Math.max(24, Math.round((pageDims.width - sigWidth) / 2));
            y = 56;
          } else if (sigPlacement === 'custom') {
            x = sigCustomX;
            y = sigCustomY;
          } else {
            x = Math.max(24, pageDims.width - sigWidth - 48);
            y = 56;
          }
          resultBytes = await stampVisualSignature(primaryFile.bytes, {
            signaturePngBytes: signaturePng,
            pageIndex: sigPageIndex,
            x,
            y,
            width: sigWidth,
            height: drawH,
          });
          filename = `${baseName}-signed-p${sigPageIndex + 1}.pdf`;
          extraNotes = [
            `Stamped visual (non-cryptographic) PNG signature onto page ${sigPageIndex + 1}.`,
          ];
          break;
        }
        case 'pageNumbers': {
          if (!primaryFile) throw new Error('Load a PDF document first.');
          inputBuffers = [primaryFile.bytes];
          inputPages = primaryFile.inspection.pageCount;
          resultBytes = await addPageNumbers(primaryFile.bytes, {
            position: numPosition,
            format: numFormat,
            fontSize: numFontSize,
            startAt: numStartAt,
          });
          filename = `${baseName}-numbered.pdf`;
          break;
        }
        case 'headersFooters': {
          if (!primaryFile) throw new Error('Load a PDF document first.');
          inputBuffers = [primaryFile.bytes];
          inputPages = primaryFile.inspection.pageCount;
          resultBytes = await addHeadersAndFooters(primaryFile.bytes, {
            headerLeft,
            headerRight,
            footerLeft,
            footerRight,
            fontSize: hfFontSize,
          });
          filename = `${baseName}-headers-footers.pdf`;
          break;
        }
        case 'batesNumbering': {
          if (!primaryFile) throw new Error('Load a PDF document first.');
          inputBuffers = [primaryFile.bytes];
          inputPages = primaryFile.inspection.pageCount;
          resultBytes = await addBatesNumbering(primaryFile.bytes, {
            prefix: batesPrefix,
            startNumber: batesStart,
            digits: batesDigits,
            position: batesPosition,
          });
          const firstStamp = `${batesPrefix}${String(batesStart).padStart(batesDigits, '0')}`;
          const lastStamp = `${batesPrefix}${String(batesStart + primaryFile.inspection.pageCount - 1).padStart(batesDigits, '0')}`;
          filename = `${baseName}-bates.pdf`;
          extraNotes = [`Stamped sequential Bates IDs: ${firstStamp} → ${lastStamp}.`];
          break;
        }
        case 'imagesToPdf': {
          if (images.length === 0) {
            throw new Error('Add at least one PNG or JPEG image (or load Demo PNGs).');
          }
          inputBuffers = images.map((i) => i.bytes);
          inputPages = images.length;
          resultBytes = await imagesToPdf(images);
          filename = `images-${images.length}-pages.pdf`;
          break;
        }
        case 'acroForm': {
          if (!primaryFile) throw new Error('Load a PDF document first.');
          inputBuffers = [primaryFile.bytes];
          inputPages = primaryFile.inspection.pageCount;
          const formRes = await inspectAndFillAcroForm(
            primaryFile.bytes,
            acroValues,
            acroFlatten
          );
          resultBytes = formRes.bytes;
          filename = `${baseName}-${acroFlatten ? 'filled-flattened' : 'filled'}.pdf`;
          extraNotes = [
            `Updated ${formRes.filledCount} of ${formRes.fieldsFound.length} AcroForm fields${formRes.flattened ? ' and flattened form permanently' : ''}.`,
          ];
          break;
        }
        case 'resizePages': {
          if (!primaryFile) throw new Error('Load a PDF document first.');
          inputBuffers = [primaryFile.bytes];
          inputPages = primaryFile.inspection.pageCount;
          resultBytes = await resizePages(primaryFile.bytes, resizePreset);
          filename = `${baseName}-${resizePreset.toLowerCase()}.pdf`;
          extraNotes = [`Standardized all pages proportionally onto ${resizePreset} sheets.`];
          break;
        }
        case 'cropPages': {
          if (!primaryFile) throw new Error('Load a PDF document first.');
          inputBuffers = [primaryFile.bytes];
          inputPages = primaryFile.inspection.pageCount;
          resultBytes = await cropPages(primaryFile.bytes, {
            top: cropTop,
            right: cropRight,
            bottom: cropBottom,
            left: cropLeft,
          });
          filename = `${baseName}-cropped.pdf`;
          extraNotes = [
            `Applied CropBox trim (T:${cropTop}pt, R:${cropRight}pt, B:${cropBottom}pt, L:${cropLeft}pt).`,
          ];
          break;
        }
        case 'nUpLayout': {
          if (!primaryFile) throw new Error('Load a PDF document first.');
          inputBuffers = [primaryFile.bytes];
          inputPages = primaryFile.inspection.pageCount;
          resultBytes = await createNUpLayout(primaryFile.bytes, nUpCount);
          filename = `${baseName}-${nUpCount}up.pdf`;
          break;
        }
        case 'booklet': {
          if (!primaryFile) throw new Error('Load a PDF document first.');
          inputBuffers = [primaryFile.bytes];
          inputPages = primaryFile.inspection.pageCount;
          resultBytes = await createBookletImposition(primaryFile.bytes);
          filename = `${baseName}-booklet.pdf`;
          extraNotes = [
            'Imposed pages for double-sided saddle-stitch printing (flip on short edge).',
          ];
          break;
        }
        case 'scrubMetadata': {
          if (!primaryFile) throw new Error('Load a PDF document first.');
          inputBuffers = [primaryFile.bytes];
          inputPages = primaryFile.inspection.pageCount;
          scrubResult = await inspectAndScrubMetadata(primaryFile.bytes);
          resultBytes = scrubResult.bytes;
          filename = `${baseName}-scrubbed.pdf`;
          extraNotes = [
            scrubResult.strippedFields.length > 0
              ? `Stripped ${scrubResult.strippedFields.length} metadata fields: ${scrubResult.strippedFields.join(', ')}.`
              : 'All metadata fields verified clean.',
          ];
          break;
        }
        case 'optimize': {
          if (!primaryFile) throw new Error('Load a PDF document first.');
          inputBuffers = [primaryFile.bytes];
          inputPages = primaryFile.inspection.pageCount;
          const opt = await optimizePdf(primaryFile.bytes);
          resultBytes = opt.bytes;
          filename = `${baseName}-optimized.pdf`;
          extraNotes = [
            `Object stream repacking: ${formatBytes(opt.beforeBytes)} → ${formatBytes(opt.afterBytes)} (${
              opt.savedBytes >= 0
                ? `saved ${formatBytes(opt.savedBytes)} / ${opt.savingsPercent}%`
                : `delta +${formatBytes(Math.abs(opt.savedBytes))}`
            }).`,
          ];
          break;
        }
        default: {
          return;
        }
      }

      const outInfo = await inspectPdf(resultBytes);
      const durationMs = performance.now() - start;
      const receipt = await createPrivacyReceipt({
        operation: activeTool.name,
        inputBuffers,
        outputBuffer: resultBytes,
        durationMs,
        inputPageCount: inputPages,
        outputPageCount: outInfo.pageCount,
      });

      const nextOut: ToolOutputState = {
        bytes: resultBytes,
        filename,
        receipt,
        extraNotes,
        scrubResult,
      };
      setOutput(nextOut);
      onRecordReceipt({
        id: `receipt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        filename,
        bytes: resultBytes,
        receipt,
        extraNotes,
      });
      onNotify(
        'success',
        `${activeTool.name} Complete`,
        `Processed locally in ${receipt.durationMs.toFixed(1)} ms · 0 bytes uploaded.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to process PDF.';
      setError(msg);
      onNotify('error', `${activeTool.name} Validation`, msg);
    } finally {
      setRunning(false);
    }
  };

  const handleRunClick = () => {
    if (activeToolId === 'delete') {
      if (!primaryFile) {
        setError('Load a PDF document first.');
        return;
      }
      if (deleteSelected.length === 0) {
        setError('Select at least one page to delete.');
        return;
      }
      if (deleteSelected.length >= totalPages) {
        setError('Cannot delete every page; at least one page must remain.');
        return;
      }
      setConfirmDeleteOpen(true);
      return;
    }
    void executeTool();
  };

  const showHeroEmpty =
    files.length === 0 &&
    activeToolId !== 'imagesToPdf' &&
    activeToolId !== 'markdownToPdf' &&
    activeToolId !== 'visualDiff' &&
    activeToolId !== 'tableExtractor' &&
    activeToolId !== 'blankDupCleaner' &&
    activeToolId !== 'regexStudio' &&
    activeToolId !== 'attachmentsVault' &&
    activeToolId !== 'batchZipProcessor' &&
    activeToolId !== 'cameraDocScanner' &&
    activeToolId !== 'recipeVault' &&
    activeToolId !== 'pageCanvasTemplates' &&
    activeToolId !== 'csvJsonToPdf' &&
    activeToolId !== 'acroFormMailMerge' &&
    activeToolId !== 'barcodeStamper' &&
    activeToolId !== 'qrBadgeMaker' &&
    activeToolId !== 'modernImageToPdf' &&
    activeToolId !== 'officeDocBuilder' &&
    activeToolId !== 'academicBuilder' &&
    activeToolId !== 'pdfLayersLab' &&
    activeToolId !== 'perspectiveDewarp' &&
    activeToolId !== 'smartBatchRenamer' &&
    activeToolId !== 'formCalcEngine' &&
    activeToolId !== 'legalExhibitBinder' &&
    activeToolId !== 'contractRiskHighlighter' &&
    activeToolId !== 'bilingualParallelBuilder' &&
    activeToolId !== 'extractiveSummarizer' &&
    activeToolId !== 'bilingualGlossaryTool' &&
    activeToolId !== 'multiPdfSearchIndexer' &&
    activeToolId !== 'merkleAuditPackager' &&
    activeToolId !== 'docRulesTaggerEngine' &&
    activeToolId !== 'htmlSnippetToPdf' &&
    activeToolId !== 'photoContactSheetPdf' &&
    activeToolId !== 'formFieldRenamerBulk' &&
    activeToolId !== 'structuralSchemaDiff' &&
    activeToolId !== 'corruptPdfSalvageRebuilder' &&
    activeToolId !== 'citationFootnoteExtractor' &&
    activeToolId !== 'invoiceReceiptFieldExtractor' &&
    activeToolId !== 'pageLabelNumberingStudio' &&
    activeToolId !== 'batchWatermarkStamperZip' &&
    activeToolId !== 'vectorLineGridNotebook' &&
    activeToolId !== 'keywordRegexRedactionAudit' &&
    activeToolId !== 'formCheckboxRadioMatrix' &&
    activeToolId !== 'qrContactEventPdfCard' &&
    activeToolId !== 'studyFlashcardsPdfBuilder' &&
    activeToolId !== 'pdfMacroWorkflowRunner' &&
    activeToolId !== 'batchPdfMergerCoverDivider' &&
    activeToolId !== 'pdfPageGridThumbnailSheet' &&
    activeToolId !== 'legalRedlineClauseComparer' &&
    activeToolId !== 'pdfDigitalEvidencePackager' &&
    activeToolId !== 'businessProposalBriefBuilder' &&
    activeToolId !== 'resumeStructuredPdfBuilder' &&
    activeToolId !== 'meetingMinutesActionPdf' &&
    activeToolId !== 'pdfMetadataBatchScrubberZip' &&
    activeToolId !== 'offlineQrBatchCsvSheet';

  if (studioMode === 'home') {
    return (
      <HomeDashboard
        files={files}
        loadingDemo={loadingDemo}
        personalization={personalization}
        onAddFiles={onAddFiles}
        onLoadDemo={onLoadDemo}
        onRemoveFile={onRemoveFile}
        onMoveFile={onMoveFile}
        onRequestClearSession={onRequestClearSession}
        onOpenCommandPalette={() => onOpenCommandPalette?.()}
        onLaunchFeature={(item) => {
          if (onLaunchFeature) {
            onLaunchFeature(item);
          } else if (item.launchTarget.kind === 'tool') {
            handleSelectTool(item.launchTarget.toolId);
          }
        }}
        onBrowseDomainGroup={(groupId) => {
          if (onBrowseDomainGroup) onBrowseDomainGroup(groupId);
          else onOpenFeatureCenter?.();
        }}
        onOpenFeatureCenter={() => onOpenFeatureCenter?.()}
        onOpenPipeline={() => onOpenPipeline?.()}
        onToggleFavorite={(featureId) => onToggleFavorite?.(featureId)}
      />
    );
  }

  return (
    <div className="space-y-5 min-w-0">
      {/* Focused Workspace Breadcrumb & Quick Tool Switcher Bar */}
      <nav
        aria-label="Tool workspace breadcrumb"
        className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-slate-800/80"
      >
        <ol className="flex flex-wrap items-center gap-1.5 text-xs text-slate-400 min-w-0">
          <li>
            <button
              type="button"
              onClick={() => onSetStudioMode('home')}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-2 rounded-lg text-slate-300 hover:text-[#00E5FF] hover:bg-slate-800/60 transition-colors font-medium"
            >
              <Home className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Home</span>
            </button>
          </li>
          {activeDomainGroup && (
            <>
              <li aria-hidden="true">
                <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onBrowseDomainGroup?.(activeDomainGroup.id)}
                  className="min-h-[36px] px-1.5 rounded-lg hover:text-[#00E5FF] transition-colors truncate max-w-[160px]"
                >
                  {activeDomainGroup.shortName}
                </button>
              </li>
            </>
          )}
          {activeCategoryMeta && (
            <>
              <li aria-hidden="true" className="hidden sm:inline">
                <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
              </li>
              <li className="hidden sm:inline text-slate-400 truncate max-w-[180px]">
                {activeCategoryMeta.name}
              </li>
            </>
          )}
          <li aria-hidden="true">
            <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
          </li>
          <li aria-current="page" className="font-semibold text-slate-100 truncate max-w-[220px]">
            {activeTool.name}
          </li>
        </ol>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setSwitcherOpen((prev) => !prev)}
            aria-expanded={switcherOpen}
            className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap ${
              switcherOpen
                ? 'border-[#00E5FF]/55 bg-[#00E5FF]/12 text-[#00E5FF]'
                : 'border-slate-700/85 bg-[#0b1229]/85 text-slate-200 hover:border-[#00E5FF]/50'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Switch Tool</span>
          </button>
          {onOpenFeatureCenter && (
            <button
              type="button"
              onClick={onOpenFeatureCenter}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-slate-700/85 bg-[#050816]/85 text-xs font-medium text-slate-300 hover:border-[#00E5FF]/50 hover:text-[#00E5FF] transition-colors whitespace-nowrap"
            >
              <Compass className="w-3.5 h-3.5 text-[#00E5FF]" aria-hidden="true" />
              <span className="hidden sm:inline">Feature Center</span>
              <span className="sm:hidden">All Tools</span>
            </button>
          )}
        </div>
      </nav>

      {/* Collapsible Compact Tool Switcher (Progressive Disclosure — replaces 156-chip wall) */}
      {switcherOpen && (
        <GlassCard role="region" aria-label="Quick Tool Switcher" padding="sm" className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="relative flex-1 max-w-md">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={switcherQuery}
                onChange={(e) => setSwitcherQuery(e.target.value)}
                placeholder={`Filter all ${TOOLS.length} Studio tools...`}
                aria-label="Filter studio tools"
                className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-slate-700 bg-[#050816] text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 focus:border-[#00E5FF] focus:outline-none"
              />
            </div>

            {!switcherQuery.trim() && (
              <div role="group" aria-label="Tool category filter" className="flex flex-wrap gap-1.5">
                {TOOL_CATEGORIES.map((cat) => {
                  const selected = activeCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setActiveCategory(cat.id)}
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                        selected
                          ? 'border-[#00E5FF] bg-[#00E5FF] text-[#050816] font-semibold'
                          : 'border-slate-700/80 bg-[#050816] text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {filteredTools.length === 0 ? (
            <p className="text-xs text-slate-400 py-2">
              No tools match &ldquo;{switcherQuery}&rdquo;. Try Merge, Compress, Redact, or Sign.
            </p>
          ) : (
            <div
              role="tablist"
              aria-label="PDF tools"
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2 max-h-64 overflow-y-auto pr-1"
            >
              {filteredTools.map((tool) => {
                const Icon = tool.icon;
                const isActive = tool.id === activeToolId;
                return (
                  <button
                    key={tool.id}
                    role="tab"
                    type="button"
                    aria-selected={isActive}
                    onClick={() => handleSelectTool(tool.id)}
                    className={`flex items-center gap-2.5 min-h-[42px] px-3 rounded-xl text-xs font-medium border transition-colors text-left min-w-0 ${
                      isActive
                        ? 'border-[#00E5FF]/60 bg-[#00E5FF]/15 text-[#00E5FF]'
                        : 'border-slate-800 bg-[#050816]/85 text-slate-300 hover:border-slate-700 hover:text-slate-100'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{tool.name}</span>
                  </button>
                );
              })}
            </div>
          )}
        </GlassCard>
      )}

      {/* Contextual Dropzone when no file is loaded for file-requiring tools */}
      {showHeroEmpty ? (
        <HeroDropzone
          loadingDemo={loadingDemo}
          onAddFiles={onAddFiles}
          onLoadDemo={() => onLoadDemo(false)}
          onJumpToImages={() => handleSelectTool('imagesToPdf')}
        />
      ) : null}

      {/* Active Workspace (Shown when a file is loaded OR in Images -> PDF mode) */}
      {!showHeroEmpty && (
        <div className="space-y-5">
          {activeToolId === 'imagesToPdf' ? (
            <GlassCard padding="md" className="space-y-4">
              <input
                ref={imgInputRef}
                type="file"
                accept="image/png,image/jpeg,.png,.jpg,.jpeg"
                multiple
                onChange={(e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    void handleImageUpload(e.target.files);
                    e.target.value = '';
                  }
                }}
                className="sr-only"
                aria-label="Upload PNG or JPEG images"
              />
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h2 className="text-base font-semibold text-slate-100">Image Queue (PNG / JPG)</h2>
                  <p className="text-sm text-slate-400">
                    Each image is auto-oriented (portrait or landscape A4) and embedded locally.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <ActionButton
                    variant="secondary"
                    size="md"
                    icon={<Upload className="w-4 h-4 text-[#00E5FF]" />}
                    onClick={() => imgInputRef.current?.click()}
                  >
                    Choose Images
                  </ActionButton>
                  <ActionButton
                    variant="secondary"
                    size="md"
                    icon={<FileImage className="w-4 h-4 text-emerald-400" />}
                    onClick={handleLoadSampleImages}
                  >
                    Load Demo PNGs
                  </ActionButton>
                </div>
              </div>

              {images.length > 0 && (
                <div className="rounded-xl border border-slate-800/90 bg-[#050816]/75 divide-y divide-slate-800/80">
                  <div className="flex items-center justify-between px-4 py-2.5 text-xs text-slate-400">
                    <span className="font-mono tabular-nums">
                      {images.length} {images.length === 1 ? 'image' : 'images'} ·{' '}
                      {formatBytes(images.reduce((s, img) => s + img.bytes.byteLength, 0))}
                    </span>
                    <button
                      type="button"
                      onClick={() => setImages([])}
                      className="min-h-[36px] px-2 text-slate-400 hover:text-rose-400 transition-colors"
                    >
                      Clear images
                    </button>
                  </div>
                  {images.map((img, idx) => (
                    <div
                      key={`${img.name ?? 'img'}-${idx}`}
                      className="flex items-center justify-between gap-3 px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-100 truncate">
                          {img.name ?? `Image ${idx + 1}`}
                        </p>
                        <p className="text-xs text-slate-400 font-mono tabular-nums">
                          {img.mimeType === 'image/png' ? 'PNG' : 'JPEG'} ·{' '}
                          {formatBytes(img.bytes.byteLength)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveImage(idx, -1)}
                          aria-label={`Move ${img.name ?? `Image ${idx + 1}`} up`}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-100 disabled:opacity-30"
                        >
                          <ArrowUp className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === images.length - 1}
                          onClick={() => moveImage(idx, 1)}
                          aria-label={`Move ${img.name ?? `Image ${idx + 1}`} down`}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-100 disabled:opacity-30"
                        >
                          <ArrowDown className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                          aria-label={`Remove ${img.name ?? `Image ${idx + 1}`}`}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-400"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </GlassCard>
          ) : activeToolId === 'markdownToPdf' || activeToolId === 'cameraDocScanner' ? null : (
            <ActiveFileDeck
              files={files}
              multiFile={Boolean(activeTool.multiFile)}
              loadingDemo={loadingDemo}
              onAddFiles={onAddFiles}
              onLoadDemo={onLoadDemo}
              onRemoveFile={onRemoveFile}
              onMoveFile={onMoveFile}
              onRequestClearSession={onRequestClearSession}
            />
          )}

          {/* Active Tool Control Panel */}
          <GlassCard
            role="region"
            aria-label={`${activeTool.name} Settings`}
            className="space-y-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-slate-800/80">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                  <span>{activeTool.categoryLabel}</span>
                  {activeFeatureMeta && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {activeFeatureMeta.inputFormats.join('/')} → {activeFeatureMeta.outputFormats.join('/')}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{activeFeatureMeta.requiredEngine}</span>
                    </>
                  )}
                </div>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-50">{activeTool.name}</h1>
                <p className="text-sm text-slate-400">{activeTool.description}</p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {onToggleFavorite && (
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(activeToolId)}
                    aria-label={`${favoriteIds.includes(activeToolId) ? 'Remove favorite' : 'Favorite'} ${activeTool.name}`}
                    aria-pressed={favoriteIds.includes(activeToolId)}
                    className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border transition-colors ${
                      favoriteIds.includes(activeToolId)
                        ? 'border-amber-400/50 bg-amber-500/12 text-amber-300'
                        : 'border-slate-700 bg-[#050816] text-slate-400 hover:text-amber-300'
                    }`}
                  >
                    <Star
                      className={`w-4 h-4 ${favoriteIds.includes(activeToolId) ? 'fill-amber-300' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowHelpInfo((prev) => !prev)}
                  aria-expanded={showHelpInfo}
                  aria-label={`Help and format info for ${activeTool.name}`}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-slate-700 bg-[#050816] text-xs font-medium text-slate-300 hover:border-[#00E5FF]/50"
                >
                  <HelpCircle className="w-3.5 h-3.5 text-[#00E5FF]" aria-hidden="true" />
                  <span>Help</span>
                </button>
              </div>
            </div>

            {showHelpInfo && (
              <div className="rounded-xl border border-slate-800 bg-[#050816]/85 p-3.5 text-xs text-slate-300 space-y-1.5">
                <p className="font-semibold text-slate-100">
                  Local Execution Details ({activeFeatureMeta?.requiredEngine ?? 'pdf-lib'})
                </p>
                <p>
                  All processing occurs deterministically inside local device RAM with zero network uploads.
                </p>
                {activeFeatureMeta?.helpTips && activeFeatureMeta.helpTips.length > 0 && (
                  <ul className="list-disc list-inside text-slate-400 space-y-0.5">
                    {activeFeatureMeta.helpTips.map((tip, i) => (
                      <li key={i}>{tip}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {activeToolId === 'merge' && (
              <div className="space-y-2 text-sm text-slate-300">
                <p>
                  PDFs merge top-to-bottom in the exact sequence listed in the Active File Deck.
                </p>
                {files.length < 2 && (
                  <p className="text-amber-300 text-xs">
                    Load at least 2 PDF files (or tap &ldquo;Add 2nd Demo PDF&rdquo;) to merge.
                  </p>
                )}
              </div>
            )}

            {activeToolId === 'split' && (
              <div className="space-y-4">
                <div>
                  <label htmlFor="split-range" className="block text-sm font-medium text-slate-200">
                    Page Range Expression
                  </label>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Comma-separated pages or ranges (example:{' '}
                    <span className="font-mono text-cyan-300">1-2, 4</span>). Document has{' '}
                    <span className="font-mono tabular-nums text-slate-200">{totalPages}</span>{' '}
                    pages.
                  </p>
                  <input
                    id="split-range"
                    type="text"
                    value={splitExpr}
                    onChange={(e) => {
                      setSplitExpr(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="1-3, 5"
                    className="mt-2 w-full sm:max-w-sm min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3.5 py-2 text-sm font-mono text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                  />
                </div>
                {totalPages > 1 && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setSplitExpr(`1-${Math.ceil(totalPages / 2)}`)}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-700 bg-[#050816] text-xs font-medium text-slate-200 hover:border-[#00E5FF]/60 hover:text-[#00E5FF]"
                    >
                      First half (1–{Math.ceil(totalPages / 2)})
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSplitExpr(
                          Array.from({ length: totalPages }, (_, i) => i + 1)
                            .filter((n) => n % 2 === 1)
                            .join(', ')
                        )
                      }
                      className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-700 bg-[#050816] text-xs font-medium text-slate-200 hover:border-[#00E5FF]/60 hover:text-[#00E5FF]"
                    >
                      Odd pages
                    </button>
                    <button
                      type="button"
                      onClick={() => setSplitExpr(`${totalPages}`)}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-700 bg-[#050816] text-xs font-medium text-slate-200 hover:border-[#00E5FF]/60 hover:text-[#00E5FF]"
                    >
                      Last page only
                    </button>
                  </div>
                )}
              </div>
            )}

            {activeToolId === 'rotate' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div>
                  <span className="block text-sm font-medium text-slate-200 mb-2">
                    Clockwise Angle
                  </span>
                  <div className="inline-flex rounded-xl border border-slate-800 bg-[#050816] p-1 gap-1">
                    {([90, 180, 270] as const).map((deg) => (
                      <button
                        key={deg}
                        type="button"
                        onClick={() => setRotateDeg(deg)}
                        className={`min-h-[44px] px-4 rounded-lg text-sm font-mono font-semibold transition-colors ${
                          rotateDeg === deg
                            ? 'bg-[#00E5FF] text-[#050816]'
                            : 'text-slate-300 hover:text-slate-100'
                        }`}
                      >
                        {deg}°
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-sm font-medium text-slate-200 mb-2">
                    Target Pages
                  </span>
                  <div className="inline-flex rounded-xl border border-slate-800 bg-[#050816] p-1 gap-1">
                    <button
                      type="button"
                      onClick={() => setRotateScope('all')}
                      className={`min-h-[44px] px-3.5 rounded-lg text-sm font-medium transition-colors ${
                        rotateScope === 'all'
                          ? 'bg-[#00E5FF] text-[#050816] font-semibold'
                          : 'text-slate-300 hover:text-slate-100'
                      }`}
                    >
                      All Pages
                    </button>
                    <button
                      type="button"
                      onClick={() => setRotateScope('range')}
                      className={`min-h-[44px] px-3.5 rounded-lg text-sm font-medium transition-colors ${
                        rotateScope === 'range'
                          ? 'bg-[#00E5FF] text-[#050816] font-semibold'
                          : 'text-slate-300 hover:text-slate-100'
                      }`}
                    >
                      Specific Pages
                    </button>
                  </div>
                  {rotateScope === 'range' && (
                    <input
                      type="text"
                      aria-label="Pages to rotate"
                      value={rotateRangeExpr}
                      onChange={(e) => setRotateRangeExpr(e.target.value)}
                      placeholder="e.g. 1, 3-4"
                      className="mt-3 w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3.5 py-2 text-sm font-mono text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                    />
                  )}
                </div>
              </div>
            )}

            {activeToolId === 'delete' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-medium text-slate-200">
                    Tap pages to mark for removal
                  </span>
                  <span className="text-xs font-mono tabular-nums text-slate-400">
                    {deleteSelected.length} selected ·{' '}
                    {Math.max(0, totalPages - deleteSelected.length)} remaining
                  </span>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                  {Array.from({ length: totalPages }, (_, idx) => {
                    const marked = deleteSelected.includes(idx);
                    return (
                      <button
                        key={idx}
                        type="button"
                        aria-pressed={marked}
                        onClick={() => toggleDeletePage(idx)}
                        className={`min-h-[48px] rounded-xl border text-sm font-mono font-medium transition-colors ${
                          marked
                            ? 'border-rose-500 bg-rose-500/18 text-rose-200 line-through'
                            : 'border-slate-700 bg-[#050816] text-slate-200 hover:border-[#00E5FF]/60'
                        }`}
                      >
                        P{idx + 1}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {activeToolId === 'reorder' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-medium text-slate-200">Output Page Sequence</span>
                  {pageOrder.length > 1 && (
                    <div className="flex items-center gap-2">
                      <ActionButton
                        variant="secondary"
                        size="sm"
                        onClick={() => setPageOrder((prev) => [...prev].reverse())}
                      >
                        Reverse Order
                      </ActionButton>
                      <ActionButton
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          setPageOrder(Array.from({ length: totalPages }, (_, i) => i))
                        }
                      >
                        Reset
                      </ActionButton>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {pageOrder.map((origIdx, pos) => (
                    <div
                      key={`${origIdx}-${pos}`}
                      className="flex items-center justify-between rounded-xl border border-slate-800 bg-[#050816]/85 px-3 py-2"
                    >
                      <span className="text-sm font-mono tabular-nums text-slate-200">
                        #{pos + 1} → P{origIdx + 1}
                      </span>
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          disabled={pos === 0}
                          onClick={() => movePageOrder(pos, -1)}
                          aria-label={`Move Page ${origIdx + 1} earlier`}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-[#00E5FF] disabled:opacity-30"
                        >
                          <ArrowLeft className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={pos === pageOrder.length - 1}
                          onClick={() => movePageOrder(pos, 1)}
                          aria-label={`Move Page ${origIdx + 1} later`}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-400 hover:text-[#00E5FF] disabled:opacity-30"
                        >
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeToolId === 'watermark' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div className="sm:col-span-2">
                  <label htmlFor="wm-text" className="block text-sm font-medium text-slate-200">
                    Watermark Text
                  </label>
                  <input
                    id="wm-text"
                    type="text"
                    value={wmText}
                    onChange={(e) => setWmText(e.target.value)}
                    placeholder="CONFIDENTIAL"
                    className="mt-1.5 w-full sm:max-w-md min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3.5 py-2 text-sm text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-sm">
                    <label htmlFor="wm-opacity" className="font-medium text-slate-200">
                      Opacity
                    </label>
                    <span className="font-mono tabular-nums text-[#00E5FF]">
                      {Math.round(wmOpacity * 100)}%
                    </span>
                  </div>
                  <input
                    id="wm-opacity"
                    type="range"
                    min={0.08}
                    max={0.7}
                    step={0.02}
                    value={wmOpacity}
                    onChange={(e) => setWmOpacity(Number(e.target.value))}
                    className="mt-2.5 w-full accent-[#00E5FF]"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between text-sm">
                    <label htmlFor="wm-size" className="font-medium text-slate-200">
                      Font Size
                    </label>
                    <span className="font-mono tabular-nums text-[#00E5FF]">{wmFontSize} pt</span>
                  </div>
                  <input
                    id="wm-size"
                    type="range"
                    min={20}
                    max={96}
                    step={2}
                    value={wmFontSize}
                    onChange={(e) => setWmFontSize(Number(e.target.value))}
                    className="mt-2.5 w-full accent-[#00E5FF]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <span className="block text-sm font-medium text-slate-200 mb-2">Angle</span>
                  <div className="inline-flex rounded-xl border border-slate-800 bg-[#050816] p-1 gap-1">
                    {[-45, 0, 30, 45].map((ang) => (
                      <button
                        key={ang}
                        type="button"
                        onClick={() => setWmAngle(ang)}
                        className={`min-h-[44px] px-3.5 rounded-lg text-sm font-mono font-medium transition-colors ${
                          wmAngle === ang
                            ? 'bg-[#00E5FF] text-[#050816] font-semibold'
                            : 'text-slate-300 hover:text-slate-100'
                        }`}
                      >
                        {ang}°
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeToolId === 'pageNumbers' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div>
                  <span className="block text-sm font-medium text-slate-200 mb-2">Position</span>
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        { id: 'bottom-center', label: 'Bottom Center' },
                        { id: 'bottom-right', label: 'Bottom Right' },
                        { id: 'top-right', label: 'Top Right' },
                      ] as const
                    ).map((pos) => (
                      <button
                        key={pos.id}
                        type="button"
                        onClick={() => setNumPosition(pos.id)}
                        className={`min-h-[44px] px-3.5 rounded-xl border text-sm font-medium transition-colors ${
                          numPosition === pos.id
                            ? 'border-[#00E5FF] bg-[#00E5FF] text-[#050816] font-semibold'
                            : 'border-slate-700 bg-[#050816] text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        {pos.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="block text-sm font-medium text-slate-200 mb-2">Format</span>
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        { id: 'page-of-total', label: '1 / N' },
                        { id: 'page-only', label: '1' },
                        { id: 'dash-page', label: '- 1 -' },
                      ] as const
                    ).map((fmt) => (
                      <button
                        key={fmt.id}
                        type="button"
                        onClick={() => setNumFormat(fmt.id)}
                        className={`min-h-[44px] px-3.5 rounded-xl border text-sm font-mono font-medium transition-colors ${
                          numFormat === fmt.id
                            ? 'border-[#00E5FF] bg-[#00E5FF] text-[#050816] font-semibold'
                            : 'border-slate-700 bg-[#050816] text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        {fmt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor="num-size" className="block text-sm font-medium text-slate-200">
                    Font Size ({numFontSize} pt)
                  </label>
                  <input
                    id="num-size"
                    type="range"
                    min={8}
                    max={20}
                    value={numFontSize}
                    onChange={(e) => setNumFontSize(Number(e.target.value))}
                    className="mt-2.5 w-full accent-[#00E5FF]"
                  />
                </div>

                <div>
                  <label htmlFor="num-start" className="block text-sm font-medium text-slate-200">
                    Start Numbering At
                  </label>
                  <input
                    id="num-start"
                    type="number"
                    min={1}
                    max={9999}
                    value={numStartAt}
                    onChange={(e) => setNumStartAt(Math.max(1, Number(e.target.value) || 1))}
                    className="mt-1.5 w-32 min-h-[44px] rounded-xl border border-slate-700 bg-[#050816] px-3 text-sm font-mono text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                  />
                </div>
              </div>
            )}

            {activeToolId === 'imagesToPdf' && (
              <p className="text-sm text-slate-300">
                All queued PNG and JPEG images will be embedded losslessly into a clean multi-page
                A4 PDF locally.
              </p>
            )}

            {activeToolId === 'scrubMetadata' && primaryFile && (
              <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#050816]/85">
                <table className="w-full text-left text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 text-xs text-slate-400">
                      <th className="py-2.5 px-3.5 font-medium">Metadata Field</th>
                      <th className="py-2.5 px-3.5 font-medium">Current Value</th>
                      {output?.scrubResult && (
                        <th className="py-2.5 px-3.5 font-medium">After Scrub</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {METADATA_LABELS.map(({ key, label }) => {
                      const beforeVal = primaryFile.inspection.metadata[key];
                      const afterVal = output?.scrubResult?.after[key];
                      return (
                        <tr key={key}>
                          <td className="py-2.5 px-3.5 text-slate-400 whitespace-nowrap">
                            {label}
                          </td>
                          <td className="py-2.5 px-3.5 font-mono text-xs text-slate-200 break-all">
                            {beforeVal ?? <span className="text-slate-600">(empty)</span>}
                          </td>
                          {output?.scrubResult && (
                            <td className="py-2.5 px-3.5 font-mono text-xs text-emerald-400">
                              {afterVal ?? 'Cleared'}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {activeToolId === 'optimize' && primaryFile && (
              <div className="space-y-2 text-sm text-slate-300">
                <p>
                  Rebuilds cross-reference structures using compressed object streams (
                  <code className="font-mono text-xs text-[#00E5FF]">useObjectStreams: true</code>)
                  and reports exact byte delta.
                </p>
                <p className="text-xs font-mono tabular-nums text-slate-400">
                  Current size: {formatBytes(primaryFile.bytes.byteLength)} (
                  {primaryFile.bytes.byteLength.toLocaleString()} bytes)
                </p>
              </div>
            )}

            {/* V2 Tool Settings Panels */}
            <ToolsV2Panels
              activeToolId={activeToolId}
              files={files}
              primaryFile={primaryFile}
              totalPages={totalPages}
              state={{
                headerLeft,
                setHeaderLeft,
                headerRight,
                setHeaderRight,
                footerLeft,
                setFooterLeft,
                footerRight,
                setFooterRight,
                hfFontSize,
                setHfFontSize,
                batesPrefix,
                setBatesPrefix,
                batesStart,
                setBatesStart,
                batesDigits,
                setBatesDigits,
                batesPosition,
                setBatesPosition,
                resizePreset,
                setResizePreset,
                cropTop,
                setCropTop,
                cropRight,
                setCropRight,
                cropBottom,
                setCropBottom,
                cropLeft,
                setCropLeft,
                nUpCount,
                setNUpCount,
                reverseBackStack,
                setReverseBackStack,
                maxSizeKb,
                setMaxSizeKb,
                signaturePng,
                setSignaturePng,
                sigPageIndex,
                setSigPageIndex,
                sigPlacement,
                setSigPlacement,
                sigWidth,
                setSigWidth,
                sigCustomX,
                setSigCustomX,
                sigCustomY,
                setSigCustomY,
                acroFields,
                acroValues,
                setAcroValues,
                acroFlatten,
                setAcroFlatten,
                acroLoading,
                onLoadDemoFormPdf: () => void handleLoadDemoFormPdf(),
              }}
            />

            {/* Encrypted PDF Quick-Route Notice */}
            {primaryFile?.isEncrypted && activeToolId !== 'pdfSecurity' && activeToolId !== 'threatSanitizer' && (
              <div className="rounded-xl border border-[#00E5FF]/40 bg-[#00E5FF]/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm text-cyan-100">
                <span>
                  This PDF is password-protected. Unlock it with your authorized password before running page edits.
                </span>
                <ActionButton
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setActiveCategory('all');
                    setActiveToolId('pdfSecurity');
                  }}
                >
                  Open AES-256 Lock & Unlock
                </ActionButton>
              </div>
            )}

            {/* V2.5 Self-Managed Intelligence, Conversion & True Redaction Panels */}
            {activeTool.selfManagedPanel &&
              !V3_TOOL_IDS.includes(activeToolId) &&
              !V31_TOOL_IDS.includes(activeToolId) &&
              !V32_TOOL_IDS.includes(activeToolId) &&
              !V33_TOOL_IDS.includes(activeToolId) &&
              !V34_TOOL_IDS.includes(activeToolId) &&
              !V35_TOOL_IDS.includes(activeToolId) && (
                <ToolsV25Panels
                  activeToolId={activeToolId}
                  files={files}
                  primaryFile={primaryFile}
                  onLoadCustomDemoPdfs={onLoadCustomDemoPdfs}
                  onChainOutput={onChainOutput}
                  onRecordReceipt={onRecordReceipt}
                  onNotify={onNotify}
                />
              )}

            {/* V3.0 Security, Forensics, EXIF, Dedup & Unicode Panels */}
            {activeTool.selfManagedPanel && V3_TOOL_IDS.includes(activeToolId) && (
              <ToolsV3Panels
                activeToolId={activeToolId}
                primaryFile={primaryFile}
                onLoadCustomDemoPdfs={onLoadCustomDemoPdfs}
                onChainOutput={onChainOutput}
                onRecordReceipt={onRecordReceipt}
                onNotify={onNotify}
              />
            )}

            {/* V3.1 Visual Organizer, Bookmarks, Annotations, Markdown -> PDF & Visual Pixel Diff */}
            {activeTool.selfManagedPanel && V31_TOOL_IDS.includes(activeToolId) && (
              <ToolsV31Panels
                activeToolId={activeToolId}
                files={files}
                primaryFile={primaryFile}
                onLoadCustomDemoPdfs={onLoadCustomDemoPdfs}
                onChainOutput={onChainOutput}
                onRecordReceipt={onRecordReceipt}
                onNotify={onNotify}
              />
            )}

            {/* V3.2 Table -> CSV/JSON, Blank/Dup Cleaner, Grayscale Print & Regex Studio */}
            {activeTool.selfManagedPanel && V32_TOOL_IDS.includes(activeToolId) && (
              <ToolsV32Panels
                activeToolId={activeToolId}
                primaryFile={primaryFile}
                onLoadCustomDemoPdfs={onLoadCustomDemoPdfs}
                onChainOutput={onChainOutput}
                onRecordReceipt={onRecordReceipt}
                onNotify={onNotify}
              />
            )}

            {/* V3.3 Attachments Vault, Offline QR Stamp, AcroForm Builder & Preflight Auditor */}
            {activeTool.selfManagedPanel && V33_TOOL_IDS.includes(activeToolId) && (
              <ToolsV33Panels
                activeToolId={activeToolId}
                primaryFile={primaryFile}
                onLoadCustomDemoPdfs={onLoadCustomDemoPdfs}
                onChainOutput={onChainOutput}
                onRecordReceipt={onRecordReceipt}
                onNotify={onNotify}
              />
            )}

            {/* V3.4 Batch ZIP Processor, Camera Document Scanner & Encrypted Local Recipe Vault */}
            {activeTool.selfManagedPanel && V34_TOOL_IDS.includes(activeToolId) && (
              <ToolsV34Panels
                activeToolId={activeToolId}
                files={files}
                primaryFile={primaryFile}
                onLoadCustomDemoPdfs={onLoadCustomDemoPdfs}
                onChainOutput={onChainOutput}
                onRecordReceipt={onRecordReceipt}
                onNotify={onNotify}
              />
            )}

            {/* V3.5 Poster Tiler, Backgrounds & Stationery Templates, Object Inspector & /PageLabels */}
            {activeTool.selfManagedPanel && V35_TOOL_IDS.includes(activeToolId) && (
              <ToolsV35Panels
                activeToolId={activeToolId}
                primaryFile={primaryFile}
                onChainOutput={onChainOutput}
                onRecordReceipt={onRecordReceipt}
                onNotify={onNotify}
              />
            )}

            {/* V4.0 Part 1 — 12 Core Editing, Forms, Prepress & Accessibility Tools */}
            {activeTool.selfManagedPanel && V40_TOOL_IDS.includes(activeToolId) && (
              <ToolsV40Panels
                activeToolId={activeToolId}
                primaryFile={primaryFile}
                onLoadCustomDemoPdfs={onLoadCustomDemoPdfs}
                onChainOutput={onChainOutput}
                onRecordReceipt={onRecordReceipt}
                onNotify={onNotify}
              />
            )}

            {/* V4.1 Part 2 — 12 Conversion, Barcodes, Image Optimization, PDF/A & Office/Academic Tools */}
            {activeTool.selfManagedPanel && V41_TOOL_IDS.includes(activeToolId) && (
              <ToolsV41Panels
                activeToolId={activeToolId}
                files={files}
                primaryFile={primaryFile}
                onLoadCustomDemoPdfs={onLoadCustomDemoPdfs}
                onChainOutput={onChainOutput}
                onRecordReceipt={onRecordReceipt}
                onNotify={onNotify}
              />
            )}

            {/* V4.2 Part 3 — 12 Security, Legal/Business Trust, Forensics, Interactive Editing & Automation Tools */}
            {activeTool.selfManagedPanel && V42_TOOL_IDS.includes(activeToolId) && (
              <ToolsV42Panels
                activeToolId={activeToolId}
                files={files}
                primaryFile={primaryFile}
                onLoadCustomDemoPdfs={onLoadCustomDemoPdfs}
                onChainOutput={onChainOutput}
                onRecordReceipt={onRecordReceipt}
                onNotify={onNotify}
              />
            )}

            {/* V4.3 Part 4 — Final 12 Intelligence, OCR-Prep, Preflight, Layout & Chain-of-Custody Tools */}
            {activeTool.selfManagedPanel && V43_TOOL_IDS.includes(activeToolId) && (
              <ToolsV43Panels
                activeToolId={activeToolId}
                files={files}
                primaryFile={primaryFile}
                onLoadCustomDemoPdfs={onLoadCustomDemoPdfs}
                onChainOutput={onChainOutput}
                onRecordReceipt={onRecordReceipt}
                onNotify={onNotify}
              />
            )}

            {/* V5.0 Part 5 — 14 Lazy-Loaded Editing, Layout, Conversion, Compression & Scan Tools */}
            {activeTool.selfManagedPanel && V50_TOOL_IDS.includes(activeToolId) && (
              <React.Suspense
                fallback={
                  <div className="rounded-xl border border-slate-800 bg-[#050816]/80 p-4 text-xs text-slate-400">
                    Loading offline tool module...
                  </div>
                }
              >
                <ToolsV50Panels
                  activeToolId={activeToolId}
                  files={files}
                  primaryFile={primaryFile}
                  onLoadCustomDemoPdfs={onLoadCustomDemoPdfs}
                  onChainOutput={onChainOutput}
                  onRecordReceipt={onRecordReceipt}
                  onNotify={onNotify}
                />
              </React.Suspense>
            )}

            {/* V5.1 Part 6 — 14 Lazy-Loaded Security, Forms, Review, Forensics, Standards, Salvage, A11y & Domain Extraction Tools */}
            {activeTool.selfManagedPanel && V51_TOOL_IDS.includes(activeToolId) && (
              <React.Suspense
                fallback={
                  <div className="rounded-xl border border-slate-800 bg-[#050816]/80 p-4 text-xs text-slate-400">
                    Loading offline tool module...
                  </div>
                }
              >
                <ToolsV51Panels
                  activeToolId={activeToolId}
                  files={files}
                  primaryFile={primaryFile}
                  onLoadCustomDemoPdfs={onLoadCustomDemoPdfs}
                  onChainOutput={onChainOutput}
                  onRecordReceipt={onRecordReceipt}
                  onNotify={onNotify}
                />
              </React.Suspense>
            )}

            {/* V5.2 Part 7 — 14 Lazy-Loaded PageLabels, Viewer Prefs, Batch ZIP, Stationery, Reflow, Preflight, Checklist, Bookmarks, QR & Flashcards Tools */}
            {activeTool.selfManagedPanel && V52_TOOL_IDS.includes(activeToolId) && (
              <React.Suspense
                fallback={
                  <div className="rounded-xl border border-slate-800 bg-[#050816]/80 p-4 text-xs text-slate-400">
                    Loading offline tool module...
                  </div>
                }
              >
                <ToolsV52Panels
                  activeToolId={activeToolId}
                  files={files}
                  primaryFile={primaryFile}
                  onLoadCustomDemoPdfs={onLoadCustomDemoPdfs}
                  onChainOutput={onChainOutput}
                  onRecordReceipt={onRecordReceipt}
                  onNotify={onNotify}
                />
              </React.Suspense>
            )}

            {/* V5.3 Part 8 — Final 14 Lazy-Loaded Workflows, Redline, Evidence, Proposal, ATS Resume, MoM, Fonts, PDF/UA & Bulk QR Tools */}
            {activeTool.selfManagedPanel && V53_TOOL_IDS.includes(activeToolId) && (
              <React.Suspense
                fallback={
                  <div className="rounded-xl border border-slate-800 bg-[#050816]/80 p-4 text-xs text-slate-400">
                    Loading offline tool module...
                  </div>
                }
              >
                <ToolsV53Panels
                  activeToolId={activeToolId}
                  files={files}
                  primaryFile={primaryFile}
                  onLoadCustomDemoPdfs={onLoadCustomDemoPdfs}
                  onChainOutput={onChainOutput}
                  onRecordReceipt={onRecordReceipt}
                  onNotify={onNotify}
                />
              </React.Suspense>
            )}

            {!activeTool.selfManagedPanel && error && (
              <div
                role="alert"
                className="rounded-xl border border-rose-500/45 bg-rose-950/35 px-4 py-3 text-sm text-rose-200 flex items-start gap-2.5"
              >
                <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            {!activeTool.selfManagedPanel && (
              <div className="pt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80">
                <span className="text-xs text-slate-400">
                  Deterministic local <span className="font-mono">pdf-lib</span> execution
                </span>
                <ActionButton
                  variant={activeToolId === 'delete' ? 'danger' : 'primary'}
                  size="lg"
                  loading={running}
                  loadingLabel="Processing Locally..."
                  icon={<Play className="w-4 h-4 fill-current" />}
                  onClick={handleRunClick}
                >
                  Run {activeTool.name}
                </ActionButton>
              </div>
            )}
          </GlassCard>

          {/* Multi-chunk Split by Max Size Output */}
          {splitSizeOutput && (
            <div ref={receiptRef}>
              <SplitSizeResults
                baseName={splitSizeOutput.baseName}
                maxBytes={splitSizeOutput.maxBytes}
                durationMs={splitSizeOutput.durationMs}
                chunks={splitSizeOutput.chunks}
              />
            </div>
          )}

          {/* Cryptographic Privacy Receipt Output */}
          {output && (
            <div ref={receiptRef}>
              <PrivacyReceiptPanel
                receipt={output.receipt}
                outputFilename={output.filename}
                outputBytes={output.bytes}
                onDownload={() => triggerPdfDownload(output.bytes, output.filename)}
                onChainIntoNextTool={async () => {
                  await onChainOutput(output.bytes, output.filename);
                  setOutput(null);
                  if (activeToolId === 'imagesToPdf') {
                    setActiveToolId('watermark');
                  }
                }}
                extraNotes={output.extraNotes}
              />
            </div>
          )}
        </div>
      )}

      {showHeroEmpty && (
        <GlassCard
          role="region"
          aria-label={`${activeTool.name} Detail Brief`}
          className="space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                <span>{activeTool.categoryLabel}</span>
                {activeFeatureMeta && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {activeFeatureMeta.inputFormats.join('/')} →{' '}
                      {activeFeatureMeta.outputFormats.join('/')}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{activeFeatureMeta.requiredEngine}</span>
                  </>
                )}
              </div>
              <h3 className="text-lg sm:text-xl font-bold text-slate-50">{activeTool.name}</h3>
              <p className="text-sm text-slate-400">{activeTool.description}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {onToggleFavorite && (
                <button
                  type="button"
                  onClick={() => onToggleFavorite(activeToolId)}
                  aria-label={`${
                    favoriteIds.includes(activeToolId) ? 'Remove favorite' : 'Favorite'
                  } ${activeTool.name}`}
                  aria-pressed={favoriteIds.includes(activeToolId)}
                  className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border transition-colors ${
                    favoriteIds.includes(activeToolId)
                      ? 'border-amber-400/50 bg-amber-500/12 text-amber-300'
                      : 'border-slate-700 bg-[#050816] text-slate-400 hover:text-amber-300'
                  }`}
                >
                  <Star
                    className={`w-4 h-4 ${
                      favoriteIds.includes(activeToolId) ? 'fill-amber-300' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowHelpInfo((prev) => !prev)}
                aria-expanded={showHelpInfo}
                aria-label={`Help and format info for ${activeTool.name}`}
                className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-xl border border-slate-700 bg-[#050816] text-xs font-medium text-slate-300 hover:border-[#00E5FF]/50"
              >
                <HelpCircle className="w-3.5 h-3.5 text-[#00E5FF]" aria-hidden="true" />
                <span>Help</span>
              </button>
              <ActionButton
                variant="secondary"
                size="sm"
                loading={loadingDemo}
                onClick={() => onLoadDemo(false)}
              >
                Load Demo PDF
              </ActionButton>
            </div>
          </div>

          {showHelpInfo && (
            <div className="rounded-xl border border-slate-800 bg-[#050816]/85 p-3.5 text-xs text-slate-300 space-y-1.5">
              <p className="font-semibold text-slate-100">
                Local Execution Details ({activeFeatureMeta?.requiredEngine ?? 'pdf-lib'})
              </p>
              <p>
                Load a PDF above or click &ldquo;Load Demo PDF&rdquo; to unlock settings, preview, and
                SHA-256 export for {activeTool.name}.
              </p>
              {activeFeatureMeta?.helpTips && activeFeatureMeta.helpTips.length > 0 && (
                <ul className="list-disc list-inside text-slate-400 space-y-0.5">
                  {activeFeatureMeta.helpTips.map((tip, i) => (
                    <li key={i}>{tip}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </GlassCard>
      )}

      {/* Related Next-Step Tools Strip (Deterministic from Registry) */}
      {relatedTools.length > 0 && (
        <section aria-label="Related Tools" className="space-y-3 pt-2">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-200">Related Tools</h2>
            <span className="text-xs text-slate-500">Suggested next steps</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {relatedTools.map((rel) => {
              const RelIcon = getFeatureIconComponent(rel.iconKey);
              return (
                <button
                  key={rel.id}
                  type="button"
                  onClick={() => {
                    if (onLaunchFeature) onLaunchFeature(rel);
                    else if (rel.launchTarget.kind === 'tool') handleSelectTool(rel.launchTarget.toolId);
                  }}
                  className="group rounded-xl border border-slate-800/85 bg-[#0b1229]/75 hover:border-[#00E5FF]/50 p-3.5 text-left transition-colors flex flex-col justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-[#050816] text-[#00E5FF] shrink-0">
                      <RelIcon className="w-4 h-4" aria-hidden="true" />
                    </span>
                    <span className="text-xs font-semibold text-slate-100 group-hover:text-[#00E5FF] truncate transition-colors">
                      {rel.name}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                    {rel.description}
                  </p>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Confirmation before deleting pages */}
      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Remove Selected Pages?"
        description={`This will permanently omit ${deleteSelected.length} page${
          deleteSelected.length === 1 ? '' : 's'
        } (${deleteSelected
          .slice()
          .sort((a, b) => a - b)
          .map((i) => `P${i + 1}`)
          .join(', ')}) from the generated output PDF. Your original file on disk is untouched.`}
        confirmLabel="Remove Pages"
        cancelLabel="Keep Pages"
        destructive={true}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => {
          setConfirmDeleteOpen(false);
          void executeTool();
        }}
      />
    </div>
  );
};
