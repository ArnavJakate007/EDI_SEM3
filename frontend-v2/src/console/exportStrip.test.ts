import { describe, expect, it } from "vitest";
import { wrapStrip } from "./exportStrip";

const measure = (s: string) => s.length * 10; // a monospace font, 10 px a character
const PARTS = ["◇ SYNTHETIC · model output, not an observation", "DEMO DATA", "demo-holdout", "2000-01-01 01:15Z"];

describe("exported provenance strip never cuts a label", () => {
  it("stays on one line when the image is wide enough", () => {
    expect(wrapStrip(PARTS, 4000, measure)).toEqual([PARTS.join("  ·  ")]);
  });

  it.each([760, 500, 360, 200, 120])("fits a %d px image with nothing lost", (width) => {
    const lines = wrapStrip(PARTS, width, measure);
    for (const line of lines) expect(measure(line)).toBeLessThanOrEqual(width);
    expect(lines.some((l) => l.includes("DEMO DATA"))).toBe(true);
    const letters = (s: string) => s.replace(/[\s·]/g, "");
    expect(letters(lines.join(""))).toBe(letters(PARTS.join("")));
  });

  it("breaks a run id that is wider than the image rather than dropping it", () => {
    const id = "insat3dr_20250101_tir1_southasia_factor2_holdout";
    const lines = wrapStrip(["● OBSERVED", id], 150, measure);
    for (const line of lines) expect(measure(line)).toBeLessThanOrEqual(150);
    expect(lines.join("")).toContain("● OBSERVED");
    expect(lines.slice(1).join("")).toBe(id);
  });
});
