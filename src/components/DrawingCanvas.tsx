import React, { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Eraser, RotateCcw } from 'lucide-react';

export interface StrokePoint {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
}

export interface InkStroke {
  points: StrokePoint[];
  widthRatio: number; // width relative to logical width 640
}

export interface DrawingCanvasHandle {
  clear: () => void;
  undo: () => void;
  captureSnapshot: (maxWidth?: number) => string;
  getStrokeCount: () => number;
}

interface DrawingCanvasProps {
  disabled: boolean;
  roundKey: number;
  onStrokeActivity: (strokeCount: number, snapshotDataUrl: string) => void;
  onClear?: () => void;
  overlay?: React.ReactNode;
}

const INK_COLOR = '#111827';
const NIB_SIZES = [
  { id: 'fine', label: 'Fine', px: 4 },
  { id: 'medium', label: 'Medium', px: 7 },
  { id: 'bold', label: 'Bold', px: 11 },
] as const;

function drawSmoothStroke(
  ctx: CanvasRenderingContext2D,
  stroke: InkStroke,
  width: number,
  height: number
) {
  const pts = stroke.points;
  if (pts.length === 0) return;

  ctx.strokeStyle = INK_COLOR;
  ctx.fillStyle = INK_COLOR;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const strokePx = Math.max(1.5, stroke.widthRatio * width);
  ctx.lineWidth = strokePx;

  if (pts.length === 1) {
    ctx.beginPath();
    ctx.arc(pts[0].x * width, pts[0].y * height, strokePx / 2, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(pts[0].x * width, pts[0].y * height);

  for (let i = 1; i < pts.length - 1; i++) {
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const midX = ((p1.x + p2.x) * 0.5) * width;
    const midY = ((p1.y + p2.y) * 0.5) * height;
    ctx.quadraticCurveTo(p1.x * width, p1.y * height, midX, midY);
  }

  const last = pts[pts.length - 1];
  ctx.lineTo(last.x * width, last.y * height);
  ctx.stroke();
}

export const DrawingCanvas = React.forwardRef<DrawingCanvasHandle, DrawingCanvasProps>(
  function DrawingCanvas({ disabled, roundKey, onStrokeActivity, onClear, overlay }, ref) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);

    const strokesRef = useRef<InkStroke[]>([]);
    const activeStrokeRef = useRef<InkStroke | null>(null);
    const isDrawingRef = useRef(false);
    const lastLiveEmitRef = useRef<number>(0);

    const [nibId, setNibId] = useState<'fine' | 'medium' | 'bold'>('medium');
    const [strokeCount, setStrokeCount] = useState(0);

    const nibPx = NIB_SIZES.find((n) => n.id === nibId)?.px ?? 7;

    const redrawCanvas = useCallback(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssWidth = canvas.width / dpr;
      const cssHeight = canvas.height / dpr;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, cssWidth, cssHeight);

      for (const stroke of strokesRef.current) {
        drawSmoothStroke(ctx, stroke, cssWidth, cssHeight);
      }
      if (activeStrokeRef.current) {
        drawSmoothStroke(ctx, activeStrokeRef.current, cssWidth, cssHeight);
      }
      ctx.restore();
    }, []);

    const captureSnapshot = useCallback((targetWidth = 256): string => {
      const targetHeight = Math.round(targetWidth * 0.75);
      const offscreen = document.createElement('canvas');
      offscreen.width = targetWidth;
      offscreen.height = targetHeight;
      const ctx = offscreen.getContext('2d');
      if (!ctx) return '';

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetWidth, targetHeight);

      const allStrokes = activeStrokeRef.current
        ? [...strokesRef.current, activeStrokeRef.current]
        : strokesRef.current;

      for (const stroke of allStrokes) {
        // Slightly boost stroke weight on downscaled snapshot for crisp model visibility
        const boosted: InkStroke = {
          points: stroke.points,
          widthRatio: Math.max(stroke.widthRatio, 0.014),
        };
        drawSmoothStroke(ctx, boosted, targetWidth, targetHeight);
      }

      return offscreen.toDataURL('image/png');
    }, []);

    const clearCanvas = useCallback(() => {
      strokesRef.current = [];
      activeStrokeRef.current = null;
      isDrawingRef.current = false;
      setStrokeCount(0);
      redrawCanvas();
      onClear?.();
    }, [onClear, redrawCanvas]);

    const undoStroke = useCallback(() => {
      if (strokesRef.current.length === 0) return;
      strokesRef.current = strokesRef.current.slice(0, -1);
      const count = strokesRef.current.length;
      setStrokeCount(count);
      redrawCanvas();
      if (count > 0) {
        onStrokeActivity(count, captureSnapshot(256));
      } else {
        onClear?.();
      }
    }, [captureSnapshot, onClear, onStrokeActivity, redrawCanvas]);

    useImperativeHandle(
      ref,
      () => ({
        clear: clearCanvas,
        undo: undoStroke,
        captureSnapshot,
        getStrokeCount: () => strokesRef.current.length,
      }),
      [captureSnapshot, clearCanvas, undoStroke]
    );

    // Reset canvas cleanly on new round
    useEffect(() => {
      strokesRef.current = [];
      activeStrokeRef.current = null;
      isDrawingRef.current = false;
      setStrokeCount(0);
      redrawCanvas();
    }, [roundKey, redrawCanvas]);

    // ResizeObserver for crisp high-DPI canvas sizing
    useEffect(() => {
      const container = containerRef.current;
      const canvas = canvasRef.current;
      if (!container || !canvas) return;

      const syncSize = () => {
        const rect = container.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const w = Math.round(rect.width * dpr);
        const h = Math.round(rect.height * dpr);
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
          redrawCanvas();
        }
      };

      syncSize();
      const observer = new ResizeObserver(syncSize);
      observer.observe(container);
      return () => observer.disconnect();
    }, [redrawCanvas]);

    // Keyboard shortcuts: Ctrl/Cmd+Z for undo, Escape/C for clear (when not typing in an input)
    useEffect(() => {
      if (disabled) return;
      const handleKeyDown = (e: KeyboardEvent) => {
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
          e.preventDefault();
          undoStroke();
        }
      };
      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
    }, [disabled, undoStroke]);

    const getNormalizedPoint = (e: React.PointerEvent<HTMLCanvasElement>): StrokePoint => {
      const canvas = canvasRef.current!;
      const rect = canvas.getBoundingClientRect();
      const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
      return { x, y };
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (disabled || e.button > 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      isDrawingRef.current = true;
      lastLiveEmitRef.current = Date.now();
      const pt = getNormalizedPoint(e);
      activeStrokeRef.current = {
        points: [pt],
        widthRatio: nibPx / 640,
      };
      redrawCanvas();
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!isDrawingRef.current || disabled || !activeStrokeRef.current) return;
      const pt = getNormalizedPoint(e);
      const pts = activeStrokeRef.current.points;
      const prev = pts[pts.length - 1];
      const distSq = (pt.x - prev.x) ** 2 + (pt.y - prev.y) ** 2;
      if (distSq < 0.000012) return;

      pts.push(pt);
      redrawCanvas();

      // Emit mid-stroke snapshot at most once every 950ms for long continuous lines
      const now = Date.now();
      if (now - lastLiveEmitRef.current >= 950 && pts.length >= 6) {
        lastLiveEmitRef.current = now;
        const count = strokesRef.current.length + 1;
        onStrokeActivity(count, captureSnapshot(256));
      }
    };

    const finishStroke = () => {
      if (!isDrawingRef.current || !activeStrokeRef.current) return;
      isDrawingRef.current = false;
      strokesRef.current = [...strokesRef.current, activeStrokeRef.current];
      activeStrokeRef.current = null;
      const count = strokesRef.current.length;
      setStrokeCount(count);
      redrawCanvas();
      onStrokeActivity(count, captureSnapshot(256));
    };

    return (
      <div className="flex flex-col gap-3">
        {/* Paper sheet container */}
        <div
          ref={containerRef}
          className="paper-sheet relative w-full aspect-[4/3] rounded-xl border border-slate-200 overflow-hidden select-none"
        >
          {/* Subtle corner registration marks */}
          <div className="pointer-events-none absolute inset-3 border border-slate-100/80 rounded-lg" />

          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishStroke}
            onPointerCancel={finishStroke}
            className={`relative z-10 block h-full w-full touch-none ${
              disabled ? 'cursor-default' : 'cursor-crosshair'
            }`}
          />

          {strokeCount === 0 && !disabled && (
            <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
              <p className="text-sm font-medium text-slate-400">
                Draw with your mouse, trackpad, or stylus
              </p>
            </div>
          )}

          {overlay}
        </div>

        {/* Crisp tactile ink toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-1">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70">
            {NIB_SIZES.map((nib) => {
              const active = nibId === nib.id;
              return (
                <button
                  key={nib.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => setNibId(nib.id)}
                  className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span
                    className="inline-block rounded-full bg-slate-900"
                    style={{
                      width: nib.id === 'fine' ? 5 : nib.id === 'medium' ? 8 : 11,
                      height: nib.id === 'fine' ? 5 : nib.id === 'medium' ? 8 : 11,
                    }}
                  />
                  <span>{nib.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={disabled || strokeCount === 0}
              onClick={undoStroke}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap shrink-0 cursor-pointer"
              title="Undo last stroke (Ctrl+Z)"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Undo</span>
            </button>
            <button
              type="button"
              disabled={disabled || strokeCount === 0}
              onClick={clearCanvas}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 transition-colors disabled:opacity-40 disabled:pointer-events-none whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>Clear Sheet</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
);
