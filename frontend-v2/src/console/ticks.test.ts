import { describe, expect, it } from "vitest";
import { density, labelled } from "./ticks";

const run = (n: number, minutes = 15) => Array.from({ length: n }, (_, i) => Date.UTC(2025, 0, 1) + i * minutes * 60000);
const px = (times: number[], width: number, i: number) => ((times[i] - times[0]) / (times[times.length - 1] - times[0])) * width;

describe("timeline labels", () => {
  it("never puts two labels within 46 px, at any width or run length", () => {
    for (const n of [2, 9, 15, 49, 97, 400]) for (const width of [280, 360, 700, 1100, 1800]) for (const cur of [0, 1, Math.floor(n / 2), n - 1]) {
      const times = run(n), at = [...labelled(times, width, cur)].sort((a, b) => a - b).map((i) => px(times, width, i));
      for (let k = 1; k < at.length; k++) expect(at[k] - at[k - 1], `${n} frames, ${width}px, current ${cur}`).toBeGreaterThanOrEqual(45.9);
    }
  });
  it("always labels the current frame, and otherwise round clock times", () => {
    const times = run(49);
    const got = labelled(times, 360, 22);
    expect(got.has(22)).toBe(true);
    for (const i of got) if (i !== 22) expect((times[i] / 60000) % 60).toBe(0);
  });
  it("labels every frame when there is room", () => expect(labelled(run(5), 800, 0).size).toBe(5));
});

describe("timeline density", () => {
  it("thins the markers as the room per frame shrinks", () => {
    expect(density(15, 1300)).toBe("wide");
    expect(density(49, 700)).toBe("dense");
    expect(density(49, 360)).toBe("packed");
  });
});
