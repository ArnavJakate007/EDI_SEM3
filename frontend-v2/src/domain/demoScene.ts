// Procedural DEMO scene. Everything here is invented: it is not satellite data and not SatTSR
// output. It exists so the Console can be exercised and reviewed without a backend.
// The "model" in the demo is a plain cross-fade of the two bracketing observations; the
// "baseline" holds the previous observation. Both are deliberately naive stand-ins.

export const DEMO_W = 288;
export const DEMO_H = 224;
/** Obviously fictional epoch so a demo timestamp cannot pass for an observation. */
export const DEMO_EPOCH_MS = Date.UTC(2000, 0, 1, 0, 0, 0);
/** Demo bounding box (degrees); arbitrary. [minLon, minLat, maxLon, maxLat] */
export const DEMO_BBOX: [number, number, number, number] = [60, 5, 84, 24];

function hash(ix: number, iy: number, seed: number): number {
  let h = (ix * 374761393 + iy * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function vnoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy, seed), b = hash(ix + 1, iy, seed), c = hash(ix, iy + 1, seed), d = hash(ix + 1, iy + 1, seed);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

function fbm(x: number, y: number, seed: number, octaves = 4): number {
  let sum = 0, amp = 0.5, f = 1, norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += amp * vnoise(x * f, y * f, seed + o * 17);
    norm += amp; amp *= 0.5; f *= 2.03;
  }
  return sum / norm;
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// px/min, px/min, rad/min; `growth` (optional) makes the convective cells deepen and decay over time.
export type SceneParams = { seed: number; driftX: number; driftY: number; spin: number; growth?: number };
export const SCENE_A: SceneParams = { seed: 11, driftX: 0.34, driftY: -0.09, spin: 0.0011 };
export const SCENE_B: SceneParams = { seed: 47, driftX: -0.26, driftY: 0.12, spin: -0.0009 };
/** Faster, growing scene for the longer demo run, so per-frame error actually varies over the sequence. */
export const SCENE_C: SceneParams = { seed: 23, driftX: 0.22, driftY: 0.06, spin: 0.0012, growth: 0.9 };

/** The "true" scene at `tMin` minutes after the demo epoch, brightness temperature in K. */
export function sceneAt(tMin: number, p: SceneParams): Float32Array {
  const out = new Float32Array(DEMO_W * DEMO_H);
  const cx = DEMO_W / 2, cy = DEMO_H / 2;
  const ang = -p.spin * tMin, ca = Math.cos(ang), sa = Math.sin(ang);
  const cells = [0, 1, 2, 3].map((k) => ({
    x: 60 + 62 * k + p.driftX * tMin * 1.3, y: 62 + 34 * ((k * 3) % 4) + p.driftY * tMin * 1.3 + 8 * Math.sin(tMin / 55 + k),
    r: (7 + 1.6 * (k % 3)) * (1 + 0.35 * (p.growth ?? 0) * Math.sin(tMin / 70 + 1.7 * k)),
    depth: (40 + 4 * (k % 3)) * (1 + (p.growth ?? 0) * 0.5 * Math.sin(tMin / 70 + 1.7 * k)),
  }));
  for (let y = 0; y < DEMO_H; y++) {
    for (let x = 0; x < DEMO_W; x++) {
      const i = y * DEMO_W + x;
      if (x + y < 26) { out[i] = NaN; continue; } // no-data corner, like a sensor edge
      const dx = x - cx, dy = y - cy;
      const qx = ca * dx - sa * dy + cx - p.driftX * tMin, qy = sa * dx + ca * dy + cy - p.driftY * tMin;
      const density = fbm(qx * 0.03, qy * 0.03, p.seed);
      const cloud = smooth(0.48, 0.8, density);
      let bt = 290 + 5 * fbm(x * 0.05, y * 0.05, p.seed + 3) - 58 * Math.pow(cloud, 1.2);
      bt -= 9 * cloud * fbm(qx * 0.12, qy * 0.12, p.seed + 5); // cloud-top texture
      bt += (hash(x, y, p.seed + 9) - 0.5) * 0.7; // sensor-scale noise
      for (const c of cells) {
        const ragged = 0.75 + 0.5 * fbm(qx * 0.09, qy * 0.09, p.seed + 7);
        const d2 = (((x - c.x) ** 2 + (y - c.y) ** 2) / (c.r * c.r)) * ragged;
        if (d2 < 12) bt -= c.depth * Math.exp(-d2) * (0.35 + 0.65 * cloud);
      }
      out[i] = bt;
    }
  }
  return out;
}

export function crossFade(a: Float32Array, b: Float32Array, t: number): Float32Array {
  const out = new Float32Array(a.length);
  for (let i = 0; i < out.length; i++) out[i] = (1 - t) * a[i] + t * b[i];
  return out;
}
