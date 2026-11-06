import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { HERO_TAGLINE, HERO_TITLE } from "./content";
import { Hero } from "./Hero";

test("renders the title and tagline", () => {
  render(<Hero />);
  expect(screen.getByRole("heading", { name: HERO_TITLE })).toBeTruthy();
  expect(screen.getByText(HERO_TAGLINE)).toBeTruthy();
});

test("falls back to the static background when WebGL is unavailable (true in jsdom)", () => {
  render(<Hero />);
  expect(document.querySelector(".hero-static")).not.toBeNull();
});
