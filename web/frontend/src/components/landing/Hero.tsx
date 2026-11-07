import { motion } from "framer-motion";
import heroObservation from "../../assets/landing/hero-observation.jpg";
import { usePrefersReducedMotion } from "../../hooks/useMediaQuery";
import {
  HERO_CTA_LABEL, HERO_HEADLINE, HERO_OBSERVATION_CAPTION, HERO_STATS, HERO_TAGLINE, HERO_TITLE,
} from "./content";

/**
 * Editorial hero: the real satellite observation is the dominant visual
 * element, not a decorative 3D globe. Left-aligned research identity over a
 * full-bleed real GOES-19 frame, a single primary action, and the hero's own
 * scientific metadata folded into the composition instead of three separate
 * stat tiles. See runs/goes19-holdout/frames/000.png (real, not synthetic).
 */
export function Hero() {
  const reducedMotion = usePrefersReducedMotion();

  return (
    <section className="hero">
      <div className="hero__image">
        <img src={heroObservation} alt="" />
      </div>

      <nav className="hero__nav">
        <h1 className="hero__wordmark">{HERO_TITLE}</h1>
        <a className="hero__nav-link" href="#reconstruction">Research</a>
      </nav>

      <motion.div
        className="hero__content"
        initial={reducedMotion ? false : { opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
      >
        <p className="hero__headline">{HERO_HEADLINE}</p>
        <p className="hero__tagline">{HERO_TAGLINE}</p>
        <a className="hero__cta" href="#reconstruction">{HERO_CTA_LABEL} &rarr;</a>
      </motion.div>

      <dl className="hero__meta">
        <div className="hero__meta-caption">
          <dt>Observation</dt>
          <dd className="mono">{HERO_OBSERVATION_CAPTION}</dd>
        </div>
        {HERO_STATS.map((stat) => (
          <div key={stat.label}>
            <dt>{stat.label}</dt>
            <dd className="mono">{stat.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
