// Raw brightness-temperature fields: parsing and statistics. NaN means "no data" everywhere.

export type Field = { data: Float32Array; width: number; height: number };
export type Rect = { x0: number; y0: number; x1: number; y1: number }; // x1/y1 exclusive

/**
 * Parse /field/{kind}: float32 little-endian K, row-major. The backend sends
 * `X-Field-Shape: "<rows>,<cols>"` (web/app.py frame_field).
 */
export function parseField(buffer: ArrayBuffer, shapeHeader: string | null): Field {
  const [height, width] = (shapeHeader ?? "").split(",").map(Number);
  if (!height || !width) throw new Error(`bad X-Field-Shape: ${shapeHeader}`);
  const data = new Float32Array(buffer.byteLength === width * height * 4 ? buffer : new ArrayBuffer(0));
  if (data.length !== width * height) throw new Error(`field has ${buffer.byteLength / 4} values, expected ${width}x${height}`);
  return { data, width, height };
}

export function valueAt(f: Field, x: number, y: number): number {
  if (x < 0 || y < 0 || x >= f.width || y >= f.height) return NaN;
  return f.data[y * f.width + x];
}

export function difference(a: Field, b: Field): Field {
  assertSame(a, b);
  const out = new Float32Array(a.data.length);
  for (let i = 0; i < out.length; i++) out[i] = a.data[i] - b.data[i];
  return { data: out, width: a.width, height: a.height };
}

export function absolute(f: Field): Field {
  const out = new Float32Array(f.data.length);
  for (let i = 0; i < out.length; i++) out[i] = Math.abs(f.data[i]);
  return { data: out, width: f.width, height: f.height };
}

function assertSame(a: Field, b: Field) {
  if (a.width !== b.width || a.height !== b.height) throw new Error("fields differ in shape");
}

export type ErrorStats = { n: number; mae: number; rmse: number; bias: number };

/** Error of `pred` against `truth` over a region (default: everything). Pixels with NaN in either are skipped. */
export function errorStats(pred: Field, truth: Field, r?: Rect): ErrorStats {
  assertSame(pred, truth);
  const { x0, y0, x1, y1 } = clampRect(r ?? { x0: 0, y0: 0, x1: pred.width, y1: pred.height }, pred);
  let n = 0, abs = 0, sq = 0, sum = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const e = pred.data[y * pred.width + x] - truth.data[y * truth.width + x];
      if (!Number.isFinite(e)) continue;
      n++; abs += Math.abs(e); sq += e * e; sum += e;
    }
  }
  return n === 0 ? { n: 0, mae: NaN, rmse: NaN, bias: NaN } : { n, mae: abs / n, rmse: Math.sqrt(sq / n), bias: sum / n };
}

export function clampRect(r: Rect, f: Field): Rect {
  const x0 = Math.max(0, Math.min(f.width, Math.floor(Math.min(r.x0, r.x1))));
  const x1 = Math.max(0, Math.min(f.width, Math.ceil(Math.max(r.x0, r.x1))));
  const y0 = Math.max(0, Math.min(f.height, Math.floor(Math.min(r.y0, r.y1))));
  const y1 = Math.max(0, Math.min(f.height, Math.ceil(Math.max(r.y0, r.y1))));
  return { x0, y0, x1, y1 };
}

export type Coverage = { valid: number; total: number; pct: number };
export function coverage(f: Field): Coverage {
  let valid = 0;
  for (let i = 0; i < f.data.length; i++) if (Number.isFinite(f.data[i])) valid++;
  return { valid, total: f.data.length, pct: (100 * valid) / f.data.length };
}

export const fmtK = (v: number, digits = 2) => (Number.isFinite(v) ? `${v.toFixed(digits)} K` : "—");
