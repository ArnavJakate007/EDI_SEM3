import { useEffect, useRef, useState } from "react";
import { BrutalBadge, BrutalCard, BrutalPanel, cx } from "./brutal";
import { Sparkline } from "./Sparkline";
import { api, type Health, type IngestStatus } from "../lib/api";
import { formatTimestamp } from "../lib/playback";
import { TableScroll } from "./TableScroll";

/** Poll intervals, as agreed: health is the faster-moving of the two. */
const HEALTH_MS = 10_000;
const INGEST_MS = 30_000;
const HISTORY = 30;

/** Past these, a card's border turns critical. */
const LIMITS = { latencyMs: 500, queue: 100, gpuPct: 90, errorRate: 0.05 };

function useFrequently<T>(fetcher: () => Promise<T | null>, everyMs: number) {
  const [data, setData] = useState<T | null>(null);
  const [failed, setFailed] = useState(false);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  useEffect(() => {
    let live = true;
    const tick = () =>
      fetcherRef.current().then((value) => {
        if (!live) return;
        setData(value);
        setFailed(value === null);
      });
    tick();
    const timer = window.setInterval(tick, everyMs);
    return () => {
      live = false;
      window.clearInterval(timer);
    };
  }, [everyMs]);

  return { data, failed };
}

function Metric(props: {
  label: string; value: string; detail?: string; history: number[]; critical: boolean; unit: string;
}) {
  const { label, value, detail, history, critical, unit } = props;
  return (
    <BrutalCard as="div" className={cx("health-card", critical && "health-card--critical")}>
      <p className="label">{label}</p>
      <p className="health-card__value mono">{value}</p>
      {detail && <p className="muted small">{detail}</p>}
      <Sparkline values={history} label={`${label} (${unit})`} />
      {critical && <BrutalBadge tone="critical">over limit</BrutalBadge>}
    </BrutalCard>
  );
}

/**
 * Operational monitoring. Every number here is measured by the backend; when the
 * backend cannot be reached the page says so rather than showing zeros.
 */
export function MonitorTab() {
  const health = useFrequently<Health>(() => api.modelHealth(), HEALTH_MS);
  const ingest = useFrequently<IngestStatus>(() => api.ingestStatus(), INGEST_MS);
  const [history, setHistory] = useState<{ latency: number[]; queue: number[]; gpu: number[]; errors: number[] }>({
    latency: [], queue: [], gpu: [], errors: [],
  });

  const h = health.data;
  useEffect(() => {
    if (!h) return;
    const push = (list: number[], value: number | null | undefined) =>
      [...list, Number.isFinite(value as number) ? (value as number) : NaN].slice(-HISTORY);
    setHistory((prev) => ({
      latency: push(prev.latency, h.latency_ms?.p95),
      queue: push(prev.queue, h.queue_depth),
      gpu: push(prev.gpu, h.gpu?.used_pct),
      errors: push(prev.errors, (h.error_rate ?? 0) * 100),
    }));
  }, [h]);

  if (health.failed && !h) {
    return (
      <BrutalPanel title="Operational monitoring">
        <p>The backend is not answering, so there is nothing to report. Start it with
          <code> sattsr serve</code>.</p>
      </BrutalPanel>
    );
  }
  if (!h) return <BrutalPanel title="Operational monitoring"><p className="muted">Loading…</p></BrutalPanel>;

  const gpu = h.gpu ?? { available: false };
  const host = h.host ?? {};

  return (
    <div className="monitor">
      <BrutalPanel
        title="Service health"
        actions={<BrutalBadge tone="header">every {HEALTH_MS / 1000}s</BrutalBadge>}
      >
        <div className="health-grid">
          <Metric
            label="API latency p95"
            value={h.latency_ms?.p95 != null ? `${h.latency_ms.p95} ms` : "—"}
            detail={`p50 ${h.latency_ms?.p50 ?? "—"} ms, ${h.latency_ms?.samples ?? 0} samples`}
            history={history.latency}
            critical={(h.latency_ms?.p95 ?? 0) > LIMITS.latencyMs}
            unit="ms"
          />
          <Metric
            label="Export queue"
            value={`${h.queue_depth ?? 0}`}
            detail="jobs queued or running"
            history={history.queue}
            critical={(h.queue_depth ?? 0) > LIMITS.queue}
            unit="jobs"
          />
          <Metric
            label="Error rate"
            value={`${((h.error_rate ?? 0) * 100).toFixed(1)}%`}
            detail={`${h.errors ?? 0} of ${h.requests ?? 0} requests`}
            history={history.errors}
            critical={(h.error_rate ?? 0) > LIMITS.errorRate}
            unit="%"
          />
          <Metric
            label="GPU memory"
            value={gpu.available ? `${gpu.used_pct}%` : "n/a"}
            detail={gpu.available ? `${gpu.used_mb} / ${gpu.total_mb} MB, ${gpu.name}` : gpu.reason}
            history={history.gpu}
            critical={gpu.available && (gpu.used_pct ?? 0) > LIMITS.gpuPct}
            unit="%"
          />
        </div>
        <dl className="kv monitor__host">
          <dt>Uptime</dt><dd className="mono">{Math.round((h.uptime_seconds ?? 0) / 60)} min</dd>
          <dt>Disk free</dt>
          <dd className="mono">
            {host.disk_free_gb != null ? `${host.disk_free_gb} GB` : host.error ?? "—"}
          </dd>
          <dt>CPU / RAM</dt>
          <dd className="mono">
            {host.cpu_percent != null ? `${host.cpu_percent}% / ${host.ram_used_pct}%` : "—"}
          </dd>
        </dl>
      </BrutalPanel>

      <BrutalPanel
        title="Ingestion"
        actions={<BrutalBadge tone="header">every {INGEST_MS / 1000}s</BrutalBadge>}
      >
        {!ingest.data || !ingest.data.exists ? (
          <p className="muted">
            No preprocessing cache at <code>{ingest.data?.cache_dir ?? "cache/"}</code>.
          </p>
        ) : (
          <>
            <div className="health-grid">
              {ingest.data.sensors.map((s) => (
                <BrutalCard as="div" key={s.sensor} className="health-card">
                  <p className="label">{s.sensor}</p>
                  <p className="health-card__value mono">{s.frames?.toLocaleString() ?? "—"}</p>
                  <p className="muted small">
                    {s.days} days, {s.bytes != null ? `${(s.bytes / 1e9).toFixed(1)} GB` : "—"}
                  </p>
                  <p className="muted small mono">last {formatTimestamp(s.last ?? undefined)}</p>
                </BrutalCard>
              ))}
            </div>
            <TableScroll label="Frames by sensor">
              <table className="brutal-table">
                <thead>
                  <tr><th scope="col">Sensor</th><th scope="col">Frame time</th>
                    <th scope="col">Size</th><th scope="col">State</th></tr>
                </thead>
                <tbody>
                  {ingest.data.recent.map((r) => (
                    <tr key={`${r.sensor}-${r.timestamp}`}>
                      <th scope="row">{r.sensor}</th>
                      <td>{formatTimestamp(r.timestamp)}</td>
                      <td>{(r.bytes / 1e6).toFixed(1)} MB</td>
                      <td>
                        <BrutalBadge tone={r.state === "cached" ? "success" : "critical"}>
                          {r.state}
                        </BrutalBadge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>
          </>
        )}
      </BrutalPanel>
    </div>
  );
}
