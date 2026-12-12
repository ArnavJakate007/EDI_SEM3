import { BrutalBadge, BrutalButton, BrutalCard } from "./brutal";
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

export function Sidebar({ runs, runId, onRun, sensorFilter, onSensorFilter, manifest, headToHead, validation }: Props) {
  // With no evaluation report, a holdout run can still state its own verdict:
  // the mean per-frame PSNR margin against Farneback over its truth frames.
  const holdoutMargin = (() => {
    const pairs = (validation?.frames ?? [])
      .filter((f) => f.model.psnr != null && f.farneback.psnr != null);
    if (!pairs.length) return null;
    return pairs.reduce((sum, f) => sum + (f.model.psnr! - f.farneback.psnr!), 0) / pairs.length;
  })();
  const sensors = [...new Set(runs.map((r) => r.sensor))].sort();
  const visible = sensorFilter ? runs.filter((r) => r.sensor === sensorFilter) : runs;

  return (
    <div className="sidebar">
      <BrutalCard title="Runs">
        {runs.length === 0 ? (
          <p className="muted">No runs yet. Run <code>sattsr infer</code> first.</p>
        ) : (
          <ul className="run-list">
            {visible.map((r) => (
              <li key={r.run_id}>
                <BrutalButton
                  className="run-list__item"
                  pressed={r.run_id === runId}
                  onClick={() => onRun(r.run_id)}
                >
                  <span className="run-list__id">{r.run_id}</span>
                  <span className="run-list__meta mono">
                    {sensorName(r.sensor)}, {r.n_original + r.n_synthetic} fr
                    {r.event ? `, Cyclone ${r.event.name}` : ""}
                  </span>
                </BrutalButton>
              </li>
            ))}
            {visible.length === 0 && <li className="muted">No runs for this sensor.</li>}
          </ul>
        )}
      </BrutalCard>

      <BrutalCard title="Filters">
        <p className="label">Sensor</p>
        <div className="pill-group" role="group" aria-label="Filter runs by sensor">
          <BrutalButton size="sm" pressed={sensorFilter === null} onClick={() => onSensorFilter(null)}>
            All
          </BrutalButton>
          {sensors.map((s) => (
            <BrutalButton key={s} size="sm" pressed={sensorFilter === s} onClick={() => onSensorFilter(s)}>
              {sensorName(s)}
            </BrutalButton>
          ))}
        </div>
      </BrutalCard>

      <BrutalCard title="Quick stats" aria-live="polite">
        {manifest ? (
          <dl className="kv">
            <dt>Cadence</dt>
            <dd className="mono">
              {manifest.input_cadence_minutes} → {manifest.output_cadence_minutes} min
            </dd>
            <dt>Factor</dt>
            <dd className="mono">{manifest.factor}x</dd>
            <dt>Observed</dt>
            <dd className="mono">{manifest.n_original}</dd>
            <dt>Synthetic</dt>
            <dd className="mono">{manifest.n_synthetic}</dd>
            <dt>vs Farnebäck</dt>
            <dd>
              {headToHead && headToHead.pooled_margin_vs_farneback !== null ? (
                <BrutalBadge tone={headToHead.pooled_beats_farneback ? "model-adv" : "baseline-adv"}>
                  {headToHead.pooled_margin_vs_farneback >= 0 ? "+" : ""}
                  {headToHead.pooled_margin_vs_farneback.toFixed(2)} {headToHead.metric.toUpperCase()}
                </BrutalBadge>
              ) : holdoutMargin !== null ? (
                <BrutalBadge tone={holdoutMargin >= 0 ? "model-adv" : "baseline-adv"}
                  title={`Mean per-frame PSNR margin over ${validation!.frames.length} held-out frames`}>
                  {holdoutMargin >= 0 ? "+" : ""}{holdoutMargin.toFixed(2)} PSNR
                </BrutalBadge>
              ) : (
                <span className="muted small">no verdict in report</span>
              )}
            </dd>
          </dl>
        ) : (
          <p className="muted">Select a run.</p>
        )}
      </BrutalCard>
    </div>
  );
}
