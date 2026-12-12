import { useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode, type RefObject } from "react";
import { BrutalBadge, BrutalButton, BrutalPanel, BrutalSelect, cx } from "./brutal";
import { CloudBadge } from "./CloudBadge";
import { ConfidenceBadge } from "./ConfidenceBadge";
import { Colorbar } from "./Colorbar";
import { OverlayControls } from "./OverlayControls";
import { AdvantageLegend, SwipeControls, SwipeStage, UncertaintyCaveat, useSwipeCompare } from "./StageNotes";
import { PixelCard } from "./PixelCard";
import type { FieldSet } from "../hooks/useFields";
import type { FrameMetadata, Manifest, StormEvent, Wind } from "../lib/api";
import { colorize } from "../lib/colormaps";
import { advantageMap, paintAdvantage, tileAt } from "../lib/advantage";
import { formatK, valueAt } from "../lib/fields";
import type { BBox } from "../lib/geo";
import { formatLatLon, pixelToLatLon } from "../lib/geo";
import { errorLayer, varianceLayer, type OverlayState } from "../lib/overlay";
import { drawQuiver } from "../lib/quiver";
import { drawStamp } from "../lib/stamp";
import { drawStormTrack, stormAt } from "../lib/storm";
import { SPEEDS, formatClock, formatTimestamp } from "../lib/playback";
import { useFrameCache } from "../hooks/useFrameCache";

