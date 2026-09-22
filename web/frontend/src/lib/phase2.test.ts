import { describe, expect, it } from "vitest";
import { COLORMAPS, colorize, cssAt, lut } from "./colormaps";
import { absError, difference, parseField, regionError, regionStats, valueAt } from "./fields";
import { clampView, fitView, pixelAt, visibleRect, zoomAt } from "./view";

// jsdom lacks ImageData; a minimal stand-in with the same shape is enough here.
if (typeof globalThis.ImageData === "undefined") {
  class ImageDataShim {
    data: Uint8ClampedArray; width: number; height: number;
    constructor(w: number, h: number) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); }
  }
  (globalThis as unknown as { ImageData: unknown }).ImageData = ImageDataShim;
}

describe("colormaps", () => {
  it("reproduces viridis endpoints exactly", () => {
    expect(cssAt("viridis", 0)).toBe("rgb(68, 1, 84)");       // #440154
    expect(cssAt("viridis", 1)).toBe("rgb(253, 231, 37)");    // #fde725
  });

  it("orients RdBu so warm anomalies are red", () => {
    const [lo, hi] = [lut("RdBu").slice(0, 3), lut("RdBu").slice(-3)];
    expect(lo[2]).toBeGreaterThan(lo[0]);   // t=0 (negative) -> blue
    expect(hi[0]).toBeGreaterThan(hi[2]);   // t=1 (positive) -> red
  });

  it("offers only the four perceptually-uniform maps", () => {
    expect(COLORMAPS.map((c) => c.id)).toEqual(["viridis", "inferno", "RdBu", "RdYlGn"]);
  });

  it("fades small magnitudes so an overlay marks where the error is", () => {
    const seq = colorize(new Float32Array([0, 5, 10]), 3, 1, "viridis", 0, 10, 0);
    expect([seq.data[3], seq.data[7], seq.data[11]]).toEqual([0, 128, 255]);
    // Signed errors fade from zero in both directions.
    const signed = colorize(new Float32Array([-10, 0, 10]), 3, 1, "RdBu", -10, 10, 0);
    expect([signed.data[3], signed.data[7], signed.data[11]]).toEqual([255, 0, 255]);
  });

  it("clamps out-of-range values and makes NaN transparent", () => {
    const img = colorize(new Float32Array([-5, 0, 10, 99, NaN]), 5, 1, "viridis", 0, 10);
    const alpha = [3, 7, 11, 15, 19].map((i) => img.data[i]);
    expect(alpha).toEqual([255, 255, 255, 255, 0]);
    expect(Array.from(img.data.slice(0, 3))).toEqual(Array.from(img.data.slice(4, 7)));   // -5 == vmin
    expect(Array.from(img.data.slice(12, 15))).toEqual(Array.from(img.data.slice(8, 11))); // 99 == vmax
  });
});

describe("fields", () => {
  const field = (vals: number[], w: number) =>
    parseField(new Float32Array(vals).buffer, `${vals.length / w},${w}`);

  it("indexes like NumPy's arr[row, col]", () => {
    const f = field([0, 1, 2, 10, 11, 12], 3);   // 2 rows x 3 cols
    expect(valueAt(f, 2, 1)).toBe(12);
    expect(valueAt(f, 0, 1)).toBe(10);
    expect(Number.isNaN(valueAt(f, 3, 0))).toBe(true);
  });

  it("rejects a body that does not match its declared shape", () => {
    expect(() => parseField(new Float32Array(5).buffer, "2,3")).toThrow();
    expect(() => parseField(new Float32Array(6).buffer, null)).toThrow();
  });

  it("differences propagate NaN and take absolute error", () => {
    const a = field([1, 5, NaN], 3);
    const b = field([2, 3, 4], 3);
    expect(Array.from(difference(a, b).data).slice(0, 2)).toEqual([-1, 2]);
    expect(Number.isNaN(difference(a, b).data[2])).toBe(true);
    expect(Array.from(absError(a, b).data).slice(0, 2)).toEqual([1, 2]);
  });

  it("summarises a region and its error against truth", () => {
    const pred = field([1, 2, 3, 4], 2);
    const truth = field([1, 1, 1, NaN], 2);
    const s = regionStats(pred, { x0: 0, y0: 0, x1: 2, y1: 2 });
    expect(s).toEqual({ n: 4, mean: 2.5, min: 1, max: 4 });
    const e = regionError(pred, truth, { x0: 0, y0: 0, x1: 2, y1: 2 });
    expect(e.n).toBe(3);                              // the NaN pair is skipped
    expect(e.bias).toBeCloseTo(1, 10);               // (0 + 1 + 2) / 3
    expect(e.rmse).toBeCloseTo(Math.sqrt(5 / 3), 10);
  });
});

describe("synchronised view", () => {
  const W = 1125, H = 875;

  it("fits the whole image at zoom 1", () => {
    expect(visibleRect(fitView(W, H), W, H)).toEqual({ x: 0, y: 0, w: W, h: H });
  });

  it("keeps the point under the cursor fixed while zooming", () => {
    const v0 = fitView(W, H);
    const before = pixelAt(v0, 0.3, 0.6, W, H);
    const v1 = zoomAt(v0, 4, 0.3, 0.6, W, H);
    const after = pixelAt(v1, 0.3, 0.6, W, H);
    expect(Math.abs(after.x - before.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(1);
    expect(v1.zoom).toBe(4);
  });

  it("never lets the window leave the image", () => {
    const v = clampView({ zoom: 4, cx: -500, cy: 99999 }, W, H);
    const r = visibleRect(v, W, H);
    expect(r.x).toBeGreaterThanOrEqual(0);
    expect(r.y + r.h).toBeLessThanOrEqual(H + 1e-9);
  });

  it("clamps zoom to its limits", () => {
    expect(zoomAt(fitView(W, H), 0.1, 0.5, 0.5, W, H).zoom).toBe(1);
    expect(zoomAt(fitView(W, H), 1000, 0.5, 0.5, W, H).zoom).toBe(16);
  });
});
