// Turning a predicted variance field into things a reader can act on: a
// confidence figure, a histogram, and the thresholds that colour the badge.

import type { Field } from "./fields";

/**
 * A pixel counts as confident when the model's predicted standard deviation is
 * below this, in Kelvin. 2 K is about the run-level RMSE, so "confident" means
 * "no worse than the model's typical error".
 */
export const CONFIDENT_SIGMA_K = 2.0;

/** Badge thresholds: at or above green, then amber, then red. */
export const CONFIDENCE_GOOD = 0.8;
export const CONFIDENCE_FAIR = 0.6;

export type ConfidenceLevel = "good" | "fair" | "poor";

export function confidenceLevel(fraction: number): ConfidenceLevel {
  if (fraction >= CONFIDENCE_GOOD) return "good";
  if (fraction >= CONFIDENCE_FAIR) return "fair";
  return "poor";
}

export type ConfidenceSummary = {
  /** Share of valid pixels whose predicted sigma is below the threshold. */
  fraction: number;
  level: ConfidenceLevel;
  meanSigma: number;
  maxSigma: number;
  /** Valid (non-NaN) pixels the summary is computed over. */
  n: number;
};

/** Summarise a variance field (K²) as confidence. Returns null if it is empty. */
export function summariseConfidence(
  variance: Field, thresholdK: number = CONFIDENT_SIGMA_K,
): ConfidenceSummary | null {
  let n = 0, confident = 0, sum = 0, max = 0;
  for (let i = 0; i < variance.data.length; i += 1) {
    const v = variance.data[i];
    if (!Number.isFinite(v) || v < 0) continue;
    const sigma = Math.sqrt(v);
    n += 1;
    sum += sigma;
    if (sigma > max) max = sigma;
    if (sigma <= thresholdK) confident += 1;
  }
  if (!n) return null;
  const fraction = confident / n;
  return { fraction, level: confidenceLevel(fraction), meanSigma: sum / n, maxSigma: max, n };
}

export type HistogramBin = { from: number; to: number; count: number };

/** Histogram of predicted sigma (K), for the badge's detail view. */
export function sigmaHistogram(variance: Field, bins = 24, maxSigma?: number): HistogramBin[] {
  let hi = maxSigma ?? 0;
  if (maxSigma === undefined) {
    for (let i = 0; i < variance.data.length; i += 1) {
      const v = variance.data[i];
      if (Number.isFinite(v) && v > 0) hi = Math.max(hi, Math.sqrt(v));
    }
  }
  if (!(hi > 0)) return [];
  const width = hi / bins;
  const counts = new Array(bins).fill(0);
  for (let i = 0; i < variance.data.length; i += 1) {
    const v = variance.data[i];
    if (!Number.isFinite(v) || v < 0) continue;
    const bin = Math.min(bins - 1, Math.floor(Math.sqrt(v) / width));
    counts[bin] += 1;
  }
  return counts.map((count, i) => ({ from: i * width, to: (i + 1) * width, count }));
}

/** Variance (K²) as standard deviation (K), for display and colour mapping. */
export function sigmaField(variance: Field): Field {
  const data = new Float32Array(variance.data.length);
  for (let i = 0; i < data.length; i += 1) {
    const v = variance.data[i];
    data[i] = Number.isFinite(v) && v >= 0 ? Math.sqrt(v) : NaN;
  }
  return { data, width: variance.width, height: variance.height };
}
