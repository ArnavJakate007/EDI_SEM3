import { useState } from "react";
import { BrutalBadge } from "./brutal";
import { Overlay } from "./Overlay";
import { UncertaintyCaveat } from "./StageNotes";
import type { Field } from "../lib/fields";
import {
  CONFIDENT_SIGMA_K, sigmaHistogram, summariseConfidence, type ConfidenceLevel,
} from "../lib/uncertainty";

const TONE: Record<ConfidenceLevel, "success" | "warning" | "critical"> = {
  good: "success", fair: "warning", poor: "critical",
};

type Props = { variance: Field | null; className?: string; loading?: boolean };

/**
 * Frame confidence: the share of pixels whose predicted sigma is under the
 * threshold. Clicking opens the distribution behind the single number, because
 * one percentage hides whether the uncertainty is spread or concentrated.
 */
export function ConfidenceBadge({ variance, className, loading }: Props) {
  const [open, setOpen] = useState(false);
  const summary = variance ? summariseConfidence(variance) : null;

  if (!summary) {
    return (
      <BrutalBadge className={className}>
        {loading ? "Conf…" : "No σ²"}
      </BrutalBadge>
    );
  }

  const percent = Math.round(summary.fraction * 100);
  const bins = open ? sigmaHistogram(variance!) : [];
  const peak = bins.reduce((m, b) => Math.max(m, b.count), 1);

  return (
    <>
      <BrutalBadge
        className={className}
        tone={TONE[summary.level]}
        onClick={() => setOpen(true)}
        title={`${percent}% of pixels have a predicted sigma under ${CONFIDENT_SIGMA_K} K`}
        aria-label={`Confidence ${percent} percent. Open the uncertainty distribution.`}
      >
        {percent}% conf
      </BrutalBadge>

      {open && (
        <Overlay open onClose={() => setOpen(false)} title="Predicted uncertainty" variant="dialog">
          <dl className="kv">
            <dt>Confident pixels</dt>
            <dd className="mono">{percent}% (σ ≤ {CONFIDENT_SIGMA_K} K)</dd>
            <dt>Mean σ</dt><dd className="mono">{summary.meanSigma.toFixed(2)} K</dd>
            <dt>Max σ</dt><dd className="mono">{summary.maxSigma.toFixed(2)} K</dd>
            <dt>Pixels</dt><dd className="mono">{summary.n.toLocaleString()}</dd>
          </dl>
          <UncertaintyCaveat />
          <figure className="histogram">
            <figcaption className="brutal-card__title">Distribution of predicted σ</figcaption>
            <div className="histogram__bars">
              {bins.map((b) => (
                <div
                  key={b.from}
                  className="histogram__bar"
                  style={{ height: `${Math.max(2, (b.count / peak) * 100)}%` }}
                  title={`${b.from.toFixed(2)}–${b.to.toFixed(2)} K: ${b.count.toLocaleString()} px`}
                />
              ))}
            </div>
            <div className="histogram__axis mono">
              <span>0 K</span>
              <span>{(bins[bins.length - 1]?.to ?? 0).toFixed(1)} K</span>
            </div>
          </figure>
          <table className="sr-only">
            <caption>Predicted sigma distribution</caption>
            <thead><tr><th scope="col">From (K)</th><th scope="col">To (K)</th><th scope="col">Pixels</th></tr></thead>
            <tbody>
              {bins.map((b) => (
                <tr key={b.from}>
                  <td>{b.from.toFixed(2)}</td><td>{b.to.toFixed(2)}</td><td>{b.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Overlay>
      )}
    </>
  );
}
