type Props = {
  values: number[];
  /** Drawn width/height in SVG units; the element scales to its container. */
  width?: number;
  height?: number;
  label: string;
};

/** A bare trend line for a health card: last N samples, most recent at the right. */
export function Sparkline({ values, width = 120, height = 28, label }: Props) {
  const finite = values.filter((v) => Number.isFinite(v));
  if (finite.length < 2) {
    return <span className="sparkline sparkline--empty muted small">collecting…</span>;
  }
  const min = Math.min(...finite);
  const max = Math.max(...finite);
  const span = max - min || 1;
  const step = width / (finite.length - 1);
  const points = finite
    .map((v, i) => `${(i * step).toFixed(1)},${(height - ((v - min) / span) * height).toFixed(1)}`)
    .join(" ");

  return (
    <svg
      className="sparkline"
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={`${label}: ${finite.length} samples, latest ${finite[finite.length - 1].toFixed(1)}`}
    >
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="2"
        vectorEffect="non-scaling-stroke" />
      <circle
        cx={(finite.length - 1) * step}
        cy={height - ((finite[finite.length - 1] - min) / span) * height}
        r="3"
        fill="var(--accent-steel)"
        stroke="currentColor"
        strokeWidth="1.5"
      />
    </svg>
  );
}
