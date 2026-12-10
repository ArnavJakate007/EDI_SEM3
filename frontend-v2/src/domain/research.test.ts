import { describe, expect, it } from "vitest";
import { DEMO_BBOX, DEMO_H, DEMO_W, SCENE_A, SCENE_C, sceneAt } from "./demoScene";
import {
  blockSsim, calibration, frameRows, histogram, hotspots, margin, METRICS, niceTicks, outcome, psnrFromMse,
  reliabilityBins, summarise, tally, verdictWords, type FrameRow,
} from "./metrics";
import { blockMatch, rose, toVector } from "./motion";
import { aggregate, headToHead, reportMargin, type Sample } from "./report";

describe("metric direction", () => {
  it("positive margin always means the model is better", () => {
    expect(margin(1, 2, "lower")).toBe(1);      // MAE 1 K vs 2 K: model better
    expect(margin(30, 28, "higher")).toBe(2);   // PSNR 30 vs 28 dB: model better
    expect(margin(-0.5, 1, "zero")).toBe(0.5);  // bias −0.5 vs +1: model closer to zero
    expect(margin(3, 2, "lower")).toBe(-1);
  });
  it("every lower-is-better metric is an error and every higher-is-better metric is a quality score", () => {
    for (const k of ["mae", "rmse", "mse"] as const) expect(METRICS[k].better).toBe("lower");
    for (const k of ["psnr", "ssim", "fsim"] as const) expect(METRICS[k].better).toBe("higher");
    expect(METRICS.bias.better).toBe("zero");
  });
  it("outcome uses a small, stated tolerance for 'about equal' and handles missing values", () => {
    expect(outcome(1.0, 1.003, "lower")).toBe("tie");
    expect(outcome(1.0, 1.2, "lower")).toBe("model");
    expect(outcome(1.2, 1.0, "lower")).toBe("baseline");
    expect(outcome(null, 1, "lower")).toBe("missing");
  });
  it("mirrors the backend's report margin sign", () => {
    expect(reportMargin(1, 2, "mae")).toBe(1);
    expect(reportMargin(30, 28, "psnr")).toBe(2);
    expect(reportMargin(null, 2, "psnr")).toBeNull();
  });
});

describe("verdict wording never overstates", () => {
  const rows = (pairs: Array<[number, number]>): FrameRow[] => pairs.map(([m, b], i) => ({ index: i, ms: i, model: { mae: m }, base: { mae: b } }));
  it("refuses to call a lead on fewer than five frames", () => {
    const t = tally(rows([[1, 2], [1, 2], [1, 2]]), "mae");
    expect(verdictWords(t, "model", "M", "B").tone).toBe("tie");
  });
  it("calls a lead only with a clear majority that agrees with the mean", () => {
    const r = rows([[1, 2], [1, 2], [1, 2], [1, 2], [1, 2], [3, 2]]);
    expect(verdictWords(tally(r, "mae"), "model", "M", "B").tone).toBe("model");
    expect(verdictWords(tally(r, "mae"), "baseline", "M", "B").tone).toBe("tie");
  });
  it("calls a split result mixed", () => {
    const r = rows([[1, 2], [1, 2], [1, 2], [3, 2], [3, 2], [3, 2]]);
    expect(verdictWords(tally(r, "mae"), "model", "M", "B").text).toMatch(/^Mixed/);
  });
});

describe("summaries and rows", () => {
  it("summarise skips missing values and reports n", () => {
    const s = summarise([1, null, 3, NaN]);
    expect(s).toMatchObject({ mean: 2, n: 2, min: 1, max: 3 });
  });
  it("frameRows times rows from the manifest and keeps missing metrics missing", () => {
    const rows = frameRows(
      { factor: 2, native_cadence_minutes: 30, frames: [{ index: 1, t: 0.5, truth_timestamp: "2000-01-01T00:15:00Z", bracket: [0, 2], model: { mae: 1, fsim: null }, farneback: { mae: 2 } }] },
      [{ index: 0, timestamp: "2000-01-01T00:00:00Z", synthetic: false }, { index: 1, timestamp: "2000-01-01T00:15:00Z", synthetic: true }],
    );
    expect(rows[0].ms).toBe(Date.UTC(2000, 0, 1, 0, 15));
    expect(rows[0].model.fsim).toBeNull();
    expect(rows[0].base.fsim).toBeUndefined();
  });
});

