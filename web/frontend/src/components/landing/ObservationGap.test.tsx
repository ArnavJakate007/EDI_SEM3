import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { OBSERVATION_GAP, OBSERVATION_GAP_FRAMES, OBSERVATION_GAP_LABEL } from "./content";
import { ObservationGap } from "./ObservationGap";

class MockIntersectionObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
// @ts-expect-error -- test-only stub, not a full IntersectionObserver implementation
window.IntersectionObserver = MockIntersectionObserver;

afterEach(cleanup);

test("renders the headline and both real observed frames with their timestamps", () => {
  render(<ObservationGap />);
  expect(screen.getByRole("heading", { name: OBSERVATION_GAP.headline })).toBeTruthy();
  expect(screen.getByText(OBSERVATION_GAP_FRAMES.a.timestamp)).toBeTruthy();
  expect(screen.getByText(OBSERVATION_GAP_FRAMES.b.timestamp)).toBeTruthy();
  expect(screen.getByText("Observation A")).toBeTruthy();
  expect(screen.getByText("Observation B")).toBeTruthy();
});

test("does not reveal a synthetic frame between them", () => {
  render(<ObservationGap />);
  expect(screen.queryByText("Synthetic")).toBeNull();
  expect(screen.getByText(OBSERVATION_GAP_LABEL)).toBeTruthy();
});
