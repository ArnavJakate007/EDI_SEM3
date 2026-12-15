// Model-minus-Farneback margins, signed so positive always means "the model won".
// Mirrors sattsr.eval.plots so the dashboard and the written report agree.

import type { ReportSummary, ValidationFrame } from "./api";

/** Metrics where a lower value is better, so the margin's sign has to flip. */
export const LOWER_IS_BETTER = new Set(["mse", "rmse", "far", "displacement_error"]);

export const MARGIN_METRICS = ["psnr", "ssim", "fsim", "rmse"] as const;
export type MarginMetric = (typeof MARGIN_METRICS)[number];

export type MarginRow = {
  label: string;
  margin: number;
  model: number;
  reference: number;
  n: number;
};

export function signedMargin(model: number, reference: number, metric: string): number {
  const delta = model - reference;
  return LOWER_IS_BETTER.has(metric) ? -delta : delta;
}

/** One row per event category that actually has samples. */
export function categoryMargins(summary: ReportSummary | null, metric: string): MarginRow[] {
  const rows: MarginRow[] = [];
  for (const [label, methods] of Object.entries(summary?.by_category ?? {})) {
    const n = Number(summary?.counts?.[label] ?? 0);
    const model = methods?.model?.[metric];
    const reference = methods?.farneback?.[metric];
    if (!n || typeof model !== "number" || typeof reference !== "number") continue;
    rows.push({ label, margin: signedMargin(model, reference, metric), model, reference, n });
  }
  return rows;
}

/** One row per synthetic frame that has ground truth (holdout runs). */
export function frameMargins(frames: ValidationFrame[], metric: MarginMetric): MarginRow[] {
  const rows: MarginRow[] = [];
  for (const f of frames) {
    const model = f.model[metric];
    const reference = f.farneback[metric];
    if (model == null || reference == null) continue;
    rows.push({
      label: `#${f.index + 1}`,
      margin: signedMargin(model, reference, metric),
      model, reference, n: 1,
    });
  }
  return rows;
}

export function pooledMargin(rows: MarginRow[]): number | null {
  if (!rows.length) return null;
  const total = rows.reduce((sum, r) => sum + r.n, 0);
  return total ? rows.reduce((sum, r) => sum + r.margin * r.n, 0) / total : null;
}

/** Symmetric axis limit with headroom, so the longest bar never touches the edge. */
export function marginSpan(rows: MarginRow[]): number {
  const max = rows.reduce((m, r) => Math.max(m, Math.abs(r.margin)), 0);
  return (max || 1) * 1.25;
}
