import { InPageLink } from "./components/InPageLink";
import { Architecture } from "./components/landing/Architecture";
import { Cta } from "./components/landing/Cta";
import { DisasterStory } from "./components/landing/DisasterStory";
import { Evidence } from "./components/landing/Evidence";
import { FaniCompare } from "./components/landing/FaniCompare";
import { Hero } from "./components/landing/Hero";
import { LandingFooter } from "./components/landing/LandingFooter";
import { Limitations } from "./components/landing/Limitations";
import { ObservationGap } from "./components/landing/ObservationGap";
import { OrbitToFani } from "./components/landing/OrbitToFani";
import { ResearchFindings } from "./components/landing/ResearchFindings";
import { useForceDarkTheme } from "./hooks/useForceDarkTheme";

// Narrative order: hook, then one real case (from orbit down to Cyclone Fani, and
// its reconstructed frame against the scan), then the problem in general, the
// mechanism, the evidence, what the evidence hasn't settled, why it matters, and
// act. The comparison is the one control taken from the dashboard; scrubbing and
// playback stay there, and the page links to that frame in it.
// Everything but the footer is the page's main landmark; the skip link passes
// the wordmark and nav and lands on the headline.
export function Landing() {
  useForceDarkTheme();

  return (
    <div className="landing">
      <InPageLink className="skip-link" targetId="hero-content">Skip to content</InPageLink>
      <main id="main" className="landing__main">
        <Hero />
        <OrbitToFani />
        <FaniCompare />
        <ObservationGap />
        <Architecture />
        <Evidence />
        <ResearchFindings />
        <Limitations />
        <DisasterStory />
        <Cta />
      </main>
      <LandingFooter />
    </div>
  );
}
