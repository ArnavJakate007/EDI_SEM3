import { useEffect, useRef } from "react";
import { fmt, summarise } from "../../domain/metrics";
import { utcLabel } from "../../domain/time";
import { hrefFor, navigate } from "../../shell/router";
import { FrameStrip, Swatch } from "../charts";
import type { ResearchCtx } from "../useResearch";
import { ConsoleLink, StatusMark } from "../ui";

function HeroImage({ ctx, index }: { ctx: ResearchCtx; index: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let live = true;
    ctx.source.picture(ctx.run.run_id, index, "model").then((pic) => {
      const c = ref.current; if (!c || !live) return;
      c.width = pic.width; c.height = pic.height;
      c.getContext("2d")!.drawImage(pic.source, 0, 0);
      c.dataset.ready = "1";
    }).catch(() => undefined);
    return () => { live = false; };
  }, [ctx.source, ctx.run.run_id, index]);
  return <canvas ref={ref} className="hero-img" aria-label={`Frame ${index} of ${ctx.run.run_id}`} role="img" />;
}

/** Approximate pixel size from the extent and grid shape. Stated as derived, never as metadata. */
function resolution(ctx: ResearchCtx): { deg: string; km: string } | null {
  if (!ctx.meta || !ctx.grid) return null;
  const [minLon, minLat, maxLon, maxLat] = ctx.meta.bbox;
  const dx = (maxLon - minLon) / ctx.grid.w, dy = (maxLat - minLat) / ctx.grid.h;
  const midLat = ((minLat + maxLat) / 2) * (Math.PI / 180);
  const km = Math.sqrt(dx * 111.32 * Math.cos(midLat) * dy * 110.57);
  return { deg: `${((dx + dy) / 2).toFixed(3)}°`, km: `≈ ${km.toFixed(1)} km` };
}

