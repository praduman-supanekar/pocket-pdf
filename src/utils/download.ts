import type { ImageInput } from '../core/pdfEngine';

export function triggerFileDownload(
  data: Uint8Array | string,
  filename: string,
  mimeType: string
): void {
  const blob =
    typeof data === 'string'
      ? new Blob([data], { type: mimeType })
      : (() => {
          const copy = new Uint8Array(data.byteLength);
          copy.set(data);
          return new Blob([copy.buffer], { type: mimeType });
        })();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function triggerPdfDownload(bytes: Uint8Array, filename: string): void {
  const safeName = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
  triggerFileDownload(bytes, safeName, 'application/pdf');
}

export function canShareFileNative(filename = 'document.pdf', mimeType = 'application/pdf'): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function' || typeof File === 'undefined') {
    return false;
  }
  if (typeof navigator.canShare !== 'function') return false;
  try {
    const probe = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], filename, { type: mimeType });
    return navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

export async function sharePdfNative(
  bytes: Uint8Array,
  filename: string
): Promise<'shared' | 'cancelled' | 'unsupported'> {
  const safeName = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
  if (!canShareFileNative(safeName, 'application/pdf')) {
    return 'unsupported';
  }
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const file = new File([copy.buffer], safeName, { type: 'application/pdf' });
  try {
    await navigator.share({
      title: safeName,
      text: 'Processed 100% locally with PocketPDF',
      files: [file],
    });
    return 'shared';
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return 'cancelled';
    }
    return 'unsupported';
  }
}

/**
 * Generates two crisp demo PNG slides locally via HTML5 Canvas so users can test
 * Images-to-PDF in 1 click without needing image files on disk.
 */
export async function createDemoPngInputs(): Promise<ImageInput[]> {
  const specs = [
    {
      name: 'receipt-scan-01.png',
      width: 800,
      height: 1040,
      title: 'PocketPDF Sample Image 01',
      subtitle: 'Portrait Document Scan (800 x 1040 PNG)',
      accent: '#06b6d4',
    },
    {
      name: 'whiteboard-slide-02.png',
      width: 1040,
      height: 740,
      title: 'PocketPDF Sample Image 02',
      subtitle: 'Landscape Architecture Slide (1040 x 740 PNG)',
      accent: '#10b981',
    },
  ];

  const results: ImageInput[] = [];
  for (const spec of specs) {
    const canvas = document.createElement('canvas');
    canvas.width = spec.width;
    canvas.height = spec.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    ctx.fillStyle = '#0b1229';
    ctx.fillRect(0, 0, spec.width, spec.height);

    ctx.strokeStyle = spec.accent;
    ctx.lineWidth = 6;
    ctx.strokeRect(36, 36, spec.width - 72, spec.height - 72);

    ctx.fillStyle = spec.accent;
    ctx.fillRect(72, 92, 120, 8);

    ctx.fillStyle = '#f1f5f9';
    ctx.font = 'bold 38px sans-serif';
    ctx.fillText(spec.title, 72, 160);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '24px sans-serif';
    ctx.fillText(spec.subtitle, 72, 212);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '20px sans-serif';
    ctx.fillText('Generated 100% locally in browser canvas for instant', 72, 290);
    ctx.fillText('Images-to-PDF conversion testing with zero network upload.', 72, 326);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) continue;
    const buf = await blob.arrayBuffer();
    results.push({
      bytes: new Uint8Array(buf),
      mimeType: 'image/png',
      name: spec.name,
    });
  }
  return results;
}
