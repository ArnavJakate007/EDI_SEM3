// Image motion by block matching, used only by the demo provider. It measures how cloud features
// moved between two frames; it is NOT a wind retrieval and is never described as one.

import type { BBox, WindVector } from "../api/types";

export type BlockVector = { x: number; y: number; dx: number; dy: number };

/**
 * For each `block`×`block` tile of `a`, the integer shift within ±`search` px that best matches `b`
 * (minimum mean absolute difference). Low-texture tiles (std below `minStd` K) are skipped because
 * there is nothing to track in them.
 */
export function blockMatch(a: Float32Array, b: Float32Array, w: number, h: number, block = 16, search = 6, minStd = 1.5): BlockVector[] {
  const out: BlockVector[] = [];
  for (let y0 = search; y0 + block + search <= h; y0 += block) {
    for (let x0 = search; x0 + block + search <= w; x0 += block) {
      let n = 0, s = 0, ss = 0, bad = false;
      for (let y = y0; y < y0 + block && !bad; y++) for (let x = x0; x < x0 + block; x++) {
        const v = a[y * w + x];
        if (!Number.isFinite(v)) { bad = true; break; }
        n++; s += v; ss += v * v;
      }
      if (bad || Math.sqrt(Math.max(0, ss / n - (s / n) ** 2)) < minStd) continue;
      let best = Infinity, bdx = 0, bdy = 0;
      for (let dy = -search; dy <= search; dy++) for (let dx = -search; dx <= search; dx++) {
        let cost = 0;
        for (let y = y0; y < y0 + block; y += 2) for (let x = x0; x < x0 + block; x += 2) {
          const vb = b[(y + dy) * w + (x + dx)];
          cost += Number.isFinite(vb) ? Math.abs(a[y * w + x] - vb) : 50;
        }
        if (cost < best || (cost === best && dx * dx + dy * dy < bdx * bdx + bdy * bdy)) { best = cost; bdx = dx; bdy = dy; }
      }
      out.push({ x: x0 + block / 2, y: y0 + block / 2, dx: bdx, dy: bdy });
    }
  }
  return out;
}

const R_EARTH_KM = 6371.0088;

/**
 * Pixel displacement over `dtSeconds` to an apparent motion vector in m/s at the tile's latitude.
 * Rows run north→south, so +dy is southward. `direction` follows the backend's convention: the
 * bearing the motion comes FROM, degrees clockwise from north.
 */
export function toVector(v: BlockVector, w: number, h: number, bbox: BBox, dtSeconds: number): WindVector {
  const [minLon, minLat, maxLon, maxLat] = bbox;
  const degX = (maxLon - minLon) / w, degY = (maxLat - minLat) / h;
  const lat = maxLat - (v.y + 0.5) * degY, lon = minLon + (v.x + 0.5) * degX;
  const kmPerDeg = (Math.PI / 180) * R_EARTH_KM;
  const u = (v.dx * degX * kmPerDeg * Math.cos((lat * Math.PI) / 180) * 1000) / dtSeconds;
  const vn = (-v.dy * degY * kmPerDeg * 1000) / dtSeconds;
  const speed = Math.hypot(u, vn);
  const to = (Math.atan2(u, vn) * 180) / Math.PI;
  const direction = speed > 0 ? (to + 180 + 360) % 360 : 0;
  return { lat, lon, u, v: vn, speed, direction };
}

/** Speed-weighted counts per compass sector of the bearing motion goes TOWARDS (easier to read on a map). */
export function rose(vectors: readonly WindVector[], sectors = 16): number[] {
  const out = new Array(sectors).fill(0);
  for (const v of vectors) {
    if (!(v.speed > 0)) continue;
    const towards = (v.direction + 180) % 360;
    out[Math.round(towards / (360 / sectors)) % sectors]++;
  }
  return out;
}
