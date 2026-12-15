// Scientific colormaps for canvas overlays. These are data encodings, never UI
// chrome, and are deliberately NOT themed: they must stay perceptually uniform.
//
// Sources (all open): viridis and inferno are matplotlib's (CC0), RdBu and RdYlGn are
// ColorBrewer's (Apache-2.0), all via d3-scale-chromatic (ISC).

import {
  interpolateInferno, interpolateRdBu, interpolateRdYlGn, interpolateViridis,
} from "d3-scale-chromatic";

export type ColormapName = "viridis" | "inferno" | "RdBu" | "RdYlGn";

export const COLORMAPS: Array<{ id: ColormapName; label: string; diverging: boolean }> = [
  { id: "viridis", label: "Viridis", diverging: false },
  { id: "inferno", label: "Inferno", diverging: false },
  { id: "RdBu", label: "RdBu", diverging: true },
  { id: "RdYlGn", label: "RdYlGn", diverging: true },
];

const INTERPOLATORS: Record<ColormapName, (t: number) => string> = {
  viridis: interpolateViridis,
  inferno: interpolateInferno,
  // ColorBrewer's RdBu runs red -> blue as t goes 0 -> 1. Reversed so positive
  // differences (too warm) are red and negative (too cold) are blue, the usual
  // convention for temperature anomalies.
  RdBu: (t) => interpolateRdBu(1 - t),
  RdYlGn: interpolateRdYlGn,
};

export const LUT_SIZE = 256;
const cache = new Map<ColormapName, Uint8ClampedArray>();

function parseColor(css: string): [number, number, number] {
  const rgb = /rgb\((\d+),\s*(\d+),\s*(\d+)\)/.exec(css);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  const hex = /^#([0-9a-f]{6})$/i.exec(css);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  throw new Error(`unparseable colour ${css}`);
}

/** 256-entry RGB lookup table, built once per colormap. */
export function lut(name: ColormapName): Uint8ClampedArray {
  let table = cache.get(name);
  if (!table) {
    table = new Uint8ClampedArray(LUT_SIZE * 3);
    for (let i = 0; i < LUT_SIZE; i += 1) {
      const [r, g, b] = parseColor(INTERPOLATORS[name](i / (LUT_SIZE - 1)));
      table[i * 3] = r;
      table[i * 3 + 1] = g;
      table[i * 3 + 2] = b;
    }
    cache.set(name, table);
  }
  return table;
}

/** CSS colour at t in [0, 1] -- for legends drawn in the DOM. */
export function cssAt(name: ColormapName, t: number): string {
  const table = lut(name);
  const i = Math.round(Math.min(1, Math.max(0, t)) * (LUT_SIZE - 1)) * 3;
  return `rgb(${table[i]}, ${table[i + 1]}, ${table[i + 2]})`;
}

/**
 * Colour a scalar field. Values are clamped to [vmin, vmax]; NaN becomes fully
 * transparent so "no data" is never mistaken for a value.
 *
 * `fadeFrom` makes small magnitudes transparent: alpha ramps from 0 at that value
 * to 1 at the end of the scale. An error overlay needs this -- at a fixed 0-10 K
 * scale nearly every pixel is near zero, and a flat alpha would tint the whole
 * frame one colour instead of showing where the error actually is.
 */
export function colorize(
  values: Float32Array, width: number, height: number, name: ColormapName,
  vmin: number, vmax: number, fadeFrom?: number,
): ImageData {
  const table = lut(name);
  const out = new ImageData(width, height);
  const px = out.data;
  const span = vmax - vmin || 1;
  for (let i = 0; i < values.length; i += 1) {
    const v = values[i];
    const o = i * 4;
    if (!Number.isFinite(v)) {
      px[o + 3] = 0;
      continue;
    }
    const t = Math.min(1, Math.max(0, (v - vmin) / span));
    const k = Math.round(t * (LUT_SIZE - 1)) * 3;
    px[o] = table[k];
    px[o + 1] = table[k + 1];
    px[o + 2] = table[k + 2];
    if (fadeFrom === undefined) {
      px[o + 3] = 255;
    } else {
      const reach = Math.max(Math.abs(vmax - fadeFrom), Math.abs(vmin - fadeFrom)) || 1;
      px[o + 3] = Math.round(255 * Math.min(1, Math.abs(v - fadeFrom) / reach));
    }
  }
  return out;
}
