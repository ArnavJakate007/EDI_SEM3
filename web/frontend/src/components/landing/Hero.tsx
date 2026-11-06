import { motion, useScroll, useTransform } from "framer-motion";
import { Component, lazy, Suspense, useRef, type ReactNode } from "react";
import frameA from "../../assets/landing/frame-a.jpg";
import indiaIllustrative from "../../assets/landing/india-illustrative.jpg";
import { usePrefersReducedMotion } from "../../hooks/useMediaQuery";
import { hasWebGL, shouldShowGlobe } from "../../lib/webgl";
import {
  HERO_HEADLINE, HERO_SAMPLE_CAPTION_ILLUSTRATIVE, HERO_SAMPLE_CAPTION_REAL, HERO_STATS, HERO_TAGLINE,
  HERO_TITLE,
} from "./content";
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
  const heroRef = useRef<HTMLElement | null>(null);

  // Framer Motion owns this DOM text fade; GSAP/ScrollTrigger (inside Globe)
  // separately owns the 3D camera dolly -- the two never animate the same
  // property, per the design system's animation-ownership rule.
  const { scrollYProgress } = useScroll({ target: heroRef, offset: ["start start", "end start"] });
  const contentOpacity = useTransform(scrollYProgress, [0, 1], [1, 0]);
  const contentY = useTransform(scrollYProgress, [0, 1], [0, -80]);

  return (
    <section className="hero" ref={heroRef}>
      {/* The globe's own sizing is controlled by THIS wrapper's CSS (absolute,
          inset:0). The <Canvas> inside sets its own inline position:relative,
          which would fight an absolute layout applied directly to it. */}
      <div className="hero-globe">
        {showGlobe ? (
          <GlobeErrorBoundary>
            <Suspense fallback={<HeroStatic />}>
              <Globe heroRef={heroRef} />
            </Suspense>
          </GlobeErrorBoundary>
        ) : (
          <HeroStatic />
        )}
      </div>

      <motion.div
        className="hero__content"
        style={reducedMotion ? undefined : { opacity: contentOpacity, y: contentY }}
      >
        <div className="hero__text">
          <h1 className="hero__wordmark">{HERO_TITLE}</h1>
          <p className="hero__headline">{HERO_HEADLINE}</p>
          <p className="hero__tagline">{HERO_TAGLINE}</p>
        </div>

        <dl className="hero__stats">
          {HERO_STATS.map((stat) => (
            <div className="hero__stat" key={stat.label}>
              <dt className="hero__stat-label">{stat.label}</dt>
              <dd className="hero__stat-value">{stat.value}</dd>
            </div>
          ))}
        </dl>

        <div className="hero__samples">
          <figure>
            <img src={frameA} alt="" />
            <figcaption>{HERO_SAMPLE_CAPTION_REAL}</figcaption>
          </figure>
          <figure>
            <img src={indiaIllustrative} alt="" />
            <figcaption>{HERO_SAMPLE_CAPTION_ILLUSTRATIVE}</figcaption>
          </figure>
        </div>
      </motion.div>

      <span className="hero__scroll-cue" aria-hidden="true">Scroll</span>
    </section>
  );
}
