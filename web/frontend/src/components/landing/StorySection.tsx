import { motion } from "framer-motion";
import { usePrefersReducedMotion } from "../../hooks/useMediaQuery";
import type { StoryCopy } from "./content";

export function StorySection({ copy, zone }: { copy: StoryCopy; zone: "problem" | "solution" }) {
  const reducedMotion = usePrefersReducedMotion();

  return (
    <motion.section
      className="story-section"
      data-zone={zone}
      initial={reducedMotion ? false : { opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.4 }}
    >
      <p className="label">{copy.eyebrow}</p>
      <h2>{copy.headline}</h2>
      <p>{copy.body}</p>
    </motion.section>
  );
}
