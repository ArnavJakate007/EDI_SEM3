// A browser mirror of src/sattsr/eval/report.py aggregate() and head_to_head(), used ONLY to build the
// demo provider's labelled stand-in report. Live runs always show the backend's own report.json.

import type { CategoryVerdict, HeadToHeadVerdict, Metrics, Report } from "../api/types";

const LOWER_IS_BETTER = new Set(["mse", "mae", "rmse", "displacement_error", "far"]);
export const VERDICT_METRICS = ["psnr", "ssim", "mse", "fsim"] as const;

export type Sample = { timestamp: string; category: string; method: string; metrics: Metrics };

const mean = (xs: Array<number | null | undefined>) => {
  const f = xs.filter((x): x is number => typeof x === "number" && Number.isFinite(x));
  return f.length ? f.reduce((a, b) => a + b, 0) / f.length : null;
};

function summarise(samples: readonly Sample[]): Record<string, Metrics> {
  const out: Record<string, Record<string, Array<number | null>>> = {};
  for (const s of samples) for (const [k, v] of Object.entries(s.metrics)) ((out[s.method] ??= {})[k] ??= []).push(v);
  return Object.fromEntries(Object.entries(out).map(([m, ks]) => [m, Object.fromEntries(Object.entries(ks).map(([k, vs]) => [k, mean(vs)]))]));
}

export function aggregate(samples: readonly Sample[]): Report["summary"] {
  const byTime = new Map(samples.map((s) => [s.timestamp, s.category]));
  const counts: Record<string, number> = { clear: 0, stratiform: 0, convective: 0, cyclonic: 0 };
  for (const c of byTime.values()) counts[c] = (counts[c] ?? 0) + 1;
  const by_category: Record<string, Record<string, Metrics>> = {};
  for (const c of Object.keys(counts)) {
    const sub = samples.filter((s) => s.category === c);
    if (sub.length) by_category[c] = summarise(sub);
  }
  return { n_samples: byTime.size, methods: [...new Set(samples.map((s) => s.method))].sort(), counts, overall: summarise(samples), by_category };
}

/** Model minus Farnebäck, signed so positive means the model is better (eval/plots.py margin). */
export function reportMargin(model: number | null | undefined, ref: number | null | undefined, metric: string): number | null {
  if (typeof model !== "number" || typeof ref !== "number" || !Number.isFinite(model) || !Number.isFinite(ref)) return null;
  const d = model - ref;
  return LOWER_IS_BETTER.has(metric) ? -d : d;
}

export function headToHead(summary: Report["summary"], metric = "psnr"): HeadToHeadVerdict {
  const by_category: Record<string, CategoryVerdict> = {};
  for (const [cat, per] of Object.entries(summary.by_category)) {
    const n = summary.counts[cat] ?? 0;
    const model = per.model?.[metric] ?? null;
    if (!n || model === null || model === undefined) continue;
    const fb = per.farneback?.[metric] ?? null, lin = per.linear?.[metric] ?? null;
    const m = reportMargin(model, fb, metric);
    by_category[cat] = { n, metric, model, farneback: fb, linear: lin, margin_vs_farneback: m, beats_farneback: m === null ? null : m > 0 };
  }
  const o = summary.overall;
  const pooled = reportMargin(o.model?.[metric], o.farneback?.[metric], metric);
  return {
    metric, pooled_margin_vs_farneback: pooled, pooled_beats_farneback: pooled === null ? null : pooled > 0,
    categories_won: Object.entries(by_category).filter(([, v]) => v.beats_farneback).map(([c]) => c).sort(),
    by_category,
  };
}
