import { useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode, type RefObject } from "react";
import { ChevronFirst, ChevronLast, Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { Button, SegmentedControl, Select } from "./ui";
import { CloudBadge } from "./CloudBadge";
import { ConfidenceBadge } from "./ConfidenceBadge";
import { Colorbar } from "./Colorbar";
import { OverlayControls } from "./OverlayControls";
import { PixelCard } from "./PixelCard";
import type { FieldSet } from "../hooks/useFields";
import type { FrameMetadata, Manifest, Wind } from "../lib/api";
import { colorize } from "../lib/colormaps";
import { formatK, valueAt } from "../lib/fields";
import type { BBox } from "../lib/geo";
import { formatLatLon, pixelToLatLon } from "../lib/geo";
import { errorLayer, varianceLayer, type OverlayState } from "../lib/overlay";
import { drawQuiver } from "../lib/quiver";
import { SPEEDS, formatClock, formatTimestamp } from "../lib/playback";
import { useFrameCache } from "../hooks/useFrameCache";

export type Series = "interpolated" | "original";
export type HoverPoint = { lat: number; lon: number; x: number; y: number; width: number; height: number };

type Props = {
  manifest: Manifest;
  cursor: number;
  /** The frame actually drawn: the cursor, or the held observation in "original". */
  shown: number;
  playing: boolean;
  speedIndex: number;
  series: Series;
  meta: FrameMetadata | null;
  metaLoading: boolean;
  hover: HoverPoint | null;
  /** Shared so the WebM recorder can capture the same canvas. */
  canvasRef?: RefObject<HTMLCanvasElement | null>;
  overlay: OverlayState;
  onOverlay: (next: OverlayState) => void;
  /** Run-level reason the error overlay cannot be used, or null. */
  errorUnavailable: string | null;
  /** Same, for the variance overlay. */
  varianceUnavailable: string | null;
  /** Same, for the flow overlay. */
  flowUnavailable: string | null;
  /** Winds to draw when the flow overlay is on. */
  winds: Wind[] | null;
  /** Whether the frame on screen has a held-out observation to compare with. */
  hasTruth: boolean;
  fields: FieldSet;
  fieldsLoading: boolean;
  inspecting: boolean;
  onInspect: (on: boolean) => void;
  onTogglePlay: () => void;
  onStep: (delta: number) => void;
  onSeek: (to: "first" | "last") => void;
  onSpeed: (index: number) => void;
  onSeries: (series: Series) => void;
  onHover: (point: HoverPoint | null) => void;
  children?: ReactNode;   // the timeline, rendered inside the same panel
};

/**
 * Canvas frame player. The frame is drawn from the decoded cache and any overlay
 * is composited on top at the chosen opacity -- which is why this is a canvas and
 * not an <img>/<video>. If the wanted frame is not decoded yet the previous one
 * stays up, so playback never flashes blank.
 */
export function FramePlayer(props: Props) {
  const {
    manifest, cursor, shown, playing, speedIndex, series, meta, metaLoading, hover, canvasRef: sharedRef,
    overlay, onOverlay, errorUnavailable, varianceUnavailable, flowUnavailable, winds,
    hasTruth, fields, fieldsLoading, inspecting, onInspect,
    onTogglePlay, onStep, onSeek, onSpeed, onSeries, onHover, children,
  } = props;

  const ownRef = useRef<HTMLCanvasElement>(null);
  const canvasRef = sharedRef ?? ownRef;
  const bbox = meta?.bbox as BBox | undefined;
  const stageRef = useRef<HTMLDivElement>(null);
  const [pin, setPin] = useState<{ x: number; y: number; w: number; h: number; left: number; top: number } | null>(null);
  const frames = manifest.frames;
  const { request, warm } = useFrameCache(manifest.run_id, frames.length);
  const shownFrame = frames[shown];
  const held = series === "original" && shown !== cursor;

  // The active overlay for this frame, pre-coloured once per frame/colormap.
  const layer = useMemo(() => {
    const l =
      overlay.kind === "error" && fields.model && fields.truth
        ? errorLayer(fields.model, fields.truth, overlay.colormap)
        : overlay.kind === "variance" && fields.variance
          ? varianceLayer(fields.variance)
          : null;
    if (!l) return null;
    const canvas = document.createElement("canvas");
    canvas.width = l.field.width;
    canvas.height = l.field.height;
    canvas.getContext("2d")?.putImageData(
      // Fade from zero, so an overlay marks where the model is wrong or unsure.
      colorize(l.field.data, l.field.width, l.field.height, overlay.colormap, l.vmin, l.vmax,
               l.signed ? 0 : l.vmin), 0, 0,
    );
    return { ...l, canvas };
  }, [overlay.kind, overlay.colormap, fields.model, fields.truth, fields.variance]);

  useEffect(() => {
    warm(cursor);
    const entry = request(shown);
    if (!entry) return;
    let live = true;
    const draw = (img: HTMLImageElement) => {
      const canvas = canvasRef.current;
      if (!live || !canvas || img.naturalWidth === 0) return;
      if (canvas.width !== img.naturalWidth) canvas.width = img.naturalWidth;
      if (canvas.height !== img.naturalHeight) canvas.height = img.naturalHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.globalAlpha = 1;
      ctx.drawImage(img, 0, 0);
      if (layer && overlay.opacity > 0) {
        ctx.globalAlpha = overlay.opacity;
        ctx.drawImage(layer.canvas, 0, 0, canvas.width, canvas.height);
        ctx.globalAlpha = 1;
      }
      if (overlay.kind === "flow" && winds && bbox) {
        ctx.globalAlpha = Math.max(0.15, overlay.opacity);
        drawQuiver(ctx, winds, {
          bbox, width: canvas.width, height: canvas.height,
          colour: getComputedStyle(document.documentElement).getPropertyValue("--teal-700").trim(),
          lineWidth: 2.5,
        });
        ctx.globalAlpha = 1;
      }
    };
    if (entry.loaded) draw(entry.img);
    else entry.ready.then(draw);
    return () => {
      live = false;
    };
  }, [shown, cursor, request, warm, layer, overlay.kind, overlay.opacity, winds, bbox]);

  // A pinned readout belongs to one frame; drop it when the frame changes.
  useEffect(() => setPin(null), [shown]);

  const pixelOf = (event: MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.floor(((event.clientX - rect.left) / rect.width) * canvas.width),
      y: Math.floor(((event.clientY - rect.top) / rect.height) * canvas.height),
      rect,
    };
  };

  const handleMove = (event: MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || !bbox) return;
    const { x, y } = pixelOf(event);
    if (x < 0 || y < 0 || x >= canvas.width || y >= canvas.height) return onHover(null);
    const { lat, lon } = pixelToLatLon(x, y, canvas.width, canvas.height, bbox);
    onHover({ lat, lon, x, y, width: canvas.width, height: canvas.height });
  };

  const handleClick = (event: MouseEvent<HTMLCanvasElement>) => {
    if (!inspecting || !stageRef.current) return;
    const { x, y } = pixelOf(event);
    const stage = stageRef.current.getBoundingClientRect();
    const left = Math.min(event.clientX - stage.left + 12, stage.width - 250);
    const top = Math.min(event.clientY - stage.top + 12, stage.height - 190);
    const canvas = canvasRef.current!;
    setPin({ x, y, w: canvas.width, h: canvas.height, left: Math.max(8, left), top: Math.max(8, top) });
  };

  const hoverValue = hover && layer ? valueAt(layer.field, hover.x, hover.y) : NaN;
  const pinLatLon = pin && bbox ? pixelToLatLon(pin.x, pin.y, pin.w, pin.h, bbox) : null;
  const overlayNote =
    overlay.kind === "error" && !hasTruth ? "No ground truth for this frame"
      : overlay.kind === "variance" && !fields.variance && !fieldsLoading
        ? "No predicted variance for this frame"
      : (overlay.kind === "error" || overlay.kind === "variance") && fieldsLoading && !layer
        ? "Loading field…"
      : overlay.kind === "flow" && !winds ? "Tracking cloud motion…"
      : null;

  return (
    <section className="viewer" aria-label="Satellite viewer">
      <div className="viewer__bar">
        <div className="viewer__heading">
          <h2 className="viewer__title">Satellite viewer</h2>
          <span className="viewer__sub">{formatTimestamp(shownFrame?.timestamp)}</span>
        </div>
        <SegmentedControl
          label="Series"
          value={series}
          onChange={onSeries}
          options={[
            { value: "interpolated", label: `Interpolated · ${manifest.output_cadence_minutes} min` },
            { value: "original", label: `Observed · ${manifest.input_cadence_minutes} min` },
          ]}
        />
      </div>
      <div className="player__stage" ref={stageRef}>
        <canvas
          id="frame-canvas"
          ref={canvasRef}
          className={`player__canvas ${inspecting ? "player__canvas--inspect" : ""}`}
          width={1125}
          height={875}
          role="img"
          aria-label={
            `${shownFrame?.synthetic ? "Synthetic" : "Observed"} frame ${shown + 1} of ${frames.length}, ` +
            formatTimestamp(shownFrame?.timestamp) +
            (layer ? `, error overlay ${Math.round(overlay.opacity * 100)}%` : "")
          }
          onPointerMove={handleMove}
          onPointerLeave={() => onHover(null)}
          onClick={handleClick}
        />
        <div className="player__badges">
          <span className="player__badge player__badge--tl">
            FRAME {String(shown + 1).padStart(3, "0")} / {String(frames.length).padStart(3, "0")}
          </span>
          <span className="player__badge player__badge--tc">
            {formatTimestamp(shownFrame?.timestamp)}
          </span>
          <CloudBadge
            className="player__badge player__badge--tr"
            meta={meta}
            frames={frames}
            loading={metaLoading}
          />
          {(fields.variance || varianceUnavailable === null) && (
            <ConfidenceBadge
              className="player__badge player__badge--br"
              variance={fields.variance ?? null}
              loading={fieldsLoading}
            />
          )}
          <span className="player__badge player__badge--bl">
            <span
              className={`status-dot status-dot--${shownFrame?.synthetic ? "synthetic" : "observed"}`}
              aria-hidden="true"
            />
            {shownFrame?.synthetic
              ? "Synthetic"
              : held ? `Held · ${formatClock(shownFrame?.timestamp)}` : "Observed"}
          </span>
          {overlayNote && (
            <span className="player__badge player__badge--br player__badge--accent">{overlayNote}</span>
          )}
        </div>
        {pin && (
          <PixelCard
            x={pin.x} y={pin.y}
            lat={pinLatLon?.lat ?? null} lon={pinLatLon?.lon ?? null}
            fields={fields}
            left={pin.left} top={pin.top}
            onClose={() => setPin(null)}
          />
        )}
      </div>

      <div className="player__controls">
        <div className="transport" role="group" aria-label="Transport">
          <Button size="sm" icon variant="ghost" onClick={() => onSeek("first")}
            aria-label="First frame (Home)"><ChevronFirst size={16} /></Button>
          <Button size="sm" icon variant="ghost" onClick={() => onStep(-1)}
            aria-label="Previous frame (Left arrow)"><SkipBack size={15} /></Button>
          <Button
            id="play-toggle"
            variant="primary"
            onClick={onTogglePlay}
            aria-label={playing ? "Pause (Space)" : "Play (Space)"}
            className="player__play"
          >
            {playing ? <Pause size={15} /> : <Play size={15} />}
            {playing ? "Pause" : "Play"}
          </Button>
          <Button size="sm" icon variant="ghost" onClick={() => onStep(1)}
            aria-label="Next frame (Right arrow)"><SkipForward size={15} /></Button>
          <Button size="sm" icon variant="ghost" onClick={() => onSeek("last")}
            aria-label="Last frame (End)"><ChevronLast size={16} /></Button>
        </div>

        <label className="range-field">
          <span className="label">Speed</span>
          <Select
            id="speed"
            value={speedIndex}
            onChange={(e) => onSpeed(Number(e.target.value))}
            aria-label="Playback speed (+ / −)"
          >
            {SPEEDS.map((s, i) => (
              <option key={s} value={i}>{s}x</option>
            ))}
          </Select>
        </label>

        <span className="player__readout" aria-live="off">
          {hover
            ? formatLatLon(hover.lat, hover.lon) +
              (layer ? ` · ${layer.signed ? "error" : "|error|"} ${formatK(hoverValue)}` : "")
            : bbox ? "Hover the frame for coordinates" : ""}
        </span>
      </div>

      <OverlayControls
        state={overlay}
        onChange={onOverlay}
        errorUnavailable={errorUnavailable}
        varianceUnavailable={varianceUnavailable}
        flowUnavailable={flowUnavailable}
        inspecting={inspecting}
        onInspect={onInspect}
      />
      {overlay.kind === "flow" && winds && (
        <p className="small muted">
          {winds.length} wind vectors tracked from this frame, drawn at 1.5 px per m/s.
          Compare them with NOAA's own in the Motion tab.
        </p>
      )}
      {layer && (
        <Colorbar
          colormap={overlay.colormap}
          vmin={layer.vmin}
          vmax={layer.vmax}
          label={
            overlay.kind === "variance" ? "Predicted σ (K)"
              : layer.signed ? "Model − truth (red = model too warm)" : "|Model − truth|"
          }
        />
      )}

      {children}
    </section>
  );
}
