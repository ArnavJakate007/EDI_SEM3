import { motion } from "framer-motion";
import assamPhoto from "../../assets/landing/disaster-assam.jpg";
import himachalPhoto from "../../assets/landing/disaster-himachal.jpg";
import nepalPhoto from "../../assets/landing/disaster-nepal.jpg";
import { usePrefersReducedMotion } from "../../hooks/useMediaQuery";
import { DISASTER_CARDS, DISASTER_INTRO } from "./content";

// Matched to DISASTER_CARDS by index.
const PHOTOS = [nepalPhoto, assamPhoto, himachalPhoto];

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
          <motion.div
            className="disaster-card"
            key={card.place}
            initial={reducedMotion ? false : { opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.4 }}
            transition={{ delay: reducedMotion ? 0 : index * 0.15 }}
          >
            <div className="disaster-card__photo">
              <img src={PHOTOS[index % PHOTOS.length]} alt={`${card.place} disaster aftermath`} />
            </div>
            <h3>{card.place}</h3>
            <p>{card.caption}</p>
          </motion.div>
        ))}
      </div>
    </motion.section>
  );
}
