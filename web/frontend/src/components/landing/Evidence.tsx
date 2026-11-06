import { motion } from "framer-motion";
import { usePrefersReducedMotion } from "../../hooks/useMediaQuery";
import {
  EFFICIENCY_RESULT, EVIDENCE_INTRO, H1PRIME_NOTE, H1PRIME_RESULTS, UNCERTAINTY_RESULT,
  WIND_VALIDATION_NOTE, WIND_VALIDATION_STEPS,
} from "./content";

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

      <motion.div className="evidence__chapter" {...reveal}>
        <h3>A. Reconstruction performance</h3>
        <div className="evidence__h1prime">
          {H1PRIME_RESULTS.map((r) => (
            <div key={r.seed} className="evidence__stat">
              <span className="evidence__stat-value">{r.value}</span>
              <span className="evidence__stat-label">{r.seed}</span>
            </div>
          ))}
        </div>
        <p className="muted small">{H1PRIME_NOTE}</p>
      </motion.div>

      <motion.div className="evidence__chapter" {...reveal}>
        <h3>B. Model efficiency</h3>
        <div className="evidence__stat evidence__stat--lead">
          <span className="evidence__stat-value">{EFFICIENCY_RESULT.headline}</span>
          <span className="evidence__stat-label">{EFFICIENCY_RESULT.sub}</span>
        </div>
        <p className="muted small">{EFFICIENCY_RESULT.ablation}</p>
      </motion.div>

      <motion.div className="evidence__chapter" {...reveal}>
        <h3>C. Uncertainty estimation</h3>
        <div className="evidence__h1prime">
          <div className="evidence__stat">
            <span className="evidence__stat-value">{UNCERTAINTY_RESULT.calibrationError}</span>
            <span className="evidence__stat-label">Calibration error</span>
          </div>
          <div className="evidence__stat">
            <span className="evidence__stat-value">{UNCERTAINTY_RESULT.zSpread}</span>
            <span className="evidence__stat-label">z-spread</span>
          </div>
        </div>
        <p className="muted small">{UNCERTAINTY_RESULT.pixelCount} held out. {UNCERTAINTY_RESULT.note}</p>
      </motion.div>

      <motion.div className="evidence__chapter" {...reveal}>
        <h3>D. Independent validation</h3>
        <ol className="evidence__wind-steps">
          {WIND_VALIDATION_STEPS.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        <p className="muted small">{WIND_VALIDATION_NOTE}</p>
      </motion.div>
    </section>
  );
}
