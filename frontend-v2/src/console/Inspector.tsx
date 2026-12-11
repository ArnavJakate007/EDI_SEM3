import { useEffect, useRef } from "react";
import type { RunSource } from "../api/source";
import type { FrameMetadata, Manifest, Validation } from "../api/types";
import type { Block, Mode } from "../domain/availability";
import { errorStats, fmtK, type Rect } from "../domain/field";
import { utcLabel } from "../domain/time";
import { Glyph, Icon } from "../ui/icons";
import { ExportPanel, SaveView } from "./ExportPanel";
import type { StripInfo } from "./exportStrip";
import { FrameScores } from "./FrameScores";
import type { Fields, ErrorOpts, ScaleSpec } from "./useLayers";
import type { Arrangement } from "./Viewport";

export type CompareOpts = { arrangement: Arrangement; a: string; b: string };

type Props = {
  mode: Mode; block: Block; source: RunSource; manifest: Manifest;
  index: number; meta: FrameMetadata | null; metaError?: string; onRetryMeta: () => void;
  /** True once the picture on the stage is the selected frame. */
  fresh: boolean;
  fields: Fields; region: Rect | null; onClearRegion: () => void;
  /** What the stage is drawing (the plain frame when the chosen mode does not apply), and on which colour scale. */
  view: StripInfo["view"]; scale: ScaleSpec;
  validation: Validation | null; hasReport: boolean;
  /** Comparison layers of this frame that could not be loaded. */
  failed: Record<string, string>; onRetryLayer: (id: string) => void; retrying: (id: string) => boolean;
  err: ErrorOpts; onErr: (e: ErrorOpts) => void;
  cmp: CompareOpts; onCmp: (c: CompareOpts) => void;
  onJump: (i: number) => void;
  onClose: () => void; open: boolean;
  collapsed: boolean; onCollapse: () => void;
};

const BASIS: Record<string, string> = {
  observed: "Classified from this observation and its nearest observed neighbours.",
  bracketing_observations: "Classified from the two observations on either side of this frame. Never from the synthetic pixels themselves.",
  insufficient_observations: "Withheld: fewer than two observations are available, so no class is guessed.",
};

