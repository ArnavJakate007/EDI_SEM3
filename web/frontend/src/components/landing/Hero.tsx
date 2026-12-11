import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import heroEarth from "../../assets/landing/earth-blue-marble-apollo17.jpg";
import { usePrefersReducedMotion } from "../../hooks/useMediaQuery";
import { EarthGlobe } from "./EarthGlobe";
import {
  HERO_CTA_LABEL, HERO_HEADLINE, HERO_IMAGE_CREDIT, HERO_STATS, HERO_TAGLINE, HERO_TITLE,
} from "./content";

/**
 * The Earth photograph is illustrative (see HERO_IMAGE_CREDIT), not research
 * evidence, so it is toned as moonlight with the rest of the page's pictures.
 * EarthGlobe turns it once the page is idle; the photograph stays the first
 * paint and the reduced-motion view.
 * The real GOES-19 evidence lives in the observation-gap figure and the live
 * uncertainty heatmap further down.
 */
export function Hero() {
  const reducedMotion = usePrefersReducedMotion();

  return (
    <section className="hero">
      <div className="hero__image moonlight">
        <img src={heroEarth} alt="" width={1735} height={1800} fetchPriority="high" />
        <EarthGlobe />
      </div>

      <nav className="hero__nav container" aria-label="Landing">
        <h1 className="hero__wordmark">{HERO_TITLE}</h1>
        <a className="hero__nav-link" href="#methodology">Research</a>
      </nav>

      <div className="hero__body container">
        <motion.div
          className="hero__content"
          initial={reducedMotion ? false : { opacity: 0.6 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
        >
          <p className="hero__headline">{HERO_HEADLINE}</p>
          <p className="hero__tagline">{HERO_TAGLINE}</p>
          <Link className="button button--primary hero__cta" to="/dashboard">{HERO_CTA_LABEL}</Link>
        </motion.div>
      </div>

      <div className="hero__foot container">
        <dl className="hero__meta">
          {HERO_STATS.map((stat) => (
            <div key={stat.label}>
              <dt>{stat.label}</dt>
              <dd>{stat.value}</dd>
            </div>
          ))}
        </dl>
        <p className="hero__image-credit">{HERO_IMAGE_CREDIT}</p>
      </div>
    </section>
  );
}
