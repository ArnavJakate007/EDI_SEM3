// Pure playback logic, kept out of components so it can be unit-tested.

/** Selectable speeds, slowest first. 1x keeps the previous dashboard's 250 ms/frame. */
export const SPEEDS = [0.25, 0.5, 1, 1.5, 2] as const;
export const DEFAULT_SPEED_INDEX = 2;
export const BASE_FRAME_MS = 250;

/** How many frames either side of the cursor to keep decoded. */
export const PRELOAD_RADIUS = 10;
/** Decoded frames further than this from the cursor are released. */
export const RETAIN_RADIUS = 15;

export function clamp(value: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, value));
}

export function frameIntervalMs(speedIndex: number): number {
  return BASE_FRAME_MS / SPEEDS[clamp(speedIndex, 0, SPEEDS.length - 1)];
}

/** Indices to preload around `cursor`, nearest first so the next frames win the race. */
export function preloadOrder(cursor: number, count: number, radius = PRELOAD_RADIUS): number[] {
  const order: number[] = [];
  if (count <= 0) return order;
  const c = clamp(cursor, 0, count - 1);
  order.push(c);
  for (let d = 1; d <= radius; d += 1) {
    if (c + d < count) order.push(c + d);
    if (c - d >= 0) order.push(c - d);
  }
  return order;
}

/** The most recent observed (non-synthetic) index at or before `cursor`. */
export function latestObservedAtOrBefore(synthetic: boolean[], cursor: number): number {
  for (let i = Math.min(cursor, synthetic.length - 1); i >= 0; i -= 1) {
    if (!synthetic[i]) return i;
  }
  const first = synthetic.findIndex((s) => !s);
  return first >= 0 ? first : 0;
}

export type PlayerAction =
  | { kind: "toggle" }
  | { kind: "step"; delta: number }
  | { kind: "seek"; to: "first" | "last" }
  | { kind: "speed"; delta: 1 | -1 };

/** Map a keyboard event key to a player action, or null if the key is not ours. */
export function keyToAction(key: string): PlayerAction | null {
  switch (key) {
    case " ":
    case "Spacebar":
      return { kind: "toggle" };
    case "ArrowRight":
      return { kind: "step", delta: 1 };
    case "ArrowLeft":
      return { kind: "step", delta: -1 };
    case "PageDown":
      return { kind: "step", delta: 10 };
    case "PageUp":
      return { kind: "step", delta: -10 };
    case "Home":
      return { kind: "seek", to: "first" };
    case "End":
      return { kind: "seek", to: "last" };
    case "+":
    case "=":
      return { kind: "speed", delta: 1 };
    case "-":
    case "_":
      return { kind: "speed", delta: -1 };
    default:
      return null;
  }
}

/** Evenly spaced indices for a thumbnail strip that cannot show every frame. */
export function sampleIndices(count: number, max: number): number[] {
  if (count <= 0 || max <= 0) return [];
  if (count <= max) return Array.from({ length: count }, (_, i) => i);
  if (max === 1) return [0];
  return Array.from({ length: max }, (_, i) => Math.round((i * (count - 1)) / (max - 1)));
}

/*
 * The timeline gives every frame an equal slot. Ticks, labels, thumbnails and the
 * playhead all sit at slot centres, so the tracks stay aligned however many
 * thumbnails are sampled, and a click anywhere in a slot selects that frame.
 */

/** Timeline x-position (0..1) to the frame whose slot contains it. */
export function indexAtFraction(fraction: number, count: number): number {
  if (count <= 1) return 0;
  return clamp(Math.floor(fraction * count), 0, count - 1);
}

/** Centre of frame `index`'s slot, as a 0..1 fraction of the track. */
export function slotCenter(index: number, count: number): number {
  return count <= 0 ? 0 : (index + 0.5) / count;
}

/** "2025-01-05T00:05:20+00:00" -> "2025-01-05 00:05:20Z" */
export function formatTimestamp(iso: string | undefined): string {
  if (!iso) return "";
  return iso.replace("T", " ").replace(/(\+00:00|Z)$/, "") + "Z";
}

/** "2025-01-05T00:05:20+00:00" -> "00:05" */
export function formatClock(iso: string | undefined): string {
  if (!iso) return "";
  const match = /T(\d{2}:\d{2})/.exec(iso);
  return match ? match[1] : iso;
}
