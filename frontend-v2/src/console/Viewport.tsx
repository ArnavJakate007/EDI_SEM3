import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { cssGradient } from "../domain/colormap";
import { fmtK, valueAt, type Field, type Rect } from "../domain/field";
import { formatDeg, niceStep, ticks } from "../domain/graticule";
import { baseScale, clampView, initialView, pixelToLatLon, screenToImage, zoomAt, type FitMode, type Size, type View } from "../domain/view";
import type { BBox } from "../api/types";
import { Glyph, Icon, type Role } from "../ui/icons";
import type { Layer, ScaleSpec } from "./useLayers";

export type Arrangement = "single" | "swipe" | "side";
export type Tool = "pan" | "region";

type Props = {
  layers: Layer[];
  arrangement: Arrangement;
  aId: string; bId: string;
  fit: FitMode; onFit: (m: FitMode) => void;
  grid: boolean; onGrid: (g: boolean) => void;
  bbox: BBox | null;
  scale: ScaleSpec;
  /** Fields that can be read under the cursor, keyed by layer id. */
  readable: Record<string, Field | null | undefined>;
  tool: Tool; onTool: (t: Tool) => void; allowRegion: boolean;
  region: Rect | null; onRegion: (r: Rect | null) => void;
  resetKey: string;
  busy: boolean; error?: string;
  chipsHint?: string;
};

const ROLE_WORD: Record<Role, string> = { observed: "Observed", synthetic: "Synthetic", model: "Synthetic", truth: "Held-out truth", baseline: "Baseline", error: "Error", sigma: "Uncertainty" };

type Pane = { x: number; y: number; w: number; h: number; layer: Layer; clipX?: number };

function panesFor(arr: Arrangement, box: Size, layers: Layer[], aId: string, bId: string, split: number): Pane[] {
  const A = layers.find((l) => l.id === aId) ?? layers[0];
  const B = layers.find((l) => l.id === bId) ?? layers[1] ?? A;
  if (!A) return [];
  if (arr === "side" && layers.length > 1) {
    const w = box.w / 2;
    return [{ x: 0, y: 0, w, h: box.h, layer: A }, { x: w, y: 0, w, h: box.h, layer: B }];
  }
  if (arr === "swipe" && layers.length > 1) return [{ x: 0, y: 0, w: box.w, h: box.h, layer: A }, { x: 0, y: 0, w: box.w, h: box.h, layer: B, clipX: split * box.w }];
  return [{ x: 0, y: 0, w: box.w, h: box.h, layer: A }];
}

function drawPane(ctx: CanvasRenderingContext2D, p: Pane, view: View, bbox: BBox | null, grid: boolean) {
  const { pic } = p.layer;
  ctx.save();
  ctx.beginPath();
  ctx.rect(p.clipX ?? p.x, p.y, p.w - ((p.clipX ?? p.x) - p.x), p.h);
  ctx.clip();
  const ox = p.x + p.w / 2 - view.cx * view.scale, oy = p.y + p.h / 2 - view.cy * view.scale;
  ctx.imageSmoothingEnabled = view.scale < 4;
  ctx.drawImage(pic.source, ox, oy, pic.width * view.scale, pic.height * view.scale);
  if (grid && bbox) drawGraticule(ctx, ox, oy, view.scale, pic.width, pic.height, bbox);
  // Frame outline: shape-coded by provenance (solid / dashed / double / dotted), not only colour.
  const r = p.layer.role;
  ctx.lineWidth = r === "truth" ? 3 : 1.5;
  ctx.strokeStyle = { observed: "#62c9e8", synthetic: "#f3b748", model: "#f3b748", truth: "#9be28a", baseline: "#93a4b0", error: "#ee5a96", sigma: "#ee5a96" }[r];
  ctx.setLineDash(r === "model" || r === "synthetic" ? [7, 5] : r === "baseline" ? [2, 4] : []);
  ctx.strokeRect(ox - 0.5, oy - 0.5, pic.width * view.scale + 1, pic.height * view.scale + 1);
  if (r === "truth") {
    ctx.lineWidth = 1; ctx.setLineDash([]); ctx.strokeStyle = "#05080b";
    ctx.strokeRect(ox + 1, oy + 1, pic.width * view.scale - 2, pic.height * view.scale - 2);
  }
  ctx.restore();
}

