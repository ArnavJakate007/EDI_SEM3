import { describe, expect, it } from "vitest";
import { ADVANTAGE_TAU_K, advantageMap, tileAt } from "./advantage";
import type { Field } from "./fields";

const T = 4;   // tile size used by these tests: a 4x4-pixel tile, easy to plant values in

function field(w: number, h: number, fill: (x: number, y: number) => number): Field {
  const data = new Float32Array(w * h);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) data[y * w + x] = fill(x, y);
  return { data, width: w, height: h };
}

/** Truth is 250 K everywhere; model and baseline errors are planted per tile. */
function planted(errModel: (tx: number) => number, errBase: (tx: number) => number, tiles = 5) {
  const w = T * tiles;
  const truth = field(w, T, () => 250);
  const model = field(w, T, (x) => 250 + errModel(Math.floor(x / T)));
  const base = field(w, T, (x) => 250 + errBase(Math.floor(x / T)));
  return { truth, model, base };
}

describe("advantageMap", () => {
  it("marks a tile where the model is known to be better", () => {
    const { truth, model, base } = planted(() => 0.1, () => 0.5);
    const m = advantageMap(model, truth, base, T);
    expect(m.tiles[0].state).toBe("model");
    expect(m.tiles[0].margin).toBeCloseTo(0.4, 3);
    expect(m.tiles[0].modelMae).toBeCloseTo(0.1, 3);
    expect(m.tiles[0].baselineMae).toBeCloseTo(0.5, 3);
    expect(m.tiles[0].n).toBe(T * T);
  });

  it("marks a tile where Farneback is known to be better", () => {
    const { truth, model, base } = planted(() => -0.6, () => 0.2);
    const m = advantageMap(model, truth, base, T);
    expect(m.tiles[0].state).toBe("baseline");
    expect(m.tiles[0].margin).toBeCloseTo(-0.4, 3);
  });

  it("uses MAE, so opposite-signed errors do not cancel", () => {
    const { truth, model, base } = planted(
      (tx) => (tx % 2 ? 0.3 : -0.3), () => 0.31);
    const m = advantageMap(model, truth, base, T);
    // |+-0.3| = 0.3 versus 0.31: margin 0.01 -> inside tau -> equal.
    expect(m.tiles[0].modelMae).toBeCloseTo(0.3, 3);
    expect(m.tiles[0].state).toBe("equal");
  });

  it("calls a tile within the neutral tolerance 'equal', on both sides, with the exact boundary", () => {
    // Margins: +0.03, -0.03 (inside tau); +0.07 and -0.07 (outside). tau = 0.05.
    const errs: Array<[number, number]> = [[0.20, 0.23], [0.23, 0.20], [0.20, 0.27], [0.27, 0.20]];
    const { truth, model, base } = planted((tx) => errs[tx][0], (tx) => errs[tx][1], 4);
    const m = advantageMap(model, truth, base, T);
    expect(ADVANTAGE_TAU_K).toBe(0.05);
    expect(m.tiles.map((t) => t.state)).toEqual(["equal", "equal", "model", "baseline"]);
    // Strictly greater than tau is required: a margin of exactly tau is still equal.
    const edge = planted(() => 0.25, () => 0.25 + 0.5, 1);   // margin 0.5 with tau 0.5
    expect(advantageMap(edge.model, edge.truth, edge.base, T, 0.5).tiles[0].state).toBe("equal");
    expect(advantageMap(edge.model, edge.truth, edge.base, T, 0.49).tiles[0].state).toBe("model");
  });

  it("ignores NaN pixels and averages only the valid ones", () => {
    const { truth, model, base } = planted(() => 0.1, () => 0.5, 1);
    // Poison half of the tile in the baseline and one pixel in the model.
    for (let i = 0; i < 8; i += 1) base.data[i] = NaN;
    model.data[15] = NaN;
    const m = advantageMap(model, truth, base, T);
    // Valid pixels: 16 - 8 (baseline NaN, indices 0-7) - 1 (model NaN, index 15) = 7.
    expect(m.tiles[0].n).toBe(7);
    expect(m.tiles[0].modelMae).toBeCloseTo(0.1, 3);
    expect(m.tiles[0].baselineMae).toBeCloseTo(0.5, 3);
    expect(m.tiles[0].state).toBe("model");
  });

  it("marks a tile with no valid samples invalid, and keeps it out of the shares", () => {
    const { truth, model, base } = planted((tx) => (tx === 1 ? NaN : 0.1), () => 0.5, 4);
    const m = advantageMap(model, truth, base, T);
    expect(m.tiles[1]).toMatchObject({ state: "invalid", n: 0 });
    expect(Number.isNaN(m.tiles[1].margin)).toBe(true);
    expect(m.validTiles).toBe(3);
    expect(m.shares.model).toBeCloseTo(1, 3);       // 3 of 3 valid tiles
    expect(m.shares.invalid).toBeCloseTo(0.25, 3);  // 1 of 4 tiles
  });

  it("an all-invalid frame has no winner at all", () => {
    const { truth, model, base } = planted(() => NaN, () => NaN, 2);
    const m = advantageMap(model, truth, base, T);
    expect(m.validTiles).toBe(0);
    expect(m.shares).toEqual({ model: 0, baseline: 0, equal: 0, invalid: 1 });
  });

  it("shares of the three valid states sum to one", () => {
    const { truth, model, base } = planted((tx) => [0.1, 0.5, 0.2, 0.2, 0.9][tx], (tx) => [0.5, 0.1, 0.22, 0.21, 0.1][tx]);
    const m = advantageMap(model, truth, base, T);
    expect(m.shares.model + m.shares.baseline + m.shares.equal).toBeCloseTo(1, 3);
    expect(m.shares.equal).toBeCloseTo(0.4, 3);
  });

  it("handles edge tiles smaller than the tile size", () => {
    const truth = field(10, 6, () => 250);
    const m = advantageMap(field(10, 6, () => 250.1), truth, field(10, 6, () => 250.5), T);
    expect(m.tilesX).toBe(3);
    expect(m.tilesY).toBe(2);
    expect(m.tiles[2].n).toBe(2 * 4);      // last column: 2 px wide x 4 tall
    expect(m.tiles[5].n).toBe(2 * 2);      // bottom-right corner
  });

  it("rejects mismatched shapes", () => {
    const a = field(8, 4, () => 0);
    expect(() => advantageMap(a, field(4, 4, () => 0), a, T)).toThrow(/shape/);
  });

  it("finds the tile under a pixel", () => {
    const { truth, model, base } = planted((tx) => (tx === 2 ? 0.1 : 0.4), () => 0.4);
    const m = advantageMap(model, truth, base, T);
    expect(tileAt(m, 9, 1)?.state).toBe("model");      // x=9 -> tile 2
    expect(tileAt(m, 1, 1)?.state).toBe("equal");
    expect(tileAt(m, -1, 0)).toBeNull();
    expect(tileAt(m, 0, 99)).toBeNull();
  });
});