import { Icon } from "./Icon";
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
  /** True while the WebM recorder is capturing: the provenance stamp is drawn into the pixels. */
  recording?: boolean;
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
  /** The run's named storm, whose best track can be drawn on the frame. */
  storm?: StormEvent | null;
  showTrack?: boolean;
  /** Turns the best track on or off; with it, the overlay controls carry the toggle. */
  onShowTrack?: (on: boolean) => void;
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
    storm = null, showTrack = false, onShowTrack, hasTruth, fields, fieldsLoading, inspecting, onInspect, recording = false,
    onTogglePlay, onStep, onSeek, onSpeed, onSeries, onHover, children,
  } = props;

  const swipe = useSwipeCompare();
  const ownRef = useRef<HTMLCanvasElement>(null);
  const canvasRef = sharedRef ?? ownRef;
  const bbox = meta?.bbox as BBox | undefined;
  const stageRef = useRef<HTMLDivElement>(null);
  // While the swipe compare lays the truth over part of the stage, the storm
  // track moves to its own layer above it, so the line reads across the divider.
  const trackRef = useRef<HTMLCanvasElement>(null);
  const swiping = Boolean(swipe.kind && hasTruth);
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

  // Advantage map: computed once per frame from the three fields, painted once to
  // an offscreen canvas. Pointer moves never recompute it.
  const adv = useMemo(
    () => overlay.kind === "advantage" && fields.model && fields.truth && fields.farneback
      ? advantageMap(fields.model, fields.truth, fields.farneback)
      : null,
    [overlay.kind, fields.model, fields.truth, fields.farneback],
  );
  const advCanvas = useMemo(() => {
    if (!adv) return null;
    const canvas = document.createElement("canvas");
    canvas.width = adv.width;
    canvas.height = adv.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    const css = getComputedStyle(document.documentElement);
    const tok = (n: string) => css.getPropertyValue(n).trim();
    paintAdvantage(ctx, adv, {
      model: tok("--c-model-advantage"), baseline: tok("--c-baseline-advantage"),
      equal: tok("--c-neutral"), invalid: "transparent",
    });
    return canvas;
  }, [adv]);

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
      // The stage takes the frame's own shape: a 1000 px square disk or a scanned
      // strip is never stretched into the GOES box.
      stageRef.current?.style.setProperty("--frame-ratio", (img.naturalWidth / img.naturalHeight).toFixed(4));
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.globalAlpha = 1;
      ctx.drawImage(img, 0, 0);
      if (layer && overlay.opacity > 0) {
        ctx.globalAlpha = overlay.opacity;
        ctx.drawImage(layer.canvas, 0, 0, canvas.width, canvas.height);
        ctx.globalAlpha = 1;
      }
      if (advCanvas && overlay.opacity > 0) {
        ctx.globalAlpha = Math.max(0.5, overlay.opacity);
        ctx.drawImage(advCanvas, 0, 0, canvas.width, canvas.height);
        ctx.globalAlpha = 1;
      }
      if (overlay.kind === "flow" && winds && bbox) {
        ctx.globalAlpha = Math.max(0.15, overlay.opacity);
        drawQuiver(ctx, winds, {
          bbox, width: canvas.width, height: canvas.height,
          colour: getComputedStyle(document.documentElement).getPropertyValue("--c-synthetic").trim(),
          lineWidth: 2.5,
        });
        ctx.globalAlpha = 1;
      }
      // The agency's track, over the pixels and under the provenance stamp; on its
      // own layer while swiping (resizing that layer also clears the last frame's).
      const trackLayer = trackRef.current;
      if (trackLayer) {
        trackLayer.width = canvas.width;
        trackLayer.height = canvas.height;
      }
      const trackCtx = trackLayer ? trackLayer.getContext("2d") : ctx;
      if (storm && showTrack && bbox && trackCtx) {
        const css = getComputedStyle(document.documentElement);
        drawStormTrack(trackCtx, storm.track, stormAt(storm.track, shownFrame?.timestamp), shownFrame?.timestamp, {
          bbox, width: canvas.width, height: canvas.height,
          colour: css.getPropertyValue("--c-track").trim(),
          halo: css.getPropertyValue("--c-track-halo").trim(),
        });
      }
      // Recording only: burn the provenance of THIS frame into the captured pixels.
      if (recording) {
        drawStamp(ctx, canvas.width, canvas.height, {
          runId: manifest.run_id, timestamp: shownFrame?.timestamp, synthetic: Boolean(shownFrame?.synthetic),
        });
      }
    };
    if (entry.loaded) draw(entry.img);
    else entry.ready.then(draw);
    return () => {
      live = false;
    };
  }, [shown, cursor, request, warm, layer, advCanvas, overlay.kind, overlay.opacity, winds, bbox, recording, manifest.run_id, shownFrame, storm, showTrack, swiping]);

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
  const hoverTile = hover && adv ? tileAt(adv, hover.x, hover.y) : null;
  const pinLatLon = pin && bbox ? pixelToLatLon(pin.x, pin.y, pin.w, pin.h, bbox) : null;
  const overlayNote =
    overlay.kind === "error" && !hasTruth ? "No ground truth for this frame"
      : overlay.kind === "variance" && !fields.variance && !fieldsLoading
        ? "No predicted variance for this frame"
      : (overlay.kind === "error" || overlay.kind === "variance") && fieldsLoading && !layer
        ? "Loading field…"
      : overlay.kind === "advantage" && !hasTruth ? "No ground truth for this frame"
      : overlay.kind === "advantage" && fieldsLoading && !adv ? "Loading fields…"
      : overlay.kind === "flow" && !winds ? "Tracking cloud motion…"
      : null;

  return (
    <BrutalPanel
      as="section"
      className="player"
      aria-label="Frame player"
      title="Frame player"
      actions={
        <div className="pill-group" role="group" aria-label="Series">
          <BrutalButton size="sm" pressed={series === "interpolated"} onClick={() => onSeries("interpolated")}>
            Interpolated{" "}<span className="player__series-cadence">{manifest.output_cadence_minutes} min</span>
          </BrutalButton>
          <BrutalButton size="sm" pressed={series === "original"} onClick={() => onSeries("original")}>
            Original{" "}<span className="player__series-cadence">{manifest.input_cadence_minutes} min</span>
          </BrutalButton>
        </div>
      }
    >
      <div
        className={cx("player__stage", shownFrame?.synthetic ? "player__stage--synthetic" : "player__stage--observed",
          hasTruth && "player__stage--truth")}
        ref={stageRef}
        data-provenance={shownFrame?.synthetic ? "synthetic" : "observed"}
      >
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
            (layer ? `, error overlay ${Math.round(overlay.opacity * 100)}%` : "") +
            (storm && showTrack ? `, Cyclone ${storm.name}'s best track drawn on it` : "")
          }
          onPointerMove={handleMove}
          onPointerLeave={() => onHover(null)}
          onClick={handleClick}
        />
        {swipe.kind && hasTruth && (
          <SwipeStage
            runId={manifest.run_id} index={shown} kind={swipe.kind} split={swipe.split}
            baseLabel={shownFrame?.synthetic ? "SYNTHETIC (MODEL)" : "OBSERVED"}
          />
        )}
        {swiping && storm && showTrack && (
          <canvas ref={trackRef} className="player__track" aria-hidden="true" />
        )}
        <div className="player__badges">
          <BrutalBadge className="player__badge player__badge--tl" tone="inverted">
            #{String(shown + 1).padStart(3, "0")} / {String(frames.length).padStart(3, "0")}
          </BrutalBadge>
          <BrutalBadge className="player__badge player__badge--tc mono">
            {formatTimestamp(shownFrame?.timestamp)}
          </BrutalBadge>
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
          <BrutalBadge
            className="player__badge player__badge--bl"
            tone={shownFrame?.synthetic ? "synthetic" : "default"}
          >
            {shownFrame?.synthetic
              ? "Synthetic, model-generated"
              : held ? `Observed, held from ${formatClock(shownFrame?.timestamp)}Z` : "Observed"}
          </BrutalBadge>
          {hasTruth && (
            <BrutalBadge className="player__badge player__badge--bc" tone="truth">
              <Icon name="diamond" />Truth (held out) available
            </BrutalBadge>
          )}
          {overlayNote && (
            <BrutalBadge className="player__badge player__badge--br" tone="warning">{overlayNote}</BrutalBadge>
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
        <div className="pill-group" role="group" aria-label="Transport">
          <BrutalButton size="sm" onClick={() => onSeek("first")} aria-label="First frame (Home)"><Icon name="first" /></BrutalButton>
          <BrutalButton size="sm" onClick={() => onStep(-1)} aria-label="Previous frame (Left arrow)"><Icon name="prev" /></BrutalButton>
          <BrutalButton
            id="play-toggle"
            tone="model"
            onClick={onTogglePlay}
            aria-label={playing ? "Pause (Space)" : "Play (Space)"}
            className="player__play"
          >
            <Icon name={playing ? "pause" : "play"} />{playing ? "Pause" : "Play"}
          </BrutalButton>
          <BrutalButton size="sm" onClick={() => onStep(1)} aria-label="Next frame (Right arrow)"><Icon name="next" /></BrutalButton>
          <BrutalButton size="sm" onClick={() => onSeek("last")} aria-label="Last frame (End)"><Icon name="last" /></BrutalButton>
        </div>

        <label className="player__speed">
          <span className="label">Speed</span>
          <BrutalSelect
            id="speed"
            value={speedIndex}
            onChange={(e) => onSpeed(Number(e.target.value))}
            aria-label="Playback speed (+ / −)"
          >
            {SPEEDS.map((s, i) => (
              <option key={s} value={i}>{s}x</option>
            ))}
          </BrutalSelect>
        </label>

        <span className={cx("player__readout", hover && "mono")} aria-live="off">
          {hover
            ? formatLatLon(hover.lat, hover.lon) +
              (layer ? `; ${layer.signed ? "error" : "|error|"} ${formatK(hoverValue)}` : "")
            : bbox ? "Hover the frame for coordinates" : ""}
          {hoverTile && hoverTile.state !== "invalid" &&
            `; tile: model ${formatK(hoverTile.modelMae)} vs Farnebäck ${formatK(hoverTile.baselineMae)} (n=${hoverTile.n})`}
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
        track={storm && onShowTrack ? { on: showTrack, onToggle: onShowTrack } : undefined}
      />
      <SwipeControls
        kind={swipe.kind} split={swipe.split} onKind={swipe.setKind} onSplit={swipe.setSplit}
        available={hasTruth}
      />
      {overlay.kind === "advantage" && <AdvantageLegend map={adv} />}
      {overlay.kind === "variance" && <UncertaintyCaveat />}
      {overlay.kind === "flow" && winds && (
        <p className="small muted">
          {winds.length} wind vectors tracked from this frame, drawn at 1.5 px per m/s.
          Compare them with NOAA’s own in the Motion tab.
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
    </BrutalPanel>
  );
}
