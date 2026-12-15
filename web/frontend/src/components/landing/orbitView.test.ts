import { describe, expect, it } from "vitest";
import { GEO_ORBIT_RADII } from "../../lib/geo";
import type { EarthMap } from "./earthMap";
import { FANI_BBOX } from "./faniTrack";
import { outline, paintGlobe, projectPoint, viewAt } from "./orbitView";

const INSAT_3DR = { lat: 0, lon: 74 };
const STAGE = { w: 1440, h: 900 };
const FRAME = { x: 692, y: 146, w: 684, h: 608 };

describe("the orbit's camera", () => {
  it("puts the point under it at the centre of the disc", () => {
    for (const cam of [INSAT_3DR, { lat: -10, lon: 35 }, { lat: 14, lon: 86 }]) {
      const p = projectPoint(cam.lat, cam.lon, cam);
      expect(p?.x).toBeCloseTo(0, 9);
      expect(p?.y).toBeCloseTo(0, 9);
    }
  });

  it("draws east to the right and north up", () => {
    const fani = projectPoint(16.65, 84.78, INSAT_3DR);
    expect(fani!.x).toBeGreaterThan(0);
    expect(fani!.y).toBeGreaterThan(0);
  });

  it("sees to 81.3 degrees from the sub-satellite point, as a geostationary camera does, and no farther", () => {
    const horizon = (Math.acos(1 / GEO_ORBIT_RADII) * 180) / Math.PI;
    expect(horizon).toBeCloseTo(81.3, 1);
    expect(projectPoint(0, 74 + horizon - 0.01, INSAT_3DR)!.x).toBeCloseTo(1, 4);
    expect(projectPoint(0, 74 + horizon + 0.01, INSAT_3DR)).toBeNull();
  });
});

describe("viewAt", () => {
  it("starts with the whole disc inside its window and on the stage", () => {
    const { cx, cy, r, window: win } = viewAt({ lat: -10, lon: 35 }, 0, STAGE, FRAME, FANI_BBOX);
    expect(win).toEqual({ x: cx - r, y: cy - r, w: 2 * r, h: 2 * r });
    expect(win.x + win.w).toBeLessThanOrEqual(STAGE.w);
    expect(win.y).toBeGreaterThan(0);
  });

  it("ends on the frame's box with the storm's extent as wide as it", () => {
    const view = viewAt(INSAT_3DR, 1, STAGE, FRAME, FANI_BBOX);
    expect(view.window).toEqual(FRAME);
    const [west, south, east, north] = FANI_BBOX, mid = (south + north) / 2;
    const left = projectPoint(mid, west, INSAT_3DR)!, right = projectPoint(mid, east, INSAT_3DR)!;
    expect((right.x - left.x) * view.r).toBeCloseTo(FRAME.w, 6);
    const centre = projectPoint(mid, (west + east) / 2, INSAT_3DR)!;
    expect(view.cx + centre.x * view.r).toBeCloseTo(FRAME.x + FRAME.w / 2, 6);
    expect(view.cy - centre.y * view.r).toBeCloseTo(FRAME.y + FRAME.h / 2, 6);
  });
});

describe("paintGlobe", () => {
  const map: EarthMap = { tex: new Uint8Array(64 * 32).fill(200), width: 64, height: 32 };
  const palette = Uint32Array.from({ length: 256 }, (_, g) => ((255 << 24) | (g << 16) | (g << 8) | g) >>> 0);
  const red = { width: 2, height: 2, data: new Uint8ClampedArray([255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255]) };
  const inset = { image: red as unknown as ImageData, bbox: FANI_BBOX };
  const paint = (alpha: number) => {
    const n = 101, out = new Uint32Array(n * n);
    const view = { cx: 50.5, cy: 50.5, r: 50, window: { x: 0, y: 0, w: n, h: n } };
    paintGlobe(out, n, n, view, INSAT_3DR, map, palette, inset, alpha);
    const at = (lat: number, lon: number) => {
      const p = projectPoint(lat, lon, INSAT_3DR)!;
      return out[Math.floor(50.5 - p.y * 50) * n + Math.floor(50.5 + p.x * 50)];
    };
    return { out, at };
  };

  it("leaves space transparent and lays the scan only where it was taken", () => {
    const { out, at } = paint(1);
    expect(out[0]).toBe(0);
    expect(at(14, 84.75)).toBe(0xff0000ff);                // red, untoned
    expect(at(-14, 84.75) & 255).toBe((at(-14, 84.75) >> 8) & 255);   // grey ground
  });

  it("shows no scan before it fades in", () => {
    const { at } = paint(0);
    expect(at(14, 84.75) & 255).toBe((at(14, 84.75) >> 8) & 255);
  });

  it("outlines the scan along its own parallels and meridians", () => {
    const view = viewAt(INSAT_3DR, 0, STAGE, FRAME, FANI_BBOX);
    expect(outline(FANI_BBOX, INSAT_3DR, view)).toHaveLength(48);
    expect(outline(FANI_BBOX, { lat: 0, lon: -120 }, view)).toEqual([]);      // round the far side
  });
});
