import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { RESEARCH_FINDINGS } from "./content";
import { ResearchFindings } from "./ResearchFindings";

class MockIntersectionObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
// @ts-expect-error -- test-only stub, not a full IntersectionObserver implementation
window.IntersectionObserver = MockIntersectionObserver;

afterEach(cleanup);

test("shows the first finding's detail, every question, and its status by default", () => {
  render(<ResearchFindings />);
  expect(screen.getByText(RESEARCH_FINDINGS[0].result)).toBeTruthy();
  for (const finding of RESEARCH_FINDINGS) {
    expect(screen.getByText(finding.question)).toBeTruthy();
  }
  expect(screen.getAllByText(RESEARCH_FINDINGS[0].status).length).toBeGreaterThan(0);
});

test("selecting a different finding swaps the detail shown", () => {
  render(<ResearchFindings />);
  // The button's accessible name includes the number and status, not just the
  // question text -- find the question's own element and click its button ancestor.
  const button = screen.getByText(RESEARCH_FINDINGS[2].question).closest("button");
  expect(button).not.toBeNull();
  fireEvent.click(button as HTMLButtonElement);
  expect(screen.getByText(RESEARCH_FINDINGS[2].result)).toBeTruthy();
});
