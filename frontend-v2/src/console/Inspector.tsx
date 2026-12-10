import { useEffect, useRef } from "react";
import { apiUrl } from "../api/base";
import type { RunSource } from "../api/source";
import type { FrameMetadata, Manifest } from "../api/types";
import type { Block, Mode } from "../domain/availability";
import { errorStats, fmtK, type Rect } from "../domain/field";
import { utcLabel } from "../domain/time";
import { Glyph, Icon } from "../ui/icons";
import type { Fields, ErrorOpts } from "./useLayers";
import type { Arrangement } from "./Viewport";

export type CompareOpts = { arrangement: Arrangement; a: string; b: string };

type Props = {
  mode: Mode; block: Block; source: RunSource; manifest: Manifest;
  index: number; meta: FrameMetadata | null;
  fields: Fields; region: Rect | null; onClearRegion: () => void;
  err: ErrorOpts; onErr: (e: ErrorOpts) => void;
  cmp: CompareOpts; onCmp: (c: CompareOpts) => void;
  onJump: (i: number) => void;
  onClose: () => void; open: boolean;
};

const BASIS: Record<string, string> = {
  observed: "Classified from this observation and its nearest observed neighbours.",
  bracketing_observations: "Classified from the two observations on either side of this frame. Never from the synthetic pixels themselves.",
  insufficient_observations: "Withheld: fewer than two observations are available, so no class is guessed.",
};

function Thumb({ source, run, index, label, onClick }: { source: RunSource; run: string; index: number; label: string; onClick: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let live = true;
    source.picture(run, index, "model").then((pic) => {
      const c = ref.current; if (!c || !live) return;
      const w = 240, h = Math.round((pic.height / pic.width) * w);
      c.width = w; c.height = h;
      c.getContext("2d")!.drawImage(pic.source, 0, 0, w, h);
    }).catch(() => undefined);
    return () => { live = false; };
  }, [source, run, index]);
  return (
    <button className="parent" onClick={onClick} aria-label={`Go to observed frame ${label}`}>
      <canvas ref={ref} width={240} height={180} />
      <span><b style={{ fontWeight: 500, color: "var(--ink)" }}>{label}</b><Glyph role="observed" /></span>
    </button>
  );
}

function Blocked({ block }: { block: Block }) {
  if (block.ok) return null;
  return <p className="note warn" data-testid="blocked-reason">{block.reason}</p>;
}

