import { BrutalBadge } from "./brutal";
import type { FrameMetadata, ManifestFrame } from "../lib/api";
import { formatClock } from "../lib/playback";

/**
 * Human explanation of where a frame's cloud class came from. Shown as visible
 * text in the inspector and as the badge's accessible label everywhere else, so
 * the basis never lives only in the API response.
 */
export function cloudBasisText(meta: FrameMetadata, frames: ManifestFrame[]): string {
  const times = meta.cloud_class_frames
    .map((i) => formatClock(frames[i]?.timestamp))
    .filter(Boolean);
  switch (meta.cloud_class_basis) {
    case "observed":
      return `Classified from observed frames at ${times.join(", ")}.`;
    case "bracketing_observations":
      return (
        `Synthetic frame: class inferred from the observations at ${times.join(" and ")} ` +
        "that bracket it. The synthetic pixels were not used."
      );
    case "insufficient_observations":
      return "Not classified: fewer than two observations to classify from.";
  }
}

type Props = {
  meta: FrameMetadata | null;
  frames: ManifestFrame[];
  loading?: boolean;
  className?: string;
};

/**
 * Cloud-type pill. A class inferred from neighbouring observations carries a
 * visible "± OBS" tag; a frame that could not be classified says so outright.
 */
export function CloudBadge({ meta, frames, loading, className }: Props) {
  if (!meta) {
    return (
      <BrutalBadge className={className} aria-label="Cloud type loading">
        {loading ? "Cloud…" : "Cloud n/a"}
      </BrutalBadge>
    );
  }

  const explanation = cloudBasisText(meta, frames);
  if (meta.cloud_class === null) {
    return (
      <BrutalBadge className={className} title={explanation} aria-label={`Cloud type: ${explanation}`}>
        Unclassified
      </BrutalBadge>
    );
  }

  const inferred = meta.cloud_class_basis === "bracketing_observations";
  return (
    <BrutalBadge
      className={className}
      tone="header"
      title={explanation}
      aria-label={`Cloud type ${meta.cloud_class}. ${explanation}`}
    >
      {meta.cloud_class}
      {inferred && (
        <span className="cloud-badge__tag" aria-hidden="true">± obs</span>
      )}
    </BrutalBadge>
  );
}
