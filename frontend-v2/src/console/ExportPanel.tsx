import { useState } from "react";
import { apiUrl } from "../api/base";
import type { RunSource } from "../api/source";
import { REQUEST_TIMEOUT_MS } from "../api/timeout";
import { Icon } from "../ui/icons";
import { exportPng, type ExportScale } from "./exportPng";
import { stripParts, type StripInfo } from "./exportStrip";

/** Saves what is on the stage. Offered only once the stage shows the selected frame in this view. */
export function SaveView({ info, scale, fresh }: { info: StripInfo; scale: ExportScale; fresh: boolean }) {
  return (
    <button className="btn-block" data-testid="export-png" disabled={!fresh} onClick={() => exportPng(info, scale)}>
      {Icon.export}Save {info.view === "frame" ? "frame" : "this view"} as PNG
    </button>
  );
}

// `blocked`: the backend's animation frames carry no label, so a file holding synthetic frames could not say which they
// are. Unblock once the backend burns provenance into every frame (docs/INTEGRATION.md).
const ANIMATIONS = [
  { kind: "original", label: "Observed frames only", file: "observed-only", blocked: false },
  { kind: "interpolated", label: "All frames, incl. synthetic", file: "all-frames-includes-synthetic", blocked: true },
] as const;

/** The backend builds these on request, so a missing one is only known by asking. The file name states what is in it. */
function Animations({ runId }: { runId: string }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const save = async (a: (typeof ANIMATIONS)[number]) => {
    setBusy(a.kind); setFailed(null);
    try {
      const r = await fetch(apiUrl(`/api/runs/${encodeURIComponent(runId)}/animations/${a.kind}.webp`), { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
      if (!r.ok) throw new Error(r.status === 404 ? "the backend has no rendered frames for this run." : `the backend answered HTTP ${r.status}.`);
      const link = document.createElement("a");
      link.href = URL.createObjectURL(await r.blob()); link.download = `sattsr_${runId}_${a.file}.webp`;
      link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 4000);
    } catch (e) {
      setFailed(`${a.label}: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setBusy(null);
    }
  };
  return (
    <section className="sec" data-testid="export-animation">
      <div className="eyebrow"><span>Animation</span><span>WebP, whole run</span></div>
      {ANIMATIONS.map((a) => (
        <button key={a.kind} className="btn-block" data-testid={`export-${a.kind}`} disabled={a.blocked || busy !== null} onClick={() => save(a)}
          aria-describedby={a.blocked ? "animation-blocked" : undefined}>
          {busy === a.kind ? "Preparing…" : a.blocked ? `${a.label} · unavailable` : a.label}
        </button>
      ))}
      {failed && <p className="note fail" role="alert" data-testid="animation-error">{failed}</p>}
      <p className="note warn" id="animation-blocked" data-testid="animation-blocked">The all-frames animation is off until the backend labels each frame: synthetic frames would not be marked inside the file.</p>
      <p className="note">The observed-only animation has no provenance strip; its file name says what it contains.</p>
    </section>
  );
}

type Props = { source: RunSource; runId: string; index: number; info: StripInfo; scale: ExportScale; fresh: boolean; hasReport: boolean; hasValidation: boolean };

/** Everything that can really be taken away from this frame and run. Nothing is offered that does not exist. */
export function ExportPanel(p: Props) {
  const [product, ...reports] = p.source.downloads(p.runId, { report: p.hasReport, validation: p.hasValidation });
  const live = p.source.kind === "live";
  return (
    <>
      <section className="sec" data-testid="export-panel">
        <div className="eyebrow"><span>Picture</span><span>PNG, this frame</span></div>
        <SaveView info={p.info} scale={p.scale} fresh={p.fresh} />
        {!p.fresh && <p className="note warn" data-testid="export-wait">Saving is available once this frame is on screen.</p>}
        <p>Burned into the image, above its colour scale:</p>
        <ul className="strip-preview" data-testid="strip-preview">{stripParts(p.info).map((s) => <li key={s}>{s}</li>)}</ul>
        <p className="note">Compare, Error and Uncertainty views are saved from their own panels.</p>
      </section>

      <section className="sec">
        <div className="eyebrow"><span>Data</span><span>NetCDF</span></div>
        {live ? (
          <a className="btn-block" href={apiUrl(`/api/runs/${encodeURIComponent(p.runId)}/frames/${p.index}/download.nc`)} download>Download frame NetCDF</a>
        ) : (
          <span className="btn-block" aria-disabled="true" role="link" title="Needs a live backend">NetCDF · needs live backend</span>
        )}
        {product && <a className="btn-block" href={product.href} download title={product.detail}>{product.label}</a>}
      </section>

      {live && <Animations runId={p.runId} />}

      <section className="sec" data-testid="export-reports">
        <div className="eyebrow"><span>Evaluation</span><span>JSON, whole run</span></div>
        {reports.map((d) => <a key={d.href} className="btn-block" href={d.href} download title={d.detail}>{d.label}</a>)}
        {reports.length === 0 && (
          <p className="note">{live ? "This run has no evaluation report or holdout validation to download." : "The demo has no backend files: no report, validation file or animation. Research can save a labelled evidence summary."}</p>
        )}
        {live && <p className="note">Batch export of a frame range is in Research → Reports.</p>}
      </section>
    </>
  );
}
