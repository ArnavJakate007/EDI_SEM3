// Procedural cloud layer for the hero globe. DECORATIVE: it is generated noise, not an observation of
// real clouds, and the page says so. 3D value noise is sampled on the sphere so the texture has no seam.

import { smoothstep } from "./math";

function hash3(x: number, y: number, z: number): number {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export function noise3(x: number, y: number, z: number): number {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), sz = fz * fz * (3 - 2 * fz);
  const c = (dx: number, dy: number, dz: number) => hash3(ix + dx, iy + dy, iz + dz);
  const x00 = c(0, 0, 0) + (c(1, 0, 0) - c(0, 0, 0)) * sx, x10 = c(0, 1, 0) + (c(1, 1, 0) - c(0, 1, 0)) * sx;
  const x01 = c(0, 0, 1) + (c(1, 0, 1) - c(0, 0, 1)) * sx, x11 = c(0, 1, 1) + (c(1, 1, 1) - c(0, 1, 1)) * sx;
  const y0 = x00 + (x10 - x00) * sy, y1 = x01 + (x11 - x01) * sy;
  return y0 + (y1 - y0) * sz;
}

export function fbm3(x: number, y: number, z: number, octaves = 5): number {
  let sum = 0, amp = 0.5, f = 1, norm = 0;
  for (let o = 0; o < octaves; o++) { sum += amp * noise3(x * f, y * f, z * f); norm += amp; amp *= 0.5; f *= 2.07; }
  return sum / norm;
}

/** Unit-sphere point for texture coordinates (u east from the antimeridian, v = 1 at the north pole), as in three.js' SphereGeometry. */
export function spherePoint(u: number, v: number): [number, number, number] {
  const phi = u * 2 * Math.PI, theta = (1 - v) * Math.PI;
  return [-Math.cos(phi) * Math.sin(theta), Math.cos(theta), Math.sin(phi) * Math.sin(theta)];
}

/** A tropical-cyclone-like vortex, to give the globe one recognisable weather system. */
const VORTEX = { lonDeg: 88, latDeg: 14, radius: 0.1 };

/** Cloud opacity (0..1) at texture coordinates (u, v). Bands follow the real circulation loosely: wet tropics, clear subtropics, stormy mid-latitudes. */
export function cloudAlpha(u: number, v: number): number {
  const [x, y, z] = spherePoint(u, v);
  const lat = Math.asin(y);                              // radians, +north
  const lon = (u - 0.5) * 2 * Math.PI;
  // Domain warp gives swirled rather than blobby structures.
  const wx = fbm3(x * 1.6 + 7.1, y * 1.6, z * 1.6, 3) - 0.5, wy = fbm3(x * 1.6, y * 1.6 + 3.3, z * 1.6, 3) - 0.5, wz = fbm3(x * 1.6, y * 1.6, z * 1.6 + 9.7, 3) - 0.5;
  const n = fbm3(x * 5.4 + wx * 2.2, y * 8.4 + wy * 2.2, z * 5.4 + wz * 2.2, 6);
  const a = Math.abs(lat);
  const wet = Math.exp(-((lat / 0.2) ** 2)) * 0.13 + Math.exp(-(((a - 0.95) / 0.22) ** 2)) * 0.1;
  const dry = Math.exp(-(((a - 0.45) / 0.16) ** 2)) * 0.09;
  const t = 0.545 - wet + dry;
  let alpha = smoothstep(t, t + 0.15, n);

  // Vortex: spiral arms around a cleared eye.
  const lat0 = (VORTEX.latDeg * Math.PI) / 180, lon0 = (VORTEX.lonDeg * Math.PI) / 180;
  const dx = (lon - lon0) * Math.cos(lat0), dy = lat - lat0;
  const d = Math.hypot(dx, dy);
  if (d < VORTEX.radius * 1.8) {
    const falloff = Math.exp(-((d / VORTEX.radius) ** 2));
    const arms = 0.5 + 0.5 * Math.sin(2.6 * Math.atan2(dy, dx) - 11 * d + 1.2);
    const swirl = smoothstep(0.35, 0.85, arms) * falloff;
    alpha = Math.max(alpha, swirl * 0.96);
    alpha *= smoothstep(0.012, 0.03, d); // the eye
  }
  return Math.min(1, alpha * 0.96);
}
