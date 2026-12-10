const STEPS = [0.1, 0.2, 0.25, 0.5, 1, 2, 2.5, 5, 10, 15, 20, 30];

/** Smallest round step that gives at most `maxLines` lines across `span` degrees. */
export function niceStep(span: number, maxLines = 6): number {
  for (const s of STEPS) if (span / s <= maxLines) return s;
  return STEPS[STEPS.length - 1];
}

/** Multiples of `step` inside [min, max], inclusive. */
export function ticks(min: number, max: number, step: number): number[] {
  const out: number[] = [];
  const first = Math.ceil(min / step - 1e-9);
  for (let k = first; k * step <= max + 1e-9; k++) out.push(Math.round(k * step * 1e6) / 1e6);
  return out;
}

export function formatDeg(v: number, axis: "lat" | "lon"): string {
  const hemi = axis === "lat" ? (v < 0 ? "S" : "N") : v < 0 ? "W" : "E";
  const a = Math.abs(v);
  return `${Number.isInteger(a) ? a : a.toFixed(a < 1 ? 2 : 1)}°${hemi}`;
}