function drawGraticule(ctx: CanvasRenderingContext2D, ox: number, oy: number, s: number, w: number, h: number, bbox: BBox) {
  const [minLon, minLat, maxLon, maxLat] = bbox;
  const lonStep = niceStep(maxLon - minLon), latStep = niceStep(maxLat - minLat);
  ctx.save();
  ctx.lineWidth = 1; ctx.setLineDash([]); ctx.strokeStyle = "rgba(255,255,255,.2)";
  ctx.font = '500 10.5px "IBM Plex Mono", monospace'; ctx.fillStyle = "rgba(255,255,255,.82)"; ctx.shadowColor = "#000"; ctx.shadowBlur = 3;
  for (const lon of ticks(minLon, maxLon, lonStep)) {
    const x = ox + ((lon - minLon) / (maxLon - minLon)) * w * s;
    ctx.beginPath(); ctx.moveTo(x + 0.5, oy); ctx.lineTo(x + 0.5, oy + h * s); ctx.stroke();
    ctx.fillText(formatDeg(lon, "lon"), x + 4, oy + 13);
  }
  for (const lat of ticks(minLat, maxLat, latStep)) {
    const y = oy + ((maxLat - lat) / (maxLat - minLat)) * h * s;
    ctx.beginPath(); ctx.moveTo(ox, y + 0.5); ctx.lineTo(ox + w * s, y + 0.5); ctx.stroke();
    ctx.fillText(formatDeg(lat, "lat"), ox + 5, y - 4);
  }
  ctx.restore();
}