export function Overview({ ctx }: { ctx: ResearchCtx }) {
  const m = ctx.manifest;
  const truthIdx = new Set(ctx.validation.state === "ready" ? ctx.validation.value.frames.map((f) => f.index) : []);
  const frames = m.frames.map((f) => ({ index: f.index, ms: Date.parse(f.timestamp), synthetic: f.synthetic, truth: truthIdx.has(f.index) }));
  const heroIndex = ctx.selected ?? frames.find((f) => f.synthetic)?.index ?? 0;
  const heroFrame = m.frames[heroIndex];
  const res = resolution(ctx);
  const maeM = summarise(ctx.rows.map((r) => r.model.mae)), maeB = summarise(ctx.rows.map((r) => r.base.mae));
  const t0 = Date.parse(m.frames[0].timestamp), t1 = Date.parse(m.frames[m.frames.length - 1].timestamp);
  const hours = (t1 - t0) / 3.6e6;
  const vState = ctx.validation.state, rState = ctx.report.state;

  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <span className="sh-n">01 · Research overview</span>
          <h1>{ctx.demo ? "A demonstration run, end to end" : "Experiment overview"}</h1>
          <p className="lede">
            <span className="mono">{m.run_id}</span> · {m.sensor} · {m.frames.length} frames over {hours.toFixed(1)} h.
            {ctx.demo
              ? " Generated scene and naive stand-in predictors, so every view can be reviewed before real model output arrives. None of it describes SatTSR."
              : " Model output interleaved with the observations it was built from."}
          </p>
          <div className="hero-actions">
            <ConsoleLink run={m.run_id} index={heroIndex} className="btn-pri">Open this run in the Console</ConsoleLink>
            {vState === "ready" && <a className="btn-sec" href={hrefFor("research", { s: "metrics" })} onClick={(e) => { e.preventDefault(); navigate(hrefFor("research", { s: "metrics" })); }}>Performance metrics</a>}
          </div>
        </div>
        <div className="hero-visual">
          <HeroImage ctx={ctx} index={heroIndex} />
          <div className="hero-cap">
            <span className="chip-s" data-role={heroFrame?.synthetic ? "synthetic" : "observed"}><Swatch role={heroFrame?.synthetic ? "model" : "observed"} />{heroFrame?.synthetic ? "Synthetic" : "Observed"}</span>
            <span className="mono">{heroFrame ? utcLabel(Date.parse(heroFrame.timestamp), true) : ""} · frame {heroIndex}</span>
            {ctx.demo && <span className="demo-tag">Demo scene</span>}
          </div>
        </div>
      </section>

      <dl className="facts" data-testid="overview-facts">
        <div><dt>Sensor</dt><dd>{m.sensor}</dd><span>{ctx.meta ? `extent ${ctx.meta.bbox.map((v) => v.toFixed(1)).join(", ")}` : "extent loading…"}</span></div>
        <div><dt>Model</dt><dd className="mono">{m.model_version}</dd><span className="mono">checkpoint {m.checkpoint}</span></div>
        <div><dt>Cadence</dt><dd>{m.input_cadence_minutes} → {m.output_cadence_minutes}<small>min</small></dd><span>×{m.factor} temporal factor</span></div>
        <div><dt>Pixel size</dt><dd>{res ? res.deg : "—"}</dd><span>{res ? `${res.km}, derived from extent ÷ grid` : "needs extent and grid"}</span></div>
        <div><dt>Frames</dt><dd>{m.frames.length}</dd><span><Swatch role="observed" />{m.n_original} observed · <Swatch role="model" />{m.n_synthetic} synthetic</span></div>
        <div><dt>Held-out truth</dt><dd>{vState === "ready" ? truthIdx.size : vState === "loading" ? "…" : "none"}</dd><span>{m.holdout ? "holdout run" : "not a holdout run"}</span></div>
      </dl>

      <div className="two">
        <section className="block finding">
          <div className="block-head"><h2>Headline error</h2><p>Mean of per-frame MAE against held-out truth.</p></div>
          {vState === "ready" && maeM.n > 0 ? (
            <div className="headline">
              <div><span className="lbl"><Swatch role="model" />{ctx.source.modelName}</span><b className="num">{fmt(maeM.mean, "mae", false)}<small>K</small></b></div>
              <div><span className="lbl"><Swatch role="baseline" />{ctx.source.baselineName}</span><b className="num">{fmt(maeB.mean, "mae", false)}<small>K</small></b></div>
              <p className="fine">Lower is better · {maeM.n} frames{ctx.demo ? " · demo values, not SatTSR performance" : ""}. One number per run hides where each method fails; see Error analysis.</p>
            </div>
          ) : (
            <p className="fine">{vState === "loading" ? "Loading validation…" : "No held-out truth for this run, so there is no error to report. Choose a holdout run."}</p>
          )}
        </section>
        <section className="block">
          <div className="block-head"><h2>Evidence on record</h2><p>What this run carries, and the endpoint each item comes from.</p></div>
          <ul className="evidence" data-testid="evidence-list">
            <li><StatusMark state="ok">Run manifest</StatusMark><span className="mono">/runs/{"{id}"}</span><em>{m.frames.length} frames, created {new Date(m.created_at).toISOString().slice(0, 16).replace("T", " ")}Z</em></li>
            <li><StatusMark state={vState === "ready" ? "ok" : vState === "loading" ? "loading" : "missing"}>Holdout validation</StatusMark><span className="mono">/validation</span><em>{vState === "ready" ? `${truthIdx.size} frames scored against truth` : vState === "loading" ? "loading…" : m.holdout ? "holdout run, but no validation file" : "run did not withhold observations"}</em></li>
            <li><StatusMark state={rState === "ready" ? "ok" : rState === "loading" ? "loading" : "missing"}>Evaluation report</StatusMark><span className="mono">/report</span><em>{rState === "ready" ? `${ctx.report.state === "ready" ? ctx.report.value.summary.n_samples : 0} samples, ${ctx.demo ? "demo stand-in" : "sattsr evaluate"}` : rState === "loading" ? "loading…" : "not produced for this run"}</em></li>
            <li><StatusMark state={m.has_variance ? "ok" : "missing"}>Uncertainty (σ)</StatusMark><span className="mono">/field/variance</span><em>{m.has_variance ? (ctx.demo ? "demo stand-in σ, not a model's claim" : "variance head output") : "run made without the variance head"}</em></li>
          </ul>
        </section>
      </div>

      <section className="block">
        <div className="block-head">
          <h2>Frame composition</h2>
          <p>Every frame along true time. Click one to open it in the Console.</p>
        </div>
        <FrameStrip frames={frames} selected={ctx.selected} label={`Frame composition of ${m.run_id}`}
          onSelect={(i) => navigate(hrefFor("console", { run: m.run_id, f: i }))} />
        <div className="legend-row">
          <span><Swatch role="observed" />Observed (solid)</span>
          <span><Swatch role="model" />Synthetic, model output (dashed)</span>
          <span><Swatch role="truth" />Held-out truth exists</span>
        </div>
      </section>
    </>
  );
}
