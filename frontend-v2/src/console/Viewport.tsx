import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { cssGradient } from "../domain/colormap";
import { fmtK, valueAt, type Field, type Rect } from "../domain/field";
import { formatDeg, niceStep, ticks } from "../domain/graticule";
import { baseScale, clampView, initialView, pixelToLatLon, screenToImage, zoomAt, type FitMode, type Size, type View } from "../domain/view";
import type { BBox } from "../api/types";
import { Glyph, Icon, type Role } from "../ui/icons";
import { OUTLINE, SELECTION } from "../ui/outline";
import type { Layer, ScaleSpec } from "./useLayers";

export type Arrangement = "single" | "swipe" | "side";
export type Tool = "pan" | "region";

/** Why the picture is not simply "the selected frame": loading, stale, waiting for the next, or failed. */
export type StageStatus = {
  kind: "loading" | "stale" | "buffering" | "failed" | "stopped";
  text: string; detail?: string; onRetry?: () => void;
};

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
  status?: StageStatus;
  /** The chosen mode does not apply to this frame: said in the caption bar, so it takes nothing from the picture. */
  blocked?: { title: string; reason: string; short: string };
  /** Ask again for a comparison layer that could not be loaded. */
  onRetryLayer: (id: string) => void;
  retrying: (id: string) => boolean;
};

const ROLE_WORD: Record<Role, string> = { observed: "Observed", synthetic: "Synthetic", model: "Synthetic", truth: "Held-out truth", baseline: "Baseline", error: "Error", sigma: "Uncertainty" };

type Pane = { x: number; y: number; w: number; h: number; layer: Layer; clipX?: number };

/** Side by side: the space between two panes, and, when they are stacked, the row that carries the second label. */
const GAP = 2, STACK_GAP = 30;
/** Room inside a pane for the provenance outline, which would otherwise be cut off where the picture meets an edge. */
const EDGE = 2;

/** On a tall stage two pictures are bigger above one another than next to each other. */
export function stacks(box: Size, image: Size | null): boolean {
  if (!image || !box.w || !box.h) return false;
  return baseScale(image, { w: box.w, h: (box.h - STACK_GAP) / 2 }, "fit") > baseScale(image, { w: (box.w - GAP) / 2, h: box.h }, "fit");
}

const inset = (p: Pane): Pane => ({ ...p, x: p.x + EDGE, y: p.y + EDGE, w: Math.max(0, p.w - 2 * EDGE), h: Math.max(0, p.h - 2 * EDGE) });

function panesFor(arr: Arrangement, box: Size, layers: Layer[], aId: string, bId: string, split: number, stacked: boolean): Pane[] {
  const panes = rawPanes(arr, box, layers, aId, bId, split, stacked);
  return arr === "side" && panes.length > 1 ? panes.map(inset) : panes; // one picture keeps every pixel of the stage
}

function rawPanes(arr: Arrangement, box: Size, layers: Layer[], aId: string, bId: string, split: number, stacked: boolean): Pane[] {
  const A = layers.find((l) => l.id === aId) ?? layers[0];
  const B = layers.find((l) => l.id === bId) ?? layers[1] ?? A;
  if (!A) return [];
  if (arr === "side" && layers.length > 1) {
    if (stacked) {
      const h = (box.h - STACK_GAP) / 2;
      return [{ x: 0, y: 0, w: box.w, h, layer: A }, { x: 0, y: h + STACK_GAP, w: box.w, h, layer: B }];
    }
    const w = (box.w - GAP) / 2;
    return [{ x: 0, y: 0, w, h: box.h, layer: A }, { x: w + GAP, y: 0, w, h: box.h, layer: B }];
  }
  if (arr === "swipe" && layers.length > 1) return [{ x: 0, y: 0, w: box.w, h: box.h, layer: A }, { x: 0, y: 0, w: box.w, h: box.h, layer: B, clipX: split * box.w }];
  return [{ x: 0, y: 0, w: box.w, h: box.h, layer: A }];
}

