import { motion } from "framer-motion";
import frameA from "../../assets/landing/frame-a.jpg";
import { usePrefersReducedMotion } from "../../hooks/useMediaQuery";
import {
  EFFICIENCY_RESULT, EVIDENCE_INTRO, H1PRIME_NOTE, H1PRIME_RESULTS, UNCERTAINTY_RESULT,
  WIND_VALIDATION_NOTE, WIND_VALIDATION_STEPS,
} from "./content";
import { UncertaintyHeatmap } from "./UncertaintyHeatmap";

// Real figures only. Module C's heatmap fetches the model's actual predicted
// sigma field live from the same API the dashboard uses (runs/goes19-variance,
// made with the variance checkpoint) -- see UncertaintyHeatmap. Every other
// number below reads straight out of content.ts; none of it is invented.

function H1PrimeChart() {
  const max = 0.1; // headroom above the largest real value, +0.079 K
  const w = 300;
  const h = 150;
  const baseY = 112;
  const chartH = 86;
  const barW = 52;
  const gap = 30;
  const startX = 36;
  return (
    <svg
      className="evidence__chart"
      viewBox={`0 0 ${w} ${h}`}
      role="img"
      aria-label={`Bar chart: MAE improvement over Farnebäck by seed -- ${H1PRIME_RESULTS.map((r) => `${r.seed} ${r.value}`).join(", ")}`}
    >
      <line x1={16} y1={baseY} x2={w - 16} y2={baseY} className="evidence__chart-axis" />
      {H1PRIME_RESULTS.map((r, i) => {
        const value = Number.parseFloat(r.value);
        const barH = (value / max) * chartH;
        const x = startX + i * (barW + gap);
        return (
          <g key={r.seed}>
            <rect x={x} y={baseY - barH} width={barW} height={barH} className="evidence__chart-bar" />
            <text x={x + barW / 2} y={baseY - barH - 10} textAnchor="middle" className="evidence__chart-value">
              {r.value}
            </text>
            <text x={x + barW / 2} y={baseY + 20} textAnchor="middle" className="evidence__chart-label">
              {r.seed.replace("Seed ", "")}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function EfficiencyGauge() {
  const deltaPct = (EFFICIENCY_RESULT.measuredDelta / EFFICIENCY_RESULT.nonInferiorityMargin) * 100;
  return (
    <div
      className="evidence__gauge"
      role="img"
      aria-label={`Width ablation: measured difference ${EFFICIENCY_RESULT.measuredDeltaLabel}, inside the pre-registered ${EFFICIENCY_RESULT.nonInferiorityMarginLabel} non-inferiority margin`}
    >
      <div className="evidence__gauge-track">
        <div className="evidence__gauge-fill" style={{ width: `${deltaPct}%` }} />
      </div>
      <div className="evidence__gauge-labels mono">
        <span>{EFFICIENCY_RESULT.measuredDeltaLabel} measured</span>
        <span>{EFFICIENCY_RESULT.nonInferiorityMarginLabel} margin</span>
      </div>
    </div>
  );
}

function ZSpreadScale() {
  const [lo, hi] = UNCERTAINTY_RESULT.zSpreadDomain;
  const toPct = (v: number) => ((v - lo) / (hi - lo)) * 100;
  return (
    <div
      className="evidence__scale"
      role="img"
      aria-label={`z-spread ${UNCERTAINTY_RESULT.zSpread}, against an ideal of ${UNCERTAINTY_RESULT.zSpreadIdeal.toFixed(1)}`}
    >
      <div className="evidence__scale-track">
        <span className="evidence__scale-mark evidence__scale-mark--ideal" style={{ left: `${toPct(UNCERTAINTY_RESULT.zSpreadIdeal)}%` }} />
        <span className="evidence__scale-mark evidence__scale-mark--measured" style={{ left: `${toPct(UNCERTAINTY_RESULT.zSpreadValue)}%` }} />
      </div>
      <div className="evidence__scale-labels mono small">
        <span>ideal {UNCERTAINTY_RESULT.zSpreadIdeal.toFixed(1)}</span>
        <span>measured {UNCERTAINTY_RESULT.zSpread}</span>
      </div>
    </div>
  );
}

export function Evidence() {
  const reducedMotion = usePrefersReducedMotion();
  const reveal = {
    initial: reducedMotion ? false : { opacity: 0, y: 24 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, amount: 0.3 },
  } as const;

  return (
    <section className="evidence">
      <motion.div {...reveal}>
        <p className="label">{EVIDENCE_INTRO.eyebrow}</p>
        <h2>{EVIDENCE_INTRO.headline}</h2>
        <p className="evidence__intro-body muted">{EVIDENCE_INTRO.body}</p>
      </motion.div>

      <div className="evidence__grid">
        <motion.div className="evidence__module evidence__module--dominant" {...reveal}>
          <img className="evidence__module-bg" src={frameA} alt="" aria-hidden="true" />
          <h3>A. Reconstruction performance</h3>
          <H1PrimeChart />
          <p className="muted small">{H1PRIME_NOTE}</p>
        </motion.div>

        <div className="evidence__grid-pair">
          <motion.div className="evidence__module" {...reveal}>
            <h3>B. Model efficiency</h3>
            <span className="evidence__module-headline">{EFFICIENCY_RESULT.headline}</span>
            <span className="evidence__module-sub muted small">{EFFICIENCY_RESULT.sub}</span>
            <EfficiencyGauge />
            <p className="muted small">{EFFICIENCY_RESULT.ablation}</p>
          </motion.div>

          <motion.div className="evidence__module" {...reveal}>
            <h3>D. Independent validation</h3>
            <ol className="evidence__wind-steps">
              {WIND_VALIDATION_STEPS.map((step, i) => (
                <li key={step}>
                  <span className="evidence__wind-step-chip">{step}</span>
                  {i < WIND_VALIDATION_STEPS.length - 1 && <i className="evidence__wind-step-connector" aria-hidden="true" />}
                </li>
              ))}
            </ol>
            <p className="muted small">{WIND_VALIDATION_NOTE}</p>
          </motion.div>
        </div>

        <motion.div className="evidence__module evidence__module--dominant" {...reveal}>
          <h3>C. Uncertainty estimation</h3>
          <div className="evidence__uncertainty-layout">
            <UncertaintyHeatmap />
            <div>
              <span className="evidence__module-headline">{UNCERTAINTY_RESULT.calibrationError}</span>
              <span className="evidence__module-sub muted small">Calibration error</span>
              <ZSpreadScale />
              <p className="muted small">{UNCERTAINTY_RESULT.pixelCount}. {UNCERTAINTY_RESULT.note}</p>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
