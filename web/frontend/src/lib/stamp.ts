/**
 * Provenance stamp drawn INTO the recorded pixels of a WebM, so the file keeps its
 * provenance when it leaves the page. The text comes from the frame actually on the
 * canvas -- never from a fixed run-level assumption -- so an observed frame is never
 * stamped synthetic or the other way round.
 */
export type StampInfo = { runId: string; timestamp: string | undefined; synthetic: boolean };

export function stampLines(info: StampInfo): { top: string; bottom: string; synthetic: boolean } {
  const time = info.timestamp
    ? info.timestamp.replace("T", " ").replace(/(\+00:00|Z)$/, "") + "Z"
    : "time unknown";
  return {
    top: `SatTSR · ${info.runId} · ${time}`,
    bottom: info.synthetic ? "SYNTHETIC — MODEL GENERATED" : "OBSERVED",
    synthetic: info.synthetic,
  };
}

export function drawStamp(ctx: CanvasRenderingContext2D, width: number, height: number, info: StampInfo) {
  const { top, bottom, synthetic } = stampLines(info);
  const size = Math.max(14, Math.round(height / 38));
  const pad = Math.round(size * 0.6);
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.font = `600 ${size}px "IBM Plex Mono", ui-monospace, Consolas, monospace`;
  ctx.textBaseline = "middle";
  const barH = size * 2 + pad * 2.4;
  ctx.fillStyle = "rgba(5, 8, 15, 0.82)";
  ctx.fillRect(0, height - barH, width, barH);
  if (synthetic) {
    // Dashed cyan rule, the same encoding as the on-screen provenance frame.
    ctx.strokeStyle = "#55C6DA";
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.moveTo(0, height - barH + 1.5);
    ctx.lineTo(width, height - barH + 1.5);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.fillStyle = "#E8EDF4";
  ctx.fillText(top, pad, height - barH + pad + size * 0.5 + 2);
  ctx.fillStyle = synthetic ? "#55C6DA" : "#E8EDF4";
  ctx.font = `700 ${size}px "IBM Plex Mono", ui-monospace, Consolas, monospace`;
  ctx.fillText(bottom, pad, height - pad - size * 0.5);
  ctx.restore();
}
