import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, test } from "vitest";
import { AppRoutes } from "./AppRoutes";
import { HERO_TITLE } from "./components/landing/content";

// jsdom has no IntersectionObserver; framer-motion's `whileInView` (used by the
// landing page's StorySection) needs one to mount.
class MockIntersectionObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
// @ts-expect-error -- test-only stub, not a full IntersectionObserver implementation
window.IntersectionObserver = MockIntersectionObserver;

afterEach(cleanup);

test("root path renders the landing page", () => {
  render(<MemoryRouter initialEntries={["/"]}><AppRoutes /></MemoryRouter>);
  expect(screen.getByRole("heading", { name: HERO_TITLE })).toBeTruthy();
});

test("/dashboard renders the existing dashboard", () => {
  render(<MemoryRouter initialEntries={["/dashboard"]}><AppRoutes /></MemoryRouter>);
  expect(screen.getByText(/Loading runs|No runs found|Loading run/)).toBeTruthy();
});
