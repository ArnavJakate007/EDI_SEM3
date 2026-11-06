import { Features } from "./components/landing/Features";
import { Hero } from "./components/landing/Hero";
import { StorySection } from "./components/landing/StorySection";
import { PROBLEM, SOLUTION } from "./components/landing/content";

export function Landing() {
  return (
    <main className="landing">
      <Hero />
      <StorySection copy={PROBLEM} />
      <StorySection copy={SOLUTION} />
      <Features />
    </main>
  );
}
