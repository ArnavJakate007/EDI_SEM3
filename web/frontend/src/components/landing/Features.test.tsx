import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { FEATURES } from "./content";
import { Features } from "./Features";

class MockIntersectionObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
// @ts-expect-error -- test-only stub, not a full IntersectionObserver implementation
window.IntersectionObserver = MockIntersectionObserver;

test("renders every feature heading and number", () => {
  render(<Features />);
  for (const f of FEATURES) {
    expect(screen.getByRole("heading", { name: f.heading })).toBeTruthy();
    expect(screen.getByText(f.number)).toBeTruthy();
  }
});

test("alternates the image side by index", () => {
  render(<Features />);
  const cards = document.querySelectorAll(".feature-card");
  expect(cards[0]?.className).toContain("feature-card--image-right");
  expect(cards[1]?.className).toContain("feature-card--image-left");
});

test("the middle card (no specific photo) falls back to the ambient background", () => {
  render(<Features />);
  const cards = document.querySelectorAll(".feature-card");
  expect(cards[1]?.querySelector("img")).toBeNull();
  expect(cards[1]?.querySelector(".hero-static")).not.toBeNull();
  expect(cards[0]?.querySelector("img")).not.toBeNull();
});
