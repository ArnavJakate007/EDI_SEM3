import { motion } from "framer-motion";
import { usePrefersReducedMotion } from "../../hooks/useMediaQuery";
import { HERO_TITLE } from "./content";

export function LandingFooter() {
  const reducedMotion = usePrefersReducedMotion();

  return (
    <footer className="landing-footer">
      <nav className="landing-footer__links">
        <a href="https://github.com/ArnavJakate007/EDI_SEM3">GitHub</a>
        <a href="https://github.com/ArnavJakate007/EDI_SEM3/tree/main/docs">Docs</a>
      </nav>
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
