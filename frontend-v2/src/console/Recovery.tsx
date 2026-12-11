import type { RunSummary } from "../api/types";
import { REQUEST_TIMEOUT_MS } from "../api/timeout";
import { ProductNav } from "../shell/ProductNav";
import { useBackendHealth } from "../shell/useBackendHealth";

export type Failure = {
  /** Which load failed: the run list, one run, or the list came back empty. */
  what: "runs" | "run" | "empty";
  live: boolean;
  /** True when the backend did not answer a health check either: it is unreachable, not just unable to serve this. */
  connection: boolean;
  /** True when the request got no answer in time while the backend itself was still answering. */
  timeout: boolean;
  detail: string;
};

type Props = {
  failure: Failure;
  runs: RunSummary[];
  runId: string | null;
  onRetry: () => void;
  onPickRun: (id: string) => void;
};

function explain(f: Failure, runId: string | null): { title: string; body: string } {
  if (!f.connection && f.timeout) return {
    title: f.what === "run" ? `Run ${runId ?? ""} did not load in time` : "The list of runs did not load in time",
    body: `The backend is answering its health check, but this request got no answer within ${REQUEST_TIMEOUT_MS / 1000} s. That is one slow request, not an outage. Retry to ask again.`,
  };
  if (f.connection) return {
    title: "The backend is not responding",
    body: "The Console could not reach the SatTSR backend. Check that it is running and reachable, then retry. No run data is shown in the meantime.",
  };
  if (f.what === "run") return {
    title: `Run ${runId ?? ""} could not be loaded`,
    body: f.live
      ? "The backend answered, but not with this run. Retrying may help. If it keeps failing, the run's files may be incomplete: try another run."
      : "The demo run could not be generated in this browser. Retry, or reload the page.",
  };
  if (f.what === "empty") return { title: "There are no runs to display", body: "The data source answered with an empty run list." };
  return {
    title: "The list of runs could not be loaded",
    body: f.live ? "The backend answered the health check, but the run list request failed. Retrying may help." : "The demo runs could not be listed. Retry, or reload the page.",
  };
}

/** What the Console shows instead of a run it could not load: what failed, and every way forward from here. */
export function Recovery({ failure, runs, runId, onRetry, onPickRun }: Props) {
  const { title, body } = explain(failure, runId);
  const { down } = useBackendHealth(failure.live);
  const back = failure.connection && !down;
  // A full load, so the data source is chosen again from scratch.
  const openDemo = () => window.location.assign(`${window.location.pathname}?source=demo`);
  return (
    <div className="recover" data-testid="recovery" data-connection={failure.connection}>
      <header className="top">
        <ProductNav view="console" />
        <span className="grow" />
        {down && <span className="banner" data-kind="down" data-testid="banner" role="status"><span className="long">Backend not responding</span></span>}
      </header>
      <main>
        <div className="recover-card" role="alert">
          <h1>{title}</h1>
          <p>{body}</p>
          {back && <p role="status" data-testid="recovery-back"><b>The backend is answering again.</b> Retry to load.</p>}
          <p className="recover-detail" data-testid="recovery-detail">{failure.detail}</p>
          <div className="recover-actions">
            <button className="btn-block primary" onClick={onRetry} data-testid="recovery-retry">Retry</button>
            {failure.live && <button className="btn-block" onClick={openDemo} data-testid="recovery-demo">Open the labelled demo</button>}
          </div>
          {failure.what === "run" && runs.length > 1 && (
            <label className="recover-pick">
              <span>Or open another run</span>
              <select value="" onChange={(e) => onPickRun(e.target.value)} data-testid="recovery-runs">
                <option value="" disabled>Choose a run</option>
                {runs.filter((r) => r.run_id !== runId).map((r) => <option key={r.run_id} value={r.run_id}>{r.run_id}</option>)}
              </select>
            </label>
          )}
        </div>
      </main>
    </div>
  );
}
