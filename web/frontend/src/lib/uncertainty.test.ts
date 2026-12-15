import { describe, expect, it } from "vitest";
import { parseField } from "./fields";
import {
  CONFIDENT_SIGMA_K, confidenceLevel, sigmaField, sigmaHistogram, summariseConfidence,
} from "./uncertainty";

const field = (vals: number[]) => parseField(new Float32Array(vals).buffer, `1,${vals.length}`);

describe("confidence from a variance field", () => {
  it("counts pixels whose sigma is under the threshold", () => {
    // sigma = 1, 1, 3, 3 K  ->  half are under 2 K
    const summary = summariseConfidence(field([1, 1, 9, 9]))!;
    expect(summary.fraction).toBeCloseTo(0.5, 10);
    expect(summary.meanSigma).toBeCloseTo(2, 10);
    expect(summary.maxSigma).toBeCloseTo(3, 10);
    expect(summary.n).toBe(4);
  });

  it("ignores missing and negative values", () => {
    const summary = summariseConfidence(field([1, NaN, -4, 1]))!;
    expect(summary.n).toBe(2);
    expect(summary.fraction).toBe(1);
  });

  it("returns nothing for an empty field rather than a false 100%", () => {
    expect(summariseConfidence(field([NaN, NaN]))).toBeNull();
  });

  it("uses the stated badge thresholds", () => {
    expect(CONFIDENT_SIGMA_K).toBe(2);
    expect(confidenceLevel(0.81)).toBe("good");
    expect(confidenceLevel(0.8)).toBe("good");
    expect(confidenceLevel(0.79)).toBe("fair");
    expect(confidenceLevel(0.6)).toBe("fair");
    expect(confidenceLevel(0.59)).toBe("poor");
  });
});

describe("sigma histogram", () => {
  it("bins every valid pixel exactly once", () => {
    const bins = sigmaHistogram(field([1, 4, 9, 16, NaN]), 4);
    expect(bins.reduce((n, b) => n + b.count, 0)).toBe(4);
    expect(bins[bins.length - 1].to).toBeCloseTo(4, 10);   // max sigma = 4 K
  });

  it("is empty when there is nothing to bin", () => {
    expect(sigmaHistogram(field([NaN, 0]))).toEqual([]);
  });
});

describe("sigma field", () => {
  it("converts variance to standard deviation and keeps gaps", () => {
    const s = sigmaField(field([4, 9, NaN]));
    expect(Array.from(s.data).slice(0, 2)).toEqual([2, 3]);
    expect(Number.isNaN(s.data[2])).toBe(true);
  });
});