export function Viewport(p: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const [box, setBox] = useState<Size>({ w: 0, h: 0 });
  const [view, setView] = useState<View>({ scale: 1, cx: 0, cy: 0 });
  const touched = useRef(false);
  const [split, setSplit] = useState(0.5);
  const [hover, setHover] = useState<{ x: number; y: number; pane: number } | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ kind: "pan" | "region" | "pinch"; sx: number; sy: number; view: View; d0?: number; start?: [number, number] } | null>(null);

  const panes = useMemo(() => panesFor(p.arrangement, box, p.layers, p.aId, p.bId, split), [p.arrangement, box, p.layers, p.aId, p.bId, split]);
  const image: Size | null = panes[0] ? { w: panes[0].layer.pic.width, h: panes[0].layer.pic.height } : null;
  const paneBox: Size = panes[0] ? { w: panes[0].w, h: panes[0].h } : box;
  const minScale = image ? baseScale(image, paneBox, "fit") * 0.6 : 0.1;

  useLayoutEffect(() => {
    const el = wrap.current!;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el); setBox({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  // New run, new frame size, new arrangement or fit mode → reframe, unless the user is mid-exploration.
  const sizeKey = image ? `${image.w}x${image.h}` : "";
  useEffect(() => { touched.current = false; }, [p.resetKey, p.fit, p.arrangement, sizeKey]);
  useEffect(() => {
    if (!image || paneBox.w === 0 || touched.current) return;
    setView(initialView(image, paneBox, p.fit));
  }, [sizeKey, paneBox.w, paneBox.h, p.fit, p.arrangement, p.resetKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const update = useCallback((v: View) => { touched.current = true; if (image) setView(clampView(v, image, paneBox, minScale)); }, [image, paneBox, minScale]);

  // Draw.
  useEffect(() => {
    const c = cv.current; if (!c || box.w === 0) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = Math.round(box.w * dpr); c.height = Math.round(box.h * dpr);
    const ctx = c.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#05080b"; ctx.fillRect(0, 0, box.w, box.h);
    for (const pane of panes) drawPane(ctx, pane, view, p.bbox, p.grid);
    if (p.region && image) {
      const pane = panes[0];
      const [x0, y0] = [pane.x + pane.w / 2 + (p.region.x0 - view.cx) * view.scale, pane.y + pane.h / 2 + (p.region.y0 - view.cy) * view.scale];
      const [x1, y1] = [pane.x + pane.w / 2 + (p.region.x1 - view.cx) * view.scale, pane.y + pane.h / 2 + (p.region.y1 - view.cy) * view.scale];
      ctx.save(); ctx.lineWidth = 1.5; ctx.strokeStyle = "#fff"; ctx.setLineDash([5, 3]); ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
      ctx.fillStyle = "rgba(255,255,255,.08)"; ctx.fillRect(x0, y0, x1 - x0, y1 - y0); ctx.restore();
    }
    if (hover && p.arrangement !== "side") {
      const pane = panes[0];
      const sx = pane.x + pane.w / 2 + (hover.x + 0.5 - view.cx) * view.scale, sy = pane.y + pane.h / 2 + (hover.y + 0.5 - view.cy) * view.scale;
      ctx.save(); ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.lineWidth = 1; ctx.setLineDash([]);
      ctx.strokeRect(sx - view.scale / 2, sy - view.scale / 2, Math.max(view.scale, 3), Math.max(view.scale, 3));
      ctx.restore();
    }
  }, [box, panes, view, p.bbox, p.grid, p.region, hover, p.arrangement, image]);

  const locate = (e: { clientX: number; clientY: number }) => {
    const r = wrap.current!.getBoundingClientRect();
    const sx = e.clientX - r.left, sy = e.clientY - r.top;
    const idx = p.arrangement === "side" && panes.length > 1 && sx >= panes[1].x ? 1 : 0;
    const pane = panes[idx] ?? panes[0];
    return { sx, sy, idx, pane, img: screenToImage(view, { w: pane.w, h: pane.h }, sx - pane.x, sy - pane.y) };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest(".tools,.split,.readout")) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const L = locate(e);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      gesture.current = { kind: "pinch", sx: (a.x + b.x) / 2, sy: (a.y + b.y) / 2, view, d0: Math.hypot(a.x - b.x, a.y - b.y) };
    } else if (p.tool === "region" && p.allowRegion) {
      gesture.current = { kind: "region", sx: L.sx, sy: L.sy, view, start: L.img };
      p.onRegion({ x0: L.img[0], y0: L.img[1], x1: L.img[0], y1: L.img[1] });
    } else {
      gesture.current = { kind: "pan", sx: e.clientX, sy: e.clientY, view };
    }
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const L = locate(e);
    if (image) {
      const ix = Math.floor(L.img[0]), iy = Math.floor(L.img[1]);
      setHover(ix >= 0 && iy >= 0 && ix < image.w && iy < image.h ? { x: ix, y: iy, pane: L.idx } : null);
    }
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current; if (!g) return;
    if (g.kind === "pan") update({ ...g.view, cx: g.view.cx - (e.clientX - g.sx) / g.view.scale, cy: g.view.cy - (e.clientY - g.sy) / g.view.scale });
    else if (g.kind === "region" && g.start) p.onRegion({ x0: g.start[0], y0: g.start[1], x1: L.img[0], y1: L.img[1] });
    else if (g.kind === "pinch" && pointers.current.size === 2 && g.d0) {
      const [a, b] = [...pointers.current.values()];
      const r = wrap.current!.getBoundingClientRect();
      update(zoomAt(g.view, paneBox, g.sx - r.left, g.sy - r.top, Math.hypot(a.x - b.x, a.y - b.y) / g.d0));
    }
  };
  const onPointerUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2 && gesture.current?.kind === "pinch") gesture.current = null;
    if (pointers.current.size === 0) {
      if (gesture.current?.kind === "region" && p.region && Math.abs(p.region.x1 - p.region.x0) < 2 && Math.abs(p.region.y1 - p.region.y0) < 2) p.onRegion(null);
      gesture.current = null;
    }
  };
  useEffect(() => {
    const el = wrap.current!;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016));
      update(zoomAt(view, paneBox, e.clientX - r.left - (panes[0]?.x ?? 0), e.clientY - r.top, factor));
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [view, paneBox, panes, update]);

  const zoom = (f: number) => update(zoomAt(view, paneBox, paneBox.w / 2, paneBox.h / 2, f));
  const reset = () => { touched.current = false; if (image) setView(initialView(image, paneBox, p.fit)); };

  // Split handle (swipe). Pointer-draggable and arrow-key operable.
  const dragSplit = (e: React.PointerEvent) => {
    e.stopPropagation(); (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => { const r = wrap.current!.getBoundingClientRect(); setSplit(Math.min(0.97, Math.max(0.03, (ev.clientX - r.left) / r.width))); };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  };

  // The divider spans the picture, not the whole stage, so it never runs through toolbars and chips.
  const imgY0 = image ? paneBox.h / 2 - view.cy * view.scale : 0;
  const splitTop = Math.max(0, imgY0), splitBottom = image ? Math.min(box.h, imgY0 + image.h * view.scale) : box.h;
  const a = panes[0]?.layer, b = panes[1]?.layer;
  const readNow = hover ? (hover.pane === 1 && b ? b : a) : undefined;
  const lines: Array<{ label: string; v: number; cls: string }> = [];
  if (hover) {
    for (const l of p.layers) {
      const f = p.readable[l.id];
      if (!f) continue;
      lines.push({ label: l.label, v: valueAt(f, hover.x, hover.y), cls: l.role === "truth" ? "t" : "m" });
    }
  }
  const coords = hover && image && p.bbox ? pixelToLatLon(p.bbox, image, hover.x, hover.y) : null;
  const hoverVal = hover && readNow ? valueAt(p.readable[readNow.id] ?? { data: new Float32Array(), width: 0, height: 0 }, hover.x, hover.y) : NaN;
  const markT = Number.isFinite(hoverVal) && p.scale.mapper === "ir" ? 1 - (hoverVal - p.scale.lo) / (p.scale.hi - p.scale.lo) : null;
  const ticksK = p.scale.mapper === "ir" ? [300, 270, 250, 235, 220, 200] : p.scale.mapper === "signed" ? [10, 5, 0, -5, -10] : p.scale.hi <= 6 ? [6, 4, 2, 0] : [10, 8, 6, 4, 2, 0];

  return (
    <div className="vp" ref={wrap} data-tool={p.tool} data-testid="viewport" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
      onPointerLeave={() => setHover(null)} onDoubleClick={reset}>
      <canvas ref={cv} role="img" aria-label={panes.map((x) => x.layer.label).join(" versus ")} />

      {panes.filter((_, i) => p.arrangement === "side" || i === 0).map((pane, i) => (
        <span key={i} className="chip" data-role={pane.layer.role} data-testid="chip" style={{ left: (i === 1 && p.arrangement === "side" ? pane.x : 0) + 16 }}>
          <Glyph role={pane.layer.role} />{ROLE_WORD[pane.layer.role]}{pane.layer.label !== ROLE_WORD[pane.layer.role] && <small>{pane.layer.label}</small>}
        </span>
      ))}
      {p.arrangement === "swipe" && b && (
        <>
          <span className="chip chip-b" data-role={b.role}>
            <Glyph role={b.role} />{ROLE_WORD[b.role]}{b.label !== ROLE_WORD[b.role] && <small>{b.label}</small>}
          </span>
          <div className="split" role="slider" tabIndex={0} aria-label="Comparison divider" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(split * 100)}
            style={{ left: split * box.w, top: splitTop, bottom: Math.max(0, box.h - splitBottom) }} onPointerDown={dragSplit}
            onKeyDown={(e) => { if (e.key === "ArrowLeft") setSplit((s) => Math.max(0.03, s - 0.05)); if (e.key === "ArrowRight") setSplit((s) => Math.min(0.97, s + 0.05)); }}>
            <i aria-hidden="true">{Icon.swap}</i>
          </div>
        </>
      )}

      <div className="tools" role="toolbar" aria-label="Stage tools">
        {p.allowRegion && (
          <>
            <button aria-pressed={p.tool === "pan"} aria-label="Pan tool" title="Pan" onClick={() => p.onTool("pan")}>{Icon.pan}</button>
            <button aria-pressed={p.tool === "region"} aria-label="Region tool" title="Region statistics" onClick={() => p.onTool("region")}>{Icon.region}</button>
            <span className="sep" />
          </>
        )}
        <button aria-label="Zoom in" title="Zoom in" onClick={() => zoom(1.5)}>{Icon.plus}</button>
        <button aria-label="Zoom out" title="Zoom out" onClick={() => zoom(1 / 1.5)}>{Icon.minus}</button>
        <span className="sep" />
        <button aria-pressed={p.fit === "fit"} aria-label="Fit whole domain" title="Fit: show the whole domain" onClick={() => p.onFit("fit")}><span className="t-txt">Fit</span><span className="t-ico">{Icon.fit}</span></button>
        <button aria-pressed={p.fit === "fill"} aria-label="Fill the stage" title="Fill: cover the stage, crops edges" onClick={() => p.onFit("fill")}><span className="t-txt">Fill</span><span className="t-ico">{Icon.fill}</span></button>
        <span className="sep" />
        <button aria-pressed={p.grid} aria-label="Toggle lat/lon grid" title="Lat/lon grid" onClick={() => p.onGrid(!p.grid)} disabled={!p.bbox}>{Icon.grid}</button>
      </div>

      <div className="cbar" aria-hidden="true" style={{ "--g-v": cssGradient(p.scale.mapper, "to top"), "--g-h": cssGradient(p.scale.mapper, "to right") } as React.CSSProperties}>
        <div className="bar" />
        <div className="ticks">
          <span className="u">{p.scale.unit}</span>
          {ticksK.map((t) => (
            <span key={t} style={{ "--t": 1 - (t - p.scale.lo) / (p.scale.hi - p.scale.lo) } as React.CSSProperties}>{t}</span>
          ))}
          {markT !== null && <i className="mark" style={{ "--t": Math.min(1, Math.max(0, markT)) } as React.CSSProperties} />}
        </div>
      </div>

      {hover && (
        <div className="readout" data-testid="readout" aria-live="off">
          <div className="coords">
            {coords ? `${coords[0].toFixed(2)}°, ${coords[1].toFixed(2)}° · ` : ""}px {hover.x},{hover.y}
          </div>
          {lines.length === 0 && <div className="row"><span>values</span><b>loading…</b></div>}
          {lines.map((l) => (
            <div className={`row ${l.cls}`} key={l.label}><span>{l.label}</span><b>{fmtK(l.v, 1)}</b></div>
          ))}
        </div>
      )}

      {p.busy && <div className="veil" role="status"><i className="spin" />loading frame</div>}
      {p.error && !p.busy && <div className="veil err" role="alert">{p.error}</div>}
    </div>
  );
}
