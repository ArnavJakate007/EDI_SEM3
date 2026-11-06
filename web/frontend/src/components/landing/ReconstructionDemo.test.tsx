import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { HOLDOUT_COMPARE, RECONSTRUCTION_DEMO } from "./content";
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

test("renders a real model-vs-truth reveal slider, draggable to any split", () => {
  render(<ReconstructionDemo />);
  const reveal = screen.getByLabelText(`Reveal slider: ${HOLDOUT_COMPARE.modelLabel} vs ${HOLDOUT_COMPARE.truthLabel}`);
  expect((reveal as HTMLInputElement).value).toBe("50");
  fireEvent.change(reveal, { target: { value: "80" } });
  expect((reveal as HTMLInputElement).value).toBe("80");
  expect(screen.getByText(HOLDOUT_COMPARE.modelLabel)).toBeTruthy();
  expect(screen.getByText(HOLDOUT_COMPARE.truthLabel)).toBeTruthy();
});

test("falls back to an honest message if the compare images fail to load", () => {
  render(<ReconstructionDemo />);
  const truthImg = screen.getByAltText(`Held-out ground truth observation, ${HOLDOUT_COMPARE.timestamp}`);
  fireEvent.error(truthImg);
  expect(screen.getByText(/Live comparison unavailable/)).toBeTruthy();
  expect(screen.queryByLabelText(`Reveal slider: ${HOLDOUT_COMPARE.modelLabel} vs ${HOLDOUT_COMPARE.truthLabel}`)).toBeNull();
});
