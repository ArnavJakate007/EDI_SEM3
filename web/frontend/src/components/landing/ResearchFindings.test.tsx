import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { DOES_NOT_CLAIM, RESEARCH_FINDINGS } from "./content";
import { ResearchFindings } from "./ResearchFindings";

class MockIntersectionObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
// @ts-expect-error -- test-only stub, not a full IntersectionObserver implementation
window.IntersectionObserver = MockIntersectionObserver;

afterEach(cleanup);

test("shows the first finding's detail and every does-not-claim line by default", () => {
  render(<ResearchFindings />);
  expect(screen.getByText(RESEARCH_FINDINGS[0].result)).toBeTruthy();
  for (const claim of DOES_NOT_CLAIM) {
    expect(screen.getByText(claim)).toBeTruthy();
  }
});

test("selecting a different finding swaps the detail shown", () => {
  render(<ResearchFindings />);
  fireEvent.click(screen.getByRole("button", { name: RESEARCH_FINDINGS[2].question }));
  expect(screen.getByText(RESEARCH_FINDINGS[2].result)).toBeTruthy();
});
