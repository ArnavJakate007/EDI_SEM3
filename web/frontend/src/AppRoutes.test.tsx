import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, test, vi } from "vitest";
import { AppRoutes } from "./AppRoutes";
import { CTA_BUTTON_LABEL, HERO_TITLE } from "./components/landing/content";

// jsdom has no IntersectionObserver; framer-motion's `whileInView` (used by the
// landing page's StorySection/Features/Cta/Footer) needs one to mount.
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

test("an unknown path redirects to the landing page", () => {
  render(<MemoryRouter initialEntries={["/nope"]}><AppRoutes /></MemoryRouter>);
  expect(screen.getByRole("heading", { name: HERO_TITLE })).toBeTruthy();
});

test("navigating resets scroll position", () => {
  const scrollTo = vi.fn();
  window.scrollTo = scrollTo as unknown as typeof window.scrollTo;
  render(<MemoryRouter initialEntries={["/"]}><AppRoutes /></MemoryRouter>);
  scrollTo.mockClear();
  fireEvent.click(screen.getByRole("link", { name: CTA_BUTTON_LABEL }));
  expect(scrollTo).toHaveBeenCalledWith(0, 0);
});
