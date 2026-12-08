import { motion } from "framer-motion";
import { usePrefersReducedMotion } from "../../hooks/useMediaQuery";
import { FOOTER_ACKNOWLEDGEMENTS, FOOTER_DESCRIPTION, FOOTER_STATUS, HERO_TITLE } from "./content";

export function LandingFooter() {
  const reducedMotion = usePrefersReducedMotion();

  return (
    <footer className="landing-footer">
      <p className="landing-footer__description muted">{FOOTER_DESCRIPTION}</p>

      <nav className="landing-footer__links">
        <a href="https://github.com/ArnavJakate007/EDI_SEM3">GitHub</a>
        <a href="https://github.com/ArnavJakate007/EDI_SEM3/tree/main/docs">Documentation</a>
        <a href="https://github.com/ArnavJakate007/EDI_SEM3/blob/main/context.md">Methodology</a>
      </nav>

      <p className="landing-footer__status mono small">{FOOTER_STATUS}</p>
      <p className="landing-footer__acknowledgements small muted">{FOOTER_ACKNOWLEDGEMENTS}</p>

      <motion.p
        className="landing-footer__wordmark"
        initial={reducedMotion ? false : { opacity: 0, y: 24 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.4 }}
      >
        {HERO_TITLE.toUpperCase()}
      </motion.p>
    </footer>
  );
}
