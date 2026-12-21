import { Link } from "react-router-dom";
import ctaBackdrop from "../../assets/landing/earth-earthrise-apollo8.jpg";
import { CTA_BODY, CTA_BUTTON_LABEL, CTA_HEADLINE, CTA_IMAGE_CREDIT, CTA_SECONDARY_LABEL } from "./content";

// Illustrative Earth photography closing the page: "Earthrise" (Apollo 8, 1968,
// NASA, public domain), toned as moonlight. Not a SATTSR observation or output;
// see CTA_IMAGE_CREDIT for the on-page disclosure.
export function Cta() {
  return (
    <section className="cta">
      <div className="cta__backdrop moonlight">
        <img src={ctaBackdrop} alt="" aria-hidden="true" width={2000} height={2000} />
      </div>
      <div className="container cta__inner">
        <div className="cta__content">
          <h2>{CTA_HEADLINE}</h2>
          <p className="lead cta__body">{CTA_BODY}</p>
          <div className="cta__buttons">
            <Link to="/dashboard" className="button button--primary">{CTA_BUTTON_LABEL}</Link>
            <a href="https://github.com/ArnavJakate007/sattsr-thermal-interpolation" className="button button--secondary">
              {CTA_SECONDARY_LABEL}
            </a>
          </div>
        </div>
        <p className="cta__image-credit">{CTA_IMAGE_CREDIT}</p>
      </div>
    </section>
  );
}
