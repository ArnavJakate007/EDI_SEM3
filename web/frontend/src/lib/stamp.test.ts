import { expect, test } from "vitest";
import { stampLines } from "./stamp";

test("an observed frame is stamped OBSERVED, never synthetic", () => {
  const s = stampLines({ runId: "run-a", timestamp: "2025-01-05T00:10:20+00:00", synthetic: false });
  expect(s.bottom).toBe("OBSERVED");
  expect(s.bottom).not.toMatch(/SYNTHETIC/);
  expect(s.top).toBe("SatTSR · run-a · 2025-01-05 00:10:20Z");
});

test("a synthetic frame carries the explicit model-generated label", () => {
  const s = stampLines({ runId: "run-a", timestamp: "2025-01-05T00:15:20Z", synthetic: true });
  expect(s.bottom).toBe("SYNTHETIC — MODEL GENERATED");
  expect(s.synthetic).toBe(true);
});

test("the stamp follows each frame's own flag", () => {
  const flags = [false, true, true, false];
  expect(flags.map((f) => stampLines({ runId: "r", timestamp: undefined, synthetic: f }).bottom))
    .toEqual(["OBSERVED", "SYNTHETIC — MODEL GENERATED", "SYNTHETIC — MODEL GENERATED", "OBSERVED"]);
});
