// Keyless, offline basemap: Natural Earth 1:110m (public domain) via world-atlas
// (ISC). Replaces raster tile servers, which need an API key (CARTO) or forbid
// production traffic (openstreetmap.org), so the map makes no third-party requests.

import type { Feature, FeatureCollection, Geometry, MultiLineString } from "geojson";

export type Basemap = {
  land: FeatureCollection<Geometry> | Feature<Geometry>;
  borders: MultiLineString;
};

let cached: Promise<Basemap> | null = null;

/** Loaded on first use; the ~100 KB topology is split out of the main bundle. */
export function loadBasemap(): Promise<Basemap> {
  if (!cached) {
    cached = Promise.all([
      import("topojson-client"),
      import("world-atlas/countries-110m.json"),
    ]).then(([topo, atlas]) => {
      const topology = (atlas as { default?: unknown }).default ?? atlas;
      const t = topology as Parameters<typeof topo.feature>[0] & {
        objects: { land: Parameters<typeof topo.feature>[1]; countries: Parameters<typeof topo.mesh>[1] };
      };
      return {
        land: topo.feature(t, t.objects.land) as Basemap["land"],
        borders: topo.mesh(t, t.objects.countries, (a, b) => a !== b) as MultiLineString,
      };
    });
  }
  return cached;
}

/** Shift every longitude in a geometry by `dLon` degrees (for antimeridian copies). */
export function shiftLon<T>(geojson: T, dLon: number): T {
  if (dLon === 0) return geojson;
  const shift = (c: unknown): unknown =>
    Array.isArray(c) && typeof c[0] === "number"
      ? [(c[0] as number) + dLon, ...c.slice(1)]
      : Array.isArray(c) ? c.map(shift) : c;
  const walk = (g: unknown): unknown => {
    if (!g || typeof g !== "object") return g;
    const o = g as Record<string, unknown>;
    if ("coordinates" in o) return { ...o, coordinates: shift(o.coordinates) };
    if ("geometry" in o) return { ...o, geometry: walk(o.geometry) };
    if ("features" in o) return { ...o, features: (o.features as unknown[]).map(walk) };
    if ("geometries" in o) return { ...o, geometries: (o.geometries as unknown[]).map(walk) };
    return o;
  };
  return walk(geojson) as T;
}

/** Lat/lon lines every `step` degrees across [-540, 540] longitude. */
export function graticule(step = 10): Array<Array<[number, number]>> {
  const lines: Array<Array<[number, number]>> = [];
  for (let lon = -540; lon <= 540; lon += step) lines.push([[-85, lon], [85, lon]]);
  for (let lat = -80; lat <= 80; lat += step) lines.push([[lat, -540], [lat, 540]]);
  return lines;
}
