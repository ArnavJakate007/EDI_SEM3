// A named storm's best track, placed on the run's own frames. The track is the
// agency's 3-hourly record; between fixes the storm is placed by straight-line
// interpolation in time, which the dashboard says wherever it shows the result.

import type { StormFix } from "./api";
import { latLonToPixel, type BBox } from "./geo";

export type StormState = {
  lat: number;
  lon: number;
  windKt: number | null;
  pressureHpa: number | null;
  /** The grade in force: the one the latest fix at or before this time carried. */
  grade: string | null;
};

const ms = (iso: string) => Date.parse(iso);

function lerp(a: number, b: number, f: number): number {
  return a + (b - a) * f;
}

function lerpOrNull(a: number | null, b: number | null, f: number): number | null {
  return a == null || b == null ? null : lerp(a, b, f);
}

/** The storm at `iso`, between the two fixes that bracket it; null off the track. */
export function stormAt(track: StormFix[], iso: string | undefined): StormState | null {
  if (!iso || track.length === 0) return null;
  const at = ms(iso);
  if (!Number.isFinite(at)) return null;
  for (let i = 0; i < track.length; i++) {
    const a = track[i];
    const ta = ms(a.time);
    if (ta === at) {
      return { lat: a.lat, lon: a.lon, windKt: a.wind_kt, pressureHpa: a.pressure_hpa, grade: a.grade };
    }
    const b = track[i + 1];
    if (!b) break;
    const tb = ms(b.time);
    if (ta < at && at < tb) {
      const f = (at - ta) / (tb - ta);
      return {
        lat: lerp(a.lat, b.lat, f),
        lon: lerp(a.lon, b.lon, f),
        windKt: lerpOrNull(a.wind_kt, b.wind_kt, f),
        pressureHpa: lerpOrNull(a.pressure_hpa, b.pressure_hpa, f),
        grade: a.grade,
      };
    }
  }
  return null;
}

/** Signed hours from `fromIso` to `toIso`; positive when `toIso` is later. */
export function hoursBetween(fromIso: string, toIso: string): number {
  return (ms(toIso) - ms(fromIso)) / 3_600_000;
}

/** "25 h 15 min", "40 min": a duration in whole minutes, never negative. */
export function formatDuration(hours: number): string {
  const total = Math.max(0, Math.round(hours * 60));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

type DrawOptions = {
  bbox: BBox;
  width: number;
  height: number;
  /** The line and ring; a light ink so it reads over every IR enhancement colour. */
  colour: string;
  /** Drawn under the line so it also reads over the white cloud shield. */
  halo: string;
};

/**
 * The track as a line through its fixes (solid where the storm has been, dashed
 * where it is going), a dot at each fix, and a ring on the storm's place at this
 * frame. Sizes scale with the frame so a small grid and a full disk read alike.
 */
export function drawStormTrack(
  ctx: CanvasRenderingContext2D, track: StormFix[], now: StormState | null, iso: string | undefined,
  { bbox, width, height, colour, halo }: DrawOptions,
): void {
  if (track.length === 0) return;
  const unit = Math.max(0.75, width / 640);
  const px = (lat: number, lon: number) => latLonToPixel(lat, lon, width, height, bbox);
  const at = iso ? ms(iso) : Number.NaN;
  const past = track.filter((f) => !(ms(f.time) > at));
  const future = track.filter((f) => ms(f.time) > at);

  const stroke = (points: { x: number; y: number }[], dashed: boolean) => {
    if (points.length < 2) return;
    for (const [style, lw] of [[halo, 3.5 * unit], [colour, 1.5 * unit]] as const) {
      ctx.beginPath();
      points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.strokeStyle = style;
      ctx.lineWidth = lw;
      ctx.setLineDash(dashed ? [4 * unit, 3 * unit] : []);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  };

  const here = now ? px(now.lat, now.lon) : null;
  const pastPts = past.map((f) => px(f.lat, f.lon));
  const futurePts = future.map((f) => px(f.lat, f.lon));
  stroke(here ? [...pastPts, here] : pastPts, false);
  stroke(here ? [here, ...futurePts] : futurePts, true);

  for (const p of [...pastPts, ...futurePts]) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, 1.4 * unit, 0, Math.PI * 2);
    ctx.fillStyle = colour;
    ctx.strokeStyle = halo;
    ctx.lineWidth = unit;
    ctx.fill();
    ctx.stroke();
  }

  if (!here) return;
  const r = 11 * unit;
  for (const [style, lw] of [[halo, 3.5 * unit], [colour, 1.5 * unit]] as const) {
    ctx.beginPath();
    ctx.arc(here.x, here.y, r, 0, Math.PI * 2);
    // Four ticks outside the ring: the centre itself stays visible.
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      ctx.moveTo(here.x + dx * r, here.y + dy * r);
      ctx.lineTo(here.x + dx * (r + 5 * unit), here.y + dy * (r + 5 * unit));
    }
    ctx.strokeStyle = style;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}
