import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import ctaBackdrop from "../../assets/landing/recon-t2.jpg";
import { usePrefersReducedMotion } from "../../hooks/useMediaQuery";
import { CTA_BODY, CTA_BUTTON_LABEL, CTA_HEADLINE, CTA_SECONDARY_LABEL } from "./content";

// A real GOES-19 observation, not the hero's own globe/assets (the hero is
// out of scope for this redesign) -- muted and overlaid, atmospheric rather
// than another data presentation.
export function Cta() {
  const reducedMotion = usePrefersReducedMotion();

  return (
    <section className="cta">
      <div className={`cta__backdrop${reducedMotion ? " cta__backdrop--still" : ""}`}>
        <img src={ctaBackdrop} alt="" aria-hidden="true" />
      </div>
      <motion.h2
        initial={reducedMotion ? false : { opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.6 }}
      >
        {CTA_HEADLINE}
      </motion.h2>
      <motion.p
        className="cta__body muted"
        initial={reducedMotion ? false : { opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.6 }}
        transition={{ delay: reducedMotion ? 0 : 0.1 }}
      >
        {CTA_BODY}
      </motion.p>
      <motion.div
        className="cta__buttons"
        initial={reducedMotion ? false : { opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.6 }}
        transition={{ delay: reducedMotion ? 0 : 0.2 }}
      >
        <Link to="/dashboard" className="cta__button">{CTA_BUTTON_LABEL}</Link>
        <a href="https://github.com/ArnavJakate007/EDI_SEM3" className="cta__button cta__button--secondary">
          {CTA_SECONDARY_LABEL}
        </a>
      </motion.div>
    </section>
  );
}
