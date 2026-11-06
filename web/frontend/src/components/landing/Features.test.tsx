import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { FEATURES } from "./content";
import { Features } from "./Features";

test("renders every feature heading and number", () => {
  render(<Features />);
  for (const f of FEATURES) {
    expect(screen.getByRole("heading", { name: f.heading })).toBeTruthy();
    expect(screen.getByText(f.number)).toBeTruthy();
  }
});

test("alternates alignment by index", () => {
  render(<Features />);
  const panels = document.querySelectorAll(".feature-panel");
  expect(panels[0]?.className).toContain("feature-panel--left");
  expect(panels[1]?.className).toContain("feature-panel--right");
});
