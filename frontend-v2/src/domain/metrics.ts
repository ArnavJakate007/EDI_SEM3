// Metric definitions, direction-aware comparison and per-frame summaries for the Research view.
// Definitions mirror src/sattsr/eval/report.py METRIC_DEFINITIONS; the margin sign mirrors
// eval/plots.py margin(): positive always means the model is better.

import type { Metrics, Validation, ManifestFrame } from "../api/types";

export type Better = "lower" | "higher" | "zero";
export type MetricKey = "mae" | "rmse" | "mse" | "bias" | "psnr" | "ssim" | "fsim";

export type MetricDef = { key: MetricKey; label: string; name: string; unit: string; better: Better; definition: string; digits: number };

export const METRICS: Record<MetricKey, MetricDef> = {
  mae: { key: "mae", label: "MAE", name: "Mean absolute error", unit: "K", better: "lower", digits: 2,
    definition: "Mean of |prediction − truth| over finite pixels. Reads directly in kelvin." },
  rmse: { key: "rmse", label: "RMSE", name: "Root-mean-square error", unit: "K", better: "lower", digits: 2,
    definition: "√MSE. Weights large misses more heavily than MAE does." },
  mse: { key: "mse", label: "MSE", name: "Mean squared error", unit: "K²", better: "lower", digits: 2,
    definition: "Mean of (prediction − truth)² over finite pixels." },
  bias: { key: "bias", label: "Bias", name: "Mean signed error", unit: "K", better: "zero", digits: 2,
    definition: "Mean of (prediction − truth). Positive means too warm. Closer to zero is better." },
  psnr: { key: "psnr", label: "PSNR", name: "Peak signal-to-noise ratio", unit: "dB", better: "higher", digits: 2,
    definition: "10·log10(range² / MSE), range = 150 K by default. Not comparable with a PSNR computed against another range." },
  ssim: { key: "ssim", label: "SSIM", name: "Structural similarity", unit: "", better: "higher", digits: 4,
    definition: "Local luminance, contrast and structure agreement, 0 to 1." },
  fsim: { key: "fsim", label: "FSIM", name: "Feature similarity", unit: "", better: "higher", digits: 4,
    definition: "Agreement of phase congruency and gradient magnitude, 0 to 1. Sensitive to torn cloud structure." },
};
export const METRIC_ORDER: MetricKey[] = ["mae", "rmse", "mse", "bias", "psnr", "ssim", "fsim"];

export const betterWord = (b: Better) => (b === "lower" ? "Lower is better" : b === "higher" ? "Higher is better" : "Closer to zero is better");

export const finite = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v);

/**
 * Model minus baseline, signed so that positive means the model is better.
 * Null when either value is missing.
 */
export function margin(model: number | null | undefined, base: number | null | undefined, better: Better): number | null {
  if (!finite(model) || !finite(base)) return null;
  if (better === "lower") return base - model;
  if (better === "higher") return model - base;
  return Math.abs(base) - Math.abs(model);
}

/** Display tolerance for "about equal". A presentation choice, not a significance test. */
export const TIE_REL = 0.005;

export type Outcome = "model" | "baseline" | "tie" | "missing";
export function outcome(model: number | null | undefined, base: number | null | undefined, better: Better): Outcome {
  const m = margin(model, base, better);
  if (m === null) return "missing";
  const scale = Math.max(Math.abs(model as number), Math.abs(base as number), 1e-12);
  if (Math.abs(m) <= TIE_REL * scale) return "tie";
  return m > 0 ? "model" : "baseline";
}

export function fmt(v: number | null | undefined, key: MetricKey, withUnit = true): string {
  if (!finite(v)) return "—";
  const d = METRICS[key];
  const s = Math.abs(v) >= 1000 ? v.toFixed(0) : v.toFixed(d.digits);
  return withUnit && d.unit ? `${s} ${d.unit}` : s;
}

// ───────── per-frame series from validation.json ─────────

export type FrameRow = { index: number; ms: number; model: Partial<Record<MetricKey, number | null>>; base: Partial<Record<MetricKey, number | null>> };

/** One row per held-out frame, timed from the manifest (validation carries the truth timestamp too). */
export function frameRows(v: Validation, frames: readonly ManifestFrame[]): FrameRow[] {
  const pick = (m: Metrics) => {
    const out: Partial<Record<MetricKey, number | null>> = {};
    for (const k of METRIC_ORDER) if (k in m) out[k] = m[k];
    return out;
  };
  return v.frames
    .map((f) => ({ index: f.index, ms: Date.parse(frames[f.index]?.timestamp ?? f.truth_timestamp), model: pick(f.model), base: pick(f.farneback) }))
    .sort((a, b) => a.ms - b.ms);
}

