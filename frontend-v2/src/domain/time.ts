// The timeline maps TIME to position, never index to position, so uneven spacing shows as uneven.

export type TimedFrame = { t: number; synthetic: boolean }; // t: ms since epoch

/** Position of each frame in [0,1], proportional to its timestamp. A single frame sits at 0. */
export function positions(times: readonly number[]): number[] {
  if (times.length === 0) return [];
  const t0 = times[0], span = times[times.length - 1] - t0;
  return times.map((t) => (span > 0 ? (t - t0) / span : 0));
}

/** Index of the frame nearest to a fraction of the timeline. */
export function nearestFrame(times: readonly number[], fraction: number): number {
  if (times.length === 0) return -1;
  const target = times[0] + Math.min(1, Math.max(0, fraction)) * (times[times.length - 1] - times[0]);
  let best = 0;
  for (let i = 1; i < times.length; i++) if (Math.abs(times[i] - target) < Math.abs(times[best] - target)) best = i;
  return best;
}

/** Smallest gap between consecutive frames, in minutes; used to size the ticks. */
export function minGapMinutes(times: readonly number[]): number {
  let m = Infinity;
  for (let i = 1; i < times.length; i++) m = Math.min(m, (times[i] - times[i - 1]) / 60000);
  return Number.isFinite(m) ? m : 0;
}

export const SPEEDS = [0.5, 1, 2, 4] as const;
/** Real milliseconds a frame stays on screen at 1x. */
export const BASE_FRAME_MS = 420;

export function stepIndex(index: number, count: number, delta: number, loop: boolean): number {
  const n = index + delta;
  if (n >= 0 && n < count) return n;
  return loop ? (n + count) % count : Math.min(count - 1, Math.max(0, n));
}

/** Previous / next frame with the given provenance (e.g. jump between observed frames). */
export function neighbour(frames: readonly TimedFrame[], index: number, dir: 1 | -1, synthetic: boolean): number | null {
  for (let i = index + dir; i >= 0 && i < frames.length; i += dir) if (frames[i].synthetic === synthetic) return i;
  return null;
}

export function utcLabel(ms: number, withDate = false): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, "0");
  const hm = `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
  return withDate ? `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${hm}Z` : `${hm}Z`;
}
