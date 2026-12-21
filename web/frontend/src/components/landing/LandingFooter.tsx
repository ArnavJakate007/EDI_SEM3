import { FOOTER_ACKNOWLEDGEMENTS, FOOTER_DESCRIPTION, FOOTER_STATUS, HERO_TITLE } from "./content";

export function LandingFooter() {
  return (
    <footer className="landing-footer">
      <div className="container">
        <p className="landing-footer__wordmark" aria-hidden="true">{HERO_TITLE.toUpperCase()}</p>

        <div className="landing-footer__grid">
          <p className="landing-footer__description">{FOOTER_DESCRIPTION}</p>

          <nav className="landing-footer__links" aria-label="Project">
            <a href="https://github.com/ArnavJakate007/sattsr-thermal-interpolation">GitHub</a>
            <a href="https://github.com/ArnavJakate007/sattsr-thermal-interpolation/tree/main/docs">Documentation</a>
            <a href="https://github.com/ArnavJakate007/sattsr-thermal-interpolation/blob/main/README.md">Methodology</a>
          </nav>
        </div>

        <div className="landing-footer__colophon">
          <p className="num">{FOOTER_STATUS}</p>
          <p>{FOOTER_ACKNOWLEDGEMENTS}</p>
        </div>
      </div>
    </footer>
  );
}
