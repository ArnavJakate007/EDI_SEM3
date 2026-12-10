// Small pure helpers shared by the landing page's scene, scroll mapping and tests.

export const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const easeOutCubic = (t: number) => 1 - Math.pow(1 - clamp(t), 3);
export const easeInOutCubic = (t: number) => { const x = clamp(t); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };

/** Where `x` sits inside [a, b], clamped to 0..1. */
export const progress = (x: number, a: number, b: number) => (b === a ? (x >= b ? 1 : 0) : clamp((x - a) / (b - a)));

export type ScrollState = {
  /** 0 at the top, 1 once the hero has scrolled away (≈ 1.1 viewports). */
  hero: number;
  /** 0 until the final section approaches, 1 when it fills the screen. */
  end: number;
};

/**
 * Maps the scroll position of the landing page to the two numbers the 3D scene cares about.
 * `scrollTop`, `viewport` and `scrollHeight` are in CSS pixels.
 */
export function scrollState(scrollTop: number, viewport: number, scrollHeight: number): ScrollState {
  const hero = progress(scrollTop, 0, viewport * 1.1);
  const endStart = Math.max(viewport * 1.1, scrollHeight - viewport * 2.3);
  const end = progress(scrollTop, endStart, scrollHeight - viewport * 1.05);
  return { hero, end };
}

/** Opacity of the fixed 3D canvas: full in the hero, gone through the middle, back for the finale. */
export function canvasOpacity(s: ScrollState): number {
  const heroFade = 1 - smoothstep(0.42, 1, s.hero);
  const endFade = smoothstep(0.1, 0.85, s.end);
  return Math.max(heroFade, endFade);
}

/** Progress of a tall section with a sticky stage: 0 when its top reaches the top, 1 when its bottom reaches the bottom. */
export function stickyProgress(sectionTop: number, sectionHeight: number, viewport: number): number {
  return progress(-sectionTop, 0, Math.max(1, sectionHeight - viewport));
}

/** The four phases of the observation-gap story, from its scroll progress. */
export type GapPhase = 0 | 1 | 2 | 3;
export function gapPhase(p: number): GapPhase {
  return p < 0.22 ? 0 : p < 0.5 ? 1 : p < 0.74 ? 2 : 3;
}
