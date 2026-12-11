import { useEffect, useState } from "react";
import { apiUrl } from "../../api/base";
import type { ExportJob } from "../../api/types";
import { availableMetrics, calibration, fmt, METRICS, outcome, summarise, tally, verdictWords } from "../../domain/metrics";
import { utcLabel } from "../../domain/time";
import type { ResearchCtx } from "../useResearch";
import { SectionHead, Unavailable } from "../ui";

/** The evidence on screen as plain data, for the client-side download. Says DEMO when it is. */
function evidence(ctx: ResearchCtx) {
  const m = ctx.manifest;
  const metrics = Object.fromEntries(availableMetrics(ctx.rows).map((k) => [k, {
    unit: METRICS[k].unit, better: METRICS[k].better,
    model_mean: summarise(ctx.rows.map((r) => r.model[k])).mean, baseline_mean: summarise(ctx.rows.map((r) => r.base[k])).mean,
    frames_model_better: tally(ctx.rows, k).model, frames_baseline_better: tally(ctx.rows, k).baseline, n_frames: ctx.rows.length,
  }]));
  return {
    generated_by: "SatTSR Research view (browser)",
    generated_at: new Date().toISOString(),
    data_source: ctx.demo ? "DEMO: generated scene and naive stand-in predictors. NOT SatTSR output." : "SatTSR backend",
    run: { run_id: m.run_id, sensor: m.sensor, created_at: m.created_at, model_version: m.model_version, checkpoint: m.checkpoint, factor: m.factor, input_cadence_minutes: m.input_cadence_minutes, output_cadence_minutes: m.output_cadence_minutes, n_observed: m.n_original, n_synthetic: m.n_synthetic, holdout: !!m.holdout, has_variance: !!m.has_variance },
    predictors: { model: ctx.source.modelName, baseline: ctx.source.baselineName },
    validation_metrics: ctx.rows.length ? metrics : null,
    calibration: ctx.validation.state === "ready" ? calibration(ctx.validation.value.reliability ?? []) : null,
    caveats: ["Validation means average per-frame values.", "No overall winner is declared.", ...(ctx.demo ? ["Every value derives from a procedurally generated demo scene."] : [])],
  };
}

function ExportJobs({ ctx }: { ctx: ResearchCtx }) {
  const n = ctx.manifest.frames.length;
  const [fmtSel, setFmt] = useState("nc");
  const [range, setRange] = useState<[number, number]>([0, n - 1]);
  const [jobs, setJobs] = useState<ExportJob[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let live = true;
    const poll = () => ctx.source.exports(ctx.run.run_id).then((j) => live && j && setJobs(j));
    poll();
    const id = window.setInterval(poll, 2000);
    return () => { live = false; window.clearInterval(id); };
  }, [ctx.source, ctx.run.run_id]);
  if (!ctx.source.startExport) return null;
  const start = async () => {
    setBusy(true); setError(null);
    try { const j = await ctx.source.startExport!(ctx.run.run_id, fmtSel, range[0], range[1]); setJobs((js) => [j, ...js.filter((x) => x.job_id !== j.job_id)]); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  };
  return (
    <section className="block" data-testid="export-jobs">
      <div className="block-head"><h2>Batch export</h2><p>Queued on the backend (<span className="mono">POST /api/runs/{"{id}"}/exports</span>); progress is the job's own count.</p></div>
      <div className="row-gap wrap">
        <label className="fsel"><span>Format</span><select value={fmtSel} onChange={(e) => setFmt(e.target.value)}><option value="nc">NetCDF</option><option value="png" disabled>PNG · unavailable</option></select></label>
        <label className="fsel"><span>From frame</span><input type="number" min={0} max={range[1]} value={range[0]} onChange={(e) => setRange([Number(e.target.value), range[1]])} /></label>
        <label className="fsel"><span>To frame</span><input type="number" min={range[0]} max={n - 1} value={range[1]} onChange={(e) => setRange([range[0], Number(e.target.value)])} /></label>
        <button className="btn-pri" disabled={busy} onClick={start}>{busy ? "Queuing…" : "Queue export"}</button>
      </div>
      <p className="fine" data-testid="png-blocked">PNG batches are off until the backend labels each frame: synthetic frames would not be marked inside the pictures. NetCDF carries a provenance flag per frame.</p>
      {error && <p className="fine err">Backend refused: {error}</p>}
      {jobs.length > 0 && (
        <table className="dt compact">
          <thead><tr><th>Job</th><th>Format</th><th>State</th><th className="r">Progress</th><th /></tr></thead>
          <tbody>{jobs.map((j) => (
            <tr key={j.job_id}><td className="mono">{j.job_id.slice(0, 8)}</td><td>{j.format}</td><td>{j.state}{j.error ? `: ${j.error}` : ""}</td><td className="r mono">{j.done}/{j.total}</td>
              <td>{j.state !== "done" || !j.filename ? null : j.format === "png" ? <span className="dim">Unlabelled frames</span> : <a className="go" href={apiUrl(`/api/exports/${j.job_id}/download`)} download>Download</a>}</td></tr>
          ))}</tbody>
        </table>
      )}
    </section>
  );
}

