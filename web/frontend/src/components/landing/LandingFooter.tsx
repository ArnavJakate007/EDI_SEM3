import { HERO_TITLE } from "./content";

export function LandingFooter() {
  return (
    <footer className="landing-footer">
      <nav className="landing-footer__links">
        <a href="https://github.com/ArnavJakate007/EDI_SEM3">GitHub</a>
        <a href="/docs">Docs</a>
      </nav>
      <p className="landing-footer__wordmark">{HERO_TITLE.toUpperCase()}</p>
    </footer>
  );
}
