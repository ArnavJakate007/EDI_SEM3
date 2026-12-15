import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import { FANI_COMPARE } from "./content";
import { FaniCompare } from "./FaniCompare";

afterEach(cleanup);

const view = () => render(<MemoryRouter><FaniCompare /></MemoryRouter>);

describe("FaniCompare", () => {
  it("names both sides of the divider and the frame's measured errors", () => {
    view();
    expect(screen.getByText(FANI_COMPARE.syntheticLabel)).toBeTruthy();
    expect(screen.getByText(FANI_COMPARE.observedLabel)).toBeTruthy();
    for (const { label, value } of FANI_COMPARE.errors) {
      expect(screen.getByText(label)).toBeTruthy();
      expect(screen.getByText(value)).toBeTruthy();
    }
  });

  it("uncovers the observed scan from the slider", () => {
    const { container } = view();
    const slider = screen.getByRole("slider", { name: "Swipe divider position" });
    const observed = container.querySelector<HTMLElement>(".swipe__img")!;
    expect(observed.style.clipPath).toBe("inset(0 0 0 50%)");
    fireEvent.change(slider, { target: { value: "20" } });
    expect(observed.style.clipPath).toBe("inset(0 0 0 20%)");
    expect(slider.getAttribute("aria-valuetext")).toBe("20% of the frame");
  });

  it("opens the same frame in the dashboard", () => {
    view();
    expect(screen.getByRole("link", { name: FANI_COMPARE.linkLabel }).getAttribute("href")).toBe("/dashboard?run=insat-cyclone-fani&frame=10");
  });
});
