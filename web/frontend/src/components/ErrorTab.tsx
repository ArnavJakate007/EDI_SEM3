import { useCallback, useMemo, useState } from "react";
import { BrutalBadge, BrutalButton, BrutalPanel } from "./brutal";
import { Colorbar } from "./Colorbar";
import { CropModal } from "./CropModal";
import { PixelCard } from "./PixelCard";
import { SyncPanel, type Tool } from "./SyncPanel";
import { useFields } from "../hooks/useFields";
import { useImage } from "../hooks/useImage";
import { api, type FrameMetrics, type Manifest, type RunSummary, type Validation } from "../lib/api";
import { colorize } from "../lib/colormaps";
import { difference, type Field, type Rect } from "../lib/fields";
import { pixelToLatLon, type BBox } from "../lib/geo";
import { ERROR_MAX_K } from "../lib/overlay";
import { formatClock } from "../lib/playback";
import { fitView, zoomAt, type View } from "../lib/view";

import { Icon } from "./Icon";
type Props = {
  manifest: Manifest;
  shown: number;
  validation: Validation | null;
  validationLoaded: boolean;
  runs: RunSummary[];
  onRun: (runId: string) => void;
  onSeek: (index: number) => void;
  bbox: BBox | null;
};

type Mode = "images" | "difference";

/** Colour a signed difference field into a canvas the panels can draw from. */
function diffCanvas(field: Field | null): HTMLCanvasElement | null {
  if (!field) return null;
  const canvas = document.createElement("canvas");
  canvas.width = field.width;
  canvas.height = field.height;
  canvas.getContext("2d")?.putImageData(
    colorize(field.data, field.width, field.height, "RdBu", -ERROR_MAX_K, ERROR_MAX_K), 0, 0,
  );
  return canvas;
}

const fmt = (v: number | null | undefined, d = 2) => (v == null ? "—" : v.toFixed(d));

function MetricBadges({ m, other, label }: { m: FrameMetrics; other: FrameMetrics; label: string }) {
  const better = (m.psnr ?? -Infinity) > (other.psnr ?? -Infinity);
  return (
    <div className="pill-group">
      <BrutalBadge tone={better ? (label === "Model" ? "model-adv" : "baseline-adv") : "default"} aria-label={`${label} PSNR ${fmt(m.psnr)} dB`}>
        {fmt(m.psnr)} dB
      </BrutalBadge>
      <BrutalBadge aria-label={`${label} RMSE ${fmt(m.rmse)} kelvin`}>{fmt(m.rmse)} K</BrutalBadge>
    </div>
  );
}

/**
 * Error inspection: truth, model and Farneback for one synthetic frame, side by
 * side with shared zoom/pan, a signed-difference view, a region inspector and an
 * exact pixel readout. Needs a holdout run -- only those have ground truth.
 */
