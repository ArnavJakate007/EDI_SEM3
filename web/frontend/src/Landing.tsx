import { Cta } from "./components/landing/Cta";
import { DisasterStory } from "./components/landing/DisasterStory";
import { Features } from "./components/landing/Features";
import { Hero } from "./components/landing/Hero";
import { LandingFooter } from "./components/landing/LandingFooter";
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
      <Features />
      <Cta />
      <LandingFooter />
    </div>
  );
}
