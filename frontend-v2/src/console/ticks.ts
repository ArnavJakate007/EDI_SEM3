/** Timeline density and labelling, so that a long run stays readable. */

export type Density = "wide" | "dense" | "packed";

/** How much room each frame has on the track; below 18 px the full-size markers would touch. */
export function density(frames: number, width: number): Density {
  const per = frames > 1 ? width / (frames - 1) : width;
  return per >= 18 ? "wide" : per >= 9 ? "dense" : "packed";
}

const STEPS = [5, 10, 15, 30, 60, 120, 180, 240, 360, 720, 1440]; // minutes
const SPACE = 52, CLEAR = 46; // px: between two labels, and around the current one

/** Which frames carry a time label: round clock times far enough apart, and always the current frame. */
export function labelled(times: readonly number[], width: number, current: number): Set<number> {
  const out = new Set<number>();
  if (!times.length) return out;
  const span = (times[times.length - 1] - times[0]) / 60000;
  const px = span > 0 ? width / span : 0;
  const at = (i: number) => (times[i] - times[0]) / 60000 * px;
  const step = STEPS.find((s) => s * px >= SPACE) ?? STEPS[STEPS.length - 1];
  times.forEach((t, i) => { if ((t / 60000) % step === 0 && (!out.size || at(i) - at(Math.max(...out)) >= SPACE - 1)) out.add(i); });
  if (!out.size) out.add(0);
  if (current >= 0 && current < times.length) {
    for (const i of [...out]) if (i !== current && Math.abs(at(i) - at(current)) < CLEAR) out.delete(i);
    out.add(current);
  }
  return out;
}