describe("calibration", () => {
  it("bins equal-count and reports RMS error per bin, as the backend does", () => {
    const sigma = Array.from({ length: 200 }, (_, i) => 1 + (i % 2));
    const err = sigma.map((s) => s); // |error| == sigma → RMS == sigma
    const bins = reliabilityBins(sigma, err, 4);
    expect(bins.length).toBe(4);
    for (const b of bins) expect(b.observed).toBeCloseTo(b.predicted, 6);
    expect(calibration(bins)?.reading).toBe("roughly calibrated");
  });
  it("reads errors larger than claimed as over-confident", () => {
    expect(calibration([{ predicted: 1, observed: 2, n: 100 }])?.reading).toBe("over-confident");
    expect(calibration([{ predicted: 2, observed: 1, n: 100 }])?.reading).toBe("under-confident");
    expect(calibration([])).toBeNull();
  });
});

describe("field statistics", () => {
  it("PSNR and SSIM behave at the extremes", () => {
    expect(psnrFromMse(150 * 150)).toBeCloseTo(0, 9);
    const a = sceneAt(0, SCENE_A);
    expect(blockSsim(a, a, DEMO_W, DEMO_H)).toBeCloseTo(1, 6);
    expect(blockSsim(a, sceneAt(120, SCENE_A), DEMO_W, DEMO_H)).toBeLessThan(0.95);
  });
  it("histogram counts overflow separately instead of piling it into the last bin", () => {
    const h = histogram([0.5, 1.5, 1.5, 9, NaN], 0, 2, 2);
    expect(h.counts).toEqual([1, 2]);
    expect(h.overflow).toBe(1);
    expect(h.total).toBe(4);
  });
  it("hotspots rank tiles worst first", () => {
    const w = 64, h = 32, e = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 32; x < 64; x++) e[y * w + x] = 5;
    const t = hotspots(e, w, h, 32);
    expect(t[0]).toMatchObject({ x0: 32, mae: 5 });
    expect(t[1].mae).toBe(0);
  });
  it("niceTicks covers the range with round steps", () => {
    expect(niceTicks(0, 10, 5)).toEqual([0, 2, 4, 6, 8, 10]);
    expect(niceTicks(0.12, 0.31, 4)[0]).toBeCloseTo(0.15, 9);
  });
});

describe("demo motion", () => {
  it("block matching recovers a known shift", () => {
    const a = sceneAt(0, SCENE_C);
    const b = new Float32Array(a.length).fill(NaN);
    for (let y = 0; y < DEMO_H; y++) for (let x = 0; x < DEMO_W; x++) {
      const sx = x - 3, sy = y - 2; // content moves +3 px right, +2 px down
      if (sx >= 0 && sy >= 0) b[y * DEMO_W + x] = a[sy * DEMO_W + sx];
    }
    const v = blockMatch(a, b, DEMO_W, DEMO_H);
    expect(v.length).toBeGreaterThan(20);
    const share = v.filter((q) => q.dx === 3 && q.dy === 2).length / v.length;
    expect(share).toBeGreaterThan(0.9);
  });
  it("converts to m/s with the meteorological 'from' bearing", () => {
    const east = toVector({ x: 100, y: 100, dx: 1, dy: 0 }, DEMO_W, DEMO_H, DEMO_BBOX, 1800);
    expect(east.u).toBeGreaterThan(0);
    expect(Math.abs(east.v)).toBeLessThan(1e-9);
    expect(east.direction).toBeCloseTo(270, 6); // moving east = coming from the west
    const south = toVector({ x: 100, y: 100, dx: 0, dy: 1 }, DEMO_W, DEMO_H, DEMO_BBOX, 1800);
    expect(south.v).toBeLessThan(0);
    expect(south.direction).toBeCloseTo(0, 6);
    expect(rose([east, south], 4)).toEqual([0, 1, 1, 0]); // towards E (sector 1) and towards S (sector 2)
  });
});

describe("demo report mirror", () => {
  it("aggregates by category and decides head-to-head per metric", () => {
    const s = (t: string, c: string, method: string, mae: number, psnr: number): Sample => ({ timestamp: t, category: c, method, metrics: { mae, psnr } });
    const samples = [s("a", "convective", "model", 1, 30), s("a", "convective", "farneback", 2, 28), s("b", "clear", "model", 2, 27), s("b", "clear", "farneback", 1, 29)];
    const sum = aggregate(samples);
    expect(sum.n_samples).toBe(2);
    expect(sum.counts.convective).toBe(1);
    const h = headToHead(sum, "psnr");
    expect(h.categories_won).toEqual(["convective"]);
    expect(h.by_category.clear.beats_farneback).toBe(false);
    expect(headToHead(sum, "mae").by_category.convective.margin_vs_farneback).toBe(1);
  });
});
