import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { usePrefersReducedMotion } from "../../hooks/useMediaQuery";
import { CTA_BUTTON_LABEL, CTA_HEADLINE } from "./content";
import { HeroStatic } from "./HeroStatic";

export function Cta() {
  const reducedMotion = usePrefersReducedMotion();

  return (
    <section className="cta">
      <HeroStatic />
      <motion.h2
        initial={reducedMotion ? false : { opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.6 }}
      >
        {CTA_HEADLINE}
      </motion.h2>
      <motion.div
        initial={reducedMotion ? false : { opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.6 }}
        transition={{ delay: reducedMotion ? 0 : 0.15 }}
      >
        <Link to="/dashboard" className="cta__button">{CTA_BUTTON_LABEL}</Link>
      </motion.div>
    </section>
  );
}
