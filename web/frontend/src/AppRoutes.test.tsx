import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { expect, test } from "vitest";
import { AppRoutes } from "./AppRoutes";
import { HERO_TITLE } from "./components/landing/content";

test("root path renders the landing page", () => {
  render(<MemoryRouter initialEntries={["/"]}><AppRoutes /></MemoryRouter>);
  expect(screen.getByRole("heading", { name: HERO_TITLE })).toBeTruthy();
});

test("/dashboard renders the existing dashboard", () => {
  render(<MemoryRouter initialEntries={["/dashboard"]}><AppRoutes /></MemoryRouter>);
  expect(screen.getByText(/Loading runs|No runs found|Loading run/)).toBeTruthy();
});
