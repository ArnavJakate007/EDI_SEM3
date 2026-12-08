import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { ARCHITECTURE_NODES, ARCHITECTURE_VARIANCE_NODE } from "./content";
import { Architecture } from "./Architecture";

class MockIntersectionObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
// @ts-expect-error -- test-only stub, not a full IntersectionObserver implementation
window.IntersectionObserver = MockIntersectionObserver;

afterEach(cleanup);

test("shows the first node's detail by default", () => {
  render(<Architecture />);
  expect(screen.getByText(ARCHITECTURE_NODES[0].detail)).toBeTruthy();
});

test("clicking a node reveals its own detail, including the optional VarianceHead", () => {
  render(<Architecture />);
  fireEvent.click(screen.getByRole("button", { name: ARCHITECTURE_NODES[2].title }));
  expect(screen.getByText(ARCHITECTURE_NODES[2].detail)).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: ARCHITECTURE_VARIANCE_NODE.title }));
  expect(screen.getByText(ARCHITECTURE_VARIANCE_NODE.detail)).toBeTruthy();
});
