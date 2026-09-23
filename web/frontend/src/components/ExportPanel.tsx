import { useEffect, useRef, useState } from "react";
import { CircleStop, Download, Video } from "lucide-react";
import { Badge, Button, Card, Select } from "./ui";
import { api, type ExportJob, type Manifest } from "../lib/api";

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
    <Card title="Export" className="export-card">
      <p className="label">This frame</p>
      <div className="pill-group">
        <Button size="sm" variant="secondary" href={api.frameDownloadUrl(manifest.run_id, shown)} download>
          <Download size={13} /> NetCDF
        </Button>
        <Button size="sm" variant="secondary" href={api.frameUrl(manifest.run_id, shown)} download>
          <Download size={13} /> PNG
        </Button>
      </div>

      <p className="label">Whole run</p>
      <div className="pill-group">
        <Button size="sm" variant="secondary" href={api.downloadUrl(manifest.run_id)} download><Download size={13} /> NetCDF</Button>
        <Button size="sm" variant="secondary" href={api.animationUrl(manifest.run_id, "interpolated", "webp")} download>
          <Download size={13} /> WebP
        </Button>
        <Button
          size="sm"
          variant={recording ? "danger" : "secondary"}
          onClick={onRecord}
          disabled={!canRecord && !recording}
          title="Records the player canvas to WebM while it plays through the run"
        >
          {recording ? <><CircleStop size={13} /> Recording…</> : <><Video size={13} /> Record WebM</>}
        </Button>
      </div>

      <p className="label">Batch</p>
      <div className="export-range">
        <label>
          <span className="sr-only">First frame</span>
          <input
            id="export-start" className="input mono" type="number" min={0} max={count - 1}
            value={start} onKeyDown={(e) => e.stopPropagation()}
            onChange={(e) => setStart(Math.min(Number(e.target.value), end))}
          />
        </label>
        <span aria-hidden="true">→</span>
        <label>
          <span className="sr-only">Last frame</span>
          <input
            id="export-end" className="input mono" type="number" min={0} max={count - 1}
            value={end} onKeyDown={(e) => e.stopPropagation()}
            onChange={(e) => setEnd(Math.max(Number(e.target.value), start))}
          />
        </label>
        <Select
          id="export-format" value={format} aria-label="Batch format"
          onChange={(e) => setFormat(e.target.value as "nc" | "png")}
        >
          <option value="nc">NetCDF</option>
          <option value="png">PNG</option>
        </Select>
        <Button size="sm" variant="primary" onClick={submit} disabled={busy}>
          {busy ? "Starting…" : `Export ${end - start + 1}`}
        </Button>
      </div>

      {job && (
        <div className="export-job" aria-live="polite">
          <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100}
            aria-valuenow={progress} aria-label="Export progress">
            <span className="progress__fill" style={{ width: `${progress}%` }} />
          </div>
          <p className="small mono">
            {job.state} · {job.done}/{job.total}
            {job.error && <> · {job.error}</>}
          </p>
          {job.state === "done" && (
            <Button size="sm" variant="primary" href={api.exportDownloadUrl(job.job_id)} download>
              <Download size={13} /> {job.filename}
            </Button>
          )}
          {job.state === "failed" && <Badge tone="error">failed</Badge>}
        </div>
      )}
    </Card>
  );
}
