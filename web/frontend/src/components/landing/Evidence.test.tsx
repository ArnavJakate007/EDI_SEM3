import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import {
  EFFICIENCY_RESULT, H1PRIME_RESULTS, UNCERTAINTY_RESULT, WIND_VALIDATION_STEPS,
} from "./content";
import { Evidence } from "./Evidence";

class MockIntersectionObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
// @ts-expect-error -- test-only stub, not a full IntersectionObserver implementation
window.IntersectionObserver = MockIntersectionObserver;

afterEach(cleanup);

test("renders all four evidence chapters with their real figures", () => {
  render(<Evidence />);
  for (const r of H1PRIME_RESULTS) {
    expect(screen.getByText(r.value)).toBeTruthy();
  }
  expect(screen.getByText(EFFICIENCY_RESULT.headline)).toBeTruthy();
  expect(screen.getByText(UNCERTAINTY_RESULT.calibrationError)).toBeTruthy();
  expect(screen.getByText(UNCERTAINTY_RESULT.zSpread)).toBeTruthy();
  for (const step of WIND_VALIDATION_STEPS) {
    expect(screen.getByText(step)).toBeTruthy();
  }
});
