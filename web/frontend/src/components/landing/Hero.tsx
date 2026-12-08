import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import heroEarth from "../../assets/landing/earth-blue-marble-apollo17.jpg";
import { usePrefersReducedMotion } from "../../hooks/useMediaQuery";
import {
  HERO_CTA_LABEL, HERO_HEADLINE, HERO_IMAGE_CREDIT, HERO_STATS, HERO_TAGLINE, HERO_TITLE,
} from "./content";

/**
 * Editorial hero: a genuine Earth-observation photograph as the dominant
 * visual, not a decorative 3D globe and not the repeated grayscale GOES-19
 * thermal-IR crops used everywhere else on this page -- this image is
 * explicitly illustrative (see HERO_IMAGE_CREDIT), establishing visual
 * context rather than standing in as research evidence. The real GOES-19
 * evidence lives in the observation-gap figure and the live uncertainty
 * heatmap further down the page.
 */
export function Hero() {
  const reducedMotion = usePrefersReducedMotion();

  return (
    <section className="hero">
      <div className="hero__image">
        <img src={heroEarth} alt="" />
      </div>

      <nav className="hero__nav">
        <h1 className="hero__wordmark">{HERO_TITLE}</h1>
        <a className="hero__nav-link" href="#methodology">Research</a>
      </nav>

      <motion.div
        className="hero__content"
        initial={reducedMotion ? false : { opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
      >
        <p className="hero__headline">{HERO_HEADLINE}</p>
        <p className="hero__tagline">{HERO_TAGLINE}</p>
        <Link className="hero__cta" to="/dashboard">{HERO_CTA_LABEL} &rarr;</Link>
      </motion.div>

      <dl className="hero__meta">
        {HERO_STATS.map((stat) => (
          <div key={stat.label}>
            <dt>{stat.label}</dt>
            <dd className="mono">{stat.value}</dd>
          </div>
        ))}
      </dl>
      <p className="hero__image-credit small">{HERO_IMAGE_CREDIT}</p>
    </section>
  );
}
