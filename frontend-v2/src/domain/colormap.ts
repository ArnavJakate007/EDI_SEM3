// Colour mapping. IR_STOPS is copied from src/sattsr/viz/colormap.py so a field coloured here
// matches the backend's own frame PNGs (render_run_frames defaults: 180-310 K).

export const IR_VMIN = 180;
export const IR_VMAX = 310;
export const NODATA: readonly [number, number, number] = [20, 20, 30];

export const IR_STOPS: ReadonlyArray<readonly [number, readonly [number, number, number]]> = [
  [180, [255, 0, 255]],
  [195, [255, 90, 0]],
  [205, [255, 240, 0]],
  [215, [0, 220, 80]],
  [225, [0, 220, 255]],
  [235, [255, 255, 255]],
  [250, [200, 200, 200]],
  [273, [110, 110, 110]],
  [310, [0, 0, 0]],
];

/** Error magnitude: dark to bright. Deliberately not amber, which this app reserves for "synthetic". */
export const ABS_STOPS: ReadonlyArray<readonly [number, readonly [number, number, number]]> = [
  [0, [12, 14, 28]],
  [0.25, [52, 30, 110]],
  [0.5, [150, 40, 150]],
  [0.75, [238, 90, 150]],
  [1, [255, 236, 240]],
];

/** Signed difference: blue below, neutral at zero, red above. */
export const SIGNED_STOPS: ReadonlyArray<readonly [number, readonly [number, number, number]]> = [
  [0, [40, 90, 200]],
  [0.5, [236, 238, 240]],
  [1, [210, 50, 50]],
];

type Stops = ReadonlyArray<readonly [number, readonly [number, number, number]]>;

export function interpolate(stops: Stops, x: number): [number, number, number] {
  if (x <= stops[0][0]) return [...stops[0][1]];
  const last = stops[stops.length - 1];
  if (x >= last[0]) return [...last[1]];
  for (let i = 1; i < stops.length; i++) {
    const [x1, c1] = stops[i];
    if (x <= x1) {
      const [x0, c0] = stops[i - 1];
      const t = (x - x0) / (x1 - x0);
      return [c0[0] + (c1[0] - c0[0]) * t, c0[1] + (c1[1] - c0[1]) * t, c0[2] + (c1[2] - c0[2]) * t];
    }
  }
  return [...last[1]];
}

export function irColor(bt: number): [number, number, number] {
  if (!Number.isFinite(bt)) return [...NODATA];
  return interpolate(IR_STOPS, Math.min(IR_VMAX, Math.max(IR_VMIN, bt)));
}

export type Mapper = "ir" | "abs" | "signed";

const LUT_N = 1024;
const lutCache = new Map<string, Uint8ClampedArray>();

function lut(kind: Mapper): Uint8ClampedArray {
  const hit = lutCache.get(kind);
  if (hit) return hit;
  const out = new Uint8ClampedArray(LUT_N * 3);
  for (let i = 0; i < LUT_N; i++) {
    const f = i / (LUT_N - 1);
    const c = kind === "ir" ? irColor(IR_VMIN + f * (IR_VMAX - IR_VMIN)) : interpolate(kind === "abs" ? ABS_STOPS : SIGNED_STOPS, f);
    out[i * 3] = c[0];
    out[i * 3 + 1] = c[1];
    out[i * 3 + 2] = c[2];
  }
  lutCache.set(kind, out);
  return out;
}

/** Range each mapper spans: [value mapped to 0, value mapped to 1]. */
export const RANGES: Record<Mapper, readonly [number, number]> = {
  ir: [IR_VMIN, IR_VMAX],
  abs: [0, 10],
  signed: [-10, 10],
};

/** Colourise a field into RGBA. NaN becomes the no-data colour for every mapper. */
export function colorize(data: Float32Array, mapper: Mapper): Uint8ClampedArray {
  const table = lut(mapper);
  const [lo, hi] = RANGES[mapper];
  const out = new Uint8ClampedArray(data.length * 4);
  for (let i = 0; i < data.length; i++) {
    const v = data[i];
    let r: number, g: number, b: number;
    if (!Number.isFinite(v)) {
      [r, g, b] = NODATA;
    } else {
      const f = Math.min(1, Math.max(0, (v - lo) / (hi - lo)));
      const k = Math.round(f * (LUT_N - 1)) * 3;
      r = table[k]; g = table[k + 1]; b = table[k + 2];
    }
    out[i * 4] = r; out[i * 4 + 1] = g; out[i * 4 + 2] = b; out[i * 4 + 3] = 255;
  }
  return out;
}

/** CSS gradient for a colourbar, low value first. */
export function cssGradient(mapper: Mapper, direction = "to top", n = 24): string {
  const [lo, hi] = RANGES[mapper];
  const stops: string[] = [];
  for (let i = 0; i < n; i++) {
    const f = i / (n - 1);
    const c = mapper === "ir" ? irColor(lo + f * (hi - lo)) : interpolate(mapper === "abs" ? ABS_STOPS : SIGNED_STOPS, f);
    stops.push(`rgb(${c.map(Math.round).join(",")}) ${(f * 100).toFixed(1)}%`);
  }
  return `linear-gradient(${direction}, ${stops.join(", ")})`;
}