export function Inspector(p: Props) {
  const { meta, manifest, index } = p;
  const f = manifest.frames[index];
  const synthetic = f?.synthetic ?? false;
  const t = f ? Date.parse(f.timestamp) : NaN;
  const bracket = synthetic ? [index - 1, index + 1] : [];
  // Nearest observed neighbours (not necessarily adjacent at higher factors).
  const parents: number[] = [];
  if (synthetic) {
    let l = index - 1; while (l >= 0 && manifest.frames[l].synthetic) l--;
    let r = index + 1; while (r < manifest.frames.length && manifest.frames[r].synthetic) r++;
    if (l >= 0) parents.push(l);
    if (r < manifest.frames.length) parents.push(r);
  }
  void bracket;

  const truth = p.fields.truth, model = p.fields.model, base = p.fields.farneback;
  const full = {
    model: model && truth ? errorStats(model, truth) : null,
    base: base && truth ? errorStats(base, truth) : null,
  };
  const reg = p.region && truth ? {
    model: model ? errorStats(model, truth, p.region) : null,
    base: base ? errorStats(base, truth, p.region) : null,
  } : null;
  const demoTag = p.source.kind === "demo" ? " (demo stand-ins)" : "";

  const title = { observe: synthetic ? "Synthetic frame" : "Observed frame", compare: "Compare", error: "Error vs held-out truth", sigma: "Predicted uncertainty", winds: "Motion", export: "Export" }[p.mode];

  return (
    <aside className="insp" data-open={p.open} aria-label="Frame inspector" data-testid="inspector">
      <div className="insp-in">
        <div className="insp-head">
          <div>
            <h2>{title}{p.mode === "observe" && f && <em className="mono" style={{ fontSize: 13 }}>{utcLabel(t, true)}</em>}</h2>
          </div>
          <button className="btn insp-close" aria-label="Close inspector" onClick={p.onClose}>{Icon.close}</button>
        </div>

        <div className="insp-body" key={p.mode}>
        {!p.block.ok && <Blocked block={p.block} />}

        {/* ───────── Observe ───────── */}
        {p.mode === "observe" && f && (
          <>
            <div className="prov" data-role={synthetic ? "synthetic" : "observed"} data-testid="prov-card">
              <Glyph role={synthetic ? "synthetic" : "observed"} />
              <div>
                <b>{synthetic ? "Synthetic · model output" : "Observed · satellite measurement"}</b>
                <p>{synthetic
                  ? "Not measured. The model generated this frame from the two observations that bracket it. It should be read as an estimate, not as an observation."
                  : "A real sensor measurement, shown as it was received on the common grid."}</p>
              </div>
            </div>

            {synthetic && parents.length > 0 && (
              <section className="sec" aria-label="Parent observations">
                <div className="eyebrow"><span>Built from</span><span>click to jump</span></div>
                <div className="parents">
                  {parents.map((pi) => (
                    <Thumb key={pi} source={p.source} run={manifest.run_id} index={pi} label={utcLabel(Date.parse(manifest.frames[pi].timestamp))} onClick={() => p.onJump(pi)} />
                  ))}
                </div>
              </section>
            )}

            <section className="sec">
              <div className="eyebrow"><span>Scene</span></div>
              {meta ? (
                <>
                  <div className="big" data-testid="cloud-class"><b>{meta.cloud_class ?? "withheld"}</b><span>cloud class</span></div>
                  <p>{BASIS[meta.cloud_class_basis]}</p>
                  {meta.cloud_class_frames.length > 0 && (
                    <p className="mono" style={{ fontSize: 11.5, color: "var(--dim)" }}>
                      from {meta.cloud_class_frames.map((i) => utcLabel(Date.parse(manifest.frames[i].timestamp))).join(" · ")}
                    </p>
                  )}
                  <p className="note">A screening heuristic on brightness temperature, not a validated classifier.{p.source.kind === "demo" ? " In this demo the same thresholds are applied to the generated scene." : ""}</p>
                </>
              ) : <p>loading…</p>}
            </section>

            <section className="sec">
              <div className="eyebrow"><span>Frame</span></div>
              <dl className="kv">
                <dt>time (UTC)</dt><dd>{utcLabel(t, true)}</dd>
                <dt>sensor</dt><dd>{manifest.sensor}</dd>
                <dt>run</dt><dd>{manifest.run_id}</dd>
                <dt>cadence</dt><dd>{manifest.output_cadence_minutes} min (in {manifest.input_cadence_minutes})</dd>
                {meta && <><dt>coverage</dt><dd>{meta.coverage_pct.toFixed(1)}% · {meta.nan_count.toLocaleString()} no-data px</dd>
                <dt>extent</dt><dd>{meta.bbox.map((v) => v.toFixed(1)).join(", ")}</dd></>}
                <dt>frames</dt><dd>{manifest.n_original} observed · {manifest.n_synthetic} synthetic</dd>
              </dl>
            </section>
          </>
        )}

        {/* ───────── Compare ───────── */}
        {p.mode === "compare" && (
          <>
            <section className="sec">
              <div className="eyebrow"><span>Layout</span></div>
              <div className="seg" role="group" aria-label="Comparison layout">
                <button aria-pressed={p.cmp.arrangement === "swipe"} onClick={() => p.onCmp({ ...p.cmp, arrangement: "swipe" })}>Swipe</button>
                <button aria-pressed={p.cmp.arrangement === "side"} onClick={() => p.onCmp({ ...p.cmp, arrangement: "side" })}>Side by side</button>
              </div>
              {(["a", "b"] as const).map((k) => (
                <div className="field" key={k}>
                  <label htmlFor={`cmp-${k}`}>{k === "a" ? "Left / underneath" : "Right / on top"}</label>
                  <div className="seg" id={`cmp-${k}`} role="group" aria-label={k === "a" ? "Left layer" : "Right layer"}>
                    {[["truth", "Truth"], ["model", "Model"], ["baseline", "Baseline"]].map(([id, label]) => (
                      <button key={id} aria-pressed={p.cmp[k] === id} onClick={() => p.onCmp({ ...p.cmp, [k]: id })}>{label}</button>
                    ))}
                  </div>
                </div>
              ))}
            </section>
            {p.block.ok && (
              <section className="sec" data-testid="cmp-metrics">
                <div className="eyebrow"><span>This frame, in kelvin</span><span>vs held-out truth</span></div>
                <div className="stats">
                  <div className="stat"><div className="h"><Glyph role="model" /><span>{p.source.modelName}</span></div><b>{full.model ? full.model.mae.toFixed(2) : "…"}<small>K</small></b></div>
                  <div className="stat"><div className="h"><Glyph role="baseline" /><span>{p.source.baselineName}</span></div><b>{full.base ? full.base.mae.toFixed(2) : "…"}<small>K</small></b></div>
                </div>
                {full.model && full.base && (
                  <div className="verdict">
                    Mean absolute error{demoTag}: <b>{full.model.mae < full.base.mae ? "model lower" : full.model.mae > full.base.mae ? "baseline lower" : "equal"}</b> by {fmtK(Math.abs(full.base.mae - full.model.mae))} on this one frame. A single frame is not an evaluation result.
                  </div>
                )}
              </section>
            )}
            <p className="note">Tip: drag the divider or focus it and use ← →. Scroll or pinch to zoom; every layer shares one view.</p>
          </>
        )}

        {/* ───────── Error ───────── */}
        {p.mode === "error" && (
          <>
            <section className="sec">
              <div className="eyebrow"><span>Show</span></div>
              <div className="seg" role="group" aria-label="Predictor">
                <button aria-pressed={p.err.pred === "model"} onClick={() => p.onErr({ ...p.err, pred: "model" })}>Model</button>
                <button aria-pressed={p.err.pred === "baseline"} onClick={() => p.onErr({ ...p.err, pred: "baseline" })}>Baseline</button>
              </div>
              <div className="seg" role="group" aria-label="Error view">
                <button aria-pressed={!p.err.signed} onClick={() => p.onErr({ ...p.err, signed: false })}>Absolute</button>
                <button aria-pressed={p.err.signed} onClick={() => p.onErr({ ...p.err, signed: true })}>Signed</button>
              </div>
            </section>
            {p.block.ok && (() => {
              const s = p.err.pred === "model" ? full.model : full.base;
              const other = p.err.pred === "model" ? full.base : full.model;
              return (
                <section className="sec" data-testid="err-metrics">
                  <div className="eyebrow"><span>Mean absolute error</span><span>whole frame</span></div>
                  <div className="big"><b data-testid="mae">{s ? s.mae.toFixed(2) : "…"}</b><span>K · MAE</span></div>
                  <dl className="kv">
                    <dt>RMSE</dt><dd>{s ? fmtK(s.rmse) : "…"}</dd>
                    <dt>bias (pred − truth)</dt><dd>{s ? fmtK(s.bias) : "…"}</dd>
                    <dt>valid pixels</dt><dd>{s ? s.n.toLocaleString() : "…"}</dd>
                    <dt>{p.err.pred === "model" ? p.source.baselineName : p.source.modelName}</dt><dd>MAE {other ? fmtK(other.mae) : "…"}</dd>
                  </dl>
                  <p className="note">{p.source.kind === "demo" ? "Demo numbers: computed from a generated scene and naive stand-in predictors. They say nothing about SatTSR." : "Computed in the browser from the raw kelvin fields the backend serves for this frame."}</p>
                </section>
              );
            })()}
            {p.block.ok && (
              <section className="sec" data-testid="region-panel">
                <div className="eyebrow"><span>Region</span>{p.region && <button className="btn link" onClick={p.onClearRegion}>Clear</button>}</div>
                {reg && reg.model && reg.base ? (
                  <dl className="kv">
                    <dt>pixels</dt><dd>{reg.model.n.toLocaleString()}</dd>
                    <dt>{p.source.modelName} MAE</dt><dd>{fmtK(reg.model.mae)}</dd>
                    <dt>{p.source.baselineName} MAE</dt><dd>{fmtK(reg.base.mae)}</dd>
                  </dl>
                ) : <p>Choose the region tool in the stage toolbar, then drag a box to compare MAE inside it.</p>}
              </section>
            )}
          </>
        )}

        {/* ───────── Uncertainty ───────── */}
        {p.mode === "sigma" && p.block.ok && p.fields.variance && (() => {
          let n = 0, sum = 0, ok = 0;
          for (const v of p.fields.variance.data) { if (!Number.isFinite(v) || v < 0) continue; const s = Math.sqrt(v); n++; sum += s; if (s <= 2) ok++; }
          return (
            <section className="sec">
              <div className="eyebrow"><span>{p.source.kind === "demo" ? "Demo stand-in σ" : "Predicted σ"}</span><span>{p.source.kind === "demo" ? "not a model's claim" : "model's own claim"}</span></div>
              <div className="big"><b>{n ? (sum / n).toFixed(2) : "—"}</b><span>K mean σ</span></div>
              <dl className="kv"><dt>pixels with σ ≤ 2 K</dt><dd>{n ? ((100 * ok) / n).toFixed(1) : "—"}%</dd></dl>
              {p.source.kind === "demo" && <p className="note warn" data-testid="demo-sigma-note">Demo stand-in: derived from the disagreement between the two demo predictors so the uncertainty views can be exercised. It is not any model's uncertainty.</p>}
              <p className="note warn">σ is what the model claims about itself. Whether the claim is calibrated is a separate question, answered by the reliability diagram in the Research Dashboard.</p>
            </section>
          );
        })()}

        {/* ───────── Motion ───────── */}
        {p.mode === "winds" && (
          <section className="sec">
            <div className="eyebrow"><span>Planned</span></div>
            <p>This view will show winds derived from the frame pair and score them against NOAA's operational ABI-L2-DMWF product. Nothing is drawn here until that data path is connected, so no winds are shown rather than estimated ones.</p>
          </section>
        )}

        {/* ───────── Export ───────── */}
        {p.mode === "export" && (
          <section className="sec" data-testid="export-panel">
            <div className="eyebrow"><span>This frame</span></div>
            <button className="btn-block" data-testid="export-png" onClick={() => exportPng(p.manifest, p.index, p.source.kind === "demo", synthetic)}>Save view as PNG</button>
            <p className="note">The PNG carries a provenance strip burned into the pixels, so a synthetic frame cannot be passed off as an observation once it leaves the app.</p>
            {p.source.kind === "live" ? (
              <a className="btn-block" href={apiUrl(`/api/runs/${encodeURIComponent(manifest.run_id)}/frames/${index}/download.nc`)} download>Download frame NetCDF</a>
            ) : (
              <span className="btn-block" aria-disabled="true" role="link" title="Needs a live backend">NetCDF · needs live backend</span>
            )}
          </section>
        )}
        </div>
      </div>
    </aside>
  );
}

function exportPng(manifest: Manifest, index: number, demo: boolean, synthetic: boolean) {
  const src = document.querySelector<HTMLCanvasElement>("canvas[aria-label]");
  if (!src) return;
  const strip = 34;
  const out = document.createElement("canvas");
  out.width = src.width; out.height = src.height + strip;
  const ctx = out.getContext("2d")!;
  ctx.drawImage(src, 0, 0);
  ctx.fillStyle = "#080c10"; ctx.fillRect(0, src.height, out.width, strip);
  ctx.fillStyle = synthetic ? "#f3b748" : "#62c9e8";
  ctx.font = '500 14px "IBM Plex Mono", monospace';
  const f = manifest.frames[index];
  const label = `${synthetic ? "◇ SYNTHETIC · model output, not an observation" : "● OBSERVED"}  ·  ${manifest.run_id}  ·  ${utcLabel(Date.parse(f.timestamp), true)}${demo ? "  ·  DEMO DATA" : ""}`;
  ctx.fillText(label, 12, src.height + 22);
  out.toBlob((b) => {
    if (!b) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(b); a.download = `sattsr_${manifest.run_id}_${String(index).padStart(3, "0")}${synthetic ? "_synthetic" : "_observed"}.png`;
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  });
}
