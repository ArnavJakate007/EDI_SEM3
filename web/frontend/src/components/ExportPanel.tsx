import { useEffect, useRef, useState } from "react";
import { BrutalBadge, BrutalButton, BrutalCard, BrutalSelect } from "./brutal";
import { api, type ExportJob, type Manifest } from "../lib/api";

import { Icon } from "./Icon";
type Props = {
  manifest: Manifest;
  shown: number;
  recording: boolean;
  canRecord: boolean;
  onRecord: () => void;
};

const POLL_MS = 1000;

/**
 * Export tools for the frame on screen, the whole run, and a batch range.
 *
 * Formats are royalty-free throughout: NetCDF, PNG, animated WebP, and WebM
 * recorded by the browser itself. MP4/H.264 is deliberately not offered.
 */
export function ExportPanel({ manifest, shown, recording, canRecord, onRecord }: Props) {
  const count = manifest.frames.length;
  const [format, setFormat] = useState<"nc" | "png">("nc");
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(count - 1);
  const [job, setJob] = useState<ExportJob | null>(null);
  const [busy, setBusy] = useState(false);
  const pollRef = useRef<number | null>(null);

  useEffect(() => {
    setStart(0);
    setEnd(manifest.frames.length - 1);
    setJob(null);
  }, [manifest.run_id, manifest.frames.length]);

  // Poll only while a job is actually in flight.
  useEffect(() => {
    if (!job || job.state === "done" || job.state === "failed") return;
    pollRef.current = window.setInterval(async () => {
      const next = await api.exportStatus(job.job_id);
      if (next) setJob(next);
    }, POLL_MS);
    return () => {
      if (pollRef.current) window.clearInterval(pollRef.current);
    };
  }, [job]);

  const submit = async () => {
    setBusy(true);
    const created = await api.startExport(manifest.run_id, { format, start, end });
    setBusy(false);
    setJob(created);
  };

  const progress = job && job.total ? Math.round((job.done / job.total) * 100) : 0;

  return (
    <BrutalCard title="Export" className="export-card">
      <p className="label">This frame</p>
      <div className="pill-group">
        <BrutalButton size="sm" href={api.frameDownloadUrl(manifest.run_id, shown)} download>
          <Icon name="download" />.nc
        </BrutalButton>
        <BrutalButton size="sm" href={api.frameUrl(manifest.run_id, shown)} download>
          <Icon name="download" />.png
        </BrutalButton>
      </div>

      <p className="label">Whole run</p>
      <div className="pill-group">
        <BrutalButton size="sm" href={api.downloadUrl(manifest.run_id)} download><Icon name="download" />.nc</BrutalButton>
        <BrutalButton size="sm" href={api.animationUrl(manifest.run_id, "interpolated", "webp")} download>
          <Icon name="download" />.webp
        </BrutalButton>
        <BrutalButton
          size="sm"
          tone={recording ? "critical" : "default"}
          onClick={onRecord}
          disabled={!canRecord && !recording}
          title="Records the player canvas to WebM while it plays through the run"
        >
          <Icon name={recording ? "stop" : "record"} />{recording ? "Recording…" : "Record .webm"}
        </BrutalButton>
      </div>

      <p className="label">Batch</p>
      <div className="export-range">
        <label>
          <span className="sr-only">First frame</span>
          <input
            id="export-start" className="brutal-input mono" type="number" min={0} max={count - 1}
            value={start} onKeyDown={(e) => e.stopPropagation()}
            onChange={(e) => setStart(Math.min(Number(e.target.value), end))}
          />
        </label>
        <span className="muted">to</span>
        <label>
          <span className="sr-only">Last frame</span>
          <input
            id="export-end" className="brutal-input mono" type="number" min={0} max={count - 1}
            value={end} onKeyDown={(e) => e.stopPropagation()}
            onChange={(e) => setEnd(Math.max(Number(e.target.value), start))}
          />
        </label>
        <BrutalSelect
          id="export-format" value={format} aria-label="Batch format"
          onChange={(e) => setFormat(e.target.value as "nc" | "png")}
        >
          <option value="nc">NetCDF</option>
          <option value="png">PNG</option>
        </BrutalSelect>
        <BrutalButton size="sm" tone="model" onClick={submit} disabled={busy}>
          {busy ? "Starting…" : `Export ${end - start + 1}`}
        </BrutalButton>
      </div>

      {job && (
        <div className="export-job" aria-live="polite">
          <div className="export-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100}
            aria-valuenow={progress} aria-label="Export progress">
            <span className="export-progress__fill" style={{ width: `${progress}%` }} />
          </div>
          <p className="small mono">
            {job.state} · {job.done}/{job.total}
            {job.error && <> · {job.error}</>}
          </p>
          {job.state === "done" && (
            <BrutalButton size="sm" tone="success" href={api.exportDownloadUrl(job.job_id)} download>
              <Icon name="download" />{job.filename}
            </BrutalButton>
          )}
          {job.state === "failed" && <BrutalBadge tone="critical">failed</BrutalBadge>}
        </div>
      )}
    </BrutalCard>
  );
}
