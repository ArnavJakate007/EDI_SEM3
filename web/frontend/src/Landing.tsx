import { Architecture } from "./components/landing/Architecture";
import { Cta } from "./components/landing/Cta";
import { DisasterStory } from "./components/landing/DisasterStory";
import { Evidence } from "./components/landing/Evidence";
import { Hero } from "./components/landing/Hero";
import { LandingFooter } from "./components/landing/LandingFooter";
import { ReconstructionDemo } from "./components/landing/ReconstructionDemo";
import { ResearchFindings } from "./components/landing/ResearchFindings";
import { StorySection } from "./components/landing/StorySection";
import { PROBLEM, SOLUTION } from "./components/landing/content";
import { useForceDarkTheme } from "./hooks/useForceDarkTheme";

export function Landing() {
  useForceDarkTheme();

  return (
    <div className="landing">
      <Hero />
      <StorySection copy={PROBLEM} />
      <DisasterStory />
      <StorySection copy={SOLUTION} />
      <ReconstructionDemo />
      <Architecture />
      <Evidence />
      <ResearchFindings />
      <Cta />
      <LandingFooter />
    </div>
  );
}
