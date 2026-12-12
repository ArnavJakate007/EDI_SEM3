import type { HeadToHead, Manifest, Validation } from "../lib/api";
import { frameMargins, pooledMargin, type MarginRow } from "../lib/margins";
import { sensorName } from "./Inspector";

type Props = {
  manifest: Manifest | null;
  headToHead: HeadToHead | null;
  validation: Validation | null;
  validationLoaded: boolean;
  /** Said in place of the run name while it loads, e.g. "Loading runs…". */
  status?: string;
};

/** Signed to two places with a true minus, so a loss never reads as a dash. */
function signed(n: number): string {
  return `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(2)}`;
}

/** One bar per scored frame in run order: above the line the model won, below
 * it Farnebäck did. Direction carries the result, colour only repeats it. */
function MarginStrip({ rows }: { rows: MarginRow[] }) {
  const W = 160;
  const H = 40;
  const mid = H / 2;
  const max = Math.max(...rows.map((r) => Math.abs(r.margin)), 1e-6);
  const step = W / rows.length;
  const bar = Math.max(1, step - Math.min(2, step * 0.3));
  return (
    <svg className="impact__strip" viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden="true" focusable="false">
      <line className="impact__strip-axis" x1="0" x2={W} y1={mid} y2={mid} />
      {rows.map((r, i) => {
        const h = Math.max(1, (Math.abs(r.margin) / max) * (mid - 1));
        return (
          <rect
            key={r.label}
            className={r.margin >= 0 ? "impact__bar--won" : "impact__bar--lost"}
            x={i * step}
            y={r.margin >= 0 ? mid - h : mid}
            width={bar}
            height={h}
          />
        );
      })}
    </svg>
  );
}

/**
 * The run's results, read off data the screen already loads (the manifest, the
 * report's head-to-head and the holdout validation), set above the player so
 * the answer leads and the frames are the evidence beneath it.
 */
export function ImpactLedger({ manifest, headToHead, validation, validationLoaded, status = "Loading run…" }: Props) {
  if (!manifest) {
    // The loaded ledger's own shape, so the player below never moves when it fills.
    return (
      <section className="impact impact--loading" aria-label="Run results" aria-busy="true">
        <div className="impact__title">
          <span className="skeleton skeleton--title" />
          <p className="impact__sensor">{status}</p>
        </div>
        <div className="impact__figures">
          {[0, 1, 2, 3].map((i) => (
            <div className="impact__figure" key={i}>
              <span className="skeleton skeleton--figure" />
              <span className="skeleton skeleton--label" />
              <span className="skeleton skeleton--note" />
            </div>
          ))}
        </div>
      </section>
    );
  }

  const rows = frameMargins(validation?.frames ?? [], "psnr");
  const holdout = pooledMargin(rows);
  const won = rows.filter((r) => r.margin > 0).length;
  const pooled = headToHead?.pooled_margin_vs_farneback ?? null;
  const verdict =
    pooled !== null && headToHead
      ? { value: pooled, unit: headToHead.metric.toUpperCase(), note: "Pooled over the evaluation report" }
      : holdout !== null
        ? { value: holdout, unit: "PSNR", note: `Mean per-frame margin over ${rows.length} held-out frames` }
        : null;
  const pending = !validationLoaded && pooled === null;

  return (
    <section className="impact" aria-label="Run results" aria-live="polite">
      <div className="impact__title">
        <h2 className="impact__run">{manifest.run_id}</h2>
        <p className="impact__sensor">{sensorName(manifest.sensor)}</p>
      </div>

      <dl className="impact__figures">
        <div className="impact__figure">
          <dt>Cadence</dt>
          <dd className="impact__value">
            {manifest.input_cadence_minutes} → {manifest.output_cadence_minutes}{" "}
            <span className="impact__unit">min</span>
          </dd>
          <dd className="impact__note">Factor {manifest.factor}×</dd>
        </div>

        <div className="impact__figure">
          <dt>Synthetic frames</dt>
          <dd className="impact__value">
            {manifest.n_synthetic}{" "}
            <span className="impact__unit">of {manifest.n_original + manifest.n_synthetic}</span>
          </dd>
          <dd className="impact__note">{manifest.n_original} observed</dd>
        </div>

        <div className="impact__figure">
          <dt>vs Farnebäck</dt>
          {pending ? (
            <dd><span className="skeleton skeleton--figure" /></dd>
          ) : verdict ? (
            <>
              <dd className={`impact__value ${verdict.value >= 0 ? "impact__value--won" : "impact__value--lost"}`}>
                {signed(verdict.value)}{" "}
                <span className="impact__unit">{verdict.unit}</span>
              </dd>
              <dd className="impact__note">{verdict.note}</dd>
            </>
          ) : (
            <dd className="impact__none">No verdict in report</dd>
          )}
        </div>

        <div className="impact__figure">
          <dt>Held-out frames the model wins</dt>
          {!validationLoaded ? (
            <dd><span className="skeleton skeleton--figure" /></dd>
          ) : rows.length ? (
            <>
              <dd className="impact__value">
                {won}{" "}
                <span className="impact__unit">of {rows.length}</span>
              </dd>
              <dd className="impact__note"><MarginStrip rows={rows} /></dd>
            </>
          ) : (
            <dd className="impact__none">Not a holdout run: no ground truth to compare with</dd>
          )}
        </div>
      </dl>
    </section>
  );
}
