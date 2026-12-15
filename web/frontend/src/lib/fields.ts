// Raw brightness-temperature fields served by /frames/{i}/field/{kind}: float32
// little-endian Kelvin, row-major, NaN where there is no data.

/** Matches FIELD_KINDS in web/app.py. */
export type FieldKind = "model" | "variance" | "truth" | "farneback";

export type Field = { data: Float32Array; width: number; height: number };

/** Parse the endpoint's body + X-Field-Shape header ("H,W") into a Field. */
export function parseField(buffer: ArrayBuffer, shapeHeader: string | null): Field {
  const [height, width] = (shapeHeader ?? "").split(",").map(Number);
  if (!height || !width) throw new Error(`bad X-Field-Shape: ${shapeHeader}`);
  // Float32Array uses platform byte order; every browser platform is little-endian,
  // matching the server's "<f4". Guard anyway rather than silently misreading.
  if (new Uint8Array(new Uint16Array([1]).buffer)[0] !== 1) {
    throw new Error("big-endian platform: field decoding not supported");
  }
  const data = new Float32Array(buffer);
  if (data.length !== width * height) {
    throw new Error(`field has ${data.length} values, expected ${width}x${height}`);
  }
  return { data, width, height };
}

/** Value at (column x, row y) -- the same indexing NumPy uses for arr[y, x]. */
export function valueAt(field: Field, x: number, y: number): number {
  if (x < 0 || y < 0 || x >= field.width || y >= field.height) return NaN;
  return field.data[y * field.width + x];
}

/** Element-wise a - b (NaN wherever either is missing). */
export function difference(a: Field, b: Field): Field {
  if (a.width !== b.width || a.height !== b.height) throw new Error("field shape mismatch");
  const out = new Float32Array(a.data.length);
  for (let i = 0; i < out.length; i += 1) out[i] = a.data[i] - b.data[i];
  return { data: out, width: a.width, height: a.height };
}

/** Element-wise |a - b|. */
export function absError(a: Field, b: Field): Field {
  const d = difference(a, b);
  for (let i = 0; i < d.data.length; i += 1) d.data[i] = Math.abs(d.data[i]);
  return d;
}

export type Rect = { x0: number; y0: number; x1: number; y1: number }; // inclusive-exclusive

export type RegionStats = { n: number; mean: number; min: number; max: number };

/** Summary of the finite values inside a pixel rectangle. */
export function regionStats(field: Field, r: Rect): RegionStats {
  let n = 0, sum = 0, min = Infinity, max = -Infinity;
  for (let y = Math.max(0, r.y0); y < Math.min(field.height, r.y1); y += 1) {
    for (let x = Math.max(0, r.x0); x < Math.min(field.width, r.x1); x += 1) {
      const v = field.data[y * field.width + x];
      if (!Number.isFinite(v)) continue;
      n += 1; sum += v;
      if (v < min) min = v;
      if (v > max) max = v;
    }
  }
  return n ? { n, mean: sum / n, min, max } : { n: 0, mean: NaN, min: NaN, max: NaN };
}

/** RMSE and bias (mean of pred - truth) over a rectangle, finite pairs only. */
export function regionError(pred: Field, truth: Field, r: Rect): { rmse: number; bias: number; n: number } {
  let n = 0, se = 0, bias = 0;
  for (let y = Math.max(0, r.y0); y < Math.min(pred.height, r.y1); y += 1) {
    for (let x = Math.max(0, r.x0); x < Math.min(pred.width, r.x1); x += 1) {
      const i = y * pred.width + x;
      const d = pred.data[i] - truth.data[i];
      if (!Number.isFinite(d)) continue;
      n += 1; se += d * d; bias += d;
    }
  }
  return n ? { rmse: Math.sqrt(se / n), bias: bias / n, n } : { rmse: NaN, bias: NaN, n: 0 };
}

export function formatK(v: number, digits = 2): string {
  return Number.isFinite(v) ? `${v.toFixed(digits)} K` : "no data";
}
