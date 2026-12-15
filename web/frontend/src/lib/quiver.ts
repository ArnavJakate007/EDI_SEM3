// Wind arrows drawn straight onto the frame canvas, so motion can be read against
// the cloud field that produced it.

import type { Wind } from "./api";
import { latLonToPixel, type BBox } from "./geo";

/** Frame pixels drawn per m/s. A 20 m/s wind then spans about 30 px. */
export const PIXELS_PER_MS = 1.5;

export type QuiverOptions = {
  bbox: BBox;
  width: number;
  height: number;
  colour: string;
  scale?: number;
  lineWidth?: number;
};

/**
 * Draw one arrow per wind, pointing the way the air moves. Returns how many were
 * drawn, so a caller can tell "no arrows" from "not loaded".
 */
export function drawQuiver(
  ctx: CanvasRenderingContext2D, winds: readonly Wind[], options: QuiverOptions,
): number {
  const { bbox, width, height, colour } = options;
  const scale = options.scale ?? PIXELS_PER_MS;
  ctx.save();
  ctx.strokeStyle = colour;
  ctx.fillStyle = colour;
  ctx.lineWidth = options.lineWidth ?? 2;
  ctx.lineCap = "round";

  let drawn = 0;
  for (const w of winds) {
    const { x, y } = latLonToPixel(w.lat, w.lon, width, height, bbox);
    if (x < 0 || y < 0 || x >= width || y >= height) continue;
    // Canvas y grows downward and v is northward, so the head flips sign.
    const dx = w.u * scale;
    const dy = -w.v * scale;
    const tipX = x + dx;
    const tipY = y + dy;
    const angle = Math.atan2(dy, dx);
    const head = Math.min(9, Math.max(3, Math.hypot(dx, dy) * 0.35));

    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(tipX, tipY);
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(tipX - head * Math.cos(angle - Math.PI / 6), tipY - head * Math.sin(angle - Math.PI / 6));
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(tipX - head * Math.cos(angle + Math.PI / 6), tipY - head * Math.sin(angle + Math.PI / 6));
    ctx.stroke();
    drawn += 1;
  }
  ctx.restore();
  return drawn;
}
