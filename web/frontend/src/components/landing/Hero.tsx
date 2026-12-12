import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import heroEarth from "../../assets/landing/earth-blue-marble-apollo17.jpg";
import avif480 from "../../assets/landing/earth-blue-marble-apollo17-480.avif";
import avif800 from "../../assets/landing/earth-blue-marble-apollo17-800.avif";
import avif1200 from "../../assets/landing/earth-blue-marble-apollo17-1200.avif";
import avif1735 from "../../assets/landing/earth-blue-marble-apollo17-1735.avif";
import webp480 from "../../assets/landing/earth-blue-marble-apollo17-480.webp";
import webp800 from "../../assets/landing/earth-blue-marble-apollo17-800.webp";
import webp1200 from "../../assets/landing/earth-blue-marble-apollo17-1200.webp";
import webp1735 from "../../assets/landing/earth-blue-marble-apollo17-1735.webp";
import { usePrefersReducedMotion } from "../../hooks/useMediaQuery";
import { InPageLink } from "../InPageLink";
import { EarthGlobe } from "./EarthGlobe";
import {
  HERO_CTA_LABEL, HERO_HEADLINE, HERO_IMAGE_CREDIT, HERO_STATS, HERO_TAGLINE, HERO_TITLE,
} from "./content";

const AVIF = `${avif480} 480w, ${avif800} 800w, ${avif1200} 1200w, ${avif1735} 1735w`;
const WEBP = `${webp480} 480w, ${webp800} 800w, ${webp1200} 1200w, ${webp1735} 1735w`;
/** The widths .hero__image takes in landing.css, at its two breakpoints and above. */
const SIZES = "(max-width: 40rem) min(100vw, 36vh), (max-width: 60rem) min(100vw, 520px), min(88vh, 60vw, 1040px)";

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
        <picture>
          <source type="image/avif" srcSet={AVIF} sizes={SIZES} />
          <source type="image/webp" srcSet={WEBP} sizes={SIZES} />
          <img src={heroEarth} alt="" width={1735} height={1800} fetchPriority="high" />
        </picture>
        <EarthGlobe />
      </div>

      <nav className="hero__nav container" aria-label="Landing">
        <h1 className="hero__wordmark">{HERO_TITLE}</h1>
        <InPageLink className="hero__nav-link" targetId="methodology">Research</InPageLink>
      </nav>

      <div className="hero__body container" id="hero-content">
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
