/**
 * Fallback hero background: no WebGL, prefers-reduced-motion, or the Globe chunk
 * failed to load. A static radial field, no animation, no canvas.
 */
export function HeroStatic() {
  return <div className="hero-static" aria-hidden="true" />;
}