export function Reports({ ctx }: { ctx: ResearchCtx }) {
  const m = ctx.manifest;
  const keys = availableMetrics(ctx.rows).filter((k) => k !== "bias");
  const cal = ctx.validation.state === "ready" ? calibration(ctx.validation.value.reliability ?? []) : null;
  const downloads = ctx.source.downloads(m.run_id, { report: ctx.report.state === "ready", validation: ctx.validation.state === "ready" });
  const t0 = Date.parse(m.frames[0].timestamp), t1 = Date.parse(m.frames[m.frames.length - 1].timestamp);
  const [savedAt, setSavedAt] = useState<string | null>(null);

  const saveJson = () => {
    const blob = new Blob([JSON.stringify(evidence(ctx), null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `sattsr_evidence_${m.run_id}${ctx.demo ? "_DEMO" : ""}.json`;
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    setSavedAt(new Date().toISOString().slice(11, 19));
  };

  return (
    <>
      <SectionHead n="08" title="Reports and evidence" lede="A summary of what this run shows and how it was established, built from the evidence on the other pages. Downloads are offered only where a file actually exists." />
      <div className="rep-grid">
        <article className="paper" data-testid="report-preview" aria-label="Report preview">
          {ctx.demo && <div className="paper-demo" role="note">DEMO · generated scene, naive stand-in predictors · not SatTSR output</div>}
          <header>
            <span className="mono">SatTSR · evidence summary</span>
            <h2>{m.run_id}</h2>
            <p>{m.sensor} · {utcLabel(t0, true)} to {utcLabel(t1, true)} · {m.frames.length} frames ({m.n_original} observed, {m.n_synthetic} synthetic) · model <span className="mono">{m.model_version}</span>, checkpoint <span className="mono">{m.checkpoint}</span></p>
          </header>
          <h3>Provenance</h3>
          <p>Synthetic frames are model output at times between observations and are flagged frame by frame in the product. {m.holdout ? `Every other observation was withheld as truth, so ${ctx.rows.length} synthetic frames can be scored.` : "No observation was withheld, so no synthetic frame can be scored against truth."}</p>
          <h3>Accuracy against held-out truth</h3>
          {ctx.rows.length ? (
            <>
              <table className="dt paper-t">
                <thead><tr><th>Metric</th><th className="r">{ctx.source.modelName}</th><th className="r">{ctx.source.baselineName}</th><th>Frames</th></tr></thead>
                <tbody>{keys.map((k) => {
                  const a = summarise(ctx.rows.map((r) => r.model[k])).mean, b = summarise(ctx.rows.map((r) => r.base[k])).mean;
                  const v = verdictWords(tally(ctx.rows, k), outcome(a, b, METRICS[k].better), "model", "baseline");
                  return <tr key={k}><td className="nowrap">{METRICS[k].label} <span className="dim">{METRICS[k].better === "lower" ? "↓" : "↑"}</span></td><td className="r mono" data-label={ctx.source.modelName}>{fmt(a, k)}</td><td className="r mono" data-label={ctx.source.baselineName}>{fmt(b, k)}</td><td>{v.text}</td></tr>;
                })}</tbody>
              </table>
              <p className="fine">Means of per-frame values over {ctx.rows.length} held-out frames. No overall winner is declared.</p>
            </>
          ) : <p className="fine">Not available: no holdout validation.</p>}
          <h3>Uncertainty</h3>
          <p>{cal ? `${ctx.demo ? "Demo stand-in σ" : "Predicted σ"} reads as ${cal.reading}: observed error is ${cal.ratio.toFixed(2)}× the claimed σ on average over ${cal.n.toLocaleString()} pixels.` : "No calibrated uncertainty for this run."}</p>
          <h3>Limits</h3>
          <ul>
            <li>Validation covers this run's frames only; it is not a benchmark across scenes.</li>
            <li>Motion is image displacement, not measured wind{ctx.demo ? "; the demo has no wind reference" : ""}.</li>
            {ctx.demo && <li>Every value derives from a generated scene and naive predictors. It says nothing about SatTSR.</li>}
          </ul>
          <footer className="mono">Assembled in the browser {new Date().toISOString().slice(0, 16).replace("T", " ")}Z from {ctx.demo ? "the demo provider" : "/api endpoints"}.</footer>
        </article>

        <div className="rep-side">
          <section className="block" data-testid="downloads">
            <div className="block-head"><h2>Downloads</h2></div>
            <div className="dl-list">
              <button className="dl" onClick={saveJson} data-testid="download-evidence">
                <b>Evidence summary (JSON)</b>
                <span>Generated in your browser from this page{ctx.demo ? ", labelled DEMO inside the file" : ""}. Not a backend export.</span>
              </button>
              <button className="dl" onClick={() => window.print()}>
                <b>Print or save as PDF</b>
                <span>Prints the report preview only.</span>
              </button>
              {downloads.map((d) => (
                <a key={d.href} className="dl" href={d.href} download><b>{d.label}</b><span>{d.detail}</span></a>
              ))}
            </div>
            {savedAt && <p className="fine" role="status">Evidence summary saved at {savedAt} UTC.</p>}
          </section>
          {downloads.length === 0 && (
            <Unavailable id="unavailable-downloads" title="No backend files to download"
              why={ctx.demo ? "The demo has no run product, report or export queue on a server. Nothing is offered that does not exist." : "The backend reported no downloadable files for this run."}
              needs={[<>A live backend serves <span className="mono">/download</span> (NetCDF), <span className="mono">/report</span>, <span className="mono">/validation</span> and batch exports.</>]} />
          )}
          <ExportJobs ctx={ctx} />
        </div>
      </div>
    </>
  );
}
