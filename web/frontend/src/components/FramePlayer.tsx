import { useEffect, useRef, type PointerEvent, type ReactNode } from "react";
import { BrutalBadge, BrutalButton, BrutalPanel, BrutalSelect } from "./brutal";
import { CloudBadge } from "./CloudBadge";
import type { FrameMetadata, Manifest } from "../lib/api";
import type { BBox } from "../lib/geo";
import { formatLatLon, pixelToLatLon } from "../lib/geo";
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
  onTogglePlay: () => void;
  onStep: (delta: number) => void;
  onSeek: (to: "first" | "last") => void;
  onSpeed: (index: number) => void;
  onSeries: (series: Series) => void;
  onHover: (point: HoverPoint | null) => void;
  children?: ReactNode;   // the timeline, rendered inside the same panel
};

/**
 * Canvas frame player. The canvas (not <img>/<video>) is what later phases draw
 * error, variance and flow overlays onto. Frames come from the decoded cache; if
 * the wanted frame is not decoded yet the previous one stays up, so playback
 * never flashes blank.
 */
export function FramePlayer(props: Props) {
  const {
    manifest, cursor, shown, playing, speedIndex, series, meta, metaLoading, hover,
    onTogglePlay, onStep, onSeek, onSpeed, onSeries, onHover, children,
  } = props;

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frames = manifest.frames;
  const { request, warm } = useFrameCache(manifest.run_id, frames.length);
  const shownFrame = frames[shown];
  const held = series === "original" && shown !== cursor;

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
      canvas.getContext("2d")?.drawImage(img, 0, 0);
    };
    if (entry.loaded) draw(entry.img);
    else entry.ready.then(draw);
    return () => {
      live = false;
    };
  }, [shown, cursor, request, warm]);

  const bbox = meta?.bbox as BBox | undefined;

  const handleMove = (event: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || !bbox) return;
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor(((event.clientX - rect.left) / rect.width) * canvas.width);
    const y = Math.floor(((event.clientY - rect.top) / rect.height) * canvas.height);
    if (x < 0 || y < 0 || x >= canvas.width || y >= canvas.height) return onHover(null);
    const { lat, lon } = pixelToLatLon(x, y, canvas.width, canvas.height, bbox);
    onHover({ lat, lon, x, y, width: canvas.width, height: canvas.height });
  };

  return (
    <BrutalPanel
      as="section"
      className="player"
      aria-label="Frame player"
      title="Frame player"
      actions={
        <div className="pill-group" role="group" aria-label="Series">
          <BrutalButton size="sm" pressed={series === "interpolated"} onClick={() => onSeries("interpolated")}>
            Interpolated · {manifest.output_cadence_minutes} min
          </BrutalButton>
          <BrutalButton size="sm" pressed={series === "original"} onClick={() => onSeries("original")}>
            Original · {manifest.input_cadence_minutes} min
          </BrutalButton>
        </div>
      }
    >
      <div className="player__stage">
        <canvas
          id="frame-canvas"
          ref={canvasRef}
          className="player__canvas"
          width={1125}
          height={875}
          role="img"
          aria-label={
            `${shownFrame?.synthetic ? "Synthetic" : "Observed"} frame ${shown + 1} of ${frames.length}, ` +
            formatTimestamp(shownFrame?.timestamp)
          }
          onPointerMove={handleMove}
          onPointerLeave={() => onHover(null)}
        />
        <div className="player__badges" aria-hidden="false">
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
          <BrutalBadge
            className="player__badge player__badge--bl"
            tone={shownFrame?.synthetic ? "model" : "default"}
          >
            {shownFrame?.synthetic ? "Synthetic" : held ? `Held · ${formatClock(shownFrame?.timestamp)}` : "Observed"}
          </BrutalBadge>
        </div>
      </div>

      <div className="player__controls">
        <div className="pill-group" role="group" aria-label="Transport">
          <BrutalButton size="sm" onClick={() => onSeek("first")} aria-label="First frame (Home)">⏮</BrutalButton>
          <BrutalButton size="sm" onClick={() => onStep(-1)} aria-label="Previous frame (Left arrow)">◀</BrutalButton>
          <BrutalButton
            id="play-toggle"
            tone="model"
            onClick={onTogglePlay}
            aria-label={playing ? "Pause (Space)" : "Play (Space)"}
            className="player__play"
          >
            {playing ? "❚❚ Pause" : "▶ Play"}
          </BrutalButton>
          <BrutalButton size="sm" onClick={() => onStep(1)} aria-label="Next frame (Right arrow)">▶</BrutalButton>
          <BrutalButton size="sm" onClick={() => onSeek("last")} aria-label="Last frame (End)">⏭</BrutalButton>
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

        <span className="player__readout mono" aria-live="off">
          {hover ? formatLatLon(hover.lat, hover.lon) : bbox ? "Hover the frame for coordinates" : ""}
        </span>
      </div>

      {children}
    </BrutalPanel>
  );
}
