import { describe, expect, it } from "vitest";
import { classificationWindow, classifyStack } from "./cloudClass";
import { colorize, irColor } from "./colormap";
import { crossFade, DEMO_H, DEMO_W, SCENE_A, sceneAt } from "./demoScene";
import { errorStats, parseField, valueAt } from "./field";
import { nearestFrame, neighbour, positions, stepIndex } from "./time";
import { baseScale, clampView, imageToScreen, initialView, pixelToLatLon, screenToImage, zoomAt } from "./view";

describe("timeline spacing is true to time", () => {
  const min = (m: number) => m * 60000;
  it("places frames in proportion to their timestamps, not their index", () => {
    expect(positions([0, min(15), min(30), min(90)])).toEqual([0, 1 / 6, 1 / 3, 1]);
  });
  it("nearestFrame follows time", () => {
    const t = [0, min(15), min(30), min(90)];
    expect(nearestFrame(t, 0.5)).toBe(2); // 45 min is closer to 30 than 90
    expect(nearestFrame(t, 0.8)).toBe(3);
  });
  it("handles a single frame and clamps out-of-range fractions", () => {
    expect(positions([5])).toEqual([0]);
    expect(nearestFrame([0, 10], 7)).toBe(1);
    expect(nearestFrame([], 0.5)).toBe(-1);
  });
  it("steps with and without looping", () => {
    expect(stepIndex(4, 5, 1, true)).toBe(0);
    expect(stepIndex(4, 5, 1, false)).toBe(4);
    expect(stepIndex(0, 5, -1, false)).toBe(0);
  });
  it("jumps between frames of the same provenance", () => {
    const f = [false, true, false, true, false].map((synthetic, i) => ({ t: i, synthetic }));
    expect(neighbour(f, 1, 1, false)).toBe(2);
    expect(neighbour(f, 0, -1, false)).toBeNull();
    expect(neighbour(f, 2, 1, true)).toBe(3);
  });
});

describe("cloud-class window never uses a synthetic frame (mirrors infer/frame_metadata)", () => {
  const flags = [false, true, true, true, false, true, false]; // factor 4 then factor 2
  it("an observed frame uses itself and its nearest observed neighbours", () => {
    expect(classificationWindow(flags, 4)).toEqual({ frames: [0, 4, 6], basis: "observed" });
  });
  it("a synthetic frame uses the observations that bracket it", () => {
    expect(classificationWindow(flags, 2)).toEqual({ frames: [0, 4], basis: "bracketing_observations" });
  });
  it("withholds the class with fewer than two observations", () => {
    expect(classificationWindow([false, true, true], 1)).toEqual({ frames: [], basis: "insufficient_observations" });
  });
  it("rejects an out-of-range index", () => {
    expect(() => classificationWindow(flags, 9)).toThrow(RangeError);
  });
  it("applies the documented thresholds", () => {
    const mk = (cloudy: number, deep: number) => {
      const a = new Float32Array(1000).fill(290);
      a.fill(260, 0, cloudy); a.fill(210, 0, deep);
      return a;
    };
    expect(classifyStack([mk(100, 0), mk(100, 0)])).toBe("clear"); // 10% < 15%
    expect(classifyStack([mk(300, 0), mk(300, 0)])).toBe("stratiform");
    expect(classifyStack([mk(300, 20), mk(300, 20)])).toBe("convective");
  });
});

describe("fields", () => {
  it("parses the backend body + X-Field-Shape (rows,cols)", () => {
    const buf = new Float32Array([1, 2, 3, 4, 5, 6]).buffer;
    const f = parseField(buf, "2,3");
    expect([f.height, f.width]).toEqual([2, 3]);
    expect(valueAt(f, 2, 1)).toBe(6);
    expect(valueAt(f, 3, 0)).toBeNaN();
  });
  it("rejects a malformed header or a size mismatch", () => {
    expect(() => parseField(new ArrayBuffer(8), null)).toThrow();
    expect(() => parseField(new ArrayBuffer(8), "2,3")).toThrow();
  });
  it("computes MAE, RMSE and bias in K, skipping NaN", () => {
    const a = { data: new Float32Array([1, 2, NaN, 4]), width: 2, height: 2 };
    const b = { data: new Float32Array([0, 4, 5, 4]), width: 2, height: 2 };
    const s = errorStats(a, b);
    expect(s.n).toBe(3);
    expect(s.mae).toBeCloseTo(1);
    expect(s.bias).toBeCloseTo(-1 / 3);
    expect(s.rmse).toBeCloseTo(Math.sqrt(5 / 3));
  });
  it("restricts statistics to a rectangle", () => {
    const a = { data: new Float32Array([0, 0, 9, 9]), width: 2, height: 2 };
    const b = { data: new Float32Array(4), width: 2, height: 2 };
    expect(errorStats(a, b, { x0: 0, y0: 0, x1: 2, y1: 1 }).mae).toBe(0);
    expect(errorStats(a, b, { x0: 0, y0: 1, x1: 2, y1: 2 }).mae).toBe(9);
  });
});