function Thumb({ source, run, index, label, load, onClick }: { source: RunSource; run: string; index: number; label: string; load: boolean; onClick: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  // Fetched only once the selected frame has arrived, so scrubbing past frames requests nothing for them.
  useEffect(() => {
    if (!load) return;
    let live = true;
    source.picture(run, index, "model").then((pic) => {
      const c = ref.current; if (!c || !live) return;
      const w = 240, h = Math.round((pic.height / pic.width) * w);
      c.width = w; c.height = h;
      c.getContext("2d")!.drawImage(pic.source, 0, 0, w, h);
    }).catch(() => undefined);
    return () => { live = false; };
  }, [source, run, index, load]);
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
  // Nearest observed neighbours (not necessarily adjacent at higher factors).
  const parents: number[] = [];
  if (synthetic) {
    let l = index - 1; while (l >= 0 && manifest.frames[l].synthetic) l--;
    let r = index + 1; while (r < manifest.frames.length && manifest.frames[r].synthetic) r++;
    if (l >= 0) parents.push(l);
    if (r < manifest.frames.length) parents.push(r);
  }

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
  const layerName: Record<string, string> = { truth: "Held-out truth", model: p.source.modelName, baseline: p.source.baselineName };
  // "…" only while it is on its way; once the frame is on screen a missing number is said to be missing.
  const maeOf = (s: { mae: number } | null) =>
    s ? <b>{s.mae.toFixed(2)}<small>K</small></b> : p.fresh ? <b>—<small>unavailable</small></b> : <b>…<small>K</small></b>;

  const title = { observe: synthetic ? "Synthetic frame" : "Observed frame", compare: "Compare", error: "Error vs held-out truth", sigma: "Predicted uncertainty", winds: "Motion", export: "Export" }[p.mode];

  const info: StripInfo = {
    view: p.view, synthetic, demo: p.source.kind === "demo", run: manifest.run_id, index, frames: manifest.frames.length,
    time: f ? utcLabel(t, true) : "", modelName: p.source.modelName, modelVersion: p.source.kind === "demo" ? "" : manifest.model_version,
    baselineName: p.source.baselineName,
    compare: p.view === "compare" ? { a: p.cmp.a, b: p.cmp.b, missing: Object.keys(p.failed), placement: p.cmp.arrangement === "swipe" ? "swipe" : "side" } : undefined,
    error: p.view === "error" ? p.err : undefined,
  };
  const when = f ? utcLabel(t) : "";
  const scores = !!manifest.holdout && synthetic && <FrameScores validation={p.validation} index={index} when={when} demo={p.source.kind === "demo"} />;
  const predictors = (
    <section className="sec" data-testid="predictors">
      <div className="eyebrow"><span>Model and baseline</span></div>
      <dl className="kv">
        <dt><Glyph role="model" />Model</dt><dd className="name">{p.source.modelName}</dd>
        <dt><Glyph role="baseline" />Baseline</dt><dd className="name">{p.source.baselineName}</dd>
        {p.source.kind === "live" && <><dt>model version</dt><dd>{manifest.model_version}</dd></>}
      </dl>
    </section>
  );

  return (
    <aside className="insp" data-open={p.open} data-collapsed={p.collapsed || undefined} aria-label="Frame inspector" data-testid="inspector">
      {/* Wide screens only. The panel stays mounted when collapsed, so nothing in it is lost. */}
      <button className="btn insp-toggle" data-testid="insp-collapse" aria-expanded={!p.collapsed} aria-controls="insp-panel" onClick={p.onCollapse}
        aria-label={p.collapsed ? "Expand inspector" : "Collapse inspector"} title={`${p.collapsed ? "Expand" : "Collapse"} the inspector (I)`}>
        {p.collapsed ? Icon.expandPanel : Icon.collapsePanel}
      </button>
      <div className="insp-in" id="insp-panel">
        <div className="insp-head">
          <div>
            <h2>{title}</h2>
            {f && (
              <p className="ident" data-testid="identity">
                <b className="mono">{utcLabel(t, true)}</b>
                <span>Frame {index + 1} of {manifest.frames.length} · <span className="mono">{manifest.run_id}</span></span>
              </p>
            )}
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
                    <Thumb key={`${manifest.run_id}/${pi}`} source={p.source} run={manifest.run_id} index={pi} label={utcLabel(Date.parse(manifest.frames[pi].timestamp))} load={p.fresh} onClick={() => p.onJump(pi)} />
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
                    <p className="mono" style={{ fontSize: "var(--fs-xs)", color: "var(--dim)" }}>
                      from {meta.cloud_class_frames.map((i) => utcLabel(Date.parse(manifest.frames[i].timestamp))).join(" · ")}
                    </p>
                  )}
                  <p className="note">A screening heuristic on brightness temperature, not a validated classifier.{p.source.kind === "demo" ? " In this demo the same thresholds are applied to the generated scene." : ""}</p>
                </>
              ) : p.metaError ? (
                <>
                  <p className="note fail" data-testid="meta-error">The scene details for this frame could not be loaded.</p>
                  <button className="btn link" onClick={p.onRetryMeta}>Retry</button>
                </>
              ) : (
                <div className="sec" data-testid="meta-loading">
                  <div className="big"><b>…</b><span>cloud class</span></div>
                  <p>Loading the scene details for this frame.</p>
                  <p className="note">A screening heuristic on brightness temperature, not a validated classifier.</p>
                </div>
              )}
            </section>

            {synthetic && predictors}
            {scores || (
              <section className="sec" data-testid="not-scored">
                <div className="eyebrow"><span>Evaluation results</span></div>
                <p>{!synthetic ? "Not scored: this is an observation, so there is no prediction to compare with it." : "Not scored: this run withheld no observation, so there is no truth to compare with."}</p>
              </section>
            )}

            <section className="sec">
              <div className="eyebrow"><span>Technical details</span></div>
              <dl className="kv">
                <dt>sensor</dt><dd>{manifest.sensor}</dd>
                <dt>run</dt><dd>{manifest.run_id}</dd>
                <dt>cadence</dt><dd>{manifest.output_cadence_minutes} min (in {manifest.input_cadence_minutes})</dd>
                <dt>coverage</dt><dd>{meta ? `${meta.coverage_pct.toFixed(1)}% · ${meta.nan_count.toLocaleString()} no-data px` : p.metaError ? "—" : "…"}</dd>
                <dt>extent</dt><dd>{meta ? meta.bbox.map((v) => v.toFixed(1)).join(", ") : p.metaError ? "—" : "…"}</dd>
                <dt>frames</dt><dd>{manifest.n_original} observed · {manifest.n_synthetic} synthetic</dd>
                {p.source.kind === "live" && <><dt>checkpoint</dt><dd>{manifest.checkpoint}</dd></>}
              </dl>
            </section>
            <SaveView info={info} scale={p.scale} fresh={p.fresh} />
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
              <div className="prov" data-role="mixed" data-testid="prov-view">
                <Glyph role="synthetic" />
                <div>
                  <b>Comparison · one real observation, two synthetic</b>
                  <p>Held-out truth was measured and withheld from the model. The model and baseline frames were computed.</p>
                </div>
              </div>
            )}
            {p.block.ok && predictors}
            {p.block.ok && (
              <section className="sec" data-testid="cmp-metrics">
                <div className="eyebrow"><span>This frame, in kelvin</span><span>vs held-out truth</span></div>
                <div className="stats">
                  <div className="stat"><div className="h"><Glyph role="model" /><span>{p.source.modelName}</span></div>{maeOf(full.model)}</div>
                  <div className="stat"><div className="h"><Glyph role="baseline" /><span>{p.source.baselineName}</span></div>{maeOf(full.base)}</div>
                </div>
                {Object.keys(p.failed).map((id) => (
                  <p className="note fail" key={id} data-testid="layer-error">
                    {layerName[id]} could not be loaded for this frame.{" "}
                    <button className="btn link" onClick={() => p.onRetryLayer(id)} disabled={p.retrying(id)}>{p.retrying(id) ? "Loading" : `Retry ${layerName[id]}`}</button>
                  </p>
                ))}
                {full.model && full.base && (
                  <div className="verdict">
                    Mean absolute error{demoTag}: <b>{full.model.mae < full.base.mae ? "model lower" : full.model.mae > full.base.mae ? "baseline lower" : "equal"}</b> by {fmtK(Math.abs(full.base.mae - full.model.mae))} on this one frame. A single frame is not an evaluation result.
                  </div>
                )}
              </section>
            )}
            {p.block.ok && scores}
            {p.block.ok && <SaveView info={info} scale={p.scale} fresh={p.fresh} />}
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
            {p.block.ok && (
              <div className="prov" data-role="error" data-testid="prov-view">
                <Glyph role="error" />
                <div>
                  <b>Error map · computed, not an observation</b>
                  <p>Each colour is how far the {p.err.pred === "model" ? "model" : "baseline"} frame is from the held-out observation{p.err.signed ? ", with its sign" : ""}. It is measured against truth.</p>
                </div>
              </div>
            )}
            {p.block.ok && predictors}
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
                ) : p.region && !truth ? <p>loading…</p> : <p>Choose the region tool in the stage toolbar, then drag a box to compare MAE inside it.</p>}
              </section>
            )}
            {p.block.ok && scores}
            {p.block.ok && <SaveView info={info} scale={p.scale} fresh={p.fresh} />}
          </>
        )}

        {/* ───────── Uncertainty ───────── */}
        {p.mode === "sigma" && p.block.ok && !p.fields.variance && <p data-testid="sigma-pending">{p.fresh ? "No σ values for this frame." : "loading…"}</p>}
        {p.mode === "sigma" && p.block.ok && p.fields.variance && (() => {
          let n = 0, sum = 0, ok = 0;
          for (const v of p.fields.variance.data) { if (!Number.isFinite(v) || v < 0) continue; const s = Math.sqrt(v); n++; sum += s; if (s <= 2) ok++; }
          return (
            <>
            <div className="prov" data-role="sigma" data-testid="prov-view">
              <Glyph role="sigma" />
              <div>
                <b>Uncertainty · {p.source.kind === "demo" ? "demo stand-in" : "the model's own claim"}</b>
                <p>Each colour is a predicted spread σ in kelvin. No truth is used, so it does not show where the frame is actually wrong.</p>
              </div>
            </div>
            {predictors}
            <section className="sec">
              <div className="eyebrow"><span>{p.source.kind === "demo" ? "Demo stand-in σ" : "Predicted σ"}</span><span>{p.source.kind === "demo" ? "not a model's claim" : "model's own claim"}</span></div>
              <div className="big"><b>{n ? (sum / n).toFixed(2) : "—"}</b><span>K mean σ</span></div>
              <dl className="kv"><dt>pixels with σ ≤ 2 K</dt><dd>{n ? ((100 * ok) / n).toFixed(1) : "—"}%</dd></dl>
              {p.source.kind === "demo" && <p className="note warn" data-testid="demo-sigma-note">Demo stand-in: derived from the disagreement between the two demo predictors so the uncertainty views can be exercised. It is not any model's uncertainty.</p>}
              <p className="note warn">σ is what the model claims about itself. Whether the claim is calibrated is a separate question, answered by the reliability diagram in the Research Dashboard.</p>
            </section>
            <SaveView info={info} scale={p.scale} fresh={p.fresh} />
            </>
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
          <ExportPanel source={p.source} runId={manifest.run_id} index={index} info={info} scale={p.scale} fresh={p.fresh}
            hasReport={p.hasReport} hasValidation={!!p.validation} />
        )}
        </div>
      </div>
    </aside>
  );
}
