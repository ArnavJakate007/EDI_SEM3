import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { PROBLEM } from "./content";
import { StorySection } from "./StorySection";

// jsdom has no IntersectionObserver; framer-motion's `whileInView` needs one to mount.
class MockIntersectionObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
// @ts-expect-error -- test-only stub, not a full IntersectionObserver implementation
window.IntersectionObserver = MockIntersectionObserver;

afterEach(() => {
  cleanup();
  // @ts-expect-error -- test-only cleanup of a test-only stub
  delete window.matchMedia;
});

test("renders eyebrow, headline and body", () => {
  render(<StorySection copy={PROBLEM} zone="problem" />);
  expect(screen.getByText(PROBLEM.eyebrow)).toBeTruthy();
  expect(screen.getByRole("heading", { name: PROBLEM.headline })).toBeTruthy();
  expect(screen.getByText(PROBLEM.body)).toBeTruthy();
});

test("renders immediately visible (no animated-in opacity) when reduced motion is set", () => {
  window.matchMedia = ((q: string) => ({
    matches: q.includes("reduce"),
    media: q,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
  render(<StorySection copy={PROBLEM} zone="problem" />);
  const section = screen.getByRole("heading", { name: PROBLEM.headline }).closest("section");
  expect(section?.getAttribute("style") ?? "").not.toContain("opacity: 0");
});
