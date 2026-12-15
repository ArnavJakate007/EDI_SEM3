import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, test } from "vitest";
import { HERO_CTA_LABEL, HERO_TAGLINE, HERO_TITLE } from "./content";
import { Hero } from "./Hero";

afterEach(cleanup);

test("renders the title and tagline", () => {
  render(<MemoryRouter><Hero /></MemoryRouter>);
  expect(screen.getByRole("heading", { name: HERO_TITLE })).toBeTruthy();
  expect(screen.getByText(HERO_TAGLINE)).toBeTruthy();
});

test("the primary action points at the dashboard, not a dead landing-page anchor", () => {
  render(<MemoryRouter><Hero /></MemoryRouter>);
  const link = screen.getByRole("link", { name: new RegExp(HERO_CTA_LABEL) });
  expect(link.getAttribute("href")).toBe("/dashboard");
});
