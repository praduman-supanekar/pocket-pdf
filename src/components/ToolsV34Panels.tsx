import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Camera,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FileArchive,
  FolderArchive,
  KeyRound,
  Lock,
  Play,
  Plus,
  RotateCw,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
} from 'lucide-react';
import {
  createDemoBatchPdfBundle,
  createEnterpriseStarterVaultRecipes,
  decryptRecipeVault,
  encryptRecipeVault,
  enhanceScannedRgbaBuffer,
  imagesToPdf,
  inspectPdf,
  runBatchPdfToZip,
  validateEncryptedVaultEnvelope,
  type BatchZipOperation,
  type BatchZipResult,
  type EncryptedVaultEnvelope,
  type ImageInput,
  type PageSizePreset,
  type ScanFilterMode,
  type StoredVaultRecipe,
} from '../core/pdfEngine';
import {
  getStepLabel,
  PIPELINE_RECIPES,
  runPipeline,
  type PipelineStep,
} from '../core/pipeline';
import { createPrivacyReceipt, formatBytes, type PrivacyReceipt } from '../core/privacyProof';
import type { LoadedPdfFile, SessionReceiptEntry, ToastTone } from '../types/session';
import { triggerFileDownload, triggerPdfDownload } from '../utils/download';
import { PrivacyReceiptPanel } from './PrivacyReceiptPanel';
import type { ToolId } from './toolRegistry';
import { ActionButton } from './ui/ActionButton';
import { StatusBadge } from './ui/StatusBadge';

export const V34_TOOL_IDS: ToolId[] = [
  'batchZipProcessor',
  'cameraDocScanner',
  'recipeVault',
];

const VAULT_STORAGE_KEY = 'pocketpdf.encryptedRecipeVault.v1';

interface ToolsV34PanelsProps {
  activeToolId: ToolId;
  files: LoadedPdfFile[];
  primaryFile: LoadedPdfFile | null;
  onLoadCustomDemoPdfs: (
    items: Array<{ name: string; bytes: Uint8Array; isDemo: boolean }>
  ) => Promise<void>;
  onChainOutput: (bytes: Uint8Array, name: string) => Promise<void>;
  onRecordReceipt: (entry: SessionReceiptEntry) => void;
  onNotify: (tone: ToastTone, title: string, detail?: string) => void;
}

interface ScannedPageItem {
  id: string;
  name: string;
  rawWidth: number;
  rawHeight: number;
  rawRgba: Uint8ClampedArray;
  rotation: 0 | 90 | 180 | 270;
  previewDataUrl: string;
  processedWidth: number;
  processedHeight: number;
  wasCropped: boolean;
}

const BATCH_OPS: Array<{ id: BatchZipOperation; label: string }> = [
  { id: 'deepScrub', label: 'Deep Scrub' },
  { id: 'watermark', label: 'Watermark' },
  { id: 'bates', label: 'Bates IDs' },
  { id: 'pageNumbers', label: 'Page Numbers' },
  { id: 'resize', label: 'Resize' },
  { id: 'rotate', label: 'Rotate' },
  { id: 'qrVerify', label: 'QR SHA-256 Seal' },
  { id: 'scrubMetadata', label: 'Scrub Info' },
  { id: 'optimize', label: 'Optimize' },
];

const SCAN_FILTERS: Array<{ id: ScanFilterMode; label: string; hint: string }> = [
  { id: 'magic-color', label: 'Magic Color', hint: 'Whitens paper & boosts ink' },
  { id: 'doc-bw', label: 'Doc B&W', hint: 'Crisp Otsu monochrome' },
  { id: 'grayscale-clean', label: 'Grayscale Clean', hint: 'Balanced print gray' },
  { id: 'original', label: 'Original', hint: 'No color filter' },
];

function rotateRgba(
  src: Uint8ClampedArray,
  w: number,
  h: number,
  deg: 0 | 90 | 180 | 270
): { rgba: Uint8ClampedArray; width: number; height: number } {
  if (deg === 0) return { rgba: src, width: w, height: h };
  const outW = deg === 90 || deg === 270 ? h : w;
  const outH = deg === 90 || deg === 270 ? w : h;
  const out = new Uint8ClampedArray(outW * outH * 4);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      let nx = x;
      let ny = y;
      if (deg === 90) {
        nx = h - 1 - y;
        ny = x;
      } else if (deg === 180) {
        nx = w - 1 - x;
        ny = h - 1 - y;
      } else if (deg === 270) {
        nx = y;
        ny = w - 1 - x;
      }
      const s = (y * w + x) * 4;
      const d = (ny * outW + nx) * 4;
      out[d] = src[s];
      out[d + 1] = src[s + 1];
      out[d + 2] = src[s + 2];
      out[d + 3] = 255;
    }
  }
  return { rgba: out, width: outW, height: outH };
}

function rgbaToCanvasDataUrl(rgba: Uint8ClampedArray, width: number, height: number): string {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const imgData = new ImageData(new Uint8ClampedArray(rgba), width, height);
  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL('image/jpeg', 0.88);
}

async function rgbaToJpegBytes(rgba: Uint8ClampedArray, width: number, height: number): Promise<Uint8Array> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');
  ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba), width, height), 0, 0);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.9)
  );
  if (!blob) throw new Error('Failed to encode scanned page JPEG.');
  return new Uint8Array(await blob.arrayBuffer());
}

