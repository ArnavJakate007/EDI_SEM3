import { motion } from "framer-motion";
import { usePrefersReducedMotion } from "../../hooks/useMediaQuery";
import { DISASTER_CARDS, DISASTER_INTRO } from "./content";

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
            {/* No real photo yet for this event -- see content.ts. A labelled
                placeholder, not a broken image or a stand-in from elsewhere. */}
            <div className="disaster-card__photo" aria-hidden="true">
              <span>Photo pending</span>
            </div>
            <h3>{card.place}</h3>
            <p>{card.caption}</p>
          </motion.div>
        ))}
      </div>
    </motion.section>
  );
}