/** Metrics present (finite for at least one frame) in these rows. */
export function availableMetrics(rows: readonly FrameRow[]): MetricKey[] {
  return METRIC_ORDER.filter((k) => rows.some((r) => finite(r.model[k]) || finite(r.base[k])));
}

export type Summary = { mean: number | null; n: number; min: number | null; max: number | null; sd: number | null };

export function summarise(values: ReadonlyArray<number | null | undefined>): Summary {
  const xs = values.filter(finite);
  if (xs.length === 0) return { mean: null, n: 0, min: null, max: null, sd: null };
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  const sd = xs.length > 1 ? Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / (xs.length - 1)) : null;
  return { mean, n: xs.length, min: Math.min(...xs), max: Math.max(...xs), sd };
}

export type Tally = { model: number; baseline: number; tie: number; missing: number };
export function tally(rows: readonly FrameRow[], key: MetricKey): Tally {
  const t: Tally = { model: 0, baseline: 0, tie: 0, missing: 0 };
  for (const r of rows) t[outcome(r.model[key], r.base[key], METRICS[key].better)]++;
  return t;
}

/**
 * A wording for a head-to-head that never overstates: a "lead" needs a clear majority of frames
 * AND agreement with the run-level mean, and is still described as this run's frames only.
 */
export function verdictWords(t: Tally, meanOutcome: Outcome, modelName: string, baseName: string): { tone: Outcome; text: string } {
  const n = t.model + t.baseline + t.tie;
  if (n === 0) return { tone: "missing", text: "No frames carry this metric for both methods." };
  if (n < 5) return { tone: "tie", text: `Only ${n} scored frame${n === 1 ? "" : "s"}; too few to call a lead.` };
  const share = (x: number) => x / n;
  if (meanOutcome === "model" && share(t.model) >= 0.7) return { tone: "model", text: `${modelName} better on ${t.model} of ${n} frames and on the mean.` };
  if (meanOutcome === "baseline" && share(t.baseline) >= 0.7) return { tone: "baseline", text: `${baseName} better on ${t.baseline} of ${n} frames and on the mean.` };
  return { tone: "tie", text: `Mixed: ${modelName} better on ${t.model}, ${baseName} on ${t.baseline}${t.tie ? `, ${t.tie} about equal` : ""}.` };
}

// ───────── calibration ─────────

export type Bin = { predicted: number; observed: number; n: number };
export type Calibration = {
  /** n-weighted mean |observed − predicted|, kelvin. */
  meanGap: number;
  /** n-weighted mean observed / predicted. >1: errors larger than claimed (over-confident). */
  ratio: number;
  n: number;
  reading: "over-confident" | "under-confident" | "roughly calibrated";
};

/** Summary of reliability bins in the backend's convention (observed = RMS error of the bin). */
export function calibration(bins: readonly Bin[]): Calibration | null {
  const ok = bins.filter((b) => finite(b.predicted) && finite(b.observed) && b.predicted > 0 && b.n > 0);
  if (ok.length === 0) return null;
  const n = ok.reduce((a, b) => a + b.n, 0);
  const meanGap = ok.reduce((a, b) => a + b.n * Math.abs(b.observed - b.predicted), 0) / n;
  const ratio = ok.reduce((a, b) => a + b.n * (b.observed / b.predicted), 0) / n;
  const reading = ratio > 1.15 ? "over-confident" : ratio < 0.87 ? "under-confident" : "roughly calibrated";
  return { meanGap, ratio, n, reading };
}

/** Equal-count reliability bins, the same algorithm as infer/validation.py reliability_bins. */
export function reliabilityBins(sigma: Float32Array | number[], error: Float32Array | number[], bins = 10): Bin[] {
  const pairs: Array<[number, number]> = [];
  for (let i = 0; i < sigma.length; i++) {
    const s = sigma[i], e = error[i];
    if (Number.isFinite(s) && Number.isFinite(e) && s > 0) pairs.push([s, e]);
  }
  if (pairs.length < bins) return [];
  pairs.sort((a, b) => a[0] - b[0]);
  const out: Bin[] = [];
  for (let b = 0; b < bins; b++) {
    const lo = Math.floor((b * pairs.length) / bins), hi = Math.floor(((b + 1) * pairs.length) / bins);
    const sel = pairs.slice(lo, hi);
    if (sel.length < 10) continue;
    out.push({
      predicted: sel.reduce((a, p) => a + p[0], 0) / sel.length,
      observed: Math.sqrt(sel.reduce((a, p) => a + p[1] * p[1], 0) / sel.length),
      n: sel.length,
    });
  }
  return out;
}

