import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Badge, Metric, SegmentedControl } from "./ui";
import { sensorName } from "./Inspector";
import type { HeadToHead, Manifest, RunSummary, Validation } from "../lib/api";

type Props = {
  runs: RunSummary[];
  runId: string | null;
  onRun: (runId: string) => void;
  sensorFilter: string | null;
  onSensorFilter: (sensor: string | null) => void;
  manifest: Manifest | null;
  headToHead: HeadToHead | null;
  validation: Validation | null;
};

/** Run explorer: search, the runs themselves, a sensor filter and quick figures. */
export function Sidebar({
  runs, runId, onRun, sensorFilter, onSensorFilter, manifest, headToHead, validation,
}: Props) {
  const [query, setQuery] = useState("");
  const sensors = useMemo(() => [...new Set(runs.map((r) => r.sensor))].sort(), [runs]);

  const visible = runs.filter((r) => {
    if (sensorFilter && r.sensor !== sensorFilter) return false;
    const needle = query.trim().toLowerCase();
    return !needle
      || r.run_id.toLowerCase().includes(needle)
      || r.sensor.toLowerCase().includes(needle);
  });

  // With no evaluation report, a holdout run can still state its own verdict:
  // the mean per-frame PSNR margin against Farneback over its truth frames.
  const holdoutMargin = (() => {
    const pairs = (validation?.frames ?? [])
      .filter((f) => f.model.psnr != null && f.farneback.psnr != null);
    if (!pairs.length) return null;
    return pairs.reduce((sum, f) => sum + (f.model.psnr! - f.farneback.psnr!), 0) / pairs.length;
  })();

  return (
    <div className="sidebar">
      <section className="sidebar__section" aria-label="Runs">
        <p className="label">Run explorer</p>
        <label className="search-wrap">
          <span className="sr-only">Search runs</span>
          <Search size={14} aria-hidden="true" />
          <input
            id="run-search"
            className="input input--search"
            type="search"
            placeholder="Search runs…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.stopPropagation()}
          />
        </label>

        {runs.length === 0 ? (
          <p className="muted small">No runs yet. Run <code>sattsr infer</code> first.</p>
        ) : (
          <ul className="run-list">
            {visible.map((r) => (
              <li key={r.run_id}>
                <button
                  type="button"
                  className="run-list__item focusable"
                  aria-pressed={r.run_id === runId}
                  onClick={() => onRun(r.run_id)}
                >
                  <span className="run-list__id">{r.run_id}</span>
                  <span className="run-list__meta">
                    {sensorName(r.sensor)} · {r.n_original + r.n_synthetic} frames
                  </span>
                </button>
              </li>
            ))}
            {visible.length === 0 && <li className="muted small">No runs match.</li>}
          </ul>
        )}
      </section>

      {sensors.length > 1 && (
        <section className="sidebar__section" aria-label="Filters">
          <p className="label">Sensor</p>
          <SegmentedControl
            label="Filter runs by sensor"
            value={sensorFilter ?? "all"}
            onChange={(value) => onSensorFilter(value === "all" ? null : value)}
            options={[
              { value: "all", label: "All" },
              ...sensors.map((s) => ({ value: s, label: sensorName(s) })),
            ]}
          />
        </section>
      )}

      <section className="sidebar__section" aria-label="Quick stats">
        <p className="label">Quick stats</p>
        {manifest ? (
          <>
            <div className="stat-grid">
              <Metric
                label="Cadence"
                value={`${manifest.input_cadence_minutes}→${manifest.output_cadence_minutes}`}
                detail="minutes"
              />
              <Metric label="Factor" value={`${manifest.factor}×`} />
              <Metric label="Observed" value={manifest.n_original} />
              <Metric label="Synthetic" value={manifest.n_synthetic} accent />
            </div>
            <div className="pill-group">
              {headToHead && headToHead.pooled_margin_vs_farneback !== null ? (
                <Badge tone={headToHead.pooled_beats_farneback ? "success" : "warning"}>
                  {headToHead.pooled_margin_vs_farneback >= 0 ? "+" : ""}
                  {headToHead.pooled_margin_vs_farneback.toFixed(2)}{" "}
                  {headToHead.metric.toUpperCase()} vs Farnebäck
                </Badge>
              ) : holdoutMargin !== null ? (
                <Badge
                  tone={holdoutMargin >= 0 ? "success" : "warning"}
                  title={`Mean per-frame PSNR margin over ${validation!.frames.length} held-out frames`}
                >
                  {holdoutMargin >= 0 ? "+" : ""}{holdoutMargin.toFixed(2)} PSNR vs Farnebäck
                </Badge>
              ) : (
                <span className="muted small">No verdict in this run</span>
              )}
            </div>
          </>
        ) : (
          <p className="muted small">Select a run.</p>
        )}
      </section>
    </div>
  );
}
