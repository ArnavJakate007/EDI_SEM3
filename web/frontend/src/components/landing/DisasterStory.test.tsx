import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { DISASTER_CARDS, DISASTER_INTRO } from "./content";
import { DisasterStory } from "./DisasterStory";

class MockIntersectionObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
// @ts-expect-error -- test-only stub, not a full IntersectionObserver implementation
window.IntersectionObserver = MockIntersectionObserver;

test("renders the intro and every disaster card", () => {
  render(<DisasterStory />);
  expect(screen.getByRole("heading", { name: DISASTER_INTRO.headline })).toBeTruthy();
  expect(screen.getByText(DISASTER_INTRO.body)).toBeTruthy();
  for (const card of DISASTER_CARDS) {
    expect(screen.getByRole("heading", { name: card.place })).toBeTruthy();
    expect(screen.getByText(card.caption)).toBeTruthy();
  }
});
