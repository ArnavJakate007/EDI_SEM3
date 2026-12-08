import { describe, expect, it } from "vitest";
import { angularDistance, centralAngleForZenith, footprintRing, pixelToLatLon, type BBox } from "./geo";

// The demo run's real extent.
const BBOX: BBox = [-105.02, 10.0, -60.0, 45.0];

describe("pixelToLatLon", () => {
  it("puts row 0 at the northern edge and column 0 at the western edge", () => {
    const nw = pixelToLatLon(0, 0, 1125, 875, BBOX);
    const se = pixelToLatLon(1124, 874, 1125, 875, BBOX);
    expect(nw.lat).toBeGreaterThan(se.lat);
    expect(nw.lon).toBeLessThan(se.lon);
    // Pixel centres sit half a cell inside the edges.
    expect(nw.lat).toBeCloseTo(45.0 - 0.02, 2);
    expect(nw.lon).toBeCloseTo(-105.02 + 0.02, 2);
    expect(se.lat).toBeCloseTo(10.0 + 0.02, 2);
  });
});

describe("coverage footprint", () => {
  it("matches the geostationary geometry at 80 degrees zenith", () => {
    // sin(nadir) = (6378.137 / 42164) * sin(80) -> nadir ~8.57, central angle ~71.4
    expect(centralAngleForZenith(80)).toBeCloseTo(71.43, 1);
    expect(centralAngleForZenith(0)).toBeCloseTo(0, 6);
  });

  it("is a closed ring at constant distance from the sub-satellite point", () => {
    const ring = footprintRing(-75.0);
    const [first, last] = [ring[0], ring[ring.length - 1]];
    expect(last[0]).toBeCloseTo(first[0], 9);
    expect(last[1]).toBeCloseTo(first[1], 9);
    for (const point of ring) {
      expect(angularDistance([0, -75.0], point)).toBeCloseTo(71.43, 1);
    }
  });

  it("keeps longitudes continuous across the antimeridian", () => {
    const ring = footprintRing(140.7);
    const lons = ring.map(([, lon]) => lon);
    expect(Math.max(...lons)).toBeGreaterThan(180);   // not wrapped to -150
    for (let i = 1; i < lons.length; i += 1) {
      expect(Math.abs(lons[i] - lons[i - 1])).toBeLessThan(20);
    }
  });
});
