import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, test } from "vitest";
import { CTA_BUTTON_LABEL, CTA_HEADLINE } from "./content";
import { Cta } from "./Cta";

class MockIntersectionObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
// @ts-expect-error -- test-only stub, not a full IntersectionObserver implementation
window.IntersectionObserver = MockIntersectionObserver;

test("renders the closing headline and a link to /dashboard", () => {
  render(<MemoryRouter><Cta /></MemoryRouter>);
  expect(screen.getByRole("heading", { name: CTA_HEADLINE })).toBeTruthy();
  const link = screen.getByRole("link", { name: CTA_BUTTON_LABEL });
  expect(link.getAttribute("href")).toBe("/dashboard");
});