function drawPane(ctx: CanvasRenderingContext2D, p: Pane, image: Size, view: View, bbox: BBox | null, grid: boolean) {
  const { pic } = p.layer;
  const { w, h } = image;
  ctx.save();
  ctx.beginPath();
  ctx.rect(p.clipX ?? p.x, p.y, p.w - ((p.clipX ?? p.x) - p.x), p.h);
  ctx.clip();
  const ox = p.x + p.w / 2 - view.cx * view.scale, oy = p.y + p.h / 2 - view.cy * view.scale;
  ctx.imageSmoothingEnabled = view.scale < 4;
  if (pic) {
    ctx.drawImage(pic.source, ox, oy, pic.width * view.scale, pic.height * view.scale);
    if (grid && bbox) drawGraticule(ctx, ox, oy, view.scale, pic.width, pic.height, bbox);
  } else {
    // A missing layer is blank, never whatever happens to lie underneath it (in a swipe, the other layer).
    ctx.fillStyle = "#0b1117"; ctx.fillRect(p.x, p.y, p.w, p.h);
  }
  // Frame outline: shape-coded by provenance (solid / dashed / double / dotted / dash-dot), not only colour.
  const r = p.layer.role;
  ctx.lineWidth = r === "truth" ? 3 : 1.5;
  ctx.strokeStyle = OUTLINE[r].colour;
  ctx.setLineDash(OUTLINE[r].dash);
  ctx.strokeRect(ox - 0.5, oy - 0.5, w * view.scale + 1, h * view.scale + 1);
  if (r === "truth") {
    ctx.lineWidth = 1; ctx.setLineDash([]); ctx.strokeStyle = "#05080b";
    ctx.strokeRect(ox + 1, oy + 1, w * view.scale - 2, h * view.scale - 2);
  }
  ctx.restore();
}

