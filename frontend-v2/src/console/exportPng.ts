import { colorize, type Mapper } from "../domain/colormap";
import { exportName, stripParts, wrapStrip, type StripInfo } from "./exportStrip";

export type ExportScale = { mapper: Mapper; lo: number; hi: number; unit: string; symbol?: string };

/** The picture on the stage with what it is, and the colour scale it is read with, burned in underneath. */
export function exportPng(info: StripInfo, scale: ExportScale) {
  const stage = document.querySelector<HTMLElement>("[data-testid=viewport]");
  const src = stage?.querySelector("canvas");
  if (!stage || !src) return;
  if (info.compare?.placement === "side" && stage.dataset.stack !== undefined) info = { ...info, compare: { ...info.compare, placement: "stacked" } };
  // The stage canvas is in device pixels, so the strip is sized in the same units and stays legible.
  const dpr = src.clientWidth ? src.width / src.clientWidth : 1;
  const pad = 12 * dpr, lineHeight = 20 * dpr, legend = 28 * dpr;
  const font = `500 ${14 * dpr}px "IBM Plex Mono", monospace`;
  const out = document.createElement("canvas");
  const ctx = out.getContext("2d")!;
  ctx.font = font;
  const lines = wrapStrip(stripParts(info), src.width - 2 * pad, (s) => ctx.measureText(s).width);
  out.width = src.width; out.height = src.height + lines.length * lineHeight + 14 * dpr + legend;
  ctx.drawImage(src, 0, 0);

  // The swipe divider is part of the page, not of the canvas: without it the two halves could not be told apart.
  const split = stage.querySelector<HTMLElement>(".split");
  if (split) {
    const x = (split.offsetLeft + split.offsetWidth / 2) * dpr;
    ctx.fillStyle = "#fff"; ctx.fillRect(x - dpr, split.offsetTop * dpr, 2 * dpr, split.offsetHeight * dpr);
  }

  ctx.fillStyle = "#080c10"; ctx.fillRect(0, src.height, out.width, out.height - src.height);
  ctx.fillStyle = info.view === "frame" ? (info.synthetic ? "#f3b748" : "#62c9e8") : "#eef2f5";
  ctx.font = font; // resizing a canvas resets its context
  lines.forEach((line, k) => ctx.fillText(line, pad, src.height + 7 * dpr + (k + 0.75) * lineHeight));

  drawScale(ctx, scale, pad, src.height + 12 * dpr + lines.length * lineHeight, Math.min(out.width - 2 * pad, 360 * dpr), dpr);

  out.toBlob((b) => {
    if (!b) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(b); a.download = exportName(info);
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  });
}

function drawScale(ctx: CanvasRenderingContext2D, s: ExportScale, x: number, y: number, width: number, dpr: number) {
  // The colours span the range the legend states (σ is shorter than the error map's range, on the same colours).
  const [a, b] = s.mapper === "ir" ? [180, 310] : s.mapper === "signed" ? [-10, 10] : [0, 10];
  const ramp = Float32Array.from({ length: 256 }, (_, i) => a + ((b - a) * i) / 255);
  const strip = document.createElement("canvas");
  strip.width = 256; strip.height = 1;
  strip.getContext("2d")!.putImageData(new ImageData(colorize(ramp, s.mapper) as Uint8ClampedArray<ArrayBuffer>, 256, 1), 0, 0);
  ctx.font = `500 ${12 * dpr}px "IBM Plex Mono", monospace`;
  const lo = `${s.symbol ? `${s.symbol} ` : ""}${s.lo} ${s.unit}`, hi = `${s.hi} ${s.unit}`;
  const left = ctx.measureText(lo).width + 8 * dpr, right = ctx.measureText(hi).width + 8 * dpr;
  const bar = Math.max(20 * dpr, width - left - right);
  ctx.drawImage(strip, x + left, y + 3 * dpr, bar, 8 * dpr);
  ctx.strokeStyle = "#5b6675"; ctx.lineWidth = dpr; ctx.strokeRect(x + left, y + 3 * dpr, bar, 8 * dpr); // the dark end would vanish
  ctx.fillStyle = "#a9b6c9";
  ctx.fillText(lo, x, y + 11 * dpr);
  ctx.fillText(hi, x + width - right + 8 * dpr, y + 11 * dpr);
}
