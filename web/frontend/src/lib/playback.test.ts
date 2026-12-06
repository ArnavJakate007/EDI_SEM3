import { describe, expect, it } from "vitest";
import {
  SPEEDS, clamp, formatClock, formatTimestamp, frameIntervalMs, indexAtFraction, keyToAction,
  latestObservedAtOrBefore, preloadOrder, sampleIndices, slotCenter,
} from "./playback";

describe("preloadOrder", () => {
  it("covers +/-10 around the cursor, nearest first", () => {
    const order = preloadOrder(20, 100);
    expect(order[0]).toBe(20);
    expect(order.slice(1, 3)).toEqual([21, 19]);
    expect(new Set(order)).toEqual(new Set(Array.from({ length: 21 }, (_, i) => 10 + i)));
  });

  it("clips at the ends of the run", () => {
    expect(preloadOrder(0, 5)).toEqual([0, 1, 2, 3, 4]);
    expect(preloadOrder(4, 5).sort()).toEqual([0, 1, 2, 3, 4]);
  });

  it("is empty for an empty run", () => {
    expect(preloadOrder(0, 0)).toEqual([]);
  });
});

describe("latestObservedAtOrBefore", () => {
  const flags = [false, true, true, true, false, true];
  it("holds the last real observation through synthetic frames", () => {
    expect([0, 1, 2, 3, 4, 5].map((c) => latestObservedAtOrBefore(flags, c)))
      .toEqual([0, 0, 0, 0, 4, 4]);
  });
  it("falls forward to the first observation if the run starts synthetic", () => {
    expect(latestObservedAtOrBefore([true, false], 0)).toBe(1);
  });
});

describe("timeline slots", () => {
  it("maps every x in a slot to that slot's frame", () => {
    expect(indexAtFraction(0, 4)).toBe(0);
    expect(indexAtFraction(0.249, 4)).toBe(0);
    expect(indexAtFraction(0.25, 4)).toBe(1);
    expect(indexAtFraction(0.999, 4)).toBe(3);
    expect(indexAtFraction(1.2, 4)).toBe(3);
    expect(indexAtFraction(-0.3, 4)).toBe(0);
  });

  it("round-trips through slot centres", () => {
    for (const n of [1, 2, 11, 500]) {
      for (let i = 0; i < n; i += Math.max(1, Math.floor(n / 7))) {
        expect(indexAtFraction(slotCenter(i, n), n)).toBe(i);
      }
    }
  });
});

describe("sampleIndices", () => {
  it("returns every frame when they fit", () => {
    expect(sampleIndices(5, 10)).toEqual([0, 1, 2, 3, 4]);
  });
  it("spreads evenly and always includes both ends", () => {
    const s = sampleIndices(101, 5);
    expect(s).toEqual([0, 25, 50, 75, 100]);
  });
});

describe("keyboard", () => {
  it("maps the documented shortcuts", () => {
    expect(keyToAction(" ")).toEqual({ kind: "toggle" });
    expect(keyToAction("ArrowRight")).toEqual({ kind: "step", delta: 1 });
    expect(keyToAction("ArrowLeft")).toEqual({ kind: "step", delta: -1 });
    expect(keyToAction("PageDown")).toEqual({ kind: "step", delta: 10 });
    expect(keyToAction("PageUp")).toEqual({ kind: "step", delta: -10 });
    expect(keyToAction("Home")).toEqual({ kind: "seek", to: "first" });
    expect(keyToAction("End")).toEqual({ kind: "seek", to: "last" });
    expect(keyToAction("+")).toEqual({ kind: "speed", delta: 1 });
    expect(keyToAction("-")).toEqual({ kind: "speed", delta: -1 });
    expect(keyToAction("a")).toBeNull();
  });
});

describe("speed", () => {
  it("spans 0.25x to 2x with 1x at the previous dashboard's 250 ms", () => {
    expect(SPEEDS[0]).toBe(0.25);
    expect(SPEEDS[SPEEDS.length - 1]).toBe(2);
    expect(frameIntervalMs(SPEEDS.indexOf(1))).toBe(250);
    expect(frameIntervalMs(0)).toBe(1000);
    expect(frameIntervalMs(99)).toBe(125);
  });
  it("clamps", () => {
    expect(clamp(5, 0, 3)).toBe(3);
    expect(clamp(-1, 0, 3)).toBe(0);
  });
});

describe("formatting", () => {
  it("renders UTC timestamps with a Z suffix", () => {
    expect(formatTimestamp("2025-01-05T00:05:20+00:00")).toBe("2025-01-05 00:05:20Z");
    expect(formatClock("2025-01-05T00:05:20+00:00")).toBe("00:05");
  });
});
