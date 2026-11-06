import { Link } from "react-router-dom";
import { CTA_BUTTON_LABEL, CTA_HEADLINE } from "./content";
import { HeroStatic } from "./HeroStatic";

export function Cta() {
  return (
    <section className="cta">
      <HeroStatic />
      <h2>{CTA_HEADLINE}</h2>
      <Link to="/dashboard" className="cta__button">{CTA_BUTTON_LABEL}</Link>
    </section>
  );
}