describe("colour", () => {
  it("matches the backend IR stops exactly at the knots", () => {
    expect(irColor(180)).toEqual([255, 0, 255]);
    expect(irColor(235)).toEqual([255, 255, 255]);
    expect(irColor(310)).toEqual([0, 0, 0]);
  });
  it("clamps outside the range and paints NaN as no-data", () => {
    expect(irColor(100)).toEqual(irColor(180));
    const px = colorize(new Float32Array([NaN]), "ir");
    expect([...px]).toEqual([20, 20, 30, 255]);
  });
});

describe("view maths", () => {
  const image = { w: 200, h: 100 }, box = { w: 400, h: 400 };
  it("fit shows the whole image, fill covers the box", () => {
    expect(baseScale(image, box, "fit")).toBe(2);
    expect(baseScale(image, box, "fill")).toBe(4);
  });
  it("screen/image conversions are inverses", () => {
    const v = { scale: 3, cx: 80, cy: 40 };
    const [sx, sy] = imageToScreen(v, box, 55, 20);
    const [ix, iy] = screenToImage(v, box, sx, sy);
    expect(ix).toBeCloseTo(55); expect(iy).toBeCloseTo(20);
  });
  it("zooming keeps the point under the cursor fixed", () => {
    const v = initialView(image, box, "fit");
    const before = screenToImage(v, box, 300, 150);
    const after = screenToImage(zoomAt(v, box, 300, 150, 2), box, 300, 150);
    expect(after[0]).toBeCloseTo(before[0]); expect(after[1]).toBeCloseTo(before[1]);
  });
  it("clamp keeps part of the image in view", () => {
    const v = clampView({ scale: 2, cx: 9999, cy: -9999 }, image, box, 0.5);
    expect(v.cx).toBeLessThan(2000); expect(v.cy).toBeGreaterThan(-2000);
  });
  it("row 0 is the northern edge", () => {
    const [lat0] = pixelToLatLon([60, 5, 84, 24], { w: 24, h: 19 }, 0, 0);
    const [lat1] = pixelToLatLon([60, 5, 84, 24], { w: 24, h: 19 }, 0, 18);
    expect(lat0).toBeGreaterThan(lat1);
    expect(lat0).toBeCloseTo(23.5);
  });
});

describe("demo scene", () => {
  it("is deterministic and keeps no-data where intended", () => {
    const a = sceneAt(30, SCENE_A), b = sceneAt(30, SCENE_A);
    expect(a).toEqual(b);
    expect(a.length).toBe(DEMO_W * DEMO_H);
    expect(Number.isNaN(a[0])).toBe(true);
  });
  it("stays inside physical IR range and moves in time", () => {
    const a = sceneAt(0, SCENE_A), b = sceneAt(60, SCENE_A);
    const fin = [...a].filter(Number.isFinite);
    expect(Math.min(...fin)).toBeGreaterThan(150);
    expect(Math.max(...fin)).toBeLessThan(310);
    expect(errorStats({ data: a, width: DEMO_W, height: DEMO_H }, { data: b, width: DEMO_W, height: DEMO_H }).mae).toBeGreaterThan(1);
  });
  it("a cross-fade of the bracketing frames has real error against the true midpoint", () => {
    const f = (d: Float32Array) => ({ data: d, width: DEMO_W, height: DEMO_H });
    const mid = errorStats(f(crossFade(sceneAt(0, SCENE_A), sceneAt(30, SCENE_A), 0.5)), f(sceneAt(15, SCENE_A)));
    expect(mid.mae).toBeGreaterThan(0.3);
  });
});

describe("backend base URL", () => {
  it("is same-origin by default and tolerates a trailing slash on a configured origin", async () => {
    const { joinBase } = await import("../api/base");
    expect(joinBase(undefined, "/api/runs")).toBe("/api/runs");
    expect(joinBase("", "/api/runs")).toBe("/api/runs");
    expect(joinBase("https://sattsr.example.org/", "/api/runs")).toBe("https://sattsr.example.org/api/runs");
    expect(joinBase("  http://127.0.0.1:8000// ", "/api/health")).toBe("http://127.0.0.1:8000/api/health");
  });
});

describe("colour map parity with the backend", () => {
  // The Console draws the backend's frame PNGs under this app's colour bar, so the stops must be the same ones.
  // Reads src/sattsr/viz/colormap.py when the repo is next to frontend-v2 (the glob is empty otherwise, and the test skips).
  const raw = import.meta.glob("../../../src/sattsr/viz/colormap.py", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
  const py = Object.values(raw)[0];
  it.skipIf(!py)("IR_STOPS, range and no-data colour equal sattsr/viz/colormap.py", async () => {
    const { IR_STOPS, IR_VMIN, IR_VMAX, NODATA } = await import("./colormap");
    const stops = [...py.matchAll(/\(\s*([\d.]+)\s*,\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)\s*\)/g)].map((m) => [Number(m[1]), [Number(m[2]), Number(m[3]), Number(m[4])]]);
    expect(stops.length).toBe(IR_STOPS.length);
    expect(IR_STOPS.map(([k, c]) => [k, [...c]])).toEqual(stops);
    expect(py).toMatch(new RegExp(`vmin: float = ${IR_VMIN}\\.0, vmax: float = ${IR_VMAX}\\.0`));
    expect(py).toContain(`NODATA_RGB: tuple[int, int, int] = (${NODATA.join(", ")})`);
  });
});