function buildDemoDeskScanRgba(variant: 'receipt' | 'certificate'): {
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
} {
  const width = 560;
  const height = 740;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { rgba: new Uint8ClampedArray(width * height * 4), width, height };
  }

  // Dark walnut desk border so auto-crop clearly detects and trims it
  ctx.fillStyle = '#241c18';
  ctx.fillRect(0, 0, width, height);

  // Subtle desk grain stripes
  ctx.fillStyle = '#2d231e';
  for (let y = 0; y < height; y += 18) {
    ctx.fillRect(0, y, width, 6);
  }

  // Slightly warm photographed paper sheet in the middle
  const px = 56;
  const py = 64;
  const pw = width - 112;
  const ph = height - 128;
  const grad = ctx.createLinearGradient(px, py, px + pw, py + ph);
  grad.addColorStop(0, '#ebe7de');
  grad.addColorStop(1, '#d8d3c8');
  ctx.fillStyle = grad;
  ctx.fillRect(px, py, pw, ph);

  if (variant === 'receipt') {
    ctx.fillStyle = '#0e7490';
    ctx.fillRect(px + 24, py + 24, pw - 48, 8);
    ctx.fillStyle = '#111827';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('OFFLINE FIELD EXPENSE RECEIPT', px + 24, py + 64);
    ctx.font = '14px monospace';
    ctx.fillStyle = '#374151';
    ctx.fillText('DATE: 2026-12-08   REF: SCAN-4801', px + 24, py + 94);
    ctx.fillText('MERCHANT: PUNE METRO TRANSIT HUB', px + 24, py + 118);

    ctx.strokeStyle = '#6b7280';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(px + 24, py + 142);
    ctx.lineTo(px + pw - 24, py + 142);
    ctx.stroke();

    const rows = [
      ['01. Express Pass Renewal', 'INR 1,250.00'],
      ['02. Document Notarization', 'INR   450.00'],
      ['03. Courier Archive Seal', 'INR   320.00'],
      ['TOTAL PAID (UPI LOCAL)', 'INR 2,020.00'],
    ];
    rows.forEach((row, idx) => {
      const ry = py + 182 + idx * 42;
      ctx.font = idx === rows.length - 1 ? 'bold 16px monospace' : '15px monospace';
      ctx.fillStyle = idx === rows.length - 1 ? '#0f172a' : '#1f2937';
      ctx.fillText(row[0], px + 24, ry);
      ctx.fillText(row[1], px + pw - 154, ry);
    });

    // Red stamp badge
    ctx.strokeStyle = '#b91c1c';
    ctx.lineWidth = 3;
    ctx.strokeRect(px + pw - 180, py + ph - 120, 140, 56);
    ctx.fillStyle = '#b91c1c';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('VERIFIED PAID', px + pw - 166, py + ph - 86);
  } else {
    ctx.strokeStyle = '#1e3a8a';
    ctx.lineWidth = 4;
    ctx.strokeRect(px + 18, py + 18, pw - 36, ph - 36);
    ctx.fillStyle = '#1e3a8a';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('DOCUMENT COMPLIANCE MEMO', px + 36, py + 72);
    ctx.fillStyle = '#1f2937';
    ctx.font = '15px sans-serif';
    const lines = [
      'Captured locally with PocketPDF Mobile Scanner.',
      'Zero external upload — auto-cropped & enhanced',
      'directly inside browser device memory.',
      '',
      'Inspection Checklist:',
      '  [x] Original paper edges detected',
      '  [x] Ambient desk shadow whitened',
      '  [x] Ready for AES-256 Lock or PII Redact',
    ];
    lines.forEach((line, idx) => {
      ctx.fillText(line, px + 36, py + 124 + idx * 32);
    });
  }

  const data = ctx.getImageData(0, 0, width, height).data;
  return { rgba: new Uint8ClampedArray(data), width, height };
}

function readStoredVaultEnvelope(): EncryptedVaultEnvelope | null {
  try {
    const raw = localStorage.getItem(VAULT_STORAGE_KEY);
    if (!raw) return null;
    return validateEncryptedVaultEnvelope(JSON.parse(raw));
  } catch {
    return null;
  }
}

