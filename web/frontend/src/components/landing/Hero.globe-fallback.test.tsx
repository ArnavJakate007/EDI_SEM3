import { render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { HERO_TITLE } from "./content";

// Isolated in its own file: these module mocks are hoisted file-wide by Vitest,
// which would otherwise break Hero.test.tsx's "no WebGL" assertions.
vi.mock("../../lib/webgl", () => ({
  hasWebGL: () => true,
  shouldShowGlobe: (webgl: boolean, reducedMotion: boolean) => webgl && !reducedMotion,
}));

vi.mock("./Globe", () => ({
  default: () => {
    throw new Error("chunk failed to load");
  },
}));

test("falls back to the static background when the Globe chunk throws", async () => {
  const { Hero } = await import("./Hero");
  render(<Hero />);
  expect(screen.getByRole("heading", { name: HERO_TITLE })).toBeTruthy();
  expect(document.querySelector(".hero-static")).not.toBeNull();
});
