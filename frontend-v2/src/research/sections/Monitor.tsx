import { useEffect, useState } from "react";
import type { ExportJob, IngestStatus, ModelHealth } from "../../api/types";
import { utcLabel } from "../../domain/time";
import type { ResearchCtx } from "../useResearch";
import { SectionHead, StatusMark, Unavailable } from "../ui";

function Meter({ label, value, total, note }: { label: string; value: number; total: number; note: string }) {
  const f = total ? Math.min(1, value / total) : 0;
  return (
    <div className="meter">
      <div className="meter-top"><span>{label}</span><b className="mono">{value}<em>/{total}</em></b></div>
      <div className="meter-bar"><i style={{ transform: `scaleX(${f})` }} /></div>
      <span className="fine">{note}</span>
    </div>
  );
}

const iso = (s: string) => new Date(s).toISOString().slice(0, 16).replace("T", " ") + "Z";

export function Monitor({ ctx }: { ctx: ResearchCtx }) {
  const m = ctx.manifest;
  const [health, setHealth] = useState<ModelHealth | null | undefined>(undefined);
  const [ingest, setIngest] = useState<IngestStatus | null | undefined>(undefined);
  const [jobs, setJobs] = useState<ExportJob[] | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    const poll = () => {
      ctx.source.modelHealth().then((h) => live && setHealth(h));
      ctx.source.exports(m.run_id).then((j) => live && setJobs(j));
    };
    poll();
    ctx.source.ingest().then((i) => live && setIngest(i));
    const id = ctx.source.kind === "live" ? window.setInterval(poll, 5000) : 0;
    return () => { live = false; if (id) window.clearInterval(id); };
  }, [ctx.source, m.run_id]);

  const truth = ctx.validation.state === "ready" ? ctx.validation.value.frames.length : 0;
  const events: Array<{ t: string; what: string; src: string }> = [
    { t: m.frames[0].timestamp, what: "First observation in the run", src: "manifest.frames[0]" },
    { t: m.frames[m.frames.length - 1].timestamp, what: "Last observation in the run", src: `manifest.frames[${m.frames.length - 1}]` },
    { t: m.created_at, what: "Run product written", src: "manifest.created_at" },
    ...(ctx.report.state === "ready" ? [{ t: ctx.report.value.created_at, what: `Evaluation report written (${ctx.report.value.summary.n_samples} samples)`, src: "report.created_at" }] : []),
    ...(jobs ?? []).map((j) => ({ t: j.created_at, what: `Export ${j.format} ${j.state} (${j.done}/${j.total})`, src: `export ${j.job_id}` })),
  ].sort((a, b) => Date.parse(a.t) - Date.parse(b.t));
  const live = ctx.source.kind === "live";

  return (
    <>
      <SectionHead n="07" title="Experiment monitoring" lede="What the run has produced, what has been checked, and, on a live backend, the health of the service producing it. Every figure names the field it was read from; nothing is estimated." />
      <ul className="board" data-testid="status-board" aria-label="Run status">
        <li data-state="ok"><StatusMark state="ok">Inference</StatusMark><em>product written {iso(m.created_at)}</em></li>
        <li data-state={ctx.validation.state === "ready" ? "ok" : "missing"}><StatusMark state={ctx.validation.state === "ready" ? "ok" : "missing"}>Validation</StatusMark><em>{ctx.validation.state === "ready" ? `${truth} frames` : "none"}</em></li>
        <li data-state={ctx.report.state === "ready" ? "ok" : "missing"}><StatusMark state={ctx.report.state === "ready" ? "ok" : "missing"}>Evaluation</StatusMark><em>{ctx.report.state === "ready" ? `${ctx.report.value.summary.n_samples} samples` : "no report.json"}</em></li>
        <li data-state={m.has_variance ? "ok" : "missing"}><StatusMark state={m.has_variance ? "ok" : "missing"}>Uncertainty</StatusMark><em>{m.has_variance ? (ctx.demo ? "demo stand-in" : "variance head") : "not produced"}</em></li>
      </ul>
      <div className="mon-grid">
        <section className="block" data-testid="processing">
          <div className="block-head"><h2>Processing</h2><p>From the run manifest and validation file.</p></div>
          <Meter label="Frames in the product" value={m.frames.length} total={m.n_original + m.n_synthetic} note={`${m.n_original} observed + ${m.n_synthetic} synthetic, ×${m.factor} factor`} />
          <Meter label="Synthetic frames scored against truth" value={truth} total={m.n_synthetic} note={ctx.validation.state === "ready" ? "holdout validation" : m.holdout ? "validation loading or missing" : "not a holdout run: nothing to score"} />
        </section>

        <section className="block" data-testid="events">
          <div className="block-head"><h2>Events</h2><p>Times recorded by the run itself (UTC).</p></div>
          <ol className="events">
            {events.map((e, i) => (
              <li key={i}><span className="mono t">{iso(e.t)}</span><span className="w">{e.what}</span><span className="mono s">{e.src}</span></li>
            ))}
          </ol>
        </section>

        <section className="block" data-testid="service-health">
          <div className="block-head"><h2>Service</h2><p>{live ? "GET /api/health/model, refreshed every 5 s." : "Live backend only."}</p></div>
          {health === undefined ? <p className="fine">Checking…</p> : health === null ? (
            <Unavailable id="unavailable-health" title={live ? "Health endpoint not answering" : "No service to monitor in the demo"}
              why={live ? "/api/health/model did not respond. The rest of this page still reflects the run's files." : "Service health, GPU memory, request latency and the export queue are reported by the live backend. The demo runs in your browser and has none of them."}
              needs={live ? undefined : [<>Point the dev proxy at the backend (<span className="mono">SATTSR_API_URL</span>) and reload.</>]} />
          ) : (
            <dl className="kv-grid">
              <div><dt>Version</dt><dd className="mono">{health.version}</dd></div>
              <div><dt>GPU</dt><dd>{health.gpu.available ? `${health.gpu.name} · ${health.gpu.used_pct}% memory` : `unavailable (${health.gpu.reason})`}</dd></div>
              <div><dt>Uptime</dt><dd className="mono">{health.uptime_seconds !== undefined ? `${(health.uptime_seconds / 3600).toFixed(1)} h` : "—"}</dd></div>
              <div><dt>Requests · errors</dt><dd className="mono">{health.requests ?? "—"} · {health.errors ?? "—"} ({((health.error_rate ?? 0) * 100).toFixed(2)}%)</dd></div>
              <div><dt>Latency p50 / p95</dt><dd className="mono">{health.latency_ms?.p50 ?? "—"} / {health.latency_ms?.p95 ?? "—"} ms</dd></div>
              <div><dt>Export queue</dt><dd className="mono">{health.queue_depth}</dd></div>
              {health.host && !health.host.error && <div><dt>Host</dt><dd className="mono">CPU {health.host.cpu_percent}% · RAM {health.host.ram_used_pct}% · {health.host.disk_free_gb} GB free</dd></div>}
            </dl>
          )}
        </section>

        <section className="block" data-testid="ingest">
          <div className="block-head"><h2>Dataset cache</h2><p>{live ? "GET /api/ingest/status." : "Live backend only."}</p></div>
          {ingest === undefined ? <p className="fine">Checking…</p> : ingest === null ? (
            <Unavailable title={live ? "Ingest status not available" : "No dataset cache in the demo"} why={live ? "/api/ingest/status did not respond." : "The demo scene is generated in the browser; there are no cached satellite scans to report."} />
          ) : !ingest.exists ? <p className="fine">Cache directory <span className="mono">{ingest.cache_dir}</span> does not exist yet.</p> : (
            <table className="dt compact">
              <thead><tr><th>Sensor</th><th className="r">Frames</th><th>First</th><th>Last</th><th className="r">Days</th></tr></thead>
              <tbody>{ingest.sensors.map((s) => <tr key={s.sensor}><td>{s.sensor}</td><td className="r mono">{s.frames ?? "—"}</td><td className="mono">{s.first ? utcLabel(Date.parse(s.first), true) : "—"}</td><td className="mono">{s.last ? utcLabel(Date.parse(s.last), true) : "—"}</td><td className="r mono">{s.days ?? "—"}</td></tr>)}</tbody>
            </table>
          )}
        </section>
      </div>
    </>
  );
}