function createQuickStep(type: PipelineStep['type']): PipelineStep {
  const id = `v-${type}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
  switch (type) {
    case 'deepScrub':
      return { id, type: 'deepScrub' };
    case 'watermark':
      return { id, type: 'watermark', options: { text: 'CONFIDENTIAL', opacity: 0.18, fontSize: 46, angle: 45 } };
    case 'pageNumbers':
      return { id, type: 'pageNumbers', options: { position: 'bottom-center', format: 'page-of-total' } };
    case 'bates':
      return { id, type: 'bates', options: { prefix: 'VAULT-', startNumber: 1, digits: 6, position: 'bottom-right' } };
    case 'resize':
      return { id, type: 'resize', preset: 'A4' };
    case 'dedupImages':
      return { id, type: 'dedupImages' };
    default:
      return { id, type: 'optimize' };
  }
}

export const ToolsV34Panels: React.FC<ToolsV34PanelsProps> = ({
  activeToolId,
  files,
  primaryFile,
  onLoadCustomDemoPdfs,
  onChainOutput,
  onRecordReceipt,
  onNotify,
}) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Tool 47: Batch ZIP Processor state
  const [batchOp, setBatchOp] = useState<BatchZipOperation>('bates');
  const [batchWmText, setBatchWmText] = useState('CONFIDENTIAL');
  const [batchBatesPrefix, setBatchBatesPrefix] = useState('EX-');
  const [batchBatesStart, setBatchBatesStart] = useState(1);
  const [batchContinuousBates, setBatchContinuousBates] = useState(true);
  const [batchResizePreset, setBatchResizePreset] = useState<PageSizePreset>('A4');
  const [batchRotateDeg, setBatchRotateDeg] = useState<90 | 180 | 270>(90);
  const [batchQrLabel, setBatchQrLabel] = useState('SHA-256 VERIFIED');
  const [batchIncludeManifest, setBatchIncludeManifest] = useState(true);
  const [batchResult, setBatchResult] = useState<BatchZipResult | null>(null);

  // Tool 48: Camera Document Scanner state
  const [scanFilter, setScanFilter] = useState<ScanFilterMode>('magic-color');
  const [scanAutoCrop, setScanAutoCrop] = useState(true);
  const [scannedPages, setScannedPages] = useState<ScannedPageItem[]>([]);
  const [cameraActive, setCameraActive] = useState(false);
  const [scanOutput, setScanOutput] = useState<{
    bytes: Uint8Array;
    filename: string;
    receipt: PrivacyReceipt;
    notes: string[];
  } | null>(null);
  const cameraFileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Tool 49: Encrypted Local Recipe Vault state
  const [storedEnvelope, setStoredEnvelope] = useState<EncryptedVaultEnvelope | null>(() =>
    readStoredVaultEnvelope()
  );
  const [vaultPassphrase, setVaultPassphrase] = useState('');
  const [showPassphrase, setShowPassphrase] = useState(false);
  const [unlockedPassphrase, setUnlockedPassphrase] = useState<string | null>(null);
  const [vaultRecipes, setVaultRecipes] = useState<StoredVaultRecipe[]>([]);
  const [newRecipeName, setNewRecipeName] = useState('');
  const [newRecipeSteps, setNewRecipeSteps] = useState<PipelineStep['type'][]>([
    'deepScrub',
    'pageNumbers',
    'optimize',
  ]);
  const [vaultRunOutput, setVaultRunOutput] = useState<{
    bytes: Uint8Array;
    filename: string;
    receipt: PrivacyReceipt;
    notes: string[];
  } | null>(null);
  const vaultImportRef = useRef<HTMLInputElement>(null);

  // Stop live camera stream on unmount or tool switch
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [activeToolId]);

  useEffect(() => {
    setError(null);
  }, [activeToolId]);

  // Re-render scanned page previews whenever filter or autoCrop toggles
  useEffect(() => {
    setScannedPages((prev) =>
      prev.map((page) => {
        const rotated = rotateRgba(page.rawRgba, page.rawWidth, page.rawHeight, page.rotation);
        const enhanced = enhanceScannedRgbaBuffer(rotated.rgba, rotated.width, rotated.height, {
          filter: scanFilter,
          autoCrop: scanAutoCrop,
        });
        return {
          ...page,
          previewDataUrl: rgbaToCanvasDataUrl(enhanced.rgba, enhanced.width, enhanced.height),
          processedWidth: enhanced.width,
          processedHeight: enhanced.height,
          wasCropped: enhanced.cropBounds.wasCropped,
        };
      })
    );
  }, [scanFilter, scanAutoCrop]);

  /* ---------------- TOOL 47 HANDLERS ---------------- */
  const handleLoadDemoBatch = async () => {
    setError(null);
    setBatchResult(null);
    setBusy(true);
    try {
      const demoFiles = await createDemoBatchPdfBundle();
      await onLoadCustomDemoPdfs(demoFiles);
      onNotify(
        'success',
        'Loaded 3 Demo PDFs',
        'Exhibit-A, Exhibit-B & Exhibit-C are ready for Batch ZIP processing.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate demo PDFs.');
    } finally {
      setBusy(false);
    }
  };

  const handleRunBatchZip = async () => {
    setError(null);
    setBatchResult(null);
    if (files.length === 0) {
      setError('Load at least 1 PDF (or tap "Load 3 Demo PDFs") to run Batch ZIP processing.');
      return;
    }
    setBusy(true);
    try {
      const res = await runBatchPdfToZip(
        files.map((f) => ({ name: f.name, bytes: f.bytes })),
        {
          operation: batchOp,
          watermarkText: batchWmText,
          batesPrefix: batchBatesPrefix,
          batesStart: batchBatesStart,
          continuousBates: batchContinuousBates,
          resizePreset: batchResizePreset,
          rotateDegrees: batchRotateDeg,
          qrLabel: batchQrLabel,
          includeManifest: batchIncludeManifest,
        }
      );
      setBatchResult(res);

      // Record a session privacy receipt for the generated ZIP archive
      const receipt = await createPrivacyReceipt({
        operation: `Batch ZIP (${res.totalFiles} PDFs · ${batchOp})`,
        inputBuffers: files.map((f) => f.bytes),
        outputBuffer: res.zipBytes,
        durationMs: res.totalDurationMs,
        inputPageCount: res.totalPages,
        outputPageCount: res.totalPages,
      });
      onRecordReceipt({
        id: `batch-zip-${Date.now()}`,
        filename: res.zipFilename,
        bytes: res.zipBytes,
        receipt,
        extraNotes: [
          `Processed ${res.totalFiles} PDFs (${res.totalPages} total pages) into ${res.zipFilename}.`,
        ],
      });
      onNotify(
        'success',
        `Batch ZIP Ready (${res.totalFiles} Files)`,
        `Packed ${formatBytes(res.zipBytes.byteLength)} locally in ${res.totalDurationMs.toFixed(1)} ms.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Batch ZIP processing failed.';
      setError(msg);
      onNotify('error', 'Batch ZIP Error', msg);
    } finally {
      setBusy(false);
    }
  };

  /* ---------------- TOOL 48 HANDLERS ---------------- */
  const appendRawScanCanvas = (
    name: string,
    rgba: Uint8ClampedArray,
    width: number,
    height: number
  ) => {
    const enhanced = enhanceScannedRgbaBuffer(rgba, width, height, {
      filter: scanFilter,
      autoCrop: scanAutoCrop,
    });
    const item: ScannedPageItem = {
      id: `scan-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      rawWidth: width,
      rawHeight: height,
      rawRgba: rgba,
      rotation: 0,
      previewDataUrl: rgbaToCanvasDataUrl(enhanced.rgba, enhanced.width, enhanced.height),
      processedWidth: enhanced.width,
      processedHeight: enhanced.height,
      wasCropped: enhanced.cropBounds.wasCropped,
    };
    setScannedPages((prev) => [...prev, item]);
    setScanOutput(null);
  };

  const handleLoadDemoDeskScan = () => {
    setError(null);
    const p1 = buildDemoDeskScanRgba('receipt');
    const p2 = buildDemoDeskScanRgba('certificate');
    setScannedPages([]);
    appendRawScanCanvas('Desk-Scan-Receipt.jpg', p1.rgba, p1.width, p1.height);
    appendRawScanCanvas('Desk-Scan-Compliance.jpg', p2.rgba, p2.width, p2.height);
    onNotify(
      'success',
      '2 Demo Desk Scans Loaded',
      'Auto-Crop & Magic Color applied locally to remove dark table margins.'
    );
  };

  const handleCaptureImageFiles = async (fileList: FileList) => {
    setError(null);
    for (const file of Array.from(fileList)) {
      try {
        const url = URL.createObjectURL(file);
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error(`Unable to decode "${file.name}".`));
          el.src = url;
        });
        URL.revokeObjectURL(url);

        // Downscale giant 12MP phone photos to max 1600px edge so low-RAM Android never OOMs
        const maxDim = 1600;
        const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
        const w = Math.max(16, Math.round(img.naturalWidth * scale));
        const h = Math.max(16, Math.round(img.naturalHeight * scale));

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D context unavailable.');
        ctx.drawImage(img, 0, 0, w, h);
        const rgba = new Uint8ClampedArray(ctx.getImageData(0, 0, w, h).data);
        appendRawScanCanvas(file.name, rgba, w, h);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to read captured image.');
      }
    }
  };

  const handleToggleLiveCamera = async () => {
    setError(null);
    if (cameraActive) {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      setCameraActive(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setError(
        'Live WebRTC camera is unavailable in this browser. Use "Camera / Photo Capture" or "Load Demo Desk Scan".'
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      }, 40);
    } catch {
      setError(
        'Camera permission denied or no camera detected. Tap "Camera / Photo Capture" or "Load Demo Desk Scan".'
      );
    }
  };

  const handleSnapCameraFrame = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) return;
    const maxDim = 1600;
    const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
    const w = Math.round(video.videoWidth * scale);
    const h = Math.round(video.videoHeight * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, w, h);
    const rgba = new Uint8ClampedArray(ctx.getImageData(0, 0, w, h).data);
    appendRawScanCanvas(`Camera-Page-${scannedPages.length + 1}.jpg`, rgba, w, h);
    onNotify('success', 'Frame Captured', `Added page ${scannedPages.length + 1} locally.`);
  };

  const rotateScanPage = (id: string) => {
    setScannedPages((prev) =>
      prev.map((p) => {
        if (p.id !== id) return p;
        const nextRot = ((p.rotation + 90) % 360) as 0 | 90 | 180 | 270;
        const rotated = rotateRgba(p.rawRgba, p.rawWidth, p.rawHeight, nextRot);
        const enhanced = enhanceScannedRgbaBuffer(rotated.rgba, rotated.width, rotated.height, {
          filter: scanFilter,
          autoCrop: scanAutoCrop,
        });
        return {
          ...p,
          rotation: nextRot,
          previewDataUrl: rgbaToCanvasDataUrl(enhanced.rgba, enhanced.width, enhanced.height),
          processedWidth: enhanced.width,
          processedHeight: enhanced.height,
          wasCropped: enhanced.cropBounds.wasCropped,
        };
      })
    );
  };

  const moveScanPage = (index: number, dir: -1 | 1) => {
    setScannedPages((prev) => {
      const target = index + dir;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const handleBuildScannedPdf = async () => {
    setError(null);
    if (scannedPages.length === 0) {
      setError('Capture at least one document photo (or tap "Load Demo Desk Scan").');
      return;
    }
    setBusy(true);
    const start = performance.now();
    try {
      const inputs: ImageInput[] = [];
      let croppedCount = 0;
      for (const page of scannedPages) {
        const rotated = rotateRgba(page.rawRgba, page.rawWidth, page.rawHeight, page.rotation);
        const enhanced = enhanceScannedRgbaBuffer(rotated.rgba, rotated.width, rotated.height, {
          filter: scanFilter,
          autoCrop: scanAutoCrop,
        });
        if (enhanced.cropBounds.wasCropped) croppedCount += 1;
        const jpgBytes = await rgbaToJpegBytes(enhanced.rgba, enhanced.width, enhanced.height);
        inputs.push({ bytes: jpgBytes, mimeType: 'image/jpeg', name: page.name });
      }

      const pdfBytes = await imagesToPdf(inputs);
      const outInfo = await inspectPdf(pdfBytes);
      const durationMs = performance.now() - start;
      const filename = `scanned-document-${scannedPages.length}p.pdf`;
      const receipt = await createPrivacyReceipt({
        operation: `Camera Document Scan (${scanFilter})`,
        inputBuffers: inputs.map((i) => i.bytes),
        outputBuffer: pdfBytes,
        durationMs,
        inputPageCount: scannedPages.length,
        outputPageCount: outInfo.pageCount,
      });
      const notes = [
        `Compiled ${outInfo.pageCount} scanned page(s) using "${scanFilter}" filter (${croppedCount} auto-cropped).`,
      ];
      setScanOutput({ bytes: pdfBytes, filename, receipt, notes });
      onRecordReceipt({
        id: `scan-pdf-${Date.now()}`,
        filename,
        bytes: pdfBytes,
        receipt,
        extraNotes: notes,
      });
      onNotify(
        'success',
        'Scanned PDF Ready',
        `${outInfo.pageCount} pages compiled locally in ${durationMs.toFixed(1)} ms.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to build scanned PDF.';
      setError(msg);
      onNotify('error', 'Scanner Build Failed', msg);
    } finally {
      setBusy(false);
    }
  };

  /* ---------------- TOOL 49 HANDLERS ---------------- */
  const persistVaultRecipes = async (nextRecipes: StoredVaultRecipe[], pass: string) => {
    const envelope = await encryptRecipeVault(nextRecipes, pass);
    localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(envelope));
    setStoredEnvelope(envelope);
    setVaultRecipes(nextRecipes);
  };

  const handleUnlockOrCreateVault = async () => {
    setError(null);
    if (vaultPassphrase.trim().length < 4) {
      setError('Enter a vault passphrase of at least 4 characters.');
      return;
    }
    setBusy(true);
    try {
      if (storedEnvelope) {
        const decrypted = await decryptRecipeVault(storedEnvelope, vaultPassphrase);
        setVaultRecipes(decrypted);
        setUnlockedPassphrase(vaultPassphrase.trim());
        onNotify(
          'success',
          'Recipe Vault Unlocked',
          `Decrypted ${decrypted.length} recipe(s) locally via AES-256-GCM.`
        );
      } else {
        const starter = createEnterpriseStarterVaultRecipes(PIPELINE_RECIPES);
        await persistVaultRecipes(starter, vaultPassphrase.trim());
        setUnlockedPassphrase(vaultPassphrase.trim());
        onNotify(
          'success',
          'Encrypted Recipe Vault Created',
          `Sealed ${starter.length} starter recipes with PBKDF2-SHA256 + AES-256-GCM.`
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to unlock recipe vault.';
      setError(msg);
      onNotify('error', 'Vault Unlock Failed', msg);
    } finally {
      setBusy(false);
    }
  };

  const handleLockVault = () => {
    setUnlockedPassphrase(null);
    setVaultRecipes([]);
    setVaultPassphrase('');
    setVaultRunOutput(null);
    setError(null);
    onNotify('info', 'Recipe Vault Locked', 'Decrypted recipes cleared from active RAM.');
  };

  const handleSeedVaultRecipes = async () => {
    if (!unlockedPassphrase) return;
    setBusy(true);
    setError(null);
    try {
      const starter = createEnterpriseStarterVaultRecipes(PIPELINE_RECIPES);
      const existingNames = new Set(vaultRecipes.map((r) => r.name));
      const merged = [
        ...vaultRecipes,
        ...starter.filter((r) => !existingNames.has(r.name)),
      ];
      await persistVaultRecipes(merged, unlockedPassphrase);
      onNotify('success', 'Enterprise Recipes Sealed', `${merged.length} total recipes encrypted.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to seed recipes.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddCustomVaultRecipe = async () => {
    if (!unlockedPassphrase) return;
    const cleanName = newRecipeName.trim();
    if (!cleanName) {
      setError('Enter a name for your new encrypted recipe.');
      return;
    }
    if (newRecipeSteps.length === 0) {
      setError('Select at least one pipeline step for your recipe.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const recipe: StoredVaultRecipe = {
        id: `vault-custom-${Date.now()}`,
        name: cleanName,
        description: `Custom AES-GCM vaulted chain (${newRecipeSteps.length} steps).`,
        updatedAt: new Date().toISOString(),
        steps: newRecipeSteps.map((t) => createQuickStep(t)),
      };
      await persistVaultRecipes([recipe, ...vaultRecipes], unlockedPassphrase);
      setNewRecipeName('');
      onNotify('success', 'Recipe Encrypted & Saved', `"${cleanName}" sealed in AES-256-GCM vault.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save recipe.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteVaultRecipe = async (id: string) => {
    if (!unlockedPassphrase) return;
    setBusy(true);
    try {
      const next = vaultRecipes.filter((r) => r.id !== id);
      await persistVaultRecipes(next, unlockedPassphrase);
      onNotify('info', 'Recipe Removed', 'Encrypted vault re-sealed with fresh IV.');
    } finally {
      setBusy(false);
    }
  };

  const handleExportVaultFile = () => {
    if (!storedEnvelope) return;
    const jsonBytes = new TextEncoder().encode(JSON.stringify(storedEnvelope, null, 2));
    triggerFileDownload(jsonBytes, 'pocketpdf-recipes.pocketpdf-vault.json', 'application/json');
    onNotify(
      'success',
      'Encrypted Vault Exported',
      'Portable AES-256-GCM backup compatible with Termux CLI vault-open.'
    );
  };

  const handleImportVaultFile = async (file: File) => {
    setError(null);
    try {
      const raw = JSON.parse(await file.text());
      const envelope = validateEncryptedVaultEnvelope(raw);
      localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(envelope));
      setStoredEnvelope(envelope);
      setUnlockedPassphrase(null);
      setVaultRecipes([]);
      onNotify(
        'success',
        'Encrypted Vault Loaded',
        `Imported ${envelope.recipeCount} encrypted recipe(s). Enter passphrase to unlock.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid encrypted vault JSON.';
      setError(msg);
      onNotify('error', 'Invalid Vault File', msg);
    }
  };

  const handleRunVaultRecipe = async (recipe: StoredVaultRecipe) => {
    setError(null);
    setVaultRunOutput(null);
    if (files.length === 0) {
      setError('Load a PDF document in the Vault first (or tap Load Demo PDF) to execute this recipe.');
      return;
    }
    setBusy(true);
    try {
      const res = await runPipeline(
        files.map((f) => f.bytes),
        recipe.steps,
        recipe.name
      );
      const slug = recipe.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'vault-run';
      const filename = `${slug}-output.pdf`;
      const notes = res.stepLogs.map(
        (l, idx) => `${idx + 1}. ${l.label} — ${l.summary} (${l.durationMs.toFixed(1)} ms)`
      );
      setVaultRunOutput({ bytes: res.bytes, filename, receipt: res.receipt, notes });
      onRecordReceipt({
        id: `vault-run-${Date.now()}`,
        filename,
        bytes: res.bytes,
        receipt: res.receipt,
        extraNotes: notes,
      });
      onNotify('success', `Ran "${recipe.name}"`, `Completed ${res.stepLogs.length} steps locally.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Recipe execution failed.';
      setError(msg);
      onNotify('error', 'Recipe Run Failed', msg);
    } finally {
      setBusy(false);
    }
  };

  /* ---------------- RENDER: TOOL 47 BATCH ZIP PROCESSOR ---------------- */
  if (activeToolId === 'batchZipProcessor') {
    return (
      <div className="space-y-5">
        <div className="rounded-xl border border-slate-800 bg-[#050816]/85 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge tone="cyan" icon={<FolderArchive className="w-3.5 h-3.5" />}>
                {files.length} PDF{files.length === 1 ? '' : 's'} Queued
              </StatusBadge>
              <span className="text-xs text-slate-400">
                Processes each file independently &amp; packs 1 ZIP + SHA-256 manifest
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Load multiple PDFs above or use the 3-document demo bundle to test continuous Bates &amp; batch stamping.
            </p>
          </div>
          <ActionButton
            variant="secondary"
            size="sm"
            loading={busy}
            icon={<Sparkles className="w-3.5 h-3.5 text-[#00E5FF]" />}
            onClick={() => void handleLoadDemoBatch()}
          >
            Load 3 Demo PDFs
          </ActionButton>
        </div>

        {/* Operation Selector */}
        <div className="space-y-2">
          <span className="block text-sm font-medium text-slate-200">Batch Operation</span>
          <div className="flex flex-wrap gap-2">
            {BATCH_OPS.map((op) => (
              <button
                key={op.id}
                type="button"
                onClick={() => setBatchOp(op.id)}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold border transition-colors ${
                  batchOp === op.id
                    ? 'border-[#00E5FF] bg-[#00E5FF] text-[#050816]'
                    : 'border-slate-700 bg-[#050816] text-slate-300 hover:border-slate-600'
                }`}
              >
                {op.label}
              </button>
            ))}
          </div>
        </div>

        {/* Contextual Parameters */}
        <div className="rounded-xl border border-slate-800 bg-[#050816]/75 p-4 space-y-3">
          {batchOp === 'watermark' && (
            <div>
              <label htmlFor="batch-wm-text" className="block text-xs font-medium text-slate-300 mb-1.5">
                Diagonal Watermark Text
              </label>
              <input
                id="batch-wm-text"
                type="text"
                value={batchWmText}
                onChange={(e) => setBatchWmText(e.target.value)}
                className="w-full sm:max-w-sm min-h-[42px] rounded-xl border border-slate-700 bg-[#0b1229] px-3 text-sm text-slate-100 focus:border-[#00E5FF] focus:outline-none"
              />
            </div>
          )}

          {batchOp === 'bates' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
              <div>
                <label htmlFor="batch-bates-prefix" className="block text-xs font-medium text-slate-300 mb-1">
                  Bates Prefix
                </label>
                <input
                  id="batch-bates-prefix"
                  type="text"
                  value={batchBatesPrefix}
                  onChange={(e) => setBatchBatesPrefix(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#0b1229] px-3 text-sm font-mono text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="batch-bates-start" className="block text-xs font-medium text-slate-300 mb-1">
                  Start Number
                </label>
                <input
                  id="batch-bates-start"
                  type="number"
                  min={1}
                  value={batchBatesStart}
                  onChange={(e) => setBatchBatesStart(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full min-h-[42px] rounded-xl border border-slate-700 bg-[#0b1229] px-3 text-sm font-mono text-slate-100 focus:border-[#00E5FF] focus:outline-none"
                />
              </div>
              <label className="inline-flex items-center gap-2 min-h-[42px] text-xs text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={batchContinuousBates}
                  onChange={(e) => setBatchContinuousBates(e.target.checked)}
                  className="w-4 h-4 accent-[#00E5FF]"
                />
                <span>Continuous IDs across files</span>
              </label>
            </div>
          )}

          {batchOp === 'resize' && (
            <div className="flex flex-wrap gap-2">
              {(['A4', 'LETTER', 'LEGAL', 'A5'] as PageSizePreset[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setBatchResizePreset(p)}
                  className={`min-h-[40px] px-4 rounded-xl text-xs font-mono font-semibold border ${
                    batchResizePreset === p
                      ? 'border-[#00E5FF] bg-[#00E5FF] text-[#050816]'
                      : 'border-slate-700 text-slate-300'
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          )}

          {batchOp === 'rotate' && (
            <div className="flex flex-wrap gap-2">
              {([90, 180, 270] as const).map((deg) => (
                <button
                  key={deg}
                  type="button"
                  onClick={() => setBatchRotateDeg(deg)}
                  className={`min-h-[40px] px-4 rounded-xl text-xs font-mono font-semibold border ${
                    batchRotateDeg === deg
                      ? 'border-[#00E5FF] bg-[#00E5FF] text-[#050816]'
                      : 'border-slate-700 text-slate-300'
                  }`}
                >
                  {deg}° CW
                </button>
              ))}
            </div>
          )}

          {batchOp === 'qrVerify' && (
            <div>
              <label htmlFor="batch-qr-label" className="block text-xs font-medium text-slate-300 mb-1.5">
                QR Verification Badge Caption (Page 1 of Each PDF)
              </label>
              <input
                id="batch-qr-label"
                type="text"
                value={batchQrLabel}
                onChange={(e) => setBatchQrLabel(e.target.value)}
                className="w-full sm:max-w-sm min-h-[42px] rounded-xl border border-slate-700 bg-[#0b1229] px-3 text-sm text-slate-100 focus:border-[#00E5FF] focus:outline-none"
              />
            </div>
          )}

          <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={batchIncludeManifest}
              onChange={(e) => setBatchIncludeManifest(e.target.checked)}
              className="w-4 h-4 accent-[#00E5FF]"
            />
            <span>Include cryptographic batch-manifest-sha256.json inside ZIP archive</span>
          </label>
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

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
          <span className="text-xs text-slate-400">
            100% local <span className="font-mono">fflate</span> ZIP bundler · 0 bytes uploaded
          </span>
          <ActionButton
            variant="primary"
            size="lg"
            loading={busy}
            loadingLabel="Processing Batch..."
            icon={<FileArchive className="w-4 h-4" />}
            onClick={() => void handleRunBatchZip()}
          >
            Process Batch &amp; Build ZIP ({files.length})
          </ActionButton>
        </div>

        {batchResult && (
          <div className="rounded-2xl border border-emerald-500/35 bg-emerald-950/15 p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge tone="emerald" icon={<CheckCircle2 className="w-3.5 h-3.5" />}>
                    {batchResult.totalFiles} PDFs Packed
                  </StatusBadge>
                  <span className="text-xs font-mono text-slate-300 tabular-nums">
                    {batchResult.totalPages} pages · ZIP {formatBytes(batchResult.zipBytes.byteLength)} ·{' '}
                    {batchResult.totalDurationMs.toFixed(1)} ms
                  </span>
                </div>
                <p className="text-xs text-slate-400 font-mono truncate">{batchResult.zipFilename}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <ActionButton
                  variant="primary"
                  size="md"
                  icon={<Download className="w-4 h-4" />}
                  onClick={() =>
                    triggerFileDownload(batchResult.zipBytes, batchResult.zipFilename, 'application/zip')
                  }
                >
                  Download Batch ZIP
                </ActionButton>
                <ActionButton
                  variant="secondary"
                  size="md"
                  onClick={() =>
                    triggerFileDownload(
                      new TextEncoder().encode(batchResult.manifestJson),
                      'batch-manifest-sha256.json',
                      'application/json'
                    )
                  }
                >
                  Manifest JSON
                </ActionButton>
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#050816]/85 divide-y divide-slate-800/80">
              {batchResult.items.map((item, idx) => (
                <div
                  key={item.outputName}
                  className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-medium text-slate-100 truncate">{item.outputName}</p>
                    <p className="text-slate-400">
                      {item.note} · {item.pageCount}p · {formatBytes(item.outputBytes)} ·{' '}
                      <span className="font-mono text-cyan-300">
                        SHA-256: {item.outputSha256.slice(0, 12)}...
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const file = batchResult.processedFiles[idx];
                      if (file) triggerPdfDownload(file.bytes, file.name);
                    }}
                    className="min-h-[38px] px-3 rounded-lg border border-slate-700 text-slate-200 hover:border-[#00E5FF] hover:text-[#00E5FF] shrink-0 self-start sm:self-center"
                  >
                    Download PDF
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  /* ---------------- RENDER: TOOL 48 CAMERA DOCUMENT SCANNER ---------------- */
  if (activeToolId === 'cameraDocScanner') {
    return (
      <div className="space-y-5">
        <input
          ref={cameraFileInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          multiple
          className="sr-only"
          aria-label="Capture document photo from camera or gallery"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              void handleCaptureImageFiles(e.target.files);
              e.target.value = '';
            }
          }}
        />

        {/* Capture Action Bar */}
        <div className="rounded-xl border border-slate-800 bg-[#050816]/85 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="text-sm font-semibold text-slate-100">
              Mobile Camera &amp; Photo Document Scanner
            </p>
            <p className="text-xs text-slate-400">
              Detects dark desk borders automatically and enhances shadows into crisp printable PDF pages locally.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <ActionButton
              variant="primary"
              size="sm"
              icon={<Camera className="w-4 h-4" />}
              onClick={() => cameraFileInputRef.current?.click()}
            >
              Camera / Photo
            </ActionButton>
            <ActionButton
              variant="secondary"
              size="sm"
              icon={<ScanLine className="w-4 h-4 text-[#00E5FF]" />}
              onClick={() => void handleToggleLiveCamera()}
            >
              {cameraActive ? 'Stop Camera' : 'Live Viewfinder'}
            </ActionButton>
            <ActionButton
              variant="secondary"
              size="sm"
              icon={<Sparkles className="w-4 h-4 text-emerald-400" />}
              onClick={handleLoadDemoDeskScan}
            >
              Load Demo Desk Scan (2 Pages)
            </ActionButton>
          </div>
        </div>

        {/* Optional Live WebRTC Viewfinder */}
        {cameraActive && (
          <div className="rounded-2xl border border-[#00E5FF]/40 bg-[#050816] p-3 space-y-3">
            <video
              ref={videoRef}
              playsInline
              muted
              className="w-full max-h-[340px] rounded-xl bg-black object-contain"
            />
            <div className="flex justify-end gap-2">
              <ActionButton variant="primary" size="md" onClick={handleSnapCameraFrame}>
                Capture Page Frame
              </ActionButton>
            </div>
          </div>
        )}

        {/* Filter & Auto-Crop Controls */}
        <div className="rounded-xl border border-slate-800 bg-[#050816]/75 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-medium text-slate-200">Enhancement Filter</span>
            <label className="inline-flex items-center gap-2 text-xs text-slate-200 cursor-pointer min-h-[36px]">
              <input
                type="checkbox"
                checked={scanAutoCrop}
                onChange={(e) => setScanAutoCrop(e.target.checked)}
                className="w-4 h-4 accent-[#00E5FF]"
              />
              <span>Auto-Crop Desk Borders</span>
            </label>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {SCAN_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setScanFilter(f.id)}
                className={`rounded-xl border p-2.5 text-left transition-colors min-h-[56px] ${
                  scanFilter === f.id
                    ? 'border-[#00E5FF] bg-[#00E5FF]/15 text-slate-50'
                    : 'border-slate-800 bg-[#0b1229]/70 text-slate-300 hover:border-slate-700'
                }`}
              >
                <p className="text-xs font-semibold">{f.label}</p>
                <p className="text-[11px] text-slate-400 mt-0.5">{f.hint}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Scanned Page Grid */}
        {scannedPages.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-700/90 bg-[#050816]/50 p-8 text-center space-y-2">
            <p className="text-sm font-medium text-slate-200">No scanned pages yet</p>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Tap <strong>Camera / Photo</strong> to photograph receipts or paperwork, or tap{' '}
              <strong>Load Demo Desk Scan (2 Pages)</strong> to see Auto-Crop + Magic Color live.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {scannedPages.map((page, idx) => (
              <div
                key={page.id}
                className="rounded-2xl border border-slate-800 bg-[#050816]/90 overflow-hidden flex flex-col"
              >
                <div className="bg-slate-950 p-3 flex items-center justify-center min-h-[220px]">
                  <img
                    src={page.previewDataUrl}
                    alt={`Scanned page ${idx + 1}: ${page.name}`}
                    className="max-h-[220px] w-auto rounded-lg shadow-lg border border-slate-800"
                  />
                </div>
                <div className="p-3 border-t border-slate-800/80 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-100 truncate">
                      P{idx + 1} · {page.name}
                    </p>
                    {page.wasCropped && (
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shrink-0">
                        Auto-Cropped
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] font-mono text-slate-400 tabular-nums">
                    {page.processedWidth}×{page.processedHeight}px (src {page.rawWidth}×{page.rawHeight})
                  </p>
                  <div className="flex items-center justify-between gap-1 pt-1">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => rotateScanPage(page.id)}
                        aria-label={`Rotate scanned page ${idx + 1}`}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-slate-800 text-slate-300 hover:border-[#00E5FF] hover:text-[#00E5FF]"
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveScanPage(idx, -1)}
                        aria-label={`Move scanned page ${idx + 1} left`}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-slate-800 text-slate-300 disabled:opacity-30"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === scannedPages.length - 1}
                        onClick={() => moveScanPage(idx, 1)}
                        aria-label={`Move scanned page ${idx + 1} right`}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-slate-800 text-slate-300 disabled:opacity-30"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setScannedPages((prev) => prev.filter((p) => p.id !== page.id))}
                      aria-label={`Remove scanned page ${idx + 1}`}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-slate-800 text-slate-400 hover:text-rose-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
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

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
          <span className="text-xs font-mono text-slate-400 tabular-nums">
            {scannedPages.length} scanned page{scannedPages.length === 1 ? '' : 's'} · Filter: {scanFilter}
          </span>
          <ActionButton
            variant="primary"
            size="lg"
            loading={busy}
            loadingLabel="Building Scanned PDF..."
            icon={<ScanLine className="w-4 h-4" />}
            onClick={() => void handleBuildScannedPdf()}
            disabled={scannedPages.length === 0}
          >
            Build Scanned PDF ({scannedPages.length})
          </ActionButton>
        </div>

        {scanOutput && (
          <PrivacyReceiptPanel
            receipt={scanOutput.receipt}
            outputFilename={scanOutput.filename}
            outputBytes={scanOutput.bytes}
            onDownload={() => triggerPdfDownload(scanOutput.bytes, scanOutput.filename)}
            onChainIntoNextTool={async () => {
              await onChainOutput(scanOutput.bytes, scanOutput.filename);
              setScanOutput(null);
            }}
            extraNotes={scanOutput.notes}
          />
        )}
      </div>
    );
  }

  /* ---------------- RENDER: TOOL 49 ENCRYPTED LOCAL RECIPE VAULT ---------------- */
  const isUnlocked = unlockedPassphrase !== null;

  return (
    <div className="space-y-5">
      <input
        ref={vaultImportRef}
        type="file"
        accept="application/json,.json"
        className="sr-only"
        aria-label="Import encrypted recipe vault JSON"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleImportVaultFile(f);
          e.target.value = '';
        }}
      />

      {/* Vault Status Header */}
      <div className="rounded-xl border border-slate-800 bg-[#050816]/85 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            {isUnlocked ? (
              <StatusBadge tone="emerald" icon={<Unlock className="w-3.5 h-3.5" />}>
                Unlocked · {vaultRecipes.length} Recipe{vaultRecipes.length === 1 ? '' : 's'}
              </StatusBadge>
            ) : (
              <StatusBadge tone="amber" icon={<Lock className="w-3.5 h-3.5" />}>
                {storedEnvelope
                  ? `Locked · ${storedEnvelope.recipeCount} Encrypted Recipe${storedEnvelope.recipeCount === 1 ? '' : 's'}`
                  : 'No Local Vault Yet'}
              </StatusBadge>
            )}
            <span className="text-xs font-mono text-slate-400">
              PBKDF2-SHA256 (100k) · AES-256-GCM
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Recipes are encrypted with Web Crypto AES-256-GCM in local browser storage and portable to Termux CLI.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 shrink-0">
          <ActionButton
            variant="secondary"
            size="sm"
            icon={<Upload className="w-3.5 h-3.5 text-[#00E5FF]" />}
            onClick={() => vaultImportRef.current?.click()}
          >
            Import .vault.json
          </ActionButton>
          {storedEnvelope && (
            <ActionButton
              variant="secondary"
              size="sm"
              icon={<Download className="w-3.5 h-3.5 text-emerald-400" />}
              onClick={handleExportVaultFile}
            >
              Export Backup
            </ActionButton>
          )}
          {isUnlocked && (
            <ActionButton
              variant="danger"
              size="sm"
              icon={<Lock className="w-3.5 h-3.5" />}
              onClick={handleLockVault}
            >
              Lock Vault
            </ActionButton>
          )}
        </div>
      </div>

      {/* Locked Gate OR Unlocked Vault Manager */}
      {!isUnlocked ? (
        <div className="rounded-2xl border border-slate-800 bg-[#050816]/80 p-5 space-y-4">
          <div className="flex items-center gap-2.5 text-slate-100">
            <KeyRound className="w-5 h-5 text-[#00E5FF]" aria-hidden="true" />
            <h2 className="text-base font-semibold">
              {storedEnvelope ? 'Unlock Encrypted Recipe Vault' : 'Create Encrypted Local Recipe Vault'}
            </h2>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <label htmlFor="vault-passphrase-input" className="sr-only">
                Vault Master Passphrase
              </label>
              <input
                id="vault-passphrase-input"
                type={showPassphrase ? 'text' : 'password'}
                value={vaultPassphrase}
                onChange={(e) => {
                  setVaultPassphrase(e.target.value);
                  if (error) setError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleUnlockOrCreateVault();
                }}
                placeholder="Enter master passphrase (min 4 chars)..."
                className="w-full min-h-[44px] rounded-xl border border-slate-700 bg-[#0b1229] pl-3.5 pr-11 text-sm text-slate-100 focus:border-[#00E5FF] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassphrase((v) => !v)}
                aria-label={showPassphrase ? 'Hide passphrase' : 'Show passphrase'}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-100"
              >
                {showPassphrase ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <ActionButton
              variant="primary"
              size="md"
              loading={busy}
              loadingLabel="Deriving Key..."
              icon={storedEnvelope ? <Unlock className="w-4 h-4" /> : <ShieldCheck className="w-4 h-4" />}
              onClick={() => void handleUnlockOrCreateVault()}
            >
              {storedEnvelope ? 'Unlock Vault' : 'Create & Seal Vault'}
            </ActionButton>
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
        </div>
      ) : (
        <div className="space-y-4">
          {/* Quick Add New Recipe into Encrypted Vault */}
          <div className="rounded-2xl border border-slate-800 bg-[#050816]/80 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-100">Add New Encrypted Recipe</h3>
              <ActionButton
                variant="secondary"
                size="sm"
                icon={<Sparkles className="w-3.5 h-3.5 text-[#00E5FF]" />}
                onClick={() => void handleSeedVaultRecipes()}
              >
                Seed Enterprise Recipes
              </ActionButton>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                aria-label="New vault recipe name"
                value={newRecipeName}
                onChange={(e) => setNewRecipeName(e.target.value)}
                placeholder="e.g. Court Filing Sanitize & Bates"
                className="flex-1 min-h-[42px] rounded-xl border border-slate-700 bg-[#0b1229] px-3 text-sm text-slate-100 focus:border-[#00E5FF] focus:outline-none"
              />
              <ActionButton
                variant="primary"
                size="md"
                loading={busy}
                icon={<Plus className="w-4 h-4" />}
                onClick={() => void handleAddCustomVaultRecipe()}
              >
                Encrypt &amp; Save
              </ActionButton>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                ['deepScrub', 'watermark', 'pageNumbers', 'bates', 'resize', 'dedupImages', 'optimize'] as PipelineStep['type'][]
              ).map((stepType) => {
                const active = newRecipeSteps.includes(stepType);
                return (
                  <button
                    key={stepType}
                    type="button"
                    onClick={() =>
                      setNewRecipeSteps((prev) =>
                        prev.includes(stepType)
                          ? prev.filter((s) => s !== stepType)
                          : [...prev, stepType]
                      )
                    }
                    className={`min-h-[34px] px-2.5 rounded-lg text-xs font-mono border transition-colors ${
                      active
                        ? 'border-[#00E5FF]/60 bg-[#00E5FF]/15 text-[#00E5FF]'
                        : 'border-slate-800 bg-[#0b1229] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {active ? '✓ ' : '+ '}
                    {stepType}
                  </button>
                );
              })}
            </div>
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

          {/* Decrypted Vault Recipe Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {vaultRecipes.map((recipe) => (
              <div
                key={recipe.id}
                className="rounded-2xl border border-slate-800 bg-[#050816]/85 p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-semibold text-slate-100 truncate">{recipe.name}</h4>
                    <span className="text-[11px] font-mono text-[#00E5FF] shrink-0">
                      {recipe.steps.length} steps
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">{recipe.description}</p>
                  <p className="text-[11px] font-mono text-slate-300 truncate">
                    {recipe.steps.map((s) => getStepLabel(s)).join(' → ')}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                  <ActionButton
                    variant="primary"
                    size="sm"
                    loading={busy}
                    icon={<Play className="w-3.5 h-3.5 fill-current" />}
                    onClick={() => void handleRunVaultRecipe(recipe)}
                    disabled={!primaryFile}
                  >
                    {primaryFile ? 'Run on Active PDF' : 'Load PDF to Run'}
                  </ActionButton>
                  <button
                    type="button"
                    onClick={() => void handleDeleteVaultRecipe(recipe.id)}
                    aria-label={`Delete recipe ${recipe.name}`}
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-400"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {vaultRunOutput && (
            <PrivacyReceiptPanel
              receipt={vaultRunOutput.receipt}
              outputFilename={vaultRunOutput.filename}
              outputBytes={vaultRunOutput.bytes}
              onDownload={() => triggerPdfDownload(vaultRunOutput.bytes, vaultRunOutput.filename)}
              onChainIntoNextTool={async () => {
                await onChainOutput(vaultRunOutput.bytes, vaultRunOutput.filename);
                setVaultRunOutput(null);
              }}
              extraNotes={vaultRunOutput.notes}
            />
          )}
        </div>
      )}
    </div>
  );
};
