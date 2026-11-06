import { motion } from "framer-motion";
import { useState } from "react";
import type { DisasterCard as DisasterCardCopy } from "./content";

export function DisasterCard({
  card, photos, delay, reducedMotion,
}: {
  card: DisasterCardCopy;
  photos: string[];
  delay: number;
  reducedMotion: boolean;
}) {
  const [index, setIndex] = useState(0);
  const hasMultiple = photos.length > 1;

  return (
    <motion.div
      className="disaster-card"
      initial={reducedMotion ? false : { opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.4 }}
      transition={{ delay: reducedMotion ? 0 : delay }}
    >
      <div className="disaster-card__photo">
        <img src={photos[index]} alt={`${card.place} disaster aftermath, photo ${index + 1} of ${photos.length}`} />
        {hasMultiple && (
          <>
            <button
              type="button"
              className="disaster-card__nav disaster-card__nav--prev"
              aria-label="Previous photo"
              onClick={() => setIndex((i) => (i - 1 + photos.length) % photos.length)}
            >
              ←
            </button>
            <button
              type="button"
              className="disaster-card__nav disaster-card__nav--next"
              aria-label="Next photo"
              onClick={() => setIndex((i) => (i + 1) % photos.length)}
            >
              →
            </button>
            <span className="disaster-card__counter mono">{index + 1} / {photos.length}</span>
          </>
        )}
      </div>
      <h3>{card.place}</h3>
      <p>{card.caption}</p>
    </motion.div>
  );
}