export function ErrorTab({ manifest, shown, validation, validationLoaded, runs, onRun, onSeek, bbox }: Props) {
  const runId = manifest.run_id;
  const [mode, setMode] = useState<Mode>("images");
  const [tool, setTool] = useState<Tool>("pan");
  const [view, setView] = useState<View>(() => fitView(1125, 875));
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);
  const [region, setRegion] = useState<Rect | null>(null);
  const [pick, setPick] = useState<{ x: number; y: number } | null>(null);

  const record = validation?.frames.find((f) => f.index === shown) ?? null;
  const truthFrames = useMemo(() => validation?.frames.map((f) => f.index) ?? [], [validation]);
  const prevTruth = [...truthFrames].reverse().find((i) => i < shown);
  const nextTruth = truthFrames.find((i) => i > shown);

  const { fields } = useFields(runId, shown, ["model", "truth", "farneback"], record !== null);
  const truthImg = useImage(record ? api.referenceUrl(runId, shown, "truth") : null);
  const modelImg = useImage(record ? api.frameUrl(runId, shown) : null);
  const fbImg = useImage(record ? api.referenceUrl(runId, shown, "farneback") : null);

  const diffs = useMemo(() => {
    if (mode !== "difference" || !fields.model || !fields.truth || !fields.farneback) return null;
    return {
      model: diffCanvas(difference(fields.model, fields.truth)),
      farneback: diffCanvas(difference(fields.farneback, fields.truth)),
      between: diffCanvas(difference(fields.model, fields.farneback)),
    };
  }, [mode, fields.model, fields.truth, fields.farneback]);

  const width = fields.model?.width ?? 1125;
  const height = fields.model?.height ?? 875;
  const onView = useCallback((v: View) => setView(v), []);

  // ----------------------------------------------------------------- empty states

  if (validationLoaded && !validation) {
    const holdoutRuns = runs.filter((r) => r.has_validation);
    return (
      <BrutalPanel title="Error inspection">
        <p>
          This run has no ground truth: every observation was used as model input, so there is
          nothing to compare the synthetic frames against.
        </p>
        <p className="muted small">
          A holdout run keeps every other observation back as truth:{" "}
          <code>sattsr infer … --holdout</code>
        </p>
        {holdoutRuns.length > 0 && (
          <div className="pill-group">
            {holdoutRuns.map((r) => (
              <BrutalButton key={r.run_id} tone="model" onClick={() => onRun(r.run_id)}>
                Open {r.run_id}
              </BrutalButton>
            ))}
          </div>
        )}
      </BrutalPanel>
    );
  }

  const navigator = (
    <div className="pill-group" role="group" aria-label="Frames with ground truth">
      <BrutalButton size="sm" disabled={prevTruth === undefined}
        onClick={() => prevTruth !== undefined && onSeek(prevTruth)}><Icon name="prev" />Prev truth</BrutalButton>
      <BrutalButton size="sm" disabled={nextTruth === undefined}
        onClick={() => nextTruth !== undefined && onSeek(nextTruth)}>Next truth<Icon name="next" /></BrutalButton>
      <span className="mono small">{truthFrames.length} frames with truth</span>
    </div>
  );

  if (!record) {
    const frame = manifest.frames[shown];
    return (
      <BrutalPanel title="Error inspection" actions={navigator}>
        <p>
          Frame {shown + 1} is {frame?.synthetic ? "synthetic but has no matching observation" : "an observation the model was given"},
          so there is no error to show. Step to a synthetic frame with ground truth.
        </p>
      </BrutalPanel>
    );
  }

  // ----------------------------------------------------------------------- panels

  const panels = mode === "images"
    ? [
      { key: "truth", title: "Truth", source: truthImg,
        subtitle: <BrutalBadge>held out · {formatClock(record.truth_timestamp)}</BrutalBadge> },
      { key: "model", title: "Model", source: modelImg,
        subtitle: <MetricBadges m={record.model} other={record.farneback} label="Model" /> },
      { key: "farneback", title: "Farnebäck", source: fbImg,
        subtitle: <MetricBadges m={record.farneback} other={record.model} label="Farnebäck" /> },
    ]
    : [
      { key: "d-model", title: "Model − Truth", source: diffs?.model ?? null,
        subtitle: <BrutalBadge>RMSE {fmt(record.model.rmse)} K</BrutalBadge> },
      { key: "d-fb", title: "Farnebäck − Truth", source: diffs?.farneback ?? null,
        subtitle: <BrutalBadge>RMSE {fmt(record.farneback.rmse)} K</BrutalBadge> },
      { key: "d-between", title: "Model − Farnebäck", source: diffs?.between ?? null,
        subtitle: <BrutalBadge>where they disagree</BrutalBadge> },
    ];

  const pickLatLon = pick && bbox ? pixelToLatLon(pick.x, pick.y, width, height, bbox) : null;

  return (
    <div className="error-tab">
      <BrutalPanel
        title={`Frame ${shown + 1} · t = ${record.t.toFixed(2)}`}
        actions={navigator}
        className="error-tab__head"
      >
        <div className="error-tab__toolbar">
          <div className="pill-group" role="group" aria-label="View">
            <BrutalButton size="sm" pressed={mode === "images"} onClick={() => setMode("images")}>Images</BrutalButton>
            <BrutalButton size="sm" pressed={mode === "difference"} onClick={() => setMode("difference")}>
              Difference
            </BrutalButton>
          </div>
          <div className="pill-group" role="group" aria-label="Tool">
            <BrutalButton size="sm" pressed={tool === "pan"} onClick={() => setTool("pan")}><Icon name="pan" />Pan</BrutalButton>
            <BrutalButton size="sm" pressed={tool === "select"} onClick={() => setTool("select")}><Icon name="select" />Select region</BrutalButton>
            <BrutalButton size="sm" pressed={tool === "inspect"} onClick={() => setTool("inspect")}><Icon name="inspect" />Inspect pixel</BrutalButton>
          </div>
          <div className="pill-group" role="group" aria-label="Zoom">
            <BrutalButton size="sm" aria-label="Zoom out"
              onClick={() => setView((v) => zoomAt(v, 0.8, 0.5, 0.5, width, height))}>−</BrutalButton>
            <span className="mono small" aria-live="polite">{view.zoom.toFixed(1)}×</span>
            <BrutalButton size="sm" aria-label="Zoom in"
              onClick={() => setView((v) => zoomAt(v, 1.25, 0.5, 0.5, width, height))}>+</BrutalButton>
            <BrutalButton size="sm" onClick={() => setView(fitView(width, height))}>Reset</BrutalButton>
          </div>
        </div>
        <table className="brutal-table error-tab__metrics">
          <thead>
            <tr><th scope="col">vs truth</th><th scope="col">PSNR</th><th scope="col">SSIM</th>
              <th scope="col">FSIM</th><th scope="col">RMSE</th></tr>
          </thead>
          <tbody>
            {(["model", "farneback"] as const).map((k) => {
              const m = record[k];
              const o = record[k === "model" ? "farneback" : "model"];
              const win = (a: number | null, b: number | null, higher = true) =>
                a != null && b != null && (higher ? a > b : a < b) ? "win" : undefined;
              return (
                <tr key={k}>
                  <th scope="row">{k === "model" ? "Model" : "Farnebäck"}</th>
                  <td className={win(m.psnr, o.psnr)}>{fmt(m.psnr)} dB</td>
                  <td className={win(m.ssim, o.ssim)}>{fmt(m.ssim, 4)}</td>
                  <td className={win(m.fsim, o.fsim)}>{fmt(m.fsim, 4)}</td>
                  <td className={win(m.rmse, o.rmse, false)}>{fmt(m.rmse)} K</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </BrutalPanel>

      {mode === "difference" && (
        <Colorbar colormap="RdBu" vmin={-ERROR_MAX_K} vmax={ERROR_MAX_K}
          label="Signed difference · red = warmer than the reference" />
      )}

      <div className="error-tab__grid">
        {panels.map((p) => (
          <SyncPanel
            key={p.key}
            title={p.title}
            subtitle={p.subtitle}
            source={p.source}
            width={width}
            height={height}
            view={view}
            onView={onView}
            tool={tool}
            hover={hover}
            onHover={setHover}
            onRegion={setRegion}
            onPick={setPick}
            missing={mode === "difference" && !diffs ? "Loading fields…" : undefined}
          />
        ))}
        {pick && (
          <PixelCard
            x={pick.x} y={pick.y}
            lat={pickLatLon?.lat ?? null} lon={pickLatLon?.lon ?? null}
            fields={fields}
            left={12} top={12}
            onClose={() => setPick(null)}
          />
        )}
      </div>

      <p className="muted small">
        Scroll to zoom, drag to pan, double-click to reset. All three panels always show the same
        region. Metrics are for the whole frame against the held-out observation.
      </p>

      <CropModal
        region={region}
        onClose={() => setRegion(null)}
        crops={panels.map((p) => ({ key: p.key, title: p.title, source: p.source }))}
        fields={fields}
        bbox={bbox}
        width={width}
        height={height}
      />
    </div>
  );
}
