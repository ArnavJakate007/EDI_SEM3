import { Component, lazy, Suspense, type ReactNode } from "react";
import { usePrefersReducedMotion } from "../../hooks/useMediaQuery";
import { hasWebGL, shouldShowGlobe } from "../../lib/webgl";
import { HERO_TAGLINE, HERO_TITLE } from "./content";
import { HeroStatic } from "./HeroStatic";

const Globe = lazy(() => import("./Globe"));

/** Catches a failed dynamic import of Globe (e.g. a flaky chunk fetch) so the hero
 * text stays visible instead of the whole page going blank. */
class GlobeErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? <HeroStatic /> : this.props.children;
  }
}

export function Hero() {
  const reducedMotion = usePrefersReducedMotion();
  const showGlobe = shouldShowGlobe(hasWebGL(), reducedMotion);

  return (
    <section className="hero">
      {showGlobe ? (
        <GlobeErrorBoundary>
          <Suspense fallback={<HeroStatic />}>
            <Globe />
          </Suspense>
        </GlobeErrorBoundary>
      ) : (
        <HeroStatic />
      )}
      <div className="hero__text">
        <h1>{HERO_TITLE}</h1>
        <p>{HERO_TAGLINE}</p>
      </div>
    </section>
  );
}
