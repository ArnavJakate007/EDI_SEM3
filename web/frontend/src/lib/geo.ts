// Georeferencing helpers for the regular lat/lon grid the run products use.

export type BBox = [number, number, number, number]; // [minLon, minLat, maxLon, maxLat]

/**
 * Canvas pixel (x, y) to lat/lon at the pixel centre. Row 0 is the northern edge:
 * the product's latitude runs north to south, and the PNG is rendered in that order.
 */
export function pixelToLatLon(
  x: number, y: number, width: number, height: number, bbox: BBox,
): { lat: number; lon: number } {
  const [minLon, minLat, maxLon, maxLat] = bbox;
  const lon = minLon + ((x + 0.5) / width) * (maxLon - minLon);
  const lat = maxLat - ((y + 0.5) / height) * (maxLat - minLat);
  return { lat, lon };
}

/** Inverse of `pixelToLatLon`: where a coordinate lands on the frame, in pixels. */
export function latLonToPixel(
  lat: number, lon: number, width: number, height: number, bbox: BBox,
): { x: number; y: number } {
  const [minLon, minLat, maxLon, maxLat] = bbox;
  return {
    x: ((lon - minLon) / (maxLon - minLon)) * width - 0.5,
    y: ((maxLat - lat) / (maxLat - minLat)) * height - 0.5,
  };
}

const EARTH_RADIUS_KM = 6378.137;
const GEO_ORBIT_RADIUS_KM = 42164.0;
/** The geostationary orbit's radius in Earth radii: how far off its camera stands. */
export const GEO_ORBIT_RADII = GEO_ORBIT_RADIUS_KM / EARTH_RADIUS_KM;

/**
 * Earth-central angle (degrees) at which a geostationary satellite is seen at the
 * given satellite zenith angle. 80 degrees is the project's usable-disk limit.
 */
export function centralAngleForZenith(zenithDeg: number): number {
  const theta = (zenithDeg * Math.PI) / 180;
  const nadir = Math.asin((EARTH_RADIUS_KM / GEO_ORBIT_RADIUS_KM) * Math.sin(theta));
  return ((theta - nadir) * 180) / Math.PI;
}

/**
 * Outline of the region a geostationary satellite at `subLon` sees below
 * `zenithDeg`, as [lat, lon] pairs. Longitudes stay continuous around `subLon`
 * (they may exceed +/-180) so the ring does not tear at the antimeridian.
 */
export function footprintRing(subLon: number, zenithDeg = 80, stepDeg = 5): Array<[number, number]> {
  const d = (centralAngleForZenith(zenithDeg) * Math.PI) / 180;
  const ring: Array<[number, number]> = [];
  for (let b = 0; b <= 360; b += stepDeg) {
    const brg = (b * Math.PI) / 180;
    // Destination from (0, subLon): the sub-satellite point is on the equator.
    const lat = Math.asin(Math.sin(d) * Math.cos(brg));
    const dLon = Math.atan2(Math.sin(brg) * Math.sin(d), Math.cos(d));
    ring.push([(lat * 180) / Math.PI, subLon + (dLon * 180) / Math.PI]);
  }
  return ring;
}

/** Great-circle angular distance in degrees between two [lat, lon] points. */
export function angularDistance(a: [number, number], b: [number, number]): number {
  const r = Math.PI / 180;
  const [la1, lo1, la2, lo2] = [a[0] * r, a[1] * r, b[0] * r, b[1] * r];
  const c = Math.sin(la1) * Math.sin(la2) + Math.cos(la1) * Math.cos(la2) * Math.cos(lo2 - lo1);
  return (Math.acos(Math.min(1, Math.max(-1, c))) * 180) / Math.PI;
}

export function formatLatLon(lat: number, lon: number): string {
  const ns = lat >= 0 ? "N" : "S";
  const ew = lon >= 0 ? "E" : "W";
  return `${Math.abs(lat).toFixed(2)}°${ns} ${Math.abs(lon).toFixed(2)}°${ew}`;
}
