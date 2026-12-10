import type { CloudBasis, CloudClass } from "../api/types";

// Mirrors the thresholds of src/sattsr/eval/events.py (EventThresholds defaults) and the
// window rules of src/sattsr/infer/frame_metadata.py. Used ONLY by the demo provider: with a
// live backend the class comes from /metadata and is never recomputed in the browser.

export const THRESHOLDS = { cloudBtK: 270, cloudFraction: 0.15, deepBtK: 220, deepFraction: 0.01, cyclonicDeepFraction: 0.15 };

/** Never returns a synthetic index: neighbours are the nearest OBSERVED frames. */
export function classificationWindow(synthetic: readonly boolean[], index: number): { frames: number[]; basis: CloudBasis } {
  if (index < 0 || index >= synthetic.length) throw new RangeError(`frame ${index} out of range`);
  const observed = synthetic.map((s, k) => (s ? -1 : k)).filter((k) => k >= 0);
  const before = observed.filter((k) => k < index).slice(-1);
  const after = observed.filter((k) => k > index).slice(0, 1);
  const frames = synthetic[index] ? [...before, ...after] : [...before, index, ...after];
  const basis: CloudBasis = synthetic[index] ? "bracketing_observations" : "observed";
  return frames.length < 2 ? { frames: [], basis: "insufficient_observations" } : { frames, basis };
}

/**
 * Cloud class of a stack of frames (K). The backend's "cyclonic" additionally needs the mean
 * flow vorticity of the first/last frame, which the demo does not compute: a scene that would
 * reach that test is reported "convective" here. Demo scenes are built to stay below it.
 */
export function classifyStack(stack: ReadonlyArray<Float32Array>): CloudClass {
  let n = 0, cloudy = 0, deep = 0;
  for (const f of stack) {
    for (let i = 0; i < f.length; i++) {
      const v = f[i];
      if (!Number.isFinite(v)) continue;
      n++;
      if (v < THRESHOLDS.cloudBtK) cloudy++;
      if (v < THRESHOLDS.deepBtK) deep++;
    }
  }
  if (n === 0) return "clear";
  if (cloudy / n < THRESHOLDS.cloudFraction) return "clear";
  if (deep / n < THRESHOLDS.deepFraction) return "stratiform";
  return "convective";
}