// ───────── field-level statistics ─────────

export const DATA_RANGE_K = 150;

export function psnrFromMse(mse: number, range = DATA_RANGE_K): number {
  return mse > 0 ? 10 * Math.log10((range * range) / mse) : Infinity;
}

/**
 * SSIM on non-overlapping 8×8 windows (mean of window SSIMs). The backend uses a Gaussian window;
 * this simpler form is used only by the demo provider and is labelled as such.
 */
export function blockSsim(a: Float32Array, b: Float32Array, w: number, h: number, range = DATA_RANGE_K, win = 8): number {
  const c1 = (0.01 * range) ** 2, c2 = (0.03 * range) ** 2;
  let sum = 0, count = 0;
  for (let y0 = 0; y0 + win <= h; y0 += win) {
    for (let x0 = 0; x0 + win <= w; x0 += win) {
      let n = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
      for (let y = y0; y < y0 + win; y++) for (let x = x0; x < x0 + win; x++) {
        const i = y * w + x, va = a[i], vb = b[i];
        if (!Number.isFinite(va) || !Number.isFinite(vb)) continue;
        n++; sa += va; sb += vb; saa += va * va; sbb += vb * vb; sab += va * vb;
      }
      if (n < win * win * 0.75) continue;
      const ma = sa / n, mb = sb / n, va2 = saa / n - ma * ma, vb2 = sbb / n - mb * mb, cov = sab / n - ma * mb;
      sum += ((2 * ma * mb + c1) * (2 * cov + c2)) / ((ma * ma + mb * mb + c1) * (va2 + vb2 + c2));
      count++;
    }
  }
  return count ? sum / count : NaN;
}

export type Histogram = { edges: number[]; counts: number[]; total: number; overflow: number };

/** Fixed-range histogram; values above `hi` are counted in `overflow`, not silently clipped into the last bin. */
export function histogram(values: Float32Array | number[], lo: number, hi: number, bins: number): Histogram {
  const counts = new Array(bins).fill(0);
  let total = 0, overflow = 0;
  const step = (hi - lo) / bins;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (!Number.isFinite(v)) continue;
    total++;
    if (v < lo) continue;
    if (v >= hi) { overflow++; continue; }
    counts[Math.min(bins - 1, Math.floor((v - lo) / step))]++;
  }
  return { edges: Array.from({ length: bins + 1 }, (_, i) => lo + i * step), counts, total, overflow };
}

export function quantile(values: Float32Array | number[], q: number): number {
  const xs: number[] = [];
  for (let i = 0; i < values.length; i++) if (Number.isFinite(values[i])) xs.push(values[i]);
  if (!xs.length) return NaN;
  xs.sort((a, b) => a - b);
  const pos = (xs.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
  return xs[lo] + (xs[hi] - xs[lo]) * (pos - lo);
}

export type Tile = { x0: number; y0: number; x1: number; y1: number; mae: number; n: number };

/** Mean |error| on a coarse grid of tiles, worst first. Tiles with too few finite pixels are dropped. */
export function hotspots(absErr: Float32Array, w: number, h: number, tile = 32): Tile[] {
  const out: Tile[] = [];
  for (let y0 = 0; y0 < h; y0 += tile) for (let x0 = 0; x0 < w; x0 += tile) {
    const x1 = Math.min(w, x0 + tile), y1 = Math.min(h, y0 + tile);
    let s = 0, n = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const v = absErr[y * w + x]; if (Number.isFinite(v)) { s += v; n++; } }
    if (n >= 0.5 * (x1 - x0) * (y1 - y0)) out.push({ x0, y0, x1, y1, mae: s / n, n });
  }
  return out.sort((a, b) => b.mae - a.mae);
}

// ───────── chart scales ─────────

/** "Nice" tick values covering [lo, hi]. */
export function niceTicks(lo: number, hi: number, count = 5): number[] {
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [];
  if (lo === hi) { const d = Math.abs(lo) * 0.1 || 1; lo -= d; hi += d; }
  const raw = (hi - lo) / Math.max(1, count);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(Number(v.toFixed(12)));
  return out;
}

/** Domain [lo, hi] padded to nice ticks; `zero` forces 0 into the domain (for magnitudes). */
export function niceDomain(values: number[], zero = false): [number, number] {
  const xs = values.filter(Number.isFinite);
  if (!xs.length) return [0, 1];
  let lo = Math.min(...xs), hi = Math.max(...xs);
  if (zero) { lo = Math.min(0, lo); hi = Math.max(0, hi); }
  const t = niceTicks(lo, hi, 4);
  return [Math.min(lo, t[0] ?? lo), Math.max(hi, t[t.length - 1] ?? hi)];
}
