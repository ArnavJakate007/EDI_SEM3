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

export function Landing() {
  useForceDarkTheme();

  return (
    <div className="landing">
      <Hero />
      <DisasterStory />
      <ObservationGap />
      <ReconstructionDemo />
      <Architecture />
      <Evidence />
      <ResearchFindings />
      <Limitations />
      <Cta />
      <LandingFooter />
    </div>
  );
}
