import { motion } from "framer-motion";
import { usePrefersReducedMotion } from "../../hooks/useMediaQuery";
import { LIMITATIONS, LIMITATIONS_INTRO } from "./content";

export function Limitations() {
  const reducedMotion = usePrefersReducedMotion();

  return (
    <section className="limitations">
      <p className="label">{LIMITATIONS_INTRO.eyebrow}</p>
      <h2>{LIMITATIONS_INTRO.headline}</h2>
      <p className="limitations__body muted">{LIMITATIONS_INTRO.body}</p>

      <div className="limitations__matrix">
        {LIMITATIONS.map((item, index) => (
          <motion.details
            className="limitations__row"
            key={item.number}
            initial={reducedMotion ? false : { opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.4 }}
            transition={{ delay: reducedMotion ? 0 : index * 0.1 }}
          >
            <summary className="limitations__summary">
              <span className="limitations__number mono">{item.number}</span>
              <h3>{item.title}</h3>
              <span className="limitations__status">{item.status}</span>
            </summary>
            <div className="limitations__content">
              <p className="muted">{item.explanation}</p>
              <span className="limitations__doc mono small">{item.doc}</span>
            </div>
          </motion.details>
        ))}
      </div>
    </section>
  );
}
