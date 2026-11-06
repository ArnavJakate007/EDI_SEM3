import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { RECONSTRUCTION_DEMO } from "./content";
import { ReconstructionDemo } from "./ReconstructionDemo";

class MockIntersectionObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
// @ts-expect-error -- test-only stub, not a full IntersectionObserver implementation
window.IntersectionObserver = MockIntersectionObserver;

afterEach(cleanup);

test("renders the headline and starts on the first observed frame", () => {
  render(<ReconstructionDemo />);
  expect(screen.getByRole("heading", { name: RECONSTRUCTION_DEMO.headline })).toBeTruthy();
  expect(screen.getByText("Observed")).toBeTruthy();
  expect(screen.getByText(RECONSTRUCTION_DEMO.frames[0].timestamp)).toBeTruthy();
});

test("scrubbing the timeline updates the frame classification", () => {
  render(<ReconstructionDemo />);
  const slider = screen.getByLabelText("Frame timeline");
  fireEvent.change(slider, { target: { value: "1" } });
  expect(screen.getByText("Synthetic")).toBeTruthy();
  expect(screen.getByText(RECONSTRUCTION_DEMO.frames[1].timestamp)).toBeTruthy();
});
