import { useEffect, useRef, useState } from "react";
import { api } from "../../lib/api";
import { cssAt, colorize } from "../../lib/colormaps";
import { MAX_SIGMA_K, varianceLayer } from "../../lib/overlay";

// A real synthetic frame from a run made with the variance checkpoint
// (checkpoints/exp_variance), not illustrative: the model's own predicted
// per-pixel sigma, fetched live from the same API the dashboard uses, drawn
// over the real GOES-19 frame it was predicted for. If the backend isn't
// reachable this degrades to a labelled unavailable state -- it never shows
// a placeholder image as if it were this data.
const RUN_ID = "goes19-variance";
const FRAME_INDEX = 1; // synthetic, 2025-01-05 00:10:20 UTC -- see runs/goes19-variance/manifest.json
const FRAME_W = 1125;
const FRAME_H = 875;

type Status = "loading" | "ready" | "unavailable";

export function UncertaintyHeatmap() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [status, setStatus] = useState<Status>("loading");
  const [frameLoaded, setFrameLoaded] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setStatus("loading");
    api.field(RUN_ID, FRAME_INDEX, "variance").then((field) => {
      if (cancelled) return;
      if (!field) {
        setStatus("unavailable");
        return;
      }
      const layer = varianceLayer(field, MAX_SIGMA_K);
      const canvas = canvasRef.current;
      if (!canvas) {
        setStatus("unavailable");
        return;
      }
      canvas.width = layer.field.width;
      canvas.height = layer.field.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        setStatus("unavailable");
        return;
      }
      // Same call FramePlayer's own sigma overlay makes: fade from zero, so
      // the colour marks where the model is unsure, not the whole frame.
      ctx.putImageData(
        colorize(layer.field.data, layer.field.width, layer.field.height, "viridis", layer.vmin, layer.vmax, layer.vmin),
        0, 0,
      );
      setStatus("ready");
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const legendStops = Array.from({ length: 6 }, (_, i) => cssAt("viridis", i / 5)).join(", ");

  return (
    <div className="evidence__uncertainty" data-status={status}>
      <div className="evidence__uncertainty-frame" style={{ aspectRatio: `${FRAME_W} / ${FRAME_H}` }}>
        {frameLoaded && (
          <img
            src={api.frameUrl(RUN_ID, FRAME_INDEX)}
            alt="Real GOES-19 synthetic frame, 2025-01-05 00:10 UTC"
            width={FRAME_W}
            height={FRAME_H}
            onError={() => setFrameLoaded(false)}
          />
        )}
        <canvas ref={canvasRef} aria-hidden="true" />
        {status !== "ready" && (
          <p className="evidence__uncertainty-status">
            {status === "loading"
              ? "Loading the model's real per-pixel σ field…"
              : "Live σ field unavailable (backend unreachable). The figures beside it are still real."}
          </p>
        )}
      </div>
      <div className="evidence__uncertainty-legend num">
        <span>0 K</span>
        <span className="evidence__uncertainty-legend-bar" style={{ background: `linear-gradient(90deg, ${legendStops})` }} />
        <span>{MAX_SIGMA_K} K σ</span>
      </div>
    </div>
  );
}
