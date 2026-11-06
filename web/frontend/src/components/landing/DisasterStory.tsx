import { motion } from "framer-motion";
import assamPhoto1 from "../../assets/landing/disaster-assam.jpg";
import assamPhoto2 from "../../assets/landing/disaster-assam-2.jpg";
import himachalPhoto from "../../assets/landing/disaster-himachal.jpg";
import nepalPhoto1 from "../../assets/landing/disaster-nepal-1.jpg";
import nepalPhoto2 from "../../assets/landing/disaster-nepal-2.jpg";
import nepalPhoto3 from "../../assets/landing/disaster-nepal-3.jpg";
import { usePrefersReducedMotion } from "../../hooks/useMediaQuery";
import { DISASTER_CARDS, DISASTER_INTRO } from "./content";
import { DisasterCard } from "./DisasterCard";

// Matched to DISASTER_CARDS by index. More than one photo per place renders
// as a small prev/next carousel (DisasterCard) instead of a single image.
const PHOTOS = [
  [nepalPhoto1, nepalPhoto2, nepalPhoto3],
  [assamPhoto1, assamPhoto2],
  [himachalPhoto],
];

export function DisasterStory() {
  const reducedMotion = usePrefersReducedMotion();

  return (
    <motion.section
      className="disaster-story"
      initial={reducedMotion ? false : { opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.4 }}
    >
      <p className="label">{DISASTER_INTRO.eyebrow}</p>
      <h2>{DISASTER_INTRO.headline}</h2>
      <p className="disaster-story__body">{DISASTER_INTRO.body}</p>

      <div className="disaster-story__cards">
        {DISASTER_CARDS.map((card, index) => (
          <DisasterCard
            key={card.place}
            card={card}
            photos={PHOTOS[index % PHOTOS.length]}
            delay={index * 0.15}
            reducedMotion={reducedMotion}
          />
        ))}
      </div>
    </motion.section>
  );
}
