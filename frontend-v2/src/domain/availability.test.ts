import { describe, expect, it } from "vitest";
import { modeBlock, type Context } from "./availability";
import { formatDeg, niceStep, ticks } from "./graticule";

const base: Context = { holdout: true, hasVariance: false, frameSynthetic: true, truthIndexes: new Set([1, 3]), frameIndex: 1 };

describe("modeBlock", () => {
  it("observe and export are always available", () => {
    expect(modeBlock("observe", { ...base, holdout: false }).ok).toBe(true);
    expect(modeBlock("export", { ...base, holdout: false }).ok).toBe(true);
  });
  it("compare and error need a holdout run, a synthetic frame and a matching truth", () => {
    for (const m of ["compare", "error"] as const) {
      expect(modeBlock(m, base).ok).toBe(true);
      expect(modeBlock(m, { ...base, holdout: false })).toMatchObject({ ok: false });
      expect(modeBlock(m, { ...base, frameSynthetic: false })).toMatchObject({ ok: false });
      expect(modeBlock(m, { ...base, frameIndex: 2 })).toMatchObject({ ok: false });
    }
  });
  it("while truth indexes are unknown, a holdout synthetic frame is not blocked", () => {
    expect(modeBlock("compare", { ...base, truthIndexes: null }).ok).toBe(true);
  });
  it("σ needs the variance head AND a synthetic frame, and says which is missing", () => {
    const a = modeBlock("sigma", base);
    expect(a).toMatchObject({ ok: false });
    expect((a as { reason: string }).reason).toMatch(/variance head/);
    const b = modeBlock("sigma", { ...base, hasVariance: true, frameSynthetic: false });
    expect((b as { reason: string }).reason).toMatch(/Observed frames/);
    expect(modeBlock("sigma", { ...base, hasVariance: true }).ok).toBe(true);
  });
  it("motion is honestly unavailable in this build", () => {
    expect(modeBlock("winds", base)).toMatchObject({ ok: false });
  });
});

describe("graticule", () => {
  it("picks a round step", () => {
    expect(niceStep(24)).toBe(5);
    expect(niceStep(4)).toBe(1);
    expect(niceStep(0.6)).toBe(0.1);
  });
  it("lists ticks inside the range", () => {
    expect(ticks(60, 84, 5)).toEqual([60, 65, 70, 75, 80]);
    expect(ticks(4.5, 6.5, 0.5)).toEqual([4.5, 5, 5.5, 6, 6.5]);
  });
  it("formats hemispheres", () => {
    expect(formatDeg(-75, "lon")).toBe("75°W");
    expect(formatDeg(12.5, "lat")).toBe("12.5°N");
  });
});
