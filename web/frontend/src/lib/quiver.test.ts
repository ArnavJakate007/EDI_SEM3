import { describe, expect, it } from "vitest";
import { latLonToPixel, pixelToLatLon, type BBox } from "./geo";
import { drawQuiver } from "./quiver";

const BBOX: BBox = [-105, 10, -60, 45];

describe("lat/lon to pixel", () => {
  it("is the inverse of pixel to lat/lon", () => {
    for (const [x, y] of [[0, 0], [562, 437], [1124, 874]]) {
      const { lat, lon } = pixelToLatLon(x, y, 1125, 875, BBOX);
      const back = latLonToPixel(lat, lon, 1125, 875, BBOX);
      expect(back.x).toBeCloseTo(x, 6);
      expect(back.y).toBeCloseTo(y, 6);
    }
  });

  it("puts north at the top", () => {
    const north = latLonToPixel(44, -80, 1125, 875, BBOX);
    const south = latLonToPixel(12, -80, 1125, 875, BBOX);
    expect(north.y).toBeLessThan(south.y);
  });
});

describe("quiver", () => {
  /** A canvas stub that records the path it is asked to draw. */
  function stubContext() {
    const moves: Array<[number, number]> = [];
    const lines: Array<[number, number]> = [];
    return {
      calls: { moves, lines },
      ctx: {
        save() {}, restore() {}, beginPath() {}, stroke() {},
        moveTo(x: number, y: number) { moves.push([x, y]); },
        lineTo(x: number, y: number) { lines.push([x, y]); },
        strokeStyle: "", fillStyle: "", lineWidth: 0, lineCap: "butt",
      } as unknown as CanvasRenderingContext2D,
    };
  }

  it("draws one arrow per wind inside the frame", () => {
    const { ctx, calls } = stubContext();
    const winds = [
      { lat: 30, lon: -80, u: 10, v: 0, speed: 10, direction: 270 },
      { lat: 25, lon: -70, u: 0, v: 10, speed: 10, direction: 180 },
    ];
    const drawn = drawQuiver(ctx, winds, { bbox: BBOX, width: 1125, height: 875, colour: "#fff" });
    expect(drawn).toBe(2);
    expect(calls.moves.length).toBe(6);        // shaft + two barbs per arrow
  });

  it("points an eastward wind right and a northward wind up", () => {
    const { ctx, calls } = stubContext();
    drawQuiver(ctx, [{ lat: 30, lon: -80, u: 10, v: 0, speed: 10, direction: 270 }],
               { bbox: BBOX, width: 1125, height: 875, colour: "#fff" });
    const [start] = calls.moves;
    const [tip] = calls.lines;
    expect(tip[0]).toBeGreaterThan(start[0]);   // eastward: to the right
    expect(tip[1]).toBeCloseTo(start[1], 6);

    const second = stubContext();
    drawQuiver(second.ctx, [{ lat: 30, lon: -80, u: 0, v: 10, speed: 10, direction: 180 }],
               { bbox: BBOX, width: 1125, height: 875, colour: "#fff" });
    expect(second.calls.lines[0][1]).toBeLessThan(second.calls.moves[0][1]);  // northward: up
  });

  it("skips winds outside the frame", () => {
    const { ctx } = stubContext();
    const drawn = drawQuiver(ctx, [{ lat: 80, lon: 20, u: 5, v: 5, speed: 7, direction: 225 }],
                             { bbox: BBOX, width: 1125, height: 875, colour: "#fff" });
    expect(drawn).toBe(0);
  });
});
