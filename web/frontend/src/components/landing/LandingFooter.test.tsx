import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { HERO_TITLE } from "./content";
import { LandingFooter } from "./LandingFooter";

class MockIntersectionObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
// @ts-expect-error -- test-only stub, not a full IntersectionObserver implementation
window.IntersectionObserver = MockIntersectionObserver;

test("renders the outline wordmark and the repo link", () => {
  render(<LandingFooter />);
  expect(screen.getByText(HERO_TITLE.toUpperCase())).toBeTruthy();
  const repoLink = screen.getByRole("link", { name: /github/i });
  expect(repoLink.getAttribute("href")).toBe("https://github.com/ArnavJakate007/sattsr-thermal-interpolation");
});
