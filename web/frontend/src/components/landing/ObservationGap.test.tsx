import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { OBSERVATION_GAP, OBSERVATION_GAP_LABEL, RECONSTRUCTION_DEMO } from "./content";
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
  expect(screen.getByText(RECONSTRUCTION_DEMO.frames[0].timestamp)).toBeTruthy();
  expect(screen.getByText(RECONSTRUCTION_DEMO.frames[2].timestamp)).toBeTruthy();
  expect(screen.getByText("Observation A")).toBeTruthy();
  expect(screen.getByText("Observation B")).toBeTruthy();
});

test("does not reveal the synthetic frame between them", () => {
  render(<ObservationGap />);
  expect(screen.queryByText(RECONSTRUCTION_DEMO.frames[1].timestamp)).toBeNull();
  expect(screen.queryByText("Synthetic")).toBeNull();
  expect(screen.getByText(OBSERVATION_GAP_LABEL)).toBeTruthy();
});
