import type { Validation } from "../api/types";
import { fmt, METRICS, outcome, type MetricKey } from "../domain/metrics";
import { Glyph } from "../ui/icons";

const KEYS: MetricKey[] = ["mae", "rmse", "mse", "psnr", "ssim", "fsim"];

/**
 * Every metric the run's validation results carry for one frame, model beside baseline. Nothing is computed here: a
 * metric the run does not report is a dash.
 */
export function FrameScores({ validation, index, when, demo }: { validation: Validation | null; index: number; when: string; demo: boolean }) {
  const f = validation?.frames.find((x) => x.index === index);
  if (!f) {
    return (
      <section className="sec" data-testid="frame-scores">
        <div className="eyebrow"><span>Evaluation results</span></div>
        <p className="note">{validation ? "The run's validation results have no entry for this frame." : "The run's validation results are not available."}</p>
      </section>
    );
  }
  let missing = false;
  return (
    <section className="sec" data-testid="frame-scores">
      <div className="eyebrow"><span>Evaluation results</span><span>this frame only</span></div>
      <table className="scores">
        <caption className="sr">Frame {index + 1} at {when}: model and baseline against the held-out observation</caption>
        <thead>
          <tr>
            <th scope="col"><span className="sr">Metric</span></th>
            <th scope="col"><Glyph role="model" />Model</th>
            <th scope="col"><Glyph role="baseline" />Baseline</th>
          </tr>
        </thead>
        <tbody>
          {KEYS.map((k) => {
            const m = f.model[k], b = f.farneback[k];
            const won = outcome(m, b, METRICS[k].better);
            if (m == null || b == null) missing = true;
            const cell = (v: number | null | undefined, best: boolean) => (
              <td data-best={best || undefined}>{fmt(v, k, false)}{best && <span className="sr"> (better)</span>}</td>
            );
            return (
              <tr key={k} data-metric={k}>
                <th scope="row" title={METRICS[k].definition}>{METRICS[k].label}<small>{METRICS[k].unit} {METRICS[k].better === "lower" ? "↓" : "↑"}</small></th>
                {cell(m, won === "model")}
                {cell(b, won === "baseline")}
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="note">
        Frame {index + 1}, {when}, scored against the real observation withheld at that time. <b>Bold</b> is the better value; ↓ lower is better, ↑ higher.
        {missing && " A dash means the run does not report it."}
        {demo ? " Demo values from a generated scene: they say nothing about SatTSR." : " Read from the run's validation results."}
      </p>
    </section>
  );
}
