import { describe, expect, it } from "vitest";
import type { ReportSummary, ValidationFrame } from "./api";
import { categoryMargins, frameMargins, marginSpan, pooledMargin, signedMargin } from "./margins";

const SUMMARY: ReportSummary = {
  counts: { clear: 15, stratiform: 126, cyclonic: 0 },
  by_category: {
    clear: { model: { psnr: 39.79, rmse: 1.54 }, farneback: { psnr: 40.14, rmse: 1.48 } },
    stratiform: { model: { psnr: 39.14, rmse: 1.7 }, farneback: { psnr: 39.99, rmse: 1.6 } },
    cyclonic: { model: { psnr: 1 }, farneback: { psnr: 2 } },     // no samples: skipped
  },
};

describe("margins", () => {
  it("flips the sign for metrics where lower is better", () => {
    expect(signedMargin(38, 39, "psnr")).toBeCloseTo(-1, 10);   // lost by 1 dB
    expect(signedMargin(1.7, 1.6, "rmse")).toBeCloseTo(-0.1, 10); // 0.1 K worse = negative
    expect(signedMargin(1.5, 1.6, "rmse")).toBeCloseTo(0.1, 10);  // better = positive
  });

  it("matches the report's numbers per category and skips empty ones", () => {
    const rows = categoryMargins(SUMMARY, "psnr");
    expect(rows.map((r) => r.label)).toEqual(["clear", "stratiform"]);
    expect(rows[0].margin).toBeCloseTo(-0.35, 2);
    expect(rows[1].n).toBe(126);
  });

  it("weights the pooled margin by sample count", () => {
    const rows = categoryMargins(SUMMARY, "psnr");
    const expected = (-0.35 * 15 + -0.85 * 126) / 141;
    expect(pooledMargin(rows)!).toBeCloseTo(expected, 2);
    expect(pooledMargin([])).toBeNull();
  });

  it("reads per-frame margins from holdout validation", () => {
    const frames = [
      { index: 1, model: { psnr: 38 }, farneback: { psnr: 39 } },
      { index: 3, model: { psnr: 40 }, farneback: { psnr: 39 } },
      { index: 5, model: { psnr: null }, farneback: { psnr: 39 } },   // dropped
    ] as unknown as ValidationFrame[];
    const rows = frameMargins(frames, "psnr");
    expect(rows.map((r) => r.label)).toEqual(["#2", "#4"]);
    expect(rows.map((r) => r.margin)).toEqual([-1, 1]);
  });

  it("gives the axis headroom so the longest bar never touches the edge", () => {
    expect(marginSpan(categoryMargins(SUMMARY, "psnr"))).toBeCloseTo(0.85 * 1.25, 2);
    expect(marginSpan([])).toBe(1.25);
  });
});
