import { Architecture } from "./components/landing/Architecture";
import { Cta } from "./components/landing/Cta";
import { DisasterStory } from "./components/landing/DisasterStory";
import { Evidence } from "./components/landing/Evidence";
import { Hero } from "./components/landing/Hero";
import { LandingFooter } from "./components/landing/LandingFooter";
import { Limitations } from "./components/landing/Limitations";
import { ObservationGap } from "./components/landing/ObservationGap";
import { ResearchFindings } from "./components/landing/ResearchFindings";
import { useForceDarkTheme } from "./hooks/useForceDarkTheme";

// Narrative order: hook, then the problem (why temporal resolution matters),
// then the mechanism, then the evidence, then what the evidence hasn't
// settled, then why it matters, then act. The interactive reconstruction
// experience (scrubbing, playback) lives in the dashboard, not as a second
// player here -- the landing page explains and shows evidence, it doesn't
// duplicate the tool.
export function Landing() {
  useForceDarkTheme();

  return (
    <div className="landing">
      <Hero />
      <ObservationGap />
      <Architecture />
      <Evidence />
      <ResearchFindings />
      <Limitations />
      <DisasterStory />
      <Cta />
      <LandingFooter />
    </div>
  );
}
