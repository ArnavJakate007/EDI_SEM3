import { useState, type ReactNode } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Badge } from "./ui";
import { CloudBadge, cloudBasisText } from "./CloudBadge";
import type { FrameMetadata, Manifest } from "../lib/api";

const SENSOR_NAMES: Record<string, string> = {
  goes19: "GOES-19",
  himawari8: "Himawari-8",
  insat3dr: "INSAT-3DR",
};

export function sensorName(id: string): string {
  return SENSOR_NAMES[id] ?? id;
}

type SectionId = "time" | "sensor" | "status" | "coverage" | "cloud" | "region" | "quality";

type Props = {
  manifest: Manifest;
  shown: number;
  meta: FrameMetadata | null;
  status: "idle" | "loading" | "ready" | "error";
  /** Tablet shows a compact accordion; desktop and the mobile modal open everything. */
  collapsedByDefault: boolean;
};

function Section(props: {
  id: SectionId;
  label: string;
  open: boolean;
  onToggle: (id: SectionId) => void;
  children: ReactNode;
}) {
  const { id, label, open, onToggle, children } = props;
  const bodyId = `inspector-${id}`;
  return (
    <div className="accordion">
      <h3 className="accordion__heading">
        <button
          type="button"
          className="accordion__head"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => onToggle(id)}
        >
          <span>{label}</span>
          <span className="accordion__chevron" aria-hidden="true">
            {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </span>
        </button>
      </h3>
      <div id={bodyId} className="accordion__body" hidden={!open}>
        {children}
      </div>
    </div>
  );
}

/** Everything known about the frame on screen, as sections rather than cards. */
export function Inspector({ manifest, shown, meta, status, collapsedByDefault }: Props) {
  const all: SectionId[] = ["time", "sensor", "status", "coverage", "cloud", "region", "quality"];
  const [open, setOpen] = useState<Set<SectionId>>(
    () => new Set(collapsedByDefault ? ["time", "status", "cloud"] : all),
  );
  const toggle = (id: SectionId) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const frame = manifest.frames[shown];
  const synthetic = Boolean(frame?.synthetic);
  const pending = status === "loading" ? "Loading…" : status === "error" ? "Unavailable" : "";

  return (
    <div className="inspector" id="inspector" aria-label="Frame inspector">
      <p className="label">Frame inspector</p>

      <Section id="time" label="Frame" open={open.has("time")} onToggle={toggle}>
        <p className="mono value">{frame?.timestamp ?? "—"}</p>
        <p className="muted small mono">{shown + 1} / {manifest.frames.length}</p>
      </Section>

      <Section id="sensor" label="Source" open={open.has("sensor")} onToggle={toggle}>
        <p className="value">{sensorName(manifest.sensor)}</p>
        <p className="muted small">Thermal IR · model {manifest.model_version}</p>
      </Section>

      <Section id="status" label="Status" open={open.has("status")} onToggle={toggle}>
        <Badge tone={synthetic ? "synthetic" : "observed"} dot>
          {synthetic ? "Synthetic" : "Observed"}
        </Badge>
        {synthetic && (
          <p className="muted small basis">AI-generated; not an observation.</p>
        )}
      </Section>

      <Section id="coverage" label="Coverage" open={open.has("coverage")} onToggle={toggle}>
        {meta ? (
          <>
            <p className="mono value">{meta.coverage_pct.toFixed(2)}%</p>
            <div
              className="meter"
              role="meter"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={meta.coverage_pct}
              aria-label="Valid pixel coverage"
            >
              <span className="meter__fill" style={{ width: `${meta.coverage_pct}%` }} />
            </div>
          </>
        ) : (
          <p className="muted small">{pending}</p>
        )}
      </Section>

      <Section id="cloud" label="Cloud classification" open={open.has("cloud")} onToggle={toggle}>
        {meta ? (
          <>
            <CloudBadge meta={meta} frames={manifest.frames} />
            <p className="small basis">{cloudBasisText(meta, manifest.frames)}</p>
          </>
        ) : (
          <p className="muted small">{pending}</p>
        )}
      </Section>

      <Section id="region" label="Location" open={open.has("region")} onToggle={toggle}>
        {meta ? (
          <dl className="kv mono">
            <dt>Lat</dt>
            <dd>{meta.bbox[1].toFixed(2)} … {meta.bbox[3].toFixed(2)}</dd>
            <dt>Lon</dt>
            <dd>{meta.bbox[0].toFixed(2)} … {meta.bbox[2].toFixed(2)}</dd>
          </dl>
        ) : (
          <p className="muted small">{pending}</p>
        )}
      </Section>

      <Section id="quality" label="Data quality" open={open.has("quality")} onToggle={toggle}>
        {meta ? (
          <dl className="kv">
            <dt>NaN pixels</dt>
            <dd className="mono">{meta.nan_count.toLocaleString()}</dd>
            <dt>Of total</dt>
            <dd className="mono">{meta.pixel_count.toLocaleString()}</dd>
          </dl>
        ) : (
          <p className="muted small">{pending}</p>
        )}
      </Section>
    </div>
  );
}
