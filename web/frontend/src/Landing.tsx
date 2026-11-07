import { Architecture } from "./components/landing/Architecture";
import { Cta } from "./components/landing/Cta";
import { DisasterStory } from "./components/landing/DisasterStory";
import { Evidence } from "./components/landing/Evidence";
import { Hero } from "./components/landing/Hero";
import { LandingFooter } from "./components/landing/LandingFooter";
import { Limitations } from "./components/landing/Limitations";
import { ObservationGap } from "./components/landing/ObservationGap";
import { ReconstructionDemo } from "./components/landing/ReconstructionDemo";
import { ResearchFindings } from "./components/landing/ResearchFindings";
import { useForceDarkTheme } from "./hooks/useForceDarkTheme";

// Narrative order: hook, then show the model working immediately, then the
// problem it solves, then the mechanism, then the evidence, then what the
// evidence hasn't settled, then why it matters, then act.
export function Landing() {
  useForceDarkTheme();

  return (
    <div className="landing">
      <Hero />
      <ReconstructionDemo />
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
