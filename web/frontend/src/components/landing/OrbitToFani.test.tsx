import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ORBIT_FRAMES, ORBIT_HEADLINE, ORBIT_STEPS } from "./content";
import { OrbitToFani } from "./OrbitToFani";
import { readout, STEP_AT, stepAt } from "./orbitScroll";

afterEach(cleanup);

// jsdom matches no media query, so this is the page phones, reduced motion and
// short screens get: every picture and every fact, with nothing to scroll for.
describe("OrbitToFani without its scroll effect", () => {
  it("is a whole still page", () => {
    const { container } = render(<OrbitToFani />);
    expect(screen.getByRole("heading", { level: 2, name: ORBIT_HEADLINE })).toBeTruthy();
    expect(container.querySelector(".orbit")!.hasAttribute("data-live")).toBe(false);
    for (const step of ORBIT_STEPS) {
      expect(screen.getByRole("heading", { level: 3, name: step.title })).toBeTruthy();
      expect(screen.getByText(step.text)).toBeTruthy();
    }
  });

  it("shows the three frames in order, only the middle one synthetic", () => {
    render(<OrbitToFani />);
    const figures = screen.getAllByRole("figure");
    expect(figures.map((f) => within(f).getByText(/^\d\d:\d\d UTC$/).textContent)).toEqual(["04:15 UTC", "04:45 UTC", "05:15 UTC"]);
    expect(figures.map((f) => within(f).queryByText("Synthetic") !== null)).toEqual([false, true, false]);
    ORBIT_FRAMES.forEach((frame, i) => expect(within(figures[i]).getByAltText(frame.alt)).toBeTruthy());
    expect(within(figures[2]).getByRole("img", { name: /Fani's track/ })).toBeTruthy();
  });
});

describe("the scroll's bookkeeping", () => {
  it("hands over the steps in order", () => {
    expect([0, STEP_AT[0], STEP_AT[1], STEP_AT[2], 100].map(stepAt)).toEqual([0, 1, 2, 3, 3]);
  });

  it("reads the camera's place in degrees and hemispheres", () => {
    expect(readout(-10, 35)).toBe("Camera over 10.0°S, 35.0°E");
    expect(readout(-0.01, 74)).toBe("Camera over 0.0°N, 74.0°E");
  });
});
