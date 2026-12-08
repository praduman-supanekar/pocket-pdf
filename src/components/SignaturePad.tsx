import React, { useEffect, useRef, useState } from 'react';
import { Check, Eraser, PenTool, ShieldAlert } from 'lucide-react';
import { formatBytes } from '../core/privacyProof';
import { ActionButton } from './ui/ActionButton';
import { StatusBadge } from './ui/StatusBadge';

interface SignaturePadProps {
  savedPngBytes: Uint8Array | null;
  onSavePng: (pngBytes: Uint8Array | null) => void;
}

const INK_OPTIONS = [
  { id: 'slate', label: 'Obsidian Ink', hex: '#0f172a' },
  { id: 'blue', label: 'Contract Blue', hex: '#1d4ed8' },
  { id: 'black', label: 'Pure Black', hex: '#000000' },
] as const;

const LOGICAL_WIDTH = 560;
const LOGICAL_HEIGHT = 180;

function dataUrlToUint8Array(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] ?? '';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export const SignaturePad: React.FC<SignaturePadProps> = ({ savedPngBytes, onSavePng }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);

  const [inkHex, setInkHex] = useState<string>(INK_OPTIONS[0].hex);
  const [strokeWidth, setStrokeWidth] = useState(3);
  const [hasStrokes, setHasStrokes] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = LOGICAL_WIDTH * dpr;
    canvas.height = LOGICAL_HEIGHT * dpr;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.scale(dpr, dpr);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
    }
  }, []);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * LOGICAL_WIDTH,
      y: ((e.clientY - rect.top) / rect.height) * LOGICAL_HEIGHT,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = getPoint(e);
    lastPointRef.current = pt;

    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = inkHex;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, strokeWidth / 2, 0, Math.PI * 2);
      ctx.fill();
    }
    setHasStrokes(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    const prev = lastPointRef.current;
    if (!canvas || !prev) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const pt = getPoint(e);
    ctx.strokeStyle = inkHex;
    ctx.lineWidth = strokeWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();

    lastPointRef.current = pt;
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    lastPointRef.current = null;
    try {
      canvasRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if capture already released
    }
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
    }
    setHasStrokes(false);
    onSavePng(null);
  };

  const handleSave = () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasStrokes) return;
    const dataUrl = canvas.toDataURL('image/png');
    const bytes = dataUrlToUint8Array(dataUrl);
    onSavePng(bytes);
  };

  return (
    <div className="space-y-3.5">
      {/* Explicit Non-Cryptographic Visual Notice */}
      <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
        <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" aria-hidden="true" />
        <div>
          <span className="font-semibold text-amber-100">
            Visual Signature — Non-Cryptographic:
          </span>{' '}
          Embeds your drawn transparent PNG onto the PDF page locally. Does not apply an X.509
          digital certificate.
        </div>
      </div>

      {/* Ink Color & Thickness Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-400">Ink:</span>
          {INK_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setInkHex(opt.hex)}
              className={`inline-flex items-center gap-2 min-h-[44px] px-3 rounded-xl border text-xs font-medium transition-colors ${
                inkHex === opt.hex
                  ? 'border-[#00E5FF] bg-[#00E5FF]/15 text-[#00E5FF]'
                  : 'border-slate-700 bg-[#050816] text-slate-300 hover:border-slate-600'
              }`}
            >
              <span
                className="w-3 h-3 rounded-full border border-white/30 shrink-0"
                style={{ backgroundColor: opt.hex }}
                aria-hidden="true"
              />
              <span>{opt.label}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2.5">
          <label htmlFor="sig-stroke" className="text-xs font-medium text-slate-400">
            Pen ({strokeWidth}px)
          </label>
          <input
            id="sig-stroke"
            type="range"
            min={2}
            max={6}
            step={0.5}
            value={strokeWidth}
            onChange={(e) => setStrokeWidth(Number(e.target.value))}
            className="w-24 accent-[#00E5FF]"
          />
        </div>
      </div>

      {/* Touch-Friendly Drawing Surface */}
      <div className="relative rounded-2xl border border-slate-700 bg-slate-50 overflow-hidden shadow-inner">
        <canvas
          ref={canvasRef}
          data-testid="signature-pad-canvas"
          aria-label="Signature drawing pad"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          className="block w-full h-[160px] sm:h-[180px] touch-none cursor-crosshair select-none"
        />
        {/* Baseline signature guide */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-6 right-6 bottom-8 border-b border-dashed border-slate-300"
        />
        {!hasStrokes && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="inline-flex items-center gap-2 text-sm font-medium text-slate-400">
              <PenTool className="w-4 h-4" aria-hidden="true" />
              Draw your signature with finger, stylus, or mouse
            </span>
          </div>
        )}
      </div>

      {/* Action Buttons & Saved PNG Status */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <ActionButton
            variant="secondary"
            size="md"
            icon={<Eraser className="w-4 h-4" />}
            onClick={handleClear}
            disabled={!hasStrokes && !savedPngBytes}
          >
            Clear Pad
          </ActionButton>
          <ActionButton
            variant="emerald"
            size="md"
            icon={<Check className="w-4 h-4" />}
            onClick={handleSave}
            disabled={!hasStrokes}
          >
            Save Signature PNG
          </ActionButton>
        </div>

        {savedPngBytes ? (
          <StatusBadge tone="emerald">
            Signature PNG Ready · {formatBytes(savedPngBytes.byteLength)}
          </StatusBadge>
        ) : (
          <span className="text-xs text-slate-400">
            Tap &ldquo;Save Signature PNG&rdquo; after drawing to stamp it onto your PDF.
          </span>
        )}
      </div>
    </div>
  );
};
