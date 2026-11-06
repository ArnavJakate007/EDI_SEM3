import { motion } from "framer-motion";
import { usePrefersReducedMotion } from "../../hooks/useMediaQuery";
import type { FeatureCopy } from "./content";
import { HeroStatic } from "./HeroStatic";

/** One full-screen feature card. `image` is optional — when a feature has no
 * specific photo to show (nothing to fake a picture of), it falls back to the
 * same ambient background the hero/CTA use, rather than a stretched placeholder. */
export function FeaturePanel({
  feature,
  image,
  imageSide,
}: {
  feature: FeatureCopy;
  image?: string;
  imageSide: "left" | "right";
}) {
  const reducedMotion = usePrefersReducedMotion();

  return (
    <motion.section
      className={`feature-card feature-card--image-${imageSide}`}
      initial={reducedMotion ? false : { opacity: 0, y: 32 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.3 }}
    >
      <div className="feature-card__text">
        <span className="feature-card__number">{feature.number}</span>
        <h3>{feature.heading}</h3>
        <p>{feature.body}</p>
      </div>
      <div className="feature-card__visual">
        {image ? <img src={image} alt="" /> : <HeroStatic />}
      </div>
    </motion.section>
  );
}
