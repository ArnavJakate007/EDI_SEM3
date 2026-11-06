import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { DISASTER_CARDS, DISASTER_INTRO } from "./content";
import { DisasterStory } from "./DisasterStory";

class MockIntersectionObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
// @ts-expect-error -- test-only stub, not a full IntersectionObserver implementation
window.IntersectionObserver = MockIntersectionObserver;

afterEach(cleanup);

test("renders the intro and every disaster card", () => {
  render(<DisasterStory />);
  expect(screen.getByRole("heading", { name: DISASTER_INTRO.headline })).toBeTruthy();
  expect(screen.getByText(DISASTER_INTRO.body)).toBeTruthy();
  for (const card of DISASTER_CARDS) {
    expect(screen.getByRole("heading", { name: card.place })).toBeTruthy();
    expect(screen.getByText(card.caption)).toBeTruthy();
  }
});

test("the Nepal card's carousel advances through its three photos", () => {
  render(<DisasterStory />);
  expect(screen.getByText("1 / 3")).toBeTruthy();
  const [nextButton] = screen.getAllByRole("button", { name: "Next photo" });
  fireEvent.click(nextButton);
  expect(screen.getByText("2 / 3")).toBeTruthy();
});