function drawGraticule(ctx: CanvasRenderingContext2D, ox: number, oy: number, s: number, w: number, h: number, bbox: BBox) {
  const [minLon, minLat, maxLon, maxLat] = bbox;
  const lonStep = niceStep(maxLon - minLon), latStep = niceStep(maxLat - minLat);
  ctx.save();
  ctx.lineWidth = 1; ctx.setLineDash([]); ctx.strokeStyle = "rgba(255,255,255,.2)";
  // 12px where there is room; smaller on a small picture so neighbouring longitude labels do not run together.
  ctx.font = `500 ${w * s >= 420 ? 12 : 10.5}px "IBM Plex Mono", monospace`; ctx.fillStyle = "rgba(255,255,255,.82)"; ctx.shadowColor = "#000"; ctx.shadowBlur = 3;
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
  // Every layer shares one grid, so any loaded picture gives its size, including to a pane that has none.
  const sized = p.layers.find((l) => l.pic)?.pic;
  const image: Size | null = useMemo(() => (sized ? { w: sized.width, h: sized.height } : null), [sized]);
  // Kept from the last picture while a frame is on its way, so the panes do not rearrange under a loading notice.
  const lastStack = useRef(false);
  if (image) lastStack.current = p.arrangement === "side" && p.layers.length > 1 && stacks(box, image);
  const stacked = p.arrangement === "side" && p.layers.length > 1 && lastStack.current;
  const panes = useMemo(() => panesFor(p.arrangement, box, p.layers, p.aId, p.bId, split, stacked), [p.arrangement, box, p.layers, p.aId, p.bId, split, stacked]);
  const paneBox: Size = panes[0] ? { w: panes[0].w, h: panes[0].h } : box;
  const minScale = image ? baseScale(image, paneBox, "fit") * 0.6 : 0.1;

  useLayoutEffect(() => {
    const el = wrap.current!;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el); setBox({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  // New run, new frame size, new arrangement or fit mode → reframe, unless the user is mid-exploration.
  // While a failed frame leaves the stage empty, the last size is kept so recovering does not reset the zoom.
  const lastSize = useRef("");
  if (image) lastSize.current = `${image.w}x${image.h}`;
  const sizeKey = lastSize.current;
  useEffect(() => { touched.current = false; }, [p.resetKey, p.fit, p.arrangement, sizeKey]);
  useEffect(() => {
    if (!image || paneBox.w === 0 || touched.current) return;
    setView(initialView(image, paneBox, p.fit));
  }, [sizeKey, paneBox.w, paneBox.h, p.fit, p.arrangement, p.resetKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const update = useCallback((v: View) => { touched.current = true; if (image) setView(clampView(v, image, paneBox, minScale)); }, [image, paneBox, minScale]);

  // Draw. A layout effect, so the picture changes in the same paint as the time and labels around it.
  useLayoutEffect(() => {
    const c = cv.current; if (!c || box.w === 0) return;
    const dpr = window.devicePixelRatio || 1;
    c.width = Math.round(box.w * dpr); c.height = Math.round(box.h * dpr);
    const ctx = c.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#05080b"; ctx.fillRect(0, 0, box.w, box.h);
    if (image) for (const pane of panes) drawPane(ctx, pane, image, view, p.bbox, p.grid);
    if (p.region && image) {
      const pane = panes[0];
      const [x0, y0] = [pane.x + pane.w / 2 + (p.region.x0 - view.cx) * view.scale, pane.y + pane.h / 2 + (p.region.y0 - view.cy) * view.scale];
      const [x1, y1] = [pane.x + pane.w / 2 + (p.region.x1 - view.cx) * view.scale, pane.y + pane.h / 2 + (p.region.y1 - view.cy) * view.scale];
      // a dark line underneath keeps the box visible over white cloud
      ctx.save(); ctx.lineWidth = 3.5; ctx.strokeStyle = "rgba(0,0,0,.6)"; ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
      ctx.lineWidth = 1.5; ctx.strokeStyle = SELECTION; ctx.setLineDash([5, 3]); ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
      ctx.fillStyle = "rgba(111,152,255,.14)"; ctx.fillRect(x0, y0, x1 - x0, y1 - y0); ctx.restore();
    }
    if (hover && image && p.arrangement !== "side") {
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
    const idx = p.arrangement === "side" && panes.length > 1 && (stacked ? sy >= panes[1].y : sx >= panes[1].x) ? 1 : 0;
    const pane = panes[idx] ?? panes[0];
    return { sx, sy, idx, pane, img: screenToImage(view, { w: pane.w, h: pane.h }, sx - pane.x, sy - pane.y) };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (!image || (e.target as HTMLElement).closest(".split,.vp-status,.vp-lost-card")) return;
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
    if (!image) { setHover(null); return; }
    const L = locate(e);
    {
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
      const at = locate({ clientX: g.sx, clientY: g.sy });
      update(zoomAt(g.view, paneBox, g.sx - r.left - (at.pane?.x ?? 0), g.sy - r.top - (at.pane?.y ?? 0), Math.hypot(a.x - b.x, a.y - b.y) / g.d0));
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
      const at = locate(e);
      const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016));
      update(zoomAt(view, paneBox, at.sx - (at.pane?.x ?? 0), at.sy - (at.pane?.y ?? 0), factor));
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [view, paneBox, panes, update, stacked]); // eslint-disable-line react-hooks/exhaustive-deps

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
  const imgY0 = image ? (panes[0]?.y ?? 0) + paneBox.h / 2 - view.cy * view.scale : 0;
  const splitTop = Math.max(0, imgY0), splitBottom = image ? Math.min(box.h, imgY0 + image.h * view.scale) : box.h;
  const a = panes[0]?.layer, b = panes[1]?.layer;
  const readNow = hover ? (hover.pane === 1 && b ? b : a) : undefined;
  const lines: Array<{ label: string; v: number; role: Role }> = [];
  if (hover) {
    for (const l of p.layers) {
      const f = p.readable[l.id];
      if (!f && l.pic) continue;
      lines.push({ label: l.label, v: f ? valueAt(f, hover.x, hover.y) : NaN, role: l.role });
    }
  }
  const coords = hover && image && p.bbox ? pixelToLatLon(p.bbox, image, hover.x, hover.y) : null;
  const stale = p.status?.kind === "stale";
  // Panes whose layer could not be loaded, with the part of the stage each one shows through. Not while the picture
  // is a previous frame's: a retry there would be for the wrong frame.
  const lost = stale ? [] : panes.map((x, i) => {
    const swipe = p.arrangement === "swipe" && panes.length > 1;
    const left = swipe ? (i === 1 ? split * box.w : 0) : x.x;
    const right = swipe ? (i === 1 ? box.w : split * box.w) : x.x + x.w;
    return { layer: x.layer, style: { left, width: right - left, top: x.y, height: x.h } };
  }).filter((x) => !x.layer.pic);
  // Provenance labels live in the caption bar above the picture, one at each end for a comparison, so nothing lies on
  // the data. Stacked panes put the second label in the gap above its own picture.
  const multi = p.arrangement !== "single" && !!b;
  const chip = (layer: Layer, style?: React.CSSProperties) => (
    <span className="chip" data-role={layer.role} data-testid="chip" style={style} title={layer.label}>
      <Glyph role={layer.role} />{ROLE_WORD[layer.role]}{layer.label !== ROLE_WORD[layer.role] && <small>{layer.label}</small>}
    </span>
  );
  const [why, setWhy] = useState(false);
  useEffect(() => setWhy(false), [p.blocked?.title, p.blocked?.reason]);
  const buffering = p.status?.kind === "buffering" ? p.status : null;
  const notice = p.status && !buffering ? p.status : null;
  const hoverVal = hover && readNow ? valueAt(p.readable[readNow.id] ?? { data: new Float32Array(), width: 0, height: 0 }, hover.x, hover.y) : NaN;
  const markT = Number.isFinite(hoverVal) && p.scale.mapper === "ir" ? 1 - (hoverVal - p.scale.lo) / (p.scale.hi - p.scale.lo) : null;
  const ticksK = p.scale.mapper === "ir" ? [300, 270, 250, 235, 220, 200] : p.scale.mapper === "signed" ? [10, 5, 0, -5, -10] : p.scale.hi <= 6 ? [6, 4, 2, 0] : [10, 8, 6, 4, 2, 0];

  return (
    <div className="vp" data-testid="viewport" data-stale={stale || undefined} data-arrangement={p.arrangement} data-stack={stacked || undefined}>
      <div className="vp-caption" data-testid="caption">
        <div className="cap-a">{a && chip(a)}</div>
        <div className="cap-mid">
          {buffering ? (
            <div className="vp-status" data-testid="stage-status" data-kind="buffering" role="status"><i className="spin" /><div><b>{buffering.text}</b></div></div>
          ) : !hover ? (
            a && p.scale.note && <span className="scale-note" data-testid="scale-note"><Glyph role={a.role} />{p.scale.note}</span>
          ) : (
            <div className="readout" data-testid="readout" aria-live="off">
              <span className="coords">{coords ? `${coords[0].toFixed(2)}°, ${coords[1].toFixed(2)}°` : ""}<span className="px"> · px {hover.x},{hover.y}</span></span>
              {lines.length === 0 && <span className="row"><b>{p.status && p.status.kind !== "stopped" ? "values loading…" : "no values"}</b></span>}
              {lines.map((l) => (
                <span className={`row ${l.role === "truth" ? "t" : "m"}`} key={l.label} title={l.label}><Glyph role={l.role} /><span className="sr">{l.label} </span><b>{fmtK(l.v, 1)}</b></span>
              ))}
            </div>
          )}
        </div>
        <div className="cap-b">
          {multi && !stacked && chip(b!)}
          {p.blocked && (
            <button className="blocked" data-testid="blocked-notice" aria-expanded={why} title={p.blocked.reason} onClick={() => setWhy((w) => !w)}>
              <i className="off" aria-hidden="true" /><b>{p.blocked.title}</b><span className="why" aria-hidden="true">{p.blocked.short}</span><span className="sr">. {p.blocked.reason}</span>
            </button>
          )}
        </div>
        {p.blocked && why && (
          <div className="blocked-pop" role="note"><b>{p.blocked.title}</b>{p.blocked.reason}</div>
        )}
      </div>


      <div className="vp-img" ref={wrap} data-tool={p.tool} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}
        onPointerLeave={() => setHover(null)} onDoubleClick={reset}>
        <canvas ref={cv} role="img" aria-label={`${stale ? "Previous frame, dimmed: " : ""}${panes.map((x) => `${x.layer.label}${x.layer.pic ? "" : " (unavailable)"}`).join(" versus ")}`} />

        {stacked && b && chip(b, { position: "absolute", left: 10, top: panes[1].y - EDGE - STACK_GAP + 2 })}

        {lost.map((x, i) => (
          <div key={i} className="vp-lost" data-testid="pane-error" data-layer={x.layer.id} style={x.style}>
            <div className="vp-lost-card" role={p.retrying(x.layer.id) ? "status" : "alert"} title={x.layer.error}>
              {p.retrying(x.layer.id) ? (
                <><i className="spin" /><b>Loading {x.layer.label}</b></>
              ) : (
                <>
                  <b>{x.layer.label} unavailable</b>
                  <span>Not loaded for this frame.</span>
                  <button onClick={() => p.onRetryLayer(x.layer.id)} data-testid="pane-retry" aria-label={`Retry ${x.layer.label}`}>Retry</button>
                </>
              )}
            </div>
          </div>
        ))}

        {p.arrangement === "swipe" && b && (
          <div className="split" role="slider" tabIndex={0} aria-label="Comparison divider" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(split * 100)}
            style={{ left: split * box.w, top: splitTop, bottom: Math.max(0, box.h - splitBottom) }} onPointerDown={dragSplit}
            onKeyDown={(e) => { if (e.key === "ArrowLeft") setSplit((s) => Math.max(0.03, s - 0.05)); if (e.key === "ArrowRight") setSplit((s) => Math.min(0.97, s + 0.05)); }}>
            <i aria-hidden="true">{Icon.swap}</i>
          </div>
        )}

        {notice && (
          <div className="vp-status" data-testid="stage-status" data-kind={notice.kind} role={notice.kind === "failed" ? "alert" : "status"}>
            {(notice.kind === "loading" || notice.kind === "stale") && <i className="spin" />}
            <div>
              <b>{notice.text}</b>
              {notice.detail && <span>{notice.detail}</span>}
            </div>
            {notice.onRetry && <button onClick={notice.onRetry} data-testid="stage-retry">Retry</button>}
          </div>
        )}
      </div>

      <div className="vp-side">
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
            <span className="u">{p.scale.symbol ? `${p.scale.symbol} ` : ""}{p.scale.unit}</span>
            {ticksK.map((t) => (
              <span key={t} style={{ "--t": 1 - (t - p.scale.lo) / (p.scale.hi - p.scale.lo) } as React.CSSProperties}>{t}</span>
            ))}
            {markT !== null && <i className="mark" style={{ "--t": Math.min(1, Math.max(0, markT)) } as React.CSSProperties} />}
          </div>
        </div>
      </div>
    </div>
  );
}
