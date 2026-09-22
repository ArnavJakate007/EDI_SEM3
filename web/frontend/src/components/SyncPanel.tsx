import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { BrutalPanel } from "./brutal";
import type { Rect } from "../lib/fields";
import { panBy, pixelAt, visibleRect, zoomAt, type View } from "../lib/view";

export type Tool = "pan" | "select" | "inspect";

type Props = {
  title: string;
  subtitle?: ReactNode;
  source: CanvasImageSource | null;
  /** Image size in pixels (all panels share it). */
  width: number;
  height: number;
  view: View;
  onView: (view: View) => void;
  tool: Tool;
  /** Pixel under the pointer in any panel, drawn as a crosshair in every panel. */
  hover: { x: number; y: number } | null;
  onHover: (p: { x: number; y: number } | null) => void;
  onRegion: (r: Rect) => void;
  onPick: (p: { x: number; y: number }) => void;
  missing?: string;
};

/**
 * One of the three synchronised comparison panels. The view (zoom + centre) lives
 * in image pixels and is shared, so panning or zooming any panel moves all three
 * over exactly the same region.
 */
export function SyncPanel(props: Props) {
  const {
    title, subtitle, source, width, height, view, onView, tool, hover, onHover, onRegion, onPick, missing,
  } = props;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ fx: number; fy: number; view: View; moved: boolean } | null>(null);
  const [selection, setSelection] = useState<{ a: { x: number; y: number }; b: { x: number; y: number } } | null>(null);
  const viewRef = useRef(view);
  viewRef.current = view;

  const frac = (e: { clientX: number; clientY: number }) => {
    const r = canvasRef.current!.getBoundingClientRect();
    return { fx: (e.clientX - r.left) / r.width, fy: (e.clientY - r.top) / r.height };
  };

  // Draw: the shared view window, the shared crosshair, any selection in progress.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const cw = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const ch = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== cw) canvas.width = cw;
    if (canvas.height !== ch) canvas.height = ch;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, cw, ch);
    if (!source) return;

    const r = visibleRect(view, width, height);
    // Past ~3x, show pixels as crisp blocks: interpolating them would invent detail.
    ctx.imageSmoothingEnabled = view.zoom < 3;
    ctx.drawImage(source, r.x, r.y, r.w, r.h, 0, 0, cw, ch);

    const sx = cw / r.w;
    const toScreen = (x: number, y: number) => [(x - r.x) * sx, (y - r.y) * sx] as const;
    const stroke = getComputedStyle(document.documentElement).getPropertyValue("--border").trim() || "#000";

    if (hover) {
      const [hx, hy] = toScreen(hover.x + 0.5, hover.y + 0.5);
      ctx.lineWidth = 2 * dpr;
      ctx.strokeStyle = stroke;
      ctx.beginPath();
      ctx.moveTo(hx, 0); ctx.lineTo(hx, ch);
      ctx.moveTo(0, hy); ctx.lineTo(cw, hy);
      ctx.stroke();
    }
    if (selection) {
      const [x0, y0] = toScreen(Math.min(selection.a.x, selection.b.x), Math.min(selection.a.y, selection.b.y));
      const [x1, y1] = toScreen(Math.max(selection.a.x, selection.b.x) + 1, Math.max(selection.a.y, selection.b.y) + 1);
      ctx.lineWidth = 3 * dpr;
      ctx.strokeStyle = stroke;
      ctx.setLineDash([8 * dpr, 6 * dpr]);
      ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
      ctx.setLineDash([]);
    }
  }, [source, view, width, height, hover, selection]);

  // Redraw at the new backing size when the panel resizes.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ro = new ResizeObserver(() => onView({ ...viewRef.current }));
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [onView]);

  // Wheel zoom needs a non-passive listener to stop the page scrolling.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const { fx, fy } = frac(e);
      onView(zoomAt(viewRef.current, e.deltaY < 0 ? 1.25 : 0.8, fx, fy, width, height));
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, [onView, width, height]);

  const onPointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!source) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const { fx, fy } = frac(e);
    drag.current = { fx, fy, view, moved: false };
    if (tool === "select") {
      const p = pixelAt(view, fx, fy, width, height);
      setSelection({ a: p, b: p });
    }
  };

  const onPointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const { fx, fy } = frac(e);
    const p = pixelAt(view, fx, fy, width, height);
    onHover(p.x >= 0 && p.y >= 0 && p.x < width && p.y < height ? p : null);
    const d = drag.current;
    if (!d) return;
    if (Math.abs(fx - d.fx) + Math.abs(fy - d.fy) > 0.005) d.moved = true;
    if (tool === "pan") onView(panBy(d.view, fx - d.fx, fy - d.fy, width, height));
    if (tool === "select") setSelection((s) => (s ? { a: s.a, b: p } : s));
  };

  const onPointerUp = (e: PointerEvent<HTMLCanvasElement>) => {
    const d = drag.current;
    drag.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    if (!d) return;
    const { fx, fy } = frac(e);
    const p = pixelAt(view, fx, fy, width, height);
    if (tool === "select" && selection) {
      const x0 = Math.max(0, Math.min(selection.a.x, p.x));
      const y0 = Math.max(0, Math.min(selection.a.y, p.y));
      const x1 = Math.min(width, Math.max(selection.a.x, p.x) + 1);
      const y1 = Math.min(height, Math.max(selection.a.y, p.y) + 1);
      setSelection(null);
      if (x1 - x0 >= 4 && y1 - y0 >= 4) onRegion({ x0, y0, x1, y1 });
    } else if (tool === "inspect" && !d.moved) {
      onPick(p);
    }
  };

  return (
    <BrutalPanel as="figure" className="sync-panel" title={title} actions={subtitle}>
      <div className="sync-panel__stage">
        <canvas
          ref={canvasRef}
          className={`sync-panel__canvas sync-panel__canvas--${tool}`}
          role="img"
          aria-label={`${title}${missing ? `: ${missing}` : ""}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => { drag.current = null; setSelection(null); }}
          onPointerLeave={() => onHover(null)}
          onDoubleClick={() => onView({ zoom: 1, cx: width / 2, cy: height / 2 })}
        />
        {!source && <p className="sync-panel__empty muted">{missing ?? "Loading…"}</p>}
      </div>
    </BrutalPanel>
  );
}
