import { describe, expect, it } from "vitest";
import { exportName, stripParts, type StripInfo } from "./exportStrip";

const BASE: StripInfo = {
  view: "frame", synthetic: true, demo: false, run: "run-a", index: 5, frames: 9, time: "2025-01-01 01:15Z",
  modelName: "SatTSR model", modelVersion: "1.2", baselineName: "Farnebäck flow",
};
const ANALYSIS: StripInfo[] = [
  { ...BASE, view: "compare", compare: { a: "truth", b: "model", placement: "swipe", missing: [] } },
  { ...BASE, view: "error", error: { pred: "model", signed: false } },
  { ...BASE, view: "sigma" },
];

describe("what an exported picture says about itself", () => {
  it.each([BASE, ...ANALYSIS])("names the run, frame, time and view ($view)", (info) => {
    const text = stripParts(info).join(" | ");
    for (const s of ["run-a", "frame 6 of 9", "2025-01-01 01:15Z", "view: "]) expect(text).toContain(s);
  });

  it.each([BASE, ...ANALYSIS])("never heads a synthetic or computed picture as observed ($view)", (info) => {
    expect(stripParts(info)[0]).not.toMatch(/^● OBSERVED/);
    expect(exportName(info)).not.toContain("observed");
  });

  it("heads a plain observation as observed, with no model", () => {
    const parts = stripParts({ ...BASE, synthetic: false });
    expect(parts[0]).toBe("● OBSERVED");
    expect(parts.join(" ")).not.toContain("SatTSR model");
    expect(exportName({ ...BASE, synthetic: false })).toBe("sattsr_run-a_005_observed.png");
  });

  it("says which side of a comparison is which, and which side is missing", () => {
    const parts = stripParts({ ...BASE, view: "compare", compare: { a: "baseline", b: "truth", placement: "stacked", missing: ["baseline"] } });
    expect(parts).toContain("top: ◇ SYNTHETIC baseline estimate: Farnebäck flow (NOT LOADED, blank)");
    expect(parts).toContain("bottom: ● held-out truth (real observation, withheld from the model)");
  });

  it("names the predictor in an error map, and marks demo data", () => {
    const parts = stripParts({ ...BASE, demo: true, view: "error", error: { pred: "baseline", signed: true } });
    expect(parts).toContain("DEMO DATA");
    expect(parts).toContain("Farnebäck flow minus held-out truth");
    expect(exportName({ ...BASE, demo: true })).toBe("sattsr_run-a_005_synthetic_DEMO.png");
  });
});
