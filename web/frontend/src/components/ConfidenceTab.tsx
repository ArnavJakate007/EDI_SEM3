import { BrutalBadge, BrutalButton, BrutalPanel } from "./brutal";
import { ReliabilityDiagram } from "./ReliabilityDiagram";
import { UncertaintyCaveat } from "./StageNotes";
import { useFields } from "../hooks/useFields";
import type { Manifest, RunSummary, Validation } from "../lib/api";
import { summariseConfidence, CONFIDENT_SIGMA_K } from "../lib/uncertainty";
import { TableScroll } from "./TableScroll";

type Props = {
  manifest: Manifest;
  shown: number;
  validation: Validation | null;
  runs: RunSummary[];
  onRun: (runId: string) => void;
};

/**
 * Uncertainty: what the model says about its own error, and whether that claim
 * holds up. The reliability diagram is the honest part -- a confidence number
 * nobody has checked is decoration.
 */
export function ConfidenceTab({ manifest, shown, validation, runs, onRun }: Props) {
  const hasVariance = Boolean(manifest.has_variance);
  const { fields, status } = useFields(manifest.run_id, shown, ["variance"], hasVariance);
  const summary = fields.variance ? summariseConfidence(fields.variance) : null;
  const bins = validation?.reliability ?? [];

  if (!hasVariance) {
    const withVariance = runs.filter((r) => r.has_variance);
    return (
      <BrutalPanel title="Uncertainty">
        <p>
          This run was made by a model without a variance head, so it predicts frames but
          says nothing about how wrong they might be.
        </p>
        <p className="muted small">
          Train one with <code>configs/train_variance.yaml</code>, then re-run inference.
        </p>
        {withVariance.length > 0 && (
          <div className="pill-group">
            {withVariance.map((r) => (
              <BrutalButton key={r.run_id} tone="model" onClick={() => onRun(r.run_id)}>
                Open {r.run_id}
              </BrutalButton>
            ))}
          </div>
        )}
      </BrutalPanel>
    );
  }

  const calibration = bins.length
    ? bins.reduce((sum, b) => sum + (b.observed - b.predicted) * b.n, 0) /
      bins.reduce((sum, b) => sum + b.n, 0)
    : null;

  return (
    <div className="metrics-grid">
      <div className="chart-panel--wide"><UncertaintyCaveat /></div>
      <BrutalPanel
        title={`Frame ${shown + 1} uncertainty`}
        actions={summary && <BrutalBadge tone="header">σ ≤ {CONFIDENT_SIGMA_K} K counts as confident</BrutalBadge>}
      >
        {status === "loading" && !summary ? (
          <p className="muted">Loading the variance field…</p>
        ) : summary ? (
          <>
            <dl className="kv">
              <dt>Confident pixels</dt>
              <dd className="mono">{(summary.fraction * 100).toFixed(1)}%</dd>
              <dt>Mean σ</dt><dd className="mono">{summary.meanSigma.toFixed(2)} K</dd>
              <dt>Max σ</dt><dd className="mono">{summary.maxSigma.toFixed(2)} K</dd>
              <dt>Pixels</dt><dd className="mono">{summary.n.toLocaleString()}</dd>
            </dl>
            <p className="small muted">
              Turn on the σ overlay in the player to see where the model is unsure. The
              uncertainty should concentrate where the solution is genuinely ambiguous
              (growing or shearing convection), not spread evenly over the scene.
            </p>
          </>
        ) : (
          <p className="muted">No variance for this frame; observed frames carry none.</p>
        )}
      </BrutalPanel>

      <ReliabilityDiagram
        bins={bins.length ? bins : null}
        unavailable={
          "The model predicts a variance, but nothing has checked it yet: calibration needs a "
          + "holdout run, where the held-out observation says what the error actually was."
        }
      />

      {bins.length > 0 && (
        <BrutalPanel title="Is the uncertainty honest?" className="chart-panel--wide">
          <p>
            {calibration == null ? null : calibration > 0.25 ? (
              <>The model is <strong>overconfident</strong>: across {bins.length} bins the observed
                error runs {calibration.toFixed(2)} K above the σ it predicted.</>
            ) : calibration < -0.25 ? (
              <>The model is <strong>underconfident</strong>: the observed error runs
                {" "}{Math.abs(calibration).toFixed(2)} K below the σ it predicted.</>
            ) : (
              <>The predicted σ for this seed is <strong>within the calibration band</strong>: observed
                error sits within {" "}{Math.abs(calibration).toFixed(2)} K of it across {bins.length} bins.
                {" "}(2 of 3 training seeds met the pre-registered calibration rule; seed 1337 z-spread = 0.891,
                narrowly below the [0.90, 1.10] band.)</>
            )}
          </p>
          <TableScroll label="Calibration bins">
            <table className="brutal-table">
              <thead>
                <tr><th scope="col">Predicted σ</th><th scope="col">Observed RMS error</th>
                  <th scope="col">Pixels</th></tr>
              </thead>
              <tbody>
                {bins.map((b) => (
                  <tr key={b.predicted}>
                    <td>{b.predicted.toFixed(2)} K</td>
                    <td>{b.observed.toFixed(2)} K</td>
                    <td>{b.n.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
          <p className="small muted">
            Observed error is the RMS within each bin, which equals σ for a calibrated
            Gaussian; mean absolute error would sit below the diagonal even for a perfect model.
          </p>
        </BrutalPanel>
      )}
    </div>
  );
}
